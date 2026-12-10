// Sổ xu người xem (18-10-2026, Claude, theo yêu cầu chủ) — nền cho luật Vào
// phòng "Top 1–4" và dòng "số xu đã thả" dưới tên.
//
// Mỗi lượt quà THẬT (không phải bắn thử) cộng diamonds × số lượng vào hai kỳ của
// người tặng: TUẦN và THÁNG. Chủ: "1 tháng gồm 4 tuần hiện tuần 1 tuần 2 tuần 3
// tuần 4" — nên tuần ở đây là tuần TRONG THÁNG theo ngày (giờ máy):
//   ngày 1–7 → Tuần 1, 8–14 → Tuần 2, 15–21 → Tuần 3, 22–cuối tháng → Tuần 4
// (Tuần 4 gánh cả ngày 29–31). Sang tháng mới là cả tuần lẫn tháng về 0.
//
// Khoá người xem: mã số TikTok (user.id) nếu có, không thì "@" + @ID — đúng thứ
// cả tin quà lẫn tin vào phòng đều mang. Xếp hạng: nhiều xu hơn đứng trên; bằng
// xu thì ai đạt mức đó trước đứng trên.
//
// Lưu trong SQLite (bảng xu_nguoi_xem) để tắt / mở app giữa tuần không mất số.
const { EventEmitter } = require("events");

const KY = ["tuan", "thang"];
const GIU_NGAY = 70; // dòng không đổi quá chừng này ngày thì dọn

function tuanTrongThang(ngay) {
  return Math.min(4, Math.floor((ngay - 1) / 7) + 1);
}

// Mã kỳ và nhãn hiển thị của một thời điểm.
function kyCua(loai, d = new Date()) {
  const nam = d.getFullYear();
  const thang = d.getMonth() + 1;
  const mm = String(thang).padStart(2, "0");
  if (loai === "thang") return { ma: `${nam}-${mm}`, nhan: `Tháng ${thang}/${nam}`, ngan: `tháng ${thang}` };
  const tuan = tuanTrongThang(d.getDate());
  return { ma: `${nam}-${mm}-T${tuan}`, nhan: `Tuần ${tuan} · tháng ${thang}/${nam}`, ngan: `tuần ${tuan}`, tuan };
}

const khoaNguoi = ({ userId, id } = {}) => {
  if (userId != null && String(userId).trim() && String(userId) !== "0") return String(userId).trim();
  const at = String(id || "").trim().replace(/^@+/, "").toLowerCase();
  return at ? "@" + at : null;
};

class SoXu extends EventEmitter {
  constructor({ db, bayGio = () => Date.now() }) {
    super();
    this.db = db;
    this.bayGio = bayGio;
    db.exec(`CREATE TABLE IF NOT EXISTS xu_nguoi_xem (
      ky TEXT NOT NULL,
      khoa TEXT NOT NULL,
      ten TEXT,
      at_id TEXT,
      avatar TEXT,
      xu INTEGER NOT NULL DEFAULT 0,
      dat_luc INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (ky, khoa)
    )`);
    this.q = {
      cong: db.prepare(`INSERT INTO xu_nguoi_xem (ky, khoa, ten, at_id, avatar, xu, dat_luc)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(ky, khoa) DO UPDATE SET xu = xu + excluded.xu, dat_luc = excluded.dat_luc,
          ten = COALESCE(excluded.ten, ten), at_id = COALESCE(excluded.at_id, at_id), avatar = COALESCE(excluded.avatar, avatar)`),
      mot: db.prepare(`SELECT xu, dat_luc FROM xu_nguoi_xem WHERE ky = ? AND khoa = ?`),
      tren: db.prepare(`SELECT COUNT(*) AS n FROM xu_nguoi_xem WHERE ky = ? AND (xu > ? OR (xu = ? AND dat_luc < ?))`),
      top: db.prepare(`SELECT khoa, ten, at_id, avatar, xu FROM xu_nguoi_xem WHERE ky = ? AND xu > 0 ORDER BY xu DESC, dat_luc ASC LIMIT ?`),
      don: db.prepare(`DELETE FROM xu_nguoi_xem WHERE dat_luc < ?`),
      theoId: db.prepare(`SELECT ten, at_id, avatar FROM xu_nguoi_xem WHERE at_id = ? COLLATE NOCASE AND avatar IS NOT NULL ORDER BY dat_luc DESC LIMIT 1`),
    };
    this.lanDon = 0;
  }

  ky(loai) {
    return kyCua(KY.includes(loai) ? loai : "tuan", new Date(this.bayGio()));
  }

  // Một lượt quà: { userId, id, ten, avatar, xu }.
  cong(nguoi) {
    const khoa = khoaNguoi(nguoi);
    const xu = Math.floor(Number(nguoi?.xu));
    if (!khoa || !(xu > 0)) return false;
    const luc = this.bayGio();
    const ten = nguoi.ten ? String(nguoi.ten).slice(0, 60) : null;
    const at = nguoi.id ? String(nguoi.id).replace(/^@+/, "").slice(0, 60) : null;
    const anh = typeof nguoi.avatar === "string" && /^https?:\/\//i.test(nguoi.avatar) ? nguoi.avatar.slice(0, 600) : null;
    for (const loai of KY) this.q.cong.run(this.ky(loai).ma, khoa, ten, at, anh, xu, luc);
    if (luc - this.lanDon > 6 * 3600_000) {
      this.lanDon = luc;
      this.q.don.run(luc - GIU_NGAY * 86400_000);
    }
    this.emit("doi");
    return true;
  }

  // Tổng xu kỳ hiện tại của một người (0 nếu chưa tặng gì).
  tong(nguoi, loai = "tuan") {
    const khoa = khoaNguoi(nguoi);
    if (!khoa) return 0;
    return Number(this.q.mot.get(this.ky(loai).ma, khoa)?.xu) || 0;
  }

  // Hạng trong kỳ hiện tại: 1 = nhiều xu nhất; 0 = chưa tặng gì.
  hang(nguoi, loai = "tuan") {
    const khoa = khoaNguoi(nguoi);
    if (!khoa) return 0;
    const ma = this.ky(loai).ma;
    const r = this.q.mot.get(ma, khoa);
    if (!r || !(r.xu > 0)) return 0;
    return Number(this.q.tren.get(ma, r.xu, r.xu, r.dat_luc).n) + 1;
  }

  // Ảnh / tên gần nhất của một @ID (Khung vinh danh, thẻ gõ tay).
  timTheoId(id) {
    const at = String(id || "").trim().replace(/^@+/, "");
    if (!at) return null;
    const r = this.q.theoId.get(at);
    return r ? { ten: r.ten, id: r.at_id, avatar: r.avatar } : null;
  }

  top(loai = "tuan", n = 4) {
    return this.q.top.all(this.ky(loai).ma, n).map((r) => ({ khoa: r.khoa, ten: r.ten, id: r.at_id, avatar: r.avatar, xu: Number(r.xu) }));
  }
}

SoXu.kyCua = kyCua;
SoXu.khoaNguoi = khoaNguoi;
SoXu.tuanTrongThang = tuanTrongThang;
module.exports = SoXu;
