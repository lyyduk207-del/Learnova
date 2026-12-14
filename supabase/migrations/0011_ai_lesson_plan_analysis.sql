-- EDUVERSE – Migration 0011: AI lesson planning and plain-text document analysis.
-- Requires 0010_learning_tools.sql.

alter table public.ai_usage_logs drop constraint if exists ai_usage_logs_kind_check;
alter table public.ai_usage_logs add constraint ai_usage_logs_kind_check
  check (kind in ('tutor', 'question_draft', 'lesson_plan', 'document_analysis'));

create or replace function public.ai_begin(p_kind text, p_prompt_chars int)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_enabled boolean; v_limit int; v_id uuid;
begin
  if v_uid is null or not public.is_at_least('student') then raise exception 'Bạn cần đăng nhập để dùng AI.'; end if;
  if p_kind not in ('tutor','question_draft','lesson_plan','document_analysis') then raise exception 'Loại yêu cầu AI không hợp lệ.'; end if;
  if p_kind in ('question_draft','lesson_plan') and not public.is_at_least('teacher') then raise exception 'Chỉ giáo viên được dùng chức năng soạn nội dung giảng dạy.'; end if;
  select coalesce((value #>> '{}')::boolean, false) into v_enabled from public.system_settings where key = 'ai.enabled';
  if not coalesce(v_enabled, false) then raise exception 'Tính năng AI đang tắt. Super Admin cần bật trong cài đặt hệ thống.'; end if;
  select coalesce((value #>> '{}')::int, 20) into v_limit from public.system_settings where key = 'ai.hourly_limit';
  if (select count(*) from public.ai_usage_logs where user_id = v_uid and created_at > now() - interval '1 hour') >= coalesce(v_limit, 20) then
    raise exception 'Bạn đã dùng hết số lượt AI trong giờ này. Vui lòng thử lại sau.';
  end if;
  insert into public.ai_usage_logs (user_id, kind, prompt_chars) values (v_uid, p_kind, greatest(coalesce(p_prompt_chars, 0), 0)) returning id into v_id;
  return v_id;
end $$;
