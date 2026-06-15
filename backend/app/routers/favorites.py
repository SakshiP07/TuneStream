from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.user import User
from app.models.song import Song
from app.schemas.song import SongResponse
from app.deps import get_current_user

router = APIRouter(prefix="/favorites", tags=["Favorites"])


@router.get("", response_model=List[SongResponse])
def list_favorites(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return current_user.favorites


@router.post("/{song_id}")
def add_favorite(
    song_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    song = db.query(Song).filter(Song.id == song_id).first()
    if not song:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Song not found.")
    if song not in current_user.favorites:
        current_user.favorites.append(song)
        db.commit()
    return {"detail": "Song added to favorites."}


@router.delete("/{song_id}")
def remove_favorite(
    song_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    song = db.query(Song).filter(Song.id == song_id).first()
    if not song:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Song not found.")
    if song in current_user.favorites:
        current_user.favorites.remove(song)
        db.commit()
    return {"detail": "Song removed from favorites."}
