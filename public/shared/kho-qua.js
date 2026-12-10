// Kho quà TikTok dùng chung (09-11-2026). Trước đây bộ chọn quà và cách hiện icon quà chỉ nằm trong
// /admin/app.js (Trò chơi tự động). Tạo Nghiệp của Chùa cần đúng thứ đó, nên phần dùng được ở nhiều trang
// dời ra đây: bỏ dấu khi tìm, gộp quà trùng tên, nhãn giá, ô quà (.gift-tile), icon quà, và hộp chọn
// NHIỀU quà. /admin/app.js vẫn giữ hộp thoại riêng của nó (có ô bắn thử combo) nhưng vẽ ô và icon bằng hàm ở đây.
(function () {
  "use strict";

  // Tìm tiếng Việt không cần gõ dấu: cả hai phía bỏ dấu trước khi so.
  function boDau(text) {
    return String(text ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/đ/gi, "d")
      .toLowerCase();
  }

  const esc = (x) =>
    String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // TikTok có nhiều món trùng tên ("Yêu bạn" 1, 199, 399 xu). Luật Trò chơi tự động khớp theo TÊN nên gộp
  // chúng thành một ô ghi khoảng giá. Nơi khớp theo MÃ quà (Tạo Nghiệp) thì không gộp — mỗi mã một ô.
  function nhomTheoTen(list) {
    const byName = new Map();
    for (const gift of list) {
      const existing = byName.get(gift.name);
      if (!existing) {
        byName.set(gift.name, { ...gift, minPrice: gift.diamond_count, maxPrice: gift.diamond_count });
        continue;
      }
      if (gift.diamond_count != null) {
        existing.minPrice = Math.min(existing.minPrice ?? gift.diamond_count, gift.diamond_count);
        existing.maxPrice = Math.max(existing.maxPrice ?? gift.diamond_count, gift.diamond_count);
      }
      if (!existing.image_url && gift.image_url) existing.image_url = gift.image_url;
    }
    return [...byName.values()];
  }

  // Chỉ con số; đồng xu do .gift-coin tự vẽ.
  function nhanGia(gift) {
    const min = gift.minPrice !== undefined ? gift.minPrice : gift.diamond_count;
    const max = gift.maxPrice !== undefined ? gift.maxPrice : gift.diamond_count;
    if (min == null) return "";
    return min === max ? `${min}` : `${min}–${max}`;
  }

  const CSS = `
.kq-o{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;border-radius:12px;border-width:1px;border-style:solid;padding:8px;text-align:center}
.kq-o .kq-anh{display:flex;width:48px;height:48px;align-items:center;justify-content:center;font-size:20px}
.kq-o .kq-anh img{width:48px;height:48px;object-fit:contain}
.kq-o .kq-ten{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:11px;font-weight:600;line-height:1.25;color:var(--ink)}
.kq-o.kq-chon{border-color:var(--brand-red,#e5394b)!important;box-shadow:0 0 0 2px var(--brand-red,#e5394b) inset}
.kq-o.kq-chon::after{content:"✓";position:absolute;top:4px;right:6px;width:18px;height:18px;border-radius:999px;background:var(--brand-red,#e5394b);color:#fff;font-size:11px;font-weight:800;line-height:18px}
.kq-icon{width:32px;height:32px;object-fit:contain;display:inline-block;vertical-align:middle}
.kq-lop{position:fixed;inset:0;z-index:60;display:flex;padding:16px}
.kq-lop[hidden],.kq-lop [hidden]{display:none!important}
.kq-hop{margin:auto;display:flex;flex-direction:column;width:100%;max-width:768px;height:100%;max-height:720px;overflow:hidden;color:var(--ink)}
.kq-dau{display:flex;align-items:center;gap:12px;padding:20px 20px 12px}
.kq-dau h3{margin:0;font-size:22px}
.kq-dau p{margin:2px 0 0;font-size:12px;color:var(--ink-muted)}
.kq-tim{padding:0 20px 8px}
.kq-tim input{width:100%;height:46px;box-sizing:border-box}
.kq-luoi{flex:1;display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));grid-auto-rows:min-content;align-content:start;gap:12px;overflow-y:auto;padding:12px 20px 20px}
.kq-trong{flex:1;display:flex;align-items:center;justify-content:center;padding:32px;text-align:center;font-size:12px;line-height:1.6;color:var(--ink-muted)}
.kq-chan{display:flex;align-items:center;gap:10px;padding:12px 20px;border-top:1px solid var(--line)}
.kq-chan span{flex:1;font-size:13px;color:var(--ink-muted)}`;
  function napCss() {
    if (document.getElementById("kho-qua-css")) return;
    const st = document.createElement("style");
    st.id = "kho-qua-css";
    st.textContent = CSS;
    document.head.append(st);
  }

  // Một ô quà, đúng kiểu thanh quà TikTok: ảnh, tên, giá trên đồng xu.
  function oQua(gift, { chon = false, data = "" } = {}) {
    napCss();
    const gia = nhanGia(gift);
    return `<button type="button" class="gift-tile kq-o${chon ? " kq-chon" : ""}" ${data}>
      <span class="kq-anh">${
        gift.image_url
          ? `<img src="${esc(gift.image_url)}" alt="" loading="lazy" referrerpolicy="no-referrer"
               onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'🎁'}))" />`
          : "🎁"
      }</span>
      <span class="kq-ten">${esc(gift.name)}</span>
      ${gia ? `<span class="gift-coin">${gia}</span>` : ""}
    </button>`;
  }

  // Tra món trong kho: theo MÃ trước, rồi theo tên đã bỏ dấu (luật cũ chỉ lưu tên).
  function timQua(kho, { id, ten } = {}) {
    const list = Array.isArray(kho) ? kho : [];
    if (id != null && id !== "") {
      const g = list.find((x) => String(x.id) === String(id));
      if (g) return g;
    }
    const khoa = boDau(String(ten || "").trim());
    if (!khoa) return null;
    // Tên cũ (10-11-2026): kho trả tên tiếng Việt, luật cũ có thể lưu "Rose" — ten_khac giữ tên cũ của món.
    const trung = (x) => boDau(x.name) === khoa || (Array.isArray(x.ten_khac) && x.ten_khac.some((t) => boDau(t) === khoa));
    return list.find((x) => x.image_url && trung(x)) || list.find(trung) || null;
  }

  // Icon quà như cột "Giá trị" của bảng luật: chỉ ảnh, tên nằm trong tooltip. Không có ảnh thì hiện chữ.
  function icon(kho, qua, { co = 32 } = {}) {
    napCss();
    const g = timQua(kho, qua);
    const ten = qua?.ten || g?.name || "—";
    if (!g || !g.image_url) return esc(ten);
    const tip = g.diamond_count != null ? `${ten} · ${g.diamond_count} xu` : ten;
    return `<img src="${esc(g.image_url)}" alt="${esc(ten)}" title="${esc(tip)}" loading="lazy" referrerpolicy="no-referrer"
      class="kq-icon luat-qua-anh" style="width:${co}px;height:${co}px" />`;
  }

  // Hộp chọn quà. `nhieu`: bấm để bật/tắt nhiều món, rồi bấm Xong. Trả Promise: danh sách {id, ten} đã chọn,
  // hoặc null nếu đóng mà không bấm Xong. `gop`: gộp quà trùng tên (chỉ dùng khi nơi gọi khớp theo tên).
  let lop = null;
  function chon({ kho = [], daChon = [], nhieu = true, gop = false, tieuDe = "Kho quà TikTok" } = {}) {
    napCss();
    if (!lop) {
      lop = document.createElement("div");
      lop.className = "kq-lop gumballz-lop-mo";
      lop.hidden = true;
      lop.innerHTML = `<div class="kq-hop gumballz-modal pop" role="dialog" aria-modal="true">
        <div class="kq-dau"><div style="flex:1;min-width:0"><h3 class="card-title kq-tieu-de"></h3><p class="kq-dem"></p></div>
          <button type="button" class="btn btn-ghost btn-sm kq-dong">Đóng</button></div>
        <div class="kq-tim"><input type="text" class="input" placeholder="Tìm tên quà, hoặc gõ số xu (vd 99, 10-99)…" /></div>
        <div class="kq-luoi"></div>
        <p class="kq-trong" hidden>Kho quà trống. Danh sách quà do chính trang LIVE của TikTok tải xuống, nên app chỉ thu thập được
          khi bạn bấm Kết nối vào một phòng đang LIVE. Kết nối một lần là kho tự đầy và được lưu lại.</p>
        <div class="kq-chan"><span class="kq-so"></span><button type="button" class="btn btn-ghost btn-sm kq-bo">Bỏ chọn hết</button>
          <button type="button" class="btn btn-primary btn-sm kq-xong">Xong</button></div>
      </div>`;
      document.body.append(lop);
    }
    const $ = (s) => lop.querySelector(s);
    const ds = [...kho].filter((g) => g && g.name).sort((a, b) => (a.diamond_count ?? 1e9) - (b.diamond_count ?? 1e9) || a.name.localeCompare(b.name));
    const khoa = (q) => (q.id ? "#" + q.id : "@" + boDau(q.ten));
    const daCo = new Map(daChon.map((q) => [khoa(q), { id: q.id ?? null, ten: q.ten }]));
    $(".kq-tieu-de").textContent = tieuDe;
    $(".kq-dem").textContent = ds.length ? `${new Set(ds.map((g) => g.name)).size} quà — bấm để ${nhieu ? "chọn / bỏ chọn" : "chọn"}` : "";
    $(".kq-chan").hidden = !nhieu;
    $(".kq-trong").hidden = ds.length > 0;
    $(".kq-luoi").hidden = ds.length === 0;
    const timEl = $(".kq-tim input");
    timEl.value = "";
    const ve = () => {
      // Gõ số = tìm theo giá (public/shared/tim-qua.js); chữ = theo tên như cũ.
      const q = window.GumballZTimQua ? GumballZTimQua.doc(timEl.value) : (timEl.value.trim() ? { chu: boDau(timEl.value.trim()) } : null);
      let hien = q ? ds.filter((g) => (window.GumballZTimQua ? GumballZTimQua.khop(g, q) : boDau([g.name, ...(g.ten_khac || [])].join(" ")).includes(q.chu))) : ds;
      if (gop) hien = nhomTheoTen(hien);
      $(".kq-luoi").innerHTML = hien
        .map((g) => oQua(g, { chon: daCo.has(khoa({ id: g.id ? String(g.id) : null, ten: g.name })) || daCo.has("@" + boDau(g.name)) || (g.ten_khac || []).some((t) => daCo.has("@" + boDau(t))), data: `data-id="${esc(g.id ?? "")}" data-ten="${esc(g.name)}"` }))
        .join("");
      $(".kq-so").textContent = `Đã chọn ${daCo.size} món`;
    };
    ve();
    lop.hidden = false;
    timEl.focus();
    return new Promise((xong) => {
      const ket = (kq) => {
        lop.hidden = true;
        lop.onclick = timEl.oninput = document.onkeydown = null;
        xong(kq);
      };
      timEl.oninput = ve;
      document.onkeydown = (e) => { if (e.key === "Escape") ket(null); };
      lop.onclick = (e) => {
        if (e.target === lop || e.target.closest(".kq-dong")) return ket(null);
        if (e.target.closest(".kq-xong")) return ket([...daCo.values()]);
        if (e.target.closest(".kq-bo")) { daCo.clear(); return ve(); }
        const o = e.target.closest(".kq-o");
        if (!o) return;
        const q = { id: o.dataset.id || null, ten: o.dataset.ten };
        if (!nhieu) return ket([q]);
        const k = khoa(q);
        // Món cũ chỉ lưu tên (cấu hình trước 09-11): bấm vào là thay bằng bản có mã.
        const kTen = "@" + boDau(q.ten);
        if (daCo.has(k)) daCo.delete(k);
        else if (daCo.has(kTen)) daCo.delete(kTen);
        else daCo.set(k, q);
        ve();
      };
    });
  }

  window.KhoQua = { boDau, nhomTheoTen, nhanGia, oQua, timQua, icon, chon, esc };
})();
