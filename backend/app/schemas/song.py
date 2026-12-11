from pydantic import BaseModel, field_serializer
from datetime import datetime
from typing import List, Optional

class SongResponse(BaseModel):
    id: int
    title: str
    artist: str
    album: Optional[str] = None
    genre: str
    duration: int
    cover_image: Optional[str] = None
    uploaded_by: Optional[int] = None
    created_at: datetime

    class Config:
        from_attributes = True

    @field_serializer("cover_image")
    def serialize_cover_image(self, value: Optional[str]) -> Optional[str]:
        from app.services.supabase_storage import present_media
        return present_media(value)

class PlaylistCreate(BaseModel):
    name: str
    description: Optional[str] = None

class PlaylistUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None

class PlaylistResponse(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    user_id: int
    created_at: datetime
    songs: List[SongResponse] = []

    class Config:
        from_attributes = True

class PlaylistAddSong(BaseModel):
    song_id: int

class ListeningHistoryCreate(BaseModel):
    song_id: int

class ListeningHistoryResponse(BaseModel):
    id: int
    user_id: int
    song_id: int
    played_at: datetime
    song: SongResponse

    class Config:
        from_attributes = True
