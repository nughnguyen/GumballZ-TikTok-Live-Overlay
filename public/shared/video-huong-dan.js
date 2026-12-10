// Nút "Xem video hướng dẫn" (31-10-2026, chủ): mỗi tính năng một video trên YouTube.
// Đặt `data-video-huong-dan="<khoá>"` lên phần tử neo: nút được chèn ngay sau phần tử đó, hoặc vào
// cuối phần tử nếu có thêm `data-video-cho="trong"`. Khoá "theo-muc" = theo #mục của Tính năng nâng cao.
// Link mở bằng trình duyệt ngoài (main.js mở mọi link không phải của app bằng shell.openExternal).
// Video chưa có link thì không hiện nút. Mã nguồn video: kho web, Ma nguon web/tools/video-huong-dan.
(function () {
  const VIDEO = {
    "bat-dau": "https://youtu.be/UbYEAYjsl0M",
    "phat-video-tu-dong": "https://youtu.be/ybUCSORAhnk",
    "stream-deck": "https://youtu.be/GxGqv1AufKA",
    "donate-thiet-lap": "https://youtu.be/fABPUjQVM1Q",
    "sepay": "https://youtu.be/Pqv_F5b6CFo",
    "bxh-tha-tim": "https://youtu.be/-6EhoDBhxSk",
    "bang-qua-tang": "https://youtu.be/PlZxDNmcWFI",
    "hu-qua": "https://youtu.be/aiJOHacfo7k",
    "vong-quay": "https://youtu.be/u7Ig4047780",
    "khung-vinh-danh": "https://youtu.be/CSoAZEIXVbc",
    "user-tim-doi": "https://youtu.be/l2u4CebgOLY",
    // Trò chơi nâng cấp · Chùa Công Đức (04-11-2026, chủ).
    "tro-choi-nang-cap": "https://youtu.be/zvkmbSK-d8g",
  };
  // Tên chức năng ghi sau chữ "Video hướng dẫn" (31-10-2026, chủ: phải biết nút mở video nào).
  const TEN = {
    "bat-dau": "Kết nối TikTok LIVE",
    "phat-video-tu-dong": "Hiệu ứng tự động",
    "stream-deck": "Stream Deck",
    "donate-thiet-lap": "Trang Donate",
    "sepay": "Kết nối SePay",
    "bxh-tha-tim": "Bảng xếp hạng thả tim",
    "bang-qua-tang": "Bảng quà tặng",
    "hu-qua": "Hủ quà",
    "vong-quay": "Vòng quay may mắn",
    "khung-vinh-danh": "Khung vinh danh",
    "user-tim-doi": "Hiệu ứng vào phòng & Tim đội",
    "tro-choi-nang-cap": "Trò chơi nâng cấp",
  };
  // #mục của /likeboard-admin → video
  const THEO_MUC = { likeboard: "bxh-tha-tim", qua: "bang-qua-tang", hu: "hu-qua", vongquay: "vong-quay", vinhdanh: "khung-vinh-danh", vaophong: "user-tim-doi" };

  const css = document.createElement("style");
  css.textContent = `
    .nut-video-hd { display: inline-flex; align-items: center; gap: 7px; margin: 8px 0 2px; padding: 5px 12px 5px 6px;
      border-radius: 999px; border: 1px solid rgba(255, 70, 90, .45); background: rgba(255, 40, 70, .12); color: #ff8c9b;
      font-family: inherit; font-weight: 600; font-size: 12.5px; line-height: 1; text-decoration: none; white-space: nowrap; cursor: pointer; }
    .nut-video-hd:hover { background: rgba(255, 40, 70, .22); color: #fff; }
    .nut-video-hd i { width: 22px; height: 16px; border-radius: 5px; background: #ff0033; display: grid; place-items: center; }
    .nut-video-hd i::before { content: ""; border-left: 7px solid #fff; border-top: 4.5px solid transparent; border-bottom: 4.5px solid transparent; margin-left: 2px; }
    .nut-video-hd[hidden] { display: none; }`;
  document.head.append(css);

  function khoa(neo) {
    const k = neo.dataset.videoHuongDan;
    return k === "theo-muc" ? THEO_MUC[(location.hash || "#likeboard").slice(1)] : k;
  }
  function ve(neo, nut) {
    const k = khoa(neo);
    const url = VIDEO[k] || "";
    nut.hidden = !url;
    if (!url) return;
    nut.href = url;
    const ten = TEN[k] || "";
    nut.lastChild.textContent = ten ? `Video hướng dẫn ${ten}` : "Xem video hướng dẫn";
    nut.title = `Mở video hướng dẫn${ten ? " " + ten : ""} trên YouTube`;
  }
  function gan() {
    for (const neo of document.querySelectorAll("[data-video-huong-dan]")) {
      if (neo.dataset.videoDaGan) continue;
      neo.dataset.videoDaGan = "1";
      const nut = document.createElement("a");
      nut.className = "nut-video-hd";
      nut.target = "_blank";
      nut.rel = "noopener";
      nut.innerHTML = "<i></i><span>Xem video hướng dẫn</span>";
      nut.title = "Mở video hướng dẫn trên YouTube";
      nut.addEventListener("click", (e) => e.stopPropagation());
      if (neo.dataset.videoCho === "trong") neo.append(nut); else neo.after(nut);
      ve(neo, nut);
      // Tính năng nâng cao đổi mục bằng replaceState rồi bắn "gumballz-muc-con" (lop-phu-admin.js).
      if (neo.dataset.videoHuongDan === "theo-muc") for (const ev of ["hashchange", "gumballz-muc-con"]) addEventListener(ev, () => ve(neo, nut));
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", gan); else gan();
})();
