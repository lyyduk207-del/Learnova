import { test } from "node:test";
import assert from "node:assert/strict";
import { routeOnly, scrubText } from "./scrub.ts";

test("ẩn email, JWT, Bearer và giá trị khóa nhạy cảm", () => {
  const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcDEF123_-xyz";
  assert.equal(scrubText("Lỗi với an@example.com", 500), "Lỗi với [email]");
  assert.equal(scrubText(`token ${jwt} hết hạn`, 500).includes("eyJ"), false);
  assert.equal(scrubText("Authorization: Bearer abcdef1234567890", 500).includes("abcdef1234567890"), false);
  assert.equal(scrubText('password="hunter22" ok', 500).includes("hunter22"), false);
  assert.equal(scrubText("apikey=sk_live_abc123&x=1", 500).includes("sk_live_abc123"), false);
  assert.equal(scrubText("api_key: 'xyz789secret'", 500).includes("xyz789secret"), false);
});

test("cắt độ dài và chịu được đầu vào lạ", () => {
  assert.equal(scrubText("a".repeat(1000), 100).length, 100);
  assert.equal(scrubText(undefined, 10), "");
  assert.equal(scrubText(null, 10), "");
  assert.equal(scrubText(12345, 10), "12345");
  assert.equal(scrubText({ a: 1 }, 50), "[object Object]");
});

test("không phá nội dung thường (đường dẫn tệp, tên hàm)", () => {
  const s = "TypeError: Cannot read properties of undefined (reading 'map') at LibraryPage (src/app/library/page.tsx:42:7)";
  assert.equal(scrubText(s, 500), s);
});

test("routeOnly bỏ query, fragment, host", () => {
  assert.equal(routeOnly("/library?q=abc&token=zzz#x"), "/library");
  assert.equal(routeOnly("https://eduverse.onrender.com/exams/123/take?x=1"), "/exams/123/take");
  assert.equal(routeOnly(""), "");
  assert.equal(routeOnly(undefined), "");
});
