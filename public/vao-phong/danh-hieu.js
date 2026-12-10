// Chọn tài nguyên theo danh hiệu thật đã được server lọc qua công tắc cài đặt.
(function (root) {
  const GOC = "/vao-phong/danh-hieu/";
  // Khung gốc 750×400; khung Hộ vệ 1000×400 cần rộng hơn 4/3 để cao bằng.
  const coHienThi = hoVe => hoVe ? 4 / 3 : 1;
  function luotXemTruoc(input = {}) {
    const n = Number(input.capTimDoi), cap = Number.isFinite(n) ? Math.max(0,Math.min(100,Math.floor(n))) : 0;
    return { khung: "15_canh_hong", nguoi: String(input.ten || "GumballZ").trim().slice(0,60) || "GumballZ",
      avatar: "/vao-phong/avt-mau.png", loiChao: "Vừa vào phòng", video: null,
      hoVe: input.hoVe === true ? { anh: null } : null, superFan: input.superFan === true ? { anh: null } : null,
      timDoi: cap > 0 ? { cap, diem: null, anh: null } : null };
  }
  // 19-10-2026 (chủ): BỎ khung Hộ vệ lớn (và khung Super Fan lớn) — ai cũng dùng
  // khung của luật; Hộ vệ / SuperFan hiện thành hai BẢNG PHỤ cạnh bảng tim đội
  // (vao-phong.js, .vp-hang-td). Giữ hình dạng kết quả cũ cho các chỗ gọi.
  function chonKhung(luot) {
    if (!luot?.khung) return { url: null, hoVe: false, rong: false, superFanRoi: false, loops: 1 };
    return { url: `/vao-phong/khung/${encodeURIComponent(luot.khung)}.svga`, hoVe: false, rong: false, superFanRoi: false, loops: 1 };
  }
  // Badge-only SVGA: canvas 150×150, gốc (225,220) của thiết kế gốc.
  // Bám đúng affine transform của avatar, kể cả khi khung đang bay vào / co giãn.
  function neoSuperFan(item, n) {
    const sprite = item?.sprites?.find(s => s.imageKey === "avatar_dynamic");
    const f = sprite?.frames?.[n], l = f?.layout, t = f?.transform;
    if (!l || !t || !(f.alpha > .003) || !(l.width > 0) || !(l.height > 0)) return null;
    const w = item.videoSize?.width;
    if (!(w > 0)) return null;
    const sx = l.width / 149, sy = l.height / 149;
    const a = t.a ?? 1, b = t.b || 0, c = t.c || 0, d = t.d ?? 1;
    const x = (l.x || 0) - .5 * sx, y = (l.y || 0) + 94.5 * sy;
    return {
      alpha: f.alpha, left: ((t.tx || 0) + a*x + c*y) / w * 100,
      top: ((t.ty || 0) + b*x + d*y) / w * 100,
      size: 150 / w * 100, matrix: [a*sx,b*sx,c*sy,d*sy,0,0],
    };
  }
  const api = { chonKhung, neoSuperFan, coHienThi, luotXemTruoc, superFanUrl: GOC + "superfan.svga", version: "20261019-bang-phu" };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.VaoPhongDanhHieu = api;
})(typeof window !== "undefined" ? window : globalThis);
