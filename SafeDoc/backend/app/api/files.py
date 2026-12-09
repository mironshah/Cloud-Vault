from typing import Optional, List
from fastapi import APIRouter, Depends, File, UploadFile, Form, HTTPException, Query, Request, status, BackgroundTasks
from supabase import Client
from datetime import datetime
import uuid

from app.core.dependencies import get_current_user, get_supabase_client, RateLimiter
from app.core.security import sanitize_filename, is_safe_filename
from app.core.config import settings
from app.models.schemas import FileResponse, FileRename, FileMove, FileVisibilityUpdate, CSVMetadataResponse
from app.services.supabase_service import SupabaseService
from app.services.file_service import FileService
from app.workers.tasks import process_file_task, process_file_local

router = APIRouter(prefix="/files", tags=["Files"])

@router.post("/upload", response_model=FileResponse)
async def upload_file(
    request: Request,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    folder_id: Optional[str] = Form(None),
    force: Optional[bool] = Form(False),
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user),
    rate_limit: None = Depends(RateLimiter(limit=20, window_seconds=60, endpoint_name="upload"))
):
    """
    Handles file upload:
    - Path traversal validation
    - MIME & magic-bytes checks
    - User quota checks
    - Cryptographic duplicate hash search (409 Conflict if not forced)
    - Saves metadata, starts Celery processor task
    """
    # 1. Path traversal security checks
    if not is_safe_filename(file.filename):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Filename contains dangerous characters or path components."
        )

    # Sanitize the filename
    sanitized_name = sanitize_filename(file.filename)
    
    # Read file content into memory
    content = await file.read()
    
    # 2. File and quota validation
    ext, size = FileService.validate_file(sanitized_name, content, file.content_type)
    FileService.check_quota(current_user, size)
    
    # 3. Cryptographic hashing and duplicate detection
    file_hash = FileService.calculate_hash(content)
    if not force:
        duplicate = FileService.check_duplicate(db, current_user["id"], file_hash)
        if duplicate:
            # Raise 409 Conflict with details about duplicate
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "status": "duplicate",
                    "message": "This file already exists in your storage.",
                    "existing_file": duplicate
                }
            )

    # 4. Folder ownership verification
    if folder_id and folder_id != "" and folder_id != "null":
        folder_res = db.table("folders").select("*").eq("id", folder_id).eq("user_id", current_user["id"]).execute()
        if not folder_res.data:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Target folder not found or access denied."
            )
    else:
        folder_id = None

    # 5. File naming and storage upload
    file_uuid = str(uuid.uuid4())
    stored_name = f"{file_uuid}.{ext}"
    storage_path = f"{current_user['id']}/{stored_name}"
    
    storage_service = SupabaseService(db)
    storage_service.upload_to_storage("documents", storage_path, content, file.content_type)
    
    # 6. Save DB metadata
    file_record = {
        "id": file_uuid,
        "owner_id": current_user["id"],
        "folder_id": folder_id,
        "original_name": sanitized_name,
        "stored_name": stored_name,
        "extension": ext,
        "mime_type": file.content_type,
        "size": size,
        "hash": file_hash,
        "storage_path": storage_path,
        "visibility": "PRIVATE",
        "processing_status": "PROCESSING",
        "created_at": datetime.utcnow().isoformat(),
        "updated_at": datetime.utcnow().isoformat()
    }
    
    insert_res = db.table("files").insert(file_record).execute()
    if not insert_res.data:
        # Cleanup storage upload on DB insert failure
        storage_service.delete_from_storage("documents", storage_path)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to record file metadata."
        )
        
    saved_file = insert_res.data[0]
    
    # Update quota server-side
    storage_service.update_user_storage_used(current_user["id"])
    
    # 7. Start Celery worker task for CSV/Image processing (fallback to local if Redis is offline)
    try:
        process_file_task.delay(saved_file["id"])
    except Exception as queue_err:
        print(f"Celery queue error: {queue_err}. Processing locally via background task fallback.")
        background_tasks.add_task(process_file_local, saved_file["id"])
    
    # 8. Log activity
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    storage_service.log_activity(
        user_id=current_user["id"],
        file_id=saved_file["id"],
        action="UPLOAD",
        ip_address=client_ip,
        user_agent=user_agent
    )
    
    return saved_file

@router.get("", response_model=List[FileResponse])
def list_files(
    folder_id: Optional[str] = Query(None, description="Filter by folder UUID. Pass 'null' for root files."),
    search: Optional[str] = Query(None, description="Search by original filename"),
    file_type: Optional[str] = Query(None, description="Filter: PDF, Images, CSV, DOCX, Shared"),
    sort_by: str = Query("created_at", description="Sort parameter"),
    order: str = Query("desc", description="Sort order: asc or desc"),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user)
):
    """
    Lists files with filtering, search, and sorting.
    Supports Shared files filter.
    """
    query = db.table("files").select("*, profiles(full_name, email)").is_("deleted_at", "null")
    
    if file_type == "Shared":
        # Shared files: User is not owner, but has access permission in file_permissions
        # We perform a join or subquery. Standard Supabase-py permits:
        # Select files where id in (select file_id from file_permissions where user_id = auth_id)
        perm_res = db.table("file_permissions").select("file_id").eq("user_id", current_user["id"]).execute()
        shared_ids = [p["file_id"] for p in (perm_res.data or [])]
        if not shared_ids:
            return [] # No shared files
        query = query.in_("id", shared_ids)
    else:
        # Default: user's own files
        query = query.eq("owner_id", current_user["id"])

    # Folder ID filter: 'null' specifically selects root folder files (where folder_id is null)
    if folder_id == "null":
        query = query.is_("folder_id", "null")
    elif folder_id:
        query = query.eq("folder_id", folder_id)

    # Search filter
    if search:
        query = query.ilike("original_name", f"%{search}%")

    # Extension filters
    if file_type == "PDF":
        query = query.eq("extension", "pdf")
    elif file_type == "DOCX":
        query = query.eq("extension", "docx")
    elif file_type == "CSV":
        query = query.eq("extension", "csv")
    elif file_type == "Images":
        query = query.in_("extension", ["jpg", "jpeg", "png", "webp"])

    # Sorting & Pagination
    ascending = (order.lower() == "asc")
    query = query.order(sort_by, desc=not ascending)
    query = query.range(offset, offset + limit - 1)
    
    res = query.execute()
    files = []
    for file_data in (res.data or []):
        owner = file_data.pop("profiles", None) or {}
        file_data["owner_name"] = owner.get("full_name") or owner.get("email")
        files.append(file_data)
    return files

@router.get("/{file_id}", response_model=FileResponse)
def get_file_details(
    file_id: str,
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user)
):
    """Retrieves file details. Checks ownership, sharing permissions, and admin privilege."""
    file_res = db.table("files").select("*").eq("id", file_id).is_("deleted_at", "null").execute()
    if not file_res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")
        
    file_data = file_res.data[0]
    
    # Permission verification
    is_owner = (file_data["owner_id"] == current_user["id"])
    is_admin = (current_user["role"] == "ADMIN")
    is_public = (file_data["visibility"] == "PUBLIC")
    
    is_shared = False
    if not is_owner and not is_admin:
        # Check permissions table
        perm_res = db.table("file_permissions").select("*") \
            .eq("file_id", file_id) \
            .eq("user_id", current_user["id"]) \
            .execute()
        if perm_res.data:
            is_shared = True
            
    if not (is_owner or is_admin or is_public or is_shared):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You do not have permission to view this file."
        )
        
    # Log access activity (non-owner)
    if not is_owner:
        storage_service = SupabaseService(db)
        storage_service.log_activity(current_user["id"], file_id, "VIEW")

    return file_data

@router.get("/{file_id}/thumbnail-url")
def get_thumbnail_url(
    file_id: str,
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user)
):
    """Generates a temporary signed URL for an image thumbnail."""
    file_data = get_file_details(file_id, db, current_user)
    if file_data["extension"].lower() not in ["jpg", "jpeg", "png", "webp"]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Thumbnail not available for this file.")

    storage_service = SupabaseService(db)
    signed_url = storage_service.generate_signed_url(
        bucket="thumbnails" if file_data.get("thumbnail_path") else "documents",
        path=file_data.get("thumbnail_path") or file_data["storage_path"],
        expires_in=settings.SIGNED_URL_EXPIRATION
    )
    return {"thumbnail_url": signed_url}

@router.get("/{file_id}/csv-metadata", response_model=CSVMetadataResponse)
def get_csv_metadata(
    file_id: str,
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user)
):
    """Retrieves parsed CSV metadata and sanitized preview rows for processed CSVs."""
    # Run the same file details checks to ensure read permissions
    get_file_details(file_id, db, current_user)
    
    meta_res = db.table("csv_metadata").select("*").eq("file_id", file_id).execute()
    if not meta_res.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="CSV metadata or preview is not ready or does not exist."
        )
    return meta_res.data[0]

@router.patch("/{file_id}", response_model=FileResponse)
def rename_file(
    file_id: str,
    rename_data: FileRename,
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user)
):
    """Renames file. Owner/Admin only."""
    file_res = db.table("files").select("*").eq("id", file_id).is_("deleted_at", "null").execute()
    if not file_res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")
        
    file_data = file_res.data[0]
    
    # Check editor permissions or ownership
    is_owner = (file_data["owner_id"] == current_user["id"])
    is_admin = (current_user["role"] == "ADMIN")
    
    is_editor = False
    if not is_owner and not is_admin:
        perm_res = db.table("file_permissions").select("*").eq("file_id", file_id).eq("user_id", current_user["id"]).execute()
        if perm_res.data and perm_res.data[0]["permission"] == "EDITOR":
            is_editor = True
            
    if not (is_owner or is_admin or is_editor):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
        
    # Check filename safety
    if not is_safe_filename(rename_data.new_name):
         raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid filename format.")
         
    sanitized = sanitize_filename(rename_data.new_name)
    
    update_res = db.table("files").update({
        "original_name": sanitized,
        "updated_at": datetime.utcnow().isoformat()
    }).eq("id", file_id).execute()
    
    storage_service = SupabaseService(db)
    storage_service.log_activity(current_user["id"], file_id, "RENAME")
    
    return update_res.data[0]

@router.patch("/{file_id}/move", response_model=FileResponse)
def move_file(
    file_id: str,
    move_data: FileMove,
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user)
):
    """Moves a file to a folder. Owner/Admin/Editor only."""
    file_res = db.table("files").select("*").eq("id", file_id).is_("deleted_at", "null").execute()
    if not file_res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")
        
    file_data = file_res.data[0]
    is_owner = (file_data["owner_id"] == current_user["id"])
    is_admin = (current_user["role"] == "ADMIN")
    
    is_editor = False
    if not is_owner and not is_admin:
        perm_res = db.table("file_permissions").select("*").eq("file_id", file_id).eq("user_id", current_user["id"]).execute()
        if perm_res.data and perm_res.data[0]["permission"] == "EDITOR":
            is_editor = True

    if not (is_owner or is_admin or is_editor):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
        
    if move_data.folder_id:
        folder_res = db.table("folders").select("*").eq("id", move_data.folder_id).eq("user_id", file_data["owner_id"]).execute()
        if not folder_res.data:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target folder not found.")
            
    update_res = db.table("files").update({
        "folder_id": move_data.folder_id,
        "updated_at": datetime.utcnow().isoformat()
    }).eq("id", file_id).execute()
    
    storage_service = SupabaseService(db)
    storage_service.log_activity(current_user["id"], file_id, "MOVE")
    
    return update_res.data[0]

@router.patch("/{file_id}/visibility", response_model=FileResponse)
def update_visibility(
    file_id: str,
    visibility_data: FileVisibilityUpdate,
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user)
):
    """Updates file visibility (PUBLIC/PRIVATE). Owner/Admin only."""
    file_res = db.table("files").select("*").eq("id", file_id).is_("deleted_at", "null").execute()
    if not file_res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")
        
    file_data = file_res.data[0]
    if file_data["owner_id"] != current_user["id"] and current_user["role"] != "ADMIN":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
        
    update_res = db.table("files").update({
        "visibility": visibility_data.visibility,
        "updated_at": datetime.utcnow().isoformat()
    }).eq("id", file_id).execute()
    
    action = "SHARE" if visibility_data.visibility == "PUBLIC" else "UNSHARE"
    storage_service = SupabaseService(db)
    storage_service.log_activity(current_user["id"], file_id, action)
    
    return update_res.data[0]

@router.delete("/{file_id}", response_model=FileResponse)
def delete_file(
    file_id: str,
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user)
):
    """Soft deletes a file. Calculates storage reduction. Owner/Admin only."""
    file_res = db.table("files").select("*").eq("id", file_id).is_("deleted_at", "null").execute()
    if not file_res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")
        
    file_data = file_res.data[0]
    if file_data["owner_id"] != current_user["id"] and current_user["role"] != "ADMIN":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
        
    # Soft delete: update deleted_at
    update_res = db.table("files").update({
        "deleted_at": datetime.utcnow().isoformat(),
        "processing_status": "DELETED"
    }).eq("id", file_id).execute()
    
    storage_service = SupabaseService(db)
    # Recalculate quota usage (minus the deleted file)
    storage_service.update_user_storage_used(file_data["owner_id"])
    storage_service.log_activity(current_user["id"], file_id, "DELETE")
    
    return update_res.data[0]
