// Cầu nối giữa lớp cập nhật và giao diện cập nhật.
//
// autoUpdater sống trong tiến trình chính của Electron (electron/updater.js),
// còn cái người dùng nhìn thấy là một TRANG WEB do chính server này phục vụ
// (public/cap-nhat). Hai bên ở hai thế giới khác nhau, nên cần đúng một chỗ ở
// giữa: updater ghi trạng thái vào đây, trang đọc ra qua /api/cap-nhat và nghe
// tiếp bằng socket.
//
// Vì sao không phải hộp thoại của hệ điều hành như trước: hộp thoại đó không
// mang màu của app, không hiện được tiến độ tải, và trên máy đang mở OBS toàn
// màn hình thì nó nằm lẫn phía sau. Một trang web thì dùng lại được nguyên bộ
// màu, bo góc và hoạt ảnh của app — và quan trọng hơn, nó hiện được thanh tiến
// độ đang chạy thay vì bắt người dùng tin rằng có thứ gì đó đang tải ngầm.
//
// Module này KHÔNG require electron: server còn chạy được một mình (npm start)
// và lúc đó chỉ đơn giản là không ai ghi gì vào đây.

// Các giai đoạn, và đúng một cái đúng tại mỗi thời điểm:
//   im        — không có gì để nói (trang không tự mở ra ở trạng thái này)
//   co-ban-moi— đã thấy bản mới, đang chờ người dùng bấm
//   dang-tai  — đang tải, có phần trăm
//   xong      — tải xong, sắp khởi động lại
//   moi-nhat  — người dùng tự bấm kiểm tra và không có bản nào mới
//   loi       — hỏng ở đâu đó, kèm lời giải thích
const trangThai = {
  giaiDoan: "im",
  phienBan: null,
  phienBanHienTai: null,
  ghiChu: "",
  phanTram: 0,
  daTai: 0,
  tong: 0,
  tocDo: 0,
  loi: null,
  // Mac: nút chính là "Tải bản mới" (mở .dmg), không phải tự cài — xem electron/updater.js.
  nenTang: process.platform,
};

let io = null;

// Việc mà trang có thể yêu cầu làm. Mặc định là ba hàm rỗng, nên server chạy
// một mình (không có Electron) thì mọi lời gọi rơi vào khoảng không thay vì nổ.
let hanhDong = {
  tai: () => {},
  deSau: () => {},
  // Trả false khi không có ai kiểm tra được — chạy server trần (npm run dev
  // -- --web), không có Electron đứng sau.
  kiemTra: () => false,
};

function dungIo(x) {
  io = x;
}

function dangKy(x) {
  hanhDong = { ...hanhDong, ...x };
}

function doc() {
  return { ...trangThai };
}

// Ghi trạng thái mới và đẩy cho mọi cửa sổ đang mở.
//
// Phát cho TẤT CẢ chứ không riêng cửa sổ cập nhật: sau này muốn thêm một dòng
// "đang tải bản mới" ở thanh bên hay Bảng điều khiển thì không phải sửa gì ở
// đây nữa.
function dat(moi) {
  Object.assign(trangThai, moi);
  io?.emit("cap-nhat", doc());
  return doc();
}

module.exports = { dungIo, dangKy, doc, dat, hanhDong: () => hanhDong };
