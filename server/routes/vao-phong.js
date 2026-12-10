// Cài đặt Hiệu ứng vào phòng — sau lớp đăng nhập. Trang OBS nhận mọi thứ qua
// socket "vao-phong" / "vao-phong-luot".
const express = require("express");

function createVaoPhongRouter(vaoPhong) {
  const router = express.Router();
  router.get("/", (_req, res) => res.json(vaoPhong.getState()));
  router.post("/config", (req, res) => {
    for (const q of Array.isArray(req.body?.quyTac) ? req.body.quyTac : []) {
      const old = vaoPhong.config.quyTac.find(x => x.id === q.id);
      if (q.khung && !vaoPhong.duocDungKhung(q.khung) && old?.khung !== q.khung) return res.status(402).json({error:"Mua gói 50 Video User để mở khóa bộ khung mới.",chuaMua:true});
    }
    vaoPhong.setConfig(req.body || {});
    res.json(vaoPhong.getState().config);
  });
  // Nút "Thử" của một luật: diễn ngay trên lớp phủ (cả OBS) với người mẫu.
  router.post("/thu", (req, res) => {
    const luot = vaoPhong.thu(String(req.body?.id || ""));
    if (!luot) return res.status(400).json({ error: "Luật không có khung / video để hiện" });
    res.json(luot);
  });
  // Ô "Chạy thử": giả lập một người vào phòng (tên, @ID, cấp, tim đội).
  router.post("/gia-lap", (req, res) => res.json(vaoPhong.giaLap(req.body || {})));
  // Bàn thử "Chúc mừng lên cấp tim đội" (24-10-2026): đi đúng hàng đợi của OBS.
  router.post("/len-cap/gia-lap", (req, res) => res.json(vaoPhong.giaLapLenCap(req.body || {})));
  return router;
}

// Ảnh đại diện TikTok ở domain khác: trang OBS vẽ nó lên canvas để cắt tròn
// cho khung SVGA, mà ảnh khác domain làm "bẩn" canvas — không xuất ra được.
// App tải hộ (chỉ ảnh từ CDN của TikTok) rồi trả lại cùng domain. Mở công khai
// như trang OBS (Browser Source không đăng nhập được).
const MAY_CHO_PHEP = /(^|\.)(tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com|ibyteimg\.com|byteimg\.com|muscdn\.com)$/i;
const boNho = new Map(); // url -> { luc, type, body }
function createAnhNgoaiRouter() {
  const router = express.Router();
  router.get("/", async (req, res) => {
    let u;
    try {
      u = new URL(String(req.query.u || ""));
    } catch {
      return res.status(400).end();
    }
    if (u.protocol !== "https:" || !MAY_CHO_PHEP.test(u.hostname)) return res.status(403).end();
    const khoa = u.toString();
    const co = boNho.get(khoa);
    if (co && Date.now() - co.luc < 30 * 60_000) return res.type(co.type).set("Cache-Control", "max-age=1800").send(co.body);
    try {
      const r = await fetch(khoa, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) return res.status(502).end();
      const type = r.headers.get("content-type") || "image/jpeg";
      if (!/^image\//i.test(type)) return res.status(415).end();
      const body = Buffer.from(await r.arrayBuffer());
      if (body.length > 2_000_000) return res.status(413).end();
      boNho.set(khoa, { luc: Date.now(), type, body });
      if (boNho.size > 300) boNho.delete(boNho.keys().next().value);
      res.type(type).set("Cache-Control", "max-age=1800").send(body);
    } catch {
      res.status(504).end();
    }
  });
  return router;
}

module.exports = { createVaoPhongRouter, createAnhNgoaiRouter };
