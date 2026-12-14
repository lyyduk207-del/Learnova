-- EDUVERSE – Migration 0009: preview and shared-file storage access.
-- Run after 0008_question_edit.sql.
-- Add optional extracted text. This release indexes plain text/CSV uploaded through the app;
-- PDF/Office OCR extraction still requires a dedicated worker or external parser.
alter table public.documents add column if not exists extracted_text text not null default '';
-- Giới hạn cứng để một tài liệu không thể vượt giới hạn 1 MB của kiểu tsvector (khi đó mọi INSERT/UPDATE sẽ lỗi).
alter table public.documents drop constraint if exists documents_extracted_text_len;
alter table public.documents add constraint documents_extracted_text_len check (char_length(extracted_text) <= 200000);

-- Cột generated bắt buộc dùng biểu thức IMMUTABLE. array_to_string() chỉ là STABLE nên Postgres sẽ từ chối
-- ("generation expression is not immutable"). Với text[] kiểu cơ bản kết quả luôn xác định, nên bọc bằng
-- hàm IMMUTABLE là an toàn.
create or replace function public.immutable_array_to_string(p_arr text[], p_sep text)
returns text language sql immutable parallel safe as $$
  select array_to_string(p_arr, p_sep)
$$;

alter table public.documents add column if not exists search_vector tsvector generated always as (
  setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
  setweight(to_tsvector('simple', coalesce(description, '')), 'B') ||
  setweight(to_tsvector('simple', coalesce(public.immutable_array_to_string(keywords, ' '), '')), 'C') ||
  setweight(to_tsvector('simple', coalesce(extracted_text, '')), 'D')
) stored;
create index if not exists documents_search_vector_idx on public.documents using gin(search_vector);

-- Shared documents are readable by authenticated users through documents RLS;
-- this policy grants access only to object paths referenced by a visible shared document.

drop policy if exists "documents_storage_select_shared" on storage.objects;
create policy "documents_storage_select_shared" on storage.objects for select
using (
  bucket_id = 'documents'
  and exists (
    select 1
    from public.document_versions v
    join public.documents d on d.id = v.document_id
    where v.storage_path = storage.objects.name
      and d.visibility = 'shared'
      and d.deleted_at is null
      and public.is_at_least('student')
  )
);

comment on policy "documents_storage_select_shared" on storage.objects is
  'Allows authenticated students and above to read only files belonging to non-deleted shared documents visible through documents RLS.';
