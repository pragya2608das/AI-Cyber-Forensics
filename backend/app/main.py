from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import db_manager
from app.routes import auth, evidence, cases, reports, dashboard, demo, investigations
from app.ml.attack_classifier import get_attack_model
from app.ml.anomaly_detector import get_anomaly_model

app = FastAPI(
    title=settings.APP_NAME,
    description="AI-Based Cyber Forensics, Attack Classification & Reporting Platform",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(evidence.router)
app.include_router(cases.router)
app.include_router(investigations.router)
app.include_router(reports.router)
app.include_router(dashboard.router)
app.include_router(demo.router)


@app.on_event("startup")
def startup_event():
    # Ensure ML models exist (trains on synthetic data if not already trained/cached)
    get_attack_model()
    get_anomaly_model()


@app.get("/")
def root():
    return {
        "app": settings.APP_NAME,
        "status": "running",
        "demo_mode": settings.DEMO_MODE,
        "database": db_manager.status(),
    }


@app.get("/api/health")
def health():
    return {"status": "ok", "database": db_manager.status()}
