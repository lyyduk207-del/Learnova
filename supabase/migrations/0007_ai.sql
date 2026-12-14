-- EDUVERSE – Migration 0007: AI Gateway (Đợt 3). Chạy SAU 0001.
-- Nguyên tắc: AI mặc định TẮT (ai.enabled = false), chỉ Super Admin bật. Không lưu nội dung hội thoại,
-- chỉ lưu nhật ký sử dụng (loại, độ dài, kết quả) để giới hạn tần suất và theo dõi chi phí.

insert into public.system_settings (key, value, description) values
  ('ai.hourly_limit', '20', 'Số yêu cầu AI tối đa mỗi người mỗi giờ.')
on conflict (key) do nothing;

create table public.ai_usage_logs (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  kind          text not null check (kind in ('tutor','question_draft')),
  prompt_chars  int not null check (prompt_chars >= 0),
  response_chars int,
  ok            boolean,
  error_code    text check (char_length(error_code) <= 60),
  created_at    timestamptz not null default now()
);
create index ai_usage_user_idx on public.ai_usage_logs(user_id, created_at desc);
alter table public.ai_usage_logs enable row level security;
create policy "ai_usage_select" on public.ai_usage_logs for select using (user_id = auth.uid() or public.is_at_least('admin'));
revoke insert, update, delete on public.ai_usage_logs from anon, authenticated;

create or replace function public.ai_status()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_enabled boolean; v_limit int; v_used int;
begin
  select coalesce((value #>> '{}')::boolean, false) into v_enabled from public.system_settings where key = 'ai.enabled';
  select coalesce((value #>> '{}')::int, 20) into v_limit from public.system_settings where key = 'ai.hourly_limit';
  select count(*) into v_used from public.ai_usage_logs where user_id = auth.uid() and created_at > now() - interval '1 hour';
  return jsonb_build_object('enabled', coalesce(v_enabled, false), 'hourly_limit', coalesce(v_limit, 20), 'used_last_hour', v_used);
end $$;

-- Mở một lượt dùng AI: kiểm tra đăng nhập, công tắc, hạn mức; trả về id nhật ký.
create or replace function public.ai_begin(p_kind text, p_prompt_chars int)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_enabled boolean; v_limit int; v_id uuid;
begin
  if v_uid is null or not public.is_at_least('student') then raise exception 'Bạn cần đăng nhập để dùng AI.'; end if;
  if p_kind = 'question_draft' and not public.is_at_least('teacher') then raise exception 'Chỉ giáo viên được nhờ AI soạn câu hỏi.'; end if;
  select coalesce((value #>> '{}')::boolean, false) into v_enabled from public.system_settings where key = 'ai.enabled';
  if not coalesce(v_enabled, false) then raise exception 'Tính năng AI đang tắt. Super Admin cần bật trong cài đặt hệ thống.'; end if;
  select coalesce((value #>> '{}')::int, 20) into v_limit from public.system_settings where key = 'ai.hourly_limit';
  if (select count(*) from public.ai_usage_logs where user_id = v_uid and created_at > now() - interval '1 hour') >= coalesce(v_limit, 20) then
    raise exception 'Bạn đã dùng hết số lượt AI trong giờ này. Vui lòng thử lại sau.';
  end if;
  insert into public.ai_usage_logs (user_id, kind, prompt_chars) values (v_uid, p_kind, greatest(coalesce(p_prompt_chars, 0), 0)) returning id into v_id;
  return v_id;
end $$;

create or replace function public.ai_finish(p_id uuid, p_ok boolean, p_response_chars int, p_error text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.ai_usage_logs
     set ok = p_ok, response_chars = p_response_chars, error_code = left(p_error, 60)
   where id = p_id and user_id = auth.uid() and ok is null;
end $$;
