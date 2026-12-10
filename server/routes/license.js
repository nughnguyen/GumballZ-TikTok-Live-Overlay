// Kích hoạt bằng key GumballZ — toàn bộ xác minh chạy local, không gọi máy chủ.
//
// GET  /status     → trạng thái key + thông tin mua key (Machine ID, mã CK, QR)
// POST /activate   → { key } nhập key, đúng thì lưu và mở khoá ngay
// POST /deactivate → huỷ kích hoạt trên máy này (người dùng tự bấm)
const express = require("express");
const license = require("../license");
const { tiktokChoGiaoDien } = require("../tiktok-chu-phong");

function createLicenseRouter() {
  const router = express.Router();

  router.get("/status", (_req, res) => {
    res.json({ license: license.baoCao(), ...license.thongTinMua(), tiktok: tiktokChoGiaoDien() });
  });

  router.post("/activate", (req, res) => {
    const key = String(req.body?.key || "").trim();
    if (!key) return res.status(400).json({ error: "Nhập key GumballZ-LV- để kích hoạt." });
    const kq = license.kichHoat(key);
    if (!kq.ok) return res.status(400).json({ error: kq.message || "Key không hợp lệ.", license: license.baoCao() });
    res.json({ ok: true, license: license.baoCao(), ...license.thongTinMua() });
  });

  router.post("/deactivate", (_req, res) => {
    license.khoa();
    res.json({ ok: true, license: license.baoCao(), ...license.thongTinMua() });
  });

  return router;
}

module.exports = { createLicenseRouter };
