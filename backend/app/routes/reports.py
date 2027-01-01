import os
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse

from app.core.config import settings
from app.core.database import (
    cases_collection, evidence_collection, analysis_collection,
    reports_collection, log_audit
)
from app.core.security import get_current_user
from app.ml.recommendations import generate_recommendations
from app.utils.aggregation import case_summary, build_ranking, merged_timeline, primary_analysis
from app.utils.pdf_report import build_forensic_report_pdf

router = APIRouter(prefix="/api/reports", tags=["Reports"])

REPORTS_DIR = os.path.join(settings.UPLOAD_DIR, "..", "reports")
os.makedirs(REPORTS_DIR, exist_ok=True)


def _build_report_data(report_id: str, case: dict, evidence_list: list, analyses: list,
                        generated_by: str, generated_at: str) -> dict:
    """Assemble every section of the forensic report from REAL case/evidence/
    analysis data. This exact dict backs both the PDF (ReportLab) and the
    web preview (/reports/:reportId) so they can never drift apart."""
    summary = case_summary(case, evidence_list, analyses)
    analyses_by_evidence = {a["evidence_id"]: a for a in analyses}
    ranking = build_ranking(analyses)
    ranking_by_evidence = {r["evidence_id"]: r["importance_score"] for r in ranking}

    evidence_details = []
    for ev in evidence_list:
        evidence_details.append({
            "evidence_id": ev["evidence_id"],
            "file_name": ev["file_name"],
            "evidence_type": ev.get("evidence_type", "-"),
            "file_size_bytes": ev.get("file_size_bytes", 0),
            "sha256": ev.get("original_hash", "-"),
            "integrity_status": ev.get("integrity_status", "UNKNOWN"),
            "uploaded_by": ev.get("uploaded_by"),
            "uploaded_at": ev.get("uploaded_at"),
            "analyzed": ev.get("evidence_id") in analyses_by_evidence,
            "importance_score": ranking_by_evidence.get(ev["evidence_id"]),
        })

    primary = primary_analysis(analyses)
    alt_predictions = primary["classification"]["class_probabilities"] if primary else {}

    explainable_ai = None
    if primary:
        explainable_ai = {
            "predicted_class": primary["classification"]["attack_type"],
            "method": primary["explanation"].get("method"),
            "success": primary["explanation"].get("success"),
            "top_features": primary["explanation"].get("top_features", []),
            "error": primary["explanation"].get("error"),
        }

    recommendations = generate_recommendations(summary["attack_type"], summary["severity"]) \
        if summary["attack_type"] else [
            "No AI analysis has been run on this case's evidence yet. Run analysis before "
            "relying on this report for incident response decisions.",
            "Preserve original evidence files and their SHA-256 hashes for chain-of-custody.",
        ]

    return {
        "report_id": report_id,
        "case_id": case["case_id"],
        "case_name": case.get("title"),
        "generated_date": generated_at,
        "investigator": case.get("investigator"),
        "generated_by": generated_by,

        "executive_summary": {
            "attack_detected": summary["attack_type"],
            "confidence": summary["confidence"],
            "severity": summary["severity"],
            "priority": summary["priority"],
            "investigation_status": summary["investigation_status"],
        },
        "case_information": {
            "case_id": case["case_id"],
            "case_name": case.get("title"),
            "investigator": case.get("investigator"),
            "created_at": case.get("created_at"),
            "updated_at": case.get("updated_at"),
            "status": case.get("status"),
            "evidence_count": len(evidence_list),
        },
        "evidence_details": evidence_details,
        "evidence_integrity": [
            {
                "file_name": ev["file_name"],
                "original_sha256": ev.get("original_hash", "-"),
                "current_sha256": ev.get("original_hash", "-") if ev.get("integrity_status") != "MISSING" else "",
                "verification_result": ev.get("integrity_status", "UNKNOWN"),
            }
            for ev in evidence_list
        ],
        "ai_analysis": {
            "attack_type": summary["attack_type"],
            "confidence": summary["confidence"],
            "anomaly_result": primary["anomaly"]["result"] if primary else None,
            "anomaly_score": primary["anomaly"]["anomaly_score"] if primary else None,
            "severity": summary["severity"],
            "priority": summary["priority"],
        },
        "attack_classification": {
            "primary_attack": summary["attack_type"],
            "confidence": summary["confidence"],
            "alternative_predictions": alt_predictions,
        },
        "severity_analysis": {
            "severity": summary["severity"],
            "priority": summary["priority"],
            "recommended_action": primary["severity"]["recommended_action"] if primary else None,
            "reasons": primary["severity"]["reasons"] if primary else [],
        },
        "evidence_ranking": ranking,
        "explainable_ai": explainable_ai,
        "incident_timeline": merged_timeline(analyses),
        "investigator_notes": case.get("notes", ""),
        "recommendations": recommendations,
    }


@router.post("/generate/{case_id}")
def generate_report(case_id: str, current_user: dict = Depends(get_current_user)):
    case = cases_collection.find_one({"case_id": case_id})
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    evidence_list = evidence_collection.find({"case_id": case_id})
    if not evidence_list:
        raise HTTPException(status_code=400, detail="No evidence found for this case")

    analyses = analysis_collection.find({"case_id": case_id})

    report_id = f"RPT{uuid.uuid4().hex[:8].upper()}"
    generated_at = datetime.now(timezone.utc).isoformat()
    filename = f"{report_id}_{case_id}_Digital_Forensic_Report.pdf"
    output_path = os.path.abspath(os.path.join(REPORTS_DIR, filename))

    report_data = _build_report_data(
        report_id, case, evidence_list, analyses, current_user["username"], generated_at
    )
    build_forensic_report_pdf(report_data, output_path)

    reports_collection.insert_one({
        "report_id": report_id,
        "case_id": case_id,
        "case_name": case.get("title"),
        "attack_type": report_data["executive_summary"]["attack_detected"],
        "severity": report_data["executive_summary"]["severity"],
        "status": "Completed",
        "file_path": output_path,
        "file_name": filename,
        "generated_by": current_user["username"],
        "generated_at": generated_at,
        "report_data": report_data,
    })
    log_audit("report_generate", current_user["username"], {"case_id": case_id, "report_id": report_id})

    return {"report_id": report_id, "case_id": case_id, "file_name": filename,
            "download_url": f"/api/reports/{report_id}/download"}


@router.get("/{report_id}/download")
def download_report(report_id: str, current_user: dict = Depends(get_current_user)):
    rpt = reports_collection.find_one({"report_id": report_id})
    if not rpt or not os.path.exists(rpt["file_path"]):
        raise HTTPException(status_code=404, detail="Report not found")
    return FileResponse(rpt["file_path"], media_type="application/pdf", filename=rpt["file_name"])


@router.get("/{report_id}")
def get_report(report_id: str, current_user: dict = Depends(get_current_user)):
    """Report detail/preview data for the /reports/:reportId web preview page."""
    rpt = reports_collection.find_one({"report_id": report_id})
    if not rpt:
        raise HTTPException(status_code=404, detail="Report not found")
    data = rpt.get("report_data")
    if not data:
        raise HTTPException(status_code=404, detail="This report was generated before preview data was captured")
    return {
        **data,
        "status": rpt.get("status", "Completed"),
        "download_url": f"/api/reports/{report_id}/download",
    }


@router.get("")
def list_reports(current_user: dict = Depends(get_current_user)):
    reports = reports_collection.find({})
    for r in reports:
        r.pop("file_path", None)
        r.pop("report_data", None)
    reports.sort(key=lambda r: r.get("generated_at") or "", reverse=True)
    return reports
