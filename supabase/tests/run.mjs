import { start, summary } from "./harness.mjs";
import foundation from "./t1_foundation.mjs";

const db = await start();
let failed = 1;
try {
  const ctx = await foundation(db);
  // Các bộ kiểm thử bổ sung (nếu có) nhận cùng ngữ cảnh.
  for (const f of ["./t2_exams.mjs", "./t3_feedback_classes.mjs", "./t4_ai.mjs", "./t5_learning_manage.mjs", "./t6_inherited.mjs", "./t7_srs_analysis.mjs"]) {
    try {
      const mod = await import(f);
      await mod.default(db, ctx);
    } catch (e) {
      if (e.code !== "ERR_MODULE_NOT_FOUND") throw e;
    }
  }
  failed = summary();
} finally {
  await db.stop();
}
process.exit(failed ? 1 : 0);
