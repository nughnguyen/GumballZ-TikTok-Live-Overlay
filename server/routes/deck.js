const express = require("express");
const { deckSlots, videos, overlayChannels } = require("../models");

const CROPS = ["auto", "bottom", "center", "top", "contain"];
const DISPLAY_MODES = ["thumbnail", "text"];
const COLORS = ["slate", "emerald", "sky", "violet", "amber", "rose", "teal", "zinc"];
const LABEL_MAX = 40;

module.exports = function createDeckRouter(triggerEngine, io) {
  const router = express.Router();

  // The deck is open in more than one place at once — the full page and any
  // number of pad windows. Whoever changes a slot tells the others to reload
  // so they don't drift apart.
  const broadcastChange = () => io && io.emit("deck-changed");
  require("./doi-vi-tri")(router,deckSlots,broadcastChange);

  router.get("/", (_req, res) => {
    const activeIds = new Set(triggerEngine.getActiveSlotIds());
    res.json(deckSlots.list().map((s) => ({ ...s, is_playing: activeIds.has(s.id) })));
  });

  router.post("/", (_req, res) => {
    const slot = deckSlots.create();
    broadcastChange();
    res.status(201).json(slot);
  });

  router.put("/:id", (req, res) => {
    const slot = deckSlots.get(req.params.id);
    if (!slot) return res.status(404).json({ error: "Không tìm thấy ô" });

    const { video_id, channel_id, volume, thumbnail_percent, thumbnail_crop, label, display_mode, color } =
      req.body;
    if (video_id !== undefined && video_id !== null && !videos.get(video_id)) {
      return res.status(400).json({ error: "video_id không hợp lệ" });
    }
    if (channel_id !== undefined && channel_id !== null) {
      const channel = overlayChannels.get(channel_id);
      if (!channel) return res.status(400).json({ error: "channel_id không hợp lệ" });
      if (channel.kind !== "deck") {
        return res.status(400).json({ error: "Ô Stream Deck phải phát trên overlay Stream Deck" });
      }
    }
    if (volume !== undefined && (typeof volume !== "number" || volume < 0 || volume > 100)) {
      return res.status(400).json({ error: "volume phải từ 0 đến 100" });
    }
    if (
      thumbnail_percent !== undefined &&
      (typeof thumbnail_percent !== "number" || thumbnail_percent < 0 || thumbnail_percent > 100)
    ) {
      return res.status(400).json({ error: "thumbnail_percent phải từ 0 đến 100" });
    }
    if (thumbnail_crop !== undefined && !CROPS.includes(thumbnail_crop)) {
      return res.status(400).json({ error: "thumbnail_crop không hợp lệ" });
    }
    if (display_mode !== undefined && !DISPLAY_MODES.includes(display_mode)) {
      return res.status(400).json({ error: "display_mode không hợp lệ" });
    }
    if (color !== undefined && !COLORS.includes(color)) {
      return res.status(400).json({ error: "color không hợp lệ" });
    }
    if (label !== undefined && label !== null && typeof label !== "string") {
      return res.status(400).json({ error: "label không hợp lệ" });
    }

    const updated = deckSlots.update(req.params.id, {
      video_id,
      channel_id,
      volume,
      thumbnail_percent,
      thumbnail_crop,
      display_mode,
      color,
      label: label === undefined ? undefined : label ? label.trim().slice(0, LABEL_MAX) || null : null,
    });
    broadcastChange();
    res.json(updated);
  });

  router.delete("/:id", (req, res) => {
    deckSlots.delete(req.params.id);
    broadcastChange();
    res.json({ ok: true });
  });

  // Play the video assigned to a slot on the overlay channel it's assigned
  // to, bypassing trigger rules entirely.
  router.post("/:id/play", (req, res) => {
    const slot = deckSlots.get(req.params.id);
    if (!slot) return res.status(404).json({ error: "Không tìm thấy ô" });
    if (!slot.video_id) return res.status(400).json({ error: "Ô này chưa gán video" });
    if (!slot.channel_id) return res.status(400).json({ error: "Ô này chưa chọn overlay" });
    // playNow chu khong phai enqueue: bam tay phai doi video ngay, xem chu
    // thich trong trigger-engine.js.
    triggerEngine.playNow(slot.channel_id, {
      ruleId: null,
      // Bấm tay: vẫn lên sóng kể cả khi hiệu ứng tự động đang tạm dừng.
      manual: true,
      slotId: slot.id,
      videoUrl: `/uploads/${slot.video_filename}`,
      videoName: slot.label || slot.video_display_name || slot.video_original_name,
      volume: slot.volume,
      eventType: "deck",
      eventValue: null,
      user: "Deck",
    });
    res.json({ ok: true });
  });

  // Manually cut whatever is currently playing on this slot's channel.
  router.post("/:id/stop", (req, res) => {
    const slot = deckSlots.get(req.params.id);
    if (!slot) return res.status(404).json({ error: "Không tìm thấy ô" });
    if (!slot.channel_id) return res.status(400).json({ error: "Ô này chưa chọn overlay" });
    triggerEngine.stop(slot.channel_id);
    res.json({ ok: true });
  });

  return router;
};
