import assert from "node:assert/strict";
import { check, rejects } from "./harness.mjs";

export default async function (db, ctx) {
  console.log("\n[Đợt 3] góp ý và lớp học");
  const { stu, stu2, tch, S, S2, T, A } = ctx;
  const q = (c, sql, p) => c.query(sql, p);

  /* ------------------------------- Góp ý ------------------------------- */
  let fb;
  await check("học viên gửi báo cáo; chỉ thấy báo cáo của mình; quản trị thấy tất cả", async () => {
    fb = (await q(S, "insert into public.feedback_reports (user_id,kind,title,body) values ($1,'bug','Lỗi nút nộp bài','Bấm nộp bài không phản hồi') returning id", [stu])).rows[0].id;
    await q(S2, "insert into public.feedback_reports (user_id,kind,title,body) values ($1,'idea','Thêm chế độ tối','Mong có giao diện tối')", [stu2]);
    assert.equal((await q(S, "select 1 from public.feedback_reports")).rowCount, 1);
    assert.equal((await q(S2, "select 1 from public.feedback_reports")).rowCount, 1);
    assert.equal((await q(A, "select 1 from public.feedback_reports")).rowCount, 2);
    assert.equal((await q(A, "select * from public.list_feedback_admin()")).rowCount, 2);
    await rejects(q(S, "select * from public.list_feedback_admin()"), /không có quyền/);
  });

  await check("không giả mạo người gửi, không tự đặt trạng thái, không tự sửa", async () => {
    await rejects(q(S, "insert into public.feedback_reports (user_id,kind,title,body) values ($1,'bug','Giả mạo','Nội dung giả mạo')", [stu2]), /row-level security/);
    await rejects(q(S, "insert into public.feedback_reports (user_id,kind,title,body,status) values ($1,'bug','Tự đóng','Tự đặt đã giải quyết','resolved')", [stu]), /row-level security/);
    await rejects(q(S, "insert into public.feedback_reports (user_id,kind,title,body) values ($1,'bug','ab','Tiêu đề quá ngắn')", [stu]), /check/);
    const r = await q(S, "update public.feedback_reports set status='resolved' where id=$1", [fb]);
    assert.equal(r.rowCount, 0);
  });

  await check("quản trị đổi trạng thái → người gửi nhận thông báo; không sửa được nội dung", async () => {
    await q(A, "update public.feedback_reports set status='in_progress', admin_note='Đang xem' where id=$1", [fb]);
    const n = await q(S, "select title, body from public.notifications where body like '%đang xử lý%'");
    assert.equal(n.rowCount, 1);
    await rejects(q(A, "update public.feedback_reports set body='Đã bị sửa lại' where id=$1", [fb]), /Không thể sửa nội dung/);
  });

  await check("giới hạn 10 báo cáo mỗi giờ", async () => {
    for (let i = 0; i < 9; i++)
      await q(S, "insert into public.feedback_reports (user_id,kind,title,body) values ($1,'other',$2,'Nội dung thử giới hạn')", [stu, `Thử ${i}`]);
    await rejects(q(S, "insert into public.feedback_reports (user_id,kind,title,body) values ($1,'other','Quá giới hạn','Báo cáo thứ mười một sau chín báo cáo')", [stu]), /quá nhiều/);
  });

  /* ------------------------------- Lớp học ------------------------------- */
  let cls, code;
  await check("giáo viên tạo lớp; học viên không tạo được", async () => {
    cls = (await q(T, "insert into public.classes (owner_id,name) values ($1,'Toán 12A1') returning id", [tch])).rows[0].id;
    await rejects(q(S, "insert into public.classes (owner_id,name) values ($1,'Lớp lậu')", [stu]), /row-level security/);
    code = (await q(T, "select public.get_join_code($1) c", [cls])).rows[0].c;
    assert.match(code, /^[0-9A-F]{12}$/);
  });

  await check("mã lớp bị ẩn với người ngoài và thành viên; sai mã không vào được", async () => {
    await rejects(q(S, "select join_code from public.classes"), /permission denied/);
    await rejects(q(S, "select public.get_join_code($1)", [cls]), /không có quyền/);
    assert.equal((await q(S, "select 1 from public.classes")).rowCount, 0); // chưa là thành viên
    // Migration 0012: mã sai trả NULL (và được ghi nhận để giới hạn dò mã), không còn raise.
    assert.equal((await q(S, "select public.join_class('SAIMASAIMA12') id")).rows[0].id, null);
    assert.equal((await q(S, "select 1 from public.classes")).rowCount, 0);
    await rejects(q(S, "insert into public.class_members (class_id,user_id) values ($1,$2)", [cls, stu]), /row-level security/);
  });

  await check("tham gia bằng mã đúng; thành viên thấy lớp nhưng vẫn không thấy mã", async () => {
    const id = (await q(S, "select public.join_class($1) id", [code.toLowerCase()])).rows[0].id;
    assert.equal(id, cls);
    assert.equal((await q(S, "select id, name from public.classes")).rowCount, 1);
    await rejects(q(S, "select join_code from public.classes"), /permission denied/);
    assert.equal((await q(S2, "select 1 from public.classes")).rowCount, 0);
    await rejects(q(S, "select * from public.list_class_members($1)", [cls]), /Chỉ giáo viên/);
    assert.equal((await q(T, "select * from public.list_class_members($1)", [cls])).rowCount, 1);
  });

  await check("đổi mã lớp làm mã cũ mất hiệu lực", async () => {
    const fresh = (await q(T, "select public.regenerate_join_code($1) c", [cls])).rows[0].c;
    assert.notEqual(fresh, code);
    assert.equal((await q(S2, "select public.join_class($1) id", [code])).rows[0].id, null);
    await rejects(q(S, "select public.regenerate_join_code($1)", [cls]), /không có quyền/);
    code = fresh;
  });

  await check("bài đăng: chỉ thành viên đọc/viết; người ngoài không thấy", async () => {
    await q(S, "insert into public.class_posts (class_id,author_id,body) values ($1,$2,'Em chào cô ạ')", [cls, stu]);
    await q(T, "insert into public.class_posts (class_id,author_id,body) values ($1,$2,'Chào cả lớp')", [cls, tch]);
    await rejects(q(S2, "insert into public.class_posts (class_id,author_id,body) values ($1,$2,'Chen ngang')", [cls, stu2]), /row-level security/);
    assert.equal((await q(S2, "select 1 from public.class_posts")).rowCount, 0);
    await rejects(q(S2, "select * from public.list_class_posts($1)", [cls]), /không thuộc lớp/);
    const posts = (await q(S, "select * from public.list_class_posts($1)", [cls])).rows;
    assert.equal(posts.length, 2);
    // học viên không xóa được bài của giáo viên
    const tp = posts.find((p) => p.author_id === tch);
    const r = await q(S, "update public.class_posts set deleted_at=now() where id=$1", [tp.id]);
    assert.equal(r.rowCount, 0);
  });

  let asg;
  await check("giao bài: giáo viên tạo; học viên không tạo, chỉ thành viên thấy", async () => {
    asg = (await q(T, "insert into public.assignments (class_id,created_by,title,max_points,due_at) values ($1,$2,'Bài 1',10, now() + interval '1 day') returning id", [cls, tch])).rows[0].id;
    await rejects(q(S, "insert into public.assignments (class_id,created_by,title) values ($1,$2,'Tự giao')", [cls, stu]), /row-level security/);
    assert.equal((await q(S, "select 1 from public.assignments")).rowCount, 1);
    assert.equal((await q(S2, "select 1 from public.assignments")).rowCount, 0);
  });

  await check("nộp bài qua RPC; ghi trực tiếp bị chặn; người ngoài không nộp được", async () => {
    await rejects(q(S, "insert into public.submissions (assignment_id,user_id,content,score) values ($1,$2,'x',10)", [asg, stu]), /permission denied/);
    await rejects(q(S2, "select public.submit_assignment($1,'Bài của người lạ')", [asg]), /không thuộc lớp/);
    await rejects(q(S, "select public.submit_assignment($1,'   ')", [asg]), /để trống/);
    await q(S, "select public.submit_assignment($1,'Bài làm lần 1')", [asg]);
    await q(S, "select public.submit_assignment($1,'Bài làm lần 2')", [asg]); // nộp lại trước khi chấm
    const mine = await q(S, "select content, late, score from public.submissions");
    assert.equal(mine.rowCount, 1);
    assert.equal(mine.rows[0].content, "Bài làm lần 2");
    assert.equal(mine.rows[0].late, false);
    assert.equal(mine.rows[0].score, null);
    assert.equal((await q(S2, "select 1 from public.submissions")).rowCount, 0);
  });

  await check("chấm bài: điểm trong khoảng, có thông báo, khóa nộp lại; học viên không tự chấm", async () => {
    const sub = (await q(T, "select * from public.list_submissions($1)", [asg])).rows;
    assert.equal(sub.length, 1);
    await rejects(q(S, "select * from public.list_submissions($1)", [asg]), /không có quyền/);
    await rejects(q(S, "select public.grade_submission($1,10,'tự chấm')", [sub[0].submission_id]), /không có quyền/);
    await rejects(q(T, "select public.grade_submission($1,11,'quá điểm')", [sub[0].submission_id]), /từ 0 đến/);
    await q(T, "select public.grade_submission($1,8.5,'Tốt')", [sub[0].submission_id]);
    const mine = await q(S, "select score, feedback from public.submissions");
    assert.equal(Number(mine.rows[0].score), 8.5);
    assert.equal((await q(S, "select 1 from public.notifications where title like 'Bài tập của bạn%'")).rowCount, 1);
    await rejects(q(S, "select public.submit_assignment($1,'Sửa sau khi chấm')", [asg]), /không thể nộp lại/);
  });

  await check("dò mã lớp: sau 10 lần sai bị khóa 15 phút, kể cả khi nhập đúng; người khác không bị ảnh hưởng", async () => {
    const guesser = ctx.stu2;
    await q(db.admin, "delete from public.class_join_failures where user_id = $1", [guesser]); // bắt đầu từ 0 lần sai
    for (let i = 0; i < 10; i++) {
      assert.equal((await q(S2, "select public.join_class($1) id", ["SAI" + i + "XXXXXXXX"])).rows[0].id, null);
    }
    await rejects(q(S2, "select public.join_class($1)", ["SAIXXXXXXXXX"]), /quá nhiều lần/);
    const good = (await q(T, "select public.get_join_code($1) c", [cls])).rows[0].c;
    await rejects(q(S2, "select public.join_class($1)", [good]), /quá nhiều lần/); // đúng mã vẫn bị khóa
    assert.ok(guesser);
    // dọn lần sai để các test sau không bị ảnh hưởng
    await q(db.admin, "delete from public.class_join_failures where user_id = $1", [guesser]);
  });

  await check("nộp muộn được đánh dấu; rời lớp thì mất quyền xem", async () => {
    const late = (await q(T, "insert into public.assignments (class_id,created_by,title,due_at) values ($1,$2,'Bài quá hạn', now() - interval '1 hour') returning id", [cls, tch])).rows[0].id;
    await q(S, "select public.submit_assignment($1,'Nộp trễ')", [late]);
    assert.equal((await q(S, "select late from public.submissions where assignment_id=$1", [late])).rows[0].late, true);
    await q(S, "delete from public.class_members where class_id=$1 and user_id=$2", [cls, stu]);
    assert.equal((await q(S, "select 1 from public.classes")).rowCount, 0);
    assert.equal((await q(S, "select 1 from public.assignments")).rowCount, 0);
  });
}
