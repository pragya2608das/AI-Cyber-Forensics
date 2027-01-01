"""
Anomaly detection using an autoencoder neural network.

The autoencoder is a small feed-forward network (scikit-learn's
MLPRegressor, trained to reproduce its own input through a narrow
bottleneck layer). It is trained only on the "Normal" class of the
synthetic dataset, so it reconstructs normal behavior well and unusual
behavior poorly. Evidence whose reconstruction error exceeds a
threshold learned from the normal data is flagged as anomalous.
"""
from typing import Dict

import numpy as np
from sklearn.neural_network import MLPRegressor
from sklearn.preprocessing import StandardScaler

from app.ml.model_utils import FEATURE_NAMES, save_model, load_model
from app.ml.synthetic_data import generate_synthetic_dataset

MODEL_FILE = "anomaly_autoencoder.joblib"


def _reconstruction_error(bundle: Dict, x: np.ndarray) -> np.ndarray:
    """Mean squared reconstruction error per sample, in scaled feature space."""
    scaled = bundle["scaler"].transform(x)
    rebuilt = bundle["model"].predict(scaled)
    return np.mean((scaled - rebuilt) ** 2, axis=1)


def train_anomaly_model(contamination: float = 0.15, seed: int = 42) -> Dict:
    dataset = generate_synthetic_dataset(n_per_class=300, seed=seed)
    normal = dataset[dataset["attack_type"] == "Normal"][FEATURE_NAMES].values

    scaler = StandardScaler().fit(normal)
    scaled = scaler.transform(normal)

    # 10 features -> 8 -> 4 (bottleneck) -> 8 -> 10
    model = MLPRegressor(
        hidden_layer_sizes=(8, 4, 8), activation="tanh", solver="adam",
        learning_rate_init=0.005, max_iter=2000, n_iter_no_change=50,
        random_state=seed,
    )
    model.fit(scaled, scaled)

    bundle = {"model": model, "scaler": scaler}
    # Set the threshold on normal samples NOT used for training, so it isn't
    # biased low. `contamination` = share of those allowed above it.
    calibration = generate_synthetic_dataset(n_per_class=1000, seed=seed + 1)
    held_out = calibration[calibration["attack_type"] == "Normal"][FEATURE_NAMES].values
    errors = _reconstruction_error(bundle, held_out)
    bundle["threshold"] = float(np.quantile(errors, 1 - contamination))

    save_model(bundle, MODEL_FILE)
    return bundle


def get_anomaly_model() -> Dict:
    bundle = load_model(MODEL_FILE)
    if bundle is None:
        bundle = train_anomaly_model()
    return bundle


def detect_anomaly(features: Dict[str, float]) -> Dict:
    bundle = get_anomaly_model()
    x = np.array([[features.get(f, 0.0) for f in FEATURE_NAMES]])

    error = float(_reconstruction_error(bundle, x)[0])
    threshold = bundle["threshold"]
    is_anomaly = error > threshold

    # Map the error to a 0-100 "anomaly score" on a log scale:
    # 50 = exactly at the threshold, +/-8 per 10x change in error.
    ratio = max(error, 1e-12) / threshold
    anomaly_score = float(np.clip(50 + 8 * np.log10(ratio), 0, 100))

    return {
        "is_anomaly": is_anomaly,
        "result": "SUSPICIOUS" if is_anomaly else "NORMAL",
        "anomaly_score": round(anomaly_score, 2),
        "reconstruction_error": round(error, 4),
        "model": "Autoencoder (scikit-learn MLPRegressor)",
    }
