// Thẻ quyền dùng "Tính năng nâng cao" trong mục Vào phòng (19-10-2026, chủ).
//
// Gói trả phí mã "nang-cao" (giá do máy chủ gửi, xem src/lib/tinh-nang.ts bên
// cây web): sáu luật Top 1–4 / Hộ vệ / Super Fan và bộ 101 video Vào phòng mới.
// Dùng thử 30 ngày một lần, rồi gói 1 ngày / 30 ngày / 1 năm / trọn đời —
// trọn đời có giá ưu đãi trong 20 ngày đầu của tài khoản. Bán y như Hủ quà:
// mua bằng hộp QR chung (window.GumballZMuaTinhNang của hu-qua-admin.js).
//
// Khoá thật nằm ở server/vao-phong.js (luật đặc biệt và video của bộ không chạy
// khi hết hạn); ở đây chỉ vẽ trạng thái và chỗ mua.
(function () {
  const MA = "nang-cao";
  const $ = (id) => document.getElementById(id);
  const esc = (x) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const tien = (n) => Number(n || 0).toLocaleString("vi-VN") + "đ";
  const ngay = (iso) => (iso ? new Date(iso).toLocaleDateString("vi-VN") : "");
  const thongBao = (chu, kieu) => window.thongBao?.(chu, kieu);
  // 24-10-2026 (chủ: "bị chia nhỏ, khó hiểu cho thanh toán"): MỘT thẻ "Gói Nâng
  // cao" (#vp-the-goi) là chỗ duy nhất xem quyền / dùng thử / mua. Gói gồm BXH
  // và User (Top 1–4, Hộ vệ, Super Fan), Tim đội (gia nhập + 6 bậc) và bộ 101
  // video. Hai thẻ tính năng chỉ nhận lớp "nc-khoa" (mờ + dòng báo khoá), nhãn
  // trên thanh nhóm đổi theo trạng thái gói.
  const THE = [
    { el: $("vp-the-goi"), tien: "nc-", hinh: "/vao-phong/tim-doi/heart-me.webp", gioiThieu: "BXH Top 1–4 Tứ Linh, Hộ vệ, Super Fan, Tim đội (gia nhập + 6 bậc) và <b>bộ 101 video Vào phòng mới</b>", khoa: "BXH Top, Hộ vệ, Super Fan, Tim đội và bộ 101 video" },
  ].filter((t) => t.el);
  if (!THE.length) return;
  const the = THE[0].el;
  const THE_KHOA = ["vp-the-tiktok", "tc-tim-doi-the"].map($).filter(Boolean);

  let quyen = null;
  let loi = null;
  let dangNhap = true;

  function theGoi(g, HINH) {
    const ten = g.ten || `${g.ngay} ngày`;
    return `<button type="button" class="lp-goi-nut${g.tronDoi ? " tron-doi" : ""}" data-ngay="${g.ngay}" title="Mua ${esc(ten)} — ${tien(g.gia)}">
      <span class="lp-goi-dau"><b class="lp-goi-ten">${esc(ten)}</b>${g.phu ? `<span class="lp-goi-phu">${esc(g.phu)}</span>` : ""}</span>
      <span class="lp-goi-giam${g.giam ? "" : " trong"}${g.giaPartner ? " partner" : ""}">${g.giam ? `${g.giaPartner ? "Partner " : ""}-${g.giam}%` : ""}</span>
      <span class="lp-goi-hinh"><img class="lp-goi-anh lp-goi-icon" src="${HINH}" alt="" draggable="false" />${g.tronDoi ? '<i class="lp-goi-vuong" aria-hidden="true">👑</i>' : ""}</span>
      <span class="lp-goi-gia">${tien(g.gia)}</span>
      <s class="lp-goi-goc${g.giaGoc > g.gia ? "" : " trong"}">${g.giaGoc > g.gia ? tien(g.giaGoc) : ""}</s>
      ${
        g.tronDoi || g.uuDai
          ? `<span class="lp-goi-chan vang"><span aria-hidden="true">👑</span>${esc(g.uuDai || "Dùng mãi mãi")}</span>`
          : `<span class="lp-goi-chan">≈ ${tien(Math.round(g.gia / Math.max(1, g.ngay)))} / ngày</span>`
      }
      ${
        g.kc
          ? `<span class="lp-goi-kc" role="button" tabindex="0" data-kc-ngay="${g.ngay}" title="Trả bằng KC trong ví — ${so(g.kc)} KC">
        <span class="lp-goi-kc-nhan">Trả bằng KC</span>
        <b>${so(g.kc)} KC</b>
        ${g.kcGoc > g.kc ? `<s>${so(g.kcGoc)}</s><i>−${g.kcGiam}%</i>` : ""}
      </span>`
          : ""
      }
    </button>`;
  }
  const so = (n) => Number(n || 0).toLocaleString("vi-VN");

  async function hoi(lamMoi = false) {
    const st = await fetch(`/api/tinh-nang${lamMoi ? "?lamMoi=1" : ""}`)
      .then((r) => r.json())
      .catch(() => null);
    loi = st?.loi || (st ? null : "Không hỏi được trạng thái.");
    dangNhap = st ? st.dangNhap !== false : true;
    quyen = st?.tinhNang?.find((t) => t.ma === MA) || null;
    ve();
  }

  // Thẻ đang mở hay khoá — trang Vào phòng đọc để làm mờ luật / video bị khoá.
  const duocDung = () => Boolean(quyen?.duocDung);
  window.GumballZNangCao = {
    duocDung,
    moMua: () => {
      if (the.hidden) window.GumballZVaoPhongNhom?.("bxh");
      the.scrollIntoView({ behavior: "smooth", block: "start" });
    },
  };

  function ve() {
    for (const t of THE) veThe(t);
    const khoa = !duocDung();
    for (const el of THE_KHOA) el.classList.toggle("nc-khoa", khoa);
    // Nhãn nhỏ trên thanh nhóm / đầu thẻ: tình trạng gói nói ngắn gọn.
    const tt = quyen?.trangThai;
    const chu = !quyen ? "Gói Nâng cao" : !khoa ? (quyen.tronDoi ? "✓ Trọn đời" : tt === "da-mua" ? "✓ Đã mua" : "✓ Dùng thử") : tt === "chua-dung-thu" ? "🔒 Dùng thử 30 ngày" : "🔒 Hết hạn";
    for (const el of document.querySelectorAll("[data-goi-nhan], [data-goi-dau]")) {
      el.textContent = chu;
      el.classList.toggle("khoa", khoa);
    }
  }

  function veThe({ el, tien: tt0, hinh, gioiThieu, khoa }) {
    const id = (x) => $(tt0 + x);
    const nhan = id("quyen-nhan");
    const chu = id("quyen-chu");
    const nutThu = id("dung-thu");
    const goi = id("goi");
    const loiEl = id("quyen-loi");
    const chuaCo = /404/.test(loi || "");
    loiEl.hidden = !loi;
    loiEl.textContent = !loi
      ? ""
      : chuaCo
        ? "Máy chủ TODO-GumballZ-domain chưa mở gói này (website chưa cập nhật). Dùng thử và mua sẽ mở ngay khi website cập nhật xong."
        : `Chưa hỏi được máy chủ: ${loi}${quyen ? " — đang dùng trạng thái đã lưu." : ""}`;
    el.classList.toggle("nc-khoa", !duocDung());
    nutThu.hidden = true;
    goi.hidden = true;
    if (!dangNhap) {
      nhan.className = "lp-nhan-quyen";
      nhan.textContent = "";
      chu.textContent = "Kích hoạt key GumballZ Live để dùng Gói Nâng cao — key vĩnh viễn, không còn dùng thử hay mua gói.";
      return;
    }
    if (!quyen) {
      nhan.textContent = "";
      chu.textContent = loi ? "Chưa biết trạng thái gói." : "Đang kiểm tra quyền dùng…";
      return;
    }
    const tt = quyen.trangThai;
    nhan.className = `lp-nhan-quyen ${quyen.duocDung ? "ok" : tt === "chua-dung-thu" ? "" : "het"}`;
    nhan.textContent =
      tt === "chua-dung-thu" ? "Chưa dùng" : !quyen.duocDung ? "Hết hạn" : quyen.tronDoi ? "Trọn đời" : tt === "da-mua" ? "Đã mua" : "Dùng thử";
    if (quyen.tronDoi && quyen.duocDung) {
      chu.innerHTML = "Đã mua <b>trọn đời</b> — dùng mãi mãi, kèm mọi tính năng mới của gói.";
      return;
    }
    if (tt === "chua-dung-thu") {
      chu.innerHTML = `${gioiThieu}. <b>Dùng thử miễn phí ${quyen.dungThuNgay || 30} ngày</b>, sau đó mua theo gói.`;
    } else if (quyen.quaHanTrongPhien) {
      chu.innerHTML = `Đã hết hạn ngày ${ngay(quyen.hetHan)} — <b>vẫn chạy tới khi tắt app</b> để không cắt ngang buổi live. Gia hạn để dùng tiếp lần sau.`;
    } else if (quyen.duocDung) {
      chu.innerHTML = `${tt === "da-mua" ? "Đã mua" : "Đang dùng thử"} — dùng tới <b>${ngay(quyen.hetHan)}</b> (còn ${quyen.conNgay} ngày). Mua thêm thì số ngày nối tiếp sau hạn hiện tại.`;
    } else {
      chu.innerHTML = `Đã hết hạn ngày ${ngay(quyen.hetHan)}. ${khoa} tạm khoá cho tới khi gia hạn.`;
    }
    nutThu.hidden = tt !== "chua-dung-thu";
    goi.hidden = false;
    const dsGoi = quyen.goi || [];
    const coKc = dsGoi.some((g) => g.kc);
    const uuDaiKc = dsGoi.find((g) => g.kcUuDai)?.kcUuDai;
    goi.innerHTML =
      (coKc
        ? `<p class="lp-goi-kc-nhac">💎 Trả bằng KC trong ví rẻ hơn 40%${uuDaiKc ? ` · <b>${esc(uuDaiKc)}: giảm thêm 60%</b>` : ""}. Bấm ô KC dưới giá để trả ngay; bấm thẻ gói để chuyển khoản QR.</p>`
        : "") + dsGoi.map((g) => theGoi(g, hinh)).join("");
    // Chưa mua / hết hạn: mở sẵn bảng giá cho thấy số tiền ngay.
    const chiTiet = goi.closest("details");
    if (chiTiet && !quyen.duocDung && !chiTiet.dataset.daMoTuDong) {
      chiTiet.open = true;
      chiTiet.dataset.daMoTuDong = "1";
    }
  }

  // ---------- Trả bằng KC (24-10-2026) ----------
  // Số dư ví lấy từ shared/kc.js (sự kiện gumballz-wallet-change). Máy chủ tự tính
  // giá KC (−40%, 2 tháng đầu của tài khoản giảm thêm 60%), trừ ví và gia hạn
  // trong một giao dịch; maGiaoDich mới cho mỗi lần bấm chống trừ hai lần.
  let viKc = null;
  addEventListener("gumballz-wallet-change", (e) => {
    if (e.detail?.vi) viKc = e.detail.vi;
  });
  const maGiaoDich = () => (crypto.randomUUID ? crypto.randomUUID() : `gd-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
  async function moNap(chu) {
    if (await window.hoiDialog?.(chu, "Nạp KC")) window.GumballZKc?.openTopUp();
  }
  async function traKc(ngay, nut) {
    const g = (quyen?.goi || []).find((x) => x.ngay === ngay);
    if (!g?.kc) return;
    const ten = g.tronDoi ? "Trọn đời" : g.ten;
    if (viKc && viKc.soDu < g.kc) return moNap(`Ví còn ${so(viKc.soDu)} KC, gói ${ten} cần ${so(g.kc)} KC. Nạp thêm KC?`);
    const dongY = await window.hoiDialog?.(`Trả ${so(g.kc)} KC cho Gói Nâng cao — ${ten}?${viKc ? ` Ví còn ${so(viKc.soDu)} KC.` : ""}`, "Trả KC");
    if (!dongY) return;
    nut?.classList.add("dang");
    const res = await fetch("/api/tinh-nang/mua-kc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ma: MA, ngay, maGiaoDich: maGiaoDich() }),
    }).catch(() => null);
    nut?.classList.remove("dang");
    const d = res ? await res.json().catch(() => ({})) : {};
    if (res?.status === 402 || d.thieuKc) return moNap(`${d.error || "Ví không đủ KC."} Nạp thêm KC?`);
    if (!res || !res.ok) return thongBao(d.error || "Không trả được bằng KC", "loi");
    if (typeof d.soDu === "number" && window.GumballZKc?.account) window.GumballZKc.updateWallet({ soDu: d.soDu }, window.GumballZKc.account);
    else window.GumballZKc?.refreshWallet?.();
    quyen = d.trangThai?.tinhNang?.find((t) => t.ma === MA) || quyen;
    loi = null;
    ve();
    thongBao(`Đã mở Gói Nâng cao — ${ten} (trả ${so(d.kc ?? g.kc)} KC)`, "xong");
  }

  async function dungThu(nut) {
    nut.disabled = true;
    const res = await fetch("/api/tinh-nang/dung-thu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ma: MA }),
    }).catch(() => null);
    nut.disabled = false;
    const d = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok) return thongBao(d.error || "Không bắt đầu dùng thử được", "loi");
    thongBao("Đã mở gói — dùng thử 30 ngày", "xong");
    quyen = d.tinhNang?.find((t) => t.ma === MA) || quyen;
    loi = null;
    ve();
  }
  for (const { tien: tt0 } of THE) {
    $(tt0 + "quyen-lam-moi")?.addEventListener("click", () => hoi(true));
    $(tt0 + "dung-thu")?.addEventListener("click", (e) => dungThu(e.currentTarget));
    $(tt0 + "goi")?.addEventListener("click", (e) => {
      const kc = e.target.closest("[data-kc-ngay]");
      if (kc) {
        e.stopPropagation();
        return traKc(Number(kc.dataset.kcNgay), kc);
      }
      const nut = e.target.closest(".lp-goi-nut");
      if (!nut) return;
      if (window.GumballZMuaTinhNang) window.GumballZMuaTinhNang(MA, nut.dataset.ngay);
      else thongBao("Chưa mở được hộp thanh toán — tải lại trang.", "loi");
    });
  }

  // Mua xong / dùng thử ở chỗ khác: server phát lại trạng thái Vào phòng, kèm
  // cờ nangCao — đổi thì hỏi lại để vẽ đúng hạn mới.
  let cu = null;
  addEventListener("vao-phong-ve", () => {
    const moi = window.GumballZVaoPhongState?.()?.nangCao;
    if (moi === undefined || moi === cu) return;
    const lanDau = cu === null;
    cu = moi;
    if (!lanDau) hoi();
  });
  hoi();
})();

