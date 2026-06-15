# TuneStream — MP3 Import Guide

## How to add real songs to TuneStream

There are **two ways** to add real MP3 files:

---

## Method 1 — Upload via the UI (Recommended)

1. Start the backend and frontend
2. Log in to TuneStream
3. Go to **Songs Library** (`/songs`)
4. Click **Upload Track**
5. Fill in:
   - **Title** — song name
   - **Artist** — artist name
   - **Genre** — e.g. Pop, Rock, Electronic
   - **Album** — (optional)
   - **MP3 File** — choose your `.mp3` file
   - **Cover Image** — (optional) JPG/PNG artwork
6. Click **Upload Song**

The backend will:
- Save the MP3 to `backend/uploads/songs/<uuid>.mp3`
- **Auto-extract the real duration** using mutagen (ignores whatever the browser sent)
- Create a PostgreSQL record in the `songs` table
- The song appears instantly in the library

---

## Method 2 — Direct filesystem + psql import (Advanced)

### Step 1 — Copy your MP3 into the uploads folder

```bash
cp /path/to/your/song.mp3 \
   /Users/sakshipokhriyal/Desktop/TuneStream/backend/uploads/songs/mysong.mp3
```

### Step 2 — Get the actual duration

```bash
cd /Users/sakshipokhriyal/Desktop/TuneStream/backend
./venv/bin/python -c "
from mutagen.mp3 import MP3
audio = MP3('uploads/songs/mysong.mp3')
print(int(audio.info.length), 'seconds')
"
```

### Step 3 — Insert into PostgreSQL

```bash
psql -d tunestream -c "
INSERT INTO songs (title, artist, album, genre, file_path, duration, uploaded_by, created_at)
VALUES (
  'My Song Title',
  'Artist Name',
  'Album Name',
  'Pop',
  'uploads/songs/mysong.mp3',
  237,        -- duration in seconds from Step 2
  NULL,       -- NULL = demo/system song
  NOW()
);
"
```

### Step 4 — Verify in the database

```bash
psql -d tunestream -c "SELECT id, title, artist, duration, file_path FROM songs ORDER BY id DESC LIMIT 5;"
```

---

## Viewing the database

```bash
# Open interactive psql
psql -d tunestream

# Useful commands inside psql:
\dt                          -- list all tables
SELECT * FROM songs;         -- see all songs
SELECT * FROM users;         -- see all users
SELECT * FROM playlists;     -- see all playlists

# View songs with file status:
SELECT id, title, artist, duration, file_path, cover_image FROM songs ORDER BY id;
```

Or use **pgAdmin** (GUI):
1. Open pgAdmin
2. Connect to `localhost:5432`
3. Database: `tunestream`
4. Navigate: Schemas → public → Tables → songs

---

## Where files are stored

| Type        | Location                                      |
|-------------|-----------------------------------------------|
| MP3 files   | `backend/uploads/songs/`                      |
| Cover art   | `backend/uploads/covers/`                     |
| Avatars     | `backend/uploads/avatars/`                    |
| Database    | PostgreSQL → database: `tunestream`           |

---

## Demo songs explained

The 15 "Demo Track" entries are **5-second sine-wave tones** (WAV format stored as .mp3).
They are intentionally short and labelled honestly as demo content.

To replace them with real music:
1. Upload real MP3s via the UI
2. The demo tracks will appear alongside your real uploads
3. Demo tracks cannot be deleted from the UI (they have `uploaded_by = NULL`)

To delete demo tracks from the database:
```bash
psql -d tunestream -c "DELETE FROM songs WHERE uploaded_by IS NULL;"
```
Then restart the backend — it will re-seed fresh demo tracks on startup.

---

## Audio playback notes

- Demo tones (.mp3 files containing WAV data): play as 5-second audio clips ✓
- Real MP3 uploads: full playback with accurate seek/progress bar ✓
- The `duration` in the database is set from the **actual file** (not the browser), so the progress bar is always accurate
