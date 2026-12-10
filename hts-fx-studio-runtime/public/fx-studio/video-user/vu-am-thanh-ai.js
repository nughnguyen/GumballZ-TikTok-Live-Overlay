// Thiết kế hiệu ứng video User — Ô TÍCH "Dùng âm thanh hiệu ứng từ video AI" (đợt 3, yêu cầu 6; gói C).
//
//   FX.vuAmThanhAi.htmlO(bat, { ten, phu })  HTML thẻ tích (dùng chung: wizard mục 2 + bước duyệt storyboard)
//   FX.vuAmThanhAi.capNhatThe(the, bat)      đổi giao diện thẻ theo ô (không vẽ lại — giữ tiêu điểm bàn phím)
//   FX.vuAmThanhAi.gan(el, da)               vẽ ô tích vào [data-vu-am-thanh-ai] (giá trị sẵn từ da.tuyChon.amThanhAi)
//   FX.vuAmThanhAi.giaTri(da)                → { amThanhAi: bool } gộp vào hành động "dung-video";
//                                             {} khi khách chưa đổi ô (máy chủ dùng tuyChon đã lưu = như cũ)
//   FX.vuAmThanhAi.ghiChu(da)                " · có âm thanh AI" | "" — cho hộp xác nhận "Dựng video?"
//
// Tích → prompt Seedance chỉ xin tiếng hiệu ứng / môi trường (không nhạc, không lời), clip giữ tiếng gốc
// trong trình sửa / xem / xuất (edit.tiengClip). Không tốn thêm KC. Kiểu: vu-tao-moi.css (tiền tố vu-at-).
(() => {
  const thoat = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const GIAI_THICH =
    "AI tạo luôn tiếng động khớp hình (gió, phép thuật, va chạm…) — không nhạc nền, không lời nói. Tiếng được giữ trong video, chỉnh to nhỏ ở trình sửa. Không tốn thêm KC.";

  // Lựa chọn khách vừa bấm ở trang dự án, theo id dự án — trang vẽ lại (thăm dò tiến trình) không làm mất.
  const daChon = new Map();

  function htmlO(bat, { ten = "vu-at", phu = "" } = {}) {
    return `<label class="vu-at-o${bat ? " bat" : ""}">
      <input type="checkbox" class="vu-at-tich" name="${thoat(ten)}" data-vu-at${bat ? " checked" : ""}>
      <span class="vu-at-cong" aria-hidden="true"></span>
      <span class="vu-at-chu">
        <b><span class="vu-at-bieu" aria-hidden="true">🔊</span>Dùng âm thanh hiệu ứng từ video AI</b>
        <span class="vu-at-giai">${GIAI_THICH}</span>
        ${phu ? `<span class="vu-at-phu">${thoat(phu)}</span>` : ""}
      </span>
      <em class="vu-at-trang">${bat ? "Đang bật" : "Đang tắt"}</em>
    </label>`;
  }

  function capNhatThe(the, bat) {
    if (!the) return;
    the.classList.toggle("bat", bat);
    const tr = the.querySelector(".vu-at-trang");
    if (tr) tr.textContent = bat ? "Đang bật" : "Đang tắt";
  }

  const luuSan = (da) => !!da?.tuyChon?.amThanhAi;
  const giaTriHienTai = (da) => (da?.id && daChon.has(da.id) ? daChon.get(da.id) : luuSan(da));

  function gan(el, da) {
    if (!el || !da) return;
    const bat = giaTriHienTai(da);
    const daDung = !!(da.clips?.chinh?.length || da.clips?.loop);
    el.innerHTML = `<div class="vu-at-khoi">${htmlO(bat, {
      ten: `vu-at-${da.id || ""}`,
      phu: daDung ? "Chỉ áp dụng cho lần dựng tới — clip đã dựng giữ nguyên tiếng như cũ." : "",
    })}</div>`;
    const o = el.querySelector("[data-vu-at]");
    o?.addEventListener("change", () => {
      if (da.id) daChon.set(da.id, o.checked);
      capNhatThe(o.closest(".vu-at-o"), o.checked);
    });
  }

  function giaTri(da) {
    if (!da?.id || !daChon.has(da.id)) return {};
    const v = daChon.get(da.id);
    // Trùng với lựa chọn đã lưu → không gửi (thân yêu cầu y như cũ).
    return v === luuSan(da) ? {} : { amThanhAi: v };
  }

  const ghiChu = (da) => (giaTriHienTai(da) ? " · có âm thanh AI" : "");

  FX.vuAmThanhAi = { htmlO, capNhatThe, gan, giaTri, ghiChu, GIAI_THICH };
})();
