// Tính năng trả phí (Hủ quà…) — trang cài đặt hỏi trạng thái, bấm dùng thử,
// đặt mua và chờ tiền về qua đây. Nằm sau lớp đăng nhập quản trị; mọi lượt
// thật đi tiếp lên máy chủ tài khoản qua server/tinh-nang.js.
const express = require("express");

function createTinhNangRouter(tinhNang) {
  const router = express.Router();
  const loi = (res, err) =>
    res.status(err?.needLogin ? 401 : err?.status && err.status < 500 ? err.status : 502).json({
      error: String(err?.message || err),
      needLogin: Boolean(err?.needLogin),
    });

  // ?lamMoi=1: hỏi máy chủ ngay (mở mục Hủ quà); không thì chỉ hỏi khi bản
  // nhớ đã cũ.
  router.get("/", async (req, res) => {
    const st = req.query.lamMoi ? await tinhNang.lamMoi() : await tinhNang.lamMoiNeuCu();
    res.json(st);
  });

  router.post("/dung-thu", async (req, res) => {
    try {
      await tinhNang.batDauDungThu(String(req.body?.ma || ""));
      res.json(tinhNang.trangThai());
    } catch (err) {
      loi(res, err);
    }
  });

  router.post("/mua", async (req, res) => {
    try {
      res.json(await tinhNang.datMua(String(req.body?.ma || ""), Number(req.body?.ngay)));
    } catch (err) {
      loi(res, err);
    }
  });

  // Trả bằng KC (24-10-2026). 402 + thieuKc: ví không đủ — trang mở hộp nạp.
  router.post("/mua-kc", async (req, res) => {
    try {
      const kq = await tinhNang.muaBangKc(String(req.body?.ma || ""), Number(req.body?.ngay), String(req.body?.maGiaoDich || ""));
      res.json({ ...kq, trangThai: tinhNang.trangThai() });
    } catch (err) {
      if (err?.status === 402) return res.status(402).json({ error: String(err.message || err), thieuKc: true, can: err?.data?.can ?? null });
      loi(res, err);
    }
  });

  router.get("/don/:ma", async (req, res) => {
    try {
      const don = await tinhNang.traDon(String(req.params.ma));
      res.json({ don, trangThai: tinhNang.trangThai() });
    } catch (err) {
      loi(res, err);
    }
  });

  return router;
}

module.exports = { createTinhNangRouter };
