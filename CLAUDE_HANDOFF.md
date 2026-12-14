# EDUVERSE – Gói bàn giao cho Claude

Bạn đang tiếp quản repository EDUVERSE (Next.js 16.5.1, React 19, TypeScript, Supabase/Postgres, Tailwind 4). Mục tiêu: kiểm tra và hoàn thiện ứng dụng hiện có, không dựng lại từ đầu, không phá kiến trúc modular hiện tại, sau đó chuẩn bị triển khai production trên Render.

## 1. Quy tắc bắt buộc

1. Đọc toàn bộ `README.md`, `.env.example`, `render.yaml`, `supabase/migrations/` và các module trước khi sửa.
2. Giữ nguyên Next.js + Supabase; chỉ thêm dependency khi có lý do và kiểm tra tương thích Node >=22.6.
3. Không đưa `SUPABASE_SERVICE_ROLE_KEY`, AI API key, mật khẩu hoặc `.env.local` vào Git/ZIP. Chỉ giữ `.env.example`.
4. Không cho phép người dùng tự nâng role. Super Admin phải được provision qua SQL/đường quản trị an toàn. Kiểm tra đồng thời server actions, RLS và trigger.
5. Không dùng service-role key trong client. Mọi dữ liệu riêng tư phải được kiểm tra bằng RLS và quyền phía server.
6. Không đánh dấu một tính năng là hoàn tất nếu mới có giao diện. Phải kiểm tra đường đi dữ liệu, quyền, lỗi và trạng thái rỗng.
7. Không sửa/xóa migration đã phát hành; nếu cần thay đổi schema, tạo migration mới tiếp theo.

## 2. Những phần đã được bổ sung trong gói này

- Knowledge Library: xem trước PDF/hình ảnh qua signed URL ngắn hạn; sửa tiêu đề/mô tả/phân loại/từ khóa; tải phiên bản mới mà không ghi đè tệp cũ; giáo viên trở lên có thể bật/tắt `visibility=shared`; Storage SELECT policy cho phép đọc đúng object gắn với tài liệu được chia sẻ; trích xuất TXT/CSV (tối đa 1 MB) và tìm kiếm toàn văn bằng `tsvector`.
- Learning Center: ghi chú cá nhân; flashcard có thao tác lật thẻ; XP và chuỗi ngày học cơ bản. XP được ghi bằng trigger khi `lesson_progress` được INSERT, unique theo user + lesson để không cộng lặp.
- AI Studio: tạo kế hoạch bài giảng (teacher+); phân tích văn bản TXT/CSV thuộc thư viện cá nhân. Hai chức năng đi qua `ai_begin`/`ai_finish`, cùng cờ bật/tắt và giới hạn lượt.
- Migration mới: `0009_library_preview_sharing.sql`, `0010_learning_tools.sql`, `0011_ai_lesson_plan_analysis.sql`, `0012_class_join_and_settings.sql`, `0013_attachments_and_error_logs.sql`.

## 3. Việc cần kiểm tra ngay

### Cài đặt và static checks

```bash
npm ci
npm run lint
npx tsc --noEmit
npm test
npm run build
```

Trong môi trường đóng gói hiện tại, `npm ci` bị timeout do không lấy được dependencies. `npm test` cho kết quả 37 test pass và 1 test không chạy được vì thiếu package `pptxgenjs` trong môi trường; package đã khai báo trong `package.json`/lockfile. Vì vậy build và typecheck đầy đủ chưa được xác nhận.

### Supabase migrations

Chạy tất cả migration theo thứ tự 0001 → 0013 trên một project staging trước. Sau đó kiểm tra:

- `documents.search_vector` generated column + GIN index và tìm kiếm TXT/CSV.
- Policy `documents_storage_select_shared`: student đăng nhập có thể đọc object thuộc tài liệu shared; không đọc được private; guest/anon không đọc được.
- `my_learning_stats` view có `security_invoker=true`; chỉ trả số liệu của auth.uid hiện tại.
- Trigger `lesson_progress_award_xp`: insert tiến độ cộng 10 XP một lần; xóa rồi hoàn thành lại không được cộng lần hai.
- `ai_begin` chấp nhận đúng 4 loại `tutor`, `question_draft`, `lesson_plan`, `document_analysis`; `question_draft` và `lesson_plan` chỉ teacher+; bật/tắt và quota vẫn hoạt động.
- Các quyền trên các bảng `study_notes`, `flashcards`, `learning_activity_events`.

**Lưu ý:** migrations 0009–0013 chưa được chạy trên Supabase thật hoặc kiểm thử tích hợp trong môi trường tạo ZIP. Cần review SQL kỹ trước khi áp dụng production.

## 4. Danh sách phần còn thiếu/đề nghị Claude hoàn thiện

### P0 – Bảo mật và vận hành trước khi production

- Chạy migration trên Supabase staging, kiểm thử RLS với ít nhất guest/student/teacher/admin/super_admin.
- Review toàn bộ server actions, API routes, route handlers; rà soát IDOR, mass assignment, open redirect, upload MIME spoofing, file size và signed URL.
- Thêm CSP phù hợp Next.js (nonce nếu cần), security headers, rate limit các luồng nhạy cảm và dependency scanning.
- Thiết kế 2FA bằng Supabase Auth MFA (enroll/challenge/verify/recovery), không tự lưu secret.
- Sao lưu Postgres và Storage theo lịch, mã hóa, retention, quy trình restore đã diễn tập. Không chỉ thêm nút giao diện.
- Health checks, error monitoring, logs, uptime, alerting; staging và production tách biệt.

### P1 – Knowledge Library

- Preview DOCX/PPTX/XLSX an toàn (server-side conversion hoặc viewer phù hợp), OCR PDF/image và trích xuất Office qua worker.
- Chia sẻ theo người dùng/nhóm với quyền viewer/editor; hiện `shared` chỉ là chia sẻ cho người dùng đã đăng nhập.
- Tags quan hệ nhiều-nhãn, nhập/xuất, phát hiện trùng, bulk actions, kiểm thử tải file lớn và rollback khi lỗi.

### P1 – Learning Center

- Sửa ghi chú; tìm kiếm/lọc flashcard; lịch ôn tập spaced repetition; streak chuẩn có xử lý timezone/ngày nghỉ; huy hiệu/mục tiêu.
- Nhúng PDF/video/ảnh và gắn tài liệu thư viện vào bài học; bài tập cuối chương; chứng nhận; đồng giảng viên.
- Dashboard và báo cáo học tập lấy dữ liệu thật.

### P1 – Examination Center

- Ma trận đề, nhiều mã đề có seed ổn định, cấu hình blueprint, lịch mở/đóng, giao theo lớp.
- Hỗ trợ LaTeX và hình ảnh câu hỏi bằng pipeline an toàn.
- Import/export XLSX thật, Word/PDF; thống kê item analysis (độ khó, độ phân biệt), phân tích theo lớp.
- Bổ sung kiểm thử DB cho mọi RPC/trigger, kiểm tra race conditions và thời gian làm bài.

### P1 – AI Studio

- Trích xuất PDF/Office qua worker, giới hạn token/kích thước và chống prompt injection từ tài liệu.
- Streaming, lịch sử hội thoại có consent/retention, xóa lịch sử; kiểm soát dữ liệu gửi tới nhà cung cấp.
- Chấm tự luận chỉ là gợi ý cho giáo viên, có rubric và phê duyệt thủ công; tuyệt đối không tự chốt điểm.

### P2 – Canva Studio

- Lưu dự án/dàn ý phía server; nhiều template; hình ảnh có nguồn/quyền sử dụng; biểu đồ từ dữ liệu có cấu trúc; công thức toán.
- Canva Connect OAuth chỉ sau khi có app credentials/redirect URI và review quyền; không giả lập kết nối Canva.

### P2 – Community / Feedback / Admin

- Bài nộp có tệp đính kèm qua bucket private và signed URL; kiểm duyệt, bình luận lồng nhau, chống spam.
- Feedback đính kèm ảnh, phát hiện trùng, email notification qua provider cấu hình.
- Quản trị settings, audit, export và dashboard thống kê; bảo đảm Super Admin-only ở server và DB.

## 5. Cấu hình cần chủ dự án cung cấp

- Supabase project URL + anon key (không cần service role key để kiểm thử client/RLS; nếu có tác vụ quản trị backend đặc biệt, chỉ dùng secret server-side và cần được phê duyệt).
- `AI_BASE_URL`, `AI_MODEL`, `AI_API_KEY` nếu muốn bật AI thật. Để trống thì AI phải hiện trạng thái chưa cấu hình.
- Canva Connect Client ID/Secret và redirect URI chỉ khi đã đăng ký ứng dụng.
- Apple Developer credentials nếu muốn Apple Sign-in.
- Email provider credentials nếu cần email transactional.
- Render/GitHub access hoặc chủ dự án tự thao tác deploy.

## 6. Định nghĩa hoàn thành

Chỉ kết luận READY FOR PRODUCTION khi:

- `npm ci`, lint, tsc, tests và `next build` đều pass trong CI.
- Toàn bộ migrations chạy sạch trên staging; test RLS bằng nhiều role đạt.
- Smoke test auth, library upload/download/preview/share, learning, exams, AI disabled/enabled, PowerPoint export, community, feedback, admin.
- Restore backup thực tế đã thử.
- Không có secret trong repository, không có lỗi critical/high chưa xử lý.
- README có quy trình deploy, rollback, backup/restore và danh sách biến môi trường chính xác.

Không được hứa rằng tích hợp Canva/Apple/AI/email hoặc Supabase/Render thật đã hoạt động nếu chưa có credentials và kiểm tra end-to-end.


---
## Cập nhật 2026-12-14 (bản hoàn thiện cuối)
- Đã chạy được cả migration 0001–0014 trên Postgres thật; `supabase/tests` có 89 kiểm tra đều đạt (xem docs/TESTING.md).
- Việc còn lại KHÔNG làm được trong môi trường phát triển: chạy trên Supabase thật (Auth, Storage, 2FA), GitHub Actions, Render, nhà cung cấp AI thật, kiểm thử xâm nhập. Làm theo RELEASE_CHECKLIST.md.
- Ý tưởng tiếp theo: điều kiện `aal2` trong RLS cho dữ liệu nhạy cảm, job dọn tệp mồ côi, mã khôi phục 2FA, OAuth Canva, ma trận đề/nhiều mã đề, nhập/xuất Word-PDF.
