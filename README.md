# EDUVERSE

Nền tảng giáo dục và quản lý tri thức (Next.js + TypeScript + Tailwind + Supabase).

**Trạng thái hiện tại:** nền tảng có các phân hệ cốt lõi và vừa bổ sung preview PDF/ảnh, versioning/chia sẻ tài liệu, tìm kiếm TXT/CSV, ghi chú/flashcard/XP-streak, AI tạo kế hoạch bài giảng và phân tích TXT/CSV. Đây vẫn là bản phát triển; migration mới và build production cần được kiểm chứng trên môi trường cài dependencies và Supabase staging.

## Bản xem trước tương tác

Mở trực tiếp `docs/preview.html` trong trình duyệt (Chrome, Edge, Safari) để trải nghiệm giao diện EDUVERSE trên máy tính hoặc điện thoại. Bản xem trước có điều hướng giữa các phân hệ, tìm/lọc tài liệu mẫu, chọn tệp mô phỏng, cập nhật tiến độ khóa học, trả lời câu hỏi trắc nghiệm, tạo dàn ý slide, gửi phản hồi và thử một số thao tác quản trị minh họa.

**Giới hạn:** đây là prototype chạy độc lập bằng HTML/CSS/JavaScript và dữ liệu mẫu; không đăng nhập thật, không ghi dữ liệu Supabase, không gọi AI API và không kết nối Canva OAuth. Các chức năng backend thực tế nằm trong ứng dụng Next.js và cần cấu hình Supabase/AI tương ứng.

## Chạy thử

```bash
npm install
cp .env.example .env.local   # điền khóa Supabase (xem bên dưới)
npm run dev                  # http://localhost:3000
npm run build && npm start   # chế độ production
npm test                     # 42 kiểm thử logic (phân quyền, thư viện, khảo thí, AI gateway, xuất slide)
npm run lint
```

Khi chưa có `.env.local`, website vẫn chạy: Landing và các trang xác thực hiển thị, nhưng đăng nhập/đăng ký báo rõ
**"Chưa kết nối hệ thống xác thực"** thay vì giả vờ thành công.

## Thiết lập Supabase (miễn phí)

1. Tạo project tại supabase.com (gói Free).
2. Vào **Project Settings → API**, chép `Project URL` và `anon public key` vào `.env.local`.
3. Vào **SQL Editor**, chạy lần lượt `0001_foundation.sql`, `0002_library.sql` (tạo bucket Storage riêng tư `documents`), `0003_learning.sql`, `0004_exams.sql`, `0005_feedback.sql`, `0006_classes.sql`, `0007_ai.sql`, `0008_question_edit.sql`, `0009_library_preview_sharing.sql`, `0010_learning_tools.sql`, `0011_ai_lesson_plan_analysis.sql` trong `supabase/migrations/`.
4. **Authentication → URL Configuration**: thêm `http://localhost:3000/auth/callback` (và địa chỉ production) vào Redirect URLs.
5. Đăng ký một tài khoản trên website (xác minh email nếu được bật).
6. Cấp quyền Super Admin cho tài khoản của bạn trong SQL Editor (chạy bằng quyền dự án, không qua API):

```sql
update public.profiles set role = 'super_admin'
where id = (select id from auth.users where email = 'email-cua-ban@example.com');
```

Người dùng không thể tự nâng quyền: mọi tài khoản mới luôn là `student`, trigger `guard_profile_privileged_columns` chặn
đổi `role`/`status` trừ khi do admin có thẩm quyền thực hiện, và mọi thay đổi được ghi vào `audit_logs`.

## Đưa lên GitHub và Render

**GitHub**
```bash
git remote add origin https://github.com/<tên-bạn>/eduverse.git
git push -u origin main
```
Mỗi lần push hoặc mở pull request, GitHub Actions (`.github/workflows/ci.yml`) chạy kiểm tra kiểu, lint, test và build.
Không commit `.env.local` (đã được `.gitignore` chặn); chỉ `.env.example` được phép.

**Render** (gói Free)
1. Render Dashboard → **New → Blueprint** → chọn repo GitHub. Render đọc `render.yaml`.
2. Điền `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_ANON_KEY` khi được hỏi. Hai biến này được gắn vào mã lúc build,
   nên nếu đổi giá trị phải deploy lại.
3. Sau khi có địa chỉ `https://<tên>.onrender.com`, thêm `https://<tên>.onrender.com/auth/callback` vào
   Supabase → Authentication → URL Configuration → Redirect URLs (và đặt Site URL).
4. Kiểm tra `https://<tên>.onrender.com/api/health` phải trả `{"status":"ok",...}`.

Lưu ý gói Free của Render: dịch vụ tự ngủ sau một thời gian không có truy cập, lần mở đầu tiên có thể mất khoảng một phút.
Mã nguồn đã sẵn sàng cho cả Vercel nếu bạn muốn đổi nền tảng.

**Chưa kiểm chứng:** cấu hình Render và workflow GitHub được viết theo tài liệu nhưng chưa chạy thật vì môi trường phát triển
không có tài khoản GitHub/Render. Lần deploy đầu tiên là lần kiểm chứng đầu tiên.

## Cấu trúc thư mục

```
src/
  app/
    page.tsx                 Landing Page
    (auth)/                  login, register, forgot-password
    (app)/                   khu vực riêng tư (layout kiểm tra phiên phía máy chủ)
      dashboard, admin, profile, settings, notifications
      library, learning, exams, ai, canva, community, feedback   (trang trạng thái, xem bên dưới)
    auth/callback/route.ts   đổi mã xác minh email lấy phiên
  components/
    ui/                      Button, Card, StatusBanner, Mascot
    shell/                   AppShell (sidebar thu gọn + menu/nav dưới trên mobile), nav, ModulePlaceholder
    auth/                    AuthLayout, AuthForm
    pwa/                     đăng ký service worker
  modules/access/            Module 09: roles.ts (RBAC), actions.ts, account-actions.ts, roles.test.ts
  lib/                       supabase/ (client server, env), auth/session.ts, utils.ts
  proxy.ts                   làm mới phiên + chặn khu vực riêng tư (Next 16 đổi tên middleware → proxy)
supabase/migrations/         0001_foundation.sql, 0002_library.sql, 0003_learning.sql
render.yaml, .github/workflows/ci.yml   triển khai Render + CI GitHub
docs/preview.html            bản xem trước giao diện (mô phỏng, dữ liệu minh họa)
  modules/learning/          progress (tính tiến độ, có test), actions (khóa học, chương, bài, ghi danh, hoàn thành bài)
  modules/library/           validation, actions (tải lên, liên kết, xóa mềm), taxonomy; có test
public/                      manifest.webmanifest, sw.js, icons/, fonts/ (Be Vietnam Pro tự host)
```

## Đợt 1: đã hoàn thành

- Dự án Next.js 16 + TypeScript + Tailwind 4, kiến trúc modular monolith, font Be Vietnam Pro tự host (đủ dấu tiếng Việt).
- Giao diện theo bảng màu yêu cầu, thẻ bo góc lớn, mascot riêng "Edu" (thiết kế gốc), hiệu ứng nhẹ, tôn trọng `prefers-reduced-motion`.
- Landing Page, Đăng nhập, Đăng ký, Quên mật khẩu (Supabase Auth, kiểm tra dữ liệu bằng zod, chuyển hướng nội bộ an toàn).
- Dashboard theo vai trò: lời chào, ngày giờ (múi giờ Việt Nam), lối tắt, thông báo chưa đọc lấy từ database.
- Admin Dashboard (admin trở lên, kiểm tra phía máy chủ): số người dùng, tài khoản khóa, nhật ký hoạt động từ database.
- Hồ sơ (sửa họ tên), Cài đặt (đổi mật khẩu), Thông báo (đánh dấu đã đọc).
- Database: roles, permissions, role_permissions, profiles, notifications, system_settings, audit_logs; khóa ngoại, index,
  `created_at/updated_at`, xóa mềm cho profiles, **Row Level Security** trên mọi bảng, nhật ký chỉ thêm.
- Responsive: sidebar thu gọn (desktop), thanh điều hướng dưới + menu trượt (mobile), vùng chạm ≥ 44px.
- PWA: manifest + service worker chỉ cache icon/manifest công khai (không cache dữ liệu riêng tư). Đăng ký ở chế độ production.
- Kiểm tra: `tsc`, `eslint`, `next build` sạch; 3 test phân quyền đạt; các tuyến riêng tư chuyển hướng khi chưa đăng nhập.


## Đợt 2 (đang làm): Knowledge Library – đã có

- Tải lên nhiều tệp, kéo thả, chọn cả thư mục (tối đa 20 tệp/lần, 25 MB/tệp). Kiểm tra allowlist phần mở rộng + MIME, tên tệp được làm sạch.
- Lưu tệp vào Supabase Storage (bucket riêng tư, đường dẫn theo `user_id`), chỉ lưu metadata trong database; phiên bản 1 ghi vào `document_versions`.
- Thêm liên kết ngoài (Canva, Google Drive…; chỉ http/https).
- Tìm theo tên, mô tả, từ khóa; lọc theo phân loại (gồm cả mục con).
- Cây phân loại do admin tự tạo/xóa (loại là văn bản tự do, không hard-code cấp học/môn/trường).
- Xóa mềm vào thùng rác và khôi phục. Tải xuống bằng signed URL 60 giây, quyền do RLS quyết định.
- Admin: trang `/admin/users` đổi vai trò và khóa/mở khóa; quyền được kiểm tra ở 3 lớp (máy chủ, RLS, trigger).

**Bổ sung trong bản cập nhật này:** xem trước PDF/hình ảnh bằng signed URL 60 giây; sửa tiêu đề/mô tả/phân loại/từ khóa; tải phiên bản mới mà không ghi đè phiên bản cũ; giáo viên trở lên bật/tắt chia sẻ tài liệu cho người dùng đã đăng nhập (Storage policy mới giới hạn đúng object thuộc tài liệu chia sẻ); trích xuất văn bản TXT/CSV (tối đa 1 MB) và tìm kiếm toàn văn bằng PostgreSQL `tsvector`.

**Còn thiếu:** xem trước Word/PowerPoint/Excel, OCR/PDF và trích xuất Office, gắn tag nhiều nhãn qua giao diện, chia sẻ theo từng người/nhóm với quyền viewer/editor, nhập Google Drive/Canva, xuất dữ liệu, nhận diện trùng lặp. Chia sẻ hiện là mức `shared` cho người dùng đã đăng nhập, không phải liên kết công khai.

**Chưa thử với Supabase thật**: chạy migration 0009–0011 và kiểm tra Storage/RLS trên project thật trước khi bật chia sẻ cho người dùng.

## Đợt 2: Learning Center – đã có

- Giáo viên trở lên tạo khóa học (luôn bắt đầu là **bản nháp**, không tự xuất bản), thêm chương và bài học (văn bản thuần + một liên kết kèm theo).
- Trạng thái: bản nháp / đã xuất bản / đã lưu trữ. Chỉ khóa học đã xuất bản hiện cho học viên.
- Học viên ghi danh / hủy ghi danh. **Nội dung bài học chỉ người đã ghi danh hoặc người quản lý khóa học đọc được** (bảng `lesson_contents` có RLS riêng); tên bài học thì ai xem được khóa học đều thấy.
- Tiến độ chỉ ghi khi học viên tự bấm "Đánh dấu đã học xong" (RLS yêu cầu đã ghi danh). Thanh tiến độ, "Học tiếp" tới bài chưa xong, chuyển bài trước/sau.
- Nội dung bài học hiển thị dạng văn bản thuần (không render HTML) nên không chèn được mã.

**Bổ sung trong bản cập nhật này:** ghi chú cá nhân, flashcard có lật thẻ, thống kê XP/bài học/chuỗi ngày. XP được ghi bằng trigger database khi hoàn thành bài học, mỗi user/bài chỉ thưởng một lần; bỏ đánh dấu rồi hoàn thành lại không cộng XP lần nữa.

**Còn thiếu:** thêm đồng giảng viên, đính kèm tệp từ thư viện, ảnh/video/PDF nhúng trong bài, trò chơi kiến thức, bài tập cuối chương, chứng nhận, huy hiệu/mục tiêu, lộ trình và gợi ý nội dung. **Chưa thử với Supabase thật;** cần chạy migration 0010 và xác nhận RLS/view thống kê.

## Đợt 2: Trung tâm khảo thí – đã có

- **Ngân hàng câu hỏi** (giáo viên trở lên): 6 dạng (một đáp án, nhiều đáp án, đúng/sai, điền khuyết, tự luận, ghép đôi), mức độ nhận thức, độ khó, điểm, giải thích. Xóa mềm.
- **Đề thi**: luôn bắt đầu là bản nháp; thêm câu thủ công hoặc ngẫu nhiên theo ngân hàng/mức độ; xuất bản / đóng / mở lại. Sau khi xuất bản, danh sách câu, thời gian, số lượt và xáo trộn bị khóa (trigger); không thể về bản nháp khi đã có người làm.
- **Phòng thi**: đồng hồ tính theo giờ máy chủ, tự lưu, đánh dấu xem lại, bảng câu hỏi, tự nộp khi hết giờ, xáo trộn câu và phương án theo từng lượt.
- **Chấm điểm trong database**: câu tự động chấm khi nộp (ghép đôi tính điểm từng phần, các dạng còn lại đúng/sai toàn phần); tự luận chờ giáo viên chấm.
- **Không lộ đáp án**: học viên không đọc được bảng `questions`, `question_options`, `exam_questions`; đề đến qua `get_attempt_paper` (không có `is_correct`, không có lời giải). Đáp án đúng chỉ trả về theo chế độ công bố: ngay sau khi nộp / sau khi đóng đề / không công bố. Mọi thao tác ghi bài làm đi qua hàm RPC; ghi trực tiếp vào bảng bài làm bị thu hồi.
- **Rời trang**: ghi nhận chuyển tab / thoát toàn màn hình để giáo viên tham khảo. Đây **không** phải biện pháp chống gian lận tuyệt đối và giao diện nói rõ như vậy.

**Chưa có trong khảo thí:** sửa câu hỏi đã tạo, sắp xếp lại câu trong đề, ma trận đề và nhiều mã đề, nhập/xuất Word/Excel/PDF, công thức toán (LaTeX), ảnh trong câu hỏi, giao đề cho từng lớp, mở/đóng theo lịch, thống kê theo câu (độ phân biệt), ngân hàng dùng chung nhiều giáo viên.

## Đợt 3 (một phần): Lớp học và Góp ý – đã có

**Lớp học (`/community`)**
- Giáo viên tạo lớp; học viên tham gia bằng **mã lớp** (12 ký tự hex, 48 bit ngẫu nhiên). Mã chỉ giáo viên/quản trị xem được (quyền theo cột + hàm `get_join_code`), có thể đổi mã bất cứ lúc nào; lưu trữ lớp sẽ đóng việc tham gia.
- Bảng tin lớp (chỉ thành viên đọc/viết, tác giả hoặc giáo viên xóa), giao bài tập có hạn nộp và điểm tối đa, nộp bài văn bản, nộp lại cho tới khi được chấm, đánh dấu nộp muộn, chấm điểm kèm nhận xét và thông báo cho học viên.
- Bài nộp chỉ ghi qua hàm RPC; học viên không tự đặt điểm được.
- **Chưa có:** đính kèm tệp vào bài nộp, nhóm học tập ngoài lớp, bình luận lồng nhau, thích/chia sẻ, kiểm duyệt nội dung, giới hạn số lần nhập sai mã lớp (hiện chỉ dựa vào độ dài mã), lớp gắn với khóa học/đề thi.

**Góp ý và báo lỗi (`/feedback`)**
- Mọi người dùng gửi báo cáo (lỗi, đề xuất, câu hỏi), tối đa 10 báo cáo/giờ. Nội dung báo cáo không sửa được sau khi gửi.
- Quản trị viên thấy tất cả, đổi trạng thái, viết phản hồi; người gửi nhận thông báo khi trạng thái đổi.
- **Chưa có:** đính kèm ảnh chụp màn hình, tự động ghi thông tin trình duyệt, gộp báo cáo trùng, gửi email.

Các mục trên thanh điều hướng đã làm xong không còn bị gắn nhãn "Đợt N · chưa mở" (nhãn đó trước đây còn sót trên Thư viện, Học tập, Khảo thí).

## Đợt 3 (một phần): AI Studio – đã có

- **AI Gateway** (`src/modules/ai/gateway.ts`): gọi mọi API tương thích OpenAI (`/chat/completions`). Đổi nhà cung cấp chỉ cần đổi biến môi trường, ví dụ Ollama cục bộ `AI_BASE_URL=http://localhost:11434/v1`, `AI_MODEL=llama3.2`. Khóa API (nếu có) chỉ nằm phía máy chủ.
- **Mặc định TẮT**: cần cả hai điều kiện: (1) máy chủ có `AI_BASE_URL` + `AI_MODEL`; (2) Super Admin bật `ai.enabled = true` trong bảng `system_settings`. Giới hạn `ai.hourly_limit` (mặc định 20 lượt/người/giờ), thực thi trong database.
- **Gia sư AI** cho mọi người dùng; **soạn nháp câu hỏi** chỉ cho giáo viên. Kết quả chỉ hiển thị, kèm nhãn "Do AI tạo, có thể sai". AI **không** ghi vào ngân hàng câu hỏi hay bất kỳ bảng nào.
- Không lưu nội dung hội thoại; chỉ lưu nhật ký sử dụng (loại, độ dài, kết quả). Thông báo lỗi không lộ nội dung phản hồi của nhà cung cấp.
- Nội dung người dùng nhập được gửi tới nhà cung cấp AI bạn cấu hình. Nếu dùng dịch vụ đám mây, hãy đọc điều khoản của họ về dữ liệu.
- **Chưa có:** dẫn chiếu tài liệu trong Thư viện (cần trích xuất văn bản), tạo bài giảng, chấm tự luận bằng AI, phân tích tài liệu, phát chữ dần (streaming), lưu lịch sử hội thoại. **Chưa thử với nhà cung cấp AI thật**: phần gọi mạng chỉ được kiểm thử với máy chủ giả.

## Đợt 4 (một phần): sửa câu hỏi và nhập/xuất Excel – đã có, chưa thử với Supabase thật

- **Sửa câu hỏi** (nút bút chì ở ngân hàng câu hỏi): sửa nội dung, phương án, điểm, mức độ. Loại câu không đổi được. Câu đang dùng trong đề **đã xuất bản/đã đóng** bị database từ chối sửa (hàm `update_question`, migration `0008_question_edit.sql`).
- **Nhập hàng loạt** từ CSV (Excel: Save as → CSV UTF-8; nhận cả dấu `,` lẫn `;`): kiểm tra toàn bộ file trước, lưu trong một giao dịch (`import_questions`), tối đa 200 câu/lần; một dòng lỗi thì không câu nào được lưu và báo đúng số dòng. Có file mẫu đủ 6 dạng câu.
- **Xuất** ngân hàng ra CSV (có BOM để Excel đọc đúng tiếng Việt). Ô bắt đầu bằng `= + - @` được vô hiệu hóa để tránh chèn công thức Excel.
- Dùng CSV thay vì .xlsx vì chưa có thư viện .xlsx đã được kiểm chứng; Excel mở/lưu CSV bình thường. `src/modules/exams/bulk.test.ts` (7 kiểm tra) đạt.
- **Chạy thêm** `0008_question_edit.sql` sau 0007. Các migration mới 0009–0013 phải chạy theo thứ tự sau 0008.

## Bảo mật triển khai

Đã có: header `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`; ẩn `X-Powered-By`; **Content-Security-Policy có nonce, chặn thật** (`src/proxy.ts`, đã thử trên trình duyệt thật: không có vi phạm); RLS mọi bảng; kiểm tra quyền phía máy chủ; **2FA TOTP tùy chọn** (Cài đặt); `npm audit` = 0 lỗ hổng. **Chưa có:** giới hạn tần suất đăng nhập ở tầng ứng dụng (Supabase Auth có giới hạn riêng), quét virus/mã độc tệp tải lên, kiểm thử xâm nhập, mã khôi phục dự phòng cho 2FA. Chi tiết và giới hạn: `docs/SECURITY.md`.

## Canva Studio (dạng tạo tệp PowerPoint) và quản lý khóa học – đã có

- **Canva Studio** (`/canva`, giáo viên trở lên): nhập dàn ý (`#` tên bài, `##` tiêu đề slide, `-` ý chính), chọn một trong ba phong cách (EDUVERSE, Tối giản, Ban đêm) rồi tải tệp **.pptx** (bìa + mỗi `##` một slide, 16:9, chân trang và số trang). Tệp mở được bằng PowerPoint, Google Slides, hoặc nhập vào Canva. **Chưa kết nối API Canva** (cần đăng ký ứng dụng Canva Connect với OAuth); trang nói rõ điều này. Chưa có: hình ảnh, biểu đồ, công thức toán, nhiều mẫu giao diện, lịch sử bộ slide. Font Be Vietnam Pro chỉ hiển thị đúng nếu máy mở tệp đã cài font đó.
- **Khóa học**: giáo viên sửa tên và nội dung bài học, đổi thứ tự chương và bài (lên/xuống), xóa chương/bài (có ô xác nhận; xóa kéo theo tiến độ học liên quan). Quyền do RLS quyết định, có kiểm thử.
- **Trang chủ** lấy dữ liệu thật: tiến độ từng khóa học đã ghi danh, bài thi đang làm dở (còn hạn), bài tập sắp đến hạn trong 14 ngày chưa nộp. XP/streak hiển thị trong Learning Center sau migration 0010.

## Kiểm thử cơ sở dữ liệu (Postgres thật)

`supabase/tests/` chạy toàn bộ 14 migration trên Postgres nhúng (không cần Supabase) rồi kiểm tra RLS và logic: **89 kiểm tra, đều đạt**. Chạy: `cd supabase/tests && npm install && npm test` (không chạy được bằng quyền root). Xem `docs/TESTING.md`. Đây vẫn chưa phải thử nghiệm với Supabase thật (Auth, Storage, Realtime).

## Chưa hoàn thành / chưa kích hoạt

| Hạng mục | Lý do / trạng thái |
|---|---|
| Đăng nhập, đăng ký, đổi mật khẩu, hồ sơ, thông báo | **Chưa thử với Supabase thật.** Code đã viết và build đạt, nhưng môi trường phát triển không có project Supabase. Cần bạn cấu hình rồi kiểm tra thủ công. |
| Quản lý người dùng | Đã có (`/admin/users`). |
| Màn hình nhật ký, cài đặt hệ thống | Đã có `/admin/audit` và `/admin/settings`; cần kiểm thử quyền trên Supabase thật. |
| 2FA | Đã có (TOTP, tùy chọn) nhưng **chưa thử với Supabase thật**; chưa có mã khôi phục dự phòng. Apple Sign-in chưa tích hợp. |
| Ảnh đại diện | Chưa làm (Storage đã sẵn sàng từ migration 0002). |
| Nhập/xuất dữ liệu, ma trận đề, nhiều mã đề, công thức toán | Đợt 2, chưa làm (xem danh sách ở mục Khảo thí). |
| Kế hoạch bài giảng/phân tích tài liệu bằng AI | Đã có cho TXT/CSV; PDF/Office và chấm tự luận còn thiếu. |
| Kết nối Canva bằng OAuth | Chưa làm. Cần đăng ký ứng dụng Canva Connect. |
| Kiểm thử xâm nhập, triển khai production thật, tài liệu API | Chưa làm. Đã có: kiểm thử tải cơ bản (`npm run loadtest`), sao lưu/khôi phục (`scripts/`), tài liệu vận hành. |
| Content-Security-Policy | Đã chặn thật với nonce. `style-src` còn `'unsafe-inline'` (React dùng thuộc tính style). |
| Lịch học/thi, huy hiệu và mục tiêu trên Dashboard | Chưa làm; XP/streak cơ bản hiện có trong Learning Center. |

## Ghi chú kỹ thuật

- **Tắt Cache Components / partial prefetching** (bật mặc định trong scaffold): ứng dụng chủ yếu là trang theo từng người dùng,
  nên tính năng này không có lợi và buộc bọc Suspense khắp nơi.
- **Trang riêng tư luôn render động** (`connection()` trong `getSession`). Nếu không, build khi chưa có biến môi trường sẽ
  đóng băng trang thành bản chuyển hướng tĩnh.
- Font tự host qua `@fontsource/be-vietnam-pro` thay vì Google Fonts để build không phụ thuộc mạng ngoài.
- Không có API key hay mật khẩu nào trong mã nguồn. `SUPABASE_SERVICE_ROLE_KEY` (nếu dùng sau này) chỉ ở phía máy chủ.
- Không có tuyên bố chống gian lận hay chống sao chép tuyệt đối ở bất kỳ đâu trong sản phẩm.

## Cập nhật quản trị và Canva Studio

Bản cập nhật hiện bổ sung:
- `/admin/audit`: xem tối đa 100 sự kiện mới nhất; yêu cầu vai trò Admin.
- `/admin/settings`: cấu hình cho phép đăng ký, bật AI, cho phép AI trả phí và giới hạn tải lên; chỉ Super Admin được truy cập và lưu.
- Cập nhật cài đặt được ghi vào `audit_logs` (nếu chính sách RLS đã áp dụng).
- Canva Studio có xem trước nội dung slide trực tiếp trước khi xuất PowerPoint.

Các trang quản trị sử dụng bảng `system_settings` và `audit_logs` đã được tạo trong migration `0001_foundation.sql`. Nếu dự án Supabase chưa chạy migration nền tảng, cần chạy các migration theo thứ tự trong `supabase/migrations` trước khi sử dụng. Cài đặt giới hạn dung lượng là cấu hình hệ thống; từng endpoint tải tệp vẫn cần áp dụng kiểm tra kích thước thực tế.

Lưu ý: Canva OAuth/Connect, đồng bộ dự án thiết kế trực tiếp với Canva, sao lưu cơ sở dữ liệu tự động và biểu đồ giám sát chưa được tích hợp trong bản này. Không coi nút xuất `.pptx` là kết nối Canva chính thức.

## Cập nhật Canva Studio – bản tiếp theo

Canva Studio hiện hỗ trợ thêm:
- Lưu bản nháp dàn ý và phong cách slide vào `localStorage` của trình duyệt hiện tại; bản nháp không được tải lên máy chủ.
- Khôi phục bản nháp khi mở lại trang trên cùng trình duyệt/thiết bị.
- Nhập dàn ý từ tệp `.txt` hoặc `.md` (giới hạn 100 KB); nội dung vẫn được kiểm tra theo giới hạn của bộ phân tích dàn ý trước khi xuất.
- Nút lưu bản nháp, làm mới có xác nhận, thông báo thời điểm lưu và tải PowerPoint với tên tệp dựa trên tiêu đề bài.
- Gửi lựa chọn phong cách cùng dàn ý đến endpoint xuất PowerPoint.

**Kiểm thử bổ sung:** 3 kiểm tra độc lập cho bộ phân tích dàn ý đạt. Kiểm thử tích hợp tạo `.pptx`, TypeScript, ESLint và Next.js production build chưa chạy được trong môi trường đóng gói hiện tại vì thư mục `node_modules` chưa được cài; cần chạy `npm ci` rồi `npm test`, `npm run lint`, `npm run build` trước khi deploy.


## Bàn giao cho vòng hoàn thiện cuối

- `CLAUDE_HANDOFF.md`: bối cảnh kiến trúc, các thay đổi mới, thứ tự migration, rủi ro cần kiểm tra và danh sách việc Claude cần hoàn thiện.
- `RELEASE_CHECKLIST.md`: checklist trước migration, trước deploy, smoke test và rollback.
- Migration mới nhất: `0013_attachments_and_error_logs.sql` (chạy sau 0012).

**Kiểm tra trong môi trường đóng gói:** 10 tệp TS/TSX vừa sửa đã qua kiểm tra cú pháp TypeScript; 37/37 test không phụ thuộc `pptxgenjs` đạt. Bộ `npm test` đầy đủ hiện chưa chạy trọn vì dependencies chưa được cài trong môi trường này (npm ci timeout; test xuất slide không tìm thấy `pptxgenjs`). Chưa xác nhận `tsc`, lint, production build, SQL migration, Storage/RLS hoặc tích hợp thật. Hãy làm theo `CLAUDE_HANDOFF.md` trước khi deploy.

## Rà soát 2026-12-14 (vòng hoàn thiện này)

**Đã sửa**
- `0009_library_preview_sharing.sql` **sẽ lỗi khi chạy** ("generation expression is not immutable"): cột `search_vector` dùng `array_to_string()` (STABLE). Đã bọc bằng hàm IMMUTABLE `immutable_array_to_string`, thêm ràng buộc `extracted_text <= 200000` ký tự (tsvector tối đa 1 MB), và làm policy Storage chạy lại được. Migration này chưa từng được áp dụng nên sửa tại chỗ; nếu bạn đã chạy nó ở đâu đó thì báo lại để làm migration bù.
- Trích xuất TXT/CSV: giới hạn 200k ký tự, bỏ ký tự NUL (Postgres không lưu được), báo lỗi khi lập chỉ mục thất bại thay vì im lặng; phiên bản mới không phải TXT/CSV nay **xóa** văn bản cũ (trước đây tìm kiếm/AI dùng nội dung lỗi thời).
- Phân tích tài liệu bằng AI: tách nội dung tài liệu bằng dấu phân cách và dặn mô hình coi đó là dữ liệu, giảm (không loại bỏ) rủi ro prompt injection.
- CSP Report-Only + `Cross-Origin-Opener-Policy`; CI có `npm audit` (không chặn); Dependabot; biến `CSP_ENFORCE`.

**Kết quả kiểm tra thực tế**
- `npm test`: **42/42 đạt** (chạy với `pptxgenjs` có sẵn trong môi trường rà soát).
- `next.config.ts` nạp được và sinh header đúng.
- `docs/preview.html` chạy không lỗi JS ở cả 9 phân hệ, không tràn ngang trên điện thoại, có chế độ tối.

**Chưa kiểm chứng được (môi trường rà soát không có mạng, không có Postgres/Supabase)**
- `npm ci`, `eslint`, `next build`, kiểm tra kiểu đầy đủ: chưa chạy. `tsc` thiếu dependencies nên chỉ lọc được nhiễu, không phải xác nhận sạch.
- Migration 0009–0013 (sau khi sửa) chưa chạy trên Postgres. **Sau 0012 phải thử đăng ký một tài khoản mới ngay trên staging**: 0012 thay `handle_new_user`, nếu hàm lỗi thì không ai đăng ký được. RLS/Storage chưa thử với nhiều vai trò.
- README cũ nhắc `supabase/tests/` (64 kiểm tra DB) nhưng thư mục này **không có trong gói bàn giao**; cần lấy lại từ nguồn gốc.
- Chưa có: 2FA, giới hạn tần suất ứng dụng, sao lưu/khôi phục diễn tập, giám sát lỗi, môi trường staging tách biệt.

**Kết luận: CHƯA đủ điều kiện "READY FOR PRODUCTION"** theo định nghĩa trong `CLAUDE_HANDOFF.md` mục 6.

## Hoàn thiện đợt 2 (2026-12-14)

- **Ghi nhận rời trang khi thi:** mỗi lần rời chỉ tính một lần (trước đây `blur` + `visibilitychange` có thể đếm trùng). Vẫn chỉ là dấu vết để giáo viên tham khảo, không phải bằng chứng gian lận.
- **Lớp học:** `0012` giới hạn nhập sai mã lớp (10 lần/15 phút). Mã sai trả về `NULL` thay vì `raise` để lần sai được ghi lại (nếu `raise` thì bị rollback).
- **Cài đặt hệ thống nay có hiệu lực thật** (trước đây chỉ lưu giá trị):
  - `registration.open = false`: chặn tạo tài khoản mới ở database (`handle_new_user`) và báo rõ ở form. Khi đóng, mọi cách tạo tài khoản mới đều bị chặn cho tới khi mở lại.
  - `upload.max_mb`: áp dụng cho tải lên và tải phiên bản mới; chỉ hạ thấp được, trần cứng 25 MB (giới hạn bucket).
  - `ai.paid_services_allowed`: khi máy chủ có `AI_API_KEY`, AI chỉ chạy nếu bật mục này.
- **Học tập:** ghi chú sửa được; flashcard lọc theo chủ đề, tìm, xáo trộn, xóa đúng thẻ đang xem; lưu thất bại thì báo lỗi thay vì im lặng.
- **Đã quyết định bỏ qua (chủ dự án chưa cần):** lịch ôn flashcard (spaced repetition), email thông báo, 2FA. Huy hiệu và chứng nhận vẫn chưa làm.

## Hoàn thiện đợt 3: tệp đính kèm và giám sát lỗi (migration 0013)

**Tệp đính kèm cho bài nộp và góp ý**
- Bucket Storage riêng tư `attachments` (10 MB/tệp), bảng `submission_files` và `feedback_files`. Ghi/xóa chỉ qua hàm SQL (`add_*_file`, `remove_*_file`) có kiểm tra: đúng chủ sở hữu, đúng tiền tố đường dẫn, tệp đã tồn tại trong Storage, tối đa 5 tệp/bài nộp và 3 tệp/báo cáo.
- Bài nộp **đã chấm** không thêm/xóa tệp được (kể cả gọi thẳng API Storage, vì chính sách xóa chặn tệp thuộc bài đã chấm).
- Chỉ nhận PDF, Word, PowerPoint, Excel, CSV, TXT, ảnh JPG/PNG/WEBP; tổng 20 MB mỗi lần gửi (dưới giới hạn 26 MB của Server Actions). Tệp luôn tải xuống dạng đính kèm qua liên kết ký 60 giây tại `/attachments/{submission|feedback}/{id}`; không hiển thị nội tuyến.
- Học viên có thể nộp chỉ bằng tệp (không cần văn bản). Giáo viên thấy tệp ngay dưới từng bài nộp; quản trị viên thấy tệp ở trang Góp ý.
- Giới hạn: MIME do trình duyệt khai báo, chưa quét mã độc/nội dung. Xóa học viên hoặc bài nộp sẽ xóa dòng dữ liệu nhưng đối tượng trong Storage có thể còn lại (cần dọn định kỳ).

**Giám sát lỗi (tự xây, không phụ thuộc dịch vụ ngoài)**
- Lỗi máy chủ (`src/instrumentation.ts` → `onRequestError`), lỗi trang (`error.tsx`, `global-error.tsx`) và lỗi JS không bắt (`ErrorReporter`) được ghi vào bảng `error_logs` qua hàm `log_error()`; xem tại **Quản trị → Nhật ký lỗi** (`/admin/errors`).
- Gộp theo dấu vân tay (nguồn + trang + thông điệp), có bộ đếm; lỗi đã xử lý mà tái diễn sẽ tự mở lại. Email, token, mật khẩu trong nội dung được ẩn trước khi lưu.
- Chống lạm dụng (hàm này gọi được khi chưa đăng nhập): giới hạn độ dài, tối đa 2000 dòng, tối đa 30 lỗi MỚI mỗi phút.
- Mọi lỗi còn được in ra console nên xem được trong **Render Logs** kể cả khi database lỗi.
- Giới hạn: không có cảnh báo chủ động (email/Slack), không có source map nên stack trace là mã đã nén, không theo dõi hiệu năng. Nếu sau này cần, có thể thêm Sentry song song.

## Bản hoàn thiện 2026-12-14 (kế thừa bản `EDUVERSE-reviewed`)

- **Sửa lỗi:** 3 lỗi kiểu dữ liệu trong xuất PowerPoint (`valign: "mid"` không hợp lệ, `paraSpaceAfterPt` không tồn tại) khiến `tsc` không qua; 1 lỗi lint ở Canva Studio (setState đồng bộ trong effect); lỗ hổng `image-size` (qua `pptxgenjs`) nên `npm audit` về 0.
- **Kiểm thử DB:** bản trước chưa từng chạy migration 0009–0013. Nay chạy được cả 14 file; cập nhật 2 test cũ theo cơ chế chống dò mã lớp của 0012 và thêm 25 kiểm tra mới (89 tổng).
- **CSP có nonce** thay cho Report-Only; layout gốc render động để nonce luôn có. `CSP_ENFORCE` được thay bằng `CSP_REPORT_ONLY` (chỉ để gỡ lỗi).
- **Mới:** ôn flashcard theo lịch lặp lại ngắt quãng; phân tích độ khó/độ phân biệt từng câu của đề thi; 2FA TOTP tùy chọn; script sao lưu/khôi phục (đã thử trên Postgres 16); script đo tải; CI chạy thêm kiểm thử DB; tài liệu `docs/OPERATIONS.md`, `SECURITY.md`, `TESTING.md`; migration `0014_srs_and_item_analysis.sql`.
