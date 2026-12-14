#!/usr/bin/env bash
# Sao lưu database EDUVERSE (schema public: cấu trúc + dữ liệu) bằng pg_dump.
# Dùng:  DATABASE_URL='postgresql://...' ./scripts/backup.sh [thư_mục_đích]
#   BACKUP_INCLUDE_AUTH=true  → sao lưu thêm bảng người dùng của Supabase Auth (auth.users, auth.identities).
#                                Cần khi muốn khôi phục sang một project Supabase MỚI (hồ sơ tham chiếu tới auth.users).
# DATABASE_URL lấy ở Supabase: Project Settings → Database → Connection string (URI). KHÔNG commit giá trị này.
# Lưu ý: chỉ sao lưu DATABASE. Tệp trong Storage (bucket documents, attachments) KHÔNG nằm trong file này; xem docs/OPERATIONS.md.
set -euo pipefail
: "${DATABASE_URL:?Cần đặt biến DATABASE_URL}"
command -v pg_dump >/dev/null || { echo "Thiếu pg_dump (cài postgresql-client; phiên bản >= phiên bản máy chủ)." >&2; exit 1; }
DEST="${1:-backups}"
mkdir -p "$DEST"
umask 077
STAMP="$(date +%Y%m%d-%H%M%S)"
FILE="$DEST/eduverse-$STAMP.dump"
# -Fc: định dạng custom (nén, khôi phục chọn lọc được). Chỉ schema public: auth/storage do Supabase quản lý.
pg_dump "$DATABASE_URL" --format=custom --schema=public --no-owner --no-privileges --file="$FILE"
N=$(pg_restore --list "$FILE" | grep -c " TABLE DATA " || true)
[ "$N" -gt 0 ] || { echo "File sao lưu không chứa bảng dữ liệu nào — kiểm tra lại DATABASE_URL." >&2; exit 1; }
echo "Đã sao lưu: $FILE ($(du -h "$FILE" | cut -f1), $N bảng dữ liệu)"
if [ "${BACKUP_INCLUDE_AUTH:-false}" = "true" ]; then
  AUTHFILE="$DEST/eduverse-$STAMP.auth.dump"
  pg_dump "$DATABASE_URL" --format=custom --data-only --no-owner --no-privileges --table=auth.users --table=auth.identities --file="$AUTHFILE"
  echo "Đã sao lưu người dùng Auth: $AUTHFILE (chứa email và mật khẩu đã băm — bảo vệ như dữ liệu nhạy cảm nhất)"
fi
echo "Lưu ý: file chứa dữ liệu người dùng. Mã hóa/lưu ở nơi an toàn, không đưa lên GitHub."
