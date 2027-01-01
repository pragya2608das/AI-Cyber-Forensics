"""
Demo mode helpers. Generates realistic *synthetic* sample evidence
files (CSV logs) an investigator can download and re-upload to see
the full pipeline work without needing a real forensic dataset.
All output is clearly labeled as demo/synthetic.
"""
import os
import uuid
import numpy as np
import pandas as pd
from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse

from app.core.config import settings
from app.core.security import get_current_user
from app.ml.synthetic_data import generate_synthetic_dataset

router = APIRouter(prefix="/api/demo", tags=["Demo"])

DEMO_DIR = os.path.join(settings.UPLOAD_DIR, "..", "demo_samples")
os.makedirs(DEMO_DIR, exist_ok=True)

SCENARIOS = {
    "ransomware": {
        "rows": 60, "failed_pct": 0.05, "encrypt_terms": True, "night": True,
    },
    "brute_force": {
        "rows": 200, "failed_pct": 0.85, "encrypt_terms": False, "night": True,
    },
    "normal": {
        "rows": 50, "failed_pct": 0.02, "encrypt_terms": False, "night": False,
    },
}


@router.get("/scenarios")
def list_scenarios(current_user: dict = Depends(get_current_user)):
    return {"available_scenarios": list(SCENARIOS.keys()), "note": "All demo files are SYNTHETIC."}


@router.get("/sample/{scenario}")
def download_sample(scenario: str, current_user: dict = Depends(get_current_user)):
    scenario = scenario.lower()
    cfg = SCENARIOS.get(scenario, SCENARIOS["normal"])
    rng = np.random.default_rng(int(uuid.uuid4().int % (2**31)))

    n = cfg["rows"]
    hours = rng.integers(0, 4, n) if cfg["night"] else rng.integers(6, 22, n)
    statuses = rng.choice(
        ["success", "failed"], n, p=[1 - cfg["failed_pct"], cfg["failed_pct"]]
    )
    ips = [f"10.0.{rng.integers(0,255)}.{rng.integers(0,255)}" for _ in range(n)]
    processes = ["explorer.exe", "chrome.exe", "svchost.exe"]
    if cfg["encrypt_terms"]:
        processes += ["file_encrypt.dll", "ransom_note.exe"]

    df = pd.DataFrame({
        "timestamp": [f"2026-08-13T{h:02d}:{rng.integers(0,59):02d}:00Z" for h in hours],
        "source_ip": ips,
        "status": statuses,
        "process_name": rng.choice(processes, n),
        "bytes": rng.integers(100, 500000, n),
        "cpu_percent": rng.integers(5, 95, n),
    })

    filename = f"demo_{scenario}_sample.csv"
    path = os.path.join(DEMO_DIR, filename)
    df.to_csv(path, index=False)
    return FileResponse(path, media_type="text/csv", filename=filename)
