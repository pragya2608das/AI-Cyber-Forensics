"""
Feature extraction from uploaded evidence (CSV / log / txt files).

This module NEVER executes uploaded content. Files are only opened in
text-read mode and scanned with string/regex heuristics and, when the
file is a well-formed CSV, pandas parsing.

If a file is not a supported format, or is unparseable / empty, we
safely fall back to a zero feature vector rather than raising, so the
rest of the pipeline can still run (and the anomaly detector will
correctly flag such a file as unusual due to near-zero activity).
"""
import re
import os
from datetime import datetime
from typing import Dict, List

import pandas as pd

from app.ml.model_utils import FEATURE_NAMES

SUSPICIOUS_PROCESS_NAMES = re.compile(
    r"(mimikatz|psexec|cobaltstrike|meterpreter|powershell -enc|"
    r"certutil|rundll32|regsvr32|wscript|cscript|nc\.exe|netcat|"
    r"vssadmin|bcdedit|wevtutil)",
    re.IGNORECASE,
)

SENSITIVE_PATH_PATTERN = re.compile(
    r"(\.pem$|\.key$|\.pfx$|/etc/shadow|/etc/passwd|wallet\.dat|"
    r"\.kdbx$|id_rsa|\.env$|credentials|\.sql$|\.bak$)",
    re.IGNORECASE,
)

ENCRYPTION_PATTERN = re.compile(
    r"(\.encrypted$|\.locked$|\.crypt|ransom|AES|RSA_encrypt|file_encrypt)",
    re.IGNORECASE,
)

FAILED_LOGIN_PATTERN = re.compile(
    r"(failed password|authentication failure|login failed|invalid user|"
    r"failed login|access denied)",
    re.IGNORECASE,
)

IP_PATTERN = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")


def _empty_features() -> Dict[str, float]:
    return {name: 0.0 for name in FEATURE_NAMES}


def extract_features_from_csv(path: str) -> Dict[str, float]:
    """Extract features from a structured CSV log export."""
    try:
        df = pd.read_csv(path, on_bad_lines="skip", low_memory=False)
    except Exception:
        return extract_features_from_text(path)

    if df.empty:
        return _empty_features()

    text_blob = df.astype(str).agg(" ".join, axis=1).str.cat(sep=" ")
    cols_lower = {c.lower(): c for c in df.columns}

    features = _empty_features()
    features["event_count"] = float(len(df))

    # failed logins
    status_col = next((cols_lower[c] for c in cols_lower if "status" in c or "result" in c), None)
    if status_col is not None:
        features["failed_login_attempts"] = float(
            df[status_col].astype(str).str.contains("fail|denied", case=False, na=False).sum()
        )
    else:
        features["failed_login_attempts"] = float(len(FAILED_LOGIN_PATTERN.findall(text_blob)))

    # unique source IPs
    ip_col = next((cols_lower[c] for c in cols_lower if "ip" in c), None)
    if ip_col is not None:
        features["unique_source_ips"] = float(df[ip_col].astype(str).nunique())
    else:
        features["unique_source_ips"] = float(len(set(IP_PATTERN.findall(text_blob))))

    # bytes transferred
    bytes_col = next((cols_lower[c] for c in cols_lower if "byte" in c or "size" in c), None)
    if bytes_col is not None:
        features["bytes_transferred"] = float(
            pd.to_numeric(df[bytes_col], errors="coerce").fillna(0).sum() / 1_000_000
        )

    # encrypted file ops
    features["encrypted_file_ops"] = float(len(ENCRYPTION_PATTERN.findall(text_blob)))

    # suspicious processes
    features["suspicious_process_count"] = float(len(SUSPICIOUS_PROCESS_NAMES.findall(text_blob)))

    # sensitive file access
    features["sensitive_file_access"] = float(len(SENSITIVE_PATH_PATTERN.findall(text_blob)))

    # outbound connections
    port_col = next((cols_lower[c] for c in cols_lower if "port" in c or "conn" in c), None)
    features["outbound_connections"] = float(len(df)) if port_col is not None else float(
        text_blob.lower().count("connection")
    )

    # cpu usage
    cpu_col = next((cols_lower[c] for c in cols_lower if "cpu" in c), None)
    if cpu_col is not None:
        features["avg_cpu_usage"] = float(pd.to_numeric(df[cpu_col], errors="coerce").fillna(0).mean())

    # night-time ratio
    time_col = next((cols_lower[c] for c in cols_lower if "time" in c or "date" in c), None)
    if time_col is not None:
        try:
            ts = pd.to_datetime(df[time_col], errors="coerce")
            night = ts.dt.hour.apply(lambda h: 1 if (h is not None and (h < 5)) else 0)
            features["night_time_event_ratio"] = float(night.fillna(0).mean())
        except Exception:
            pass

    return features


def extract_features_from_text(path: str) -> Dict[str, float]:
    """Extract features from a plain-text log file using regex heuristics."""
    try:
        with open(path, "r", errors="ignore") as f:
            content = f.read()
    except Exception:
        return _empty_features()

    if not content.strip():
        return _empty_features()

    lines = content.splitlines()
    features = _empty_features()
    features["event_count"] = float(len(lines))
    features["failed_login_attempts"] = float(len(FAILED_LOGIN_PATTERN.findall(content)))
    features["unique_source_ips"] = float(len(set(IP_PATTERN.findall(content))))
    features["encrypted_file_ops"] = float(len(ENCRYPTION_PATTERN.findall(content)))
    features["suspicious_process_count"] = float(len(SUSPICIOUS_PROCESS_NAMES.findall(content)))
    features["sensitive_file_access"] = float(len(SENSITIVE_PATH_PATTERN.findall(content)))
    features["outbound_connections"] = float(content.lower().count("connection"))

    night_hits = len(re.findall(r"\b0[0-4]:\d{2}:\d{2}\b", content))
    features["night_time_event_ratio"] = float(night_hits) / max(len(lines), 1)

    cpu_matches = re.findall(r"cpu[:=]?\s*(\d{1,3})%?", content, re.IGNORECASE)
    if cpu_matches:
        features["avg_cpu_usage"] = sum(float(x) for x in cpu_matches) / len(cpu_matches)

    size_matches = re.findall(r"(\d+(?:\.\d+)?)\s?(?:MB|mb)\b", content)
    if size_matches:
        features["bytes_transferred"] = sum(float(x) for x in size_matches)

    return features


def extract_features(file_path: str) -> Dict[str, float]:
    """Entry point: dispatch based on extension. Never raises."""
    if not os.path.exists(file_path):
        return _empty_features()

    ext = os.path.splitext(file_path)[1].lower()
    try:
        if ext == ".csv":
            return extract_features_from_csv(file_path)
        elif ext in (".log", ".txt", ".json", ".evtx"):
            return extract_features_from_text(file_path)
        else:
            # Unsupported binary formats (.pcap, .zip, executables, etc.)
            # -- we deliberately do NOT parse/execute these; only basic
            # size-derived metadata is used.
            size_mb = os.path.getsize(file_path) / 1_000_000
            feats = _empty_features()
            feats["event_count"] = 1.0
            feats["bytes_transferred"] = size_mb
            return feats
    except Exception:
        return _empty_features()


def feature_vector(features: Dict[str, float]) -> List[float]:
    """Return the feature values as an ordered list matching FEATURE_NAMES."""
    return [float(features.get(name, 0.0)) for name in FEATURE_NAMES]


# ---------------------------------------------------------------------------
# Timeline reconstruction
# ---------------------------------------------------------------------------
_TIMELINE_CATEGORIES = [
    ("Suspicious login activity", FAILED_LOGIN_PATTERN),
    ("Suspicious process execution", SUSPICIOUS_PROCESS_NAMES),
    ("File encryption activity", ENCRYPTION_PATTERN),
    ("Sensitive file access", SENSITIVE_PATH_PATTERN),
]


def extract_timeline_events(file_path: str) -> List[Dict]:
    """
    Reconstruct a chronological indicator timeline using REAL timestamps
    parsed from the evidence file itself (only possible for CSV logs with a
    parseable time/date column). Returns [] when no genuine timestamps are
    available -- callers must NOT fabricate a fake time sequence in that
    case, and should fall back to an order-only (untimed) summary instead.
    """
    if not os.path.exists(file_path) or os.path.splitext(file_path)[1].lower() != ".csv":
        return []
    try:
        df = pd.read_csv(file_path, on_bad_lines="skip", low_memory=False)
    except Exception:
        return []
    if df.empty:
        return []

    cols_lower = {c.lower(): c for c in df.columns}
    time_col = next((cols_lower[c] for c in cols_lower if "time" in c or "date" in c), None)
    if time_col is None:
        return []

    try:
        ts = pd.to_datetime(df[time_col], errors="coerce", utc=True)
    except Exception:
        return []
    if ts.isna().all():
        return []

    df = df.copy()
    df["_ts"] = ts
    row_text = df.astype(str).agg(" ".join, axis=1)

    events: List[Dict] = []
    for label, pattern in _TIMELINE_CATEGORIES:
        try:
            mask = row_text.str.contains(pattern.pattern, case=False, regex=True, na=False)
        except Exception:
            continue
        matches = df[mask].dropna(subset=["_ts"])
        if matches.empty:
            continue
        matches = matches.sort_values("_ts")
        first_ts = matches["_ts"].iloc[0]
        events.append({
            "event": label,
            "detail": f"{len(matches)} matching log event(s) found, first at the timestamp shown",
            "timestamp": first_ts.isoformat(),
        })

    events.sort(key=lambda e: e["timestamp"])
    return events
