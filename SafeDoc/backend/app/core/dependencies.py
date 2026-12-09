import redis
import time
import hashlib
import json
from typing import Optional
from fastapi import Depends, HTTPException, Header, Request, status
from redis import Redis
from supabase import create_client, Client
from app.core.config import settings
from app.core.security import check_rate_limit

# Initialize Redis Connection Pool with a fast connect timeout check
redis_pool = None
REDIS_ONLINE = False

try:
    # Quick connectivity test (timeout after 0.2s)
    temp_client = redis.Redis.from_url(settings.REDIS_URL, socket_connect_timeout=0.2, socket_timeout=0.2)
    temp_client.ping()
    redis_pool = redis.ConnectionPool.from_url(settings.REDIS_URL)
    REDIS_ONLINE = True
    print("Redis check: ONLINE. Global cache and rate limiting active.")
except Exception as e:
    print(f"Redis check: OFFLINE ({e}). Bypassing Redis TCP calls and using in-memory fallbacks.")

def get_redis() -> Optional[Redis]:
    """Dependency to retrieve Redis client instance if online, otherwise None."""
    if REDIS_ONLINE and redis_pool:
        return redis.Redis(connection_pool=redis_pool)
    return None

# Initialize global Supabase clients to avoid instantiation overhead per request
supabase_service_client = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)
supabase_anon_client = create_client(settings.SUPABASE_URL, settings.SUPABASE_ANON_KEY)

def get_supabase_client() -> Client:
    """Dependency to retrieve privileged Service Role Supabase client."""
    return supabase_service_client

def get_supabase_anon_client() -> Client:
    """Dependency to retrieve public Anon Supabase client."""
    return supabase_anon_client

# Local in-memory session cache fallback (active if Redis is offline)
_local_session_cache = {}

def get_cached_user(token: str, redis_client: Optional[Redis] = None) -> Optional[dict]:
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    cache_key = f"auth:session:{token_hash}"
    
    # 1. Try Redis cache if online
    if REDIS_ONLINE and redis_client:
        try:
            cached = redis_client.get(cache_key)
            if cached:
                return json.loads(cached)
        except Exception as e:
            print(f"Redis session cache read error: {e}")
            
    # 2. Try in-memory cache
    if cache_key in _local_session_cache:
        cached_data, expiry = _local_session_cache[cache_key]
        if time.time() < expiry:
            return cached_data
        else:
            del _local_session_cache[cache_key]
            
    return None

def set_cached_user(token: str, profile: dict, redis_client: Optional[Redis] = None, ttl_seconds: int = 60):
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    cache_key = f"auth:session:{token_hash}"
    
    # 1. Save to Redis if online
    if REDIS_ONLINE and redis_client:
        try:
            redis_client.setex(cache_key, ttl_seconds, json.dumps(profile))
        except Exception as e:
            print(f"Redis session cache write error: {e}")
            
    # 2. Save to in-memory cache
    _local_session_cache[cache_key] = (profile, time.time() + ttl_seconds)

async def get_current_user(
    authorization: Optional[str] = Header(None),
    x_refresh_profile: Optional[str] = Header(default=None, alias="X-Refresh-Profile"),
    db: Client = Depends(get_supabase_client),
    redis_client: Redis = Depends(get_redis)
) -> dict:
    """
    Extracts Bearer token, verifies session against Supabase Auth,
    and returns user profile database record. Uses local/Redis session caching.
    """
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid authentication credentials"
        )
    
    token = authorization.split(" ")[1]
    
    # Refresh requests should bypass cache so storage and profile values stay current.
    if not x_refresh_profile:
        cached_profile = get_cached_user(token, redis_client)
        if cached_profile:
            return cached_profile
    
    try:
        # Use the global anonymous client to request self info (verifies session token)
        auth_response = supabase_anon_client.auth.get_user(token)
        if not auth_response or not auth_response.user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session has expired or token is invalid"
            )
        
        user_id = auth_response.user.id
        
        # Verify user profile state
        profile_response = db.table("profiles").select("*").eq("id", user_id).execute()
        if not profile_response.data:
            # Fallback auto-creation of profile record if missing (e.g. registered before trigger was deployed)
            try:
                email = auth_response.user.email
                full_name = ""
                avatar_url = ""
                if auth_response.user.user_metadata:
                    full_name = auth_response.user.user_metadata.get("full_name", "")
                    avatar_url = auth_response.user.user_metadata.get("avatar_url", "")
                
                insert_res = db.table("profiles").insert({
                    "id": user_id,
                    "email": email,
                    "full_name": full_name,
                    "avatar_url": avatar_url,
                    "role": "USER",
                    "storage_quota": 3221225472, # 3 GB
                    "storage_used": 0,
                    "is_active": True
                }).execute()
                if insert_res.data:
                    profile = insert_res.data[0]
                else:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail="User profile record not found and auto-creation failed"
                    )
            except Exception as insert_err:
                print(f"Failed to auto-create profile for user {user_id}: {insert_err}")
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="User profile record not found. Please check your SUPABASE_SERVICE_ROLE_KEY."
                )
        else:
            profile = profile_response.data[0]
            
        if not profile.get("is_active", True):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User account has been deactivated"
            )
            
        # Cache successful profile retrieval
        set_cached_user(token, profile, redis_client, ttl_seconds=60)
            
        return profile
    except HTTPException:
        raise
    except Exception as e:
        print(f"Authentication validation error: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate session credentials"
        )

async def get_current_admin(
    current_user: dict = Depends(get_current_user)
) -> dict:
    """Requires the logged-in user to have the ADMIN role."""
    if current_user.get("role") != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Admin role required"
        )
    return current_user

async def get_optional_user(
    authorization: Optional[str] = Header(None),
    db: Client = Depends(get_supabase_client)
) -> Optional[dict]:
    """Retrieves authenticated user profile if credentials exist, otherwise returns None."""
    if not authorization or not authorization.startswith("Bearer "):
        return None
    try:
        token = authorization.split(" ")[1]
        auth_response = supabase_anon_client.auth.get_user(token)
        if auth_response and auth_response.user:
            profile_response = db.table("profiles").select("*").eq("id", auth_response.user.id).execute()
            if profile_response.data:
                return profile_response.data[0]
    except Exception:
        pass
    return None

class RateLimiter:
    """FastAPI Rate Limiting Dependency class using Redis."""
    def __init__(self, limit: int, window_seconds: int = 60, endpoint_name: str = "endpoint"):
        self.limit = limit
        self.window_seconds = window_seconds
        self.endpoint_name = endpoint_name
        
    async def __call__(
        self,
        request: Request,
        redis_client: Optional[Redis] = Depends(get_redis),
        optional_user: Optional[dict] = Depends(get_optional_user)
    ):
        if not REDIS_ONLINE or redis_client is None:
            return
        user_id = optional_user.get("id") if optional_user else request.client.host
        rate_limit_key = f"rate:{self.endpoint_name}:{user_id}"
        check_rate_limit(redis_client, rate_limit_key, self.limit, self.window_seconds)
