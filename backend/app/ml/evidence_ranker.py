"""
Evidence ranking.

Combines each piece of evidence's anomaly score, classification
confidence, and severity score into a single 0-100 "importance" score
so an investigator knows what to look at first. Weighting is
transparent and documented (not a trained model, since ranking here
is a policy decision, not a prediction task).
"""
from typing import Dict, List

_SEVERITY_WEIGHT = {"LOW": 0.2, "MEDIUM": 0.5, "HIGH": 0.8, "CRITICAL": 1.0}


def compute_importance(anomaly_score: float, confidence: float, severity: str) -> float:
    sev_weight = _SEVERITY_WEIGHT.get(severity, 0.3)
    importance = (
        0.4 * anomaly_score +          # how unusual the evidence is
        0.3 * confidence +             # how confident the classifier is
        0.3 * (sev_weight * 100)       # how severe the implied incident is
    )
    return round(min(100.0, max(0.0, importance)), 2)


def rank_evidence(evidence_items: List[Dict]) -> List[Dict]:
    """
    evidence_items: list of dicts, each with keys:
        evidence_id, file_name, anomaly_score, confidence, severity
    Returns the same list, sorted descending by importance, with an
    added 'importance_score' and 'rank' field.
    """
    scored = []
    for item in evidence_items:
        importance = compute_importance(
            item.get("anomaly_score", 0.0),
            item.get("confidence", 0.0),
            item.get("severity", "LOW"),
        )
        scored.append({**item, "importance_score": importance})

    scored.sort(key=lambda x: x["importance_score"], reverse=True)
    for idx, item in enumerate(scored, start=1):
        item["rank"] = idx
    return scored
