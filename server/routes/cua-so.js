// Mở / đưa ra trước một cửa sổ app. Xem server/cua-so.js.
const express = require("express");
const config = require("../config");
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

// GumballZ Studio (16-10-2026, gộp in-process 10-12-2026): Studio chạy cùng cổng Live,
// mở cửa sổ riêng vào /studio/ trên chính máy này — không còn vé cloud, không còn app riêng cổng 4100.
//
// Cửa sổ đã mở thì chỉ đưa lên trước. Chưa mở thì nhờ tiến trình chính mở cửa sổ mới;
// chạy bằng trình duyệt ngoài (không có Electron) thì không có cửa sổ nào để mở.
router.post("/studio", async (req, res) => {
  if (!laMayNay(req)) return res.status(403).json({ error: "Chỉ từ máy đang chạy app." });
  if (!cuaSo.coStudio()) return res.status(501).json({ error: "Bản này không có cửa sổ app." });
  if (cuaSo.duaStudioLen()) return res.json({ ok: true, daMo: true });
  if (cuaSo.moStudio(`http://127.0.0.1:${config.PORT}/studio/?cua-so=studio`)) return res.json({ ok: true });

  return res.status(410).json({
    error: `Cửa sổ GumballZ Studio trong app hiện chưa mở được — mở thẳng http://127.0.0.1:${config.PORT}/studio/ trên trình duyệt để dùng.`,
  });
});

module.exports = router;
