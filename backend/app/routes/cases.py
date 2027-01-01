import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException

from app.core.database import cases_collection, evidence_collection, analysis_collection, log_audit
from app.core.security import get_current_user
from app.core.schemas import CaseCreate

router = APIRouter(prefix="/api/cases", tags=["Cases"])


@router.post("")
def create_case(payload: CaseCreate, current_user: dict = Depends(get_current_user)):
    case_id = f"CASE{uuid.uuid4().hex[:6].upper()}"
    now_iso = datetime.now(timezone.utc).isoformat()
    doc = {
        "case_id": case_id,
        "title": payload.title,
        "description": payload.description,
        "investigator": current_user["username"],
        "created_by": current_user["username"],
        "status": "Active",
        "notes": "",
        "notes_updated_by": None,
        "notes_updated_at": None,
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    cases_collection.insert_one(doc)
    log_audit("case_create", current_user["username"], {"case_id": case_id})
    return doc


@router.get("")
def list_cases(current_user: dict = Depends(get_current_user)):
    return cases_collection.find({})


@router.get("/{case_id}")
def get_case(case_id: str, current_user: dict = Depends(get_current_user)):
    case = cases_collection.find_one({"case_id": case_id})
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    evidence = evidence_collection.find({"case_id": case_id})
    for e in evidence:
        e.pop("stored_path", None)
    analyses = analysis_collection.find({"case_id": case_id})
    return {"case": case, "evidence": evidence, "analyses": analyses}


@router.get("/history/all")
def investigation_history(current_user: dict = Depends(get_current_user)):
    analyses = analysis_collection.find({})
    history = []
    for a in analyses:
        history.append({
            "case_id": a["case_id"],
            "evidence_id": a["evidence_id"],
            "file_name": a["file_name"],
            "attack_type": a["classification"]["attack_type"],
            "severity": a["severity"]["severity"],
            "confidence": a["classification"]["confidence"],
            "analyzed_at": a["analyzed_at"],
        })
    history.sort(key=lambda x: x["analyzed_at"], reverse=True)
    return history
