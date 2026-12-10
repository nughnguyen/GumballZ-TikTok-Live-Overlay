// Mục Hủ quà trong trang Lớp phủ màn hình (28-09-2026).
//
// Hai phần:
//   • THẺ QUYỀN DÙNG — Hủ quà là tính năng trả phí: dùng thử miễn phí 30 ngày
//     (một lần cho mỗi tài khoản), rồi mua gói 1 ngày / 30 ngày / 1 năm / trọn
//     đời (bảng giá 28-09-2026, thẻ theo ảnh thiết kế của chủ). Trạng thái
//     và giá đến từ máy chủ qua /api/tinh-nang (server/tinh-nang.js); mua bằng
//     QR chuyển khoản như cửa hàng hiệu ứng, tiền về là tự gia hạn.
//   • TUỲ CHỈNH — lưu qua LopPhuAdmin.luu({ hu: … }) của lop-phu-admin.js, nên
//     khung xem trước và OBS đổi theo ngay như mọi khối khác.
//
// `socket` là của likeboard-admin.js.
(function () {
  const MA = "hu-qua";
  const A = () => window.LopPhuAdmin;
  const $ = (id) => document.getElementById(id);
  const tien = (n) => Number(n || 0).toLocaleString("vi-VN") + "đ";
  const ngay = (iso) => (iso ? new Date(iso).toLocaleDateString("vi-VN") : "");

  let quyen = null; // mục "hu-qua" trong trạng thái tính năng
  let loi = null;

  // Hình trên thẻ gói: hình HỦ của chính tính năng (04-10-2026 — thay hình lịch
  // cũ, theo yêu cầu chủ), thẻ Trọn đời thêm vương miện.
  const HINH_TINH_NANG = "/likeboard/jar-3d/assets/jar-luxury.png";
  const esc = (x) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function theGoi(g) {
    const ten = g.ten || `${g.ngay} ngày`;
    const hinh = `<img class="lp-goi-anh lp-goi-icon" src="${HINH_TINH_NANG}" alt="" draggable="false" />${g.tronDoi ? '<i class="lp-goi-vuong" aria-hidden="true">👑</i>' : ""}`;
    return `<button type="button" class="lp-goi-nut${g.tronDoi ? " tron-doi" : ""}" data-ngay="${g.ngay}" title="Mua ${esc(ten)} — ${tien(g.gia)}">
      <span class="lp-goi-dau">
        <b class="lp-goi-ten">${esc(ten)}</b>
        ${g.phu ? `<span class="lp-goi-phu">${esc(g.phu)}</span>` : ""}
      </span>
      <span class="lp-goi-giam${g.giam ? "" : " trong"}${g.giaPartner ? " partner" : ""}">${g.giam ? `${g.giaPartner ? "Partner " : ""}-${g.giam}%` : ""}</span>
      <span class="lp-goi-hinh">${hinh}</span>
      <span class="lp-goi-gia">${tien(g.gia)}</span>
      <s class="lp-goi-goc${g.giaGoc > g.gia ? "" : " trong"}">${g.giaGoc > g.gia ? tien(g.giaGoc) : ""}</s>
      ${
        // Dòng chân CÙNG CHỖ ở mọi thẻ cho các thẻ cao đều nhau: gói ngày nói giá
        // mỗi ngày, gói trọn đời nói ưu đãi của nó.
        g.tronDoi || g.uuDai
          ? `<span class="lp-goi-chan vang"><span aria-hidden="true">👑</span>${esc(g.uuDai || "Dùng mãi mãi")}</span>`
          : `<span class="lp-goi-chan">≈ ${tien(Math.round(g.gia / Math.max(1, g.ngay)))} / ngày</span>`
      }
    </button>`;
  }

  // ---------- Thẻ quyền dùng ----------

  async function hoiQuyen(lamMoi = false) {
    const st = await fetch(`/api/tinh-nang${lamMoi ? "?lamMoi=1" : ""}`)
      .then((r) => r.json())
      .catch(() => null);
    loi = st?.loi || (st ? null : "Không hỏi được trạng thái.");
    quyen = st?.tinhNang?.find((t) => t.ma === MA) || null;
    veQuyen(st);
  }

  function veQuyen(st) {
    const nhan = $("hu-quyen-nhan");
    const chu = $("hu-quyen-chu");
    const nutThu = $("hu-dung-thu");
    const goi = $("hu-goi");
    const loiEl = $("hu-quyen-loi");
    loiEl.hidden = !loi;
    // 404 = website chưa có đường tính năng (chưa cập nhật), không phải lỗi của
    // máy này — nói đúng như vậy thay vì một mã lỗi.
    const chuaCo = /\b404\b/.test(loi || "");
    loiEl.textContent = !loi
      ? ""
      : chuaCo
        ? "Máy chủ TODO-GumballZ-domain chưa có tính năng này (website chưa được cập nhật). Dùng thử và mua gói sẽ mở ngay khi website cập nhật xong — không cần cài lại app."
        : `Chưa hỏi được máy chủ: ${loi}${quyen ? " — đang dùng trạng thái đã lưu." : ""}`;

    if (st && !st.dangNhap) {
      nhan.className = "lp-nhan-quyen";
      nhan.textContent = "";
      chu.textContent = "Kích hoạt key GumballZ Live để dùng Hủ quà — key vĩnh viễn, không còn dùng thử hay mua gói.";
      nutThu.hidden = true;
      goi.hidden = true;
      return;
    }
    if (!quyen) {
      nhan.textContent = "";
      chu.textContent = loi ? "Chưa biết trạng thái Hủ quà." : "Đang kiểm tra quyền dùng…";
      nutThu.hidden = true;
      goi.hidden = true;
      return;
    }

    const tt = quyen.trangThai;
    nhan.className = `lp-nhan-quyen ${quyen.duocDung ? "ok" : tt === "chua-dung-thu" ? "" : "het"}`;
    nhan.textContent =
      tt === "chua-dung-thu"
        ? "Chưa dùng"
        : !quyen.duocDung
          ? "Hết hạn"
          : quyen.tronDoi
            ? "Trọn đời"
            : tt === "da-mua"
              ? "Đã mua"
              : "Dùng thử";
    // Đã mua trọn đời: không còn gì để bán — cất cả bảng gói.
    if (quyen.tronDoi && quyen.duocDung) {
      chu.innerHTML = "Đã mua <b>trọn đời</b> — Hủ quà dùng mãi mãi, kèm mọi tính năng mới của Hủ quà.";
      nutThu.hidden = true;
      goi.hidden = true;
      return;
    }
    if (tt === "chua-dung-thu") {
      chu.innerHTML = `Quà rơi vào hủ trên lớp phủ, quà càng lớn viên càng to, đầy thì tràn ra màn hình. <b>Dùng thử miễn phí ${quyen.dungThuNgay || 30} ngày</b>, sau đó mua theo gói.`;
    } else if (quyen.quaHanTrongPhien) {
      chu.innerHTML = `Đã hết hạn ngày ${ngay(quyen.hetHan)} — hủ <b>vẫn chạy tới khi tắt app</b> để không cắt ngang buổi live. Gia hạn để dùng tiếp lần sau.`;
    } else if (quyen.duocDung) {
      chu.innerHTML = `${tt === "da-mua" ? "Đã mua" : "Đang dùng thử"} — dùng tới <b>${ngay(quyen.hetHan)}</b> (còn ${quyen.conNgay} ngày). Mua thêm thì số ngày nối tiếp sau hạn hiện tại.`;
    } else {
      chu.innerHTML = `Đã hết hạn ngày ${ngay(quyen.hetHan)}. Hủ không hiện trên OBS cho tới khi gia hạn.`;
    }
    nutThu.hidden = tt !== "chua-dung-thu";
    goi.hidden = false;
    goi.innerHTML = (quyen.goi || []).map(theGoi).join("");
  }

  $("hu-quyen-lam-moi").addEventListener("click", () => hoiQuyen(true));

  $("hu-dung-thu").addEventListener("click", async (e) => {
    // Giữ lại nút: sau await thì e.currentTarget đã là null.
    const nut = e.currentTarget;
    nut.disabled = true;
    const res = await fetch("/api/tinh-nang/dung-thu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ma: MA }),
    }).catch(() => null);
    nut.disabled = false;
    const d = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok) return thongBao(d.error || "Không bắt đầu dùng thử được", "loi");
    thongBao("Đã mở Hủ quà — dùng thử 30 ngày", "xong");
    quyen = d.tinhNang?.find((t) => t.ma === MA) || quyen;
    loi = null;
    veQuyen(d);
  });

  // ---------- Mua gói (QR) ----------

  const muaEl = $("hu-mua");
  let donDang = null;
  let henHoi = null;

  // Đặt mua một gói của một tính năng trả phí rồi mở hộp QR. Dùng chung cho
  // Hủ quà và mẫu BXH Rồng Vàng (likeboard-admin.js gọi window.GumballZMuaTinhNang).
  async function muaGoi(ma, ngay, nut) {
    if (nut) nut.disabled = true;
    const res = await fetch("/api/tinh-nang/mua", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ma, ngay: Number(ngay) }),
    }).catch(() => null);
    if (nut) nut.disabled = false;
    const d = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok) return thongBao(d.error || "Không đặt được đơn", "loi");
    moMua(d, ma);
  }
  window.GumballZMuaTinhNang = (ma, ngay) => muaGoi(ma, ngay);

  $("hu-goi").addEventListener("click", (e) => {
    const nut = e.target.closest(".lp-goi-nut");
    if (nut) muaGoi(MA, nut.dataset.ngay, nut);
  });

  function moMua(don, ma = MA) {
    donDang = { ...don, ma };
    $("hu-mua-ten").textContent = `Mua ${don.tieuDe || "Hủ quà"}`;
    $("hu-mua-gia").textContent = tien(don.amount);
    $("hu-mua-qr").src = don.vietQrUrl || "";
    $("hu-mua-nh").textContent = don.bank?.bankCode || "";
    $("hu-mua-stk").textContent = don.bank?.accountNumber || "";
    $("hu-mua-chutk").textContent = don.bank?.accountName || "";
    $("hu-mua-sotien").textContent = tien(don.amount);
    $("hu-mua-noidung").textContent = don.orderCode;
    $("hu-mua-trang-thai").textContent = "Đang chờ tiền về…";
    muaEl.classList.remove("hidden");
    muaEl.classList.add("flex");
    window.chotHoatAnhVao?.(muaEl);
    clearInterval(henHoi);
    henHoi = setInterval(hoiDon, 4000);
  }

  function dongMua() {
    clearInterval(henHoi);
    henHoi = null;
    donDang = null;
    muaEl.classList.add("hidden");
    muaEl.classList.remove("flex");
  }

  async function hoiDon() {
    if (!donDang) return;
    const ma = donDang.orderCode;
    const d = await fetch(`/api/tinh-nang/don/${encodeURIComponent(ma)}`)
      .then((r) => r.json())
      .catch(() => null);
    if (!donDang || donDang.orderCode !== ma || !d?.don) return;
    const s = d.don.status;
    if (s === "PAID" && donDang.ma !== MA) {
      const ten = donDang.tieuDe || "tính năng";
      dongMua();
      thongBao(`Đã nhận tiền — ${ten} đã mở`, "xong");
      return;
    }
    if (s === "PAID") {
      dongMua();
      quyen = d.trangThai?.tinhNang?.find((t) => t.ma === MA) || quyen;
      veQuyen(d.trangThai);
      thongBao(quyen?.tronDoi ? "Đã nhận tiền — Hủ quà trọn đời" : `Đã nhận tiền — Hủ quà dùng tới ${ngay(quyen?.hetHan)}`, "xong");
    } else if (s === "UNDERPAID") {
      $("hu-mua-trang-thai").textContent = "Đã nhận tiền nhưng THIẾU — liên hệ Zalo để được xử lý.";
    } else if (s === "EXPIRED" || s === "CANCELLED") {
      $("hu-mua-trang-thai").textContent = "Đơn đã hết hạn. Đóng lại và bấm mua lần nữa.";
      clearInterval(henHoi);
    }
  }

  $("hu-mua-dong").addEventListener("click", dongMua);
  $("hu-mua-kiem-tra").addEventListener("click", hoiDon);
  muaEl.addEventListener("click", (e) => e.target === muaEl && dongMua());
  // Trình duyệt bóp nhịp hẹn giờ của cửa sổ đang ẩn — quay lại là hỏi ngay.
  document.addEventListener("visibilitychange", () => !document.hidden && donDang && hoiDon());

  // ---------- Tuỳ chỉnh ----------

  const luuHu = (thay) => A()?.luu({ hu: thay });
  const huCfg = () => A()?.layState()?.config?.hu;

  $("hu-skin").addEventListener("click", (e) => {
    const nut = e.target.closest(".lp-skin-nut");
    if (nut && !nut.disabled) luuHu({ skin: nut.dataset.skin });
  });
  // Số đã bấm mà máy chủ chưa trả lời: bấm liên tiếp nhanh hơn máy chủ thì mỗi
  // cú vẫn cộng thêm một nấc, không bị tính lại từ số cũ.
  const dangCho = {};
  // delta là số, hoặc hàm (giá trị hiện tại) → bước, cho thang dài như cỡ quà 60–3000%.
  const buoc = (id, khoa, delta, min, max) =>
    $(id).addEventListener("click", async () => {
      const cfg = huCfg();
      if (!cfg) return;
      const hienTai = dangCho[khoa] ?? cfg[khoa];
      const v = Math.round(Math.min(max, Math.max(min, hienTai + (typeof delta === "function" ? delta(hienTai) : delta))) * 10) / 10;
      dangCho[khoa] = v;
      veTuyChinh();
      await luuHu({ [khoa]: v });
      if (dangCho[khoa] === v) {
        delete dangCho[khoa];
        veTuyChinh();
      }
    });
  // 21-10-2026: cỡ quà tới 300% (trên 160% là phóng đều mọi viên); 03-11-2026 (chủ): tới 3000%.
  // Bước to dần theo thang: tới 300% mỗi nấc 10%, tới 1000% mỗi nấc 50%, trên đó 100%.
  const CO_QUA_MAX = 30;
  const nacCo = (v, len) => (len ? (v < 3 ? 0.1 : v < 10 ? 0.5 : 1) : v <= 3 ? 0.1 : v <= 10 ? 0.5 : 1);
  buoc("hu-co-bot", "coQua", (v) => -nacCo(v, false), 0.6, CO_QUA_MAX);
  buoc("hu-co-them", "coQua", (v) => nacCo(v, true), 0.6, CO_QUA_MAX);

  // Độ chênh to nhỏ: kéo là khung xem trước đổi theo (gom nhịp cho đỡ dựng lại
  // cả hủ mỗi bước trượt).
  const chenhEl = $("hu-chenh");
  let henChenh = null;
  chenhEl.addEventListener("input", () => {
    $("hu-chenh-so").textContent = `${Math.round(Number(chenhEl.value) * 100)}%`;
    clearTimeout(henChenh);
    henChenh = setTimeout(() => luuHu({ chenh: Number(chenhEl.value) }), 120);
  });

  // Bật / tắt Top người tặng trên hủ (26-10-2026, theo yêu cầu chủ). Cấu hình
  // hu.top đã có từ trước, chỉ thiếu công tắc; trang OBS hu-qua.js ẩn cả hàng
  // ảnh Top 3 lẫn dòng chữ Top 10 khi tắt.
  $("hu-top-bat").addEventListener("change", (e) => luuHu({ top: Boolean(e.target.checked) }));

  // Cây thông Noel (02-12-2026): giây treo trên cành + người tuyết / tuần lộc.
  const treoEl = $("hu-noel-treo");
  let henTreo = null;
  let treoCho = null; // số đang kéo mà chưa lưu — đừng để lần vẽ lại kéo về số cũ
  treoEl.addEventListener("input", () => {
    treoCho = Number(treoEl.value);
    $("hu-noel-treo-so").textContent = `${treoCho} giây`;
    clearTimeout(henTreo);
    henTreo = setTimeout(async () => {
      const v = treoCho;
      await luuHu({ treoGiay: v });
      if (treoCho === v) treoCho = null;
    }, 250);
  });
  $("hu-noel-tt").addEventListener("change", (e) => luuHu({ trangTriNoel: Boolean(e.target.checked) }));

  // Tên trên hủ — các hủ mẫu (hủ AI riêng đã vẽ tên liền trong ảnh nên ẩn ô).
  const tenO = $("hu-ten-o");
  let henTen = null;
  let tenCho = null; // tên đã gõ mà chưa gửi
  const guiTen = () => {
    clearTimeout(henTen);
    if (tenCho == null) return;
    const ten = tenCho;
    tenCho = null;
    luuHu({ tieuDe: ten });
  };
  tenO.addEventListener("input", () => {
    tenCho = tenO.value;
    clearTimeout(henTen);
    henTen = setTimeout(guiTen, 450);
  });
  // Rời ô là gửi ngay — đừng để một lần lưu khác (bấm +/−) vẽ đè tên cũ lên.
  tenO.addEventListener("blur", guiTen);
  tenO.addEventListener("keydown", (e) => e.key === "Enter" && tenO.blur());

  function veTuyChinh() {
    const cfg = huCfg();
    if (!cfg) return;
    const skin = !cfg.skin || cfg.skin === "classic" ? "cute" : cfg.skin;
    for (const b of document.querySelectorAll(".lp-skin-nut")) {
      const chon = b.dataset.skin === skin;
      b.classList.toggle("is-active", chon);
      b.setAttribute("aria-pressed", String(chon));
    }
    const coQua = dangCho.coQua ?? cfg.coQua;
    $("hu-co-so").textContent = `${Math.round(coQua * 100)}%`;
    $("hu-co-bot").disabled = coQua <= 0.6;
    $("hu-co-them").disabled = coQua >= CO_QUA_MAX;
    const chenh = cfg.chenh ?? 1;
    if (document.activeElement !== chenhEl) chenhEl.value = String(chenh);
    $("hu-chenh-so").textContent = `${Math.round(Number(chenhEl.value) * 100)}%`;
    $("hu-top-bat").checked = cfg.top !== false;
    const laCay = cfg.skin === "noel" || cfg.skin === "noel-rieng";
    // 02-12-2026: quà chỉ rơi khi cây đầy kín — thôi chỉnh số giây treo.
    $("hu-noel-treo-dong").hidden = true;
    $("hu-noel-tt-dong").hidden = !laCay;
    if (document.activeElement !== treoEl) treoEl.value = String(treoCho ?? cfg.treoGiay ?? 20);
    $("hu-noel-treo-so").textContent = `${treoEl.value} giây`;
    $("hu-noel-tt").checked = cfg.trangTriNoel !== false;
    $("hu-ten-dong").hidden = cfg.skin === "custom" || cfg.skin === "noel-rieng";
    if (document.activeElement !== tenO && tenCho == null) tenO.value = cfg.tieuDe || "";
    veTroChoi(cfg.troChoi);
  }
  addEventListener("lop-phu-ve", veTuyChinh);

  // ---------- Trò chơi Đạo Chích & Thiên Thần Hộ Mệnh ----------

  const TRO_CHOI_TROM_MAC_DINH = [
    { giftId: "6064", ten: "GG", anh: "https://p16-webcast.tiktokcdn.com/img/maliva/webcast-va/3f02fa9594bd1495ff4e8aa5ae265eef~tplv-obj.webp", kimCuong: 1 },
    { giftId: "6427", ten: "Hat and Mustache", anh: "https://p16-webcast.tiktokcdn.com/img/maliva/webcast-va/2f1e4f3f5c728ffbfa35705b480fdc92~tplv-obj.webp", kimCuong: 99 },
    { giftId: "5509", ten: "Sunglasses", anh: "https://p16-webcast.tiktokcdn.com/img/alisg/webcast-sg/08af67ab13a8053269bf539fd27f3873.png~tplv-obj.webp", kimCuong: 199 },
    { giftId: "7168", ten: "Money Gun", anh: "https://p16-webcast.tiktokcdn.com/img/maliva/webcast-va/e0589e95a2b41970f0f30f6202f5fce6~tplv-obj.webp", kimCuong: 500 },
  ];
  const TRO_CHOI_CUU_MAC_DINH = [
    { giftId: "7934", ten: "Heart Me", anh: "https://p16-webcast.tiktokcdn.com/img/alisg/webcast-sg/resource/composed.b326356a360b67b367c5cae58fe337b1.png~tplv-resize:258:258.webp", kimCuong: 1 },
    { giftId: "5659", ten: "Paper Crane", anh: "https://p16-webcast.tiktokcdn.com/img/alisg/webcast-sg/0f158a08f7886189cdabf496e8a07c21~tplv-obj.webp", kimCuong: 99 },
    { giftId: "6267", ten: "Corgi", anh: "https://p16-webcast.tiktokcdn.com/img/maliva/webcast-va/148eef0884fdb12058d1c6897d1e02b9~tplv-obj.webp", kimCuong: 299 },
    { giftId: "5897", ten: "Swan", anh: "https://p16-webcast.tiktokcdn.com/img/maliva/webcast-va/97a26919dbf6afe262c97e22a83f4bf1~tplv-obj.webp", kimCuong: 699 },
  ];

  function nhanBacQua(phe, kc) {
    const xu = Math.max(1, Number(kc) || 1);
    if (phe === "trom") {
      if (xu >= 500) return { cap: 4, nhan: "Bậc 4 · 🦁 Leon & Sư Tử UFO" };
      if (xu >= 100) return { cap: 3, nhan: "Bậc 3 · 🕶️ Boss Leon Bắn Tiền" };
      if (xu >= 10) return { cap: 2, nhan: "Bậc 2 · 🐶 Điệp Viên Corgi" };
      return { cap: 1, nhan: "Bậc 1 · 🐱 Leon Đeo Mặt Nạ" };
    }
    if (xu >= 500) return { cap: 4, nhan: "Bậc 4 · 🔥 Phượng Hoàng Tối Cao" };
    if (xu >= 100) return { cap: 3, nhan: "Bậc 3 · 🦢 Thiên Nga Thánh Quang" };
    if (xu >= 10) return { cap: 2, nhan: "Bậc 2 · 👑 Corgi Thiên Thần" };
    return { cap: 1, nhan: "Bậc 1 · 🕊️ Hạc Giấy Tinh Linh" };
  }

  function veDanhSachQuaTroChoi(el, ds, phe) {
    if (!el) return;
    const mang = Array.isArray(ds) ? ds : [];
    if (!mang.length) {
      el.innerHTML = `<p class="hu-tc-trong">Chưa có món quà nào. Bấm "+ Thêm quà" hoặc "Mặc định".</p>`;
      return;
    }
    el.innerHTML = mang
      .map((q, idx) => {
        const bac = nhanBacQua(phe, q.kimCuong);
        const anh = q.anh
          ? `<img src="${esc(q.anh)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'🎁'}))" />`
          : `<span>🎁</span>`;
        return `
          <div class="hu-tc-mon">
            <span class="hu-tc-mon-anh">${anh}</span>
            <div class="hu-tc-mon-chu">
              <b>${esc(q.ten || "Quà")}</b>
              <small><span class="hu-tc-xu-tag">${Number(q.kimCuong || 1).toLocaleString("vi-VN")} xu</span> · <span class="hu-tc-bac-tag cap-${bac.cap}">${esc(bac.nhan)}</span></small>
            </div>
            <button type="button" class="hu-tc-xoa" data-phe="${phe}" data-idx="${idx}" title="Bỏ món quà này" aria-label="Bỏ món quà này">×</button>
          </div>`;
      })
      .join("");
  }

  function veTroChoi(tc) {
    const troChoi = tc || { bat: true, trom: TRO_CHOI_TROM_MAC_DINH, cuu: TRO_CHOI_CUU_MAC_DINH };
    const batEl = $("hu-tc-bat");
    if (batEl) batEl.checked = troChoi.bat !== false;
    const theEl = $("hu-tro-choi");
    if (theEl) theEl.classList.toggle("dang-tat", troChoi.bat === false);
    veDanhSachQuaTroChoi($("hu-tc-ds-trom"), troChoi.trom, "trom");
    veDanhSachQuaTroChoi($("hu-tc-ds-cuu"), troChoi.cuu, "cuu");
  }

  $("hu-tc-bat")?.addEventListener("change", (e) => {
    const tc = huCfg()?.troChoi || {};
    luuHu({ troChoi: { ...tc, bat: Boolean(e.target.checked) } });
  });

  function themQuaTroChoi(phe) {
    A()?.moKhoQua({
      chonQua: (mon) => {
        const tc = huCfg()?.troChoi || { bat: true, trom: TRO_CHOI_TROM_MAC_DINH, cuu: TRO_CHOI_CUU_MAC_DINH };
        const cu = Array.isArray(tc[phe]) ? [...tc[phe]] : [];
        if (cu.some((x) => (x.giftId && mon.giftId && x.giftId === mon.giftId) || x.ten === mon.ten)) {
          return thongBao("Món quà này đã có trong danh sách", "loi");
        }
        if (cu.length >= 24) return thongBao("Tối đa 24 món quà mỗi phe", "loi");
        cu.push({
          giftId: mon.giftId || null,
          ten: mon.ten || "Quà",
          anh: mon.anh || null,
          kimCuong: Math.max(1, Number(mon.kimCuong) || 1),
        });
        luuHu({ troChoi: { ...tc, [phe]: cu } });
      },
    });
  }

  $("hu-tc-them-trom")?.addEventListener("click", () => themQuaTroChoi("trom"));
  $("hu-tc-them-cuu")?.addEventListener("click", () => themQuaTroChoi("cuu"));

  $("hu-tc-mac-dinh-trom")?.addEventListener("click", () => {
    const tc = huCfg()?.troChoi || {};
    luuHu({ troChoi: { ...tc, trom: TRO_CHOI_TROM_MAC_DINH } });
  });
  $("hu-tc-mac-dinh-cuu")?.addEventListener("click", () => {
    const tc = huCfg()?.troChoi || {};
    luuHu({ troChoi: { ...tc, cuu: TRO_CHOI_CUU_MAC_DINH } });
  });

  $("hu-tro-choi")?.addEventListener("click", async (e) => {
    const nutXoa = e.target.closest(".hu-tc-xoa");
    if (nutXoa) {
      const phe = nutXoa.dataset.phe === "cuu" ? "cuu" : "trom";
      const idx = Number(nutXoa.dataset.idx);
      const tc = huCfg()?.troChoi || {};
      const cu = Array.isArray(tc[phe]) ? [...tc[phe]] : [];
      if (idx >= 0 && idx < cu.length) {
        cu.splice(idx, 1);
        luuHu({ troChoi: { ...tc, [phe]: cu } });
      }
      return;
    }
    const nutThu = e.target.closest("[data-tc-thu]");
    if (nutThu) {
      const [phe, cap] = String(nutThu.dataset.tcThu || "trom:1").split(":");
      nutThu.disabled = true;
      const res = await fetch("/api/lop-phu/tro-choi-thu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phe, cap: Number(cap) || 1 }),
      }).catch(() => null);
      nutThu.disabled = false;
      if (!res || !res.ok) {
        const d = res ? await res.json().catch(() => ({})) : {};
        thongBao(d.error || "Không bắn thử được trò chơi", "loi");
      }
    }
  });

  // Trạm gắp (phe trộm) + đường bay (phe trả) về giữa màn hình — cùng số với
  // KHOI_TRAM / KHOI_BAY trong server/lop-phu.js.
  $("hu-tc-ve-giua")?.addEventListener("click", () =>
    A()?.luu({
      khoi: {
        tramgap: { ngang: "trai", doc: "tren", x: Math.round(((1080 - 260) / 2 / 1080) * 10000) / 10000, y: Math.round(((1920 - 322) / 2 / 1920) * 10000) / 10000, co: 1 },
        maybay: { ngang: "trai", doc: "tren", x: Math.round(((1080 - 420) / 2 / 1080) * 10000) / 10000, y: 0.24, co: 1 },
      },
    })
  );

  // Cỡ trạm gắp / máy bay (27-10-2026) = hệ số "co" của khối — cùng số với kéo
  // góc trên khung xem trước (0.4–2.5). Kéo là khung xem trước đổi theo.
  const thanhCo = (id, khoi) => {
    const el = $(id);
    if (!el) return () => {};
    let hen = null;
    el.addEventListener("input", () => {
      $(`${id}-so`).textContent = `${Math.round(Number(el.value) * 100)}%`;
      clearTimeout(hen);
      hen = setTimeout(() => A()?.luu({ khoi: { [khoi]: { co: Number(el.value) } } }), 120);
    });
    return () => {
      const co = A()?.layState()?.config?.khoi?.[khoi]?.co;
      if (co == null || document.activeElement === el) return;
      el.value = String(co);
      $(`${id}-so`).textContent = `${Math.round(co * 100)}%`;
    };
  };
  const veCoTram = thanhCo("hu-co-tram", "tramgap");
  const veCoBay = thanhCo("hu-co-bay", "maybay");
  addEventListener("lop-phu-ve", () => {
    veCoTram();
    veCoBay();
  });

  // ---------- Trong hủ ----------

  let soVien = 0;
  let soBiTrom = 0;
  let soKhien = 0;
  const veDem = () => {
    $("hu-dem").textContent = `${soVien.toLocaleString("vi-VN")} viên`;
    if ($("hu-tc-bi-trom")) $("hu-tc-bi-trom").textContent = `${soBiTrom.toLocaleString("vi-VN")} món`;
    // Khiên đã bỏ (27-10-2026): ô này giờ là tổng xu đang bị trộm.
    if ($("hu-tc-khien")) $("hu-tc-khien").textContent = `${soKhien.toLocaleString("vi-VN")} xu`;
  };
  socket.on("hu-qua-du", (hu) => {
    soVien = hu?.vien?.length || 0;
    if (hu?.biTrom != null) soBiTrom = Number(hu.biTrom) || 0;
    if (hu?.xuBiTrom != null) soKhien = Number(hu.xuBiTrom) || 0;
    veDem();
  });
  socket.on("hu-qua", (mon) => {
    soVien = Math.min(huCfg()?.toiDa || 10000, soVien + (mon?.vien || 0));
    veDem();
  });
  socket.on("hu-tro-choi", (tc) => {
    if (!tc) return;
    const n = Array.isArray(tc.vienTacDong) ? tc.vienTacDong.length : 0;
    if (tc.phe === "trom" && tc.ketQua === "thanh-cong") {
      soVien = Math.max(0, soVien - n);
    } else if (tc.phe === "cuu" && (tc.ketQua === "thanh-cong" || tc.ketQua === "ban-phuoc")) {
      soVien = Math.min(huCfg()?.toiDa || 10000, soVien + n);
    }
    if (tc.biTrom != null) soBiTrom = Number(tc.biTrom) || 0;
    if (tc.xuBiTrom != null) soKhien = Number(tc.xuBiTrom) || 0;
    veDem();
  });

  fetch("/api/lop-phu/hu")
    .then((r) => r.json())
    .then((d) => {
      soVien = Number(d?.soVien) || 0;
      soBiTrom = Number(d?.biTrom) || 0;
      soKhien = Number(d?.xuBiTrom) || 0;
      veDem();
    })
    .catch(() => {});

  let quaMau = null;
  $("hu-tha-thu").addEventListener("click", async () => {
    if (!quaMau) {
      const kho = await fetch("/api/gifts").then((r) => r.json()).catch(() => []);
      // Vài món có ảnh, trải từ rẻ tới đắt để thấy viên to nhỏ khác nhau.
      const coAnh = (Array.isArray(kho) ? kho : []).filter((g) => g.image_url);
      coAnh.sort((a, b) => (a.diamond_count || 0) - (b.diamond_count || 0));
      const buocChon = Math.max(1, Math.floor(coAnh.length / 10));
      quaMau = coAnh.filter((_, i) => i % buocChon === 0).slice(0, 12).map((g) => ({ anh: g.image_url, k: g.diamond_count || 1, ten: g.name }));
    }
    A()?.guiXem({ loai: "gumballz-lop-phu-hu-thu", qua: quaMau });
    fetch("/api/lop-phu/hu-tha-thu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ qua: quaMau.slice(0, 8) }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d?.soVien != null) {
          soVien = Number(d.soVien) || soVien;
          veDem();
        }
      })
      .catch(() => {});
  });

  $("hu-do").addEventListener("click", async () => {
    if (!(await hoiDialog("Đổ hết quà trong hủ và xoá top 3 người tặng? Hủ trên OBS cũng trống theo.", "Đổ hủ", true))) return;
    const res = await fetch("/api/lop-phu/do-hu", { method: "POST" }).catch(() => null);
    if (!res || !res.ok) thongBao("Không đổ hủ được", "loi");
  });

  // ---------- Khi nào hỏi quyền ----------

  // Mở mục Hủ quà (bấm dòng con ở thanh bên, hay tải trang ở #hu) thì hỏi máy
  // chủ ngay; còn lại dùng bản đã nhớ.
  const dangMoHu = () => (location.hash || "").slice(1) === "hu";
  let daHoi = false;
  const kiemMo = () => {
    if (dangMoHu() && !daHoi) {
      daHoi = true;
      hoiQuyen(true);
    }
    if (!dangMoHu()) daHoi = false;
  };
  addEventListener("hashchange", kiemMo);
  addEventListener("gumballz-muc-con", kiemMo);
  hoiQuyen(false).then(kiemMo);
  // Quyền đổi ở server (dùng thử, mua) thì lop-phu phát lại — vẽ lại tuỳ chỉnh.
  veTuyChinh();
})();
