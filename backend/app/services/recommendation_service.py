import json
from typing import List
from sqlalchemy import func, desc
from sqlalchemy.orm import Session
from app.models.song import Song
from app.models.user import ListeningHistory, User
from app.redis_client import redis_client

class RecommendationService:
    @staticmethod
    def get_genre_recommendations(db: Session, current_user: User) -> List[dict]:
        """
        Retrieves genre-based song recommendations and saves standard feeds inside Redis cache.
        """
        cache_key = f"rec_genre_{current_user.id}"
        cached_songs = redis_client.get(cache_key)
        if cached_songs:
            try:
                return json.loads(cached_songs)
            except Exception:
                pass

        # Find top genre played by the user
        top_genre_query = (
            db.query(Song.genre, func.count(ListeningHistory.id).label("play_count"))
            .join(ListeningHistory, ListeningHistory.song_id == Song.id)
            .filter(ListeningHistory.user_id == current_user.id)
            .group_by(Song.genre)
            .order_by(desc("play_count"))
            .first()
        )

        if top_genre_query:
            favorite_genre = top_genre_query[0]
            recommended = (
                db.query(Song)
                .filter(Song.genre == favorite_genre)
                .order_by(func.random())
                .limit(10)
                .all()
            )
        else:
            # Fallback to latest uploads
            recommended = db.query(Song).order_by(desc(Song.created_at)).limit(10).all()

        output = []
        for s in recommended:
            output.append({
                "id": s.id,
                "title": s.title,
                "artist": s.artist,
                "album": s.album,
                "genre": s.genre,
                "duration": s.duration,
                "cover_image": s.cover_image,   # was missing — recommendations showed no artwork
                "uploaded_by": s.uploaded_by,
                "created_at": s.created_at.isoformat()
            })

        # Save to Cache (300 seconds expiration)
        redis_client.set(cache_key, json.dumps(output), ex_seconds=300)
        return output
