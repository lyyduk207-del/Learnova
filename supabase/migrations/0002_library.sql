-- EDUVERSE – Migration 0002: Knowledge Library (Đợt 2, phần 1)
-- Chạy SAU 0001_foundation.sql.

create extension if not exists pg_trgm;

-- Mọi người dùng đăng nhập được quản lý tài liệu CÁ NHÂN của mình (thư viện tri thức cá nhân).
-- Việc chia sẻ cho người khác vẫn yêu cầu giáo viên trở lên (xem policy documents).
insert into public.role_permissions (role_key, permission_key) values ('student', 'library.write')
on conflict do nothing;

-- ---------------------------------------------------------------
-- Cây phân loại linh hoạt: kind là văn bản tự do ("cấp học", "khối", "môn", "trường", "khoa", "chủ đề"...)
-- để quản trị tự tạo/sửa/xóa/sắp xếp mà không lập trình cứng.
-- ---------------------------------------------------------------
create table public.taxonomy_nodes (
  id          uuid primary key default gen_random_uuid(),
  parent_id   uuid references public.taxonomy_nodes(id) on delete restrict,
  scheme      text not null default 'open' check (scheme in ('school','university','open')),
  kind        text not null check (char_length(kind) between 1 and 40),
  name        text not null check (char_length(name) between 1 and 120),
  position    int  not null default 0,
  created_by  uuid references public.profiles(id) on delete set null,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index taxonomy_parent_idx on public.taxonomy_nodes(parent_id, position) where deleted_at is null;
create trigger taxonomy_updated_at before update on public.taxonomy_nodes
  for each row execute function public.set_updated_at();

alter table public.taxonomy_nodes enable row level security;
create policy "taxonomy_read" on public.taxonomy_nodes for select
  using (auth.uid() is not null and deleted_at is null);
create policy "taxonomy_write_admin" on public.taxonomy_nodes for all
  using (public.is_at_least('admin')) with check (public.is_at_least('admin'));

-- ---------------------------------------------------------------
-- Tài liệu
-- ---------------------------------------------------------------
create table public.documents (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null references public.profiles(id) on delete cascade,
  title              text not null check (char_length(title) between 1 and 200),
  description        text check (char_length(description) <= 2000),
  taxonomy_node_id   uuid references public.taxonomy_nodes(id) on delete set null,
  source_type        text not null check (source_type in ('file','link')),
  external_url       text check (external_url is null or external_url ~* '^https?://'),
  visibility         text not null default 'private' check (visibility in ('private','shared')),
  keywords           text[] not null default '{}',
  current_version_no int  not null default 0,
  deleted_at         timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint link_has_url check (source_type <> 'link' or external_url is not null)
);
create index documents_owner_idx on public.documents(owner_id, created_at desc) where deleted_at is null;
create index documents_node_idx on public.documents(taxonomy_node_id) where deleted_at is null;
create index documents_title_trgm on public.documents using gin (title gin_trgm_ops);
create index documents_keywords_idx on public.documents using gin (keywords);
create trigger documents_updated_at before update on public.documents
  for each row execute function public.set_updated_at();

alter table public.documents enable row level security;

create policy "documents_select" on public.documents for select using (
  owner_id = auth.uid()
  or public.is_at_least('admin')
  or (visibility = 'shared' and deleted_at is null and public.is_at_least('student'))
);
create policy "documents_insert_own" on public.documents for insert
  with check (owner_id = auth.uid() and public.is_at_least('student'));
create policy "documents_update_own_or_admin" on public.documents for update
  using (owner_id = auth.uid() or public.is_at_least('admin'))
  with check (owner_id = auth.uid() or public.is_at_least('admin'));
-- Không có policy delete: chỉ xóa mềm bằng cách đặt deleted_at.

-- Chia sẻ (visibility = 'shared') chỉ giáo viên trở lên được đặt.
create or replace function public.guard_document_sharing()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.visibility = 'shared'
     and (tg_op = 'INSERT' or old.visibility is distinct from 'shared')
     and auth.uid() is not null
     and not public.is_at_least('teacher') then
    raise exception 'Chỉ giáo viên trở lên được chia sẻ tài liệu.';
  end if;
  return new;
end;
$$;
create trigger documents_guard_sharing before insert or update on public.documents
  for each row execute function public.guard_document_sharing();

-- ---------------------------------------------------------------
-- Phiên bản tệp (lịch sử, không ghi đè)
-- ---------------------------------------------------------------
create table public.document_versions (
  id            uuid primary key default gen_random_uuid(),
  document_id   uuid not null references public.documents(id) on delete cascade,
  version_no    int  not null,
  storage_path  text not null,
  file_name     text not null,
  mime_type     text not null,
  size_bytes    bigint not null check (size_bytes >= 0),
  uploaded_by   uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (document_id, version_no)
);
create index document_versions_doc_idx on public.document_versions(document_id, version_no desc);

alter table public.document_versions enable row level security;
create policy "versions_select" on public.document_versions for select using (
  exists (select 1 from public.documents d where d.id = document_id)  -- kế thừa RLS của documents
);
create policy "versions_insert_owner" on public.document_versions for insert with check (
  exists (select 1 from public.documents d where d.id = document_id and d.owner_id = auth.uid())
);

-- ---------------------------------------------------------------
-- Tag
-- ---------------------------------------------------------------
create table public.tags (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 40),
  created_at  timestamptz not null default now(),
  unique (owner_id, name)
);
create table public.document_tags (
  document_id uuid not null references public.documents(id) on delete cascade,
  tag_id      uuid not null references public.tags(id) on delete cascade,
  primary key (document_id, tag_id)
);
create index document_tags_tag_idx on public.document_tags(tag_id);

alter table public.tags enable row level security;
alter table public.document_tags enable row level security;
create policy "tags_own" on public.tags for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "document_tags_own" on public.document_tags for all
  using (exists (select 1 from public.documents d where d.id = document_id and d.owner_id = auth.uid()))
  with check (exists (select 1 from public.documents d where d.id = document_id and d.owner_id = auth.uid()));

-- ---------------------------------------------------------------
-- Storage: bucket riêng tư. Đường dẫn bắt buộc: <user_id>/<document_id>/v<n>-<tên tệp>
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 26214400)   -- 25 MB
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

create policy "documents_storage_select_own" on storage.objects for select
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "documents_storage_insert_own" on storage.objects for insert
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "documents_storage_delete_own" on storage.objects for delete
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
