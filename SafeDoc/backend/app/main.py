from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings

from app.api.auth import router as auth_router
from app.api.files import router as files_router
from app.api.folders import router as folders_router
from app.api.downloads import router as downloads_router
from app.api.permissions import router as permissions_router
from app.api.activity import router as activity_router
from app.api.admin import router as admin_router

app = FastAPI(
    title="Secure Document Management System API",
    description="Backend service for secure file uploading, CSV analytical processing, thumbnail generation, and RBAC sharing.",
    version="1.0.0"
)

origins = [
    settings.FRONTEND_URL,
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix="/api")
app.include_router(files_router, prefix="/api")
app.include_router(folders_router, prefix="/api")
app.include_router(downloads_router, prefix="/api")
app.include_router(permissions_router, prefix="/api")
app.include_router(activity_router, prefix="/api")
app.include_router(admin_router, prefix="/api")

@app.on_event("startup")
async def startup_event():
    # Automatically initialize private Supabase storage buckets if missing
    try:
        from app.core.dependencies import get_supabase_client
        db = get_supabase_client()
        buckets = db.storage.list_buckets()
        bucket_ids = [b.id for b in buckets]
        
        for bucket_id in ["documents", "thumbnails", "avatars"]:
            if bucket_id not in bucket_ids:
                print(f"Creating missing storage bucket: '{bucket_id}'...")
                db.storage.create_bucket(bucket_id, options={"public": bucket_id == "avatars"})
                print(f"Bucket '{bucket_id}' created successfully.")
    except Exception as e:
        print(f"Auto-bucket creation initialization skipped/failed: {e}")

@app.get("/")
def health_check():
    return {
        "status": "healthy",
        "service": "document-manager-api",
        "version": "1.0.0"
    }
