#!/bin/bash
# Cài nhanh HTSLive cho khách dùng Mac — bản Partner (28-10-2026).
#
# Làm đúng ba việc như công cụ Windows "HTSLive-CaiNhanh-Partner.exe":
#   1. Partner đăng nhập → máy chủ cấp một VÉ cài (7 ngày, dùng một lần).
#   2. Ghi vé vào ~/Library/Application Support/HuuTichSop Live/data/partner-cai.json
#      — app đọc file này, khách đăng nhập / đăng ký xong là tài khoản khách tự
#      thuộc về partner (server/partner-cai.js).
#   3. Cài / cập nhật app bằng lệnh cài Mac chính thức (cai-mac.sh).
#
# Partner chép lệnh ở Trung tâm Partner (nút "Chép lệnh cài cho Mac") và dán
# vào Terminal trên máy khách. Lệnh chạy qua pipe nên mọi câu hỏi đọc từ /dev/tty.
set -e
MAY_CHU="https://huutichsop.com"
DATA="$HOME/Library/Application Support/HuuTichSop Live/data"

echo ""
echo "== HTSLive — cài nhanh cho khách (Partner) — Mac =="
echo ""

printf "Số điện thoại hoặc email Partner: "
read -r TK < /dev/tty
printf "Mật khẩu Partner (gõ không hiện chữ): "
stty -echo < /dev/tty
read -r MK < /dev/tty
stty echo < /dev/tty
echo ""
TEN_MAY=$(scutil --get ComputerName 2>/dev/null || hostname)

# JSON hoá bằng JavaScript có sẵn của macOS (osascript) — khỏi lo dấu ", \ trong mật khẩu.
THAN=$(TK="$TK" MK="$MK" TEN_MAY="$TEN_MAY" osascript -l JavaScript -e 'ObjC.import("stdlib"); JSON.stringify({ username: $.getenv("TK"), password: $.getenv("MK"), tenMay: $.getenv("TEN_MAY") })')
KQ=$(curl -sS -m 30 -X POST "$MAY_CHU/api/app/partner/cai-nhanh" -H "Content-Type: application/json" --data "$THAN" || true)
unset MK THAN

DOC='ObjC.import("stdlib"); var j = {}; try { j = JSON.parse($.getenv("KQ")); } catch (e) {}'
VE=$(KQ="$KQ" osascript -l JavaScript -e "$DOC; j.ve || \"\"")
if [ -z "$VE" ]; then
  LOI=$(KQ="$KQ" osascript -l JavaScript -e "$DOC; j.error || \"Không kết nối được máy chủ — kiểm tra mạng rồi thử lại.\"")
  echo "Không lấy được vé cài: $LOI"
  exit 1
fi
TEN_P=$(KQ="$KQ" osascript -l JavaScript -e "$DOC; j.tenPartner || \"\"")
MA_P=$(KQ="$KQ" osascript -l JavaScript -e "$DOC; j.maPartner || \"\"")
echo "Đã nhận vé cài của Partner $TEN_P ($MA_P)."

mkdir -p "$DATA"
VE="$VE" TEN_P="$TEN_P" MA_P="$MA_P" osascript -l JavaScript -e 'ObjC.import("stdlib"); JSON.stringify({ ve: $.getenv("VE"), tenPartner: $.getenv("TEN_P"), maPartner: $.getenv("MA_P"), luc: Date.now() })' > "$DATA/partner-cai.json"
echo "Đã ghi vé vào máy khách."
echo ""

# Cài / cập nhật app (tự chờ nếu app đang live, tự mở app khi xong).
curl -fsSL "$MAY_CHU/tai-ve/cai-mac.sh" | bash

echo ""
echo "Xong! Khách đăng nhập hoặc đăng ký tài khoản trong HTSLive là tài khoản tự thuộc về Partner $TEN_P."
echo ""
