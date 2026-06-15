import redis
import logging
from typing import Optional
from app.config import settings

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

class RedisClient:
    def __init__(self):
        self.client = None
        try:
            # Connect to Redis. settings.REDIS_URL holds the connection string.
            self.client = redis.from_url(settings.REDIS_URL, decode_responses=True, socket_timeout=2.0)
            self.client.ping()
            logger.info("Successfully connected to Redis.")
        except Exception as e:
            logger.warning(
                f"Redis connection failed: {e}. Proceeding with Redis disabled (in-memory/database fallbacks will be used)."
            )
            self.client = None

    def get(self, key: str) -> Optional[str]:
        if not self.client:
            return None
        try:
            return self.client.get(key)
        except Exception as e:
            logger.error(f"Error reading from Redis key '{key}': {e}")
            return None

    def set(self, key: str, value: str, ex_seconds: int = 300) -> bool:
        if not self.client:
            return False
        try:
            return self.client.set(key, value, ex=ex_seconds)
        except Exception as e:
            logger.error(f"Error writing to Redis key '{key}': {e}")
            return False

    def delete(self, key: str) -> bool:
        if not self.client:
            return False
        try:
            self.client.delete(key)
            return True
        except Exception as e:
            logger.error(f"Error deleting Redis key '{key}': {e}")
            return False

    def is_connected(self) -> bool:
        return self.client is not None

# Export a single instance
redis_client = RedisClient()
