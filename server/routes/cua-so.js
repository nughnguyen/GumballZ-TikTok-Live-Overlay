// Mở / đưa ra trước một cửa sổ app. Xem server/cua-so.js.
const express = require("express");
const cuaSo = require("../cua-so");
const { laMayNay } = require("../mo-thu-muc");

const router = express.Router();
router.get("/kha-nang", (_req, res) => {
  res.set("Cache-Control", "no-store").json({ studio: cuaSo.coStudio() });
});

// Chỉ máy đang chạy app. Trang /deck mở trên điện thoại cùng WiFi mà bật được
// cửa sổ trên màn hình người khác thì vô nghĩa — và ở đó trang tự quay về
// `window.open()`, tức mở ngay trên chính cái điện thoại đó, đúng như trước.
router.post("/bang-dieu-khien", (req, res) => {
  if (!laMayNay(req)) return res.status(403).json({ error: "Chỉ từ máy đang chạy app." });
  const ok = cuaSo.moBangDieuKhien();
  // Chạy bằng trình duyệt ngoài (không có Electron) thì không có cửa sổ nào để
  // mở: trả 501 để trang biết mà tự lo lấy.
  if (!ok) return res.status(501).json({ error: "Bản này không có cửa sổ app." });
  res.json({ ok: true });
});

// Bảng điều khiển (chế độ app) → về lại các trang thiết lập.
router.post("/thiet-lap", (req, res) => {
  if (!laMayNay(req)) return res.status(403).json({ error: "Chỉ từ máy đang chạy app." });
  if (!cuaSo.moThietLap()) return res.status(501).json({ error: "Bản này không có cửa sổ app." });
  res.json({ ok: true });
});

// GumballZ Studio (16-10-2026): mở trang TODO-GumballZ-domain/studio trong một cửa sổ riêng
// của app. App không chép mã Studio — sửa Studio chỉ cần triển khai web.
//
// Cửa sổ đã mở thì chỉ đưa lên trước. Chưa mở thì trước đây xin vé vào một lần
// từ máy chủ tài khoản — từ bản này app không còn tài khoản đám mây nữa nên
// không xin được vé: trả 410 để giao diện hướng người dùng mở GumballZ Studio
// riêng (app Studio chạy cổng 4100) thay vì báo lỗi khó hiểu.
router.post("/studio", async (req, res) => {
  if (!laMayNay(req)) return res.status(403).json({ error: "Chỉ từ máy đang chạy app." });
  if (!cuaSo.coStudio()) return res.status(501).json({ error: "Bản này không có cửa sổ app." });
  if (cuaSo.duaStudioLen()) return res.json({ ok: true, daMo: true });

  return res.status(410).json({
    error: "Cửa sổ GumballZ Studio trong app hiện chưa mở được — app không còn dùng tài khoản đám mây để xin vé vào. Mở GumballZ Studio riêng để dùng.",
  });
});

module.exports = router;
