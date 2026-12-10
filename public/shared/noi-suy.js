// Nội suy keyframe — dùng CHUNG cho máy chủ (đẩy tham số filter OBS) và lớp phủ
// (vẽ Element bay). Hai bên tính cùng một công thức thì dép chạm má đúng lúc má
// bắt đầu sưng, không lệch nhau vì mỗi bên làm tròn một kiểu.
(function (xuat) {
  const EASE = {
    linear: (t) => t,
    in: (t) => t * t * t,
    out: (t) => 1 - Math.pow(1 - t, 3),
    inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    // Vượt quá rồi lùi về — hợp cho cú "phồng" của má.
    back: (t) => {
      const c1 = 1.70158, c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    },
    // Đứng yên ở giá trị cũ, tới đúng lúc keyframe thì nhảy thẳng sang (dịch chỗ lúc đang ẩn).
    nhay: (t) => (t >= 1 ? 1 : 0),
    // Nảy nảy như thạch.
    elastic: (t) => {
      if (t === 0 || t === 1) return t;
      return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
    },
  };

  // keyframes: [{ t, <thuộc tính số>..., ease }] xếp theo t tăng dần. "ease" của
  // keyframe ĐÍCH quyết định cách đi tới nó. Thuộc tính thiếu ở một keyframe thì
  // giữ giá trị gần nhất phía trước.
  function giaTriTai(keyframes, t, thuocTinh) {
    let truoc = null, sau = null;
    for (const k of keyframes) {
      if (typeof k[thuocTinh] !== "number") continue;
      if (k.t <= t) truoc = k;
      else {
        sau = k;
        break;
      }
    }
    if (!truoc && !sau) return undefined;
    if (!truoc) return sau[thuocTinh];
    if (!sau) return truoc[thuocTinh];
    const p = (t - truoc.t) / (sau.t - truoc.t || 1);
    const f = EASE[sau.ease] || EASE.linear;
    return truoc[thuocTinh] + (sau[thuocTinh] - truoc[thuocTinh]) * f(Math.min(1, Math.max(0, p)));
  }

  function trangThaiTai(keyframes, t) {
    const ten = new Set();
    for (const k of keyframes) for (const x in k) if (x !== "t" && x !== "ease" && typeof k[x] === "number") ten.add(x);
    const kq = {};
    for (const x of ten) kq[x] = giaTriTai(keyframes, t, x);
    return kq;
  }

  function doDai(keyframes) {
    return keyframes.reduce((m, k) => Math.max(m, k.t || 0), 0);
  }

  // Các track chuyển động camera (loai "nguon") của một vai trò chiếm đoạn [tu, den].
  // Hai track cùng dời camera một lúc thì cái sau đè cái trước → idol giật lung tung
  // (11-11: bộ Bom bị chèn combo Bom 2 lần + combo Đập chảo 2 lần, chạy ra bom lẫn chảo).
  function camChiem(tracks, tu, den, vaiTro = "CAM_IDOL") {
    return (tracks || []).filter((tr) => {
      if (tr.loai !== "nguon" || (tr.nguon || "CAM_IDOL") !== vaiTro || !tr.keyframes?.length) return false;
      const ts = tr.keyframes.map((k) => k.t);
      return Math.min(...ts) < den && Math.max(...ts) > tu;
    });
  }

  xuat.camChiem = camChiem;
  xuat.EASE = EASE;
  xuat.giaTriTai = giaTriTai;
  xuat.trangThaiTai = trangThaiTai;
  xuat.doDai = doDai;
})(typeof module !== "undefined" && module.exports ? module.exports : (window.NoiSuy = {}));
