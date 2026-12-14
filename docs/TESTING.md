# Kiểm thử

| Lớp | Lệnh | Phạm vi | Kết quả lần chạy cuối |
|---|---|---|---|
| Kiểu dữ liệu | `npx tsc --noEmit` | toàn bộ mã | sạch |
| Lint | `npm run lint` | toàn bộ mã | sạch |
| Unit test | `npm test` | quyền, thư viện, tiến độ, câu hỏi, AI gateway (máy chủ giả), slide, cài đặt, CSP | 59 đạt |
| Build | `npm run build` | Next.js production | đạt |
| Database | `cd supabase/tests && npm install && npm test` | 14 migration + RLS + logic thi/lớp/AI/tệp/XP/flashcard/phân tích | 89 đạt |
| Trình duyệt | (thủ công, Playwright) | CSP không vi phạm, trang tải và hydrate | đạt |
| Tải | `npm run loadtest -- http://localhost:3000 300 20` | trang công khai + `/api/health` | xem bên dưới |

## Những gì CHƯA được kiểm thử
- **Supabase thật:** Auth (đăng ký, xác minh email, đặt lại mật khẩu, 2FA), Storage (tải lên, signed URL, policy thật), Realtime. Harness dùng Postgres nhúng với bản giả lập `auth`/`storage`, nên chỉ chứng minh logic SQL/RLS, không chứng minh tích hợp.
- **Nhà cung cấp AI thật** (chỉ thử với máy chủ giả), **GitHub Actions thật**, **Render thật**.
- **Trang cần đăng nhập trên trình duyệt** (chưa có phiên Supabase thật để đăng nhập).
- Kiểm thử xâm nhập, quét mã độc tệp tải lên, kiểm thử trên thiết bị di động thật.

## Kiểm thử tải: cách đọc kết quả
Script đo máy chủ Next.js chạy cùng máy với script, trên các trang công khai. Mẫu (200 yêu cầu, 10 đồng thời, bản build production, 0 lỗi): `/` p50 ≈ 61 ms, p95 ≈ 166 ms; `/login` p50 ≈ 52 ms; `/api/health` p50 ≈ 19 ms. Mọi trang render theo từng yêu cầu (cần cho CSP nonce). Số liệu này **không** gồm Supabase, mạng, hay giới hạn của gói miễn phí Render, nên không dùng để cam kết năng lực thật.
