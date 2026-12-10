// Video User (video vinh danh Tri Ân bằng AI) — lớp chuyển tiếp của máy chủ app tới web.
//
// Giao diện (public/studio/video-user/*) chỉ gọi /api/video/… cùng gốc với Live. Ở đây:
//   · JSON: taiKhoan.goi() rồi doiUrl() — mọi URL tệp /api/app/studio-video/tep/<key> đổi thành /api/video/tep/<key>
//   · ảnh / nhạc: giao diện gửi THÂN THÔ (Content-Type: image/* | audio/*, X-Ten-Tep) → FormData → goiTho()
//   · xuất: chuyển nguyên luồng multipart lên web (duplex "half"), không đệm vào RAM
//   · tệp: proxy luồng + Range + cache đĩa (LRU 2 GB) — canvas / Web Audio / mediabunny cần cùng gốc,
//     token chỉ nằm ở server app (không dùng link R2 ký tạm).
// Token KHÔNG BAO GIỜ xuống giao diện, không ghi ra log.
//
// Express 5 (path-to-regexp v8): wildcard phải có tên ("*key", req.params.key là MẢNG đoạn), không có regex
// trong tham số — id kiểm bằng RE_ID trong thân handler.
const crypto = require("node:crypto");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const express = require("express");
const caiDat = require("./cai-dat");

const TIEN_TO_WEB = "/api/app/studio-video";
const TIEN_TO_TEP_WEB = TIEN_TO_WEB + "/tep/";
const TIEN_TO_TEP_APP = "/api/video/tep/";
const RE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const RE_KEY = /^studio\/[A-Za-z0-9_-]+\/[A-Za-z0-9_\-./]+$/;
const KHOA_KHOI_TAO = "video_user_khoi_tao";
const HANH_DONG = new Set(["nhan-vat", "kich-ban", "sua-anh", "chon-anh", "quay-lai", "dung-video", "luu-edit", "tao-them", "bo-ten-khung", "ve-ten-khung"]);
const TRAN_CACHE = 2 * 1024 * 1024 * 1024; // 2 GB
const HAN_MAU_MS = 3600 * 1000; // key studio/mau/… không bất biến → cache tối đa 1 giờ
const HAM_DON_MS = 30 * 1000; // dọn cache tối đa 1 lần / 30 giây
const XUAT_MAX = 310 * 1024 * 1024; // khớp chặn sớm của route J bên web
const KHUNG_TEN_MAX = 8 * 1024 * 1024 + 64 * 1024; // ảnh khung đã ghép tên 8 MB + vỏ multipart — khớp route khung-ten bên web
const TEP_CHU = ".chu"; // ghi tên đăng nhập sở hữu cache — đổi tài khoản thì xoá cache

const loi = (thongBao, status = 400, them) => Object.assign(new Error(thongBao), { status, ...(them ? { them } : {}) });

let taiKhoan = null;
// Cloud đã gỡ cùng tai-khoan.js khi gộp Studio vào Live: không còn token / GOC cloud.
// TAI_KHOAN_CHUA_CO giữ đúng interface cũ để mọi đường /api/video/* trả lỗi rõ ràng
// (401 "can-dang-nhap" ở đường đã kiểm tra đăng nhập, 503 ở đường gọi cloud trực tiếp)
// thay vì treo hay crash vì taiKhoan null.
const loiCloudVideo = () => loi("Video User cần tài khoản cloud — chưa khả dụng trong bản gộp GumballZ Live.", 503);
const TAI_KHOAN_CHUA_CO = {
  GOC: "",
  daDangNhap: () => false,
  tenDangNhap: () => "",
  goi: async () => { throw loiCloudVideo(); },
  goiTho: async () => { throw loiCloudVideo(); },
  docJsonLoi: async () => { throw loiCloudVideo(); },
};
let thuMucCache = null;
let theHe = 0; // tăng mỗi lần xoá cache: lượt tải nền đang dở thuộc thế hệ cũ thì bỏ, không ghi vào cache mới
const dangTai = new Map(); // key → Promise<đường tệp cache>

// ---------------------------------------------------------------------------
// Tiện ích
// ---------------------------------------------------------------------------

// Đổi đệ quy tiền tố URL tệp của web sang proxy cục bộ. URL /studio/chuyen/*.mp4 (tệp tĩnh của app) giữ nguyên.
function doiUrl(x) {
  if (typeof x === "string") {
    if (x.startsWith(TIEN_TO_TEP_WEB)) return TIEN_TO_TEP_APP + x.slice(TIEN_TO_TEP_WEB.length);
    const tuyetDoi = taiKhoan.GOC + TIEN_TO_TEP_WEB;
    if (x.startsWith(tuyetDoi)) return TIEN_TO_TEP_APP + x.slice(tuyetDoi.length);
    return x;
  }
  if (Array.isArray(x)) return x.map(doiUrl);
  if (x && typeof x === "object") {
    const ra = {};
    for (const [k, v] of Object.entries(x)) ra[k] = doiUrl(v);
    return ra;
  }
  return x;
}

function guiLoi(res, err, nhan = "") {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  const status = Number(err?.status) || 500;
  if (status >= 500 && status !== 502 && status !== 504) console.error("[video-user]", nhan, err?.message || err);
  const them = err?.them && typeof err.them === "object" ? err.them : {};
  const sach = {};
  for (const [k, v] of Object.entries(them)) if (v !== undefined) sach[k] = v;
  if (err?.message === "can-dang-nhap") sach.thongBao = "Đăng nhập tài khoản GumballZ để dùng Video User.";
  res.status(status).json({ ...sach, loi: err?.message || "Lỗi máy chủ app." });
}

// Bọc handler JSON: trả await fn() (đã qua doiUrl), lỗi → { loi, …them }.
const boc = (nhan, fn) => async (req, res) => {
  try {
    const d = await fn(req, res);
    if (!res.headersSent) res.json(doiUrl(d));
  } catch (err) {
    guiLoi(res, err, nhan);
  }
};

function kiemId(id) {
  const s = String(id || "");
  if (!RE_ID.test(s)) throw loi("Không tìm thấy.", 404);
  return s;
}

// Đuôi theo MIME — tên tệp thiếu đuôi (dán ảnh, kéo từ trang khác…) thì web vẫn nhận ra loại tệp.
const DUOI_THEO_KIEU = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic", "image/heif": "heif", "image/avif": "avif",
  "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/m4a": "m4a", "audio/aac": "aac", "audio/x-aac": "aac",
  "audio/wav": "wav", "audio/x-wav": "wav", "audio/wave": "wav", "audio/ogg": "ogg", "audio/opus": "opus", "audio/flac": "flac", "audio/x-flac": "flac",
  "audio/webm": "webm", "video/webm": "webm",
};
function tenTepTuHeader(req, macDinh, kieu) {
  let ten = String(req.headers["x-ten-tep"] || "");
  try {
    ten = decodeURIComponent(ten);
  } catch {}
  ten = path.basename(ten.replace(/\\/g, "/")).replace(/[\u0000-\u001f"]/g, "").trim().slice(0, 120) || macDinh;
  if (!/\.[A-Za-z0-9]{2,5}$/.test(ten) && DUOI_THEO_KIEU[kieu]) ten += "." + DUOI_THEO_KIEU[kieu];
  return ten;
}

// Content-Disposition theo khuôn của web: filename ASCII sạch + filename* UTF-8.
function dauTaiVe(ten) {
  const goc = String(ten || "video").replace(/[\u0000-\u001f"\\/]/g, "").trim().slice(0, 150) || "video";
  const ascii = goc.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "video";
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(goc)}`;
}

// Đọc thân thô (ảnh / nhạc) bằng express.raw, lỗi (quá lớn…) trả JSON thay vì trang HTML mặc định.
function docTho(type, limit, chuQuaLon) {
  const parser = express.raw({ type, limit });
  return (req, res, next) =>
    parser(req, res, (err) => {
      if (!err) return next();
      if (err.type === "entity.too.large") return res.status(413).json({ loi: chuQuaLon });
      return res.status(400).json({ loi: "Không đọc được tệp gửi lên." });
    });
}
const docJson = express.json({ limit: "5mb" });

// Câu trả lời thô từ web → JSON cho giao diện (lỗi thì ném theo khuôn app).
async function jsonTuTho(r) {
  if (r.status >= 300 && r.status < 400) {
    r.body?.cancel().catch(() => {});
    throw loi("Máy chủ GumballZ trả về chuyển hướng lạ — thử lại sau.", 502);
  }
  if (!r.ok) await taiKhoan.docJsonLoi(r);
  return r.json().catch(() => {
    throw loi("Máy chủ GumballZ trả dữ liệu hỏng.", 502);
  });
}

// Huỷ yêu cầu lên web khi giao diện ngắt kết nối (đóng màn, huỷ tải lên…).
function tinHieuNgat(res) {
  const ac = new AbortController();
  res.on("close", () => {
    if (!res.writableFinished) ac.abort();
  });
  return ac.signal;
}

// ---------------------------------------------------------------------------
// Cache tệp
// ---------------------------------------------------------------------------
function duongCache(key) {
  const duoi = path.extname(key).toLowerCase();
  return path.join(thuMucCache, crypto.createHash("sha1").update(key).digest("hex") + (/^\.[a-z0-9]{1,5}$/.test(duoi) ? duoi : ""));
}

// Xoá cả thư mục cache (đăng xuất, đổi tài khoản, hoặc giao diện yêu cầu). Cache trúng thì KHÔNG hỏi web,
// tức bỏ qua kiểm quyền — vì vậy phải xoá ngay khi chủ nhân cache đổi.
function xoaCache() {
  if (!thuMucCache) return;
  theHe++;
  dangTai.clear();
  try {
    fs.rmSync(thuMucCache, { recursive: true, force: true });
  } catch (err) {
    console.error("[video-user] xoá cache:", err.message);
  }
}

// Cache thuộc về tài khoản nào: khác tên đăng nhập hiện tại thì xoá (phòng khi đổi tài khoản không qua index.js).
let chuDaKiem = null;
function kiemChuCache() {
  const ten = taiKhoan.tenDangNhap();
  if (chuDaKiem === ten) return;
  const tep = path.join(thuMucCache, TEP_CHU);
  let cu = null;
  try {
    cu = fs.readFileSync(tep, "utf8");
  } catch {}
  if (cu !== ten) xoaCache(); // kể cả chưa có dấu (cache không rõ chủ)
  try {
    fs.mkdirSync(thuMucCache, { recursive: true });
    fs.writeFileSync(tep, ten);
  } catch {}
  chuDaKiem = ten;
}

function conHan(key, st) {
  if (!key.startsWith("studio/mau/")) return true; // key tài khoản bất biến (uuid / mốc thời gian)
  return Date.now() - st.mtimeMs < HAN_MAU_MS;
}

function kiemSoCache(key) {
  try {
    const tep = duongCache(key);
    const st = fs.statSync(tep);
    if (!st.isFile() || !conHan(key, st)) return null;
    return { tep, st };
  } catch {
    return null;
  }
}

// Tải trọn một tệp vào cache (.tam rồi rename). Mỗi key chỉ một lượt cùng lúc.
function taiVeCache(key) {
  if (dangTai.has(key)) return dangTai.get(key);
  const heLuc = theHe;
  const p = (async () => {
    const r = await taiKhoan.goiTho(TIEN_TO_TEP_WEB + key, { hanMs: 30000 });
    if (r.status !== 200) {
      if (r.status === 404) {
        r.body?.cancel().catch(() => {});
        throw loi("Không tìm thấy.", 404);
      }
      if (r.status >= 300 && r.status < 400) {
        r.body?.cancel().catch(() => {});
        throw loi("Máy chủ GumballZ trả về chuyển hướng lạ.", 502);
      }
      if (!r.ok) await taiKhoan.docJsonLoi(r);
      r.body?.cancel().catch(() => {});
      throw loi("Máy chủ GumballZ trả tệp không trọn (" + r.status + ").", 502);
    }
    if (!r.body) throw loi("Máy chủ GumballZ trả tệp rỗng.", 502);
    await fsp.mkdir(thuMucCache, { recursive: true });
    const dich = duongCache(key);
    const tam = `${dich}.${crypto.randomBytes(4).toString("hex")}.tam`;
    try {
      await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(tam));
      const dai = Number(r.headers.get("content-length"));
      const st = await fsp.stat(tam);
      if (Number.isFinite(dai) && dai > 0 && st.size !== dai) throw loi("Tải tệp bị đứt giữa chừng.", 502);
      if (heLuc !== theHe) throw loi("Cache đã bị xoá trong lúc tải.", 409);
      await fsp.rename(tam, dich);
    } catch (err) {
      await fsp.rm(tam, { force: true }).catch(() => {});
      throw err;
    }
    henDonDep();
    return dich;
  })();
  dangTai.set(key, p);
  p.finally(() => {
    if (dangTai.get(key) === p) dangTai.delete(key);
  }).catch(() => {});
  return p;
}

// Trần 2 GB: xoá tệp có atime cũ nhất (atime do ta tự đặt khi trúng cache — nhiều ổ đĩa không cập nhật atime).
let donLuc = 0;
let henDon = null;
let dangDon = false;
function henDonDep() {
  if (henDon) return;
  const cho = Math.max(0, donLuc + HAM_DON_MS - Date.now());
  henDon = setTimeout(() => {
    henDon = null;
    donDep().catch((err) => console.error("[video-user] dọn cache:", err.message));
  }, cho);
  henDon.unref?.();
}
async function donDep() {
  if (dangDon || !thuMucCache) return;
  dangDon = true;
  donLuc = Date.now();
  try {
    let ten;
    try {
      ten = await fsp.readdir(thuMucCache);
    } catch {
      return;
    }
    const ds = [];
    let tong = 0;
    for (const t of ten) {
      if (t === TEP_CHU) continue;
      const tep = path.join(thuMucCache, t);
      let st;
      try {
        st = await fsp.stat(tep);
      } catch {
        continue;
      }
      if (!st.isFile()) continue;
      if (t.endsWith(".tam")) {
        // .tam bỏ dở từ lần chạy trước (tắt app giữa lúc tải)
        if (Date.now() - st.mtimeMs > 3600 * 1000) await fsp.rm(tep, { force: true }).catch(() => {});
        continue;
      }
      tong += st.size;
      ds.push({ tep, size: st.size, atime: st.atimeMs });
    }
    if (tong <= TRAN_CACHE) return;
    ds.sort((a, b) => a.atime - b.atime);
    for (const x of ds) {
      if (tong <= TRAN_CACHE) break;
      await fsp.rm(x.tep, { force: true }).catch(() => {});
      tong -= x.size;
    }
  } finally {
    dangDon = false;
  }
}

function dauCache(key) {
  return key.startsWith("studio/mau/") ? "private, max-age=3600" : "private, max-age=31536000, immutable";
}

function guiTuCache(req, res, key, tep, st) {
  const now = new Date();
  fs.utimes(tep, now, st.mtime, () => {}); // đánh dấu vừa dùng cho LRU
  const headers = { "Cache-Control": dauCache(key) };
  if (typeof req.query?.tai === "string" && req.query.tai) headers["Content-Disposition"] = dauTaiVe(req.query.tai);
  res.sendFile(tep, { headers, dotfiles: "allow", cacheControl: false }, (err) => {
    if (err && !res.headersSent) res.status(err.status === 404 ? 404 : 500).end();
  });
}

// GET /api/video/tep/*key
async function tep(req, res) {
  const phan = Array.isArray(req.params.key) ? req.params.key : [String(req.params.key || "")];
  const key = phan.join("/");
  if (!RE_KEY.test(key) || key.includes("..") || key.includes("//")) return res.status(404).end();
  if (!taiKhoan.daDangNhap()) return res.status(401).json({ loi: "can-dang-nhap", thongBao: "Video User cần tài khoản cloud — chưa khả dụng trong bản gộp GumballZ Live." });
  kiemChuCache();

  const co = kiemSoCache(key);
  if (co) return guiTuCache(req, res, key, co.tep, co.st);

  const range = req.headers.range;
  if (!range) {
    // Chưa có, không Range (ảnh, nhạc…): tải trọn vào cache rồi gửi.
    try {
      await taiVeCache(key);
    } catch (err) {
      if (err.status === 404) return res.status(404).end();
      if (err.message === "can-dang-nhap") return res.status(401).json({ loi: "can-dang-nhap", ...(err.them || {}) });
      return guiLoi(res, err, "tải tệp");
    }
    const sau = kiemSoCache(key);
    if (!sau) return res.status(404).end();
    return guiTuCache(req, res, key, sau.tep, sau.st);
  }

  // Chưa có, có Range (video tua): chuyển Range lên web, trả nguyên 206; đồng thời tải trọn ở nền.
  taiVeCache(key).catch((err) => {
    if (err.status !== 404 && err.status !== 409 && err.message !== "can-dang-nhap") console.warn("[video-user] tải nền", err.message);
  });
  let r;
  try {
    r = await taiKhoan.goiTho(TIEN_TO_TEP_WEB + key, {
      method: req.method === "HEAD" ? "HEAD" : "GET",
      headers: { range: String(range) },
      hanMs: 30000,
      signal: tinHieuNgat(res),
    });
  } catch (err) {
    if (err.status === 499) return;
    if (err.message === "can-dang-nhap") return res.status(401).json({ loi: "can-dang-nhap", ...(err.them || {}) });
    return guiLoi(res, err, "range");
  }
  if (r.status === 404) {
    r.body?.cancel().catch(() => {});
    return res.status(404).end();
  }
  if (r.status !== 200 && r.status !== 206 && r.status !== 416) {
    try {
      await jsonTuTho(r);
    } catch (err) {
      return guiLoi(res, err, "range");
    }
    return res.status(502).json({ loi: "Máy chủ GumballZ trả tệp lạ." });
  }
  res.status(r.status);
  for (const h of ["content-type", "content-length", "content-range", "accept-ranges"]) {
    const v = r.headers.get(h);
    if (v) res.setHeader(h, v);
  }
  res.setHeader("Cache-Control", dauCache(key));
  if (typeof req.query?.tai === "string" && req.query.tai) res.setHeader("Content-Disposition", dauTaiVe(req.query.tai));
  if (!r.body || req.method === "HEAD") {
    r.body?.cancel().catch(() => {});
    return res.end();
  }
  try {
    await pipeline(Readable.fromWeb(r.body), res);
  } catch {
    // giao diện tua đi chỗ khác / đóng video giữa chừng — bình thường
  }
}

// ---------------------------------------------------------------------------
// Gắn route
// ---------------------------------------------------------------------------
function gan(app, opts) {
  taiKhoan = opts.taiKhoan || TAI_KHOAN_CHUA_CO;
  thuMucCache = path.resolve(opts.thuMucCache);
  try {
    fs.mkdirSync(thuMucCache, { recursive: true });
  } catch {}
  setTimeout(() => donDep().catch(() => {}), 5000).unref?.();

  // Chặn trang web lạ: lyDoChan chỉ kiểm Origin cho POST/PUT/DELETE, GET chỉ kiểm Host. Một trang bất kỳ có thể
  // nhúng <img>/<video src="http://127.0.0.1:<cổng Live>/api/video/tep/…"> và proxy sẽ gắn token → chặn mọi /api/video/*
  // gửi từ trang khác nguồn (cross-site, và same-site = cổng khác của 127.0.0.1).
  app.use("/api/video", (req, res, next) => {
    const sfs = String(req.headers["sec-fetch-site"] || "").toLowerCase();
    if (sfs === "cross-site" || sfs === "same-site") return res.status(403).json({ loi: "Yêu cầu từ trang web khác bị chặn.", ma: "nguon-la" });
    next();
  });

  // Xuất: chuyển NGUYÊN luồng multipart (final, xem, edit) lên web — không đọc thân, không đệm vào RAM.
  app.post("/api/video/du-an/:id/xuat", async (req, res) => {
    try {
      const id = kiemId(req.params.id);
      const kieu = String(req.headers["content-type"] || "");
      if (!/^multipart\/form-data;\s*boundary=/i.test(kieu)) throw loi("Bản xuất phải gửi dạng multipart.", 400);
      const dai = req.headers["content-length"];
      if (dai === undefined) throw loi("Thiếu độ dài bản xuất.", 411);
      const n = Number(dai);
      if (!Number.isFinite(n) || n <= 0) throw loi("Độ dài bản xuất không hợp lệ.", 400);
      if (n > XUAT_MAX) throw loi("Bản xuất quá lớn (tối đa 310 MB).", 413);
      const r = await taiKhoan.goiTho(`${TIEN_TO_WEB}/du-an/${id}/xuat-may-khach`, {
        method: "POST",
        body: req,
        duplex: "half",
        headers: { "content-type": kieu, "content-length": String(n) },
        hanMs: 15 * 60_000,
        signal: tinHieuNgat(res),
      });
      res.json(doiUrl(await jsonTuTho(r)));
    } catch (err) {
      if (err.status === 499) return;
      req.resume(); // bỏ phần thân chưa đọc để kết nối đóng gọn
      guiLoi(res, err, "xuất");
    }
  });

  // Đợt 3 — ảnh khung vinh danh ĐÃ GHÉP HÌNH TÊN (canvas, hinh-ten.ts): chuyển nguyên luồng multipart
  // (anh + thongSo) lên web như /xuat — không đọc thân. Ra BanXem (URL đã đổi sang proxy).
  app.post("/api/video/du-an/:id/khung-ten", async (req, res) => {
    try {
      const id = kiemId(req.params.id);
      const kieu = String(req.headers["content-type"] || "");
      if (!/^multipart\/form-data;\s*boundary=/i.test(kieu)) throw loi("Ảnh khung phải gửi dạng multipart.", 400);
      const dai = req.headers["content-length"];
      if (dai === undefined) throw loi("Thiếu độ dài ảnh khung.", 411);
      const n = Number(dai);
      if (!Number.isFinite(n) || n <= 0) throw loi("Độ dài ảnh khung không hợp lệ.", 400);
      if (n > KHUNG_TEN_MAX) throw loi("Ảnh khung quá lớn (tối đa 8 MB).", 413);
      const r = await taiKhoan.goiTho(`${TIEN_TO_WEB}/du-an/${id}/khung-ten`, {
        method: "POST",
        body: req,
        duplex: "half",
        headers: { "content-type": kieu, "content-length": String(n) },
        hanMs: 120_000,
        signal: tinHieuNgat(res),
      });
      res.json(doiUrl(await jsonTuTho(r)));
    } catch (err) {
      if (err.status === 499) return;
      req.resume();
      guiLoi(res, err, "khung tên");
    }
  });

  // A — khởi tạo. Nhớ gia + gioiHan vào cai-dat để lần sau giao diện vẽ ngay rồi làm mới.
  app.get(
    "/api/video",
    boc("khởi tạo", async () => {
      try {
        const d = await taiKhoan.goi(TIEN_TO_WEB);
        try {
          caiDat.set(KHOA_KHOI_TAO, { gia: d.gia || {}, gioiHan: d.gioiHan || {}, luc: new Date().toISOString() });
        } catch {}
        return d;
      } catch (err) {
        if (err.status === 404) throw loi("Máy chủ chưa mở tính năng này — cập nhật sau.", 404, { ma: "chua-mo" });
        if (err.them?.mang) err.them = { ...err.them, nho: caiDat.get(KHOA_KHOI_TAO, null) };
        throw err;
      }
    }),
  );
  // Bảng giá + giới hạn lần đọc gần nhất (không gọi mạng) — để màn vẽ ngay khi mở.
  app.get("/api/video/nho", boc("nhớ", async () => ({ nho: caiDat.get(KHOA_KHOI_TAO, null) })));

  // B — sổ cái ví
  app.get("/api/video/vi", boc("ví", async () => taiKhoan.goi(TIEN_TO_WEB + "/vi")));

  // Giá trải nghiệm 10 ngày (Video User + AI của NPC) — web lib/kc/trai-nghiem.ts. POST = kích hoạt một lần.
  app.get("/api/video/trai-nghiem", boc("giá trải nghiệm", async () => taiKhoan.goi(TIEN_TO_WEB + "/trai-nghiem")));
  app.post("/api/video/trai-nghiem", docJson, boc("kích hoạt giá trải nghiệm", async () => taiKhoan.goi(TIEN_TO_WEB + "/trai-nghiem", { method: "POST", body: {} })));

  // E — danh sách dự án
  app.get("/api/video/du-an", boc("danh sách", async () => taiKhoan.goi(TIEN_TO_WEB + "/du-an")));

  // F — tạo dự án. KHÔNG tự thử lại: máy chủ không có khoá chống lặp, gửi lại = dự án thứ hai + giữ KC lần hai.
  app.post(
    "/api/video/du-an",
    docJson,
    boc("tạo dự án", async (req) => {
      const b = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
      const { boCuc: _bc, tenDoi: _td, logoDoiKey: _ld, ...than } = b;
      try {
        return await taiKhoan.goi(TIEN_TO_WEB + "/du-an", { method: "POST", body: than, hanMs: 60_000 });
      } catch (err) {
        if (err.them?.mang) throw loi("Không rõ dự án đã được tạo chưa — mở lại danh sách và kiểm tra trước khi bấm lại.", 504, { mang: true, ma: "khong-ro" });
        throw err;
      }
    }),
  );

  // G — xem một dự án
  app.get("/api/video/du-an/:id", boc("xem dự án", async (req) => taiKhoan.goi(`${TIEN_TO_WEB}/du-an/${kiemId(req.params.id)}`)));

  // H — hành động (danh sách trắng; "xuat" trên VPS bị chặn — app xuất bằng máy)
  app.post(
    "/api/video/du-an/:id",
    docJson,
    boc("hành động", async (req) => {
      const id = kiemId(req.params.id);
      const b = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
      const hd = String(b.hanhDong || "");
      if (hd === "xuat") throw loi("App xuất video bằng máy — dùng nút Xuất trong trình sửa.", 400);
      if (!HANH_DONG.has(hd)) throw loi("Hành động không hợp lệ.", 400);
      return taiKhoan.goi(`${TIEN_TO_WEB}/du-an/${id}`, { method: "POST", body: { ...b, hanhDong: hd }, hanMs: 60_000 });
    }),
  );

  // K — dữ liệu trình sửa
  app.get("/api/video/du-an/:id/sua", boc("trình sửa", async (req) => taiKhoan.goi(`${TIEN_TO_WEB}/du-an/${kiemId(req.params.id)}/trinh-sua`, { hanMs: 60_000 })));

  // C — tải ảnh lên (thân thô image/*)
  app.post(
    "/api/video/anh",
    docTho("image/*", "12mb", "Ảnh quá lớn (tối đa 12 MB)."),
    boc("tải ảnh", async (req, res) => {
      if (!Buffer.isBuffer(req.body)) throw loi("Chỉ nhận tệp ảnh (JPG, PNG, WebP…).", 415);
      if (!req.body.length) throw loi("Chưa có ảnh — chọn một tệp ảnh.", 400);
      const kieu = String(req.headers["content-type"] || "image/jpeg").split(";")[0].trim();
      const fd = new FormData();
      fd.append("anh", new Blob([req.body], { type: kieu }), tenTepTuHeader(req, "anh", kieu));
      const r = await taiKhoan.goiTho(TIEN_TO_WEB + "/anh", { method: "POST", body: fd, hanMs: 120_000, signal: tinHieuNgat(res) });
      return jsonTuTho(r);
    }),
  );

  // D — lấy ảnh + tên từ TikTok
  app.post(
    "/api/video/tiktok",
    docJson,
    boc("tiktok", async (req) => {
      const id = String(req.body?.id ?? "").trim().slice(0, 200);
      if (!id) throw loi("Nhập TikTok ID.", 400);
      return taiKhoan.goi(TIEN_TO_WEB + "/tiktok", { method: "POST", body: { id }, hanMs: 30_000 });
    }),
  );

  // I — tải nhạc riêng (thân thô audio/* hoặc video/webm)
  app.post(
    "/api/video/du-an/:id/nhac",
    docTho(["audio/*", "video/webm"], "20mb", "Tệp nhạc quá lớn (tối đa 20 MB)."),
    boc("tải nhạc", async (req, res) => {
      const id = kiemId(req.params.id);
      if (!Buffer.isBuffer(req.body)) throw loi("Chỉ nhận tệp âm thanh (mp3, m4a, aac, wav, ogg, opus, flac, webm).", 415);
      if (!req.body.length) throw loi("Chưa có tệp nhạc — chọn mp3, m4a, wav, ogg….", 400);
      const kieu = String(req.headers["content-type"] || "audio/mpeg").split(";")[0].trim();
      const fd = new FormData();
      fd.append("nhac", new Blob([req.body], { type: kieu }), tenTepTuHeader(req, "nhac", kieu));
      const r = await taiKhoan.goiTho(`${TIEN_TO_WEB}/du-an/${id}/nhac`, { method: "POST", body: fd, hanMs: 120_000, signal: tinHieuNgat(res) });
      return jsonTuTho(r);
    }),
  );

  // I' — nhạc chọn ở wizard (21-11), TRƯỚC khi có dự án → web /nhac (khoá studio/<tài khoản>/nhac/…).
  app.post(
    "/api/video/nhac",
    docTho(["audio/*", "video/webm"], "20mb", "Tệp nhạc quá lớn (tối đa 20 MB)."),
    boc("tải nhạc", async (req, res) => {
      if (!Buffer.isBuffer(req.body)) throw loi("Chỉ nhận tệp âm thanh (mp3, m4a, aac, wav, ogg, opus, flac, webm).", 415);
      if (!req.body.length) throw loi("Chưa có tệp nhạc — chọn mp3, m4a, wav, ogg….", 400);
      const kieu = String(req.headers["content-type"] || "audio/mpeg").split(";")[0].trim();
      const fd = new FormData();
      fd.append("nhac", new Blob([req.body], { type: kieu }), tenTepTuHeader(req, "nhac", kieu));
      const r = await taiKhoan.goiTho(`${TIEN_TO_WEB}/nhac`, { method: "POST", body: fd, hanMs: 120_000, signal: tinHieuNgat(res) });
      return jsonTuTho(r);
    }),
  );

  // L — tệp (proxy luồng + Range + cache)
  app.get("/api/video/tep/*key", (req, res) => {
    tep(req, res).catch((err) => guiLoi(res, err, "tệp"));
  });

  // Xoá cache tệp
  app.delete(
    "/api/video/cache",
    boc("xoá cache", async () => {
      xoaCache();
      chuDaKiem = null;
      return { ok: true };
    }),
  );

  // Mọi /api/video/* khác
  app.use("/api/video", (_req, res) => res.status(404).json({ loi: "Không tìm thấy." }));
}

// Gọi từ index.js khi đăng xuất / đăng nhập tài khoản khác.
function xoaCacheTaiKhoan() {
  xoaCache();
  chuDaKiem = null;
}

module.exports = { gan, xoaCache: xoaCacheTaiKhoan, doiUrl };
