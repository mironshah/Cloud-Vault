from typing import List

from fastapi import APIRouter, Depends, HTTPException, status, Request
from supabase import Client

from app.core.dependencies import (
    get_current_user,
    get_supabase_client,
    RateLimiter,
)
from app.models.schemas import PermissionCreate, PermissionResponse
from app.services.supabase_service import SupabaseService
from app.services.email_service import EmailService


router = APIRouter(prefix="/files", tags=["Permissions"])


# ============================================================
# GET FILE PERMISSIONS
# ============================================================

@router.get(
    "/{file_id}/permissions",
    response_model=List[PermissionResponse],
)
def get_file_permissions(
    file_id: str,
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user),
):
    """
    List all permission records for a file.

    Only the file owner or an ADMIN can view permissions.
    """

    # --------------------------------------------------------
    # 1. Get the file
    # --------------------------------------------------------

    file_res = (
        db.table("files")
        .select("id, owner_id, original_name, deleted_at")
        .eq("id", file_id)
        .is_("deleted_at", "null")
        .maybe_single()
        .execute()
    )

    if not file_res.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found.",
        )

    file_data = file_res.data

    # --------------------------------------------------------
    # 2. Check ownership / admin access
    # --------------------------------------------------------

    current_user_id = current_user.get("id")
    current_user_role = current_user.get("role")

    if (
        file_data["owner_id"] != current_user_id
        and current_user_role != "ADMIN"
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied.",
        )

    # --------------------------------------------------------
    # 3. Get permissions
    #
    # IMPORTANT:
    # Do NOT use:
    #
    # profiles!inner(email)
    #
    # here. That embedded PostgREST relationship was involved
    # in the failing request.
    # --------------------------------------------------------

    perm_res = (
        db.table("file_permissions")
        .select(
            "id, file_id, user_id, permission, created_at"
        )
        .eq("file_id", file_id)
        .execute()
    )

    permission_rows = perm_res.data or []

    if not permission_rows:
        return []

    # --------------------------------------------------------
    # 4. Collect all user IDs
    # --------------------------------------------------------

    user_ids = list(
        {
            item["user_id"]
            for item in permission_rows
            if item.get("user_id")
        }
    )

    # --------------------------------------------------------
    # 5. Get profiles in ONE query
    #
    # This avoids the N+1 query problem.
    # --------------------------------------------------------

    profiles_by_id = {}

    if user_ids:
        profiles_res = (
            db.table("profiles")
            .select("id, email")
            .in_("id", user_ids)
            .execute()
        )

        for profile in profiles_res.data or []:
            profiles_by_id[profile["id"]] = profile.get("email")

    # --------------------------------------------------------
    # 6. Build response
    # --------------------------------------------------------

    permissions = []

    for item in permission_rows:

        user_id = item.get("user_id")

        permissions.append(
            {
                "id": item["id"],
                "file_id": item["file_id"],
                "user_id": user_id,
                "email": profiles_by_id.get(user_id),
                "permission": item["permission"],
                "created_at": item["created_at"],
            }
        )

    return permissions


# ============================================================
# SHARE FILE
# ============================================================

@router.post(
    "/{file_id}/permissions",
    response_model=PermissionResponse,
)
def share_file(
    request: Request,
    file_id: str,
    share_data: PermissionCreate,
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user),
    rate_limit: None = Depends(
        RateLimiter(
            limit=20,
            window_seconds=60,
            endpoint_name="share",
        )
    ),
):
    """
    Share a file with another registered user.

    Only the file owner or ADMIN can share files.
    An email notification is sent after successful sharing.
    """

    # --------------------------------------------------------
    # 1. Validate file
    # --------------------------------------------------------

    file_res = (
        db.table("files")
        .select(
            "id, owner_id, original_name, deleted_at"
        )
        .eq("id", file_id)
        .is_("deleted_at", "null")
        .maybe_single()
        .execute()
    )

    if not file_res.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found.",
        )

    file_data = file_res.data

    # --------------------------------------------------------
    # 2. Check ownership / admin
    # --------------------------------------------------------

    current_user_id = current_user.get("id")
    current_user_role = current_user.get("role")

    if (
        file_data["owner_id"] != current_user_id
        and current_user_role != "ADMIN"
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied.",
        )

    # --------------------------------------------------------
    # 3. Normalize email
    # --------------------------------------------------------

    target_email = share_data.email.strip().lower()

    current_user_email = (
        current_user.get("email") or ""
    ).strip().lower()

    # --------------------------------------------------------
    # 4. Prevent sharing with yourself
    # --------------------------------------------------------

    if target_email == current_user_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot share a file with yourself.",
        )

    # --------------------------------------------------------
    # 5. Find target user
    # --------------------------------------------------------

    target_res = (
        db.table("profiles")
        .select("id, email, full_name")
        .eq("email", target_email)
        .maybe_single()
        .execute()
    )

    if not target_res.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=(
                f"No registered user found with the email "
                f"'{target_email}'."
            ),
        )

    target_user = target_res.data

    # --------------------------------------------------------
    # 6. Prevent duplicate/self permission edge cases
    # --------------------------------------------------------

    if target_user["id"] == current_user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot share a file with yourself.",
        )

    # --------------------------------------------------------
    # 7. Create/update permission
    # --------------------------------------------------------

    permission_payload = {
        "file_id": file_id,
        "user_id": target_user["id"],
        "permission": share_data.permission,
    }

    insert_res = (
        db.table("file_permissions")
        .upsert(
            permission_payload,
            on_conflict="file_id,user_id",
        )
        .execute()
    )

    if not insert_res.data:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create sharing permission.",
        )

    saved_perm = insert_res.data[0]

    # --------------------------------------------------------
    # 8. Log activity
    # --------------------------------------------------------

    storage_service = SupabaseService(db)

    client_ip = (
        request.client.host
        if request.client
        else None
    )

    user_agent = request.headers.get("user-agent")

    storage_service.log_activity(
        current_user_id,
        file_id,
        "SHARE",
        client_ip,
        user_agent,
    )

    # --------------------------------------------------------
    # 9. Update target user's storage information
    # --------------------------------------------------------

    try:
        storage_service.update_user_storage_used(
            target_user["id"]
        )
    except Exception:
        # Storage calculation should not make a successful
        # permission operation fail.
        pass

    # --------------------------------------------------------
    # 10. Send notification email
    # --------------------------------------------------------

    try:
        EmailService.send_file_shared_email(
            to_email=target_user["email"],
            owner_name=(
                current_user.get("full_name")
                or current_user.get("email")
                or "A user"
            ),
            file_name=file_data["original_name"],
            permission=share_data.permission,
        )
    except Exception:
        # Email failure should not undo the permission record.
        pass

    # --------------------------------------------------------
    # 11. Return response
    # --------------------------------------------------------

    return {
        "id": saved_perm["id"],
        "file_id": saved_perm["file_id"],
        "user_id": saved_perm["user_id"],
        "email": target_user["email"],
        "permission": saved_perm["permission"],
        "created_at": saved_perm["created_at"],
    }


# ============================================================
# DELETE / UNSHARE FILE
# ============================================================

@router.delete(
    "/{file_id}/permissions/{user_id}"
)
def unshare_file(
    request: Request,
    file_id: str,
    user_id: str,
    db: Client = Depends(get_supabase_client),
    current_user: dict = Depends(get_current_user),
):
    """
    Remove a user's permission from a file.

    Only the file owner or ADMIN can revoke sharing.
    """

    # --------------------------------------------------------
    # 1. Validate file
    # --------------------------------------------------------

    file_res = (
        db.table("files")
        .select(
            "id, owner_id, original_name, deleted_at"
        )
        .eq("id", file_id)
        .is_("deleted_at", "null")
        .maybe_single()
        .execute()
    )

    if not file_res.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found.",
        )

    file_data = file_res.data

    # --------------------------------------------------------
    # 2. Check ownership / admin
    # --------------------------------------------------------

    current_user_id = current_user.get("id")
    current_user_role = current_user.get("role")

    if (
        file_data["owner_id"] != current_user_id
        and current_user_role != "ADMIN"
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied.",
        )

    # --------------------------------------------------------
    # 3. Check that permission exists
    # --------------------------------------------------------

    existing_permission = (
        db.table("file_permissions")
        .select("id, user_id")
        .eq("file_id", file_id)
        .eq("user_id", user_id)
        .maybe_single()
        .execute()
    )

    if not existing_permission.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sharing permission not found.",
        )

    # --------------------------------------------------------
    # 4. Delete permission
    # --------------------------------------------------------

    delete_res = (
        db.table("file_permissions")
        .delete()
        .eq("file_id", file_id)
        .eq("user_id", user_id)
        .execute()
    )

    # --------------------------------------------------------
    # 5. Log activity
    # --------------------------------------------------------

    storage_service = SupabaseService(db)

    client_ip = (
        request.client.host
        if request.client
        else None
    )

    user_agent = request.headers.get("user-agent")

    storage_service.log_activity(
        current_user_id,
        file_id,
        "UNSHARE",
        client_ip,
        user_agent,
    )

    # --------------------------------------------------------
    # 6. Update storage information
    # --------------------------------------------------------

    try:
        storage_service.update_user_storage_used(user_id)
    except Exception:
        pass

    # --------------------------------------------------------
    # 7. Return success
    # --------------------------------------------------------

    return {
        "status": "success",
        "message": "File sharing revoked successfully.",
    }