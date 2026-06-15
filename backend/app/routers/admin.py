"""
Admin router — bulk MP3 import, file validation, import reports.
All endpoints require authentication.
"""
import os
import shutil
import uuid
import logging
from typing import List, Optional
from fastapi import APIRouter, Depends, File, UploadFile, Form, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.song import Song
from app.models.user import User
from app.deps import get_current_user
from app.config import settings
from app.utils.storage import songs_directory, relative_song_path, resolve_song_path
from app.schemas.song import SongResponse
from app.redis_client import redis_client

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/admin", tags=["Admin"])


def _extract_metadata(absolute_path: str) -> dict:
    """
    Extract title, artist, album, genre, duration from an MP3 or WAV file.
    Falls back gracefully if mutagen is unavailable or tags are missing.
    Returns a dict with keys: title, artist, album, genre, duration.
    """
    info = {"title": None, "artist": None, "album": None, "genre": None, "duration": 0}

    # --- Try mutagen for real MP3 metadata ---
    try:
        from mutagen.easyid3 import EasyID3
        from mutagen.mp3 import MP3 as MutagenMP3
        import mutagen

        audio = MutagenMP3(absolute_path)
        info["duration"] = int(audio.info.length) if audio.info.length else 0

        try:
            tags = EasyID3(absolute_path)
            info["title"]  = (tags.get("title",  [None])[0] or "").strip() or None
            info["artist"] = (tags.get("artist", [None])[0] or "").strip() or None
            info["album"]  = (tags.get("album",  [None])[0] or "").strip() or None
            info["genre"]  = (tags.get("genre",  [None])[0] or "").strip() or None
        except mutagen.id3.ID3NoHeaderError:
            pass  # no ID3 tags — fallback to filename

    except Exception:
        pass

    # --- Fallback: WAV duration via wave module ---
    if info["duration"] == 0:
        try:
            import wave, io
            with open(absolute_path, "rb") as f:
                raw = f.read(4)
            if raw[:4] == b"RIFF":
                import wave
                with wave.open(absolute_path, "rb") as wf:
                    info["duration"] = int(wf.getnframes() / wf.getframerate())
        except Exception:
            pass

    return info


def _filename_to_title(filename: str) -> str:
    """Convert a filename to a human-readable title."""
    name = os.path.splitext(filename)[0]
    return name.replace("_", " ").replace("-", " ").strip()


# ── Startup file validation (called from main.py lifespan) ──────────────────

def validate_and_clean_songs(db: Session) -> dict:
    """
    Called at startup.  Checks every song in the DB has a physical file.
    Removes DB records whose files are gone.
    Returns a summary dict.
    """
    songs = db.query(Song).all()
    ok, removed, missing = [], [], []

    for song in songs:
        path = resolve_song_path(song.file_path)
        if path and os.path.isfile(path):
            ok.append(song.id)
        else:
            missing.append({"id": song.id, "title": song.title, "path": song.file_path})
            db.delete(song)
            removed.append(song.id)

    if removed:
        db.commit()
        redis_client.delete("search_all")
        logger.warning(
            f"Startup validation: removed {len(removed)} broken song references — IDs {removed}"
        )

    return {"ok": len(ok), "removed": len(removed), "missing": missing}


# ── GET /api/admin/import-report ────────────────────────────────────────────

@router.get("/import-report")
def import_report(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Returns a full audit of every song in the DB and every file in uploads/songs/.
    Highlights mismatches, missing files, and unimported files.
    """
    songs_dir = songs_directory()
    all_files = {
        f for f in os.listdir(songs_dir)
        if f.lower().endswith((".mp3", ".wav"))
    }

    songs = db.query(Song).order_by(Song.id).all()

    db_report = []
    tracked_files = set()
    for s in songs:
        path = resolve_song_path(s.file_path)
        exists = path and os.path.isfile(path)
        size_kb = round(os.path.getsize(path) / 1024) if exists else 0
        fname = os.path.basename(s.file_path)
        tracked_files.add(fname)
        db_report.append({
            "id":        s.id,
            "title":     s.title,
            "artist":    s.artist,
            "genre":     s.genre,
            "duration":  s.duration,
            "file_path": s.file_path,
            "file_kb":   size_kb,
            "exists":    exists,
            "status":    "ok" if exists else "missing_file",
        })

    unimported = sorted(all_files - tracked_files)

    return {
        "db_songs":      db_report,
        "unimported_files": unimported,
        "summary": {
            "total_db":      len(songs),
            "ok":            sum(1 for r in db_report if r["status"] == "ok"),
            "missing_files": sum(1 for r in db_report if r["status"] == "missing_file"),
            "unimported":    len(unimported),
        },
    }


# ── POST /api/admin/bulk-import ─────────────────────────────────────────────

@router.post("/bulk-import")
def bulk_import(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Scans backend/uploads/songs/ and imports every MP3/WAV that isn't already
    in the database.  Extracts metadata from ID3 tags (mutagen); falls back to
    filename when tags are absent.
    """
    songs_dir = songs_directory()
    existing_paths = {s.file_path for s in db.query(Song.file_path).all()}

    imported, skipped, failed = [], [], []

    for filename in sorted(os.listdir(songs_dir)):
        if not filename.lower().endswith((".mp3", ".wav")):
            continue

        stored_path = relative_song_path(filename)
        if stored_path in existing_paths:
            skipped.append(filename)
            continue

        absolute_path = os.path.join(songs_dir, filename)

        try:
            meta = _extract_metadata(absolute_path)

            title   = meta["title"]  or _filename_to_title(filename)
            artist  = meta["artist"] or "Unknown Artist"
            album   = meta["album"]
            genre   = meta["genre"]  or "Unknown"
            duration = meta["duration"] or 1

            song = Song(
                title=title,
                artist=artist,
                album=album,
                genre=genre,
                duration=duration,
                file_path=stored_path,
                cover_image=None,
                uploaded_by=None,
            )
            db.add(song)
            db.flush()
            imported.append({"id": song.id, "title": title, "artist": artist,
                             "duration": duration, "file": filename})

        except Exception as e:
            failed.append({"file": filename, "error": str(e)})
            logger.error(f"bulk-import failed for {filename}: {e}")

    if imported:
        db.commit()
        redis_client.delete("search_all")

    return {
        "imported": imported,
        "skipped":  skipped,
        "failed":   failed,
        "summary": {
            "imported": len(imported),
            "skipped":  len(skipped),
            "failed":   len(failed),
        },
    }


# ── POST /api/admin/upload ───────────────────────────────────────────────────

@router.post("/upload", response_model=SongResponse, status_code=status.HTTP_201_CREATED)
def admin_upload(
    title:   Optional[str] = Form(None),
    artist:  Optional[str] = Form(None),
    genre:   Optional[str] = Form(None),
    album:   Optional[str] = Form(None),
    file:    UploadFile     = File(...),
    cover:   Optional[UploadFile] = File(None),
    db:      Session        = Depends(get_db),
    current_user: User      = Depends(get_current_user),
):
    """
    Upload a single MP3 with optional metadata and cover image.
    If title/artist are omitted, they are read from ID3 tags or filename.
    """
    orig_name = (file.filename or "track.mp3").lower()
    if not (orig_name.endswith(".mp3") or orig_name.endswith(".wav")):
        raise HTTPException(status_code=400, detail="Only .mp3 or .wav files are accepted.")

    ext = os.path.splitext(orig_name)[1] or ".mp3"
    unique_name = f"{uuid.uuid4().hex}{ext}"
    songs_dir   = songs_directory()
    abs_path    = os.path.join(songs_dir, unique_name)
    stored_path = relative_song_path(unique_name)

    try:
        with open(abs_path, "wb") as buf:
            shutil.copyfileobj(file.file, buf)
    except OSError as e:
        raise HTTPException(status_code=500, detail=f"Failed to save file: {e}")

    # Extract metadata from the file
    meta = _extract_metadata(abs_path)

    final_title   = (title  or "").strip() or meta["title"]  or _filename_to_title(file.filename or unique_name)
    final_artist  = (artist or "").strip() or meta["artist"] or "Unknown Artist"
    final_album   = (album  or "").strip() or meta["album"]  or None
    final_genre   = (genre  or "").strip() or meta["genre"]  or "Unknown"
    final_duration = meta["duration"] or 1

    # Optional cover image
    cover_path = None
    if cover and cover.filename:
        covers_dir = os.path.join(settings.UPLOAD_DIR, "covers")
        os.makedirs(covers_dir, exist_ok=True)
        cover_ext  = os.path.splitext(cover.filename or "")[1].lower() or ".jpg"
        cover_name = f"{uuid.uuid4().hex}{cover_ext}"
        with open(os.path.join(covers_dir, cover_name), "wb") as buf:
            shutil.copyfileobj(cover.file, buf)
        cover_path = f"covers/{cover_name}"

    song = Song(
        title=final_title,
        artist=final_artist,
        album=final_album,
        genre=final_genre,
        duration=final_duration,
        file_path=stored_path,
        cover_image=cover_path,
        uploaded_by=current_user.id,
    )
    db.add(song)
    db.commit()
    db.refresh(song)
    redis_client.delete("search_all")
    return song


# ── DELETE /api/admin/songs/{song_id} ───────────────────────────────────────

@router.delete("/songs/{song_id}")
def admin_delete_song(
    song_id: int,
    delete_file: bool = False,
    db:      Session  = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Admin delete: can remove any song (including demo songs with uploaded_by=NULL).
    Pass ?delete_file=true to also remove the audio file from disk.
    """
    song = db.query(Song).filter(Song.id == song_id).first()
    if not song:
        raise HTTPException(status_code=404, detail="Song not found.")

    if delete_file:
        abs_path = resolve_song_path(song.file_path)
        if abs_path and os.path.isfile(abs_path):
            try:
                os.remove(abs_path)
            except OSError as e:
                logger.warning(f"Could not delete file {abs_path}: {e}")

    db.delete(song)
    db.commit()
    redis_client.delete("search_all")
    return {"detail": f"Song '{song.title}' deleted.", "id": song_id}


# ── DELETE /api/admin/clear-demos ───────────────────────────────────────────

@router.delete("/clear-demos")
def clear_demo_songs(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Remove all demo songs (uploaded_by IS NULL) from the database."""
    demos = db.query(Song).filter(Song.uploaded_by == None).all()  # noqa: E711
    count = len(demos)
    for d in demos:
        db.delete(d)
    db.commit()
    redis_client.delete("search_all")
    return {"detail": f"Removed {count} demo songs.", "count": count}
