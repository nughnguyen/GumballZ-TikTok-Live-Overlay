// Trạng thái cập nhật của GumballZ Studio.
//
// Studio đã gộp vào GumballZ Live nên KHÔNG còn tự cập nhật riêng nữa: không
// còn bộ cài Studio riêng để tải, không hỏi manifest riêng. Studio cập nhật
// cùng GumballZ Live — xem mục Cập nhật của Live (electron-updater).
//
// Giữ nguyên hình dạng module cũ (taoCapNhat + gan/batDau/kiem/cai/trangThai/
// soSanh và route /api/fx-cap-nhat*) để giao diện Studio không vỡ: kiem()
// trả trạng thái kèm thông báo, cai() từ chối với 409, batDau() không làm gì.
"use strict";

const LOI = "GumballZ Studio cập nhật cùng GumballZ Live — xem mục Cập nhật của Live.";

const hienTai = (() => {
  try {
    return require("../../package.json").version;
  } catch {
    return "0.0.0";
  }
})();

// "0.1.10" > "0.1.9"
function soSanh(a, b) {
  const x = String(a).split(/[.+-]/).map((n) => parseInt(n, 10) || 0);
  const y = String(b).split(/[.+-]/).map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

function taoCapNhat({ io } = {}) {
  const tt = { hienTai, moiNhat: null, ghiChu: "", tuCai: false, dang: "", phanTram: 0, loi: LOI, kiemLuc: null };
  const bao = () => io?.emit("cap-nhat", trangThai());
  const trangThai = () => ({ ...tt, coBanMoi: false });
  const kiem = async () => {
    tt.kiemLuc = new Date().toISOString();
    bao();
    return trangThai();
  };
  const cai = async () => {
    throw Object.assign(new Error(LOI), { status: 409 });
  };
  const gan = (app, boc) => {
    app.get("/api/fx-cap-nhat", boc(async () => trangThai()));
    app.post("/api/fx-cap-nhat/kiem", boc(async () => kiem()));
    app.post("/api/fx-cap-nhat/cai", boc(async () => cai()));
  };
  // Không còn lịch kiểm bản Studio riêng nữa.
  const batDau = () => {};
  return { gan, batDau, kiem, cai, trangThai, soSanh };
}

module.exports = { taoCapNhat, soSanh };
