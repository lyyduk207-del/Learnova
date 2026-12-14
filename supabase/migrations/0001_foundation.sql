-- EDUVERSE – Migration 0001: Foundation (Đợt 1)
-- Chạy trong Supabase SQL Editor hoặc bằng `supabase db push`.
-- Bao gồm: roles, permissions, profiles, notifications, system_settings, audit_logs + RLS.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------
-- Tiện ích
-- ---------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------
-- Vai trò & quyền (RBAC)
-- ---------------------------------------------------------------
create table public.roles (
  key         text primary key,
  label       text not null,
  rank        int  not null unique,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.permissions (
  key         text primary key,
  description text not null,
  created_at  timestamptz not null default now()
);

create table public.role_permissions (
  role_key       text not null references public.roles(key) on delete cascade,
  permission_key text not null references public.permissions(key) on delete cascade,
  primary key (role_key, permission_key)
);

insert into public.roles (key, label, rank) values
  ('guest', 'Khách', 0),
  ('student', 'Học viên', 1),
  ('teacher', 'Giáo viên', 2),
  ('admin', 'Quản trị viên', 3),
  ('super_admin', 'Super Admin', 4);

insert into public.permissions (key, description) values
  ('library.read', 'Xem thư viện tài liệu'),
  ('library.write', 'Tải lên và quản lý tài liệu'),
  ('course.read', 'Xem khóa học'),
  ('course.manage', 'Tạo và quản lý khóa học'),
  ('exam.take', 'Làm bài thi'),
  ('exam.manage', 'Quản lý ngân hàng câu hỏi và đề thi'),
  ('ai.use', 'Sử dụng tính năng AI'),
  ('ai.configure', 'Cấu hình nhà cung cấp AI'),
  ('canva.use', 'Sử dụng Canva Studio'),
  ('community.post', 'Đăng bài và bình luận'),
  ('feedback.submit', 'Gửi góp ý và báo lỗi'),
  ('feedback.triage', 'Xử lý góp ý và báo lỗi'),
  ('users.manage', 'Quản lý người dùng'),
  ('system.manage', 'Quản trị hệ thống');

-- Gán quyền theo vai trò (khớp src/modules/access/roles.ts)
insert into public.role_permissions (role_key, permission_key)
select r.key, p.key
from public.roles r
join public.permissions p on (
  (r.key = 'student' and p.key in ('library.read','course.read','exam.take','ai.use','community.post','feedback.submit'))
  or (r.key = 'teacher' and p.key in ('library.read','library.write','course.read','course.manage','exam.take','exam.manage','ai.use','canva.use','community.post','feedback.submit'))
  or (r.key = 'admin' and p.key not in ('ai.configure','system.manage'))
  or (r.key = 'super_admin')
);

-- ---------------------------------------------------------------
-- Hồ sơ người dùng
-- ---------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  avatar_url  text,
  role        text not null default 'student' references public.roles(key),
  status      text not null default 'active' check (status in ('active','locked')),
  locale      text not null default 'vi',
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index profiles_role_idx on public.profiles(role) where deleted_at is null;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Hàm kiểm tra vai trò (security definer để tránh đệ quy RLS)
create or replace function public.current_role_key()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and status = 'active' and deleted_at is null;
$$;

create or replace function public.role_rank(role_key text)
returns int language sql stable set search_path = public as $$
  select rank from public.roles where key = role_key;
$$;

create or replace function public.is_at_least(min_role text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.role_rank(public.current_role_key()) >= public.role_rank(min_role), false);
$$;

-- Tạo hồ sơ khi người dùng đăng ký. Vai trò LUÔN là 'student', bỏ qua mọi dữ liệu từ client.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, role)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), 'student');
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Chặn tự nâng quyền: chỉ người có quyền cao hơn mới đổi role/status của người khác.
create or replace function public.guard_profile_privileged_columns()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  actor_role text;
begin
  if (new.role is distinct from old.role) or (new.status is distinct from old.status) then
    -- Cho phép khi chạy bằng service role / SQL editor (auth.uid() là null).
    if auth.uid() is null then
      return new;
    end if;
    actor_role := public.current_role_key();
    if auth.uid() = old.id then
      raise exception 'Không thể tự thay đổi vai trò hoặc trạng thái của chính mình.';
    end if;
    if actor_role is null or public.role_rank(actor_role) < public.role_rank('admin') then
      raise exception 'Bạn không có quyền thay đổi vai trò hoặc trạng thái.';
    end if;
    -- Admin không được cấp/thu hồi vai trò admin trở lên.
    if actor_role <> 'super_admin'
       and (public.role_rank(new.role) >= public.role_rank('admin') or public.role_rank(old.role) >= public.role_rank('admin')) then
      raise exception 'Chỉ Super Admin được thay đổi vai trò quản trị.';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_privileged_columns();

alter table public.profiles enable row level security;

create policy "profiles_select_self_or_admin" on public.profiles
  for select using (id = auth.uid() or public.is_at_least('admin'));

create policy "profiles_update_self" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

create policy "profiles_update_admin" on public.profiles
  for update using (public.is_at_least('admin')) with check (public.is_at_least('admin'));

-- Không có policy insert/delete: hồ sơ chỉ được tạo bởi trigger, xóa qua cascade auth.users.

-- ---------------------------------------------------------------
-- Bảng tra cứu RBAC: ai đăng nhập cũng đọc được, chỉ Super Admin sửa
-- ---------------------------------------------------------------
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;

create policy "roles_read" on public.roles for select using (auth.uid() is not null);
create policy "permissions_read" on public.permissions for select using (auth.uid() is not null);
create policy "role_permissions_read" on public.role_permissions for select using (auth.uid() is not null);
create policy "roles_write" on public.roles for all using (public.is_at_least('super_admin')) with check (public.is_at_least('super_admin'));
create policy "permissions_write" on public.permissions for all using (public.is_at_least('super_admin')) with check (public.is_at_least('super_admin'));
create policy "role_permissions_write" on public.role_permissions for all using (public.is_at_least('super_admin')) with check (public.is_at_least('super_admin'));

-- ---------------------------------------------------------------
-- Thông báo
-- ---------------------------------------------------------------
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  title       text not null,
  body        text,
  href        text,
  level       text not null default 'info' check (level in ('info','success','warning','danger')),
  read_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id, created_at desc);
create trigger notifications_updated_at before update on public.notifications
  for each row execute function public.set_updated_at();

alter table public.notifications enable row level security;
create policy "notifications_select_own" on public.notifications for select using (user_id = auth.uid());
create policy "notifications_update_own" on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notifications_delete_own" on public.notifications for delete using (user_id = auth.uid());
create policy "notifications_insert_admin" on public.notifications for insert with check (public.is_at_least('admin'));

-- ---------------------------------------------------------------
-- Cài đặt hệ thống
-- ---------------------------------------------------------------
create table public.system_settings (
  key         text primary key,
  value       jsonb not null,
  description text,
  updated_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger system_settings_updated_at before update on public.system_settings
  for each row execute function public.set_updated_at();

alter table public.system_settings enable row level security;
create policy "settings_read_admin" on public.system_settings for select using (public.is_at_least('admin'));
create policy "settings_write_super" on public.system_settings for all using (public.is_at_least('super_admin')) with check (public.is_at_least('super_admin'));

insert into public.system_settings (key, value, description) values
  ('ai.enabled', 'false', 'Bật/tắt toàn bộ tính năng AI. Mặc định tắt: ngân sách AI ban đầu là 0 đồng.'),
  ('ai.paid_services_allowed', 'false', 'Chỉ Super Admin được bật dịch vụ trả phí.'),
  ('registration.open', 'true', 'Cho phép đăng ký tài khoản mới.'),
  ('upload.max_mb', '25', 'Dung lượng tối đa cho mỗi tệp tải lên (MB).');

-- ---------------------------------------------------------------
-- Nhật ký hoạt động (chỉ thêm, không sửa/xóa)
-- ---------------------------------------------------------------
create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.profiles(id) on delete set null,
  action      text not null,
  entity_type text,
  entity_id   text,
  metadata    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs(created_at desc);
create index audit_logs_actor_idx on public.audit_logs(actor_id, created_at desc);

alter table public.audit_logs enable row level security;
create policy "audit_read_admin" on public.audit_logs for select using (public.is_at_least('admin'));
create policy "audit_insert_self" on public.audit_logs for insert with check (actor_id = auth.uid());
-- Không có policy update/delete: nhật ký không thể bị sửa hoặc xóa qua API.

-- Ghi nhật ký tự động khi đổi vai trò/trạng thái
create or replace function public.log_profile_privilege_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role) or (new.status is distinct from old.status) then
    insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
    values (
      auth.uid(), 'profile.privilege_changed', 'profile', new.id::text,
      jsonb_build_object('old_role', old.role, 'new_role', new.role, 'old_status', old.status, 'new_status', new.status)
    );
  end if;
  return new;
end;
$$;
create trigger profiles_audit after update on public.profiles
  for each row execute function public.log_profile_privilege_change();
