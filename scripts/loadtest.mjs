// Đo độ trễ cơ bản của máy chủ Next.js. Không cần thư viện ngoài (Node 18+).
// Dùng:  node scripts/loadtest.mjs [URL_gốc] [số_request] [đồng_thời]
// Ví dụ: npm run build && npx next start -p 3000   rồi   node scripts/loadtest.mjs http://localhost:3000 300 20
// GIỚI HẠN: chỉ đo máy chủ Next (trang công khai + /api/health). Không đo Supabase, không đo trang cần đăng nhập,
// và chạy cùng máy nên không phản ánh mạng/Render thật. Chỉ dùng thử trên máy của bạn, đừng bắn vào dịch vụ của người khác.
const base = process.argv[2] ?? "http://localhost:3000";
const total = Number(process.argv[3] ?? 200);
const conc = Number(process.argv[4] ?? 10);
const paths = ["/", "/login", "/api/health"];

const pct = (arr, p) => arr[Math.min(arr.length - 1, Math.floor((p / 100) * arr.length))];
async function run(path) {
  const times = [];
  let errors = 0, next = 0;
  const t0 = performance.now();
  async function worker() {
    while (next < total) {
      next++;
      const s = performance.now();
      try {
        const r = await fetch(base + path, { redirect: "manual" });
        await r.arrayBuffer();
        if (r.status >= 500) errors++;
      } catch { errors++; }
      times.push(performance.now() - s);
    }
  }
  await Promise.all(Array.from({ length: conc }, worker));
  const secs = (performance.now() - t0) / 1000;
  times.sort((a, b) => a - b);
  return { path, requests: times.length, errors, rps: +(times.length / secs).toFixed(1),
    p50: +pct(times, 50).toFixed(1), p95: +pct(times, 95).toFixed(1), p99: +pct(times, 99).toFixed(1), max: +times[times.length - 1].toFixed(1) };
}
console.log(`Đo ${base} — ${total} request/đường dẫn, ${conc} đồng thời (đơn vị ms)`);
const rows = [];
for (const p of paths) rows.push(await run(p));
console.table(rows);
if (rows.some((r) => r.errors > 0)) { console.error("Có lỗi 5xx hoặc lỗi kết nối."); process.exit(1); }
