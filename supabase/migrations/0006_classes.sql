-- EDUVERSE – Migration 0006: Lớp học (Đợt 3, phần Cộng đồng/Classroom)
-- Chạy SAU 0001.

-- Mã lớp 12 ký tự hex (48 bit) lấy từ bộ sinh ngẫu nhiên mật mã của Postgres.
create or replace function public.new_join_code()
returns text language sql volatile as $$ select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)) $$;

create table public.classes (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 160),
  description text check (char_length(description) <= 2000),
  join_code   text not null unique default public.new_join_code(),
  status      text not null default 'active' check (status in ('active','archived')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index classes_owner_idx on public.classes(owner_id);
create trigger classes_updated_at before update on public.classes
  for each row execute function public.set_updated_at();

create table public.class_members (
  class_id  uuid not null references public.classes(id) on delete cascade,
  user_id   uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (class_id, user_id)
);
create index class_members_user_idx on public.class_members(user_id);

create or replace function public.can_manage_class(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.classes c
    where c.id = cid and ((c.owner_id = auth.uid() and public.is_at_least('teacher')) or public.is_at_least('admin'))
  );
$$;
create or replace function public.is_class_member(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.class_members m where m.class_id = cid and m.user_id = auth.uid());
$$;

alter table public.classes enable row level security;
-- Chính sách viết trực tiếp (không gọi hàm đọc lại bảng classes) để insert … returning hoạt động.
create policy "classes_select" on public.classes for select using (
  (owner_id = auth.uid() and public.is_at_least('teacher')) or public.is_at_least('admin') or public.is_class_member(id)
);
create policy "classes_insert" on public.classes for insert
  with check (owner_id = auth.uid() and public.is_at_least('teacher'));
create policy "classes_update" on public.classes for update
  using ((owner_id = auth.uid() and public.is_at_least('teacher')) or public.is_at_least('admin'))
  with check ((owner_id = auth.uid() and public.is_at_least('teacher')) or public.is_at_least('admin'));

alter table public.class_members enable row level security;
create policy "members_select" on public.class_members for select
  using (user_id = auth.uid() or public.can_manage_class(class_id));
create policy "members_leave_or_remove" on public.class_members for delete
  using (user_id = auth.uid() or public.can_manage_class(class_id));
-- Không có chính sách INSERT: tham gia chỉ qua join_class() (cần mã lớp).

-- Thành viên cũng đọc được hàng lớp, nên ẩn mã lớp bằng quyền theo cột: chỉ cấp SELECT cho các cột khác.
-- (Thu hồi quyền cột không có tác dụng khi đã có quyền cả bảng, nên thu hồi cả bảng rồi cấp lại từng cột.)
-- Mã lớp chỉ lấy được qua get_join_code(). Truy vấn phải liệt kê cột, không dùng select *.
revoke select on public.classes from anon, authenticated;
grant select (id, owner_id, name, description, status, created_at, updated_at) on public.classes to authenticated;
create or replace function public.get_join_code(cid uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare v text;
begin
  if not public.can_manage_class(cid) then raise exception 'Bạn không có quyền xem mã lớp.'; end if;
  select join_code into v from public.classes where id = cid;
  return v;
end $$;

create or replace function public.regenerate_join_code(cid uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if not public.can_manage_class(cid) then raise exception 'Bạn không có quyền đổi mã lớp.'; end if;
  update public.classes
     set join_code = public.new_join_code()
   where id = cid returning join_code into v;
  return v;
end $$;

create or replace function public.join_class(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_id uuid; v_owner uuid;
begin
  if v_uid is null or not public.is_at_least('student') then raise exception 'Bạn cần đăng nhập để tham gia lớp.'; end if;
  select id, owner_id into v_id, v_owner from public.classes
   where join_code = upper(btrim(coalesce(p_code, ''))) and status = 'active';
  if not found then raise exception 'Mã lớp không đúng hoặc lớp đã đóng.'; end if;
  if v_owner = v_uid then return v_id; end if;
  insert into public.class_members (class_id, user_id) values (v_id, v_uid) on conflict do nothing;
  return v_id;
end $$;

-- Bài đăng thảo luận / thông báo trong lớp
create table public.class_posts (
  id         uuid primary key default gen_random_uuid(),
  class_id   uuid not null references public.classes(id) on delete cascade,
  author_id  uuid not null references public.profiles(id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 5000),
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index class_posts_class_idx on public.class_posts(class_id, created_at desc) where deleted_at is null;
alter table public.class_posts enable row level security;
create policy "posts_select" on public.class_posts for select
  using (deleted_at is null and (public.is_class_member(class_id) or public.can_manage_class(class_id)));
create policy "posts_insert" on public.class_posts for insert
  with check (author_id = auth.uid() and (public.is_class_member(class_id) or public.can_manage_class(class_id)));
create policy "posts_update" on public.class_posts for update
  using (author_id = auth.uid() or public.can_manage_class(class_id))
  with check (author_id = auth.uid() or public.can_manage_class(class_id));

create or replace function public.list_class_posts(cid uuid)
returns table (id uuid, author_id uuid, author_name text, author_role text, body text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_class_member(cid) or public.can_manage_class(cid)) then raise exception 'Bạn không thuộc lớp này.'; end if;
  return query
    select p.id, p.author_id, coalesce(nullif(u.full_name, ''), '(chưa đặt tên)'), u.role, p.body, p.created_at
    from public.class_posts p join public.profiles u on u.id = p.author_id
    where p.class_id = cid and p.deleted_at is null
    order by p.created_at desc limit 200;
end $$;

create or replace function public.list_class_members(cid uuid)
returns table (user_id uuid, full_name text, joined_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage_class(cid) then raise exception 'Chỉ giáo viên của lớp xem được danh sách thành viên.'; end if;
  return query
    select m.user_id, coalesce(nullif(u.full_name, ''), '(chưa đặt tên)'), m.joined_at
    from public.class_members m join public.profiles u on u.id = m.user_id
    where m.class_id = cid order by u.full_name;
end $$;

-- Bài tập
create table public.assignments (
  id           uuid primary key default gen_random_uuid(),
  class_id     uuid not null references public.classes(id) on delete cascade,
  created_by   uuid not null references public.profiles(id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 1 and 160),
  instructions text check (char_length(instructions) <= 10000),
  due_at       timestamptz,
  max_points   numeric(6,2) not null default 10 check (max_points > 0 and max_points <= 1000),
  created_at   timestamptz not null default now()
);
create index assignments_class_idx on public.assignments(class_id, created_at desc);
alter table public.assignments enable row level security;
create policy "assignments_select" on public.assignments for select
  using (public.is_class_member(class_id) or public.can_manage_class(class_id));
create policy "assignments_insert" on public.assignments for insert
  with check (created_by = auth.uid() and public.can_manage_class(class_id));
create policy "assignments_update" on public.assignments for update
  using (public.can_manage_class(class_id)) with check (public.can_manage_class(class_id));
create policy "assignments_delete" on public.assignments for delete
  using (public.can_manage_class(class_id));

-- Bài nộp: mọi thao tác ghi đi qua hàm RPC.
create table public.submissions (
  id            uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  content       text not null check (char_length(btrim(content)) between 1 and 20000),
  late          boolean not null default false,
  submitted_at  timestamptz not null default now(),
  score         numeric(6,2),
  feedback      text check (char_length(feedback) <= 2000),
  graded_at     timestamptz,
  unique (assignment_id, user_id)
);
alter table public.submissions enable row level security;
create or replace function public.can_manage_assignment(aid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.assignments a where a.id = aid and public.can_manage_class(a.class_id));
$$;
create policy "submissions_select" on public.submissions for select
  using (user_id = auth.uid() or public.can_manage_assignment(assignment_id));
revoke insert, update, delete on public.submissions from anon, authenticated;

create or replace function public.submit_assignment(p_assignment_id uuid, p_content text)
returns uuid language plpgsql security definer set search_path = public as $$
declare a public.assignments%rowtype; v_id uuid; v_graded timestamptz;
begin
  select * into a from public.assignments where id = p_assignment_id;
  if not found or not public.is_class_member(a.class_id) then raise exception 'Bạn không thuộc lớp của bài tập này.'; end if;
  if p_content is null or btrim(p_content) = '' then raise exception 'Bài nộp không được để trống.'; end if;
  select graded_at into v_graded from public.submissions where assignment_id = a.id and user_id = auth.uid();
  if v_graded is not null then raise exception 'Bài đã được chấm nên không thể nộp lại.'; end if;
  insert into public.submissions (assignment_id, user_id, content, late)
  values (a.id, auth.uid(), p_content, a.due_at is not null and now() > a.due_at)
  on conflict (assignment_id, user_id)
  do update set content = excluded.content, late = excluded.late, submitted_at = now()
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.grade_submission(p_submission_id uuid, p_score numeric, p_feedback text)
returns void language plpgsql security definer set search_path = public as $$
declare s public.submissions%rowtype; a public.assignments%rowtype;
begin
  select * into s from public.submissions where id = p_submission_id;
  if not found or not public.can_manage_assignment(s.assignment_id) then raise exception 'Bạn không có quyền chấm bài này.'; end if;
  select * into a from public.assignments where id = s.assignment_id;
  if p_score is null or p_score < 0 or p_score > a.max_points then raise exception 'Điểm phải từ 0 đến %.', a.max_points; end if;
  update public.submissions set score = p_score, feedback = left(p_feedback, 2000), graded_at = now() where id = s.id;
  insert into public.notifications (user_id, title, body, href, level)
  values (s.user_id, 'Bài tập của bạn đã được chấm', left(a.title, 120) || ': ' || p_score || '/' || a.max_points, '/community/' || a.class_id, 'success');
end $$;

create or replace function public.list_submissions(p_assignment_id uuid)
returns table (submission_id uuid, user_id uuid, full_name text, content text, late boolean, submitted_at timestamptz, score numeric, feedback text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage_assignment(p_assignment_id) then raise exception 'Bạn không có quyền xem bài nộp.'; end if;
  return query
    select s.id, s.user_id, coalesce(nullif(u.full_name, ''), '(chưa đặt tên)'), s.content, s.late, s.submitted_at, s.score, s.feedback
    from public.submissions s join public.profiles u on u.id = s.user_id
    where s.assignment_id = p_assignment_id order by s.submitted_at;
end $$;
