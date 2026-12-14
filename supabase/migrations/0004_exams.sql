-- EDUVERSE – Migration 0004: Examination Center (Đợt 2, phần 3)
-- Chạy SAU 0001, 0002, 0003.
--
-- Nguyên tắc bảo mật:
--  * Học viên KHÔNG đọc được bảng questions / question_options / exam_questions. Họ chỉ nhận đề qua get_attempt_paper(),
--    hàm này không bao giờ trả về đáp án đúng.
--  * Mọi ghi dữ liệu làm bài (bắt đầu, lưu, nộp) đi qua hàm security definer; học viên không có quyền ghi trực tiếp vào bảng lượt thi.
--  * Chấm điểm diễn ra trong database, không tin giá trị điểm do client gửi.
--  * Chính sách đọc không gọi hàm tra cứu lại chính bảng đó (xem ghi chú ở 0003) để `insert ... returning` hoạt động.

-- ---------------------------------------------------------------
-- Ngân hàng câu hỏi
-- ---------------------------------------------------------------
create table public.question_banks (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references public.profiles(id) on delete cascade,
  title            text not null check (char_length(title) between 1 and 160),
  description      text check (char_length(description) <= 2000),
  taxonomy_node_id uuid references public.taxonomy_nodes(id) on delete set null,
  deleted_at       timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index question_banks_owner_idx on public.question_banks(owner_id) where deleted_at is null;
create trigger question_banks_updated_at before update on public.question_banks
  for each row execute function public.set_updated_at();

alter table public.question_banks enable row level security;
create policy "banks_manage" on public.question_banks for all
  using ((owner_id = auth.uid() and public.is_at_least('teacher')) or public.is_at_least('admin'))
  with check ((owner_id = auth.uid() and public.is_at_least('teacher')) or public.is_at_least('admin'));

create table public.questions (
  id              uuid primary key default gen_random_uuid(),
  bank_id         uuid not null references public.question_banks(id) on delete cascade,
  owner_id        uuid not null references public.profiles(id) on delete cascade,
  type            text not null check (type in ('single','multiple','true_false','fill_blank','essay','matching')),
  content         text not null check (char_length(content) between 1 and 5000),
  explanation     text check (char_length(explanation) <= 4000),
  cognitive_level text not null default 'thong_hieu'
                  check (cognitive_level in ('nhan_biet','thong_hieu','van_dung','van_dung_cao')),
  difficulty      int not null default 2 check (difficulty between 1 and 5),
  points          numeric(6,2) not null default 1 check (points > 0 and points <= 100),
  source          text check (char_length(source) <= 300),
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index questions_bank_idx on public.questions(bank_id, created_at desc) where deleted_at is null;
create index questions_level_idx on public.questions(bank_id, cognitive_level) where deleted_at is null;
create trigger questions_updated_at before update on public.questions
  for each row execute function public.set_updated_at();

alter table public.questions enable row level security;
create policy "questions_manage" on public.questions for all
  using ((owner_id = auth.uid() and public.is_at_least('teacher')) or public.is_at_least('admin'))
  with check (
    ((owner_id = auth.uid() and public.is_at_least('teacher')) or public.is_at_least('admin'))
    and exists (select 1 from public.question_banks b where b.id = bank_id and b.deleted_at is null)
  );

-- Phương án trả lời. single/multiple/true_false: text + is_correct.
-- fill_blank: mỗi dòng là một đáp án chấp nhận được (is_correct = true).
-- matching: mỗi dòng là một cặp (text = vế trái, match_text = vế phải).
create table public.question_options (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  text        text not null check (char_length(text) between 1 and 2000),
  match_text  text check (char_length(match_text) <= 2000),
  is_correct  boolean not null default false,
  position    int not null default 0
);
create index question_options_question_idx on public.question_options(question_id, position);

alter table public.question_options enable row level security;
create policy "options_manage" on public.question_options for all
  using (exists (select 1 from public.questions q where q.id = question_id
                 and ((q.owner_id = auth.uid() and public.is_at_least('teacher')) or public.is_at_least('admin'))))
  with check (exists (select 1 from public.questions q where q.id = question_id
                 and ((q.owner_id = auth.uid() and public.is_at_least('teacher')) or public.is_at_least('admin'))));

-- Tạo câu hỏi + phương án trong một giao dịch, kiểm tra cấu trúc theo loại. Chạy với quyền người gọi nên RLS vẫn áp dụng.
create or replace function public.create_question(
  p_bank_id uuid, p_type text, p_content text, p_explanation text, p_level text,
  p_difficulty int, p_points numeric, p_source text, p_options jsonb
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_owner uuid; v_id uuid; o jsonb; v_pos int := 0; v_n int := 0; v_correct int := 0; v_withmatch int := 0;
begin
  select owner_id into v_owner from public.question_banks where id = p_bank_id and deleted_at is null;
  if not found then raise exception 'Không tìm thấy ngân hàng câu hỏi.'; end if;
  if p_options is null or jsonb_typeof(p_options) <> 'array' then p_options := '[]'::jsonb; end if;

  select count(*),
         count(*) filter (where (e->>'is_correct') = 'true'),
         count(*) filter (where coalesce(btrim(e->>'match_text'), '') <> '')
    into v_n, v_correct, v_withmatch
    from jsonb_array_elements(p_options) e;

  if p_type = 'single' and not (v_n >= 2 and v_correct = 1) then
    raise exception 'Câu một đáp án cần ít nhất 2 phương án và đúng 1 đáp án đúng.';
  elsif p_type = 'multiple' and not (v_n >= 2 and v_correct >= 1) then
    raise exception 'Câu nhiều đáp án cần ít nhất 2 phương án và ít nhất 1 đáp án đúng.';
  elsif p_type = 'true_false' and not (v_n = 2 and v_correct = 1) then
    raise exception 'Câu Đúng/Sai cần đúng 2 lựa chọn và 1 đáp án đúng.';
  elsif p_type = 'fill_blank' and not (v_n >= 1 and v_correct = v_n) then
    raise exception 'Câu điền khuyết cần ít nhất 1 đáp án chấp nhận được.';
  elsif p_type = 'matching' and not (v_n >= 2 and v_withmatch = v_n) then
    raise exception 'Câu ghép đôi cần ít nhất 2 cặp, mỗi cặp đủ hai vế.';
  end if;

  insert into public.questions (bank_id, owner_id, type, content, explanation, cognitive_level, difficulty, points, source)
  values (p_bank_id, v_owner, p_type, btrim(p_content), nullif(btrim(coalesce(p_explanation, '')), ''), p_level,
          p_difficulty, p_points, nullif(btrim(coalesce(p_source, '')), ''))
  returning id into v_id;

  if p_type <> 'essay' then
    for o in select * from jsonb_array_elements(p_options) loop
      v_pos := v_pos + 1;
      insert into public.question_options (question_id, text, match_text, is_correct, position)
      values (v_id, btrim(o->>'text'),
              case when p_type = 'matching' then btrim(o->>'match_text') else null end,
              case when p_type = 'matching' then false else coalesce((o->>'is_correct') = 'true', false) end,
              v_pos);
    end loop;
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------
-- Đề thi
-- ---------------------------------------------------------------
create table public.exams (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null references public.profiles(id) on delete cascade,
  title             text not null check (char_length(title) between 1 and 160),
  description       text check (char_length(description) <= 4000),
  duration_minutes  int not null default 45 check (duration_minutes between 1 and 600),
  status            text not null default 'draft' check (status in ('draft','published','closed')),
  shuffle_questions boolean not null default true,
  shuffle_options   boolean not null default true,
  -- Khi nào học viên được xem đáp án đúng và lời giải: ngay sau khi nộp / sau khi giáo viên đóng đề / không bao giờ.
  reveal            text not null default 'after_submit' check (reveal in ('after_submit','after_close','never')),
  max_attempts      int not null default 1 check (max_attempts between 1 and 20),
  deleted_at        timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index exams_owner_idx on public.exams(owner_id) where deleted_at is null;
create index exams_status_idx on public.exams(status, created_at desc) where deleted_at is null;
create trigger exams_updated_at before update on public.exams
  for each row execute function public.set_updated_at();

create or replace function public.can_manage_exam(eid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.exams e
    where e.id = eid and ((e.owner_id = auth.uid() and public.is_at_least('teacher')) or public.is_at_least('admin'))
  );
$$;

alter table public.exams enable row level security;
create policy "exams_select" on public.exams for select using (
  (owner_id = auth.uid() and public.is_at_least('teacher'))
  or public.is_at_least('admin')
  or (status in ('published','closed') and deleted_at is null and public.is_at_least('student'))
);
create policy "exams_insert" on public.exams for insert
  with check (owner_id = auth.uid() and public.is_at_least('teacher'));
create policy "exams_update" on public.exams for update
  using ((owner_id = auth.uid() and public.is_at_least('teacher')) or public.is_at_least('admin'))
  with check ((owner_id = auth.uid() and public.is_at_least('teacher')) or public.is_at_least('admin'));
-- Không có policy delete: xóa mềm bằng deleted_at.

create table public.exam_questions (
  exam_id     uuid not null references public.exams(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete restrict,
  position    int not null default 0,
  points      numeric(6,2) not null check (points > 0 and points <= 100),
  primary key (exam_id, question_id)
);
create index exam_questions_exam_idx on public.exam_questions(exam_id, position);

alter table public.exam_questions enable row level security;
create policy "exam_questions_manage" on public.exam_questions for all
  using (public.can_manage_exam(exam_id))
  with check (
    public.can_manage_exam(exam_id)
    and exists (select 1 from public.questions q where q.id = question_id and q.deleted_at is null
                and ((q.owner_id = auth.uid() and public.is_at_least('teacher')) or public.is_at_least('admin')))
  );

-- Đề chỉ được sửa danh sách câu hỏi khi còn là bản nháp, để kết quả chấm của các lượt thi luôn nhất quán.
create or replace function public.guard_exam_questions_draft()
returns trigger language plpgsql security definer set search_path = public as $$
declare s text;
begin
  select status into s from public.exams where id = coalesce(new.exam_id, old.exam_id);
  if s is distinct from 'draft' then
    raise exception 'Chỉ chỉnh sửa câu hỏi của đề khi đề đang ở trạng thái bản nháp.';
  end if;
  return coalesce(new, old);
end $$;
create trigger exam_questions_guard before insert or update or delete on public.exam_questions
  for each row execute function public.guard_exam_questions_draft();

create or replace function public.guard_exam_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'published' and old.status = 'draft'
     and not exists (select 1 from public.exam_questions where exam_id = new.id) then
    raise exception 'Đề chưa có câu hỏi nên không thể xuất bản.';
  end if;
  if new.status = 'draft' and old.status <> 'draft'
     and exists (select 1 from public.exam_attempts where exam_id = new.id) then
    raise exception 'Đề đã có lượt làm bài nên không thể chuyển về bản nháp.';
  end if;
  if old.status <> 'draft' and (
       new.duration_minutes is distinct from old.duration_minutes
       or new.max_attempts is distinct from old.max_attempts
       or new.shuffle_questions is distinct from old.shuffle_questions
       or new.shuffle_options is distinct from old.shuffle_options) then
    raise exception 'Không đổi thời lượng, số lượt hay cách xáo trộn sau khi đề đã xuất bản.';
  end if;
  return new;
end $$;
-- Bảng exam_attempts được tạo bên dưới; trigger chỉ chạy khi cập nhật nên tạo sau.

-- ---------------------------------------------------------------
-- Lượt làm bài
-- ---------------------------------------------------------------
create table public.exam_attempts (
  id             uuid primary key default gen_random_uuid(),
  exam_id        uuid not null references public.exams(id) on delete cascade,
  user_id        uuid not null references public.profiles(id) on delete cascade,
  attempt_no     int not null default 1,
  started_at     timestamptz not null default now(),
  deadline_at    timestamptz not null,
  submitted_at   timestamptz,
  status         text not null default 'in_progress' check (status in ('in_progress','submitted')),
  question_order uuid[] not null,
  score          numeric(8,2),
  max_score      numeric(8,2) not null,
  pending_manual int not null default 0
);
create index exam_attempts_exam_idx on public.exam_attempts(exam_id, started_at desc);
create index exam_attempts_user_idx on public.exam_attempts(user_id, started_at desc);
create unique index exam_attempts_one_open on public.exam_attempts(exam_id, user_id) where status = 'in_progress';

create trigger exams_guard_status before update on public.exams
  for each row execute function public.guard_exam_status();

create table public.attempt_answers (
  attempt_id     uuid not null references public.exam_attempts(id) on delete cascade,
  question_id    uuid not null references public.questions(id) on delete restrict,
  answer         jsonb check (answer is null or octet_length(answer::text) <= 20000),
  flagged        boolean not null default false,
  awarded_points numeric(6,2),
  grader_comment text check (char_length(grader_comment) <= 2000),
  graded_by      uuid references public.profiles(id) on delete set null,
  graded_at      timestamptz,
  updated_at     timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

create table public.attempt_events (
  id         bigint generated always as identity primary key,
  attempt_id uuid not null references public.exam_attempts(id) on delete cascade,
  type       text not null check (type in ('blur','hidden','fullscreen_exit')),
  created_at timestamptz not null default now()
);
create index attempt_events_attempt_idx on public.attempt_events(attempt_id);

create or replace function public.can_manage_attempt(aid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.exam_attempts a where a.id = aid and public.can_manage_exam(a.exam_id));
$$;

alter table public.exam_attempts enable row level security;
alter table public.attempt_answers enable row level security;
alter table public.attempt_events enable row level security;
create policy "attempts_select" on public.exam_attempts for select
  using (user_id = auth.uid() or public.can_manage_exam(exam_id));
-- Học viên không đọc trực tiếp attempt_answers (để không lộ điểm từng câu trước thời điểm công bố): dùng get_attempt_result().
create policy "answers_select_manager" on public.attempt_answers for select using (public.can_manage_attempt(attempt_id));
create policy "events_select_manager" on public.attempt_events for select using (public.can_manage_attempt(attempt_id));
revoke insert, update, delete on public.exam_attempts, public.attempt_answers, public.attempt_events from anon, authenticated;

-- ---------------------------------------------------------------
-- Chấm điểm (nội bộ, không cho client gọi)
-- ---------------------------------------------------------------
create or replace function public.grade_question(p_qid uuid, p_type text, p_answer jsonb, p_points numeric)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare v_ok boolean := false; v_total int; v_good int;
begin
  if p_answer is null then return 0; end if;
  if p_type in ('single','true_false') then
    select exists (select 1 from public.question_options o
                   where o.question_id = p_qid and o.is_correct and o.id::text = p_answer->>'option') into v_ok;
  elsif p_type = 'multiple' then
    if jsonb_typeof(p_answer->'options') = 'array' then
      select coalesce((select array_agg(o.id::text order by o.id::text) from public.question_options o
                       where o.question_id = p_qid and o.is_correct), '{}'::text[])
           = coalesce((select array_agg(x order by x) from (select distinct jsonb_array_elements_text(p_answer->'options') as x) d), '{}'::text[])
        into v_ok;
    end if;
  elsif p_type = 'fill_blank' then
    select exists (
      select 1 from public.question_options o
      where o.question_id = p_qid and o.is_correct
        and lower(regexp_replace(btrim(o.text), '\s+', ' ', 'g'))
          = lower(regexp_replace(btrim(coalesce(p_answer->>'text', '')), '\s+', ' ', 'g'))
    ) into v_ok;
  elsif p_type = 'matching' then
    if jsonb_typeof(p_answer->'pairs') is distinct from 'object' then return 0; end if;
    select count(*), count(*) filter (where p_answer->'pairs'->>(o.id::text) = o.id::text)
      into v_total, v_good from public.question_options o where o.question_id = p_qid;
    return round(p_points * v_good / greatest(v_total, 1), 2);
  end if;
  return case when v_ok then p_points else 0 end;
end $$;

create or replace function public.submit_attempt_internal(p_attempt_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare a public.exam_attempts%rowtype; r record; v_awarded numeric; v_total numeric := 0; v_pending int := 0; v_ans jsonb;
begin
  select * into a from public.exam_attempts where id = p_attempt_id for update;
  if not found or a.status <> 'in_progress' then return; end if;
  for r in
    select q.id, q.type, eq.points as exam_points
    from public.exam_questions eq join public.questions q on q.id = eq.question_id
    where eq.exam_id = a.exam_id
  loop
    v_ans := null;
    select answer into v_ans from public.attempt_answers where attempt_id = a.id and question_id = r.id;
    if r.type = 'essay' then
      if v_ans is null or coalesce(btrim(v_ans->>'text'), '') = '' then
        v_awarded := 0;
      else
        v_awarded := null;            -- chờ giáo viên chấm
        v_pending := v_pending + 1;
      end if;
    else
      v_awarded := public.grade_question(r.id, r.type, v_ans, r.exam_points);
    end if;
    insert into public.attempt_answers (attempt_id, question_id, answer, awarded_points)
    values (a.id, r.id, v_ans, v_awarded)
    on conflict (attempt_id, question_id) do update set awarded_points = excluded.awarded_points;
    v_total := v_total + coalesce(v_awarded, 0);
  end loop;
  update public.exam_attempts
     set status = 'submitted', submitted_at = least(now(), a.deadline_at), score = v_total, pending_manual = v_pending
   where id = a.id;
end $$;

create or replace function public.finalize_expired_attempts(p_exam_id uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id from public.exam_attempts
           where exam_id = p_exam_id and user_id = p_user and status = 'in_progress' and deadline_at <= now()
  loop
    perform public.submit_attempt_internal(r.id);
  end loop;
end $$;

-- ---------------------------------------------------------------
-- Các hàm client được gọi
-- ---------------------------------------------------------------
create or replace function public.start_attempt(p_exam_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); e public.exams%rowtype; v_existing uuid; v_count int; v_order uuid[]; v_max numeric; v_id uuid;
begin
  if v_uid is null or not public.is_at_least('student') then raise exception 'Bạn cần đăng nhập để làm bài.'; end if;
  select * into e from public.exams where id = p_exam_id and deleted_at is null;
  if not found or e.status <> 'published' then raise exception 'Đề thi hiện không mở.'; end if;

  perform public.finalize_expired_attempts(p_exam_id, v_uid);
  select id into v_existing from public.exam_attempts
   where exam_id = p_exam_id and user_id = v_uid and status = 'in_progress';
  if found then return v_existing; end if;

  select count(*) into v_count from public.exam_attempts where exam_id = p_exam_id and user_id = v_uid;
  if v_count >= e.max_attempts then raise exception 'Bạn đã dùng hết số lượt làm bài của đề này.'; end if;

  if e.shuffle_questions then
    select array_agg(question_id order by random()), sum(points) into v_order, v_max
      from public.exam_questions where exam_id = p_exam_id;
  else
    select array_agg(question_id order by position, question_id), sum(points) into v_order, v_max
      from public.exam_questions where exam_id = p_exam_id;
  end if;
  if v_order is null or cardinality(v_order) = 0 then raise exception 'Đề thi chưa có câu hỏi.'; end if;

  begin
    insert into public.exam_attempts (exam_id, user_id, attempt_no, deadline_at, question_order, max_score)
    values (p_exam_id, v_uid, v_count + 1, now() + make_interval(mins => e.duration_minutes), v_order, v_max)
    returning id into v_id;
  exception when unique_violation then
    select id into v_id from public.exam_attempts where exam_id = p_exam_id and user_id = v_uid and status = 'in_progress';
  end;
  return v_id;
end $$;

create or replace function public.get_attempt_paper(p_attempt_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.exam_attempts%rowtype; e public.exams%rowtype; v_q jsonb;
begin
  select * into a from public.exam_attempts where id = p_attempt_id and user_id = auth.uid();
  if not found then raise exception 'Không tìm thấy lượt làm bài.'; end if;
  if a.status = 'in_progress' and a.deadline_at <= now() then
    perform public.submit_attempt_internal(p_attempt_id);
    select * into a from public.exam_attempts where id = p_attempt_id;
  end if;
  select * into e from public.exams where id = a.exam_id;

  if a.status <> 'in_progress' then
    return jsonb_build_object(
      'attempt', jsonb_build_object('id', a.id, 'exam_id', a.exam_id, 'status', a.status, 'deadline_at', a.deadline_at, 'server_now', now()),
      'exam', jsonb_build_object('title', e.title, 'duration_minutes', e.duration_minutes),
      'questions', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(s.item order by s.ord), '[]'::jsonb) into v_q from (
    select t.ord,
      jsonb_build_object(
        'id', q.id, 'type', q.type, 'content', q.content, 'points', eq.points,
        'options', case when q.type in ('single','multiple','true_false') then
            (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'text', o.text)
               order by case when e.shuffle_options and q.type <> 'true_false'
                             then md5(a.id::text || o.id::text) else lpad(o.position::text, 6, '0') end), '[]'::jsonb)
             from public.question_options o where o.question_id = q.id)
          else '[]'::jsonb end,
        'lefts', case when q.type = 'matching' then
            (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'text', o.text) order by o.position), '[]'::jsonb)
             from public.question_options o where o.question_id = q.id)
          else '[]'::jsonb end,
        'rights', case when q.type = 'matching' then
            (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'text', o.match_text)
               order by md5(a.id::text || 'r' || o.id::text)), '[]'::jsonb)
             from public.question_options o where o.question_id = q.id)
          else '[]'::jsonb end,
        'answer', aa.answer,
        'flagged', coalesce(aa.flagged, false)
      ) as item
    from unnest(a.question_order) with ordinality as t(qid, ord)
    join public.questions q on q.id = t.qid
    join public.exam_questions eq on eq.exam_id = a.exam_id and eq.question_id = q.id
    left join public.attempt_answers aa on aa.attempt_id = a.id and aa.question_id = q.id
  ) s;

  return jsonb_build_object(
    'attempt', jsonb_build_object('id', a.id, 'exam_id', a.exam_id, 'status', a.status, 'deadline_at', a.deadline_at, 'server_now', now()),
    'exam', jsonb_build_object('title', e.title, 'duration_minutes', e.duration_minutes, 'description', e.description),
    'questions', v_q);
end $$;

create or replace function public.save_answer(p_attempt_id uuid, p_question_id uuid, p_answer jsonb, p_flag boolean)
returns void language plpgsql security definer set search_path = public as $$
declare a public.exam_attempts%rowtype;
begin
  select * into a from public.exam_attempts where id = p_attempt_id and user_id = auth.uid();
  if not found then raise exception 'Không tìm thấy lượt làm bài.'; end if;
  if a.status <> 'in_progress' or now() > a.deadline_at + interval '10 seconds' then
    raise exception 'Bài làm đã kết thúc hoặc đã hết giờ.';
  end if;
  if not (p_question_id = any (a.question_order)) then raise exception 'Câu hỏi không thuộc bài làm này.'; end if;
  if p_answer is not null and octet_length(p_answer::text) > 20000 then raise exception 'Câu trả lời quá dài.'; end if;
  insert into public.attempt_answers (attempt_id, question_id, answer, flagged)
  values (p_attempt_id, p_question_id, p_answer, coalesce(p_flag, false))
  on conflict (attempt_id, question_id)
  do update set answer = excluded.answer, flagged = excluded.flagged, updated_at = now();
end $$;

create or replace function public.submit_attempt(p_attempt_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.exam_attempts where id = p_attempt_id and user_id = auth.uid()) then
    raise exception 'Không tìm thấy lượt làm bài.';
  end if;
  perform public.submit_attempt_internal(p_attempt_id);
end $$;

create or replace function public.log_attempt_event(p_attempt_id uuid, p_type text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.exam_attempts where id = p_attempt_id and user_id = auth.uid() and status = 'in_progress') then
    return;
  end if;
  if (select count(*) from public.attempt_events where attempt_id = p_attempt_id) >= 500 then return; end if;
  insert into public.attempt_events (attempt_id, type) values (p_attempt_id, p_type);
end $$;

create or replace function public.get_attempt_result(p_attempt_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); a public.exam_attempts%rowtype; e public.exams%rowtype;
  v_mgr boolean; v_reveal boolean; v_q jsonb;
begin
  select * into a from public.exam_attempts where id = p_attempt_id;
  if not found then raise exception 'Không tìm thấy lượt làm bài.'; end if;
  v_mgr := public.can_manage_exam(a.exam_id);
  if a.user_id <> v_uid and not v_mgr then raise exception 'Bạn không có quyền xem kết quả này.'; end if;
  if a.status = 'in_progress' and a.deadline_at <= now() then
    perform public.submit_attempt_internal(p_attempt_id);
    select * into a from public.exam_attempts where id = p_attempt_id;
  end if;
  if a.status <> 'submitted' then raise exception 'Bài làm chưa được nộp.'; end if;
  select * into e from public.exams where id = a.exam_id;
  v_reveal := v_mgr or e.reveal = 'after_submit' or (e.reveal = 'after_close' and e.status = 'closed');

  select coalesce(jsonb_agg(s.item order by s.ord), '[]'::jsonb) into v_q from (
    select t.ord,
      jsonb_build_object(
        'id', q.id, 'type', q.type, 'content', q.content, 'points', eq.points,
        'your_answer', aa.answer, 'graded', aa.awarded_points is not null,
        'options', case when q.type in ('single','multiple','true_false') then
            (select coalesce(jsonb_agg(
               jsonb_build_object('id', o.id, 'text', o.text,
                 'chosen', case q.type when 'multiple' then coalesce((aa.answer->'options') @> to_jsonb(o.id::text), false)
                                       else coalesce(aa.answer->>'option' = o.id::text, false) end)
               || case when v_reveal then jsonb_build_object('is_correct', o.is_correct) else '{}'::jsonb end
               order by o.position), '[]'::jsonb)
             from public.question_options o where o.question_id = q.id)
          else '[]'::jsonb end,
        'lefts', case when q.type = 'matching' then
            (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'text', o.text) order by o.position), '[]'::jsonb)
             from public.question_options o where o.question_id = q.id)
          else '[]'::jsonb end,
        'rights', case when q.type = 'matching' then
            (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'text', o.match_text) order by o.position), '[]'::jsonb)
             from public.question_options o where o.question_id = q.id)
          else '[]'::jsonb end
      )
      || case when v_reveal then jsonb_build_object(
           'awarded', aa.awarded_points, 'explanation', q.explanation, 'grader_comment', aa.grader_comment,
           'accepted', case when q.type = 'fill_blank' then
              (select coalesce(jsonb_agg(o.text order by o.position), '[]'::jsonb)
               from public.question_options o where o.question_id = q.id and o.is_correct)
              else '[]'::jsonb end)
         else '{}'::jsonb end as item
    from unnest(a.question_order) with ordinality as t(qid, ord)
    join public.questions q on q.id = t.qid
    join public.exam_questions eq on eq.exam_id = a.exam_id and eq.question_id = q.id
    left join public.attempt_answers aa on aa.attempt_id = a.id and aa.question_id = q.id
  ) s;

  return jsonb_build_object(
    'attempt', jsonb_build_object('id', a.id, 'exam_id', a.exam_id, 'attempt_no', a.attempt_no, 'score', a.score,
                                  'max_score', a.max_score, 'pending_manual', a.pending_manual, 'submitted_at', a.submitted_at),
    'exam', jsonb_build_object('title', e.title, 'reveal', e.reveal, 'status', e.status),
    'revealed', v_reveal,
    'questions', v_q);
end $$;

create or replace function public.grade_essay(p_attempt_id uuid, p_question_id uuid, p_points numeric, p_comment text)
returns void language plpgsql security definer set search_path = public as $$
declare a public.exam_attempts%rowtype; v_max numeric; v_type text;
begin
  select * into a from public.exam_attempts where id = p_attempt_id;
  if not found or not public.can_manage_exam(a.exam_id) then raise exception 'Bạn không có quyền chấm bài này.'; end if;
  if a.status <> 'submitted' then raise exception 'Bài làm chưa được nộp.'; end if;
  select eq.points, q.type into v_max, v_type
    from public.exam_questions eq join public.questions q on q.id = eq.question_id
   where eq.exam_id = a.exam_id and eq.question_id = p_question_id;
  if not found or v_type <> 'essay' then raise exception 'Câu hỏi này không phải câu tự luận.'; end if;
  if p_points is null or p_points < 0 or p_points > v_max then raise exception 'Điểm phải từ 0 đến %.', v_max; end if;
  update public.attempt_answers
     set awarded_points = p_points, grader_comment = left(p_comment, 2000), graded_by = auth.uid(), graded_at = now()
   where attempt_id = p_attempt_id and question_id = p_question_id;
  update public.exam_attempts set
    score = (select coalesce(sum(awarded_points), 0) from public.attempt_answers where attempt_id = a.id),
    pending_manual = (select count(*) from public.attempt_answers aa join public.questions q on q.id = aa.question_id
                      where aa.attempt_id = a.id and q.type = 'essay' and aa.awarded_points is null)
  where id = a.id;
end $$;

create or replace function public.list_exam_attempts(p_exam_id uuid)
returns table (attempt_id uuid, user_id uuid, full_name text, attempt_no int, status text, score numeric, max_score numeric,
               pending_manual int, started_at timestamptz, submitted_at timestamptz, events int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage_exam(p_exam_id) then raise exception 'Bạn không có quyền xem danh sách này.'; end if;
  return query
    select a.id, a.user_id, coalesce(nullif(p.full_name, ''), '(chưa đặt tên)'), a.attempt_no, a.status, a.score, a.max_score,
           a.pending_manual, a.started_at, a.submitted_at,
           (select count(*)::int from public.attempt_events ev where ev.attempt_id = a.id)
    from public.exam_attempts a join public.profiles p on p.id = a.user_id
    where a.exam_id = p_exam_id
    order by a.started_at desc;
end $$;

-- Câu trả lời tự luận của một lượt thi, để giáo viên chấm.
create or replace function public.get_attempt_essays(p_attempt_id uuid)
returns table (question_id uuid, content text, max_points numeric, answer_text text, awarded numeric, comment text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage_attempt(p_attempt_id) then raise exception 'Bạn không có quyền xem bài này.'; end if;
  return query
    select q.id, q.content, eq.points, aa.answer->>'text', aa.awarded_points, aa.grader_comment
    from public.exam_attempts a
    join public.exam_questions eq on eq.exam_id = a.exam_id
    join public.questions q on q.id = eq.question_id and q.type = 'essay'
    left join public.attempt_answers aa on aa.attempt_id = a.id and aa.question_id = q.id
    where a.id = p_attempt_id
    order by eq.position;
end $$;

create or replace function public.add_random_questions(p_exam_id uuid, p_bank_id uuid, p_level text, p_count int)
returns int language plpgsql security invoker set search_path = public as $$
declare v_pos int; v_added int;
begin
  if p_count is null or p_count < 1 or p_count > 200 then raise exception 'Số câu phải từ 1 đến 200.'; end if;
  select coalesce(max(position), 0) into v_pos from public.exam_questions where exam_id = p_exam_id;
  with picked as (
    select q.id, q.points, row_number() over (order by random()) as rn
    from public.questions q
    where q.bank_id = p_bank_id and q.deleted_at is null
      and (p_level is null or q.cognitive_level = p_level)
      and not exists (select 1 from public.exam_questions eq where eq.exam_id = p_exam_id and eq.question_id = q.id)
    order by rn
    limit p_count
  ), ins as (
    insert into public.exam_questions (exam_id, question_id, position, points)
    select p_exam_id, id, v_pos + rn, points from picked
    returning 1
  )
  select count(*) into v_added from ins;
  return v_added;
end $$;

-- ---------------------------------------------------------------
-- Quyền thực thi: hàm nội bộ cấm client; hàm công khai chỉ cho người đã đăng nhập.
-- ---------------------------------------------------------------
revoke execute on function
  public.grade_question(uuid, text, jsonb, numeric),
  public.submit_attempt_internal(uuid),
  public.finalize_expired_attempts(uuid, uuid)
from public, anon, authenticated;

revoke execute on function
  public.start_attempt(uuid),
  public.get_attempt_paper(uuid),
  public.save_answer(uuid, uuid, jsonb, boolean),
  public.submit_attempt(uuid),
  public.log_attempt_event(uuid, text),
  public.get_attempt_result(uuid),
  public.grade_essay(uuid, uuid, numeric, text),
  public.list_exam_attempts(uuid),
  public.get_attempt_essays(uuid),
  public.add_random_questions(uuid, uuid, text, int),
  public.create_question(uuid, text, text, text, text, int, numeric, text, jsonb)
from public, anon;

grant execute on function
  public.start_attempt(uuid),
  public.get_attempt_paper(uuid),
  public.save_answer(uuid, uuid, jsonb, boolean),
  public.submit_attempt(uuid),
  public.log_attempt_event(uuid, text),
  public.get_attempt_result(uuid),
  public.grade_essay(uuid, uuid, numeric, text),
  public.list_exam_attempts(uuid),
  public.get_attempt_essays(uuid),
  public.add_random_questions(uuid, uuid, text, int),
  public.create_question(uuid, text, text, text, text, int, numeric, text, jsonb)
to authenticated;
