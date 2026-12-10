// Lưới đỡ cho hoạt ảnh "vào màn hình" khi cửa sổ đang ẩn.
//
// .rise, .pop và .fade-in trong shared/theme.css đều chạy keyframes bắt đầu từ
// opacity: 0. Chromium KHÔNG nhích hoạt ảnh trong một trang đang ẩn, nên hoạt
// ảnh đứng lại ở khung hình đầu và khối nằm đó với opacity 0: có trong bố cục,
// cuộn tới được, bấm được, focus được — mà trên màn hình thì trắng trơn.
//
// Chuyện này không hiếm chút nào. Cả ba cửa sổ trong electron/main.js đều mở
// bằng `show: false` rồi mới hiện ở "ready-to-show", nghĩa là trang LUÔN nạp
// xong trong lúc đang ẩn. Cửa sổ Bảng điều khiển còn `alwaysOnTop`, nên nó che
// hẳn cửa sổ khác và Chromium coi trang bị che là trang ẩn.
//
// Đo ngày 20-09-2026 trên chính trang /admin đang ẩn: MỌI khối .rise đứng ở
// opacity 0 — cả trang trắng — trong khi menu chuột phải và hộp thoại đổi tên
// vẫn bấm được bình thường. Đúng thứ người dùng gọi là "app bị đứng hình".
//
// Đổi animation-fill-mode KHÔNG cứu được: ở currentTime 0 hoạt ảnh đã nằm
// trong khoảng chạy nên khung 0% áp dụng bất kể fill-mode (đã đo 19-09-2026).
// Cách duy nhất là kéo hoạt ảnh tới khung cuối bằng finish().
(function () {
  // CHỈ hoạt ảnh vào màn hình. Vòng quay, nhấp nháy, khối xám chờ dữ liệu đều
  // LẶP VÔ HẠN — finish() lên chúng ném InvalidStateError, và một lỗi giữa vòng
  // lặp thì bỏ dở tất cả những khối phía sau. Đã trả giá đúng một lần vì chuyện
  // này: ô video đầu tiên sáng lên, hai ô sau nằm im ở opacity 0, vì giữa chúng
  // có một .tile-loading đang quay.
  const VAO_MAN_HINH = new Set(["rise", "fade-scale", "fade-in"]);

  const ketThuc = (anim) => {
    try {
      anim.finish();
    } catch {}
  };

  // Dùng cho khối VỪA ĐƯỢC TẠO RA: hộp thoại, menu chuột phải, từng ô trong
  // thư viện. Trang đang hiện thì không đụng vào — để hoạt ảnh chạy cho đẹp.
  window.chotHoatAnhVao = function (goc) {
    if (!document.hidden) return;
    const el = goc || document.documentElement;
    for (const anim of el.getAnimations({ subtree: true })) {
      if (VAO_MAN_HINH.has(anim.animationName)) ketThuc(anim);
    }
  };

  function quetCaTrang() {
    const an = document.hidden;
    for (const anim of document.getAnimations()) {
      if (!VAO_MAN_HINH.has(anim.animationName)) continue;
      // Trang đang ẩn: kéo cho xong ngay, để tới lúc cửa sổ hiện ra thì nội
      // dung đã nằm sẵn ở đó.
      //
      // Trang vừa hiện lại: chỉ cứu những hoạt ảnh còn KẸT ở khung đầu. Cái nào
      // đã chạy được một đoạn thì để nó chạy nốt.
      if (!an && Number(anim.currentTime) > 0) continue;
      ketThuc(anim);
    }
  }

  document.addEventListener("visibilitychange", quetCaTrang);

  // Lúc nạp xong: hoạt ảnh của những khối có sẵn trong HTML đã bắt đầu — và đã
  // đứng im — từ trước khi dòng này chạy.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", quetCaTrang);
  } else {
    quetCaTrang();
  }
  window.addEventListener("load", quetCaTrang);
})();
