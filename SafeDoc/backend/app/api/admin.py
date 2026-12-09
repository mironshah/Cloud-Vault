from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from supabase import Client
from datetime import datetime, timedelta

from app.core.dependencies import get_current_admin, get_supabase_client
from app.models.schemas import UserProfile, FileResponse, AdminSystemStats, ActivityLogResponse, UserUpdateQuota, UserUpdateRole, UserStatusUpdate
from app.workers.tasks import process_file_task

router = APIRouter(prefix="/admin", tags=["Admin Operations"], dependencies=[Depends(get_current_admin)])

# --- User Management ---
@router.get("/users", response_model=List[UserProfile])
def list_users(
    search: Optional[str] = Query(None, description="Search users by email or name"),
    db: Client = Depends(get_supabase_client)
):
    """Retrieves all user profiles. Supports search."""
    query = db.table("profiles").select("*")
    if search:
        # Search by email or full name
        query = query.or_(f"email.ilike.%{search}%,full_name.ilike.%{search}%")
    res = query.order("created_at", desc=True).execute()
    return res.data or []

@router.patch("/users/{user_id}", response_model=UserProfile)
def update_user_profile(
    user_id: str,
    quota_update: Optional[UserUpdateQuota] = None,
    role_update: Optional[UserUpdateRole] = None,
    status_update: Optional[UserStatusUpdate] = None,
    db: Client = Depends(get_supabase_client)
):
    """Updates user quota, role, or active status (enable/disable account)."""
    # Verify user exists
    user_res = db.table("profiles").select("*").eq("id", user_id).execute()
    if not user_res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    updates = {"updated_at": datetime.utcnow().isoformat()}
    if quota_update:
        updates["storage_quota"] = quota_update.storage_quota
    if role_update:
        updates["role"] = role_update.role
    if status_update:
        updates["is_active"] = status_update.is_active

    update_res = db.table("profiles").update(updates).eq("id", user_id).execute()
    return update_res.data[0]

# --- File Management ---
@router.get("/files", response_model=List[FileResponse])
def list_all_files(
    search: Optional[str] = Query(None, description="Search by filename"),
    processing_status: Optional[str] = Query(None),
    db: Client = Depends(get_supabase_client)
):
    """Lists all files in the system (including deleted/processing)."""
    query = db.table("files").select("*")
    if search:
        query = query.ilike("original_name", f"%{search}%")
    if processing_status:
        query = query.eq("processing_status", processing_status)
        
    res = query.order("created_at", desc=True).execute()
    return res.data or []

# --- System Statistics ---
@router.get("/statistics", response_model=AdminSystemStats)
def get_system_statistics(db: Client = Depends(get_supabase_client)):
    """Computes aggregate analytics and KPIs for admin dashboard view."""
    # 1. Total users count
    users_res = db.table("profiles").select("id", count="exact").execute()
    total_users = users_res.count if users_res.count is not None else len(users_res.data or [])

    # 2. Total active files count and size
    files_res = db.table("files").select("size").is_("deleted_at", "null").execute()
    total_files = len(files_res.data or [])
    total_storage_used = sum(item["size"] for item in (files_res.data or []))

    # 3. Uploads today (last 24 hours)
    day_ago = (datetime.utcnow() - timedelta(days=1)).isoformat()
    uploads_res = db.table("files").select("id").gt("created_at", day_ago).execute()
    uploads_today = len(uploads_res.data or [])

    # 4. Downloads today (last 24 hours)
    downloads_res = db.table("activity_logs").select("id").eq("action", "DOWNLOAD").gt("created_at", day_ago).execute()
    downloads_today = len(downloads_res.data or [])

    # 5. Failed processing tasks
    failed_res = db.table("files").select("id").eq("processing_status", "FAILED").execute()
    failed_jobs_count = len(failed_res.data or [])

    return {
        "total_users": total_users,
        "total_files": total_files,
        "total_storage_used": total_storage_used,
        "uploads_today": uploads_today,
        "downloads_today": downloads_today,
        "failed_jobs_count": failed_jobs_count
    }

# --- Background Worker Jobs Diagnostics & Actions ---
@router.get("/jobs")
def list_processing_jobs(
    status_filter: Optional[str] = Query(None, description="Filter: PENDING, RUNNING, COMPLETED, FAILED"),
    db: Client = Depends(get_supabase_client)
):
    """Lists background celery task processing records."""
    query = db.table("file_processing_jobs").select("*, files(original_name)")
    if status_filter:
        query = query.eq("status", status_filter)
        
    res = query.order("created_at", desc=True).execute()
    return res.data or []

@router.post("/jobs/{job_id}/retry")
def retry_processing_job(
    job_id: str,
    db: Client = Depends(get_supabase_client)
):
    """Triggers retry of a failed file processing background job."""
    job_res = db.table("file_processing_jobs").select("*").eq("id", job_id).execute()
    if not job_res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job record not found.")
        
    job = job_res.data[0]
    file_id = job["file_id"]

    # Reset job state in DB
    db.table("file_processing_jobs").update({
        "status": "PENDING",
        "error_message": None,
        "started_at": None,
        "completed_at": None
    }).eq("id", job_id).execute()

    # Trigger Celery Task again
    process_file_task.delay(file_id)

    return {"status": "success", "message": "File processing task triggered successfully."}

# --- System-Wide Activity logs ---
@router.get("/activity", response_model=List[ActivityLogResponse])
def get_all_activity_logs(
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Client = Depends(get_supabase_client)
):
    """Retrieves system-wide audit activity logs. Admin audit only."""
    res = db.table("activity_logs") \
        .select("id, user_id, file_id, action, ip_address, user_agent, created_at, files(original_name)") \
        .order("created_at", desc=True) \
        .range(offset, offset + limit - 1) \
        .execute()
        
    activities = []
    for item in (res.data or []):
        file_name = item.get("files", {}).get("original_name") if item.get("files") else None
        activities.append({
            "id": item["id"],
            "user_id": item["user_id"],
            "file_id": item["file_id"],
            "original_name": file_name,
            "action": item["action"],
            "ip_address": item["ip_address"],
            "user_agent": item["user_agent"],
            "created_at": item["created_at"]
        })
        
    return activities
