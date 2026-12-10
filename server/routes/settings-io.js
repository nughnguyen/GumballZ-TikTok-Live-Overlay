// Xuất và nhập toàn bộ thiết lập hiệu ứng bằng một file JSON.
//
// Mục đích: dựng lại y nguyên cấu hình trên một máy mới mà không phải bấm lại
// từng luật, từng ô Stream Deck.
//
// Điều KHÔNG nằm trong file này, và không thể nằm: bản thân các file video.
// Chúng nặng 50–60MB mỗi cái và bắt buộc phải là file trên ổ cứng của máy đang
// live — OBS đọc thẳng từ đĩa, đó là lý do overlay không bao giờ giật. Nên file
// JSON chỉ mang TÊN video, còn việc mang file sang là việc chép thư mục.
//
// Ghép lại theo hai đường, thử lần lượt:
//   1. Trùng `filename` — khi người dùng chép nguyên thư mục uploads sang. Khớp
//      tuyệt đối, không phụ thuộc tên hiển thị.
//   2. Trùng `originalName` — khi người dùng tải lại video từ file gốc. Tên
//      hiển thị là thứ con người nhận ra, và nó theo file qua mọi lần tải lên.
//
// Video nào không ghép được thì báo tên ra, và mọi luật/ô cần nó bị bỏ qua chứ
// không dựng nửa vời.
const express = require("express");
const fs = require("fs");
const path = require("path");
const db = require("../db");
const paths = require("../paths");
const {
  videos,
  triggerRules,
  deckSlots,
  overlayChannels,
  settings,
  sounds,
} = require("../models");

// Luật "Phát âm thanh" trong tệp sao lưu chỉ mang TÊN file (10-11-2026): tìm lại trong thư viện âm thanh
// của máy đang nhập — đúng tên file đã lưu trước (cùng máy), rồi tới tên gốc lúc tải lên (máy khác).
const tenAmThieu = (a) => a.displayName || a.originalName || a.filename || "(file âm thanh)";
// Tên cảnh OBS trong tệp sao lưu (12-11): tệp có thể do người khác đưa, nên chỉ nhận CHUỖI, bỏ ký tự điều khiển,
// tối đa 200 ký tự. Sai kiểu / quá dài = luật bị bỏ qua (đừng cắt bừa: cảnh cắt cụt là cảnh không tồn tại).
// Giao diện vẫn phải escape khi vẽ — đây chỉ là lớp chặn thứ hai.
function canhTuTep(x) {
  if (typeof x !== "string") return "";
  const sach = x.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, "").trim();
  return sach.length > 0 && sach.length <= 200 ? sach : "";
}

function timAm(dsAm, a) {
  if (!a || typeof a !== "object") return null;
  return (
    dsAm.find((x) => a.filename && x.filename === a.filename) ||
    dsAm.find((x) => a.originalName && x.original_name === a.originalName) ||
    null
  );
}

const APP_TAG = "GumballZ Live";
const FORMAT_VERSION = 1;
const LIKEBOARD_KEY = "likeboard_config";
// Bố cục Lớp phủ màn hình và các ô của bảng quà — xem server/lop-phu.js. Đi
// chung phần "likeboard" của file xuất: cả hai nằm trên cùng một trang OBS.
// Tổng quà của buổi live KHÔNG mang theo: đó là số liệu, không phải cài đặt.
const LOP_PHU_KEY = "lop_phu";
// Vòng quay may mắn (04-10-2026) đi chung phần "likeboard" của bản xuất như
// Lớp phủ màn hình: cả hai là đồ trang trí trên sóng, cùng một ô chọn.
const VONG_QUAY_KEY = "vong_quay";
const VAO_PHONG_KEY = "vao_phong";
// Trò chơi (18-11-2026): danh sách trò + cấu hình, đi chung phần "likeboard" như Vòng quay.
const TRO_CHOI_KEY = "tro_choi";

// index.js gắn vào đây việc phải làm sau khi nhập: vài thứ đang sống trong bộ
// nhớ (bảng thả tim, lớp phủ) chỉ đọc settings lúc khởi động.
let sauKhiNhap = () => {};
function datSauKhiNhap(fn) {
  sauKhiNhap = typeof fn === "function" ? fn : () => {};
}

// Các khoá cấu hình đáng mang sang máy mới. Cố tình KHÔNG mang
// `tiktok_username` (mỗi máy một kênh) và không mang gì dính tới đăng nhập.
const PORTABLE_SETTINGS = ["chrome_hidden", "auto_reconnect", "auto_watch"];

function fileBytes(filename) {
  try {
    return fs.statSync(path.join(paths.UPLOADS_DIR, filename)).size;
  } catch {
    return null;
  }
}

// Những phần người dùng tick chọn khi xuất file. Bỏ tick phần nào thì phần đó
// VẮNG MẶT hẳn trong file, chứ không phải là một mảng rỗng — bên nhập phân biệt
// hai thứ đó: vắng mặt nghĩa là "đừng đụng vào", rỗng nghĩa là "xoá sạch".
const EXPORT_PARTS = ["triggers", "deck", "likeboard", "settings"];

function buildExport(parts = EXPORT_PARTS) {
  const want = new Set(parts);
  const channelRows = overlayChannels.list();
  // Tham chiếu kênh bằng THỨ TỰ trong mảng, không bằng id: id trên máy mới gần
  // như chắc chắn khác, còn thứ tự thì đi theo file.
  const channelIndex = new Map(channelRows.map((c, i) => [c.id, i]));

  const videoRows = videos.list();
  const videoById = new Map(videoRows.map((v) => [v.id, v]));
  const videoRef = (id) => {
    const v = videoById.get(id);
    if (!v) return null;
    return {
      filename: v.filename,
      originalName: v.original_name,
      bytes: fileBytes(v.filename),
    };
  };

  const cfg = settings.get(LIKEBOARD_KEY);
  const portable = {};
  for (const key of PORTABLE_SETTINGS) {
    const value = settings.get(key);
    if (value !== null) portable[key] = value;
  }

  const out = {
    app: APP_TAG,
    formatVersion: FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    parts: [...want],
    // Overlay luôn đi kèm: cả luật lẫn ô Deck đều tham chiếu tới chúng, mà tham
    // chiếu là theo THỨ TỰ trong mảng này. Thiếu nó thì bên nhập không biết
    // "overlay số 1" là cái nào.
    overlayChannels: channelRows.map((c) => ({
      name: c.name,
      kind: c.kind,
      slug: c.slug,
    })),
    videos: videoRows.map((v) => ({
      filename: v.filename,
      originalName: v.original_name,
      bytes: fileBytes(v.filename),
    })),
  };

  if (want.has("triggers")) {
    out.triggerRules = triggerRules.list().map((r) => ({
      name: r.name,
      eventType: r.event_type,
      eventValue: r.event_value,
      cooldownSeconds: r.cooldown_seconds,
      volume: r.volume,
      enabled: r.enabled ? 1 : 0,
      repeatCombo: r.repeat_combo ? 1 : 0,
      // Bộ lọc Người chơi (10-11-2026); rỗng = tất cả.
      nguoiChoi: r.nguoi_choi || "",
      channel: channelIndex.has(r.channel_id)
        ? channelIndex.get(r.channel_id)
        : null,
      video: videoRef(r.video_id),
      // Hành động của luật (10-11-2026). Trước đây tệp chỉ mang video, nên luật "Chuyển cảnh OBS"
      // (kể cả luật chạy bộ FX của GumballZ Studio — cảnh "FX · …") và luật "Phát âm thanh" biến mất sau
      // khi khôi phục. Tệp cũ không có hanhDong = luật video như xưa.
      hanhDong: r.hanh_dong === "obs_canh" || r.hanh_dong === "am_thanh" ? r.hanh_dong : "video",
      obsCanh: r.hanh_dong === "obs_canh" ? r.obs_canh || null : null,
      obsGiay: r.hanh_dong === "obs_canh" ? Number(r.obs_giay) || 0 : 0,
      // File âm thanh KHÔNG nằm trong tệp sao lưu: chỉ ghi tên để tìm lại trong thư viện âm thanh
      // của máy nhập (cùng máy thì còn nguyên; máy khác phải tải file lên trước).
      amThanh:
        r.hanh_dong === "am_thanh" && r.sound_filename
          ? { filename: r.sound_filename, originalName: r.sound_original_name || null, displayName: r.sound_display_name || null }
          : null,
      amTuMs: r.hanh_dong === "am_thanh" ? Number(r.am_tu_ms) || 0 : 0,
      amDenMs: r.hanh_dong === "am_thanh" && r.am_den_ms != null ? Number(r.am_den_ms) : null,
      amFadeVaoMs: r.hanh_dong === "am_thanh" ? r.am_fade_vao_ms ?? 100 : 100,
      amFadeRaMs: r.hanh_dong === "am_thanh" ? r.am_fade_ra_ms ?? 100 : 100,
    }));
  }

  if (want.has("deck")) {
    out.deckSlots = deckSlots.list().map((s) => ({
      position: s.position,
      label: s.label,
      volume: s.volume,
      thumbnailPercent: s.thumbnail_percent,
      thumbnailCrop: s.thumbnail_crop,
      displayMode: s.display_mode,
      color: s.color,
      channel: channelIndex.has(s.channel_id)
        ? channelIndex.get(s.channel_id)
        : null,
      video: videoRef(s.video_id),
    }));
  }

  if (want.has("likeboard")) {
    out.likeboard = cfg ? JSON.parse(cfg) : null;
    const lopPhu = settings.get(LOP_PHU_KEY);
    if (lopPhu) {
      try {
        out.lopPhu = JSON.parse(lopPhu);
      } catch {}
    }
    const vongQuay = settings.get(VONG_QUAY_KEY);
    if (vongQuay) {
      try {
        out.vongQuay = JSON.parse(vongQuay);
      } catch {}
    }
    const troChoiCfg = settings.get(TRO_CHOI_KEY);
    if (troChoiCfg) {
      try {
        out.troChoi = JSON.parse(troChoiCfg);
      } catch {}
    }
    const vaoPhongCfg = settings.get(VAO_PHONG_KEY);
    if (vaoPhongCfg) {
      try {
        out.vaoPhong = JSON.parse(vaoPhongCfg);
      } catch {}
    }
  }
  if (want.has("settings")) out.settings = portable;

  return out;
}

// Bảng tra video của MÁY ĐANG NHẬP, để ghép tham chiếu trong file vào đây.
function buildVideoIndex() {
  const byFilename = new Map();
  const byName = new Map();
  for (const v of videos.list()) {
    byFilename.set(v.filename, v);
    if (!byName.has(v.original_name)) byName.set(v.original_name, v);
  }
  return { byFilename, byName };
}

function resolveVideo(index, ref) {
  if (!ref) return null;
  return (
    index.byFilename.get(ref.filename) ||
    index.byName.get(ref.originalName) ||
    null
  );
}

module.exports = function createSettingsIoRouter(triggerEngine, io) {
  const router = express.Router();

  // ?parts=triggers,deck — không truyền thì xuất tất cả, giữ nguyên hành vi cũ.
  router.get("/export", (req, res) => {
    const asked = String(req.query.parts || "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => EXPORT_PARTS.includes(s));
    const parts = asked.length ? asked : EXPORT_PARTS;
    const data = buildExport(parts);
    const stamp = new Date().toISOString().slice(0, 10);
    // Tên file nói luôn nó chứa gì, để một thư mục đầy bản sao lưu còn phân biệt
    // được cái nào là cái nào.
    const tag =
      parts.length === EXPORT_PARTS.length ? "tat-ca" : parts.join("-");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="gumballz-${tag}-${stamp}.json"`,
    );
    res.type("application/json").send(JSON.stringify(data, null, 2));
  });

  // Xem trước: nói cho người dùng biết cái gì sẽ được dựng, cái gì thiếu video,
  // TRƯỚC khi xoá thiết lập đang có. Không đụng vào database.
  router.post("/import/preview", (req, res) => {
    const loi = validate(req.body);
    if (loi) return res.status(400).json({ error: loi });
    res.json(previewImport(req.body));
  });

  router.post("/import", (req, res) => {
    const loi = validate(req.body);
    if (loi) return res.status(400).json({ error: loi });

    let ketQua;
    try {
      ketQua = applyImport(req.body, io);
    } catch (err) {
      return res
        .status(500)
        .json({ error: "Nhập thất bại: " + (err?.message || String(err)) });
    }
    res.json(ketQua);
  });

  return router;
};

// Xem trước và áp dụng nằm NGOÀI hàm dựng router, vì phần đồng bộ đám mây
// (routes/cloud.js) dựng lại đúng một bản cấu hình như vậy — chỉ khác là nó lấy
// từ máy chủ chứ không từ một file người dùng chọn. Hai đường vào, một bộ luật:
// nếu tách đôi thì sớm muộn cũng lệch nhau, và cái lệch đó chỉ lộ ra khi người
// dùng khôi phục nhầm mất cả buổi live.
function previewImport(data) {
  const index = buildVideoIndex();
  const thieu = new Set();
  let luatOk = 0;
  let oOk = 0;

  const dsAmXem = (data.triggerRules || []).some((r) => r?.hanhDong === "am_thanh") ? sounds.list() : [];
  for (const r of data.triggerRules || []) {
    // Luật chuyển cảnh OBS / chạy bộ FX không cần file nào; luật âm thanh cần file trong thư viện âm thanh.
    if (r.hanhDong === "obs_canh") {
      if (canhTuTep(r.obsCanh)) luatOk++;
    } else if (r.hanhDong === "am_thanh") {
      if (timAm(dsAmXem, r.amThanh)) luatOk++;
      else if (r.amThanh) thieu.add(tenAmThieu(r.amThanh));
    } else if (resolveVideo(index, r.video)) luatOk++;
    else if (r.video) thieu.add(r.video.originalName);
  }
  for (const s of data.deckSlots || []) {
    if (!s.video) oOk++;
    else if (resolveVideo(index, s.video)) oOk++;
    else thieu.add(s.video.originalName);
  }

  return {
    exportedAt: data.exportedAt || null,
    overlayChannels: (data.overlayChannels || []).length,
    // `null` = file không mang phần này, nên phần đó sẽ được giữ nguyên. Khác
    // hẳn với 0, nghĩa là file có mang nhưng rỗng — cái đó sẽ xoá sạch.
    triggerRules: Array.isArray(data.triggerRules)
      ? { tong: data.triggerRules.length, dungDuoc: luatOk }
      : null,
    deckSlots: Array.isArray(data.deckSlots)
      ? { tong: data.deckSlots.length, dungDuoc: oOk }
      : null,
    videoThieu: [...thieu],
    coLikeboard: Boolean(data.likeboard || data.lopPhu),
  };
}

function applyImport(data, io) {
  const index = buildVideoIndex();
  const thieu = new Set();
  const ketQua = { kenh: 0, luat: 0, o: 0, boQua: 0 };

  // Cả gói phải vào trọn hoặc không vào gì: dựng nửa chừng rồi lỗi sẽ để lại
  // một cấu hình lai giữa cũ và mới, tệ hơn hẳn việc không nhập được.
  const apply = db.transaction(() => {
    // --- Kênh overlay: ghép theo tên, thiếu thì tạo ---
    // Ghép theo TÊN + LOẠI: hai overlay có thể trùng tên mà khác loại, và một
    // overlay hiệu ứng không bao giờ được dùng thay cho overlay Stream Deck.
    const khoa = (kind, name) => `${kind || "effect"} ${name}`;
    const sanCo = new Map(
      overlayChannels.list().map((c) => [khoa(c.kind, c.name), c]),
    );
    const kenhTheoThuTu = [];
    for (const c of data.overlayChannels || []) {
      const kind = c.kind === "deck" ? "deck" : "effect";
      let kenh = sanCo.get(khoa(kind, c.name));
      if (!kenh) {
        kenh = overlayChannels.create(c.name, kind);
        sanCo.set(khoa(kind, c.name), kenh);
        ketQua.kenh++;
      }
      kenhTheoThuTu.push(kenh);
    }
    // File cũ (chưa tách hai loại) hoặc file không có kênh nào thì vẫn phải có
    // chỗ cho luật và cho ô Deck trỏ vào.
    const kenhTheoLoai = (kind) =>
      kenhTheoThuTu.find((k) => k.kind === kind) ||
      overlayChannels.firstOfKind(kind);

    // --- Luật kích hoạt: thay hẳn, NHƯNG chỉ khi file có mang phần này ---
    //
    // Vắng mặt khác rỗng. File chỉ xuất ô Stream Deck thì không có khoá
    // triggerRules, và nó KHÔNG được phép xoá sạch luật đang có — người dùng
    // chọn xuất mỗi phần đó vì phần kia họ muốn giữ nguyên.
    if (Array.isArray(data.triggerRules)) {
      for (const r of triggerRules.list()) triggerRules.delete(r.id);
      // Thư viện âm thanh của máy này — luật "Phát âm thanh" tìm lại file theo tên (10-11-2026).
      const dsAm = data.triggerRules.some((r) => r?.hanhDong === "am_thanh") ? sounds.list() : [];
      const chung = (r) => ({
        // File cũ không có tên thì để trống, model tự đặt hieuungN.
        name: r.name ?? null,
        event_type: r.eventType,
        event_value: r.eventValue ?? null,
        cooldown_seconds: Number(r.cooldownSeconds) || 0,
        volume: Number.isFinite(r.volume) ? r.volume : 100,
        enabled: r.enabled ? 1 : 0,
        repeat_combo: r.repeatCombo ? 1 : 0,
        nguoi_choi: r.nguoiChoi || "",
      });
      for (const r of data.triggerRules) {
        // Luật chuyển cảnh OBS / chạy bộ FX: không cần video nào.
        if (r.hanhDong === "obs_canh") {
          const canh = canhTuTep(r.obsCanh);
          if (!canh) {
            ketQua.boQua++;
            continue;
          }
          const giay = Number(r.obsGiay);
          triggerRules.create({
            ...chung(r),
            hanh_dong: "obs_canh",
            obs_canh: canh,
            obs_giay: Number.isFinite(giay) && giay >= 0 && giay <= 600 ? giay : 0,
            video_id: null,
            channel_id: null,
          });
          ketQua.luat++;
          continue;
        }
        if (r.hanhDong === "am_thanh") {
          const am = timAm(dsAm, r.amThanh);
          if (!am) {
            if (r.amThanh) thieu.add(tenAmThieu(r.amThanh));
            ketQua.boQua++;
            continue;
          }
          const ms = (x, macDinh) => (Number.isFinite(Number(x)) && Number(x) >= 0 ? Math.round(Number(x)) : macDinh);
          triggerRules.create({
            ...chung(r),
            hanh_dong: "am_thanh",
            sound_id: am.id,
            am_tu_ms: ms(r.amTuMs, 0),
            am_den_ms: r.amDenMs == null ? null : ms(r.amDenMs, null),
            am_fade_vao_ms: Math.min(5000, ms(r.amFadeVaoMs, 100)),
            am_fade_ra_ms: Math.min(5000, ms(r.amFadeRaMs, 100)),
            video_id: null,
            channel_id: null,
          });
          ketQua.luat++;
          continue;
        }
        const v = resolveVideo(index, r.video);
        if (!v) {
          if (r.video) thieu.add(r.video.originalName);
          ketQua.boQua++;
          continue;
        }
        const kenhLuat =
          r.channel !== null && r.channel !== undefined
            ? kenhTheoThuTu[r.channel]
            : null;
        triggerRules.create({
          // File cũ không có tên thì để trống, model tự đặt hieuungN.
          name: r.name ?? null,
          event_type: r.eventType,
          event_value: r.eventValue ?? null,
          video_id: v.id,
          channel_id:
            kenhLuat && kenhLuat.kind === "effect"
              ? kenhLuat.id
              : (kenhTheoLoai("effect")?.id ?? null),
          cooldown_seconds: Number(r.cooldownSeconds) || 0,
          volume: Number.isFinite(r.volume) ? r.volume : 100,
          enabled: r.enabled ? 1 : 0,
          repeat_combo: r.repeatCombo ? 1 : 0,
          // Bản sao lưu cũ thiếu trường này = tất cả người chơi.
          nguoi_choi: r.nguoiChoi || "",
        });
        ketQua.luat++;
      }
    }

    // --- Ô Stream Deck: thay hẳn, cũng chỉ khi file có mang phần này ---
    if (Array.isArray(data.deckSlots)) {
      for (const s of deckSlots.list()) deckSlots.delete(s.id);
      for (const s of data.deckSlots) {
        const o = deckSlots.create();
        const v = resolveVideo(index, s.video);
        if (s.video && !v) {
          // Ô vẫn được dựng, chỉ là chưa có video — giữ nguyên bố cục lưới để
          // người dùng chỉ việc gán lại đúng ô đó, thay vì mất cả hàng.
          thieu.add(s.video.originalName);
          ketQua.boQua++;
        }
        const kenhO =
          s.channel !== null && s.channel !== undefined
            ? kenhTheoThuTu[s.channel]
            : null;
        deckSlots.update(o.id, {
          video_id: v ? v.id : null,
          channel_id:
            kenhO && kenhO.kind === "deck"
              ? kenhO.id
              : (kenhTheoLoai("deck")?.id ?? null),
          label: s.label ?? null,
          volume: Number.isFinite(s.volume) ? s.volume : 100,
          thumbnail_percent: Number.isFinite(s.thumbnailPercent)
            ? s.thumbnailPercent
            : 80,
          thumbnail_crop: s.thumbnailCrop || "auto",
          display_mode: s.displayMode || "thumbnail",
          color: s.color || "slate",
        });
        ketQua.o++;
      }
    }

    // --- Bảng thả tim và các công tắc ---
    if (data.likeboard)
      settings.set(LIKEBOARD_KEY, JSON.stringify(data.likeboard));
    if (data.lopPhu && typeof data.lopPhu === "object")
      settings.set(LOP_PHU_KEY, JSON.stringify(data.lopPhu));
    if (data.vongQuay && typeof data.vongQuay === "object")
      settings.set(VONG_QUAY_KEY, JSON.stringify(data.vongQuay));
    if (Array.isArray(data.troChoi))
      settings.set(TRO_CHOI_KEY, JSON.stringify(data.troChoi));
    if (data.vaoPhong && typeof data.vaoPhong === "object")
      settings.set(VAO_PHONG_KEY, JSON.stringify(data.vaoPhong));
    for (const key of PORTABLE_SETTINGS) {
      if (data.settings && data.settings[key] !== undefined) {
        settings.set(key, String(data.settings[key]));
      }
    }
  });

  apply();

  // Mọi cửa sổ Deck đang mở phải nạp lại, nếu không chúng vẫn vẽ bố cục cũ.
  if (io) io.emit("deck-changed");
  try {
    sauKhiNhap();
  } catch {
    // Nhập đã xong và đã ghi xuống đĩa; nạp lại bộ nhớ hỏng thì lần mở app
    // sau vẫn đọc đúng.
  }

  return { ...ketQua, videoThieu: [...thieu] };
}

function validate(data) {
  if (!data || typeof data !== "object") return "File không đọc được.";
  if (data.app !== APP_TAG)
    return "File này không phải cài đặt của GumballZ Live.";
  if (Number(data.formatVersion) > FORMAT_VERSION) {
    return `File thuộc định dạng đời sau (v${data.formatVersion}). Hãy cập nhật app rồi nhập lại.`;
  }
  return null;
}

// Gắn thêm vào hàm dựng router để phần đồng bộ đám mây dùng lại được, mà
// require("./routes/settings-io") ở index.js vẫn gọi được y như cũ.
Object.assign(module.exports, {
  buildExport,
  previewImport,
  applyImport,
  validate,
  datSauKhiNhap,
  EXPORT_PARTS,
  APP_TAG,
  FORMAT_VERSION,
});
