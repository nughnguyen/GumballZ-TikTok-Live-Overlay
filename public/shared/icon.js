// Icon SVG của GumballZ Live (bộ 40 icon đỏ–đen, sprite ở /shared/icons.svg).
//
//   gumballzIcon("copy")               → <svg class="gumballz-icon">…</svg> (24px, hai màu)
//   gumballzIcon("copy", "gumballz-icon--sm")  → 20px
//   gumballzIcon("play", "gumballz-icon--mono") → một màu (trên nút đỏ theme.css tự làm)
//
// Icon là hình trang trí: luôn aria-hidden. Nút chỉ có icon thì tự đặt
// aria-label/title trên NÚT. Nạp ở <head> của mọi trang có JS dựng giao diện,
// trước script của trang.
window.gumballzIcon = function (ten, lop) {
  return (
    `<svg class="gumballz-icon${lop ? " " + lop : ""}" aria-hidden="true" focusable="false">` +
    `<use href="/shared/icons.svg#gumballz-${ten}"></use></svg>`
  );
};

// Thanh trượt âm lượng (.vol-range) tô đỏ phần đã kéo — CSS đọc --vol-pct.
// Kéo tay thì tự cập nhật ở đây; chỗ nào đặt .value bằng mã thì gọi
// gumballzVol(el) ngay sau đó.
window.gumballzVol = function (el) {
  if (!el) return;
  const min = Number(el.min) || 0;
  const max = Number(el.max) || 100;
  const pct = max > min ? ((Number(el.value) - min) / (max - min)) * 100 : 0;
  el.style.setProperty("--vol-pct", `${Math.max(0, Math.min(100, pct))}%`);
};
document.addEventListener(
  "input",
  (e) => {
    if (e.target?.classList?.contains("vol-range")) window.gumballzVol(e.target);
  },
  true
);
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".vol-range").forEach(window.gumballzVol);
});
