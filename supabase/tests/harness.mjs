// Bộ chạy thử database: dựng Postgres nhúng, giả lập phần Supabase (auth, storage, vai trò), chạy migration.
// Chạy:  cd supabase/tests && npm i --no-save embedded-postgres pg && node run.mjs
// Không dùng cho production; chỉ để kiểm tra SQL và RLS trên Postgres thật.
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = process.env.MIGRATIONS_DIR || path.join(here, "..", "migrations");
const PORT = 54329;

const STUBS = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint);
create table storage.objects (id uuid default gen_random_uuid() primary key, bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name,'/') $$;
grant usage on schema public, auth, storage to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
grant all on storage.objects, storage.buckets to authenticated;
`;

export async function start() {
  // Nếu chạy bằng root, thư viện tự tạo người dùng hệ thống "postgres" và chuyển quyền thư mục dữ liệu cho họ,
  // nên thư mục cha phải cho người dùng khác truy cập (đặt EVPG_DATA_BASE nếu /tmp bị hạn chế).
  const dir = fs.mkdtempSync(path.join(process.env.EVPG_DATA_BASE || os.tmpdir(), "evpg-"));
  const server = new EmbeddedPostgres({ databaseDir: dir, user: "postgres", password: "pw", port: PORT, persistent: false, createPostgresUser: true });
  await server.initialise();
  await server.start();
  const mk = () => new pg.Client({ host: "localhost", port: PORT, user: "postgres", password: "pw", database: "postgres" });
  const admin = mk();
  await admin.connect();
  await admin.query(STUBS);
  const clients = [];
  async function stop() {
    for (const c of clients) await c.end().catch(() => {});
    await admin.end().catch(() => {});
    await server.stop().catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    try {
      await admin.query(fs.readFileSync(path.join(migrationsDir, f), "utf8"));
      console.log("migration OK:", f);
    } catch (e) {
      console.error("migration FAILED:", f, "→", e.message, e.position ? `(vị trí ${e.position})` : "");
      await stop();
      process.exit(1);
    }
  }
  /** Tạo người dùng (trigger tự tạo hồ sơ 'student'), tùy chọn nâng vai trò bằng quyền hệ thống. */
  async function user(email, name, role) {
    const r = await admin.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [email, { full_name: name }]);
    const id = r.rows[0].id;
    if (role && role !== "student") await admin.query("update public.profiles set role=$1 where id=$2", [role, id]);
    return id;
  }
  /** Máy khách chạy dưới vai trò `authenticated` với auth.uid() = id, giống một yêu cầu PostgREST. */
  async function as(id) {
    const c = mk();
    await c.connect();
    clients.push(c);
    await c.query("set role authenticated");
    await c.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
    return c;
  }
  /** Máy khách ẩn danh (vai trò anon, không có auth.uid()). */
  async function anon() {
    const c = mk();
    await c.connect();
    clients.push(c);
    await c.query("set role anon");
    return c;
  }
  return { admin, user, as, anon, stop };
}

let passed = 0, failed = 0;
export async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log("  ✓", name);
  } catch (e) {
    failed++;
    console.log("  ✗", name, "→", e.message);
  }
}
export async function rejects(promise, pattern) {
  try {
    await promise;
  } catch (e) {
    if (pattern && !pattern.test(e.message)) throw new Error(`lỗi khác dự kiến: ${e.message}`);
    return;
  }
  throw new Error("lẽ ra phải bị từ chối nhưng đã thành công");
}
export function summary() {
  console.log(`\n${passed} đạt, ${failed} lỗi`);
  return failed;
}
