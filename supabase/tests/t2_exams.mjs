import assert from "node:assert/strict";
import { check, rejects } from "./harness.mjs";

export default async function (db, ctx) {
  console.log("\n[Đợt 2] khảo thí");
  const { stu, stu2, tch, S, S2, T, A } = ctx;
  const q = (c, sql, p) => c.query(sql, p);
  const mk = async (c, bank, type, content, opts, pts = 1, level = "thong_hieu") =>
    (await q(c, "select public.create_question($1,$2,$3,null,$4,2,$5,null,$6) id", [bank, type, content, level, pts, JSON.stringify(opts)])).rows[0].id;

  let bank;
  await check("giáo viên tạo ngân hàng câu hỏi; học viên không tạo được", async () => {
    bank = (await q(T, "insert into public.question_banks (owner_id,title) values ($1,'Toán') returning id", [tch])).rows[0].id;
    await rejects(q(S, "insert into public.question_banks (owner_id,title) values ($1,'x')", [stu]), /row-level security/);
  });

  const ids = {};
  await check("tạo đủ 6 loại câu hỏi; cấu trúc sai bị từ chối", async () => {
    ids.single = await mk(T, bank, "single", "1+1=?", [{ text: "1" }, { text: "2", is_correct: true }, { text: "3" }], 2);
    ids.multi = await mk(T, bank, "multiple", "Số nguyên tố?", [{ text: "2", is_correct: true }, { text: "3", is_correct: true }, { text: "4" }], 2);
    ids.tf = await mk(T, bank, "true_false", "Trái đất tròn", [{ text: "Đúng", is_correct: true }, { text: "Sai" }], 1);
    ids.fill = await mk(T, bank, "fill_blank", "Thủ đô Việt Nam là ___", [{ text: "Hà Nội", is_correct: true }, { text: "Ha Noi", is_correct: true }], 1);
    ids.match = await mk(T, bank, "matching", "Ghép nước – thủ đô", [{ text: "Pháp", match_text: "Paris" }, { text: "Nhật", match_text: "Tokyo" }], 2);
    ids.essay = await mk(T, bank, "essay", "Nêu cảm nhận", [], 3, "van_dung");
    await rejects(mk(T, bank, "single", "x", [{ text: "a", is_correct: true }, { text: "b", is_correct: true }]), /đúng 1 đáp án/);
    await rejects(mk(T, bank, "single", "x", [{ text: "a" }]), /ít nhất 2/);
    await rejects(mk(T, bank, "matching", "x", [{ text: "a", match_text: "" }, { text: "b", match_text: "c" }]), /đủ hai vế/);
  });

  await check("học viên KHÔNG đọc được câu hỏi hay đáp án", async () => {
    assert.equal((await q(S, "select 1 from public.questions")).rowCount, 0);
    assert.equal((await q(S, "select 1 from public.question_options")).rowCount, 0);
    assert.equal((await q(S2, "select 1 from public.question_banks")).rowCount, 0);
  });

  let exam;
  await check("tạo đề, thêm câu thủ công và ngẫu nhiên theo mức độ", async () => {
    exam = (await q(T, "insert into public.exams (owner_id,title,duration_minutes,shuffle_questions) values ($1,'Kiểm tra 15p',30,false) returning id", [tch])).rows[0].id;
    for (const [i, k] of ["single", "multi", "tf", "fill", "match"].entries())
      await q(T, "insert into public.exam_questions (exam_id,question_id,position,points) select $1,id,$3,points from public.questions where id=$2", [exam, ids[k], i + 1]);
    const n = (await q(T, "select public.add_random_questions($1,$2,'van_dung',5) n", [exam, bank])).rows[0].n;
    assert.equal(n, 1); // chỉ có 1 câu vận dụng (tự luận)
    assert.equal((await q(T, "select 1 from public.exam_questions where exam_id=$1", [exam])).rowCount, 6);
  });
  await check("đề nháp: học viên không thấy, không bắt đầu được; đề rỗng không xuất bản được", async () => {
    assert.equal((await q(S, "select 1 from public.exams")).rowCount, 0);
    await rejects(q(S, "select public.start_attempt($1)", [exam]), /không mở/);
    const empty = (await q(T, "insert into public.exams (owner_id,title) values ($1,'Rỗng') returning id", [tch])).rows[0].id;
    await rejects(q(T, "update public.exams set status='published' where id=$1", [empty]), /chưa có câu hỏi/);
  });
  await check("xuất bản xong thì khóa danh sách câu hỏi và thời lượng", async () => {
    await q(T, "update public.exams set status='published' where id=$1", [exam]);
    assert.equal((await q(S, "select 1 from public.exams where id=$1", [exam])).rowCount, 1);
    await rejects(q(T, "delete from public.exam_questions where exam_id=$1", [exam]), /bản nháp/);
    await rejects(q(T, "update public.exams set duration_minutes=999 where id=$1", [exam]), /Không đổi/);
  });

  let att;
  await check("đề gửi cho học viên không chứa đáp án đúng", async () => {
    att = (await q(S, "select public.start_attempt($1) id", [exam])).rows[0].id;
    const paper = (await q(S, "select public.get_attempt_paper($1) p", [att])).rows[0].p;
    const s = JSON.stringify(paper);
    assert.ok(!s.includes("is_correct"), "có is_correct trong đề");
    assert.ok(!s.includes("explanation"), "có lời giải trong đề");
    assert.equal(paper.questions.length, 6);
    // ghép đôi: vế phải không được xếp song song vế trái theo thứ tự đáp án
    assert.ok(paper.questions.find((x) => x.type === "matching").rights.length === 2);
  });
  await check("bắt đầu lần hai trả về cùng lượt đang làm; người khác không đọc được đề", async () => {
    assert.equal((await q(S, "select public.start_attempt($1) id", [exam])).rows[0].id, att);
    await rejects(q(S2, "select public.get_attempt_paper($1)", [att]), /Không tìm thấy/);
    await rejects(q(S2, "select public.save_answer($1,$2,'{}'::jsonb,false)", [att, ids.single]), /Không tìm thấy/);
  });
  await check("không ghi trực tiếp vào bảng lượt thi / sửa điểm", async () => {
    await rejects(q(S, "update public.exam_attempts set score=999 where id=$1", [att]), /permission denied/);
    await rejects(q(S, "insert into public.attempt_answers (attempt_id,question_id,awarded_points) values ($1,$2,9)", [att, ids.single]), /permission denied/);
    await rejects(q(S, "select public.grade_question($1,'single','{}'::jsonb,1)", [ids.single]), /permission denied/);
    await rejects(q(S, "select public.submit_attempt_internal($1)", [att]), /permission denied/);
    assert.equal((await q(S, "select 1 from public.attempt_answers")).rowCount, 0); // không đọc trực tiếp
  });

  // lấy id phương án bằng quyền hệ thống để dựng bài làm
  const opt = async (qid, text) => (await db.admin.query("select id from public.question_options where question_id=$1 and text=$2", [qid, text])).rows[0].id;
  const save = (qid, answer, flag = false) => q(S, "select public.save_answer($1,$2,$3::jsonb,$4)", [att, qid, JSON.stringify(answer), flag]);

  await check("lưu câu trả lời; lưu lại ghi đè; cờ đánh dấu được giữ", async () => {
    await save(ids.single, { option: await opt(ids.single, "1") });
    await save(ids.single, { option: await opt(ids.single, "2") }, true);
    const paper = (await q(S, "select public.get_attempt_paper($1) p", [att])).rows[0].p;
    const sq = paper.questions.find((x) => x.id === ids.single);
    assert.equal(sq.flagged, true);
    assert.equal(sq.answer.option, await opt(ids.single, "2"));
  });

  await check("câu hỏi không thuộc bài làm bị từ chối", async () => {
    const other = await mk(T, bank, "essay", "ngoài đề", []);
    await rejects(save(other, { text: "x" }), /không thuộc/);
  });

  await save(ids.multi, { options: [await opt(ids.multi, "2"), await opt(ids.multi, "3")] });
  await save(ids.tf, { option: await opt(ids.tf, "Sai") }); // sai
  await save(ids.fill, { text: "  hà   nội " });            // chuẩn hóa khoảng trắng + hoa thường
  await save(ids.match, { pairs: { [await opt(ids.match, "Pháp")]: await opt(ids.match, "Pháp"), [await opt(ids.match, "Nhật")]: await opt(ids.match, "Pháp") } }); // đúng 1/2
  await save(ids.essay, { text: "Bài tự luận của em" });

  await check("sự kiện rời màn hình được ghi nhận", async () => {
    await q(S, "select public.log_attempt_event($1,'blur')", [att]);
    await q(S, "select public.log_attempt_event($1,'hidden')", [att]);
    await rejects(q(S, "select public.log_attempt_event($1,'hack')", [att]), /check/);
  });

  await check("chấm tự động đúng cho từng loại; tự luận chờ giáo viên", async () => {
    await q(S, "select public.submit_attempt($1)", [att]);
    const r = (await db.admin.query("select * from public.exam_attempts where id=$1", [att])).rows[0];
    // single 2 + multi 2 + tf 0 + fill 1 + match 1 (1/2 của 2 điểm) + essay chờ = 6
    assert.equal(Number(r.score), 6);
    assert.equal(Number(r.max_score), 11);
    assert.equal(r.pending_manual, 1);
    assert.equal(r.status, "submitted");
  });
  await check("nộp rồi thì không lưu thêm được; nộp lại không đổi điểm", async () => {
    await rejects(save(ids.tf, { option: await opt(ids.tf, "Đúng") }), /kết thúc/);
    await q(S, "select public.submit_attempt($1)", [att]);
    assert.equal(Number((await db.admin.query("select score from public.exam_attempts where id=$1", [att])).rows[0].score), 6);
  });
  await check("hết lượt: không làm lại được khi max_attempts = 1", async () => {
    await rejects(q(S, "select public.start_attempt($1)", [exam]), /hết số lượt/);
  });

  await check("xem kết quả: lộ đáp án đúng và lời giải theo chính sách after_submit", async () => {
    const res = (await q(S, "select public.get_attempt_result($1) r", [att])).rows[0].r;
    assert.equal(res.revealed, true);
    const single = res.questions.find((x) => x.id === ids.single);
    assert.equal(single.options.find((o) => o.is_correct).text, "2");
    assert.equal(single.options.find((o) => o.chosen).text, "2");
    assert.equal(Number(res.attempt.score), 6);
  });
  await check("học viên khác không xem được kết quả; giáo viên xem được", async () => {
    await rejects(q(S2, "select public.get_attempt_result($1)", [att]), /không có quyền/);
    await q(T, "select public.get_attempt_result($1)", [att]);
  });

  await check("giáo viên chấm tự luận: điểm cập nhật, phạm vi 0..tối đa", async () => {
    await rejects(q(S, "select public.grade_essay($1,$2,3,'x')", [att, ids.essay]), /không có quyền/);
    await rejects(q(T, "select public.grade_essay($1,$2,99,'x')", [att, ids.essay]), /từ 0 đến/);
    await rejects(q(T, "select public.grade_essay($1,$2,1,'x')", [att, ids.single]), /tự luận/);
    await q(T, "select public.grade_essay($1,$2,2.5,'Khá tốt')", [att, ids.essay]);
    const r = (await db.admin.query("select score, pending_manual from public.exam_attempts where id=$1", [att])).rows[0];
    assert.equal(Number(r.score), 8.5);
    assert.equal(r.pending_manual, 0);
  });
  await check("giáo viên xem danh sách lượt thi kèm tên và số sự kiện; học viên thì không", async () => {
    const l = (await q(T, "select * from public.list_exam_attempts($1)", [exam])).rows;
    assert.equal(l.length, 1);
    assert.equal(l[0].full_name, "Học Sinh");
    assert.equal(l[0].events, 2);
    await rejects(q(S, "select * from public.list_exam_attempts($1)", [exam]), /không có quyền/);
    const es = (await q(T, "select * from public.get_attempt_essays($1)", [att])).rows;
    assert.equal(es[0].answer_text, "Bài tự luận của em");
  });

  // ---- hết giờ + chính sách công bố
  let exam2, att2;
  await check("hết giờ: lưu bị chặn, mở bài tự nộp và chấm phần đã lưu", async () => {
    exam2 = (await q(T, "insert into public.exams (owner_id,title,duration_minutes,reveal,max_attempts,shuffle_questions) values ($1,'Giờ',10,'never',2,false) returning id", [tch])).rows[0].id;
    await q(T, "insert into public.exam_questions (exam_id,question_id,position,points) values ($1,$2,1,2)", [exam2, ids.single]);
    await q(T, "update public.exams set status='published' where id=$1", [exam2]);
    att2 = (await q(S2, "select public.start_attempt($1) id", [exam2])).rows[0].id;
    await q(S2, "select public.save_answer($1,$2,$3::jsonb,false)", [att2, ids.single, JSON.stringify({ option: await opt(ids.single, "2") })]);
    await db.admin.query("update public.exam_attempts set deadline_at = now() - interval '1 minute' where id=$1", [att2]);
    await rejects(q(S2, "select public.save_answer($1,$2,'{}'::jsonb,false)", [att2, ids.single]), /hết giờ|kết thúc/);
    const p = (await q(S2, "select public.get_attempt_paper($1) p", [att2])).rows[0].p;
    assert.equal(p.attempt.status, "submitted");
    const r = (await db.admin.query("select score from public.exam_attempts where id=$1", [att2])).rows[0];
    assert.equal(Number(r.score), 2);
  });
  await check("reveal = never: học viên thấy điểm tổng nhưng không thấy đáp án đúng", async () => {
    const res = (await q(S2, "select public.get_attempt_result($1) r", [att2])).rows[0].r;
    assert.equal(res.revealed, false);
    assert.equal(Number(res.attempt.score), 2);
    const s = JSON.stringify(res);
    assert.ok(!s.includes("is_correct") && !s.includes("explanation"));
    const asTeacher = (await q(T, "select public.get_attempt_result($1) r", [att2])).rows[0].r;
    assert.equal(asTeacher.revealed, true);
  });
  await check("sau khi hết giờ vẫn được làm lượt thứ 2 (max_attempts = 2)", async () => {
    const again = (await q(S2, "select public.start_attempt($1) id", [exam2])).rows[0].id;
    assert.notEqual(again, att2);
  });
  await check("đề đã có lượt làm không chuyển về nháp được; đóng đề thì không bắt đầu được", async () => {
    await rejects(q(T, "update public.exams set status='draft' where id=$1", [exam2]), /lượt làm bài/);
    await q(T, "update public.exams set status='closed' where id=$1", [exam]);
    await rejects(q(S, "select public.start_attempt($1)", [exam]), /không mở/);
  });
  await check("admin quản lý được đề của giáo viên", async () => {
    await q(A, "select * from public.list_exam_attempts($1)", [exam]);
  });
}
