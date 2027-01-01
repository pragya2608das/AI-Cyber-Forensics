from fastapi import APIRouter, HTTPException, Depends, status

from app.core.schemas import UserRegister, UserLogin, Token, UserOut
from app.core.database import users_collection, log_audit
from app.core.security import (
    hash_password, verify_password, create_access_token, get_current_user
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

VALID_ROLES = {"investigator", "admin", "analyst"}


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegister):
    if users_collection.find_one({"username": payload.username}):
        raise HTTPException(status_code=400, detail="Username already registered")
    if users_collection.find_one({"email": payload.email}):
        raise HTTPException(status_code=400, detail="Email already registered")

    role = payload.role if payload.role in VALID_ROLES else "investigator"

    users_collection.insert_one({
        "username": payload.username,
        "email": payload.email,
        "full_name": payload.full_name,
        "role": role,
        "hashed_password": hash_password(payload.password),
    })
    log_audit("user_register", payload.username)
    return UserOut(username=payload.username, email=payload.email,
                    full_name=payload.full_name, role=role)


@router.post("/login", response_model=Token)
def login(payload: UserLogin):
    user = users_collection.find_one({"username": payload.username})
    if not user or not verify_password(payload.password, user.get("hashed_password", "")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
        )
    token = create_access_token({"sub": user["username"], "role": user.get("role", "investigator")})
    log_audit("user_login", payload.username)
    return Token(access_token=token)


@router.get("/me", response_model=UserOut)
def me(current_user: dict = Depends(get_current_user)):
    return UserOut(
        username=current_user["username"],
        email=current_user["email"],
        full_name=current_user.get("full_name"),
        role=current_user.get("role", "investigator"),
    )
