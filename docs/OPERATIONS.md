# Vận hành

## Triển khai (GitHub → Render, database Supabase)
1. Tạo project Supabase; chạy `supabase/migrations/0001` … `0014` theo thứ tự trong SQL Editor (hoặc `psql`).
2. Cấp Super Admin đầu tiên (README, mục Thiết lập Supabase).
3. Đẩy mã lên GitHub; trên Render chọn Blueprint (`render.yaml`). Điền `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_ANON_KEY` **trước khi build** (biến `NEXT_PUBLIC_*` được nhúng lúc build). Thêm địa chỉ Render vào Supabase → Authentication → URL Configuration.
4. Kiểm tra `/api/health`, rồi chạy `RELEASE_CHECKLIST.md`.
Gói Render miễn phí sẽ ngủ khi lâu không truy cập (lần mở đầu có thể mất khoảng một phút). Gói Supabase miễn phí có giới hạn dung lượng, băng thông và tạm dừng khi không hoạt động; xem trang giá của Supabase.

## Sao lưu và khôi phục (đã thử trên Postgres 16; chưa thử trên Supabase thật)
- **Sao lưu:** `DATABASE_URL='postgresql://…' ./scripts/backup.sh backups` (thêm `BACKUP_INCLUDE_AUTH=true` để kèm người dùng Auth). Cần `pg_dump` bản ≥ phiên bản máy chủ. Lấy `DATABASE_URL` ở Supabase → Project Settings → Database. Gói miễn phí của Supabase không có sao lưu tự động có thể tải về, nên hãy đặt lịch tự chạy script (ví dụ GitHub Actions định kỳ hoặc máy cá nhân) và lưu nơi an toàn.
- **Tệp trong Storage KHÔNG nằm trong bản sao lưu database.** Sao lưu riêng hai bucket `documents` và `attachments` (Supabase CLI `supabase storage cp -r` hoặc API S3 tương thích của Supabase).
- **Khôi phục trong chính project** (dữ liệu bị xóa/hỏng): `./scripts/restore.sh file.dump --clean` (hỏi xác nhận tên máy chủ).
- **Khôi phục sang project mới:** chạy `restore.sh file.dump --auth file.auth.dump`. Script cài `pg_trgm`/`pgcrypto`, nạp người dùng Auth rồi dữ liệu, và in số bảng/RLS/trigger/policy để đối chiếu. Đã thử: số bảng, policy, trigger, hàm và dữ liệu khớp bản gốc. Việc nạp `auth.users` dùng `--disable-triggers` cần quyền siêu người dùng, có thể không chạy trên Supabase; nếu lỗi, nạp người dùng bằng công cụ của Supabase rồi chạy lại không có `--auth`.
- Luôn thử khôi phục trên project NHÁP trước khi cần dùng thật. Tập diễn tập mỗi quý.

## Xoay khóa / sự cố
- Nghi lộ khóa `anon`: không nguy hiểm tự thân (RLS bảo vệ), nhưng hãy xoay trong Supabase → API và cập nhật Render, deploy lại.
- Nghi lộ chuỗi `DATABASE_URL`/mật khẩu database: đặt lại mật khẩu database ngay trong Supabase.
- Tài khoản bị khóa vì mất thiết bị 2FA: trong Supabase → Authentication → Users → chọn người dùng → gỡ yếu tố MFA.
- Lỗi phía người dùng: `/admin/errors` (nhật ký lỗi) và Render Logs. Hành động quản trị: `/admin/audit`.

## Đo tải
`npm run build && npx next start -p 3000`, rồi `npm run loadtest -- http://localhost:3000 300 20`. Chỉ đo máy chủ Next trên máy bạn, không đo Supabase/Render; chỉ chạy trên hệ thống của chính bạn.
