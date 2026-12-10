// Xác thực bằng một mật khẩu duy nhất cho người vận hành, phiên lưu trong
// cookie có chữ ký HMAC. Dùng crypto có sẵn của Node thay vì express-session
// để không phải thêm dependency và không cần kho lưu phiên.
const crypto = require("crypto");
const express = require("express");
const path = require("path");
const config = require("./config");

const COOKIE_NAME = "gumballz_live_session";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 ngày

function sign(value) {
  return crypto
    .createHmac("sha256", config.SESSION_SECRET)
    .update(value)
    .digest("base64url");
}

function createToken() {
  const expiresAt = String(Date.now() + MAX_AGE_MS);
  return `${expiresAt}.${sign(expiresAt)}`;
}

function isValidToken(token) {
  if (typeof token !== "string") return false;
  const [expiresAt, signature] = token.split(".");
  if (!expiresAt || !signature) return false;

  const expected = sign(expiresAt);
  // So sánh theo thời gian hằng định để chữ ký không bị dò từng byte.
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  return Number(expiresAt) > Date.now();
}

function parseCookies(header) {
  const jar = {};
  if (!header) return jar;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    jar[part.slice(0, eq).trim()] = decodeURIComponent(part.slice(eq + 1).trim());
  }
  return jar;
}

function isLoggedIn(req) {
  if (!config.authEnabled) return true;
  return isValidToken(parseCookies(req.headers.cookie)[COOKIE_NAME]);
}

// Chặn dò mật khẩu bằng vét cạn: đếm số lần sai theo IP, khoá tạm khi vượt
// ngưỡng. Lưu trong bộ nhớ là đủ — app chỉ chạy một tiến trình.
const attempts = new Map();
const MAX_ATTEMPTS = 8;
const LOCKOUT_MS = 10 * 60 * 1000;

function attemptKey(req) {
  return req.ip || req.socket.remoteAddress || "unknown";
}

function isLockedOut(req) {
  const record = attempts.get(attemptKey(req));
  if (!record) return false;
  if (Date.now() > record.until) {
    attempts.delete(attemptKey(req));
    return false;
  }
  return record.count >= MAX_ATTEMPTS;
}

function recordFailure(req) {
  const key = attemptKey(req);
  const record = attempts.get(key) ?? { count: 0, until: 0 };
  record.count += 1;
  record.until = Date.now() + LOCKOUT_MS;
  attempts.set(key, record);
}

function passwordMatches(input) {
  if (typeof input !== "string") return false;
  // Băm hai bên trước khi so sánh để timingSafeEqual luôn nhận hai buffer dài
  // bằng nhau, kể cả khi độ dài mật khẩu nhập vào khác.
  const a = crypto.createHash("sha256").update(input).digest();
  const b = crypto.createHash("sha256").update(config.ADMIN_PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

// Chặn trang quản trị. Yêu cầu từ trình duyệt thì chuyển sang trang đăng nhập,
// còn gọi API thì trả 401 để phía client biết đường xử lý.
function requireAuth(req, res, next) {
  if (isLoggedIn(req)) return next();
  // Không dựa vào header Accept: fetch() mặc định gửi "*/*", vốn khớp "html",
  // nên client gọi API sẽ nhận nguyên trang đăng nhập kèm mã 200 và hỏng một
  // cách im lặng. Đường dẫn thì luôn xác định.
  if (req.originalUrl.startsWith("/api/")) {
    return res.status(401).json({ error: "Chưa đăng nhập" });
  }
  const target = encodeURIComponent(req.originalUrl);
  res.redirect(`/login?next=${target}`);
}

function createAuthRouter() {
  const router = express.Router();
  const loginDir = path.join(__dirname, "..", "public", "login");

  router.get("/login", (req, res) => {
    if (isLoggedIn(req)) return res.redirect("/admin/");
    res.sendFile(path.join(loginDir, "index.html"));
  });

  router.post("/login", (req, res) => {
    if (isLockedOut(req)) {
      return res
        .status(429)
        .json({ error: "Sai quá nhiều lần. Vui lòng thử lại sau 10 phút." });
    }
    if (!passwordMatches(req.body?.password)) {
      recordFailure(req);
      return res.status(401).json({ error: "Mật khẩu không đúng" });
    }
    attempts.delete(attemptKey(req));
    res.cookie(COOKIE_NAME, createToken(), {
      httpOnly: true,
      sameSite: "lax",
      secure: config.SECURE_COOKIE,
      maxAge: MAX_AGE_MS,
    });
    res.json({ ok: true });
  });

  router.post("/logout", (req, res) => {
    res.clearCookie(COOKIE_NAME);
    res.json({ ok: true });
  });

  return router;
}

module.exports = { requireAuth, createAuthRouter, isLoggedIn };
