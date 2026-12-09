from typing import List
from fastapi import APIRouter, Depends, Query
from supabase import Client

from app.core.dependencies import get_current_user, get_supabase_client
from app.models.schemas import ActivityLogResponse

router = APIRouter(prefix="/activity", tags=["Activity Logs"])

@router.get("", response_model=List[ActivityLogResponse])
def get_user_activity(
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user)
):
    """
    Retrieves audit logs of file actions performed by the current user.
    Joins with the files table to supply file names.
    """
    res = db.table("activity_logs") \
        .select("id, user_id, file_id, action, ip_address, user_agent, created_at, files(original_name)") \
        .eq("user_id", current_user["id"]) \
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
