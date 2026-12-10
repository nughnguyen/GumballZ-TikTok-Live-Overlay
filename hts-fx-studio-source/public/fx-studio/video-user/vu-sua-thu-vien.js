// Trình sửa video User — THƯ VIỆN CỘT TRÁI, 9 tab (việc A11, docs/thiet-ke-video-user.md mục 5.5;
// đợt 2: docs/thiet-ke-video-user-dot-2.md mục 3.6 + 6.7).
//
// Chép hành vi bảng thư viện bố cục PC của web (src/components/studio/TrinhSua.tsx: bangCanh, bangChuyen,
// bangHieuUng, bangPush, bangChuKhung, bangAm, bangKet, bangTao), viết lại bằng JS thuần trên FX.vuSua:
//   1. Cảnh         clip chính + cảnh tạo thêm → FX.vuSua.chenCanh(id) (chèn sau đoạn chọn / đoạn ở đầu đọc)
//   2. Chuyển cảnh  thẻ "✨ Tự chọn chuyển cảnh" (StudioVe.chonChuyenCanh: Tự chọn lại / Phương án khác, giữ điểm
//                   khách tự chọn, không tách lại đoạn) + CHUYEN_CANH theo NHOM_CHUYEN (+ CHUYEN_KET), ô xem thử xemThuPreset
//   3. Hiệu ứng     CAMERA theo NHOM_HIEU_UNG: thêm tại đầu đọc / đổi kiểu hiệu ứng đang chọn, "Rải theo beat"
//   4. Lớp phủ      du.push (ẩn tab khi rỗng), chèn tại đầu đọc
//   5. Chữ & khung  KIEU_CHU, PHONG_CHU, màu trên / dưới / viền, cỡ, vị trí; khung mặc định / thư viện / không
//   6. Âm thanh     khối đợt 3 của vu-sua-nhac.js (thả / chọn tệp nhạc, nguồn nhạc: của mẫu video / của bạn / nhạc
//                   mẫu không bản quyền, thẻ "✂ Cắt & chỉnh nhạc", "🔊 Tiếng clip AI") + bật tắt, âm lượng, SFX, DÒ BEAT
//   7. Phần kết     độ dài kết 4–12 giây, CHUYEN_KET + thời lượng chuyển, lọc màu, nhãn AI
//   8. Tạo bằng AI  clip / kết / khung: báo giá, FX.haiLan, gửi "tao-them" kèm banGui(), rồi FX.vuSua.napLai()
//                   (lõi vu-sua.js thấy taoThem.dangChay và tự hỏi vòng mỗi 3 giây tới khi xong).
//   9. Khung xuất   CHỈ là móc: <div data-bo-cuc> → FX.vuSuaBoCuc.veTab(el, vs) (vu-sua-bo-cuc.js); mở tab thì
//                   chonMuc({ loai: "xuat" }), rời tab thì bỏ chọn + FX.vuSuaBoCuc.dong(). Tab này không vẽ lại theo edit.
//
// Dò beat nằm ở đây (chạy suốt lúc trình sửa mở, hiện ở tab Âm thanh / Hiệu ứng): mỗi khi nhạc đang dùng
// hoặc giây bắt đầu đổi → tải + giải mã bài → StudioVe.doBeat → beatTheoVideo → FX.vuSua.datBeats()
// (không ghi lịch sử, không bật "chưa lưu" — như web).
//
// Tải nhạc lên + ghi vs.du.nhacRieng nay nằm ở vu-sua-nhac.js (nhanTep); tệp này không ghi vào du nữa.
// URL nhạc đang dùng lấy qua FX.vuSuaNhac.urlDangDung (biết cả nhạc mẫu đợt 3), giải mã dùng chung FX.vuSuaNhac.giaiMa.
//
// Gắn vào lưới: FX.vuSua.dangKyPhan("thu-vien", { mo, dong }) (vu-sua.js nạp trước tệp này).
// API FX.vuSuaThuVien (cho timeline / thuộc tính, A12):
//   mo(el, vs) · dong() · moTab(ma, { kieuTao? }) → bool · chonTab (= moTab) · moTaoThem(kieu)
//   · tabHienTai() · trangThaiBeat() → chữ | null   (mã "ai" là bí danh của "tao")
//   · sua(fn, tam) → bool   như FX.vuSua.doi nhưng KHÔNG vẽ lại tab (khối con đang kéo thanh trượt — vu-sua-nhac.js)
//   ma tab: "canh" | "chuyen" | "hieu-ung" | "phu" | "chu" | "am" | "ket" | "tao" | "xuat";  kieuTao: "clip" | "ket" | "khung"
// Tự đổi tab theo mục chọn (như web PC): chuyen / chuyen-ket → Chuyển cảnh, hieu-ung → Hiệu ứng, push → Lớp phủ,
// chu / khung → Chữ & khung, nhac → Âm thanh, ket → Phần kết. Chọn đoạn không đổi tab.
//
// CSS: vu-sua-thu-vien.css (tiền tố vu-tv-), tệp này tự chèn <link> (index.html không thuộc A11);
// dùng lại lớp chung của vu-sua.css (vu-sua-tab, vu-sua-o-chon, vu-sua-truong, vu-sua-nhom…).
//
// Luật: không alert/confirm; mọi chữ từ máy chủ / người dùng qua FX.thoat(); không in khoá / token.
(() => {
  const FX = window.FX;
  if (!FX || !FX.vu) return;
  const thoat = FX.thoat;

  // ------------------------------------------------------------------ CSS riêng
  (function napCss() {
    if (document.getElementById("vu-tv-css")) return;
    const l = document.createElement("link");
    l.id = "vu-tv-css";
    l.rel = "stylesheet";
    l.href = "video-user/vu-sua-thu-vien.css";
    document.head.appendChild(l);
  })();

  const TAB = [
    { ma: "canh", bieu: "🎞️", chu: "Cảnh", tieu: "Cảnh trong dự án" },
    { ma: "chuyen", bieu: "⧓", chu: "Chuyển cảnh", tieu: "Chuyển cảnh" },
    { ma: "hieu-ung", bieu: "✦", chu: "Hiệu ứng", tieu: "Hiệu ứng hình" },
    { ma: "phu", bieu: "⬆", chu: "Lớp phủ", tieu: "Lớp phủ" },
    { ma: "chu", bieu: "Aa", chu: "Chữ & khung", tieu: "Chữ tên & khung vinh danh" },
    { ma: "am", bieu: "♪", chu: "Âm thanh", tieu: "Âm thanh" },
    { ma: "ket", bieu: "★", chu: "Phần kết", tieu: "Phần kết vinh danh" },
    { ma: "tao", bieu: "✚", chu: "Tạo bằng AI", tieu: "AI · Tạo thêm" },
    // Tab cuối: nội dung do FX.vuSuaBoCuc (vu-sua-bo-cuc.js) vẽ — tệp này chỉ giữ móc.
    { ma: "xuat", bieu: "⬚", chu: "Khung xuất", tieu: "Khung hình xuất" },
  ];
  const TAB_THEO_CHON = { chuyen: "chuyen", "chuyen-ket": "chuyen", "hieu-ung": "hieu-ung", push: "phu", chu: "chu", khung: "chu", nhac: "am", ket: "ket", xuat: "xuat" };
  const KHOA_TAB = "fx-vu-sua-tab";
  const MAU_NHANH = ["#FFFFFF", "#FFE36B", "#FFB347", "#FF5FB8", "#B26BFF", "#6FD6FF", "#2FB344", "#FE2C55", "#000000"];
  const ANH_MAX = 12 * 1024 * 1024;
  const LOAI_GO_CHU = (el) => el && (el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && !["range", "color", "checkbox", "radio", "button", "file"].includes(el.type)));

  const SV = () => window.StudioVe;
  const kep = (v, a, b) => Math.max(a, Math.min(b, v));
  const tron2 = (n) => Math.round(n * 100) / 100;
  const tron3 = (n) => Math.round(n * 1000) / 1000;
  const s1 = (n) => (Number(n) || 0).toFixed(1).replace(".", ",");
  const s2 = (n) => (Number(n) || 0).toFixed(2).replace(".", ",");
  const so = (n) => (FX.vu.so ? FX.vu.so(n) : String(n));
  const phanTram = (v) => `${Math.round(v * 100)}%`;

  function docTabNho() {
    try {
      const v = localStorage.getItem(KHOA_TAB);
      if (TAB.some((t) => t.ma === v)) return v;
    } catch {}
    return "chuyen";
  }
  function ghiTabNho(ma) {
    try {
      localStorage.setItem(KHOA_TAB, ma);
    } catch {}
  }

  // ------------------------------------------------------------------ bộ nhớ dùng lại giữa các lần mở (napLai)
  let tabNho = docTabNho();
  const anhCanh = new Map(); // url → { trang: "dang"|"xong"|"loi", src }
  let hangAnh = Promise.resolve(); // trích ảnh cảnh lần lượt (không làm nghẽn máy yếu)
  let mauNho = { khoa: "", anh: [null, null], dang: false }; // 2 khung mẫu cho ô xem thử
  const nhacNho = new Map(); // url → Promise<{ giay, beats }>
  const hatChuyen = new Map(); // id dự án → hạt "Tự chọn chuyển cảnh" đang dùng ("Phương án khác" = + 1)

  // Trạng thái của lần mở hiện tại (null khi trình sửa đóng)
  let p = null;

  function moiTrangThai(el, vs) {
    const du = vs.du;
    return {
      el,
      vs,
      ac: new AbortController(),
      tab: tabNho,
      boNghe: [],
      tuMinh: 0,
      henVe: 0,
      henBeat: 0,
      cuon: {},
      dungThu: [], // hàm dừng các ô xem thử preset
      truot: new Map(), // ma → { ap(x, v), hien(v), sau?() }
      kieuCam: "punch",
      moiN: 4,
      beat: { cua: null, trangThai: null, luot: 0 },
      tao: {
        kieu: "clip",
        moTa: "",
        giay: 5,
        nvChon: (du.taoThem?.nhanVat || []).slice(0, 3).map((n) => n.ten),
        nvMoi: null, // { ten, moTa, anhKey?, anhUrl? }
        taiAnh: null,
        dangGui: false,
      },
      ban: false, // có thay đổi ngoài chưa vẽ (đang gõ chữ trong bảng)
    };
  }

  const coPhu = () => (p?.vs?.du?.push?.length || 0) > 0;
  const cacTab = () => TAB.filter((t) => t.ma !== "phu" || coPhu());

  // ------------------------------------------------------------------ sửa edit (đánh dấu "từ mình" để khỏi vẽ lại chồng)
  function sua(fn, tam = false) {
    if (!p) return false;
    p.tuMinh++;
    try {
      return p.vs.doi(fn, { tam });
    } finally {
      p.tuMinh--;
    }
  }
  const T = () => p.vs.T();
  const tKet = () => p.vs.mocKet();
  // URL nhạc đang dùng: vu-sua-nhac.js biết cả nhạc mẫu đợt 3; bundle mới cũng biết (urlNhacDangDung có nhacMau).
  const urlNhac = () => {
    if (!p?.vs?.edit) return null;
    const f = FX.vuSuaNhac?.urlDangDung;
    return typeof f === "function" ? f(p.vs.du, p.vs.edit) : SV().urlNhacDangDung(p.vs.du, p.vs.edit);
  };

  function xemThu(tu) {
    p.vs.dung();
    p.vs.tua(Math.max(0, tu));
    p.vs.phat();
  }
  function nhayToi(g) {
    p.vs.dung();
    p.vs.tua(Math.max(0, g));
  }
  function xemPhanKet() {
    nhayToi(Math.min(T() - 0.05, tKet() + SV().giayChuyenKet(p.vs.edit) + 0.6));
  }
  function noiGanDauDoc() {
    const e = p.vs.edit;
    const moc = p.vs.moc();
    const tg = p.vs.dauDoc;
    let tot = 0;
    for (let i = 1; i < e.chuyen.length; i++) if (Math.abs(moc[i + 1] - tg) < Math.abs(moc[tot + 1] - tg)) tot = i;
    return tot;
  }

  // ------------------------------------------------------------------ khung + vẽ
  function dungKhung() {
    const el = p.el;
    const sig = { signal: p.ac.signal };
    el.innerHTML = `<nav class="vu-sua-tab" aria-label="Thư viện"></nav>
      <div class="vu-sua-thu-vien"><div class="vu-sua-tieu"></div><div class="vu-sua-cuon vu-tv-than"></div></div>`;
    el.addEventListener("click", khiBam, sig);
    el.addEventListener("input", khiNhap, sig);
    el.addEventListener("change", khiDoi, sig);
    el.addEventListener(
      "focusout",
      (ev) => {
        if (p && p.el === el && p.ban && !el.contains(ev.relatedTarget)) henVe();
      },
      sig,
    );
  }

  function veTab() {
    const nav = p.el.querySelector(".vu-sua-tab");
    if (!nav) return;
    if (!cacTab().some((t) => t.ma === p.tab)) p.tab = "chuyen";
    nav.innerHTML = cacTab()
      .map(
        (t) =>
          `<button type="button" class="vu-sua-tab-nut" data-tab="${t.ma}" aria-pressed="${t.ma === p.tab}" title="${thoat(t.tieu)}"><span class="vu-sua-bieu" aria-hidden="true">${t.bieu}</span>${thoat(t.chu)}</button>`,
      )
      .join("");
    p.el.querySelector(".vu-sua-tieu").textContent = TAB.find((t) => t.ma === p.tab)?.tieu || "";
  }

  function datTab(ma) {
    if (p.tab === ma) return;
    luuCuon();
    if (p.tab === "xuat") {
      // Rời tab Khung xuất: tắt chế độ kéo vùng hình trên khung xem.
      try {
        FX.vuSuaBoCuc?.dong?.();
      } catch {}
      if (p.vs.chon?.loai === "xuat") p.vs.chonMuc(null);
    }
    p.tab = ma;
    tabNho = ma;
    ghiTabNho(ma);
  }

  // Bí danh mã tab cho bên ngoài (timeline / bảng thuộc tính A12 gọi "ai").
  const BI_DANH_TAB = { ai: "tao", "tao-them": "tao", "am-thanh": "am", "lop-phu": "phu" };

  // Trả true khi đã mở được tab, false khi không (để bên gọi tự báo / tìm cách khác).
  // Nhận cả { kieuTao } lẫn { kieu } (A12 truyền { kieu }).
  function moTab(ma, { kieuTao, kieu } = {}) {
    ma = BI_DANH_TAB[ma] || ma;
    const kt = kieuTao || kieu;
    if (!p) {
      if (!TAB.some((t) => t.ma === ma)) return false;
      tabNho = ma;
      return true;
    }
    if (!cacTab().some((t) => t.ma === ma)) return false;
    if (kt && ["clip", "ket", "khung"].includes(kt) && (kt !== "khung" || p.vs?.du?.taoThem?.giaKhung != null)) p.tao.kieu = kt;
    datTab(ma);
    ve();
    // Khung xuất: chọn mục "xuat" → khung xem bật kéo vùng hình / khung, cột phải hiện bản rút gọn.
    if (ma === "xuat" && p.vs.chon?.loai !== "xuat") p.vs.chonMuc({ loai: "xuat" });
    return true;
  }

  function luuCuon() {
    const than = p?.el?.querySelector(".vu-tv-than");
    if (than) p.cuon[p.tab] = than.scrollTop;
  }

  function henVe() {
    if (!p || p.henVe) return;
    const ph = p;
    ph.henVe = requestAnimationFrame(() => {
      ph.henVe = 0;
      if (p !== ph) return;
      // Đang gõ trong một ô chữ của bảng: vẽ lại sẽ mất con trỏ — đợi rời ô (focusout).
      const f = document.activeElement;
      if (f && ph.el.contains(f) && LOAI_GO_CHU(f)) {
        ph.ban = true;
        return;
      }
      ve();
    });
  }

  function dungXemThu() {
    for (const d of p.dungThu) {
      try {
        d();
      } catch {}
    }
    p.dungThu = [];
  }

  function ve() {
    if (!p || !p.vs.edit || !p.el.isConnected) return;
    p.ban = false;
    if (p.henVe) {
      cancelAnimationFrame(p.henVe);
      p.henVe = 0;
    }
    luuCuon();
    dungXemThu();
    for (const v of p.el.querySelectorAll(".vu-tv-than video")) {
      try {
        v.pause();
      } catch {}
    }
    veTab();
    const than = p.el.querySelector(".vu-tv-than");
    p.truot = new Map();
    let html = "";
    try {
      html = NOI_DUNG[p.tab]();
    } catch (e) {
      console.warn("[vu-sua-thu-vien] vẽ tab", p.tab, e);
      html = `<div class="vu-sua-trong"><b>Không vẽ được bảng này</b><span>${thoat(e?.message || "lỗi không rõ")}</span></div>`;
    }
    than.innerHTML = html;
    if (p.tab === "xuat") moBoCuc(than);
    // Đợt 3 — móc: "Tên trên khung" (vu-hinh-ten.js) ở tab Chữ & khung, thêm nhanh + cắt nhạc (vu-sua-nhac.js) ở tab Âm thanh.
    try {
      const oTen = p.tab === "chu" ? than.querySelector("[data-vu-hinh-ten]") : null;
      if (oTen) FX.vuHinhTen?.ganSua?.(oTen, p.vs);
      const oNhac = p.tab === "am" ? than.querySelector("[data-vu-sua-nhac]") : null;
      if (oNhac) FX.vuSuaNhac?.gan?.(oNhac, p.vs);
    } catch (e) {
      console.warn("[vu-sua-thu-vien] móc đợt 3", p.tab, e);
    }
    than.scrollTop = p.cuon[p.tab] || 0;
    batXemThu(than);
    for (const img of than.querySelectorAll("img[data-anh-canh]")) ganAnhCanh(img);
    for (const v of than.querySelectorAll("video[data-tu-phat]")) v.play?.()?.catch?.(() => {});
    if (p.tab === "tao") capNhatTao();
  }

  // ------------------------------------------------------------------ ô xem thử preset (canvas nhỏ, StudioVe.xemThuPreset)
  function batXemThu(than) {
    for (const nut of than.querySelectorAll("[data-xem-loai]")) {
      const cv = nut.querySelector("canvas");
      if (!cv) continue;
      const xem =
        nut.dataset.xemLoai === "chuyen"
          ? { loai: "chuyen", kieu: nut.dataset.xemKieu, giay: Number(nut.dataset.xemGiay) || 0.8 }
          : { loai: "hieu-ung", kieu: nut.dataset.xemKieu };
      const chon = nut.getAttribute("aria-pressed") === "true";
      let dung = null;
      const chay = (c) => {
        try {
          dung?.();
        } catch {}
        try {
          dung = SV().xemThuPreset(cv, xem, mauNho.anh, c);
        } catch (e) {
          dung = null;
          console.warn("[vu-sua-thu-vien] xem thử", e);
        }
      };
      chay(chon);
      nut.addEventListener("pointerenter", () => chay(true));
      nut.addEventListener("pointerleave", () => chay(chon));
      nut.addEventListener("focus", () => chay(true));
      nut.addEventListener("blur", () => chay(chon));
      p.dungThu.push(() => dung?.());
    }
  }

  // Hai khung mẫu A / B lấy từ hai clip đầu của dự án (như web) — trích một lần, dùng lại sau napLai.
  function napAnhMau() {
    const vs = p.vs;
    const ds = [...new Set(vs.edit.doan.map((d) => vs.du.clip[d.clip]?.url).filter(Boolean))];
    if (!ds.length) return;
    const khoa = `${ds[0]}|${ds[1] ?? ds[0]}`;
    if (mauNho.khoa === khoa && (mauNho.anh[0] || mauNho.dang)) return;
    mauNho = { khoa, anh: [null, null], dang: true };
    const [a, b] = khoa.split("|");
    Promise.all([SV().trichKhung(a, 1.2, 180), SV().trichKhung(b, b !== a ? 1.2 : 4, 180)])
      .then((anh) => {
        if (mauNho.khoa !== khoa) return;
        mauNho.anh = anh;
        if (p && (p.tab === "chuyen" || p.tab === "hieu-ung")) henVe();
      })
      .catch(() => {})
      .finally(() => {
        if (mauNho.khoa === khoa) mauNho.dang = false;
      });
  }

  // Ảnh đại diện một cảnh (tab Cảnh): một khung gần đầu clip, lần lượt từng clip.
  function ganAnhCanh(img) {
    const url = img.dataset.anhCanh;
    const giay = Number(img.dataset.giay) || 2;
    const o = anhCanh.get(url);
    if (o?.trang === "xong") return void (img.src = o.src);
    if (o?.trang === "loi") return void img.closest(".vu-sua-o-hinh")?.classList.add("vu-tv-khong-anh");
    if (o?.trang === "dang") return;
    anhCanh.set(url, { trang: "dang" });
    hangAnh = hangAnh.then(async () => {
      try {
        const hen = new Promise((_, loi) => setTimeout(() => loi(new Error("quá giờ")), 15000));
        const cv = await Promise.race([SV().trichKhung(url, Math.min(1.2, giay * 0.4), 160), hen]);
        anhCanh.set(url, { trang: "xong", src: cv.toDataURL("image/jpeg", 0.7) });
      } catch {
        anhCanh.set(url, { trang: "loi" });
      }
      if (!p) return;
      for (const x of p.el.querySelectorAll("img[data-anh-canh]")) if (x.dataset.anhCanh === url) ganAnhCanh(x);
    });
  }

  // ------------------------------------------------------------------ mẫu HTML nhỏ dùng chung
  function truot(ma, { nhan, gt, min, max, buoc, hien, ap, sau, tat }) {
    const hi = Math.max(min, max);
    p.truot.set(ma, { ap, hien, sau });
    return `<div class="vu-sua-truong"><label for="vu-tv-${ma}">${thoat(nhan)}</label>
      <input id="vu-tv-${ma}" type="range" data-tv-truot="${ma}" min="${min}" max="${hi}" step="${buoc}" value="${kep(gt, min, hi)}"${tat ? " disabled" : ""}>
      <span class="vu-sua-so" data-tv-so="${ma}">${thoat(hien(gt))}</span></div>`;
  }
  // chu: HTML đã thoát sẵn.
  const congTac = (ma, chu, bat, tat = false) =>
    `<label class="vu-sua-bat vu-tv-cong"><input type="checkbox" data-tv-bat="${ma}"${bat ? " checked" : ""}${tat ? " disabled" : ""}><span>${chu}</span></label>`;
  const nhom = (ten, than) => `<div class="vu-sua-nhom"><div class="vu-sua-nhom-ten">${thoat(ten)}</div>${than}</div>`;
  // chu: HTML đã thoát sẵn.
  const goiY = (chu) => `<p class="vu-sua-goi-y">${chu}</p>`;

  function oPreset({ loai, kieu, giay, ten, phu, chon, tv, them = "" }) {
    return `<button type="button" class="vu-sua-o-chon vu-tv-preset" data-tv="${tv}" data-kieu="${thoat(kieu)}" ${them}
      data-xem-loai="${loai}" data-xem-kieu="${thoat(kieu)}" data-xem-giay="${giay ?? ""}" aria-pressed="${!!chon}" title="${thoat(ten)}">
      <span class="vu-sua-o-hinh"><canvas width="120" height="160"></canvas>${chon ? '<span class="vu-tv-dau" aria-hidden="true">✓</span>' : ""}</span>
      <span class="vu-tv-ten">${thoat(ten)}</span>${phu ? `<span class="vu-tv-phu">${thoat(phu)}</span>` : ""}</button>`;
  }

  // ==================================================================
  // 1. Cảnh
  // ==================================================================
  function bangCanh() {
    const { du, edit, chon } = p.vs;
    const ds = Object.entries(du.clip || {});
    const o = ds
      .map(([id, c]) => {
        const dung = edit.doan.filter((d) => d.clip === id).length;
        const ten = c.ten || (id.startsWith("them:") ? "Cảnh tạo thêm" : `Cảnh ${Number(id.split(":")[1]) + 1}`);
        return `<button type="button" class="vu-sua-o-chon vu-tv-canh" data-tv="chen" data-id="${thoat(id)}" title="Bấm để chèn sau clip đang chọn">
          <span class="vu-sua-o-hinh doc"><img alt="" data-anh-canh="${thoat(c.url)}" data-giay="${Number(c.giay) || 0}">
            <span class="vu-sua-o-nhan">${s1(c.giay)}s</span>${dung > 0 ? `<span class="vu-tv-dung">×${dung}</span>` : ""}<span class="vu-sua-o-them" aria-hidden="true">＋</span></span>
          <span class="vu-tv-ten">${thoat(ten)}</span></button>`;
      })
      .join("");
    const sau = chon?.loai === "doan" && Number.isInteger(chon.chiSo) ? `clip đang chọn (${chon.chiSo + 1})` : "clip ở đầu đọc";
    return `${ds.length ? `<div class="vu-sua-luoi">${o}</div>` : goiY("Dự án chưa có cảnh nào.")}
      <button type="button" class="vu-nut-vang vu-tv-nut-rong" data-tv="mo-tao" data-kieu="clip">✚ Tạo cảnh mới bằng AI</button>
      ${goiY(`Bấm một cảnh để chèn sau ${sau}. Mỗi video tối đa 12 đoạn, dài tối đa 30 giây.`)}`;
  }

  // ==================================================================
  // 2. Chuyển cảnh
  // ==================================================================
  function dichChuyen() {
    const { chon, edit } = p.vs;
    if (chon?.loai === "chuyen-ket") return "ket";
    if (chon?.loai === "chuyen" && Number.isInteger(chon.chiSo) && edit.chuyen[chon.chiSo]) return chon.chiSo;
    return edit.chuyen.length ? noiGanDauDoc() : "ket";
  }

  function truotChuyenKet() {
    const S = SV();
    const e = p.vs.edit;
    return truot("giay-chuyen-ket", {
      nhan: "Thời lượng",
      gt: S.giayChuyenKet(e),
      min: S.GIAY_CHUYEN_MIN,
      max: S.giayToiDaKet(e),
      buoc: 0.05,
      hien: (v) => `${s2(v)}s`,
      ap: (x, v) => void (x.ket.giayChuyen = tron2(v)),
    });
  }

  // ------------------------------------------------------------------ ✨ Tự chọn chuyển cảnh (chon-chuyen.ts qua StudioVe)
  const coTuChon = () => typeof SV()?.chonChuyenCanh === "function";
  function hatHt() {
    const id = p.vs.du?.id || "";
    if (!hatChuyen.has(id)) hatChuyen.set(id, typeof SV().hatTu === "function" ? SV().hatTu(String(id)) : 0);
    return hatChuyen.get(id);
  }
  // Chọn lại kiểu + thời lượng cho các điểm nối máy chọn (giữ điểm khách tự chọn). Không tách lại đoạn.
  // "Khách tự chọn" = điểm nối có HIỆU ỨNG mà không có tuDong. Cắt thẳng không đánh dấu là mặc định khi tách
  // clip / chèn cảnh, nên máy được chọn lại. Dự án chưa từng dùng máy chọn (bản dựng cũ: mọi điểm nối không có
  // tuDong) thì lần đầu máy chọn tất cả.
  function tuChonChuyen(khac) {
    const S = SV();
    const vs = p.vs;
    const e = vs.edit;
    if (!coTuChon() || !e.chuyen.length) return;
    const id = vs.du?.id || "";
    const hat = hatHt() + (khac ? 1 : 0);
    hatChuyen.set(id, hat);
    let kq;
    try {
      const daDungMay = e.chuyen.some((c) => c.tuDong);
      const chuyenCu = e.chuyen.map((c) => (c.kieu === "cat" && !c.tuDong ? { ...c, tuDong: true } : c));
      kq = S.chonChuyenCanh({ doan: e.doan, chuyenCu, phanTich: vs.du.phanTich || null, beats: e.beats || [], ketGiay: S.giayChuyenKet(e), hat, giuKhach: daDungMay, giuDoan: true });
    } catch (err) {
      console.warn("[vu-sua-thu-vien] tự chọn chuyển cảnh", err);
      return vs.thongBao("Không tự chọn được chuyển cảnh.", true);
    }
    const truoc = JSON.stringify(e.chuyen);
    if (JSON.stringify(kq.chuyen) === truoc) {
      const tuChon = e.chuyen.filter((c) => !c.tuDong).length;
      return vs.thongBao(
        tuChon === e.chuyen.length
          ? "Mọi điểm nối đều do bạn tự chọn — bấm “✨ Để máy chọn điểm này” ở cột phải để trả điểm nối cho máy."
          : khac
            ? "Không còn phương án khác cho dự án này."
            : "Máy giữ nguyên lựa chọn hiện tại.",
      );
    }
    if (sua((x) => void (x.chuyen = kq.chuyen.map((c) => ({ ...c }))))) {
      vs.thongBao(`✨ ${kq.tomTat}`);
      ve();
      const i = kq.chuyen.findIndex((c, j) => JSON.stringify(c) !== JSON.stringify(e.chuyen[j]));
      if (i >= 0) xemThu((vs.moc()[i + 1] ?? 0) - 0.6);
    }
  }
  function theTuChon() {
    const S = SV();
    const e = p.vs.edit;
    if (!coTuChon() || !e.chuyen.length) return "";
    const may = e.chuyen.filter((c) => c.tuDong).length;
    const tom = typeof S.tomTatChuyen === "function" ? S.tomTatChuyen(e.chuyen) : `${e.chuyen.length} điểm nối`;
    const phu =
      may === e.chuyen.length
        ? "Máy chọn tất cả theo kịch bản, cỡ cảnh và nhịp nhạc."
        : may
          ? `Máy chọn ${may}, bạn tự chọn ${e.chuyen.length - may} (được giữ nguyên khi tự chọn lại).`
          : "Chưa dùng máy chọn — bấm “Tự chọn lại” để máy phân tích mọi điểm nối.";
    return `<div class="vu-sua-the vu-tv-tu-chon">
      <div class="vu-tv-tu-chon-dau"><span class="vu-tv-tu-chon-bieu" aria-hidden="true">✨</span><div><b>Tự chọn chuyển cảnh</b><span>${thoat(tom)}</span></div></div>
      <p class="vu-tv-tu-chon-phu">${thoat(phu)} Không phải điểm nối nào cũng cần hiệu ứng — cắt thẳng giữ nhịp gọn.</p>
      <div class="vu-tv-hang"><button type="button" class="vu-nut-vang nho" data-tv="tu-chon">✨ Tự chọn lại</button><button type="button" class="phu nho" data-tv="phuong-an">⟳ Phương án khác</button></div>
    </div>`;
  }

  function bangChuyen() {
    const S = SV();
    const e = p.vs.edit;
    const dich = dichChuyen();
    const chips =
      e.chuyen
        .map(
          (c, i) =>
            `<button type="button" class="vu-tv-chip${c.tuDong ? " tu-dong" : ""}" data-tv="dich" data-dich="${i}" aria-pressed="${dich === i}" title="${thoat(`${S.CHUYEN_CANH[c.kieu]?.ten || c.kieu}${c.tuDong ? " · máy chọn" : ""}`)}">${c.tuDong ? '<span aria-hidden="true">✨</span>' : ""}${i + 1} → ${i + 2}</button>`,
        )
        .join("") + `<button type="button" class="vu-tv-chip" data-tv="dich" data-dich="ket" aria-pressed="${dich === "ket"}">★ Vào kết</button>`;
    let than = theTuChon() + `<div class="vu-tv-chips" role="group" aria-label="Điểm nối">${chips}</div>`;
    if (dich === "ket") {
      const luoi = Object.keys(S.CHUYEN_KET)
        .map((kk) => oPreset({ loai: "chuyen", kieu: kk, giay: S.CHUYEN_KET[kk].giay, ten: S.CHUYEN_KET[kk].ten, phu: `${s2(S.CHUYEN_KET[kk].giay)}s`, chon: e.ket.chuyen === kk, tv: "chuyen-ket" }))
        .join("");
      than += nhom("Chuyển vào phần kết", `<div class="vu-sua-luoi">${luoi}</div>`);
      than += `<div class="vu-sua-the">${truotChuyenKet()}<div class="vu-tv-hang"><button type="button" class="phu nho" data-tv="xem-ket">▶ Xem thử</button></div></div>`;
      than += goiY("Chuyển từ cảnh AI sang phần kết vinh danh. Kéo mép trái khối ★ trên dòng thời gian cũng đổi được thời lượng.");
      if (!e.chuyen.length) than += goiY("Video mới có một clip — tách clip (Ctrl/⌘+B) hoặc chèn thêm cảnh để có điểm nối giữa hai clip.");
      return than;
    }
    const c = e.chuyen[dich];
    for (const nh of Object.keys(S.NHOM_CHUYEN)) {
      const luoi = Object.keys(S.CHUYEN_CANH)
        .filter((kk) => S.CHUYEN_CANH[kk].nhom === nh)
        .map((kk) =>
          oPreset({
            loai: "chuyen",
            kieu: kk,
            giay: Math.max(0.3, c?.kieu === kk ? c.giay : S.CHUYEN_CANH[kk].giay),
            ten: S.CHUYEN_CANH[kk].ten,
            phu: kk === "cat" ? "tức thì" : `${s1(S.CHUYEN_CANH[kk].giay)}s`,
            chon: c?.kieu === kk,
            tv: "chuyen",
            them: `data-dich="${dich}"`,
          }),
        )
        .join("");
      than += nhom(S.NHOM_CHUYEN[nh], `<div class="vu-sua-luoi">${luoi}</div>`);
    }
    than += `<div class="vu-sua-the"><div class="vu-tv-the-tieu">Điểm nối ${dich + 1} → ${dich + 2}: <b>${thoat(c ? S.CHUYEN_CANH[c.kieu]?.ten || c.kieu : "")}</b></div>
      ${c?.tuDong ? `<div class="vu-tv-ly-do"><span aria-hidden="true">✨</span> Máy chọn: ${thoat(c.lyDo || "theo nội dung cảnh")}</div>` : c ? `<div class="vu-tv-ly-do khach">Bạn tự chọn kiểu này.</div>` : ""}
      ${truot("giay-chuyen", {
        nhan: "Thời lượng",
        gt: S.giayChuyen(c),
        min: S.GIAY_CHUYEN_MIN,
        max: S.giayToiDa(e, dich),
        buoc: 0.05,
        tat: c?.kieu === "cat",
        hien: (v) => (c?.kieu === "cat" ? "—" : `${s2(v)}s`),
        ap: (x, v) => {
          if (x.chuyen[dich] && x.chuyen[dich].kieu !== "cat") x.chuyen[dich].giay = tron2(v);
        },
      })}
      <div class="vu-tv-hang">
        <button type="button" class="phu nho" data-tv="xem-chuyen" data-dich="${dich}">▶ Xem thử</button>
        ${e.chuyen.length > 1 ? `<button type="button" class="phu nho" data-tv="ap-moi" data-dich="${dich}">Áp dụng cho mọi điểm nối</button>` : ""}
      </div></div>`;
    than += goiY("Rê chuột lên ô để xem thử. Bấm khối chuyển cảnh trên dòng thời gian để chọn điểm nối khác.");
    return than;
  }

  function datChuyen(i, kieu) {
    const S = SV();
    const cu = p.vs.edit.chuyen[i];
    if (!cu || !S.CHUYEN_CANH[kieu]) return;
    const giay = cu.kieu === kieu ? cu.giay : S.CHUYEN_CANH[kieu].giay;
    if (sua((x) => void (x.chuyen[i] = S.taoChuyen(kieu, Math.min(giay, S.giayToiDa(x, i)))))) {
      p.vs.chonMuc({ loai: "chuyen", chiSo: i });
      ve();
      xemThu((p.vs.moc()[i + 1] ?? 0) - 0.6);
    }
  }
  function datChuyenKet(kieu) {
    const S = SV();
    if (!S.CHUYEN_KET[kieu]) return;
    if (sua((x) => void ((x.ket.chuyen = kieu), (x.ket.giayChuyen = Math.min(S.CHUYEN_KET[kieu].giay, S.giayToiDaKet(x)))))) {
      ve();
      xemThu(tKet() - 0.8);
    }
  }

  // ==================================================================
  // 3. Hiệu ứng
  // ==================================================================
  function bangHieuUng() {
    const S = SV();
    const { edit: e, chon } = p.vs;
    const iSua = chon?.loai === "hieu-ung" && e.camera[chon.chiSo] ? chon.chiSo : null;
    const dangSua = iSua !== null ? e.camera[iSua] : null;
    let than = "";
    if (dangSua)
      than += `<div class="vu-sua-the vu-tv-dang-sua"><span>Đang sửa hiệu ứng <b>${thoat(S.CAMERA[dangSua.kieu]?.ten || dangSua.kieu)}</b> lúc ${s1(dangSua.luc)}s — bấm một ô để đổi kiểu.</span>
        <button type="button" class="phu nho" data-tv="bo-chon">Thêm mới</button></div>`;
    for (const nh of Object.keys(S.NHOM_HIEU_UNG)) {
      const luoi = Object.keys(S.CAMERA)
        .filter((kk) => S.CAMERA[kk].nhom === nh)
        .map((kk) => oPreset({ loai: "hieu-ung", kieu: kk, ten: S.CAMERA[kk].ten, chon: dangSua ? dangSua.kieu === kk : false, tv: "cam" }))
        .join("");
      than += nhom(S.NHOM_HIEU_UNG[nh], `<div class="vu-sua-luoi">${luoi}</div>`);
    }
    const beats = e.beats || [];
    const tk = tKet();
    if (!dangSua) {
      than += `<div class="vu-sua-the">
        <div class="vu-tv-the-tieu">Bấm một ô để thêm tại <b data-tv-dau-doc>${s1(p.vs.dauDoc)}</b>s, hoặc rải theo nhịp nhạc:</div>
        <div class="vu-tv-hang">
          <select data-tv-chon="moi-n" aria-label="Khoảng beat">${[1, 2, 4, 8].map((n) => `<option value="${n}"${p.moiN === n ? " selected" : ""}>mỗi ${n} beat</option>`).join("")}</select>
          <button type="button" class="phu nho" data-tv="rai"${beats.length ? "" : " disabled"}>♫ Rải ${thoat(S.CAMERA[p.kieuCam]?.ten || "")}</button>
        </div>
        ${e.camera.length ? `<div class="vu-tv-hang"><button type="button" class="vu-sua-nut-cu nguy" data-tv="xoa-cam">Xoá hết hiệu ứng (${e.camera.length})</button></div>` : ""}
      </div>`;
    }
    const chuBeat =
      p.beat.trangThai ?? (beats.length ? `${beats.filter((b) => b <= tk).length} beat trong cảnh AI — vạch vàng trên rãnh âm thanh.` : urlNhac() ? "Chưa có beat của nhạc." : "Không có nhạc để rải theo beat.");
    than += goiY(`${thoat(chuBeat)} Hiệu ứng chạy liên tục suốt khối như CapCut — kéo mép phải khối trên dòng thời gian để đổi độ dài; cường độ chỉnh ở cột phải.`);
    return than;
  }

  function themCamera(kieu) {
    const S = SV();
    const e = p.vs.edit;
    const luc = tron2(p.vs.dauDoc);
    if (luc >= tKet() - 0.2) return p.vs.thongBao("Hiệu ứng chỉ đặt trong cảnh AI — kéo đầu đọc về trước phần kết.", true);
    if (e.camera.length >= 60) return p.vs.thongBao("Tối đa 60 hiệu ứng.", true);
    let i = -1;
    const ok = sua((x) => {
      x.camera.push({ luc, kieu, dai: tron2(Math.max(0.15, Math.min(S.CAMERA[kieu].them, S.mocKet(x) - luc))) });
      x.camera.sort((a, b) => a.luc - b.luc);
      i = x.camera.findIndex((c) => c.luc === luc && c.kieu === kieu);
    });
    if (ok) {
      p.vs.chonMuc({ loai: "hieu-ung", chiSo: i });
      ve();
    }
  }

  function bamCam(kk) {
    const S = SV();
    if (!S.CAMERA[kk]) return;
    p.kieuCam = kk;
    const { chon, edit } = p.vs;
    if (chon?.loai === "hieu-ung" && edit.camera[chon.chiSo]) {
      const i = chon.chiSo;
      const luc = edit.camera[i].luc;
      const ok = sua((x) => {
        x.camera[i].kieu = kk;
        delete x.camera[i].cuong; // về cường độ mặc định của kiểu mới (như web)
      });
      if (ok) {
        ve();
        xemThu(luc - 0.3);
      }
    } else themCamera(kk);
  }

  function raiTheoBeat(nut) {
    const S = SV();
    const kieu = p.kieuCam;
    const lam = () => {
      if (!p) return;
      const beats = p.vs.edit.beats || [];
      const ok = sua((x) => {
        x.camera = beats
          .filter((_, i) => i % p.moiN === 0)
          .filter((b) => b > 0.3 && b < S.mocKet(x) - 0.3)
          .slice(0, 60)
          .map((luc) => ({ luc, kieu, dai: S.CAMERA[kieu].lien ? 0.6 : S.CAMERA[kieu].them }));
      });
      if (ok) {
        p.vs.chonMuc(null);
        p.vs.thongBao(`Đã rải ${p.vs.edit.camera.length} hiệu ứng theo beat`);
        ve();
      }
    };
    if (p.vs.edit.camera.length) FX.haiLan(nut, `Thay ${p.vs.edit.camera.length} hiệu ứng hiện có?`, lam);
    else lam();
  }

  // ==================================================================
  // 4. Lớp phủ
  // ==================================================================
  function bangPush() {
    const du = p.vs.du;
    if (!du.push?.length) return goiY("Mẫu này chưa có lớp phủ.");
    const o = du.push
      .map(
        (x, i) => `<button type="button" class="vu-sua-o-chon" data-tv="push" data-i="${i}" title="Chèn tại đầu đọc">
        <span class="vu-sua-o-hinh vu-o-co"><video src="${thoat(x.url)}" muted loop playsinline preload="metadata" data-tu-phat class="vu-tv-vua"></video><span class="vu-sua-o-them" aria-hidden="true">＋</span></span>
        <span class="vu-tv-ten">${thoat(x.ten || "Lớp phủ")}</span>${x.giay ? `<span class="vu-tv-phu">${s1(x.giay)}s</span>` : ""}</button>`,
      )
      .join("");
    return `<div class="vu-sua-luoi">${o}</div>${goiY(`Bấm để chèn tại đầu đọc (<b data-tv-dau-doc>${s1(p.vs.dauDoc)}</b>s). Trên dòng thời gian kéo thân khối để dời, kéo mép phải để kéo dài (tự lặp).`)}`;
  }
  function themPush(i) {
    const x0 = p.vs.du.push?.[i];
    if (!x0) return;
    const e = p.vs.edit;
    if (e.push.length >= 20) return p.vs.thongBao("Tối đa 20 lớp phủ.", true);
    const luc = tron2(p.vs.dauDoc);
    if (luc >= T() - 0.2) return p.vs.thongBao("Đầu đọc đang ở cuối video — kéo về trước rồi chèn.", true);
    let k = -1;
    const ok = sua((x) => {
      x.push.push({ key: x0.key, luc });
      x.push.sort((a, b) => a.luc - b.luc);
      k = x.push.findIndex((q) => q.luc === luc && q.key === x0.key);
    });
    if (ok) {
      p.vs.chonMuc({ loai: "push", chiSo: k });
      ve();
    }
  }

  // ==================================================================
  // 5. Chữ & khung
  // ==================================================================
  const cumKieu = () => SV().kieuCum(p.vs.du?.boCuc || "KIN_MAN", !!p.vs.du?.cum);
  const suaChu = (f, tam = false) => {
    const ht = p.vs.chuHt();
    return sua((x) => void f((x.chu = { ...(x.chu ?? ht) })), tam);
  };

  function bangChuKhung() {
    const S = SV();
    const { du, chon } = p.vs;
    const c = p.vs.chuHt();
    const k = p.vs.khungHt();
    const nut = `<div class="vu-tv-hang">
      <button type="button" class="phu nho${chon?.loai === "chu" ? " vu-tv-dang" : ""}" data-tv="chon-chu">Aa Chọn chữ tên</button>
      <button type="button" class="phu nho${chon?.loai === "khung" ? " vu-tv-dang" : ""}" data-tv="chon-khung">▣ Chọn khung</button>
      <button type="button" class="phu nho" data-tv="${c.bat ? "an-chu" : "hien-chu"}">${c.bat ? "Ẩn chữ" : "Hiện chữ"}</button></div>`;
    // maxlength đếm đơn vị UTF-16 (emoji / chữ toán học dài 2–11 đơn vị) — số ký tự thật cắt ở khiNhap.
    const noiDung =
      `<input type="text" class="vu-tv-o-chu" data-tv-chu="noi-dung" maxlength="160" value="${thoat(c.noiDung)}" aria-label="Chữ tên" placeholder="Tên người được vinh danh" spellcheck="false">`;
    const kieu = Object.entries(S.KIEU_CHU)
      .map(([ma, kc]) => {
        const ph = S.phongCua(kc.font);
        const style = `font-family:${ph.family};font-weight:${ph.nang};background-image:linear-gradient(${kc.mau1},${kc.mau2});-webkit-text-stroke:1px ${kc.vien};${kc.sang ? `filter:drop-shadow(0 0 6px ${kc.sang});` : ""}`;
        return `<button type="button" class="vu-sua-o-chon vu-tv-kieu-chu" data-tv="kieu-chu" data-ma="${thoat(ma)}" aria-pressed="${c.kieu === ma}">
          <span class="vu-tv-kieu-mau" style="${thoat(style)}">Tên</span><span class="vu-tv-phu">${thoat(kc.ten)}</span></button>`;
      })
      .join("");
    const phong = Object.entries(S.PHONG_CHU)
      .map(([ma, ph]) => `<button type="button" class="vu-tv-phong" data-tv="phong" data-ma="${thoat(ma)}" aria-pressed="${c.font === ma}" style="${thoat(`font-family:${ph.family};font-weight:${ph.nang}`)}">${thoat(ph.ten)}</button>`)
      .join("");
    const oMau = (nhan, truong) =>
      `<label class="vu-tv-mau"><input type="color" data-tv-mau="${truong}" value="${thoat(String(c[truong] || "#ffffff").toLowerCase())}">${thoat(nhan)}</label>`;
    const nhanh = MAU_NHANH.map(
      (m) => `<button type="button" data-tv="mau-nhanh" data-mau="${m}" style="background:${m}" aria-label="Màu ${m}" class="${String(c.mau1).toUpperCase() === m && String(c.mau2).toUpperCase() === m ? "dang" : ""}"></button>`,
    ).join("");
    const tatKhung = k.nguon === "khong";
    const chuMoi = (x) => ({ ...(x.chu ?? c) });
    const khungMoi = (x) => ({ ...(x.khung ?? k) });
    const coChu = truot("co-chu", { nhan: "Cỡ chữ", gt: c.co, min: 0.3, max: 2.5, buoc: 0.02, hien: phanTram, ap: (x, v) => void (x.chu = { ...chuMoi(x), co: tron2(v) }) });
    const viTriChu =
      truot("chu-x", { nhan: "Ngang", gt: c.x, min: 0, max: 1, buoc: 0.005, hien: phanTram, ap: (x, v) => void (x.chu = { ...chuMoi(x), x: tron3(v) }) }) +
      truot("chu-y", { nhan: "Dọc", gt: c.y, min: 0, max: 1, buoc: 0.005, hien: phanTram, ap: (x, v) => void (x.chu = { ...chuMoi(x), y: tron3(v) }) });
    const coKhung = truot("co-khung", { nhan: "Cỡ khung", gt: k.co, min: 0.4, max: 1.8, buoc: 0.02, hien: phanTram, tat: tatKhung, ap: (x, v) => void (x.khung = { ...khungMoi(x), co: tron2(v) }) });
    // Khung + ảnh đại diện luôn ở giữa theo chiều ngang (bo-cuc-xuat.ts doiCumY) — chỉ chỉnh lên / xuống.
    const viTriKhung = truot("khung-y", {
      nhan: "Lên / xuống",
      gt: k.y,
      min: 0,
      max: 1,
      buoc: 0.005,
      hien: phanTram,
      tat: tatKhung,
      ap: (x, v) => {
        if (typeof S.doiCumY === "function") S.doiCumY(x, tron3(v), cumKieu());
        else x.khung = { ...khungMoi(x), x: 0.5, y: tron3(v) };
      },
    });
    const oKhung = (nhan, anh, dang, tv, them = "") =>
      `<button type="button" class="vu-tv-khung" data-tv="${tv}" ${them} aria-pressed="${dang}" title="${thoat(nhan)}">
        <span class="vu-tv-khung-hinh vu-o-co">${anh ? `<img src="${thoat(anh)}" alt="" loading="lazy">` : '<span class="vu-tv-khong">⊘</span>'}</span>
        <span class="vu-tv-phu">${thoat(nhan)}</span></button>`;
    const khung =
      oKhung(du.cum ? "Khung của mẫu" : "Khung AI", du.cum ?? du.khung, k.nguon === "mac-dinh", "khung-mac-dinh") +
      oKhung("Không khung", null, k.nguon === "khong", "khung-khong") +
      (du.thuVienKhung || []).map((kk) => oKhung(kk.ten, kk.url, k.nguon === "mau" && k.mauId === kk.id, "khung-mau", `data-id="${thoat(kk.id)}"`)).join("");
    const nhomKhung = nhom("Khung vinh danh", `<div data-vu-hinh-ten></div><div class="vu-tv-khung-ds">${khung}</div>${coKhung}${viTriKhung}${goiY("Khung và ảnh đại diện luôn nằm giữa theo chiều ngang; chữ tên dời theo khung.")}`);
    // Tên do AI vẽ trong ảnh khung (khungTen có = khung AI) mà chữ phủ riêng đang ẩn → đưa "Tên trên khung" lên đầu,
    // kẻo khách sửa ô "Nội dung" của chữ phủ (đang ẩn) mà không thấy gì đổi. Đổi tên = "✨ Vẽ lại tên bằng AI".
    const tenTrenKhung = !!du.khungTen && !c.bat;
    return `${nut}
      ${tenTrenKhung ? nhomKhung : ""}
      ${nhom(tenTrenKhung ? "Chữ phủ riêng · đang ẩn" : "Nội dung", noiDung)}
      ${nhom("Kiểu chữ", `<div class="vu-sua-luoi">${kieu}</div>`)}
      ${nhom("Phông", `<div class="vu-tv-phong-ds">${phong}</div>`)}
      ${nhom("Màu", `<div class="vu-tv-hang">${oMau("Màu trên", "mau1")}${oMau("Màu dưới", "mau2")}${oMau("Viền", "vien")}</div><div class="vu-sua-mau-o vu-tv-mau-nhanh">${nhanh}</div>`)}
      ${nhom("Cỡ & vị trí chữ", coChu + viTriChu)}
      ${tenTrenKhung ? "" : nhomKhung}
      ${goiY(`${(du.thuVienKhung || []).length ? "Khung thư viện tự ghép ảnh đại diện vào ô tròn; tên vẽ bằng chữ tuỳ biến." : "Thư viện khung đang trống."} Kéo chữ / khung trực tiếp trên khung xem để dời chỗ.`)}`;
  }

  function moChuKhung() {
    p.vs.dung();
    if (!p.vs.edit.chu?.bat) suaChu((c) => void (c.bat = true));
    p.vs.chonMuc({ loai: "chu" });
    xemPhanKet();
    ve();
  }
  function chonKhung(nguon, mauId) {
    const ht = p.vs.khungHt();
    const htChu = p.vs.chuHt();
    const ok = sua((x) => {
      const k = { ...(x.khung ?? ht), nguon };
      if (mauId) k.mauId = String(mauId).slice(0, 40);
      else delete k.mauId;
      x.khung = k;
      // Khung thư viện không có chữ → bật chữ tuỳ biến cho tên hiện ra (như web).
      if (nguon === "mau" && !x.chu?.bat) x.chu = { ...(x.chu ?? htChu), bat: true };
    });
    if (ok) {
      p.vs.chonMuc(nguon === "khong" ? null : { loai: "khung" });
      xemPhanKet();
      ve();
    }
  }

  // ==================================================================
  // 6. Âm thanh (+ dò beat)
  // ==================================================================
  function giaiMaNhac(url) {
    if (nhacNho.has(url)) return nhacNho.get(url);
    const pr = (async () => {
      // Dùng chung bản giải mã với hộp cắt nhạc / sóng mini (vu-sua-nhac.js) — một bài chỉ giải mã một lần.
      if (typeof FX.vuSuaNhac?.giaiMa === "function") {
        const buf = await FX.vuSuaNhac.giaiMa(url);
        return { giay: buf.duration, beats: SV().doBeat(buf) };
      }
      const r = await fetch(url);
      if (!r.ok) throw new Error("Không tải được nhạc (" + r.status + ").");
      const ab = await r.arrayBuffer();
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      try {
        const buf = await ctx.decodeAudioData(ab);
        return { giay: buf.duration, beats: SV().doBeat(buf) };
      } finally {
        try {
          ctx.close()?.catch?.(() => {});
        } catch {}
      }
    })();
    nhacNho.set(url, pr);
    pr.catch(() => nhacNho.delete(url)); // lỗi → lần sau thử lại
    return pr;
  }

  // Beat (giây trên dòng thời gian video) theo nhạc đang dùng + giây bắt đầu. Gọi sau mỗi lần edit đổi (hoãn 300 ms).
  function dongBoBeat({ ep = false } = {}) {
    if (!p || !p.vs.edit) return;
    const url = urlNhac();
    const tu = p.vs.edit.nhac?.tu ?? 0;
    if (!url) {
      if (p.beat.trangThai) {
        p.beat.trangThai = null;
        veNeuTab("hieu-ung", "am");
      }
      p.beat.cua = null;
      return;
    }
    const khoa = `${url}|${tu}`;
    if (!ep && p.beat.cua === khoa) return;
    p.beat.cua = khoa;
    const luot = ++p.beat.luot;
    const ph = p;
    ph.beat.trangThai = "Đang dò beat của nhạc…";
    veNeuTab("hieu-ung", "am");
    giaiMaNhac(url)
      .then((kq) => {
        if (p !== ph || ph.beat.luot !== luot) return;
        ph.beat.trangThai = null;
        ph.vs.datBeats(SV().beatTheoVideo(kq.beats, tu));
        veNeuTab("hieu-ung", "am");
      })
      .catch(() => {
        if (p !== ph || ph.beat.luot !== luot) return;
        ph.beat.trangThai = "Không dò được beat — vẫn thêm hiệu ứng bằng tay được.";
        veNeuTab("hieu-ung", "am");
      });
  }
  function henDongBoBeat() {
    if (!p) return;
    clearTimeout(p.henBeat);
    const ph = p;
    ph.henBeat = setTimeout(() => p === ph && dongBoBeat(), 300);
  }
  function veNeuTab(...ds) {
    if (p && ds.includes(p.tab)) henVe();
  }

  function bangAm() {
    const { du, edit: e } = p.vs;
    const url = urlNhac();
    // Đợt 3 — thêm nhanh nhạc, nguồn nhạc (kể cả nhạc mẫu không bản quyền), "✂ Cắt & chỉnh nhạc" (thay thanh
    // "Bắt đầu từ" cũ) và "🔊 Tiếng clip AI": vu-sua-nhac.js vẽ vào khối này sau mỗi lần tab vẽ lại.
    let chinh = "";
    if (url) {
      chinh += congTac("nhac-bat", "Bật nhạc", e.nhac.bat);
      chinh += truot("am-luong", {
        nhan: "Âm lượng",
        gt: e.nhac.amLuong,
        min: 0,
        max: 1,
        buoc: 0.05,
        tat: !e.nhac.bat,
        hien: phanTram,
        ap: (x, v) => void (x.nhac.amLuong = tron2(v)),
      });
    } else chinh += goiY("Mẫu này chưa có nhạc — thả tệp nhạc của bạn hoặc chọn nhạc mẫu ở trên.");
    const sfx = du.sfx?.length ? ` (${du.sfx.map((s) => s.ten).join(", ")})` : "";
    chinh += congTac("sfx", `Âm hiệu ứng${thoat(sfx)}`, e.sfx, !du.sfx?.length);
    const beats = e.beats || [];
    const chuBeat = p.beat.trangThai ?? (url ? (beats.length ? `${beats.length} beat — dùng để rải hiệu ứng (tab Hiệu ứng).` : "Chưa có beat.") : "Không có nhạc để dò beat.");
    chinh += `<div class="vu-tv-hang vu-tv-beat"><span>${thoat(chuBeat)}</span>${url ? `<button type="button" class="phu nho" data-tv="do-beat"${p.beat.trangThai?.startsWith("Đang") ? " disabled" : ""}>↻ Dò lại beat</button>` : ""}</div>`;
    return `<div data-vu-sua-nhac></div>${nhom("Chỉnh", chinh)}${goiY("Chỉ dùng nhạc bạn có quyền sử dụng — video xuất ra sẽ phát công khai trên live. Nhạc mẫu ở trên do máy tự tổng hợp, dùng tự do.")}`;
  }

  // ==================================================================
  // 7. Phần kết
  // ==================================================================
  function bangKet() {
    const S = SV();
    const { du, edit: e } = p.vs;
    const chips = Object.keys(S.CHUYEN_KET)
      .map((kk) => `<button type="button" class="vu-tv-chip" data-tv="chuyen-ket" data-kieu="${kk}" aria-pressed="${e.ket.chuyen === kk}">${thoat(S.CHUYEN_KET[kk].ten)}</button>`)
      .join("");
    const coKhungAi = du.taoThem?.giaKhung !== null && du.taoThem?.giaKhung !== undefined;
    return `${truot("dai-ket", {
      nhan: "Dài phần kết",
      gt: e.ket.giay,
      min: 4,
      max: 12,
      buoc: 0.5,
      hien: (v) => `${s1(v)} giây`,
      ap: (x, v) => void (x.ket.giay = Math.max(4, Math.min(v, 12, 30 - S.mocKet(x)))),
    })}
      ${nhom("Chuyển vào phần kết", `<div class="vu-tv-chips">${chips}</div>${truotChuyenKet()}`)}
      ${nhom("Tuỳ chọn", congTac("loc-mau", "Lọc màu rực (Pure Joy)", e.locMau) + congTac("nhan-ai", 'Nhãn "AI" góc trên trái <span class="vu-tv-mo">(nên bật)</span>', e.nhanAi))}
      <div class="vu-tv-hang">
        <button type="button" class="phu nho" data-tv="xem-ket">▶ Xem phần kết</button>
        <button type="button" class="phu nho" data-tv="mo-tao" data-kieu="ket">✚ Làm lại đoạn kết bằng AI</button>
        ${coKhungAi ? '<button type="button" class="phu nho" data-tv="mo-tao" data-kieu="khung">✎ Sửa khung vinh danh bằng AI</button>' : ""}
      </div>
      ${goiY("Phần kết là đoạn lặp vinh danh cuối video (khung + tên). Khung và chữ tên chỉnh ở tab Chữ &amp; khung.")}`;
  }

  // ==================================================================
  // 8. Tạo bằng AI
  // ==================================================================
  function viHt() {
    const v = FX.taiKhoan?.lay?.()?.vi?.soDu;
    return typeof v === "number" ? v : Number(p.vs.du.taoThem?.viKc) || 0;
  }
  function giaTao() {
    const tt = p.vs.du.taoThem || {};
    const t = p.tao;
    if (t.kieu === "clip") return t.giay * (Number(tt.giaGiay) || 0) + (t.nvMoi ? Number(tt.giaNhanVatMoi) || 0 : 0);
    if (t.kieu === "ket") return Number(tt.giaKet) || 0;
    return Number(tt.giaKhung) || 0;
  }

  function bangTao() {
    const { du, chon } = p.vs;
    const tt = du.taoThem || {};
    const t = p.tao;
    const coKhung = tt.giaKhung !== null && tt.giaKhung !== undefined;
    if (t.kieu === "khung" && !coKhung) t.kieu = "clip";
    const loai = [["clip", "✚ Cảnh mới"], ["ket", "↻ Đoạn kết"], ...(coKhung ? [["khung", "✎ Khung vinh danh"]] : [])]
      .map(([kk, chu]) => `<button type="button" class="vu-tv-chip" data-tv="kieu-tao" data-kieu="${kk}" aria-pressed="${t.kieu === kk}">${chu}</button>`)
      .join("");
    const nhanMoTa = t.kieu === "clip" ? "Cảnh mới muốn AI dựng (cùng nhân vật, bối cảnh storyboard):" : t.kieu === "ket" ? "Chuyển động bạn muốn ở đoạn kết lặp:" : "Muốn sửa gì ở khung vinh danh:";
    const goiYMoTa =
      t.kieu === "clip"
        ? "vd: hai bạn cùng thổi nến bánh sinh nhật, máy quay vòng chậm quanh hai bạn"
        : t.kieu === "ket"
          ? "vd: hai bạn vẫy tay chào, máy đẩy chậm vào, cánh hoa bay"
          : "vd: đổi màu khung sang tím ánh kim, chữ tên to hơn";
    let than = "";
    if (p.vs.dangTaoThem())
      than += `<div class="vu-sua-the vu-tv-dang-tao"><span class="vu-quay" aria-hidden="true"></span><span><b>AI đang tạo thêm</b> — xong sẽ tự nạp lại trình sửa. Đợi xong rồi gửi yêu cầu mới.</span></div>`;
    than += `<div class="vu-tv-chips">${loai}</div>
      <label class="vu-tv-nhan-o" for="vu-tv-mo-ta">${thoat(nhanMoTa)}</label>
      <textarea id="vu-tv-mo-ta" class="vu-tv-mo-ta" data-tv-tao="moTa" rows="3" maxlength="600" placeholder="${thoat(goiYMoTa)}">${thoat(t.moTa)}</textarea>`;
    if (t.kieu === "clip") {
      than += `<div class="vu-sua-truong"><label for="vu-tv-giay-tao">Dài</label><input id="vu-tv-giay-tao" type="range" data-tv-tao="giay" min="3" max="10" step="1" value="${t.giay}"><span class="vu-sua-so" data-tv-so-tao>${t.giay}s</span></div>`;
      const nv = (tt.nhanVat || [])
        .map((n, i) => {
          const dang = t.nvChon.includes(n.ten);
          const day = !dang && t.nvChon.length + (t.nvMoi ? 1 : 0) >= 3;
          return `<button type="button" class="vu-tv-nv" data-tv="nv" data-i="${i}" aria-pressed="${dang}"${day ? ' disabled title="Đã đủ 3 nhân vật"' : ""}>
            ${n.url ? `<img src="${thoat(n.url)}" alt="" loading="lazy">` : '<span class="vu-tv-nv-trong">?</span>'}<span>${thoat(n.ten)}</span></button>`;
        })
        .join("");
      const nutMoi = !t.nvMoi
        ? `<button type="button" class="vu-tv-nv vu-tv-nv-them" data-tv="nv-moi"${t.nvChon.length >= 3 ? ' disabled title="Bỏ chọn bớt một nhân vật"' : ""}><span class="vu-tv-nv-trong">＋</span><span>Nhân vật mới</span></button>`
        : "";
      than += nhom("Nhân vật trong cảnh · tối đa 3", `<div class="vu-tv-nv-ds">${nv}${nutMoi}</div>`);
      if (t.nvMoi) {
        const dangTaiAnh = !!t.taiAnh?.startsWith("Đang");
        than += `<div class="vu-sua-the vu-tv-nv-moi">
          <div class="vu-tv-the-tieu vu-tv-hang-giua"><span>Nhân vật mới · +${so(Number(tt.giaNhanVatMoi) || 0)} KC</span><button type="button" class="vu-sua-nut-cu" data-tv="bo-nv-moi" aria-label="Bỏ nhân vật mới">✕</button></div>
          <div class="vu-tv-nv-moi-than">
            <label class="vu-tv-nv-anh" title="Ảnh tham chiếu (tuỳ chọn)">${t.nvMoi.anhUrl ? `<img src="${thoat(t.nvMoi.anhUrl)}" alt="">` : "<span>⬆<br>Ảnh</span>"}
              <input type="file" data-tv-tep="anh-nv" accept="${FX.vu.KIEU_ANH}" hidden${dangTaiAnh ? " disabled" : ""}></label>
            <div class="vu-tv-nv-moi-o">
              <input type="text" data-tv-tao="nvTen" maxlength="40" placeholder="Tên nhân vật (vd: Bé Mèo)" value="${thoat(t.nvMoi.ten)}" aria-label="Tên nhân vật mới">
              <input type="text" data-tv-tao="nvMoTa" maxlength="300" placeholder="Mô tả ngắn: tóc, trang phục, dáng…" value="${thoat(t.nvMoi.moTa)}" aria-label="Mô tả nhân vật mới">
            </div>
          </div>
          ${t.taiAnh ? `<p class="${dangTaiAnh ? "vu-sua-goi-y" : "vu-tv-loi"}">${thoat(t.taiAnh)}</p>` : ""}
          ${goiY("AI vẽ bảng nhân vật theo phong cách của dự án rồi dùng ngay cho cảnh này — không cần duyệt riêng.")}
        </div>`;
      }
    }
    const moTaKieu =
      t.kieu === "clip"
        ? `Cảnh mới chèn sau ${chon?.loai === "doan" && Number.isInteger(chon.chiSo) ? `clip đang chọn (${chon.chiSo + 1})` : "clip ở đầu đọc"}. AI dựng mất khoảng 1–3 phút.`
        : t.kieu === "ket"
          ? "Thay đoạn kết lặp hiện tại (vẫn từ Hero Poster)."
          : "Vẽ lại khung theo tông storyboard, giữ ảnh đại diện thật trong ô tròn.";
    than += goiY(thoat(moTaKieu));
    than += `<div class="vu-tv-gui">
      <div class="vu-tv-gia"><b data-tv-gia></b> <span>KC</span><div class="vu-tv-vi" data-tv-vi></div></div>
      <button type="button" class="vu-nut-vang" data-tv="gui-tao">Tạo bằng AI</button></div>
      <div class="vu-tv-thieu" data-tv-thieu hidden><button type="button" class="vu-lien-ket" data-tv="nap-kc">Thiếu KC — nạp thêm</button></div>`;
    if (du.them?.length) {
      const ds = du.them
        .map(
          (c) => `<button type="button" class="vu-tv-them" data-tv="chen" data-id="${thoat(c.id)}" title="Bấm để chèn">
          <video src="${thoat(c.url)}#t=0.5" muted playsinline preload="metadata"></video><span>${s1(c.giay)}s · ${thoat(c.moTa || "")}</span></button>`,
        )
        .join("");
      than += nhom("Cảnh đã tạo thêm — bấm để chèn", `<div class="vu-tv-them-ds">${ds}</div>`);
    }
    return than;
  }

  // Cập nhật giá / ví / trạng thái nút gửi mà không vẽ lại cả bảng (đang gõ mô tả).
  function capNhatTao() {
    if (!p || p.tab !== "tao") return;
    const q = (s) => p.el.querySelector(s);
    const gia = giaTao();
    const vi = viHt();
    const t = p.tao;
    const thieu = gia > vi;
    const o = q("[data-tv-gia]");
    if (o) o.textContent = so(gia);
    const oVi = q("[data-tv-vi]");
    if (oVi) {
      oVi.textContent = `Ví: ${so(vi)} KC · tự hoàn nếu AI lỗi`;
      oVi.classList.toggle("vu-tv-loi", thieu);
    }
    const thieuEl = q("[data-tv-thieu]");
    if (thieuEl) thieuEl.hidden = !thieu;
    const nut = q('[data-tv="gui-tao"]');
    if (nut && nut.dataset.cho !== "1") {
      let lyDo = "";
      if (p.vs.dangTaoThem()) lyDo = "AI đang tạo thêm — đợi xong đã";
      else if (t.dangGui) lyDo = "Đang gửi…";
      else if (t.moTa.trim().length < 3) lyDo = "Mô tả ít nhất 3 ký tự";
      else if (t.kieu === "clip" && t.nvMoi && !t.nvMoi.ten.trim()) lyDo = "Đặt tên nhân vật mới";
      else if (t.kieu === "clip" && t.taiAnh?.startsWith("Đang")) lyDo = "Đợi tải ảnh xong";
      else if (thieu) lyDo = "Ví không đủ KC";
      nut.disabled = !!lyDo;
      nut.title = lyDo || `Trừ ${so(gia)} KC — bấm hai lần để xác nhận`;
      nut.textContent = t.dangGui ? "Đang gửi…" : "Tạo bằng AI";
    }
  }

  async function guiTao() {
    if (!p) return;
    const vs = p.vs;
    const t = p.tao;
    if (t.dangGui || vs.dangTaoThem()) return;
    const ban = vs.banGui();
    const loi = vs.kiem(ban);
    if (loi) return vs.thongBao("Bản sửa đang lỗi, chưa gửi được: " + loi, true);
    const body = { hanhDong: "tao-them", loai: t.kieu, moTa: t.moTa.trim().slice(0, 600), edit: ban };
    if (t.kieu === "clip") {
      body.giay = t.giay;
      body.chenSau = kep(vs.chon?.loai === "doan" && Number.isInteger(vs.chon.chiSo) ? vs.chon.chiSo : vs.doanTaiDauDoc(), -1, 20);
      const nv = t.nvChon.slice(0, t.nvMoi ? 2 : 3);
      if (nv.length) body.nhanVat = nv;
      if (t.nvMoi?.ten.trim())
        body.nhanVatMoi = {
          ten: t.nvMoi.ten.trim().slice(0, 40),
          ...(t.nvMoi.moTa.trim() ? { moTa: t.nvMoi.moTa.trim().slice(0, 300) } : {}),
          ...(t.nvMoi.anhKey ? { anhKey: t.nvMoi.anhKey } : {}),
        };
    }
    const ph = p;
    t.dangGui = true;
    capNhatTao();
    try {
      await FX.api(`/api/video/du-an/${encodeURIComponent(vs.idDuAn())}`, body, "POST", { sauNapKc: () => p === ph && capNhatTao() });
      if (p !== ph) return;
      Object.assign(t, { moTa: "", nvMoi: null, taiAnh: null, dangGui: false });
      vs.thongBao("Đã gửi cho AI — đang tạo, xong sẽ tự nạp lại");
      await vs.napLai(); // lõi thấy taoThem.dangChay → tự hỏi vòng tới khi xong (dựng lại cả màn, gọi lại mo())
      if (p === ph) ve(); // napLai không dựng lại được (mạng) → vẫn xoá ô đã gửi
    } catch (e) {
      if (p !== ph) return;
      t.dangGui = false;
      capNhatTao();
      // can-dang-nhap / thieu-kc: FX.api đã mở hộp đăng nhập / nạp KC.
      if (e?.ma !== "can-dang-nhap" && e?.ma !== "thieu-kc") vs.thongBao(e?.message || "Không gửi được yêu cầu.", true);
    }
  }

  async function taiAnhNv(f) {
    if (!f || !p.tao.nvMoi) return;
    const ph = p;
    ph.tao.taiAnh = "Đang tải ảnh…";
    ve();
    try {
      const d = await FX.vu.taiTep("/api/video/anh", await FX.vu.chuanAnh(f), { max: ANH_MAX });
      if (p !== ph) return;
      if (!d?.key) throw new Error("Máy chủ không trả ảnh vừa tải.");
      if (ph.tao.nvMoi) Object.assign(ph.tao.nvMoi, { anhKey: d.key, anhUrl: d.url });
      ph.tao.taiAnh = null;
    } catch (e) {
      if (p !== ph) return;
      ph.tao.taiAnh = e?.message || "Không tải được ảnh.";
    }
    ve();
  }

  // ==================================================================
  // 9. Khung xuất — móc cho FX.vuSuaBoCuc (vu-sua-bo-cuc.js vẽ nội dung)
  // ==================================================================
  const bangXuat = () => '<div class="vu-bo-cuc" data-bo-cuc></div>';
  function moBoCuc(than) {
    const o = than.querySelector("[data-bo-cuc]");
    if (!o) return;
    if (typeof FX.vuSuaBoCuc?.veTab !== "function") {
      o.innerHTML = `<div class="vu-sua-trong"><span>Đang tải…</span></div>`;
      return;
    }
    try {
      FX.vuSuaBoCuc.veTab(o, p.vs);
    } catch (e) {
      console.warn("[vu-sua-thu-vien] khung xuất", e);
      o.innerHTML = `<div class="vu-sua-trong"><b>Không vẽ được bảng này</b><span>${thoat(e?.message || "lỗi không rõ")}</span></div>`;
    }
  }

  const NOI_DUNG = { canh: bangCanh, chuyen: bangChuyen, "hieu-ung": bangHieuUng, phu: bangPush, chu: bangChuKhung, am: bangAm, ket: bangKet, tao: bangTao, xuat: bangXuat };

  // ==================================================================
  // Sự kiện trong bảng
  // ==================================================================
  function khiBam(ev) {
    if (!p) return;
    const tab = ev.target.closest("[data-tab]");
    if (tab && p.el.contains(tab)) return moTab(tab.dataset.tab);
    const n = ev.target.closest("[data-tv]");
    if (!n || !p.el.contains(n) || n.disabled) return;
    const vs = p.vs;
    const d = n.dataset;
    switch (d.tv) {
      case "chen":
        if (vs.chenCanh(d.id)) ve();
        return;
      case "mo-tao":
        return moTab("tao", { kieuTao: d.kieu });
      case "dich":
        if (d.dich === "ket") {
          vs.chonMuc({ loai: "chuyen-ket" });
          nhayToi(tKet() - 0.4);
        } else {
          const i = Number(d.dich);
          vs.chonMuc({ loai: "chuyen", chiSo: i });
          nhayToi((vs.moc()[i + 1] ?? 0) - 0.4);
        }
        return ve();
      case "chuyen":
        return datChuyen(Number(d.dich), d.kieu);
      case "chuyen-ket":
        return datChuyenKet(d.kieu);
      case "tu-chon":
        return tuChonChuyen(false);
      case "phuong-an":
        return tuChonChuyen(true);
      case "xem-chuyen":
        return xemThu((vs.moc()[Number(d.dich) + 1] ?? 0) - 0.6);
      case "ap-moi": {
        const S = SV();
        const c = vs.edit.chuyen[Number(d.dich)];
        if (!c) return;
        if (sua((x) => void (x.chuyen = x.chuyen.map((_, j) => S.taoChuyen(c.kieu, Math.min(c.giay, S.giayToiDa(x, j))))))) {
          vs.thongBao(`Đã đặt ${S.CHUYEN_CANH[c.kieu]?.ten || c.kieu} cho mọi điểm nối`);
          ve();
        }
        return;
      }
      case "cam":
        return bamCam(d.kieu);
      case "bo-chon":
        vs.chonMuc(null);
        return ve();
      case "rai":
        return raiTheoBeat(n);
      case "xoa-cam":
        return FX.haiLan(n, "Bấm lần nữa để xoá hết", () => {
          if (p && sua((x) => void (x.camera = []))) {
            p.vs.chonMuc(null);
            ve();
          }
        });
      case "push":
        return themPush(Number(d.i));
      case "chon-chu":
        return moChuKhung();
      case "chon-khung":
        vs.dung();
        vs.chonMuc({ loai: "khung" });
        xemPhanKet();
        return ve();
      case "an-chu":
      case "hien-chu":
        if (suaChu((c) => void (c.bat = d.tv === "hien-chu"))) {
          if (d.tv === "hien-chu") xemPhanKet();
          ve();
        }
        return;
      case "kieu-chu": {
        const kc = SV().KIEU_CHU[d.ma];
        if (kc && suaChu((c) => void Object.assign(c, { kieu: d.ma, font: kc.font, mau1: kc.mau1, mau2: kc.mau2, vien: kc.vien, bat: true }))) {
          vs.chonMuc({ loai: "chu" });
          xemPhanKet();
          ve();
        }
        return;
      }
      case "phong":
        if (SV().PHONG_CHU[d.ma] && suaChu((c) => void (c.font = d.ma))) {
          try {
            SV().napPhong?.(d.ma)?.catch?.(() => {});
          } catch {}
          ve();
        }
        return;
      case "mau-nhanh":
        if (/^#[0-9A-Fa-f]{6}$/.test(d.mau) && suaChu((c) => void ((c.mau1 = d.mau), (c.mau2 = d.mau)))) ve();
        return;
      case "khung-mac-dinh":
        return chonKhung("mac-dinh");
      case "khung-khong":
        return chonKhung("khong");
      case "khung-mau":
        return chonKhung("mau", d.id);
      case "do-beat": {
        const u = urlNhac();
        if (u) nhacNho.delete(u);
        return dongBoBeat({ ep: true });
      }
      case "xem-ket":
        return xemThu(tKet() - 0.8);
      case "kieu-tao":
        if (["clip", "ket", "khung"].includes(d.kieu)) p.tao.kieu = d.kieu;
        return ve();
      case "nv": {
        const n0 = vs.du.taoThem?.nhanVat?.[Number(d.i)];
        if (!n0) return;
        const t = p.tao;
        t.nvChon = t.nvChon.includes(n0.ten) ? t.nvChon.filter((x) => x !== n0.ten) : [...t.nvChon, n0.ten].slice(0, 3);
        return ve();
      }
      case "nv-moi":
        p.tao.nvMoi = { ten: "", moTa: "" };
        return ve();
      case "bo-nv-moi":
        p.tao.nvMoi = null;
        p.tao.taiAnh = null;
        return ve();
      case "gui-tao":
        if (n.dataset.cho !== "1") {
          capNhatTao();
          if (n.disabled) return;
        }
        return FX.haiLan(n, `Xác nhận · trừ ${so(giaTao())} KC`, guiTao);
      case "nap-kc":
        return FX.moNapKc?.({ can: giaTao(), co: viHt() }, { khiXong: () => p && capNhatTao() });
    }
  }

  function khiNhap(ev) {
    if (!p) return;
    const el = ev.target;
    if (el.dataset.tvTruot) {
      const t = p.truot.get(el.dataset.tvTruot);
      if (!t) return;
      const v = Number(el.value);
      sua((x) => void t.ap(x, v), true);
      const o = p.el.querySelector(`[data-tv-so="${el.dataset.tvTruot}"]`);
      if (o) o.textContent = t.hien(v);
      return;
    }
    if (el.dataset.tvMau) {
      const truong = el.dataset.tvMau;
      if (/^#[0-9a-fA-F]{6}$/.test(el.value)) suaChu((c) => void (c[truong] = el.value), true);
      return;
    }
    if (el.dataset.tvChu === "noi-dung") {
      const v = typeof SV().catKyTu === "function" ? SV().catKyTu(el.value, 60) : el.value.slice(0, 60);
      suaChu((c) => void (c.noiDung = v), true);
      return;
    }
    if (el.dataset.tvTao) {
      const t = p.tao;
      const k = el.dataset.tvTao;
      if (k === "moTa") t.moTa = el.value;
      else if (k === "giay") {
        t.giay = kep(Math.round(Number(el.value) || 5), 3, 10);
        const o = p.el.querySelector("[data-tv-so-tao]");
        if (o) o.textContent = `${t.giay}s`;
      } else if (k === "nvTen" && t.nvMoi) t.nvMoi.ten = el.value;
      else if (k === "nvMoTa" && t.nvMoi) t.nvMoi.moTa = el.value;
      capNhatTao();
    }
  }

  function khiDoi(ev) {
    if (!p) return;
    const el = ev.target;
    const vs = p.vs;
    if (el.dataset.tvTruot) {
      const t = p.truot.get(el.dataset.tvTruot);
      vs.chotTam();
      t?.sau?.();
      return;
    }
    if (el.dataset.tvMau || el.dataset.tvChu === "noi-dung") {
      vs.chotTam();
      if (el.dataset.tvMau) ve(); // ô màu nhanh đổi viền "đang"
      return;
    }
    if (el.dataset.tvBat) {
      const b = el.checked;
      const ap = {
        "nhac-bat": (x) => void (x.nhac.bat = b),
        sfx: (x) => void (x.sfx = b),
        "loc-mau": (x) => void (x.locMau = b),
        "nhan-ai": (x) => void (x.nhanAi = b),
      }[el.dataset.tvBat];
      if (ap && sua(ap)) ve();
      else ve(); // bị từ chối → trả công tắc về đúng edit
      return;
    }
    if (el.dataset.tvChon === "moi-n") {
      p.moiN = [1, 2, 4, 8].includes(Number(el.value)) ? Number(el.value) : 4;
      return;
    }
    if (el.dataset.tvTep) {
      const f = el.files?.[0];
      el.value = "";
      if (!f) return;
      if (el.dataset.tvTep === "nhac") FX.vuSuaNhac?.nhanTep?.(f, vs);
      else if (el.dataset.tvTep === "anh-nv") taiAnhNv(f);
    }
  }

  // ==================================================================
  // Vòng đời (do lõi vu-sua.js gọi)
  // ==================================================================
  function mo(el, vs) {
    vs = vs || FX.vuSua;
    if (!el || !vs?.du || !vs?.edit) throw new Error("Trình sửa chưa có dữ liệu — mở lại dự án.");
    if (!SV()) throw new Error("Thiếu bộ vẽ video (StudioVe) — cập nhật app.");
    if (p) dong();
    p = moiTrangThai(el, vs);
    const ph = p;
    // Beat hiện có (đã lưu, hoặc beat mẫu lõi điền sẵn) được coi là của nhạc đang dùng — như web.
    const url = urlNhac();
    if (url && vs.edit.beats?.length) ph.beat.cua = `${url}|${vs.edit.nhac?.tu ?? 0}`;
    dungKhung();
    ph.boNghe.push(
      vs.on("edit", () => {
        if (p !== ph) return;
        henDongBoBeat();
        if (ph.tuMinh) return; // chính bảng này vừa sửa — đã tự vẽ / đang kéo thanh trượt
        if (ph.tab === "xuat") return; // tab Khung xuất tự cập nhật (vu-sua-bo-cuc.js) — vẽ lại sẽ cắt ngang thanh đang kéo
        henVe();
      }),
      vs.on("chon", (m) => {
        if (p !== ph) return;
        const tab = m ? TAB_THEO_CHON[m.loai] : null;
        if (m?.loai === "xuat" && ph.tab === "xuat") return;
        if (tab && cacTab().some((t) => t.ma === tab)) datTab(tab);
        henVe();
      }),
      vs.on("dau-doc", (g) => {
        if (p !== ph) return;
        for (const o of ph.el.querySelectorAll("[data-tv-dau-doc]")) o.textContent = s1(g);
      }),
    );
    ve();
    if (ph.tab === "xuat" && vs.chon?.loai !== "xuat") vs.chonMuc({ loai: "xuat" });
    napAnhMau();
    dongBoBeat();
  }

  function dong() {
    if (!p) return;
    const ph = p;
    p = null;
    for (const bo of ph.boNghe) {
      try {
        bo();
      } catch {}
    }
    if (ph.henVe) cancelAnimationFrame(ph.henVe);
    clearTimeout(ph.henBeat);
    if (ph.tab === "xuat") {
      try {
        FX.vuSuaBoCuc?.dong?.();
      } catch {}
    }
    for (const d of ph.dungThu) {
      try {
        d();
      } catch {}
    }
    for (const v of ph.el.querySelectorAll("video")) {
      try {
        v.pause();
        v.removeAttribute("src");
        v.load();
      } catch {}
    }
    ph.ac.abort();
    ph.el.textContent = "";
  }

  // Ví đổi (nạp KC xong, việc AI trừ / hoàn) → cập nhật giá / nút ở tab Tạo.
  FX.nghe?.((lyDo) => {
    if ((lyDo === "tai-khoan" || lyDo === "ai") && p) capNhatTao();
  });

  FX.vuSuaThuVien = {
    mo,
    dong,
    moTab,
    chonTab: moTab,
    moTaoThem: (kieu) => moTab("tao", { kieuTao: kieu }),
    tabHienTai: () => (p ? p.tab : tabNho),
    trangThaiBeat: () => p?.beat?.trangThai ?? null,
    sua: (fn, tam = false) => sua(fn, tam),
  };

  if (typeof FX.vuSua?.dangKyPhan === "function") {
    try {
      FX.vuSua.dangKyPhan("thu-vien", { mo, dong });
    } catch (e) {
      console.warn("[vu-sua-thu-vien] dangKyPhan", e);
    }
  }
})();
