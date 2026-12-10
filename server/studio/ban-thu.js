// Bản thử (12-11-2026, đợt "Cửa hàng làm trang chủ").
//
// Người mua bấm "Thử" ở Cửa hàng → Studio xin web đường tải GÓI THỬ (POST /api/app/fx/thu — không trừ KC,
// không ghi lượt mua), tải về, mở ra thành một bộ tạm `banthu-<8 hex>` NGAY TRONG thư mục bộ (lớp phủ OBS nạp
// ảnh qua /bo-hieu-ung/<id>/<tệp>, dtg.chay cần docBo) rồi chạy trên OBS. Gói thử do tác giả đóng lúc đăng bán:
// ảnh thu nhỏ ≤ 256 px, có chữ "BẢN THỬ · GumballZ" chạy chéo, cờ `laBanThu: true` trong bo.json.
//
// Bản thử chỉ để CHẠY: ẩn khỏi mọi danh sách, không sửa / xuất / đăng bán / gắn quà được (middleware 409 trong
// index.js), không gọi được qua /chay/<id>. Tự xoá sau 15 phút, khi khởi động app, và khi đã mua + tải bản đầy đủ.
//
// Hai phần:
//   1. Quản lý bản thử trên máy người mua  → taoQuanLy(...)
//   2. Đóng gói bản thử lúc tác giả đăng bán → dongGoiBanThu(...)
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const goi = require("./goi-fx");

const RE_ID = /^banthu-[0-9a-f]{8}$/;
const HAN_MS = 15 * 60 * 1000;
const GOI_THU_TOI_DA = 15 * 1024 * 1024;
const ANH_THU_TOI_DA = 512 * 1024;
const DUOI_ANH = /\.(png|svg|webp|gif|jpe?g)$/i;

const loi = (thongBao, status = 400, them = {}) => Object.assign(new Error(thongBao), { status, them });

// ---------------------------------------------------------------------------
// 1. Quản lý bản thử trên máy
// ---------------------------------------------------------------------------
// ctx: { THU_MUC_BO, io, lamSachBo, ghiBo, goiCho, chay(bo) → kết quả dtg.chay, canPlugin(bo) → [id plugin] }
function taoQuanLy(ctx) {
  const { THU_MUC_BO, io } = ctx;
  const thuMuc = (id) => path.join(THU_MUC_BO, id);

  function docTho(id) {
    try {
      return JSON.parse(fs.readFileSync(path.join(thuMuc(id), "bo.json"), "utf8"));
    } catch {
      return null;
    }
  }
  // Một bộ là bản thử khi id đúng dạng VÀ bo.json có `banThu`.
  function laBanThu(id) {
    if (!RE_ID.test(String(id || ""))) return false;
    const b = docTho(id);
    return !!(b && b.banThu && typeof b.banThu === "object");
  }
  function dsBanThu() {
    let ds = [];
    try {
      ds = fs.readdirSync(THU_MUC_BO).filter((x) => RE_ID.test(x));
    } catch {}
    return ds.map((id) => ({ id, bo: docTho(id) }));
  }
  function xoa(id, boId) {
    try {
      fs.rmSync(thuMuc(id), { recursive: true, force: true });
    } catch (err) {
      console.warn("[ban-thu] không xoá được", id, err.message);
      return false;
    }
    io?.emit("ban-thu-het", { id, boId: boId || null });
    return true;
  }
  // Không id → xoá MỌI bản thử. Có id → chỉ bản đó (phải đúng là bản thử).
  function don(id) {
    let n = 0;
    for (const x of dsBanThu()) {
      if (id && x.id !== id) continue;
      // Thư mục đúng dạng tên mà không có bo.json = bản thử ghi dở (app tắt giữa chừng) → cũng dọn.
      if (x.bo && !x.bo.banThu) continue;
      if (xoa(x.id, x.bo?.banThu?.boId)) n++;
    }
    return n;
  }
  function donHetHan() {
    const bayGio = Date.now();
    let n = 0;
    for (const x of dsBanThu()) {
      if (!x.bo?.banThu) continue;
      const het = Date.parse(x.bo.banThu.het);
      if (!Number.isFinite(het) || het <= bayGio) if (xoa(x.id, x.bo.banThu.boId)) n++;
    }
    return n;
  }
  function donTheoBoId(boId) {
    let n = 0;
    for (const x of dsBanThu()) if (x.bo?.banThu?.boId === boId && xoa(x.id, boId)) n++;
    return n;
  }
  // Bản thử còn hạn của một bộ chợ (nếu có).
  function timConHan(boId) {
    const bayGio = Date.now();
    for (const x of dsBanThu()) {
      const bt = x.bo?.banThu;
      if (bt && bt.boId === boId && Date.parse(bt.het) > bayGio) return x.bo;
    }
    return null;
  }

  async function chayBanThu(bo, dungLai) {
    const kq = await ctx.chay(bo);
    return {
      id: bo.id,
      ten: bo.ten,
      het: bo.banThu.het,
      coObs: kq?.coObs ?? false,
      loiObs: kq?.loiObs || null,
      ...(kq?.boQua ? { boQua: kq.boQua } : {}),
      ...(kq?.xepHang ? { xepHang: kq.xepHang } : {}),
      canPlugin: ctx.canPlugin(bo),
      dungLai,
    };
  }

  const dangTai = new Map(); // boId → Promise (hai cú bấm "Thử" liền nhau chỉ tải một lần)
  async function taiVaMo(boId) {
    let q;
    try {
      q = await ctx.goiCho("/api/app/fx/thu", { method: "POST", body: { boId } });
    } catch (err) {
      // Web: 404 cho MỌI trường hợp không thử được (không có / chưa duyệt / bị chặn / không có bản thử).
      // Web cũ chưa có đường này cũng trả 404.
      if (err.status === 404) throw loi("Hiệu ứng này chưa có bản thử — xem ảnh / clip để biết nó chạy ra sao.", 404, { ma: "khong-co-ban-thu" });
      throw err;
    }
    if (!/^https?:\/\//i.test(String(q?.url || ""))) throw loi("Máy chủ không trả đường tải bản thử — thử lại sau.", 502);
    if (Number(q.dungLuong) > GOI_THU_TOI_DA) throw loi("Bản thử nặng quá 15 MB, không tải được.", 413);
    let r;
    try {
      r = await fetch(q.url, { signal: AbortSignal.timeout(120000) });
    } catch {
      throw loi("Tải bản thử bị đứt giữa chừng — kiểm tra mạng rồi thử lại.", 502);
    }
    if (!r.ok) throw loi("Kho lưu trữ không trả bản thử (mã " + r.status + ") — thử lại sau.", 502);
    if (Number(r.headers.get("content-length") || 0) > GOI_THU_TOI_DA) throw loi("Bản thử nặng quá 15 MB, không tải được.", 413);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > GOI_THU_TOI_DA) throw loi("Bản thử nặng quá 15 MB, không tải được.", 413);
    let mo;
    try {
      mo = goi.moGoi(buf);
    } catch (err) {
      throw loi("Bản thử bị hỏng: " + err.message, 400, { ma: "goi-hong" });
    }
    if (mo.bo?.laBanThu !== true) throw loi("Gói tải về không phải bản thử — báo GumballZ giúp.", 400, { ma: "goi-hong" });

    let id;
    do id = "banthu-" + crypto.randomBytes(4).toString("hex");
    while (fs.existsSync(thuMuc(id)));
    const tm = thuMuc(id);
    try {
      fs.mkdirSync(tm, { recursive: true });
      for (const [ten, du] of mo.tep) fs.writeFileSync(path.join(tm, ten), du);
      const luc = new Date();
      const { mau: _m, daDuyet: _d, nguonCho: _n, ...goc } = mo.bo;
      const sach = ctx.lamSachBo(id, goc); // lamSachBo bỏ banThu / laBanThu do gói tự ghi
      const bo = {
        ...sach,
        id,
        ten: `${String(goc.ten || "Hiệu ứng").slice(0, 70)} (bản thử)`,
        mau: false,
        banThu: { boId, het: new Date(luc.getTime() + HAN_MS).toISOString(), luc: luc.toISOString() },
      };
      ctx.ghiBo(bo); // bo.json ghi SAU CÙNG: chưa có nó thì thư mục chỉ là bản ghi dở (lần khởi động sau dọn)
      return bo;
    } catch (err) {
      fs.rmSync(tm, { recursive: true, force: true });
      if (err.status) throw loi(err.message, 400, { ma: "goi-hong" });
      throw err;
    }
  }

  async function thu(boId) {
    boId = String(boId || "").trim();
    if (!boId) throw loi("Thiếu mã hiệu ứng");
    const co = timConHan(boId);
    if (co) return chayBanThu(co, true);
    if (!dangTai.has(boId)) {
      const p = taiVaMo(boId).finally(() => dangTai.delete(boId));
      dangTai.set(boId, p);
    }
    const bo = await dangTai.get(boId);
    return chayBanThu(bo, false);
  }

  async function chayLai(id) {
    const bo = laBanThu(id) ? docTho(id) : null;
    if (!bo || !(Date.parse(bo.banThu.het) > Date.now())) {
      if (bo) xoa(id, bo.banThu.boId);
      throw loi("Bản thử đã hết hạn — bấm “Thử” lại để tải bản mới.", 404, { ma: "het-han-thu" });
    }
    return chayBanThu(bo, true);
  }

  function gan(app, { boc }) {
    app.post("/api/thu", boc(async (req) => thu(req.body?.boId)));
    app.post("/api/thu/don", boc(async (req) => {
      const id = req.body?.id ? String(req.body.id) : null;
      return { ok: true, daXoa: don(id) };
    }));
    app.post("/api/thu/:id/chay", boc(async (req) => chayLai(String(req.params.id))));
  }

  function khoiDong() {
    const n = don(null);
    if (n) console.log(`[ban-thu] đã dọn ${n} bản thử còn sót`);
    setInterval(() => {
      try {
        donHetHan();
      } catch (err) {
        console.warn("[ban-thu] dọn bản hết hạn:", err.message);
      }
    }, 60_000).unref();
  }

  return { laBanThu, don, donHetHan, donTheoBoId, thu, chayLai, gan, khoiDong };
}

// ---------------------------------------------------------------------------
// 2. Đóng gói bản thử lúc đăng bán
// ---------------------------------------------------------------------------
// Ảnh đem vào bản thử: mọi tệp ảnh bộ đang dùng (ảnh món đồ + ảnh nền) — giao diện thu nhỏ bằng canvas.
function anhCanThu(bo) {
  return goi.tepDangDung(bo).filter((t) => DUOI_ANH.test(t));
}

function docAnhThu(dataUrl) {
  const m = /^data:image\/(webp|png);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ""));
  if (!m) return null;
  const du = Buffer.from(m[2], "base64");
  if (du.length < 20 || du.length > ANH_THU_TOI_DA) return null;
  if (m[1] === "png" && du.readUInt32BE(0) !== 0x89504e47) return null;
  if (m[1] === "webp" && !(du.subarray(0, 4).toString("latin1") === "RIFF" && du.subarray(8, 12).toString("latin1") === "WEBP")) return null;
  return { du, duoi: m[1] };
}

// thuMucBo: thư mục bộ thật · bo: bo.json · anh: { "<tên tệp gốc>": dataURL } · thoiLuongMs: độ dài bộ.
// Trả { du: Buffer } hoặc { canhBao } (không làm được bản thử — đăng bán vẫn tiếp).
function dongGoiBanThu(thuMucBo, bo, anh, thoiLuongMs) {
  if (!anh || typeof anh !== "object" || Array.isArray(anh)) return { canhBao: "Không kèm được bản thử: thiếu ảnh thu nhỏ." };
  const can = anhCanThu(bo);
  const la = Object.keys(anh).filter((k) => !can.includes(k));
  if (la.length) return { canhBao: "Không kèm được bản thử: có ảnh lạ không thuộc hiệu ứng (" + la.slice(0, 3).join(", ") + ")." };
  const doiTen = new Map();
  const anhDoc = [];
  for (let i = 0; i < can.length; i++) {
    const a = docAnhThu(anh[can[i]]);
    if (!a) return { canhBao: `Không kèm được bản thử: ảnh thu nhỏ của “${can[i]}” thiếu hoặc hỏng (cần PNG/WEBP, tối đa 512 KB).` };
    const ten = `thu-${i + 1}.${a.duoi}`;
    doiTen.set(can[i], ten);
    anhDoc.push([ten, a.du]);
  }

  const tam = fs.mkdtempSync(path.join(os.tmpdir(), "gumballz-ban-thu-"));
  try {
    for (const [ten, du] of anhDoc) fs.writeFileSync(path.join(tam, ten), du);
    const boThu = goi.boDeBan(bo);
    boThu.elements = (boThu.elements || []).map((e) => (e.anh ? { ...e, anh: doiTen.get(e.anh) || null } : e));
    boThu.tracks = (boThu.tracks || []).map((t) => (t.loai === "nen" && t.anh ? { ...t, anh: doiTen.get(t.anh) || null } : { ...t }));
    // Âm thanh riêng: chép nguyên (nặng quá thì thay bằng tiếng có sẵn ở dưới).
    for (const t of goi.tepDangDung(boThu)) {
      if (DUOI_ANH.test(t)) continue;
      const nguon = path.join(thuMucBo, t);
      if (fs.existsSync(nguon)) fs.copyFileSync(nguon, path.join(tam, t));
    }
    // Hình mờ: chữ chạy chéo ở ba hàng, suốt thời lượng bộ.
    const het = Math.max((Number(thoiLuongMs) || 0) / 1000, 1);
    boThu.elements.push({ id: "gumballz-ban-thu", ten: "Hình mờ bản thử", chu: "BẢN THỬ · GumballZ", mau: "#ffffff", vien: "#000000", kichThuoc: 0.2 });
    for (const y of [0.25, 0.5, 0.75]) {
      const kf = (t) => ({ t, x: 0.5, y, xoay: -18, scale: 1, opacity: 0.5 });
      boThu.tracks.push({ loai: "overlay", element: "gumballz-ban-thu", keyframes: [kf(0), kf(het)] });
    }
    boThu.laBanThu = true;

    let du = goi.dongGoi(tam, boThu, { deBan: true });
    if (du.length > GOI_THU_TOI_DA) {
      for (const t of boThu.tracks) if (t.viec === "am-thanh" && t.am && !goi.AM_CO_SAN.has(t.am)) t.am = "bop";
      du = goi.dongGoi(tam, boThu, { deBan: true });
    }
    if (du.length > GOI_THU_TOI_DA) return { canhBao: `Không kèm được bản thử: gói thử nặng ${(du.length / 1048576).toFixed(1)} MB (tối đa 15 MB).` };
    return { du };
  } catch (err) {
    return { canhBao: "Không kèm được bản thử: " + err.message };
  } finally {
    fs.rmSync(tam, { recursive: true, force: true });
  }
}

module.exports = { taoQuanLy, dongGoiBanThu, anhCanThu, RE_ID, HAN_MS, GOI_THU_TOI_DA };
