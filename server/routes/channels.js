const express = require("express");
const { overlayChannels, CHANNEL_KINDS } = require("../models");

const router = express.Router();

// ?kind=effect | deck để lấy riêng một loại; không truyền thì trả cả hai.
router.get("/", (req, res) => {
  const kind = req.query.kind;
  if (kind && !CHANNEL_KINDS.includes(kind)) {
    return res.status(400).json({ error: "kind không hợp lệ" });
  }
  res.json(kind ? overlayChannels.listByKind(kind) : overlayChannels.list());
});

router.post("/", (req, res) => {
  const name = (req.body.name || "").trim();
  const kind = req.body.kind || "effect";
  if (!name) return res.status(400).json({ error: "Thiếu tên overlay" });
  if (!CHANNEL_KINDS.includes(kind)) {
    return res.status(400).json({ error: "kind không hợp lệ" });
  }
  res.status(201).json(overlayChannels.create(name, kind));
});

// Chỉ đổi được TÊN. Đuôi URL do app đặt và giữ nguyên đời: người dùng đã dán nó
// vào một Browser Source trong OBS, đổi đi là overlay đó chết mà không báo gì.
router.put("/:id", (req, res) => {
  const name = (req.body.name || "").trim();
  if (!name) return res.status(400).json({ error: "Thiếu tên overlay" });
  if (!overlayChannels.get(req.params.id)) {
    return res.status(404).json({ error: "Không tìm thấy overlay" });
  }
  res.json(overlayChannels.rename(req.params.id, name));
});

router.delete("/:id", (req, res) => {
  try {
    overlayChannels.delete(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
