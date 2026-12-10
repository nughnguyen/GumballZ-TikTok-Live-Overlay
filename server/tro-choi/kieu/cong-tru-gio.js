// Kiểu "Cộng / trừ giờ" (18-11-2026, chủ): mỗi món quà cộng hoặc trừ một số giây, nhân theo số lượng.
// Quà cộng lúc đang nghỉ thì mở màn; quà trừ lúc nghỉ thì bỏ qua. Về 0 = hết màn.
// Ví dụ: "Nhốt idol" (cảnh lồng sắt suốt lúc đếm), "Đóng băng" (bộ FX băng lặp lại), "Phạt hát"…
const TOI_DA_QUA = 40;
const TOI_DA_GIAY_MOT_MON = 3600;

const chuoi = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const soNguyen = (v, min, max, md) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : md;
};
const anhHopLe = (v) => {
  const s = chuoi(v, 800);
  return /^https?:\/\//i.test(s) ? s : null;
};
const taoMa = () => "q" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function lamSachQua(q) {
  if (!q || typeof q !== "object") return null;
  const maQua = chuoi(String(q.maQua ?? ""), 40) || null;
  const ten = chuoi(q.ten, 80);
  if (!maQua && !ten) return null;
  return {
    id: chuoi(String(q.id ?? ""), 32).replace(/[^a-z0-9_-]/gi, "") || taoMa(),
    maQua,
    ten,
    anh: anhHopLe(q.anh),
    kc: Number.isFinite(Number(q.kc)) && q.kc !== null && q.kc !== "" ? Number(q.kc) : null,
    giay: soNguyen(q.giay, -TOI_DA_GIAY_MOT_MON, TOI_DA_GIAY_MOT_MON, 0),
  };
}

const giayGon = (g) => {
  const a = Math.abs(g);
  const chu = a >= 60 && a % 60 === 0 ? `${a / 60} phút` : a >= 60 ? `${Math.floor(a / 60)}:${String(a % 60).padStart(2, "0")}` : `${a}s`;
  return (g > 0 ? "+" : "−") + chu;
};

module.exports = {
  id: "cong-tru-gio",
  ten: "Cộng / trừ giờ",
  bieuTuong: "⏱️",
  moTa: "Quà mở màn và cộng thêm giờ, quà khác trừ bớt giờ. Hết giờ là hết hiệu ứng — nhốt lồng, đóng băng, phạt…",

  macDinh: () => ({ qua: [] }),

  lamSach(p = {}, cu = {}) {
    return {
      qua: Array.isArray(p.qua) ? p.qua.slice(0, TOI_DA_QUA).map(lamSachQua).filter(Boolean) : cu.qua || [],
    };
  },

  nhanQua(ctx, qua) {
    const luat = ctx.khopQua(ctx.cfg.qua.filter((q) => q.giay), qua);
    if (!luat) return;
    const giay = luat.giay * qua.soMon;
    const info = { nguoi: qua.nguoi, avatar: qua.avatar, qua: qua.ten || luat.ten, anh: luat.anh || qua.anh || null, soMon: qua.soMon, nguon: qua.thu ? "thu" : "qua" };
    if (ctx.dangChay()) ctx.doiGio(giay, info);
    else if (giay > 0) ctx.moMan(giay, info);
  },

  hienThi(cfg) {
    const luat = cfg.qua
      .filter((q) => q.giay)
      .sort((a, b) => b.giay - a.giay)
      .slice(0, 6)
      .map((q) => ({ anh: q.anh, chu: giayGon(q.giay), loai: q.giay > 0 ? "cong" : "tru" }));
    return { luat, them: null };
  },
};
