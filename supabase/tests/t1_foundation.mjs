import assert from "node:assert/strict";
import { check, rejects } from "./harness.mjs";

export default async function (db) {
  console.log("\n[Đợt 1–2] nền tảng, thư viện, khóa học");
  const stu = await db.user("hs@x.vn", "Học Sinh");
  const stu2 = await db.user("hs2@x.vn", "Học Sinh Hai");
  const tch = await db.user("gv@x.vn", "Giáo Viên", "teacher");
  const adm = await db.user("ad@x.vn", "Quản Trị", "admin");
  const sup = await db.user("su@x.vn", "Super", "super_admin");
  const S = await db.as(stu), S2 = await db.as(stu2), T = await db.as(tch), A = await db.as(adm), SU = await db.as(sup);

  await check("người dùng mới luôn là student", async () => {
    const r = await db.admin.query("select role from public.profiles where id=$1", [stu]);
    assert.equal(r.rows[0].role, "student");
  });
  await check("học viên không tự nâng quyền", async () => {
    await rejects(S.query("update public.profiles set role='super_admin' where id=$1", [stu]), /Không thể tự thay đổi/);
  });
  await check("học viên không đổi quyền người khác", async () => {
    await rejects(S.query("update public.profiles set role='teacher' where id=$1", [stu2]), /quyền|0 rows|Bạn/).catch(async () => {
      const r = await db.admin.query("select role from public.profiles where id=$1", [stu2]);
      assert.equal(r.rows[0].role, "student");
    });
  });
  await check("admin đổi student → teacher được, nhưng không tạo được admin", async () => {
    await A.query("update public.profiles set role='teacher' where id=$1", [stu2]);
    await rejects(A.query("update public.profiles set role='admin' where id=$1", [stu2]), /Super Admin/);
    await A.query("update public.profiles set role='student' where id=$1", [stu2]);
  });
  await check("super admin tạo được admin; thay đổi được ghi nhật ký", async () => {
    await SU.query("update public.profiles set role='admin' where id=$1", [stu2]);
    await SU.query("update public.profiles set role='student' where id=$1", [stu2]);
    const r = await db.admin.query("select count(*)::int n from public.audit_logs where action='profile.privilege_changed'");
    assert.ok(r.rows[0].n >= 3);
  });
  await check("học viên chỉ thấy hồ sơ của mình, admin thấy tất cả", async () => {
    assert.equal((await S.query("select id from public.profiles")).rowCount, 1);
    assert.ok((await A.query("select id from public.profiles")).rowCount >= 5);
  });
  await check("nhật ký không sửa/xóa được qua API", async () => {
    await A.query("delete from public.audit_logs");
    assert.ok((await db.admin.query("select 1 from public.audit_logs")).rowCount > 0);
  });

  // ---- thư viện
  await check("học viên tạo tài liệu cá nhân, người khác không thấy", async () => {
    await S.query("insert into public.documents (owner_id,title,source_type,external_url) values ($1,'Của tôi','link','https://a.vn')", [stu]);
    assert.equal((await S2.query("select 1 from public.documents")).rowCount, 0);
    assert.equal((await S.query("select 1 from public.documents")).rowCount, 1);
  });
  await check("học viên không chia sẻ được tài liệu; giáo viên được", async () => {
    await rejects(S.query("insert into public.documents (owner_id,title,source_type,external_url,visibility) values ($1,'x','link','https://a.vn','shared')", [stu]), /giáo viên/);
    await T.query("insert into public.documents (owner_id,title,source_type,external_url,visibility) values ($1,'Chia sẻ','link','https://a.vn','shared')", [tch]);
    assert.equal((await S2.query("select 1 from public.documents where title='Chia sẻ'")).rowCount, 1);
  });
  await check("không xóa cứng tài liệu qua API", async () => {
    await S.query("delete from public.documents");
    assert.equal((await S.query("select 1 from public.documents where owner_id=$1", [stu])).rowCount, 1);
  });
  await check("liên kết không phải http(s) bị từ chối", async () => {
    await rejects(S.query("insert into public.documents (owner_id,title,source_type,external_url) values ($1,'bad','link','javascript:alert(1)')", [stu]), /check/);
  });

  // ---- khóa học
  let courseId;
  await check("học viên không tạo được khóa học; giáo viên tạo được", async () => {
    await rejects(S.query("insert into public.courses (owner_id,title) values ($1,'x')", [stu]), /row-level security/);
    courseId = (await T.query("insert into public.courses (owner_id,title) values ($1,'Toán') returning id", [tch])).rows[0].id;
  });
  let lessonId;
  await check("giáo viên thêm chương/bài; nội dung tách riêng", async () => {
    const ch = (await T.query("insert into public.chapters (course_id,title,position) values ($1,'C1',1) returning id", [courseId])).rows[0].id;
    lessonId = (await T.query("insert into public.lessons (chapter_id,course_id,title,position) values ($1,$2,'B1',1) returning id", [ch, courseId])).rows[0].id;
    await T.query("insert into public.lesson_contents (lesson_id,body) values ($1,'NỘI DUNG BÍ MẬT')", [lessonId]);
  });
  await check("khóa học nháp học viên không thấy", async () => {
    assert.equal((await S.query("select 1 from public.courses")).rowCount, 0);
    assert.equal((await S.query("select 1 from public.lessons")).rowCount, 0);
  });
  await check("khóa học xuất bản: thấy tiêu đề bài nhưng chưa đọc được nội dung", async () => {
    await T.query("update public.courses set status='published' where id=$1", [courseId]);
    assert.equal((await S.query("select 1 from public.lessons")).rowCount, 1);
    assert.equal((await S.query("select 1 from public.lesson_contents")).rowCount, 0);
  });
  await check("ghi danh xong mới đọc được nội dung; người khác vẫn không", async () => {
    await S.query("insert into public.enrollments (course_id,user_id) values ($1,$2)", [courseId, stu]);
    assert.equal((await S.query("select body from public.lesson_contents")).rows[0].body, "NỘI DUNG BÍ MẬT");
    assert.equal((await S2.query("select 1 from public.lesson_contents")).rowCount, 0);
  });
  await check("không ghi danh hộ người khác", async () => {
    await rejects(S.query("insert into public.enrollments (course_id,user_id) values ($1,$2)", [courseId, stu2]), /row-level security/);
  });
  await check("tiến độ: chỉ ghi khi đã ghi danh", async () => {
    await S.query("insert into public.lesson_progress (user_id,lesson_id,course_id) values ($1,$2,$3)", [stu, lessonId, courseId]);
    await rejects(S2.query("insert into public.lesson_progress (user_id,lesson_id,course_id) values ($1,$2,$3)", [stu2, lessonId, courseId]), /row-level security/);
  });
  await check("học viên không sửa được khóa học / thêm chương", async () => {
    await S.query("update public.courses set title='hack' where id=$1", [courseId]);
    assert.equal((await db.admin.query("select title from public.courses where id=$1", [courseId])).rows[0].title, "Toán");
    await rejects(S.query("insert into public.chapters (course_id,title) values ($1,'hack')", [courseId]), /row-level security/);
  });
  return { stu, stu2, tch, adm, sup, S, S2, T, A, SU };
}
