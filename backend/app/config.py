import os
from dotenv import load_dotenv

# Get the path to the backend directory where the .env is located
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
env_path = os.path.join(BASE_DIR, ".env")
load_dotenv(env_path)

def _env(name: str, default: str = "") -> str:
    return (os.getenv(name, default) or default).strip()


def _normalize_supabase_url(raw: str) -> str:
    import re
    from urllib.parse import urlparse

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


class Settings:
    DATABASE_URL: str = _env("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/tunestream")
    REDIS_URL: str = _env("REDIS_URL", "redis://localhost:6379/0")
    SECRET_KEY: str = _env("SECRET_KEY", "9a647ff570d1e3d30b1bc7e163b28bdfd78385d852a46e107b1d9bf5b272fbd1")
    ALGORITHM: str = _env("ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(_env("ACCESS_TOKEN_EXPIRE_MINUTES", "1440") or "1440")
    UPLOAD_DIR: str = _env("UPLOAD_DIR", os.path.join(BASE_DIR, "uploads"))
    SUPABASE_URL: str = _normalize_supabase_url(_env("SUPABASE_URL"))
    SUPABASE_SERVICE_ROLE_KEY: str = _env("SUPABASE_SERVICE_ROLE_KEY")
    SUPABASE_BUCKET: str = _env("SUPABASE_BUCKET", "tunestream-music")
    # Comma-separated origins; regex below also allows any localhost Vite port in dev
    CORS_ORIGINS: list = [
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:3000",
        ).split(",")
        if origin.strip()
    ]

settings = Settings()
