import hashlib
from typing import Optional, Tuple
from fastapi import HTTPException, status
from supabase import Client
from app.core.config import settings

# Supported files configuration
SUPPORTED_MIMES = {
    "pdf": ["application/pdf"],
    "docx": ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    "key": [
        "application/vnd.apple.keynote",
        "application/x-iwork-keynote-sffkey",
        "application/zip",
        "application/x-zip-compressed",
        "application/octet-stream",
    ],
    "jpg": ["image/jpeg", "image/jpg"],
    "jpeg": ["image/jpeg", "image/jpg"],
    "png": ["image/png"],
    "webp": ["image/webp"],
    "csv": ["text/csv", "application/csv", "text/plain"], # Sometimes CSV reports as plain text
    "txt": ["text/plain", "application/octet-stream"]
}

SUPPORTED_SIGNATURES = {
    # PDF starts with %PDF (\x25\x50\x44\x46)
    "pdf": [b"\x25\x50\x44\x46"],
    # PNG starts with \x89PNG\r\n\x1a\n
    "png": [b"\x89\x50\x4E\x47\x0D\x0A\x1A\x0A"],
    # JPEG starts with \xFF\xD8\xFF
    "jpg": [b"\xFF\xD8\xFF"],
    "jpeg": [b"\xFF\xD8\xFF"],
    # DOCX is a ZIP file, starts with PK\x03\x04 (\x50\x4B\x03\x04)
    "docx": [b"\x50\x4B\x03\x04"],
    # Keynote presentations are ZIP-based packages.
    "key": [b"\x50\x4B\x03\x04"],
    # WEBP starts with RIFF (bytes 0-4) and WEBP (bytes 8-12)
    "webp": [b"\x52\x49\x46\x46"] # Checked in custom logic below
}

class FileService:
    @staticmethod
    def calculate_hash(content: bytes) -> str:
        """Calculates the SHA-256 cryptographic hash of file contents."""
        hasher = hashlib.sha256()
        hasher.update(content)
        return hasher.hexdigest()

    @staticmethod
    def validate_file(filename: str, content: bytes, mime_type: str) -> Tuple[str, int]:
        """
        Validates file size, extension, MIME type, and binary magic signatures.
        Returns a tuple of (sanitized_extension, file_size).
        """
        file_size = len(content)
        if file_size == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Empty files cannot be uploaded."
            )

        # 1. Extract and validate extension
        if "." not in filename:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File has no extension."
            )
        
        ext = filename.split(".")[-1].lower()
        if ext not in SUPPORTED_MIMES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Extension .{ext} is not supported."
            )

        # 2. Check File Size Limits
        if ext == "pdf" and file_size > settings.MAX_SIZE_PDF:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"PDF size exceeds limit of {settings.MAX_SIZE_PDF / (1024*1024):.0f}MB")
        elif ext == "docx" and file_size > settings.MAX_SIZE_DOCX:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"DOCX size exceeds limit of {settings.MAX_SIZE_DOCX / (1024*1024):.0f}MB")
        elif ext == "key" and file_size > settings.MAX_SIZE_KEY:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"KEY presentation size exceeds limit of {settings.MAX_SIZE_KEY / (1024*1024):.0f}MB")
        elif ext in ["jpg", "jpeg", "png", "webp"] and file_size > settings.MAX_SIZE_IMAGE:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Image size exceeds limit of {settings.MAX_SIZE_IMAGE / (1024*1024):.0f}MB")
        elif ext == "csv" and file_size > settings.MAX_SIZE_CSV:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"CSV size exceeds limit of {settings.MAX_SIZE_CSV / (1024*1024):.0f}MB")
        elif ext == "txt" and file_size > settings.MAX_SIZE_TXT:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Text file size exceeds limit of {settings.MAX_SIZE_TXT / (1024*1024):.0f}MB")

        # 3. Check MIME Type
        allowed_mimes = SUPPORTED_MIMES[ext]
        # Allow case-insensitive or parameters in mime type
        base_mime = mime_type.split(";")[0].strip().lower()
        if base_mime not in allowed_mimes:
            # We allow fallback if CSV or TXT MIME is plain text but check content
            if not (ext in ["csv", "txt"] and base_mime in ["text/plain", "application/octet-stream"]):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"MIME type '{mime_type}' does not match file extension '.{ext}'."
                )

        # 4. Check File Magic Signature
        if ext in SUPPORTED_SIGNATURES:
            signatures = SUPPORTED_SIGNATURES[ext]
            matched = False
            for sig in signatures:
                if content.startswith(sig):
                    matched = True
                    break
            
            # Custom WebP verification (RIFF at start, WEBP at byte 8)
            if ext == "webp" and content.startswith(b"\x52\x49\x46\x46") and content[8:12] == b"\x57\x45\x42\x50":
                matched = True
                
            if not matched:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="File header signature verification failed. The file content does not match its extension."
                )
        elif ext in ["csv", "txt"]:
            # For CSV and TXT, check that it's text (doesn't contain binary null bytes)
            try:
                # Inspect first 8KB of content
                chunk = content[:8192]
                if b"\x00" in chunk:
                    raise ValueError("Binary null byte found.")
                chunk.decode("utf-8")
            except Exception:
                # Try decoding as ISO-8859-1 as fallback
                try:
                    chunk.decode("iso-8859-1")
                except Exception:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"{ext.upper()} file header check failed: File appears to contain binary data."
                    )

        return ext, file_size

    @staticmethod
    def check_quota(user_profile: dict, new_file_size: int) -> None:
        """Checks if uploading a new file would exceed the user's storage quota."""
        used = user_profile.get("storage_used", 0)
        quota = user_profile.get("storage_quota", 3221225472) # Default 3GB
        if used + new_file_size > quota:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Upload rejected: Insufficient storage. Adding this file ({new_file_size / (1024*1024):.2f} MB) would exceed your quota limits."
            )

    @staticmethod
    def check_duplicate(db: Client, owner_id: str, file_hash: str) -> Optional[dict]:
        """
        Checks if a file with the same cryptographic SHA-256 hash
        already exists in the user's active file collection.
        """
        response = db.table("files") \
            .select("*") \
            .eq("owner_id", owner_id) \
            .eq("hash", file_hash) \
            .is_("deleted_at", "null") \
            .execute()
        if response.data:
            return response.data[0]
        return None
