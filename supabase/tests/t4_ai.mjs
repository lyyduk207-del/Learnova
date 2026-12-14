import assert from "node:assert/strict";
import { check, rejects } from "./harness.mjs";

export default async function (db, ctx) {
  console.log("\n[Đợt 3] AI Gateway (phía database)");
  const { stu, tch, S, T, A, SU } = ctx;
  const q = (c, sql, p) => c.query(sql, p);

  await check("AI mặc định TẮT: không mở được lượt dùng; trạng thái báo đúng", async () => {
    const st = (await q(S, "select public.ai_status() s")).rows[0].s;
    assert.equal(st.enabled, false);
    await rejects(q(S, "select public.ai_begin('tutor', 10)"), /đang tắt/);
    assert.equal((await q(S, "select 1 from public.ai_usage_logs")).rowCount, 0);
  });

  await check("chỉ Super Admin bật được; học viên/giáo viên/admin thường không sửa được công tắc", async () => {
    for (const c of [S, T, A]) {
      const r = await q(c, "update public.system_settings set value='true' where key='ai.enabled'");
      assert.equal(r.rowCount, 0);
    }
    await q(SU, "update public.system_settings set value='true' where key='ai.enabled'");
    await q(SU, "update public.system_settings set value='3' where key='ai.hourly_limit'");
  });

  let id;
  await check("sau khi bật: mở lượt, ghi nhật ký, kết thúc; học viên không ghi trực tiếp được", async () => {
    id = (await q(S, "select public.ai_begin('tutor', 120) id")).rows[0].id;
    await rejects(q(S, "insert into public.ai_usage_logs (user_id,kind,prompt_chars) values ($1,'tutor',1)", [stu]), /permission denied/);
    await rejects(q(S, "update public.ai_usage_logs set prompt_chars=0"), /permission denied/);
    await q(S, "select public.ai_finish($1, true, 300, null)", [id]);
    const row = (await q(S, "select ok, response_chars, prompt_chars from public.ai_usage_logs")).rows[0];
    assert.equal(row.ok, true);
    assert.equal(row.response_chars, 300);
    // không ghi đè kết quả đã chốt
    await q(S, "select public.ai_finish($1, false, 0, 'x')", [id]);
    assert.equal((await q(S, "select ok from public.ai_usage_logs where id=$1", [id])).rows[0].ok, true);
  });

  await check("hạn mức theo giờ được thực thi; người khác không bị ảnh hưởng", async () => {
    await q(S, "select public.ai_begin('tutor', 1)");
    await q(S, "select public.ai_begin('tutor', 1)");
    await rejects(q(S, "select public.ai_begin('tutor', 1)"), /hết số lượt/);
    await q(T, "select public.ai_begin('tutor', 1)");
  });

  await check("soạn câu hỏi chỉ dành cho giáo viên; người dùng chỉ thấy nhật ký của mình", async () => {
    await rejects(q(S, "select public.ai_begin('question_draft', 1)"), /Chỉ giáo viên/);
    await q(T, "select public.ai_begin('question_draft', 1)");
    assert.equal((await q(S, "select 1 from public.ai_usage_logs where user_id <> $1", [stu])).rowCount, 0);
    assert.ok((await q(A, "select 1 from public.ai_usage_logs")).rowCount >= 5);
  });
}
