"""Supabase Storage helpers for audio, covers, and avatars.

Credentials stay on the server and are read from environment variables.
"""
import logging
import re
import uuid
from typing import Optional
from urllib.parse import urlparse

from fastapi import HTTPException, status

from app.config import settings

logger = logging.getLogger(__name__)

SIGNED_URL_TTL_SECONDS = 60 * 60 * 24
MAX_AUDIO_BYTES = 30 * 1024 * 1024
MAX_IMAGE_BYTES = 5 * 1024 * 1024

AUDIO_EXTENSIONS = {".mp3"}
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
IMAGE_CONTENT_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/gif",
}

_client = None


def normalize_supabase_url(raw: str) -> str:
    """Accept a project API URL, or a dashboard URL that contains the project ref."""
    value = (raw or "").strip().rstrip("/")
    if not value:
        return ""
    match = re.search(r"/project/([a-z0-9]+)", value)
    if match:
        return f"https://{match.group(1)}.supabase.co"
    parsed = urlparse(value)
    if parsed.scheme and parsed.netloc:
        return f"{parsed.scheme}://{parsed.netloc}"
    return value


def storage_enabled() -> bool:
    return bool(settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY and settings.SUPABASE_BUCKET)


def get_client():
    global _client
    if _client is not None:
        return _client
    if not storage_enabled():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Storage is not configured.",
        )
    from supabase import create_client

    _client = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)
    return _client


def _bucket():
    return get_client().storage.from_(settings.SUPABASE_BUCKET)


def is_storage_path(path: Optional[str]) -> bool:
    if not path:
        return False
    clean = path.replace("\\", "/").lstrip("./")
    return clean.startswith(("songs/", "covers/", "avatars/"))


def unique_path(folder: str, extension: str) -> str:
    ext = extension if extension.startswith(".") else f".{extension}"
    return f"{folder.strip('/')}/{uuid.uuid4().hex}{ext.lower()}"


def read_upload(file, max_bytes: int) -> bytes:
    data = file.file.read(max_bytes + 1)
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(data) > max_bytes:
        raise HTTPException(
            status_code=400,
            detail=f"File is too large. Maximum size is {max_bytes // (1024 * 1024)} MB.",
        )
    return data


def validate_audio(filename: str, content_type: Optional[str], data: bytes) -> str:
    name = (filename or "").lower()
    if not name.endswith(".mp3"):
        raise HTTPException(status_code=400, detail="Only MP3 file uploads are supported.")
    if content_type and content_type not in {
        "audio/mpeg",
        "audio/mp3",
        "audio/mpeg3",
        "audio/x-mpeg",
        "application/octet-stream",
    }:
        raise HTTPException(status_code=400, detail="Only MP3 file uploads are supported.")
    if not (data.startswith(b"ID3") or data[:2] in (b"\xff\xfb", b"\xff\xf3", b"\xff\xf2", b"\xff\xfa")):
        # Some MP3 files start with a frame sync later; still require an MP3-looking payload.
        if b"ID3" not in data[:64] and data[0] != 0xFF:
            raise HTTPException(status_code=400, detail="The uploaded file is not a valid MP3.")
    return ".mp3"


def validate_image(filename: str, content_type: Optional[str]) -> str:
    import os

    ext = os.path.splitext(filename or "")[1].lower()
    if ext == ".jpeg":
        ext = ".jpg"
    if ext not in IMAGE_EXTENSIONS and not (content_type or "").startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image files are allowed.")
    if content_type and content_type not in IMAGE_CONTENT_TYPES and not content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image files are allowed.")
    if ext not in IMAGE_EXTENSIONS:
        guessed = {
            "image/jpeg": ".jpg",
            "image/jpg": ".jpg",
            "image/png": ".png",
            "image/webp": ".webp",
            "image/gif": ".gif",
        }.get(content_type or "", "")
        if not guessed:
            raise HTTPException(status_code=400, detail="Only JPG, PNG, WEBP, or GIF images are allowed.")
        ext = guessed
    return ext


def upload_bytes(path: str, data: bytes, content_type: str) -> str:
    """Upload bytes to a unique path, retrying if the generated name already exists."""
    last_error = None
    current_path = path
    folder, _, filename = path.rpartition("/")
    extension = "." + filename.rsplit(".", 1)[-1] if "." in filename else ""

    for _ in range(4):
        try:
            _bucket().upload(
                current_path,
                data,
                {"content-type": content_type, "upsert": "false"},
            )
            return current_path
        except Exception as exc:
            last_error = exc
            message = str(exc).lower()
            if "already exists" in message or "duplicate" in message or "409" in message:
                current_path = unique_path(folder or "songs", extension or ".bin")
                continue
            logger.error("Supabase upload failed for %s: %s", current_path, exc)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to upload file to storage.",
            ) from exc

    logger.error("Supabase upload exhausted retries: %s", last_error)
    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="Could not store the file because the generated name already exists.",
    )


def delete_object(path: Optional[str]) -> None:
    if not path or not is_storage_path(path) or not storage_enabled():
        return
    try:
        _bucket().remove([path])
    except Exception as exc:
        logger.warning("Could not delete storage object %s: %s", path, exc)


def _extract_signed_url(payload) -> Optional[str]:
    if payload is None:
        return None
    if isinstance(payload, str):
        url = payload
    elif isinstance(payload, dict):
        url = payload.get("signedURL") or payload.get("signedUrl") or payload.get("signed_url")
        if not url and isinstance(payload.get("data"), dict):
            nested = payload["data"]
            url = nested.get("signedURL") or nested.get("signedUrl") or nested.get("signed_url")
    else:
        url = getattr(payload, "signed_url", None) or getattr(payload, "signedURL", None)
    if not url:
        return None
    if url.startswith("http://") or url.startswith("https://"):
        return url
    base = settings.SUPABASE_URL.rstrip("/")
    if url.startswith("/"):
        return f"{base}/storage/v1{url}" if not url.startswith("/storage/") else f"{base}{url}"
    return f"{base}/{url.lstrip('/')}"


def create_signed_url(path: Optional[str], expires_in: int = SIGNED_URL_TTL_SECONDS) -> Optional[str]:
    if not path:
        return None
    if path.startswith("http://") or path.startswith("https://"):
        return path
    if not is_storage_path(path) or not storage_enabled():
        return None
    try:
        payload = _bucket().create_signed_url(path, expires_in)
        return _extract_signed_url(payload)
    except Exception as exc:
        logger.warning("Could not sign storage path %s: %s", path, exc)
        return None


def present_media(path: Optional[str]) -> Optional[str]:
    """Return a browser-playable URL for stored media, keeping legacy local paths."""
    signed = create_signed_url(path)
    return signed or path


def object_exists(path: Optional[str]) -> bool:
    if not path or not is_storage_path(path) or not storage_enabled():
        return False
    try:
        folder, _, filename = path.rpartition("/")
        listing = _bucket().list(folder or "", {"search": filename, "limit": 20})
        if isinstance(listing, list):
            return any((item.get("name") if isinstance(item, dict) else None) == filename for item in listing)
        return bool(listing)
    except Exception as exc:
        logger.warning("Could not check storage object %s: %s", path, exc)
        return False
