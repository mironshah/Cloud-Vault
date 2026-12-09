import os
from celery import shared_task
from supabase import create_client
from datetime import datetime

from app.core.config import settings
from app.services.thumbnail_service import ThumbnailService
from app.services.csv_service import CSVService

# Initialize Supabase client for worker environment (non-FastAPI process)
supabase_client = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)

@shared_task(bind=True, max_retries=3, default_retry_delay=10)
def process_file_task(self, file_id: str):
    """
    Background worker task to process uploaded files:
    - Sets file processing status to PROCESSING
    - Generates thumbnails for image types (JPEG, PNG, WEBP)
    - Extracts structures, dimensions, and sanitized previews for CSVs
    - Updates file metadata and records errors on failure
    """
    print(f"Starting background processing for file: {file_id}")
    
    # 1. Initialize or update processing job record
    job_id = None
    try:
        job_res = supabase_client.table("file_processing_jobs").insert({
            "file_id": file_id,
            "job_type": "THUMBNAIL" if file_id else "CSV_PROCESSING", # Just generic indicator
            "status": "RUNNING",
            "attempts": self.request.retries + 1,
            "started_at": datetime.utcnow().isoformat()
        }).execute()
        if job_res.data:
            job_id = job_res.data[0]["id"]
    except Exception as je:
        print(f"Error logging file job creation: {je}")

    try:
        # Update files table status to PROCESSING
        supabase_client.table("files").update({
            "processing_status": "PROCESSING",
            "processing_error": None
        }).eq("id", file_id).execute()

        # 2. Fetch File Metadata from DB
        file_res = supabase_client.table("files").select("*").eq("id", file_id).execute()
        if not file_res.data:
            raise ValueError(f"File metadata record {file_id} not found in database.")
            
        file_data = file_res.data[0]
        storage_path = file_data["storage_path"]
        extension = file_data["extension"].lower()
        mime_type = file_data["mime_type"]

        # Update Job Type accurately
        if job_id:
            job_type = "THUMBNAIL" if extension in ["jpg", "jpeg", "png", "webp"] else "CSV_PROCESSING"
            supabase_client.table("file_processing_jobs").update({"job_type": job_type}).eq("id", job_id).execute()

        # 3. Download File Content from Supabase Storage
        try:
            file_bytes = supabase_client.storage.from_("documents").download(storage_path)
        except Exception as storage_err:
            print(f"Storage download failed for {storage_path}: {storage_err}")
            raise storage_err

        # 4. Route by File Extension/MIME Type
        if extension in ["jpg", "jpeg", "png", "webp"]:
            # Process Image: Generate Thumbnail
            print(f"Generating thumbnail for file: {file_id}")
            thumb_bytes = ThumbnailService.generate_thumbnail(file_bytes)
            
            # Save thumbnail back to Supabase
            thumb_filename = f"{file_id}_thumb.{extension}"
            thumb_path = f"{file_data['owner_id']}/{thumb_filename}"
            
            # Upload to 'thumbnails' bucket
            supabase_client.storage.from_("thumbnails").upload(
                path=thumb_path,
                file=thumb_bytes,
                file_options={"content-type": mime_type, "upsert": "true"}
            )
            
            # Update files table
            supabase_client.table("files").update({
                "thumbnail_path": thumb_path,
                "processing_status": "COMPLETED",
                "updated_at": datetime.utcnow().isoformat()
            }).eq("id", file_id).execute()

        elif extension == "csv":
            # Process CSV: Analyze structures and previews
            print(f"Analyzing CSV contents for file: {file_id}")
            row_count, col_count, cols, preview, encoding = CSVService.process_csv(file_bytes)
            
            # Store in csv_metadata table
            supabase_client.table("csv_metadata").insert({
                "file_id": file_id,
                "row_count": row_count,
                "column_count": col_count,
                "encoding": encoding,
                "columns": cols,
                "preview_data": preview
            }).execute()
            
            # Update files table
            supabase_client.table("files").update({
                "processing_status": "COMPLETED",
                "updated_at": datetime.utcnow().isoformat()
            }).eq("id", file_id).execute()
            
        else:
            # PDF, DOCX: No heavy background transform needed for MVP, auto-complete
            supabase_client.table("files").update({
                "processing_status": "COMPLETED",
                "updated_at": datetime.utcnow().isoformat()
            }).eq("id", file_id).execute()

        # Update Job status
        if job_id:
            supabase_client.table("file_processing_jobs").update({
                "status": "COMPLETED",
                "completed_at": datetime.utcnow().isoformat()
            }).eq("id", job_id).execute()

        print(f"Background processing completed for file: {file_id}")

    except Exception as exc:
        print(f"Worker task error encountered: {exc}")
        # Retry logic for potential network errors
        try:
            self.retry(exc=exc)
        except self.MaxRetriesExceededError:
            # Log final failure
            error_msg = str(exc)
            supabase_client.table("files").update({
                "processing_status": "FAILED",
                "processing_error": error_msg,
                "updated_at": datetime.utcnow().isoformat()
            }).eq("id", file_id).execute()
            
            if job_id:
                supabase_client.table("file_processing_jobs").update({
                    "status": "FAILED",
                    "error_message": error_msg,
                    "completed_at": datetime.utcnow().isoformat()
                }).eq("id", job_id).execute()

def process_file_local(file_id: str):
    """
    Synchronous fallback processing function used if Celery/Redis is offline.
    Runs exactly the same logic as process_file_task but without Celery-specific contexts.
    """
    print(f"Starting synchronous fallback processing for file: {file_id}")
    job_id = None
    try:
        job_res = supabase_client.table("file_processing_jobs").insert({
            "file_id": file_id,
            "job_type": "THUMBNAIL",
            "status": "RUNNING",
            "attempts": 1,
            "started_at": datetime.utcnow().isoformat()
        }).execute()
        if job_res.data:
            job_id = job_res.data[0]["id"]
    except Exception as je:
        print(f"Error logging file job creation: {je}")

    try:
        # Update files table status to PROCESSING
        supabase_client.table("files").update({
            "processing_status": "PROCESSING",
            "processing_error": None
        }).eq("id", file_id).execute()

        # Fetch File Metadata from DB
        file_res = supabase_client.table("files").select("*").eq("id", file_id).execute()
        if not file_res.data:
            raise ValueError(f"File metadata record {file_id} not found in database.")
            
        file_data = file_res.data[0]
        storage_path = file_data["storage_path"]
        extension = file_data["extension"].lower()
        mime_type = file_data["mime_type"]

        # Update Job Type accurately
        if job_id:
            job_type = "THUMBNAIL" if extension in ["jpg", "jpeg", "png", "webp"] else "CSV_PROCESSING"
            supabase_client.table("file_processing_jobs").update({"job_type": job_type}).eq("id", job_id).execute()

        # Download File Content from Supabase Storage
        file_bytes = supabase_client.storage.from_("documents").download(storage_path)

        # Route by File Extension/MIME Type
        if extension in ["jpg", "jpeg", "png", "webp"]:
            # Process Image: Generate Thumbnail
            print(f"Generating thumbnail for file: {file_id}")
            thumb_bytes = ThumbnailService.generate_thumbnail(file_bytes)
            thumb_filename = f"{file_id}_thumb.{extension}"
            thumb_path = f"{file_data['owner_id']}/{thumb_filename}"
            
            # Upload to 'thumbnails' bucket
            supabase_client.storage.from_("thumbnails").upload(
                path=thumb_path,
                file=thumb_bytes,
                file_options={"content-type": mime_type, "upsert": "true"}
            )
            
            # Update files table
            supabase_client.table("files").update({
                "thumbnail_path": thumb_path,
                "processing_status": "COMPLETED",
                "updated_at": datetime.utcnow().isoformat()
            }).eq("id", file_id).execute()

        elif extension == "csv":
            # Process CSV: Analyze structures and previews
            print(f"Analyzing CSV contents for file: {file_id}")
            row_count, col_count, cols, preview, encoding = CSVService.process_csv(file_bytes)
            
            # Store in csv_metadata table
            supabase_client.table("csv_metadata").insert({
                "file_id": file_id,
                "row_count": row_count,
                "column_count": col_count,
                "encoding": encoding,
                "columns": cols,
                "preview_data": preview
            }).execute()
            
            # Update files table
            supabase_client.table("files").update({
                "thumbnail_path": None,
                "processing_status": "COMPLETED",
                "updated_at": datetime.utcnow().isoformat()
            }).eq("id", file_id).execute()
            
        else:
            # PDF, DOCX: auto-complete
            supabase_client.table("files").update({
                "processing_status": "COMPLETED",
                "updated_at": datetime.utcnow().isoformat()
            }).eq("id", file_id).execute()

        # Update Job status
        if job_id:
            supabase_client.table("file_processing_jobs").update({
                "status": "COMPLETED",
                "completed_at": datetime.utcnow().isoformat()
            }).eq("id", job_id).execute()

        print(f"Background processing completed for file: {file_id}")

    except Exception as exc:
        print(f"Local fallback task error encountered: {exc}")
        # Log failure
        error_msg = str(exc)
        supabase_client.table("files").update({
            "processing_status": "FAILED",
            "processing_error": error_msg,
            "updated_at": datetime.utcnow().isoformat()
        }).eq("id", file_id).execute()
        
        if job_id:
            supabase_client.table("file_processing_jobs").update({
                "status": "FAILED",
                "error_message": error_msg,
                "completed_at": datetime.utcnow().isoformat()
            }).eq("id", job_id).execute()
