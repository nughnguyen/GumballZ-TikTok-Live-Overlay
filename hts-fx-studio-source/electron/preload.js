// Cầu nối nhỏ giữa trang Studio và vỏ Electron — "chạy ngầm" (đóng cửa sổ, máy chủ vẫn chạy)
// và "đang xuất video" (chặn thoát / tắt hãm nền / giữ máy thức trong lúc dựng + tải lên).
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("htsfxApp", {
  // Studio đã lưu xong → đóng cửa sổ.
  chayNgam: () => ipcRenderer.send("chay-ngam"),
  // Lưu lỗi → đừng đóng.
  huyChayNgam: () => ipcRenderer.send("huy-chay-ngam"),
  // Vỏ (bấm X / menu khay) nhờ Studio lưu rồi gọi chayNgam().
  khiXinChayNgam: (fn) => ipcRenderer.on("xin-chay-ngam", () => fn()),

  // Video User: bật khi bắt đầu xuất, tắt khi xong / lỗi / huỷ (vu-chung.js datDangXuat gọi).
  // Trong lúc bật: "Thoát hẳn" / ⌘Q bị chặn, cửa sổ không đóng, không hãm nền, máy không ngủ.
  dangXuat: (bat) => ipcRenderer.send("dang-xuat", bat === true),
  // (tuỳ chọn) giữ máy không ngủ cho việc dài khác của trang.
  giuThuc: (bat) => ipcRenderer.send("giu-thuc", bat === true),
  // Vỏ vừa chặn một lần thoát / đóng vì đang xuất → trang báo cho người dùng.
  // fn({ lyDo: "thoat" | "dong", epTrongMs }) — bấm "Thoát hẳn" lần nữa trong epTrongMs là thoát thật.
  // Tải tệp về xong (will-download): fn({ ten, duong }) hoặc fn({ ten, loi }) khi bị ngắt.
  khiTaiXong: (fn) => ipcRenderer.on("da-tai", (_e, tt) => fn(tt && typeof tt === "object" ? { ...tt } : {})),
  // Mở thư mục chứa / kéo tệp ra ngoài (OBS) — chỉ với đường dẫn vừa nhận ở khiTaiXong.
  moThuMuc: (duong) => ipcRenderer.send("mo-thu-muc", String(duong || "")),
  keoTep: (duong) => ipcRenderer.send("keo-tep", String(duong || "")),
  khiChanThoat: (fn) => ipcRenderer.on("chan-thoat", (_e, thongTin) => fn(thongTin && typeof thongTin === "object" ? { ...thongTin } : {})),
});
