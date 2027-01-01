"""Pydantic schemas shared across routes."""
from typing import Optional, List, Any, Dict
from pydantic import BaseModel, EmailStr, Field


# ---- Auth ----
class UserRegister(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    email: EmailStr
    password: str = Field(min_length=8)
    full_name: Optional[str] = None
    role: str = "investigator"


class UserLogin(BaseModel):
    username: str
    password: str


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    username: str
    email: str
    full_name: Optional[str] = None
    role: str = "investigator"


# ---- Cases ----
class CaseCreate(BaseModel):
    title: str
    description: Optional[str] = None


# ---- Evidence ----
class VerifyResult(BaseModel):
    evidence_id: str
    file_name: str
    original_hash: str
    current_hash: str
    integrity_status: str  # "VERIFIED" | "TAMPERED" | "MISSING"


class AnalyzeRequest(BaseModel):
    case_id: Optional[str] = None


# ---- Investigations ----
class NotesUpdate(BaseModel):
    notes: str = Field(default="", max_length=10000)
