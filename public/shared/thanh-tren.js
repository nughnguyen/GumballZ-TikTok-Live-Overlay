// Thanh tiêu đề tối của cửa sổ app (27-09-2026).
//
// Cửa sổ GumballZ Live không còn thanh tiêu đề trắng của Windows và dải menu
// Tệp / Xem / OBS / Trợ giúp: electron/main.js mở cửa sổ với
// titleBarStyle "hidden" + titleBarOverlay, Windows chỉ còn vẽ ba nút
// thu nhỏ / phóng to / đóng ở góc phải, cùng màu nền app. Phần còn lại của dải
// trên cùng là việc của trang — chính là thanh này: logo, tên app, tên trang,
// và kéo được để di chuyển cửa sổ (nhấp đúp để phóng to, như thanh thật).
//
// Chỉ dựng khi trang đang nằm trong một cửa sổ như thế (Window Controls
// Overlay đang hiện). Cùng những trang này còn được mở ở nơi khác — pad.html
// là dock trong OBS, trang quản trị mở được từ trình duyệt trên máy khác — và
// ở đó không có gì phải chừa chỗ cả. Khoảng chừa phía trên nằm ở theme.css,
// tính bằng env(titlebar-area-height), nên ngoài cửa sổ app nó tự bằng 0.
//
// Không hỏi một lần rồi thôi: cửa sổ app nào cũng mở bằng show: false, và lúc
// script này chạy (trang nạp khi cửa sổ còn ẩn) Chromium vẫn báo visible =
// false. Nó chỉ thành true khi cửa sổ hiện ra — báo bằng "geometrychange".
// Ở OBS và trình duyệt thường sự kiện đó không bao giờ tới.
(function () {
  const wco = navigator.windowControlsOverlay;
  if (!wco) return;

  let daDung = false;
  const thu = () => {
    if (daDung || !wco.visible) return;
    daDung = true;
    dung();
  };
  wco.addEventListener("geometrychange", thu);
  thu();

  // "GumballZ Live — Phát Video Tự Động", "Bảng điều khiển — GumballZ Live", "Cập nhật
  // GumballZ Live"… — bỏ tên app và gạch nối, còn lại là tên trang.
  function tenTrang() {
    return document.title.replace(/GumballZ Live/g, "").replace(/^[\s—–-]+|[\s—–-]+$/g, "");
  }

  function dung() {
    document.documentElement.classList.add("co-thanh-tren");

    const thanh = document.createElement("div");
    thanh.className = "gumballz-thanh-tren";
    thanh.setAttribute("aria-hidden", "true");
    const logo = document.createElement("img");
    logo.src = "/shared/logo.png";
    logo.alt = "";
    logo.draggable = false;
    logo.onerror = () => logo.remove();
    const tenApp = document.createElement("b");
    tenApp.textContent = "GumballZ Live";
    const trang = document.createElement("span");
    trang.textContent = tenTrang();
    thanh.append(logo, tenApp, trang);

    // Gắn thẳng vào <html>, không vào <body>: sidebar.js dọn MỌI con của body
    // vào cột nội dung, và một phần tử position: fixed nằm trong khối có
    // transform (hoạt ảnh .rise, .pop) thì không còn bám màn hình nữa.
    const gan = () => document.documentElement.appendChild(thanh);
    if (document.body) gan();
    else document.addEventListener("DOMContentLoaded", gan);
  }
})();
