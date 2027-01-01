import os
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, UploadFile, File, Form, Depends, HTTPException

from app.core.config import settings
from app.core.database import (
    evidence_collection, analysis_collection, cases_collection, log_audit
)
from app.core.security import get_current_user, sha256_of_file
from app.core.schemas import VerifyResult

from app.ml.preprocessing import extract_features, extract_timeline_events
from app.ml.anomaly_detector import detect_anomaly
from app.ml.attack_classifier import classify_attack
from app.ml.severity_model import predict_severity
from app.ml.explainability import explain_prediction
from app.ml.evidence_ranker import rank_evidence

router = APIRouter(prefix="/api/evidence", tags=["Evidence"])


def verify_evidence_record(doc: dict, username: str) -> VerifyResult:
    """Core SHA-256 integrity check, shared by the single-evidence verify
    route and the case-wide 'Verify All Evidence' investigation action."""
    if not os.path.exists(doc["stored_path"]):
        status_ = "MISSING"
        current_hash = ""
    else:
        current_hash = sha256_of_file(doc["stored_path"])
        status_ = "VERIFIED" if current_hash == doc["original_hash"] else "TAMPERED"

    evidence_collection.update_one(
        {"evidence_id": doc["evidence_id"]}, {"$set": {"integrity_status": status_}}
    )
    log_audit("evidence_verify", username, {"evidence_id": doc["evidence_id"], "status": status_})

    return VerifyResult(
        evidence_id=doc["evidence_id"],
        file_name=doc["file_name"],
        original_hash=doc["original_hash"],
        current_hash=current_hash,
        integrity_status=status_,
    )


def perform_analysis(doc: dict, username: str) -> dict:
    """Core AI analysis pipeline (feature extraction -> anomaly detection ->
    classification -> severity -> explainability -> timeline), shared by the
    single-evidence analyze route and the case-wide 'Run AI Analysis'
    investigation action. Raises HTTPException(410) if the evidence file is
    missing from storage."""
    if not os.path.exists(doc["stored_path"]):
        raise HTTPException(status_code=410, detail="Evidence file missing from storage")

    evidence_id = doc["evidence_id"]

    # 1. Feature extraction
    features = extract_features(doc["stored_path"])

    # 2. Anomaly detection
    anomaly = detect_anomaly(features)

    # 3. Attack classification
    classification = classify_attack(features)

    # 4. Severity prediction
    severity = predict_severity(
        classification["attack_type"], classification["confidence"],
        anomaly["anomaly_score"], features,
    )

    # 5. Explainability (SHAP)
    explanation = explain_prediction(features, classification["attack_type"])

    # 6. Timeline. Prefer REAL timestamps parsed from the evidence file; only
    #    fall back to an untimed, indicator-based summary when the file has
    #    no parseable time column (never fabricate timestamps).
    timeline = extract_timeline_events(doc["stored_path"])
    if not timeline:
        if features.get("failed_login_attempts", 0) > 0:
            timeline.append({"event": "Suspicious login activity detected", "detail":
                              f"{int(features['failed_login_attempts'])} failed login attempt(s) observed"})
        if features.get("suspicious_process_count", 0) > 0:
            timeline.append({"event": "Suspicious process execution",
                              "detail": f"{int(features['suspicious_process_count'])} suspicious process indicator(s)"})
        if features.get("encrypted_file_ops", 0) > 0:
            timeline.append({"event": "File encryption activity",
                              "detail": f"{int(features['encrypted_file_ops'])} encryption-pattern operations found"})
        if features.get("sensitive_file_access", 0) > 0:
            timeline.append({"event": "Sensitive file access",
                              "detail": f"{int(features['sensitive_file_access'])} sensitive path/file access(es)"})
        if features.get("bytes_transferred", 0) > 5:
            timeline.append({"event": "Data transfer",
                              "detail": f"{features['bytes_transferred']:.1f} MB transferred"})
        if not timeline:
            timeline.append({"event": "No significant indicators found", "detail": "Evidence appears benign"})

    result = {
        "evidence_id": evidence_id,
        "case_id": doc["case_id"],
        "file_name": doc["file_name"],
        "features": features,
        "anomaly": anomaly,
        "classification": classification,
        "severity": severity,
        "explanation": explanation,
        "timeline": timeline,
        "analyzed_by": username,
        "analyzed_at": datetime.now(timezone.utc).isoformat(),
    }

    analysis_collection.insert_one(result)
    evidence_collection.update_one({"evidence_id": evidence_id}, {"$set": {"analyzed": True}})
    log_audit("evidence_analyze", username, {"evidence_id": evidence_id})

    return result


def _safe_filename(name: str) -> str:
    name = os.path.basename(name)
    return "".join(c for c in name if c.isalnum() or c in "._-") or "evidence_file"


@router.post("/upload")
async def upload_evidence(
    file: UploadFile = File(...),
    case_id: str = Form(default=""),
    evidence_type: str = Form(default="Network Log"),
    current_user: dict = Depends(get_current_user),
):
    filename = _safe_filename(file.filename or "evidence")
    ext = os.path.splitext(filename)[1].lower()

    if ext not in settings.ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"File type '{ext}' not allowed. Allowed types: {settings.ALLOWED_EXTENSIONS}",
        )

    contents = await file.read()
    size_mb = len(contents) / 1_000_000
    if size_mb > settings.MAX_UPLOAD_SIZE_MB:
        raise HTTPException(
            status_code=400,
            detail=f"File exceeds max upload size of {settings.MAX_UPLOAD_SIZE_MB}MB",
        )

    evidence_id = f"EV{uuid.uuid4().hex[:8].upper()}"

    if not case_id:
        case_id = f"CASE{uuid.uuid4().hex[:6].upper()}"
        now_iso = datetime.now(timezone.utc).isoformat()
        cases_collection.insert_one({
            "case_id": case_id,
            "title": f"Investigation {case_id}",
            "investigator": current_user["username"],
            "created_by": current_user["username"],
            "status": "Active",
            "notes": "",
            "notes_updated_by": None,
            "notes_updated_at": None,
            "created_at": now_iso,
            "updated_at": now_iso,
        })
    else:
        existing_case = cases_collection.find_one({"case_id": case_id})
        if not existing_case:
            now_iso = datetime.now(timezone.utc).isoformat()
            cases_collection.insert_one({
                "case_id": case_id,
                "title": f"Investigation {case_id}",
                "investigator": current_user["username"],
                "created_by": current_user["username"],
                "status": "Active",
                "notes": "",
                "notes_updated_by": None,
                "notes_updated_at": None,
                "created_at": now_iso,
                "updated_at": now_iso,
            })

    stored_name = f"{evidence_id}_{filename}"
    stored_path = os.path.join(settings.UPLOAD_DIR, stored_name)

    # Evidence is written to disk but NEVER executed -- write-only handling.
    with open(stored_path, "wb") as f:
        f.write(contents)

    file_hash = sha256_of_file(stored_path)

    doc = {
        "evidence_id": evidence_id,
        "case_id": case_id,
        "file_name": filename,
        "stored_path": stored_path,
        "evidence_type": evidence_type,
        "file_size_bytes": len(contents),
        "original_hash": file_hash,
        "integrity_status": "VERIFIED",
        "uploaded_by": current_user["username"],
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
        "analyzed": False,
    }
    evidence_collection.insert_one(doc)
    log_audit("evidence_upload", current_user["username"], {"evidence_id": evidence_id})

    return {
        "evidence_id": evidence_id,
        "case_id": case_id,
        "file_name": filename,
        "file_size_bytes": len(contents),
        "sha256_hash": file_hash,
        "integrity_status": "VERIFIED",
        "message": "Evidence uploaded and hashed successfully.",
    }


@router.get("")
def list_evidence(current_user: dict = Depends(get_current_user)):
    items = evidence_collection.find({})
    for i in items:
        i.pop("stored_path", None)
    return items


@router.post("/{evidence_id}/verify", response_model=VerifyResult)
def verify_evidence(evidence_id: str, current_user: dict = Depends(get_current_user)):
    doc = evidence_collection.find_one({"evidence_id": evidence_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Evidence not found")
    return verify_evidence_record(doc, current_user["username"])


@router.post("/{evidence_id}/analyze")
def analyze_evidence(evidence_id: str, current_user: dict = Depends(get_current_user)):
    doc = evidence_collection.find_one({"evidence_id": evidence_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Evidence not found")
    return perform_analysis(doc, current_user["username"])


@router.get("/{evidence_id}/analysis")
def get_analysis(evidence_id: str, current_user: dict = Depends(get_current_user)):
    result = analysis_collection.find_one({"evidence_id": evidence_id})
    if not result:
        raise HTTPException(status_code=404, detail="No analysis found for this evidence. Run /analyze first.")
    return result


@router.get("/ranking/{case_id}")
def get_ranking(case_id: str, current_user: dict = Depends(get_current_user)):
    analyses = analysis_collection.find({"case_id": case_id})
    if not analyses:
        return []
    items = [{
        "evidence_id": a["evidence_id"],
        "file_name": a["file_name"],
        "anomaly_score": a["anomaly"]["anomaly_score"],
        "confidence": a["classification"]["confidence"],
        "severity": a["severity"]["severity"],
    } for a in analyses]
    return rank_evidence(items)
