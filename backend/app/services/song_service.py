import os
import json
from typing import List, Optional
from sqlalchemy.orm import Session
from fastapi import HTTPException, status, UploadFile
from app.models.song import Song
from sqlalchemy import func, desc
from app.models.user import ListeningHistory, User
from app.config import settings
from app.redis_client import redis_client
from app.services import supabase_storage

class SongService:
    @staticmethod
    def invalidate_cache():
        """
        Invalidates global search cache on catalog updates.
        """
        redis_client.delete("search_all")

    @staticmethod
    def upload_song(
        db: Session,
        title: str,
        artist: str,
        genre: str,
        album: Optional[str],
        duration: int,
        file: UploadFile,
        current_user: User,
        cover: Optional[UploadFile] = None,
    ) -> Song:
        """
        Validates file formats, uploads audio to Supabase Storage, and registers metadata.
        """
        audio_bytes = supabase_storage.read_upload(file, supabase_storage.MAX_AUDIO_BYTES)
        extension = supabase_storage.validate_audio(file.filename or "", file.content_type, audio_bytes)
        file_path = supabase_storage.unique_path("songs", extension)
        file_path = supabase_storage.upload_bytes(file_path, audio_bytes, "audio/mpeg")

        cover_path = None
        if cover and cover.filename:
            cover_bytes = supabase_storage.read_upload(cover, supabase_storage.MAX_IMAGE_BYTES)
            cover_ext = supabase_storage.validate_image(cover.filename, cover.content_type)
            cover_path = supabase_storage.unique_path("covers", cover_ext)
            content_type = cover.content_type or "image/jpeg"
            try:
                cover_path = supabase_storage.upload_bytes(cover_path, cover_bytes, content_type)
            except HTTPException:
                supabase_storage.delete_object(file_path)
                raise

        db_song = Song(
            title=title,
            artist=artist,
            genre=genre,
            album=album,
            duration=duration,
            file_path=file_path,
            cover_image=cover_path,
            uploaded_by=current_user.id
        )
        try:
            db.add(db_song)
            db.commit()
            db.refresh(db_song)
        except Exception:
            db.rollback()
            supabase_storage.delete_object(file_path)
            supabase_storage.delete_object(cover_path)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to save song metadata.",
            )

        SongService.invalidate_cache()
        return db_song

    @staticmethod
    def get_trending_songs(db: Session, limit: int = 12) -> List[Song]:
        return (
            db.query(Song)
            .outerjoin(ListeningHistory, ListeningHistory.song_id == Song.id)
            .group_by(Song.id)
            .order_by(desc(func.count(ListeningHistory.id)), desc(Song.created_at))
            .limit(limit)
            .all()
        )

    @staticmethod
    def get_recently_played(db: Session, current_user: User, limit: int = 12) -> List[Song]:
        recent_ids = (
            db.query(ListeningHistory.song_id)
            .filter(ListeningHistory.user_id == current_user.id)
            .order_by(desc(ListeningHistory.played_at))
            .limit(limit * 3)
            .all()
        )
        seen = set()
        songs = []
        for (song_id,) in recent_ids:
            if song_id in seen:
                continue
            seen.add(song_id)
            song = db.query(Song).filter(Song.id == song_id).first()
            if song:
                songs.append(song)
            if len(songs) >= limit:
                break
        return songs

    @staticmethod
    def get_all_songs(db: Session) -> List[Song]:
        """
        Returns all track records.
        """
        return db.query(Song).all()

    @staticmethod
    def playable_url(song: Song) -> str:
        """Return a signed Supabase URL, or raise if the audio file is unavailable."""
        if song.file_path and os.path.exists(song.file_path):
            return ""
        if supabase_storage.is_storage_path(song.file_path):
            signed = supabase_storage.create_signed_url(song.file_path, expires_in=60 * 60)
            if not signed:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Audio file is unavailable.")
            return signed
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Audio file not found.")

    @staticmethod
    def get_song(db: Session, song_id: int) -> Song:
        """
        Returns a single track metadata record.
        """
        song = db.query(Song).filter(Song.id == song_id).first()
        if not song:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Song not found")
        return song

    @staticmethod
    def delete_song(db: Session, song_id: int, current_user: User) -> dict:
        """
        Deletes the database metadata and associated MP3 file from storage.
        """
        song = db.query(Song).filter(Song.id == song_id).first()
        if not song:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Song not found")

        if song.uploaded_by != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to delete this song."
            )

        if song.file_path and os.path.exists(song.file_path):
            try:
                os.remove(song.file_path)
            except Exception as e:
                print(f"Error removing file {song.file_path}: {e}")
        else:
            supabase_storage.delete_object(song.file_path)
            supabase_storage.delete_object(song.cover_image)

        db.delete(song)
        db.commit()
        SongService.invalidate_cache()
        return {"detail": "Song deleted successfully"}

    @staticmethod
    def record_play(db: Session, song_id: int, current_user: User) -> dict:
        """
        Saves a track play in history and flushes cached recommendations.
        """
        song = db.query(Song).filter(Song.id == song_id).first()
        if not song:
            raise HTTPException(status_code=404, detail="Song not found")

        history_entry = ListeningHistory(user_id=current_user.id, song_id=song_id)
        db.add(history_entry)
        db.commit()

        # Invalidate recommendation cache for this specific user
        redis_client.delete(f"rec_genre_{current_user.id}")
        redis_client.delete(f"rec_history_{current_user.id}")
        return {"detail": "Play recorded successfully"}

    @staticmethod
    def search_songs(db: Session, q: str, type: Optional[str]) -> List[dict]:
        """
        Searches database and caches search payloads using Redis.
        """
        clean_q = q.strip().lower()
        search_type = type.strip().lower() if type else "all"
        cache_key = f"search_{clean_q}_{search_type}"

        # Check Cache
        cached_results = redis_client.get(cache_key)
        if cached_results:
            try:
                return json.loads(cached_results)
            except Exception:
                pass

        query = db.query(Song)
        if clean_q:
            search_filter = f"%{clean_q}%"
            if search_type == "title":
                query = query.filter(Song.title.ilike(search_filter))
            elif search_type == "artist":
                query = query.filter(Song.artist.ilike(search_filter))
            elif search_type == "genre":
                query = query.filter(Song.genre.ilike(search_filter))
            else:
                query = query.filter(
                    Song.title.ilike(search_filter) |
                    Song.artist.ilike(search_filter) |
                    Song.genre.ilike(search_filter)
                )

        songs = query.all()

        output = []
        for s in songs:
            output.append({
                "id": s.id,
                "title": s.title,
                "artist": s.artist,
                "album": s.album,
                "genre": s.genre,
                "duration": s.duration,
                "cover_image": supabase_storage.present_media(s.cover_image),
                "uploaded_by": s.uploaded_by,
                "created_at": s.created_at.isoformat()
            })

        # Save to Redis Cache (300 seconds TTL)
        redis_client.set(cache_key, json.dumps(output), ex_seconds=300)
        return output
