// Hiệu ứng vào phòng trên OBS (08-10-2026) — diễn các lượt server gửi
// ("vao-phong-luot", xem server/vao-phong.js), lần lượt từng lượt một:
//   • khung tên SVGA (SVGAPlayer-Web 2.3.1, svga.min.js) — ba ô động của bộ
//     khung: avatar_dynamic (ảnh đại diện cắt tròn), name_dynamic (tên),
//     message_dynamic (lời chào). Chữ và ảnh vẽ sẵn thành ảnh ĐÚNG cỡ từng ô
//     (đọc từ chính file SVGA) rồi setImage — chữ dài tự co rồi mới cắt "…",
//     không bao giờ tràn khỏi băng tên;
//   • đoạn video [tu, tu + dai] giây ở vùng đáy, fade vào / ra 500ms.
// Ảnh đại diện TikTok khác domain đi qua /anh-ngoai (app tải hộ) để canvas
// không bị "bẩn" khi cắt tròn.
(function () {
  const CHE_DO_CHINH = new URLSearchParams(location.search).has("chinh");
  const XEM_DANH_HIEU = new URLSearchParams(location.search).has("xem-danh-hieu");
  if (!CHE_DO_CHINH && !XEM_DANH_HIEU) navigator.serviceWorker?.register("/sw-overlay.js", { scope: "/" }).catch(() => {});
  // Iframe review không đăng ký socket, không nhận/phát lượt của OBS.
  const sk = XEM_DANH_HIEU ? { on() {}, emit() {} } : io();
  if (XEM_DANH_HIEU) document.documentElement.classList.add("vp-xem-danh-hieu");
  const $ = (id) => document.getElementById(id);
  const vungVideo = $("vp-video-vung");
  const video = $("vp-video");
  const khungEl = $("vp-khung");
  const player = new SVGA.Player("#vp-svga");
  player.loops = 1;
  player.clearsAfterStop = true;
  const parser = new SVGA.Parser("#vp-svga");
  const danhHieu = window.VaoPhongDanhHieu;
  const sfEl = $("vp-superfan");
  const sfPlayer = new SVGA.Player("#vp-superfan");
  sfPlayer.loops = 0;
  sfPlayer.clearsAfterStop = true;
  let sfNeoItem = null;
  function dungSuperFan() {
    sfNeoItem = null;
    sfEl.hidden = true;
    sfPlayer.stopAnimation(true);
  }
  player.onFrame((n) => {
    if (!sfNeoItem) return;
    const neo = danhHieu.neoSuperFan(sfNeoItem, n);
    sfEl.style.opacity = neo ? String(neo.alpha) : "0";
    if (!neo) return;
    Object.assign(sfEl.style, {
      left: `${neo.left}cqw`, top: `${neo.top}cqw`,
      width: `${neo.size}cqw`, height: `${neo.size}cqw`,
      transform: `matrix(${neo.matrix.join(",")})`,
    });
  });

  let cfg = null;

  // ---------- Âm lượng (12-10-2026) ----------
  // Khung xem trước trong app (trang nằm trong iframe) phát CÙNG LÚC với OBS /
  // TikTok LIVE Studio — hai tiếng lệch nhau vài phần trăm giây nghe như vọng
  // (chủ báo "chồng tiếng nhẹ"). Server cho biết có nguồn ngoài nào đang mở
  // trang này không (tin "am-nguon"): có thì khung xem trước im, không có thì
  // nó phát để còn nghe khi chạy thử. Âm lượng lấy theo LUẬT đang diễn và đổi
  // ngay khi trang cài kéo thanh trượt (cấu hình mới tới qua "vao-phong").
  const XEM_TRUOC = window.parent !== window;
  let coNguonNgoai = false;
  let luotDangPhat = null;
  let biChanTieng = false; // trình duyệt chặn phát có tiếng → phát câm
  function apAmLuong() {
    const v = luotDangPhat?.video;
    const q = v && cfg?.quyTac?.find((x) => x.id === v.luatId);
    const am = Math.max(0, Math.min(100, Number(q?.videoAmLuong ?? v?.am ?? 50))) / 100;
    video.volume = am;
    video.muted = am === 0 || biChanTieng || (XEM_TRUOC && coNguonNgoai);
  }
  const dangKyAm = () => sk.emit("am-dang-ky", { trang: "vaophong", xemTruoc: XEM_TRUOC });
  sk.on("connect", dangKyAm);
  sk.on("am-nguon", (s) => {
    coNguonNgoai = Boolean(s?.vaophong);
    apAmLuong();
  });
  // Viền + nhãn vùng video / khung tên: trang cài đặt bật khi đang mở mục Vào
  // phòng (tin "gumballz-vp-gioi"); mở trang này riêng với ?chinh=1 thì luôn hiện.
  let hienGioi = CHE_DO_CHINH && window.parent === window;
  // Luật đang mở sửa ở trang cài (tin "gumballz-vp-mau"): mẫu tĩnh trên khung xem
  // trước lấy khung tên + video của luật đó.
  let luatMau = null;
  // Lượt chạy thử gần nhất (19-10-2026, chủ): khung xem trước giữ đúng lượt đó
  // (khung, tên, bảng, video) sau khi diễn xong, thay vì luôn quay về mẫu Top 1.
  // Nhớ qua lần nạp lại trang bằng sessionStorage (lỗi / chặn thì thôi).
  let luotGanNhat = null;
  try {
    luotGanNhat = JSON.parse(sessionStorage.getItem("vp-luot-gan-nhat") || "null");
  } catch {}
  let mauTheo = luotGanNhat ? "luot" : "luat";
  function nhoLuot(luot) {
    const { _den, ...gon } = luot;
    luotGanNhat = gon;
    mauTheo = "luot";
    try {
      sessionStorage.setItem("vp-luot-gan-nhat", JSON.stringify(gon));
    } catch {}
  }
  let quyenKhung = null;
  // Nhiều bộ khung trả phí (25-10-2026): khoá nếu khung thuộc một bộ chưa mua; bản cũ chỉ có 1 bộ.
  const khoaKhung = id => quyenKhung?.bo ? quyenKhung.bo.some(b => b.khung.includes(id) && !b.daMua) : quyenKhung?.khung?.includes(id) && !quyenKhung.daMua;
  let khoVideo = []; // [{id, filename}] — để mẫu tĩnh biết file video
  addEventListener("message", (e) => {
    if (e.origin !== location.origin) return;
    if (e.data?.loai === "gumballz-vp-gioi") {
      hienGioi = Boolean(e.data.hien);
      document.documentElement.classList.toggle("vp-sua", hienGioi);
      apCauHinh();
      veMau();
    } else if (e.data?.loai === "gumballz-tc-sua") {
      // Chế độ chỉnh băng rôn Lên cấp tim đội (24-10-2026): trang cài bật khi
      // bấm "Chỉnh chỗ & cỡ" trong thẻ Tim đội.
      suaTc = Boolean(e.data.bat);
      mauTc = e.data.mau || mauTc;
      document.documentElement.classList.toggle("vp-sua-tc", suaTc);
      if (!suaTc) window.GumballZThangCapTimDoi?.boMau();
      veMau();
    } else if (e.data?.loai === "gumballz-vp-mau") {
      luatMau = e.data.id || null;
      if (e.data.mau) mauTc = e.data.mau;
      // Mở một dòng để sửa → mẫu là dòng đó; đóng lại → quay về lượt chạy thử
      // gần nhất (nếu có).
      mauTheo = luatMau || !luotGanNhat ? "luat" : "luot";
      veMau();
    }
  });
  const hang = [];
  let dang = false;
  let suaTc = false;
  let luotDangDien = null; // lượt chay() đang diễn (khung kéo chỉnh bám theo)
  let tcMauLuat = false; // đang bày băng rôn mẫu vì một bậc lên cấp đang mở sửa
  let mauTc = null; // lượt mẫu cho băng rôn đang chỉnh (tên, cấp, ảnh chủ phòng)

  // ---------- Cấu hình -> vị trí ----------
  function apCauHinh() {
    if (!cfg) return;
    vungVideo.style.setProperty("--vung", `${cfg.vungVideo}%`);
    vungVideo.style.setProperty("--mo", `${cfg.vienMo}%`);
    vungVideo.classList.toggle("gon", cfg.cheDoVideo === "gon");
    apAmLuong();
    khungEl.style.setProperty("--cach", `${cfg.khungCach}%`);
    khungEl.style.setProperty("--x", `${cfg.khungX ?? 50}%`);
    khungEl.style.setProperty("--co", String(cfg.khungCo));
    // Khung Top (Tứ Linh) dùng cùng bề ngang / chỗ với khung chuẩn (:root).
    document.documentElement.style.setProperty("--co", String(cfg.khungCo));
    document.documentElement.style.setProperty("--x", `${cfg.khungX ?? 50}%`);
    document.documentElement.style.setProperty("--cach", `${cfg.khungCach}%`);
    window.GumballZThangCapTimDoi?.datViTri(cfg.thangCap);
    if (CHE_DO_CHINH) {
      const gt = $("vp-gioi-tc");
      // Khung kéo chỉnh băng rôn: khi đang chỉnh / mở sửa một bậc, VÀ cả lúc băng
      // rôn đang diễn trên khung xem trước (24-10-2026, chủ: bấm vào là phát ngay
      // nhưng vẫn phải kéo sửa được liền, không chờ diễn hết).
      const tcEl = hienGioi && (suaTc || tcMauLuat || luotDangDien?.loai === "len-cap") && window.GumballZThangCapTimDoi?.khungChinh();
      gt.hidden = !tcEl;
      if (tcEl) {
        const r = tcEl.getBoundingClientRect();
        Object.assign(gt.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      }
      const gv = $("vp-gioi-video");
      gv.hidden = !hienGioi;
      gv.style.height = `${cfg.vungVideo}%`;
      const gk = $("vp-gioi-khung");
      gk.hidden = !hienGioi || suaTc || tcMauLuat || luotDangDien?.loai === "len-cap";
      const topHien = document.getElementById("vp-top");
      const r = (topHien?.classList.contains("hien") ? topHien : khungEl).getBoundingClientRect();
      Object.assign(gk.style, { bottom: `${cfg.khungCach}%`, left: `${r.left + r.width / 2}px`, width: `${r.width}px`, height: `${r.height}px` });
    }
  }

  // ---------- SVGA ----------
  const daNap = new Map(); // id khung -> Promise<VideoEntity>
  function napTepKhung(url) {
    if (!daNap.has(url)) {
      daNap.set(
        url,
        new Promise((ok, loi) => {
          const hen = setTimeout(() => loi(new Error("nạp khung quá 8s")), 8000);
          parser.load(`${url}?v=${danhHieu.version}`, item => { clearTimeout(hen); ok(item); }, e => { clearTimeout(hen); loi(e); });
        }).catch((e) => {
          daNap.delete(url);
          throw e;
        })
      );
    }
    return daNap.get(url);
  }
  const napKhung = id => napTepKhung(`/vao-phong/khung/${encodeURIComponent(id)}.svga`);
  function kichThuocKhung(item, hoVe = false) {
    khungEl.style.setProperty("--co-danh-hieu", String(danhHieu.coHienThi(hoVe)));
    khungEl.classList.toggle("cao", Boolean(item.videoSize && item.videoSize.height > item.videoSize.width * .6));
    khungEl.style.aspectRatio = `${item.videoSize.width} / ${item.videoSize.height}`;
    apCauHinh();
  }
  async function datSuperFanRoi(luot, item, con) {
    dungSuperFan();
    if (!luot.superFan || luot.hoVe) return;
    try {
      const badge = await napTepKhung(danhHieu.superFanUrl);
      if (!con()) return;
      sfPlayer.setVideoItem(badge);
      sfEl.style.opacity = "0";
      sfEl.hidden = false;
      sfNeoItem = item;
      sfPlayer.startAnimation();
    } catch { /* Thiếu logo không làm mất khung tên. */ }
  }

  // Cỡ ô động trong file SVGA (layout của sprite mang imageKey đó).
  function coO(item, key, macDinh) {
    const sp = (item.sprites || []).find((s) => s.imageKey === key);
    const f = sp?.frames?.find((x) => x?.layout?.width > 0);
    return f ? [f.layout.width, f.layout.height] : macDinh;
  }

  // Một dòng chữ vừa khít ô w×h (vẽ gấp đôi cho nét).
  function coChuChuan(item, key) {
    return window.VaoPhongHienThi.coChuNguon(item, key, khungEl.offsetWidth,
      parseFloat(getComputedStyle(khungEl).fontSize));
  }

  function anhChu(chu, w, h, { dam, mau, tiLe, coChuan }) {
    const k = 2;
    const c = document.createElement("canvas");
    c.width = Math.round(w * k);
    c.height = Math.round(h * k);
    const g = c.getContext("2d");
    const rong = c.width - 12 * k;
    const coGoc = Math.min(h * .82, Number(coChuan) || h * tiLe) * k;
    let co = coGoc;
    const font = () => `${dam} ${co}px "Segoe UI", system-ui, sans-serif`;
    g.font = font();
    let viet = String(chu || "");
    let wc = g.measureText(viet).width;
    if (wc > rong) {
      co = Math.max(coGoc * 0.62, (co * rong) / wc);
      g.font = font();
      wc = g.measureText(viet).width;
    }
    while (wc > rong && viet.length > 2) {
      viet = viet.slice(0, -2) + "…";
      wc = g.measureText(viet).width;
    }
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = co * 0.16;
    g.strokeStyle = "rgba(0,0,0,.55)";
    g.strokeText(viet, 6 * k, c.height / 2);
    g.fillStyle = mau;
    g.fillText(viet, 6 * k, c.height / 2);
    return c.toDataURL("image/png");
  }

  // Tên kèm tim đội (10-10-2026): [trái tim][số cấp] Tên. Trái tim là ảnh
  // huy hiệu TikTok gửi; không có thì hình theo mốc 10/20/30/40/50.
  const anhTimGoc = (cap) => `/vao-phong/tim-doi/cap-${Math.min(50, Math.max(10, Math.floor(cap / 10) * 10))}.png`;
  // ---------- Huy hiệu tim đội (khung riêng, 6 bậc) ----------
  //
  // Gắn vào khung tên (#vp-khung) nên dời / đổi cỡ theo khung. Bậc theo cấp:
  // 1–9 → 1, 10–19 → 2 … 50+ → 6 (CSS ở tim-doi.css quyết độ lộng lẫy).
  // Bảng chữ nhật gắn phía trên vùng tên; tim-bac-N.png nếu có,
  // thiếu thì dùng trái tim theo cấp đã có sẵn trong app.
  const TD = "/vao-phong/tim-doi/";
  const bacTimDoi = (cap) => Math.min(6, Math.floor(cap / 10) + 1);
  const coAnh = new Map(); // url -> Promise<bool>
  const thuAnh = (url) => {
    if (!coAnh.has(url)) coAnh.set(url, taiAnh(url).then(Boolean));
    return coAnh.get(url);
  };
  // Bảng chữ nhật bằng SVG: viền kim loại, đá quý và cánh theo bậc.
  // 19-10-2026 (chủ): cùng một khuôn cho bảng tim đội và hai bảng phụ HỘ VỆ /
  // SuperFan — mỗi bảng một bộ id gradient riêng (màu lấy từ biến CSS của chính
  // bảng đó). Ba bảng nằm chung MỘT HÀNG căn giữa khung (.vp-hang-td).
  const khuonBang = (ma, noi) => `
    <div class="td-ray"></div><div class="td-hao"></div><div class="td-orbit"></div>
    <svg class="td-trang-suc" viewBox="0 0 320 100" aria-hidden="true">
      <defs>
        <linearGradient id="${ma}-metal" x2="0" y2="1"><stop stop-color="#fff9df"/><stop offset=".18" stop-color="var(--a)"/><stop offset=".44" stop-color="#fff3ca"/><stop offset=".58" stop-color="var(--b)"/><stop offset="1" stop-color="var(--a)"/></linearGradient>
        <linearGradient id="${ma}-enamel" x2="0" y2="1"><stop stop-color="var(--nen)"/><stop offset=".5" stop-color="#100e24"/><stop offset="1" stop-color="var(--nen)"/></linearGradient>
        <linearGradient id="${ma}-gem"><stop stop-color="#fff"/><stop offset=".36" stop-color="var(--a)"/><stop offset="1" stop-color="var(--b)"/></linearGradient>
      </defs>
      <g class="td-wing" fill="url(#${ma}-metal)" stroke="var(--b)" stroke-width="1">
        <path class="td-wing-left" d="M42 44 Q12 41 1 14 Q24 28 53 32 L46 43 Q19 52 4 34 Q18 59 43 55 L45 64 Q25 76 10 57 Q23 90 55 74 Z"/>
        <path class="td-wing-right" d="M278 44 Q308 41 319 14 Q296 28 267 32 L274 43 Q301 52 316 34 Q302 59 277 55 L275 64 Q295 76 310 57 Q297 90 265 74 Z"/>
      </g>
      <path d="M41 29 L279 29 L299 49 L299 66 L280 87 L40 87 L21 66 L21 49 Z" fill="url(#${ma}-metal)" stroke="#fff3d5" stroke-width="1.3"/>
      <path d="M44 35 L276 35 L290 51 L290 64 L277 80 L43 80 L30 64 L30 51 Z" fill="url(#${ma}-enamel)" stroke="var(--b)" stroke-width="2"/>
      <path d="M45 39 H275 M45 76 H275" fill="none" stroke="#fff6d6" stroke-opacity=".65"/>
      <g class="td-scroll" fill="none" stroke="url(#${ma}-metal)" stroke-width="2.5">
        <path d="M39 36 Q49 14 67 26 Q77 36 64 36 M281 36 Q271 14 253 26 Q243 36 256 36"/>
        <path d="M38 78 Q52 96 72 85 M282 78 Q268 96 248 85"/>
      </g>
      <g class="td-jewels" fill="url(#${ma}-gem)" stroke="#fff3d5" stroke-width="1.2">
        <path d="M27 44 L35 57 L27 70 L18 57 Z"/><path d="M293 44 L302 57 L293 70 L285 57 Z"/>
        <path d="M160 21 L170 29 L160 38 L150 29 Z"/><path d="M160 79 L168 87 L160 95 L152 87 Z"/>
      </g>
      <g class="td-flames" fill="url(#${ma}-gem)" stroke="var(--a)" stroke-width=".7">
        <path d="M45 38 Q12 26 20 4 Q28 25 47 22 Q37 7 51 -6 Q53 13 71 20 L83 29 Z"/>
        <path d="M275 38 Q308 26 300 4 Q292 25 273 22 Q283 7 269 -6 Q267 13 249 20 L237 29 Z"/>
      </g>
      <g class="td-imperial" fill="none" stroke="url(#${ma}-metal)" stroke-width="2">
        <path d="M31 25 Q69 1 111 20 L130 28 M289 25 Q251 1 209 20 L190 28"/>
        <path d="M31 83 Q55 111 91 99 Q132 89 148 94 M289 83 Q265 111 229 99 Q188 89 172 94"/>
        <path d="M20 38 L5 57 L20 77 M300 38 L315 57 L300 77"/>
        <path d="M92 26 L105 17 L118 26 M202 26 L215 17 L228 26"/>
      </g>
      <path class="td-energy" d="M41 29 H279 L299 49 V66 L280 87 H40 L21 66 V49 Z" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="25 700"/>
      <g class="td-crown" fill="url(#${ma}-metal)" stroke="#fff3c4" stroke-width="1.2">
        <path d="M137 25 L131 7 L148 16 L160 1 L172 16 L189 7 L183 25 Z"/>
        <path d="M139 26 H181" stroke-width="4"/>
        <path d="M160 9 L165 17 L160 22 L155 17 Z" fill="url(#${ma}-gem)"/>
      </g>
    </svg>
    ${noi}
    <div class="td-quet"></div>
    <div class="td-hat">${Array.from({length:20},(_,i)=>`<i style="left:${4+i*4.8}%;top:${i%2?83:27}%;--rise:${i%3+1}cqw;animation-delay:${i*.17}s"></i>`).join("")}</div>`;
  const tdEl = document.createElement("div");
  tdEl.className = "vp-td";
  tdEl.innerHTML = khuonBang("td", '<div class="td-noi"><img class="td-tim" alt=""/><span class="td-nhan">TIM ĐỘI</span><span class="td-cap"><small>LV</small><b></b></span></div>');
  const taoBangPhu = (lop, icon, chu) => {
    const el = document.createElement("div");
    el.className = `vp-td vp-bang-phu ${lop}`;
    el.dataset.bac = "3";
    el.hidden = true;
    el.innerHTML = khuonBang(lop, `<div class="td-noi"><img class="td-tim" alt="" src="${icon}"/><span class="td-nhan">${chu}</span></div>`);
    return el;
  };
  const hvEl = taoBangPhu("dh-hv", "/vao-phong/danh-hieu/icon-ho-ve.png?v=20261019", "HỘ VỆ");
  const sfBangEl = taoBangPhu("dh-sf", "/vao-phong/danh-hieu/icon-super-fan.png?v=20261019", "SuperFan");
  const bangEls = [tdEl, hvEl, sfBangEl];
  const hangEl = document.createElement("div");
  hangEl.className = "vp-hang-td";
  // Thứ tự (chủ, 19-10-2026): HỘ VỆ · SuperFan · tim đội (cấp) sau cùng.
  hangEl.append(hvEl, sfBangEl, tdEl);
  khungEl.append(hangEl);
  const tatBang = () => bangEls.forEach((e) => e.classList.remove("hien", "ra"));
  const raBang = () => bangEls.forEach((e) => e.classList.contains("hien") && e.classList.add("ra"));

  function viTriTimDoi(item) {
    const sp = item?.sprites?.find(s => s.imageKey === "name_dynamic");
    // Tâm bảng trùng tâm vùng tên trong tư thế ổn định của khung.
    const f = sp?.frames?.[Math.floor((item.frames || 150) * .55)] || sp?.frames?.find(x => x?.alpha > 0);
    const w = item?.videoSize?.width || 750;
    if (!f?.transform || !f?.layout) return;
    const t = f.transform, l = f.layout;
    const x = (t.tx || 0) + (t.a ?? 1) * ((l.x || 0) + l.width / 2) + (t.c || 0) * (l.y || 0);
    const y = (t.ty || 0) + (t.b || 0) * (l.x || 0) + (t.d ?? 1) * (l.y || 0);
    // 12-10-2026 (chủ): bảng tim đội lệch sang phải và ĐÈ NHẸ lên mép trên băng
    // tên (đáy bảng thấp hơn đỉnh ô tên 0,4cqw thay vì cách 2,85cqw).
    // 19-10-2026 (chủ): hàng bảng (Hộ vệ · SuperFan · tim đội) căn giữa khung, GẮN
    // Ở MÉP DƯỚI dải tên — thân bảng bắt đầu ngay dưới ô lời chào, đè nhẹ mép dải.
    // (trước: trên ô tên, lệch phải 7cqw).
    void x, y;
    const spm = item?.sprites?.find(s => s.imageKey === "message_dynamic");
    const fm = spm?.frames?.[Math.floor((item.frames || 150) * .55)] || spm?.frames?.find(x => x?.alpha > 0);
    const tm = fm?.transform || t, lm = fm?.layout || l;
    const day = (tm.ty || 0) + (tm.b || 0) * (lm.x || 0) + (tm.d ?? 1) * ((lm.y || 0) + lm.height);
    hangEl.style.setProperty("--hang-y", `${day / w * 100 + DE_MEP_DUOI}cqw`);
  }

  // Thân hàng bảng bắt đầu dưới mép dưới ô lời chào bao nhiêu cqw (khung SVGA).
  const DE_MEP_DUOI = 0.2;
  let tdLuot = 0;
  // Bảng tim đội giữ nguyên cấp, vị trí và chuyển động. Hộ vệ / SuperFan nay
  // được diễn bằng SVGA riêng, không chiếm chỗ ở hai bên bảng tim đội.
  async function datHuyHieu(bang, item, viTri = viTriTimDoi) {
    const lan = ++tdLuot;
    tatBang();
    const td = bang?.timDoi && Number(bang.timDoi.cap) > 0 ? bang.timDoi : null;
    const hv = Boolean(bang?.hoVe), sf = Boolean(bang?.superFan);
    tdEl.hidden = !td;
    hvEl.hidden = !hv;
    sfBangEl.hidden = !sf;
    if (!td && !hv && !sf) return;
    viTri(item);
    if (td) {
      const cap = Math.floor(Number(td.cap)), bac = bacTimDoi(cap);
      tdEl.dataset.bac = String(bac);
      tdEl.querySelector(".td-cap b").textContent = String(cap);
      const timNet = TD + `tim-bac-${bac}.png`;
      const tim = (await thuAnh(timNet)) ? timNet : anhTimGoc(cap);
      if (lan !== tdLuot) return;
      tdEl.querySelector(".td-tim").src = tim;
    }
    void hangEl.offsetWidth;
    if (td) tdEl.classList.add("hien");
    if (hv) hvEl.classList.add("hien");
    if (sf) sfBangEl.classList.add("hien");
  }

  // Dòng dưới tên: lời chào; có điểm tim đội thật thì thêm "· 12.450 điểm".
  // Luật đặc biệt (Top 1–4, Hộ vệ, Super Fan — 18-10-2026): dòng dưới tên ghi
  // số xu đã thả trong kỳ. Lời chào mặc định thì thay hẳn bằng "Đã thả 12.450 xu
  // tuần 3" (ghép cả hai thì ô chữ khung thường bị cắt "…"); lời chào tự đặt
  // thì giữ và nối "· 12.450 xu tuần 3". Chưa thả gì thì không ghi số 0.
  const LOI_CHAO_GOC = "Vừa vào phòng";
  const chuXu = (xu) => (xu && Number(xu.so) > 0 ? `${new Intl.NumberFormat("vi-VN").format(xu.so)} xu${xu.ky ? " " + xu.ky : ""}` : "");
  const voiXu = (loiChao, xu) => {
    const x = chuXu(xu);
    if (!x) return loiChao;
    return !loiChao || loiChao === LOI_CHAO_GOC ? `Đã thả ${x}` : `${loiChao} · ${x}`;
  };
  const chuDuoiTen = (luot) =>
    luot.timDoi?.diem ? `${luot.loiChao} · ${new Intl.NumberFormat("vi-VN").format(luot.timDoi.diem)} điểm tim đội` : voiXu(luot.loiChao, luot.xu);

  const quaApp = (url) => (/^https?:\/\//i.test(url) ? `/anh-ngoai?u=${encodeURIComponent(url)}` : url);

  function taiAnh(url) {
    return new Promise((ok) => {
      if (!url) return ok(null);
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => ok(null);
      img.src = quaApp(url);
      setTimeout(() => ok(null), 4000);
    });
  }

  // Ảnh đại diện cắt tròn; không có ảnh thì chữ cái đầu trên nền tím.
  async function anhDaiDien(url, ten, w, h = w) {
    const k = 2;
    const c = document.createElement("canvas");
    c.width = Math.round(w * k);
    c.height = Math.round(h * k);
    const g = c.getContext("2d");
    const r = c.width / 2, ry = c.height / 2;
    g.beginPath();
    g.ellipse(r, ry, r, ry, 0, 0, Math.PI * 2);
    g.clip();
    const img = await taiAnh(url);
    if (img) {
      const scale = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight);
      const sw = c.width / scale, sh = c.height / scale;
      g.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    } else {
      const gr = g.createLinearGradient(0, 0, c.width, c.height);
      gr.addColorStop(0, "#8b5cf6");
      gr.addColorStop(1, "#ec4899");
      g.fillStyle = gr;
      g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = "#fff";
      g.font = `900 ${c.width * 0.5}px "Segoe UI", system-ui, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText((String(ten || "?").trim()[0] || "?").toUpperCase(), r, ry * 1.05);
    }
    try {
      return c.toDataURL("image/png");
    } catch {
      return null; // canvas bẩn (không nên xảy ra vì đã qua /anh-ngoai)
    }
  }

  // Thẻ lượt (15-10-2026): lượt bị cắt vì quá TRAN_LUOT_MS thì mọi bước còn
  // dở của nó dừng lại, không quay về tắt khung / video của lượt sau.
  let theHe = 0;

  async function choiKhung(luot, lan) {
    if (luot.khungTop) return choiKhungTop(luot, lan);
    if (!luot.khung || khoaKhung(luot.khung)) return;
    const con = () => lan === theHe;
    veKhungSvga();
    dungSuperFan();
    let luaChon = danhHieu.chonKhung(luot);
    let item;
    try {
      item = await napTepKhung(luaChon.url);
    } catch {
      // Khung mới tải lỗi: vẫn dùng khung gốc của luật, không bỏ mất lời chào.
      if (!luaChon.rong || !con()) return;
      try { item = await napKhung(luot.khung); luaChon = { ...luaChon, hoVe: false, rong: false, loops: 1 }; }
      catch { return; }
    }
    if (!con()) return;
    kichThuocKhung(item, luaChon.rong);
    khungEl.dataset.hoVe = String(luaChon.rong);
    khungEl.dataset.superFan = String(Boolean(luot.superFan));
    player.loops = luaChon.loops;
    player.clearsAfterStop = !luaChon.rong;
    const [aw, ah] = coO(item, "avatar_dynamic", [56, 56]);
    const [nw, nh] = coO(item, "name_dynamic", [300, 30]);
    const [mw, mh] = coO(item, "message_dynamic", [300, 28]);
    const avt = await anhDaiDien(luot.avatar, luot.nguoi, aw, ah);
    if (!con()) return;
    player.clearDynamicObjects();
    if (avt) player.setImage(avt, "avatar_dynamic");
    player.setImage(anhChu(luot.nguoi, nw, nh, { dam: 800, mau: "#ffffff", tiLe: 0.68, coChuan: coChuChuan(item, "name_dynamic") }), "name_dynamic");
    await datHuyHieu(luot, item);
    if (!con()) return;
    // Logo SuperFan dưới ảnh chỉ khi khung yêu cầu — từ 19-10-2026 SuperFan là bảng phụ.
    if (luaChon.superFanRoi) await datSuperFanRoi({ ...luot, hoVe: luaChon.rong }, item, con);
    if (!con()) return;
    player.setImage(anhChu(chuDuoiTen(luot), mw, mh, { dam: 600, mau: "#ffe9a8", tiLe: 0.6, coChuan: coChuChuan(item, "message_dynamic") }), "message_dynamic");
    player.setVideoItem(item);
    khungEl.classList.add("hien");
    if (XEM_DANH_HIEU) {
      player.loops = 0;
      player.clearsAfterStop = false;
      // Mẫu thường có đoạn bay vào/ra ngoài canvas; review lặp phần ổn định.
      if (luaChon.rong) player.startAnimation();
      else player.startAnimationWithRange({location: Math.floor(item.frames * .25), length: Math.floor(item.frames * .5)});
      return;
    }
    await new Promise((xong) => {
      let da = false;
      const het = () => {
        if (da) return;
        da = true;
        xong();
      };
      player.onFinished(het);
      player.startAnimation();
      // Dự phòng: onFinished không bắn (khung hỏng nửa chừng).
      setTimeout(het, ((item.frames || 300) / (item.FPS || 60)) * 1000 * luaChon.loops + 800);
    });
    // Biến mất êm (12-10-2026): bảng tim đội mờ + nhấc lên trước, khung tên mờ theo.
    if (!con()) return;
    if (bangEls.some((e) => e.classList.contains("hien"))) {
      raBang();
      await ngu(280);
      if (!con()) return;
    }
    khungEl.classList.remove("hien");
    await ngu(600);
    if (!con()) return;
    tatBang();
    player.stopAnimation(true);
    dungSuperFan();
  }

  // ---------- Khung Top 1–4: Tứ Linh (19-10-2026) ----------
  //
  // WebM alpha 480×220, 7 giây: trượt vào 0,3–0,6 s, đứng yên tới ~6,4 s rồi
  // rút ra. Dải tên in sẵn được che bằng dải cùng màu (đo trên khung hình thật,
  // hệ toạ độ 480×220) và viết tên + "Đã thả … xu" của người xem lên — chỉ trong
  // lúc khung đứng yên, để dải che không bay lệch khi khung đang trượt.
  // v: vòng ảnh đại diện (tâm, bán kính lòng) — ảnh người xem thay linh vật.
  const TOP_DAI = {
    1: { x: 135, y: 135, w: 220, h: 30, m: ["#04130d", "#041711", "#041a13"], v: [84, 142, 31] },
    2: { x: 130, y: 135, w: 205, h: 28, m: ["#260304", "#290304", "#2c0304"], v: [84, 142, 31] },
    3: { x: 126, y: 135, w: 209, h: 30, m: ["#1c0733", "#1f0838", "#220938"], v: [84, 143, 30] },
    4: { x: 135, y: 135, w: 193, h: 29, m: ["#02132f", "#021738", "#031b3f"], v: [83, 146, 29] },
  };
  const cqw = (px) => `${(px / 480) * 100}cqw`; // toạ độ 480×220 → đơn vị khung Top
  // Bộ Rồng Con Dễ thương (25-10-2026): video 960×440 cùng tỉ lệ, toạ độ vẫn tính trên 480×220.
  // Số đo do tools/tao-top-de-thuong.py ghi ra vi-tri.json; bảng dưới chỉ là dự phòng khi chưa nạp được.
  const TOP_DAI_RC = {
    1: { x: 183, y: 134, w: 194, h: 32, m: ["#560702", "#5f0802", "#690903"], v: [122.3, 133.2, 33.0] },
    2: { x: 169, y: 116, w: 160, h: 34, m: ["#0a1949", "#0b1c52", "#0c1e5a"], v: [116.2, 129.2, 33.5] },
    3: { x: 170, y: 128, w: 194, h: 37, m: ["#640738", "#6f073e", "#7a0844"], v: [108.3, 133.1, 36.9] },
    4: { x: 164, y: 126, w: 173, h: 38, m: ["#0c331f", "#0e3923", "#0f3f26"], v: [101.8, 135.7, 35.3] },
  };
  fetch("/vao-phong/top-de-thuong/vi-tri.json?v=20261025")
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => j && Object.entries(j).forEach(([k, v]) => v && v.v && (TOP_DAI_RC[k] = v)))
    .catch(() => {});
  let kieuTop = "tu-linh";
  const D = (n) => (kieuTop === "rong-con" ? TOP_DAI_RC : TOP_DAI)[n];
  const TOP_HIEN_TU = 0.62, TOP_HIEN_DEN = 6.3;
  const topEl = $("vp-top");
  const topVideo = topEl.querySelector("video");
  const topTen = topEl.querySelector(".vp-top-ten");
  const topAvt = topEl.querySelector(".vp-top-avt");
  let topVong = 0;
  // Bảng tim đội + logo SuperFan dùng chung một phần tử cho hai loại khung.
  function veKhungSvga() {
    if (hangEl.parentNode !== khungEl) khungEl.append(hangEl);
    if (sfEl.parentNode !== khungEl) khungEl.append(sfEl);
    sfEl.style.transform = "";
  }
  // Ảnh đại diện + tim đội + logo SuperFan trên khung Top `n` (khi khung đứng yên).
  async function trangTriTop(n, luot, con) {
    const d = D(n);
    const [cx, cy, r] = d.v;
    Object.assign(topAvt.style, { left: cqw(cx - r), top: cqw(cy - r), width: cqw(2 * r), height: cqw(2 * r) });
    topAvt.removeAttribute("src");
    const avt = await anhDaiDien(luot.avatar, luot.nguoi, 2 * r, 2 * r);
    if (!con()) return;
    if (avt) topAvt.src = avt;
    if (hangEl.parentNode !== topEl) topEl.append(hangEl);
    if (sfEl.parentNode !== topEl) topEl.append(sfEl);
    dungSuperFan(); // logo SuperFan dưới ảnh: thay bằng bảng phụ SuperFan (19-10-2026)
  }
  // Bảng tim đội trên khung Top: lệch phải như khung SVGA, đáy đè nhẹ mép trên dải tên.
  const viTriTimDoiTop = (n) => () => {
    const d = D(n);
    // Khung Top: hàng bảng gắn ở mép dưới dải tên (đáy dải ~y d.y + d.h), đè nhẹ viền.
    hangEl.style.setProperty("--hang-y", `${((d.y + d.h + 1) / 480) * 100}cqw`);
  };
  function datDaiTop(n, ten, dong2) {
    const d = D(n);
    Object.assign(topTen.style, { left: `${(d.x / 480) * 100}%`, top: `${(d.y / 220) * 100}%`, width: `${(d.w / 480) * 100}%`, height: `${(d.h / 220) * 100}%` });
    d.m.forEach((m, i) => topTen.style.setProperty(`--m${i + 1}`, m));
    const b = topTen.querySelector("b");
    b.textContent = String(ten || "Ai đó").slice(0, 60);
    topTen.querySelector("span").textContent = dong2 || "";
    // Tên dài: co chữ tới 62% rồi mới cắt "…".
    topTen.style.removeProperty("--co-ten");
    const rong = topTen.clientWidth - parseFloat(getComputedStyle(topTen).paddingLeft) - parseFloat(getComputedStyle(topTen).paddingRight);
    if (rong > 0 && b.scrollWidth > rong) topTen.style.setProperty("--co-ten", `${Math.max(0.62, rong / b.scrollWidth) * 2.72}cqw`);
  }
  function tatTop() {
    topVong++;
    topEl.classList.remove("hien", "dung");
    topTen.classList.remove("hien");
    if (hangEl.parentNode === topEl) tatBang();
    if (sfEl.parentNode === topEl) dungSuperFan();
    try {
      topVideo.pause();
    } catch {}
  }
  const napTop = (n) =>
    new Promise((ok) => {
      const src = kieuTop === "rong-con" ? `/vao-phong/top-de-thuong/top-${n}.webm?v=20261025` : `/vao-phong/tu-linh/top-${n}.webm?v=20261019`;
      if (topVideo.getAttribute("src") === src && topVideo.readyState >= 2) return ok(true);
      const xong = () => ok(true);
      topVideo.addEventListener("loadeddata", xong, { once: true });
      topVideo.addEventListener("error", () => ok(false), { once: true });
      topVideo.setAttribute("src", src);
      topVideo.load();
      setTimeout(() => ok(topVideo.readyState >= 2), 5000);
    });
  async function choiKhungTop(luot, lan) {
    const con = () => lan === theHe;
    kieuTop = luot.kieuTop === "rong-con" ? "rong-con" : "tu-linh";
    const n = Number(luot.khungTop);
    if (!D(n)) return;
    const vong = ++topVong;
    khungEl.classList.remove("hien");
    if (!(await napTop(n)) || !con()) return;
    apCauHinh();
    datDaiTop(n, luot.nguoi, voiXu(luot.loiChao, luot.xu));
    topTen.classList.remove("hien");
    topEl.classList.remove("dung");
    await trangTriTop(n, luot, () => con() && vong === topVong);
    if (!con()) return;
    try {
      topVideo.currentTime = 0;
    } catch {}
    await topVideo.play().catch(() => {});
    if (!con()) return;
    topEl.classList.add("hien");
    await new Promise((xong) => {
      const het = setTimeout(xong, ((topVideo.duration || 7) + 0.6) * 1000);
      let daDung = false, daRa = false;
      const buoc = () => {
        if (!con() || vong !== topVong) return (clearTimeout(het), xong());
        const t = topVideo.currentTime;
        const dung = t >= TOP_HIEN_TU && t <= TOP_HIEN_DEN;
        topTen.classList.toggle("hien", dung);
        topEl.classList.toggle("dung", dung);
        if (dung && !daDung) {
          daDung = true;
          datHuyHieu(luot, null, viTriTimDoiTop(Number(luot.khungTop)));
        }
        if (t > TOP_HIEN_DEN && daDung && !daRa) {
          daRa = true;
          raBang();
        }
        if (topVideo.ended) return (clearTimeout(het), xong());
        requestAnimationFrame(buoc);
      };
      requestAnimationFrame(buoc);
    });
    if (!con()) return;
    topTen.classList.remove("hien");
    topEl.classList.remove("hien");
    await ngu(320);
    if (con() && vong === topVong) topVideo.pause();
  }
  // Mẫu tĩnh trong khung xem trước của trang cài: ảnh đại diện mẫu (ảnh chủ),
  // tên + xu, bảng tim đội và logo SuperFan mẫu — đủ mọi thứ khung Top có thể có.
  async function mauTop(n, dong2, lanMau, luot = null, kieu = null) {
    kieuTop = (kieu || luot?.kieuTop) === "rong-con" ? "rong-con" : "tu-linh";
    const vong = ++topVong;
    if (!(await napTop(n)) || lanMau !== mauLuot || vong !== topVong) return;
    const con = () => lanMau === mauLuot && vong === topVong;
    apCauHinh();
    const mau = luot || { nguoi: "Tên người xem", avatar: "/vao-phong/avt-mau.png", hoVe: { anh: null }, superFan: { anh: null }, timDoi: cfg?.hienTimDoi !== false ? { cap: 25 } : null };
    datDaiTop(n, mau.nguoi, dong2);
    try {
      topVideo.pause();
      topVideo.currentTime = 3.2;
    } catch {}
    await trangTriTop(n, mau, con);
    if (!con()) return;
    topEl.classList.add("hien", "dung");
    topTen.classList.add("hien");
    await datHuyHieu(mau, null, viTriTimDoiTop(n));
    apCauHinh();
  }

  // ---------- Video ----------
  const ngu = (ms) => new Promise((r) => setTimeout(r, ms));

  // Clip dạng khung rất ngang (≥ 1,8 : 1, vd. 480×220) thì giữ đủ hình, rộng
  // bằng khung chuẩn; clip thường (dọc, 16:9) giữ cách phủ cũ. Từ 19-10-2026
  // Tứ Linh là KHUNG của Top 1–4 (choiKhungTop), không còn đi đường video.
  function canVideoTop() {
    video.classList.toggle("vp-video-top-ngang", video.videoWidth >= video.videoHeight * 1.8);
  }

  async function choiVideo(luot, lan) {
    const con = () => lan === theHe;
    const v = luot.video;
    vungVideo.style.setProperty("--y", `${v?.y ?? 100}%`);
    if (!v) return;
    await new Promise((ok) => {
      const xong = () => {
        video.removeEventListener("loadedmetadata", xong);
        ok();
      };
      video.addEventListener("loadedmetadata", xong);
      video.src = v.url;
      setTimeout(ok, 5000);
    });
    if (!con()) return;
    canVideoTop(luot.hangTop);
    // Âm lượng của luật (0–100 %) — xem apAmLuong().
    luotDangPhat = luot;
    biChanTieng = false;
    apAmLuong();
    const dai = Math.max(1, Number(v.dai) || 6);
    const tu = Math.max(0, Math.min(Number(v.tu) || 0, (video.duration || dai) - dai));
    try {
      video.currentTime = tu;
    } catch {}
    try {
      // play() có thể treo mãi (file hỏng nửa chừng) — quá 4s coi như lỗi.
      await Promise.race([video.play(), ngu(4000).then(() => Promise.reject(new Error("play treo")))]);
    } catch {
      // Khung xem trước: trình duyệt chặn phát có tiếng khi chưa ai bấm vào
      // khung — phát không tiếng để vẫn thấy hình.
      biChanTieng = true;
      apAmLuong();
      await video.play().catch(() => {});
    }
    if (!con()) return;
    vungVideo.classList.add("hien");
    await ngu(Math.max(0, dai * 1000 - 500));
    if (!con()) return;
    vungVideo.classList.remove("hien"); // fade ra 500ms (CSS)
    await ngu(500);
    if (!con()) return;
    video.pause();
    video.removeAttribute("src");
    video.load();
    luotDangPhat = null;
    biChanTieng = false;
  }

  // ---------- Chúc mừng lên cấp tim đội (24-10-2026) ----------
  // Băng rôn 6 bậc (thang-cap-tim-doi.js) thay cho khung tên; video của bậc (nếu
  // có) chạy song song ở vùng đáy qua choiVideo như lượt vào phòng.
  async function choiLenCap(luot, lan) {
    const tc = window.GumballZThangCapTimDoi;
    if (!tc || lan !== theHe) return;
    tatTop();
    khungEl.classList.remove("hien");
    await tc.dien({
      ten: luot.nguoi,
      avatar: luot.avatar ? quaApp(luot.avatar) : null,
      chuPhong: luot.chuPhong ? quaApp(luot.chuPhong) : null,
      tenDoi: luot.tenDoi,
      capCu: luot.capCu,
      capMoi: luot.capMoi,
      diemTimDoi: luot.diemTimDoi,
      // Thả tim đội đầu tiên (Lv.0 ➔ Lv.1): màn kết hợp 2 avatar người gửi + chủ phòng.
      giaNhap: Boolean(luot.giaNhap),
      avatarChuPhong: luot.avatarChuPhong ? quaApp(luot.avatarChuPhong) : null,
      tenChuPhong: luot.tenChuPhong || "",
      // Khung xem trước im khi OBS / LIVE Studio đang mở trang này (chống vọng).
      amThanh: luot.amThanh !== false && !(XEM_TRUOC && coNguonNgoai),
    });
  }

  // ---------- Hàng đợi ----------
  //
  // 15-10-2026: hàng đợi có THỨ TỰ ƯU TIÊN (luot.uuTien, server tính: Dành
  // riêng › Tim đội › Cấp TikTok › Tất cả, cùng loại thì cấp cao trước) và HẠN
  // CHỜ. Trước đây xếp theo giờ đến, tối đa 20, đầy thì bỏ lượt cũ nhất: phòng
  // đông bật luật "Tất cả" là hàng luôn đầy, người tim đội cấp cao tới sau phải
  // chờ cả phút — hay bị đẩy khỏi hàng — nên chủ thấy "hay không chạy".
  const TOI_DA_HANG = 20;
  const TOI_DA_THUONG = 4; // lượt luật "Tất cả" được chờ cùng lúc
  const LA_THUONG = (l) => (Number(l.uuTien) || 0) < 2000;
  // Chờ quá lâu thì người ta đã đi / đã chat cả chục câu — chào lúc đó vô nghĩa.
  // Lượt lên cấp tim đội (24-10-2026) được chờ lâu hơn: chúc mừng trễ một
  // phút vẫn còn ý nghĩa, chào người vào phòng thì không.
  const HAN_CHO_MS = (l) => (l.loai === "len-cap" ? 180_000 : LA_THUONG(l) ? 20_000 : 90_000);
  // Một lượt không bao giờ được giữ hàng quá chừng này (file khung hay video
  // treo không báo lỗi = trước đây kẹt cả hàng tới khi nạp lại trang).
  const TRAN_LUOT_MS = 25_000;

  function xepHang(luot) {
    luot._den = Date.now();
    const u = Number(luot.uuTien) || 0;
    let i = hang.findIndex((x) => (Number(x.uuTien) || 0) < u);
    if (i < 0) i = hang.length;
    hang.splice(i, 0, luot);
    // Quá tải: bỏ lượt THẤP NHẤT (cuối nhóm lượt thường). Trước 27-11-2026 dùng findIndex = lượt thường ĐẦU
    // hàng, tức người cấp cao nhất — người cấp cao vừa vào bị xoá ngay, chỉ người cấp thấp được chào.
    while (hang.filter(LA_THUONG).length > TOI_DA_THUONG) {
      let j = hang.length - 1;
      while (j >= 0 && !LA_THUONG(hang[j])) j--;
      hang.splice(j, 1);
    }
    while (hang.length > TOI_DA_HANG) hang.pop();
  }

  function donLuot() {
    window.GumballZThangCapTimDoi?.dung();
    dungSuperFan();
    tatTop();
    khungEl.classList.remove("hien");
    tatBang();
    vungVideo.classList.remove("hien");
    try {
      player.stopAnimation(true);
    } catch {}
    try {
      video.pause();
      video.removeAttribute("src");
      video.load();
    } catch {}
    luotDangPhat = null;
    biChanTieng = false;
  }

  // Lượt THỬ (24-10-2026, chủ): bấm thử cái khác là phát NGAY — cắt lượt đang
  // diễn thay vì chờ nó hết như lượt thật. chay() đặt hàm này cho lượt đang diễn.
  let catNgay = null;
  function nhanLuotThu(luot) {
    for (let i = hang.length - 1; i >= 0; i--) if (hang[i].thu) hang.splice(i, 1);
    luot._den = Date.now();
    hang.unshift(luot);
    if (dang && catNgay) {
      theHe++;
      donLuot();
      catNgay();
    }
  }

  async function chay() {
    if (dang) return;
    dang = true;
    boMau();
    // Khung xem trước: khung kéo chỉnh bám theo hiệu ứng đang diễn (nó co giãn,
    // bay vào) — đo lại liên tục cho tới khi hàng đợi hết.
    const nhip = CHE_DO_CHINH ? setInterval(apCauHinh, 200) : 0;
    while (hang.length) {
      const luot = hang.shift();
      if (Date.now() - luot._den > HAN_CHO_MS(luot)) continue;
      let xong = false;
      let biCat = false;
      const lan = ++theHe;
      luotDangDien = luot;
      // Lên cấp Tim đội (04-11-2026, chủ): báo máy chủ để lớp phủ Chùa Công Đức giữ hiệu ứng, không diễn chồng lên.
      // Chỉ trang thật trong OBS báo — khung xem trước trong app (iframe) thì không.
      const baoTimDoi = luot.loai === "len-cap" && !XEM_TRUOC;
      if (baoTimDoi) sk.emit("tim-doi-dien", { dang: true });
      await Promise.race([
        new Promise((r) => (catNgay = () => r((biCat = true)))),
        Promise.all([(luot.loai === "len-cap" ? choiLenCap(luot, lan) : choiKhung(luot, lan)).catch(() => {}), choiVideo(luot, lan).catch(() => {})]).then(() => (xong = true)),
        ngu(TRAN_LUOT_MS),
      ]);
      catNgay = null;
      if (baoTimDoi) sk.emit("tim-doi-dien", { dang: false });
      if (!xong) {
        theHe++;
        donLuot();
      }
      if (!biCat) await ngu(250);
    }
    luotDangDien = null;
    clearInterval(nhip);
    dang = false;
    veMau();
  }

  // ---------- Mẫu tĩnh + kéo thả (khung xem trước, mục Vào phòng) ----------
  //
  // Đang mở mục Vào phòng mà không có lượt nào diễn: bày khung tên (dừng ở
  // một khung hình đẹp) và khung hình video của luật đang sửa, để căn chỗ bằng
  // mắt. Kéo khung tên để dời, kéo chấm góc để đổi cỡ, kéo mép trên vùng video
  // để đổi chiều cao — thả chuột là báo trang cài lưu (tin "gumballz-vp-sua").
  let mauLuot = 0;
  function boMau() {
    mauLuot++;
    dungSuperFan();
    // 19-10-2026: tắt mẫu khung Top kể cả khi một lượt sắp diễn — trước đây mẫu
    // Top 1 đứng yên chồng lên lượt chạy thử (chủ báo "bị trùng nhau").
    tatTop();
    // Chỉ chay() gọi, ngay trước lượt đầu: chưa có gì thật trên màn — tắt luôn
    // khung + video MẪU. Trước 24-10-2026 điều kiện `!dang` (mà chay() đã đặt
    // dang = true) làm video mẫu đứng lì suốt lượt không có video.
    khungEl.classList.remove("hien");
    vungVideo.classList.remove("hien");
    // Băng rôn MẪU (bậc lên cấp đang mở sửa) cũng cất — lượt thật sắp diễn.
    window.GumballZThangCapTimDoi?.boMau();
    tcMauLuat = false;
    if (CHE_DO_CHINH) document.getElementById("vp-gioi-tc").hidden = true;
  }
  async function veMau() {
    const lan = ++mauLuot;
    if (!CHE_DO_CHINH || !hienGioi || dang || !cfg) {
      if (!dang) {
        window.GumballZThangCapTimDoi?.boMau();
        tcMauLuat = false;
        khungEl.classList.remove("hien");
        vungVideo.classList.remove("hien");
      }
      return;
    }
    if (suaTc) {
      // Đang chỉnh băng rôn: chỉ bày băng rôn mẫu, cất khung tên / video mẫu.
      tatTop();
      khungEl.classList.remove("hien");
      vungVideo.classList.remove("hien");
      await window.GumballZThangCapTimDoi?.mau({ ten: "Tên người xem", capCu: 19, capMoi: 20, ...(mauTc || {}), amThanh: false });
      if (lan !== mauLuot) return;
      // Ảnh / chữ nở ra sau khi nạp — đo lại khung chỉnh vài lần.
      for (const ms of [0, 120, 500, 1200]) setTimeout(() => lan === mauLuot && apCauHinh(), ms);
      return;
    }
    window.GumballZThangCapTimDoi?.boMau();
    tcMauLuat = false;
    if (mauTheo === "luot" && luotGanNhat) return veLuotTinh(luotGanNhat, lan);
    const ds = cfg.quyTac || [];
    const laThuong = (x) => !/^(top-\d|ho-ve|super-fan|len-cap)$/.test(x.loai);
    const q = ds.find((x) => x.id === luatMau) || ds.find((x) => x.bat && laThuong(x)) || ds.find((x) => x.bat) || ds[0];
    if (!q) return;
    const topMau = /^top-[1-4]$/.test(q.loai) && q.hien !== "video" ? Number(q.loai.slice(4)) : 0;
    if (q.loai === "len-cap") {
      // Bậc lên cấp tim đội đang mở sửa (24-10-2026): bày băng rôn tĩnh của ĐÚNG
      // bậc đó + khung kéo chỉnh chỗ / cỡ, và video của bậc (nếu có) bên dưới.
      tatTop();
      khungEl.classList.remove("hien");
      const b = Number(q.tu) || 0;
      // Ô Gia nhập (bậc 0): 0 ➔ 1; bậc khác: ngay trước mốc đột phá vào bậc.
      const capCu = b === 0 ? 0 : b === 1 ? 4 : (b - 1) * 10 - 1;
      const bacCua = (moi) => (Number(moi) === 1 ? 0 : Math.min(6, Math.floor(moi / 10) + 1));
      await window.GumballZThangCapTimDoi?.mau({ ten: "Tên người xem", ...(mauTc || {}), capCu: mauTc && bacCua(mauTc.capMoi) === b ? mauTc.capCu : capCu, capMoi: mauTc && bacCua(mauTc.capMoi) === b ? mauTc.capMoi : capCu + 1, giaNhap: b === 0, amThanh: false });
      if (lan !== mauLuot || dang) return;
      tcMauLuat = true;
      for (const ms of [0, 120, 500, 1200]) setTimeout(() => lan === mauLuot && apCauHinh(), ms);
    } else if (topMau) {
      // Mẫu khung Top: Tứ Linh dừng ở khung hình đẹp, tên + xu mẫu.
      khungEl.classList.remove("hien");
      await mauTop(topMau, voiXu(q.loiChao || LOI_CHAO_GOC, { so: 12450, ky: cfg.kyTop === "thang" ? "tháng này" : "tuần này" }), lan, null, q.kieuTop);
    } else if (q.hien !== "video" && q.khung && !khoaKhung(q.khung)) {
      tatTop();
      veKhungSvga();
      try {
        // Bảng phụ Hộ vệ / Super Fan theo công tắc (20-10-2026): mẫu hiện bảng
        // phụ của mục nào đang bật, để chủ thấy ngay bật / tắt ra sao.
        const mauHoVe = cfg.hienHoVe !== false;
        const mauSf = cfg.hienSuperFan !== false;
        const luaChon = mauSf || mauHoVe ? danhHieu.chonKhung({ khung: q.khung, hoVe: mauHoVe ? {} : null, superFan: mauSf ? {} : null }) : null;
        const item = luaChon ? await napTepKhung(luaChon.url) : await napKhung(q.khung);
        if (lan !== mauLuot) return;
        const [aw, ah] = coO(item, "avatar_dynamic", [56, 56]);
        const [nw, nh] = coO(item, "name_dynamic", [300, 30]);
        const [mw, mh] = coO(item, "message_dynamic", [300, 28]);
        const avt = await anhDaiDien("/vao-phong/avt-mau.png", "H", aw, ah);
        if (lan !== mauLuot) return;
        kichThuocKhung(item, Boolean(luaChon?.rong));
        dungSuperFan();
        player.loops = 1;
        player.clearsAfterStop = true;
        khungEl.dataset.hoVe = String(Boolean(luaChon?.rong));
        khungEl.dataset.superFan = String(mauSf);
        player.clearDynamicObjects();
        if (avt) player.setImage(avt, "avatar_dynamic");
        // Mẫu tĩnh giữ khung đang chọn; nút Chạy thử giả lập từng danh hiệu.
        const tdMau = {
          timDoi: cfg.hienTimDoi !== false ? { cap: q.loai === "tim-doi" && q.tu ? q.tu : 25, anh: null } : null,
          hoVe: mauHoVe ? { anh: null } : null,
          superFan: mauSf ? { anh: null } : null,
        };
        player.setImage(anhChu("Tên người xem", nw, nh, { dam: 800, mau: "#ffffff", tiLe: 0.68, coChuan: coChuChuan(item, "name_dynamic") }), "name_dynamic");
        await datHuyHieu(tdMau, item);
        if (lan !== mauLuot) return;
        // Mẫu của luật đặc biệt có cả dòng xu, để căn chữ cho vừa.
        const xuMau = /^(top-\d|ho-ve|super-fan)$/.test(q.loai) ? { so: 12450, ky: cfg.kyTop === "thang" ? "tháng này" : "tuần này" } : null;
        player.setImage(anhChu(voiXu(q.loiChao || LOI_CHAO_GOC, xuMau), mw, mh, { dam: 600, mau: "#ffe9a8", tiLe: 0.6, coChuan: coChuChuan(item, "message_dynamic") }), "message_dynamic");
        player.setVideoItem(item);
        const khungDung = Math.floor((item.frames || 150) * 0.72);
        player.stepToFrame(khungDung, false);
        khungEl.classList.add("hien");
        // Ảnh đại diện / chữ là dataURL, trình duyệt giải mã bất đồng bộ: mẫu
        // DỪNG nên không có khung hình sau vẽ lại như khi chạy thật — vẽ lại khung
        // đang dừng sau khi ảnh đã sẵn (trước đây mẫu hay trống avatar / tên).
        for (const ms of [120, 450]) setTimeout(() => lan === mauLuot && !dang && player.stepToFrame(khungDung, false), ms);
        // Logo SuperFan mẫu (khung thường): đặt theo avatar ở đúng khung hình đang dừng.
        if (false) { // logo SuperFan dưới ảnh: đã thay bằng bảng phụ (19-10-2026)
          try {
            const badge = await napTepKhung(danhHieu.superFanUrl);
            if (lan !== mauLuot) return;
            const neo = danhHieu.neoSuperFan(item, khungDung);
            if (neo) {
              Object.assign(sfEl.style, { left: `${neo.left}cqw`, top: `${neo.top}cqw`, width: `${neo.size}cqw`, height: `${neo.size}cqw`, transform: `matrix(${neo.matrix.join(",")})`, opacity: String(neo.alpha) });
              sfPlayer.setVideoItem(badge);
              sfEl.hidden = false;
              sfPlayer.startAnimation();
            }
          } catch {}
        }
        apCauHinh();
      } catch {}
    } else khungEl.classList.remove("hien");
    const vd = q.hien !== "khung" && khoVideo.find((v) => v.id === q.videoId);
    if (vd) {
      const src = `/uploads/${vd.filename}`;
      if (!video.src.endsWith(src)) {
        video.src = src;
        await new Promise((ok) => {
          video.addEventListener("loadedmetadata", ok, { once: true });
          setTimeout(ok, 4000);
        });
      }
      if (lan !== mauLuot) return;
      canVideoTop(/^top-[1-4]$/.test(q.loai) ? Number(q.loai.slice(4)) : 0);
      vungVideo.style.setProperty("--y", `${q.videoY ?? 100}%`);
      try {
        video.pause();
        video.currentTime = Number(q.videoTu) || 0;
      } catch {}
      vungVideo.classList.add("hien");
    } else vungVideo.classList.remove("hien");
  }

  // Vẽ tĩnh một lượt đã diễn (lượt chạy thử gần nhất) — cùng cách vẽ của lượt
  // thật, dừng ở khung hình ổn định; video dừng ở điểm bắt đầu đoạn phát.
  async function veLuotTinh(luot, lan) {
    if (luot.khungTop) {
      khungEl.classList.remove("hien");
      await mauTop(Number(luot.khungTop), voiXu(luot.loiChao, luot.xu), lan, luot);
    } else if (luot.khung && !khoaKhung(luot.khung)) {
      tatTop();
      veKhungSvga();
      try {
        const item = await napTepKhung(danhHieu.chonKhung(luot).url);
        if (lan !== mauLuot) return;
        const [aw, ah] = coO(item, "avatar_dynamic", [56, 56]);
        const [nw, nh] = coO(item, "name_dynamic", [300, 30]);
        const [mw, mh] = coO(item, "message_dynamic", [300, 28]);
        const avt = await anhDaiDien(luot.avatar, luot.nguoi, aw, ah);
        if (lan !== mauLuot) return;
        kichThuocKhung(item, false);
        dungSuperFan();
        player.loops = 1;
        player.clearsAfterStop = true;
        khungEl.dataset.hoVe = "false";
        khungEl.dataset.superFan = String(Boolean(luot.superFan));
        player.clearDynamicObjects();
        if (avt) player.setImage(avt, "avatar_dynamic");
        player.setImage(anhChu(luot.nguoi, nw, nh, { dam: 800, mau: "#ffffff", tiLe: 0.68, coChuan: coChuChuan(item, "name_dynamic") }), "name_dynamic");
        await datHuyHieu(luot, item);
        if (lan !== mauLuot) return;
        player.setImage(anhChu(chuDuoiTen(luot), mw, mh, { dam: 600, mau: "#ffe9a8", tiLe: 0.6, coChuan: coChuChuan(item, "message_dynamic") }), "message_dynamic");
        player.setVideoItem(item);
        const khungDung = Math.floor((item.frames || 150) * 0.72);
        player.stepToFrame(khungDung, false);
        khungEl.classList.add("hien");
        for (const ms of [120, 450]) setTimeout(() => lan === mauLuot && !dang && player.stepToFrame(khungDung, false), ms);
        apCauHinh();
      } catch {}
    } else {
      tatTop();
      khungEl.classList.remove("hien");
    }
    const v = luot.video;
    if (v?.url) {
      if (!video.src.endsWith(v.url)) {
        video.src = v.url;
        await new Promise((ok) => {
          video.addEventListener("loadedmetadata", ok, { once: true });
          setTimeout(ok, 4000);
        });
      }
      if (lan !== mauLuot) return;
      canVideoTop();
      vungVideo.style.setProperty("--y", `${v.y ?? 100}%`);
      try {
        video.pause();
        video.currentTime = Number(v.tu) || 0;
      } catch {}
      vungVideo.classList.add("hien");
    } else vungVideo.classList.remove("hien");
  }

  if (CHE_DO_CHINH) {
    const gk = $("vp-gioi-khung");
    const gv = $("vp-gioi-video");
    const tayMep = Object.assign(document.createElement("i"), { className: "vp-tay vp-tay-mep", title: "Kéo để đổi chiều cao vùng video" });
    gv.append(tayMep);
    const bao = (thay) => window.parent !== window && window.parent.postMessage({ loai: "gumballz-vp-sua", thay }, location.origin);
    const keo = (el, batDau, diChuyen) => {
      el.addEventListener("pointerdown", (e) => {
        if (!cfg || e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        el.setPointerCapture(e.pointerId);
        const goc = batDau(e);
        const move = (ev) => {
          diChuyen(goc, ev);
          apCauHinh();
        };
        const up = () => {
          el.removeEventListener("pointermove", move);
          el.removeEventListener("pointerup", up);
          el.removeEventListener("pointercancel", up);
          bao(goc.luu());
        };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", up);
        el.addEventListener("pointercancel", up);
      });
    };
    const kep = (v, a, b) => Math.min(b, Math.max(a, v));
    // Cỡ lớn nhất còn thấy khác (22-10-2026): bề ngang khung = min(cạnh chuẩn ×
    // 0.95 × cỡ, 79vw) — xem .vp-khung trong vao-phong.css. Khung dọc 9:16 đụng
    // trần ở cỡ ~0.83; kéo quá đó thì hình không đổi, khách tưởng hỏng.
    const coToiDa = () => Math.min(2, (0.79 * innerWidth) / (Math.min(innerWidth, innerHeight * 0.5625) * 0.95));
    // Dời khung tên (hít vào giữa khi gần tâm).
    keo(
      gk,
      (e) => ({ x: e.clientX, y: e.clientY, kx: cfg.khungX ?? 50, kc: cfg.khungCach, luu: () => ({ khungX: Math.round(cfg.khungX), khungCach: Math.round(cfg.khungCach) }) }),
      (g, e) => {
        let x = g.kx + ((e.clientX - g.x) / innerWidth) * 100;
        if (Math.abs(x - 50) < 1.5) x = 50;
        cfg.khungX = kep(x, 0, 100);
        cfg.khungCach = kep(g.kc - ((e.clientY - g.y) / innerHeight) * 100, 0, 90);
      }
    );
    // Tám tay nắm đổi cỡ (24-10-2026, chủ: "như khung cũ" — lớp phủ chính,
    // public/likeboard/lop-phu.js): bốn góc + bốn cạnh. [hx, hy] là hướng so với
    // tâm (-1 trái/trên, 0 giữa, 1 phải/dưới). Kéo tay nào thì phía ĐỐI DIỆN
    // đứng yên; khung luôn phóng đều (giữ tỉ lệ). Khung đứng theo tâm ngang (x %)
    // và mép dưới (cách đáy %), nên từ hình chữ nhật mới suy ra x / cách / cỡ.
    //   vien  — viền chọn (bám đúng khung đang hiện);
    //   doc() — { x, cach, co } hiện tại;  ghi(v) — đặt vào cfg;  luu() — gói lưu;
    //   lechCach — phần trăm mép dưới của khung nằm dưới mốc cách (băng rôn 3);
    //   coMax() — trần cỡ còn thấy khác.
    const HUONG_CO = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
    function tamTayNam(vien, { doc, ghi, luu, lechCach = 0, coMax = () => 2 }) {
      for (const [hx, hy] of HUONG_CO) {
        const t = Object.assign(document.createElement("i"), { className: `vp-tay vp-tay-8 ${hx && hy ? "goc" : "canh"}`, title: "Kéo để đổi kích thước" });
        t.dataset.hx = hx;
        t.dataset.hy = hy;
        t.style.left = `${(hx + 1) * 50}%`;
        t.style.top = `${(hy + 1) * 50}%`;
        t.style.cursor = !hx ? "ns-resize" : !hy ? "ew-resize" : hx === hy ? "nwse-resize" : "nesw-resize";
        vien.append(t);
        keo(
          t,
          () => {
            const r = vien.getBoundingClientRect();
            // Bắt đầu từ cỡ ĐANG THẤY: cỡ lưu cũ có thể vượt trần.
            const co0 = Math.min(Number(doc().co) || 1, coMax());
            const ax = hx > 0 ? r.left : hx < 0 ? r.right : r.left + r.width / 2;
            const ay = hy > 0 ? r.top : hy < 0 ? r.bottom : r.top + r.height / 2;
            return { r, co0, ax, ay, luu };
          },
          (g, e) => {
            const { r, co0, ax, ay } = g;
            if (!r.width || !r.height) return;
            // Tỉ lệ = khoảng từ điểm đứng yên tới con trỏ / tới tay nắm lúc đầu
            // (góc: chiếu lên đường chéo; cạnh: theo trục của cạnh).
            const vx = hx * r.width;
            const vy = hy * r.height;
            const ti = ((e.clientX - ax) * vx + (e.clientY - ay) * vy) / (vx * vx + vy * vy || 1);
            const co = kep(co0 * ti, 0.4, coMax());
            const k = co / co0;
            const w = r.width * k;
            const h = r.height * k;
            const left = hx > 0 ? ax : hx < 0 ? ax - w : ax - w / 2;
            const top = hy > 0 ? ay : hy < 0 ? ay - h : ay - h / 2;
            ghi({
              co: Math.round(co * 100) / 100,
              x: kep(((left + w / 2) / innerWidth) * 100, 0, 100),
              cach: kep(((innerHeight - (top + h)) / innerHeight) * 100 + lechCach, 0, 90),
            });
          }
        );
      }
    }
    tamTayNam(gk, {
      // Khung tên: đo ở khung ĐANG hiện (Top Tứ Linh hay khung SVGA) — viền gk bám nó.
      doc: () => ({ co: cfg.khungCo }),
      ghi: (v) => {
        cfg.khungCo = v.co;
        cfg.khungX = v.x;
        cfg.khungCach = v.cach;
      },
      luu: () => ({ khungCo: Math.round(cfg.khungCo * 100) / 100, khungX: Math.round(cfg.khungX), khungCach: Math.round(cfg.khungCach) }),
      coMax: coToiDa,
    });
    // Chiều cao vùng video: kéo mép trên.
    keo(
      tayMep,
      () => ({ luu: () => ({ vungVideo: Math.round(cfg.vungVideo) }) }),
      (_g, e) => {
        cfg.vungVideo = kep(((innerHeight - e.clientY) / innerHeight) * 100, 15, 100);
      }
    );
    // Băng rôn Lên cấp tim đội (24-10-2026): dời + đổi cỡ riêng, lưu vào
    // config.thangCap {x, cach, co}. Chưa từng chỉnh (null) thì bắt đầu từ chỗ
    // của khung tên — đúng chỗ băng rôn đang đứng.
    const gt = $("vp-gioi-tc");
    const tc = () => (cfg.thangCap = { ...(cfg.thangCap || {}) });
    const luuTc = () => ({ thangCap: { x: Math.round(cfg.thangCap.x ?? cfg.khungX ?? 50), cach: Math.round(cfg.thangCap.cach ?? cfg.khungCach), co: Math.round((cfg.thangCap.co ?? cfg.khungCo) * 100) / 100 } });
    keo(
      gt,
      (e) => ({ x: e.clientX, y: e.clientY, kx: cfg.thangCap?.x ?? cfg.khungX ?? 50, kc: cfg.thangCap?.cach ?? cfg.khungCach, luu: luuTc }),
      (g, e) => {
        let x = g.kx + ((e.clientX - g.x) / innerWidth) * 100;
        if (Math.abs(x - 50) < 1.5) x = 50;
        tc().x = kep(x, 0, 100);
        cfg.thangCap.cach = kep(g.kc - ((e.clientY - g.y) / innerHeight) * 100, 0, 90);
      }
    );
    tamTayNam(gt, {
      doc: () => ({ co: cfg.thangCap?.co ?? cfg.khungCo }),
      ghi: (v) => Object.assign(tc(), v),
      luu: luuTc,
      // .tc-cum-chinh: bottom = cách − 3% (thang-cap-tim-doi.css).
      lechCach: 3,
    });
  }

  sk.on("vao-phong-luot", (luot) => {
    if (!luot) return;
    if (CHE_DO_CHINH && luot.loai !== "len-cap") nhoLuot(luot);
    if (luot.thu) nhanLuotThu(luot);
    else xepHang(luot);
    chay();
  });

  sk.on("vao-phong", (s) => {
    cfg = s?.config || null;
    quyenKhung = s?.quyenKhung || null;
    khoVideo = s?.khoVideo || [];
    apCauHinh();
    if (CHE_DO_CHINH && hienGioi && !dang) veMau();
  });
  addEventListener("resize", apCauHinh);
  if (XEM_DANH_HIEU) {
    cfg = { vungVideo: 35, vienMo: 30, cheDoVideo: "phu", khungCach: 50, khungX: 50, khungCo: 1, quyTac: [] };
    addEventListener("message", async e => {
      if (e.origin !== location.origin || e.source !== window.parent || e.data?.loai !== "gumballz-vp-review") return;
      if (e.data.action === "pause") {
        player.pauseAnimation(); sfPlayer.pauseAnimation();
        document.documentElement.classList.add("vp-review-paused"); return;
      }
      if (!["play", "stop"].includes(e.data.action)) return;
      const lan = ++theHe;
      donLuot();
      document.documentElement.classList.toggle("vp-review-paused", e.data.action === "stop");
      if (e.data.action === "stop") { dang = false; return; }
      dang = true;
      try { await choiKhung(danhHieu.luotXemTruoc(e.data), lan); }
      catch { /* Báo lỗi riêng về khung review, không ảnh hưởng lớp phủ thật. */ }
      if (lan === theHe) window.parent.postMessage({ loai: "gumballz-vp-review-result", ok: khungEl.classList.contains("hien") }, location.origin);
    });
    window.parent.postMessage({ loai: "gumballz-vp-review-ready" }, location.origin);
  }
})();
