// Chế độ đơn giản (mặc định) / chế độ chuyên gia cho màn thiết kế.
// Đơn giản: body có lớp `che-do-don-gian` → mọi thứ gắn lớp `chi-chuyen-gia` ẩn đi (tab Món đồ,
// tab OBS, tab Cửa hàng, mốc, toạ độ, mã điểm thô, khối "Kích hoạt từ phần mềm khác"…).
// Không xoá tính năng nào — bật công tắc #cong-tac-chuyen-gia là hiện đủ như cũ.
// Nhớ lựa chọn ở localStorage "fx-che-do-chuyen-gia" = "1" (đọc hỏng / bị chặn = đơn giản).
// Nạp NGAY sau chung.js để lần vẽ đầu tiên đã đúng chế độ.
(() => {
  const KHOA = "fx-che-do-chuyen-gia";
  const TAB_CHUYEN_GIA = ["thu-vien", "obs", "cua-hang"];
  let bat = false;
  try {
    bat = localStorage.getItem(KHOA) === "1";
  } catch {}

  function ap(lanDau) {
    document.body.classList.toggle("che-do-don-gian", !bat);
    const o = document.getElementById("cong-tac-chuyen-gia");
    if (o) o.checked = bat;
    if (!bat && typeof FX.moTab === "function") {
      const dang = document.querySelector(".tabs [data-tab].dang");
      if (dang && TAB_CHUYEN_GIA.includes(dang.dataset.tab)) FX.moTab("ai");
    }
    if (!lanDau) FX.doi("che-do"); // tên lớp, bảng thuộc tính vẽ lại theo chế độ
  }

  function dat(gt) {
    bat = !!gt;
    try {
      localStorage.setItem(KHOA, bat ? "1" : "0");
    } catch {}
    ap(false);
  }

  const o = document.getElementById("cong-tac-chuyen-gia");
  if (o)
    o.onchange = () => {
      dat(o.checked);
      FX.thongBao(bat ? "Đã bật chế độ chuyên gia — hiện đủ mốc, toạ độ, tab OBS, kho món đồ." : "Đã về chế độ đơn giản.", "ok", 3);
    };
  ap(true);

  FX.cheDo = { chuyenGia: () => bat, dat };
})();
