import os
from typing import List, Optional
from fastapi import APIRouter, Depends, File, UploadFile, Form, Header, Request, status, HTTPException
from fastapi.responses import StreamingResponse, RedirectResponse
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.song import Song
from app.models.user import User
from app.schemas.song import SongResponse
from app.deps import get_current_user
from app.services.song_service import SongService

router = APIRouter(prefix="/songs", tags=["Songs"])
search_router = APIRouter(prefix="/search", tags=["Search"])

@router.post("/upload", response_model=SongResponse, status_code=status.HTTP_201_CREATED)
def upload_song(
    title: str = Form(...),
    artist: str = Form(...),
    genre: str = Form(...),
    album: Optional[str] = Form(None),
    duration: int = Form(...),
    file: UploadFile = File(...),
    cover: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Uploads a track and registers metadata.
    """
    return SongService.upload_song(db, title, artist, genre, album, duration, file, current_user, cover)


@router.get("/trending", response_model=List[SongResponse])
def get_trending_songs(db: Session = Depends(get_db)):
    return SongService.get_trending_songs(db)


@router.get("/recently-played", response_model=List[SongResponse])
def get_recently_played(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return SongService.get_recently_played(db, current_user)


@router.get("", response_model=List[SongResponse])
def get_all_songs(db: Session = Depends(get_db)):
    """
    Lists all tracks.
    """
    return SongService.get_all_songs(db)


@router.get("/{song_id}", response_model=SongResponse)
def get_song(song_id: int, db: Session = Depends(get_db)):
    """
    Fetches a single track metadata.
    """
    return SongService.get_song(db, song_id)


@router.delete("/{song_id}")
def delete_song(
    song_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Deletes a track and its local audio file.
    """
    return SongService.delete_song(db, song_id, current_user)


@router.post("/{song_id}/play")
def record_song_play(
    song_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Logs track listen in database.
    """
    return SongService.record_play(db, song_id, current_user)


# Search Router Endpoint
@search_router.get("", response_model=List[SongResponse])
def search_songs(
    q: str = "",
    type: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """
    Searches tracks by title, artist, or genre.
    """
    return SongService.search_songs(db, q, type)


# HTTP Byte-Range Audio Streaming Helpers and Endpoint
def get_range_params(range_header: str, file_size: int):
    if not range_header or not range_header.startswith("bytes="):
        return 0, file_size - 1

    try:
        range_val = range_header.split("=")[1]
        start_str, end_str = range_val.split("-")
        start = int(start_str) if start_str else 0
        end = int(end_str) if end_str else file_size - 1
        
        if start >= file_size:
            start = file_size - 1
        if end >= file_size:
            end = file_size - 1
        return start, end
    except Exception:
        return 0, file_size - 1


def chunk_generator(file_path: str, start: int, end: int, chunk_size: int = 1024 * 16):
    with open(file_path, "rb") as f:
        f.seek(start)
        bytes_left = end - start + 1
        while bytes_left > 0:
            read_size = min(chunk_size, bytes_left)
            data = f.read(read_size)
            if not data:
                break
            bytes_left -= len(data)
            yield data


@router.get("/{song_id}/play-url")
def get_play_url(song_id: int, db: Session = Depends(get_db)):
    """
    Returns a short-lived playable URL for the audio player.
    Supabase tracks receive a signed URL. Legacy local files keep the stream endpoint.
    """
    song = SongService.get_song(db, song_id)
    signed = SongService.playable_url(song)
    if signed:
        return {"url": signed, "song_id": song.id}
    return {"url": f"/api/songs/{song.id}/stream", "song_id": song.id, "local": True}


@router.get("/{song_id}/stream")
def stream_song(
    song_id: int,
    request: Request,
    range: Optional[str] = Header(None),
    db: Session = Depends(get_db)
):
    """
    Streams audio supporting HTTP Byte-Range seek operations.
    Supabase files redirect to a signed URL so the browser can request ranges from storage.
    """
    song = SongService.get_song(db, song_id)
    if song.file_path and not os.path.exists(song.file_path):
        signed = SongService.playable_url(song)
        if signed:
            return RedirectResponse(url=signed, status_code=307)
        raise HTTPException(status_code=404, detail="Audio file is unavailable")
    if not song.file_path or not os.path.exists(song.file_path):
        raise HTTPException(status_code=404, detail="Audio file not found on disk")

    file_size = os.path.getsize(song.file_path)
    start, end = get_range_params(range, file_size)

    headers = {
        "Content-Range": f"bytes {start}-{end}/{file_size}",
        "Accept-Ranges": "bytes",
        "Content-Length": str(end - start + 1),
        "Content-Type": "audio/mpeg",
    }

    return StreamingResponse(
        chunk_generator(song.file_path, start, end),
        status_code=206 if range else 200,
        headers=headers
    )
