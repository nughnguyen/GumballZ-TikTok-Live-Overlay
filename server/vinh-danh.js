// Khung vinh danh (26-10-2026, Claude, theo yêu cầu chủ).
//
// Một "thẻ" = một khung avatar chuyển động + tên + dòng chữ dưới khung (nhãn tự
// đặt, hoặc số xu đã thả), hiện trên một Browser Source riêng:
//   /gumballz/vinhdanh.live?the=<id>   — đúng một thẻ (đặt chỗ trong OBS)
//   /gumballz/vinhdanh.live            — mọi thẻ đang bật, xếp thành hàng
//
// Hai chế độ cho mỗi thẻ:
//   • Tự động — người đứng hạng N theo xu: trong buổi live này ("phien"), tuần
//     này hay tháng này (hai kỳ sau đọc từ sổ xu Top 1–4 — server/so-xu.js).
//   • Bằng tay — gõ @ID TikTok. Ảnh / tên lấy từ những người app đã thấy (tặng
//     quà, vào phòng) hoặc từ sổ xu; chưa thấy thì hiện @ID với ảnh trống cho tới
//     khi họ xuất hiện trong phòng.
//
// Khung: ba khung Top hoàng gia vẽ bằng canvas có sẵn (likeboard/top-frames),
// cộng mọi thư mục trong public/vinh-danh/khung/<ma>/ có khung.json — chỗ thả bộ
// khung mới (ChatGPT thiết kế) vào mà không phải sửa mã. Xem README ở đó.
const fs = require("fs");
const path = require("path");
const { EventEmitter } = require("events");

const KHOA_CAU_HINH = "vinh_danh";
const KHOA_PHIEN = "vinh_danh_phien";
const THU_MUC_KHUNG = path.join(__dirname, "..", "public", "vinh-danh", "khung");
const TOI_DA_THE = 8;
const NGUON = ["phien", "tuan", "thang"];
// Phòng im lâu chừng này rồi mới kết nối lại = buổi live mới (cùng số với lop-phu.js).
const PHIEN_MOI_SAU_MS = 15 * 60 * 1000;

const KHUNG_CO_SAN = [
  { ma: "hoang-gia-1", ten: "Hoàng gia · Vàng Ruby", loai: "top-frames", hang: 1 },
  { ma: "hoang-gia-2", ten: "Hoàng gia · Bạc Sapphire", loai: "top-frames", hang: 2 },
  { ma: "hoang-gia-3", ten: "Hoàng gia · Đồng Amber", loai: "top-frames", hang: 3 },
];

const chuoi = (v, max) => String(v ?? "").trim().slice(0, max);
const chuanId = (v) => chuoi(v, 60).replace(/^@+/, "").toLowerCase();
const soNguyen = (v, min, max, macDinh) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : macDinh;
};
const laAnh = (v) => (typeof v === "string" && /^https?:\/\//i.test(v) ? v.slice(0, 800) : null);
const taoMa = () => "vd" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function theMacDinh(hang) {
  return {
    id: `top${hang}`,
    ten: `Top ${hang}`,
    bat: true,
    cheDo: "tu-dong",
    nguon: "phien",
    hang,
    tiktokId: "",
    tenHien: "",
    nhan: `TOP ${hang}`,
    duoi: "xu", // "xu" = số xu đã thả · "nhan" = chữ tự đặt · "ca-hai"
    // Ba khung ChatGPT (26-10-2026) cho Top 1–3; thiếu thư mục thì lamSachThe tự lùi về khung hoàng gia.
    khung: ["hoa-long-de-vuong", "thien-than-bach-kim", "hac-ung-hoang-kim"][hang - 1] || "tu-phuong-ma-thuat",
    boCuc: "doc", // "doc": tên dưới khung · "ngang": tên bên phải khung
    co: 100,
  };
}

function cauHinhMacDinh() {
  return { bat: true, the: [1, 2, 3].map(theMacDinh) };
}

class VinhDanh extends EventEmitter {
  constructor({ settings, soXu, bayGio = () => Date.now() }) {
    super();
    this.settings = settings;
    this.soXu = soXu;
    this.bayGio = bayGio;
    this.config = cauHinhMacDinh();
    // Xu trong buổi live: khoá người → { ten, id, userId, avatar, xu, luc }.
    this.phien = new Map();
    this.lanCuoi = 0;
    // Người app đã thấy (tặng quà / vào phòng): @id → { ten, avatar, userId }.
    this.daThay = new Map();
    this.henPhat = null;
    this.henGhi = null;
    this.nap();
  }

  nap() {
    try {
      const cfg = JSON.parse(this.settings.get(KHOA_CAU_HINH) || "null");
      if (cfg && typeof cfg === "object") this.config = this.lamSach(cfg);
    } catch {}
    try {
      const p = JSON.parse(this.settings.get(KHOA_PHIEN) || "null");
      if (p && Array.isArray(p.nguoi)) {
        this.lanCuoi = Number(p.lanCuoi) || 0;
        for (const n of p.nguoi.slice(0, 500)) {
          if (!n?.khoa) continue;
          this.phien.set(String(n.khoa), { ten: chuoi(n.ten, 60), id: chuanId(n.id), userId: n.userId ? String(n.userId) : null, avatar: laAnh(n.avatar), xu: Math.max(0, Number(n.xu) || 0), luc: Number(n.luc) || 0 });
          this.ghiDaThay(n);
        }
      }
    } catch {}
    // Mở app sau khi buổi trước đã khép hẳn: đừng chiếu Top của hôm qua.
    if (this.lanCuoi && this.bayGio() - this.lanCuoi > PHIEN_MOI_SAU_MS) this.phien.clear();
  }

  dsKhung() {
    const ds = [...KHUNG_CO_SAN];
    let thuMuc = [];
    try {
      thuMuc = fs.readdirSync(THU_MUC_KHUNG, { withFileTypes: true }).filter((d) => d.isDirectory());
    } catch {}
    for (const d of thuMuc) {
      try {
        const k = JSON.parse(fs.readFileSync(path.join(THU_MUC_KHUNG, d.name, "khung.json"), "utf8"));
        if (!k?.anh || !k?.lo) continue;
        const duong = (f) => `/vinh-danh/khung/${encodeURIComponent(d.name)}/${encodeURIComponent(f)}`;
        // Khung nhiều lớp (vòng, cánh, vương miện, đế — cùng cỡ, chồng khớp nhau):
        // trang OBS cho từng lớp chuyển động riêng quanh tâm `tam`.
        const lop = Array.isArray(k.lop)
          ? k.lop
              .filter((l) => l?.anh)
              .slice(0, 8)
              .map((l) => ({ anh: duong(l.anh), chuyen: chuoi(l.chuyen, 20), tam: Array.isArray(l.tam) ? [Number(l.tam[0]) || 0, Number(l.tam[1]) || 0] : null }))
          : [];
        ds.push({
          ma: d.name,
          ten: chuoi(k.ten || d.name, 60),
          // "v3" (Codex 27-10-2026): ảnh hoàn chỉnh PNG + SVGA cùng canvas, bảng tên
          // vẽ sẵn trong khung, ô chữ động `oTen` (imageKey "name" trong SVGA).
          loai: k.loai === "v3" && k.svga ? "v3" : lop.length ? "lop" : "anh",
          anh: duong(k.anh),
          svga: k.svga ? duong(k.svga) : null,
          oTen: k.oTen ? { x: Number(k.oTen.x) || 0, y: Number(k.oTen.y) || 0, rong: Number(k.oTen.rong) || 0, cao: Number(k.oTen.cao) || 0, imageKey: chuoi(k.oTen.imageKey || "name", 30), mau: /^#[0-9a-f]{3,8}$/i.test(k.oTen.mau || "") ? k.oTen.mau : null, vien: /^#[0-9a-f]{3,8}$/i.test(k.oTen.vien || "") ? k.oTen.vien : null, minFont: Number(k.oTen.minFont) > 0 ? Number(k.oTen.minFont) : null, haiDong: k.oTen.haiDong === true } : null,
          lop,
          mau: ["vang", "bac", "dong", "hong", "do", "den", "tim"].includes(k.mau) ? k.mau : null,
          xemTruoc: k.xemTruoc ? duong(k.xemTruoc) : null,
          // Đáy phần có hình (px canvas): dòng xu dưới khung bám vào đây, không treo xa.
          day: Number(k.day) > 0 ? Number(k.day) : null,
          rong: Number(k.rong) || 512,
          cao: Number(k.cao) || 512,
          lo: { cx: Number(k.lo.cx) || 0, cy: Number(k.lo.cy) || 0, r: Number(k.lo.r) || 0 },
        });
      } catch {}
    }
    return ds;
  }

  lamSachThe(t, cu = {}) {
    const ma = new Set(this.dsKhung().map((k) => k.ma));
    const g = { ...theMacDinh(1), ...cu, ...t };
    return {
      id: chuoi(g.id, 40) || taoMa(),
      ten: chuoi(g.ten, 40) || "Thẻ",
      bat: g.bat !== false,
      cheDo: g.cheDo === "tay" ? "tay" : "tu-dong",
      nguon: NGUON.includes(g.nguon) ? g.nguon : "phien",
      hang: soNguyen(g.hang, 1, 10, 1),
      tiktokId: chuanId(g.tiktokId),
      tenHien: chuoi(g.tenHien, 40),
      nhan: chuoi(g.nhan, 30),
      duoi: ["xu", "nhan", "ca-hai", "khong"].includes(g.duoi) ? g.duoi : "xu",
      khung: ma.has(g.khung) ? g.khung : "hoang-gia-1",
      boCuc: g.boCuc === "ngang" ? "ngang" : "doc",
      co: soNguyen(g.co, 40, 250, 100),
      // Khung V3: "dong" = phát SVGA (ánh lấp lánh), "tinh" = ảnh PNG. Cùng bố cục.
      kieuKhung: g.kieuKhung === "tinh" ? "tinh" : "dong",
    };
  }

  lamSach(cfg) {
    const the = Array.isArray(cfg.the) ? cfg.the.slice(0, TOI_DA_THE).map((t) => this.lamSachThe(t)) : cauHinhMacDinh().the;
    const daCo = new Set();
    for (const t of the) {
      while (daCo.has(t.id)) t.id = taoMa();
      daCo.add(t.id);
    }
    return { bat: cfg.bat !== false, the };
  }

  // Thay cả cấu hình, hoặc { the: { id, ...thayDoi } } để sửa một thẻ.
  setConfig(moi = {}) {
    if (moi.the && !Array.isArray(moi.the)) {
      const i = this.config.the.findIndex((t) => t.id === moi.the.id);
      if (i < 0) return { loi: "Không có thẻ này" };
      this.config.the[i] = this.lamSachThe({ ...moi.the, id: this.config.the[i].id }, this.config.the[i]);
    } else {
      this.config = this.lamSach({ ...this.config, ...moi });
    }
    this.settings.set(KHOA_CAU_HINH, JSON.stringify(this.config));
    this.phatNgay();
    return this.getState();
  }

  themThe() {
    if (this.config.the.length >= TOI_DA_THE) return { loi: `Tối đa ${TOI_DA_THE} thẻ` };
    const hang = this.config.the.length + 1;
    this.config.the.push(this.lamSachThe({ ...theMacDinh(Math.min(10, hang)), id: taoMa(), ten: `Thẻ ${hang}` }));
    this.settings.set(KHOA_CAU_HINH, JSON.stringify(this.config));
    this.phatNgay();
    return this.getState();
  }

  xoaThe(id) {
    this.config.the = this.config.the.filter((t) => t.id !== id);
    this.settings.set(KHOA_CAU_HINH, JSON.stringify(this.config));
    this.phatNgay();
    return this.getState();
  }

  // ---------- Dữ liệu từ buổi live ----------

  ghiDaThay(n) {
    const id = chuanId(n?.id || n?.uniqueId);
    if (!id) return;
    const cu = this.daThay.get(id) || {};
    this.daThay.delete(id);
    this.daThay.set(id, { ten: chuoi(n.ten, 60) || cu.ten || "", avatar: laAnh(n.avatar) || cu.avatar || null, userId: n.userId ? String(n.userId) : cu.userId || null });
    if (this.daThay.size > 5000) this.daThay.delete(this.daThay.keys().next().value);
  }

  // Sự kiện từ index.js ("event"): chỉ quà thật.
  nhanSuKien(evt) {
    if (evt?.type !== "gift" || evt.meta?.thu) return;
    const m = evt.meta || {};
    const xu = (Number(m.diamonds) || 0) * Math.max(1, Number(m.repeatCount) || 1);
    const id = chuanId(m.uniqueId);
    const khoa = m.userId ? String(m.userId) : id ? "@" + id : chuoi(evt.user, 60);
    if (!khoa) return;
    const cu = this.phien.get(khoa) || { ten: "", id, userId: m.userId ? String(m.userId) : null, avatar: null, xu: 0, luc: 0 };
    cu.ten = chuoi(evt.user, 60) || cu.ten;
    if (id) cu.id = id;
    cu.avatar = laAnh(m.avatar) || cu.avatar;
    cu.xu += xu || 0;
    cu.luc = this.bayGio();
    this.phien.set(khoa, cu);
    this.lanCuoi = cu.luc;
    this.ghiDaThay({ id, ten: cu.ten, avatar: cu.avatar, userId: cu.userId });
    this.henPhatDoi();
  }

  // Người vào phòng (tiktokConnection "member"): chỉ để có ảnh / tên cho thẻ tay.
  nhanVaoPhong(nx) {
    if (!nx) return;
    this.ghiDaThay({ id: nx.id, ten: nx.ten, avatar: nx.avatar, userId: nx.userId });
    const id = chuanId(nx.id);
    if (id && this.config.the.some((t) => t.bat && t.cheDo === "tay" && t.tiktokId === id)) this.henPhatDoi();
  }

  // Kết nối được phòng (mỗi lần, kể cả nối lại): im quá lâu thì là buổi mới.
  batDauPhien() {
    const bayGio = this.bayGio();
    if (this.lanCuoi && bayGio - this.lanCuoi > PHIEN_MOI_SAU_MS && this.phien.size) {
      this.phien.clear();
      this.henPhatDoi();
    }
    this.lanCuoi = bayGio;
  }

  conSong() {
    this.lanCuoi = this.bayGio();
  }

  datLaiPhien() {
    this.phien.clear();
    this.phatNgay();
    return this.getState();
  }

  topPhien(n = 10) {
    return [...this.phien.values()]
      .filter((x) => x.xu > 0)
      .sort((a, b) => b.xu - a.xu || a.luc - b.luc)
      .slice(0, n)
      .map((x) => ({ ten: x.ten, id: x.id, avatar: x.avatar, xu: x.xu }));
  }

  topCua(nguon, n = 10) {
    if (nguon === "phien" || !this.soXu) return this.topPhien(n);
    try {
      return this.soXu.top(nguon, n).map((r) => ({ ten: r.ten || r.id || "", id: chuanId(r.id), avatar: r.avatar, xu: r.xu }));
    } catch {
      return [];
    }
  }

  xuCua(id, nguon) {
    if (!id) return 0;
    if (nguon === "phien" || !this.soXu) {
      for (const x of this.phien.values()) if (x.id === id) return x.xu;
      return 0;
    }
    const userId = this.daThay.get(id)?.userId;
    try {
      return Math.max(this.soXu.tong({ userId, id }, nguon), userId ? this.soXu.tong({ id }, nguon) : 0);
    } catch {
      return 0;
    }
  }

  // Người đang lên thẻ này, hoặc null (Top chưa đủ người / chưa gõ @ID).
  nguoiCua(t) {
    if (t.cheDo === "tay") {
      if (!t.tiktokId) return null;
      const thay = this.daThay.get(t.tiktokId);
      let ten = thay?.ten;
      let avatar = thay?.avatar;
      if (!avatar && this.soXu?.timTheoId) {
        const r = this.soXu.timTheoId(t.tiktokId);
        if (r) {
          ten = ten || r.ten;
          avatar = r.avatar;
        }
      }
      return { ten: t.tenHien || ten || "@" + t.tiktokId, id: t.tiktokId, avatar: avatar || null, xu: this.xuCua(t.tiktokId, t.nguon), hang: null };
    }
    const n = this.topCua(t.nguon, t.hang)[t.hang - 1];
    return n ? { ...n, ten: t.tenHien || n.ten, hang: t.hang } : null;
  }

  getState() {
    return {
      config: this.config,
      khung: this.dsKhung(),
      the: this.config.the.map((t) => ({ ...t, nguoi: this.nguoiCua(t) })),
    };
  }

  henPhatDoi() {
    if (this.henPhat) return;
    this.henPhat = setTimeout(() => {
      this.henPhat = null;
      this.phatNgay();
    }, 1000);
    this.henPhat.unref?.();
    this.henGhiPhien();
  }

  phatNgay() {
    clearTimeout(this.henPhat);
    this.henPhat = null;
    this.emit("update", this.getState());
    this.henGhiPhien();
  }

  henGhiPhien() {
    if (this.henGhi) return;
    this.henGhi = setTimeout(() => {
      this.henGhi = null;
      try {
        const nguoi = [...this.phien.entries()]
          .sort((a, b) => b[1].xu - a[1].xu)
          .slice(0, 500)
          .map(([khoa, n]) => ({ khoa, ...n }));
        this.settings.set(KHOA_PHIEN, JSON.stringify({ lanCuoi: this.lanCuoi, nguoi }));
      } catch {}
    }, 3000);
    this.henGhi.unref?.();
  }
}

VinhDanh.KHUNG_CO_SAN = KHUNG_CO_SAN;
VinhDanh.PHIEN_MOI_SAU_MS = PHIEN_MOI_SAU_MS;
module.exports = VinhDanh;
