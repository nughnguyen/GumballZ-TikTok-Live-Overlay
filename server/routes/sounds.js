// Music / Sound Effect: bàn phát file âm thanh nằm trong Stream Deck và Bảng
// điều khiển.
//
// Vì sao KHÔNG dùng lại /api/deck: ô Deck là một hàng đợi có trước có sau, một
// kênh mỗi lúc chỉ một clip, bấm ô khác là cắt ô đang chạy. Ô âm thanh thì
// ngược lại — chồng lên nhau là chuyện bình thường, và không cái nào cắt cái
// nào. Nhét hai luật chơi đó vào một bộ mã là cách chắc chắn để một hôm nào đó
// tiếng vỗ tay cắt mất nhạc nền.
const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { sounds, soundSlots, overlayChannels } = require("../models");
const { normalizeFilename, storageName } = require("../filenames");
const { UPLOADS_DIR, ensureDir } = require("../paths");

const COLORS = ["slate", "emerald", "sky", "violet", "amber", "rose", "teal", "zinc"];
const LABEL_MAX = 40;

// Trần cho fade. Một nút bấm tay dài vài giây thì fade hai giây mỗi đầu đã là
// quá tay; để rộng hơn nữa chỉ mở đường cho những con số vô nghĩa lọt vào DB.
const FADE_MAX_MS = 5000;

// Khoảng phát thuộc về FILE nào thì chỉ có nghĩa với file đó. Thay file khác
// vào ô mà giữ nguyên hai đầu cắt là chuyện chắc chắn sai: đoạn 12s–19s của bài
// cũ rơi vào giữa câu hát của bài mới, hoặc nằm quá cuối file và ô im hẳn.
const RESET_KHOANG_PHAT = { start_ms: 0, end_ms: null };

function soNguyenKhongAm(v) {
  return Number.isInteger(v) && v >= 0;
}

const uploadsDir = ensureDir(UPLOADS_DIR);

// Video làm âm thanh (08-11-2026): thả file video vào thư viện âm thanh, chỉ
// lấy TIẾNG. Không cần tách tiếng: mọi chỗ phát đều là `new Audio(url)`, và thẻ
// <audio> của Chromium phát đúng phần tiếng của mp4/webm/mov, bỏ qua hình. File
// giữ NGUYÊN đuôi video — đổi sang .mp3 (đuôi dự phòng của storageName) thì máy
// chủ gửi sai Content-Type và trình duyệt có thể từ chối phát.
const VIDEO_LAY_TIENG = new Set([".mp4", ".webm", ".mov", ".m4v"]);
const duoiCua = (ten) => path.extname(String(ten || "")).toLowerCase();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = duoiCua(file.originalname);
    if (VIDEO_LAY_TIENG.has(ext)) return cb(null, storageName(file.originalname, "video"));
    cb(null, storageName(file.originalname, "audio"));
  },
});

const upload = multer({
  storage,
  // Nhạc nền một buổi live có thể là một file dài; video làm âm thanh còn nặng
  // hơn (có cả hình) — 300MB vẫn chặn được người lỡ tay kéo nhầm một bộ phim.
  limits: { fileSize: 300 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    // Vài trình duyệt gửi .ogg / .m4a với mimetype "video/ogg" hay
    // "application/octet-stream", nên chỉ tin mimetype thôi là loại oan file
    // hợp lệ. Đuôi file mới là thứ quyết định tên trên đĩa (xem filenames.js),
    // nên cửa này chỉ cần chặn thứ rõ ràng không phải âm thanh.
    if (file.mimetype.startsWith("audio/")) return cb(null, true);
    const ext = duoiCua(file.originalname);
    const { ALLOWED_AUDIO_EXTENSIONS } = require("../filenames");
    if (ALLOWED_AUDIO_EXTENSIONS.has(ext) || VIDEO_LAY_TIENG.has(ext)) return cb(null, true);
    cb(new Error("Chỉ chấp nhận file âm thanh (mp3, wav, ogg, m4a…) hoặc video (mp4, webm, mov) để lấy tiếng"));
  },
});

module.exports = function createSoundsRouter(triggerEngine, io) {
  const router = express.Router();

  // Bàn âm thanh mở cùng lúc ở nhiều nơi — trang Stream Deck và mọi cửa sổ Bảng
  // điều khiển. Ai sửa thì bảo những chỗ kia nạp lại, đúng cách /api/deck làm.
  const broadcastChange = () => io && io.emit("sounds-changed");
  require("./doi-vi-tri")(router,soundSlots,broadcastChange);

  router.get("/", (_req, res) => {
    const dangKeu = new Set(triggerEngine.getPlayingSoundIds());
    const tamDung = new Set(triggerEngine.getPausedSoundIds());
    res.json({
      slots: soundSlots.list().map((s) => ({ ...s, is_playing: dangKeu.has(s.id), is_paused: tamDung.has(s.id) })),
      nhac: triggerEngine.trangThaiNhac(),
      files: sounds.list(),
    });
  });

  // Tải một file âm thanh lên và (tuỳ chọn) gán luôn vào một ô. Gán luôn là
  // đường đi thường gặp: người dùng bấm vào ô trống rồi chọn file.
  // Lỗi của multer (sai loại file, quá cỡ) trả JSON có câu tiếng Việt — trước
  // đây rơi xuống trang lỗi HTML của express và giao diện chỉ hiện "Tải lên thất bại".
  const nhanFile = (req, res, next) =>
    upload.single("sound")(req, res, (err) => {
      if (!err) return next();
      const error = err.code === "LIMIT_FILE_SIZE" ? "File quá lớn (tối đa 300MB)" : err.message || "Tải lên thất bại";
      res.status(400).json({ error });
    });

  router.post("/tep", nhanFile, (req, res) => {
    if (!req.file) return res.status(400).json({ error: "Thiếu file âm thanh" });
    const sound = sounds.create({
      filename: req.file.filename,
      // multer trả tên đã giải mã theo latin1 — xem server/filenames.js.
      original_name: normalizeFilename(req.file.originalname),
    });

    const slotId = req.body?.slotId ? Number(req.body.slotId) : null;
    if (slotId && soundSlots.get(slotId)) {
      soundSlots.update(slotId, { sound_id: sound.id, ...RESET_KHOANG_PHAT });
      broadcastChange();
    }
    res.status(201).json(sound);
  });

  router.post("/", (_req, res) => {
    const slot = soundSlots.create();
    broadcastChange();
    res.status(201).json(slot);
  });

  router.put("/:id", (req, res) => {
    const slot = soundSlots.get(Number(req.params.id));
    if (!slot) return res.status(404).json({ error: "Không tìm thấy ô" });

    const { sound_id, channel_id, volume, label, color, start_ms, end_ms, fade_in_ms, fade_out_ms, lap, loai, bam_lai } =
      req.body;

    if (sound_id !== undefined && sound_id !== null && !sounds.get(sound_id)) {
      return res.status(400).json({ error: "sound_id không hợp lệ" });
    }
    if (channel_id !== undefined && channel_id !== null) {
      const channel = overlayChannels.get(channel_id);
      if (!channel) return res.status(400).json({ error: "channel_id không hợp lệ" });
      // Cùng một lý do như ô Deck: tiếng đi ra ở lớp Stream Deck, không phải
      // lớp hiệu ứng tự động.
      if (channel.kind !== "deck") {
        return res.status(400).json({ error: "Ô âm thanh phải phát trên overlay Stream Deck" });
      }
    }
    if (volume !== undefined && (typeof volume !== "number" || volume < 0 || volume > 100)) {
      return res.status(400).json({ error: "volume phải từ 0 đến 100" });
    }
    if (color !== undefined && !COLORS.includes(color)) {
      return res.status(400).json({ error: "color không hợp lệ" });
    }
    if (label !== undefined && label !== null && typeof label !== "string") {
      return res.status(400).json({ error: "label không hợp lệ" });
    }
    if (lap !== undefined && typeof lap !== "boolean") {
      return res.status(400).json({ error: "lap phải là true hoặc false" });
    }
    if (loai !== undefined && !["sfx", "music"].includes(loai)) {
      return res.status(400).json({ error: "loai phải là sfx hoặc music" });
    }
    if (bam_lai !== undefined && !["tam-dung", "dung"].includes(bam_lai)) {
      return res.status(400).json({ error: "bam_lai phải là tam-dung hoặc dung" });
    }

    // Khoảng phát. So hai đầu với NHAU chứ không với độ dài file: độ dài chỉ
    // đọc được ở phía trình duyệt (server không giải mã audio), nên khoá cứng
    // nó ở đây là tự chuốc lấy một con số sẽ sai ngay khi file bị thay.
    if (start_ms !== undefined && !soNguyenKhongAm(start_ms)) {
      return res.status(400).json({ error: "start_ms phải là số mili giây không âm" });
    }
    if (end_ms !== undefined && end_ms !== null && !soNguyenKhongAm(end_ms)) {
      return res.status(400).json({ error: "end_ms phải là số mili giây không âm hoặc null" });
    }
    const dauMoi = start_ms !== undefined ? start_ms : slot.start_ms;
    const cuoiMoi = end_ms !== undefined ? end_ms : slot.end_ms;
    if (cuoiMoi !== null && cuoiMoi !== undefined && cuoiMoi <= dauMoi) {
      return res.status(400).json({ error: "Điểm kết thúc phải nằm sau điểm bắt đầu" });
    }
    for (const [ten, giaTri] of [
      ["fade_in_ms", fade_in_ms],
      ["fade_out_ms", fade_out_ms],
    ]) {
      if (giaTri === undefined) continue;
      if (!soNguyenKhongAm(giaTri) || giaTri > FADE_MAX_MS) {
        return res.status(400).json({ error: `${ten} phải từ 0 đến ${FADE_MAX_MS} ms` });
      }
    }

    // Đổi file thì khoảng cắt cũ phải đi theo file cũ — trừ khi chính lượt gọi
    // này đặt lại hai đầu (giao diện gán file rồi cắt ngay trong một nhịp).
    const doiFile = sound_id !== undefined && sound_id !== slot.sound_id;
    const khoangPhat =
      doiFile && start_ms === undefined && end_ms === undefined
        ? RESET_KHOANG_PHAT
        : { start_ms, end_ms };

    const updated = soundSlots.update(slot.id, {
      sound_id,
      channel_id,
      volume,
      color,
      label: label === undefined ? undefined : label ? label.trim().slice(0, LABEL_MAX) || null : null,
      ...khoangPhat,
      fade_in_ms,
      fade_out_ms,
      lap,
      loai,
      bam_lai,
    });
    broadcastChange();
    res.json(updated);
  });

  router.delete("/:id", (req, res) => {
    const id = Number(req.params.id);
    // Ô đang kêu mà bị xoá thì tiếng phải tắt theo — nếu không nó kêu tới hết
    // file trong một cái ô không còn tồn tại để bấm tắt.
    triggerEngine.stopSound(id);
    soundSlots.delete(id);
    broadcastChange();
    res.json({ ok: true });
  });

  // Bấm một ô. Đang im thì kêu; đang kêu thì tuỳ LOẠI ô (xem bamSound trong
  // trigger-engine.js): SFX phát lại từ đầu, Music tạm dừng / tiếp tục hay
  // dừng hẳn.
  //
  // MỘT đường vào cho mọi việc, không phải nhiều route play/stop như bên Deck.
  // Ở đây "đang kêu hay không" chỉ server biết chắc, và để trang tự quyết rồi
  // gọi đúng route thì hai cửa sổ mở cùng lúc sẽ có lúc gọi ngược nhau.
  router.post("/:id/bam", (req, res) => {
    const slot = soundSlots.get(Number(req.params.id));
    if (!slot) return res.status(404).json({ error: "Không tìm thấy ô" });

    const kq = triggerEngine.bamSound(slot);
    if (kq.error) return res.status(400).json({ error: kq.error });
    res.json({ ok: true, playing: Boolean(kq.playing), paused: Boolean(kq.paused) });
  });

  // Nút chung giữa dòng tiêu đề: tạm dừng mọi nhạc đang kêu / cho chạy tiếp.
  router.post("/nhac", (_req, res) => {
    res.json({ ok: true, ...triggerEngine.batTatNhac() });
  });

  router.post("/tat-het", (_req, res) => {
    triggerEngine.stopAllSounds();
    res.json({ ok: true });
  });

  // Xoá hẳn file khỏi đĩa. Chỉ gọi khi không còn ô nào trỏ vào nó.
  router.delete("/tep/:id", (req, res) => {
    const sound = sounds.get(Number(req.params.id));
    if (!sound) return res.status(404).json({ error: "Không tìm thấy file" });
    if (sounds.dangDungBoi(sound.id)) {
      return res.status(400).json({ error: "Còn ô âm thanh hoặc luật hiệu ứng tự động đang dùng file này." });
    }
    const filePath = path.join(uploadsDir, sound.filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    sounds.delete(sound.id);
    res.json({ ok: true });
  });

  return router;
};
