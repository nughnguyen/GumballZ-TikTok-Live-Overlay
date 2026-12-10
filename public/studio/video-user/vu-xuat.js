// Thiết kế hiệu ứng video User — XUẤT VIDEO BẰNG MÁY (mục 5.6 bản thiết kế).
//
//   FX.vuXuat.mo({ id, edit, du }) → Promise<boolean>   true = đã xuất + tải lên xong, đã sang màn Hoàn tất;
//                                                       false = huỷ / đóng hộp khi lỗi
//     id   : id dự án
//     edit : EditJson hiện tại (thiếu thì lấy FX.vuSua.edit)
//     du   : DuLieuTrinhSua (route K, URL đã là /api/video/tep/… — thiếu thì lấy FX.vuSua.du)
//   FX.vuXuat.dangMo() → bool        hộp xuất đang mở (vu-sua.js dùng để nhường phím tắt)
//   FX.vuXuat.huy()                  huỷ bản đang xuất / đóng hộp (vd. màn sua bị đóng cưỡng bức)
//
// Dòng "Khung xuất: Nửa màn hình · mờ viền 30%" (FX.vuSuaBoCuc.moTa) + nút "Đổi": huỷ bản đang dựng (nếu
// còn ở bước kiểm / lưu / dựng), đóng hộp, mở tab Khung xuất (FX.vuSuaThuVien.moTab("xuat")).
//
// Mở hộp là bước SẴN SÀNG (đợt 3): "▶ Xem trọn trước khi xuất" (FX.vuXemTron.moHop, bản chưa lưu) hoặc
// "⬇ Bắt đầu xuất". Bấm bắt đầu mới chạy các bước dưới.
// Các bước: kiểm máy (WebCodecs VP9 alpha + H.264) → lưu bản sửa (FX.vuSua.luu) → dựng hai tệp bằng
// StudioVe.xuatMayKhach (CÙNG nguồn với web — app không tự viết bộ xuất) → tải multipart
// final/xem/edit lên /api/video/du-an/:id/xuat (proxy chuyển luồng lên web route J) → màn Hoàn tất.
// Không có đường lùi xuất trên VPS.
//
// Trong lúc xuất: FX.videoUser.datDangXuat(true) (→ main process chặn "Thoát hẳn" / ⌘Q / đóng cửa sổ,
// tắt hãm nền, giữ máy thức — IPC dangXuat của preload) + chan("Đang xuất video"). Tải lên hỏng thì GIỮ
// hai tệp đã dựng trong RAM: "Tải lên lại" không phải dựng lại, và có nút lưu thẳng về máy.
//
// CSS nằm ngay trong tệp (khối <style id="vu-xuat-css">), lớp tiền tố vu-xuat-. Chữ từ máy chủ / người
// dùng đi vào DOM bằng textContent, vào thongBao qua FX.thoat().
(() => {
  const { thoat, thongBao } = FX;
  const EP_THOAT_MAC_DINH = 10_000;

  // ======================================================================
  // CSS cục bộ
  // ======================================================================
  function napCss() {
    if (document.getElementById("vu-xuat-css")) return;
    const st = document.createElement("style");
    st.id = "vu-xuat-css";
    st.textContent = `
.vu-xuat-phu[hidden] { display: none; }
.vu-xuat-phu { position: fixed; inset: 0; z-index: 58; display: flex; align-items: center; justify-content: center; padding: 24px;
  background: #000b; backdrop-filter: blur(3px); }
.vu-xuat-hop { width: min(520px, 100%); max-height: 100%; overflow: auto; background: var(--khung, #161618); border: 1px solid var(--vien, #2a2a30);
  border-radius: 16px; padding: 22px 24px 20px; box-shadow: 0 24px 80px #000c; color: var(--chu, #ececf1); font-size: 14px; }
.vu-xuat-hop h3 { margin: 0 0 2px; font-size: 18px; }
.vu-xuat-phu-de { margin: 0 0 10px; color: var(--mo, #8d8d98); font-size: 12px; }
.vu-xuat-khung { display: flex; align-items: center; gap: 10px; margin: 0 0 16px; padding: 8px 10px 8px 12px; border-radius: 10px;
  border: 1px solid var(--vien, #2a2a30); background: #ffffff06; font-size: 12.5px; }
.vu-xuat-khung[hidden] { display: none; }
.vu-xuat-khung span { flex: 1 1 auto; min-width: 0; color: var(--mo, #8d8d98); }
.vu-xuat-khung b { color: var(--chu, #ececf1); font-weight: 600; }
.vu-xuat-khung button { flex: 0 0 auto; padding: 4px 12px; font-size: 12px; }
.vu-xuat-buoc { list-style: none; margin: 0 0 16px; padding: 0; display: grid; gap: 8px; }
.vu-xuat-buoc li { display: flex; align-items: center; gap: 10px; color: var(--mo, #8d8d98); }
.vu-xuat-buoc li .so { flex: 0 0 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font-size: 11px; font-weight: 700;
  background: #2a2a31; color: var(--mo, #8d8d98); }
.vu-xuat-buoc li .pt { margin-left: auto; font-variant-numeric: tabular-nums; font-size: 12px; }
.vu-xuat-buoc li.dang { color: var(--chu, #ececf1); }
.vu-xuat-buoc li.dang .so { background: var(--vang, #f5c542); color: #1a1400; animation: vu-xuat-nhay 1.2s ease-in-out infinite; }
.vu-xuat-buoc li.xong { color: var(--chu, #ececf1); }
.vu-xuat-buoc li.xong .so { background: var(--xanh, #2ecc71); color: #052b14; }
.vu-xuat-buoc li.hong { color: var(--chu, #ececf1); }
.vu-xuat-buoc li.hong .so { background: var(--do, #e53935); color: #fff; }
@keyframes vu-xuat-nhay { 50% { opacity: .55; } }
@media (prefers-reduced-motion: reduce) { .vu-xuat-buoc li.dang .so { animation: none; } }
.vu-xuat-thanh { height: 8px; border-radius: 999px; background: #2f2f37; overflow: hidden; }
.vu-xuat-thanh i { display: block; height: 100%; width: 0; background: var(--vang, #f5c542); transition: width .2s linear; }
.vu-xuat-phu[data-trang="xong"] .vu-xuat-thanh i { background: var(--xanh, #2ecc71); }
.vu-xuat-phu[data-trang="loi"] .vu-xuat-thanh i { background: var(--do, #e53935); }
.vu-xuat-dong { display: flex; justify-content: space-between; gap: 12px; margin-top: 8px; font-size: 13px; }
.vu-xuat-dong b { font-variant-numeric: tabular-nums; }
.vu-xuat-gio { margin-top: 4px; min-height: 16px; color: var(--mo, #8d8d98); font-size: 12px; font-variant-numeric: tabular-nums; }
.vu-xuat-luu-y { margin: 14px 0 0; padding: 10px 12px; border-radius: 10px; background: #2b230a; color: var(--vang, #f5c542); font-size: 12px; line-height: 1.45; }
.vu-xuat-loi { margin: 14px 0 0; padding: 10px 12px; border-radius: 10px; background: #2c0f0f; color: #ff8a80; font-size: 13px; line-height: 1.45; white-space: pre-line; }
.vu-xuat-tep { margin-top: 10px; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; font-size: 12px; color: var(--mo, #8d8d98); }
.vu-xuat-tep a { color: var(--lam, #22d3ee); text-decoration: none; padding: 5px 10px; border: 1px solid #22d3ee55; border-radius: 8px; }
.vu-xuat-tep a:hover { background: #22d3ee14; }
.vu-xuat-nut { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; flex-wrap: wrap; }
/* Hộp nằm trên body, ngoài #video-user → tự cấp kiểu nút vàng / viền (vu-chung.css chỉ phủ #video-user, #ch-hop). */
.vu-xuat-nut button.vu-nut-vang { background: var(--vang, #f5c542); color: #1a1400; }
.vu-xuat-nut button.vu-nut-vang:hover { background: #e6b52f; }
.vu-xuat-nut button.vu-nut-vien { background: transparent; color: var(--chu, #ececf1); border: 1px solid var(--vien, #2a2a30); }
.vu-xuat-nut button.vu-nut-vien:hover { background: #ffffff0d; }
`;
    document.head.appendChild(st);
  }

  // ======================================================================
  // Tiện ích nhỏ
  // ======================================================================
  const loi = (chu, them = {}) => Object.assign(new Error(chu), them);
  const mmss = (giay) => {
    const g = Math.max(0, Math.round(giay));
    return `${Math.floor(g / 60)}:${String(g % 60).padStart(2, "0")}`;
  };
  const mb = (byte) => `${(byte / 1048576).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB`;
  // Tên tệp tải về: ASCII sạch (giống khuôn ?tai= của web).
  const sach = (s) =>
    String(s || "video")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "video";
  const daHuyLoi = (e) => e?.ma === "da-huy" || /Đã huỷ xuất/.test(String(e?.message || ""));
  const laOGo = (el) => !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);

  // Bản edit gửi máy chủ — y hệt banGui() của TrinhSua.tsx:1578: beats (thiếu thì beatsMau như trạng thái
  // khởi đầu của TrinhSua) chỉ giữ mốc ≤ T, tối đa 400. Trình sửa có FX.vuSua.banGui thì dùng cái đó.
  function banGui(SV, edit, du) {
    if (FX.vuSua && typeof FX.vuSua.banGui === "function" && FX.vuSua.edit === edit) {
      try {
        const b = FX.vuSua.banGui();
        if (b && typeof b === "object") return JSON.parse(JSON.stringify(b));
      } catch {}
    }
    const e = JSON.parse(JSON.stringify(edit));
    const T = SV.tongThoiLuong(e);
    const goc = Array.isArray(e.beats) && e.beats.length ? e.beats : Array.isArray(du?.beatsMau) ? du.beatsMau : [];
    e.beats = goc.filter((b) => typeof b === "number" && isFinite(b) && b <= T).slice(0, 400);
    return e;
  }

  // Độ dài thật của tệp pháo hoa (TrinhSua đo bằng onloadedmetadata; 2.6 chỉ là giá trị khởi đầu).
  function doGiayPhao(du) {
    const p = du?.phaoHoa;
    if (!p?.url) return Promise.resolve(null);
    const macDinh = Number(p.giay) > 0 ? Number(p.giay) : 2.6;
    return new Promise((xong) => {
      const v = document.createElement("video");
      let daXong = false;
      const tra = (g) => {
        if (daXong) return;
        daXong = true;
        clearTimeout(hen);
        v.removeAttribute("src");
        try {
          v.load();
        } catch {}
        xong(g);
      };
      const hen = setTimeout(() => tra(macDinh), 8000);
      v.preload = "metadata";
      v.muted = true;
      v.onloadedmetadata = () => tra(isFinite(v.duration) && v.duration > 0 ? v.duration : macDinh);
      v.onerror = () => tra(macDinh);
      v.src = p.url;
    });
  }

  // DuLieuXuat — chép đúng TrinhSua.tsx:1609-1632. Mọi URL đã là /api/video/tep/… hoặc /studio/chuyen/….
  function dungDuLieu(du, edit, giayPhao) {
    // Nhạc đang dùng: nhạc riêng / nhạc mẫu tự tổng hợp (đợt 3) / nhạc của mẫu — một hàm chung với máy xem.
    const S = window.StudioVe;
    const nhac =
      edit && typeof S?.urlNhacDangDung === "function"
        ? S.urlNhacDangDung(du, edit)
        : edit?.nhac?.key && du.nhacRieng?.key === edit.nhac.key
          ? du.nhacRieng.url
          : du.nhac ?? null;
    return {
      boCuc: du.boCuc || "KIN_MAN",
      edit,
      clip: du.clip,
      loop: du.loop,
      khung: du.khung ?? null,
      hieuUngKet: du.hieuUngKet ?? null,
      cum: du.cum ?? null,
      logo: du.logo ?? null,
      phaoHoa: du.phaoHoa?.url ? { url: du.phaoHoa.url, giay: giayPhao || Number(du.phaoHoa.giay) || 2.6 } : null,
      push: Array.isArray(du.push) ? du.push : [],
      nhac,
      sfx: Array.isArray(du.sfx) ? du.sfx : [],
      nenXem: du.nenXem,
      mauChu: du.tenMau, // bắt buộc — trong du tên là tenMau
      tenNhanVat: du.tenNhanVat,
      tenDoi: du.tenDoi ?? null,
      avatar: du.avatar ?? null,
      poster: du.poster ?? null,
      badge: du.badge ?? null,
      thuVienKhung: Array.isArray(du.thuVienKhung) ? du.thuVienKhung : [],
    };
  }

  // ======================================================================
  // Hộp xuất
  // ======================================================================
  const BUOC = [
    { ma: "kiem", ten: "Kiểm máy (VP9 trong suốt + H.264)" },
    { ma: "luu", ten: "Lưu bản sửa" },
    { ma: "dung", ten: "Dựng video 1080×1920 (.webm OBS + .mp4)" },
    { ma: "tai", ten: "Tải lên máy chủ" },
  ];
  // Khoảng % của từng bước trên thanh chung: dựng là phần nặng nhất.
  const TRONG_SO = { kiem: [0, 2], luu: [2, 5], dung: [5, 88], tai: [88, 100] };

  let phien = null; // phiên xuất đang mở (mỗi lúc một phiên)

  function taoHop(p) {
    napCss();
    const el = document.createElement("div");
    el.className = "vu-xuat-phu";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "Xuất video");
    el.dataset.trang = "san";
    el.innerHTML = `<div class="vu-xuat-hop">
      <h3>Xuất video</h3>
      <p class="vu-xuat-phu-de" data-x="phu-de"></p>
      <div class="vu-xuat-khung" data-x="khung" hidden><span>Khung xuất: <b data-x="khung-chu"></b></span><button type="button" class="phu" data-x="khung-doi" title="Huỷ lần xuất này và mở tab Khung xuất để đổi">Đổi</button></div>
      <ol class="vu-xuat-buoc">${BUOC.map((b, i) => `<li data-buoc="${b.ma}"><span class="so">${i + 1}</span><span>${thoat(b.ten)}</span><span class="pt"></span></li>`).join("")}</ol>
      <div class="vu-xuat-thanh" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>
      <div class="vu-xuat-dong"><span data-x="chu" aria-live="polite">Đang chuẩn bị…</span><b data-x="pt">0%</b></div>
      <div class="vu-xuat-gio" data-x="gio"></div>
      <p class="vu-xuat-luu-y" data-x="luu-y">Giữ app mở trong lúc xuất — thu nhỏ cửa sổ vẫn được. Thoát app bây giờ sẽ mất bản đang xuất.</p>
      <div class="vu-xuat-loi" data-x="loi" role="alert" hidden></div>
      <div class="vu-xuat-tep" data-x="tep" hidden></div>
      <div class="vu-xuat-nut" data-x="nut"></div>
    </div>`;
    document.body.appendChild(el);
    p.el = el;
    p.q = (k) => el.querySelector(`[data-x="${k}"]`);
    p.q("khung-doi").addEventListener("click", () => doiKhung(p));
    vePhuDe(p);
    veKhungXuat(p);
  }

  // Dòng "Khung xuất: …" — chỉ khi có bảng Khung xuất (vu-sua-bo-cuc.js) và bản vẽ mới.
  function veKhungXuat(p) {
    if (!p.el) return;
    let chu = "";
    try {
      chu = FX.vuSuaBoCuc?.moTa?.(p.edit(), p.du) || "";
    } catch {}
    const o = p.q("khung");
    o.hidden = !chu;
    p.q("khung-chu").textContent = chu;
    // Đang tải lên thì không cho đổi (bản đã dựng xong, đổi là phí công dựng).
    p.q("khung-doi").hidden = p.trang === "chay" && p.buoc === "tai";
  }

  // "Đổi": huỷ (nếu đang dựng) → đóng hộp → mở tab Khung xuất của trình sửa.
  function doiKhung(p) {
    const moTab = () => {
      let mo = false;
      try {
        mo = !!FX.vuSuaThuVien?.moTab?.("xuat");
      } catch {}
      const vs = FX.vuSua;
      if (!(vs?.chon && vs.chon.loai === "xuat") && typeof vs?.chonMuc === "function") vs.chonMuc({ loai: "xuat" });
      if (!mo) vs?.thongBao?.("Chỉnh khung xuất ngay trên khung xem, rồi bấm Xuất lại.");
    };
    if (p.trang === "chay" && !p.daHuy) {
      if (p.buoc === "tai") return;
      p.doiKhung = moTab;
      p.huy();
      return;
    }
    p.dong(false);
    moTab();
  }

  function vePhuDe(p) {
    if (!p.el) return;
    const phan = [];
    if (p.du?.tenNhanVat) phan.push(String(p.du.tenNhanVat));
    if (p.giay) phan.push(`${(Math.round(p.giay * 10) / 10).toLocaleString("vi-VN")} giây`);
    phan.push("1080×1920", "30 khung/giây");
    p.q("phu-de").textContent = phan.join(" · "); // tên nhân vật → textContent
  }

  function datBuoc(p, ma, kieu = "dang") {
    if (!p.el) return;
    const thu = BUOC.findIndex((b) => b.ma === ma);
    for (const [i, b] of BUOC.entries()) {
      const li = p.el.querySelector(`[data-buoc="${b.ma}"]`);
      if (!li) continue;
      li.classList.remove("dang", "xong", "hong");
      if (i < thu) {
        li.classList.add("xong");
        li.querySelector(".pt").textContent = "";
      } else if (i === thu) li.classList.add(kieu);
      else li.querySelector(".pt").textContent = "";
    }
    if (p.buoc !== ma) p.mocBuoc = Date.now();
    p.buoc = ma;
    veKhungXuat(p);
  }

  // pt = tiến độ TRONG bước (0–100); chu = dòng mô tả (bỏ trống = giữ dòng cũ).
  function tienDo(p, ma, pt, chu) {
    if (!p.el) return;
    p.ptBuoc = pt || 0;
    const [a, b] = TRONG_SO[ma] || [0, 100];
    const tong = Math.max(0, Math.min(100, a + ((b - a) * p.ptBuoc) / 100));
    p.el.querySelector(".vu-xuat-thanh i").style.width = `${tong}%`;
    p.el.querySelector(".vu-xuat-thanh").setAttribute("aria-valuenow", String(Math.round(tong)));
    p.q("pt").textContent = `${Math.floor(tong)}%`;
    if (chu) p.q("chu").textContent = chu;
    if (ma === "dung" || ma === "tai") {
      const o = p.el.querySelector(`[data-buoc="${ma}"] .pt`);
      if (o) o.textContent = `${Math.floor(p.ptBuoc)}%`;
    }
    veGio(p);
  }

  // "Đã chạy m:ss · bước này còn khoảng …" (đủ 5% mới đoán, cho đỡ nhảy).
  function veGio(p) {
    if (!p.el || p.trang !== "chay") return;
    const daChay = (Date.now() - p.batDau) / 1000;
    const r = (p.ptBuoc || 0) / 100;
    let con = "";
    if ((p.buoc === "dung" || p.buoc === "tai") && r >= 0.05 && r < 1) {
      const conLai = (((Date.now() - p.mocBuoc) / 1000) * (1 - r)) / r;
      con = ` · bước này còn khoảng ${conLai < 60 ? `${Math.max(1, Math.round(conLai))} giây` : `${Math.round(conLai / 60)} phút`}`;
    }
    p.q("gio").textContent = `Đã chạy ${mmss(daChay)}${con}`;
  }

  // ds: [{ chu, lop, lam, haiLan }] — haiLan = câu xác nhận của FX.haiLan (bấm hai lần thay confirm).
  function veNut(p, ds) {
    const o = p.q("nut");
    o.textContent = "";
    for (const n of ds) {
      const b = document.createElement("button");
      b.type = "button";
      if (n.lop) b.className = n.lop;
      b.textContent = n.chu;
      b.onclick = () => (n.haiLan ? FX.haiLan(b, n.haiLan, n.lam) : n.lam());
      o.appendChild(b);
    }
    setTimeout(() => o.querySelector("button:last-child")?.focus({ preventScroll: true }), 0);
  }

  // Tải lên hỏng: cho lưu thẳng hai tệp đã dựng về máy (blob URL, thu hồi khi đóng hộp / tải lên lại).
  function veTepTam(p) {
    const o = p.q("tep");
    thuHoiUrl(p);
    if (!p.kq) return void (o.hidden = true);
    const ten = sach(p.du?.tenNhanVat);
    p.urlTam = [URL.createObjectURL(p.kq.webm), URL.createObjectURL(p.kq.mp4)];
    o.textContent = "";
    const nhan = document.createElement("span");
    nhan.textContent = "Bản đã dựng (chưa lên máy chủ):";
    o.appendChild(nhan);
    // <a download> KHÔNG có target=_blank — setWindowOpenHandler của main.js sẽ đẩy ra trình duyệt ngoài.
    const ds = [
      ["webm", p.kq.webm, "OBS"],
      ["mp4", p.kq.mp4, ""],
    ];
    ds.forEach(([duoi, blob, phu], i) => {
      const a = document.createElement("a");
      a.href = p.urlTam[i];
      a.download = `${ten}-vinh-danh.${duoi}`;
      a.textContent = `⬇ Lưu .${duoi}${phu ? ` (${phu})` : ""} · ${mb(blob.size)}`;
      o.appendChild(a);
    });
    o.hidden = false;
  }
  function thuHoiUrl(p) {
    for (const u of p.urlTam || []) {
      try {
        URL.revokeObjectURL(u);
      } catch {}
    }
    p.urlTam = null;
  }

  // ======================================================================
  // Chặn phím trong lúc hộp mở: phím tắt trình sửa / màn NPC không được chạy bên dưới.
  // Ô gõ chữ (hộp đăng nhập / nạp KC mở đè lên khi phiên hết hạn) thì để yên.
  // ======================================================================
  function chanPhim(ev) {
    if (!phien?.el) return;
    if (FX.vuXemTron?.dangMo?.()) return; // hộp "Xem trọn" đang mở đè lên — nó tự lo phím (Space, ←/→, Esc…)
    if (laOGo(ev.target)) return;
    ev.stopImmediatePropagation();
    if (ev.key === "Escape") {
      ev.preventDefault();
      if (phien.trang !== "chay" && phien.el.contains(ev.target)) phien.dong(false);
      return;
    }
    if (ev.key === " " && !phien.el.contains(ev.target)) ev.preventDefault();
  }

  // ======================================================================
  // Bước đầu của hộp: sẵn sàng — "▶ Xem trọn trước khi xuất" (đợt 3) hoặc "Bắt đầu xuất"
  // ======================================================================
  const coXemTron = (p) => typeof FX.vuXemTron?.moHop === "function" && !!p.du?.clip && !!p.du?.loop;

  function veSanSang(p) {
    p.trang = "san";
    p.el.dataset.trang = "san";
    p.q("chu").textContent = coXemTron(p)
      ? "Sẵn sàng xuất. Muốn kiểm lần cuối? Xem trọn video trước — đúng như bản sẽ xuất."
      : "Sẵn sàng xuất.";
    p.q("pt").textContent = "";
    p.q("gio").textContent = "Xuất bằng máy này, miễn phí — thường mất 1–3 phút.";
    const nut = [{ chu: "Huỷ", lop: "phu", lam: () => p.dong(false) }];
    if (coXemTron(p)) nut.push({ chu: "▶ Xem trọn trước khi xuất", lop: "vu-nut-vien", lam: () => xemTronTruoc(p) });
    nut.push({ chu: "⬇ Bắt đầu xuất", lop: "vu-nut-vang", lam: () => chay(p) });
    veNut(p, nut);
  }

  // Ẩn hộp xuất trong lúc xem (một lớp phủ một lúc), đóng hộp xem thì hiện lại đúng chỗ cũ.
  function xemTronTruoc(p) {
    if (!p.el || p.trang !== "san") return;
    p.el.hidden = true;
    const mo = FX.vuXemTron.moHop({
      du: p.du,
      edit: p.edit(),
      tieuDe: "Xem trọn trước khi xuất",
      khiDong: () => {
        if (phien !== p || !p.el) return;
        p.el.hidden = false;
        p.q("nut").querySelector("button:last-child")?.focus({ preventScroll: true });
      },
    });
    if (!mo) p.el.hidden = false;
  }

  // ======================================================================
  // Chạy xuất
  // ======================================================================
  function batDangXuat(p, bat) {
    p.dangXuat = bat;
    if (bat) {
      FX.videoUser?.datDangXuat?.(true);
      FX.videoUser?.chan?.("Đang xuất video");
      return;
    }
    FX.videoUser?.datDangXuat?.(false);
    // Gỡ lý do chặn của mình; trình sửa còn thay đổi chưa lưu (lưu hỏng) thì trả lại "Chưa lưu" cho nó.
    FX.videoUser?.chan?.(FX.vuSua?.daDoi === true && !FX.vuSua?.du?.taoThem?.dangChay ? "Chưa lưu" : null);
  }

  async function luuTruoc(p, ban) {
    const vs = FX.vuSua;
    if (vs && typeof vs.luu === "function" && (!vs.du || vs.du.id === p.id)) {
      if (vs.daDoi === false) return; // máy chủ đã có đúng bản này
      await vs.luu();
      if (vs.daDoi === true) throw loi("Chưa lưu được bản sửa — kiểm mạng rồi bấm Thử lại.");
      return;
    }
    // Không có trình sửa (gọi thẳng) → tự lưu bằng luu-edit.
    await FX.api(`/api/video/du-an/${encodeURIComponent(p.id)}`, { hanhDong: "luu-edit", edit: ban });
  }

  async function chay(p) {
    p.trang = "chay";
    p.el.dataset.trang = "chay";
    p.q("loi").hidden = true;
    p.q("luu-y").hidden = false;
    thuHoiUrl(p);
    p.q("tep").hidden = true;
    p.batDau = Date.now();
    p.mocBuoc = Date.now();
    p.co = { huy: false }; // xuatMayKhach kiểm huy.huy từng khung
    p.ac = new AbortController(); // taiForm huỷ XHR
    p.daHuy = false;
    veNut(p, [{ chu: "Huỷ xuất", lop: "phu", haiLan: "Bấm lần nữa để huỷ", lam: () => p.huy() }]);
    batDangXuat(p, true);
    const henGio = setInterval(() => veGio(p), 1000);
    try {
      if (!p.kq) {
        // 1) Kiểm máy
        datBuoc(p, "kiem");
        tienDo(p, "kiem", 0, "Đang nạp bộ dựng video…");
        const SV = await FX.vu.napVe();
        if (p.co.huy) throw loi("Đã huỷ xuất.");
        tienDo(p, "kiem", 50, "Đang kiểm bộ mã hoá của máy…");
        let duoc = false;
        try {
          duoc = await SV.hoTroXuatMayKhach();
        } catch {
          duoc = false;
        }
        if (!duoc) throw loi("Máy này không hỗ trợ mã hoá VP9/H.264 — cập nhật app.", { khongThuLai: true });
        if (p.du?.taoThem?.dangChay) throw loi("AI đang tạo thêm cảnh — đợi xong rồi hãy xuất (lúc này máy chủ chưa nhận bản sửa).", { khongThuLai: true });

        // 2) Lưu bản sửa — kiểm khuôn edit như máy chủ trước (sai thì đừng tốn công dựng)
        datBuoc(p, "luu");
        tienDo(p, "luu", 0, "Đang kiểm và lưu bản sửa…");
        let ban = banGui(SV, p.edit(), p.du);
        const kiem = SV.EditSchema.safeParse(ban);
        if (!kiem.success) throw loi("Bản sửa có chỗ không hợp lệ — mở lại trình sửa rồi thử lại.", { khongThuLai: true });
        const sai = SV.kiemNhanh(kiem.data);
        if (sai) throw loi(sai, { khongThuLai: true });
        await luuTruoc(p, ban);
        if (p.co.huy) throw loi("Đã huỷ xuất.");
        ban = banGui(SV, p.edit(), p.du); // trình sửa có thể vừa chuẩn hoá edit lúc lưu
        p.giay = SV.tongThoiLuong(ban);
        vePhuDe(p);
        tienDo(p, "luu", 100, "Đã lưu bản sửa");

        // 3) Dựng hai tệp
        datBuoc(p, "dung");
        tienDo(p, "dung", 0, "Đang tải ảnh và âm thanh…");
        try {
          FX.vuSua?.dung?.(); // dừng phát xem trước — nhường máy cho bộ mã hoá
        } catch {}
        const giayPhao = await doGiayPhao(p.du);
        if (p.co.huy) throw loi("Đã huỷ xuất.");
        const kq = await SV.xuatMayKhach(
          dungDuLieu(p.du, ban, giayPhao),
          (pt, chu) => {
            if (!p.el || !document.body.contains(p.el)) p.co.huy = true; // hộp bị gỡ ngoài ý muốn → dừng
            tienDo(p, "dung", Math.max(0, Math.min(100, (Number(pt) || 0) * 100)), chu || "Đang dựng…");
          },
          p.co,
        );
        if (!kq?.webm?.size || !kq?.mp4?.size) throw loi("Bộ dựng trả tệp rỗng — thử lại.");
        p.kq = { webm: kq.webm, mp4: kq.mp4, edit: ban };
      }

      // 4) Tải lên — multipart final/xem/edit; XHR + FormData tự có content-length (proxy bắt buộc)
      datBuoc(p, "tai");
      tienDo(p, "tai", 0, `Đang tải lên ${mb(p.kq.webm.size + p.kq.mp4.size)}…`);
      const form = new FormData();
      form.set("edit", JSON.stringify(p.kq.edit));
      form.set("final", p.kq.webm, "final.webm");
      form.set("xem", p.kq.mp4, "xem.mp4");
      const d = await FX.vu.taiForm(`/api/video/du-an/${encodeURIComponent(p.id)}/xuat`, form, {
        huy: p.ac.signal,
        onTienDo: (pt) => tienDo(p, "tai", pt, pt >= 100 ? "Máy chủ đang kiểm tệp…" : `Đang tải lên ${pt}%`),
      });
      if (d?.duAn?.vi && typeof d.duAn.vi.soDu === "number") FX.capNhatVi?.(d.duAn.vi);

      // Xong → màn Hoàn tất
      clearInterval(henGio);
      p.trang = "xong";
      p.el.dataset.trang = "xong";
      datBuoc(p, "tai", "xong");
      tienDo(p, "tai", 100, "Đã xuất xong — đang mở màn Hoàn tất");
      p.q("gio").textContent = `Tổng thời gian ${mmss((Date.now() - p.batDau) / 1000)}`;
      p.q("luu-y").hidden = true;
      veNut(p, []);
      batDangXuat(p, false);
      p.kq = null;
      await new Promise((r) => setTimeout(r, 700));
      p.dong(true);
      thongBao("Đã xuất video — bản .webm cho OBS và .mp4 đã sẵn sàng.", "", 5);
      await FX.videoUser?.di?.("du-an", { id: p.id }, { thay: true });
    } catch (e) {
      clearInterval(henGio);
      batDangXuat(p, false);
      if (p.daHuy || daHuyLoi(e)) {
        p.trang = "huy";
        p.dong(false);
        if (typeof p.doiKhung === "function") {
          const mo = p.doiKhung;
          p.doiKhung = null;
          mo();
          thongBao("Đã dừng xuất — chỉnh khung xuất rồi bấm Xuất lại.", "", 4);
        } else thongBao("Đã huỷ xuất video.", "", 3);
        return;
      }
      console.warn("[vu-xuat]", e);
      baoLoi(p, e);
    } finally {
      clearInterval(henGio);
    }
  }

  function baoLoi(p, e) {
    if (!p.el) return;
    p.trang = "loi";
    p.el.dataset.trang = "loi";
    datBuoc(p, p.buoc || "kiem", "hong");
    p.q("luu-y").hidden = true;
    p.q("gio").textContent = "";
    let chu = e?.message || "Xuất không thành công.";
    if (p.buoc === "tai") {
      if (e?.ma === "can-dang-nhap") chu = "Phiên đăng nhập đã hết — đăng nhập lại rồi bấm “Tải lên lại” (không phải dựng lại).";
      else if (e?.status === 413) chu = "Tệp quá lớn so với giới hạn của máy chủ — rút ngắn video rồi xuất lại.";
      else chu += "\nHai tệp đã dựng vẫn còn trong app — bấm “Tải lên lại”, không phải dựng lại.";
    } else if (p.buoc === "dung") chu = `Dựng video không thành công: ${chu}`;
    const o = p.q("loi");
    o.textContent = chu; // chữ máy chủ → textContent
    o.hidden = false;
    veTepTam(p);
    const nut = [{ chu: "Đóng", lop: "phu", lam: () => p.dong(false) }];
    if (p.kq) nut.push({ chu: "↻ Tải lên lại", lop: "vu-nut-vang", lam: () => chay(p) });
    else if (!e?.khongThuLai) nut.push({ chu: "↻ Thử lại", lop: "vu-nut-vang", lam: () => chay(p) });
    veNut(p, nut);
  }

  // ======================================================================
  // API
  // ======================================================================
  function mo({ id, edit, du } = {}) {
    if (phien) {
      phien.el?.querySelector(".vu-xuat-hop")?.animate?.([{ transform: "scale(1)" }, { transform: "scale(1.02)" }, { transform: "scale(1)" }], { duration: 220 });
      return phien.hua;
    }
    const duLieu = du || FX.vuSua?.du;
    const idDuAn = String(id || duLieu?.id || "");
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(idDuAn) || !duLieu || !(edit || FX.vuSua?.edit)) {
      thongBao("Chưa có dữ liệu trình sửa để xuất — mở lại trình sửa.", "loi", 4);
      return Promise.resolve(false);
    }
    let tra;
    const p = {
      id: idDuAn,
      du: duLieu,
      // Edit mới nhất: ưu tiên FX.vuSua.edit khi đúng dự án (trình sửa có thể vừa chuẩn hoá lúc lưu).
      edit: () => (FX.vuSua?.edit && (!FX.vuSua.du || FX.vuSua.du.id === idDuAn) ? FX.vuSua.edit : edit),
      giay: 0,
      kq: null,
      urlTam: null,
      trang: "san", // "san" (sẵn sàng, chưa chạy) → "chay" → "xong" | "loi" | "huy"
      dangXuat: false,
      hua: new Promise((r) => (tra = r)),
    };
    p.huy = () => {
      p.daHuy = true;
      if (p.co) p.co.huy = true;
      try {
        p.ac?.abort();
      } catch {}
    };
    // Đóng hộp + trả kết quả cho người gọi. Đang chạy thì không đóng (phải Huỷ trước).
    p.dong = (ketQua) => {
      if (p.trang === "chay" && !p.daHuy) return;
      if (FX.vuXemTron?.dangMo?.()) FX.vuXemTron.dongHop?.(); // hộp xem trọn mở từ đây → đóng theo
      if (p.dangXuat) batDangXuat(p, false);
      thuHoiUrl(p);
      p.kq = null;
      p.el?.remove();
      p.el = null;
      window.removeEventListener("keydown", chanPhim, true);
      if (phien === p) phien = null;
      tra(!!ketQua);
    };
    phien = p;
    try {
      const T = window.StudioVe?.tongThoiLuong?.(p.edit());
      if (T) p.giay = T;
    } catch {}
    taoHop(p);
    window.addEventListener("keydown", chanPhim, true);
    veSanSang(p);
    return p.hua;
  }

  FX.vuXuat = {
    mo,
    dangMo: () => !!phien,
    huy: () => {
      if (!phien) return;
      if (phien.trang === "chay") phien.huy();
      else phien.dong(false);
    },
  };

  // Vỏ Electron vừa chặn một lần thoát / đóng vì đang xuất (main.js gửi "chan-thoat").
  try {
    window.gumballzfxApp?.khiChanThoat?.((tt) => {
      const giay = Math.round((Number(tt?.epTrongMs) || EP_THOAT_MAC_DINH) / 1000);
      if (tt?.lyDo === "thoat")
        thongBao(`Đang xuất video — đợi xong rồi hãy thoát. Muốn huỷ xuất và thoát ngay: bấm “Thoát hẳn” (hoặc ⌘Q) lần nữa trong ${thoat(String(giay))} giây.`, "loi", 6);
      else thongBao("Đang xuất video — đợi xong rồi hãy đóng cửa sổ.", "loi", 5);
    });
  } catch {}
})();
