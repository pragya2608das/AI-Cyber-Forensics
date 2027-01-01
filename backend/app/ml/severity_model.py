"""
Rule-based severity prediction.

By design this is NOT a black-box model -- severity has direct legal/
operational consequences for an investigator, so the logic must be
fully transparent and auditable. Each rule below is a documented,
weighted contribution toward a 0-100 severity score, which is then
bucketed into LOW / MEDIUM / HIGH / CRITICAL.
"""
from typing import Dict, List

# (label, threshold_function, points, human-readable reason)
_ATTACK_BASE_POINTS = {
    "Normal": 0,
    "Phishing": 25,
    "Brute Force": 35,
    "Malware": 55,
    "Data Exfiltration": 65,
    "Ransomware": 80,
}


def predict_severity(attack_type: str, confidence: float, anomaly_score: float,
                      features: Dict[str, float]) -> Dict:
    reasons: List[str] = []
    score = 0.0

    base = _ATTACK_BASE_POINTS.get(attack_type, 20)
    score += base
    reasons.append(f"Base severity for attack type '{attack_type}': +{base}")

    conf_weight = round((confidence / 100) * 10, 1)
    score += conf_weight
    reasons.append(f"Classification confidence {confidence:.1f}% contributes: +{conf_weight}")

    anomaly_weight = round((anomaly_score / 100) * 15, 1)
    score += anomaly_weight
    reasons.append(f"Anomaly score {anomaly_score:.1f}/100 contributes: +{anomaly_weight}")

    if features.get("failed_login_attempts", 0) > 20:
        score += 10
        reasons.append("High volume of failed login attempts (>20): +10")

    if features.get("encrypted_file_ops", 0) > 15:
        score += 15
        reasons.append("Significant file-encryption activity detected (>15 ops): +15")

    if features.get("sensitive_file_access", 0) > 5:
        score += 10
        reasons.append("Sensitive file/path access detected (>5 accesses): +10")

    if features.get("bytes_transferred", 0) > 100:
        score += 10
        reasons.append("Large outbound data volume (>100MB): +10")

    if features.get("suspicious_process_count", 0) > 3:
        score += 8
        reasons.append("Multiple suspicious processes detected (>3): +8")

    score = max(0.0, min(100.0, score))

    if score >= 75:
        level = "CRITICAL"
        action = "Immediately isolate the affected device/network segment and escalate to incident response."
    elif score >= 50:
        level = "HIGH"
        action = "Prioritize investigation within the hour; contain affected systems."
    elif score >= 25:
        level = "MEDIUM"
        action = "Investigate within the standard SLA window; monitor for escalation."
    else:
        level = "LOW"
        action = "Log and monitor; no immediate action required."

    return {
        "severity": level,
        "severity_score": round(score, 1),
        "recommended_action": action,
        "priority": priority_for_severity(level),
        "reasons": reasons,
    }


_PRIORITY_LABELS = {
    "CRITICAL": "Immediate Action",
    "HIGH": "High Priority",
    "MEDIUM": "Standard Priority",
    "LOW": "Routine Monitoring",
}


def priority_for_severity(level: str) -> str:
    """Short investigator-facing priority label for a severity level."""
    return _PRIORITY_LABELS.get(level, "Standard Priority")
