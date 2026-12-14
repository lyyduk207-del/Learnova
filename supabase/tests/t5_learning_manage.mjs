import assert from "node:assert/strict";
import { check } from "./harness.mjs";

export default async function (db, ctx) {
  console.log("\n[Học tập] chỉnh sửa, sắp xếp, xóa");
  const { tch, S, T, A } = ctx;
  const q = (c, sql, p) => c.query(sql, p);
  let course, ch, l1, l2;

  await check("giáo viên tạo khóa học, chương, bài; đổi tên và đổi vị trí được", async () => {
    course = (await q(T, "insert into public.courses (owner_id,title) values ($1,'Khóa thử sửa') returning id", [tch])).rows[0].id;
    ch = (await q(T, "insert into public.chapters (course_id,title,position) values ($1,'Chương 1',1) returning id", [course])).rows[0].id;
    l1 = (await q(T, "insert into public.lessons (chapter_id,course_id,title,position) values ($1,$2,'Bài 1',1) returning id", [ch, course])).rows[0].id;
    l2 = (await q(T, "insert into public.lessons (chapter_id,course_id,title,position) values ($1,$2,'Bài 2',2) returning id", [ch, course])).rows[0].id;
    assert.equal((await q(T, "update public.chapters set title='Chương đổi tên' where id=$1", [ch])).rowCount, 1);
    assert.equal((await q(T, "update public.lessons set position=2 where id=$1", [l1])).rowCount, 1);
    assert.equal((await q(T, "update public.lessons set position=1 where id=$1", [l2])).rowCount, 1);
    assert.equal((await q(T, "insert into public.lesson_contents (lesson_id,body) values ($1,'nội dung') on conflict (lesson_id) do update set body=excluded.body returning 1", [l1])).rowCount, 1);
  });

  await check("học viên (kể cả đã ghi danh) không sửa/xóa/đổi thứ tự được", async () => {
    await q(T, "update public.courses set status='published' where id=$1", [course]);
    await q(S, "insert into public.enrollments (course_id,user_id) values ($1,$2)", [course, ctx.stu]);
    assert.equal((await q(S, "update public.chapters set title='hack' where id=$1", [ch])).rowCount, 0);
    assert.equal((await q(S, "update public.lessons set position=9 where id=$1", [l1])).rowCount, 0);
    assert.equal((await q(S, "delete from public.lessons where id=$1", [l1])).rowCount, 0);
    assert.equal((await q(S, "delete from public.chapters where id=$1", [ch])).rowCount, 0);
    assert.equal((await q(S, "update public.lesson_contents set body='hack' where lesson_id=$1", [l1])).rowCount, 0);
  });

  await check("xóa bài học kéo theo nội dung và tiến độ; xóa chương kéo theo bài học", async () => {
    await q(S, "insert into public.lesson_progress (user_id,lesson_id,course_id) values ($1,$2,$3) on conflict do nothing", [ctx.stu, l2, course]);
    assert.equal((await q(A, "select 1 from public.lesson_progress where lesson_id=$1", [l2])).rowCount, 1);
    assert.equal((await q(T, "delete from public.lessons where id=$1", [l2])).rowCount, 1);
    assert.equal((await q(A, "select 1 from public.lesson_progress where lesson_id=$1", [l2])).rowCount, 0);
    assert.equal((await q(T, "delete from public.chapters where id=$1", [ch])).rowCount, 1);
    assert.equal((await q(A, "select 1 from public.lessons where chapter_id=$1", [ch])).rowCount, 0);
    assert.equal((await q(A, "select 1 from public.lesson_contents where lesson_id=$1", [l1])).rowCount, 0);
  });
}
