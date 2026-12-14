// Kiểm thử các migration 0008–0013 (câu hỏi, thư viện, học tập, AI, lớp/cài đặt, tệp đính kèm, nhật ký lỗi).
import assert from "node:assert/strict";
import { check, rejects } from "./harness.mjs";

export default async function (db, ctx) {
  console.log("\n[0008–0013] sửa câu hỏi, thư viện, học tập, AI, cài đặt, tệp đính kèm, nhật ký lỗi");
  const { stu, stu2, tch, adm, sup, S, S2, T, A, SU } = ctx;
  const q = (c, sql, p) => c.query(sql, p);
  const root = db.admin;

  /* ---------------- 0008: sửa & nhập câu hỏi ---------------- */
  let bank, qid, exam;
  await check("sửa câu hỏi: hợp lệ lưu được, sai cấu trúc bị từ chối, học viên không sửa được", async () => {
    bank = (await q(T, "insert into public.question_banks (owner_id,title) values ($1,'Sửa câu') returning id", [tch])).rows[0].id;
    qid = (await q(T, "select public.create_question($1,'single','1+1=?',null,'nhan_biet',2,1,null,$2) id", [bank, JSON.stringify([{ text: "1" }, { text: "2", is_correct: true }])])).rows[0].id;
    await q(T, "select public.update_question($1,'2+2=?','giải thích','nhan_biet',3,2,null,$2)", [qid, JSON.stringify([{ text: "3" }, { text: "4", is_correct: true }, { text: "5" }])]);
    assert.equal((await q(T, "select content from public.questions where id=$1", [qid])).rows[0].content, "2+2=?");
    assert.equal((await q(T, "select 1 from public.question_options where question_id=$1", [qid])).rowCount, 3);
    await rejects(q(T, "select public.update_question($1,'x',null,'nhan_biet',1,1,null,$2)", [qid, JSON.stringify([{ text: "a", is_correct: true }, { text: "b", is_correct: true }])]), /đúng 1 đáp án/);
    // giao dịch lỗi không làm mất phương án cũ
    assert.equal((await q(T, "select 1 from public.question_options where question_id=$1", [qid])).rowCount, 3);
    await rejects(q(S, "select public.update_question($1,'hack',null,'nhan_biet',1,1,null,$2)", [qid, "[]"]), /không tìm thấy|không có quyền/i);
    assert.equal((await q(T, "select content from public.questions where id=$1", [qid])).rows[0].content, "2+2=?");
  });

  await check("câu đã nằm trong đề xuất bản thì không sửa được", async () => {
    exam = (await q(T, "insert into public.exams (owner_id,title) values ($1,'Đề khóa câu') returning id", [tch])).rows[0].id;
    await q(T, "insert into public.exam_questions (exam_id,question_id,position,points) select $1,id,1,points from public.questions where id=$2", [exam, qid]);
    await q(T, "update public.exams set status='published' where id=$1", [exam]);
    await rejects(q(T, "select public.update_question($1,'đổi',null,'nhan_biet',1,1,null,$2)", [qid, JSON.stringify([{ text: "a" }, { text: "b", is_correct: true }])]), /đã xuất bản/);
  });

  await check("nhập hàng loạt: một dòng sai thì không dòng nào được lưu; quá 200 dòng bị từ chối", async () => {
    const before = (await q(T, "select count(*)::int n from public.questions where bank_id=$1", [bank])).rows[0].n;
    const good = { type: "single", content: "A?", level: "nhan_biet", difficulty: 1, points: 1, options: [{ text: "x", is_correct: true }, { text: "y" }] };
    const bad = { type: "single", content: "B?", level: "nhan_biet", difficulty: 1, points: 1, options: [{ text: "x" }] };
    await rejects(q(T, "select public.import_questions($1,$2)", [bank, JSON.stringify([good, bad])]), /Câu thứ 2/);
    assert.equal((await q(T, "select count(*)::int n from public.questions where bank_id=$1", [bank])).rows[0].n, before);
    assert.equal((await q(T, "select public.import_questions($1,$2) n", [bank, JSON.stringify([good, good])])).rows[0].n, 2);
    await rejects(q(T, "select public.import_questions($1,$2)", [bank, JSON.stringify(Array(201).fill(good))]), /tối đa 200/);
    await rejects(q(S, "select public.import_questions($1,$2)", [bank, JSON.stringify([good])]), /./);
  });

  /* ---------------- 0009: thư viện – tìm kiếm & lưu trữ chia sẻ ---------------- */
  let shared, priv;
  await check("tìm toàn văn trong nội dung trích xuất; tài liệu riêng của người khác không lộ", async () => {
    shared = (await q(T, "insert into public.documents (owner_id,title,source_type,visibility,extracted_text,keywords) values ($1,'Định luật Newton','file','shared','Lực bằng khối lượng nhân gia tốc',array['vatly']) returning id", [tch])).rows[0].id;
    priv = (await q(T, "insert into public.documents (owner_id,title,source_type,visibility,extracted_text) values ($1,'Riêng tư GV','file','private','bí mật gia tốc') returning id", [tch])).rows[0].id;
    await q(T, "insert into public.document_versions (document_id,version_no,storage_path,file_name,mime_type,size_bytes) values ($1,1,$2,'a.txt','text/plain',10)", [shared, `${tch}/shared-a.txt`]);
    await q(T, "insert into public.document_versions (document_id,version_no,storage_path,file_name,mime_type,size_bytes) values ($1,1,$2,'b.txt','text/plain',10)", [priv, `${tch}/priv-b.txt`]);
    const hit = async (c, term) => (await q(c, "select title from public.documents where search_vector @@ plainto_tsquery('simple',$1)", [term])).rows.map((r) => r.title);
    assert.deepEqual(await hit(S, "gia tốc"), ["Định luật Newton"]);
    assert.deepEqual((await hit(T, "gia tốc")).sort(), ["Riêng tư GV", "Định luật Newton"].sort());
    assert.deepEqual(await hit(S, "vatly"), ["Định luật Newton"]);
    await rejects(q(T, "insert into public.documents (owner_id,title,source_type,visibility,extracted_text) values ($1,'quá dài','file','private',repeat('a',200001))", [tch]), /check/);
  });

  await check("Storage: học viên đọc được tệp của tài liệu chia sẻ, không đọc được tệp riêng tư; ẩn danh không đọc được", async () => {
    await q(root, "insert into storage.objects (bucket_id,name,owner) values ('documents',$1,$3),('documents',$2,$3)", [`${tch}/shared-a.txt`, `${tch}/priv-b.txt`, tch]);
    const read = async (c) => (await q(c, "select name from storage.objects where bucket_id='documents' order by name")).rows.map((r) => r.name);
    assert.deepEqual(await read(S), [`${tch}/shared-a.txt`]);
    assert.equal((await read(T)).length, 2); // chủ sở hữu đọc cả hai (policy của 0002)
    // xóa mềm tài liệu chia sẻ → không còn đọc được
    await q(T, "update public.documents set deleted_at=now() where id=$1", [shared]);
    assert.deepEqual(await read(S), []);
    await q(T, "update public.documents set deleted_at=null where id=$1", [shared]);
    // thu hồi chia sẻ → đóng lại
    await q(T, "update public.documents set visibility='private' where id=$1", [shared]);
    assert.deepEqual(await read(S), []);
  });

  /* ---------------- 0010: ghi chú, flashcard, XP, streak ---------------- */
  let course, ch, l1, l2;
  await check("ghi chú và flashcard: mỗi người chỉ thấy/sửa của mình", async () => {
    await q(S, "insert into public.study_notes (user_id,title,body) values ($1,'Ghi chú A','nội dung')", [stu]);
    await q(S, "insert into public.flashcards (user_id,front,back) values ($1,'Trước','Sau')", [stu]);
    assert.equal((await q(S2, "select 1 from public.study_notes")).rowCount, 0);
    assert.equal((await q(S2, "select 1 from public.flashcards")).rowCount, 0);
    await rejects(q(S2, "insert into public.study_notes (user_id,title) values ($1,'giả mạo')", [stu]), /row-level security/);
    assert.equal((await q(S2, "update public.flashcards set back='hack'")).rowCount, 0);
    assert.equal((await q(T, "select 1 from public.study_notes")).rowCount, 0);
    await rejects(q(S, "insert into public.flashcards (user_id,front,back) values ($1,'','x')", [stu]), /check/);
  });

  await check("XP: hoàn thành bài cộng 10 XP đúng một lần; xóa tiến độ rồi làm lại không cộng lần hai", async () => {
    course = (await q(T, "insert into public.courses (owner_id,title,status) values ($1,'XP','published') returning id", [tch])).rows[0].id;
    ch = (await q(T, "insert into public.chapters (course_id,title,position) values ($1,'C',1) returning id", [course])).rows[0].id;
    l1 = (await q(T, "insert into public.lessons (chapter_id,course_id,title,position) values ($1,$2,'B1',1) returning id", [ch, course])).rows[0].id;
    l2 = (await q(T, "insert into public.lessons (chapter_id,course_id,title,position) values ($1,$2,'B2',2) returning id", [ch, course])).rows[0].id;
    await q(S, "insert into public.enrollments (course_id,user_id) values ($1,$2)", [course, stu]);
    await q(S, "insert into public.lesson_progress (user_id,lesson_id,course_id) values ($1,$2,$3)", [stu, l1, course]);
    assert.equal((await q(S, "select total_xp from public.my_learning_stats")).rows[0].total_xp >= 10, true);
    const base = (await q(S, "select total_xp from public.my_learning_stats")).rows[0].total_xp;
    await q(S, "delete from public.lesson_progress where user_id=$1 and lesson_id=$2", [stu, l1]);
    await q(S, "insert into public.lesson_progress (user_id,lesson_id,course_id) values ($1,$2,$3)", [stu, l1, course]);
    assert.equal((await q(S, "select total_xp from public.my_learning_stats")).rows[0].total_xp, base);
    await q(S, "insert into public.lesson_progress (user_id,lesson_id,course_id) values ($1,$2,$3)", [stu, l2, course]);
    assert.equal((await q(S, "select total_xp from public.my_learning_stats")).rows[0].total_xp, base + 10);
  });

  await check("thống kê học tập chỉ của người đang đăng nhập; không tự ghi/sửa sự kiện XP", async () => {
    assert.equal((await q(S2, "select total_xp, current_streak from public.my_learning_stats")).rows[0].total_xp, 0);
    assert.equal((await q(S2, "select 1 from public.learning_activity_events")).rowCount, 0);
    await rejects(q(S2, "insert into public.learning_activity_events (user_id,lesson_id,xp) values ($1,$2,100)", [stu2, l1]), /row-level security|permission denied/);
    await rejects(q(S, "update public.learning_activity_events set xp=100", []), /permission denied|row-level security/).catch(async () => {
      // nếu UPDATE không lỗi thì phải không ảnh hưởng dòng nào
      assert.equal((await q(S, "select count(*)::int n from public.learning_activity_events where xp=100")).rows[0].n, 0);
    });
  });

  await check("chuỗi ngày học: hôm nay + hôm qua = 2; bỏ lỡ một ngày thì chuỗi về 0 hoặc 1 đúng quy tắc", async () => {
    await q(root, "update public.learning_activity_events set created_at = now() - interval '1 day' where user_id=$1 and lesson_id=$2", [stu, l2]);
    const st = (await q(S, "select current_streak, active_today from public.my_learning_stats")).rows[0];
    assert.equal(st.current_streak, 2);
    assert.equal(st.active_today, 1);
    await q(root, "update public.learning_activity_events set created_at = now() - interval '3 days' where user_id=$1", [stu]);
    assert.equal((await q(S, "select current_streak from public.my_learning_stats")).rows[0].current_streak, 0);
  });

  /* ---------------- 0011: AI ---------------- */
  await check("AI: chỉ 4 loại hợp lệ; soạn đề/giáo án chỉ giáo viên; phân tích tài liệu cho học viên", async () => {
    await q(root, "delete from public.ai_usage_logs"); // các test trước đã dùng hết hạn mức giờ này
    await q(root, "update public.system_settings set value='true'::jsonb where key='ai.enabled'");
    await rejects(q(S, "select public.ai_begin('hack', 10)"), /không hợp lệ/);
    await rejects(q(S, "select public.ai_begin('lesson_plan', 10)"), /giáo viên/);
    await rejects(q(S, "select public.ai_begin('question_draft', 10)"), /giáo viên/);
    assert.ok((await q(S, "select public.ai_begin('document_analysis', 10) id")).rows[0].id);
    assert.ok((await q(S, "select public.ai_begin('tutor', 10) id")).rows[0].id);
    assert.ok((await q(T, "select public.ai_begin('lesson_plan', 10) id")).rows[0].id);
    await q(root, "update public.system_settings set value='false'::jsonb where key='ai.enabled'");
    await rejects(q(T, "select public.ai_begin('lesson_plan', 10)"), /đang tắt/);
  });

  /* ---------------- 0012: cài đặt hệ thống có hiệu lực ---------------- */
  await check("registration_open / upload_max_mb / paid_ai_allowed: mặc định an toàn và giá trị lạ không làm lỗi", async () => {
    assert.equal((await q(S, "select public.registration_open() v")).rows[0].v, true);
    assert.equal((await q(S, "select public.upload_max_mb() v")).rows[0].v, 25);
    assert.equal((await q(S, "select public.paid_ai_allowed() v")).rows[0].v, false);
    await q(root, "update public.system_settings set value='10'::jsonb where key='upload.max_mb'");
    assert.equal((await q(S, "select public.upload_max_mb() v")).rows[0].v, 10);
    await q(root, "update public.system_settings set value='999'::jsonb where key='upload.max_mb'");
    assert.equal((await q(S, "select public.upload_max_mb() v")).rows[0].v, 25); // không vượt trần 25 MB
    await q(root, "update public.system_settings set value='\"abc\"'::jsonb where key='upload.max_mb'");
    assert.equal((await q(S, "select public.upload_max_mb() v")).rows[0].v, 25);
    await q(root, "update public.system_settings set value='25'::jsonb where key='upload.max_mb'");
  });

  await check("đóng đăng ký chặn tạo tài khoản ở tầng database; mở lại thì tạo được", async () => {
    await q(root, "update public.system_settings set value='false'::jsonb where key='registration.open'");
    await rejects(q(root, "insert into auth.users (email, raw_user_meta_data) values ('late@test.dev','{}')"), /tạm đóng/);
    await q(root, "update public.system_settings set value='true'::jsonb where key='registration.open'");
    await q(root, "insert into auth.users (email, raw_user_meta_data) values ('late@test.dev','{\"full_name\":\"Muộn\"}')");
    assert.equal((await q(root, "select role from public.profiles where full_name='Muộn'")).rows[0].role, "student");
  });

  /* ---------------- 0013: tệp đính kèm ---------------- */
  let cls, asg, sub, subFile;
  const up = async (c, uid, path) => q(c, "insert into storage.objects (bucket_id,name,owner) values ('attachments',$1,$2)", [path, uid]);
  await check("tệp bài nộp: học viên thêm được vào bài của mình; sai đường dẫn/quá cỡ/quá 5 tệp bị từ chối", async () => {
    cls = (await q(T, "insert into public.classes (owner_id,name) values ($1,'Lớp đính kèm') returning id", [tch])).rows[0].id;
    const code = (await q(T, "select public.get_join_code($1) c", [cls])).rows[0].c;
    await q(S, "select public.join_class($1)", [code]);
    asg = (await q(T, "insert into public.assignments (class_id,created_by,title,max_points,due_at) values ($1,$2,'Có tệp',10, now() + interval '1 day') returning id", [cls, tch])).rows[0].id;
    sub = (await q(S, "select public.submit_assignment($1,'Bài làm') id", [asg])).rows[0].id;
    const p = `${stu}/submission/${sub}/f1-bai.pdf`;
    await rejects(q(S, "select public.add_submission_file($1,$2,'bai.pdf','application/pdf',1000)", [sub, p]), /chưa được tải lên/);
    await up(S, stu, p);
    subFile = (await q(S, "select public.add_submission_file($1,$2,'bai.pdf','application/pdf',1000) id", [sub, p])).rows[0].id;
    await rejects(q(S, "select public.add_submission_file($1,$2,'x.pdf','application/pdf',1000)", [sub, `${stu2}/submission/${sub}/x.pdf`]), /không hợp lệ/);
    await rejects(q(S, "select public.add_submission_file($1,$2,'x.pdf','application/pdf',99999999)", [sub, p]), /10 MB/);
    for (let i = 2; i <= 5; i++) {
      const pp = `${stu}/submission/${sub}/f${i}.pdf`; await up(S, stu, pp);
      await q(S, "select public.add_submission_file($1,$2,'f.pdf','application/pdf',10)", [sub, pp]);
    }
    const p6 = `${stu}/submission/${sub}/f6.pdf`; await up(S, stu, p6);
    await rejects(q(S, "select public.add_submission_file($1,$2,'f.pdf','application/pdf',10)", [sub, p6]), /tối đa 5/);
  });

  await check("tệp bài nộp: người khác không thêm/xem; giáo viên của lớp xem được; ghi trực tiếp bị chặn", async () => {
    await rejects(q(S2, "select public.add_submission_file($1,$2,'x.pdf','application/pdf',10)", [sub, `${stu2}/submission/${sub}/x.pdf`]), /Không tìm thấy bài nộp/);
    assert.equal((await q(S2, "select 1 from public.submission_files")).rowCount, 0);
    assert.equal((await q(S, "select 1 from public.submission_files")).rowCount, 5);
    assert.equal((await q(T, "select 1 from public.submission_files")).rowCount, 5);
    await rejects(q(S, "insert into public.submission_files (submission_id,user_id,storage_path,file_name,mime_type,size_bytes) values ($1,$2,'a/b','x','y',1)", [sub, stu]), /permission denied/);
    // Storage: chủ + giáo viên đọc được; học viên khác thì không
    const names = async (c) => (await q(c, "select name from storage.objects where bucket_id='attachments'")).rowCount;
    assert.equal(await names(S), 6); // 5 tệp đã đăng ký + 1 tệp mồ côi do chính họ tải lên (xem docs/SECURITY.md)
    assert.equal(await names(T), 5);
    assert.equal(await names(S2), 0);
    assert.equal(await names(A), 5); // admin quản lý mọi lớp (can_manage_class) nên cũng đọc được tệp đã đăng ký, đúng như bảng submissions
    await rejects(up(S2, stu, `${stu}/submission/${sub}/hack.pdf`), /row-level security/); // không ghi vào thư mục người khác
  });

  await check("sau khi chấm: không thêm/xóa tệp, không xóa object Storage; trước khi chấm xóa được", async () => {
    const before = (await q(S, "select public.remove_submission_file($1) p", [subFile])).rows[0].p;
    assert.ok(before.includes("f1-bai.pdf"));
    await q(T, "select public.grade_submission($1, 8, 'Tốt')", [sub]);
    const pLate = `${stu}/submission/${sub}/late.pdf`; await up(S, stu, pLate);
    await rejects(q(S, "select public.add_submission_file($1,$2,'late.pdf','application/pdf',10)", [sub, pLate]), /đã được chấm/);
    const remaining = (await q(S, "select id from public.submission_files limit 1")).rows[0].id;
    await rejects(q(S, "select public.remove_submission_file($1)", [remaining]), /đã được chấm/);
    assert.equal((await q(S, "delete from storage.objects where bucket_id='attachments' and name like $1", [`${stu}/submission/${sub}/f2%`])).rowCount, 0);
  });

  let rep, ff;
  await check("tệp góp ý: người gửi thêm tối đa 3; admin xem được; người khác không", async () => {
    await q(root, "delete from public.feedback_reports where user_id=$1", [stu]); // đã gửi nhiều báo cáo ở các test trước
    rep = (await q(S, "insert into public.feedback_reports (user_id,kind,title,body) values ($1,'bug','Có ảnh','mô tả lỗi') returning id", [stu])).rows[0].id;
    for (let i = 1; i <= 3; i++) {
      const p = `${stu}/feedback/${rep}/s${i}.png`; await up(S, stu, p);
      const id = (await q(S, "select public.add_feedback_file($1,$2,'s.png','image/png',500) id", [rep, p])).rows[0].id; if (i === 1) ff = id;
    }
    const p4 = `${stu}/feedback/${rep}/s4.png`; await up(S, stu, p4);
    await rejects(q(S, "select public.add_feedback_file($1,$2,'s.png','image/png',500)", [rep, p4]), /tối đa 3/);
    await rejects(q(S2, "select public.add_feedback_file($1,$2,'s.png','image/png',500)", [rep, `${stu2}/feedback/${rep}/s.png`]), /Không tìm thấy báo cáo/);
    assert.equal((await q(A, "select 1 from public.feedback_files")).rowCount, 3);
    assert.equal((await q(S2, "select 1 from public.feedback_files")).rowCount, 0);
    assert.equal((await q(T, "select 1 from public.feedback_files")).rowCount, 0);
    assert.ok((await q(A, "select name from storage.objects where bucket_id='attachments' and name like '%/feedback/%'")).rowCount >= 3);
    assert.equal((await q(S, "select public.remove_feedback_file($1) p", [ff])).rows[0].p.includes("s1.png"), true);
    await rejects(q(S2, "select public.remove_feedback_file($1)", [ff]), /./);
  });

  /* ---------------- 0013: nhật ký lỗi ---------------- */
  await check("nhật ký lỗi: ẩn danh ghi được; lỗi lặp chỉ tăng bộ đếm; chỉ admin đọc; giới hạn lỗi mới mỗi phút", async () => {
    const anon = await db.anon();
    await q(anon, "select public.log_error('client','Lỗi A','stack','/x',null)");
    await q(anon, "select public.log_error('client','Lỗi A','stack','/x',null)");
    const r = (await q(A, "select occurrences from public.error_logs where message='Lỗi A'")).rows;
    assert.equal(r.length, 1); assert.equal(r[0].occurrences, 2);
    assert.equal((await q(S, "select 1 from public.error_logs")).rowCount, 0);
    assert.equal((await anon.query("select 1 from public.error_logs")).rowCount, 0);
    await rejects(q(S, "insert into public.error_logs (fingerprint,source,message) values ('x','client','m')"), /permission denied/);
    for (let i = 0; i < 40; i++) await q(anon, "select public.log_error('client',$1,null,'/spam',null)", ["spam " + i]);
    assert.ok((await q(A, "select count(*)::int n from public.error_logs where route='/spam'")).rows[0].n <= 30);
    assert.equal((await q(A, "update public.error_logs set resolved_at=now() where message='Lỗi A'")).rowCount, 1);
    assert.equal((await q(S, "update public.error_logs set resolved_at=now()")).rowCount, 0);
  });

  await check("cài đặt hệ thống chỉ Super Admin sửa; không ai ngoài admin đọc", async () => {
    assert.equal((await q(S, "select 1 from public.system_settings")).rowCount, 0);
    assert.equal((await q(T, "select 1 from public.system_settings")).rowCount, 0);
    assert.ok((await q(A, "select 1 from public.system_settings")).rowCount > 0);
    assert.equal((await q(A, "update public.system_settings set value='false'::jsonb where key='registration.open'")).rowCount, 0);
    assert.equal((await q(SU, "update public.system_settings set value='true'::jsonb where key='registration.open'")).rowCount, 1);
  });
}
