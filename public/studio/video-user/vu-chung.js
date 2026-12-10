// Thiết kế hiệu ứng video User — KHUNG CHUNG (lớp phủ #video-user, z 43) + tiện ích FX.vu.*
//
// Mọi màn của video User nằm trong video-user/*.js, kiểu IIFE gắn vào window.FX, không bundler.
// Tệp này nạp TRƯỚC các tệp màn (xem index.html); mỗi tệp màn tự đăng ký:
//
//   FX.videoUser.dangKy("danh-sach", {
//     mo(el, thamSo) {…},          // el = khung riêng của màn (div.vu-man) — đóng màn là gỡ cả khung
//     dong() {…},                  // dừng hỏi vòng / video / canvas. Trả false (hoặc Promise<false>) = ở lại
//     khiTaiKhoan(tk) {…},         // (tuỳ chọn) đăng nhập / đăng xuất / đổi tài khoản trong lúc màn đang mở
//     nut: "danh-sach"|"tao-moi",  // (tuỳ chọn) nút nào trên #vu-thanh được tô sáng
//     anThanh: true,               // (tuỳ chọn) ẩn #vu-thanh (trình sửa có thanh riêng)
//     khongCuon: true,             // (tuỳ chọn) #vu-than không cuộn — màn tự lo bố cục đầy khung
//   });
//   Tên màn: "danh-sach", "tao-moi", "du-an", "sua".
//
// API FX.videoUser = { mo, dong, dangMo, di, quayLai, dangKy, dangXuat, datDangXuat, chan, veVi, manHienTai }
//   · mo(ten?, thamSo?)      mở lớp phủ (bỏ hidden ở #video-user, thêm body.dang-video). Không ghi tên màn thì
//                             mở lại màn lần trước (bỏ xuatNgay), chưa có thì "danh-sach".
//   · dong() → Promise<bool> đóng lớp phủ; false khi đang xuất hoặc người dùng chọn ở lại (hỏi bằng hoi()).
//   · di(ten, thamSo, { thay, goc }) → Promise<bool>  đổi màn. thay = không đẩy màn cũ vào ngăn xếp "← Quay lại";
//                             goc = xoá cả ngăn xếp (nút "Video của tôi"). Không dùng hash.
//   · quayLai()              về màn trước trong ngăn xếp, rỗng thì "danh-sach".
//   · chan(lyDo | null)      màn có thao tác dở (đang xuất, chưa lưu) đặt lý do; di() / dong() hỏi trước khi rời.
//                             Tự xoá khi rời màn.
//   · datDangXuat(bool) / dangXuat()  cờ đang xuất — studio.js chayNgam() + chon-tinh-nang.js đọc để không
//                             đóng cửa sổ / đổi tính năng giữa chừng. Báo luôn main process qua gumballzfxApp.dangXuat (nếu có).
//   · veVi()                 vẽ lại ô ví trên #vu-thanh (trang-chu.js gọi mỗi lần ví / tài khoản đổi).
//
// Tiện ích FX.vu.* (chép từ WEB src/lib/studio/hien-thi.ts — GIỮ KHỚP khi web đổi):
//   NHAN_TRANG_THAI, DANG_CHAY, HANH_TRINH, CHANG, buocHanhTrinh, uocTinhGiay, dinhDangThoiGian, so, kc
//   NHAN_CHAT_LUONG, nhanChatLuong(cl, ngan?) — "720p" → "Chất lượng hình ảnh cao" (ngan: "Hình ảnh cao")
//   tachKyTu(s), demKyTu(s), catKyTu(s, n) — đếm / cắt tên theo ký tự thật (emoji, 𝘵𝘩𝘬, ꧁꧂ không vỡ)
//   veHanhTrinh(el, opts), veTienTrinh(el, da), chip(trangThai, opts), hoi(opts), nutHaiLan (= FX.haiLan)
//   taiTep(url, file, opts), taiForm(url, formData, opts), api (= FX.api), anhHoac(el, url, chuThay)
//   napVe(), khoiTao({ moi }), kiemPhienBan(phienBanVe), veLoi(el, err, opts), xoaKhoiTao(), thoat (= FX.thoat)
//
// Chữ từ máy chủ / người dùng (câu lỗi, tên, tên tệp) luôn qua FX.thoat() trước khi vào innerHTML / thongBao.
(() => {
  const { $, thoat, thongBao } = FX;
  const goc = $("video-user");
  if (!goc) {
    console.warn("[video-user] thiếu #video-user trong index.html");
    return;
  }

  // ======================================================================
  // Hằng số + hàm hiển thị (chép từ hien-thi.ts của web)
  // ======================================================================
  // lop: lớp màu của chip (.vu-chip-<lop>) trong vu-chung.css.
  const NHAN_TRANG_THAI = {
    NHAP: { chu: "Chưa bắt đầu", lop: "xam", buoc: 0 },
    DANG_KICH_BAN: { chu: "AI đang vẽ", lop: "vang", buoc: 1 },
    CHO_DUYET_NV: { chu: "Chờ duyệt nhân vật", lop: "do", buoc: 1 },
    CHO_DUYET: { chu: "Chờ duyệt storyboard", lop: "do", buoc: 2 },
    DANG_DUNG: { chu: "Đang dựng video", lop: "vang", buoc: 3 },
    DA_DUNG: { chu: "Sẵn sàng chỉnh sửa", lop: "lam", buoc: 4 },
    DANG_XUAT: { chu: "Đang xuất file", lop: "vang", buoc: 5 },
    XONG: { chu: "Hoàn tất", lop: "xanh", buoc: 5 },
  };
  const DANG_CHAY = new Set(["DANG_KICH_BAN", "DANG_DUNG", "DANG_XUAT"]);
  const HANH_TRINH = [
    { ten: "Kiểu video", phu: "Chọn mẫu, thời lượng", chang: 0 },
    { ten: "Câu chuyện", phu: "Ảnh, tên, lời kể", chang: 0 },
    { ten: "Nhân vật", phu: "AI vẽ, bạn duyệt", chang: 1 },
    { ten: "Storyboard", phu: "Cảnh + poster", chang: 1 },
    { ten: "Dựng video", phu: "AI quay từng clip", chang: 1 },
    { ten: "Chỉnh sửa", phu: "Chuyển cảnh, hiệu ứng", chang: 2 },
    { ten: "Xuất file", phu: ".webm OBS + .mp4", chang: 2 },
  ];
  const CHANG = ["Ý tưởng", "AI sáng tác", "Hoàn thiện"];

  // Bước hiện tại (1–7) của một dự án theo trạng thái (+ loại việc đang chạy).
  function buocHanhTrinh(trangThai, jobLoai) {
    switch (trangThai) {
      case "NHAP":
      case "CHO_DUYET_NV":
        return 3;
      case "DANG_KICH_BAN":
        return jobLoai === "NHAN_VAT" ? 3 : 4;
      case "CHO_DUYET":
        return 4;
      case "DANG_DUNG":
        return jobLoai === "TAO_THEM" ? 6 : 5;
      case "DA_DUNG":
        return 6;
      default:
        return 7;
    }
  }

  // Ước lượng thời gian một việc (giây) — cùng công thức với web.
  function uocTinhGiay(p) {
    const heSo = p.chatLuong === "720p" ? 1.5 : 1;
    const clip = (g) => (60 + 40 * g) * heSo;
    switch (p.loai) {
      case "NHAN_VAT":
        return 45;
      case "KICH_BAN":
        return 30 + 50 * (p.khungAi ? 3 : 2);
      case "SUA_ANH":
        return 40;
      case "DUNG_VIDEO":
        return Math.max(clip(p.giayLoop || 0), ...(p.giayClip || []).map(clip)) + 30;
      case "XUAT":
        return 30 + 2.5 * (p.giayTong || 0);
      default:
        return 60;
    }
  }

  function dinhDangThoiGian(giay) {
    const g = Math.max(0, Math.round(Number(giay) || 0));
    if (g < 60) return `${g} giây`;
    const p = Math.floor(g / 60);
    const s = g % 60;
    return s ? `${p} phút ${s} giây` : `${p} phút`;
  }
  const so = (n) => Number(n || 0).toLocaleString("vi-VN");
  const kc = (n) => `${so(n)} KC`;

  // Nhãn chất lượng cho khách — giá trị gửi máy chủ vẫn là "480p" / "720p" (chép từ web hien-thi.ts
  // NHAN_CHAT_LUONG — GIỮ KHỚP). Không bao giờ hiện chữ "480p" / "720p" cho khách.
  const NHAN_CHAT_LUONG = { "480p": "Chất lượng trung bình", "720p": "Chất lượng hình ảnh cao" };
  const NHAN_CHAT_LUONG_NGAN = { "480p": "Trung bình", "720p": "Hình ảnh cao" };
  const nhanChatLuong = (c, ngan) => (ngan ? NHAN_CHAT_LUONG_NGAN : NHAN_CHAT_LUONG)[c] || "";

  // Đếm / cắt tên theo KÝ TỰ THẬT (grapheme) — emoji ghép, chữ toán học 𝘵𝘩𝘬 không bị cắt đôi
  // (chép từ web ten-hien-thi.ts tachKyTu / demKyTu / catKyTu — GIỮ KHỚP).
  let boTach;
  try {
    boTach = Intl.Segmenter ? new Intl.Segmenter("vi", { granularity: "grapheme" }) : null;
  } catch {
    boTach = null;
  }
  const RE_DINH_SAU = /^[\p{M}\u200D\uFE0E\uFE0F\u20E3\u{E0020}-\u{E007F}\u{1F3FB}-\u{1F3FF}]$/u;
  const RE_CO = /^\p{Regional_Indicator}$/u;
  function tachKyTu(s) {
    s = String(s ?? "");
    if (!s) return [];
    if (boTach) return Array.from(boTach.segment(s), (x) => x.segment);
    const ra = [];
    let noi = false;
    for (const cp of Array.from(s)) {
      const c = ra.length - 1;
      if (c >= 0 && (noi || RE_DINH_SAU.test(cp) || (RE_CO.test(cp) && RE_CO.test(ra[c])))) ra[c] += cp;
      else ra.push(cp);
      noi = cp === "\u200D";
    }
    return ra;
  }
  const demKyTu = (s) => tachKyTu(s).length;
  const catKyTu = (s, n) => tachKyTu(s).slice(0, Math.max(0, n)).join("");

  // Chip trạng thái (HTML). opts: { dangChay, loi } — có lỗi mà không chạy thì "Lỗi · đã hoàn KC".
  function chip(trangThai, { dangChay, loi } = {}) {
    const n = NHAN_TRANG_THAI[trangThai] || { chu: String(trangThai || "?"), lop: "xam" };
    const chay = dangChay ?? DANG_CHAY.has(trangThai);
    if (loi && !chay) return '<span class="vu-chip vu-chip-loi">Lỗi · đã hoàn KC</span>';
    return `<span class="vu-chip vu-chip-${n.lop}">${chay ? '<i class="vu-cham" aria-hidden="true"></i>' : ""}${thoat(n.chu)}</span>`;
  }

  // ======================================================================
  // Thanh hành trình 7 bước
  // ======================================================================
  // opts: { buoc (1–7), xong, dangChay, gon, onChon(so), choPhep(so) → bool, xem (bước đang xem lại),
  //         tomTat: { [so]: { anh, chu } } (bước đã xong: ảnh thu nhỏ + dòng tóm tắt thay dòng phụ) }
  // Không có onChon thì không bước nào bấm được. Có onChon mà không có choPhep → bấm được bước đã qua.
  function veHanhTrinh(el, opts = {}) {
    if (!el) return;
    const { buoc = 1, xong = false, dangChay = false, gon = false, onChon, choPhep, xem = null, tomTat = {} } = opts;
    const li = HANH_TRINH.map((b, i) => {
      const s = i + 1;
      const tt = xong || s < buoc ? "xong" : s === buoc ? "dang" : "chua";
      const dauChang = i === 0 || HANH_TRINH[i - 1].chang !== b.chang;
      const bam = !!onChon && (choPhep ? !!choPhep(s) : s < buoc);
      const tom = tt === "xong" ? tomTat?.[s] : undefined;
      const dau = tom?.anh
        ? `<span class="vu-ht-anh" aria-hidden="true"><img src="${thoat(tom.anh)}" alt=""></span>`
        : `<span class="vu-ht-so" aria-hidden="true">${tt === "xong" ? "✓" : s}</span>`;
      const chu = `<span class="vu-ht-chu"><span class="vu-ht-ten">${thoat(b.ten)}</span>${gon ? "" : `<span class="vu-ht-phu">${thoat(tom?.chu ?? b.phu)}</span>`}</span>`;
      const lop = ["vu-ht-buoc", "vu-ht-" + tt, tt === "dang" && dangChay ? "vu-ht-chay" : "", dauChang ? "vu-ht-dau-chang" : "", xem === s ? "vu-ht-xem" : ""].filter(Boolean).join(" ");
      const o = bam
        ? `<button type="button" class="vu-ht-o" data-buoc="${s}" title="${tt === "xong" ? "Xem lại bước " + thoat(b.ten) : thoat(b.ten)}">${dau}${chu}</button>`
        : `<div class="vu-ht-o">${dau}${chu}</div>`;
      return `<li class="${lop}"${tt === "dang" ? ' aria-current="step"' : ""}>${dauChang && !gon ? `<span class="vu-ht-chang">${CHANG[b.chang]}</span>` : ""}${o}</li>`;
    }).join("");
    const dich = `<li class="vu-ht-dich${xong ? " vu-ht-dich-xong" : ""}" title="Bạn nhận: video vinh danh 1080×1920 (OBS + bản xem)">${gon ? "" : '<span class="vu-ht-chang">Bạn nhận</span>'}<div class="vu-ht-o"><span class="vu-ht-so" aria-hidden="true">★</span><span class="vu-ht-chu"><span class="vu-ht-ten">Video vinh danh</span>${gon ? "" : '<span class="vu-ht-phu">1080×1920 · OBS + xem</span>'}</span></div></li>`;
    el.innerHTML = `<nav class="vu-hanh-trinh${gon ? " vu-ht-gon" : ""}" aria-label="Các bước tạo video"><ol>${li}${dich}</ol></nav>`;
    const nav = el.firstElementChild;
    if (onChon)
      nav.onclick = (ev) => {
        const n = ev.target.closest("[data-buoc]");
        if (n) onChon(Number(n.dataset.buoc));
      };
    // Thanh tràn ngang: chỉ cuộn khi bước hiện tại bị khuất, và cuộn vừa đủ cho nó lộ ra —
    // giữ các bước đầu trong khung nhiều nhất có thể (trước đây luôn căn giữa → bước 1 bị khuất).
    requestAnimationFrame(() => {
      const dang = nav.querySelector('[aria-current="step"]');
      if (nav.scrollWidth > nav.clientWidth && !gon) nav.classList.add("vu-ht-hep"); // thu gọn trước, cuộn sau
      if (!dang || nav.scrollWidth <= nav.clientWidth) return;
      const khung = nav.getBoundingClientRect();
      const o = dang.getBoundingClientRect();
      const le = 12;
      if (o.right > khung.right) nav.scrollLeft += o.right - khung.right + le;
      else if (o.left < khung.left) nav.scrollLeft -= khung.left - o.left + le;
    });
    return nav;
  }

  // ======================================================================
  // Tiến trình việc AI đang chạy
  // ======================================================================
  // da = BanXem (job{loai,tienDo,kcGiu,batDauLuc}, chatLuong, giayClip, giayLoop, giayTong, khungAi).
  // Một đồng hồ chung (1 giây) cập nhật mọi thanh đang có trong DOM — màn không cần tự hẹn / huỷ giờ.
  const TIEU_DE_VIEC = {
    DUNG_VIDEO: "AI đang dựng video",
    XUAT: "Đang xuất file trên máy chủ",
    SUA_ANH: "AI đang sửa ảnh",
    NHAN_VAT: "AI đang vẽ bảng nhân vật",
    KICH_BAN: "AI đang vẽ storyboard + poster",
    TAO_THEM: "AI đang tạo thêm cảnh",
  };
  function veTienTrinh(el, da) {
    if (!el) return;
    const job = da?.job || null;
    const uoc = job
      ? uocTinhGiay({ loai: job.loai, chatLuong: da.chatLuong, giayClip: da.giayClip || [], giayLoop: da.giayLoop || 0, giayTong: da.giayTong || 0, khungAi: !!da.khungAi })
      : 60;
    const batDau = job?.batDauLuc ? new Date(job.batDauLuc).getTime() : NaN;
    const tieuDe = TIEU_DE_VIEC[job?.loai] || "AI đang làm việc";
    el.innerHTML = `<div class="vu-tt" role="status" aria-live="polite" data-uoc="${uoc}" data-bat-dau="${Number.isFinite(batDau) ? batDau : ""}">
      <div class="vu-tt-dau"><b>${thoat(tieuDe)}</b><span class="vu-tt-con"></span></div>
      <div class="vu-tt-thanh"><i></i></div>
      <div class="vu-tt-duoi"><span class="vu-tt-viec">${thoat(job?.tienDo || "Đang chờ máy dựng nhận việc…")}</span><span class="vu-tt-da"></span></div>
      ${job && job.kcGiu > 0 ? `<p class="vu-tt-giu">Đang tạm giữ <b>${kc(job.kcGiu)}</b>. Nếu AI lỗi, số này tự hoàn về ví. Bạn có thể đóng cửa sổ — tiến trình vẫn chạy trên máy chủ.</p>` : ""}
    </div>`;
    capNhatTienTrinh(el.firstElementChild);
    batDongHo();
  }
  function capNhatTienTrinh(o) {
    const uoc = Number(o.dataset.uoc) || 60;
    const batDau = Number(o.dataset.batDau);
    const xepHang = !o.dataset.batDau || !Number.isFinite(batDau);
    const daChay = xepHang ? 0 : Math.max(0, (Date.now() - batDau) / 1000);
    const phanTram = xepHang ? 3 : Math.min(96, Math.max(4, (daChay / uoc) * 100));
    const conLai = uoc - daChay;
    o.querySelector(".vu-tt-thanh i").style.width = phanTram + "%";
    o.querySelector(".vu-tt-con").textContent = xepHang ? "đang xếp hàng" : conLai > 5 ? `còn khoảng ${dinhDangThoiGian(conLai)}` : "sắp xong…";
    o.querySelector(".vu-tt-da").textContent = xepHang ? "" : `đã chạy ${dinhDangThoiGian(daChay)} / ước ${dinhDangThoiGian(uoc)}`;
  }
  let dongHo = null;
  function batDongHo() {
    if (dongHo) return;
    dongHo = setInterval(() => {
      const ds = goc.querySelectorAll(".vu-tt");
      if (!ds.length) {
        clearInterval(dongHo);
        dongHo = null;
        return;
      }
      if (document.hidden) return;
      for (const o of ds) capNhatTienTrinh(o);
    }, 1000);
  }

  // ======================================================================
  // Hộp hỏi (thay confirm) — dựng trên FX.hop có sẵn (#ch-hop, z 59)
  // ======================================================================
  // hoi({ tieuDe, chu, html, dongY, huy, nguyHiem }) → Promise<boolean>. chu = chữ thô (tự thoát);
  // html = đoạn đã thoát sẵn (dùng khi cần in đậm). Đóng hộp bằng ✕ / Esc / bấm ra ngoài = false.
  function hoi({ tieuDe = "Xác nhận", chu = "", html = "", dongY = "Đồng ý", huy = "Huỷ", nguyHiem = false } = {}) {
    return new Promise((xong) => {
      let daTra = false;
      const tra = (v) => {
        if (daTra) return;
        daTra = true;
        xong(v);
      };
      const the = FX.hop.mo(
        `<div class="vu-hoi"><h3>${thoat(tieuDe)}</h3>${chu ? `<p>${thoat(chu)}</p>` : ""}${html ? `<div class="vu-hoi-html">${html}</div>` : ""}
          <div class="vu-hoi-nut"><button type="button" class="phu" data-hoi="0">${thoat(huy)}</button><button type="button" class="${nguyHiem ? "" : "vu-nut-vang"}" data-hoi="1">${thoat(dongY)}</button></div></div>`,
        { khiDong: () => tra(false) },
      );
      the.querySelector(".vu-hoi-nut").onclick = (ev) => {
        const n = ev.target.closest("[data-hoi]");
        if (!n) return;
        const v = n.dataset.hoi === "1";
        tra(v);
        FX.hop.dong();
      };
      setTimeout(() => the.querySelector('[data-hoi="1"]')?.focus({ preventScroll: true }), 0);
    });
  }

  // ======================================================================
  // Tải tệp lên (XHR — có tiến độ)
  // ======================================================================
  const KIEU_THEO_DUOI = {
    jpg: "image/jpeg", jpeg: "image/jpeg", jpe: "image/jpeg", jfif: "image/jpeg", pjpeg: "image/jpeg", pjp: "image/jpeg", tif: "image/tiff", tiff: "image/tiff", png: "image/png", webp: "image/webp", gif: "image/gif", heic: "image/heic", heif: "image/heif", avif: "image/avif", bmp: "image/bmp",
    mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/opus", flac: "audio/flac", webm: "video/webm",
  };
  // Ảnh khách tải lên. Ô chọn tệp liệt kê cả ĐUÔI: Windows chỉ gắn MIME cho đuôi có trong registry,
  // thiếu thì .jpeg/.jfif bị ẩn khỏi hộp chọn và File.type rỗng (trước 20-11 bị từ chối luôn).
  const KIEU_ANH = "image/*,.jpg,.jpeg,.jpe,.jfif,.pjpeg,.pjp,.png,.webp,.gif,.bmp,.dib,.avif,.heic,.heif,.tif,.tiff";
  const DUOI_ANH = /\.(jpe?g|jpe|jfif|pjpeg|pjp|png|webp|gif|bmp|dib|avif|heic|heif|tiff?)$/i;
  const CHU_LOAI_ANH = "Chỉ nhận ảnh (JPG, JPEG, PNG, WebP, GIF, BMP, AVIF, HEIC, TIFF).";
  const laAnhTep = (f) => /^image\//.test(f?.type || "") || DUOI_ANH.test(String(f?.name || ""));
  // Đưa ảnh về loại máy chủ đọc được (sharp: JPEG/PNG/WebP/GIF/AVIF/TIFF). Đuôi kiểu JPEG mà thiếu
  // MIME → gắn image/jpeg; BMP/HEIC/loại lạ → trình duyệt giải mã rồi vẽ lại thành JPEG.
  const KIEU_MAY_CHU_DOC = /^image\/(jpeg|png|webp|gif|avif|tiff)$/;
  async function chuanAnh(f) {
    const ten = String(f?.name || "anh");
    const goc = ten.replace(/\.[^.]+$/, "") || "anh";
    if (KIEU_MAY_CHU_DOC.test(f.type || "")) return f;
    if (!f.type && /\.(jpe?g|jpe|jfif|pjpeg|pjp)$/i.test(ten)) return new File([f], goc + ".jpg", { type: "image/jpeg" });
    if (!f.type && /\.png$/i.test(ten)) return new File([f], ten, { type: "image/png" });
    if (!f.type && /\.webp$/i.test(ten)) return new File([f], ten, { type: "image/webp" });
    let bmp;
    try {
      bmp = await createImageBitmap(f, { imageOrientation: "from-image" });
    } catch {
      throw Object.assign(
        new Error(/\.(heic|heif)$/i.test(ten)
          ? "Máy này chưa đọc được ảnh HEIC — trên iPhone vào Cài đặt › Camera › Định dạng › Tương thích nhất, hoặc đổi ảnh sang JPG."
          : "Không đọc được ảnh này — thử đổi sang JPG hoặc PNG."),
        { ma: "sai-loai" });
    }
    const cv = document.createElement("canvas");
    const canh = Math.min(1, 3072 / Math.max(bmp.width, bmp.height)); // máy chủ thu về 1536px — gửi dư cho nét
    cv.width = Math.max(1, Math.round(bmp.width * canh));
    cv.height = Math.max(1, Math.round(bmp.height * canh));
    const g = cv.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(bmp, 0, 0, cv.width, cv.height);
    bmp.close?.();
    const blob = await new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.92));
    if (!blob) throw Object.assign(new Error("Không chuyển được ảnh — thử đổi sang JPG."), { ma: "sai-loai" });
    return new File([blob], goc + ".jpg", { type: "image/jpeg" });
  }

  function kieuTep(file) {
    if (file?.type) return file.type;
    const duoi = String(file?.name || "").toLowerCase().split(".").pop();
    return KIEU_THEO_DUOI[duoi] || "";
  }

  // Lỗi từ máy chủ app → Error như FX.api (ma, duLieu, status); hai mã đặc biệt mở hộp đăng nhập / nạp KC.
  function loiTuPhanHoi(status, d, tuyChon = {}) {
    d = d && typeof d === "object" ? d : {};
    if (d.loi === "can-dang-nhap") {
      FX.moDangNhap?.(tuyChon.sauDangNhap);
      return Object.assign(new Error(d.thongBao || "Đăng nhập tài khoản GumballZ để dùng tiếp."), { ma: d.loi, duLieu: d, status });
    }
    if (d.loi === "thieu-kc") {
      FX.moNapKc?.({ can: d.can, co: d.co }, { khiXong: tuyChon.sauNapKc });
      return Object.assign(new Error(d.thongBao || "Ví không đủ KC — nạp thêm rồi bấm lại."), { ma: d.loi, duLieu: d, status });
    }
    const chu = d.loi || d.thongBao || (status === 413 ? "Tệp quá lớn." : status === 0 ? "Không nối được máy chủ app." : "Lỗi " + status);
    return Object.assign(new Error(chu), { ma: d.ma, duLieu: d, status });
  }

  // Gửi XHR chung. huy: AbortSignal hoặc đối tượng { huy: true } (được kiểm định kỳ). onTienDo(phanTram 0–100, daGui, tong).
  function guiXhr(url, than, headers, { onTienDo, huy, sauDangNhap, sauNapKc } = {}) {
    return new Promise((xong, hong) => {
      const xhr = new XMLHttpRequest();
      let hen = null;
      let daHuy = false;
      const donDep = () => {
        if (hen) clearInterval(hen);
        hen = null;
        if (huy && typeof huy.removeEventListener === "function") huy.removeEventListener("abort", huyNgay);
      };
      const huyNgay = () => {
        if (daHuy) return;
        daHuy = true;
        try {
          xhr.abort();
        } catch {}
      };
      xhr.open("POST", url);
      for (const [k, v] of Object.entries(headers || {})) xhr.setRequestHeader(k, v);
      xhr.upload.onprogress = (ev) => {
        if (!onTienDo || !ev.lengthComputable) return;
        try {
          onTienDo(Math.min(100, Math.round((ev.loaded / ev.total) * 100)), ev.loaded, ev.total);
        } catch {}
      };
      xhr.onload = () => {
        donDep();
        let d = {};
        try {
          d = xhr.responseText ? JSON.parse(xhr.responseText) : {};
        } catch {}
        if (xhr.status >= 200 && xhr.status < 300) {
          if (d && d.vi && typeof d.vi.soDu === "number") FX.capNhatVi?.(d.vi);
          xong(d);
        } else hong(loiTuPhanHoi(xhr.status, d, { sauDangNhap, sauNapKc }));
      };
      xhr.onerror = () => {
        donDep();
        hong(Object.assign(new Error("Mất kết nối khi tải lên — thử lại."), { ma: "mang", status: 0 }));
      };
      xhr.onabort = () => {
        donDep();
        hong(Object.assign(new Error("Đã huỷ tải lên."), { ma: "da-huy", status: 0 }));
      };
      if (huy) {
        if (typeof huy.addEventListener === "function") {
          if (huy.aborted) return huyNgay(), hong(Object.assign(new Error("Đã huỷ tải lên."), { ma: "da-huy", status: 0 }));
          huy.addEventListener("abort", huyNgay);
        } else hen = setInterval(() => huy.huy && huyNgay(), 200);
      }
      xhr.send(than);
    });
  }

  // taiTep(url, file, { onTienDo, huy, max }) → Promise<json>. Gửi THÂN THÔ (proxy đổi sang FormData):
  // Content-Type = loại tệp, X-Ten-Tep = encodeURIComponent(tên). Tệp không rõ loại → báo ngay (proxy sẽ trả 415).
  function taiTep(url, file, tuyChon = {}) {
    if (!file || typeof file.size !== "number") return Promise.reject(Object.assign(new Error("Chưa chọn tệp."), { ma: "thieu-tep" }));
    if (!file.size) return Promise.reject(Object.assign(new Error("Tệp rỗng — chọn tệp khác."), { ma: "tep-rong" }));
    if (tuyChon.max && file.size > tuyChon.max)
      return Promise.reject(Object.assign(new Error(`Tệp quá lớn (tối đa ${Math.round(tuyChon.max / 1048576)} MB).`), { ma: "qua-lon", status: 413 }));
    const kieu = kieuTep(file);
    if (!kieu) return Promise.reject(Object.assign(new Error("Không nhận ra loại tệp — chọn ảnh JPG/PNG/WebP hoặc nhạc mp3/m4a/wav."), { ma: "sai-loai", status: 415 }));
    const blob = file.type ? file : new Blob([file], { type: kieu });
    return guiXhr(url, blob, { "Content-Type": kieu, "X-Ten-Tep": encodeURIComponent(String(file.name || "tep").slice(0, 120)) }, tuyChon);
  }

  // taiForm(url, formData, { onTienDo, huy }) → Promise<json>. Multipart (dùng cho xuất) — XHR tự đặt
  // Content-Type có boundary và Content-Length (proxy bắt buộc có độ dài).
  const taiForm = (url, formData, tuyChon = {}) => guiXhr(url, formData, {}, tuyChon);

  // ======================================================================
  // Ảnh có chỗ dự phòng
  // ======================================================================
  // anhHoac(el, url, chuThay) → <img> (hoặc null khi không có url). Tải lỗi thì thay bằng ô báo:
  // chưa đăng nhập → nút "Đăng nhập lại", còn lại "Không tải được ảnh".
  function anhHoac(el, url, chuThay = "") {
    if (!el) return null;
    el.textContent = "";
    if (!url) {
      el.innerHTML = `<div class="vu-anh-loi"><span>${thoat(chuThay || "Chưa có ảnh")}</span></div>`;
      return null;
    }
    const img = document.createElement("img");
    img.alt = chuThay || "";
    img.decoding = "async";
    img.loading = "lazy";
    img.onerror = () => {
      const chuaDangNhap = !FX.taiKhoan?.dangNhap?.();
      el.innerHTML = `<div class="vu-anh-loi"><span>${chuaDangNhap ? "Phiên đăng nhập đã hết" : "Không tải được ảnh"}</span>${chuaDangNhap ? '<button type="button" class="phu nho">Đăng nhập lại</button>' : ""}</div>`;
      el.querySelector("button")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        FX.moDangNhap?.(() => anhHoac(el, url, chuThay));
      });
    };
    img.src = url;
    el.appendChild(img);
    return img;
  }

  // ======================================================================
  // Khối báo lỗi / trống dùng chung
  // ======================================================================
  // veLoi(el, err, { thuLai, tieuDe }) — chưa đăng nhập: nút đăng nhập; máy chủ chưa mở (404 chua-mo); mạng; khác.
  function veLoi(el, err, { thuLai, tieuDe } = {}) {
    if (!el) return;
    const ma = err?.ma || err?.duLieu?.loi;
    let bieuTuong = "⚠️";
    let tieu = tieuDe || "Không tải được";
    let chu = err?.message || "Lỗi không rõ.";
    let nut = thuLai ? '<button type="button" class="phu" data-vu-loi="thu-lai">↻ Thử lại</button>' : "";
    if (ma === "can-dang-nhap" || err?.status === 401) {
      bieuTuong = "🔐";
      tieu = "Đăng nhập tài khoản GumballZ để tạo video";
      chu = "Dùng cùng tài khoản với GumballZ Live. Ví KC dùng chung với Cửa hàng hiệu ứng.";
      nut = '<button type="button" data-vu-loi="dang-nhap">Đăng nhập</button>';
    } else if (ma === "chua-mo" || err?.duLieu?.ma === "chua-mo") {
      bieuTuong = "🛠️";
      tieu = "Máy chủ chưa mở tính năng này";
      chu = "Tính năng video User sẽ có trên máy chủ ở bản cập nhật sau.";
    } else if (err?.duLieu?.mang || ma === "mang" || err?.status === 502 || err?.status === 504) {
      bieuTuong = "📡";
      tieu = "Không nối được máy chủ";
      chu = "Kiểm tra mạng rồi thử lại.";
    } else if (err?.status === 403) {
      bieuTuong = "⛔";
      tieu = "Tài khoản chưa dùng được";
    }
    el.innerHTML = `<div class="vu-trong vu-khoi-loi"><div class="vu-trong-hinh" aria-hidden="true">${bieuTuong}</div><h3>${thoat(tieu)}</h3><p class="mo">${thoat(chu)}</p>${nut ? `<div class="vu-trong-nut">${nut}</div>` : ""}</div>`;
    el.querySelector('[data-vu-loi="thu-lai"]')?.addEventListener("click", () => thuLai?.());
    el.querySelector('[data-vu-loi="dang-nhap"]')?.addEventListener("click", () => FX.moDangNhap?.(() => thuLai?.()));
  }

  // ======================================================================
  // Khởi tạo (route A) — dùng chung cho các màn, nhớ 60 giây
  // ======================================================================
  let khoiTaoNho = null; // { luc, d }
  let khoiTaoDang = null;
  function khoiTao({ moi = false } = {}) {
    if (!moi && khoiTaoNho && Date.now() - khoiTaoNho.luc < 60_000) return Promise.resolve(khoiTaoNho.d);
    if (khoiTaoDang) return khoiTaoDang;
    khoiTaoDang = FX.api("/api/video")
      .then((d) => {
        khoiTaoNho = { luc: Date.now(), d };
        kiemPhienBan(d?.phienBanVe).catch(() => {});
        return d;
      })
      .finally(() => {
        khoiTaoDang = null;
      });
    return khoiTaoDang;
  }
  const xoaKhoiTao = () => {
    khoiTaoNho = null;
  };

  // ======================================================================
  // Bundle vẽ / xuất (vendor/studio-ve.js) — nạp lười, một lần
  // ======================================================================
  let veDang = null;
  function napVe() {
    if (window.StudioVe) return Promise.resolve(window.StudioVe);
    if (veDang) return veDang;
    veDang = new Promise((xong, hong) => {
      const sc = document.createElement("script");
      sc.src = "video-user/vendor/studio-ve.js";
      sc.async = true;
      sc.onload = () => (window.StudioVe ? xong(window.StudioVe) : hong(new Error("Bộ vẽ video nạp xong nhưng không có StudioVe — cập nhật app.")));
      sc.onerror = () => hong(new Error("Thiếu bộ vẽ video (vendor/studio-ve.js) — cập nhật app."));
      document.head.appendChild(sc);
    }).catch((e) => {
      veDang = null; // cho thử lại lần sau
      throw e;
    });
    return veDang;
  }

  // So phienBanVe của máy chủ với bản bundle trong app. Lệch → băng vàng nhỏ (vẫn cho dùng: máy chủ kiemEdit là chốt cuối).
  let phienBanApp; // undefined = chưa đọc; null = không đọc được
  async function docPhienBanApp() {
    if (phienBanApp !== undefined) return phienBanApp;
    let v = null;
    try {
      const r = await fetch("video-user/vendor/studio-ve.phien-ban.json", { cache: "no-store" });
      if (r.ok) {
        const j = await r.json();
        v = j?.hash || j?.phienBan || j?.phienBanVe || j?.phien_ban || null;
      }
    } catch {}
    if (!v) {
      // Dự phòng: đọc chú thích đầu tệp "/* studio-ve <hash> <ngày> */" (tệp tĩnh hỗ trợ Range).
      try {
        const r = await fetch("video-user/vendor/studio-ve.js", { headers: { Range: "bytes=0-255" }, cache: "no-store" });
        if (r.ok) v = /\/\*\s*studio-ve\s+(\S+)/.exec((await r.text()).slice(0, 400))?.[1] || null;
      } catch {}
    }
    phienBanApp = v ? String(v) : null;
    return phienBanApp;
  }
  async function kiemPhienBan(phienBanVe) {
    const mayChu = phienBanVe ? String(phienBanVe) : null;
    const app = await docPhienBanApp();
    const lech = !!mayChu && (mayChu === "chua-dung" || !app || app !== mayChu);
    veBang("phien-ban", lech ? "App cần cập nhật để xuất khớp máy chủ — vẫn dùng được, máy chủ sẽ kiểm lại khi xuất." : null);
    return { lech, app, mayChu };
  }

  // ======================================================================
  // Khung lớp phủ + bộ định tuyến màn
  // ======================================================================
  const dsMan = new Map(); // ten → { mo, dong, khiTaiKhoan, nut, anThanh, khongCuon }
  let daDung = false;
  let hienTai = null; // { ten, thamSo, el }
  let nganXep = []; // [{ ten, thamSo }]
  let lanTruoc = null; // màn lúc đóng lớp phủ — mở lại vào đây
  let lyDoChan = null;
  let dangXuatCo = false;
  let dangDoi = false; // khoá trong lúc đang đổi màn
  const bang = new Map(); // khoá → chữ băng cảnh báo dưới thanh

  const dangMo = () => !goc.hidden;

  function dung() {
    daDung = true;
    goc.innerHTML = `<div class="vu-khung">
      <header id="vu-thanh" class="vu-thanh">
        <div class="logo" data-ve-chon-tinh-nang title="Về màn chọn tính năng">GumballZ <b>FX</b> Studio</div>
        ${FX.chonTinhNang?.boChuyen?.("video") || ""}
        <nav class="vu-thanh-giua" aria-label="Video User">
          <button type="button" class="phu" data-vu-nut="danh-sach">🎬 Video của tôi</button>
          <button type="button" data-vu-nut="tao-moi">＋ Tạo video</button>
        </nav>
        <span class="gian"></span>
        <span class="tn-cho" data-tn-cho></span><button type="button" id="vu-vi" class="tc-vi" hidden>Đăng nhập</button>
      </header>
      <div id="vu-bang" class="vu-bang" hidden></div>
      <main id="vu-than" class="vu-than"></main>
    </div>`;
    $("vu-thanh").querySelector(".vu-thanh-giua").onclick = (ev) => {
      const n = ev.target.closest("[data-vu-nut]");
      if (!n) return;
      if (n.dataset.vuNut === "danh-sach") di("danh-sach", {}, { goc: true });
      else di("tao-moi", {}, { goc: true });
    };
    $("vu-vi").onclick = () => {
      if (!FX.taiKhoan?.dangNhap?.()) FX.moDangNhap?.(() => veVi());
      else FX.moNapKc?.();
    };
    $("vu-bang").onclick = (ev) => {
      const n = ev.target.closest("[data-bo-bang]");
      if (!n) return;
      bang.delete(n.dataset.boBang);
      veDanhBang();
    };
    veVi();
    veDanhBang();
  }

  function veBang(khoa, chu) {
    if (chu) bang.set(khoa, chu);
    else bang.delete(khoa);
    if (daDung) veDanhBang();
  }
  function veDanhBang() {
    const o = $("vu-bang");
    if (!o) return;
    o.hidden = !bang.size;
    o.innerHTML = [...bang].map(([k, v]) => `<div class="vu-bang-vang"><span>⚠️ ${thoat(v)}</span><button type="button" class="icon nho" data-bo-bang="${thoat(k)}" title="Ẩn">✕</button></div>`).join("");
  }

  // Ô ví góc phải #vu-thanh — cùng kiểu Cửa hàng. Chế độ AI tại máy thì ẩn.
  let tkCu = undefined; // "username" | "" (chưa đăng nhập) — để biết khi nào báo màn đổi tài khoản
  function veVi() {
    const t = FX.taiKhoan?.lay?.() || null;
    const khoa = t ? (t.dangNhap ? String(t.taiKhoan?.username || "?") : "") : undefined;
    if (khoa !== undefined && tkCu !== undefined && khoa !== tkCu) {
      xoaKhoiTao();
      if (dangMo() && hienTai) {
        try {
          dsMan.get(hienTai.ten)?.khiTaiKhoan?.(t);
        } catch (e) {
          console.warn("[video-user] khiTaiKhoan", e);
        }
      }
    }
    if (khoa !== undefined) tkCu = khoa;
    FX.veNutTraiNghiem?.(); // nút 🎁 giá trải nghiệm cạnh ví (tai-khoan.js)
    const o = daDung && $("vu-vi");
    if (!o) return;
    if (!t || FX.taiKhoan?.taiMay?.()) return void (o.hidden = true);
    o.hidden = false;
    if (!t.dangNhap) {
      o.className = "tc-vi";
      o.textContent = "Đăng nhập";
      o.title = "Đăng nhập tài khoản GumballZ (cùng tài khoản GumballZ Live) để tạo video";
    } else {
      const vi = t.vi || null;
      o.className = "tc-vi co";
      o.innerHTML = vi ? `💎 <b>${so(vi.soDu)}</b> KC${vi.dangGiu > 0 ? ` <span class="vu-vi-giu">· giữ ${so(vi.dangGiu)}</span>` : ""}` : "💎 Ví KC";
      o.title = `${t.taiKhoan?.displayName || t.taiKhoan?.username || "Tài khoản GumballZ"} — bấm để nạp KC`; // title: chữ thô
    }
  }

  function toNut(ten) {
    const nut = dsMan.get(ten)?.nut ?? ten;
    for (const n of goc.querySelectorAll("[data-vu-nut]")) n.classList.toggle("dang", n.dataset.vuNut === nut);
  }

  // Hỏi trước khi rời màn khi có lý do chặn. Trả true = được rời.
  async function hoiRoi(huongDi) {
    if (!lyDoChan) return true;
    const dangXuatNay = dangXuatCo;
    return hoi({
      tieuDe: dangXuatNay ? "Đang xuất video" : "Rời màn này?",
      chu: dangXuatNay ? `${lyDoChan}. Rời đi bây giờ sẽ huỷ bản xuất đang chạy.` : `${lyDoChan}. ${huongDi || "Vẫn rời màn này?"}`,
      dongY: dangXuatNay ? "Huỷ xuất và rời" : "Rời màn",
      huy: "Ở lại",
      nguyHiem: true,
    });
  }

  // Đóng màn đang mở: gọi dong() của màn (có thể trả false để ở lại), gỡ khung. Trả true nếu đã đóng.
  async function dongManHienTai() {
    if (!hienTai) return true;
    const m = dsMan.get(hienTai.ten);
    let kq;
    try {
      kq = await m?.dong?.();
    } catch (e) {
      console.warn("[video-user] dong()", hienTai.ten, e);
    }
    if (kq === false) return false;
    hienTai.el?.remove();
    hienTai = null;
    lyDoChan = null;
    return true;
  }

  function moMan(ten, thamSo) {
    const than = $("vu-than");
    const m = dsMan.get(ten);
    const el = document.createElement("div");
    el.className = `vu-man vu-man-${ten}`;
    than.appendChild(el);
    than.scrollTop = 0;
    hienTai = { ten, thamSo: thamSo || {}, el };
    $("vu-thanh").hidden = !!m?.anThanh;
    than.classList.toggle("vu-than-khoa", !!m?.khongCuon);
    toNut(ten);
    if (!m) {
      el.innerHTML = `<div class="vu-trong"><div class="vu-trong-hinh" aria-hidden="true">🛠️</div><h3>Màn này đang được làm</h3><p class="mo">Có ở bản app sau.</p></div>`;
      return;
    }
    try {
      const p = m.mo(el, hienTai.thamSo);
      if (p && typeof p.catch === "function")
        p.catch((e) => {
          console.warn("[video-user] mo()", ten, e);
          if (hienTai?.el === el) veLoi(el, e, { thuLai: () => di(ten, thamSo, { thay: true }) });
        });
    } catch (e) {
      console.warn("[video-user] mo()", ten, e);
      veLoi(el, e, { thuLai: () => di(ten, thamSo, { thay: true }) });
    }
  }

  // Đổi màn. Trả Promise<bool> (false = ở lại vì người dùng chọn hoặc màn cũ không cho rời).
  async function di(ten, thamSo = {}, { thay = false, goc: veGoc = false } = {}) {
    if (!ten) return false;
    if (dangDoi) return false;
    dangDoi = true;
    try {
      if (!daDung) dung();
      if (!dangMo()) {
        // Đổi màn khi lớp phủ đang đóng = mở lớp phủ vào thẳng màn đó.
        await moLop();
      }
      if (hienTai) {
        if (!(await hoiRoi())) return false;
        const cu = { ten: hienTai.ten, thamSo: hienTai.thamSo };
        if (!(await dongManHienTai())) return false;
        if (veGoc) nganXep = [];
        else if (!thay) {
          nganXep.push(cu);
          if (nganXep.length > 30) nganXep.shift();
        }
      } else if (veGoc) nganXep = [];
      moMan(ten, { ...thamSo });
      return true;
    } finally {
      dangDoi = false;
    }
  }

  async function quayLai() {
    const truoc = nganXep.pop();
    if (!truoc) return di("danh-sach", {}, { thay: true, goc: true });
    const ok = await di(truoc.ten, truoc.thamSo, { thay: true });
    if (!ok) nganXep.push(truoc);
    return ok;
  }

  function moLop() {
    goc.hidden = false;
    document.body.classList.add("dang-video");
    if (FX.s?.dangPhat) FX.dungPhat?.(); // không để xem trước NPC tốn GPU bên dưới
    if (FX.trangChu?.dangMo?.()) FX.trangChu.dong();
    if (FX.chonTinhNang?.dangMo?.()) FX.chonTinhNang.dong();
    veVi();
  }

  // Mở lớp phủ. Không ghi tên màn → màn lần trước (bỏ xuatNgay), chưa có thì "danh-sach".
  async function mo(ten, thamSo) {
    if (!daDung) dung();
    if (dangMo() && hienTai && !ten) return true;
    moLop();
    if (ten) return di(ten, thamSo || {}, { thay: true });
    if (hienTai) return true;
    const tr = lanTruoc;
    lanTruoc = null;
    if (tr && dsMan.has(tr.ten)) {
      const { xuatNgay: _x, ...ts } = tr.thamSo || {};
      moMan(tr.ten, ts);
    } else moMan("danh-sach", {});
    return true;
  }

  // Đóng lớp phủ. false = không đóng (đang xuất / người dùng chọn ở lại / màn không cho rời).
  async function dong() {
    if (!dangMo()) return true;
    if (dangXuatCo) {
      thongBao("Đang xuất video — đợi xong đã.", "loi", 5);
      return false;
    }
    if (!(await hoiRoi("Vẫn rời tính năng video?"))) return false;
    const cu = hienTai ? { ten: hienTai.ten, thamSo: hienTai.thamSo } : null;
    if (!(await dongManHienTai())) return false;
    lanTruoc = cu;
    goc.hidden = true;
    document.body.classList.remove("dang-video");
    return true;
  }

  function dangKy(ten, man) {
    if (!ten || !man || typeof man.mo !== "function") throw new Error("dangKy cần tên màn và { mo(el, thamSo) }");
    dsMan.set(String(ten), man);
  }

  function chan(lyDo) {
    lyDoChan = lyDo ? String(lyDo) : null;
  }

  function datDangXuat(bat) {
    const b = !!bat;
    if (b === dangXuatCo) return;
    dangXuatCo = b;
    goc.classList.toggle("vu-dang-xuat", b);
    try {
      window.gumballzfxApp?.dangXuat?.(b); // main process chặn "Thoát hẳn" / ⌘Q + tắt hãm nền (A10)
    } catch {}
  }

  // Không gắn beforeunload: trong Electron nó âm thầm chặn đóng cửa sổ. Chặn thoát khi đang xuất là việc
  // của main process (IPC dangXuat, A10) + studio.js chayNgam().

  FX.nghe((lyDo) => {
    if (lyDo === "tai-khoan" || lyDo === "ai") veVi();
  });

  // Lưu tệp xong (Electron, main.js will-download): hộp báo có "Mở thư mục" + ô kéo thẳng tệp vào OBS.
  // Trình duyệt thường không có gumballzfxApp → trình duyệt tự hiện thanh tải về của nó.
  window.gumballzfxApp?.khiTaiXong?.((tt) => {
    const hop = $("thong-bao");
    if (!hop || !tt?.ten) return;
    if (tt.loi) return void thongBao(`${thoat(tt.ten)}: ${thoat(tt.loi)}`, "loi");
    const d = document.createElement("div");
    d.className = "ok vu-tb-tai";
    const laVideo = /\.(webm|mp4|mov)$/i.test(tt.ten);
    d.innerHTML = `<span>✓ Đã lưu <b>${thoat(tt.ten)}</b></span><span class="vu-tb-tai-nut">
      <button type="button" class="phu nho" data-tb="mo">Mở thư mục</button>
      ${laVideo && window.gumballzfxApp.keoTep ? '<span class="vu-tb-keo" draggable="true" title="Kéo thả vào OBS (khung Sources) — .webm giữ nền trong suốt">⇱ Kéo vào OBS</span>' : ""}
      <button type="button" class="icon nho" data-tb="dong" title="Đóng">✕</button></span>`;
    d.querySelector('[data-tb="mo"]').onclick = () => window.gumballzfxApp.moThuMuc?.(tt.duong);
    d.querySelector('[data-tb="dong"]').onclick = () => d.remove();
    const keo = d.querySelector(".vu-tb-keo");
    if (keo)
      keo.ondragstart = (ev) => {
        ev.preventDefault(); // kéo thật do main process (startDrag): kéo tệp, không kéo chữ
        window.gumballzfxApp.keoTep(tt.duong);
      };
    hop.appendChild(d);
    setTimeout(() => d.remove(), 20_000);
  });

  FX.vu = {
    NHAN_TRANG_THAI, DANG_CHAY, HANH_TRINH, CHANG, buocHanhTrinh, uocTinhGiay, dinhDangThoiGian, so, kc, chip,
    veHanhTrinh, veTienTrinh, hoi, nutHaiLan: FX.haiLan, taiTep, taiForm, kieuTep, api: FX.api, anhHoac, veLoi,
    napVe, khoiTao, xoaKhoiTao, kiemPhienBan, veBang, thoat,
    NHAN_CHAT_LUONG, nhanChatLuong, tachKyTu, demKyTu, catKyTu,
    KIEU_ANH, CHU_LOAI_ANH, laAnhTep, chuanAnh,
  };
  FX.videoUser = {
    mo, dong, dangMo, di, quayLai, dangKy, chan, veVi, datDangXuat,
    dangXuat: () => dangXuatCo,
    manHienTai: () => (hienTai ? { ten: hienTai.ten, thamSo: { ...hienTai.thamSo } } : null),
  };
})();
