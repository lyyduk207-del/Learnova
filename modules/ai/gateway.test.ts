import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { chat, getAiConfig } from "./gateway.ts";

function serve(handler: http.RequestListener) {
  return new Promise<{ url: string; close: () => Promise<void>; server: http.Server }>((resolve) => {
    const server = http.createServer(handler).listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      resolve({ url: `http://127.0.0.1:${port}/v1`, server, close: () => new Promise((r) => { server.closeAllConnections(); server.close(() => r()); }) });
    });
  });
}

test("cấu hình: thiếu biến hoặc URL sai thì coi như chưa cấu hình", () => {
  assert.equal(getAiConfig({}), null);
  assert.equal(getAiConfig({ AI_BASE_URL: "http://x" }), null);
  assert.equal(getAiConfig({ AI_BASE_URL: "ftp://x", AI_MODEL: "m" }), null);
  const c = getAiConfig({ AI_BASE_URL: "http://localhost:11434/v1/", AI_MODEL: "llama3", AI_API_KEY: " k ", AI_TIMEOUT_MS: "5000" });
  assert.deepEqual(c, { baseUrl: "http://localhost:11434/v1", model: "llama3", apiKey: "k", timeoutMs: 5000 });
  assert.equal(getAiConfig({ AI_BASE_URL: "http://a", AI_MODEL: "m", AI_TIMEOUT_MS: "999999" })?.timeoutMs, 30000);
});

test("chưa cấu hình: trả lỗi trung thực, không gọi mạng", async () => {
  const r = await chat(null, [{ role: "user", content: "hi" }], (() => { throw new Error("không được gọi"); }) as unknown as typeof fetch);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.code, "not_configured");
});

test("gọi thành công: đúng đường dẫn, header và nội dung", async () => {
  let seen: { url?: string; auth?: string; body?: { model: string; messages: unknown[]; stream: boolean } } = {};
  const s = await serve((req, res) => {
    let b = "";
    req.on("data", (d) => (b += d));
    req.on("end", () => {
      seen = { url: req.url, auth: req.headers.authorization, body: JSON.parse(b) };
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { content: "  Xin chào!  " } }] }));
    });
  });
  const cfg = getAiConfig({ AI_BASE_URL: s.url, AI_MODEL: "m1", AI_API_KEY: "secret" })!;
  const r = await chat(cfg, [{ role: "user", content: "chào" }]);
  await s.close();
  assert.deepEqual(r, { ok: true, text: "Xin chào!" });
  assert.equal(seen.url, "/v1/chat/completions");
  assert.equal(seen.auth, "Bearer secret");
  assert.equal(seen.body?.model, "m1");
  assert.equal(seen.body?.stream, false);
});

test("không gửi Authorization khi không có khóa (Ollama cục bộ)", async () => {
  let auth: string | undefined = "chưa";
  const s = await serve((req, res) => {
    auth = req.headers.authorization;
    req.resume();
    req.on("end", () => res.end(JSON.stringify({ choices: [{ message: { content: "ok" } }] })));
  });
  const r = await chat(getAiConfig({ AI_BASE_URL: s.url, AI_MODEL: "m" })!, [{ role: "user", content: "x" }]);
  await s.close();
  assert.equal(r.ok, true);
  assert.equal(auth, undefined);
});

test("lỗi từ nhà cung cấp, phản hồi hỏng, rỗng, quá giờ đều được báo đúng loại", async () => {
  const modes: Record<string, (res: http.ServerResponse) => void> = {
    "/500/chat/completions": (res) => { res.statusCode = 500; res.end("lỗi nội bộ có chứa bí mật"); },
    "/junk/chat/completions": (res) => res.end("không phải json"),
    "/shape/chat/completions": (res) => res.end(JSON.stringify({ choices: [] })),
    "/empty/chat/completions": (res) => res.end(JSON.stringify({ choices: [{ message: { content: "   " } }] })),
    "/slow/chat/completions": () => { /* không trả lời */ },
  };
  const s = await serve((req, res) => { req.resume(); req.on("end", () => modes[req.url!]?.(res)); });
  const base = s.url.replace(/\/v1$/, "");
  const run = (p: string, timeoutMs = 30000) => chat({ baseUrl: base + p, model: "m", timeoutMs }, [{ role: "user", content: "x" }]);
  const codes = [await run("/500"), await run("/junk"), await run("/shape"), await run("/empty"), await run("/slow", 1000)].map((r) => (r.ok ? "ok" : r.code));
  await s.close();
  assert.deepEqual(codes, ["upstream", "bad_response", "bad_response", "empty", "timeout"]);
});

test("thông báo lỗi không lộ nội dung phản hồi của nhà cung cấp", async () => {
  const s = await serve((req, res) => { req.resume(); req.on("end", () => { res.statusCode = 401; res.end("API KEY sk-abc123 sai"); }); });
  const r = await chat({ baseUrl: s.url, model: "m", timeoutMs: 5000 }, [{ role: "user", content: "x" }]);
  await s.close();
  assert.equal(r.ok, false);
  if (!r.ok) assert.doesNotMatch(r.message, /sk-abc123/);
});
