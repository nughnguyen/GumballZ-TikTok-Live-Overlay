// Tài nguyên kín (20-10-2026).
//
// Ảnh / video / SVGA đóng sẵn trong app (khung Tứ Linh, danh hiệu, khung vào
// phòng, hủ 3D, khung top, vòng quay…) KHÔNG nằm nguyên dạng trong bộ cài nữa:
// lúc đóng gói, buildResources/ma-hoa-tai-nguyen.cjs mã hoá chúng thành
// "<tên>.gbz" (AES-256-GCM, magic GBZ1) và bản gốc bị loại khỏi app.asar. Ai tải bộ cài về
// giải nén app.asar thì chỉ được tệp mã hoá.
//
// LƯU Ý: script đóng gói (không có trong repo) PHẢI dùng cùng khoá/magic/đuôi
// với file này — đổi một trong ba mà không đổi hai cái còn lại là asset hỏng.
// Toàn bộ asset đi kèm đã được mã hoá lại bằng khoá mới ngày 10-12-2026 (trước
// đó chúng vẫn dùng khoá cũ nên loader mới không mở được — lỗi rebrand).
//
// Server giải mã ngay lúc phát, ĐÚNG đường dẫn cũ — /vao-phong/tu-linh/top-1.webm
// vẫn là /vao-phong/tu-linh/top-1.webm — nên mọi URL đã dán vào OBS / TikTok
// LIVE Studio và mọi trang trong app không đổi gì. Lớp này đứng SAU lớp kích
// hoạt: app chưa đăng nhập tài khoản thì không lấy được gì.
//
// Đây là hàng rào chống tải lậu thông thường, không phải két sắt: khoá phải nằm
// trong app thì app mới tự giải được (xem memory gumballz-live-code-exposure). Chạy
// từ mã nguồn (npm start) thì bản gốc có sẵn, lớp này đứng yên.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const PUBLIC = path.join(__dirname, "..", "public");
// Các thư mục được mã hoá — phải khớp DS_THU_MUC trong buildResources/ma-hoa-tai-nguyen.cjs.
const TIEN_TO = ["/vao-phong/", "/likeboard/", "/vong-quay/"];
const DUOI = ".gbz";
const DAU = Buffer.from("GBZ1");

// Khoá dựng từ vài mảnh, không để nguyên một chuỗi khoá trong mã.
const khoa = crypto.scryptSync(
  ["GumballZ", "Live", "tai-nguyen", "2026-10-20"].join("␟"),
  Buffer.from("67627a2d6b696e2d73616c74", "hex"), // "gbz-kin-salt"
  32
);

function giaiMa(buf) {
  if (buf.length < 32 || !buf.subarray(0, 4).equals(DAU)) throw new Error("tệp kín hỏng");
  const iv = buf.subarray(4, 16);
  const tag = buf.subarray(16, 32);
  const d = crypto.createDecipheriv("aes-256-gcm", khoa, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(buf.subarray(32)), d.final()]);
}

// IV suy từ nội dung (HMAC) chứ không ngẫu nhiên: cùng một tệp luôn ra cùng một
// bản kín. Bản Mac universal đóng gói hai lần (Intel + Apple) rồi ghép — hai bản
// kín khác nhau thì ghép hỏng. Nội dung khác nhau thì IV khác nhau, nên an toàn.
function maHoa(buf) {
  const iv = crypto.createHmac("sha256", khoa).update(buf).digest().subarray(0, 12);
  const c = crypto.createCipheriv("aes-256-gcm", khoa, iv);
  const than = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([DAU, iv, c.getAuthTag(), than]);
}

// Bộ nhớ đệm bản đã giải mã: cả bộ chừng 40 MB, giới hạn 96 MB cho chắc.
const TOI_DA = 96 * 1024 * 1024;
const dem = new Map(); // tệp .gbz -> { mtime, buf, etag }
let tongDem = 0;

function lay(tepKin) {
  const st = fs.statSync(tepKin);
  const cu = dem.get(tepKin);
  if (cu && cu.mtime === st.mtimeMs) {
    dem.delete(tepKin);
    dem.set(tepKin, cu); // đưa lên cuối: mới dùng
    return cu;
  }
  const buf = giaiMa(fs.readFileSync(tepKin));
  const moi = { mtime: st.mtimeMs, buf, etag: `W/"kin-${buf.length.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"` };
  if (cu) tongDem -= cu.buf.length;
  dem.set(tepKin, moi);
  tongDem += buf.length;
  for (const [k, v] of dem) {
    if (tongDem <= TOI_DA || k === tepKin) break;
    dem.delete(k);
    tongDem -= v.buf.length;
  }
  return moi;
}

// Đường dẫn URL -> tệp trong public/, hoặc null nếu không thuộc vùng kín.
function tepCua(urlPath) {
  if (!TIEN_TO.some((t) => urlPath.startsWith(t))) return null;
  let p;
  try {
    p = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  const tep = path.join(PUBLIC, p);
  if (!tep.startsWith(PUBLIC + path.sep)) return null;
  return tep;
}

// Middleware: bản gốc có thì để express.static phát như cũ; không có mà có
// bản kín thì giải mã và phát (kèm Range cho thẻ <video>, ETag cho 304).
function middleware(req, res, next) {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  const tep = tepCua(req.path);
  if (!tep || fs.existsSync(tep) || !fs.existsSync(tep + DUOI)) return next();
  let m;
  try {
    m = lay(tep + DUOI);
  } catch (e) {
    console.warn("[tai-nguyen-kin]", req.path, e.message);
    return res.sendStatus(500);
  }
  res.type(path.extname(tep));
  res.set("Accept-Ranges", "bytes");
  res.set("ETag", m.etag);
  res.set("Cache-Control", "public, max-age=0");
  if (req.headers["if-none-match"] === m.etag) return res.status(304).end();
  const tong = m.buf.length;
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
  if (r && (r[1] || r[2])) {
    let dau = r[1] ? Number(r[1]) : Math.max(0, tong - Number(r[2]));
    let cuoi = r[1] && r[2] ? Math.min(Number(r[2]), tong - 1) : tong - 1;
    if (dau >= tong || dau > cuoi) {
      res.set("Content-Range", `bytes */${tong}`);
      return res.status(416).end();
    }
    res.status(206).set("Content-Range", `bytes ${dau}-${cuoi}/${tong}`);
    res.set("Content-Length", String(cuoi - dau + 1));
    return req.method === "HEAD" ? res.end() : res.end(m.buf.subarray(dau, cuoi + 1));
  }
  res.set("Content-Length", String(tong));
  return req.method === "HEAD" ? res.end() : res.end(m.buf);
}

// Tên tệp khi liệt kê thư mục: "abc.svga.gbz" -> "abc.svga".
const tenGoc = (ten) => (ten.endsWith(DUOI) ? ten.slice(0, -DUOI.length) : ten);

module.exports = { middleware, maHoa, giaiMa, tenGoc, DUOI };
