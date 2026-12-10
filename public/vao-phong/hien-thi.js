// Đơn vị chữ chung theo bề ngang chuẩn 750, bù tỷ lệ riêng của sprite SVGA.
// Các ô tên/lời chào có kích thước khác nhau vẫn dùng cùng cỡ chữ trên màn hình.
(function (root) {
  function coChuNguon(item, key, rongKhung, donViChuan) {
    const w = Number(item?.videoSize?.width) || 750;
    const sp = item?.sprites?.find(s => s.imageKey === key);
    const f = sp?.frames?.[Math.floor((item.frames || 150) * .72)] ||
      sp?.frames?.find(x => x?.alpha > .05 && x?.layout?.height > 0);
    const t = f?.transform;
    const sy = Math.hypot(Number(t?.c) || 0, t?.d == null ? 1 : Number(t.d)) || 1;
    const co = key === 'name_dynamic' ? 20.4 : 14.4;
    const tyLe = Number(rongKhung) > 0 ? Number(rongKhung) / w : 1;
    const donVi = Number(donViChuan) > 0 ? Number(donViChuan) : 1;
    return co * donVi / (tyLe * sy);
  }
  const api = { coChuNguon };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.VaoPhongHienThi = api;
})(typeof window !== 'undefined' ? window : globalThis);
