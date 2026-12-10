// Cấu hình tập trung, đọc từ file .env ở gốc dự án (Node tự đọc, không cần
// thư viện ngoài).
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const { ENV_PATH, DATA_DIR, ensureDir } = require("./paths");

if (fs.existsSync(ENV_PATH)) process.loadEnvFile(ENV_PATH);

const PORT = Number(process.env.PORT || 4000);
const HOST = process.env.HOST || "0.0.0.0";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const TRUST_PROXY = process.env.TRUST_PROXY === "1";
// Bật khi chạy sau nginx/Caddy có HTTPS, để cookie phiên gắn cờ Secure.
const SECURE_COOKIE = process.env.SECURE_COOKIE === "1";

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1"]);
const isLoopbackOnly = LOOPBACK.has(HOST);

// Máy chỉ nghe trên loopback thì ngoài máy không với tới được, nên chạy không
// mật khẩu vẫn an toàn và tiện cho lúc phát triển. Còn khi đã mở ra ngoài (VPS,
// hoặc LAN để dùng Stream Deck trên điện thoại) mà không đặt mật khẩu thì trang
// quản trị, nút upload và nút bắn video lên livestream đều mở toang — nên dừng
// ngay thay vì chạy rồi mới biết.
if (!ADMIN_PASSWORD && !isLoopbackOnly) {
  throw new Error(
    `Chưa đặt ADMIN_PASSWORD nhưng server đang mở ra ngoài (HOST=${HOST}).\n` +
      `  → Tạo file .env ở gốc dự án với dòng:  ADMIN_PASSWORD=mat-khau-cua-ban\n` +
      `  → Hoặc chỉ chạy nội bộ máy này:        HOST=127.0.0.1`
  );
}

// Khoá ký cookie phiên. Giữ nguyên qua các lần khởi động lại để không bị đăng
// xuất mỗi lần restart; nếu không khai báo thì tự sinh và lưu vào data/.
function resolveSessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const secretPath = path.join(ensureDir(DATA_DIR), "session-secret");
  if (fs.existsSync(secretPath)) return fs.readFileSync(secretPath, "utf8").trim();
  const generated = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(secretPath, generated, { mode: 0o600 });
  return generated;
}

module.exports = {
  PORT,
  HOST,
  ADMIN_PASSWORD,
  TRUST_PROXY,
  SECURE_COOKIE,
  isLoopbackOnly,
  authEnabled: Boolean(ADMIN_PASSWORD),
  SESSION_SECRET: resolveSessionSecret(),
};
