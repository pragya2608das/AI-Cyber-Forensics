"""
Case-level aggregation helpers.

An "investigation" (case) can contain multiple pieces of evidence, each with
its own AI analysis. These helpers roll many per-evidence analyses up into a
single case-level summary, ranking and timeline -- shared by the
Investigations module and the Reports module so both present the exact same
numbers computed the exact same way.
"""
from typing import Dict, List, Optional

from app.ml.evidence_ranker import rank_evidence
from app.ml.severity_model import priority_for_severity

SEVERITY_RANK = {"LOW": 0, "MEDIUM": 1, "HIGH": 2, "CRITICAL": 3}


def primary_analysis(analyses: List[Dict]) -> Optional[Dict]:
    """The single analysis that best represents the case as a whole: the
    highest-severity finding, tie-broken by classifier confidence."""
    if not analyses:
        return None
    return max(
        analyses,
        key=lambda a: (
            SEVERITY_RANK.get(a["severity"]["severity"], 0),
            a["classification"]["confidence"],
        ),
    )


def investigation_status(evidence: List[Dict], analyses: List[Dict]) -> str:
    if not evidence:
        return "Awaiting Evidence"
    if not analyses:
        return "Pending Analysis"
    if len(analyses) < len(evidence):
        return "In Progress"
    return "Analysis Complete"


def case_summary(case: Dict, evidence: List[Dict], analyses: List[Dict]) -> Dict:
    """Case-level roll-up used by both the investigation list/detail
    endpoints and the report generator. Returns None-valued fields (not
    fabricated placeholders) when no analysis has been run yet."""
    primary = primary_analysis(analyses)
    if primary:
        attack_type = primary["classification"]["attack_type"]
        confidence = primary["classification"]["confidence"]
        severity = primary["severity"]["severity"]
        priority = primary["severity"].get("priority") or priority_for_severity(severity)
    else:
        attack_type = None
        confidence = None
        severity = None
        priority = None

    return {
        "case_id": case["case_id"],
        "case_name": case.get("title"),
        "investigator": case.get("investigator"),
        "status": case.get("status", "Active"),
        "created_at": case.get("created_at"),
        "updated_at": case.get("updated_at"),
        "evidence_count": len(evidence),
        "analyzed_count": len(analyses),
        "attack_type": attack_type,
        "confidence": confidence,
        "severity": severity,
        "priority": priority,
        "investigation_status": investigation_status(evidence, analyses),
        "primary_evidence_id": primary["evidence_id"] if primary else None,
    }


def build_ranking(analyses: List[Dict]) -> List[Dict]:
    """Evidence priority ranking for a case, using the existing
    evidence_ranker.py policy -- never a second ranking algorithm."""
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


def merged_timeline(analyses: List[Dict]) -> List[Dict]:
    """Merge every evidence item's timeline into one case-level, chronological
    incident timeline. Events with a real extracted timestamp are sorted to
    the front in time order; events with no genuine timestamp (indicator-only
    summaries) are appended afterward in analysis order, clearly labeled."""
    timed, untimed = [], []
    for a in analyses:
        for ev in a.get("timeline", []):
            entry = {**ev, "evidence_id": a["evidence_id"], "file_name": a["file_name"]}
            if entry.get("timestamp"):
                timed.append(entry)
            else:
                untimed.append(entry)
    timed.sort(key=lambda e: e["timestamp"])
    return timed + untimed
