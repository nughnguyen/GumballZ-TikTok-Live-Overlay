(() => {
  const taiXong = new Set();
  const chanThoat = new Set();
  let dangXuatVideo = false;
  const gui = (type, detail = {}) => window.parent.postMessage({ source: "hts-fx-studio", type, detail }, "*");
  window.addEventListener("htsfx:download-complete", (event) => {
    for (const fn of taiXong) { try { fn(event.detail || {}); } catch {} }
  });
  window.addEventListener("htsfx:quit-requested", (event) => {
    for (const fn of chanThoat) { try { fn(event.detail || {}); } catch {} }
  });
  window.htsfxApp = Object.freeze({
    chayNgam: () => gui("hide"),
    huyChayNgam: () => {},
    khiXinChayNgam: (fn) => window.addEventListener("htsfx:request-hide", () => fn()),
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
