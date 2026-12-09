from pydantic import BaseModel, EmailStr, Field
from typing import Optional, List, Dict, Any
from datetime import datetime

# --- PROFILE / USER SCHEMAS ---
class UserProfile(BaseModel):
    id: str
    email: EmailStr
    full_name: Optional[str] = None
    avatar_url: Optional[str] = None
    role: str
    storage_quota: int
    storage_used: int
    is_active: bool
    created_at: datetime
    updated_at: datetime

class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    avatar_url: Optional[str] = None

class UserUpdateQuota(BaseModel):
    storage_quota: int = Field(..., gt=0, description="Quota in bytes")

class UserUpdateRole(BaseModel):
    role: str = Field(..., pattern="^(USER|ADMIN)$")

class UserStatusUpdate(BaseModel):
    is_active: bool


# --- AUTH / REGISTRATION SCHEMAS ---
class RegistrationRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)


# --- FOLDER SCHEMAS ---
class FolderCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    parent_id: Optional[str] = None

class FolderUpdate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)

class FolderResponse(BaseModel):
    id: str
    user_id: str
    parent_id: Optional[str]
    name: str
    created_at: datetime
    updated_at: datetime

# --- FILE SCHEMAS ---
class FileResponse(BaseModel):
    id: str
    owner_id: str
    owner_name: Optional[str] = None
    folder_id: Optional[str]
    original_name: str
    stored_name: str
    extension: str
    mime_type: str
    size: int
    hash: str
    storage_path: str
    thumbnail_path: Optional[str] = None
    visibility: str
    processing_status: str
    processing_error: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    deleted_at: Optional[datetime] = None

class FileRename(BaseModel):
    new_name: str = Field(..., min_length=1, max_length=255)

class FileMove(BaseModel):
    folder_id: Optional[str] = None

class FileVisibilityUpdate(BaseModel):
    visibility: str = Field(..., pattern="^(PRIVATE|PUBLIC)$")

# --- PERMISSION SCHEMAS ---
class PermissionCreate(BaseModel):
    email: EmailStr
    permission: str = Field(..., pattern="^(VIEWER|EDITOR)$")

class PermissionResponse(BaseModel):
    id: str
    file_id: str
    user_id: str
    email: Optional[str] = None
    permission: str
    created_at: datetime

# --- ACTIVITY LOG SCHEMAS ---
class ActivityLogResponse(BaseModel):
    id: str
    user_id: Optional[str]
    file_id: Optional[str]
    original_name: Optional[str] = None
    action: str
    ip_address: Optional[str]
    user_agent: Optional[str]
    created_at: datetime

# --- CSV METADATA SCHEMAS ---
class CSVMetadataResponse(BaseModel):
    id: str
    file_id: str
    row_count: int
    column_count: int
    encoding: str
    columns: List[str]
    preview_data: List[Dict[str, Any]]
    created_at: datetime

# --- STATS & DASHBOARD SCHEMAS ---
class FileTypeStat(BaseModel):
    type: str
    count: int
    size: int

class DashboardStatsResponse(BaseModel):
    total_files: int
    storage_used: int
    storage_quota: int
    files_by_type: List[FileTypeStat]

class AdminSystemStats(BaseModel):
    total_users: int
    total_files: int
    total_storage_used: int
    uploads_today: int
    downloads_today: int
    failed_jobs_count: int
