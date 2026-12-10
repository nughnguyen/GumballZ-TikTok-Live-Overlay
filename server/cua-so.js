// Cầu nối để một TRANG nhờ tiến trình chính của Electron mở — hoặc đưa ra
// trước — một cửa sổ thật của app.
//
// Cùng lối với server/cap-nhat.js, và cùng lý do: trang web và tiến trình chính
// ở hai thế giới khác nhau, mà app không dùng preload/IPC. Server thì nằm ngay
// trong tiến trình chính, nên nó là chỗ gặp nhau sẵn có.
//
// Vì sao cần: nút "🎛️ Bảng điều khiển" trước đây gọi `window.open()`. Trong app
// thì mỗi lần gọi là Electron dựng MỘT CỬA SỔ MỚI (xem setWindowOpenHandler
// trong main.js), còn tham chiếu `window.__controlPanel` thì mất sạch mỗi lần
// người dùng chuyển trang — thanh bên chuyển trang bằng thẻ <a> thật. Hậu quả
// đúng như người dùng báo ngày 21-09-2026: bảng đang mở nhưng nằm dưới, bấm vào
// chữ "Bảng điều khiển" thì không có gì xảy ra.
//
// Không require electron: server vẫn chạy được một mình, và lúc đó mọi lời gọi
// ở đây trả về false để trang tự quay về đường `window.open` cũ.
// Từ 28-09-2026 cửa sổ chính có hai chế độ (xem chuyenSangDieuKhien trong
// electron/main.js): "bangDieuKhien" đổi cả cửa sổ sang Bảng điều khiển,
// "thietLap" đổi về các trang thiết lập.
const { studioTrongApp } = require("./phat-hanh");
let hanhDong = {
  bangDieuKhien: () => false,
  thietLap: () => false,
  // Cửa sổ chính đang mở trước mặt người dùng (không ẩn dưới khay, không thu
  // nhỏ) — license.js dùng để biết máy này "đang dùng" (10-10-2026).
  dangHien: () => false,
  // GumballZ Studio (16-10-2026): cửa sổ riêng mở trang web TODO-GumballZ-domain/studio.
  // duaStudioLen() — cửa sổ đã mở thì đưa lên trước, trả true; chưa có thì false.
  // moStudio(url) — mở cửa sổ mới vào `url` (một vé vào dùng một lần).
  duaStudioLen: () => false,
  moStudio: () => false,
};

function dangKy(x) {
  hanhDong = { ...hanhDong, ...x };
}

function moBangDieuKhien() {
  try {
    return Boolean(hanhDong.bangDieuKhien());
  } catch {
    return false;
  }
}

function moThietLap() {
  try {
    return Boolean(hanhDong.thietLap());
  } catch {
    return false;
  }
}

function dangHien() {
  try {
    return Boolean(hanhDong.dangHien());
  } catch {
    return false;
  }
}

function duaStudioLen() {
  if (!studioTrongApp) return false;
  try {
    return Boolean(hanhDong.duaStudioLen());
  } catch {
    return false;
  }
}

function moStudio(url) {
  if (!studioTrongApp) return false;
  try {
    return Boolean(hanhDong.moStudio(url));
  } catch {
    return false;
  }
}

// Có cửa sổ app để mở Studio không (chạy server trần thì không).
const moStudioMacDinh = hanhDong.moStudio;
const coStudio = () => studioTrongApp && hanhDong.moStudio !== moStudioMacDinh;

module.exports = { dangKy, moBangDieuKhien, moThietLap, dangHien, duaStudioLen, moStudio, coStudio };
