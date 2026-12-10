// Cài đặt Khung vinh danh — nằm sau lớp đăng nhập. Trang OBS không gọi được tới
// đây (Browser Source không đăng nhập được), nó nhận mọi thứ qua socket
// "vinh-danh".
const express = require("express");

function createVinhDanhRouter(vinhDanh) {
  const router = express.Router();
  const tra = (res, kq) => (kq?.loi ? res.status(400).json({ error: kq.loi }) : res.json(kq));

  router.get("/", (_req, res) => res.json(vinhDanh.getState()));
  // { the: { id, ...thayDoi } } sửa một thẻ; { bat } / { the: [...] } thay cả cấu hình.
  router.post("/config", (req, res) => tra(res, vinhDanh.setConfig(req.body || {})));
  router.post("/the", (_req, res) => tra(res, vinhDanh.themThe()));
  router.delete("/the/:id", (req, res) => tra(res, vinhDanh.xoaThe(req.params.id)));
  // Xoá xu buổi live (Top "trong buổi live" về trống).
  router.post("/dat-lai", (_req, res) => res.json(vinhDanh.datLaiPhien()));

  return router;
}

module.exports = { createVinhDanhRouter };
