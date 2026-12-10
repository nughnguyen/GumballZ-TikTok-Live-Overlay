const express = require("express");
const { triggerRules, videos, overlayChannels, sounds } = require("../models");
const { parseRange } = require("../gift-range");
const { loiNguoiChoi } = require("../nguoi-choi");

const EVENT_TYPES = ["gift", "gift_range", "follow", "share", "like", "subscribe"];
const HANH_DONG = ["video", "obs_canh", "am_thanh"];

// Thời lượng giữ cảnh: 0 tới 600 giây. 0 nghĩa là ở lại luôn.
const GIAY_OBS_TOI_DA = 600;

const TEN_TOI_DA = 60;

// Trùng tên thì BÁO LỖI chứ không tự sửa. Model có thể tự thêm số vào đuôi để
// không bao giờ ghi hai dòng cùng tên, nhưng lặng lẽ đổi cái tên người ta vừa
// gõ thành "pháo hoa 2" là một cách rất hay để họ tưởng mình gõ đúng.
function tenBiTrung(ten, boQuaId) {
  const sach = String(ten || "").trim().toLowerCase();
  if (!sach) return false;
  return triggerRules
    .list()
    .some((r) => String(r.id) !== String(boQuaId) && String(r.name || "").trim().toLowerCase() === sach);
}

function validatePayload(body, boQuaId = null) {
  if (!EVENT_TYPES.includes(body.event_type)) {
    return "event_type không hợp lệ";
  }
  if (body.name !== undefined && body.name !== null) {
    if (String(body.name).trim().length > TEN_TOI_DA) {
      return `Tên hiệu ứng dài quá ${TEN_TOI_DA} ký tự`;
    }
    if (tenBiTrung(body.name, boQuaId)) {
      return "Tên hiệu ứng này đã dùng cho luật khác. Đặt tên khác đi.";
    }
  }
  const hanhDong = body.hanh_dong === undefined ? "video" : body.hanh_dong;
  if (!HANH_DONG.includes(hanhDong)) {
    return "Hành động không hợp lệ";
  }

  // Mỗi hành động kiểm phần của riêng nó. Bắt luật chuyển cảnh phải có video là
  // cách chắc chắn để không ai dùng được nó.
  if (hanhDong === "video") {
    if (!body.video_id || !videos.get(body.video_id)) {
      return "video_id không hợp lệ";
    }
  } else if (hanhDong === "obs_canh") {
    if (!String(body.obs_canh || "").trim()) {
      return "Chưa chọn cảnh OBS để chuyển sang";
    }
    // Số lẻ được: 2.5 giây là một quãng chuyển cảnh hợp lý.
    const giay = Number(body.obs_giay ?? 0);
    if (!Number.isFinite(giay) || giay < 0 || giay > GIAY_OBS_TOI_DA) {
      return `Thời lượng phải từ 0 đến ${GIAY_OBS_TOI_DA} giây`;
    }
  } else if (hanhDong === "am_thanh") {
    if (!body.sound_id || !sounds.get(body.sound_id)) {
      return "Chưa chọn file âm thanh trong thư viện";
    }
    const tu = Number(body.am_tu_ms ?? 0);
    if (!Number.isFinite(tu) || tu < 0) return "Điểm bắt đầu phát không hợp lệ";
    const den = body.am_den_ms;
    if (den !== null && den !== undefined && den !== "") {
      if (!Number.isFinite(Number(den)) || Number(den) <= tu) {
        return "Điểm kết thúc phải sau điểm bắt đầu (để trống = phát tới hết file)";
      }
    }
  }
  if (body.event_type === "like" && !Number(body.event_value)) {
    return "Cần nhập ngưỡng số like (số nguyên dương)";
  }
  if (body.event_type === "gift_range" && !parseRange(body.event_value)) {
    return "Khoảng giá trị không hợp lệ — điểm cuối phải lớn hơn hoặc bằng điểm đầu";
  }
  if (
    body.volume !== undefined &&
    body.volume !== null &&
    (!Number.isFinite(Number(body.volume)) || Number(body.volume) < 0 || Number(body.volume) > 100)
  ) {
    return "Âm lượng phải từ 0 đến 100";
  }
  if (
    body.repeat_combo !== undefined &&
    body.repeat_combo !== null &&
    ![0, 1, true, false].includes(body.repeat_combo)
  ) {
    return "repeat_combo phải là 0 hoặc 1";
  }
  // Bộ lọc Người chơi (10-11-2026): '' | 'tim-doi' | 'super-fan' | 'user:a,b'.
  const loiNguoi = loiNguoiChoi(body.nguoi_choi);
  if (loiNguoi) return loiNguoi;
  if (body.channel_id !== undefined && body.channel_id !== null) {
    const channel = overlayChannels.get(body.channel_id);
    if (!channel) return "Overlay không hợp lệ";
    // Luật tự động chỉ được bắn vào overlay hiệu ứng. Cho phép trỏ vào overlay
    // Stream Deck thì hai lớp trong OBS lại chồng lên nhau, đúng thứ mà việc
    // tách hai loại overlay sinh ra để tránh.
    if (channel.kind !== "effect") return "Luật tự động phải phát trên overlay hiệu ứng";
  }
  return null;
}

const router = express.Router();

router.get("/", (_req, res) => {
  res.json(triggerRules.list());
});

router.post("/", (req, res) => {
  const error = validatePayload(req.body);
  if (error) return res.status(400).json({ error });
  const rule = triggerRules.create(req.body);
  res.status(201).json(rule);
});

router.put("/:id", (req, res) => {
  const existing = triggerRules.get(req.params.id);
  if (!existing) return res.status(404).json({ error: "Không tìm thấy rule" });
  const error = validatePayload(req.body, req.params.id);
  if (error) return res.status(400).json({ error });
  const rule = triggerRules.update(req.params.id, req.body);
  res.json(rule);
});

// Công tắc Bật/Tắt ngoài bảng. Tách khỏi PUT vì nó chỉ đổi đúng một trường —
// bắt nó gửi lại cả luật thì mỗi lần gạt công tắc lại là một dịp ghi đè nhầm
// thứ gì đó người dùng đang sửa dở ở form bên trên.
router.patch("/:id/enabled", (req, res) => {
  const existing = triggerRules.get(req.params.id);
  if (!existing) return res.status(404).json({ error: "Không tìm thấy rule" });
  const { enabled } = req.body || {};
  if (typeof enabled !== "boolean") {
    return res.status(400).json({ error: "enabled phải là true hoặc false" });
  }
  const rule = triggerRules.setEnabled(req.params.id, enabled);
  // Tắt luật = bỏ luôn clip/tiếng của nó đang chạy hoặc đang chờ (08-11-2026).
  if (!enabled) req.app.locals.triggerEngine?.boLuat(existing.id);
  res.json(rule);
});

router.delete("/:id", (req, res) => {
  const existing = triggerRules.get(req.params.id);
  triggerRules.delete(req.params.id);
  if (existing) req.app.locals.triggerEngine?.boLuat(existing.id);
  res.json({ ok: true });
});

module.exports = router;
