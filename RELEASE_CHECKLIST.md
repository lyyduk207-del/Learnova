# EDUVERSE – Release checklist

## Trước khi chạy migration
- [ ] Tạo Supabase staging riêng; backup database/storage trước khi áp dụng schema.
- [ ] Đọc và chạy migration 0001–0014 theo thứ tự.
- [ ] Sau 0012: đăng ký thử một tài khoản mới (kiểm tra `handle_new_user`), rồi thử tắt/bật `registration.open` ở Quản trị → Cài đặt.
- [ ] Sau 0013: học viên nộp bài kèm 1 PDF; giáo viên mở bài nộp và tải được tệp; học viên khác KHÔNG tải được (mở thẳng `/attachments/submission/{id}` phải 404).
- [ ] Chấm bài đó rồi thử xóa/thêm tệp ở tài khoản học viên: phải bị từ chối.
- [ ] Gửi một góp ý kèm ảnh; admin thấy và tải được ảnh.
- [ ] Giám sát lỗi: mở `/admin/errors` (không báo lỗi bảng). Gây một lỗi thử (ví dụ gọi trang với dữ liệu hỏng trên staging) và xác nhận lỗi xuất hiện trong danh sách và trong Render Logs.
- [ ] Thử nhập sai mã lớp 11 lần liên tiếp: lần thứ 11 phải báo bị khóa 15 phút.
- [ ] Kiểm tra RLS bằng các tài khoản role khác nhau.
- [ ] Kiểm tra bucket `documents` private và signed URLs.

## Trước khi deploy
- [ ] `npm ci`
- [ ] `npm run lint`
- [ ] `npx tsc --noEmit`
- [ ] `npm test`
- [ ] `npm run build`
- [ ] Kiểm tra `.env.local`, khóa API, service role key không xuất hiện trong Git/ZIP.
- [ ] Thiết lập environment variables trên Render; không commit secret.
- [ ] Cập nhật Supabase Site URL và Redirect URLs.

## CSP và 2FA
- [ ] CSP có nonce luôn chặn thật (`src/proxy.ts`). Mở các trang chính với DevTools → Console: không có lỗi "Content Security Policy". Nếu một trang bị vỡ, đặt tạm `CSP_REPORT_ONLY=true` để xem cảnh báo mà không chặn, rồi báo lại để sửa.
- [ ] Settings → bật 2FA bằng ứng dụng xác thực; đăng xuất, đăng nhập lại: phải hỏi mã 6 số; nhập sai bị từ chối; truy cập thẳng `/dashboard` khi chưa nhập mã bị chuyển về `/login/mfa`.
- [ ] Thử tắt 2FA (cần mã). Chưa thử trên Supabase thật: giữ một tài khoản quản trị KHÔNG bật 2FA cho đến khi xác nhận luồng này chạy tốt.
- [ ] Sau 0014: tạo vài flashcard, bấm "Ôn tập hôm nay", chấm Quên/Khó/Nhớ/Dễ và xem thẻ biến khỏi danh sách; mở "Chấm bài" của một đề có ≥10 lượt nộp để xem bảng phân tích câu hỏi.

## Smoke test sau deploy
- [ ] Đăng ký/đăng nhập/đăng xuất/đổi mật khẩu.
- [ ] Phân quyền student, teacher, admin, super_admin; thử truy cập trái phép.
- [ ] Upload, preview, download, versioning và chia sẻ tài liệu.
- [ ] Flashcards, notes, XP/streak và tiến độ bài học.
- [ ] Tạo đề, làm bài, nộp bài, chấm tự luận.
- [ ] AI off/on và quota; kiểm tra AI không tự ghi điểm/câu hỏi.
- [ ] Xuất PPTX mở được trên PowerPoint/Google Slides.
- [ ] Community, assignments, feedback, notifications.
- [ ] Admin audit/settings. Sao lưu/khôi phục: chạy `scripts/backup.sh` rồi thử `scripts/restore.sh` trên một project NHÁP (xem docs/OPERATIONS.md).

## Rollback
- [ ] Giữ lại artifact deploy trước đó.
- [ ] Không tự động rollback migration destructive; có kế hoạch migration bù và restore.
- [ ] Ghi lại version ứng dụng, migration đã áp dụng và thời điểm deploy.
