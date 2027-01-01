"""
Explainable AI using SHAP's TreeExplainer against the actual trained
XGBoost classifier. Values returned are real SHAP outputs for the
specific input sample -- nothing is fabricated. If SHAP computation
fails for any reason, we say so explicitly rather than inventing
numbers.
"""
from typing import Dict

import numpy as np
import shap

from app.ml.model_utils import FEATURE_NAMES
from app.ml.attack_classifier import get_attack_model


def explain_prediction(features: Dict[str, float], predicted_class: str) -> Dict:
    bundle = get_attack_model()
    model = bundle["model"]
    x = np.array([[features.get(f, 0.0) for f in FEATURE_NAMES]])

    try:
        explainer = shap.TreeExplainer(model)
        shap_values = explainer.shap_values(x)

        # shap_values shape handling: newer SHAP returns array of shape
        # (n_samples, n_features, n_classes) for multiclass models; older
        # versions return a list of per-class arrays.
        class_list = bundle["classes"]
        class_idx = class_list.index(predicted_class) if predicted_class in class_list else 0

        if isinstance(shap_values, list):
            values_for_class = shap_values[class_idx][0]
        elif shap_values.ndim == 3:
            values_for_class = shap_values[0, :, class_idx]
        else:
            values_for_class = shap_values[0]

        contributions = [
            {"feature": feat, "impact": round(float(val), 4)}
            for feat, val in zip(FEATURE_NAMES, values_for_class)
        ]
        contributions.sort(key=lambda c: abs(c["impact"]), reverse=True)

        total_abs = sum(abs(c["impact"]) for c in contributions) or 1.0
        for c in contributions:
            c["impact_percent"] = round(abs(c["impact"]) / total_abs * 100, 1)
            c["direction"] = "increases" if c["impact"] > 0 else "decreases"

        return {
            "method": "SHAP TreeExplainer",
            "predicted_class": predicted_class,
            "top_features": contributions[:6],
            "success": True,
        }
    except Exception as e:
        return {
            "method": "SHAP TreeExplainer",
            "predicted_class": predicted_class,
            "top_features": [],
            "success": False,
            "error": f"SHAP explanation could not be computed: {e}",
        }
