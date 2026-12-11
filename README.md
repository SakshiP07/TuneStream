# TuneStream — Spotify-like Music Streaming Platform

TuneStream is a complete, production-ready, full-stack music streaming web application designed to run locally or in a distributed environment. It offers user authentication, song uploads, audio streaming with seeking, custom playlists, dynamic search, and an analytics-driven recommendation engine.

---

## 1. High Level Design (HLD)

### Architectural Diagram
```mermaid
graph TD
    User[Web Client: React SPA]
    Gateway[FastAPI Server: Port 8000]
    Storage[Local Audio Storage: /uploads]
    Database[(PostgreSQL DB: Port 5432)]
    Cache[(Redis Instance: Port 6379)]

    User -->|HTTP Requests / Audio Stream| Gateway
    Gateway -->|Static File Read/Write| Storage
    Gateway -->|Read/Write Metadata| Database
    Gateway -->|Cache Queries & Recs| Cache
```

### Components
1. **Frontend Application**: React single-page application bundled with Vite. Styled using Vanilla CSS for a premium dark-mode Spotify theme, incorporating glassmorphic panels and responsive menus. State is managed globally via React Context, keeping the audio stream alive across route transitions.
2. **Backend Server**: FastAPI Python application providing endpoints for auth, metadata CRUD, search filtering, and chunked media streaming.
3. **Database (PostgreSQL)**: Handles persistent storage of relational models (Users, Songs, Playlists, Plays tracking).
4. **Cache (Redis)**: Caches search results and recommendation feeds. Features cache invalidation hooks on library catalog updates.
5. **Storage**: Filesystem directory (`/backend/uploads`) storing binary MP3 files.

---

## 2. Low Level Design (LLD)

### Core Interfaces & Classes
- **`AudioContext`**: Manages the native HTML5 `Audio` instance. Provides methods:
  - `playSong(song, queue)`: Loads stream source, starts playback, calls history API.
  - `togglePlay()`, `handleNext()`, `handlePrev()`: Direct queue flow.
  - `seek(seconds)`, `setVolume(value)`: Modify playing tracks.
- **`RedisClient`**: Wrapper class around `redis.from_url`. Checks connections at startup; if offline, falls back to raw database queries without server failure.
- **FastAPI Stream Handler**: Reads custom chunk byte offsets from `Range` headers (`bytes=start-end`), streams bytes via Python generator, and returns HTTP status `206 Partial Content`.

---

## 3. ER Diagram

```mermaid
erDiagram
    USERS {
        int id PK
        string username UNIQUE
        string email UNIQUE
        string hashed_password
        datetime created_at
    }
    SONGS {
        int id PK
        string title
        string artist
        string album
        string genre
        string file_path
        int duration
        int uploaded_by FK
        datetime created_at
    }
    PLAYLISTS {
        int id PK
        string name
        string description
        int user_id FK
        datetime created_at
    }
    PLAYLIST_SONGS {
        int playlist_id FK
        int song_id FK
        datetime added_at
    }
    LISTENING_HISTORY {
        int id PK
        int user_id FK
        int song_id FK
        datetime played_at
    }

    USERS ||--o{ SONGS : "uploads"
    USERS ||--o{ PLAYLISTS : "creates"
    USERS ||--o{ LISTENING_HISTORY : "listens"
    PLAYLISTS ||--o{ PLAYLIST_SONGS : "holds"
    SONGS ||--o{ PLAYLIST_SONGS : "associated_with"
    SONGS ||--o{ LISTENING_HISTORY : "played_in"
```

---

## 4. Database Schema

### Table Definitions
1. **`users`**
   - `id`: `SERIAL PRIMARY KEY`
   - `username`: `VARCHAR(50) UNIQUE NOT NULL`
   - `email`: `VARCHAR(100) UNIQUE NOT NULL`
   - `hashed_password`: `VARCHAR(255) NOT NULL`
   - `created_at`: `TIMESTAMP DEFAULT NOW()`

2. **`songs`**
   - `id`: `SERIAL PRIMARY KEY`
   - `title`: `VARCHAR(100) NOT NULL`
   - `artist`: `VARCHAR(100) NOT NULL`
   - `album`: `VARCHAR(100) NULL`
   - `genre`: `VARCHAR(50) NOT NULL`
   - `file_path`: `VARCHAR(255) NOT NULL`
   - `duration`: `INTEGER NOT NULL` (seconds)
   - `uploaded_by`: `INTEGER REFERENCES users(id) ON DELETE SET NULL`
   - `created_at`: `TIMESTAMP DEFAULT NOW()`

3. **`playlists`**
   - `id`: `SERIAL PRIMARY KEY`
   - `name`: `VARCHAR(100) NOT NULL`
   - `description`: `VARCHAR(255) NULL`
   - `user_id`: `INTEGER REFERENCES users(id) ON DELETE CASCADE`
   - `created_at`: `TIMESTAMP DEFAULT NOW()`

4. **`playlist_songs`**
   - `playlist_id`: `INTEGER REFERENCES playlists(id) ON DELETE CASCADE`
   - `song_id`: `INTEGER REFERENCES songs(id) ON DELETE CASCADE`
   - `added_at`: `TIMESTAMP DEFAULT NOW()`
   - *Constraint*: `PRIMARY KEY (playlist_id, song_id)`

5. **`listening_history`**
   - `id`: `SERIAL PRIMARY KEY`
   - `user_id`: `INTEGER REFERENCES users(id) ON DELETE CASCADE`
   - `song_id`: `INTEGER REFERENCES songs(id) ON DELETE CASCADE`
   - `played_at`: `TIMESTAMP DEFAULT NOW()`

---

## 5. API Documentation

All API endpoints are prefixed with `/api`.

### 1. Authentication
- **`POST /auth/register`**
  - Payload: `{ "username": "...", "email": "...", "password": "..." }`
  - Success Response: `201 Created` with User metadata.
- **`POST /auth/login`**
  - Payload: Form-encoded `username` (email or username) and `password`.
  - Success Response: `200 OK` with `{ "access_token": "...", "token_type": "bearer" }`.
- **`GET /auth/me`**
  - Headers: `Authorization: Bearer <token>`
  - Success Response: `200 OK` with User profile.

### 2. Songs Catalog
- **`POST /songs/upload`** (Multipart Form)
  - Headers: `Authorization: Bearer <token>`
  - Form fields: `title`, `artist`, `genre`, `album` (optional), `duration` (seconds), and `file` (MP3 file stream).
  - Success Response: `201 Created` with Song metadata.
- **`GET /songs`**
  - Success Response: `200 OK` returning an array of all tracks.
- **`DELETE /songs/{id}`**
  - Headers: `Authorization: Bearer <token>`
  - Success Response: `200 OK` with delete confirmation. (Restricted to uploader).
- **`POST /songs/{id}/play`**
  - Headers: `Authorization: Bearer <token>`
  - Success: `200 OK` (Logs entry in history and clears cache).

### 3. Audio Streaming
- **`GET /songs/{id}/stream`**
  - Headers: `Range: bytes=start-end` (Optional)
  - Success Response: `206 Partial Content` (with `Content-Range` and partial bytes) or `200 OK` (full stream).

### 4. Playlists
- **`POST /playlists`**
  - Headers: `Authorization: Bearer <token>`
  - Payload: `{ "name": "...", "description": "..." }`
  - Success Response: `201 Created`
- **`GET /playlists`**
  - Headers: `Authorization: Bearer <token>`
  - Success Response: `200 OK` list of user playlists.
- **`GET /playlists/{id}`**
  - Headers: `Authorization: Bearer <token>`
  - Success Response: `200 OK` with playlist details and its list of songs.
- **`POST /playlists/{id}/songs`**
  - Headers: `Authorization: Bearer <token>`
  - Payload: `{ "song_id": 123 }`
  - Success Response: `200 OK` updated playlist.

### 5. Search
- **`GET /search`**
  - Headers: `Authorization: Bearer <token>`
  - Parameters: `q` (query), `type` (optional: title, artist, genre)
  - Success Response: `200 OK` matching song items. Caches results in Redis.

### 6. Recommendations
- **`GET /recommendations/genre`**: Recommends songs from the user's favorite genre.
- **`GET /recommendations/history`**: Recommends songs from the user's top-played artists.

---

## 6. Installation Guide & Commands

### Prerequisites
- Python 3.9+
- Node.js 18+
- PostgreSQL
- Redis

### Step 1: Clone and Configure Environment

Verify or update the configuration inside `backend/.env`:
```env
DATABASE_URL=postgresql+psycopg2://postgres:postgres@localhost:5432/tunestream
REDIS_URL=redis://localhost:6379/0
SECRET_KEY=9a647ff570d1e3d30b1bc7e163b28bdfd78385d852a46e107b1d9bf5b272fbd1
UPLOAD_DIR=./uploads
```

Ensure your PostgreSQL instance is running and create the `tunestream` database:
```sql
CREATE DATABASE tunestream;
```

Ensure your Redis instance is running:
```bash
redis-server
```

### Step 2: Setup and Start Backend

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Create and activate a virtual environment:
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Start the FastAPI application:
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```
   Alternatively, from the repository root with the virtual environment active:
   ```bash
   python -m uvicorn backend.main:app --reload --port 8000
   ```
   *FastAPI automatically generates tables on startup.*

### Step 3: Setup and Start Frontend

1. Open a new terminal window and navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install npm dependencies:
   ```bash
   npm install
   ```
3. Launch the development server:
   ```bash
   npm run dev
   ```
4. Open the link in your browser: `http://localhost:5173`

---

## 7. Commands Reference

| Service | Command | Directory |
| :--- | :--- | :--- |
| **Redis Cache** | `redis-server` | Any |
| **PostgreSQL Shell** | `psql -U postgres -d tunestream` | Any |
| **FastAPI Server** | `uvicorn app.main:app --reload` | `backend/` |
| **Vite React Dev Server** | `npm run dev` | `frontend/` |
