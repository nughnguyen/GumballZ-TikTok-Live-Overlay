// Trang "Thiết lập nhanh" (23-11-2026). Bấm "Cài tất cả" → lần lượt:
//   1–3 POST /api/cloud/thiet-lap-nhanh (hiệu ứng quà theo mốc xu, âm thanh Stream Deck, Tim đội) — tiến độ qua socket;
//   4   trò chơi "Nhốt tù": chưa có thì tạo từ mẫu + nhờ GumballZ Studio dựng cảnh OBS (không có Studio thì vẫn tạo trò);
//   5   chèn các lớp vào OBS — CÙNG tên nguồn với nút "Chèn vào OBS" (shared/chen-obs.js) để bấm lại không ra bản trùng.
(() => {
  const $ = (id) => document.getElementById(id);
  const thoat = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  async function api(duong, than, method) {
    const r = await fetch(duong, { method: method || (than ? "POST" : "GET"), headers: than ? { "Content-Type": "application/json" } : {}, body: than ? JSON.stringify(than) : undefined });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || `Lỗi ${r.status}`), { status: r.status, data: d });
    return d;
  }
  const li = (buoc) => document.querySelector(`#tln-ds li[data-buoc="${buoc}"]`);
  function dat(buoc, trang, chu) {
    const el = li(buoc);
    if (!el) return;
    el.className = trang;
    el.querySelector("s").textContent = chu || ({ dang: "Đang cài…", xong: "✓ Xong", loi: "⚠ Chưa được", bo: "— Bỏ qua" })[trang] || "";
  }

  // Chỉ nhận tiến độ khi ĐANG cài: sự kiện socket tới trễ (sau khi API đã trả) từng làm dòng
  // Tim đội kẹt "Đang cài…" dù đã xong (23-11).
  let dangCai = false;
  const sk = io();
  sk.on("thiet-lap-nhanh", (d) => {
    if (!dangCai || !d?.chu) return;
    $("tln-chu").textContent = d.chu;
    if (["hieu-ung", "luat"].includes(d.buoc)) dat("hieu-ung", "dang", "Đang cài…");
    else if (d.buoc === "am-thanh") { dat("hieu-ung", "xong"); dat("am-thanh", "dang"); }
    else if (d.buoc === "tim-doi") { dat("am-thanh", "xong"); dat("tim-doi", "dang"); }
  });

  async function caiTroChoi() {
    const { ds = [] } = await api("/api/tro-choi");
    let t = ds.find((x) => x.cfg?.hieuUng?.canh === "GumballZ Trò · Nhốt tù" || x.cfg?.ten === "Nhốt tù");
    const moi = !t;
    if (!t) t = await api("/api/tro-choi", { mau: "nhot-tu" });
    let canh = null;
    try {
      const k = await api(`/api/tro-choi/${encodeURIComponent(t.id)}/canh-studio`, { mau: "nhot-tu" });
      canh = k.canhStudio?.canh || null;
    } catch (e) {
      canh = { loi: e.message };
    }
    return { t, moi, canh };
  }

  async function chenObs(troId) {
    const goc = location.origin;
    const kenh = await api("/api/channels").catch(() => []);
    const hieuUng = (Array.isArray(kenh) ? kenh : []).filter((k) => k.kind === "effect").sort((a, b) => a.id - b.id)[0];
    const ds = [];
    if (hieuUng) ds.push({ url: `${goc}/gumballz/${hieuUng.slug}.live`, ten: `GumballZ Phát Video ${hieuUng.slug}` });
    ds.push({ url: `${goc}/gumballz/vaophong.live`, ten: "GumballZ User và Tim đội" });
    if (troId) ds.push({ url: `${goc}/gumballz/trochoi.live?id=${encodeURIComponent(troId)}`, ten: `GumballZ Trò chơi ${troId}`.slice(0, 60) });
    const kq = [];
    for (const x of ds) {
      try {
        await api("/api/obs/chen", x);
        kq.push({ ten: x.ten, ok: true });
      } catch (e) {
        kq.push({ ten: x.ten, ok: false, loi: e.message });
        if (e.data?.canCaiDat || /kết nối|OBS/i.test(e.message)) break; // OBS chưa nối → khỏi thử tiếp
      }
    }
    return kq;
  }

  function veKetQua(kq, tro, obs) {
    const dong = (ok, chu) => `<li class="${ok ? "ok" : "canh-bao"}">${ok ? "✓" : "⚠"} ${chu}</li>`;
    const moi = (x) => (x.moi ? "mới cài" : x.daCo ? "đã có sẵn" : "");
    $("tln-kq").hidden = false;
    $("tln-kq").innerHTML = `<h2>Đã cài xong 🎉</h2>
      <ul class="tln-kq-ds">
        ${(kq.luat || []).map((x) => dong(true, `${thoat(x.ten)}${x.video ? " → " + thoat(x.video) : ""} <span class="mo">(${moi(x)})</span>`)).join("")}
        ${dong(true, `${(kq.amThanh || []).length} âm thanh trong Stream Deck <span class="mo">(${(kq.amThanh || []).filter((x) => x.moi).length} mới)</span>`)}
        ${kq.timDoi ? dong(!kq.timDoi.canGoi, kq.timDoi.daCo ? "Luật Tim đội: đã có sẵn" : `Luật Tim đội${kq.timDoi.video ? " → " + thoat(kq.timDoi.video) : ""}${kq.timDoi.canGoi ? ' — <b>cần gói Tính năng nâng cao</b> để chạy (<a href="/likeboard-admin/#vaophong">xem gói</a>)' : ""}`) : ""}
        ${tro ? dong(!tro.canh?.loi, `Trò chơi “Nhốt tù” ${tro.moi ? "mới tạo" : "đã có"}${tro.canh?.loi ? " — chưa có cảnh OBS: " + thoat(tro.canh.loi) : tro.canh ? " · cảnh OBS “" + thoat(tro.canh) + "”" : ""}`) : ""}
        ${(obs || []).map((x) => dong(x.ok, x.ok ? `Đã đưa “${thoat(x.ten)}” vào OBS` : `Chưa đưa được “${thoat(x.ten)}” vào OBS: ${thoat(x.loi)}`)).join("")}
        ${(kq.loi || []).map((x) => dong(false, thoat(x))).join("")}
      </ul>
      <p class="mo">Thử ngay: vào <a href="/deck/">Stream Deck</a> bấm thử âm thanh, hoặc mở <a href="/admin/">Phát Video Tự Động</a> bấm “Bắn thử quà”.</p>`;
  }

  // Máy đã có cài đặt (27-11-2026, chủ): Thiết lập nhanh là cho MÁY MỚI. Máy đang dùng thì máy chủ tự bỏ qua luật quà /
  // luật Tim đội / Stream Deck đã có; trang bỏ luôn bước trò chơi Nhốt tù và chèn OBS (khỏi đổi cảnh, thêm nguồn
  // vào OBS đang chạy ổn).
  let mayMoi = true;
  api("/api/cloud/thiet-lap-nhanh/trang-thai")
    .then((tt) => {
      mayMoi = Boolean(tt.moi);
      if (mayMoi) return;
      const kh = $("tln-da-co");
      kh.hidden = false;
      kh.innerHTML = `<h2>⚠ Máy này đã có cài đặt của bạn</h2>
        <p>Thiết lập nhanh dành cho <b>máy mới cài</b>. Máy bạn đang có ${tt.luat} luật quà${tt.vaoPhongLuat ? `, ${tt.vaoPhongLuat} luật vào phòng` : ""}${tt.oDeck ? `, ${tt.oDeck} ô Stream Deck` : ""}.</p>
        <p>Bấm nút dưới đây chỉ <b>tải thêm hiệu ứng miễn phí</b> vào thư viện — <b>không thêm luật</b>, không đổi luật vào phòng, không tạo trò chơi, không đụng OBS. Cài đặt đang chạy giữ nguyên.</p>`;
      $("tln-cai").textContent = "⚡ Chỉ tải thêm hiệu ứng miễn phí";
    })
    .catch(() => {});

  $("tln-cai").onclick = async () => {
    const nut = $("tln-cai");
    nut.disabled = true;
    nut.textContent = "Đang cài…";
    $("tln-kq").hidden = true;
    for (const b of ["hieu-ung", "am-thanh", "tim-doi", "tro-choi", "obs"]) dat(b, "", "");
    dat("hieu-ung", "dang");
    let kq = null, tro = null, obs = null;
    try {
      dangCai = true;
      kq = await api("/api/cloud/thiet-lap-nhanh", {});
      dangCai = false;
      dat("hieu-ung", kq.luat?.length ? "xong" : "loi");
      dat("am-thanh", kq.amThanh?.length ? "xong" : "loi");
      dat("tim-doi", kq.timDoi ? "xong" : "bo", kq.timDoi?.canGoi ? "✓ Xong (cần gói)" : undefined);
    } catch (e) {
      dangCai = false;
      dat("hieu-ung", "loi", e.status === 401 ? "⚠ Đăng nhập tài khoản trước" : "⚠ " + e.message);
      kq = { loi: [e.message] };
    }
    if (!mayMoi) {
      dat("tro-choi", "bo", "— Bỏ qua (máy đã có cài đặt)");
      dat("obs", "bo", "— Bỏ qua (máy đã có cài đặt)");
      $("tln-chu").textContent = "";
      veKetQua(kq || {}, null, []);
      nut.disabled = false;
      nut.textContent = "⚡ Chỉ tải thêm hiệu ứng miễn phí";
      return;
    }
    dat("tro-choi", "dang");
    try {
      tro = await caiTroChoi();
      dat("tro-choi", "xong", tro.canh?.loi ? "✓ Có trò (chưa có cảnh)" : undefined);
    } catch (e) {
      dat("tro-choi", "loi", "⚠ " + e.message);
    }
    dat("obs", "dang");
    obs = await chenObs(tro?.t?.id).catch((e) => [{ ten: "OBS", ok: false, loi: e.message }]);
    dat("obs", obs.every((x) => x.ok) ? "xong" : "loi", obs.every((x) => x.ok) ? undefined : "⚠ Mở OBS rồi bấm lại");
    $("tln-chu").textContent = "";
    veKetQua(kq || {}, tro, obs);
    nut.disabled = false;
    nut.textContent = "⚡ Cài lại / kiểm tra lại";
  };
})();
