// Cài đặt Vòng quay may mắn — nằm sau lớp đăng nhập. Trang OBS không gọi được
// tới đây (Browser Source không đăng nhập được), nó nhận mọi thứ qua socket
// "vong-quay" / "vong-quay-quay".
const express = require("express");

function createVongQuayRouter(vongQuay) {
  const router = express.Router();

  router.get("/", (_req, res) => res.json(vongQuay.getState()));

  router.post("/config", (req, res) => res.json(vongQuay.setConfig(req.body || {})));

  // Nút Bắt đầu / Nhanh trong app. Quay được cả khi chưa có quyền: khung xem
  // trước vẫn diễn, chỉ trang OBS là không hiện vòng quay.
  router.post("/quay", (req, res) => {
    const kq = vongQuay.quay({
      cauHinh: req.body?.cauHinh,
      nhanh: req.body?.nhanh === true,
      nguon: "tay",
    });
    if (kq.loi) return res.status(400).json({ error: kq.loi });
    res.json(kq);
  });

  // Tạm dừng / Tiếp tục: lượt đang quay xong mới dừng (xem datTamDung).
  router.post("/tam-dung", (req, res) => res.json({ tamDung: vongQuay.datTamDung(req.body?.tamDung === true) }));

  // Kết thúc: dừng ngay, bỏ hàng chờ.
  router.post("/ket-thuc", (_req, res) => {
    vongQuay.ketThuc();
    res.json({ ok: true });
  });

  return router;
}

module.exports = { createVongQuayRouter };
