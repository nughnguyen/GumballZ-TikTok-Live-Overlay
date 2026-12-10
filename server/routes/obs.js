// Kết nối tới OBS và mấy việc sai bảo nó. Xem server/obs.js.
const express = require("express");
const obs = require("../obs");

const router = express.Router();

// Trạng thái + cấu hình. Mật khẩu KHÔNG đi ra ngoài, chỉ báo là đã đặt hay
// chưa: trang quản trị nằm sau lớp đăng nhập, nhưng một mật khẩu đã lưu thì
// không có lý do gì phải rời khỏi máy chủ thêm lần nào nữa.
router.get("/", (_req, res) => {
  const ch = obs.docCauHinh();
  res.json({
    ...obs.doc(),
    url: ch.url,
    coMatKhau: Boolean(ch.matKhau),
  });
});

router.put("/", (req, res) => {
  const { url, matKhau, bat } = req.body || {};
  if (url !== undefined && !/^wss?:\/\//i.test(String(url || ""))) {
    return res.status(400).json({ error: "Địa chỉ phải bắt đầu bằng ws:// hoặc wss://" });
  }
  const ch = obs.luuCauHinh({ url, matKhau, bat });
  res.json({ ...obs.doc(), url: ch.url, coMatKhau: Boolean(ch.matKhau) });
});

// Đọc lại danh sách cảnh. Người dùng vừa thêm cảnh trong OBS thì bấm nút này
// chứ không phải mở lại app.
router.post("/doc-canh", async (_req, res) => {
  await obs.docDanhSachCanh();
  res.json(obs.doc());
});

// Bắn thử một lần chuyển cảnh, để người dùng thấy ngay là nó chạy được — thay
// vì phải chờ một món quà thật mới biết mình cấu hình đúng hay sai.
router.post("/thu-chuyen-canh", async (req, res) => {
  const { canh, giay } = req.body || {};
  try {
    await obs.chuyenCanh(String(canh || ""), Number(giay) || 0);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: String(err?.message || err) });
  }
});

// Chèn nhanh nguồn Browser "GumballZ <tính năng>" vào cảnh đang phát (public/shared/chen-obs.js).
// Chỉ nhận URL của chính app (127.0.0.1 / localhost) — nút này không phải cửa để nhét trang lạ vào OBS.
router.post("/chen", async (req, res) => {
  const url = String(req.body?.url || "");
  const ten = String(req.body?.ten || "").replace(/\s+/g, " ").trim().slice(0, 60);
  let u;
  try { u = new URL(url); } catch { return res.status(400).json({ error: "URL không hợp lệ." }); }
  if (!/^https?:$/.test(u.protocol) || !["127.0.0.1", "localhost"].includes(u.hostname)) return res.status(400).json({ error: "Chỉ chèn được URL của app GumballZ Live." });
  if (!/^GumballZ\b/.test(ten)) return res.status(400).json({ error: "Tên nguồn phải bắt đầu bằng GumballZ." });
  try {
    res.json({ ok: true, ...(await obs.chenNguon({ url: u.href, ten })) });
  } catch (err) {
    res.status(err?.status || 400).json({ error: String(err?.message || err), canCaiDat: Boolean(err?.canCaiDat), coMatKhau: Boolean(obs.docCauHinh().matKhau) });
  }
});

module.exports = router;
