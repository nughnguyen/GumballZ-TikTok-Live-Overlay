// Vòng quay may mắn (04-10-2026, tính năng trả phí "vong-quay" — xem
// server/tinh-nang.js; bán y như Hủ quà: dùng thử 30 ngày rồi mua gói).
//
// Một vòng quay trúng thưởng trên một trang OBS riêng (/gumballz/vongquay).
// Người xem tặng đúng món quà, hay món có giá trong một khoảng, là vòng quay
// hiện lên và quay; dừng ở ô nào thì streamer làm việc đó ("+ HÁT 1 BÀI"…).
// Chép theo bảng điều khiển vòng quay chủ gửi:
//   • 18 BỘ CẤU HÌNH, mỗi bộ một tiêu đề + 2–18 ô (cho phép trùng);
//   • kiểu vòng quay (Cổ điển / Thiên thần / Ác quỷ) và
//     vị trí kim chỉ (trên / dưới / trái / phải);
//   • nút Bắt đầu / Nhanh trong app.
//
// Ô trúng do SERVER chọn rồi gửi kèm trong sự kiện "quay": trang OBS và khung
// xem trước trong app chỉ diễn lại đúng kết quả đó, nên hai nơi không bao giờ
// dừng ở hai ô khác nhau, và lịch sử quay trong app là lịch sử thật.
//
// Không biết gì về socket.io — index.js nghe "update" / "quay" rồi tự phát đi.
const { EventEmitter } = require("events");
const crypto = require("crypto");

const KHOA = "vong_quay";
const SO_CAU_HINH = 18;
const TOI_DA_O = 18;
const TOI_THIEU_O = 2;
const TOI_DA_KICH_HOAT = 30;
// Ba kiểu (chủ chốt 04-10-2026): "1" Cổ điển vẽ bằng code, Thiên thần và Ác
// quỷ lấy từ hai file SVGA của chủ — xem public/vong-quay/banh-xe.js. Kiểu
// 2/3/4 của bản thử đầu đã bỏ: cấu hình còn giữ thì nạp ra Cổ điển.
const KIEU = ["1", "thien-than", "ac-quy"];
const KIM = ["tren", "duoi", "trai", "phai"];
// Combo ×99 với luật "mỗi món một lượt" mà quay đủ 99 lượt thì vòng quay
// chiếm sóng nửa tiếng. Một lượt tặng góp tối đa chừng này lượt quay.
const LUOT_MOT_LAN = 10;
const SO_LICH_SU = 30;

const O_MAU = ["Hát 1 bài", "Chúc mừng", "Thả tim ×100", "Nhảy 1 đoạn", "Gọi tên fan", "Quay lại"];

const chon = (v, ds, macDinh) => (ds.includes(v) ? v : macDinh);
const chuoi = (v, toiDa) => (typeof v === "string" ? v.trim().slice(0, toiDa) : "");
function soNguyen(v, min, max, macDinh) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : macDinh;
}
const taoMa = () => "k" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const lamSachAnh = (v) => {
  const s = chuoi(v, 800);
  return /^(https?:\/\/|\/)/i.test(s) ? s : null;
};

function cauHinhMacDinh() {
  const cauHinh = Array.from({ length: SO_CAU_HINH }, () => ({ tieuDe: "", o: [] }));
  cauHinh[0] = { tieuDe: "Vòng quay may mắn", o: O_MAU.slice() };
  return {
    kieu: "1",
    kim: "tren",
    // Bộ đang mở để sửa — cũng là bộ nút Bắt đầu / Nhanh quay, và bộ trang
    // OBS bày ra khi đang đứng yên.
    cauHinhDang: 1,
    cauHinh,
    // Mặc định (25-10-2026, chủ: dùng thử là quay được ngay): quà 30–98 xu quay một
    // lượt bộ 1 — khoảng này không trùng quà nào của trò chơi Hủ quà (1 / 99 / 199 / 299
    // / 500 / 699 xu), nên một món quà không vừa trộm vừa quay.
    kichHoat: [{ id: "kh-mac-dinh", loai: "gia", bat: true, giftId: null, ten: "", anh: null, kimCuong: null, tu: 30, den: 98, cauHinh: 1, moiMon: false }],
    // "khi-quay": vòng quay chỉ hiện lúc có lượt quay, xong thì ẩn đi.
    // "luon": đứng sẵn trên sóng.
    hienKhi: "khi-quay",
    giayKetQua: 6, // kết quả đứng trên sóng bao lâu trước lượt kế / ẩn đi
    amThanh: true, // tiếng tạch tạch khi kim lướt qua từng ô + tiếng trúng
    goiYKichHoat: true, // đã đặt quà kích hoạt mặc định (một lần)
  };
}

function lamSachCauHinhBo(moi, cu) {
  const tieuDe = typeof moi?.tieuDe === "string" ? chuoi(moi.tieuDe, 40) : cu.tieuDe;
  // Giữ cả ô trống ở giữa (người dùng đang gõ dở ô 3 khi ô 4 đã có chữ) —
  // chỉ cắt đuôi trống. Lúc quay mới lọc bỏ ô trống.
  let o = Array.isArray(moi?.o) ? moi.o.slice(0, TOI_DA_O).map((x) => chuoi(String(x ?? ""), 40)) : cu.o;
  while (o.length && !o[o.length - 1]) o = o.slice(0, -1);
  return { tieuDe, o };
}

function lamSachKichHoat(k) {
  if (!k || typeof k !== "object") return null;
  const loai = chon(k.loai, ["qua", "gia"], null);
  if (!loai) return null;
  const tu = soNguyen(k.tu, 0, 10_000_000, 1);
  const denTho = k.den === "" || k.den == null ? null : soNguyen(k.den, 0, 10_000_000, null);
  return {
    id: chuoi(String(k.id ?? ""), 32).replace(/[^a-z0-9_-]/gi, "") || taoMa(),
    loai,
    bat: k.bat !== false,
    giftId: loai === "qua" ? chuoi(String(k.giftId ?? ""), 40) || null : null,
    ten: loai === "qua" ? chuoi(k.ten, 80) : "",
    anh: loai === "qua" ? lamSachAnh(k.anh) : null,
    kimCuong: loai === "qua" && Number.isFinite(Number(k.kimCuong)) && k.kimCuong !== null ? Number(k.kimCuong) : null,
    tu: loai === "gia" ? tu : null,
    den: loai === "gia" ? (denTho != null && denTho < tu ? tu : denTho) : null,
    cauHinh: soNguyen(k.cauHinh, 1, SO_CAU_HINH, 1),
    // Tặng ×5: quay 5 lượt (tối đa LUOT_MOT_LAN) hay chỉ một lượt.
    moiMon: k.moiMon === true,
  };
}

class VongQuay extends EventEmitter {
  // settings: models.settings; tenCuaQua / chuanTen: như LopPhu (khớp quà theo
  // mọi tên); duocDung(ma): quyền tính năng trả phí. Truyền vào để tools/
  // chạy thử được không cần database.
  constructor({ settings, tenCuaQua, chuanTen, duocDung = () => true, ngauNhien = (n) => crypto.randomInt(n) }) {
    super();
    this.settings = settings;
    this.tenCuaQua = tenCuaQua;
    this.chuanTen = chuanTen;
    this.duocDung = duocDung;
    this.ngauNhien = ngauNhien;
    this.config = cauHinhMacDinh();
    this.lichSu = [];
    // Tạm dừng (nút trong app, 04-10-2026): lượt đang quay vẫn quay xong và báo
    // kết quả, rồi các lượt sau nằm chờ tới khi bấm Tiếp tục. Không lưu xuống
    // đĩa — mở app lại là chạy bình thường, đừng để vòng quay "chết" vì một lần
    // bấm dừng hôm qua.
    this.tamDung = false;
    this.nap();
  }

  nap() {
    try {
      const raw = this.settings.get(KHOA);
      if (raw) {
        const luu = JSON.parse(raw);
        this.apDung(luu);
        // Cấu hình trước 25-10-2026 chưa có quà kích hoạt nào: thêm luật mặc định MỘT lần
        // (cờ goiYKichHoat) — xoá đi rồi thì không thêm lại.
        if (!luu.goiYKichHoat && !this.config.kichHoat.length) {
          this.config.kichHoat = cauHinhMacDinh().kichHoat;
          this.config.goiYKichHoat = true;
          this.settings.set(KHOA, JSON.stringify(this.config));
        }
      }
    } catch {
      // cấu hình hỏng: giữ mặc định
    }
  }

  apDung(p = {}) {
    const cu = this.config;
    const cauHinh = cu.cauHinh.map((bo, i) => (Array.isArray(p.cauHinh) && p.cauHinh[i] ? lamSachCauHinhBo(p.cauHinh[i], bo) : bo));
    // Sửa MỘT bộ: { bo: số 1–18, tieuDe?, o? } — trang cài đặt gửi kiểu này cho
    // nhẹ, khỏi gửi cả 18 bộ mỗi lần gõ một chữ.
    if (p.bo != null) {
      const i = soNguyen(p.bo, 1, SO_CAU_HINH, 1) - 1;
      cauHinh[i] = lamSachCauHinhBo(p, cauHinh[i]);
    }
    this.config = {
      kieu: chon(String(p.kieu ?? ""), KIEU, chon(cu.kieu, KIEU, "1")),
      kim: chon(p.kim, KIM, cu.kim),
      cauHinhDang: soNguyen(p.cauHinhDang, 1, SO_CAU_HINH, cu.cauHinhDang),
      cauHinh,
      kichHoat: Array.isArray(p.kichHoat)
        ? p.kichHoat.slice(0, TOI_DA_KICH_HOAT).map(lamSachKichHoat).filter(Boolean)
        : cu.kichHoat,
      hienKhi: chon(p.hienKhi, ["khi-quay", "luon"], cu.hienKhi),
      giayKetQua: soNguyen(p.giayKetQua, 2, 30, cu.giayKetQua),
      amThanh: typeof p.amThanh === "boolean" ? p.amThanh : cu.amThanh,
      goiYKichHoat: true,
    };
  }

  setConfig(patch = {}) {
    this.apDung(patch);
    this.settings.set(KHOA, JSON.stringify(this.config));
    this.emit("update", this.getState());
    return this.config;
  }

  napLai() {
    this.config = cauHinhMacDinh();
    this.nap();
    this.emit("update", this.getState());
  }

  getState() {
    return { config: this.config, quyen: { vongQuay: this.duocDung("vong-quay") }, lichSu: this.lichSu, tamDung: this.tamDung };
  }

  datTamDung(bat) {
    this.tamDung = Boolean(bat);
    this.emit("update", this.getState());
    return this.tamDung;
  }

  // Kết thúc: dừng NGAY lượt đang quay, bỏ mọi lượt đang chờ, vòng quay ẩn đi
  // (chế độ "chỉ khi quay"). Bỏ luôn tạm dừng — lần tặng sau chạy bình thường.
  ketThuc() {
    this.tamDung = false;
    this.emit("ket-thuc");
    this.emit("update", this.getState());
  }

  // Các ô quay được của một bộ (bỏ ô trống). Ít hơn 2 thì không quay.
  oCua(so) {
    const bo = this.config.cauHinh[soNguyen(so, 1, SO_CAU_HINH, 1) - 1];
    return (bo?.o || []).filter(Boolean);
  }

  // Một lượt quay. Trả sự kiện đã phát, hay { loi } khi bộ đó chưa đủ ô.
  quay({ cauHinh, nhanh = false, nguoi = null, avatar = null, qua = null, nguon = "tay" } = {}) {
    const so = soNguyen(cauHinh ?? this.config.cauHinhDang, 1, SO_CAU_HINH, 1);
    const o = this.oCua(so);
    if (o.length < TOI_THIEU_O) return { loi: `Cấu hình ${so} cần ít nhất ${TOI_THIEU_O} ô có chữ.` };
    const trung = this.ngauNhien(o.length);
    const lan = {
      id: taoMa(),
      so,
      tieuDe: this.config.cauHinh[so - 1].tieuDe || "",
      o,
      trung,
      ketQua: o[trung],
      nguoi: nguoi ? chuoi(String(nguoi), 60) : null,
      avatar: lamSachAnh(avatar),
      qua: qua ? chuoi(String(qua), 60) : null,
      nhanh: Boolean(nhanh),
      nguon,
      luc: Date.now(),
    };
    this.lichSu.unshift({ luc: lan.luc, so, nguoi: lan.nguoi, qua: lan.qua, ketQua: lan.ketQua, nguon });
    if (this.lichSu.length > SO_LICH_SU) this.lichSu.length = SO_LICH_SU;
    this.emit("quay", lan);
    this.emit("lich-su", this.lichSu);
    return lan;
  }

  // Luật nào nhận món quà trong sự kiện. Luật theo MÓN đứng trước luật theo
  // GIÁ: chủ đặt "Hoa hồng → bộ 2" và "mọi quà 1–99 xu → bộ 1" thì hoa hồng ra
  // bộ 2, không quay hai lần.
  timLuat(evt) {
    const ma = evt.meta?.giftId ? String(evt.meta.giftId) : null;
    const gia = Number(evt.meta?.diamonds);
    const bat = this.config.kichHoat.filter((k) => k.bat);
    const theoMon = bat.find(
      (k) =>
        k.loai === "qua" &&
        ((k.giftId && ma && k.giftId === ma) || (k.ten && this.tenCuaQua(evt).has(this.chuanTen(k.ten))))
    );
    if (theoMon) return theoMon;
    if (!Number.isFinite(gia) || evt.meta?.diamonds == null) return null;
    return bat.find((k) => k.loai === "gia" && gia >= k.tu && (k.den == null || gia <= k.den)) || null;
  }

  nhanSuKien(evt) {
    if (!evt || evt.type !== "gift") return;
    // Quà BẮN THỬ quay cả khi chưa có quyền: khung xem trước trong app diễn để
    // người dùng thấy trước; trang OBS tự ẩn vòng quay khi chưa có quyền.
    if (!this.duocDung("vong-quay") && !evt.meta?.thu) return;
    const luat = this.timLuat(evt);
    if (!luat) return;
    const soLuong = Math.max(1, Number(evt.meta?.repeatCount) || 1);
    const luot = luat.moiMon ? Math.min(soLuong, LUOT_MOT_LAN) : 1;
    for (let i = 0; i < luot; i++) {
      const kq = this.quay({
        cauHinh: luat.cauHinh,
        nguoi: evt.user,
        avatar: evt.meta?.avatar,
        qua: evt.value,
        nguon: evt.meta?.thu ? "thu" : "qua",
      });
      if (kq.loi) break;
    }
  }
}

VongQuay.KHOA = KHOA;
VongQuay.GIOI_HAN = { SO_CAU_HINH, TOI_DA_O, TOI_THIEU_O, LUOT_MOT_LAN, TOI_DA_KICH_HOAT };
VongQuay.KIEU = KIEU;

module.exports = VongQuay;
