# Bảo mật: đã có, chưa có, giới hạn

## Đã có
- **Phân quyền:** vai trò guest < student < teacher < admin < super_admin. Vai trò lấy từ bảng `profiles` ở phía máy chủ; người dùng không tự nâng quyền được (trigger + RLS; đã có test). Mọi thay đổi vai trò và cài đặt hệ thống được ghi vào `audit_logs`.
- **RLS ở mọi bảng** (76 policy), hàm `SECURITY DEFINER` đặt `search_path`, quyền ghi trực tiếp bị thu hồi ở các bảng nhạy cảm (đáp án thi, điểm, XP, bài nộp). Học viên không đọc được đáp án đúng khi đang thi.
- **Tệp:** bucket riêng tư, signed URL 60 giây, kiểm tra loại/kích thước/tên tệp, thư mục theo `auth.uid()`; tệp bài nộp bị khóa sau khi chấm.
- **CSP có nonce theo từng request** (chặn thật), HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`.
- **Chống dò mã lớp:** 10 lần nhập sai → khóa 15 phút (ở database). Giới hạn tần suất cho báo cáo góp ý, AI và nhật ký lỗi.
- **AI chỉ đề xuất**, không tự ghi dữ liệu; mặc định tắt; cần cả cấu hình máy chủ và công tắc Super Admin; nội dung hội thoại không được lưu.
- **2FA TOTP tùy chọn** (Cài đặt → Xác thực hai lớp), qua Supabase Auth MFA.
- Phụ thuộc: `npm audit` = 0 (đã ghim `pptxgenjs` 4.0.0 và override `image-size` ≥ 2.0.3).

## Giới hạn đã biết (đọc trước khi dùng thật)
1. **2FA là kiểm tra ở tầng ứng dụng** (trang và các route tải tệp). Nó không có trong chính sách RLS: ai có mật khẩu và gọi trực tiếp API Supabase bằng phiên aal1 vẫn đọc được dữ liệu mà RLS cho phép. Muốn chặn tuyệt đối cần thêm điều kiện `aal2` vào các policy nhạy cảm. Chưa thử với Supabase thật; chưa có mã khôi phục dự phòng.
2. **Tệp mồ côi:** người dùng có thể tải lên Storage (đúng thư mục của mình) mà không đăng ký vào bài nộp/góp ý; chiếm dung lượng tới khi dọn. Cần job dọn định kỳ.
3. **Không quét virus/mã độc** trong tệp tải lên. Tệp được phục vụ qua signed URL, không thực thi trên máy chủ.
4. **`style-src 'unsafe-inline'`** (React dùng thuộc tính style); script thì không có `unsafe-inline`.
5. **Giám sát khi thi** (số lần rời trang) chỉ tham khảo, không phải chống gian lận tuyệt đối.
6. **Chưa kiểm thử xâm nhập** và chưa kiểm toán độc lập. Chưa thử trên Supabase thật.
7. **Rò rỉ qua nhà cung cấp AI:** nội dung người dùng nhập sẽ gửi tới nhà cung cấp AI bạn cấu hình.
8. Khóa dịch vụ (`service_role`) không được dùng và không được đặt trong mã; chỉ dùng khóa `anon` công khai.
