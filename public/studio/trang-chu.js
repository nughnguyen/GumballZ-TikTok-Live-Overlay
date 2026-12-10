// Trang Cửa hàng — cửa vào của tính năng "Thiết kế hiệu ứng nâng cao NPC": mở app là vào màn chọn
// tính năng (chon-tinh-nang.js), chọn NPC thì (sau thiết lập lần đầu) vào đây.
// Phủ KÍN cửa sổ (kể cả thanh trên của màn thiết kế); màn thiết kế vẫn dựng sẵn bên dưới.
//   · thanh trên riêng: logo (về màn chọn), ô tìm, bộ chuyển NPC | Video User, "Hiệu ứng của tôi",
//     "Thiết kế hiệu ứng nâng cao NPC" (tạo hiệu ứng mới), đèn OBS, ví KC
//   · băng nhắc thiết lập (nếu chưa xong) · hàng chip lọc
//   · "Có sẵn — miễn phí" (bộ mẫu trên máy) · lưới cửa hàng (GET /api/cho/cua-hang)
//   · ô "Không thấy cái ưng?" → màn thiết kế, tab Trợ lý AI, ý tưởng điền sẵn (KHÔNG tự gọi AI)
// Bấm thẻ cửa hàng chưa có → hộp Mua 3 bước (mua-3-buoc.js). Hiệu ứng đã có → Chạy thử / Gắn quà.
// Giữ export cũ FX.trangChu = { mo, dong, dangMo, napTaiKhoan } + lamMoi, veVi, veObs.
(() => {
  const { $, s, api, thoat, thongBao, khongDau } = FX;
  const goc = $("trang-chu");
  const so = (n) => Number(n || 0).toLocaleString("vi-VN");

  const LOC = [
    ["ban-chay", "🔥 Bán chạy"], ["moi", "🆕 Mới"], ["mien-phi", "🎁 Miễn phí"],
    ["dm:troll", "😜 Troll idol"], ["dm:cam-on", "🙏 Cảm ơn quà"], ["dm:tinh-cam", "💖 Tình cảm"],
    ["dm:chay-no", "💥 Cháy nổ"], ["dm:vui-nhon", "🤪 Vui nhộn"],
  ];
  const TEN_LOC = Object.fromEntries(LOC.map(([k, v]) => [k, v.replace(/^\S+\s/, "")]));
  const VIEC_KHONG_THE = ["tai-lai", "dang-nhap", "thiet-lap", "tu-lam", "dang-ban"]; // nút không nằm trong thẻ

  let tt = null; // trạng thái thiết lập (để hiện băng nhắc)
  let daDung = false; // khung trang đã dựng chưa
  let xemCuaToi = false;
  let loc = "ban-chay";
  try {
    const x = localStorage.getItem("fx-tc-loc");
    if (LOC.some(([k]) => k === x)) loc = x;
  } catch {}
  const ch = { ds: [], trang: 1, conNua: false, q: "", dangNap: false, loi: "", canDangNhap: false, sinh: 0 };
  let cuaToi = null; // kết quả /api/cho/cua-toi (để lấy hiệu ứng đã mua chưa tải)
  let henTim = null;

  const dangMo = () => !goc.hidden;
  const tk = () => FX.taiKhoan?.lay?.() || null;
  const daDangNhap = () => !!FX.taiKhoan?.dangNhap?.();
  const taiMayAi = () => !!FX.taiKhoan?.taiMay?.();
  const laBanThu = (id) => /^banthu-/.test(String(id || ""));

  // ---------------- hình thẻ ----------------
  // Hiệu ứng trên máy: tệp xem-truoc.* (nếu có) → ảnh bìa động bia-dong.webm → ảnh nền + món đồ ghép lại → ô trống.
  // Bìa động: chỉ ghi data-bia-dong trên <img>, chung.js tự gắn <video> khi thẻ vào tầm nhìn (tối đa 6 cùng phát).
  // Khung đứng yên của video mẫu (giây): giữa hiệu ứng — mỗi thẻ một hình khác nhau (khung đầu thẻ nào cũng chỉ là idol).
  const KHUNG_DUNG = 1.7;
  function hinhBo(b) {
    if (b.xemTruoc)
      return /\.(mp4|webm)$/i.test(b.xemTruoc)
        ? `<video src="${thoat(b.xemTruoc)}#t=${KHUNG_DUNG}" data-dung="${KHUNG_DUNG}" muted loop playsinline preload="auto"></video><u class="tc-co-clip">▶ rê chuột xem thử</u>`
        : `<img src="${thoat(b.xemTruoc)}" alt="" loading="lazy">`;
    const dong = b.biaDong ? ` data-bia-dong="${thoat(b.biaDong)}" data-poster=""` : "";
    if (!b.nen && !b.anh) return `${b.biaDong ? `<img class="tc-bd-goc" alt=""${dong}>` : ""}<span class="trong">FX</span>`;
    return `${b.nen ? `<img class="nen" src="${thoat(b.nen)}" alt="" loading="lazy">` : ""}${b.anh ? `<img class="vat" src="${thoat(b.anh)}" alt="" loading="lazy"${dong}>` : b.biaDong ? `<img class="tc-bd-goc" alt=""${dong}>` : ""}`;
  }
  // Hiệu ứng cửa hàng: ảnh bìa động (video tự chạy khi vào tầm nhìn) → ảnh bìa tĩnh; có clip thì rê chuột vào là phát.
  function hinhCho(b) {
    const dong = b.biaDong ? ` data-bia-dong="${thoat(b.biaDong)}"` : "";
    return `${b.bia ? `<img src="${thoat(b.bia)}" alt="" loading="lazy"${dong}>` : b.biaDong ? `<img alt=""${dong}>` : '<span class="trong">FX</span>'}${b.xemTruoc ? '<u class="tc-co-clip">▶ clip</u>' : ""}`;
  }
  // Chấm "đã chỉnh" (hệ số chỉnh nhanh khác 100%) + nút Chỉnh nhanh cho hiệu ứng ĐÃ có trên máy (không cho bản thử).
  const chamChinh = (id) => (FX.chinhNhanh?.daChinh?.(id) ? '<i class="tc-da-chinh" title="Đã chỉnh nhanh (to / tốc độ / mạnh khác gốc)">🎚 đã chỉnh</i>' : "");
  // Thanh công cụ dưới thẻ (24-11, chủ: "nút cho đẹp, cân đối, dễ dùng"): ô bằng nhau, biểu tượng nét đơn
  // cùng một kiểu (thay chữ nhỏ nhiều màu chen chúc). Hai nút chính (Chạy thử / Gắn quà) ở hàng trên, chia đôi.
  const svg = (d) => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    chinh: svg('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
    sua: svg('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
    ten: svg('<path d="M4 7V5h11v2M9.5 5v14M7 19h5"/><path d="M15 13h5M17.5 13v6"/>'),
    xoa: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>'),
    khuon: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
    phan: svg('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>'),
  };
  const cc = (viec, ic, chu, { title, them = "", id } = {}) =>
    `<button type="button" class="tc-cc${them ? " " + them : ""}" data-viec="${viec}"${id ? ` data-id="${thoat(id)}"` : ""} title="${thoat(title || chu)}">${IC[ic]}<span>${chu}</span></button>`;
  const congCu = (...nut) => {
    const ds = nut.filter(Boolean);
    return ds.length ? `<div class="tc-cong-cu" style="--so:${ds.length}">${ds.join("")}</div>` : "";
  };
  const nutChinh = (id, chu = "Chỉnh nhanh") => (laBanThu(id) ? "" : cc("chinh-nhanh", "chinh", chu, { id, them: "tc-cc-chinh", title: "To / nhỏ, nhanh / chậm, mạnh / nhẹ — không cần kéo mốc" }));
  function veChamChinh() {
    if (!dangMo()) return;
    for (const the of goc.querySelectorAll(".tc-the[data-nguon=may], .tc-the[data-may]")) {
      const id = the.dataset.may || the.dataset.id;
      const bia = the.querySelector(".tc-bia");
      bia?.querySelector(".tc-da-chinh")?.remove();
      if (bia && FX.chinhNhanh?.daChinh?.(id)) bia.insertAdjacentHTML("beforeend", chamChinh(id));
    }
  }
  function nhanGia(b) {
    if (b.taiMay) return '<em class="tc-gia co">Đã có</em>';
    if (b.daMua || b.cuaToi) return '<em class="tc-gia co">Đã mua</em>';
    if (b.mienPhi || b.giaKc === 0) return '<em class="tc-gia mien-phi">Miễn phí</em>';
    return `<em class="tc-gia">${so(b.giaKc)} KC</em>`;
  }

  function theMay(b, { mau } = {}) {
    return `<article class="tc-the${mau ? " tc-the-mau" : ""}" data-nguon="may" data-id="${thoat(b.id)}">
      <div class="tc-bia" data-viec="chi-tiet" title="Xem chi tiết · thêm vào OBS">${hinhBo(b)}<em class="tc-gia ${mau ? "mien-phi" : "co"}">${mau ? "Miễn phí" : "Của tôi"}</em>${mau ? '<i class="tc-live">LIVE</i>' : ""}${chamChinh(b.id)}</div>
      <div class="tc-chu"><b>${thoat(b.ten)}</b><span>${thoat(b.moTa || (mau ? "Đi kèm app — miễn phí" : ""))}</span></div>
      <div class="tc-nut">
        <button data-viec="chay">▶ Chạy thử</button>
        <button data-viec="gan-qua" class="phu">🎁 Gắn quà</button>
      </div>
      ${mau
        ? congCu(nutChinh(b.id), cc("khuon", "khuon", "Bản của tôi", { title: "Làm một bản riêng để sửa (bản có sẵn chỉ xem được)" }))
        : congCu(nutChinh(b.id, "Chỉnh"), cc("sua", "sua", "Sửa", { title: "Mở màn thiết kế để sửa" }), cc("doi-ten", "ten", "Đổi tên", { title: "Đổi tên hiệu ứng (quà đã gắn + cảnh OBS đi theo)" }), cc("xoa", "xoa", "Xoá", { them: "tc-cc-xoa", title: "Xoá hiệu ứng này khỏi máy" }))}
    </article>`;
  }

  // Thẻ GỘP cho các bộ cùng nhom (23-11-2026, chủ): vd 3 bộ Nhốt tù (vào / lặp / hết) thành MỘT thẻ trò chơi.
  const TEN_VAI = { vao: "Vào tù (mở màn)", lap: "Trong tù (lặp lúc đếm)", het: "Ra tù (hết giờ)" };
  const MO_TA_NHOM = {
    "nhot-tu": "Trò chơi đếm giờ cho GumballZ Live: quà nhốt idol vào tù, quà khác bảo lãnh trừ giờ. Bấm “Tạo cảnh OBS” một lần — GumballZ Live tự chuyển cảnh khi có quà.",
  };
  function theNhom(nhom, ds) {
    const xep = [...ds].sort((a, b) => (a.nhom.thuTu || 0) - (b.nhom.thuTu || 0));
    const hinh = xep.find((b) => b.xemTruoc) || xep[0];
    return `<article class="tc-the tc-the-nhom tc-the-mau" data-nguon="may" data-nhom="${thoat(nhom)}" data-id="${thoat(xep[0].id)}" data-ds="${thoat(xep.map((b) => b.id).join(","))}">
      <div class="tc-bia" data-viec="phan-nhom" title="Xem từng phần">${hinhBo(hinh)}<em class="tc-gia mien-phi">Miễn phí</em><i class="tc-live">LIVE</i><i class="tc-nhan-nhom">🎮 Trò chơi · ${xep.length} cảnh</i></div>
      <div class="tc-chu"><b>${thoat(xep[0].nhom.ten || nhom)}</b><span>${thoat(MO_TA_NHOM[nhom] || "")}</span></div>
      <div class="tc-nut">
        <button data-viec="chay-nhom">▶ Chạy thử</button>
        ${nhom === "nhot-tu" ? '<button data-viec="canh-nhom" class="phu" title="Tạo cảnh “GumballZ Trò · Nhốt tù” trong OBS cho Trò chơi đếm giờ của GumballZ Live">🔒 Cảnh OBS</button>' : ""}
      </div>
      ${congCu(cc("phan-nhom", "phan", "Từng phần", { title: "Chạy / gắn quà riêng từng cảnh" }))}
      <div class="tc-phan" hidden>${xep
        .map((b) => `<div class="tc-phan-dong" data-id="${thoat(b.id)}"><span>${thoat(TEN_VAI[b.nhom.vai] || b.ten)}</span><button class="phu nho" data-viec="chay-phan">▶</button><button class="phu nho" data-viec="gan-phan" title="Gắn quà riêng cho phần này">🎁</button><button class="phu nho" data-viec="xem-phan">Mở</button></div>`)
        .join("")}</div>
    </article>`;
  }

  function nutCho(b) {
    if (b.taiMay) return `<button data-viec="chay">▶ Chạy thử</button><button data-viec="gan-qua" class="phu">🎁 Gắn quà</button>`;
    if (b.daMua || b.cuaToi) return '<button data-viec="tai">⬇ Tải về</button>';
    if (b.mienPhi || b.giaKc === 0) return '<button data-viec="mua">Lấy miễn phí</button>';
    if (b.coBanThu) return `<button data-viec="thu" class="phu">▶ Thử</button><button data-viec="mua">Mua ${so(b.giaKc)} KC</button>`;
    return `<button data-viec="xem" class="phu">Xem</button><button data-viec="mua">Mua ${so(b.giaKc)} KC</button>`;
  }
  function theCho(b) {
    const daCo = !!b.taiMay;
    return `<article class="tc-the" data-nguon="cho" data-id="${thoat(b.id)}" ${daCo ? `data-may="${thoat(b.taiMay)}"` : ""}>
      <div class="tc-bia" ${daCo ? 'data-viec="chi-tiet-may" title="Xem chi tiết · thêm vào OBS"' : 'data-viec="mo-hop" title="Xem chi tiết"'} ${b.xemTruoc ? `data-clip="${thoat(b.xemTruoc)}"` : ""}>${hinhCho(b)}${nhanGia(b)}${b.coBanThu && !daCo && !b.daMua && !b.cuaToi && !b.mienPhi ? '<i class="tc-thu-duoc">Thử được</i>' : ""}${daCo ? chamChinh(b.taiMay) : ""}</div>
      <div class="tc-chu"><b>${thoat(b.ten)}</b><span>${thoat(b.tacGia?.ten || "Ẩn danh")} · ${so(b.luotMua)} lượt dùng</span></div>
      <div class="tc-nut">${nutCho(b)}</div>
      ${daCo && !laBanThu(b.taiMay) ? congCu(nutChinh(b.taiMay)) : ""}
    </article>`;
  }

  // ---------------- khung trang ----------------
  function dung() {
    daDung = true;
    goc.innerHTML = `<div class="tc-trang">
      <header id="tc-thanh" class="tc-thanh">
        <div class="logo" data-ve-chon-tinh-nang title="Về màn chọn tính năng">GumballZ <b>FX</b> Studio</div>
        <label class="tc-tim-o"><span aria-hidden="true">🔍</span><input id="tc-tim" type="search" maxlength="80" placeholder="Tìm hiệu ứng… (dép, chảo, tim, nổ)" autocomplete="off" spellcheck="false"></label>
        <div class="tc-thanh-phai">
          ${FX.chonTinhNang?.boChuyen?.("npc") || ""}
          <button id="tc-nut-nhanh" class="phu" title="Tự nối OBS, chọn camera, chèn lớp và cài sẵn hiệu ứng miễn phí có gắn quà">⚡ Thiết lập nhanh</button>
          <button id="tc-nut-cua-toi" class="phu">📦 Hiệu ứng của tôi</button>
          <button id="tc-nut-tu-lam" class="phu" title="Tạo hiệu ứng mới, mở màn thiết kế với Trợ lý AI">✨ Thiết kế hiệu ứng nâng cao NPC</button>
          <button id="tc-obs" class="tc-den tat" title="Trạng thái kết nối OBS">Chưa nối OBS</button>
          <span class="tn-cho" data-tn-cho></span><button id="tc-vi" class="tc-vi" hidden>Đăng nhập</button>
        </div>
      </header>
      <div class="tc-than">
        <div id="tc-nhac" class="tc-nhac" hidden></div>
        <div id="tc-phan-cua-hang">
          <div class="tc-chao">
            <h1>Hiệu ứng cho buổi live của bạn</h1>
            <p class="mo">Bấm <b>▶ Chạy thử</b> để thấy ngay trên OBS. Ưng cái nào thì <b>🎁 Gắn quà</b> — người xem tặng quà TikTok là hiệu ứng tự chạy.</p>
          </div>
          <div id="tc-chip" class="tc-chip">${LOC.map(([k, v]) => `<button type="button" data-loc="${k}" class="${k === loc ? "dang" : ""}">${thoat(v)}</button>`).join("")}</div>
          <section id="tc-co-san" class="tc-khoi" hidden>
            <h2>Có sẵn — miễn phí <span class="phu-de">đi kèm app, dùng được ngay</span></h2>
            <div id="tc-luoi-co-san" class="tc-luoi"></div>
          </section>
          <section class="tc-khoi">
            <h2 id="tc-tieu-de-luoi">Cửa hàng</h2>
            <div id="tc-luoi" class="tc-luoi"></div>
            <div id="tc-trong" class="tc-trong-o" hidden></div>
            <div class="tc-giua"><button id="tc-them" class="phu" hidden>Xem thêm</button></div>
          </section>
          <section id="tc-ai" class="tc-ai">
            <div class="tc-ai-chu">
              <h2>Không thấy cái ưng?</h2>
              <p class="mo">Tả hiệu ứng bạn muốn, AI làm cho bạn — bạn xem lại và sửa được trước khi dùng.</p>
            </div>
            <div class="tc-ai-o">
              <textarea id="tc-ai-y-tuong" rows="2" maxlength="600" placeholder="Ví dụ: một chiếc dép bay tới đập vào má, má sưng lên rồi xẹp lại, có tiếng bốp"></textarea>
              <button id="tc-ai-lam">Làm ngay</button>
            </div>
          </section>
        </div>
        <section id="tc-cua-toi" hidden></section>
      </div>
    </div>`;

    const oTim = $("tc-tim");
    oTim.value = ch.q;
    oTim.oninput = () => {
      clearTimeout(henTim);
      henTim = setTimeout(() => {
        const q = oTim.value.trim().slice(0, 80);
        if (q === ch.q) return;
        ch.q = q;
        if (xemCuaToi) veCuaToi();
        veCoSan();
        napLuoi();
      }, 350);
    };
    $("tc-chip").onclick = (ev) => {
      const b = ev.target.closest("[data-loc]");
      if (!b || b.dataset.loc === loc) return;
      loc = b.dataset.loc;
      try {
        localStorage.setItem("fx-tc-loc", loc);
      } catch {}
      for (const x of $("tc-chip").children) x.classList.toggle("dang", x.dataset.loc === loc);
      ch.ds = [];
      veCoSan();
      napLuoi();
    };
    $("tc-them").onclick = () => napLuoi(true);
    $("tc-nut-cua-toi").onclick = () => doiCuaToi(!xemCuaToi);
    $("tc-nut-nhanh").onclick = () => FX.thietLapLanDau?.moTuDong?.();
    $("tc-nut-tu-lam").onclick = (ev) => taoMoi("", ev.currentTarget);
    $("tc-ai-lam").onclick = (ev) => taoMoi($("tc-ai-y-tuong").value.trim(), ev.currentTarget);
    $("tc-obs").onclick = () => {
      if (s.obs?.noi) return thongBao("OBS đã nối — hiệu ứng chạy được trên OBS.", "ok", 3);
      moThietLap();
    };
    $("tc-vi").onclick = () => {
      if (!daDangNhap()) FX.moDangNhap(() => lamMoi());
      else FX.moNapKc();
    };
    if (xemCuaToi) doiCuaToi(true);
    veVi();
    veObs();
    veNhac();
    veAi();
  }

  // ---------------- từng phần ----------------
  function veVi() {
    // tai-khoan.js chỉ gọi hàm này mỗi khi ví / tài khoản đổi → báo luôn cho màn chọn và màn video.
    FX.chonTinhNang?.veVi?.();
    FX.videoUser?.veVi?.();
    const o = $("tc-vi");
    if (!o) return;
    const t = tk();
    if (!t || taiMayAi()) return void (o.hidden = true);
    o.hidden = false;
    if (!daDangNhap()) {
      o.className = "tc-vi";
      o.innerHTML = "Đăng nhập";
      o.title = "Đăng nhập tài khoản GumballZ (cùng tài khoản GumballZ Live) để mua hiệu ứng";
    } else {
      o.className = "tc-vi co";
      o.innerHTML = t.vi ? `💎 <b>${so(t.vi.soDu)}</b> KC` : "💎 Ví KC";
      o.title = `${t.taiKhoan?.displayName || t.taiKhoan?.username || "Tài khoản GumballZ"} — bấm để nạp KC`;
    }
    veAi();
  }
  function veObs() {
    const o = $("tc-obs");
    if (!o) return;
    const noi = !!s.obs?.noi;
    o.className = "tc-den " + (noi ? "bat" : "tat");
    o.textContent = noi ? "OBS đã nối" : "Chưa nối OBS";
    if (noi !== trongObs.noi && dangMo()) napTrongObs();
    o.title = noi ? "OBS đã nối — hiệu ứng chạy được trên OBS" : "Bấm để kết nối OBS";
  }
  function veNhac() {
    const o = $("tc-nhac");
    if (!o) return;
    const can = tt && !tt.xong && tt.buoc !== "xong";
    o.hidden = !can;
    if (can) o.innerHTML = `<span>OBS chưa sẵn sàng — hiệu ứng chưa hiện được trên OBS của bạn.</span><button data-viec="thiet-lap" class="nho">Thiết lập tiếp</button>`;
  }
  function veAi() {
    const n = $("tc-ai-lam");
    if (!n || n.disabled) return;
    const gia = FX.giaKc?.("fx-phan-tich");
    n.innerHTML = taiMayAi() ? "Làm ngay" : `Làm ngay · ${FX.htmlKc ? FX.htmlKc(gia ?? 30, FX.giaGocKc?.("fx-phan-tich")) : `${so(gia ?? 30)} KC`}`;
    FX.veNutTraiNghiem?.();
  }

  const hienCoSan = () => ["ban-chay", "moi", "mien-phi"].includes(loc);
  const khopQ = (b) => !ch.q || khongDau(`${b.ten} ${b.moTa || ""}`).includes(khongDau(ch.q));
  function veCoSan() {
    const khoi = $("tc-co-san");
    if (!khoi) return;
    const mau = (s.dsBo || []).filter((b) => b.mau && !laBanThu(b.id) && khopQ(b));
    khoi.hidden = !hienCoSan() || !mau.length;
    // Bộ có nhom → gộp một thẻ (đứng đầu lưới), còn lại mỗi bộ một thẻ như cũ.
    const nhom = new Map();
    for (const b of mau) if (b.nhom?.id) nhom.set(b.nhom.id, [...(nhom.get(b.nhom.id) || []), b]);
    $("tc-luoi-co-san").innerHTML = khoi.hidden
      ? ""
      : [...nhom].map(([id, ds]) => theNhom(id, ds)).join("") + mau.filter((b) => !b.nhom?.id).map((b) => theMay(b, { mau: true })).join("");
    veChipObs();
  }

  // Lọc lại phía máy (web cũ chưa hiểu tham số lọc thì vẫn ra đúng phần lọc được).
  function locMay(ds) {
    if (loc === "mien-phi") return ds.filter((b) => b.mienPhi || b.giaKc === 0);
    if (loc.startsWith("dm:")) {
      const dm = loc.slice(3);
      return ds.filter((b) => b.danhMuc === undefined || b.danhMuc === dm);
    }
    return ds;
  }
  function thamSoLoc(trang) {
    const p = new URLSearchParams();
    p.set("q", ch.q);
    p.set("trang", String(trang));
    p.set("sapXep", loc === "moi" || loc === "mien-phi" ? "moi" : "ban-chay");
    if (loc === "mien-phi") p.set("mienPhi", "1");
    if (loc.startsWith("dm:")) p.set("danhMuc", loc.slice(3));
    return p.toString();
  }

  async function napLuoi(them) {
    if (!daDung) return;
    if (them && ch.dangNap) return;
    const sinh = ++ch.sinh;
    ch.dangNap = true;
    $("tc-tieu-de-luoi").textContent = ch.q ? `Kết quả cho “${ch.q}”` : TEN_LOC[loc] || "Cửa hàng";
    const nutThem = $("tc-them");
    if (them) {
      nutThem.disabled = true;
      nutThem.textContent = "Đang tải…";
    } else if (!ch.ds.length) veCho();
    try {
      // fetch thẳng: xem cửa hàng khi chưa đăng nhập không được tự bật hộp đăng nhập.
      const r = await fetch("/api/cho/cua-hang?" + thamSoLoc(them ? ch.trang + 1 : 1));
      const d = await r.json().catch(() => ({}));
      if (sinh !== ch.sinh) return; // đã có lần tải mới hơn
      if (r.status === 401 || d.loi === "can-dang-nhap") {
        Object.assign(ch, { ds: [], conNua: false, canDangNhap: true, loi: "" });
      } else if (!r.ok) {
        throw new Error(d.loi || "Lỗi " + r.status);
      } else {
        const moi = locMay(d.bo || []);
        ch.ds = them ? [...ch.ds, ...moi.filter((b) => !ch.ds.some((x) => x.id === b.id))] : moi;
        ch.trang = d.trang || (them ? ch.trang + 1 : 1);
        ch.conNua = !!d.conNua;
        // Khách vẫn xem được cửa hàng (web mới): chỉ mời đăng nhập khi KHÔNG có gì để xem (web cũ trả rỗng).
        ch.canDangNhap = !ch.ds.length && (!!d.canDangNhap || d.dangNhap === false);
        ch.loi = "";
        if (d.vi && typeof d.vi.soDu === "number") FX.capNhatVi?.(d.vi);
      }
    } catch (err) {
      if (sinh !== ch.sinh) return;
      ch.loi = err.message || "Mất mạng";
      if (!them) ch.ds = [];
    } finally {
      if (sinh === ch.sinh) ch.dangNap = false;
      if (nutThem.isConnected) {
        nutThem.disabled = false;
        nutThem.textContent = "Xem thêm";
      }
    }
    if (sinh === ch.sinh) veLuoi();
  }

  // Khung chờ (thẻ xám) trong lúc tải lần đầu.
  function veCho() {
    $("tc-trong").hidden = true;
    $("tc-luoi").innerHTML = Array.from({ length: 5 }, () => '<div class="tc-the tc-cho"><div class="tc-bia"></div><div class="tc-chu"><b>&nbsp;</b><span>&nbsp;</span></div></div>').join("");
  }
  function veTrong(kieu) {
    const o = $("tc-trong");
    if (!o) return;
    o.hidden = !kieu;
    if (!kieu) return void (o.innerHTML = "");
    if (kieu === "loi")
      o.innerHTML = `<p><b>Chưa tải được cửa hàng</b> — kiểm tra mạng rồi thử lại.</p><p class="mo nho">${thoat(ch.loi)}</p><button data-viec="tai-lai" class="phu">↻ Thử lại</button>`;
    else if (kieu === "dang-nhap")
      o.innerHTML = `<p><b>Đăng nhập để xem hiệu ứng của mọi người</b></p><p class="mo nho">Dùng chung tài khoản với GumballZ Live. Hiệu ứng có sẵn ở trên vẫn dùng được mà không cần đăng nhập.</p><button data-viec="dang-nhap">Đăng nhập</button>`;
    else if (kieu === "khong-thay")
      o.innerHTML = `<p>Không tìm thấy hiệu ứng nào khớp “${thoat(ch.q)}”.</p><p class="mo nho">Thử chữ khác, hoặc tả hiệu ứng bạn muốn ở ô bên dưới để AI làm cho bạn.</p>`;
    else o.innerHTML = `<p>Chưa có hiệu ứng nào ở mục này.</p><p class="mo nho">Xem mục khác, hoặc tự làm một cái rồi bán — bạn nhận 50% mỗi lượt mua.</p>`;
  }
  function veLuoi() {
    const o = $("tc-luoi");
    if (!o) return;
    $("tc-them").hidden = !ch.conNua || !!ch.loi;
    o.innerHTML = ch.ds.map(theCho).join("");
    veChipObs();
    if (ch.loi) veTrong("loi");
    else if (ch.canDangNhap) veTrong("dang-nhap");
    else if (!ch.ds.length) veTrong(ch.q ? "khong-thay" : "rong");
    else veTrong("");
  }

  // ---------------- Hiệu ứng của tôi ----------------
  function doiCuaToi(hien) {
    xemCuaToi = hien;
    $("tc-phan-cua-hang").hidden = hien;
    $("tc-cua-toi").hidden = !hien;
    $("tc-nut-cua-toi").textContent = hien ? "← Cửa hàng" : "📦 Hiệu ứng của tôi";
    $("tc-nut-cua-toi").classList.toggle("dang", hien);
    if (hien) {
      veCuaToi();
      napCuaToi();
    }
  }
  async function napCuaToi() {
    if (!daDangNhap()) {
      cuaToi = null;
      return veCuaToi();
    }
    try {
      const r = await fetch("/api/cho/cua-toi");
      const d = await r.json().catch(() => ({}));
      cuaToi = r.ok ? d : null;
      if (d.vi && typeof d.vi.soDu === "number") FX.capNhatVi?.(d.vi);
    } catch {
      cuaToi = null;
    }
    veCuaToi();
  }
  function veCuaToi() {
    const o = $("tc-cua-toi");
    if (!o || o.hidden) return;
    const cua = (s.dsBo || []).filter((b) => !b.mau && !laBanThu(b.id) && khopQ(b));
    const chuaTai = (cuaToi?.daMua || []).filter((b) => !b.taiMay && khopQ(b));
    o.innerHTML = `
      <div class="tc-chao tc-chao-ngang">
        <div><h1>Hiệu ứng của tôi</h1><p class="mo">Hiệu ứng bạn đã làm, đã mua hoặc đã tải về máy này.</p></div>
        <div class="tc-nut-dau">
          <button data-viec="tu-lam">＋ Thiết kế hiệu ứng mới</button>
          <label class="nut-tai phu" title="Mở tệp hiệu ứng người khác gửi">⬆ Mở tệp hiệu ứng (.gumballzfx)<input type="file" id="tc-nhap" accept=".gumballzfx" hidden></label>
          <button data-viec="dang-ban" class="phu" title="Hiệu ứng bạn đang bán trên cửa hàng, KC kiếm được">🏷 Hiệu ứng tôi đang bán</button>
        </div>
      </div>
      <div class="tc-luoi">${cua.map((b) => theMay(b)).join("")}</div>
      ${cua.length ? "" : `<div class="tc-trong-o"><p>${ch.q ? `Không có hiệu ứng nào của bạn khớp “${thoat(ch.q)}”.` : "Bạn chưa có hiệu ứng riêng nào."}</p><p class="mo nho">Lấy một cái ở Cửa hàng, bấm “Làm bản của tôi” trên hiệu ứng có sẵn, hoặc tự làm.</p></div>`}
      ${chuaTai.length ? `<section class="tc-khoi"><h2>Đã mua, chưa tải về máy này</h2><div class="tc-luoi">${chuaTai.map(theCho).join("")}</div></section>` : ""}
      ${daDangNhap() || taiMayAi() ? "" : '<p class="mo nho tc-giua">Đăng nhập để thấy cả hiệu ứng bạn đã mua. <button class="phu nho" data-viec="dang-nhap">Đăng nhập</button></p>'}`;
    veChipObs();
    const nhap = o.querySelector("#tc-nhap");
    if (nhap)
      nhap.onchange = async (ev) => {
        const f = ev.target.files[0];
        ev.target.value = "";
        if (!f) return;
        await FX.nhapGoi?.(f, { khongMo: true });
        await napDs();
        veCuaToi();
      };
  }

  // ---------------- việc ----------------
  async function luuTruoc() {
    if (s.chuaLuu && s.bo && !s.bo.chiXem) await FX.luu();
  }
  async function napDs() {
    try {
      await FX.napDsBo();
    } catch {}
  }
  const timCho = (id) => ch.ds.find((x) => x.id === id) || (cuaToi?.daMua || []).find((x) => x.id === id) || null;

  // Khoá nút trong lúc làm; lỗi đăng nhập / thiếu KC thì FX.api đã mở hộp tương ứng.
  async function lamNut(nut, chuDang, fn) {
    if (nut?.disabled) return;
    const cu = nut?.innerHTML;
    if (nut) {
      nut.disabled = true;
      if (chuDang) nut.textContent = chuDang;
    }
    try {
      await fn();
    } catch (err) {
      if (err?.ma !== "can-dang-nhap" && err?.ma !== "thieu-kc") thongBao(thoat(err.message), "loi", 7);
    } finally {
      if (nut?.isConnected) {
        nut.disabled = false;
        nut.innerHTML = cu;
      }
    }
  }

  async function chayThu(id) {
    const d = await api("/api/chay", { bo: id });
    if (d.coObs === false) return thongBao("Chưa nối OBS nên chưa thấy gì trên OBS. Bấm <b>Chưa nối OBS</b> ở góc trên để kết nối rồi chạy lại.", "loi", 7);
    if (d.loiObs) thongBao("Đã chạy, nhưng OBS báo: " + thoat(d.loiObs), "loi", 8);
    else if (d.xepHang) thongBao(`Đang có hiệu ứng khác chạy — xếp hàng thứ ${so(d.xepHang)}.`, "", 3);
    else thongBao("▶ Đang chạy trên OBS — nhìn sang cửa sổ OBS.", "ok", 3);
  }
  async function moThietKe(id) {
    await luuTruoc();
    await FX.moBo(id);
    dong();
  }
  function taoMoi(yTuong, nut) {
    return lamNut(nut, "Đang tạo…", async () => {
      await luuTruoc();
      const b = await api("/api/bo", { ten: "Hiệu ứng mới" });
      await FX.napDsBo();
      await FX.moBo(b.id);
      dong();
      FX.moTab("ai");
      const o = $("y-tuong");
      if (o) {
        if (yTuong) o.value = yTuong;
        o.focus();
      }
      if (yTuong) thongBao("Đã điền ý tưởng — bấm <b>✨ AI nghĩ hiệu ứng</b> để AI dựng.", "ok", 6);
    });
  }
  function moThietLap() {
    FX.thietLapLanDau.mo(null, (x) => mo(x));
  }
  function taiVe(b, nut) {
    return lamNut(nut, "Đang tải…", async () => {
      const d = await api("/api/cho/tai-ve", { boId: b.id }, undefined, { sauDangNhap: () => lamMoi() });
      b.taiMay = d.id;
      await napDs();
      veLuoi();
      if (xemCuaToi) veCuaToi();
      thongBao(`📦 Đã tải “${thoat(d.ten)}” về máy.`, "ok", 4);
      FX.mua3Buoc?.mo(b, { buoc: 3, khiDoi: () => lamMoi() });
    });
  }
  function moHopMua(id, buoc, chayNgay) {
    const b = timCho(id);
    if (!b) return;
    if (!FX.mua3Buoc) return thongBao("Chưa mở được hộp mua — tải lại app.", "loi");
    FX.mua3Buoc.mo(b, {
      buoc,
      chayNgay,
      khiDoi: () => {
        veLuoi();
        if (xemCuaToi) veCuaToi();
      },
    });
  }
  const baoLoi = (p) => p.catch((e) => thongBao(thoat(e.message), "loi"));

  // ---------------- Thêm vào OBS (24-11-2026, chủ) ----------------
  // Bấm ẢNH BÌA = hộp chi tiết: đã có trong OBS chưa + "Thêm vào OBS / Không thêm". Trình chỉnh sửa chỉ mở khi
  // bấm "Sửa" / "Chỉnh sửa". "Trong OBS" = có cảnh mồi "FX · <tên>" + nguồn ⚡ (kich-hoat.js caiCua) — cái GumballZ Live
  // chuyển tới khi người xem tặng quà đã gắn. Chip trên ảnh bìa: ✓ Trong OBS / + Chưa thêm vào OBS.
  let trongObs = { noi: false, ds: {} };
  async function napTrongObs() {
    try {
      trongObs = await api("/api/kich-hoat-obs");
    } catch {
      trongObs = { noi: false, ds: {} };
    }
    veChipObs();
  }
  function veChipObs() {
    if (!dangMo()) return;
    for (const the of goc.querySelectorAll(".tc-the[data-nguon=may]:not(.tc-the-nhom), .tc-the[data-may]")) {
      const id = the.dataset.may || the.dataset.id;
      const bia = the.querySelector(".tc-bia");
      bia?.querySelector(".tc-obs")?.remove();
      if (!bia || laBanThu(id) || !trongObs.noi) continue;
      const co = !!trongObs.ds[id]?.daThem;
      bia.insertAdjacentHTML("beforeend", `<i class="tc-obs ${co ? "co" : "chua"}" title="${co ? "Đã có trong OBS — người xem tặng quà đã gắn là chạy" : "Chưa thêm vào OBS — bấm ảnh để thêm"}">${co ? "✓ Trong OBS" : "＋ Chưa thêm vào OBS"}</i>`);
    }
  }
  function timBoMay(id) {
    return (s.dsBo || []).find((b) => b.id === id) || null;
  }
  function moChiTiet(id) {
    const b = timBoMay(id);
    if (!b) return;
    const mau = !!b.mau;
    const ve = () => {
      const tt = trongObs.ds[id] || {};
      const noi = !!s.obs?.noi && trongObs.noi;
      let trang;
      if (!noi)
        trang = `<div class="ct-trang tat"><b>OBS chưa kết nối</b><span>Kết nối OBS rồi mới thêm hiệu ứng vào được.</span></div>
          <div class="ct-nut"><button data-ct="ket-noi">Kết nối OBS</button><button class="phu" data-ct="dong">Để sau</button></div>`;
      else if (tt.daThem)
        trang = `<div class="ct-trang co"><b>✓ Đã có trong OBS</b><span>Cảnh “${thoat("FX · " + b.ten)}”. Người xem tặng quà đã gắn là hiệu ứng tự chạy.</span></div>
          <div class="ct-nut"><button data-ct="gan-qua">🎁 Gắn quà</button><button class="phu" data-ct="chay">▶ Chạy thử</button><button class="phu ct-go" data-ct="go">Gỡ khỏi OBS</button></div>`;
      else
        trang = `<div class="ct-trang chua"><b>Thêm hiệu ứng này vào OBS?</b><span>Studio tạo cảnh “${thoat("FX · " + b.ten)}” trong OBS để gắn quà TikTok chạy được.</span></div>
          <div class="ct-nut"><button data-ct="them">➕ Thêm vào OBS</button><button class="phu" data-ct="dong">Không thêm</button></div>`;
      return `<div class="ct-dau"><div class="ct-hinh">${hinhBo(b)}</div>
        <div class="ct-chu"><h2>${thoat(b.ten)}</h2><p class="mo">${thoat(b.moTa || (mau ? "Đi kèm app — miễn phí" : ""))}</p>
        <p class="ct-phu"><button class="phu nho" data-ct="sua">✎ ${mau ? "Chỉnh sửa (tạo bản của tôi)" : "Chỉnh sửa"}</button>${!mau ? "" : ""}</p></div></div>
        ${trang}<p class="ct-kq nho" id="ct-kq"></p>`;
    };
    const the = FX.hop.mo(`<div class="ct-hop" id="ct-hop">${ve()}</div>`, { rong: true, khiDong: () => (the.onclick = null) });
    const veLai = () => {
      const o = the.querySelector("#ct-hop");
      if (o) o.innerHTML = ve();
      choi();
    };
    const choi = () => the.querySelector(".ct-hinh video")?.play?.().catch(() => {});
    choi();
    const kq = (chu, loai = "") => {
      const o = the.querySelector("#ct-kq");
      if (o) {
        o.className = "ct-kq nho " + loai;
        o.innerHTML = chu;
      }
    };
    // onclick (thay, không cộng dồn): FX.hop dùng chung MỘT khung — addEventListener sẽ để lại bộ nghe của hộp
    // mở trước, bấm "Thêm" bị hộp cũ xử lý (gặp khi thử 24-11).
    the.onclick = async (ev) => {
      const nut = ev.target.closest("[data-ct]");
      if (!nut) return;
      const v = nut.dataset.ct;
      if (v === "dong") return FX.hop.dong();
      if (v === "ket-noi") {
        FX.hop.dong();
        return moThietLap();
      }
      if (v === "sua") {
        FX.hop.dong();
        const k = timThe(id);
        return mau ? VIEC.khuon(k || { dataset: { id } }, null) : baoLoi(moThietKe(id));
      }
      if (v === "gan-qua") {
        FX.hop.dong();
        return FX.ganQua?.mo(id);
      }
      if (v === "chay") return lamNut(nut, "Đang chạy…", () => chayThu(id));
      if (v === "them")
        return lamNut(nut, "Đang thêm…", async () => {
          await api(`/api/kich-hoat/${encodeURIComponent(id)}/cai`, {});
          await napTrongObs();
          veLai();
          kq("✓ Đã thêm vào OBS. Bấm <b>🎁 Gắn quà</b> để chọn quà TikTok kích hoạt hiệu ứng.", "ok");
        });
      if (v === "go") {
        if (nut.dataset.cho !== "1") {
          nut.dataset.cho = "1";
          nut.textContent = "Bấm lần nữa để gỡ";
          setTimeout(() => {
            if (nut.isConnected) {
              nut.dataset.cho = "";
              nut.textContent = "Gỡ khỏi OBS";
            }
          }, 4000);
          return;
        }
        return lamNut(nut, "Đang gỡ…", async () => {
          await api(`/api/kich-hoat/${encodeURIComponent(id)}/cai`, undefined, "DELETE");
          await napTrongObs();
          veLai();
          kq("Đã gỡ khỏi OBS. Quà đã gắn vẫn giữ — thêm lại vào OBS là chạy tiếp.", "");
        });
      }
    };
    if (!trongObs.noi && s.obs?.noi) napTrongObs().then(veLai);
  }
  const timThe = (id) => goc.querySelector(`.tc-the[data-id="${CSS.escape(id)}"]`);

  // Đổi tên / Xoá hiệu ứng của tôi (24-11, khách báo): hộp trong trang, không dùng prompt()/confirm().
  const boTheoId = (id) => (s.dsBo || []).find((b) => b.id === id) || { id, ten: id };
  async function sauKhiDoi() {
    await napDs();
    veLuoi();
    if (xemCuaToi) veCuaToi();
  }
  function moDoiTen(id) {
    const b = boTheoId(id);
    const the = FX.hop.mo(`<h2>🏷 Đổi tên hiệu ứng</h2>
      <p class="mo nho">Quà đã gắn trong GumballZ Live và cảnh “FX · …” trong OBS tự đổi theo.</p>
      <input id="tc-ten-moi" maxlength="80" spellcheck="false" value="${thoat(b.ten)}" style="width:100%;margin:10px 0">
      <p class="loi nho" id="tc-ten-loi" hidden></p>
      <div class="tc-nut"><button id="tc-ten-luu">Lưu tên</button><button class="phu" id="tc-ten-huy">Huỷ</button></div>`);
    const o = the.querySelector("#tc-ten-moi");
    o.focus();
    o.select();
    the.querySelector("#tc-ten-huy").onclick = () => FX.hop.dong();
    const luu = the.querySelector("#tc-ten-luu");
    const lam = () => lamNut(luu, "Đang lưu…", async () => {
      const ten = o.value.trim();
      if (!ten) {
        the.querySelector("#tc-ten-loi").hidden = false;
        the.querySelector("#tc-ten-loi").textContent = "Nhập tên mới đã.";
        return;
      }
      const kq = await api(`/api/bo/${encodeURIComponent(id)}/doi-ten`, { ten });
      if (FX.s.bo?.id === id) {
        FX.s.bo.ten = kq.ten;
        const o2 = document.getElementById("ten-bo");
        if (o2) o2.value = kq.ten;
      }
      FX.hop.dong();
      await sauKhiDoi();
      thongBao(kq.ten !== ten ? `Tên “${thoat(ten)}” đã có — đặt thành “${thoat(kq.ten)}”.` : `✓ Đã đổi tên thành “${thoat(kq.ten)}”.`, "ok", 5);
    });
    luu.onclick = lam;
    o.onkeydown = (ev) => {
      if (ev.key === "Enter") lam();
    };
  }
  function moXoa(id) {
    const b = boTheoId(id);
    const the = FX.hop.mo(`<h2>🗑 Xoá hiệu ứng?</h2>
      <p>Xoá hẳn “<b>${thoat(b.ten)}</b>” khỏi máy này — cả quà đã gắn trong GumballZ Live và cảnh “FX · ${thoat(b.ten)}” trong OBS. Không lấy lại được (hiệu ứng đã mua thì tải lại từ cửa hàng).</p>
      <div class="tc-nut" style="margin-top:14px"><button id="tc-xoa-ok" class="nguy-hiem">Xoá</button><button class="phu" id="tc-xoa-huy">Giữ lại</button></div>`);
    the.querySelector("#tc-xoa-huy").onclick = () => FX.hop.dong();
    const ok = the.querySelector("#tc-xoa-ok");
    ok.onclick = () => lamNut(ok, "Đang xoá…", async () => {
      await api(`/api/bo/${encodeURIComponent(id)}`, undefined, "DELETE");
      FX.hop.dong();
      if (FX.s.bo?.id === id) FX.s.bo = null;
      await sauKhiDoi();
      thongBao(`Đã xoá “${thoat(b.ten)}”.`, "ok", 4);
    });
  }

  const VIEC = {
    chay: (the, nut) => lamNut(nut, "Đang chạy…", () => chayThu(the.dataset.may || the.dataset.id)),
    "gan-qua": (the) => FX.ganQua?.mo(the.dataset.may || the.dataset.id),
    "chinh-nhanh": (the, nut) => {
      const id = nut?.dataset.id || the.dataset.may || the.dataset.id;
      if (!FX.chinhNhanh) return thongBao("Chưa mở được phần chỉnh nhanh — tải lại app.", "loi");
      FX.chinhNhanh.moHop(id);
    },
    "xem-may": (the) => baoLoi(moThietKe(the.dataset.id)),
    sua: (the) => baoLoi(moThietKe(the.dataset.id)),
    "chi-tiet": (the) => moChiTiet(the.dataset.id),
    "chi-tiet-may": (the) => moChiTiet(the.dataset.may),
    "doi-ten": (the) => moDoiTen(the.dataset.id),
    xoa: (the) => moXoa(the.dataset.id),
    khuon: (the, nut) => lamNut(nut, "Đang tạo…", async () => {
      await luuTruoc();
      const b = await api(`/api/bo/${encodeURIComponent(the.dataset.id)}/nhan-ban`, {});
      await FX.napDsBo();
      await FX.moBo(b.id);
      dong();
      thongBao(`Đã tạo “${thoat(b.ten)}” — bản của riêng bạn, sửa thoải mái.`, "ok", 5);
    }),
    tai: (the, nut) => {
      const b = timCho(the.dataset.id);
      if (b) taiVe(b, nut);
    },
    mua: (the) => moHopMua(the.dataset.id, 2),
    thu: (the) => moHopMua(the.dataset.id, 1, true),
    xem: (the) => moHopMua(the.dataset.id, 1),
    "mo-hop": (the) => moHopMua(the.dataset.id, 1),
    "tai-lai": () => napLuoi(),
    "dang-nhap": () => FX.moDangNhap(() => lamMoi()),
    "thiet-lap": () => moThietLap(),
    "tu-lam": (_the, nut) => taoMoi("", nut),
    "chay-nhom": (the, nut) =>
      lamNut(nut, "Đang chạy…", async () => {
        // Vào tù → Trong tù → Ra tù: gửi liền ba lượt, Studio tự xếp hàng chạy nối nhau.
        for (const id of the.dataset.ds.split(",")) await api("/api/chay", { bo: id });
        thongBao("▶ Đang chạy cả trò trên OBS (Vào → Trong → Ra tù) — nhìn sang cửa sổ OBS.", "ok", 4);
      }),
    "canh-nhom": (the, nut) =>
      lamNut(nut, "Đang tạo…", async () => {
        const kq = await api(`/api/canh-tro-choi/${encodeURIComponent(the.dataset.nhom)}`, {});
        thongBao(`✓ Đã ${kq.daCo ? "cập nhật" : "tạo"} cảnh “${thoat(kq.canh)}” trong OBS. Trong GumballZ Live: Trò chơi đếm giờ → Mẫu Nhốt tù.`, "ok", 7);
      }),
    "phan-nhom": (the) => {
      const p = the.querySelector(".tc-phan");
      if (p) p.hidden = !p.hidden;
    },
    "chay-phan": (_the, nut) => lamNut(nut, "…", () => chayThu(nut.closest(".tc-phan-dong").dataset.id)),
    "gan-phan": (_the, nut) => FX.ganQua?.mo(nut.closest(".tc-phan-dong").dataset.id),
    "xem-phan": (_the, nut) => baoLoi(moThietKe(nut.closest(".tc-phan-dong").dataset.id)),
    "dang-ban": () => {
      dong();
      FX.moTab("bo");
    },
  };

  goc.addEventListener("click", (ev) => {
    const nut = ev.target.closest("[data-viec]");
    if (!nut || !goc.contains(nut) || nut.disabled) return;
    const fn = VIEC[nut.dataset.viec];
    if (!fn) return;
    const the = nut.closest(".tc-the");
    if (!the && !VIEC_KHONG_THE.includes(nut.dataset.viec)) return;
    ev.preventDefault();
    fn(the, nut.tagName === "BUTTON" ? nut : null);
  });
  // Rê chuột vào thẻ: phát video sẵn có, hoặc clip xem trước của hiệu ứng cửa hàng.
  goc.addEventListener("mouseover", (ev) => {
    const bia = ev.target.closest(".tc-bia");
    if (!bia || bia.contains(ev.relatedTarget)) return;
    const v = bia.querySelector("video");
    if (v) return void (!v.classList.contains("the-video") && v.getAttribute("src") && v.play().catch(() => {})); // bìa động do chung.js tự phát/dừng (tối đa 6) — rê chuột không đụng
    if (bia.dataset.clip) {
      const c = document.createElement("video");
      Object.assign(c, { src: bia.dataset.clip, muted: true, loop: true, autoplay: true, playsInline: true });
      c.className = "tc-clip";
      bia.appendChild(c);
    }
  });
  goc.addEventListener("mouseout", (ev) => {
    const bia = ev.target.closest(".tc-bia");
    if (!bia || bia.contains(ev.relatedTarget)) return;
    bia.querySelector("video.tc-clip")?.remove();
    // Video mẫu của bộ trên máy: chỉ chạy khi rê chuột, rời ra thì dừng về đầu.
    const v = bia.querySelector("video:not(.the-video)");
    if (v && !v.paused) {
      v.pause();
      try {
        v.currentTime = Number(v.dataset.dung) || 0.1;
      } catch {}
    }
  });

  // ---------------- mở / đóng ----------------
  async function mo(trangThai) {
    if (trangThai) tt = trangThai;
    if (!daDung || !goc.firstElementChild) dung();
    goc.hidden = false;
    document.body.classList.add("dang-cua-hang");
    $("nut-trang-chu")?.classList.add("dang");
    veNhac();
    veVi();
    veObs();
    veCoSan();
    napLuoi();
    FX.chinhNhanh?.napMap?.().then(veChamChinh);
    await napDs();
    veCoSan();
    if (xemCuaToi) veCuaToi();
    napTrongObs();
    if (!trangThai) {
      try {
        tt = await api("/api/thiet-lap");
      } catch {}
      veNhac();
    }
  }
  function dong() {
    goc.hidden = true;
    goc.innerHTML = "";
    daDung = false;
    ch.ds = [];
    document.body.classList.remove("dang-cua-hang");
    $("nut-trang-chu")?.classList.remove("dang");
  }
  // Tải lại những gì đang hiện (sau khi mua / tải / đăng nhập, hoặc máy chủ báo hiệu ứng đổi).
  async function lamMoi() {
    if (!dangMo()) return;
    FX.chinhNhanh?.napMap?.().then(veChamChinh);
    await napDs();
    veCoSan();
    veVi();
    napTrongObs();
    if (xemCuaToi) napCuaToi();
    napLuoi();
  }
  $("nut-trang-chu").onclick = () => (dangMo() ? dong() : mo());
  // Nút "Về Live" (10-12-2026): thoát khỏi Studio, quay về GumballZ Live.
  // Cửa sổ Studio riêng (mở bằng ?cua-so=studio) thì đóng cửa sổ — cửa sổ
  // quản trị vẫn đang mở sẵn phía sau. Còn nếu đang ở cửa sổ chính đi lạc
  // vào /studio (bấm link cũ) thì về lại /admin/ bằng điều hướng.
  $("nut-ve-live").onclick = () => {
    if (new URLSearchParams(location.search).get("cua-so") === "studio") {
      window.close();
      // Ngoài trình duyệt window.close() không có tác dụng với tab không do
      // script mở — vẫn về được /admin/ bằng điều hướng.
      setTimeout(() => { if (!window.closed) location.href = "/admin/"; }, 300);
      return;
    }
    location.href = "/admin/";
  };
  document.querySelector("#thanh-tren .logo").onclick = () => !dangMo() && mo();

  // tai-khoan.js gọi sau khi đăng nhập / đăng xuất / nạp xong.
  const napTaiKhoan = () => {
    veVi();
    if (dangMo()) lamMoi();
  };
  FX.trangChu = { mo, dong, dangMo, napTaiKhoan, lamMoi, veVi, veObs, veChamChinh };
  FX.nghe((lyDo) => {
    if (lyDo === "tai-khoan" || lyDo === "ai") veVi();
  });

  // FX.sauKhoiDong (khởi động → thiết lập lần đầu → Cửa hàng) đã dời sang chon-tinh-nang.js:
  // mở app là vào màn chọn tính năng, chọn NPC mới chạy đúng logic cũ đó.
})();
