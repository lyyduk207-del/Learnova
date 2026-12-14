-- 0008: sửa câu hỏi đã tạo (nội dung + phương án) trong một giao dịch.
-- Quy tắc an toàn: câu đang nằm trong đề đã xuất bản/đã đóng thì KHÔNG sửa được, để không đổi đề của người đã làm bài.
-- Chạy với quyền người gọi (security invoker) nên RLS của questions/question_options vẫn áp dụng.

create or replace function public.check_question_options(p_type text, p_options jsonb)
returns void language plpgsql immutable set search_path = public as $$
declare v_n int; v_correct int; v_withmatch int;
begin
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
end $$;

create or replace function public.update_question(
  p_question_id uuid, p_content text, p_explanation text, p_level text,
  p_difficulty int, p_points numeric, p_source text, p_options jsonb
) returns void
language plpgsql security invoker set search_path = public as $$
declare v_type text; o jsonb; v_pos int := 0;
begin
  select type into v_type from public.questions where id = p_question_id and deleted_at is null;
  if not found then raise exception 'Không tìm thấy câu hỏi hoặc bạn không có quyền sửa.'; end if;

  if exists (select 1 from public.exam_questions eq join public.exams e on e.id = eq.exam_id
             where eq.question_id = p_question_id and e.status <> 'draft') then
    raise exception 'Câu hỏi đang dùng trong đề đã xuất bản hoặc đã đóng nên không sửa được. Hãy tạo câu mới.';
  end if;

  if p_options is null or jsonb_typeof(p_options) <> 'array' then p_options := '[]'::jsonb; end if;
  perform public.check_question_options(v_type, p_options);

  update public.questions
     set content = btrim(p_content),
         explanation = nullif(btrim(coalesce(p_explanation, '')), ''),
         cognitive_level = p_level, difficulty = p_difficulty, points = p_points,
         source = nullif(btrim(coalesce(p_source, '')), '')
   where id = p_question_id;

  delete from public.question_options where question_id = p_question_id;
  if v_type <> 'essay' then
    for o in select * from jsonb_array_elements(p_options) loop
      v_pos := v_pos + 1;
      insert into public.question_options (question_id, text, match_text, is_correct, position)
      values (p_question_id, btrim(o->>'text'),
              case when v_type = 'matching' then btrim(o->>'match_text') else null end,
              case when v_type = 'matching' then false else coalesce((o->>'is_correct') = 'true', false) end,
              v_pos);
    end loop;
  end if;
end $$;

-- Nhập hàng loạt trong MỘT giao dịch: một dòng lỗi thì không dòng nào được lưu. Báo rõ lỗi ở câu thứ mấy.
create or replace function public.import_questions(p_bank_id uuid, p_rows jsonb)
returns int language plpgsql security invoker set search_path = public as $$
declare r jsonb; n int := 0;
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'Dữ liệu nhập không hợp lệ.'; end if;
  if jsonb_array_length(p_rows) > 200 then raise exception 'Mỗi lần nhập tối đa 200 câu.'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    n := n + 1;
    begin
      perform public.create_question(p_bank_id, r->>'type', r->>'content', r->>'explanation', r->>'level',
                                     (r->>'difficulty')::int, (r->>'points')::numeric, r->>'source', r->'options');
    exception when others then
      raise exception 'Câu thứ % trong file: %', n, sqlerrm;
    end;
  end loop;
  return n;
end $$;
