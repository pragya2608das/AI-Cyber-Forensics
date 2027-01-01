"""
Shared feature schema + model persistence helpers used across the ML
pipeline (preprocessing -> anomaly detection -> classification ->
explainability). Keeping the feature list in ONE place guarantees every
stage of the pipeline agrees on column order.
"""
import os
import joblib
from app.core.config import settings

# The canonical feature vector extracted from evidence (CSV/log files).
# Every stage of the pipeline (training, inference, SHAP) uses this exact
# order, so nothing is hardcoded/mismatched between stages.
FEATURE_NAMES = [
    "failed_login_attempts",     # count of failed auth events in the log
    "unique_source_ips",         # distinct source IPs seen
    "bytes_transferred",         # total bytes transferred (MB)
    "encrypted_file_ops",        # count of file-encryption-like operations
    "suspicious_process_count",  # count of processes flagged by name heuristics
    "night_time_event_ratio",    # fraction of events between 00:00-05:00
    "sensitive_file_access",     # count of accesses to sensitive paths/extensions
    "outbound_connections",      # count of outbound network connections
    "avg_cpu_usage",             # average CPU usage % across events (if present)
    "event_count",               # total number of log/rows in the evidence file
]

ATTACK_CLASSES = [
    "Normal", "Malware", "Ransomware", "Phishing",
    "Brute Force", "Data Exfiltration",
]


def model_path(filename: str) -> str:
    return os.path.join(settings.MODEL_DIR, filename)


def save_model(model, filename: str):
    joblib.dump(model, model_path(filename))


def load_model(filename: str):
    path = model_path(filename)
    if not os.path.exists(path):
        return None
    return joblib.load(path)
