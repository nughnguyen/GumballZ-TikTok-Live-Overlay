// Nhớ hộ thông tin đăng nhập đám mây, để lần sau bị đăng xuất thì app tự vào lại.
//
// "Bị đăng xuất" ở đây gần như luôn là chuyện xảy ra VỚI người dùng chứ không
// phải do họ: token thiết bị bị máy chủ từ chối, hoặc quá bảy ngày không nối
// được mạng (xem license.js). Lúc đó app khoá lại ngay trước giờ lên sóng, và
// bắt người ta nhớ ra mật khẩu đã gõ một lần từ nhiều tháng trước là cách chắc
// chắn nhất để làm hỏng một buổi live.
//
// Mật khẩu được cất bằng safeStorage của Electron — trên Windows là DPAPI, khoá
// gắn với tài khoản Windows đang đăng nhập, nên chép file database sang máy
// khác thì không giải ra được. Chỉ khi chạy server trần bằng node (lúc phát
// triển) mới rơi xuống lớp AES bên dưới.
const crypto = require("crypto");
const config = require("./config");
const { settings } = require("./models");

const KEY_USER = "cloud_remember_user";
const KEY_SECRET = "cloud_remember_secret";

function safeStorage() {
  try {
    // Server chạy ngay trong tiến trình chính của Electron (electron/main.js
    // require thẳng file này), nên module electron có thật ở đây. Chạy bằng
    // node trần thì require trả về một đường dẫn, `.safeStorage` là undefined,
    // và ta rơi xuống nhánh AES.
    const ss = require("electron")?.safeStorage;
    if (ss && typeof ss.isEncryptionAvailable === "function" && ss.isEncryptionAvailable()) {
      return ss;
    }
  } catch {
    /* không chạy trong Electron */
  }
  return null;
}

// Lớp dự phòng khi không có safeStorage. Khoá lấy từ session-secret nằm ngay
// trong thư mục dữ liệu, nên đây là che mắt chứ không phải bảo vệ: ai đọc được
// thư mục đó thì đọc được cả hai. Nói thẳng ra để đừng ai nhầm nó với DPAPI.
function khoaDuPhong() {
  return crypto.createHash("sha256").update("ghi-nho-dang-nhap|" + config.SESSION_SECRET).digest();
}

function maHoa(chu) {
  const ss = safeStorage();
  if (ss) return "dpapi:" + ss.encryptString(chu).toString("base64");

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", khoaDuPhong(), iv);
  const than = Buffer.concat([cipher.update(chu, "utf8"), cipher.final()]);
  return "aes:" + Buffer.concat([iv, cipher.getAuthTag(), than]).toString("base64");
}

function giaiMa(cat) {
  if (typeof cat !== "string") return null;
  const dau = cat.indexOf(":");
  if (dau < 0) return null;
  const loai = cat.slice(0, dau);
  const buf = Buffer.from(cat.slice(dau + 1), "base64");
  try {
    if (loai === "dpapi") {
      const ss = safeStorage();
      return ss ? ss.decryptString(buf) : null;
    }
    if (loai === "aes") {
      const decipher = crypto.createDecipheriv("aes-256-gcm", khoaDuPhong(), buf.subarray(0, 12));
      decipher.setAuthTag(buf.subarray(12, 28));
      return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString("utf8");
    }
  } catch {
    // Đổi máy, cài lại Windows, hay mất session-secret đều rơi vào đây. Không
    // giải ra được thì coi như chưa từng nhớ gì — và dọn luôn cái xác đó đi.
    quenMatKhau();
  }
  return null;
}

// Tên đăng nhập giữ lại kể cả khi đã quên mật khẩu: điền sẵn số điện thoại là
// thứ có ích mà chẳng lộ gì, và nó cũng là thứ người ta hay gõ nhầm nhất.
function luu(username, password) {
  settings.set(KEY_USER, String(username || "").trim() || null);
  settings.set(KEY_SECRET, password ? maHoa(String(password)) : null);
}

function quenMatKhau() {
  settings.set(KEY_SECRET, null);
}

function quenHet() {
  settings.set(KEY_USER, null);
  settings.set(KEY_SECRET, null);
}

// Cái mà giao diện được phép biết: có tên nào, và có mật khẩu hay không.
function trangThai() {
  return {
    username: settings.get(KEY_USER) || null,
    coMatKhau: Boolean(settings.get(KEY_SECRET)),
  };
}

// Chỉ routes/cloud.js gọi, và chỉ để đưa thẳng sang cloud.login(). Không có
// đường nào đưa chuỗi này ra khỏi tiến trình.
function matKhau() {
  const cat = settings.get(KEY_SECRET);
  return cat ? giaiMa(cat) : null;
}

module.exports = { luu, quenMatKhau, quenHet, trangThai, matKhau };
