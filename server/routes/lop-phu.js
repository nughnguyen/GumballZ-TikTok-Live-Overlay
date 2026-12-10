// Cài đặt Lớp phủ màn hình — bố cục các khối và bảng quà tặng. Nằm sau lớp
// đăng nhập; trang OBS không gọi được tới đây (Browser Source không đăng nhập
// được), nó nhận mọi thứ qua socket "lop-phu".
const express = require("express");

function createLopPhuRouter(lopPhu) {
  const router = express.Router();

  router.get("/", (_req, res) => {
    res.json(lopPhu.getState());
  });

  router.post("/config", (req, res) => {
    res.json(lopPhu.setConfig(req.body || {}));
  });

  // Xoá tổng quà của buổi này — bảng quà về 0, cấu hình giữ nguyên.
  router.post("/dat-lai", (_req, res) => {
    lopPhu.datLai();
    res.json({ ok: true });
  });

  // Cộng thử vào một ô, để xem hoạt ảnh nhận quà mà không cần ai tặng thật.
  // KHÔNG đi qua bộ máy luật: bấm thử một ô trên bảng quà không được phép bắn
  // hiệu ứng lên sóng.
  router.post("/thu", (req, res) => {
    const ok = lopPhu.thu(String(req.body?.id || ""), req.body?.soLuong);
    if (!ok) return res.status(404).json({ error: "Không tìm thấy ô quà" });
    res.json({ ok: true });
  });

  // Số viên đang có trong Hủ quà + trạng thái trò chơi Đạo Chích & Thiên Thần.
  router.get("/hu", (_req, res) => {
    const hu = lopPhu.getHu();
    res.json({
      soVien: hu.vien.length,
      biTrom: hu.biTrom || 0,
      xuBiTrom: hu.xuBiTrom || 0,
      khien: hu.khien || 0,
    });
  });

  // Đổ hủ: Hủ quà trống trơn, trang OBS cũng trống theo.
  router.post("/do-hu", (_req, res) => {
    lopPhu.doHu(true);
    res.json({ ok: true });
  });

  // Đồng bộ các viên quà thả thử vào Hủ quà trên server để khi bấm thử Trộm / Giải Cứu không bị lệch.
  router.post("/hu-tha-thu", (req, res) => {
    lopPhu.thaThuHu(req.body?.qua || []);
    const hu = lopPhu.getHu();
    res.json({ ok: true, soVien: hu.vien.length });
  });

  // Bắn thử một lượt Trộm Quà hoặc Giải Cứu Quà trên Hủ quà để xem trước hoạt ảnh.
  router.post("/tro-choi-thu", (req, res) => {
    const kq = lopPhu.thuTroChoi(req.body || {});
    if (!kq) return res.status(403).json({ error: "Chưa mở Trò chơi Trộm & Trả quà — bấm Dùng thử 30 ngày trong mục Hủ quà" });
    res.json({ ok: true, ketQua: kq });
  });

  return router;
}

module.exports = { createLopPhuRouter };
