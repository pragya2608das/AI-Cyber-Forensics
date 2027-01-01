"""
SYNTHETIC TRAINING DATA GENERATOR
==================================
Real, labeled forensic incident datasets are not available in this
environment. To train real (non-hardcoded) scikit-learn models, this
module generates a synthetic dataset whose class-conditional feature
distributions are chosen to loosely reflect the behavioral signatures
described in security literature (e.g. ransomware -> heavy encrypted
file ops; brute force -> many failed logins from few IPs; data
exfiltration -> large outbound transfer volume).

This is DEMO / TRAINING data only. It is not derived from any real
incident and must not be interpreted as representing real-world
attack statistics. The resulting model's accuracy figures reported by
the API are computed from an actual train/test split of this
synthetic data -- they are not fabricated, but they characterize
performance on synthetic data, not real-world forensic performance.
"""
import numpy as np
import pandas as pd

from app.ml.model_utils import FEATURE_NAMES, ATTACK_CLASSES

RNG_SEED = 42


def _clip_nonneg(arr):
    return np.clip(arr, 0, None)


def generate_synthetic_dataset(n_per_class: int = 300, seed: int = RNG_SEED) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    rows = []

    def sample(mean_dict, n):
        data = {}
        for feat in FEATURE_NAMES:
            mu, sigma = mean_dict.get(feat, (1.0, 1.0))
            data[feat] = _clip_nonneg(rng.normal(mu, sigma, n))
        return pd.DataFrame(data)

    # Class-conditional feature means/std -- (mean, std) per feature.
    # These encode rough behavioral intuition, not measured ground truth.
    profiles = {
        "Normal": {
            "failed_login_attempts": (1, 1), "unique_source_ips": (2, 1),
            "bytes_transferred": (5, 3), "encrypted_file_ops": (0, 0.3),
            "suspicious_process_count": (0, 0.3), "night_time_event_ratio": (0.05, 0.05),
            "sensitive_file_access": (0, 0.3), "outbound_connections": (3, 2),
            "avg_cpu_usage": (20, 8), "event_count": (50, 20),
        },
        "Malware": {
            "failed_login_attempts": (2, 2), "unique_source_ips": (3, 2),
            "bytes_transferred": (10, 5), "encrypted_file_ops": (1, 1),
            "suspicious_process_count": (5, 2), "night_time_event_ratio": (0.3, 0.15),
            "sensitive_file_access": (2, 1.5), "outbound_connections": (8, 4),
            "avg_cpu_usage": (55, 15), "event_count": (80, 30),
        },
        "Ransomware": {
            "failed_login_attempts": (2, 2), "unique_source_ips": (2, 1),
            "bytes_transferred": (15, 6), "encrypted_file_ops": (40, 12),
            "suspicious_process_count": (6, 2), "night_time_event_ratio": (0.45, 0.15),
            "sensitive_file_access": (10, 4), "outbound_connections": (6, 3),
            "avg_cpu_usage": (80, 10), "event_count": (150, 40),
        },
        "Phishing": {
            "failed_login_attempts": (4, 2), "unique_source_ips": (2, 1),
            "bytes_transferred": (3, 2), "encrypted_file_ops": (0, 0.3),
            "suspicious_process_count": (1, 1), "night_time_event_ratio": (0.15, 0.1),
            "sensitive_file_access": (3, 2), "outbound_connections": (4, 2),
            "avg_cpu_usage": (25, 10), "event_count": (40, 15),
        },
        "Brute Force": {
            "failed_login_attempts": (60, 20), "unique_source_ips": (1.5, 1),
            "bytes_transferred": (1, 1), "encrypted_file_ops": (0, 0.2),
            "suspicious_process_count": (0.5, 0.5), "night_time_event_ratio": (0.4, 0.2),
            "sensitive_file_access": (0.5, 0.5), "outbound_connections": (2, 1),
            "avg_cpu_usage": (30, 10), "event_count": (200, 60),
        },
        "Data Exfiltration": {
            "failed_login_attempts": (2, 1.5), "unique_source_ips": (3, 2),
            "bytes_transferred": (500, 150), "encrypted_file_ops": (1, 1),
            "suspicious_process_count": (2, 1.5), "night_time_event_ratio": (0.5, 0.2),
            "sensitive_file_access": (15, 5), "outbound_connections": (25, 8),
            "avg_cpu_usage": (40, 12), "event_count": (100, 30),
        },
    }

    for label, profile in profiles.items():
        df = sample(profile, n_per_class)
        df["attack_type"] = label
        rows.append(df)

    dataset = pd.concat(rows, ignore_index=True)
    dataset = dataset.sample(frac=1, random_state=seed).reset_index(drop=True)
    return dataset[FEATURE_NAMES + ["attack_type"]]
