"""
Attack classification using XGBoost (XGBClassifier).

Trained on the documented synthetic dataset (see synthetic_data.py)
since no real labeled forensic dataset is available in this
environment. Predictions and probabilities returned to the API are
the model's actual output -- nothing here is hardcoded.
"""
from typing import Dict

import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, precision_recall_fscore_support
from sklearn.preprocessing import LabelEncoder
from sklearn.utils.class_weight import compute_sample_weight
from xgboost import XGBClassifier

from app.ml.model_utils import FEATURE_NAMES, ATTACK_CLASSES, save_model, load_model
from app.ml.synthetic_data import generate_synthetic_dataset

MODEL_FILE = "attack_xgboost.joblib"
METRICS_FILE = "attack_classifier_metrics.joblib"


def train_attack_classifier(seed: int = 42) -> Dict:
    dataset = generate_synthetic_dataset(n_per_class=300, seed=seed)
    X = dataset[FEATURE_NAMES].values
    y = dataset["attack_type"].values

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=seed, stratify=y
    )

    # XGBoost needs integer labels; the encoder maps them back to class names.
    encoder = LabelEncoder().fit(y)

    model = XGBClassifier(
        n_estimators=250, max_depth=4, learning_rate=0.05,
        subsample=0.8, colsample_bytree=0.8, objective="multi:softprob",
        random_state=seed,
    )
    model.fit(
        X_train, encoder.transform(y_train),
        sample_weight=compute_sample_weight("balanced", y_train),
    )

    y_pred = encoder.inverse_transform(model.predict(X_test))
    acc = accuracy_score(y_test, y_pred)
    precision, recall, f1, _ = precision_recall_fscore_support(
        y_test, y_pred, average="macro", zero_division=0
    )

    metrics = {
        "accuracy": round(float(acc), 4),
        "precision_macro": round(float(precision), 4),
        "recall_macro": round(float(recall), 4),
        "f1_macro": round(float(f1), 4),
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
        "classes": encoder.classes_.tolist(),
        "note": "Computed via train/test split on SYNTHETIC demo data. "
                "Not representative of real-world forensic accuracy.",
    }

    save_model({"model": model, "classes": encoder.classes_.tolist()}, MODEL_FILE)
    save_model(metrics, METRICS_FILE)
    return metrics


def get_attack_model() -> Dict:
    """Returns {"model": XGBClassifier, "classes": [class names]}."""
    bundle = load_model(MODEL_FILE)
    if bundle is None:
        train_attack_classifier()
        bundle = load_model(MODEL_FILE)
    return bundle


def get_training_metrics() -> Dict:
    metrics = load_model(METRICS_FILE)
    if metrics is None:
        metrics = train_attack_classifier()
    return metrics


def classify_attack(features: Dict[str, float]) -> Dict:
    bundle = get_attack_model()
    model, classes = bundle["model"], bundle["classes"]
    x = np.array([[features.get(f, 0.0) for f in FEATURE_NAMES]])

    probabilities = model.predict_proba(x)[0]
    prediction = classes[int(np.argmax(probabilities))]

    class_probs = {
        cls: round(float(p) * 100, 2)
        for cls, p in zip(classes, probabilities)
    }
    # sort descending by probability
    class_probs = dict(sorted(class_probs.items(), key=lambda kv: kv[1], reverse=True))
    confidence = class_probs[prediction]

    return {
        "attack_type": prediction,
        "confidence": confidence,
        "class_probabilities": class_probs,
        "model": "XGBClassifier (XGBoost)",
    }
