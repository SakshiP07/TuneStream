import os
import sys

# Resolve absolute path to app folder parent directory (backend/)
# This prevents ModuleNotFoundError when running the app from different working directories.
current_dir = os.path.dirname(os.path.abspath(__file__))
parent_dir = os.path.dirname(current_dir)
if parent_dir not in sys.path:
    sys.path.insert(0, parent_dir)
if current_dir not in sys.path:
    sys.path.insert(0, current_dir)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.database import engine, Base
from app.config import settings

# Router imports
from app.routers.auth import router as auth_router
from app.routers.songs import router as songs_router, search_router
from app.routers.playlists import router as playlists_router
from app.routers.recommendations import router as recs_router
from app.routers.favorites import router as favorites_router
from fastapi.staticfiles import StaticFiles

from contextlib import asynccontextmanager
from sqlalchemy import text


def migrate_schema():
    """Add new columns/tables on existing databases without a formal migration tool."""
    migrations = [
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(100)",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS bio VARCHAR(500)",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_picture VARCHAR(255)",
        "ALTER TABLE songs ADD COLUMN IF NOT EXISTS cover_image VARCHAR(255)",
        "ALTER TABLE songs ALTER COLUMN file_path TYPE VARCHAR(500)",
        "ALTER TABLE songs ALTER COLUMN cover_image TYPE VARCHAR(500)",
        "ALTER TABLE users ALTER COLUMN profile_picture TYPE VARCHAR(500)",
    ]
    with engine.connect() as conn:
        for stmt in migrations:
            conn.execute(text(stmt))
        conn.commit()


def seed_demo_songs():
    """Keep existing catalog rows. Demo files are no longer written to local disk."""
    return
    import base64
    from app.database import SessionLocal
    from app.models.song import Song
    
    db = SessionLocal()
    try:
        count = db.query(Song).count()
        if count > 0:
            return
        
        # Tiny silent MP3 base64
        mp3_b64 = (
            "SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU2LjM2LjEwMAAAAAAAAAAAAAAA//OEAAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAAEAAABIADAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV6urq6urq6urq6urq6urq6urq6urq6urq6v////////////////////////////////8AAAAATGF2YzU2LjQxAAAAAAAAAAAAAAAAJAAAAAAAAAAAASDs90hvAAAAAAAAAAAAAAAAAAAA//MUZAAAAAGkAAAAAAAAA0gAAAAATEFN//MUZAMAAAGkAAAAAAAAA0gAAAAARTMu//MUZAYAAAGkAAAAAAAAA0gAAAAAOTku//MUZAkAAAGkAAAAAAAAA0gAAAAANVVV"
        )
        mp3_bytes = base64.b64decode(mp3_b64)
        
        demos = [
            {"title": "Blinding Lights", "artist": "The Weeknd", "album": "After Hours", "genre": "Pop", "duration": 200},
            {"title": "Shape of You", "artist": "Ed Sheeran", "album": "Divide", "genre": "Pop", "duration": 233},
            {"title": "Bohemian Rhapsody", "artist": "Queen", "album": "A Night at the Opera", "genre": "Rock", "duration": 354},
            {"title": "Hotel California", "artist": "Eagles", "album": "Hotel California", "genre": "Rock", "duration": 390},
            {"title": "Stay", "artist": "The Kid LAROI & Justin Bieber", "album": "F*CK LOVE 3", "genre": "Pop", "duration": 141},
            {"title": "Bad Guy", "artist": "Billie Eilish", "album": "When We All Fall Asleep", "genre": "Pop", "duration": 194},
            {"title": "Levitating", "artist": "Dua Lipa", "album": "Future Nostalgia", "genre": "Pop", "duration": 203},
            {"title": "Sweater Weather", "artist": "The Neighbourhood", "album": "I Love You", "genre": "Alternative", "duration": 240},
            {"title": "Someone Like You", "artist": "Adele", "album": "21", "genre": "Pop", "duration": 285},
            {"title": "Stairway to Heaven", "artist": "Led Zeppelin", "album": "Led Zeppelin IV", "genre": "Rock", "duration": 482},
            {"title": "Smells Like Teen Spirit", "artist": "Nirvana", "album": "Nevermind", "genre": "Grunge", "duration": 301},
            {"title": "Perfect", "artist": "Ed Sheeran", "album": "Divide", "genre": "Pop", "duration": 263},
            {"title": "Believer", "artist": "Imagine Dragons", "album": "Evolve", "genre": "Rock", "duration": 204},
            {"title": "Starboy", "artist": "The Weeknd", "album": "Starboy", "genre": "Pop", "duration": 230},
            {"title": "Closer", "artist": "The Chainsmokers", "album": "Collage", "genre": "Electronic", "duration": 244}
        ]
        
        songs_dir = os.path.join("uploads", "songs")
        os.makedirs(songs_dir, exist_ok=True)
        
        for idx, demo in enumerate(demos, 1):
            filename = f"demo_{idx}.mp3"
            file_path = os.path.join(songs_dir, filename)
            
            with open(file_path, "wb") as f:
                f.write(mp3_bytes)
            
            song_record = Song(
                title=demo["title"],
                artist=demo["artist"],
                album=demo["album"],
                genre=demo["genre"],
                duration=demo["duration"],
                file_path=file_path,
                uploaded_by=None
            )
            db.add(song_record)
        
        db.commit()
        import logging
        logging.getLogger("uvicorn.error").info("Successfully seeded 15 demo songs into TuneStream.")
    except Exception as e:
        db.rollback()
        import logging
        logging.getLogger("uvicorn.error").error(f"Error seeding demo songs: {e}")
    finally:
        db.close()

@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        Base.metadata.create_all(bind=engine)
        migrate_schema()
        seed_demo_songs()
    except Exception as e:
        import logging
        logging.getLogger("uvicorn.error").warning(
            f"Failed to auto-create or seed database tables: {e}. Please verify PostgreSQL status."
        )
    yield

# Create FastAPI app
app = FastAPI(
    title="TuneStream API",
    description="Spotify-like Music Streaming Backend API",
    version="1.0.0",
    lifespan=lifespan
)

# Configure CORS — allow explicit origins plus any localhost port (Vite may use 5174+ if 5173 is busy)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=r"https://([a-z0-9-]+\.)*onrender\.com|http://(localhost|127\.0\.0\.1):\d+",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Create uploads subfolders
os.makedirs(os.path.join(settings.UPLOAD_DIR, "songs"), exist_ok=True)
os.makedirs(os.path.join(settings.UPLOAD_DIR, "covers"), exist_ok=True)
os.makedirs(os.path.join(settings.UPLOAD_DIR, "avatars"), exist_ok=True)

app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")

# Register API Routers
app.include_router(auth_router, prefix="/api")
app.include_router(songs_router, prefix="/api")
app.include_router(playlists_router, prefix="/api")
app.include_router(recs_router, prefix="/api")
app.include_router(search_router, prefix="/api")
app.include_router(favorites_router, prefix="/api")

@app.get("/")
def read_root():
    return {
        "message": "Welcome to TuneStream API!",
        "status": "online",
        "docs": "/docs"
    }
