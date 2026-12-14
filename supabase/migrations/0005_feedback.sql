-- EDUVERSE – Migration 0005: Góp ý và báo lỗi (Đợt 3, phần Feedback Center)
-- Chạy SAU 0001.

create table public.feedback_reports (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  kind        text not null check (kind in ('bug','idea','question','other')),
  title       text not null check (char_length(btrim(title)) between 3 and 160),
  body        text not null check (char_length(btrim(body)) between 5 and 5000),
  page_url    text check (char_length(page_url) <= 500),
  status      text not null default 'new' check (status in ('new','triaged','in_progress','resolved','wont_fix')),
  admin_note  text check (char_length(admin_note) <= 2000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index feedback_user_idx on public.feedback_reports(user_id, created_at desc);
create index feedback_status_idx on public.feedback_reports(status, created_at desc);
create trigger feedback_updated_at before update on public.feedback_reports
  for each row execute function public.set_updated_at();

alter table public.feedback_reports enable row level security;
create policy "feedback_select" on public.feedback_reports for select
  using (user_id = auth.uid() or public.is_at_least('admin'));
create policy "feedback_insert" on public.feedback_reports for insert
  with check (user_id = auth.uid() and status = 'new' and admin_note is null and public.is_at_least('student'));
create policy "feedback_update_admin" on public.feedback_reports for update
  using (public.is_at_least('admin')) with check (public.is_at_least('admin'));

-- Giới hạn gửi: tối đa 10 báo cáo mỗi giờ cho mỗi người (chống spam).
create or replace function public.feedback_rate_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.feedback_reports where user_id = new.user_id and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Bạn đã gửi quá nhiều báo cáo trong một giờ. Vui lòng thử lại sau.';
  end if;
  return new;
end $$;
create trigger feedback_rate_limit before insert on public.feedback_reports
  for each row execute function public.feedback_rate_limit();

-- Nội dung báo cáo là bất biến; chỉ trạng thái và ghi chú xử lý được đổi. Khi đổi trạng thái, thông báo cho người gửi.
create or replace function public.feedback_on_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.user_id <> old.user_id or new.kind <> old.kind or new.title <> old.title or new.body <> old.body or new.page_url is distinct from old.page_url then
    raise exception 'Không thể sửa nội dung báo cáo đã gửi.';
  end if;
  if new.status <> old.status then
    insert into public.notifications (user_id, title, body, href, level)
    values (new.user_id, 'Báo cáo của bạn đã được cập nhật',
            left(new.title, 120) || ' → ' || case new.status
              when 'triaged' then 'đã tiếp nhận' when 'in_progress' then 'đang xử lý'
              when 'resolved' then 'đã giải quyết' when 'wont_fix' then 'không xử lý' else new.status end,
            '/feedback', case when new.status = 'resolved' then 'success' else 'info' end);
  end if;
  return new;
end $$;
create trigger feedback_on_update before update on public.feedback_reports
  for each row execute function public.feedback_on_update();

-- Tên người gửi cho màn hình quản trị.
create or replace function public.list_feedback_admin()
returns table (id uuid, user_id uuid, full_name text, kind text, title text, body text, page_url text, status text, admin_note text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_at_least('admin') then raise exception 'Bạn không có quyền xem danh sách này.'; end if;
  return query
    select f.id, f.user_id, coalesce(nullif(p.full_name, ''), '(chưa đặt tên)'), f.kind, f.title, f.body, f.page_url, f.status, f.admin_note, f.created_at
    from public.feedback_reports f join public.profiles p on p.id = f.user_id
    order by case f.status when 'new' then 0 when 'triaged' then 1 when 'in_progress' then 2 else 3 end, f.created_at desc
    limit 500;
end $$;
