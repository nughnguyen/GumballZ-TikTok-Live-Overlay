const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { videos } = require("../models");
const { normalizeFilename, storageName } = require("../filenames");
const { moThuMuc, laMayNay } = require("../mo-thu-muc");
const { timVideoTrung } = require("../video-trung");

const { UPLOADS_DIR, ensureDir } = require("../paths");

const uploadsDir = ensureDir(UPLOADS_DIR);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  // Quy tắc đặt tên và danh sách đuôi cho phép nằm ở server/filenames.js, dùng
  // chung với đường tải video từ kho hiệu ứng trên đám mây.
  filename: (_req, file, cb) => cb(null, storageName(file.originalname)),
});

const upload = multer({
  storage,
  limits: { fileSize: 200 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("video/")) {
      return cb(new Error("Chỉ chấp nhận file video"));
    }
    cb(null, true);
  },
});

const router = express.Router();

// Thư viện chính (trang Phát Video, Stream Deck) KHÔNG gồm clip của kho
// riêng (cột `kho`, vd "vao-phong"); ?kho=<tên> trả đúng kho đó, ?tatCa=1
// trả hết.
const KHO_RIENG = ["vao-phong"];
router.get("/", (req, res) => {
  const ds = videos.list();
  if (req.query.tatCa) return res.json(ds);
  const kho = KHO_RIENG.includes(req.query.kho) ? req.query.kho : null;
  res.json(ds.filter((v) => (v.kho || null) === kho));
});

router.post("/", upload.single("video"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Thiếu file video" });

  // Đã có đúng clip này trong thư viện (giống từng byte, tên có thể khác) thì
  // bỏ bản vừa nhận và trả về dòng cũ, kèm cờ `trung` để giao diện báo cho
  // người dùng. Chỗ gọi vẫn nhận được một video hợp lệ để gán vào ô / luật.
  const trung = await timVideoTrung(req.file.path, { boQua: req.file.filename }).catch(() => null);
  if (trung) {
    fs.rmSync(req.file.path, { force: true });
    return res.status(200).json({ ...trung, trung: true });
  }

  const video = videos.create({
    filename: req.file.filename,
    // multer hands this over decoded as latin1 — see server/filenames.js.
    original_name: normalizeFilename(req.file.originalname),
    kho: KHO_RIENG.includes(req.body?.kho) ? req.body.kho : null,
  });
  res.status(201).json(video);
});

// Đổi tên hiển thị. Không đụng tới file trên đĩa, cũng không đụng tới
// original_name — xem ghi chú ở models.js.
router.patch("/:id", (req, res) => {
  const video = videos.get(Number(req.params.id));
  if (!video) return res.status(404).json({ error: "Không tìm thấy video." });

  const ten = String(req.body?.displayName ?? "").trim();
  if (ten.length > 120) {
    return res.status(400).json({ error: "Tên dài quá 120 ký tự." });
  }
  res.json(videos.rename(video.id, ten));
});

// Mở File Explorer ngay tại file này. Người dùng cần nó để chép clip sang máy
// khác, đổi tên file thật, hay chỉ để biết thứ mình vừa tải về nằm ở đâu — vì
// thư mục uploads nằm trong hồ sơ người dùng chứ không nằm cạnh app.
router.post("/:id/mo-thu-muc", (req, res) => {
  const video = videos.get(Number(req.params.id));
  if (!video) return res.status(404).json({ error: "Không tìm thấy video." });

  if (!laMayNay(req)) {
    return res.status(403).json({
      error: "Chỉ mở được thư mục trên chính máy đang chạy GumballZ Live.",
    });
  }

  const filePath = path.join(uploadsDir, video.filename);
  if (!fs.existsSync(filePath)) {
    // Hàng trong database mà không có file trên đĩa: nói thẳng ra, đừng mở một
    // cửa sổ trống rồi để người dùng tự đoán.
    return res.status(404).json({ error: "File không còn trong thư mục video." });
  }

  moThuMuc(filePath);
  res.json({ ok: true });
});

router.delete("/:id", (req, res) => {
  const video = videos.get(req.params.id);
  if (!video) return res.status(404).json({ error: "Không tìm thấy video" });
  const filePath = path.join(uploadsDir, video.filename);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  videos.delete(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
