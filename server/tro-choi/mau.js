// Mẫu trò chơi điền sẵn (23-11-2026). "Nhốt tù": 3 bộ FX mẫu của GumballZ Studio ≥ 0.1.1
// (nhot-tu-vao-tu / nhot-tu-trong-tu / nhot-tu-ra-tu — xem nhot-tu.md bên kho Studio) + quà cộng/trừ giờ
// mặc định lấy từ server/qua-mac-dinh.json (mã quà TikTok thật). Khách sửa lại thoải mái sau khi tạo.
const QUA = require("../qua-mac-dinh.json");

function qua(maQua, giay) {
  const q = QUA.find((x) => String(x.id) === maQua);
  return { maQua, ten: q?.name || maQua, anh: q?.image_url || null, kc: q?.diamond_count ?? null, giay };
}

const MAU = {
  "nhot-tu": {
    kieu: "cong-tru-gio",
    bieuTuong: "🔒",
    ten: "Nhốt tù",
    moTa: "Quà bắt idol vào tù — quà khác bảo lãnh trừ giờ. GumballZ Studio tự dựng cảnh OBS \"GumballZ Trò · Nhốt tù\" (song sắt sập xuống, ngồi tù) — hết giờ Ra tù.",
    cfg: () => ({
      ten: "Nhốt tù",
      tieuDe: "Còn bị nhốt nè",
      tranGiay: 1800,
      hieuUng: { fxMoMan: "nhot-tu-vao-tu", fxLap: "nhot-tu-trong-tu", fxHet: "nhot-tu-ra-tu" },
      giaoDien: { mau: "hong", viTri: "tren", x: 0.5, y: 0.22, co: 85 },
      rieng: {
        qua: [
          qua("5655", 10), // Rose: +10s
          qua("5487", 60), // Finger Heart: +1 phút
          qua("5658", 180), // Perfume: +3 phút
          qua("6064", -10), // GG: −10s (bảo lãnh)
          qua("7934", -30), // Heart Me: −30s
          qua("5879", -120), // Doughnut: −2 phút
        ],
      },
    }),
  },
};

const tomTatMau = () => Object.entries(MAU).map(([id, m]) => ({ id, kieu: m.kieu, ten: m.ten, bieuTuong: m.bieuTuong, moTa: m.moTa }));

module.exports = { MAU, tomTatMau };
