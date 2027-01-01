"""
Forensic response recommendations.

Generates DEFENSIVE, chain-of-custody-safe recommendations from the actual
detected attack type and severity of a case. This is intentionally a
transparent rule-based mapping (not a model) so every recommendation in a
report can be traced back to why it was included. No offensive/attack
guidance is ever produced here.
"""
from typing import List

_BASE_RECOMMENDATIONS = [
    "Preserve original evidence files and their SHA-256 hashes for chain-of-custody.",
    "Maintain SHA-256 integrity records for every piece of evidence collected.",
    "Document all investigative actions and timestamps in the case notes.",
    "Perform further forensic analysis on any evidence flagged HIGH or CRITICAL.",
]

_ATTACK_RECOMMENDATIONS = {
    "Ransomware": [
        "Isolate affected systems from the network to prevent further file encryption.",
        "Preserve encrypted files and any ransom notes as evidence; do not delete them.",
        "Check the integrity and availability of recent backups before any recovery attempt.",
        "Escalate to incident response and, where applicable, legal/compliance teams.",
    ],
    "Malware": [
        "Isolate the affected host from the network pending endpoint remediation.",
        "Preserve running-process and persistence-mechanism artifacts for analysis.",
        "Review sensitive file access logs for signs of secondary compromise.",
    ],
    "Phishing": [
        "Preserve original email headers and delivery logs as evidence.",
        "Reset credentials for any accounts that interacted with the phishing content.",
        "Notify affected users and block the sending domain/address at the mail gateway.",
    ],
    "Brute Force": [
        "Review authentication logs for the source IP(s) involved and consider blocking them.",
        "Reset credentials for any account with repeated failed or eventually successful logins.",
        "Confirm multi-factor authentication and rate-limiting are enabled on the affected service.",
    ],
    "Data Exfiltration": [
        "Identify and document the network egress path used for the transfer.",
        "Quantify the scope of data exposed and notify legal/privacy stakeholders as required.",
        "Preserve outbound network logs (NetFlow/proxy/firewall) covering the transfer window.",
    ],
    "Normal": [
        "No malicious indicators were found; continue routine monitoring.",
    ],
}

_SEVERITY_RECOMMENDATIONS = {
    "CRITICAL": "Escalate immediately to incident response; this evidence indicates an active, high-impact incident.",
    "HIGH": "Prioritize this case within the hour and contain affected systems.",
    "MEDIUM": "Investigate within the standard SLA window and monitor for escalation.",
    "LOW": "Log findings and continue monitoring; no immediate containment action required.",
}


def generate_recommendations(attack_type: str, severity: str) -> List[str]:
    """Build an ordered, de-duplicated list of defensive/forensic
    recommendations from the actual detected attack type and severity.
    Always forensic and defensive in nature -- never offensive."""
    recs: List[str] = []

    sev_rec = _SEVERITY_RECOMMENDATIONS.get(severity)
    if sev_rec:
        recs.append(sev_rec)

    recs.extend(_ATTACK_RECOMMENDATIONS.get(attack_type, []))
    recs.extend(_BASE_RECOMMENDATIONS)

    # de-duplicate while preserving order
    seen = set()
    ordered = []
    for r in recs:
        if r not in seen:
            seen.add(r)
            ordered.append(r)
    return ordered
