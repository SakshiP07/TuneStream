#!/usr/bin/env python3
"""
TuneStream — Reseed Script
==========================
Run this ONCE after pulling the latest code to:
  1. Add the cover_image column (if it doesn't exist).
  2. Update all demo songs (uploaded_by=NULL) with cover art paths.
  3. Seed fresh demo songs if the table is empty.

Usage (from backend/ directory):
    python reseed.py
    # or with venv:
    ./venv/bin/python reseed.py
"""
import os, sys, base64, logging

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
log = logging.getLogger(__name__)

from app.database import engine, SessionLocal, Base
from app.models.song import Song
from app.config import settings
from sqlalchemy import text

DEMO_SONGS = [
    {"idx": 1,  "title": "Blinding Lights",       "artist": "The Weeknd",         "album": "After Hours",             "genre": "Pop",         "duration": 200},
    {"idx": 2,  "title": "Shape of You",           "artist": "Ed Sheeran",         "album": "Divide",                  "genre": "Pop",         "duration": 233},
    {"idx": 3,  "title": "Bohemian Rhapsody",      "artist": "Queen",              "album": "A Night at the Opera",    "genre": "Rock",        "duration": 354},
    {"idx": 4,  "title": "Hotel California",       "artist": "Eagles",             "album": "Hotel California",        "genre": "Rock",        "duration": 390},
    {"idx": 5,  "title": "Stay",                   "artist": "The Kid LAROI",      "album": "F*CK LOVE 3",             "genre": "Pop",         "duration": 141},
    {"idx": 6,  "title": "Bad Guy",                "artist": "Billie Eilish",      "album": "When We All Fall Asleep", "genre": "Alternative", "duration": 194},
    {"idx": 7,  "title": "Levitating",             "artist": "Dua Lipa",           "album": "Future Nostalgia",        "genre": "Pop",         "duration": 203},
    {"idx": 8,  "title": "Sweater Weather",        "artist": "The Neighbourhood",  "album": "I Love You.",             "genre": "Alternative", "duration": 240},
    {"idx": 9,  "title": "Someone Like You",       "artist": "Adele",              "album": "21",                      "genre": "Soul",        "duration": 285},
    {"idx": 10, "title": "Stairway to Heaven",     "artist": "Led Zeppelin",       "album": "Led Zeppelin IV",         "genre": "Rock",        "duration": 482},
    {"idx": 11, "title": "Smells Like Teen Spirit","artist": "Nirvana",            "album": "Nevermind",               "genre": "Grunge",      "duration": 301},
    {"idx": 12, "title": "Perfect",                "artist": "Ed Sheeran",         "album": "Divide",                  "genre": "Pop",         "duration": 263},
    {"idx": 13, "title": "Believer",               "artist": "Imagine Dragons",    "album": "Evolve",                  "genre": "Rock",        "duration": 204},
    {"idx": 14, "title": "Starboy",                "artist": "The Weeknd",         "album": "Starboy",                 "genre": "Pop",         "duration": 230},
    {"idx": 15, "title": "Closer",                 "artist": "The Chainsmokers",   "album": "Collage",                 "genre": "Electronic",  "duration": 244},
]

# Minimal silent MP3
MP3_B64 = (
    "SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU2LjM2LjEwMAAAAAAAAAAAAAAA//OEAAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAAEAAABIADAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV6urq6urq6urq6urq6urq6urq6urq6urq6v////////////////////////////////8AAAAATGF2YzU2LjQxAAAAAAAAAAAAAAAAJAAAAAAAAAAAASDs90hvAAAAAAAAAAAAAAAAAAAA//MUZAAAAAGkAAAAAAAAA0gAAAAATEFN//MUZAMAAAGkAAAAAAAAA0gAAAAARTMu//MUZAYAAAGkAAAAAAAAA0gAAAAAOTku//MUZAkAAAGkAAAAAAAAA0gAAAAANVVV"
)


def run():
    # 1. Ensure cover_image column exists
    with engine.connect() as conn:
        conn.execute(text("ALTER TABLE songs ADD COLUMN IF NOT EXISTS cover_image VARCHAR(255)"))
        conn.commit()
    log.info("✓ Schema migration complete (cover_image column ensured).")

    db = SessionLocal()
    try:
        songs_dir   = os.path.join(settings.UPLOAD_DIR, "songs")
        covers_dir  = os.path.join(settings.UPLOAD_DIR, "covers")
        mp3_bytes   = base64.b64decode(MP3_B64)
        os.makedirs(songs_dir,  exist_ok=True)
        os.makedirs(covers_dir, exist_ok=True)

        existing_demo_count = db.query(Song).filter(Song.uploaded_by == None).count()  # noqa: E711

        if existing_demo_count == 0:
            # Full fresh seed
            log.info("No demo songs found — inserting all 15 demo songs...")
            for d in DEMO_SONGS:
                _seed_one(db, d, songs_dir, covers_dir, mp3_bytes)
            db.commit()
            log.info("✓ Seeded 15 demo songs.")
        else:
            # Update existing songs that are missing cover_image
            updated = 0
            for d in DEMO_SONGS:
                cover_rel = f"covers/cover_{d['idx']}.svg"
                cover_abs = os.path.join(settings.UPLOAD_DIR, cover_rel)
                if not os.path.exists(cover_abs):
                    log.warning(f"  Cover file missing: {cover_abs} — skipping")
                    continue
                # Match by title + NULL uploaded_by
                songs = db.query(Song).filter(
                    Song.title == d["title"],
                    Song.uploaded_by == None,  # noqa: E711
                ).all()
                for song in songs:
                    if not song.cover_image:
                        song.cover_image = cover_rel
                        updated += 1
            db.commit()
            log.info(f"✓ Updated cover_image on {updated} existing demo songs.")

    finally:
        db.close()

    log.info("All done! Restart your FastAPI server to apply changes.")


def _seed_one(db, d, songs_dir, covers_dir, mp3_bytes):
    idx = d["idx"]
    mp3_name = f"demo_{idx}.mp3"
    mp3_abs  = os.path.join(songs_dir, mp3_name)
    if not os.path.exists(mp3_abs):
        with open(mp3_abs, "wb") as f:
            f.write(mp3_bytes)

    cover_rel = f"covers/cover_{idx}.svg"

    db.add(Song(
        title=d["title"],
        artist=d["artist"],
        album=d["album"],
        genre=d["genre"],
        duration=d["duration"],
        file_path=f"uploads/songs/{mp3_name}",
        cover_image=cover_rel,
        uploaded_by=None,
    ))


if __name__ == "__main__":
    run()
