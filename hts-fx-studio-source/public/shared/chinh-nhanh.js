// CHỈNH NHANH (12-11, đợt 2) — ba thanh trượt cho người thường thay vì kéo mốc trên dòng thời gian:
//   to   ∈ [0.5, 2]  "Nhỏ ↔ To"      cỡ món đồ (kichThuoc, cỡ vụ nổ / loé sao / khói)
//   toc  ∈ [0.5, 2]  "Chậm ↔ Nhanh"  >1 = nhanh hơn: MỌI mốc thời gian chia cho toc (mọi track co giãn cùng tỉ lệ)
//   manh ∈ [0, 2]    "Nhẹ ↔ Mạnh"    tác động lên camera: rung, chớp, méo mặt (filter), dời / phóng / xoay camera
//
// Dùng CHUNG cho máy chủ (server/dong-thoi-gian.js áp ở đầu chayNgay, cho-fx.js nướng vào gói bán) và Studio
// (khung xem trước). Hai bên cùng một công thức → xem trước và OBS khớp nhau.
//
// Hệ số KHÔNG nằm trong bo.json: lưu ở cài đặt máy, khoá "chinh_nhanh" = { [idBo]: {to, toc, manh} }.
// apDung() trả một bo MỚI (chép sâu), không bao giờ sửa bo gốc.
(function () {
  const MauFilter = typeof module !== "undefined" && module.exports ? require("./mau-filter") : (typeof window !== "undefined" ? window.MauFilter : null);
  const MAU = (MauFilter && MauFilter.MAU) || {};

  const MAC_DINH = Object.freeze({ to: 1, toc: 1, manh: 1 });
  const KHOANG = Object.freeze({ to: Object.freeze([0.5, 2]), toc: Object.freeze([0.5, 2]), manh: Object.freeze([0, 2]) });
  const RE_BAN_THU = /^banthu-[0-9a-f]{8}$/;

  const kep = (v, a, b) => Math.min(b, Math.max(a, v));
  const lamTron = (v, so) => {
    const k = Math.pow(10, so);
    return Math.round(v * k) / k;
  };
  const laSo = (v) => typeof v === "number" && Number.isFinite(v);
  const nhan = (v, k) => v * k + 0; // + 0: -0.4 × 0 ra -0 → về 0 cho gọn

  // Hệ số rác / thiếu → kẹp vào khoảng, không phải số → 1. Luôn trả bản sao mới.
  function chuan(h) {
    const kq = { to: 1, toc: 1, manh: 1 };
    if (!h || typeof h !== "object") return kq;
    for (const k of ["to", "toc", "manh"]) {
      const v = typeof h[k] === "string" && h[k].trim() !== "" ? Number(h[k]) : h[k];
      kq[k] = laSo(v) ? lamTron(kep(v, KHOANG[k][0], KHOANG[k][1]), 2) : 1;
    }
    return kq;
  }

  function laMacDinh(h) {
    const c = chuan(h);
    return c.to === 1 && c.toc === 1 && c.manh === 1;
  }

  function laBanThu(bo) {
    if (!bo || typeof bo !== "object") return false;
    return bo.banThu === true || bo.laBanThu === true || (!!bo.banThu && typeof bo.banThu === "object") || RE_BAN_THU.test(String(bo.id || ""));
  }

  // Giá trị số của một tham số filter sau khi nhân `manh`, kẹp theo min/max của mẫu filter.
  // Giá trị gốc đã nằm ngoài khoảng (bộ cũ) thì nới khoảng tới đó — không bao giờ kẹp cụt bản gốc.
  function nhanThamSo(v, manh, gioiHan) {
    const moi = nhan(v, manh);
    if (!gioiHan || !laSo(gioiHan.min) || !laSo(gioiHan.max)) return moi;
    return kep(moi, Math.min(gioiHan.min, v), Math.max(gioiHan.max, v));
  }

  const TS_THEO_MANH = new Set(["do_manh", "brightness", "contrast", "saturation", "hue_shift"]);
  const CO_THEO_TO = { "no-lon": 0.35, "loe-sao": 0.11, "khoi-bup": 0.22 };
  const GIAY_THEO_TOC = new Set(["rung", "chop", "mua"]);

  function chiaThoiGian(kf, toc) {
    if (laSo(kf.t)) kf.t = kf.t / toc;
  }

  function apTrack(tr, h) {
    const { to, toc, manh } = h;
    if (!tr || typeof tr !== "object") return;
    if (Array.isArray(tr.keyframes)) for (const kf of tr.keyframes) if (kf && typeof kf === "object") chiaThoiGian(kf, toc);

    if (tr.loai === "su-kien") {
      if (laSo(tr.t)) tr.t = tr.t / toc;
      if (GIAY_THEO_TOC.has(tr.viec) && laSo(tr.giay)) tr.giay = tr.giay / toc;
      if (CO_THEO_TO[tr.viec] !== undefined) {
        const co = laSo(tr.co) ? tr.co : CO_THEO_TO[tr.viec];
        tr.co = co * to;
      }
      if (tr.viec === "rung") tr.bienDo = nhan(laSo(tr.bienDo) ? tr.bienDo : 0.01, manh);
      if (tr.viec === "chop") tr.doManh = kep((laSo(tr.doManh) ? tr.doManh : 0.85) * manh, 0, 1);
      return;
    }
    if (tr.loai === "tach-nen") {
      if (laSo(tr.t)) tr.t = tr.t / toc;
      if (laSo(tr.giay)) tr.giay = tr.giay / toc;
      return;
    }
    if (tr.loai === "filter") {
      if (manh === 1) return;
      const mau = MAU[tr.mau] || {};
      const thamSo = mau.thamSo || {};
      for (const kf of tr.keyframes || []) {
        if (!kf || typeof kf !== "object") continue;
        for (const ten of Object.keys(kf)) {
          if (!TS_THEO_MANH.has(ten) || !laSo(kf[ten])) continue;
          kf[ten] = nhanThamSo(kf[ten], manh, thamSo[ten]);
        }
      }
      if (tr.co && typeof tr.co === "object" && laSo(tr.co.do_do)) tr.co.do_do = nhanThamSo(tr.co.do_do, manh, mau.co && mau.co.do_do);
      return;
    }
    if (tr.loai === "nguon") {
      if (manh === 1) return;
      for (const kf of tr.keyframes || []) {
        if (!kf || typeof kf !== "object") continue;
        for (const ten of ["dx", "dy", "xoay"]) if (laSo(kf[ten])) kf[ten] = nhan(kf[ten], manh);
        // Phóng / ép nhân theo TỈ LỆ (lũy thừa), không theo hiệu số: ép còn 45% với mạnh 190% → 22% (vẫn thấy mặt),
        // cách cũ 1+(0,45−1)×1,9 ra âm → kẹp 5% → idol thành một vạch mảnh trên OBS (23-11-2026, chủ báo).
        for (const ten of ["scale", "sx", "sy"]) if (laSo(kf[ten])) kf[ten] = Math.max(0.05, Math.pow(Math.max(0.01, kf[ten]), manh));
      }
      return;
    }
    // overlay / nen: chỉ đổi nhịp (đã chia keyframes[].t ở trên). Loại lạ có `t` đứng riêng → cũng theo nhịp.
    if (tr.loai !== "overlay" && tr.loai !== "nen" && !Array.isArray(tr.keyframes) && laSo(tr.t)) tr.t = tr.t / toc;
  }

  // → bo MỚI đã nhân hệ số. Không áp (mặc định / bản thử / không có bo) → trả CHÍNH bo, không chép.
  function apDung(bo, h) {
    if (!bo || typeof bo !== "object" || laMacDinh(h) || laBanThu(bo)) return bo;
    const c = chuan(h);
    const moi = JSON.parse(JSON.stringify(bo));
    if (c.to !== 1 && Array.isArray(moi.elements)) {
      for (const el of moi.elements) {
        if (!el || typeof el !== "object") continue;
        el.kichThuoc = kep((laSo(el.kichThuoc) ? el.kichThuoc : 0.3) * c.to, 0.02, 3);
      }
    }
    if (Array.isArray(moi.tracks)) for (const tr of moi.tracks) apTrack(tr, c);
    return moi;
  }

  // Thời lượng (giây) — cùng công thức `tong` của server/dong-thoi-gian.js chayNgay (không cộng 0.15 đuôi).
  function thoiLuong(bo) {
    let m = 0;
    for (const tr of (bo && bo.tracks) || []) {
      if (!tr || tr.tat) continue;
      let d;
      if (tr.keyframes) d = tr.keyframes.reduce((a, k) => Math.max(a, (k && k.t) || 0), 0);
      else d = (tr.t || 0) + (tr.viec === "mua" ? 0 : tr.giay || 0);
      if (laSo(d) && d > m) m = d;
    }
    return m;
  }

  // Làm tròn mọi số trong elements/tracks (mặc định 4 chữ số) — dùng khi GHI kết quả ra đĩa / gói
  // (Áp hẳn, gói bán) cho bo.json gọn; xem trước thì không cần. Trả bo mới, không sửa bo vào.
  function lamTronSo(bo, so = 4) {
    if (!bo || typeof bo !== "object") return bo;
    const tron = (x) => {
      if (Array.isArray(x)) return x.map(tron);
      if (x && typeof x === "object") {
        const kq = {};
        for (const k in x) kq[k] = tron(x[k]);
        return kq;
      }
      return laSo(x) ? lamTron(x, so) : x;
    };
    return { ...bo, elements: tron(bo.elements), tracks: tron(bo.tracks) };
  }

  const ChinhNhanh = { MAC_DINH, KHOANG, chuan, laMacDinh, laBanThu, apDung, thoiLuong, lamTronSo };
  if (typeof module !== "undefined" && module.exports) module.exports = ChinhNhanh;
  else window.ChinhNhanh = ChinhNhanh;
})();
