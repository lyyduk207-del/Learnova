// Kiểm thử migration 0014: ôn tập flashcard theo lịch và phân tích câu hỏi của đề.
import assert from "node:assert/strict";
import { check, rejects } from "./harness.mjs";

export default async function (db, ctx) {
  console.log("\n[0014] flashcard theo lịch và phân tích câu hỏi");
  const { stu, stu2, tch, S, S2, T, A } = ctx;
  const q = (c, sql, p) => c.query(sql, p);
  const root = db.admin;

  /* ---------------- Flashcard ---------------- */
  let card;
  const state = async () => (await q(S, "select interval_days i, ease::float e, repetitions r, lapses l, (due_at > now()) future from public.flashcards where id=$1", [card])).rows[0];
  await check("thẻ mới đến hạn ngay; 'Nhớ' liên tiếp: 1 ngày → 3 ngày → nhân hệ số dễ", async () => {
    card = (await q(S, "insert into public.flashcards (user_id,front,back) values ($1,'Q','A') returning id", [stu])).rows[0].id;
    assert.equal((await q(S, "select 1 from public.flashcards where id=$1 and due_at <= now()", [card])).rowCount, 1);
    await q(S, "select public.review_flashcard($1,2)", [card]);
    assert.deepEqual(await state(), { i: 1, e: 2.5, r: 1, l: 0, future: true });
    await q(S, "select public.review_flashcard($1,2)", [card]);
    assert.equal((await state()).i, 3);
    await q(S, "select public.review_flashcard($1,2)", [card]);
    assert.equal((await state()).i, 8); // round(3 × 2,5) = 8
  });

  await check("'Quên' đặt lại tiến trình, tính lỗi, giảm hệ số dễ (không dưới 1,3) và hẹn ôn lại sau ~10 phút", async () => {
    await q(S, "select public.review_flashcard($1,0)", [card]);
    const s = await state();
    assert.equal(s.i, 0); assert.equal(s.r, 0); assert.equal(s.l, 1); assert.equal(s.e, 2.3);
    const mins = (await q(S, "select extract(epoch from (due_at - now()))/60 m from public.flashcards where id=$1", [card])).rows[0].m;
    assert.ok(mins > 9 && mins <= 10, `hẹn ${mins} phút`);
    for (let i = 0; i < 8; i++) await q(S, "select public.review_flashcard($1,0)", [card]);
    assert.equal((await state()).e, 1.3);
  });

  await check("'Dễ' tăng hệ số (tối đa 3,0); khoảng cách không vượt 365 ngày; 'Khó' tăng chậm", async () => {
    const c2 = (await q(S, "insert into public.flashcards (user_id,front,back) values ($1,'Q2','A2') returning id", [stu])).rows[0].id;
    for (let i = 0; i < 30; i++) await q(S, "select public.review_flashcard($1,3)", [c2]);
    const r = (await q(S, "select interval_days i, ease::float e from public.flashcards where id=$1", [c2])).rows[0];
    assert.equal(r.e, 3); assert.ok(r.i <= 365 && r.i === 365, `interval ${r.i}`);
    const c3 = (await q(S, "insert into public.flashcards (user_id,front,back) values ($1,'Q3','A3') returning id", [stu])).rows[0].id;
    await q(S, "select public.review_flashcard($1,1)", [c3]);
    assert.equal((await q(S, "select interval_days i from public.flashcards where id=$1", [c3])).rows[0].i, 1);
  });

  await check("mức đánh giá sai bị từ chối; không ôn được thẻ của người khác", async () => {
    await rejects(q(S, "select public.review_flashcard($1,4)", [card]), /không hợp lệ/);
    await rejects(q(S, "select public.review_flashcard($1,-1)", [card]), /không hợp lệ/);
    await rejects(q(S, "select public.review_flashcard($1,null)", [card]), /không hợp lệ/);
    await rejects(q(S2, "select public.review_flashcard($1,2)", [card]), /Không tìm thấy/);
    await rejects(q(T, "select public.review_flashcard($1,2)", [card]), /Không tìm thấy/);
    const before = (await q(root, "select interval_days from public.flashcards where id=$1", [card])).rows[0].interval_days;
    assert.equal(before, 0);
  });

  /* ---------------- Phân tích câu hỏi ---------------- */
  let exam, hard, easy, sts = [];
  await check("phân tích: câu dễ có tỉ lệ cao, câu khó thấp; nhóm giỏi/yếu cho độ phân biệt dương", async () => {
    const bank = (await q(T, "insert into public.question_banks (owner_id,title) values ($1,'Phân tích') returning id", [tch])).rows[0].id;
    const mk = async (text) => (await q(T, "select public.create_question($1,'single',$2,null,'nhan_biet',2,1,null,$3) id", [bank, text, JSON.stringify([{ text: "sai" }, { text: "đúng", is_correct: true }])])).rows[0].id;
    easy = await mk("Câu dễ"); hard = await mk("Câu khó");
    exam = (await q(T, "insert into public.exams (owner_id,title,duration_minutes,max_attempts,shuffle_questions) values ($1,'Đề phân tích',30,1,false) returning id", [tch])).rows[0].id;
    await q(T, "insert into public.exam_questions (exam_id,question_id,position,points) values ($1,$2,1,1),($1,$3,2,1)", [exam, easy, hard]);
    await q(T, "update public.exams set status='published' where id=$1", [exam]);
    const right = async (qid) => (await root.query("select id from public.question_options where question_id=$1 and is_correct", [qid])).rows[0].id;
    const wrong = async (qid) => (await root.query("select id from public.question_options where question_id=$1 and not is_correct", [qid])).rows[0].id;
    // 12 học viên: 6 giỏi (đúng cả hai), 6 yếu (đúng câu dễ, sai câu khó) → câu dễ 100%, câu khó 50%
    for (let i = 0; i < 12; i++) {
      const id = await db.user(`ia${i}@test.dev`, `HS ${i}`, "student");
      const c = await db.as(id); sts.push(id);
      const att = (await q(c, "select public.start_attempt($1) id", [exam])).rows[0].id;
      await q(c, "select public.save_answer($1,$2,$3::jsonb,false)", [att, easy, JSON.stringify({ option: await right(easy) })]);
      await q(c, "select public.save_answer($1,$2,$3::jsonb,false)", [att, hard, JSON.stringify({ option: i < 6 ? await right(hard) : await wrong(hard) })]);
      await q(c, "select public.submit_attempt($1)", [att]);
    }
    const rows = (await q(T, "select * from public.exam_item_analysis($1)", [exam])).rows;
    assert.equal(rows.length, 2);
    const e = rows.find((r) => r.question_id === easy), h = rows.find((r) => r.question_id === hard);
    assert.equal(Number(e.avg_ratio), 1);
    assert.equal(Number(h.avg_ratio), 0.5);
    assert.equal(e.attempts, 12);
    assert.equal(Number(h.discrimination), 1); // nhóm giỏi đúng 100%, nhóm yếu 0%
    assert.equal(Number(e.discrimination), 0); // ai cũng đúng → không phân biệt
    assert.equal(rows[0].position, 1);
  });

  await check("dưới 10 lượt đã chấm thì không tính độ phân biệt; học viên và giáo viên khác không xem được", async () => {
    const exam3 = (await q(T, "insert into public.exams (owner_id,title) values ($1,'Đề ít lượt') returning id", [tch])).rows[0].id;
    await q(T, "insert into public.exam_questions (exam_id,question_id,position,points) values ($1,$2,1,1)", [exam3, easy]);
    const rows = (await q(T, "select * from public.exam_item_analysis($1)", [exam3])).rows;
    assert.equal(rows.length, 1); assert.equal(rows[0].discrimination, null); assert.equal(rows[0].avg_ratio, null);
    await rejects(q(S, "select * from public.exam_item_analysis($1)", [exam]), /không có quyền/);
    const other = await db.as(await db.user("gv2@test.dev", "GV hai", "teacher"));
    await rejects(q(other, "select * from public.exam_item_analysis($1)", [exam]), /không có quyền/);
    assert.equal((await q(A, "select * from public.exam_item_analysis($1)", [exam])).rowCount, 2);
  });
}
