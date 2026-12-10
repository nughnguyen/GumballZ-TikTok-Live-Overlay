// Tài khoản HTS (chung với HTSLive) + ví KC + AI gọi qua máy chủ huutichsop.com.
//
// Studio không giữ khoá AI nào: mỗi lần phân tích / chỉnh bộ / vẽ ảnh là một "việc" gửi lên
// {GOC}/api/app/fx-studio/viec, máy chủ giữ KC → gọi AI → chốt KC, Studio hỏi vòng tới khi xong.
// Token đăng nhập lưu trong cai-dat (userData) — KHÔNG ghi ra log, không trả về giao diện.
// Studio không gọi auth/hoat-dong (không tính là một máy HTSLive đang chạy).
//
// Chế độ tại máy (chỉ cho chủ / dev): HTSFX_AI_TAI_MAY=1 + khoá trong .env → gọi AI thẳng như trước.
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const caiDat = require("./cai-dat");
const { MAU } = require("../public/shared/mau-filter");

const GOC = String(process.env.HTSFX_CLOUD || "https://huutichsop.com").replace(/\/+$/, "");
const TAI_MAY = process.env.HTSFX_AI_TAI_MAY === "1";
const AM_CO_SAN = ["bop", "vut", "ting", "boing", "re", "bum", "kieng", "chao"];
const KHOA_TOKEN = "tai_khoan_token";
const KHOA_TEN = "tai_khoan";
const KHOA_GIA = "tai_khoan_bang_gia"; // bảng giá lần đọc gần nhất — để nhãn giá có ngay lúc mở app

function loi(thongBao, status = 400, them = {}) {
  return Object.assign(new Error(thongBao), { status, them });
}
const canDangNhap = () => loi("can-dang-nhap", 401, { thongBao: "Đăng nhập tài khoản HTS để dùng AI." });

// ---------------- mã máy (cùng cách tính với HTSLive: server/may.js) ----------------
let maMayNho = null;
function maMay() {
  if (maMayNho) return maMayNho;
  let goc = String(process.env.HTS_MA_MAY || "").trim();
  if (!goc) {
    try {
      if (process.platform === "darwin") {
        const ra = execFileSync("ioreg", ["-rd1", "-c", "IOPlatformExpertDevice"], { encoding: "utf8", timeout: 5000 });
        goc = (/"IOPlatformUUID"\s*=\s*"([^"]+)"/.exec(ra)?.[1] || "").toLowerCase();
      } else if (process.platform === "win32") {
        const ra = execFileSync("reg", ["query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid"], { encoding: "utf8", timeout: 5000, windowsHide: true });
        goc = (/MachineGuid\s+REG_SZ\s+(\S+)/i.exec(ra)?.[1] || "").toLowerCase();
      }
    } catch {}
  }
  if (!goc) {
    goc = caiDat.get("ma_may_du_phong", "");
    if (!goc) {
      goc = crypto.randomUUID();
      caiDat.set("ma_may_du_phong", goc);
    }
  }
  maMayNho = crypto.createHash("sha256").update("htslive-may:" + goc).digest("hex");
  return maMayNho;
}

// ---------------- gọi máy chủ ----------------
const token = () => caiDat.get(KHOA_TOKEN, "") || "";
const daDangNhap = () => !!token();

async function goi(duong, { method = "GET", body, canToken = true, hanMs = 20000 } = {}) {
  const tk = token();
  if (canToken && !tk) throw canDangNhap();
  let r;
  try {
    r = await fetch(GOC + duong, {
      method,
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(canToken ? { Authorization: "Bearer " + tk } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(hanMs),
    });
  } catch {
    throw loi("Không kết nối được máy chủ HTS — kiểm tra mạng rồi thử lại.", 502, { mang: true });
  }
  const d = await r.json().catch(() => ({}));
  if (r.ok) return d;
  if (r.status === 401 && canToken) {
    // token hết dùng được (đăng xuất nơi khác, bị thu hồi…) → quên, mời đăng nhập lại
    caiDat.set(KHOA_TOKEN, "");
    throw canDangNhap();
  }
  nemLoiMayChu(r.status, d && typeof d === "object" ? d : {});
}

// Đổi câu trả lời lỗi của máy chủ (JSON { error, ma, … }) thành lỗi ném ra theo khuôn của app.
// Dùng chung cho goi() và docJsonLoi() (đường gọi thô của Video User).
function nemLoiMayChu(status, d = {}) {
  // 402 "chua-mua" (cửa hàng FX: chưa mua bộ này) KHÔNG phải thiếu KC — để rơi xuống lỗi thường, giữ mã.
  if ((status === 402 && d.ma !== "chua-mua") || d.ma === "thieu-kc") throw loi("thieu-kc", 402, { can: d.can ?? null, co: d.co ?? null, thongBao: d.error || "Ví không đủ KC." });
  throw loi(d.error || d.loi || "Máy chủ HTS báo lỗi " + status, status >= 400 && status < 600 ? status : 502, { ma: d.ma, gia: d.gia ?? d.giaKc, problem: d.problem });
}

// Đọc thân lỗi JSON của một Response thô (từ goiTho) rồi ném đúng như nhánh cuối của goi().
async function docJsonLoi(r) {
  const d = await r.json().catch(() => ({}));
  nemLoiMayChu(r.status, d && typeof d === "object" ? d : {});
}

// Gọi máy chủ mà KHÔNG tự đọc JSON: trả Response thô (luồng tệp, tải lên multipart, chuyển luồng xuất video).
//  · Tự gắn Authorization; thiếu token / máy chủ trả 401 → quên token, ném can-dang-nhap.
//  · redirect:"manual": không mang Authorization theo chuyển hướng sang host khác (3xx trả nguyên cho bên gọi).
//  · hanMs chỉ áp tới lúc NHẬN HEADER (AbortSignal.timeout sẽ cắt cả thân → luồng video dài / tải lên lớn bị
//    đứt giữa chừng). `signal` (tuỳ chọn): bên gọi huỷ khi giao diện ngắt kết nối — huỷ được cả lúc đang đọc thân.
//  · Không quy 402 / lỗi khác — bên gọi kiểm r.ok rồi dùng docJsonLoi(r).
async function goiTho(duong, { method = "GET", headers = {}, body, duplex, hanMs = 20000, signal } = {}) {
  const tk = token();
  if (!tk) throw canDangNhap();
  const ac = new AbortController();
  let hetGio = false;
  const hen = setTimeout(() => {
    hetGio = true;
    ac.abort();
  }, hanMs);
  if (signal) {
    if (signal.aborted) ac.abort();
    else signal.addEventListener("abort", () => ac.abort(), { once: true });
  }
  const dau = {};
  for (const [k, v] of Object.entries(headers || {})) if (v !== undefined && v !== null && k.toLowerCase() !== "authorization") dau[k] = String(v);
  dau.Authorization = "Bearer " + tk;
  let r;
  try {
    r = await fetch(GOC + duong, { method, headers: dau, body, ...(duplex ? { duplex } : {}), redirect: "manual", signal: ac.signal });
  } catch {
    if (signal?.aborted) throw loi("Đã huỷ yêu cầu.", 499);
    if (hetGio) throw loi("Máy chủ HTS không trả lời kịp — kiểm tra mạng rồi thử lại.", 504, { mang: true });
    throw loi("Không kết nối được máy chủ HTS — kiểm tra mạng rồi thử lại.", 502, { mang: true });
  } finally {
    clearTimeout(hen);
  }
  if (r.status === 401) {
    r.body?.cancel().catch(() => {});
    caiDat.set(KHOA_TOKEN, "");
    throw canDangNhap();
  }
  return r;
}

// Tên đăng nhập của tài khoản đang lưu ("" nếu chưa đăng nhập) — Video User dùng để biết cache tệp là của ai.
const tenDangNhap = () => (daDangNhap() ? String(caiDat.get(KHOA_TEN, null)?.username || "") : "");

// ---------------- tài khoản ----------------
async function dangNhap(username, password) {
  username = String(username || "").trim();
  password = String(password || "");
  if (!username || !password) throw loi("Nhập số điện thoại và mật khẩu.");
  const d = await goi("/api/app/auth/device/login", {
    method: "POST",
    canToken: false,
    body: { username, password, deviceName: os.hostname(), maMay: maMay(), ungDung: "studio" },
  });
  if (!d.token) throw loi("Máy chủ không trả phiên đăng nhập — thử lại sau.", 502);
  caiDat.set(KHOA_TOKEN, d.token);
  caiDat.set(KHOA_TEN, { username: d.account?.username || username, displayName: d.account?.displayName || "" });
  return trangThai();
}

// ---------------- đăng nhập bằng HTSLive trên cùng máy (25-11-2026) ----------------
// Khách (nhất là khách partner) hay không biết mật khẩu, nhưng HTSLive trên máy đã đăng nhập sẵn.
// HTSLive giữ token trong CSDL SQLite của nó: <userData "HuuTichSop Live">/data/app.db, bảng settings,
// khoá cloud_token (xem server/cloud.js + electron/main.js bên HTSLive — userData GHIM tên đó).
// Studio đọc CHỈ ĐỌC token đó rồi đổi lấy token Studio riêng ở {GOC}/api/app/auth/studio-tu-htslive —
// token HTSLive không bao giờ được lưu sang Studio, không trả ra giao diện, không ghi log.
function duongCsdlHtslive() {
  const rieng = String(process.env.HTS_HTSLIVE_DATA || "").trim(); // dev: thư mục USER_ROOT của HTSLive
  if (rieng) return path.join(rieng, "data", "app.db");
  let appData;
  if (process.platform === "win32") appData = process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
  else if (process.platform === "darwin") appData = path.join(os.homedir(), "Library", "Application Support");
  else appData = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
  return path.join(appData, "HuuTichSop Live", "data", "app.db");
}

// { token, username } của HTSLive trên máy này, hoặc null (chưa cài / chưa đăng nhập / đọc không được).
function docPhienHtslive() {
  const tep = duongCsdlHtslive();
  if (!fs.existsSync(tep)) return null;
  let db;
  try {
    const { DatabaseSync } = require("node:sqlite");
    db = new DatabaseSync(tep, { readOnly: true });
    const lay = (k) => db.prepare("SELECT value FROM settings WHERE key = ?").get(k)?.value || "";
    const token = String(lay("cloud_token") || "").trim();
    if (!token) return null;
    return { token, username: String(lay("cloud_username") || "") };
  } catch {
    return null; // CSDL đang khoá / hỏng / Electron cũ không có node:sqlite
  } finally {
    try {
      db?.close();
    } catch {}
  }
}

// ---------------- tài khoản TikTok trên máy (ảnh đại diện) — 26-11-2026 ----------------
// HTSLive ghi chủ phòng TikTok lần kết nối live gần nhất vào settings "chu_phong" = {id, ten, avatar, luc}
// (vao-phong.js datChuPhong). Studio đọc CHỈ ĐỌC để hiện ảnh + tên TikTok trên nút tài khoản.
// Link avatar của TikTok là link CDN có hạn → tải về lưu một bản trên máy (THU_MUC/anh-tiktok.*), hết hạn vẫn hiện.
const CDN_TIKTOK = /(^|\.)(tiktokcdn(-[a-z]+)?\.com|ibyteimg\.com|byteimg\.com)$/i;
function tiktokTrenMay() {
  const tep = duongCsdlHtslive();
  if (!fs.existsSync(tep)) return null;
  let db;
  try {
    const { DatabaseSync } = require("node:sqlite");
    db = new DatabaseSync(tep, { readOnly: true });
    const v = JSON.parse(db.prepare("SELECT value FROM settings WHERE key = 'chu_phong'").get()?.value || "null");
    if (!v || typeof v !== "object") return null;
    const id = String(v.id || "").replace(/^@/, "").slice(0, 40);
    if (!id) return null;
    return { id, ten: String(v.ten || "").slice(0, 60), avatar: typeof v.avatar === "string" ? v.avatar : "", luc: v.luc || null };
  } catch {
    return null;
  } finally {
    try {
      db?.close();
    } catch {}
  }
}
const TEP_ANH = () => path.join(caiDat.THU_MUC, "anh-tiktok.bin");
const TEP_ANH_META = () => path.join(caiDat.THU_MUC, "anh-tiktok.json");
// Cho giao diện: {id, ten, anh: "<khoá đổi khi ảnh đổi>"} hoặc null. Không đụng mạng.
function tiktokChoGiaoDien() {
  const t = tiktokTrenMay();
  if (!t) return null;
  return { id: t.id, ten: t.ten, anh: t.avatar || fs.existsSync(TEP_ANH()) ? crypto.createHash("sha1").update(t.id + "|" + (t.avatar || "")).digest("hex").slice(0, 10) : null };
}
// Ảnh đại diện: bản đã lưu nếu cùng người + cùng link; không thì tải lại (chỉ từ CDN TikTok, ≤ 3 MB).
async function anhTikTok() {
  const t = tiktokTrenMay();
  if (!t) return null;
  let meta = null;
  try {
    meta = JSON.parse(fs.readFileSync(TEP_ANH_META(), "utf8"));
  } catch {}
  const coBan = fs.existsSync(TEP_ANH()) && meta?.id === t.id;
  if (coBan && meta.url === t.avatar) return { du: fs.readFileSync(TEP_ANH()), kieu: meta.kieu || "image/jpeg" };
  let u = null;
  try {
    u = new URL(t.avatar);
  } catch {}
  if (u && u.protocol === "https:" && CDN_TIKTOK.test(u.hostname)) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(10000), redirect: "error" });
      const kieu = String(r.headers.get("content-type") || "").split(";")[0];
      if (r.ok && /^image\/(jpeg|png|webp|gif|avif)$/.test(kieu)) {
        const du = Buffer.from(await r.arrayBuffer());
        if (du.length > 0 && du.length <= 3 * 1024 * 1024) {
          fs.writeFileSync(TEP_ANH(), du);
          fs.writeFileSync(TEP_ANH_META(), JSON.stringify({ id: t.id, url: t.avatar, kieu, luc: new Date().toISOString() }));
          return { du, kieu };
        }
      }
    } catch {}
  }
  // Link TikTok đã hết hạn (sống ~2 ngày) → nhờ HTSLive lấy ảnh MỚI theo ID qua Chrome nó đang mở để đọc live
  // (GET /api/donate/tiktok-avatar?id=…, cùng đường trang Donate dùng). HTSLive tắt / Chrome chưa chạy → bỏ qua.
  if (!(coBan && meta?.tuHtsliveLuc && Date.now() - Date.parse(meta.tuHtsliveLuc) < 6 * 3600_000)) {
    try {
      const { cong } = await require("./htslive").trangThaiNhanh();
      if (cong) {
        const r = await fetch(`http://127.0.0.1:${cong}/api/donate/tiktok-avatar?id=${encodeURIComponent(t.id)}`, { signal: AbortSignal.timeout(30000) });
        const kieu = String(r.headers.get("content-type") || "").split(";")[0];
        if (r.ok && /^image\/(jpeg|png|webp|gif|avif)$/.test(kieu)) {
          const du = Buffer.from(await r.arrayBuffer());
          if (du.length > 0 && du.length <= 3 * 1024 * 1024) {
            fs.writeFileSync(TEP_ANH(), du);
            fs.writeFileSync(TEP_ANH_META(), JSON.stringify({ id: t.id, url: t.avatar, kieu, luc: new Date().toISOString(), tuHtsliveLuc: new Date().toISOString() }));
            return { du, kieu };
          }
        }
      }
    } catch {}
  }
  // Không lấy được bản mới: dùng bản cũ của cùng người.
  return coBan ? { du: fs.readFileSync(TEP_ANH()), kieu: meta.kieu || "image/jpeg" } : null;
}

// Cho giao diện biết có nút "Đăng nhập bằng HTSLive" không — chỉ tên đăng nhập, KHÔNG token.
function htsliveCoSan() {
  if (TAI_MAY) return { co: false };
  const p = docPhienHtslive();
  return p ? { co: true, username: p.username } : { co: false };
}

async function dangNhapBangHtslive() {
  const p = docPhienHtslive();
  if (!p) throw loi("Không thấy HTSLive đã đăng nhập trên máy này — mở HTSLive đăng nhập trước, hoặc nhập số điện thoại + mật khẩu.", 409);
  let r;
  try {
    r = await fetch(GOC + "/api/app/auth/studio-tu-htslive", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + p.token },
      body: JSON.stringify({ deviceName: os.hostname(), maMay: maMay() }),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw loi("Không kết nối được máy chủ HTS — kiểm tra mạng rồi thử lại.", 502, { mang: true });
  }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) throw loi("Phiên HTSLive trên máy này đã hết — mở HTSLive đăng nhập lại rồi bấm lần nữa, hoặc nhập mật khẩu.", 409);
  if (r.status === 404) throw loi("Máy chủ chưa hỗ trợ cách này — nhập số điện thoại + mật khẩu.", 409);
  if (!r.ok) nemLoiMayChu(r.status, d && typeof d === "object" ? d : {});
  if (!d.token) throw loi("Máy chủ không trả phiên đăng nhập — thử lại sau.", 502);
  caiDat.set(KHOA_TOKEN, d.token);
  caiDat.set(KHOA_TEN, { username: d.account?.username || p.username, displayName: d.account?.displayName || "" });
  return trangThai();
}

function dangXuat() {
  caiDat.set(KHOA_TOKEN, "");
  caiDat.set(KHOA_TEN, null);
  return trangThaiRong();
}

function trangThaiRong(them = {}) {
  const nho = caiDat.get(KHOA_GIA, null) || {};
  return {
    cheDo: TAI_MAY ? "tai-may" : "may-chu",
    dangNhap: false,
    taiKhoan: null,
    vi: null,
    gia: nho.gia || {},
    goiNap: nho.goiNap || [],
    sanSang: nho.sanSang || {},
    gioiHan: nho.gioiHan || {},
    cheDoGia: false,
    ...them,
  };
}

// Tên + số dư KC + bảng giá. Không bao giờ ném vì mạng: giao diện vẫn vẽ được ô "chưa đăng nhập" / "mất mạng".
async function trangThai() {
  if (!daDangNhap()) return trangThaiRong();
  let d;
  try {
    d = await goi("/api/app/fx-studio");
  } catch (err) {
    if (err.message === "can-dang-nhap") return trangThaiRong();
    const tk = caiDat.get(KHOA_TEN, null);
    return trangThaiRong({ dangNhap: true, taiKhoan: tk, username: tk?.username, loiMang: err.message });
  }
  const tk = { username: d.taiKhoan?.username || "", displayName: d.taiKhoan?.displayName || "" };
  caiDat.set(KHOA_TEN, tk);
  caiDat.set(KHOA_GIA, { gia: d.gia || {}, goiNap: d.goiNap || [], sanSang: d.sanSang || {}, gioiHan: d.gioiHan || {} });
  return {
    cheDo: TAI_MAY ? "tai-may" : "may-chu",
    dangNhap: true,
    taiKhoan: tk,
    vi: { soDu: d.vi?.soDu ?? 0, dangGiu: d.vi?.dangGiu ?? 0 },
    gia: d.gia || {},
    // Giá thường + trạng thái giá trải nghiệm 10 ngày (web cũ không có → giao diện coi như không giảm).
    giaGoc: d.giaGoc || d.gia || {},
    traiNghiem: d.traiNghiem || null,
    // 26-11: bảng ưu đãi (giá gốc → giá trải nghiệm từng mục) cho hộp mời lúc mở app. Web cũ không có → null.
    uuDai: d.uuDai || null,
    goiNap: d.goiNap || [],
    sanSang: d.sanSang || {},
    gioiHan: d.gioiHan || {},
    cheDoGia: !!d.cheDoGia,
    // hai trường phẳng cho chỗ nối cũ của trang chủ
    username: tk.username,
    soDu: d.vi?.soDu ?? 0,
  };
}

// ---------------- nạp KC ----------------
const hinhDon = (d) => ({
  maDon: d.maDon,
  soTien: d.soTien,
  soKc: d.soKc,
  trangThai: d.trangThai,
  hetHan: d.hetHan ?? null,
  ...(d.qr ? { qr: d.qr } : {}),
  ...(d.bank ? { bank: d.bank } : {}),
  ...(d.vi ? { vi: { soDu: d.vi.soDu ?? 0, dangGiu: d.vi.dangGiu ?? 0 } } : {}),
});
async function taoDonNap(goi_) {
  if (!goi_) throw loi("Chọn một gói KC trước đã.");
  return hinhDon(await goi("/api/app/hu-qua-ai/nap", { method: "POST", body: { goi: String(goi_) } }));
}
async function xemDonNap(maDon) {
  if (!/^[\w-]{3,40}$/.test(String(maDon || ""))) throw loi("Mã đơn không hợp lệ");
  return hinhDon(await goi("/api/app/hu-qua-ai/nap/" + encodeURIComponent(maDon)));
}

// ---------------- việc AI: gửi + hỏi vòng ----------------
const cho = (ms) => new Promise((r) => setTimeout(r, ms));

async function chayViec(viec, thamSo, { hanMs = 6 * 60 * 1000 } = {}) {
  if (!daDangNhap()) throw canDangNhap();
  const id = crypto.randomUUID();
  const than = { id, viec, ...thamSo };
  let d;
  try {
    d = await goi("/api/app/fx-studio/viec", { method: "POST", body: than, hanMs: 60000 });
  } catch (err) {
    // rớt mạng giữa chừng: gửi lại ĐÚNG id cũ — máy chủ nhận ra, không trừ KC hai lần
    if (!err.them?.mang) throw err;
    await cho(1500);
    d = await goi("/api/app/fx-studio/viec", { method: "POST", body: than, hanMs: 60000 });
  }
  const het = Date.now() + hanMs;
  let hong = 0;
  while (d.viec?.trangThai === "DANG_CHAY") {
    if (Date.now() > het) throw loi("AI chạy quá lâu — mở lại sau ít phút, KC giữ chỗ sẽ được hoàn nếu việc hỏng.", 504);
    await cho(2000);
    try {
      d = await goi("/api/app/fx-studio/viec/" + id);
      hong = 0;
    } catch (err) {
      if (!err.them?.mang || ++hong > 8) throw err; // mất mạng chốc lát thì hỏi tiếp
    }
  }
  const v = d.viec || {};
  if (v.trangThai !== "XONG") throw loi(v.loi || "AI không làm được việc này — KC đã hoàn lại.", 502);
  return { id, ketQua: v.ketQua || {}, kc: v.kcThuc ?? v.gia ?? 0, vi: d.vi ? { soDu: d.vi.soDu ?? 0, dangGiu: d.vi.dangGiu ?? 0 } : null };
}

// Thư viện filter + âm có sẵn của bản Studio này, đúng khuôn máy chủ nhận (chỉ số, không có chữ tự do).
function thuVien() {
  const filters = {};
  for (const [ma, m] of Object.entries(MAU)) {
    if (!/^[a-z0-9][a-z0-9-]{0,23}$/.test(ma)) continue;
    const thamSo = {};
    for (const [t, x] of Object.entries(m.thamSo || {}).slice(0, 8)) thamSo[t] = { min: Number(x.min), max: Number(x.max) };
    if (!Object.keys(thamSo).length) continue;
    filters[ma] = { ten: String(m.ten || ma).slice(0, 60), coTam: !!m.coTam, thamSo, trungTinh: m.trungTinh || {}, co: Object.keys(m.co || {}).slice(0, 8) };
    if (Object.keys(filters).length >= 24) break;
  }
  return { filters, am: AM_CO_SAN };
}

async function phanTich(yTuong, boHienTai) {
  const kq = await chayViec("phan-tich", { yTuong, ...(boHienTai ? { boHienTai } : {}) }, { hanMs: 5 * 60 * 1000 });
  return { kichBan: kq.ketQua.kichBan, bo: kq.ketQua.bo, tien: { kc: kq.kc }, vi: kq.vi };
}

async function suaBo(yeuCau, bo, { tep, diem }) {
  const tepHopLe = tep.filter((t) => /^[\w.-]{1,80}$/.test(t));
  const kq = await chayViec("sua-bo", { yeuCau, bo, tep: tepHopLe, diem, thuVien: thuVien() }, { hanMs: 5 * 60 * 1000 });
  const r = kq.ketQua;
  return { giaiThich: r.giaiThich || "", tomTat: r.tomTat || [], bo: r.bo, soThaoTac: r.soThaoTac ?? 0, tien: { kc: kq.kc }, vi: kq.vi };
}

// Ảnh tham chiếu: đọc tệp trong thư mục bộ → dataURL. Máy chủ nhận tối đa 3 MB mỗi ảnh; ảnh lớn
// hơn thì thu nhỏ bằng nativeImage của Electron (≤ 1536 px), chạy ngoài Electron thì báo rõ.
const GIOI_HAN_ANH = 3 * 1024 * 1024;
const KIEU_ANH = { ".png": "png", ".jpg": "jpeg", ".jpeg": "jpeg", ".webp": "webp" };
function docThamChieu(thuMucBo, ten) {
  const an = path.basename(String(ten));
  const kieu = KIEU_ANH[path.extname(an).toLowerCase()];
  const duong = path.join(thuMucBo, an);
  if (!kieu || !fs.existsSync(duong)) throw loi(`Ảnh tham chiếu “${an}” không dùng được (cần PNG, JPG hoặc WebP).`);
  let du = fs.readFileSync(duong), k = kieu;
  if (du.length > GIOI_HAN_ANH) {
    let nho = null;
    try {
      const { nativeImage } = require("electron");
      const anh = nativeImage.createFromBuffer(du);
      const { width, height } = anh.getSize();
      if (width && height) {
        const tl = Math.min(1, 1536 / Math.max(width, height));
        const thu = anh.resize({ width: Math.round(width * tl), height: Math.round(height * tl), quality: "best" });
        nho = thu.toPNG();
        k = "png";
        if (nho.length > GIOI_HAN_ANH) (nho = thu.toJPEG(88)), (k = "jpeg");
      }
    } catch {}
    if (!nho || nho.length > GIOI_HAN_ANH) throw loi(`Ảnh tham chiếu “${an}” nặng hơn 3 MB — thu nhỏ ảnh rồi thử lại.`, 413);
    du = nho;
  }
  return `data:image/${k};base64,${du.toString("base64")}`;
}

async function taiAnh(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error("Tải ảnh về lỗi " + r.status);
  const du = Buffer.from(await r.arrayBuffer());
  if (du.length < 100 || du.length > 30 * 1024 * 1024) throw new Error("Ảnh tải về không hợp lệ");
  return du;
}

// ---------------- việc vẽ đã chốt KC nhưng ảnh chưa về máy ----------------
// Máy chủ vẽ xong là CHỐT KC; đường dẫn ảnh (R2 ký tạm) chỉ sống ít phút. Mạng rớt đúng lúc tải về thì trước
// đây mất trắng: KC đã trừ, ảnh không có, không có đường lấy lại. Nay: thử tải mỗi ảnh vài lần, còn thiếu thì
// ghi id việc vào cai-dat; "Tải lại kết quả" hỏi GET /api/app/fx-studio/viec/<id> (máy chủ ký đường dẫn MỚI,
// không tạo việc mới, không trừ KC) rồi tải những ảnh còn thiếu.
const KHOA_CHO_TAI = "ai_viec_cho_tai"; // [{ id, bo, tienTo, kieu, tiLe, prompt, daTai: [n…], tong, luc }]
const HAN_CHO_TAI = 14 * 24 * 3600 * 1000;
function dsChoTai() {
  const ds = caiDat.get(KHOA_CHO_TAI, []);
  return (Array.isArray(ds) ? ds : []).filter((x) => x && x.id && x.bo && Date.now() - Date.parse(x.luc || 0) < HAN_CHO_TAI);
}
const ghiChoTai = (ds) => caiDat.set(KHOA_CHO_TAI, ds.slice(-30));
function viecChoTai(bo = null) {
  return dsChoTai().filter((x) => !bo || x.bo === bo).map((x) => ({ id: x.id, bo: x.bo, kieu: x.kieu, tiLe: x.tiLe, prompt: x.prompt || "", thieu: Math.max(1, (x.tong || 0) - (x.daTai || []).length), luc: x.luc }));
}
function boViecChoTai(id) {
  ghiChoTai(dsChoTai().filter((x) => x.id !== id));
  return viecChoTai();
}
// Tải các ảnh của một việc (bỏ những ảnh `daTai` đã có), mỗi ảnh thử tối đa `lan` lần.
async function taiCacAnh(dsAnh, { thuMucBo, tienTo, daTai = [], lan = 3 }) {
  const anh = [], loiAnh = [], xong = [...daTai];
  for (const [i, a] of (dsAnh || []).entries()) {
    const n = a?.n ?? i;
    if (xong.includes(n)) continue;
    let loiCuoi = null;
    for (let l = 0; l < lan; l++) {
      try {
        if (l) await cho(800 * l);
        const du = await taiAnh(a.url);
        const ten = `${tienTo}-ai-${crypto.randomBytes(3).toString("hex")}.png`;
        fs.writeFileSync(path.join(thuMucBo, ten), du);
        anh.push(ten);
        xong.push(n);
        loiCuoi = null;
        break;
      } catch (err) {
        loiCuoi = err;
      }
    }
    if (loiCuoi) loiAnh.push(loiCuoi.message);
  }
  return { anh, loiAnh, daTai: xong };
}

// Cùng hình dạng trả với server/ai/tao-hinh.js: ghi <tienTo>-ai-<mã>.png vào thư mục bộ.
async function taoHinh({ thuMucBo, tienTo, prompt, soLuong, chatLuong, kieu, tiLe, thamChieu = [] }) {
  if (!daDangNhap()) throw canDangNhap();
  const n = Math.max(1, Math.min(4, Number(soLuong) || 1));
  const cl = ["low", "medium", "high"].includes(chatLuong) ? chatLuong : "low";
  const k = ["element", "khung", "nen"].includes(kieu) ? kieu : "element";
  const tl = ["1:1", "2:3", "3:2"].includes(tiLe) ? tiLe : "1:1";
  const tc = thamChieu.slice(0, 4).map((t) => docThamChieu(thuMucBo, t));
  const kq = await chayViec("ve-anh", { prompt, soLuong: n, chatLuong: cl, kieu: k, tiLe: tl, ...(tc.length ? { thamChieu: tc } : {}) }, { hanMs: 8 * 60 * 1000 });
  const dsAnh = kq.ketQua.anh || [];
  const loiVe = [...(kq.ketQua.loi || [])].map(String); // hình máy chủ không vẽ được (không tính tiền)
  const t = await taiCacAnh(dsAnh, { thuMucBo, tienTo });
  const kieuThuc = kq.ketQua.kieu || k, tiLeThuc = kq.ketQua.tiLe || tl;
  let choTai = null;
  if (t.daTai.length < dsAnh.length) {
    // Có ảnh đã vẽ (đã tính KC) mà chưa về máy → ghi lại để tải sau.
    const muc = { id: kq.id, bo: path.basename(thuMucBo), tienTo, kieu: kieuThuc, tiLe: tiLeThuc, prompt: String(prompt || "").slice(0, 300), daTai: t.daTai, tong: dsAnh.length, luc: new Date().toISOString() };
    ghiChoTai([...dsChoTai().filter((x) => x.id !== kq.id), muc]);
    choTai = { viecId: kq.id, thieu: dsAnh.length - t.daTai.length };
  }
  if (!t.anh.length) {
    if (choTai) throw loi("AI đã vẽ xong và KC đã trừ, nhưng tải hình về máy bị hỏng (" + (t.loiAnh[0] || "mạng lỗi") + "). Bấm “Tải lại kết quả” — không mất thêm KC.", 502, { ma: "tai-ket-qua-hong", viecId: kq.id, thieu: choTai.thieu, vi: kq.vi });
    throw loi(loiVe[0] || "Không vẽ được hình nào.", 502);
  }
  return { anh: t.anh, loi: [...loiVe, ...t.loiAnh], kieu: kieuThuc, tiLe: tiLeThuc, tien: { kc: kq.kc }, vi: kq.vi, ...(choTai ? { choTai } : {}) };
}

// Tải lại ảnh còn thiếu của một việc đã chốt. `thuMucCuaBo(idBo)` → thư mục bộ (index.js đưa vào, đã kiểm id).
async function taiLaiKetQua(id, thuMucCuaBo) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw loi("Mã việc không hợp lệ");
  const muc = dsChoTai().find((x) => x.id === id);
  if (!muc) throw loi("Không còn việc nào chờ tải lại với mã này.", 404);
  if (!daDangNhap()) throw canDangNhap();
  const thuMucBo = thuMucCuaBo(muc.bo);
  if (!fs.existsSync(thuMucBo)) {
    boViecChoTai(id);
    throw loi("Bộ hiệu ứng của lần vẽ này đã bị xoá — không còn chỗ để lưu hình.", 404);
  }
  const d = await goi("/api/app/fx-studio/viec/" + id);
  const v = d.viec || {};
  if (v.trangThai === "DANG_CHAY") throw loi("AI vẫn đang vẽ — chờ ít giây rồi bấm lại.", 409);
  if (v.trangThai !== "XONG") {
    boViecChoTai(id);
    throw loi(v.loi || "Việc này đã hỏng ở máy chủ — KC đã được hoàn lại.", 502);
  }
  const dsAnh = v.ketQua?.anh || [];
  const t = await taiCacAnh(dsAnh, { thuMucBo, tienTo: muc.tienTo || "hinh", daTai: muc.daTai || [] });
  const conThieu = dsAnh.length - t.daTai.length;
  if (conThieu > 0) ghiChoTai(dsChoTai().map((x) => (x.id === id ? { ...x, daTai: t.daTai, tong: dsAnh.length } : x)));
  else boViecChoTai(id);
  if (!t.anh.length) throw loi("Vẫn chưa tải được hình về (" + (t.loiAnh[0] || "mạng lỗi") + ") — kiểm tra mạng rồi bấm lại, không mất thêm KC.", 502, { ma: "tai-ket-qua-hong", viecId: id, thieu: conThieu });
  return { anh: t.anh, loi: t.loiAnh, bo: muc.bo, kieu: muc.kieu, tiLe: muc.tiLe, prompt: muc.prompt || "", conThieu, vi: d.vi ? { soDu: d.vi.soDu ?? 0, dangGiu: d.vi.dangGiu ?? 0 } : null };
}

module.exports = { goi, goiTho, docJsonLoi, tenDangNhap, GOC, TAI_MAY, daDangNhap, dangNhap, dangNhapBangHtslive, htsliveCoSan, tiktokChoGiaoDien, anhTikTok, dangXuat, trangThai, taoDonNap, xemDonNap, phanTich, suaBo, taoHinh, thuVien, maMay, chayViec, viecChoTai, taiLaiKetQua, boViecChoTai };
