const express = require("express");
const fs = require("fs");
const path = require("path");
const { overlayChannels } = require("../models");

const TEMPLATE_PATH = path.join(__dirname, "..", "..", "public", "overlay", "index.html");

function renderOverlay(res, channelId) {
  if (!channelId) {
    return res.status(404).send("Không có overlay nào được cấu hình.");
  }
  const html = fs
    .readFileSync(TEMPLATE_PATH, "utf8")
    .replace("{{CHANNEL_ID}}", String(channelId));
  res.type("html").send(html);
}

// --- Đường mới: /gumballz/hieuung1, /gumballz/video1 --------------------
// Đuôi URL nói luôn nó là overlay gì, nên dán năm Browser Source vào OBS mà vẫn
// biết cái nào ra cái nào — id thì nhìn không ra.
const slugRouter = express.Router();
slugRouter.get("/:slug", (req, res) => {
  const channel = overlayChannels.getBySlug(req.params.slug);
  if (!channel) return res.status(404).send("Không tìm thấy overlay này.");
  renderOverlay(res, channel.id);
});

// --- Đường cũ: /overlay và /overlay/:id ------------------------------------
// Giữ nguyên để những Browser Source đã dán từ trước không chết sau khi cập nhật.
const legacyRouter = express.Router();
legacyRouter.get("/", (_req, res) => {
  renderOverlay(res, overlayChannels.getDefault()?.id);
});
legacyRouter.get("/:id", (req, res) => {
  const channel = overlayChannels.get(req.params.id);
  if (!channel) return res.status(404).send("Không tìm thấy overlay này.");
  renderOverlay(res, channel.id);
});

module.exports = legacyRouter;
module.exports.slugRouter = slugRouter;
