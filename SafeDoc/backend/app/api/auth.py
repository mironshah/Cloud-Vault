import logging
import time

from fastapi import APIRouter, Depends, HTTPException, Request, status, UploadFile, File
from PIL import Image
import io
from supabase import Client
from datetime import datetime
from redis import Redis

from app.core.dependencies import get_current_user, get_supabase_client, get_redis
from app.models.schemas import RegistrationRequest, UserProfile, UserProfileUpdate
from app.services.supabase_service import SupabaseService

router = APIRouter(prefix="/auth", tags=["Authentication"])

SIGNUP_RATE_LIMIT = 5
SIGNUP_RATE_WINDOW_SECONDS = 3600
_local_signup_attempts: dict[str, list[float]] = {}


def _check_signup_rate_limit(client_ip: str, redis_client: Redis | None) -> None:
    cache_key = f"auth:signup:{client_ip}"
    if redis_client:
        try:
            count = redis_client.incr(cache_key)
            if count == 1:
                redis_client.expire(cache_key, SIGNUP_RATE_WINDOW_SECONDS)
            if count > SIGNUP_RATE_LIMIT:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many signup attempts. Please try again later.",
                )
            return
        except HTTPException:
            raise
        except Exception:
            logging.exception("Redis signup rate limit failed; using local fallback")

    now = time.monotonic()
    attempts = [
        attempt
        for attempt in _local_signup_attempts.get(client_ip, [])
        if now - attempt < SIGNUP_RATE_WINDOW_SECONDS
    ]
    if len(attempts) >= SIGNUP_RATE_LIMIT:
        _local_signup_attempts[client_ip] = attempts
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many signup attempts. Please try again later.",
        )
    attempts.append(now)
    _local_signup_attempts[client_ip] = attempts


@router.post("/register")
def register_without_email_verification(
    payload: RegistrationRequest,
    request: Request,
    db: Client = Depends(get_supabase_client),
    redis_client: Redis | None = Depends(get_redis),
):
    """Creates an immediately confirmed Supabase user without sending email."""
    client_ip = request.client.host if request.client else "unknown"
    _check_signup_rate_limit(client_ip, redis_client)

    email = payload.email.strip().lower()
    full_name = payload.full_name.strip()
    if len(full_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Full name must be at least 2 characters long.",
        )

    try:
        create_result = db.auth.admin.create_user(
            {
                "email": email,
                "password": payload.password,
                "email_confirm": True,
                "user_metadata": {"full_name": full_name},
            }
        )
    except Exception as exc:
        message = str(exc).lower()
        if "already" in message or "duplicate" in message:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email may already exist. Try signing in instead.",
            ) from exc
        logging.exception("Supabase account creation failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Account creation failed. Please try again.",
        ) from exc

    return {
        "message": "Account created.",
        "email": email,
        "user_id": create_result.user.id,
    }


@router.get("/me", response_model=UserProfile)
def get_me(current_user: dict = Depends(get_current_user)):
    """
    Returns authenticated user profile information.
    Ensures token is validated against Supabase Auth.
    """
    return current_user

@router.patch("/me", response_model=UserProfile)
def update_me(
    profile_data: UserProfileUpdate,
    current_user: dict = Depends(get_current_user),
    db: Client = Depends(get_supabase_client)
):
    """Updates the current user's profile details (Full Name / Avatar)."""
    updates = {}
    if profile_data.full_name is not None:
        updates["full_name"] = profile_data.full_name.strip()
    if profile_data.avatar_url is not None:
        updates["avatar_url"] = profile_data.avatar_url.strip()
        
    if not updates:
        return current_user
        
    updates["updated_at"] = datetime.utcnow().isoformat()
    
    res = db.table("profiles").update(updates).eq("id", current_user["id"]).execute()
    if not res.data:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to update user profile record."
        )
        
    current_user.update(res.data[0])
    return res.data[0]

@router.post("/me/avatar", response_model=UserProfile)
async def upload_avatar(
    avatar: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
    db: Client = Depends(get_supabase_client)
):
    """Validates and stores the authenticated user's avatar image."""
    if not avatar.content_type or not avatar.content_type.startswith("image/"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Please choose an image file.")

    content = await avatar.read()
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Avatar image must be smaller than 5 MB.")
    try:
        Image.open(io.BytesIO(content)).verify()
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="The selected avatar is not a valid image.")

    extension = (avatar.filename or "avatar.jpg").rsplit(".", 1)[-1].lower()
    if extension not in {"jpg", "jpeg", "png", "webp"}:
        extension = "jpg"
    avatar_path = f"{current_user['id']}/avatar.{extension}"
    storage_service = SupabaseService(db)
    storage_service.upload_to_storage("avatars", avatar_path, content, avatar.content_type)
    avatar_url = db.storage.from_("avatars").get_public_url(avatar_path)

    res = db.table("profiles").update({
        "avatar_url": avatar_url,
        "updated_at": datetime.utcnow().isoformat()
    }).eq("id", current_user["id"]).execute()
    if not res.data:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to save avatar.")
    current_user.update(res.data[0])
    return res.data[0]
