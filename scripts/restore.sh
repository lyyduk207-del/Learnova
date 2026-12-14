#!/usr/bin/env bash
# Khôi phục bản sao lưu database EDUVERSE.
# Dùng:  DATABASE_URL='postgresql://...' ./scripts/restore.sh file.dump [--clean] [--auth file.auth.dump]
#
# Hai tình huống:
#  1) Dữ liệu trong CHÍNH project đó bị hỏng/xóa nhầm (auth.users vẫn còn):  ./scripts/restore.sh file.dump --clean
#  2) Sang project Supabase MỚI, trống: cần người dùng Auth trước, vì hồ sơ tham chiếu auth.users:
#       ./scripts/restore.sh file.dump --auth file.auth.dump        (file.auth.dump tạo bằng BACKUP_INCLUDE_AUTH=true)
#     Cách này chưa thử trên Supabase thật; hãy thử trên project nháp trước.
#
# --clean XÓA và dựng lại mọi bảng EDUVERSE trong schema public của database đích. Luôn thử trên project nháp trước.
set -euo pipefail
: "${DATABASE_URL:?Cần đặt biến DATABASE_URL}"
FILE="${1:?Cần đường dẫn file .dump}"; shift || true
CLEAN=false; AUTHFILE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --clean) CLEAN=true ;;
    --auth) AUTHFILE="${2:?Thiếu đường dẫn file auth}"; shift ;;
    *) echo "Tham số lạ: $1" >&2; exit 1 ;;
  esac; shift
done
[ -f "$FILE" ] || { echo "Không thấy file: $FILE" >&2; exit 1; }
[ -z "$AUTHFILE" ] || [ -f "$AUTHFILE" ] || { echo "Không thấy file: $AUTHFILE" >&2; exit 1; }
command -v pg_restore >/dev/null && command -v psql >/dev/null || { echo "Thiếu psql/pg_restore." >&2; exit 1; }

HOST="$(echo "$DATABASE_URL" | sed -E 's#^[a-z]+://([^@/]*@)?([^/:?]+).*#\2#')"
if [ "$CLEAN" = "true" ]; then
  echo "CẢNH BÁO: --clean sẽ XÓA và dựng lại các bảng EDUVERSE trong schema public của: $HOST"
  read -r -p "Gõ đúng tên máy chủ đích để xác nhận: " CONFIRM
  [ "$CONFIRM" = "$HOST" ] || { echo "Không khớp, đã hủy." >&2; exit 1; }
fi

# Tiện ích mà schema cần (pg_dump --schema=public không mang theo lệnh tạo tiện ích).
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -c "create extension if not exists pgcrypto" -c "create extension if not exists pg_trgm"

if [ -n "$AUTHFILE" ]; then
  # Chỉ nạp khi bảng đích còn trống để không ghi đè người dùng thật.
  N=$(psql "$DATABASE_URL" -tA -c "select count(*) from auth.users")
  [ "$N" = "0" ] || { echo "auth.users đích đã có $N người dùng; không nạp --auth để tránh ghi đè." >&2; exit 1; }
  # Hàm handle_new_user (trigger trên auth.users) sẽ tự tạo hồ sơ; tắt trigger khi nạp để hồ sơ đến từ bản sao lưu.
  pg_restore --data-only --disable-triggers --no-owner --no-privileges --exit-on-error --dbname="$DATABASE_URL" "$AUTHFILE"
  echo "Đã nạp người dùng Auth."
fi

ARGS=(--no-owner --no-privileges --exit-on-error --schema=public)
[ "$CLEAN" = "true" ] && ARGS+=(--clean --if-exists)
pg_restore "${ARGS[@]}" --dbname="$DATABASE_URL" "$FILE"
echo "Khôi phục xong từ $FILE"

# Kiểm tra sau khôi phục: có bảng, có RLS, có trigger. Thiếu là khôi phục chưa trọn vẹn.
psql "$DATABASE_URL" -tA -v ON_ERROR_STOP=1 <<'SQL'
select 'bảng public: ' || count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE';
select 'bảng chưa bật RLS: ' || count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind='r' and not c.relrowsecurity;
select 'trigger: ' || count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and not t.tgisinternal;
select 'policy: ' || count(*) from pg_policies where schemaname='public';
SQL
