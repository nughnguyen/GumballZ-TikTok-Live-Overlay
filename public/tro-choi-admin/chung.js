// Tiện ích nhỏ cho trang Trò chơi (18-11-2026). Giao diện trò chơi viết lần đầu cho GumballZ Studio, nên giữ
// đúng tên hàm của Studio (FX.$ / api / thoat / thongBao / hop / haiLan / khongDau) — tệp này lo phần đó
// trong GumballZ Live. Không dùng alert/confirm (hộp thoại hệ thống nấp sau OBS).
window.FX = (() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const thoat = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const khongDau = (x) => String(x ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();

  async function api(url, body, method) {
    const r = await fetch(url, body === undefined && !method ? { cache: "no-store" } : { method: method || "POST", headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || d.loi || `Lỗi ${r.status}`), { status: r.status, duLieu: d });
    return d;
  }

  function thongBao(chu, kieu = "", giay = 4) {
    let o = $("tg-thong-bao");
    if (!o) {
      o = document.createElement("div");
      o.id = "tg-thong-bao";
      document.body.append(o);
    }
    const d = document.createElement("div");
    d.className = kieu;
    d.innerHTML = chu;
    o.append(d);
    setTimeout(() => d.remove(), (kieu === "loi" ? giay + 3 : giay) * 1000);
  }

  // Hộp thoại: hop.mo(html, { rong, khiDong }) → phần tử thẻ; hop.dong(); hop.dangMo().
  let khiDongHop = null;
  function khung() {
    let h = $("tg-hop");
    if (!h) {
      h = document.createElement("div");
      h.id = "tg-hop";
      h.hidden = true;
      h.innerHTML = '<div class="tg-hop-the" role="dialog" aria-modal="true"></div>';
      document.body.append(h);
      h.addEventListener("mousedown", (e) => e.target === h && dong());
      document.addEventListener("keydown", (e) => e.key === "Escape" && !h.hidden && dong());
    }
    return h;
  }
  function mo(html, { rong, khiDong } = {}) {
    const h = khung();
    const cu = khiDongHop;
    khiDongHop = null;
    try {
      cu?.();
    } catch {}
    const the = h.firstElementChild;
    the.classList.toggle("rong", !!rong);
    the.innerHTML = `<button type="button" class="icon tg-hop-dong" title="Đóng">✕</button>${html}`;
    the.querySelector(".tg-hop-dong").onclick = dong;
    h.hidden = false;
    khiDongHop = typeof khiDong === "function" ? khiDong : null;
    return the;
  }
  function dong() {
    const h = $("tg-hop");
    if (h) h.hidden = true;
    const fn = khiDongHop;
    khiDongHop = null;
    try {
      fn?.();
    } catch {}
  }

  // Nút bấm hai lần mới làm (xoá…): lần đầu đổi chữ, 3 giây không bấm lại thì thôi.
  function haiLan(nut, chuXacNhan, lam) {
    if (nut.dataset.choLan2 === "1") {
      nut.dataset.choLan2 = "";
      nut.textContent = nut.dataset.chuCu;
      return lam();
    }
    nut.dataset.choLan2 = "1";
    nut.dataset.chuCu = nut.textContent;
    nut.textContent = chuXacNhan;
    setTimeout(() => {
      if (nut.dataset.choLan2 === "1") {
        nut.dataset.choLan2 = "";
        nut.textContent = nut.dataset.chuCu;
      }
    }, 3000);
  }

  return { $, api, thoat, thongBao, khongDau, haiLan, hop: { mo, dong, dangMo: () => !($("tg-hop")?.hidden ?? true) }, s: {} };
})();
