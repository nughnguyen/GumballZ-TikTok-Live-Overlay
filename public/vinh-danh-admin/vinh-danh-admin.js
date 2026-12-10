// Khung vinh danh — mục cài trong trang Tính năng nâng cao (26-10-2026).
// Lưu qua /api/vinh-danh; trang OBS và khung xem trước nhận lại qua socket.
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const dsEl = $("vd-ds");
  if (!dsEl) return;
  const thongBao = (chu, kieu) => window.thongBao?.(chu, kieu);
  const hoi = (url, phuongThuc = "GET", than) =>
    fetch(url, {
      method: phuongThuc,
      headers: than ? { "Content-Type": "application/json" } : undefined,
      body: than ? JSON.stringify(than) : undefined,
    })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Lỗi máy chủ");
        return j;
      });

  let st = null;
  const so = (n) => new Intl.NumberFormat("vi-VN").format(Math.max(0, Math.round(Number(n) || 0)));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const URL_GOC = `${location.origin}/gumballz/vinhdanh.live`;
  // URL riêng của từng thẻ vẫn là trang vinh danh; ô URL của mục = URL lớp Phủ (28-10-2026).
  const URL_LOP_PHU = `${location.origin}/gumballz/lopphu.live`;
  $("vd-url").value = URL_LOP_PHU;

  async function chep(chu, bao) {
    try {
      await navigator.clipboard.writeText(chu);
    } catch {
      const t = document.createElement("textarea");
      t.value = chu;
      document.body.append(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    thongBao(bao, "xong");
  }
  $("vd-copy").addEventListener("click", () => chep(URL_LOP_PHU, "Đã chép URL lớp Phủ"));

  async function luu(thay) {
    try {
      st = await hoi("/api/vinh-danh/config", "POST", thay);
      ve();
    } catch (e) {
      thongBao(e.message || "Không lưu được", "loi");
    }
    return st;
  }
  const luuThe = (id, thay) => luu({ the: { id, ...thay } });

  $("vd-them").addEventListener("click", async () => {
    try {
      st = await hoi("/api/vinh-danh/the", "POST");
      dangMo = st.config.the[st.config.the.length - 1]?.id || dangMo;
      ve();
    } catch (e) {
      thongBao(e.message, "loi");
    }
  });
  $("vd-dat-lai").addEventListener("click", async () => {
    if (window.hoiDialog && !(await window.hoiDialog("Xoá xu đã đếm trong buổi live này? Top \"Buổi live\" về trống.", "Xoá", true))) return;
    st = await hoi("/api/vinh-danh/dat-lai", "POST").catch(() => st);
    ve();
  });

  function anhKhung(k) {
    if (k.loai === "top-frames") return `/likeboard/top-frames/layers/top-${k.hang}/ring.png`;
    return k.xemTruoc || k.anh;
  }

  let dangMo = null; // thẻ đang mở phần sửa
  function ve() {
    if (!st) return;
    dispatchEvent(new Event("vinh-danh-ve"));
    // Ô đang gõ dở: đừng vẽ lại đè lên chữ.
    const dangGo = document.activeElement?.closest?.("#vd-ds input[type=text]");
    if (dangGo) return veTrangThai();
    const khung = st.khung || [];
    dsEl.innerHTML = st.the.length
      ? st.the
          .map((t) => {
            const mo = t.id === dangMo;
            const n = t.nguoi;
            const tt = n
              ? `<img src="${esc(n.avatar || "/vao-phong/tim-doi/avt-chu-mac-dinh.svg")}" alt="" onerror="this.style.visibility='hidden'" /><span><b>${esc(n.ten)}</b>${n.xu ? ` · ${so(n.xu)} xu` : ""}</span>`
              : `<span class="vd-cho">${t.cheDo === "tay" ? (t.tiktokId ? "Chưa thấy @" + esc(t.tiktokId) + " trong phòng" : "Chưa gõ @ID") : "Chưa có ai đủ hạng " + t.hang}</span>`;
            return `<div class="vd-the-o${mo ? " mo" : ""}${t.bat ? "" : " tat"}" data-id="${esc(t.id)}">
  <div class="vd-the-dau">
    <label class="lp-cong-tac" title="Hiện / ẩn thẻ này"><input type="checkbox" data-k="bat" ${t.bat ? "checked" : ""} /><i></i></label>
    <button type="button" class="vd-mo" data-mo><b>${esc(t.ten)}</b><small>${t.cheDo === "tay" ? "Bằng tay" : "Tự động · " + ({ phien: "buổi live", tuan: "tuần", thang: "tháng" }[t.nguon]) + " · hạng " + t.hang}</small></button>
    <span class="vd-tt" data-tt>${tt}</span>
    <button type="button" class="btn btn-ghost btn-sm" data-url title="Chép URL OBS chỉ của thẻ này">URL riêng</button>
  </div>
  ${
    mo
      ? `<div class="vd-sua">
    <div class="lp-dong"><span class="lp-nhan">Tên thẻ</span><input type="text" class="input" data-k="ten" maxlength="40" value="${esc(t.ten)}" /></div>
    <div class="lp-dong"><span class="lp-nhan">Chế độ</span><span class="lp-seg">
      <button type="button" class="seg-btn${t.cheDo === "tu-dong" ? " is-active" : ""}" data-che-do="tu-dong">Tự động</button>
      <button type="button" class="seg-btn seg-divider${t.cheDo === "tay" ? " is-active" : ""}" data-che-do="tay">Bằng tay</button></span></div>
    ${
      t.cheDo === "tay"
        ? `<div class="lp-dong"><span class="lp-nhan">@ID TikTok<small>Người cần vinh danh</small></span><input type="text" class="input" data-k="tiktokId" maxlength="60" placeholder="vd: ngayi2k00" value="${esc(t.tiktokId)}" /></div>
    <div class="lp-dong"><span class="lp-nhan">Số xu tính trong</span><select class="input" data-k="nguon">${[["phien", "Buổi live này"], ["tuan", "Tuần này"], ["thang", "Tháng này"]].map(([v, c]) => `<option value="${v}"${t.nguon === v ? " selected" : ""}>${c}</option>`).join("")}</select></div>`
        : `<div class="lp-dong"><span class="lp-nhan">Xếp theo xu<small>Ai thả nhiều xu nhất</small></span><span class="lp-hang">
      <select class="input" data-k="nguon">${[["phien", "Buổi live này"], ["tuan", "Tuần này"], ["thang", "Tháng này"]].map(([v, c]) => `<option value="${v}"${t.nguon === v ? " selected" : ""}>${c}</option>`).join("")}</select>
      <select class="input" data-k="hang">${Array.from({ length: 10 }, (_, i) => `<option value="${i + 1}"${t.hang === i + 1 ? " selected" : ""}>Top ${i + 1}</option>`).join("")}</select></span></div>`
    }
    <div class="lp-dong"><span class="lp-nhan">Tên hiển thị<small>Để trống = tên TikTok</small></span><input type="text" class="input" data-k="tenHien" maxlength="40" placeholder="Tên TikTok" value="${esc(t.tenHien)}" /></div>
    <div class="lp-dong"><span class="lp-nhan">Dưới tên</span><span class="lp-hang">
      <select class="input" data-k="duoi">${[["xu", "Số xu"], ["nhan", "Chữ"], ["ca-hai", "Chữ + xu"], ["khong", "Không"]].map(([v, c]) => `<option value="${v}"${t.duoi === v ? " selected" : ""}>${c}</option>`).join("")}</select>
      ${t.duoi === "nhan" || t.duoi === "ca-hai" ? `<input type="text" class="input vd-nhan-o" data-k="nhan" maxlength="30" placeholder="KING" value="${esc(t.nhan)}" />` : ""}</span></div>
    <div class="lp-dong"><span class="lp-nhan">Bố cục</span><span class="lp-seg">
      <button type="button" class="seg-btn${t.boCuc === "doc" ? " is-active" : ""}" data-bo-cuc="doc">Tên dưới</button>
      <button type="button" class="seg-btn seg-divider${t.boCuc === "ngang" ? " is-active" : ""}" data-bo-cuc="ngang">Tên bên phải</button></span></div>
    ${(khung.find((k) => k.ma === t.khung) || {}).loai === "v3" ? `<div class="lp-dong"><span class="lp-nhan">Kiểu khung<small>Cùng bố cục, cùng ô tên</small></span><span class="lp-seg">
      <button type="button" class="seg-btn${t.kieuKhung !== "tinh" ? " is-active" : ""}" data-kieu-khung="dong">Động (SVGA)</button>
      <button type="button" class="seg-btn seg-divider${t.kieuKhung === "tinh" ? " is-active" : ""}" data-kieu-khung="tinh">Tĩnh (PNG)</button></span></div>` : ""}
    <div class="lp-dong"><span class="lp-nhan">Cỡ</span><div class="lp-truot"><input type="range" min="40" max="250" step="5" value="${t.co}" data-k="co" /><span data-co-so>${t.co}%</span></div></div>
    <div class="vd-khung-luoi" role="radiogroup" aria-label="Chọn khung">${khung
      .map((k) => `<button type="button" class="vd-khung-o${k.ma === t.khung ? " chon" : ""}" data-khung="${esc(k.ma)}" title="${esc(k.ten)}" role="radio" aria-checked="${k.ma === t.khung}"><img src="${esc(anhKhung(k))}" alt="" loading="lazy" /><small>${esc(k.ten)}</small></button>`)
      .join("")}</div>
    <div class="vd-chan"><button type="button" class="btn btn-danger btn-sm" data-xoa><svg class="gumballz-icon" aria-hidden="true"><use href="/shared/icons.svg#gumballz-delete"></use></svg>Xoá thẻ</button></div>
  </div>`
      : ""
  }
</div>`;
          })
          .join("")
      : '<p class="vp-trong">Chưa có thẻ nào — bấm "Thêm thẻ".</p>';
  }

  // Chỉ vẽ lại dòng trạng thái (ai đang lên thẻ) khi người dùng đang gõ.
  function veTrangThai() {
    for (const t of st.the) {
      const o = dsEl.querySelector(`[data-id="${CSS.escape(t.id)}"] [data-tt]`);
      if (!o) continue;
      const n = t.nguoi;
      o.innerHTML = n ? `<img src="${esc(n.avatar || "")}" alt="" /><span><b>${esc(n.ten)}</b>${n.xu ? ` · ${so(n.xu)} xu` : ""}</span>` : '<span class="vd-cho">Chưa có người</span>';
    }
  }

  const idCua = (el) => el.closest("[data-id]")?.dataset.id;
  dsEl.addEventListener("click", (e) => {
    const id = idCua(e.target);
    if (!id) return;
    if (e.target.closest("[data-mo]")) {
      dangMo = dangMo === id ? null : id;
      return ve();
    }
    if (e.target.closest("[data-url]")) return chep(`${URL_GOC}?the=${encodeURIComponent(id)}`, "Đã chép URL riêng của thẻ");
    const cd = e.target.closest("[data-che-do]");
    if (cd) return luuThe(id, { cheDo: cd.dataset.cheDo });
    const bc = e.target.closest("[data-bo-cuc]");
    if (bc) return luuThe(id, { boCuc: bc.dataset.boCuc });
    const kk = e.target.closest("[data-kieu-khung]");
    if (kk) return luuThe(id, { kieuKhung: kk.dataset.kieuKhung });
    const k = e.target.closest("[data-khung]");
    if (k) return luuThe(id, { khung: k.dataset.khung });
    if (e.target.closest("[data-xoa]")) {
      (async () => {
        if (window.hoiDialog && !(await window.hoiDialog("Xoá thẻ này?", "Xoá", true))) return;
        st = await hoi(`/api/vinh-danh/the/${encodeURIComponent(id)}`, "DELETE").catch(() => st);
        ve();
      })();
    }
  });
  dsEl.addEventListener("change", (e) => {
    const id = idCua(e.target);
    const k = e.target.dataset.k;
    if (!id || !k) return;
    const v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    luuThe(id, { [k]: k === "hang" || k === "co" ? Number(v) : v });
  });
  // Ô chữ: lưu khi ngừng gõ một chút; thanh cỡ: số % chạy theo tay.
  let henGo = null;
  dsEl.addEventListener("input", (e) => {
    const id = idCua(e.target);
    const k = e.target.dataset.k;
    if (!id || !k) return;
    if (k === "co") {
      const s = e.target.parentElement.querySelector("[data-co-so]");
      if (s) s.textContent = `${e.target.value}%`;
      return;
    }
    if (e.target.type !== "text") return;
    clearTimeout(henGo);
    const v = e.target.value;
    henGo = setTimeout(() => luuThe(id, { [k]: v }), 500);
  });
  dsEl.addEventListener("focusout", (e) => {
    if (e.target.matches?.("input[type=text]")) setTimeout(ve, 0);
  });

  const socket = io();
  socket.on("vinh-danh", (moi) => {
    st = moi;
    if (!dangMo && st.the[0]) dangMo = st.the[0].id;
    ve();
  });
  hoi("/api/vinh-danh")
    .then((moi) => {
      st = moi;
      if (!dangMo && st.the[0]) dangMo = st.the[0].id;
      ve();
    })
    .catch(() => {});

  window.VinhDanhAdmin = { bat: () => st?.config?.bat !== false, luu: (thay) => luu(thay) };
})();
