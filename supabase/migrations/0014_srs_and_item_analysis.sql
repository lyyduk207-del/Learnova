-- EDUVERSE – Migration 0014: ôn tập flashcard theo lịch (lặp lại ngắt quãng) và phân tích câu hỏi của đề thi.
-- Chạy sau 0013_attachments_and_error_logs.sql. Không sửa migration cũ.

-- ===============================================================
-- A. Flashcard: lịch ôn tập (biến thể đơn giản của SM-2)
-- ===============================================================
alter table public.flashcards
  add column if not exists due_at           timestamptz not null default now(),
  add column if not exists interval_days    int         not null default 0 check (interval_days between 0 and 365),
  add column if not exists ease             numeric(3,2) not null default 2.50 check (ease between 1.30 and 3.00),
  add column if not exists repetitions      int         not null default 0 check (repetitions >= 0),
  add column if not exists lapses           int         not null default 0 check (lapses >= 0),
  add column if not exists last_reviewed_at timestamptz;
create index if not exists flashcards_due_idx on public.flashcards(user_id, due_at);

-- Chấm một lần ôn: 0 = Quên, 1 = Khó, 2 = Nhớ, 3 = Dễ. Chạy với quyền người gọi nên RLS (flashcards_own)
-- đảm bảo chỉ cập nhật được thẻ của chính mình. Trả về hạn ôn lần tới.
--   Quên: về đầu, ôn lại sau 10 phút, giảm hệ số dễ.
--   Khó:  tăng khoảng cách chậm (x1,2), giảm hệ số dễ.
--   Nhớ:  1 ngày → 3 ngày → khoảng cách x hệ số dễ.
--   Dễ:   3 ngày rồi khoảng cách x hệ số dễ x 1,3, tăng hệ số dễ.
create or replace function public.review_flashcard(p_id uuid, p_grade int)
returns timestamptz language plpgsql security invoker set search_path = public as $$
declare c public.flashcards%rowtype; v_int int; v_ease numeric; v_reps int; v_lapses int; v_due timestamptz;
begin
  if p_grade is null or p_grade not between 0 and 3 then raise exception 'Mức đánh giá không hợp lệ.'; end if;
  select * into c from public.flashcards where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception 'Không tìm thấy thẻ ghi nhớ.'; end if;
  v_int := c.interval_days; v_ease := c.ease; v_reps := c.repetitions; v_lapses := c.lapses;

  if p_grade = 0 then
    v_reps := 0; v_int := 0; v_lapses := v_lapses + 1; v_ease := greatest(1.30, v_ease - 0.20);
    v_due := now() + interval '10 minutes';
  else
    if p_grade = 1 then
      v_int := greatest(1, round(greatest(v_int, 1) * 1.2)::int); v_ease := greatest(1.30, v_ease - 0.15);
    elsif p_grade = 2 then
      v_int := case when v_reps = 0 then 1 when v_reps = 1 then 3 else round(v_int * v_ease)::int end;
    else
      v_int := case when v_reps = 0 then 3 else round(v_int * v_ease * 1.3)::int end; v_ease := least(3.00, v_ease + 0.15);
    end if;
    v_int := least(365, greatest(1, v_int)); v_reps := v_reps + 1;
    v_due := now() + make_interval(days => v_int);
  end if;

  update public.flashcards
     set interval_days = v_int, ease = v_ease, repetitions = v_reps, lapses = v_lapses,
         due_at = v_due, last_reviewed_at = now()
   where id = p_id;
  return v_due;
end $$;
grant execute on function public.review_flashcard(uuid, int) to authenticated;

-- ===============================================================
-- B. Phân tích câu hỏi của đề (giáo viên/quản trị)
-- ===============================================================
-- Chỉ tính lượt đã nộp và đã chấm xong (pending_manual = 0) để điểm tự luận chưa chấm không làm lệch số liệu.
--  avg_ratio      : tỉ lệ điểm trung bình đạt được (0–1); thấp = câu khó.
--  discrimination : (tỉ lệ điểm của nhóm 27% điểm cao nhất) − (nhóm 27% thấp nhất). Cần >= 10 lượt đã chấm, nếu không là NULL.
--                   Gần 0 hoặc âm: câu không phân biệt được học viên giỏi/yếu, nên xem lại.
-- Chạy với quyền người gọi; kiểm tra quyền quản lý đề ở đầu hàm.
create or replace function public.exam_item_analysis(p_exam_id uuid)
returns table (question_id uuid, "position" int, content text, qtype text, max_points numeric,
               attempts int, avg_ratio numeric, discrimination numeric, graded_attempts int)
language plpgsql stable security invoker set search_path = public as $$
begin
  if not public.can_manage_exam(p_exam_id) then raise exception 'Bạn không có quyền xem phân tích của đề này.'; end if;
  return query
  with att as (
    select a.id,
           case when a.max_score > 0 then a.score / a.max_score else 0 end as ratio
      from public.exam_attempts a
     where a.exam_id = p_exam_id and a.status = 'submitted' and a.pending_manual = 0 and a.score is not null
  ), ranked as (
    select id,
           count(*) over () as n,
           row_number() over (order by ratio desc, id) as rk_top,
           row_number() over (order by ratio asc,  id) as rk_bot
      from att
  ), grp as (
    select id,
           case when n >= 10 and rk_top <= ceil(n * 0.27) then 'top'
                when n >= 10 and rk_bot <= ceil(n * 0.27) then 'bottom' end as g
      from ranked
  ), item as (
    select eq.question_id as qid, eq.points as pts,
           ans.awarded_points as awarded, grp.g
      from public.exam_questions eq
      join att on true
      left join public.attempt_answers ans on ans.attempt_id = att.id and ans.question_id = eq.question_id
      join grp on grp.id = att.id
  )
  select q.id, eq.position, q.content, q.type, eq.points,
         (select count(*)::int from att),
         (select round(avg(least(1, greatest(0, coalesce(i.awarded, 0) / nullif(i.pts, 0)))), 3) from item i where i.qid = q.id),
         (select round(avg(case when i.g = 'top' then coalesce(i.awarded, 0) / nullif(i.pts, 0) end)
                     - avg(case when i.g = 'bottom' then coalesce(i.awarded, 0) / nullif(i.pts, 0) end), 3)
            from item i where i.qid = q.id),
         (select count(*)::int from att)
    from public.exam_questions eq
    join public.questions q on q.id = eq.question_id
   where eq.exam_id = p_exam_id
   order by eq.position;
end $$;
grant execute on function public.exam_item_analysis(uuid) to authenticated;
