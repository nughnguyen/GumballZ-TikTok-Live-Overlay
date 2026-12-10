// Ô tìm quà dùng chung (10-11-2026, chủ: "điền số vào thì tìm theo giá trị của quà"):
//   • chữ  → theo tên (không cần gõ dấu, kể cả tên khác / tên tiếng Anh)
//   • số   → quà đúng giá đó, vd "99" (gõ "1.000" hay "1,000" cũng được)
//   • a-b  → quà có giá trong khoảng, vd "10-99"; "500-" = từ 500 xu trở lên
// Mọi trang có ô tìm quà gọi window.GumballZTimQua.khop(qua, chuoiTim); quà có diamond_count (kho /api/gifts),
// hoặc min/max khi đã gộp quà trùng tên.
(function () {
  "use strict";
  const boDau = (text) =>
    String(text ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/đ/gi, "d")
      .toLowerCase();
  const soXu = (s) => Number(String(s).replace(/[.,\s]/g, ""));

  // Đọc chuỗi tìm một lần: { tu, den } khi là số / khoảng, { chu } khi là tên, null khi trống.
  function doc(chuoi) {
    const s = String(chuoi ?? "").trim();
    if (!s) return null;
    const k = s.match(/^(\d[\d.,\s]*)\s*[-–~]\s*(\d[\d.,\s]*)?$/);
    if (k) {
      const tu = soXu(k[1]), den = k[2] ? soXu(k[2]) : Infinity;
      return { tu: Math.min(tu, den), den: Math.max(tu, den) };
    }
    if (/^\d[\d.,\s]*$/.test(s)) { const n = soXu(s); return { tu: n, den: n }; }
    return { chu: boDau(s) };
  }

  function khop(g, chuoi) {
    const d = typeof chuoi === "object" && chuoi !== null ? chuoi : doc(chuoi);
    if (!d || !g) return true;
    if (d.chu !== undefined) return boDau([g.name, ...(g.ten_khac || [])].join(" ")).includes(d.chu);
    const lo = Number(g.min ?? g.minPrice ?? g.diamond_count ?? g.kimCuong);
    const hi = Number(g.max ?? g.maxPrice ?? g.diamond_count ?? g.kimCuong);
    if (!Number.isFinite(lo)) return false;
    return hi >= d.tu && lo <= d.den;
  }

  window.GumballZTimQua = { doc, khop, goiY: "Tìm tên quà, hoặc gõ số xu (vd 99, 10-99)…" };
})();
