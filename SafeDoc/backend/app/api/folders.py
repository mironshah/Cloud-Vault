from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from supabase import Client
from datetime import datetime

from app.core.dependencies import get_current_user, get_supabase_client
from app.models.schemas import FolderResponse, FolderCreate, FolderUpdate
from app.services.supabase_service import SupabaseService

router = APIRouter(prefix="/folders", tags=["Folders"])

def get_all_subfolders(db: Client, folder_id: str, user_id: str) -> List[str]:
    """Helper to recursively fetch all subfolder IDs under a given parent folder."""
    subfolders = []
    
    # Query direct children
    res = db.table("folders").select("id").eq("parent_id", folder_id).eq("user_id", user_id).execute()
    child_ids = [item["id"] for item in (res.data or [])]
    
    for cid in child_ids:
        subfolders.append(cid)
        subfolders.extend(get_all_subfolders(db, cid, user_id))
        
    return subfolders

@router.post("", response_model=FolderResponse)
def create_folder(
    folder_data: FolderCreate,
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user)
):
    """Creates a new folder. Checks parent folder ownership if nested."""
    if folder_data.parent_id:
        parent_res = db.table("folders").select("*") \
            .eq("id", folder_data.parent_id) \
            .eq("user_id", current_user["id"]) \
            .execute()
        if not parent_res.data:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Parent folder not found or access denied."
            )

    insert_res = db.table("folders").insert({
        "user_id": current_user["id"],
        "parent_id": folder_data.parent_id,
        "name": folder_data.name.strip(),
        "created_at": datetime.utcnow().isoformat(),
        "updated_at": datetime.utcnow().isoformat()
    }).execute()

    if not insert_res.data:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create folder."
        )
        
    # Log folder creation
    storage_service = SupabaseService(db)
    # We can use None for file_id for folder creation log
    storage_service.log_activity(current_user["id"], None, "MOVE") # Or folder specific if added
        
    return insert_res.data[0]

@router.get("", response_model=List[FolderResponse])
def list_folders(
    parent_id: Optional[str] = Query(None, description="Pass 'null' to get root level folders."),
    search: Optional[str] = Query(None, description="Search folders by name"),
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user)
):
    """Lists folders belonging to the user, filtered by parent folder and search query."""
    query = db.table("folders").select("*").eq("user_id", current_user["id"])
    
    if parent_id == "null":
        query = query.is_("parent_id", "null")
    elif parent_id:
        query = query.eq("parent_id", parent_id)
        
    if search:
        query = query.ilike("name", f"%{search}%")
        
    res = query.order("name", desc=False).execute()
    return res.data or []

@router.patch("/{folder_id}", response_model=FolderResponse)
def rename_folder(
    folder_id: str,
    folder_data: FolderUpdate,
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user)
):
    """Renames a folder. Checks ownership."""
    folder_res = db.table("folders").select("*").eq("id", folder_id).eq("user_id", current_user["id"]).execute()
    if not folder_res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Folder not found.")
        
    update_res = db.table("folders").update({
        "name": folder_data.name.strip(),
        "updated_at": datetime.utcnow().isoformat()
    }).eq("id", folder_id).execute()
    
    return update_res.data[0]

@router.delete("/{folder_id}")
def delete_folder(
    folder_id: str,
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user)
):
    """
    Deletes a folder:
    - Recursively finds all subfolders
    - Soft deletes all files located in these folders
    - Triggers storage quota recalculation
    - Hard deletes the folder(s) in PostgreSQL
    """
    folder_res = db.table("folders").select("*").eq("id", folder_id).eq("user_id", current_user["id"]).execute()
    if not folder_res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Folder not found.")
        
    # Get all subfolders
    all_folders = [folder_id] + get_all_subfolders(db, folder_id, current_user["id"])
    
    # 1. Soft delete all files inside these folders
    # Update deleted_at, set processing_status to DELETED
    db.table("files") \
        .update({
            "deleted_at": datetime.utcnow().isoformat(),
            "processing_status": "DELETED"
        }) \
        .in_("folder_id", all_folders) \
        .is_("deleted_at", "null") \
        .execute()
        
    # 2. Hard delete the parent folder (cascades database deletes to subfolders in PostgreSQL)
    db.table("folders").delete().eq("id", folder_id).execute()
    
    # 3. Recalculate user storage quota
    storage_service = SupabaseService(db)
    storage_service.update_user_storage_used(current_user["id"])
    
    return {"status": "success", "message": f"Folder deleted successfully, including all subcontents."}
