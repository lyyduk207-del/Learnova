import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCsp, newNonce } from "./csp.ts";

test("script chỉ cho nonce + strict-dynamic, không có unsafe-inline/unsafe-eval ở production", () => {
  const c = buildCsp({ nonce: "abc", isDev: false });
  const script = c.split("; ").find((d) => d.startsWith("script-src"))!;
  assert.match(script, /'nonce-abc'/);
  assert.match(script, /'strict-dynamic'/);
  assert.doesNotMatch(script, /unsafe-inline|unsafe-eval/);
  assert.match(c, /upgrade-insecure-requests/);
});

test("môi trường dev cho phép unsafe-eval (React cần) nhưng không nâng cấp http", () => {
  const c = buildCsp({ nonce: "abc", isDev: true });
  assert.match(c, /unsafe-eval/);
  assert.doesNotMatch(c, /upgrade-insecure-requests/);
});

test("chống nhúng khung, chặn object và base tag", () => {
  const c = buildCsp({ nonce: "x", isDev: false });
  for (const d of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"]) assert.ok(c.includes(d), d);
});

test("connect-src gồm Supabase (cả wss) khi cấu hình; URL sai thì chỉ 'self'", () => {
  const c = buildCsp({ nonce: "x", isDev: false, supabaseUrl: "https://abc.supabase.co" });
  assert.match(c, /connect-src 'self' https:\/\/abc\.supabase\.co wss:\/\/abc\.supabase\.co/);
  const bad = buildCsp({ nonce: "x", isDev: false, supabaseUrl: "không phải url" });
  assert.match(bad, /connect-src 'self'(;|$)/);
});

test("nonce khác nhau mỗi lần", () => {
  assert.notEqual(newNonce(), newNonce());
});
