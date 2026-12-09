from fastapi import APIRouter, Depends, HTTPException, status, Request
from supabase import Client
from app.core.dependencies import get_current_user, get_supabase_client, RateLimiter
from app.core.config import settings
from app.services.supabase_service import SupabaseService
from app.api.files import get_file_details

router = APIRouter(prefix="/downloads", tags=["Downloads"])

@router.get("/{file_id}/view-url")
def generate_view_url(
    file_id: str,
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user),
    rate_limit: None = Depends(RateLimiter(limit=30, window_seconds=60, endpoint_name="view"))
):
    """Generates a secure URL for viewing a file in the browser."""
    file_data = get_file_details(file_id, db, current_user)
    storage_service = SupabaseService(db)
    view_url = storage_service.generate_signed_url(
        bucket="documents",
        path=file_data["storage_path"],
        expires_in=settings.SIGNED_URL_EXPIRATION
    )
    return {"view_url": view_url}

@router.post("/{file_id}/download-url")
def generate_download_url(
    request: Request,
    file_id: str,
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user),
    rate_limit: None = Depends(RateLimiter(limit=30, window_seconds=60, endpoint_name="download"))
):
    """
    Generates a secure temporary signed URL for file download.
    Checks permissions:
    - User is owner
    - User has view or edit permissions on file
    - File visibility is PUBLIC
    - User is ADMIN
    """
    file_res = db.table("files").select("*").eq("id", file_id).is_("deleted_at", "null").execute()
    if not file_res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")
        
    file_data = file_res.data[0]
    
    is_owner = (file_data["owner_id"] == current_user["id"])
    is_admin = (current_user["role"] == "ADMIN")
    is_public = (file_data["visibility"] == "PUBLIC")
    
    is_shared = False
    if not is_owner and not is_admin:
        perm_res = db.table("file_permissions").select("*") \
            .eq("file_id", file_id) \
            .eq("user_id", current_user["id"]) \
            .execute()
        if perm_res.data:
            is_shared = True
            
    if not (is_owner or is_admin or is_public or is_shared):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You do not have permission to download this file."
        )
        
    # Generate signed URL with a recognizable application prefix in the filename.
    storage_service = SupabaseService(db)
    download_name = f"DocManager_{file_data['original_name']}"
    signed_url = storage_service.generate_signed_url(
        bucket="documents",
        path=file_data["storage_path"],
        expires_in=settings.SIGNED_URL_EXPIRATION,
        download=download_name
    )
    
    # Increment download count
    db.table("files").update({
        "download_count": int(file_data.get("download_count", 0)) + 1
    }).eq("id", file_id).execute()
    
    # Log download action
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    storage_service.log_activity(
        user_id=current_user["id"],
        file_id=file_id,
        action="DOWNLOAD",
        ip_address=client_ip,
        user_agent=user_agent
    )
    
    return {"download_url": signed_url, "download_name": download_name}
