-- EDUVERSE – Migration 0010: personal study tools, notes, flashcards and XP/streak events.
-- Run after 0009_library_preview_sharing.sql.

create table public.study_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  body text not null default '' check (char_length(body) <= 12000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index study_notes_user_updated_idx on public.study_notes(user_id, updated_at desc);
create trigger study_notes_updated_at before update on public.study_notes
  for each row execute function public.set_updated_at();
alter table public.study_notes enable row level security;
create policy "study_notes_own" on public.study_notes for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  front text not null check (char_length(front) between 1 and 1000),
  back text not null check (char_length(back) between 1 and 3000),
  subject text not null default 'Chung' check (char_length(subject) between 1 and 80),
  created_at timestamptz not null default now()
);
create index flashcards_user_subject_idx on public.flashcards(user_id, subject, created_at desc);
alter table public.flashcards enable row level security;
create policy "flashcards_own" on public.flashcards for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- One immutable event per completed lesson. This makes XP idempotent even if a client retries.
create table public.learning_activity_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  xp integer not null default 10 check (xp between 1 and 100),
  created_at timestamptz not null default now(),
  unique(user_id, lesson_id)
);
create index learning_activity_user_created_idx on public.learning_activity_events(user_id, created_at desc);
alter table public.learning_activity_events enable row level security;
create policy "learning_activity_read_own" on public.learning_activity_events for select using (user_id = auth.uid());

create or replace function public.record_lesson_xp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.learning_activity_events(user_id, lesson_id, xp)
  values (new.user_id, new.lesson_id, 10)
  on conflict (user_id, lesson_id) do nothing;
  return new;
end;
$$;
create trigger lesson_progress_award_xp after insert on public.lesson_progress
  for each row execute function public.record_lesson_xp();

create or replace view public.my_learning_stats with (security_invoker = true) as
with daily as (
  select user_id, (created_at at time zone 'Asia/Ho_Chi_Minh')::date as activity_day,
         sum(xp)::integer as daily_xp, count(*)::integer as completed_lessons
  from public.learning_activity_events
  where user_id = auth.uid()
  group by user_id, (created_at at time zone 'Asia/Ho_Chi_Minh')::date
), numbered as (
  select activity_day, daily_xp, completed_lessons,
         activity_day - (row_number() over(order by activity_day))::integer as streak_group
  from daily
)
select coalesce((select sum(daily_xp) from daily), 0)::integer as total_xp,
       coalesce((select sum(completed_lessons) from daily), 0)::integer as completed_lessons,
       coalesce((select count(*) from daily where activity_day = (now() at time zone 'Asia/Ho_Chi_Minh')::date), 0)::integer as active_today,
       coalesce((select case when max(activity_day) >= (now() at time zone 'Asia/Ho_Chi_Minh')::date - 1 then count(*) else 0 end from numbered where streak_group = (select streak_group from numbered order by activity_day desc limit 1)), 0)::integer as current_streak;
