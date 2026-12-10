const db = require("./db");
const { chuanNguoiChoi } = require("./nguoi-choi");

// Âm lượng luôn là số nguyên 0–100. Nhận giá trị lạ (chuỗi rỗng, undefined,
// NaN từ một ô input trống) thì lùi về 100 chứ không ghi null xuống cột NOT NULL.
function clampVolume(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return 100;
  return Math.min(100, Math.max(0, n));
}

// Mặc định 0 giây: hiệu ứng chờ nhau là thứ người xem không hiểu, còn hàng đợi
// theo từng overlay đã lo việc phát lần lượt rồi. Ai cần giãn cách thì tự đặt.
function clampCooldown(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

const videos = {
  list() {
    return db.prepare(`SELECT * FROM videos ORDER BY created_at DESC`).all();
  },
  get(id) {
    return db.prepare(`SELECT * FROM videos WHERE id = ?`).get(id);
  },
  create({ filename, original_name, store_slug = null, store_gia = null, kho = null }) {
    const result = db
      .prepare(
        `INSERT INTO videos (filename, original_name, store_slug, store_gia, kho)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(filename, original_name, store_slug, store_gia, kho);
    return videos.get(result.lastInsertRowid);
  },
  // Đổi tên hiển thị. Để trống là quay về tên gốc — nên không có đường nào
  // dẫn tới một video không có tên.
  rename(id, displayName) {
    const ten = String(displayName || "").trim();
    db.prepare(`UPDATE videos SET display_name = ? WHERE id = ?`).run(ten || null, id);
    return videos.get(id);
  },
  delete(id) {
    db.prepare(`DELETE FROM videos WHERE id = ?`).run(id);
  },
};

// Tên luật: không được trùng, và không bao giờ được để trống.
//
// Chỗ này là hàng rào cuối cùng chứ không phải chỗ báo lỗi cho người dùng —
// routes/triggers.js mới là nơi từ chối một cái tên đã có, kèm câu giải thích.
// Ở đây chỉ cốt sao không có hai dòng cùng tên chui được vào database, kể cả
// khi luật đến từ một file cấu hình nhập vào mà bên trong đã trùng sẵn.
const TIEN_TO_TU_DAT = "hieuung";

function tenLuatDuyNhat(ten, boQuaId = null) {
  const dangDung = new Set(
    db
      .prepare(`SELECT id, name FROM trigger_rules WHERE name IS NOT NULL AND name <> ''`)
      .all()
      .filter((r) => String(r.id) !== String(boQuaId))
      .map((r) => r.name.trim().toLowerCase())
  );
  const sach = String(ten ?? "").trim();

  // Không đặt tên: lấy số nhỏ nhất còn trống, không phải số lớn nhất + 1. Xoá
  // luật hieuung2 rồi tạo luật mới thì nó lấp vào chỗ đó, thay vì đếm mãi lên
  // hieuung37 trong khi bảng chỉ có bốn dòng.
  if (!sach) {
    for (let i = 1; ; i++) {
      const thu = TIEN_TO_TU_DAT + i;
      if (!dangDung.has(thu)) return thu;
    }
  }
  if (!dangDung.has(sach.toLowerCase())) return sach;
  for (let i = 2; ; i++) {
    const thu = `${sach} ${i}`;
    if (!dangDung.has(thu.toLowerCase())) return thu;
  }
}

// Hành động của một luật. Giá trị lạ thì về "video" — đó là hành vi của mọi
// luật đã tồn tại trước khi có mục này.
const HANH_DONG = ["video", "obs_canh", "am_thanh"];

// Khoảng phát của luật âm thanh, mili-giây. Điểm cuối rỗng / không sau điểm
// đầu = phát tới hết file.
const msAm = (v) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
// Fade của luật âm thanh: 0–5000ms, thiếu / sai thì 100ms (giống ô Bàn âm thanh).
const msFadeAm = (v) => {
  const n = Math.round(Number(v));
  return v == null || v === "" || !Number.isFinite(n) ? 100 : Math.min(5000, Math.max(0, n));
};
const denMsAm = (tu, den) => {
  if (den === null || den === undefined || den === "") return null;
  const n = msAm(den);
  return n > msAm(tu) ? n : null;
};
const hanhDongHopLe = (v) => (HANH_DONG.includes(v) ? v : "video");

// Thời lượng giữ cảnh, tính bằng giây. 0 = ở lại luôn, không quay về.
// Trần 600 giây: dài hơn thế thì đó không còn là "chuyển cảnh theo sự kiện" nữa
// mà là đổi cảnh hẳn, và người dùng nên tự bấm trong OBS.
function clampGiayObs(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  // Tới 0,1 giây. Mịn hơn nữa thì con số đẹp mà OBS không kịp đổi cảnh.
  return Math.min(600, Math.round(n * 10) / 10);
}

const triggerRules = {
  list() {
    return db
      .prepare(
        `SELECT trigger_rules.*, videos.filename AS video_filename, videos.original_name AS video_original_name,
                videos.display_name AS video_display_name,
                overlay_channels.name AS channel_name, overlay_channels.slug AS channel_slug,
                sounds.filename AS sound_filename, sounds.original_name AS sound_original_name,
                sounds.display_name AS sound_display_name
         FROM trigger_rules
         -- LEFT JOIN, không phải JOIN: luật hành động OBS không có video nào
         -- cả, mà JOIN thường sẽ lặng lẽ vứt nó khỏi danh sách.
         LEFT JOIN videos ON videos.id = trigger_rules.video_id
         LEFT JOIN overlay_channels ON overlay_channels.id = trigger_rules.channel_id
         LEFT JOIN sounds ON sounds.id = trigger_rules.sound_id
         ORDER BY trigger_rules.created_at DESC`
      )
      .all();
  },
  listEnabled() {
    return db
      .prepare(
        `SELECT trigger_rules.*, videos.filename AS video_filename, videos.original_name AS video_original_name,
                videos.display_name AS video_display_name,
                overlay_channels.slug AS channel_slug,
                sounds.filename AS sound_filename, sounds.display_name AS sound_display_name,
                sounds.original_name AS sound_original_name
         FROM trigger_rules
         LEFT JOIN videos ON videos.id = trigger_rules.video_id
         LEFT JOIN overlay_channels ON overlay_channels.id = trigger_rules.channel_id
         LEFT JOIN sounds ON sounds.id = trigger_rules.sound_id
         WHERE trigger_rules.enabled = 1`
      )
      .all();
  },
  get(id) {
    return db.prepare(`SELECT * FROM trigger_rules WHERE id = ?`).get(id);
  },
  create({
    name,
    event_type,
    event_value,
    hanh_dong,
    video_id,
    channel_id,
    obs_canh,
    obs_giay,
    sound_id,
    am_tu_ms,
    am_den_ms,
    am_fade_vao_ms,
    am_fade_ra_ms,
    cooldown_seconds,
    volume,
    enabled,
    repeat_combo,
    nguoi_choi,
  }) {
    const viec = hanhDongHopLe(hanh_dong);
    const result = db
      .prepare(
        `INSERT INTO trigger_rules (name, event_type, event_value, hanh_dong, video_id, channel_id,
                                    obs_canh, obs_giay, sound_id, am_tu_ms, am_den_ms,
                                    am_fade_vao_ms, am_fade_ra_ms,
                                    cooldown_seconds, volume, enabled, repeat_combo, nguoi_choi)
         VALUES (@name, @event_type, @event_value, @hanh_dong, @video_id, @channel_id,
                 @obs_canh, @obs_giay, @sound_id, @am_tu_ms, @am_den_ms,
                 @am_fade_vao_ms, @am_fade_ra_ms,
                 @cooldown_seconds, @volume, @enabled, @repeat_combo, @nguoi_choi)`
      )
      .run({
        name: tenLuatDuyNhat(name),
        event_type,
        event_value: event_value ?? null,
        hanh_dong: viec,
        // Mỗi hành động chỉ giữ phần dữ liệu của chính nó. Để lại video_id của
        // một luật vừa đổi sang chuyển cảnh thì DB nói một đằng, giao diện hiện
        // một nẻo, và người sau đọc code không biết cái nào mới là thật.
        video_id: viec === "video" ? video_id : null,
        channel_id: viec === "video" ? channel_id ?? null : null,
        obs_canh: viec === "obs_canh" ? String(obs_canh || "").trim() || null : null,
        obs_giay: viec === "obs_canh" ? clampGiayObs(obs_giay) : 0,
        sound_id: viec === "am_thanh" ? Number(sound_id) || null : null,
        am_tu_ms: viec === "am_thanh" ? msAm(am_tu_ms) : 0,
        am_den_ms: viec === "am_thanh" ? denMsAm(am_tu_ms, am_den_ms) : null,
        am_fade_vao_ms: msFadeAm(am_fade_vao_ms),
        am_fade_ra_ms: msFadeAm(am_fade_ra_ms),
        repeat_combo: repeat_combo ? 1 : 0,
        // Giá trị lạ (route đã chặn; bản nhập cũ có thể lọt) thì về "tất cả".
        nguoi_choi: chuanNguoiChoi(nguoi_choi) ?? "",
        cooldown_seconds: clampCooldown(cooldown_seconds),
        volume: clampVolume(volume),
        // Không truyền gì thì luật mới BẬT sẵn. Vừa tạo xong một luật mà nó nằm
        // im là chuyện không ai đoán ra được.
        enabled: enabled === undefined || enabled ? 1 : 0,
      });
    return triggerRules.get(result.lastInsertRowid);
  },
  update(id, fields = {}) {
    const current = triggerRules.get(id);
    if (!current) return null;
    // Mỗi trường vắng mặt thì giữ nguyên giá trị cũ: cái công tắc Bật/Tắt ngoài
    // bảng chỉ gửi mỗi `enabled`, không gửi lại cả cái luật.
    const pick = (key) => (fields[key] !== undefined ? fields[key] : current[key]);
    const viec = hanhDongHopLe(pick("hanh_dong"));
    db.prepare(
      `UPDATE trigger_rules SET
        name = @name, event_type = @event_type, event_value = @event_value,
        hanh_dong = @hanh_dong, video_id = @video_id, channel_id = @channel_id,
        obs_canh = @obs_canh, obs_giay = @obs_giay, sound_id = @sound_id,
        am_tu_ms = @am_tu_ms, am_den_ms = @am_den_ms,
        am_fade_vao_ms = @am_fade_vao_ms, am_fade_ra_ms = @am_fade_ra_ms, cooldown_seconds = @cooldown_seconds,
        volume = @volume, enabled = @enabled, repeat_combo = @repeat_combo,
        nguoi_choi = @nguoi_choi
       WHERE id = @id`
    ).run({
      id,
      name: tenLuatDuyNhat(pick("name"), id),
      repeat_combo: pick("repeat_combo") ? 1 : 0,
      nguoi_choi: chuanNguoiChoi(pick("nguoi_choi")) ?? "",
      event_type: pick("event_type"),
      event_value: fields.event_value !== undefined ? fields.event_value ?? null : current.event_value,
      hanh_dong: viec,
      video_id: viec === "video" ? pick("video_id") : null,
      channel_id:
        viec !== "video"
          ? null
          : fields.channel_id !== undefined
            ? fields.channel_id ?? null
            : current.channel_id,
      obs_canh: viec === "obs_canh" ? String(pick("obs_canh") || "").trim() || null : null,
      obs_giay: viec === "obs_canh" ? clampGiayObs(pick("obs_giay")) : 0,
      sound_id: viec === "am_thanh" ? Number(pick("sound_id")) || null : null,
      am_tu_ms: viec === "am_thanh" ? msAm(pick("am_tu_ms")) : 0,
      am_den_ms: viec === "am_thanh" ? denMsAm(pick("am_tu_ms"), pick("am_den_ms")) : null,
      am_fade_vao_ms: msFadeAm(pick("am_fade_vao_ms")),
      am_fade_ra_ms: msFadeAm(pick("am_fade_ra_ms")),
      cooldown_seconds: clampCooldown(pick("cooldown_seconds")),
      volume: clampVolume(pick("volume")),
      enabled: pick("enabled") ? 1 : 0,
    });
    return triggerRules.get(id);
  },
  setEnabled(id, enabled) {
    db.prepare(`UPDATE trigger_rules SET enabled = ? WHERE id = ?`).run(enabled ? 1 : 0, id);
    return triggerRules.get(id);
  },
  delete(id) {
    db.prepare(`DELETE FROM trigger_rules WHERE id = ?`).run(id);
  },
  markTriggered(id) {
    db.prepare(
      `UPDATE trigger_rules SET last_triggered_at = datetime('now') WHERE id = ?`
    ).run(id);
  },
};

// Hai loại overlay tách hẳn nhau: 'effect' cho luật tự động, 'deck' cho ô bấm
// tay. Đuôi URL đánh số riêng theo loại — /gumballz/hieuung1, /gumballz/video1.
const CHANNEL_KINDS = ["effect", "deck"];
const SLUG_PREFIX = { effect: "hieuung", deck: "video" };

const overlayChannels = {
  list() {
    return db.prepare(`SELECT * FROM overlay_channels ORDER BY kind DESC, id ASC`).all();
  },
  listByKind(kind) {
    return db
      .prepare(`SELECT * FROM overlay_channels WHERE kind = ? ORDER BY id ASC`)
      .all(kind);
  },
  get(id) {
    return db.prepare(`SELECT * FROM overlay_channels WHERE id = ?`).get(id);
  },
  getBySlug(slug) {
    return db.prepare(`SELECT * FROM overlay_channels WHERE slug = ?`).get(String(slug));
  },
  // Overlay hiệu ứng đầu tiên: nơi một luật chưa chọn overlay sẽ phát, và cũng
  // là cái mà URL /overlay cũ trỏ tới. Tính lại mỗi lần gọi, nên xoá nó đi thì
  // cái kế tiếp lên thay mà không cần cột "mặc định" nào cả.
  getDefault() {
    return overlayChannels.firstOfKind("effect");
  },
  firstOfKind(kind) {
    return db
      .prepare(`SELECT * FROM overlay_channels WHERE kind = ? ORDER BY id ASC LIMIT 1`)
      .get(kind);
  },
  // Số nhỏ nhất chưa ai dùng, không phải "số lượng + 1": xoá hieuung2 rồi thêm
  // mới thì nó lấp lại chỗ trống đó thay vì nhảy lên hieuung4.
  nextSlug(kind) {
    const prefix = SLUG_PREFIX[kind] || SLUG_PREFIX.effect;
    const taken = new Set(
      db.prepare(`SELECT slug FROM overlay_channels WHERE slug IS NOT NULL`).all().map((r) => r.slug)
    );
    let n = 1;
    while (taken.has(prefix + n)) n++;
    return prefix + n;
  },
  create(name, kind = "effect") {
    const safeKind = CHANNEL_KINDS.includes(kind) ? kind : "effect";
    const result = db
      .prepare(`INSERT INTO overlay_channels (name, kind, slug) VALUES (?, ?, ?)`)
      .run(name, safeKind, overlayChannels.nextSlug(safeKind));
    return overlayChannels.get(result.lastInsertRowid);
  },
  rename(id, name) {
    db.prepare(`UPDATE overlay_channels SET name = ? WHERE id = ?`).run(name, id);
    return overlayChannels.get(id);
  },
  delete(id) {
    const channel = overlayChannels.get(id);
    if (!channel) return;
    // Đếm theo LOẠI chứ không đếm tổng: xoá hết overlay hiệu ứng thì luật tự
    // động không còn chỗ nào để phát, dù kho vẫn còn đầy overlay Stream Deck.
    const { count } = db
      .prepare(`SELECT COUNT(*) AS count FROM overlay_channels WHERE kind = ?`)
      .get(channel.kind);
    if (count <= 1) {
      throw new Error(
        channel.kind === "deck"
          ? "Phải còn ít nhất 1 overlay Stream Deck"
          : "Phải còn ít nhất 1 overlay hiệu ứng"
      );
    }
    // Luật và ô đang trỏ vào overlay này chuyển RÕ RÀNG sang overlay đầu tiên
    // còn lại cùng loại. Trước đây khoá ngoại tự đặt NULL: bộ máy vẫn phát lên
    // overlay mặc định mới (hieuung2) nhưng bảng luật vẫn in "hieuung1", còn ô
    // Stream Deck thì thành "chưa chọn overlay" và bấm không phát (báo lỗi
    // 28-09-2026).
    const thay = db
      .prepare(`SELECT id FROM overlay_channels WHERE kind = ? AND id <> ? ORDER BY id ASC LIMIT 1`)
      .get(channel.kind, id);
    db.transaction(() => {
      db.prepare(`UPDATE trigger_rules SET channel_id = ? WHERE channel_id = ?`).run(thay.id, id);
      db.prepare(`UPDATE deck_slots SET channel_id = ? WHERE channel_id = ?`).run(thay.id, id);
      db.prepare(`DELETE FROM overlay_channels WHERE id = ?`).run(id);
    })();
  },
};

const deckSlots = {
  swap(a,b) { return require("./doi-vi-tri")(db,"deck_slots",a,b); },
  list() {
    return db
      .prepare(
        `SELECT deck_slots.*, videos.filename AS video_filename, videos.original_name AS video_original_name,
                videos.display_name AS video_display_name,
                overlay_channels.name AS channel_name
         FROM deck_slots
         LEFT JOIN videos ON videos.id = deck_slots.video_id
         LEFT JOIN overlay_channels ON overlay_channels.id = deck_slots.channel_id
         ORDER BY deck_slots.position ASC`
      )
      .all();
  },
  get(id) {
    return db
      .prepare(
        `SELECT deck_slots.*, videos.filename AS video_filename, videos.original_name AS video_original_name,
                videos.display_name AS video_display_name,
                overlay_channels.name AS channel_name
         FROM deck_slots
         LEFT JOIN videos ON videos.id = deck_slots.video_id
         LEFT JOIN overlay_channels ON overlay_channels.id = deck_slots.channel_id
         WHERE deck_slots.id = ?`
      )
      .get(id);
  },
  create() {
    const { nextPosition } = db
      .prepare(`SELECT COALESCE(MAX(position), -1) + 1 AS nextPosition FROM deck_slots`)
      .get();
    // Ô mới trỏ vào overlay Stream Deck, không phải overlay hiệu ứng.
    const defaultChannel = overlayChannels.firstOfKind("deck");
    const result = db
      .prepare(`INSERT INTO deck_slots (position, channel_id, thumbnail_crop) VALUES (?, ?, 'auto')`)
      .run(nextPosition, defaultChannel ? defaultChannel.id : null);
    return deckSlots.get(result.lastInsertRowid);
  },
  update(id, fields = {}) {
    const current = deckSlots.get(id);
    if (!current) return null;
    // Every field is optional: callers PUT only what they changed (a volume
    // drag, a label rename), so anything absent keeps its stored value.
    const pick = (key) => (fields[key] !== undefined ? fields[key] : current[key]);
    db.prepare(
      `UPDATE deck_slots SET
         video_id = @video_id, channel_id = @channel_id, volume = @volume,
         thumbnail_percent = @thumbnail_percent, thumbnail_crop = @thumbnail_crop,
         label = @label, display_mode = @display_mode, color = @color
       WHERE id = @id`
    ).run({
      id,
      video_id: pick("video_id"),
      channel_id: pick("channel_id"),
      volume: pick("volume"),
      thumbnail_percent: pick("thumbnail_percent"),
      thumbnail_crop: pick("thumbnail_crop"),
      label: pick("label"),
      display_mode: pick("display_mode"),
      color: pick("color"),
    });
    return deckSlots.get(id);
  },
  delete(id) {
    db.prepare(`DELETE FROM deck_slots WHERE id = ?`).run(id);
  },
};

// --- Music / Sound Effect --------------------------------------------------
//
// Hai bảng, cùng một khuôn với videos + deck_slots, nhưng tách hẳn ra. Lý do
// nằm ở db.js: mọi chỗ đọc bảng videos đều tin rằng hàng nào cũng chiếu được
// lên overlay, nên một hàng .mp3 nằm lẫn trong đó sẽ hiện ra trong ô chọn video
// của luật kích hoạt dưới dạng một hiệu ứng không bao giờ thấy gì.

const sounds = {
  list() {
    return db.prepare(`SELECT * FROM sounds ORDER BY created_at DESC`).all();
  },
  get(id) {
    return db.prepare(`SELECT * FROM sounds WHERE id = ?`).get(id);
  },
  create({ filename, original_name }) {
    const result = db
      .prepare(`INSERT INTO sounds (filename, original_name) VALUES (?, ?)`)
      .run(filename, original_name);
    return sounds.get(result.lastInsertRowid);
  },
  rename(id, ten) {
    db.prepare(`UPDATE sounds SET display_name = ? WHERE id = ?`).run(ten || null, id);
    return sounds.get(id);
  },
  delete(id) {
    db.prepare(`DELETE FROM sounds WHERE id = ?`).run(id);
  },
  // File này còn ô nào đang dùng không. Xoá một ô KHÔNG xoá file — hai ô có thể
  // cùng trỏ vào một tiếng, và người dùng vừa gỡ một ô khỏi bảng không có nghĩa
  // là họ muốn mất luôn file.
  dangDungBoi(soundId) {
    // Luật hiệu ứng tự động phát âm thanh (28-10-2026) cũng tính là đang dùng.
    return (
      db.prepare(`SELECT COUNT(*) AS n FROM sound_slots WHERE sound_id = ?`).get(soundId).n +
      db.prepare(`SELECT COUNT(*) AS n FROM trigger_rules WHERE sound_id = ?`).get(soundId).n
    );
  },
};

const SOUND_FIELDS = `
  sound_slots.*,
  sounds.filename AS sound_filename,
  sounds.original_name AS sound_original_name,
  sounds.display_name AS sound_display_name,
  overlay_channels.slug AS channel_slug`;

const soundSlots = {
  swap(a,b) { return require("./doi-vi-tri")(db,"sound_slots",a,b); },
  list() {
    return db
      .prepare(
        `SELECT ${SOUND_FIELDS}
         FROM sound_slots
         LEFT JOIN sounds ON sounds.id = sound_slots.sound_id
         LEFT JOIN overlay_channels ON overlay_channels.id = sound_slots.channel_id
         ORDER BY sound_slots.position ASC`
      )
      .all();
  },
  get(id) {
    return db
      .prepare(
        `SELECT ${SOUND_FIELDS}
         FROM sound_slots
         LEFT JOIN sounds ON sounds.id = sound_slots.sound_id
         LEFT JOIN overlay_channels ON overlay_channels.id = sound_slots.channel_id
         WHERE sound_slots.id = ?`
      )
      .get(id);
  },
  create() {
    const { nextPosition } = db
      .prepare(`SELECT COALESCE(MAX(position), -1) + 1 AS nextPosition FROM sound_slots`)
      .get();
    // channel_id để TRỐNG = phát ra loa của máy này. Đó là mặc định từ
    // 21-09-2026: không phải dựng thêm gì trong OBS, và không im tiếng khi
    // người dùng đổi cảnh. Muốn đẩy tiếng qua một Browser Source thì chọn lại
    // trong phần cài đặt của ô.
    const result = db
      .prepare(`INSERT INTO sound_slots (position, channel_id) VALUES (?, NULL)`)
      .run(nextPosition);
    return soundSlots.get(result.lastInsertRowid);
  },
  update(id, fields = {}) {
    const current = soundSlots.get(id);
    if (!current) return null;
    const pick = (key) => (fields[key] !== undefined ? fields[key] : current[key]);
    db.prepare(
      `UPDATE sound_slots SET
         sound_id = @sound_id, channel_id = @channel_id,
         volume = @volume, label = @label, color = @color,
         start_ms = @start_ms, end_ms = @end_ms,
         fade_in_ms = @fade_in_ms, fade_out_ms = @fade_out_ms,
         lap = @lap, loai = @loai, bam_lai = @bam_lai
       WHERE id = @id`
    ).run({
      id,
      sound_id: pick("sound_id"),
      channel_id: pick("channel_id"),
      volume: pick("volume"),
      label: pick("label"),
      color: pick("color"),
      start_ms: pick("start_ms"),
      end_ms: pick("end_ms"),
      fade_in_ms: pick("fade_in_ms"),
      fade_out_ms: pick("fade_out_ms"),
      lap: pick("lap") ? 1 : 0,
      loai: pick("loai") === "music" ? "music" : "sfx",
      bam_lai: pick("bam_lai") === "dung" ? "dung" : "tam-dung",
    });
    return soundSlots.get(id);
  },
  delete(id) {
    db.prepare(`DELETE FROM sound_slots WHERE id = ?`).run(id);
  },
};

const gifts = {
  list() {
    // Cheapest first: the expensive gifts are the rare ones, and a rule is far
    // more likely to be written for a Rose than for a Lion.
    return db
      .prepare(`SELECT * FROM gifts ORDER BY COALESCE(diamond_count, 999999) ASC, name ASC`)
      .all();
  },
  count() {
    return db.prepare(`SELECT COUNT(*) AS count FROM gifts`).get().count;
  },
  get(id) {
    return db.prepare(`SELECT * FROM gifts WHERE id = ?`).get(String(id));
  },
  // Several gifts can share a name at different prices ("Yêu bạn" exists at 1,
  // 199 and 399 diamonds), so a name-only lookup takes the cheapest — the
  // conservative guess when the event did not carry an id to be sure with.
  findByName(name) {
    return db
      .prepare(
        `SELECT * FROM gifts WHERE name = ?
         ORDER BY COALESCE(diamond_count, 999999) ASC LIMIT 1`
      )
      .get(name);
  },
  // Một món lấy thẳng từ khung tin quà lúc đang live (04-10-2026): chỉ LẤP
  // CHỖ TRỐNG — thêm món kho chưa có, hay điền ảnh / giá còn thiếu. Không đổi
  // tên của món đã có: tên trong kho là thứ luật quà đem ra so, còn tên trong
  // khung tin đi theo ngôn ngữ của người xem. Trả true nếu kho có thay đổi.
  themNeuThieu(row) {
    const r = db
      .prepare(
        `INSERT INTO gifts (id, name, diamond_count, image_url, updated_at)
         VALUES (@id, @name, @diamond_count, @image_url, datetime('now'))
         ON CONFLICT(id) DO UPDATE SET
           diamond_count = COALESCE(gifts.diamond_count, excluded.diamond_count),
           image_url = COALESCE(gifts.image_url, excluded.image_url),
           updated_at = excluded.updated_at
         WHERE (gifts.diamond_count IS NULL AND excluded.diamond_count IS NOT NULL)
            OR (gifts.image_url IS NULL AND excluded.image_url IS NOT NULL)`
      )
      .run(row);
    return r.changes > 0;
  },
  // The list is re-seen on every connect, so this is an upsert: a renamed or
  // re-priced gift updates in place and nothing is ever duplicated.
  upsertMany(rows) {
    const stmt = db.prepare(
      `INSERT INTO gifts (id, name, diamond_count, image_url, updated_at)
       VALUES (@id, @name, @diamond_count, @image_url, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         diamond_count = COALESCE(excluded.diamond_count, gifts.diamond_count),
         image_url = COALESCE(excluded.image_url, gifts.image_url),
         updated_at = excluded.updated_at`
    );
    const run = db.transaction((list) => list.forEach((row) => stmt.run(row)));
    run(rows);
    return rows.length;
  },
};

const settings = {
  get(key) {
    const row = db.prepare(`SELECT value FROM settings WHERE key = ?`).get(key);
    return row ? row.value : null;
  },
  set(key, value) {
    db.prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(key, value);
  },
};

module.exports = {
  videos,
  triggerRules,
  deckSlots,
  sounds,
  soundSlots,
  overlayChannels,
  gifts,
  settings,
  CHANNEL_KINDS,
  SLUG_PREFIX,
};
