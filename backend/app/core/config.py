"""
Central configuration for the AI Cyber Forensics platform.
All values are overridable via environment variables / .env file.
"""
from pydantic_settings import BaseSettings, SettingsConfigDict
from pathlib import Path


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # App
    APP_NAME: str = "AI Cyber Forensics Platform"
    ENV: str = "development"
    DEMO_MODE: bool = True

    # Security
    SECRET_KEY: str = "CHANGE_ME_IN_PRODUCTION_this_is_a_dev_only_secret_key_1234567890"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 12  # 12 hours

    # Database
    MONGO_URI: str = "mongodb://localhost:27017"
    MONGO_DB_NAME: str = "cyber_forensics"

    # File upload
    UPLOAD_DIR: str = str(Path(__file__).resolve().parents[2] / "uploads")
    MAX_UPLOAD_SIZE_MB: int = 50
    ALLOWED_EXTENSIONS: tuple = (
        ".csv", ".log", ".txt", ".json", ".pcap", ".evtx", ".zip"
    )

    # ML models
    MODEL_DIR: str = str(Path(__file__).resolve().parents[2] / "models_store")

    # CORS
    CORS_ORIGINS: list = ["http://localhost:5173", "http://127.0.0.1:5173"]


settings = Settings()

# Ensure required directories exist at import time
Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
Path(settings.MODEL_DIR).mkdir(parents=True, exist_ok=True)
