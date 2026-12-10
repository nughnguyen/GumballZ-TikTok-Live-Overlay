// Trang cài — mục Live Fest (21-11-2026, chủ). Khối "livefest" của Lớp phủ:
// cột icon quà + phiếu của sự kiện TikTok Live Fest, tĩnh, không đếm.
//
// Dùng chung đường lưu / kho quà / khung xem trước của lop-phu-admin.js
// (window.LopPhuAdmin) và vẽ lại theo sự kiện "lop-phu-ve" của nó.
//
// Quà lấy từ KHO QUÀ (chủ chọn 21-11-2026): kho tự học món mới khi đang LIVE,
// nên lúc đầu có thể chưa có quà Live Fest nào. Mỗi lần mở trang (và nút "Tự tìm
// trong kho quà") điền các ô còn trống bằng món có chữ "fest" ĐẦU MỘT TỪ (không
// dính "Manifesting") và ĐÚNG GIÁ của ô.
(function () {
  const A = window.LopPhuAdmin;
  const dsEl = document.getElementById("lf-ds");
  if (!A || !dsEl) return;

  const thongBao = (chu, kieu) => window.thongBao?.(chu, kieu);
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const TOI_DA = 8;

  const lf = () => A.layState()?.config?.liveFest || null;
  const luuLf = (fn) => {
    const cu = lf();
    if (!cu) return null;
    const moi = fn(structuredClone(cu));
    return A.luu({ liveFest: moi });
  };

  // ---------- Tuỳ chọn đầu mục ----------

  document.querySelectorAll(".btn-lf-huong").forEach((b) =>
    b.addEventListener("click", () => luuLf((x) => ({ ...x, huong: b.dataset.lfHuong })))
  );
  const giaEl = document.getElementById("lf-gia");
  const tenEl = document.getElementById("lf-ten-qua");
  giaEl.addEventListener("change", () => luuLf((x) => ({ ...x, gia: giaEl.checked })));
  tenEl.addEventListener("change", () => luuLf((x) => ({ ...x, tenQua: tenEl.checked })));

  // ---------- Danh sách các mục ----------

  const congTac = (hanh, bat) =>
    `<label class="lp-cong-tac" title="Hiện / ẩn mục này"><input type="checkbox" data-lf="${hanh}" ${bat ? "checked" : ""} /><i></i></label>`;
  const oSo = (hanh, v, nhan) =>
    `<input type="number" min="0" max="999999" class="input lf-so" data-lf="${hanh}" value="${esc(v)}" aria-label="${nhan}" />`;
  const XU = `<span class="lf-xu-nho">🪙</span>`;
  const PHIEU = `<span class="lf-phieu-nho">🎟️</span>`;

  function dongDiem(khoa, d, icon, nhan) {
    return `<div class="lf-hang${d.hien ? "" : " tat"}">
      <span class="lf-hang-nhan">${nhan}</span>
      <span class="lf-hang-giua">${oSo(`${khoa}-so`, d.so, "Số lượng")}${icon}<span>=</span>${oSo(`${khoa}-diem`, d.diem, "Số điểm")}<span>điểm</span></span>
      ${congTac(`${khoa}-hien`, d.hien)}
    </div>`;
  }

  let chuKy = "";
  function ve() {
    const x = lf();
    if (!x) return;
    document.querySelectorAll(".btn-lf-huong").forEach((b) => b.classList.toggle("is-active", x.huong === b.dataset.lfHuong));
    giaEl.checked = x.gia;
    tenEl.checked = x.tenQua;
    const k = JSON.stringify(x);
    // Đang gõ trong một ô số: đừng vẽ lại dưới tay người dùng.
    if (k === chuKy || dsEl.contains(document.activeElement)) return;
    chuKy = k;
    const quaHtml = x.qua
      .map(
        (q, i) => `<div class="lf-hang lf-hang-qua${q.hien ? "" : " tat"}" data-i="${i}">
        <button type="button" class="lf-anh-nut" data-lf="chon" title="Chọn quà từ kho">${q.anh ? `<img src="${esc(q.anh)}" alt="" referrerpolicy="no-referrer" />` : "<span>+</span>"}</button>
        <span class="lf-hang-nhan">${q.ten ? esc(q.ten) : '<em>Chưa chọn quà</em>'}<small>Quà ${i + 1}</small></span>
        <span class="lf-hang-giua">${XU}${oSo("gia", q.kimCuong ?? "", "Giá xu")}</span>
        <button type="button" class="lp-nut-chu" data-lf="chon">${q.anh ? "Đổi" : "Chọn"}</button>
        <button type="button" class="lp-nut-nho nguy" data-lf="xoa" title="Xoá ô quà" aria-label="Xoá ô quà"><svg class="gumballz-icon gumballz-icon--xs" aria-hidden="true"><use href="/shared/icons.svg#gumballz-delete"></use></svg></button>
        ${congTac("qua-hien", q.hien)}
      </div>`
      )
      .join("");
    dsEl.innerHTML =
      dongDiem("xu", x.xu, XU, "Dòng xu") +
      quaHtml +
      `<div class="lf-hang${x.phieu.hien ? "" : " tat"}"><span class="lf-anh-nut tinh">${PHIEU}</span><span class="lf-hang-nhan">Phiếu<small>Icon phiếu Live Fest</small></span>${congTac("phieu-hien", x.phieu.hien)}</div>` +
      dongDiem("dongPhieu", x.dongPhieu, PHIEU, "Dòng phiếu");
    document.getElementById("lf-them").hidden = x.qua.length >= TOI_DA;
  }

  function chonQua(i) {
    A.moKhoQua({
      chonQua: (mon) =>
        luuLf((x) => {
          const q = x.qua[i];
          if (!q) return x;
          x.qua[i] = { ...q, giftId: mon.giftId, ten: mon.ten || "", anh: mon.anh || null, kimCuong: mon.kimCuong ?? q.kimCuong, hien: true };
          return x;
        }),
    });
  }

  dsEl.addEventListener("click", (e) => {
    const nut = e.target.closest("button[data-lf]");
    if (!nut) return;
    const i = Number(nut.closest("[data-i]")?.dataset.i);
    if (!Number.isInteger(i)) return;
    if (nut.dataset.lf === "chon") chonQua(i);
    else if (nut.dataset.lf === "xoa") luuLf((x) => ({ ...x, qua: x.qua.filter((_, j) => j !== i) }));
  });

  dsEl.addEventListener("change", (e) => {
    const el = e.target.closest("[data-lf]");
    if (!el) return;
    const h = el.dataset.lf;
    const i = Number(el.closest("[data-i]")?.dataset.i);
    const n = el.type === "number" ? Math.max(0, Math.round(Number(el.value) || 0)) : null;
    luuLf((x) => {
      if (h === "xu-hien") x.xu.hien = el.checked;
      else if (h === "xu-so") x.xu.so = Math.max(1, n);
      else if (h === "xu-diem") x.xu.diem = n;
      else if (h === "dongPhieu-hien") x.dongPhieu.hien = el.checked;
      else if (h === "dongPhieu-so") x.dongPhieu.so = Math.max(1, n);
      else if (h === "dongPhieu-diem") x.dongPhieu.diem = n;
      else if (h === "phieu-hien") x.phieu.hien = el.checked;
      else if (h === "qua-hien" && x.qua[i]) x.qua[i].hien = el.checked;
      else if (h === "gia" && x.qua[i]) x.qua[i].kimCuong = el.value === "" ? null : n;
      return x;
    });
    el.blur();
  });

  document.getElementById("lf-them").addEventListener("click", () =>
    luuLf((x) => {
      if (x.qua.length < TOI_DA) x.qua.push({ id: "", hien: true, giftId: null, ten: "", anh: null, kimCuong: null });
      return x;
    })
  );

  // ---------- Tự điền từ kho quà ----------

  async function tuTim(baoKetQua) {
    const x = lf();
    if (!x) return;
    const trong = x.qua.map((q, i) => (!q.anh ? i : -1)).filter((i) => i >= 0);
    if (!trong.length) {
      if (baoKetQua) thongBao("Các ô quà đều đã có quà", "thuong");
      return;
    }
    const kho = await fetch("/api/gifts").then((r) => r.json()).catch(() => []);
    const fest = (Array.isArray(kho) ? kho : []).filter((g) => /\bfest/i.test(g?.name || "") && g.image_url);
    const daDung = new Set(x.qua.map((q) => q.giftId).filter(Boolean));
    const dien = {};
    for (const i of trong) {
      const gia = x.qua[i].kimCuong;
      const g = fest.find((g) => !daDung.has(String(g.id)) && (gia == null || Number(g.diamond_count) === Number(gia)));
      if (!g) continue;
      daDung.add(String(g.id));
      dien[i] = g;
    }
    const so = Object.keys(dien).length;
    if (so) {
      await luuLf((y) => {
        for (const [i, g] of Object.entries(dien)) {
          const q = y.qua[i];
          if (q && !q.anh) y.qua[i] = { ...q, giftId: String(g.id), ten: g.name, anh: g.image_url, kimCuong: g.diamond_count ?? q.kimCuong };
        }
        return y;
      });
    }
    if (baoKetQua || so) {
      thongBao(
        so
          ? `Đã điền ${so} quà Live Fest từ kho quà`
          : "Kho quà chưa có quà Live Fest đúng giá — vào LIVE một lúc cho kho tự học, hoặc bấm Chọn để lấy tay",
        so ? "xong" : "thuong"
      );
    }
  }
  document.getElementById("lf-tu-tim").addEventListener("click", () => tuTim(true));

  // Bấm một quà trên khung xem trước (lop-phu.js gửi "gumballz-lf-chon-qua").
  const iframe = document.getElementById("preview");
  addEventListener("message", (e) => {
    if (e.origin !== location.origin || e.source !== iframe?.contentWindow) return;
    if (e.data?.loai !== "gumballz-lf-chon-qua") return;
    A.moMuc?.("livefest", false);
    chonQua(Number(e.data.i));
  });

  let daTuTim = false;
  addEventListener("lop-phu-ve", () => {
    ve();
    if (!daTuTim && lf()) {
      daTuTim = true;
      tuTim(false);
    }
  });
  ve();
})();
