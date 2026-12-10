// Cầu nối giữa trang Studio và vỏ desktop (electron/main.js).
//
// Studio mở trong cửa sổ riêng của app nên preload của cửa sổ đó đã gắn sẵn
// window.gumballzFxDesktop — các lệnh desktop đi thẳng qua đó. Dự phòng: khi
// trang Studio được nhúng trong một khung khác (không có preload), lệnh gửi
// qua postMessage cho cửa sổ cha như trước.
(() => {
  const taiXong = new Set();
  const chanThoat = new Set();
  let dangXuatVideo = false;
  const ban = () => window.gumballzFxDesktop || null;
  const gui = (type, detail = {}) => {
    const b = ban();
    if (b) {
      if (type === "exporting") b.setExporting(detail.active === true);
      else if (type === "keep-awake") b.keepAwake(detail.active === true);
      else if (type === "show-file") b.showFile(detail.file || "");
      else if (type === "drag-file") b.dragFile(detail.file || "");
      return;
    }
    window.parent.postMessage({ source: "gumballz-studio", type, detail }, "*");
  };
  window.addEventListener("gumballz-fx:download-complete", (event) => {
    for (const fn of taiXong) { try { fn(event.detail || {}); } catch {} }
  });
  window.addEventListener("gumballz-fx:quit-requested", (event) => {
    for (const fn of chanThoat) { try { fn(event.detail || {}); } catch {} }
  });
  window.gumballzfxApp = Object.freeze({
    chayNgam: () => gui("hide"),
    huyChayNgam: () => {},
    khiXinChayNgam: (fn) => window.addEventListener("gumballz-fx:request-hide", () => fn()),
    dangXuat: (active) => {
      if (typeof active === "boolean") { dangXuatVideo = active; gui("exporting", { active }); }
      return dangXuatVideo;
    },
    giuThuc: (active) => gui("keep-awake", { active: active === true }),
    khiTaiXong: (fn) => { if (typeof fn === "function") taiXong.add(fn); return () => taiXong.delete(fn); },
    moThuMuc: (file) => gui("show-file", { file: String(file || "") }),
    keoTep: (file) => gui("drag-file", { file: String(file || "") }),
    khiChanThoat: (fn) => { if (typeof fn === "function") chanThoat.add(fn); return () => chanThoat.delete(fn); },
  });
})();
