from pydantic import BaseModel, EmailStr, field_serializer
from datetime import datetime
from typing import Optional


class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    user_id: Optional[int] = None


class UserBase(BaseModel):
    username: str
    email: EmailStr


class UserCreate(UserBase):
    password: str
    full_name: Optional[str] = None


class UserUpdate(BaseModel):
    username: Optional[str] = None
    email: Optional[EmailStr] = None
    full_name: Optional[str] = None
    bio: Optional[str] = None


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class UserResponse(UserBase):
    id: int
    full_name: Optional[str] = None
    bio: Optional[str] = None
    profile_picture: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True

    @field_serializer("profile_picture")
    def serialize_profile_picture(self, value: Optional[str]) -> Optional[str]:
        from app.services.supabase_storage import present_media
        return present_media(value)


class UserStatsResponse(BaseModel):
    playlists_created: int
    songs_uploaded: int
    recently_played: int
