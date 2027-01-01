from collections import Counter
from fastapi import APIRouter, Depends

from app.core.database import (
    cases_collection, evidence_collection, analysis_collection,
    reports_collection, db_manager
)
from app.core.security import get_current_user
from app.core.config import settings

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/stats")
def dashboard_stats(current_user: dict = Depends(get_current_user)):
    cases = cases_collection.find({})
    evidence = evidence_collection.find({})
    analyses = analysis_collection.find({})
    reports = reports_collection.find({})

    severity_counts = Counter(a["severity"]["severity"] for a in analyses)
    attack_counts = Counter(a["classification"]["attack_type"] for a in analyses)

    recent = sorted(analyses, key=lambda a: a["analyzed_at"], reverse=True)[:10]
    recent_table = [{
        "case_id": a["case_id"],
        "evidence_id": a["evidence_id"],
        "attack_type": a["classification"]["attack_type"],
        "severity": a["severity"]["severity"],
        "confidence": a["classification"]["confidence"],
        "status": "Analyzed",
        "date": a["analyzed_at"],
    } for a in recent]

    return {
        "total_cases": len(cases),
        "critical_cases": severity_counts.get("CRITICAL", 0),
        "high_risk_cases": severity_counts.get("HIGH", 0),
        "evidence_files": len(evidence),
        "reports_generated": len(reports),
        "attack_distribution": dict(attack_counts),
        "severity_distribution": dict(severity_counts),
        "recent_investigations": recent_table,
        "demo_mode": settings.DEMO_MODE,
        "db_mode": db_manager.status()["mode"],
    }
