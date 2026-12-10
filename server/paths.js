// Nơi đặt dữ liệu ghi được: database, profile Chrome, video tải lên, file .env.
//
// Chạy bằng `node server/index.js` thì mọi thứ nằm trong gốc dự án đúng như
// trước. Chạy trong bản Electron đã đóng gói thì gốc dự án nằm bên trong
// app.asar — một kho lưu trữ chỉ đọc được — nên `electron/main.js` đặt biến
// GUMBALLZ_LIVE_USER_DATA trỏ vào thư mục hồ sơ người dùng trước khi require bất cứ
// module nào của server.
//
// Cố tình đọc qua biến môi trường thay vì gọi require("electron") ở đây: server
// phải chạy được nguyên vẹn bằng Node trần (README hướng dẫn `npm start` trên
// macOS/Linux để phát triển), mà require("electron") ngoài Electron sẽ ném lỗi.
const path = require("path");
const fs = require("fs");

// Gốc mã nguồn — chỉ đọc khi đã đóng gói. Dùng cho public/, không dùng cho
// bất cứ thứ gì cần ghi.
const PROJECT_ROOT = path.join(__dirname, "..");

const USER_ROOT = process.env.GUMBALLZ_LIVE_USER_DATA || PROJECT_ROOT;

const DATA_DIR = path.join(USER_ROOT, "data");
const UPLOADS_DIR = path.join(USER_ROOT, "uploads");
const ENV_PATH = path.join(USER_ROOT, ".env");

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

module.exports = {
  PROJECT_ROOT,
  USER_ROOT,
  DATA_DIR,
  UPLOADS_DIR,
  ENV_PATH,
  ensureDir,
};
