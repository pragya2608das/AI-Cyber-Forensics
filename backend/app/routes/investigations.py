"""
Investigations module.

A "case" IS an investigation. These endpoints build on the existing cases /
evidence / analysis collections and the existing ML + evidence routes --
no new database collections, no duplicate ML models. They add the
case-centric views and batch actions (analyze all, verify all, notes) an
investigator needs that the original per-evidence routes didn't expose.
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException

from app.core.database import (
    cases_collection, evidence_collection, analysis_collection, log_audit
)
from app.core.security import get_current_user
from app.core.schemas import NotesUpdate
from app.routes.evidence import perform_analysis, verify_evidence_record
from app.utils.aggregation import case_summary, build_ranking, merged_timeline

router = APIRouter(prefix="/api/investigations", tags=["Investigations"])


def _load_case_bundle(case_id: str):
    case = cases_collection.find_one({"case_id": case_id})
    if not case:
        raise HTTPException(status_code=404, detail="Investigation not found")
    evidence = evidence_collection.find({"case_id": case_id})
    for e in evidence:
        e.pop("stored_path", None)
    analyses = analysis_collection.find({"case_id": case_id})
    return case, evidence, analyses


@router.get("")
def list_investigations(current_user: dict = Depends(get_current_user)):
    """All investigations (cases), each enriched with evidence count, the
    case's primary attack/confidence/severity (from its highest-severity
    analyzed evidence), status and investigator -- for the Investigations
    list page. Real backend data only; an empty list is a valid response."""
    cases = cases_collection.find({})
    rows = []
    for case in cases:
        evidence = evidence_collection.find({"case_id": case["case_id"]})
        analyses = analysis_collection.find({"case_id": case["case_id"]})
        rows.append(case_summary(case, evidence, analyses))
    rows.sort(key=lambda r: r.get("created_at") or "", reverse=True)
    return rows


@router.get("/{case_id}")
def get_investigation(case_id: str, current_user: dict = Depends(get_current_user)):
    """Full investigation detail: case info, evidence, analyses, case-level
    summary, evidence ranking, merged incident timeline and investigator
    notes -- everything the Investigation Detail page needs in one call."""
    case, evidence, analyses = _load_case_bundle(case_id)
    return {
        "case": case,
        "evidence": evidence,
        "analyses": analyses,
        "summary": case_summary(case, evidence, analyses),
        "ranking": build_ranking(analyses),
        "timeline": merged_timeline(analyses),
        "notes": {
            "notes": case.get("notes", ""),
            "created_by": case.get("created_by") or case.get("investigator"),
            "updated_at": case.get("updated_at"),
            "notes_updated_by": case.get("notes_updated_by"),
            "notes_updated_at": case.get("notes_updated_at"),
        },
    }


@router.post("/{case_id}/analyze")
def analyze_investigation(case_id: str, current_user: dict = Depends(get_current_user)):
    """Run AI analysis on every not-yet-analyzed piece of evidence in this
    case (feature extraction -> anomaly detection -> classification ->
    severity -> SHAP -> timeline), reusing the exact same pipeline as the
    single-evidence analyze route -- no duplicated ML logic."""
    case, evidence, analyses = _load_case_bundle(case_id)
    if not evidence:
        raise HTTPException(status_code=400, detail="No evidence uploaded to this case yet")

    already_analyzed_ids = {a["evidence_id"] for a in analyses}
    results, errors = [], []
    for ev in evidence:
        if ev["evidence_id"] in already_analyzed_ids:
            continue
        full_doc = evidence_collection.find_one({"evidence_id": ev["evidence_id"]})
        try:
            results.append(perform_analysis(full_doc, current_user["username"]))
        except HTTPException as e:
            errors.append({"evidence_id": ev["evidence_id"], "error": e.detail})

    case, evidence, analyses = _load_case_bundle(case_id)
    return {
        "case_id": case_id,
        "newly_analyzed": len(results),
        "errors": errors,
        "summary": case_summary(case, evidence, analyses),
    }


@router.post("/{case_id}/verify-evidence")
def verify_all_evidence(case_id: str, current_user: dict = Depends(get_current_user)):
    """Verify SHA-256 integrity for every piece of evidence in this case,
    reusing the exact same hashing logic as the single-evidence verify
    route."""
    case, evidence, _analyses = _load_case_bundle(case_id)
    if not evidence:
        raise HTTPException(status_code=400, detail="No evidence uploaded to this case yet")

    results = []
    for ev in evidence:
        full_doc = evidence_collection.find_one({"evidence_id": ev["evidence_id"]})
        results.append(verify_evidence_record(full_doc, current_user["username"]).model_dump())

    return {"case_id": case_id, "results": results}


@router.put("/{case_id}/notes")
def update_notes(case_id: str, payload: NotesUpdate, current_user: dict = Depends(get_current_user)):
    case = cases_collection.find_one({"case_id": case_id})
    if not case:
        raise HTTPException(status_code=404, detail="Investigation not found")

    now_iso = datetime.now(timezone.utc).isoformat()
    cases_collection.update_one(
        {"case_id": case_id},
        {"$set": {
            "notes": payload.notes,
            "notes_updated_by": current_user["username"],
            "notes_updated_at": now_iso,
            "updated_at": now_iso,
        }},
    )
    log_audit("investigation_notes_update", current_user["username"], {"case_id": case_id})

    updated = cases_collection.find_one({"case_id": case_id})
    return {
        "case_id": case_id,
        "notes": updated.get("notes", ""),
        "created_by": updated.get("created_by") or updated.get("investigator"),
        "updated_at": updated.get("updated_at"),
        "notes_updated_by": updated.get("notes_updated_by"),
        "notes_updated_at": updated.get("notes_updated_at"),
    }
