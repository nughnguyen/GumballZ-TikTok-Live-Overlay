// Mở thư mục chứa một file và bôi đen đúng file đó trong cửa sổ vừa mở.
//
// Có HAI đường, vì server này sống ở hai nơi khác nhau: bên trong tiến trình
// chính của Electron (bản người dùng cài, xem electron/main.js require thẳng
// server/index.js), và bằng Node trần khi chạy `npm start` để phát triển.
//
// Cái bẫy ở đây: `require("electron")` bên ngoài Electron KHÔNG ném lỗi. Gói npm
// đó xuất ra một CHUỖI — đường dẫn tới file nhị phân electron — nên một khối
// try/catch sẽ chạy lọt và `el.shell` thành undefined ở dòng sau. Phải kiểm tra
// kiểu dữ liệu. Cùng một lý do đã khiến server/paths.js đọc thư mục dữ liệu qua
// biến môi trường thay vì hỏi Electron.
function shellCuaElectron() {
  try {
    const el = require("electron");
    return el && typeof el === "object" && el.shell ? el.shell : null;
  } catch {
    return null;
  }
}

function moThuMuc(filePath) {
  const shell = shellCuaElectron();
  if (shell) {
    shell.showItemInFolder(filePath);
    return;
  }

  // Node trần: mỗi hệ điều hành một lệnh. execFile chứ không exec — đường dẫn
  // không đi qua shell, nên tên file có dấu cách, dấu & hay dấu ngoặc vẫn tới
  // nơi nguyên vẹn.
  const { execFile } = require("node:child_process");
  const path = require("node:path");

  if (process.platform === "win32") {
    // Ba chi tiết ở dòng dưới, và thiếu bất cứ cái nào thì explorer mở thư mục
    // Documents rồi im lặng — đã gặp đúng như vậy khi chạy thử:
    //
    //   1. "/select," phải DÍNH LIỀN đường dẫn thành một tham số.
    //   2. Đường dẫn phải được bọc trong dấu nháy kép do chính ta viết ra, vì
    //      thư mục cài app có dấu cách ("GumballZ Live").
    //   3. windowsVerbatimArguments: explorer.exe KHÔNG đọc dòng lệnh theo quy
    //      tắc CRT như mọi chương trình khác — nó tự phân tích lấy. Không bật
    //      cờ này thì Node bọc nháy hộ theo kiểu CRT, và explorer đọc ra một
    //      đường dẫn khác hẳn thứ mình gửi.
    //
    // explorer.exe còn trả mã thoát 1 ngay cả khi vừa mở đúng cửa sổ — một tật
    // đã có từ lâu của Windows — nên bỏ qua lỗi ở đây là cố ý, không phải cẩu thả.
    execFile(
      "explorer.exe",
      [`/select,"${filePath}"`],
      { windowsVerbatimArguments: true },
      () => {}
    );
    return;
  }
  if (process.platform === "darwin") {
    execFile("open", ["-R", filePath], () => {});
    return;
  }
  // Linux không có lệnh nào bôi đen được một file, nên mở thư mục chứa nó.
  execFile("xdg-open", [path.dirname(filePath)], () => {});
}

// Yêu cầu này có tới từ chính máy đang chạy app không?
//
// showItemInFolder() mở một cửa sổ trên MÀN HÌNH CỦA MÁY CHỦ. Bấm từ trang quản
// trị mở trên điện thoại hay máy khác trong nhà thì cửa sổ đó bật lên ở một nơi
// người bấm không nhìn thấy — tệ hơn nữa là bấm mười lần thì mười cửa sổ chồng
// lên OBS đang phát sóng. Nên chỉ máy chủ mới được gọi, và người ở xa nhận một
// câu trả lời nói rõ vì sao.
function laMayNay(req) {
  const dia = String(req.ip || req.socket?.remoteAddress || "");
  // Express để địa chỉ IPv4 dưới dạng ánh xạ IPv6 ("::ffff:127.0.0.1") khi socket
  // nghe trên IPv6, nên cắt tiền tố đó trước khi so.
  const sach = dia.replace(/^::ffff:/, "");
  return sach === "127.0.0.1" || sach === "::1" || sach === "localhost";
}

module.exports = { moThuMuc, laMayNay };
