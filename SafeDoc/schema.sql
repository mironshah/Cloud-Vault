-- ============================================================
-- SECURE FILE UPLOAD & DOCUMENT MANAGEMENT SYSTEM
-- SUPABASE DATABASE SCHEMA
-- ============================================================

-- ============================================================
-- EXTENSIONS
-- ============================================================

create extension if not exists pgcrypto;


-- ============================================================
-- DROP EXISTING TABLES
-- ============================================================

drop table if exists public.csv_metadata cascade;
drop table if exists public.activity_logs cascade;
drop table if exists public.file_processing_jobs cascade;
drop table if exists public.file_permissions cascade;
drop table if exists public.files cascade;
drop table if exists public.folders cascade;
drop table if exists public.profiles cascade;


-- ============================================================
-- DROP EXISTING FUNCTIONS
-- ============================================================

drop function if exists public.is_admin() cascade;
drop function if exists public.is_file_owner(uuid) cascade;
drop function if exists public.has_file_permission(uuid, uuid) cascade;
drop function if exists public.can_access_file(uuid, uuid) cascade;
drop function if exists public.can_edit_file(uuid, uuid) cascade;
drop function if exists public.handle_new_user() cascade;
drop function if exists public.set_updated_at() cascade;


-- ============================================================
-- 1. PROFILES
-- Extends Supabase auth.users
-- ============================================================

create table public.profiles (

    id uuid
        primary key
        references auth.users(id)
        on delete cascade,

    email text
        not null
        unique,

    full_name text,

    avatar_url text,

    role text
        not null
        default 'USER'
        check (role in ('USER', 'ADMIN')),

    storage_quota bigint
        not null
        default 3221225472,

    storage_used bigint
        not null
        default 0
        check (storage_used >= 0),

    is_active boolean
        not null
        default true,

    created_at timestamptz
        not null
        default now(),

    updated_at timestamptz
        not null
        default now()
);


-- ============================================================
-- 2. FOLDERS
-- ============================================================

create table public.folders (

    id uuid
        primary key
        default gen_random_uuid(),

    user_id uuid
        not null
        references public.profiles(id)
        on delete cascade,

    parent_id uuid
        references public.folders(id)
        on delete cascade,

    name text
        not null,

    created_at timestamptz
        not null
        default now(),

    updated_at timestamptz
        not null
        default now(),

    -- Prevent empty folder names
    constraint folders_name_not_empty
        check (length(trim(name)) > 0)
);


-- ============================================================
-- 3. FILES
-- ============================================================

create table public.files (

    id uuid
        primary key
        default gen_random_uuid(),

    owner_id uuid
        not null
        references public.profiles(id)
        on delete cascade,

    folder_id uuid
        references public.folders(id)
        on delete cascade,

    original_name text
        not null,

    stored_name text
        not null,

    extension text
        not null,

    mime_type text
        not null,

    size bigint
        not null
        check (size >= 0),

    hash text
        not null,

    storage_path text
        not null,

    thumbnail_path text,

    visibility text
        not null
        default 'PRIVATE'
        check (visibility in ('PRIVATE', 'PUBLIC')),

    processing_status text
        not null
        default 'PROCESSING'
        check (
            processing_status in (
                'UPLOADING',
                'UPLOADED',
                'PROCESSING',
                'COMPLETED',
                'FAILED',
                'DELETED'
            )
        ),

    processing_error text,

    download_count bigint
        not null
        default 0
        check (download_count >= 0),

    created_at timestamptz
        not null
        default now(),

    updated_at timestamptz
        not null
        default now(),

    deleted_at timestamptz
);


-- ============================================================
-- 4. FILE PERMISSIONS
-- ============================================================

create table public.file_permissions (

    id uuid
        primary key
        default gen_random_uuid(),

    file_id uuid
        not null
        references public.files(id)
        on delete cascade,

    user_id uuid
        not null
        references public.profiles(id)
        on delete cascade,

    permission text
        not null
        check (
            permission in ('VIEWER', 'EDITOR')
        ),

    created_at timestamptz
        not null
        default now(),

    constraint unique_file_user_permission
        unique (file_id, user_id)
);


-- ============================================================
-- 5. FILE PROCESSING JOBS
-- ============================================================

create table public.file_processing_jobs (

    id uuid
        primary key
        default gen_random_uuid(),

    file_id uuid
        not null
        references public.files(id)
        on delete cascade,

    job_type text
        not null
        check (
            job_type in (
                'THUMBNAIL',
                'CSV_PROCESSING'
            )
        ),

    status text
        not null
        default 'PENDING'
        check (
            status in (
                'PENDING',
                'RUNNING',
                'COMPLETED',
                'FAILED'
            )
        ),

    attempts integer
        not null
        default 0
        check (attempts >= 0),

    error_message text,

    started_at timestamptz,

    completed_at timestamptz,

    created_at timestamptz
        not null
        default now()
);


-- ============================================================
-- 6. ACTIVITY LOGS
-- ============================================================

create table public.activity_logs (

    id uuid
        primary key
        default gen_random_uuid(),

    user_id uuid
        references public.profiles(id)
        on delete set null,

    file_id uuid
        references public.files(id)
        on delete set null,

    action text
        not null
        check (
            action in (
                'UPLOAD',
                'DOWNLOAD',
                'DELETE',
                'RENAME',
                'MOVE',
                'SHARE',
                'UNSHARE',
                'VIEW'
            )
        ),

    ip_address text,

    user_agent text,

    created_at timestamptz
        not null
        default now()
);


-- ============================================================
-- 7. CSV METADATA
-- ============================================================

create table public.csv_metadata (

    id uuid
        primary key
        default gen_random_uuid(),

    file_id uuid
        not null
        references public.files(id)
        on delete cascade,

    row_count bigint
        not null
        check (row_count >= 0),

    column_count integer
        not null
        check (column_count >= 0),

    encoding text
        not null,

    columns jsonb
        not null
        default '[]'::jsonb,

    preview_data jsonb
        not null
        default '[]'::jsonb,

    created_at timestamptz
        not null
        default now(),

    updated_at timestamptz
        not null
        default now(),

    constraint unique_csv_file
        unique (file_id)
);


-- ============================================================
-- INDEXES
-- ============================================================

create index idx_profiles_email
    on public.profiles(email);

create index idx_profiles_role
    on public.profiles(role);

create index idx_profiles_is_active
    on public.profiles(is_active);


create index idx_folders_user_id
    on public.folders(user_id);

create index idx_folders_parent_id
    on public.folders(parent_id);


create index idx_files_owner_id
    on public.files(owner_id);

create index idx_files_folder_id
    on public.files(folder_id);

create index idx_files_hash
    on public.files(hash);

create index idx_files_processing_status
    on public.files(processing_status);

create index idx_files_visibility
    on public.files(visibility);

create index idx_files_deleted_at
    on public.files(deleted_at);

create index idx_files_created_at
    on public.files(created_at);


create index idx_file_permissions_file_id
    on public.file_permissions(file_id);

create index idx_file_permissions_user_id
    on public.file_permissions(user_id);


create index idx_processing_jobs_file_id
    on public.file_processing_jobs(file_id);

create index idx_processing_jobs_status
    on public.file_processing_jobs(status);


create index idx_activity_logs_user_id
    on public.activity_logs(user_id);

create index idx_activity_logs_file_id
    on public.activity_logs(file_id);

create index idx_activity_logs_created_at
    on public.activity_logs(created_at);


create index idx_csv_metadata_file_id
    on public.csv_metadata(file_id);


-- ============================================================
-- UPDATED_AT FUNCTION
-- ============================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;


-- ============================================================
-- UPDATED_AT TRIGGERS
-- ============================================================

create trigger profiles_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();


create trigger folders_updated_at
before update on public.folders
for each row
execute function public.set_updated_at();


create trigger files_updated_at
before update on public.files
for each row
execute function public.set_updated_at();


create trigger csv_metadata_updated_at
before update on public.csv_metadata
for each row
execute function public.set_updated_at();


-- ============================================================
-- SECURITY HELPER FUNCTIONS
-- ============================================================


-- ============================================================
-- CHECK ADMIN
-- SECURITY DEFINER prevents RLS recursion
-- ============================================================

create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
    select exists (
        select 1
        from public.profiles
        where id = auth.uid()
        and role = 'ADMIN'
        and is_active = true
    );
$$;


-- ============================================================
-- CHECK FILE OWNER
-- ============================================================

create or replace function public.is_file_owner(
    p_file_id uuid
)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
    select exists (
        select 1
        from public.files
        where id = p_file_id
        and owner_id = auth.uid()
        and deleted_at is null
    );
$$;


-- ============================================================
-- CHECK FILE PERMISSION
-- ============================================================

create or replace function public.has_file_permission(
    p_file_id uuid,
    p_user_id uuid
)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
    select exists (
        select 1
        from public.file_permissions
        where file_id = p_file_id
        and user_id = p_user_id
    );
$$;


-- ============================================================
-- CHECK FILE ACCESS
-- ============================================================

create or replace function public.can_access_file(
    p_file_id uuid,
    p_user_id uuid
)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
    select exists (
        select 1
        from public.files f
        where f.id = p_file_id
        and f.deleted_at is null
        and (
            f.owner_id = p_user_id
            or f.visibility = 'PUBLIC'
            or exists (
                select 1
                from public.file_permissions fp
                where fp.file_id = f.id
                and fp.user_id = p_user_id
            )
        )
    );
$$;


-- ============================================================
-- CHECK EDIT ACCESS
-- ============================================================

create or replace function public.can_edit_file(
    p_file_id uuid,
    p_user_id uuid
)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
    select exists (
        select 1
        from public.files f
        where f.id = p_file_id
        and f.deleted_at is null
        and (
            f.owner_id = p_user_id
            or exists (
                select 1
                from public.file_permissions fp
                where fp.file_id = f.id
                and fp.user_id = p_user_id
                and fp.permission = 'EDITOR'
            )
        )
    );
$$;


-- ============================================================
-- PROFILE RLS
-- ============================================================

alter table public.profiles enable row level security;


create policy "profiles_owner_select"
on public.profiles
for select
using (
    id = auth.uid()
);


create policy "profiles_admin_select"
on public.profiles
for select
using (
    public.is_admin()
);


create policy "profiles_owner_insert"
on public.profiles
for insert
with check (
    id = auth.uid()
);


create policy "profiles_owner_update"
on public.profiles
for update
using (
    id = auth.uid()
)
with check (
    id = auth.uid()
);


-- ============================================================
-- FOLDERS RLS
-- ============================================================

alter table public.folders enable row level security;


create policy "folders_owner_access"
on public.folders
for all
using (
    user_id = auth.uid()
)
with check (
    user_id = auth.uid()
);


-- ============================================================
-- FILES RLS
-- ============================================================

alter table public.files enable row level security;


-- Owner
create policy "files_owner_access"
on public.files
for all
using (
    owner_id = auth.uid()
)
with check (
    owner_id = auth.uid()
);


-- Public/shared read access
create policy "files_shared_select"
on public.files
for select
using (
    public.can_access_file(
        id,
        auth.uid()
    )
);


-- Editor access
create policy "files_editor_update"
on public.files
for update
using (
    public.can_edit_file(
        id,
        auth.uid()
    )
)
with check (
    public.can_edit_file(
        id,
        auth.uid()
    )
);


-- Admin access
create policy "files_admin_access"
on public.files
for all
using (
    public.is_admin()
)
with check (
    public.is_admin()
);


-- ============================================================
-- FILE PERMISSIONS RLS
-- ============================================================

alter table public.file_permissions enable row level security;


-- Owner can manage sharing
create policy "permissions_owner_manage"
on public.file_permissions
for all
using (
    public.is_file_owner(file_id)
)
with check (
    public.is_file_owner(file_id)
);


-- Shared user can see their own permission
create policy "permissions_user_select"
on public.file_permissions
for select
using (
    user_id = auth.uid()
);


-- Admin can manage all permissions
create policy "permissions_admin_manage"
on public.file_permissions
for all
using (
    public.is_admin()
)
with check (
    public.is_admin()
);


-- ============================================================
-- FILE PROCESSING JOBS RLS
-- ============================================================

alter table public.file_processing_jobs enable row level security;


create policy "processing_owner_select"
on public.file_processing_jobs
for select
using (
    exists (
        select 1
        from public.files f
        where f.id = file_processing_jobs.file_id
        and f.owner_id = auth.uid()
    )
);


create policy "processing_admin_access"
on public.file_processing_jobs
for all
using (
    public.is_admin()
)
with check (
    public.is_admin()
);


-- ============================================================
-- ACTIVITY LOGS RLS
-- ============================================================

alter table public.activity_logs enable row level security;


create policy "activity_owner_select"
on public.activity_logs
for select
using (
    user_id = auth.uid()
);


create policy "activity_admin_access"
on public.activity_logs
for all
using (
    public.is_admin()
)
with check (
    public.is_admin()
);


-- ============================================================
-- CSV METADATA RLS
-- ============================================================

alter table public.csv_metadata enable row level security;


create policy "csv_metadata_access"
on public.csv_metadata
for select
using (
    public.can_access_file(
        file_id,
        auth.uid()
    )
);


create policy "csv_metadata_admin_access"
on public.csv_metadata
for all
using (
    public.is_admin()
)
with check (
    public.is_admin()
);


-- ============================================================
-- AUTH USER → PROFILE TRIGGER
-- ============================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin

    insert into public.profiles (
        id,
        email,
        full_name,
        avatar_url,
        role,
        storage_quota,
        storage_used,
        is_active
    )
    values (
        new.id,
        new.email,
        coalesce(
            new.raw_user_meta_data ->> 'full_name',
            ''
        ),
        coalesce(
            new.raw_user_meta_data ->> 'avatar_url',
            ''
        ),
        'USER',
        3221225472,
        0,
        true
    );

    return new;

end;
$$;


drop trigger if exists on_auth_user_created
on auth.users;


create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();


-- ============================================================
-- STORAGE BUCKET
-- ============================================================

insert into storage.buckets (
    id,
    name,
    public
)
values (
    'documents',
    'documents',
    false
)
on conflict (id)
do update set
    public = false;


-- ============================================================
-- STORAGE RLS
-- ============================================================


-- Authenticated users can upload to their own folder.
-- Recommended storage path:
--
-- <user_id>/<stored_filename>
--

create policy "documents_user_upload"
on storage.objects
for insert
to authenticated
with check (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = auth.uid()::text
);


-- Users can view objects they own or have access to.
create policy "documents_user_select"
on storage.objects
for select
to authenticated
using (
    bucket_id = 'documents'
    and (
        (storage.foldername(name))[1] = auth.uid()::text
        or public.is_admin()
    )
);


-- Users can update their own objects.
create policy "documents_user_update"
on storage.objects
for update
to authenticated
using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = auth.uid()::text
);


-- Users can delete their own objects.
create policy "documents_user_delete"
on storage.objects
for delete
to authenticated
using (
    bucket_id = 'documents'
    and (
        (storage.foldername(name))[1] = auth.uid()::text
        or public.is_admin()
    )
);


-- ============================================================
-- BACKEND SERVICE ROLE PRIVILEGES
-- ============================================================

grant usage on schema public
to service_role;

grant all privileges on all tables in schema public
to service_role;

grant all privileges on all sequences in schema public
to service_role;


-- ============================================================
-- GRANT FUNCTION EXECUTION
-- ============================================================

grant execute on function public.is_admin()
to authenticated;

grant execute on function public.is_file_owner(uuid)
to authenticated;

grant execute on function public.has_file_permission(uuid, uuid)
to authenticated;

grant execute on function public.can_access_file(uuid, uuid)
to authenticated;

grant execute on function public.can_edit_file(uuid, uuid)
to authenticated;


-- ============================================================
-- END OF SCHEMA
-- ============================================================