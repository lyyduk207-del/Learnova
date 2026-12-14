-- EDUVERSE – Migration 0012: chống dò mã lớp + áp dụng thật các cài đặt hệ thống (đăng ký, dung lượng tải lên, AI trả phí).
-- Chạy sau 0011_ai_lesson_plan_analysis.sql.
--
-- Lưu ý kỹ thuật: nếu ghi nhận lần sai rồi mới RAISE EXCEPTION thì giao dịch bị rollback và lần sai không được lưu.
-- Vì vậy mã sai trả về NULL (đã ghi nhận), còn việc bị khóa tạm thời mới RAISE (không cần ghi gì thêm).

create table if not exists public.class_join_failures (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists class_join_failures_user_idx on public.class_join_failures(user_id, created_at desc);
alter table public.class_join_failures enable row level security;
-- Không có policy nào: chỉ hàm SECURITY DEFINER đọc/ghi được.
revoke all on public.class_join_failures from anon, authenticated;

create or replace function public.join_class(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_id uuid; v_owner uuid; v_fail int;
begin
  if v_uid is null or not public.is_at_least('student') then raise exception 'Bạn cần đăng nhập để tham gia lớp.'; end if;

  delete from public.class_join_failures where user_id = v_uid and created_at < now() - interval '1 day';
  select count(*) into v_fail from public.class_join_failures
   where user_id = v_uid and created_at > now() - interval '15 minutes';
  if v_fail >= 10 then
    raise exception 'Bạn đã nhập sai mã lớp quá nhiều lần. Vui lòng thử lại sau 15 phút.';
  end if;

  select id, owner_id into v_id, v_owner from public.classes
   where join_code = upper(btrim(coalesce(p_code, ''))) and status = 'active';
  if not found then
    insert into public.class_join_failures (user_id) values (v_uid);
    return null;
  end if;
  if v_owner = v_uid then return v_id; end if;
  insert into public.class_members (class_id, user_id) values (v_id, v_uid) on conflict do nothing;
  return v_id;
end $$;


-- ---------------------------------------------------------------
-- Áp dụng cài đặt hệ thống. Trước đây các công tắc này chỉ được lưu mà không nơi nào đọc.
-- system_settings chỉ admin đọc được (RLS), nên cần hàm SECURITY DEFINER trả đúng từng giá trị cần thiết.
-- So sánh bằng jsonb (không ép kiểu) để một giá trị lạ không làm lỗi hàm; giá trị lạ → dùng mặc định an toàn.
-- ---------------------------------------------------------------
create or replace function public.registration_open()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select case when value = 'false'::jsonb then false when value = 'true'::jsonb then true end
                     from public.system_settings where key = 'registration.open'), true)
$$;

-- Trần 25 MB là giới hạn cứng của bucket Storage (0002); cài đặt chỉ có thể hạ thấp xuống, không nâng lên.
create or replace function public.upload_max_mb()
returns int language sql stable security definer set search_path = public as $$
  select least(25, greatest(1, coalesce((select case when jsonb_typeof(value) = 'number' then floor((value #>> '{}')::numeric)::int end
                                           from public.system_settings where key = 'upload.max_mb'), 25)))
$$;

create or replace function public.paid_ai_allowed()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select value = 'true'::jsonb from public.system_settings where key = 'ai.paid_services_allowed'), false)
$$;

grant execute on function public.registration_open() to anon, authenticated;
grant execute on function public.upload_max_mb() to authenticated;
grant execute on function public.paid_ai_allowed() to authenticated;

-- Đóng đăng ký phải có hiệu lực ở database: ai gọi thẳng API Auth bằng anon key cũng không tạo được tài khoản.
-- Hệ quả: khi đóng, MỌI cách tạo tài khoản mới (kể cả Dashboard) đều bị chặn cho tới khi mở lại.
-- Thân hàm giữ nguyên như 0001, chỉ thêm kiểm tra ở đầu.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.registration_open() then
    raise exception 'Đăng ký tài khoản mới đang tạm đóng.';
  end if;
  insert into public.profiles (id, full_name, role)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), 'student');
  return new;
end;
$$;
