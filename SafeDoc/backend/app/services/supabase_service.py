from typing import Optional, List, Dict, Any
from supabase import Client
from fastapi import HTTPException, status

class SupabaseService:
    def __init__(self, client: Client):
        self.client = client

    # --- Storage Operations ---
    def upload_to_storage(self, bucket: str, path: str, file_bytes: bytes, mime_type: str) -> str:
        """Uploads binary file to Supabase storage bucket."""
        try:
            # Overwrite if exists, standard upload
            response = self.client.storage.from_(bucket).upload(
                path=path,
                file=file_bytes,
                file_options={"content-type": mime_type, "upsert": "true"}
            )
            return path
        except Exception as e:
            print(f"Supabase Storage Upload Error: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Storage upload failed: {str(e)}"
            )

    def generate_signed_url(self, bucket: str, path: str, expires_in: int, download: Optional[str] = None) -> str:
        """Generates a temporary signed access URL for private files."""
        try:
            options = {}
            if download:
                options["download"] = download
            response = self.client.storage.from_(bucket).create_signed_url(path, expires_in, options=options)
            if isinstance(response, dict) and "signedURL" in response:
                return response["signedURL"]
            elif hasattr(response, "get"):
                return response.get("signedURL", "")
            # Sometimes response is direct dict or string or custom model depending on client version
            # Standard supabase-py returns a dict with 'signedURL' or a response object
            if hasattr(response, 'signed_url'):
                return response.signed_url
            return response
        except Exception as e:
            print(f"Supabase Storage Signed URL Error: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Could not generate download URL"
            )

    def delete_from_storage(self, bucket: str, path: str) -> None:
        """Deletes file from Supabase storage bucket."""
        try:
            self.client.storage.from_(bucket).remove([path])
        except Exception as e:
            print(f"Supabase Storage Delete Error: {e}")
            # Do not throw, since it's database deletion cleaning step

    # --- Database Operations ---
    def log_activity(
        self,
        user_id: Optional[str],
        file_id: Optional[str],
        action: str,
        ip_address: Optional[str] = None,
        user_agent: Optional[str] = None
    ) -> None:
        """Saves an audit trail event in the activity_logs table."""
        try:
            self.client.table("activity_logs").insert({
                "user_id": user_id,
                "file_id": file_id,
                "action": action,
                "ip_address": ip_address,
                "user_agent": user_agent
            }).execute()
        except Exception as e:
            print(f"Failed to log activity: {e}")
            # Non-blocking log failure

    def update_user_storage_used(self, user_id: str) -> int:
        """
        Recalculates storage from owned files plus files explicitly shared with
        the user, then updates the profiles table.
        """
        try:
            owned_response = self.client.table("files") \
                .select("size") \
                .eq("owner_id", user_id) \
                .is_("deleted_at", "null") \
                .execute()

            permission_response = self.client.table("file_permissions") \
                .select("file_id") \
                .eq("user_id", user_id) \
                .execute()
            shared_file_ids = [item["file_id"] for item in (permission_response.data or [])]
            shared_response = self.client.table("files") \
                .select("size") \
                .in_("id", shared_file_ids) \
                .neq("owner_id", user_id) \
                .is_("deleted_at", "null") \
                .execute() if shared_file_ids else None

            total_size = sum(item.get("size", 0) for item in (owned_response.data or []))
            total_size += sum(item.get("size", 0) for item in (shared_response.data or [])) if shared_response else 0
            
            # Update user profile
            self.client.table("profiles") \
                .update({"storage_used": total_size}) \
                .eq("id", user_id) \
                .execute()
                
            return total_size
        except Exception as e:
            print(f"Failed to update storage metrics for user {user_id}: {e}")
            return 0
