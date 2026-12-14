-- EDUVERSE – Migration 0013: tệp đính kèm (bài nộp, góp ý) và nhật ký lỗi hệ thống.
-- Chạy sau 0012_class_join_and_settings.sql.

-- ===============================================================
-- A. TỆP ĐÍNH KÈM
-- ===============================================================
-- Bucket riêng tư, tối đa 10 MB mỗi tệp. Đường dẫn đối tượng luôn có dạng:
--   {user_id}/submission/{submission_id}/{uuid}-{tên}   hoặc   {user_id}/feedback/{report_id}/{uuid}-{tên}
-- Thư mục đầu tiên là user_id nên chính sách Storage chỉ cần so với auth.uid().
insert into storage.buckets (id, name, public, file_size_limit)
values ('attachments', 'attachments', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

create or replace function public.can_manage_submission(sid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.submissions s where s.id = sid and public.can_manage_assignment(s.assignment_id))
$$;

create table if not exists public.submission_files (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  storage_path  text not null unique,
  file_name     text not null check (char_length(file_name) between 1 and 255),
  mime_type     text not null check (char_length(mime_type) <= 150),
  size_bytes    bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  created_at    timestamptz not null default now()
);
create index if not exists submission_files_submission_idx on public.submission_files(submission_id);

create table if not exists public.feedback_files (
  id           uuid primary key default gen_random_uuid(),
  report_id    uuid not null references public.feedback_reports(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null unique,
  file_name    text not null check (char_length(file_name) between 1 and 255),
  mime_type    text not null check (char_length(mime_type) <= 150),
  size_bytes   bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  created_at   timestamptz not null default now()
);
create index if not exists feedback_files_report_idx on public.feedback_files(report_id);

alter table public.submission_files enable row level security;
alter table public.feedback_files enable row level security;

drop policy if exists "submission_files_select" on public.submission_files;
create policy "submission_files_select" on public.submission_files for select
  using (user_id = auth.uid() or public.can_manage_submission(submission_id));

drop policy if exists "feedback_files_select" on public.feedback_files;
create policy "feedback_files_select" on public.feedback_files for select
  using (user_id = auth.uid() or public.is_at_least('admin'));

-- Ghi/xóa chỉ qua các hàm bên dưới (có kiểm tra quyền, hạn chế số lượng và trạng thái chấm bài).
revoke insert, update, delete on public.submission_files, public.feedback_files from anon, authenticated;

-- Thêm tệp vào bài nộp của chính mình. Tệp phải ĐÃ được tải lên Storage (kiểm tra tồn tại) để không đăng ký đường dẫn giả.
create or replace function public.add_submission_file(p_submission_id uuid, p_path text, p_name text, p_mime text, p_size bigint)
returns uuid language plpgsql security definer set search_path = public as $$
declare s public.submissions%rowtype; v_id uuid; v_prefix text;
begin
  select * into s from public.submissions where id = p_submission_id and user_id = auth.uid();
  if not found then raise exception 'Không tìm thấy bài nộp của bạn.'; end if;
  if s.graded_at is not null then raise exception 'Bài đã được chấm nên không thể thêm tệp.'; end if;
  v_prefix := auth.uid()::text || '/submission/' || p_submission_id::text || '/';
  if p_path is null or left(p_path, length(v_prefix)) <> v_prefix then raise exception 'Đường dẫn tệp không hợp lệ.'; end if;
  if p_name is null or btrim(p_name) = '' then raise exception 'Tên tệp không hợp lệ.'; end if;
  if p_size is null or p_size <= 0 or p_size > 10485760 then raise exception 'Tệp phải lớn hơn 0 và không quá 10 MB.'; end if;
  if (select count(*) from public.submission_files where submission_id = p_submission_id) >= 5 then
    raise exception 'Mỗi bài nộp tối đa 5 tệp đính kèm.';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'attachments' and name = p_path) then
    raise exception 'Tệp chưa được tải lên kho lưu trữ.';
  end if;
  insert into public.submission_files (submission_id, user_id, storage_path, file_name, mime_type, size_bytes)
  values (p_submission_id, auth.uid(), p_path, left(p_name, 255), left(coalesce(p_mime, ''), 150), p_size)
  returning id into v_id;
  return v_id;
end $$;

-- Xóa tệp khỏi bài nộp chưa chấm. Trả về đường dẫn để ứng dụng xóa đối tượng Storage.
create or replace function public.remove_submission_file(p_file_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare f public.submission_files%rowtype; v_graded timestamptz;
begin
  select * into f from public.submission_files where id = p_file_id and user_id = auth.uid();
  if not found then raise exception 'Không tìm thấy tệp.'; end if;
  select graded_at into v_graded from public.submissions where id = f.submission_id;
  if v_graded is not null then raise exception 'Bài đã được chấm nên không thể xóa tệp.'; end if;
  delete from public.submission_files where id = f.id;
  return f.storage_path;
end $$;

create or replace function public.add_feedback_file(p_report_id uuid, p_path text, p_name text, p_mime text, p_size bigint)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_prefix text;
begin
  if not exists (select 1 from public.feedback_reports where id = p_report_id and user_id = auth.uid()) then
    raise exception 'Không tìm thấy báo cáo của bạn.';
  end if;
  v_prefix := auth.uid()::text || '/feedback/' || p_report_id::text || '/';
  if p_path is null or left(p_path, length(v_prefix)) <> v_prefix then raise exception 'Đường dẫn tệp không hợp lệ.'; end if;
  if p_name is null or btrim(p_name) = '' then raise exception 'Tên tệp không hợp lệ.'; end if;
  if p_size is null or p_size <= 0 or p_size > 10485760 then raise exception 'Tệp phải lớn hơn 0 và không quá 10 MB.'; end if;
  if (select count(*) from public.feedback_files where report_id = p_report_id) >= 3 then
    raise exception 'Mỗi báo cáo tối đa 3 tệp đính kèm.';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'attachments' and name = p_path) then
    raise exception 'Tệp chưa được tải lên kho lưu trữ.';
  end if;
  insert into public.feedback_files (report_id, user_id, storage_path, file_name, mime_type, size_bytes)
  values (p_report_id, auth.uid(), p_path, left(p_name, 255), left(coalesce(p_mime, ''), 150), p_size)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.remove_feedback_file(p_file_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare f public.feedback_files%rowtype;
begin
  select * into f from public.feedback_files where id = p_file_id and user_id = auth.uid();
  if not found then raise exception 'Không tìm thấy tệp.'; end if;
  delete from public.feedback_files where id = f.id;
  return f.storage_path;
end $$;

-- Chính sách Storage cho bucket attachments.
drop policy if exists "attachments_insert_own" on storage.objects;
create policy "attachments_insert_own" on storage.objects for insert
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text and public.is_at_least('student'));

drop policy if exists "attachments_select_own" on storage.objects;
create policy "attachments_select_own" on storage.objects for select
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text);

-- Giáo viên quản lý bài tập đọc tệp bài nộp; quản trị viên đọc tệp góp ý.
drop policy if exists "attachments_select_manager" on storage.objects;
create policy "attachments_select_manager" on storage.objects for select
  using (
    bucket_id = 'attachments' and (
      exists (select 1 from public.submission_files f where f.storage_path = objects.name and public.can_manage_submission(f.submission_id))
      or (public.is_at_least('admin') and exists (select 1 from public.feedback_files ff where ff.storage_path = objects.name))
    )
  );

-- Chủ sở hữu xóa được tệp của mình, trừ tệp thuộc bài nộp đã chấm (giữ nguyên bằng chứng chấm điểm).
drop policy if exists "attachments_delete_own" on storage.objects;
create policy "attachments_delete_own" on storage.objects for delete
  using (
    bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (
      select 1 from public.submission_files f join public.submissions s on s.id = f.submission_id
       where f.storage_path = objects.name and s.graded_at is not null
    )
  );

-- ===============================================================
-- B. NHẬT KÝ LỖI HỆ THỐNG
-- ===============================================================
-- Lỗi từ máy chủ (onRequestError) và trình duyệt (error boundary) được ghi qua log_error(), gộp theo "dấu vân tay"
-- (nguồn + thông điệp + route) để một lỗi lặp lại chỉ tăng bộ đếm. Ứng dụng đã lọc email/token khỏi nội dung trước khi gửi.
create table if not exists public.error_logs (
  id          bigint generated always as identity primary key,
  fingerprint text not null unique,
  source      text not null check (source in ('server', 'client')),
  message     text not null,
  stack       text,
  route       text,
  digest      text,
  occurrences int not null default 1,
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists error_logs_last_seen_idx on public.error_logs(last_seen desc);

alter table public.error_logs enable row level security;
drop policy if exists "error_logs_select_admin" on public.error_logs;
create policy "error_logs_select_admin" on public.error_logs for select using (public.is_at_least('admin'));
drop policy if exists "error_logs_update_admin" on public.error_logs;
create policy "error_logs_update_admin" on public.error_logs for update
  using (public.is_at_least('admin')) with check (public.is_at_least('admin'));
drop policy if exists "error_logs_delete_admin" on public.error_logs;
create policy "error_logs_delete_admin" on public.error_logs for delete using (public.is_at_least('admin'));
revoke insert on public.error_logs from anon, authenticated;

-- Ghi lỗi. Gọi được cả khi chưa đăng nhập (lỗi ở trang đăng nhập cũng cần được ghi), nên phải tự chống lạm dụng:
-- cắt độ dài, tối đa 2000 dòng, tối đa 30 lỗi MỚI mỗi phút; lỗi đã có chỉ tăng bộ đếm.
create or replace function public.log_error(p_source text, p_message text, p_stack text, p_route text, p_digest text)
returns void language plpgsql security definer set search_path = public as $$
declare v_source text; v_msg text; v_route text; v_fp text;
begin
  v_source := case when p_source = 'server' then 'server' else 'client' end;
  v_msg := left(coalesce(nullif(btrim(p_message), ''), '(không có thông điệp)'), 500);
  v_route := left(coalesce(p_route, ''), 300);
  v_fp := md5(v_source || '|' || v_route || '|' || left(v_msg, 200));

  update public.error_logs
     set occurrences = occurrences + 1, last_seen = now(), resolved_at = null
   where fingerprint = v_fp;
  if found then return; end if;

  if (select count(*) from public.error_logs) >= 2000 then return; end if;
  if (select count(*) from public.error_logs where first_seen > now() - interval '1 minute') >= 30 then return; end if;

  insert into public.error_logs (fingerprint, source, message, stack, route, digest)
  values (v_fp, v_source, v_msg, left(p_stack, 4000), nullif(v_route, ''), left(p_digest, 100))
  on conflict (fingerprint) do update set occurrences = public.error_logs.occurrences + 1, last_seen = now(), resolved_at = null;
end $$;

grant execute on function public.log_error(text, text, text, text, text) to anon, authenticated;
