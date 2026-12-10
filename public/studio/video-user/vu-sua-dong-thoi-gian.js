// Trình sửa video User — DÒNG THỜI GIAN (ô dưới, việc A12, docs/thiet-ke-video-user.md mục 5.5).
//
// Chép hành vi timeline PC của WEB src/components/studio/TrinhSua.tsx, viết lại bằng JS thuần:
//   · thước giây (bấm / kéo để tua), đầu đọc chạy theo máy xem, vạch mốc phần kết;
//   · 6 rãnh: Video (các đoạn, dải phim) · Chuyển (điểm nối + chuyển vào kết) · Hiệu ứng (xếp hàng khi chồng giờ)
//     · Lớp phủ (push, ẩn khi mẫu không có) · Âm thanh (nhạc + vạch beat + SFX) · Kết;
//   · phóng to bằng Ctrl/⌘ + lăn chuột (chụm hai ngón trên bàn di), thanh trượt, nút "Vừa khung": 24–180 px/giây;
//   · kéo: cắt hai đầu đoạn, đổi chỗ đoạn, kéo mép trái chuyển cảnh / chuyển vào kết, dời + dãn hiệu ứng và
//     lớp phủ, kéo mép phải phần kết. Trong lúc kéo gọi FX.vuSua.doi(fn, { tam: true }), thả ra gọi chotTam()
//     (một bước lịch sử; sai luật thì lõi tự trả về bản trước khi kéo và báo lỗi);
//   · thanh công cụ: Tách / Nhân bản / Xoá thứ đang chọn, đồng hồ, phóng to.
//
// Mọi phép tính thời gian dùng hàm của bundle StudioVe (cùng nguồn với web và bộ xuất): mocCacDoan, mocKet,
// tongThoiLuong, giayChuyen, giayChuyenKet, giayToiDa, giayToiDaKet, daiCamera, cuongCamera, xepHang, mocAmHieuUng.
// Kéo dùng sự kiện con trỏ gắn ở window (không bắt con trỏ vào phần tử): vẽ lại cả rãnh giữa lúc kéo vẫn an toàn.
//
// Gắn vào lưới: FX.vuSua.dangKyPhan("dong-thoi-gian", { mo, dong }) — lõi gọi mo(#vu-sua-dong-thoi-gian, FX.vuSua)
// mỗi lần dựng màn (kể cả sau napLai) và dong() khi rời màn.
// FX.vuSuaDongThoiGian = { mo, dong, ve, phong(px), vuaKhung, pxGiay, nhanBanChon, moThuVien(tab), moTaoThem(kieu),
//   anhDaiPhim(url) } — bảng thuộc tính dùng nhanBanChon / moThuVien / moTaoThem.
// CSS: khối /* A12 */ cuối vu-sua.css (tiền tố vu-tl-).
(() => {
  const FX = window.FX;
  if (!FX) return;
  const thoat = FX.thoat;

  const PX_MIN = 24;
  const PX_MAX = 180;
  const CAO = { thuoc: 22, video: 50, chuyen: 22, lan: 20, am: 26, ket: 26 };
  const NGUONG_KEO = 4; // px — dưới mức này là bấm, không phải kéo
  const MAU_NHOM = { camera: "#ff8fa8", "anh-sang": "#ffd166", "mau-phim": "#8ecbff" };

  const SV = () => window.StudioVe;
  const kep = (v, a, b) => Math.max(a, Math.min(b, v));
  const tron2 = (n) => Math.round(n * 100) / 100;
  const s1 = (n) => (Math.round((Number(n) || 0) * 10) / 10).toFixed(1).replace(".", ",");
  const s2 = (n) => (Math.round((Number(n) || 0) * 100) / 100).toFixed(2).replace(".", ",");
  const hai = (n) => String(n).padStart(2, "0");
  const dongHo = (n) => {
    const g = Math.max(0, Math.floor(Number(n) || 0));
    return `${hai(Math.floor(g / 60))}:${hai(g % 60)}`;
  };
  const dongHoKhung = (n) => (typeof SV()?.dongHoKhung === "function" ? SV().dongHoKhung(Math.max(0, n)) : dongHo(n));

  // ======================================================================
  // Mở thư viện (cột trái, việc A11) — không phụ thuộc cứng: thử API, rồi tìm nút tab theo mã / chữ.
  // ======================================================================
  const TU_TAB = {
    canh: ["canh", "Cảnh"],
    chuyen: ["chuyen", "Chuyển"],
    "hieu-ung": ["hieu-ung", "Hiệu ứng"],
    phu: ["phu", "Lớp phủ"],
    chu: ["chu", "Chữ"],
    am: ["am", "Âm thanh"],
    ket: ["ket", "Kết"],
    ai: ["ai", "AI"],
  };
  function moThuVien(tab, them) {
    const tv = FX.vuSuaThuVien;
    for (const ten of ["moTab", "chonTab"]) {
      if (typeof tv?.[ten] === "function") {
        try {
          if (tv[ten](tab, them) !== false) return true;
        } catch (e) {
          console.warn("[vu-tl] mở thư viện", e);
        }
      }
    }
    const goc = document.getElementById("vu-sua-thu-vien");
    if (!goc) return false;
    const [ma, ...chu] = TU_TAB[tab] || [tab];
    const nut =
      goc.querySelector(`[data-tab="${ma}"]`) ||
      [...goc.querySelectorAll("button, [role=tab]")].find((b) => chu.some((c) => (b.textContent || "").includes(c)));
    if (!nut) return false;
    nut.click();
    return true;
  }
  function moTaoThem(kieu) {
    const tv = FX.vuSuaThuVien;
    if (typeof tv?.moTaoThem === "function") {
      try {
        tv.moTaoThem(kieu);
        return;
      } catch (e) {
        console.warn("[vu-tl] moTaoThem", e);
      }
    }
    if (!moThuVien("ai", { kieu })) FX.vuSua?.thongBao?.("Mở thư viện “AI · Tạo thêm” ở cột trái để tạo thêm bằng AI.");
  }

  // ======================================================================
  // Dải phim: một khung mỗi giây của clip (StudioVe.trichDaiPhim) → blob URL ngắn (vẽ lại innerHTML vẫn nhẹ)
  // ======================================================================
  const DAI_PHIM_MAX = 40;
  const daiPhim = new Map(); // url → { anh: string[] | null, loi: bool }
  const hangCho = [];
  let dangTrich = false;

  function sangBlob(d) {
    try {
      const phay = d.indexOf(",");
      const kieu = /data:([^;,]+)/.exec(d.slice(0, phay))?.[1] || "image/jpeg";
      const bin = atob(d.slice(phay + 1));
      const u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      return URL.createObjectURL(new Blob([u], { type: kieu }));
    } catch {
      return null;
    }
  }
  function boBotDaiPhim() {
    while (daiPhim.size > DAI_PHIM_MAX) {
      const [url, v] = daiPhim.entries().next().value;
      daiPhim.delete(url);
      for (const a of v.anh || []) URL.revokeObjectURL(a);
    }
  }
  function canDaiPhim(url) {
    if (!url || daiPhim.has(url) || hangCho.includes(url)) return;
    hangCho.push(url);
    chayTrich();
  }
  async function chayTrich() {
    if (dangTrich) return;
    dangTrich = true;
    try {
      // Chờ một nhịp cho máy xem nạp video trước (cùng dùng bộ giải mã).
      await new Promise((ok) => setTimeout(ok, 700));
      while (hangCho.length) {
        const url = hangCho.shift();
        if (daiPhim.has(url)) continue;
        if (typeof SV()?.trichDaiPhim !== "function") break;
        try {
          const ds = await SV().trichDaiPhim(url, 64, 30);
          daiPhim.set(url, { anh: ds.map(sangBlob).filter(Boolean), loi: false });
        } catch {
          daiPhim.set(url, { anh: null, loi: true }); // không thử lại — khối vẫn có màu nền
        }
        boBotDaiPhim();
        hen();
      }
    } finally {
      dangTrich = false;
    }
  }
  const anhCua = (url) => (url ? daiPhim.get(url)?.anh || null : null);

  // ======================================================================
  // Trạng thái một lần gắn
  // ======================================================================
  // p = { el, vs, px, tuVua, go: [], keo, raf, ro, cuon (.vu-tl), than (.vu-tl-than), nd (.vu-tl-nd), dau }
  let p = null;

  function hen() {
    if (!p || p.raf) return;
    p.raf = requestAnimationFrame(() => {
      if (!p) return;
      p.raf = 0;
      ve();
    });
  }

  const T = () => (p?.vs?.edit ? SV().tongThoiLuong(p.vs.edit) : 0);

  function pxVua() {
    const w = p?.cuon?.clientWidth || 0;
    if (w < 60) return 60;
    return kep((w - 12 - 64) / Math.max(1, T()), PX_MIN, PX_MAX);
  }

  // Vị trí x (px, theo khung nhìn) → giây trên dòng thời gian.
  function giayTai(clientX) {
    if (!p?.nd) return 0;
    return (clientX - p.nd.getBoundingClientRect().left) / p.px;
  }

  // ======================================================================
  // Vẽ
  // ======================================================================
  function ve() {
    if (!p || !p.vs.edit || !p.vs.du || !SV()) return;
    const vs = p.vs;
    const e = vs.edit;
    const du = vs.du;
    const S = SV();
    if (p.px == null) p.px = pxVua();
    const px = p.px;
    const tong = S.tongThoiLuong(e);
    const tKet = S.mocKet(e);
    const dKet = S.giayChuyenKet(e);
    const moc = S.mocCacDoan(e);
    const chon = vs.chon;
    const la = (loai, i) => chon?.loai === loai && (i === undefined || chon.chiSo === i);
    const rong = Math.max(1, tong * px);

    const hangCam = S.xepHang(e.camera, (c) => c.luc, (c) => c.luc + S.daiCamera(c));
    const soCam = Math.max(1, ...hangCam.map((h) => h + 1));
    const giayPush = (q) => q.dai ?? du.push.find((y) => y.key === q.key)?.giay ?? 1;
    const hangPush = S.xepHang(e.push, (q) => q.luc, (q) => q.luc + giayPush(q));
    const soPush = Math.max(1, ...hangPush.map((h) => h + 1));
    const coPush = du.push.length > 0 || e.push.length > 0;

    const ray = [
      { id: "video", ten: "Video", bieu: "🎬", cao: CAO.video },
      { id: "chuyen", ten: "Chuyển", bieu: "⧓", cao: CAO.chuyen },
      { id: "hieu-ung", ten: "Hiệu ứng", bieu: "✦", cao: soCam * CAO.lan + 6 },
      ...(coPush ? [{ id: "push", ten: "Lớp phủ", bieu: "⬆", cao: soPush * CAO.lan + 6 }] : []),
      { id: "am", ten: "Âm thanh", bieu: "♪", cao: CAO.am },
      { id: "ket", ten: "Kết", bieu: "★", cao: CAO.ket },
    ];
    const caoRay = Object.fromEntries(ray.map((r) => [r.id, r.cao]));

    // ---- cột tên rãnh ----
    p.dau.innerHTML =
      `<div class="vu-tl-dau-thuoc" style="height:${CAO.thuoc}px"></div>` +
      ray.map((r) => `<div class="vu-tl-dau-ten" data-ray="${r.id}" style="height:${r.cao}px"><span aria-hidden="true">${r.bieu}</span>${r.ten}</div>`).join("");

    const h = [];
    // ---- thước ----
    const buocNhan = [1, 2, 5, 10, 15].find((b) => b * px >= 56) || 15;
    const buocVach = px >= 110 ? 0.5 : 1;
    let vach = "";
    for (let k = 0; k * buocVach <= tong + 1e-6; k++) {
      const s = Math.round(k * buocVach * 100) / 100;
      const chinh = Math.abs(s / buocNhan - Math.round(s / buocNhan)) < 1e-6;
      vach += `<span class="vu-tl-vach${chinh ? " chinh" : ""}" style="left:${s * px}px">${chinh ? `<span>${dongHo(s)}</span>` : ""}</span>`;
    }
    h.push(`<div class="vu-tl-thuoc" data-vung="thuoc" style="width:${rong}px;height:${CAO.thuoc}px" title="Bấm hoặc kéo để tua">${vach}</div>`);

    // ---- rãnh Video ----
    let v = "";
    e.doan.forEach((d, i) => {
      const tu = moc[i];
      const den = i === e.doan.length - 1 ? tKet : moc[i + 1];
      const c = du.clip?.[d.clip];
      const w = Math.max(10, (den - tu) * px - 2);
      const anh = anhCua(c?.url);
      let phim = "";
      if (anh?.length) {
        const n = Math.ceil(d.den - d.tu) + 1;
        for (let k = 0; k < n; k++) {
          const so = Math.min(anh.length - 1, Math.floor(d.tu) + k);
          phim += `<img src="${anh[so]}" alt="" style="width:${px}px${k === 0 ? `;margin-left:${-(d.tu % 1) * px}px` : ""}">`;
        }
      }
      const them = d.clip.startsWith("them");
      const ten = c?.ten || (them ? "Cảnh AI thêm" : "Cảnh");
      const dangChon = la("doan", i);
      v += `<div class="vu-tl-khoi vu-tl-video${dangChon ? " dang" : ""}${c ? "" : " vu-tl-hong"}" data-k="doan" data-i="${i}" role="button" tabindex="0"
        style="left:${tu * px + 1}px;width:${w}px" title="${thoat(ten)} · cắt ${s2(d.tu)}–${s2(d.den)}s · bấm để chọn, kéo để đổi chỗ"
        aria-label="${thoat(ten)}, ${s1(d.den - d.tu)} giây${dangChon ? " — đang chọn" : ""}">
        ${phim ? `<span class="vu-tl-anh">${phim}</span>` : ""}
        <span class="vu-tl-nhan">${them ? "✚ " : ""}${thoat(ten)} · ${s1(d.den - d.tu)}s</span>
        <span class="vu-tl-mep trai" data-keo="cat-dau" data-i="${i}" title="Kéo để cắt đầu"></span>
        <span class="vu-tl-mep phai" data-keo="cat-cuoi" data-i="${i}" title="Kéo để cắt cuối"></span>
      </div>`;
    });
    v += `<button type="button" class="vu-tl-them" data-tl="tao-them" style="left:${rong + 8}px" title="Tạo thêm cảnh bằng AI" aria-label="Tạo thêm cảnh bằng AI">＋</button>`;
    h.push(`<div class="vu-tl-ray" data-ray="video" style="height:${caoRay.video}px;width:${rong}px">${v}</div>`);

    // ---- rãnh Chuyển ----
    let ch = "";
    e.chuyen.forEach((c, i) => {
      const g = S.giayChuyen(c);
      const cat = c.kieu === "cat";
      const ten = S.CHUYEN_CANH[c.kieu]?.ten || c.kieu;
      const x = (moc[i + 1] ?? 0) * px;
      const may = c.tuDong ? ` · ✨ máy chọn${c.lyDo ? `: ${c.lyDo}` : ""}` : "";
      ch += `<div class="vu-tl-khoi vu-tl-chuyen${cat ? " cat" : ""}${la("chuyen", i) ? " dang" : ""}" data-k="chuyen" data-i="${i}" role="button" tabindex="0"
        style="left:${cat ? x - 7 : x}px;width:${cat ? 14 : Math.max(10, g * px)}px" title="${thoat(`${ten}${cat ? "" : ` · ${s2(g)}s`} — điểm nối ${i + 1} → ${i + 2}${may}`)}"
        aria-label="Chuyển cảnh ${i + 1}: ${thoat(ten)}${cat ? "" : `, ${s2(g)} giây`}${c.tuDong ? ", máy chọn" : ""}">
        <span class="vu-tl-nhan-nho">${cat ? "✂" : `⧓ ${thoat(ten)}`}</span>${c.tuDong ? '<span class="vu-tl-tu-dong" aria-hidden="true">✨</span>' : ""}
        ${cat ? "" : `<span class="vu-tl-mep trai" data-keo="chuyen-mep" data-i="${i}" title="Kéo sang trái để chuyển cảnh dài hơn"></span>`}
      </div>`;
    });
    {
      const ten = S.CHUYEN_KET[e.ket.chuyen]?.ten || e.ket.chuyen;
      ch += `<div class="vu-tl-khoi vu-tl-chuyen vu-tl-chuyen-ket${la("chuyen-ket") ? " dang" : ""}" data-k="chuyen-ket" role="button" tabindex="0"
        style="left:${tKet * px}px;width:${Math.max(10, dKet * px)}px" title="Chuyển vào phần kết: ${thoat(ten)} · ${s2(dKet)}s"
        aria-label="Chuyển vào kết: ${thoat(ten)}, ${s2(dKet)} giây">
        <span class="vu-tl-nhan-nho">⧓ ${thoat(ten)}</span>
        <span class="vu-tl-mep trai" data-keo="ket-chuyen-mep" title="Kéo sang trái để chuyển vào kết dài hơn"></span>
      </div>`;
    }
    h.push(`<div class="vu-tl-ray" data-ray="chuyen" style="height:${caoRay.chuyen}px;width:${rong}px">${ch}</div>`);

    // ---- rãnh Hiệu ứng ----
    let hu = "";
    if (!e.camera.length) hu += `<button type="button" class="vu-tl-goi" data-tl="thu-vien" data-tab="hieu-ung">✦ Thêm hiệu ứng ở thư viện bên trái</button>`;
    e.camera.forEach((c, i) => {
      const loai = S.CAMERA[c.kieu];
      const ten = loai?.ten || c.kieu;
      const dai = S.daiCamera(c);
      const mau = MAU_NHOM[loai?.nhom] || MAU_NHOM.camera;
      hu += `<div class="vu-tl-khoi vu-tl-hieu-ung${la("hieu-ung", i) ? " dang" : ""}" data-k="hieu-ung" data-i="${i}" role="button" tabindex="0"
        style="left:${c.luc * px}px;width:${Math.max(10, dai * px)}px;top:${hangCam[i] * CAO.lan + 3}px;bottom:auto;height:${CAO.lan - 2}px;background:${mau};opacity:${(0.55 + 0.45 * S.cuongCamera(c)).toFixed(2)}"
        title="${thoat(ten)} · ${s2(c.luc)}s · dài ${s2(dai)}s" aria-label="${thoat(ten)} tại ${s1(c.luc)} giây, dài ${s1(dai)} giây">
        <span class="vu-tl-nhan-nho">✦ ${thoat(ten)}</span>
        <span class="vu-tl-mep phai" data-keo="cam-mep" data-i="${i}" title="Kéo để đổi độ dài"></span>
      </div>`;
    });
    h.push(`<div class="vu-tl-ray" data-ray="hieu-ung" style="height:${caoRay["hieu-ung"]}px;width:${rong}px">${hu}</div>`);

    // ---- rãnh Lớp phủ ----
    if (coPush) {
      let pu = "";
      if (!e.push.length) pu += `<button type="button" class="vu-tl-goi" data-tl="thu-vien" data-tab="phu">⬆ Thêm lớp phủ ở thư viện bên trái</button>`;
      e.push.forEach((q, i) => {
        const a = du.push.find((y) => y.key === q.key);
        const ten = a?.ten || "Lớp phủ";
        const dai = giayPush(q);
        pu += `<div class="vu-tl-khoi vu-tl-push${la("push", i) ? " dang" : ""}${a ? "" : " vu-tl-hong"}" data-k="push" data-i="${i}" role="button" tabindex="0"
          style="left:${q.luc * px}px;width:${Math.max(10, dai * px)}px;top:${hangPush[i] * CAO.lan + 3}px;bottom:auto;height:${CAO.lan - 2}px"
          title="${thoat(ten)} · ${s2(q.luc)}s · dài ${s2(dai)}s" aria-label="Lớp phủ ${thoat(ten)} tại ${s1(q.luc)} giây">
          <span class="vu-tl-nhan-nho">⬆ ${thoat(ten)}</span>
          <span class="vu-tl-mep phai" data-keo="push-mep" data-i="${i}" title="Kéo để đổi độ dài (tự lặp)"></span>
        </div>`;
      });
      h.push(`<div class="vu-tl-ray" data-ray="push" style="height:${caoRay.push}px;width:${rong}px">${pu}</div>`);
    }

    // ---- rãnh Âm thanh ----
    // Đợt 3: nguồn + tham số nhạc qua vu-sua-nhac.js (biết nhạc mẫu không bản quyền, đoạn cắt [tu, den], fade, lặp).
    // Khối nhạc dài đúng thời gian nhạc phát (dừng sớm khi "không lặp"), tam giác fade hai đầu, vạch lặp lại đoạn.
    let am = "";
    const N = FX.vuSuaNhac;
    const dungRieng = !!e.nhac.key && du.nhacRieng?.key === e.nhac.key;
    const nguon =
      typeof N?.nguonDangDung === "function"
        ? N.nguonDangDung(du, e)
        : (() => {
            const url = typeof S.urlNhacDangDung === "function" ? S.urlNhacDangDung(du, e) : dungRieng ? du.nhacRieng.url : du.nhac;
            return url ? { url, ten: dungRieng ? du.nhacRieng.ten || e.nhac.ten || "Nhạc của bạn" : "Nhạc của mẫu video" } : null;
          })();
    if (nguon?.url) {
      const ten = nguon.ten;
      const ts = typeof N?.thamSo === "function" ? N.thamSo(e, 0, tong) : { tu: e.nhac.tu ?? 0, den: null, lap: true, vao: 0, ra: 1, dung: tong };
      const dai = kep(ts.dung, 0.2, tong);
      const beats = (Array.isArray(e.beats) ? e.beats : []).filter((b) => b <= dai);
      const daCat = typeof N?.moTa === "function" ? N.moTa(e) : null;
      let lop = "";
      if (ts.vao > 0) lop += `<span class="vu-nh-fade vao" style="width:${Math.min(dai, ts.vao) * px}px"></span>`;
      if (ts.ra > 0) lop += `<span class="vu-nh-fade ra" style="width:${Math.min(dai, ts.ra) * px}px"></span>`;
      if (ts.den !== null && ts.lap) {
        const vong = ts.den - ts.tu;
        if (vong >= 0.5) for (let k = 1; k * vong < dai - 0.05 && k < 60; k++) lop += `<span class="vu-nh-lap-vach" style="left:${k * vong * px}px" title="Đoạn nhạc lặp lại"></span>`;
      }
      am += `<div class="vu-tl-khoi vu-tl-am${la("nhac") ? " dang" : ""}${e.nhac.bat ? "" : " tat"}" data-k="nhac" role="button" tabindex="0" style="left:0;width:${dai * px}px"
        title="${thoat(ten)} · âm lượng ${Math.round(e.nhac.amLuong * 100)}%${daCat ? ` · ${thoat(daCat)}` : ""}${e.nhac.bat ? "" : " · đang tắt"} — bấm đúp để cắt nhạc" aria-label="Nhạc nền: ${thoat(ten)}">
        ${lop}${beats.map((b) => `<span class="vu-tl-beat" style="left:${b * px}px"></span>`).join("")}
        <span class="vu-tl-nhan-nho">♪ ${thoat(ten)}${e.nhac.bat ? "" : " (tắt)"}${daCat ? '<span class="vu-tl-am-cat">✂</span>' : ""}</span>
      </div>`;
    } else {
      am += `<button type="button" class="vu-tl-goi" data-tl="thu-vien" data-tab="am">♪ Chưa có nhạc — thả tệp nhạc vào đây hoặc chọn ở thư viện Âm thanh</button>`;
    }
    if (e.tiengClip?.bat) am += `<span class="vu-tl-tieng-clip" title="Tiếng clip AI đang bật">🔊 Tiếng clip ${Math.round((e.tiengClip.amLuong ?? 0.9) * 100)}%</span>`;
    if (e.sfx && Array.isArray(du.sfx) && du.sfx.length && typeof S.mocAmHieuUng === "function") {
      const mocSfx = S.mocAmHieuUng(e, du.boCuc || "KIN_MAN", !!du.logo);
      for (const s of du.sfx) {
        // lucSfx (bo-cuc-xuat.ts) tính cả canhKet của SFX — thiếu (bundle cũ) thì đúng mốc như trước.
        let luc = typeof S.lucSfx === "function" ? S.lucSfx(e, du.boCuc || "KIN_MAN", !!du.logo, s) : undefined;
        if (luc === undefined || !Number.isFinite(luc)) luc = mocSfx[s.moc];
        if (luc === undefined || luc >= tong) continue;
        const ten = String(s.ten || "SFX");
        am += `<span class="vu-tl-sfx" style="left:${luc * px}px" title="Âm hiệu ứng: ${thoat(ten)} · ${s2(luc)}s">${thoat(ten.slice(0, 1).toUpperCase())}</span>`;
      }
    }
    h.push(`<div class="vu-tl-ray" data-ray="am" style="height:${caoRay.am}px;width:${rong}px">${am}</div>`);

    // ---- rãnh Kết ----
    {
      const anh = anhCua(du.loop?.url);
      let phim = "";
      if (anh?.length) {
        const n = Math.ceil(tong - tKet) + 1;
        for (let k = 0; k < n; k++) phim += `<img src="${anh[k % anh.length]}" alt="" style="width:${px}px">`;
      }
      h.push(`<div class="vu-tl-ray" data-ray="ket" style="height:${caoRay.ket}px;width:${rong}px">
        <div class="vu-tl-khoi vu-tl-ket${la("ket") ? " dang" : ""}" data-k="ket" role="button" tabindex="0"
          style="left:${tKet * px + 1}px;width:${Math.max(10, (tong - tKet) * px - 2)}px" title="Phần kết vinh danh · ${s1(e.ket.giay)}s — kéo mép phải để đổi độ dài"
          aria-label="Phần kết vinh danh ${s1(e.ket.giay)} giây">
          ${phim ? `<span class="vu-tl-anh">${phim}</span>` : ""}
          <span class="vu-tl-nhan">★ Kết · ${s1(e.ket.giay)}s</span>
          <span class="vu-tl-mep phai" data-keo="ket-mep" title="Kéo để đổi độ dài phần kết (4–12 giây)"></span>
        </div></div>`);
    }

    h.push(`<span class="vu-tl-ket-vach" style="left:${tKet * px}px" aria-hidden="true"></span>`);
    h.push(`<span class="vu-tl-dau-doc" style="left:${kep(vs.dauDoc, 0, tong) * px}px" aria-hidden="true"></span>`);

    p.nd.style.width = rong + 60 + "px";
    p.nd.innerHTML = h.join("");

    // Đang kéo đổi chỗ: giữ khối đang kéo theo con trỏ sau khi vẽ lại.
    if (p.keo?.loai === "doi-cho") apKeoDoiCho();

    // Dải phim cần trích (chạy nền, lần lượt).
    for (const d of e.doan) canDaiPhim(du.clip?.[d.clip]?.url);
    canDaiPhim(du.loop?.url);

    veCongCu();
  }

  // cuon = cho phép cuộn khung nhìn theo đầu đọc (chỉ khi đầu đọc đổi, không khi vẽ lại vì sửa).
  function veDauDoc(cuon = false) {
    if (!p?.nd || !p.vs.edit) return;
    const tong = T();
    const g = kep(p.vs.dauDoc, 0, tong);
    const dd = p.nd.querySelector(".vu-tl-dau-doc");
    if (dd) dd.style.left = g * p.px + "px";
    const gio = p.el.querySelector(".vu-tl-gio");
    if (gio) gio.innerHTML = `<b>${dongHoKhung(g)}</b> / ${dongHoKhung(tong)}`;
    if (!cuon || p.keo) return;
    const c = p.cuon;
    const x = p.nd.offsetLeft + g * p.px;
    if (x < c.scrollLeft + 8 || x > c.scrollLeft + c.clientWidth - 24) c.scrollLeft = Math.max(0, x - (p.vs.dangPhat ? 40 : c.clientWidth / 2));
  }

  function veCongCu() {
    if (!p) return;
    const vs = p.vs;
    const e = vs.edit;
    const c = vs.chon;
    const q = (s) => p.el.querySelector(s);
    const i = c?.chiSo;
    const coDoan = c?.loai === "doan" && !!e?.doan[i];
    const coCam = c?.loai === "hieu-ung" && !!e?.camera[i];
    const coPush = c?.loai === "push" && !!e?.push[i];
    const nhanBan = (coDoan && e.doan.length < 12) || coCam || coPush;
    const xoa =
      (coDoan && e.doan.length > 1) ||
      coCam ||
      coPush ||
      (c?.loai === "chuyen" && !!e?.chuyen[i] && e.chuyen[i].kieu !== "cat") ||
      c?.loai === "chu" ||
      c?.loai === "khung";
    const nb = q('[data-tl="nhan-ban"]');
    const xb = q('[data-tl="xoa"]');
    const tb = q('[data-tl="tach"]');
    if (nb) nb.disabled = !nhanBan;
    if (xb) xb.disabled = !xoa;
    if (tb) tb.disabled = !e;
    const r = q('[data-tl="px"]');
    if (r && document.activeElement !== r) r.value = String(Math.round(p.px || 60));
    q('[data-tl="vua"]')?.classList.toggle("dang", !!p.tuVua);
    veDauDoc(false);
  }

  // ======================================================================
  // Phóng to / thu nhỏ
  // ======================================================================
  function phong(moi, clientX) {
    if (!p) return;
    const cu = p.px || pxVua();
    const px = kep(Number(moi) || cu, PX_MIN, PX_MAX);
    if (Math.abs(px - cu) < 0.01) return;
    const c = p.cuon;
    const r = c.getBoundingClientRect();
    let neo = clientX;
    if (neo === undefined) {
      // Giữ đầu đọc đứng yên nếu đang thấy; không thì giữ giữa khung.
      const xDau = p.nd.getBoundingClientRect().left + p.vs.dauDoc * cu;
      neo = xDau >= r.left && xDau <= r.right ? xDau : r.left + r.width / 2;
    }
    const t = giayTai(neo);
    p.px = px;
    p.tuVua = false;
    ve();
    c.scrollLeft = Math.max(0, p.nd.offsetLeft + t * px - (neo - r.left));
  }
  function vuaKhung() {
    if (!p) return;
    p.tuVua = true;
    p.px = pxVua();
    ve();
    p.cuon.scrollLeft = 0;
  }

  // ======================================================================
  // Bấm / kéo (sự kiện con trỏ ở window trong lúc kéo)
  // ======================================================================
  function mucCua(k, i) {
    return ["ket", "nhac", "chuyen-ket"].includes(k) ? { loai: k } : { loai: k, chiSo: i };
  }
  const MUC_THEO_KEO = {
    "cat-dau": "doan",
    "cat-cuoi": "doan",
    "chuyen-mep": "chuyen",
    "ket-chuyen-mep": "chuyen-ket",
    "ket-mep": "ket",
    "cam-mep": "hieu-ung",
    "push-mep": "push",
  };

  function khiXuong(ev) {
    if (!p || ev.button !== 0) return;
    const vs = p.vs;
    if (!vs.edit) return;
    if (ev.target.closest("button")) return; // nút tự lo (click)
    const thuoc = ev.target.closest('[data-vung="thuoc"]');
    const mep = ev.target.closest("[data-keo]");
    const khoi = ev.target.closest("[data-k]");
    ev.preventDefault();
    // Rời ô gõ / thanh trượt bên ngoài để phím tắt (Delete, Space…) về tay trình sửa.
    const dang = document.activeElement;
    if (dang && dang !== document.body && !p.el.contains(dang)) dang.blur?.();
    if (vs.dangPhat) vs.dung();
    if (thuoc) {
      batDauKeo(ev, { loai: "tua" });
      vs.tua(giayTai(ev.clientX));
      return;
    }
    if (mep) {
      const loai = mep.dataset.keo;
      const i = mep.dataset.i !== undefined ? Number(mep.dataset.i) : undefined;
      if (MUC_THEO_KEO[loai]) vs.chonMuc(mucCua(MUC_THEO_KEO[loai], i));
      batDauKeo(ev, { loai, i });
      return;
    }
    if (khoi) {
      const i = khoi.dataset.i !== undefined ? Number(khoi.dataset.i) : undefined;
      batDauKeo(ev, { loai: "cho", k: khoi.dataset.k, i });
      return;
    }
    // Chỗ trống: bỏ chọn + tua tới chỗ bấm (như CapCut PC).
    vs.chonMuc(null);
    vs.tua(giayTai(ev.clientX));
  }

  function batDauKeo(ev, k) {
    p.keo = { ...k, id: ev.pointerId, x0: ev.clientX, cuon0: p.cuon.scrollLeft, goc: p.vs.edit, daKeo: false, dx: 0 };
    window.addEventListener("pointermove", khiDi);
    window.addEventListener("pointerup", khiLen);
    window.addEventListener("pointercancel", khiHuy);
    document.body.classList.add("vu-tl-dang-keo");
    if (k.loai !== "tua" && k.loai !== "cho") document.body.classList.add("vu-tl-keo-ngang");
  }

  function goKeo() {
    window.removeEventListener("pointermove", khiDi);
    window.removeEventListener("pointerup", khiLen);
    window.removeEventListener("pointercancel", khiHuy);
    document.body.classList.remove("vu-tl-dang-keo", "vu-tl-keo-ngang");
    if (p) p.keo = null;
  }

  // Tự cuộn khi kéo sát mép khung nhìn.
  function tuCuon(clientX) {
    const c = p.cuon;
    const r = c.getBoundingClientRect();
    const le = 36;
    if (clientX < r.left + le) c.scrollLeft -= Math.ceil((r.left + le - clientX) / 3);
    else if (clientX > r.right - le) c.scrollLeft += Math.ceil((clientX - (r.right - le)) / 3);
  }

  function apKeoDoiCho() {
    const k = p.keo;
    const el = p.nd.querySelector(`[data-k="doan"][data-i="${k.i}"]`);
    if (!el) return;
    el.classList.add("keo");
    el.style.transform = `translateX(${k.dx}px) translateY(-3px)`;
  }

  function khiDi(ev) {
    const k = p?.keo;
    if (!k || ev.pointerId !== k.id) return;
    const vs = p.vs;
    const S = SV();
    if (k.loai === "tua") {
      tuCuon(ev.clientX);
      vs.tua(giayTai(ev.clientX));
      return;
    }
    const dichX = ev.clientX - k.x0;
    if (k.loai === "cho") {
      if (Math.abs(dichX) < NGUONG_KEO) return;
      const loaiKeo = { doan: "doi-cho", "hieu-ung": "cam-doi", push: "push-doi" }[k.k];
      if (!loaiKeo) return; // chuyển / kết / nhạc: chỉ bấm để chọn
      if (loaiKeo === "doi-cho" && vs.edit.doan.length < 2) return;
      k.loai = loaiKeo;
      document.body.classList.add("vu-tl-keo-ngang");
      vs.chonMuc(mucCua(k.k, k.i));
    }
    tuCuon(ev.clientX);
    const dx = dichX + (p.cuon.scrollLeft - k.cuon0);
    const dt = dx / p.px;
    k.daKeo = true;
    k.dx = dx;
    const g = k.goc;
    const i = k.i;
    switch (k.loai) {
      case "doi-cho":
        apKeoDoiCho();
        return;
      case "cat-dau":
      case "cat-cuoi": {
        const d = g.doan[i];
        const c = vs.du.clip?.[d?.clip];
        if (!d || !c) return;
        const MIN = S.DOAN_MIN;
        vs.doi(
          (x) => {
            const y = x.doan[i];
            if (k.loai === "cat-dau") y.tu = tron2(kep(d.tu + dt, 0, d.den - MIN));
            else y.den = tron2(kep(d.den + dt, d.tu + MIN, c.giay));
          },
          { tam: true }
        );
        // Đầu đọc bám mép đang kéo để thấy đúng khung cắt.
        const m = S.mocCacDoan(vs.edit);
        const y = vs.edit.doan[i];
        if (y) vs.tua(k.loai === "cat-dau" ? m[i] + 0.01 : m[i] + (y.den - y.tu) - 0.05);
        return;
      }
      case "cam-doi":
      case "cam-mep": {
        const c = g.camera[i];
        if (!c) return;
        const tKet = S.mocKet(g);
        vs.doi(
          (x) => {
            const y = x.camera[i];
            if (k.loai === "cam-doi") y.luc = tron2(kep(c.luc + dt, 0, Math.max(0, tKet - 0.2)));
            else y.dai = tron2(Math.max(0.15, Math.min(30, S.mocKet(x) - y.luc, S.daiCamera(c) + dt)));
          },
          { tam: true }
        );
        return;
      }
      case "push-doi":
      case "push-mep": {
        const q = g.push[i];
        if (!q) return;
        const a = vs.du.push.find((y) => y.key === q.key);
        const tong = S.tongThoiLuong(g);
        vs.doi(
          (x) => {
            const y = x.push[i];
            if (k.loai === "push-doi") y.luc = tron2(kep(q.luc + dt, 0, Math.max(0, tong - 0.3)));
            else y.dai = tron2(kep((q.dai ?? a?.giay ?? 1) + dt, 0.2, 10));
          },
          { tam: true }
        );
        return;
      }
      case "chuyen-mep": {
        const c = g.chuyen[i];
        if (!c || c.kieu === "cat") return;
        // Mép PHẢI = cuối đoạn trước, đứng yên; kéo mép TRÁI sang trái = dài ra.
        const g0 = S.giayChuyen(c);
        vs.doi(
          (x) => {
            if (x.chuyen[i].kieu === "cat") return;
            x.chuyen[i].giay = tron2(kep(g0 - dt, S.GIAY_CHUYEN_MIN, S.giayToiDa(x, i)));
          },
          { tam: true }
        );
        return;
      }
      case "ket-chuyen-mep": {
        const g0 = S.giayChuyenKet(g);
        vs.doi((x) => void (x.ket.giayChuyen = tron2(kep(g0 - dt, S.GIAY_CHUYEN_MIN, S.giayToiDaKet(x)))), { tam: true });
        return;
      }
      case "ket-mep":
        vs.doi(
          (x) => {
            x.ket.giay = Math.round(Math.max(4, Math.min(12, g.ket.giay + dt, 30 - S.mocKet(x))) * 10) / 10;
          },
          { tam: true }
        );
        return;
      default:
    }
  }

  function khiLen(ev) {
    const k = p?.keo;
    if (!k || ev.pointerId !== k.id) return;
    const vs = p.vs;
    goKeo();
    if (k.loai === "tua") return;
    if (k.loai === "cho") {
      vs.chonMuc(mucCua(k.k, k.i));
      return;
    }
    if (k.loai === "doi-cho") {
      const g = k.goc;
      const moc = SV().mocCacDoan(g);
      const dai = (j) => g.doan[j].den - g.doan[j].tu;
      const tamMoi = moc[k.i] + dai(k.i) / 2 + k.dx / p.px;
      let den = 0;
      moc.forEach((m, j) => {
        if (j !== k.i && tamMoi > m + dai(j) / 2) den = j < k.i ? j + 1 : j;
      });
      if (tamMoi < moc[0]) den = 0;
      if (den !== k.i && vs.edit === g) {
        const ok = vs.doi((x) => {
          const [d] = x.doan.splice(k.i, 1);
          x.doan.splice(den, 0, d);
        });
        if (ok) vs.chonMuc({ loai: "doan", chiSo: den });
      }
      ve(); // vẽ ngay (bỏ hình khối đang kéo), không chờ khung hình kế
      return;
    }
    if (k.daKeo) vs.chotTam();
    ve();
  }

  function khiHuy(ev) {
    const k = p?.keo;
    if (!k || ev.pointerId !== k.id) return;
    const vs = p.vs;
    goKeo();
    if (k.daKeo && k.loai !== "doi-cho" && k.loai !== "tua") vs.chotTam();
    else ve();
  }

  // ======================================================================
  // Thao tác (thanh công cụ + bảng thuộc tính dùng chung)
  // ======================================================================
  function nhanBanChon() {
    const vs = p?.vs || FX.vuSua;
    const c = vs?.chon;
    const e = vs?.edit;
    if (!c || !e) return false;
    const S = SV();
    const i = c.chiSo;
    if (c.loai === "doan") return vs.nhanBanDoan(i);
    if (c.loai === "hieu-ung" && e.camera[i]) {
      if (e.camera.length >= 60) {
        vs.thongBao("Tối đa 60 hiệu ứng.", true);
        return false;
      }
      const x0 = e.camera[i];
      const tKet = S.mocKet(e);
      const ok = vs.doi((x) => void x.camera.splice(i + 1, 0, { ...x0, luc: tron2(Math.min(Math.max(0, tKet - 0.2), x0.luc + S.daiCamera(x0) + 0.1)) }));
      if (ok) vs.chonMuc({ loai: "hieu-ung", chiSo: i + 1 });
      return ok;
    }
    if (c.loai === "push" && e.push[i]) {
      if (e.push.length >= 20) {
        vs.thongBao("Tối đa 20 lớp phủ.", true);
        return false;
      }
      const q = e.push[i];
      const a = vs.du.push.find((y) => y.key === q.key);
      const tong = S.tongThoiLuong(e);
      const ok = vs.doi((x) => void x.push.splice(i + 1, 0, { ...q, luc: tron2(Math.min(Math.max(0, tong - 0.5), q.luc + (q.dai ?? a?.giay ?? 1.2))) }));
      if (ok) vs.chonMuc({ loai: "push", chiSo: i + 1 });
      return ok;
    }
    return false;
  }

  function khiBam(ev) {
    const n = ev.target.closest("[data-tl]");
    if (!n || n.disabled || !p || n.tagName === "INPUT") return;
    const vs = p.vs;
    switch (n.dataset.tl) {
      case "tach":
        vs.dung();
        vs.tach();
        break;
      case "nhan-ban":
        nhanBanChon();
        break;
      case "xoa":
        vs.xoaChon();
        break;
      case "nho":
        phong((p.px || 60) / 1.25);
        break;
      case "to":
        phong((p.px || 60) * 1.25);
        break;
      case "vua":
        vuaKhung();
        break;
      case "tao-them":
        moTaoThem("clip");
        break;
      case "thu-vien":
        moThuVien(n.dataset.tab);
        break;
      default:
    }
  }

  function khiPhim(ev) {
    if (!p || ev.key !== "Enter") return;
    // Enter trên một khối đang có tiêu điểm = chọn khối (Space để lõi phát / dừng).
    const khoi = ev.target.closest?.("[data-k]");
    if (!khoi) return;
    ev.preventDefault();
    const i = khoi.dataset.i !== undefined ? Number(khoi.dataset.i) : undefined;
    p.vs.chonMuc(mucCua(khoi.dataset.k, i));
  }

  function khiLan(ev) {
    if (!p) return;
    const he = ev.deltaMode === 1 ? 33 : 1; // lăn theo dòng (Windows) → px
    if (ev.ctrlKey || ev.metaKey) {
      // Ctrl/⌘ + lăn chuột, hoặc chụm hai ngón trên bàn di (Chromium gửi wheel + ctrlKey).
      ev.preventDefault();
      phong((p.px || 60) * Math.pow(1.0018, -ev.deltaY * he), ev.clientX);
      return;
    }
    if (ev.shiftKey || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return; // cuộn ngang sẵn có
    if (p.than.scrollHeight > p.than.clientHeight + 1) return; // còn rãnh bị khuất: để lăn dọc
    ev.preventDefault();
    p.cuon.scrollLeft += ev.deltaY * he;
  }

  // ======================================================================
  // Vòng đời
  // ======================================================================
  function mo(el, vs) {
    dong();
    vs = vs || FX.vuSua;
    if (!el || !vs) return;
    el.innerHTML = `<div class="vu-tl-cong-cu" role="toolbar" aria-label="Công cụ dòng thời gian">
        <button type="button" class="vu-sua-nut-cu" data-tl="tach" title="Tách clip tại đầu đọc (Ctrl/⌘+B)">✂ Tách</button>
        <button type="button" class="vu-sua-nut-cu" data-tl="nhan-ban" title="Nhân bản thứ đang chọn">⧉ Nhân bản</button>
        <button type="button" class="vu-sua-nut-cu nguy" data-tl="xoa" title="Xoá thứ đang chọn (Delete)">🗑 Xoá</button>
        <span class="vu-sua-ngan" aria-hidden="true"></span>
        <span class="vu-tl-gio"></span>
        <span class="gian"></span>
        <div class="vu-tl-phong">
          <button type="button" class="vu-sua-nut-cu" data-tl="nho" title="Thu nhỏ (Ctrl/⌘ + lăn chuột)" aria-label="Thu nhỏ dòng thời gian">−</button>
          <input type="range" data-tl="px" min="${PX_MIN}" max="${PX_MAX}" step="1" aria-label="Phóng to dòng thời gian">
          <button type="button" class="vu-sua-nut-cu" data-tl="to" title="Phóng to (Ctrl/⌘ + lăn chuột)" aria-label="Phóng to dòng thời gian">＋</button>
          <button type="button" class="vu-sua-nut-cu" data-tl="vua" title="Thấy trọn video">⤢ Vừa khung</button>
        </div>
      </div>
      <div class="vu-tl-than">
        <div class="vu-tl-dau-ray" aria-hidden="true"></div>
        <div class="vu-tl" aria-label="Dòng thời gian — bấm thước để tua, Ctrl/⌘ + lăn chuột để phóng to">
          <div class="vu-tl-trong"><div class="vu-tl-nd"></div></div>
        </div>
      </div>`;
    const cur = {
      el,
      vs,
      px: null,
      tuVua: true,
      go: [],
      keo: null,
      raf: 0,
      ro: null,
      cuon: el.querySelector(".vu-tl"),
      than: el.querySelector(".vu-tl-than"),
      nd: el.querySelector(".vu-tl-nd"),
      dau: el.querySelector(".vu-tl-dau-ray"),
    };
    p = cur;
    const on = (su, fn) => cur.go.push(vs.on(su, fn));
    on("edit", hen);
    on("chon", hen);
    on("dau-doc", () => p === cur && veDauDoc(true));
    on("phat", () => p === cur && veDauDoc(true));
    on("dong", () => p === cur && dong());

    el.addEventListener("click", khiBam);
    el.addEventListener("keydown", khiPhim);
    el.addEventListener("dblclick", khiBamDup);
    el.addEventListener("dragover", khiKeoTepQua);
    el.addEventListener("dragleave", khiKeoTepRa);
    el.addEventListener("drop", khiThaTep);
    cur.nd.addEventListener("pointerdown", khiXuong);
    cur.cuon.addEventListener("wheel", khiLan, { passive: false });
    const r = el.querySelector('[data-tl="px"]');
    r.addEventListener("input", () => phong(Number(r.value)));
    if (typeof ResizeObserver === "function") {
      let cho = 0;
      cur.ro = new ResizeObserver(() => {
        if (cho) return;
        cho = requestAnimationFrame(() => {
          cho = 0;
          if (p !== cur || cur.keo) return;
          if (cur.tuVua) cur.px = pxVua();
          ve();
        });
      });
      cur.ro.observe(cur.cuon);
    }
    ve();
    // Lần đầu ô có thể chưa đo được bề rộng: đo lại sau một khung.
    requestAnimationFrame(() => {
      if (p === cur && cur.tuVua) {
        cur.px = pxVua();
        ve();
      }
    });
  }

  function dong() {
    if (!p) return;
    const cu = p;
    goKeo();
    p = null;
    if (cu.raf) cancelAnimationFrame(cu.raf);
    cu.ro?.disconnect();
    for (const go of cu.go) {
      try {
        go();
      } catch {}
    }
    cu.el.removeEventListener("click", khiBam);
    cu.el.removeEventListener("keydown", khiPhim);
    cu.el.removeEventListener("dblclick", khiBamDup);
    cu.el.removeEventListener("dragover", khiKeoTepQua);
    cu.el.removeEventListener("dragleave", khiKeoTepRa);
    cu.el.removeEventListener("drop", khiThaTep);
  }

  // ======================================================================
  // Đợt 3 — kéo thả tệp nhạc lên rãnh Âm thanh (vu-sua-nhac.js tải lên + mở hộp cắt); bấm đúp khối nhạc = cắt nhạc
  // ======================================================================
  const coTep = (ev) => Array.from(ev.dataTransfer?.types || []).includes("Files");
  const rayAm = () => p?.el?.querySelectorAll('[data-ray="am"]') || [];
  function danhDauTha(bat) {
    for (const r of rayAm()) r.classList.toggle("tha-vao", bat);
  }
  function khiKeoTepQua(ev) {
    if (!p || !coTep(ev) || typeof FX.vuSuaNhac?.nhanTep !== "function") return;
    ev.preventDefault();
    ev.dataTransfer.dropEffect = "copy";
    danhDauTha(true);
  }
  function khiKeoTepRa(ev) {
    if (p && !p.el.contains(ev.relatedTarget)) danhDauTha(false);
  }
  function khiThaTep(ev) {
    if (!p || !coTep(ev)) return;
    ev.preventDefault();
    danhDauTha(false);
    const f = ev.dataTransfer.files?.[0];
    if (!f) return;
    const N = FX.vuSuaNhac;
    if (typeof N?.laTepNhac === "function" && !N.laTepNhac(f)) return p.vs.thongBao("Chỉ thả được tệp nhạc (MP3, M4A, WAV, OGG, FLAC).", true);
    N?.nhanTep?.(f, p.vs);
  }
  function khiBamDup(ev) {
    if (!p || !ev.target.closest?.('[data-k="nhac"]')) return;
    FX.vuSuaNhac?.moCat?.(p.vs);
  }

  FX.vuSuaDongThoiGian = {
    mo,
    dong,
    ve: () => hen(),
    phong: (px) => phong(px),
    vuaKhung,
    pxGiay: () => p?.px ?? null,
    nhanBanChon,
    moThuVien,
    moTaoThem,
    // blob URL mỗi giây của clip (null khi chưa trích) — thư viện có thể dùng làm ảnh nhỏ.
    anhDaiPhim: (url) => anhCua(url),
  };

  if (typeof FX.vuSua?.dangKyPhan === "function") {
    try {
      FX.vuSua.dangKyPhan("dong-thoi-gian", { mo, dong });
    } catch (e) {
      console.warn("[vu-tl] dangKyPhan", e);
    }
  }
})();
