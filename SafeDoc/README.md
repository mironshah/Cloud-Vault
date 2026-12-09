# Cloud Vault - Secure File Upload & Document Management System

A production-ready, full-stack Document Management System (DMS) built using **React (TypeScript + Tailwind CSS)** for the user interface, **FastAPI (Python)** for the API gateway, **Supabase** for user authentication, PostgreSQL database, and private object storage, and **Redis + Celery** for heavy asynchronous background processing (such as image thumbnail generation and CSV analytical parses).

---

## 1. High-Level System Architecture

The application is structured into isolated frontend, backend, database, and background processing layers to ensure fast file uploads, strong security checks, and modular scalability.

```
                  ┌──────────────────────┐
                  │       React UI       │
                  │ TypeScript + Tailwind│
                  └──────────┬───────────┘
                             │
                      HTTPS  │ (JWT Bearer Token)
                             ▼
                  ┌──────────────────────┐
                  │       FastAPI        │
                  │   Python API Server  │
                  └──────┬─────────┬─────┘
                         │         │
      DB queries & RLS   │         │ Submit Background Tasks
      (signed uploads)   ▼         ▼
          ┌────────────────┐     ┌──────────────┐
          │    Supabase    │     │ Redis Broker │
          │ (Auth, DB,     │     │  Job Queue   │
          │  Storage)      │     └──────┬───────┘
          └────────────────┘            │
                                        ▼
                                 ┌──────────────┐
                                 │    Celery    │
                                 │ Python Worker│
                                 └──────┬───────┘
                                        │ Route jobs
                  ┌─────────────────────┼────────────────────┐
                  ▼                     ▼                    ▼
          [Image Processing]     [CSV Processing]    [Metadata Update]
          Generate 300x300       Measure rows/cols,  Complete task state,
          cropped thumbnails     neutralize formula  increment counters,
          with Pillow            injections (Pandas) database saves
                  │                     │                    │
                  └─────────────────────┼────────────────────┘
                                        ▼
                               ┌────────────────┐
                               │ Supabase Storage│
                               │  'thumbnails'  │
                               └────────────────┘
```

---

## 2. Key Features & Operations

### Authentication & Authorization
- **Supabase Auth Integration**: Email/password sign-up, password resets, and session management. Signup creates a confirmed account through the backend.
- **Backend Token Verification**: The API server never trusts client-supplied User IDs. It decodes the authorization Bearer JWT and extracts the user identifier and roles.
- **Deactivation Guards**: Deactivated accounts have active sessions automatically blocked at the endpoint gateway.

### File Validation Pipeline
Validation is strictly enforced on the server-side before permanent storage:
1. **Filename Safety**: Detects and rejects path traversal elements (e.g. `../../`, `\..\`, null bytes `\x00`). Filenames are sanitized, stripping symbols while keeping extensions.
2. **File Size Limits**: Enforces environment-configured limits (defaulting to 50MB for PDFs/DOCX, 100MB for Keynote presentations and CSV datasets, and 20MB for images).
3. **MIME & Byte Signatures**: Performs MIME checks and matches content header magic-bytes (including ZIP signatures for Keynote packages).
4. **Quota Controls**: Verifies if `current_usage + new_file_size <= quota`. Rejects uploads immediately if the user exceeds limits.

### Storage & Sharing Architecture
- **Cryptographic Duplicate Detection**: Uses content SHA-256 hashing. If a file duplicate exists in the user's files, it flags a `409 Conflict`, prompting the user to cancel or bypass ("Upload Anyway").
- **Private Buckets & Expiring Links**: Files are placed in private Supabase Storage buckets. Direct download requests generate a 15-minute expiring signed URL.
- **Collaborator Shares**: File owners can share read (`VIEWER`) or read/write (`EDITOR`) access with other users using their email addresses, triggering email alerts.
- **System Activity Auditing**: Logs UPLOAD, DOWNLOAD, DELETE, RENAME, MOVE, SHARE, UNSHARE, and VIEW actions with client IPs and user agents in the database.

---

## 3. Tech Stack Components

- **Frontend**: React, TypeScript, Tailwind CSS, React Router, TanStack Query, Axios, React Hook Form, Zod, Lucide React, and Recharts (for administrative and user metrics).
- **Backend**: Python, FastAPI, Uvicorn, Pydantic (data parsing/settings), Supabase Python client, python-multipart.
- **Processing Queue**: Redis (message broker and sliding-window rate limiters), Celery.
- **Document Processing**: Pillow (image scaling), Pandas (CSV parsing and encoding detection).
- **Emails**: Optional backend notifications. Signup creates an immediately confirmed account and sends no confirmation email.

---

## 4. Getting Started & Running Locally

### Step A: Start Redis (Optional)
Redis is optional for local registration and API use; without it, the backend uses in-memory fallbacks. Start it for queued file processing and shared rate limits:
```bash
# In the project root directory
docker-compose up -d
```
*Note: This runs a local Redis instance on port `6379`.*

### Step B: Configure & Run Backend (FastAPI + Worker)

1. Navigate to the backend directory and create a Python virtual environment:
   ```bash
   cd backend
   python3 -m venv .venv
   source .venv/bin/activate
   ```

2. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```

3. Create and configure your `.env` file:
   ```bash
   cp .env.example .env
   ```
   Set `SUPABASE_URL`, `SUPABASE_ANON_KEY` (publishable key), and `SUPABASE_SERVICE_ROLE_KEY` (the new secret key, or legacy service-role key) from your Supabase project. Keep the secret/service-role key only in `backend/.env`; never put it in the frontend.

   Apply [`schema.sql`](./schema.sql) in the SQL editor of a **new development Supabase project** before registering users. It drops and recreates the app tables, so do not run it against a database with data you need to keep.

   Frontend registration calls the backend, which uses the server-only Supabase service key to create an immediately confirmed account. In Supabase, keep the Email provider enabled so password sign-in works; turn off only **Confirm email** if you also want Supabase's direct signup flow to skip email. No SMTP is needed for this app's backend-created accounts. This skips proof of email ownership, so users can register with another person's address; do not use this flow where verified identity is required.

4. Run the API web server from `backend/`:
   ```bash
   uvicorn app.main:app --reload --port 8001
   ```
   Confirm it is running by opening [http://localhost:8001/](http://localhost:8001/); it should return `{"status":"healthy", ...}`.

5. In a new activated shell session, run the Celery worker task:
   ```bash
   celery -A app.workers.celery_app worker --loglevel=info
   ```

### Step C: Configure & Run Frontend (React)

1. In a separate terminal, navigate to the frontend directory:
   ```bash
   cd frontend
   cp .env.example .env
   ```

2. Set `REACT_APP_SUPABASE_URL` and `REACT_APP_SUPABASE_ANON_KEY` (publishable key) to the same Supabase project values used by the backend. `REACT_APP_API_URL` should remain `http://localhost:8001/api` for local development.

3. Install node packages:
   ```bash
   npm ci
   ```

4. Launch or restart the local development server after editing `.env`:
   ```bash
   npm start
   ```
   *The browser should open [http://localhost:3000](http://localhost:3000).*

---

## 5. Supabase Storage Buckets

To store document uploads and generated image previews, the system utilizes two private storage buckets in your Supabase project. While the backend API automatically creates these buckets on application startup, you can also manage or create them manually in your Supabase Dashboard:

1. **`documents`**:
   - **Visibility**: Private (not public).
   - **Purpose**: Stores the original uploaded user files (PDFs, DOCX, Images, CSVs, TXTs). Access is managed via backend expiring signed URLs.
   
2. **`thumbnails`**:
   - **Visibility**: Private (not public).
   - **Purpose**: Stores the generated `300x300` pixel image preview thumbnails generated by the background processing pipeline.
