// Live Fest (21-11-2026, chủ): cột icon sự kiện Live Fest — khối "livefest" của
// trang Lớp phủ. Tĩnh, không đếm gì: chỉ cho người xem biết tặng món nào được
// điểm. Từ trên xuống (hay trái sang phải khi để ngang):
//   "1 🪙 = 2 điểm" · các quà Live Fest (icon + giá) · phiếu · "1 🎟 = 1 điểm"
// Mỗi phần bật / tắt riêng ở trang cài (config.liveFest). lop-phu.js đặt chỗ /
// đổi cỡ / bật tắt cả khối; ở đây chỉ vẽ ruột.
//
// Ô quà chưa chọn món (kho quà chưa học quà Live Fest): trên sóng không hiện gì,
// trong khung kéo thả (?chinh=1) hiện vòng nét đứt "+" — bấm vào để chọn từ kho.
(function () {
  const CHINH = new URLSearchParams(location.search).has("chinh");
  const cot = document.getElementById("lf-cot");
  if (!cot) return;

  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  // Ghi liền số như cột Live Fest của TikTok ("2999", không dấu chấm).
  const so = (n) => String(Math.max(0, Math.round(Number(n) || 0)));

  const XU = `<svg class="lf-xu" viewBox="0 0 24 24" aria-hidden="true"><defs><radialGradient id="lfXu" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff6c2"/><stop offset=".45" stop-color="#ffc928"/><stop offset="1" stop-color="#d98a00"/></radialGradient></defs><circle cx="12" cy="12" r="11" fill="url(#lfXu)" stroke="#b86e00" stroke-width="1"/><circle cx="12" cy="12" r="7.2" fill="none" stroke="#fff3b0" stroke-opacity=".75" stroke-width="1.2"/></svg>`;
  // Phiếu Live Fest: thẻ hồng có khía hai bên, trái tim trắng ở giữa.
  const PHIEU_SVG = (lop) => `<svg class="${lop}" viewBox="0 0 64 48" aria-hidden="true"><defs><linearGradient id="lfPh${lop}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9cc2"/><stop offset=".55" stop-color="#ff4d8d"/><stop offset="1" stop-color="#e0266c"/></linearGradient></defs><g transform="rotate(-12 32 24)"><path d="M8 8h48a4 4 0 0 1 4 4v7a5 5 0 0 0 0 10v7a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-7a5 5 0 0 0 0-10v-7a4 4 0 0 1 4-4z" fill="url(#lfPh${lop})" stroke="#fff" stroke-opacity=".55" stroke-width="1.4"/><path d="M44 12v24" stroke="#fff" stroke-opacity=".6" stroke-width="1.4" stroke-dasharray="2.5 2.5"/><path d="M25 31s-8-4.6-8-10a4.4 4.4 0 0 1 8-2.4 4.4 4.4 0 0 1 8 2.4c0 5.4-8 10-8 10z" fill="#fff"/></g></svg>`;

  function dongDiem(d, icon) {
    return `<div class="lf-dong"><b>${so(d.so)}</b>${icon}<span>=</span><b class="lf-diem">${so(d.diem)}</b><span>điểm</span></div>`;
  }

  let chuKy = "";
  function ve(cfg) {
    const lf = cfg?.liveFest;
    if (!lf) return;
    const k = JSON.stringify([lf, CHINH]);
    if (k === chuKy) return;
    chuKy = k;
    cot.classList.toggle("ngang", lf.huong === "ngang");
    const phan = [];
    if (lf.xu?.hien) phan.push(dongDiem(lf.xu, XU));
    (lf.qua || []).forEach((q, i) => {
      if (!q.hien) return;
      const gia = lf.gia && q.kimCuong != null ? `<div class="lf-gia">${XU}<span>${so(q.kimCuong)}</span></div>` : "";
      const ten = lf.tenQua && q.ten ? `<div class="lf-ten">${esc(q.ten)}</div>` : "";
      if (q.anh) {
        phan.push(`<div class="lf-qua" data-i="${i}"><img class="lf-anh" src="${esc(q.anh)}" alt="" referrerpolicy="no-referrer" draggable="false" />${ten}${gia}</div>`);
      } else if (CHINH) {
        phan.push(`<div class="lf-qua lf-trong" data-i="${i}" title="Bấm để chọn quà từ kho"><div class="lf-anh lf-cong">+</div>${gia}</div>`);
      }
    });
    if (lf.phieu?.hien) phan.push(`<div class="lf-phieu">${PHIEU_SVG("lf-phieu-anh")}</div>`);
    if (lf.dongPhieu?.hien) phan.push(dongDiem(lf.dongPhieu, PHIEU_SVG("lf-phieu-nho")));
    cot.innerHTML = phan.join("");
    cot.hidden = !phan.length;
  }

  window.LiveFest = { ve };
})();
