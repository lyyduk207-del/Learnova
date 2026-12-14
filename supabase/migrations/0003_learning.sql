-- EDUVERSE – Migration 0003: Learning Center (Đợt 2, phần 2)
-- Chạy SAU 0001 và 0002.

-- ---------------------------------------------------------------
-- Khóa học
-- ---------------------------------------------------------------
create table public.courses (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references public.profiles(id) on delete cascade,
  title            text not null check (char_length(title) between 1 and 160),
  description      text check (char_length(description) <= 4000),
  status           text not null default 'draft' check (status in ('draft','published','archived')),
  taxonomy_node_id uuid references public.taxonomy_nodes(id) on delete set null,
  deleted_at       timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index courses_owner_idx on public.courses(owner_id) where deleted_at is null;
create index courses_status_idx on public.courses(status, created_at desc) where deleted_at is null;
create trigger courses_updated_at before update on public.courses
  for each row execute function public.set_updated_at();

-- Bảng ghi danh phải có trước các hàm hỗ trợ bên dưới (hàm language sql được kiểm tra tên bảng ngay khi tạo).
create table public.enrollments (
  course_id  uuid not null references public.courses(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (course_id, user_id)
);
create index enrollments_user_idx on public.enrollments(user_id);

-- Hàm hỗ trợ RLS (security definer để tránh đệ quy chính sách)
create or replace function public.can_manage_course(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.courses c
    where c.id = cid
      and ((c.owner_id = auth.uid() and public.is_at_least('teacher')) or public.is_at_least('admin'))
  );
$$;

create or replace function public.is_enrolled(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.enrollments e where e.course_id = cid and e.user_id = auth.uid());
$$;

alter table public.courses enable row level security;
-- Quan trọng: chính sách đọc KHÔNG được gọi can_manage_course(id). Câu lệnh `insert ... returning` kiểm tra chính sách
-- đọc trên dòng mới, nhưng hàm tra cứu bảng bằng snapshot cũ nên không thấy dòng vừa thêm và sẽ từ chối.
create policy "courses_select" on public.courses for select using (
  (owner_id = auth.uid() and public.is_at_least('teacher'))
  or public.is_at_least('admin')
  or (status = 'published' and deleted_at is null and public.is_at_least('student'))
);
create policy "courses_insert" on public.courses for insert
  with check (owner_id = auth.uid() and public.is_at_least('teacher'));
create policy "courses_update" on public.courses for update
  using (public.can_manage_course(id)) with check (public.can_manage_course(id));
-- Không có policy delete: xóa mềm bằng deleted_at.

alter table public.enrollments enable row level security;
create policy "enrollments_select" on public.enrollments for select
  using (user_id = auth.uid() or public.can_manage_course(course_id));
create policy "enrollments_insert_self" on public.enrollments for insert with check (
  user_id = auth.uid()
  and exists (select 1 from public.courses c
              where c.id = course_id and c.status = 'published' and c.deleted_at is null)
);
create policy "enrollments_delete_self" on public.enrollments for delete using (user_id = auth.uid());

-- ---------------------------------------------------------------
-- Chương và bài học (tiêu đề công khai với người xem được khóa học)
-- ---------------------------------------------------------------
create table public.chapters (
  id         uuid primary key default gen_random_uuid(),
  course_id  uuid not null references public.courses(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 160),
  position   int  not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index chapters_course_idx on public.chapters(course_id, position);
create trigger chapters_updated_at before update on public.chapters
  for each row execute function public.set_updated_at();

create table public.lessons (
  id         uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  course_id  uuid not null references public.courses(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 160),
  position   int  not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lessons_chapter_idx on public.lessons(chapter_id, position);
create index lessons_course_idx on public.lessons(course_id);
create trigger lessons_updated_at before update on public.lessons
  for each row execute function public.set_updated_at();

-- Nội dung bài học tách riêng: chỉ người đã ghi danh hoặc người quản lý khóa học đọc được.
create table public.lesson_contents (
  lesson_id    uuid primary key references public.lessons(id) on delete cascade,
  body         text not null default '' check (char_length(body) <= 50000),
  external_url text check (external_url is null or external_url ~* '^https?://'),
  updated_at   timestamptz not null default now()
);
create trigger lesson_contents_updated_at before update on public.lesson_contents
  for each row execute function public.set_updated_at();

alter table public.chapters enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_contents enable row level security;

create policy "chapters_select" on public.chapters for select
  using (exists (select 1 from public.courses c where c.id = course_id));   -- kế thừa RLS của courses
create policy "chapters_write" on public.chapters for all
  using (public.can_manage_course(course_id)) with check (public.can_manage_course(course_id));

create policy "lessons_select" on public.lessons for select
  using (exists (select 1 from public.courses c where c.id = course_id));
create policy "lessons_write" on public.lessons for all
  using (public.can_manage_course(course_id)) with check (public.can_manage_course(course_id));

create policy "lesson_contents_select" on public.lesson_contents for select using (
  exists (
    select 1 from public.lessons l
    where l.id = lesson_id and (public.can_manage_course(l.course_id) or public.is_enrolled(l.course_id))
  )
);
create policy "lesson_contents_write" on public.lesson_contents for all
  using (exists (select 1 from public.lessons l where l.id = lesson_id and public.can_manage_course(l.course_id)))
  with check (exists (select 1 from public.lessons l where l.id = lesson_id and public.can_manage_course(l.course_id)));

-- ---------------------------------------------------------------
-- Tiến độ học tập: chỉ ghi khi người học thật sự đánh dấu hoàn thành bài đã ghi danh
-- ---------------------------------------------------------------
create table public.lesson_progress (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  lesson_id    uuid not null references public.lessons(id) on delete cascade,
  course_id    uuid not null references public.courses(id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create index lesson_progress_course_idx on public.lesson_progress(user_id, course_id);

alter table public.lesson_progress enable row level security;
create policy "progress_select_own" on public.lesson_progress for select
  using (user_id = auth.uid() or public.can_manage_course(course_id));
create policy "progress_insert_own" on public.lesson_progress for insert with check (
  user_id = auth.uid()
  and public.is_enrolled(course_id)
  and exists (select 1 from public.lessons l where l.id = lesson_id and l.course_id = lesson_progress.course_id)
);
create policy "progress_delete_own" on public.lesson_progress for delete using (user_id = auth.uid());
