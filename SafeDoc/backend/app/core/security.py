import re
import os
from fastapi import HTTPException, status
from redis import Redis
from app.core.config import settings

def is_safe_filename(filename: str) -> bool:
    """
    Returns False if the filename contains dangerous path components
    such as directory traversal elements or null bytes.
    """
    if not filename:
        return False
    # Check for path traversal attempts
    if ".." in filename or "/" in filename or "\\" in filename:
        return False
    # Check for null byte
    if "\x00" in filename:
        return False
    return True

def sanitize_filename(filename: str) -> str:
    """
    Sanitizes a filename by keeping only letters, numbers, hyphens, underscores, and dots.
    """
    name, ext = os.path.splitext(filename)
    # Strip any character that is not alphanumeric, hyphen, underscore
    name = re.sub(r'[^a-zA-Z0-9_\-]', '', name)
    ext = re.sub(r'[^a-zA-Z0-9]', '', ext)
    if not name:
        name = "unnamed"
    return f"{name}.{ext}" if ext else name

def check_rate_limit(redis_client: Redis, rate_limit_key: str, limit: int, window_seconds: int = 60) -> None:
    """
    Checks request rate limit using Redis.
    Increments request count for the key and sets expiration.
    """
    try:
        current = redis_client.get(rate_limit_key)
        if current and int(current) >= limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please try again later."
            )
        
        # Atomically increment and set TTL
        pipe = redis_client.pipeline()
        pipe.incr(rate_limit_key)
        pipe.expire(rate_limit_key, window_seconds)
        pipe.execute()
    except HTTPException:
        raise
    except Exception as e:
        # Fallback in case Redis fails (log failure but don't block the app if Redis goes down,
        # or block depending on safety policies - for MVP we log and proceed)
        print(f"Redis rate limiting error: {e}")
        pass
