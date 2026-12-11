from fastapi import APIRouter, Depends, File, UploadFile, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.user import User
from app.schemas.user import (
    UserCreate,
    UserResponse,
    UserUpdate,
    ChangePasswordRequest,
    UserStatsResponse,
    Token,
)
from app.services.auth_service import AuthService
from app.deps import get_current_user
from app.services import supabase_storage

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(user_in: UserCreate, db: Session = Depends(get_db)):
    return AuthService.register_user(db, user_in)


@router.post("/login", response_model=Token)
def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    return AuthService.authenticate_user(db, form_data.username, form_data.password)


@router.get("/me", response_model=UserResponse)
def read_users_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.put("/profile", response_model=UserResponse)
def update_profile(
    updates: UserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return AuthService.update_profile(db, current_user, updates)


@router.post("/profile/picture", response_model=UserResponse)
def upload_profile_picture(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    image_bytes = supabase_storage.read_upload(file, supabase_storage.MAX_IMAGE_BYTES)
    ext = supabase_storage.validate_image(file.filename or "", file.content_type)
    storage_path = supabase_storage.unique_path(f"avatars/{current_user.id}", ext)
    storage_path = supabase_storage.upload_bytes(
        storage_path,
        image_bytes,
        file.content_type or "image/jpeg",
    )

    old_path = current_user.profile_picture
    current_user.profile_picture = storage_path
    db.commit()
    db.refresh(current_user)

    if old_path and old_path != storage_path:
        supabase_storage.delete_object(old_path)

    return current_user


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return AuthService.change_password(db, current_user, payload)


@router.get("/stats", response_model=UserStatsResponse)
def get_user_stats(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return AuthService.get_user_stats(db, current_user)
