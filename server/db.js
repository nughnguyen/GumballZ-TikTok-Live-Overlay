// SQLite đi kèm sẵn trong Node (node:sqlite), không phải better-sqlite3.
// Lý do đổi: better-sqlite3 phải biên dịch mã máy lúc cài, nên trên Windows nó
// đòi Python và bộ công cụ C++ của Visual Studio — vài GB phải cài thêm chỉ để
// dựng được app. Với một phần mềm cài trên máy người dùng thì đó là rào cản
// không chấp nhận được. node:sqlite nằm sẵn trong Node nên không cần biên dịch,
// không cần bản dựng sẵn, và không bao giờ lệch phiên bản Node nữa.
let DatabaseSync;
try {
  ({ DatabaseSync } = require("node:sqlite"));
} catch {
  throw new Error(
    `Node phiên bản ${process.version} chưa có sẵn SQLite tích hợp.\n` +
      `  → Cần Node 22.5 trở lên (khuyến nghị bản LTS mới nhất): https://nodejs.org`
  );
}
const path = require("path");
const { DATA_DIR, ensureDir } = require("./paths");

const db = new DatabaseSync(path.join(ensureDir(DATA_DIR), "app.db"));

// Hai tiện ích của better-sqlite3 mà node:sqlite không có. Bổ sung ngay đây để
// phần còn lại của mã nguồn (models.js và các route) không phải sửa gì.
db.pragma = (statement) => db.exec(`PRAGMA ${statement}`);
db.transaction = (fn) => (...args) => {
  db.exec("BEGIN");
  try {
    const result = fn(...args);
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
};

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS videos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL,
    original_name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS trigger_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,        -- gift | follow | share | like | subscribe
    event_value TEXT,                -- gift name (gift), like threshold count (like); null = any
    video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    cooldown_seconds INTEGER NOT NULL DEFAULT 0,
    volume INTEGER NOT NULL DEFAULT 100,
    enabled INTEGER NOT NULL DEFAULT 1,
    last_triggered_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );

  -- A Stream Deck-style grid: each slot is a fixed position the user can assign
  -- a video to (or leave empty). Deleting a video clears the slot instead of
  -- removing it, so the grid layout stays stable.
  CREATE TABLE IF NOT EXISTS deck_slots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    position INTEGER NOT NULL UNIQUE,
    video_id INTEGER REFERENCES videos(id) ON DELETE SET NULL,
    channel_id INTEGER REFERENCES overlay_channels(id) ON DELETE SET NULL,
    label TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- The gift catalogue, harvested from the /webcast/gift/list response the
  -- LIVE page fetches for itself. Kept so trigger rules can be written against
  -- a picture and a name instead of a remembered string, and so the catalogue
  -- survives between streams.
  CREATE TABLE IF NOT EXISTS gifts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    diamond_count INTEGER,
    image_url TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Each row is one OBS Browser Source URL (/overlay for the lowest id, which
  -- doubles as the fixed target for TikTok-triggered rules; /overlay/:id for
  -- the rest). Stream Deck slots pick which one they play on.
  CREATE TABLE IF NOT EXISTS overlay_channels (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    -- 'effect' = luật tự động bắn vào đây; 'deck' = ô Stream Deck bấm tay.
    -- Hai loại không dùng chung một overlay: hiệu ứng quà đang chạy mà bấm tay
    -- một video khác thì cái nọ cắt cái kia, mà trên sóng thì đó là hai lớp
    -- khác nhau trong OBS.
    kind TEXT NOT NULL DEFAULT 'effect',
    -- Đuôi URL người dùng dán vào OBS: /gumballz/hieuung1, /gumballz/video1
    slug TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Thư viện file âm thanh của mục Music / Sound Effect. Tách khỏi bảng videos
  -- chứ không thêm một cột "loại" vào đó: mọi thứ đọc bảng videos đều giả định
  -- hàng nào cũng chiếu được lên overlay — ô chọn video trong luật kích hoạt, ô
  -- Deck, bộ chụp ảnh đại diện — và một hàng .mp3 lọt vào đó sẽ hiện ra ở cả ba
  -- chỗ dưới dạng một video hỏng.
  CREATE TABLE IF NOT EXISTS sounds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL,
    original_name TEXT NOT NULL,
    display_name TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Một ô trong mục Music / Sound Effect. Cùng hình dáng với deck_slots nhưng
  -- là bảng RIÊNG, vì cách chạy khác hẳn: không xếp hàng đợi, nhiều ô cùng kêu
  -- một lúc được, và không có ảnh đại diện nào để chụp.
  CREATE TABLE IF NOT EXISTS sound_slots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    position INTEGER NOT NULL UNIQUE,
    sound_id INTEGER REFERENCES sounds(id) ON DELETE SET NULL,
    channel_id INTEGER REFERENCES overlay_channels(id) ON DELETE SET NULL,
    label TEXT,
    color TEXT NOT NULL DEFAULT 'violet',
    volume INTEGER NOT NULL DEFAULT 100,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

const settingsGet = (key) => {
  const row = db.prepare(`SELECT value FROM settings WHERE key = ?`).get(key);
  return row ? row.value : null;
};

// Tên hiển thị của video: chỉ để nhìn, KHÔNG phải danh tính.
//
// Danh tính vẫn là `original_name` — settings-io.js ghép luật với video theo
// `filename` rồi tới `originalName`, nên sửa cột đó là cắt đứt mối nối với mọi
// bản cấu hình đã mang sang máy khác. Cột này để trống nghĩa là "dùng tên gốc".
const videoColumns = db.prepare(`PRAGMA table_info(videos)`).all().map((c) => c.name);
if (!videoColumns.includes("display_name")) {
  db.exec(`ALTER TABLE videos ADD COLUMN display_name TEXT`);
}
// Clip này đến từ cửa hàng nào, và trả bao nhiêu tiền.
//
// `store_gia` = 0 nghĩa là hàng miễn phí tải về, khác với `NULL` nghĩa là
// người dùng tự tải lên. Ba trạng thái, không phải hai — gộp lại thì hàng tặng
// bị gắn nhãn "Đã mua".
if (!videoColumns.includes("store_slug")) {
  db.exec(`ALTER TABLE videos ADD COLUMN store_slug TEXT`);
}
if (!videoColumns.includes("store_gia")) {
  db.exec(`ALTER TABLE videos ADD COLUMN store_gia INTEGER`);
}
// Kho riêng của một tính năng (08-10-2026): "vao-phong" = clip tải lên thẳng
// cho Hiệu ứng vào phòng — KHÔNG hiện trong thư viện chính / Stream Deck.
// NULL = thư viện chính như xưa nay.
if (!videoColumns.includes("kho")) {
  db.exec(`ALTER TABLE videos ADD COLUMN kho TEXT`);
}

// Migrations cho overlay_channels — chạy TRƯỚC khi gieo hàng mặc định, vì hàng
// mặc định cần có sẵn cột kind và slug.
const channelColumns = db.prepare(`PRAGMA table_info(overlay_channels)`).all().map((c) => c.name);
if (!channelColumns.includes("kind")) {
  db.exec(`ALTER TABLE overlay_channels ADD COLUMN kind TEXT NOT NULL DEFAULT 'effect'`);
}
if (!channelColumns.includes("slug")) {
  db.exec(`ALTER TABLE overlay_channels ADD COLUMN slug TEXT`);
}

// Chia đôi kho overlay cũ.
//
// Trước đây chỉ có một danh sách chung: luật tự động LUÔN bắn vào overlay có id
// nhỏ nhất, còn những overlay thêm sau chỉ có ô Stream Deck mới trỏ tới được.
// Nên cách chia đúng với ý nghĩa cũ là: cái đầu tiên thành overlay hiệu ứng,
// còn lại thành overlay Stream Deck. Không ai mất overlay nào.
if (!settingsGet("channels_split")) {
  const rows = db.prepare(`SELECT id FROM overlay_channels ORDER BY id ASC`).all();
  const setKind = db.prepare(`UPDATE overlay_channels SET kind = ? WHERE id = ?`);
  rows.forEach((row, index) => setKind.run(index === 0 ? "effect" : "deck", row.id));
  db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?)
              ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
    .run("channels_split", "1");
}

// Đặt đuôi URL cho những overlay chưa có, đánh số riêng theo từng loại.
const PREFIX = { effect: "hieuung", deck: "video" };
const needSlug = db.prepare(`SELECT id, kind FROM overlay_channels WHERE slug IS NULL OR slug = ''`).all();
if (needSlug.length) {
  const taken = new Set(
    db.prepare(`SELECT slug FROM overlay_channels WHERE slug IS NOT NULL`).all().map((r) => r.slug)
  );
  const setSlug = db.prepare(`UPDATE overlay_channels SET slug = ? WHERE id = ?`);
  for (const row of needSlug) {
    const prefix = PREFIX[row.kind] || PREFIX.effect;
    let n = 1;
    while (taken.has(prefix + n)) n++;
    taken.add(prefix + n);
    setSlug.run(prefix + n, row.id);
  }
}

db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS overlay_channels_slug ON overlay_channels(slug)`);

// Mỗi loại phải có ít nhất một overlay, nếu không thì luật tự động (hoặc ô Deck)
// không có chỗ nào để phát.
for (const [kind, name] of [["effect", "Hiệu ứng 1"], ["deck", "Video 1"]]) {
  const { count } = db
    .prepare(`SELECT COUNT(*) AS count FROM overlay_channels WHERE kind = ?`)
    .get(kind);
  if (count === 0) {
    const prefix = PREFIX[kind];
    let n = 1;
    while (db.prepare(`SELECT 1 FROM overlay_channels WHERE slug = ?`).get(prefix + n)) n++;
    db.prepare(`INSERT INTO overlay_channels (name, kind, slug) VALUES (?, ?, ?)`)
      .run(name, kind, prefix + n);
  }
}

// Migrations for columns added after a table already existed in the wild —
// CREATE TABLE IF NOT EXISTS is a no-op once the table is there.

// Mỗi luật kích hoạt mang âm lượng riêng, đúng như từng ô Stream Deck đã có.
// Một clip pháo hoa và một clip tiếng vỗ tay không thể cùng một mức mà nghe
// lọt tai được, nên mức chung cho cả thư viện là không đủ.
const triggerRulesColumns = db.prepare(`PRAGMA table_info(trigger_rules)`).all().map((c) => c.name);
if (!triggerRulesColumns.includes("volume")) {
  db.exec(`ALTER TABLE trigger_rules ADD COLUMN volume INTEGER NOT NULL DEFAULT 100`);
}

// Mỗi luật chọn được overlay hiệu ứng riêng. Để trống thì rơi về overlay hiệu
// ứng đầu tiên — đúng bằng hành vi cũ, khi mọi luật đều bắn vào một chỗ.
if (!triggerRulesColumns.includes("channel_id")) {
  db.exec(`ALTER TABLE trigger_rules ADD COLUMN channel_id INTEGER REFERENCES overlay_channels(id) ON DELETE SET NULL`);
}

// Tên do người dùng đặt cho từng luật. Trước đây một luật chỉ nhận ra được qua
// bộ ba sự kiện + giá trị + video, mà khi đã có vài chục luật cùng bắn quà thì
// nhìn bảng không biết dòng nào là dòng nào. Để trống thì server tự đặt
// hieuung1, hieuung2… nên không luật nào là không có tên.
if (!triggerRulesColumns.includes("name")) {
  db.exec(`ALTER TABLE trigger_rules ADD COLUMN name TEXT`);
}
// Luật có sẵn từ trước bản này thì đặt tên theo đúng thứ tự đã tạo. Để trống là
// bảng hiện ra một cột trống trơn ngay lần mở đầu tiên sau khi cập nhật.
db.exec(
  `UPDATE trigger_rules
      SET name = 'hieuung' || (SELECT COUNT(*) FROM trigger_rules t2 WHERE t2.id <= trigger_rules.id)
    WHERE name IS NULL OR name = ''`
);

// Có lặp video theo số lượng trong combo hay không. Mặc định KHÔNG: một người
// tặng combo 50 cái mà lặp 50 lần thì overlay bị chiếm mất mấy phút liền, và
// đó gần như không bao giờ là điều người ta muốn.
if (!triggerRulesColumns.includes("repeat_combo")) {
  db.exec(`ALTER TABLE trigger_rules ADD COLUMN repeat_combo INTEGER NOT NULL DEFAULT 0`);
}

// "Tự động kết nối" từng bị ép bật ở bản trước (lúc nó không còn ô tick nào).
// Giờ nó là lựa chọn thật và mặc định TẮT, nên phải hạ xuống đúng một lần —
// không thì máy nào đã nâng cấp qua bản kia sẽ mắc kẹt ở trạng thái bật mà
// người dùng không hề chọn.
if (!settingsGet("auto_watch_default_off")) {
  db.prepare(`INSERT INTO settings (key, value) VALUES ('auto_watch', '0')
              ON CONFLICT(key) DO UPDATE SET value = '0'`).run();
  db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?)
              ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
    .run("auto_watch_default_off", "1");
}

// Ô Cooldown đã rời khỏi giao diện, nhường chỗ cho thanh âm lượng. Luật cũ mang
// sẵn 3 giây thì phải hạ về 0 ngay tại đây: để nguyên nghĩa là app vẫn nuốt bớt
// hiệu ứng khi quà về dồn dập, mà người dùng không còn chỗ nào để sửa nữa.
if (!settingsGet("trigger_cooldown_reset")) {
  db.exec(`UPDATE trigger_rules SET cooldown_seconds = 0`);
  db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?)
              ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
    .run("trigger_cooldown_reset", "1");
}
const deckSlotsColumns = db.prepare(`PRAGMA table_info(deck_slots)`).all().map((c) => c.name);
if (!deckSlotsColumns.includes("volume")) {
  db.exec(`ALTER TABLE deck_slots ADD COLUMN volume INTEGER NOT NULL DEFAULT 100`);
}
if (!deckSlotsColumns.includes("thumbnail_percent")) {
  db.exec(`ALTER TABLE deck_slots ADD COLUMN thumbnail_percent INTEGER NOT NULL DEFAULT 80`);
}
// How the (usually vertical) frame is fitted into the square tile:
// bottom/center/top crop to a square anchored there, contain shows it whole.
if (!deckSlotsColumns.includes("thumbnail_crop")) {
  db.exec(`ALTER TABLE deck_slots ADD COLUMN thumbnail_crop TEXT NOT NULL DEFAULT 'bottom'`);
}
// A tile either shows a frame of its video or just its label as text. Text
// tiles stay readable when the pad window is shrunk to fit many buttons.
if (!deckSlotsColumns.includes("display_mode")) {
  db.exec(`ALTER TABLE deck_slots ADD COLUMN display_mode TEXT NOT NULL DEFAULT 'thumbnail'`);
}
if (!deckSlotsColumns.includes("color")) {
  db.exec(`ALTER TABLE deck_slots ADD COLUMN color TEXT NOT NULL DEFAULT 'slate'`);
}

// Ô Deck cũ trỏ vào overlay nay đã thành loại 'effect' — trước khi tách thì chỉ
// có một kho chung, và ô mới luôn lấy overlay id nhỏ nhất, tức đúng cái vừa
// thành overlay hiệu ứng. Để nguyên thì bấm tay một ô sẽ bắn vào lớp hiệu ứng
// trong OBS, đúng thứ việc tách hai loại sinh ra để tránh.
{
  const firstDeck = db
    .prepare(`SELECT id FROM overlay_channels WHERE kind = 'deck' ORDER BY id ASC LIMIT 1`)
    .get();
  if (firstDeck) {
    db.prepare(
      `UPDATE deck_slots SET channel_id = ?
       WHERE channel_id IS NULL
          OR channel_id NOT IN (SELECT id FROM overlay_channels WHERE kind = 'deck')`
    ).run(firstDeck.id);
  }
}

// Names uploaded before the multipart decoding was fixed are still stored as
// mojibake. The bytes survive, so they can be repaired in place once; the flag
// keeps a corrected name from being run through the repair a second time.
if (!settingsGet("videos_name_encoding_fixed")) {
  const { normalizeFilename } = require("./filenames");
  const rows = db.prepare(`SELECT id, original_name FROM videos`).all();
  const update = db.prepare(`UPDATE videos SET original_name = ? WHERE id = ?`);
  const repairAll = db.transaction(() => {
    for (const row of rows) {
      const fixed = normalizeFilename(row.original_name);
      if (fixed !== row.original_name) update.run(fixed, row.id);
    }
  });
  repairAll();
  db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?)
              ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
    .run("videos_name_encoding_fixed", "1");
}

// Khoảng phát và fade của từng ô âm thanh.
//
// Một file nhạc tải về thường có vài giây im lặng ở đầu, hoặc đoạn hay nằm ở
// giữa bài. Không cắt được thì người dùng phải mở phần mềm khác cắt file rồi
// tải lại — cho một nút bấm dài bốn giây.
//
// start/end tính bằng MILI GIÂY và thuộc về Ô, không thuộc về file: hai ô cùng
// trỏ vào một bài vẫn cắt được hai đoạn khác nhau. end_ms = NULL nghĩa là chạy
// tới hết file — không chốt cứng độ dài vào DB, vì độ dài chỉ đọc được ở phía
// trình duyệt và một con số cũ sẽ cắt nhầm khi file bị thay.
//
// Fade mặc định 100ms cho cả hai đầu: đủ để xoá tiếng "tách" khi cắt giữa sóng
// âm, ngắn tới mức không ai nghe ra là có fade.
const soundSlotsColumns = db.prepare(`PRAGMA table_info(sound_slots)`).all().map((c) => c.name);
if (!soundSlotsColumns.includes("start_ms")) {
  db.exec(`ALTER TABLE sound_slots ADD COLUMN start_ms INTEGER NOT NULL DEFAULT 0`);
}
if (!soundSlotsColumns.includes("end_ms")) {
  db.exec(`ALTER TABLE sound_slots ADD COLUMN end_ms INTEGER`);
}
if (!soundSlotsColumns.includes("fade_in_ms")) {
  db.exec(`ALTER TABLE sound_slots ADD COLUMN fade_in_ms INTEGER NOT NULL DEFAULT 100`);
}
if (!soundSlotsColumns.includes("fade_out_ms")) {
  db.exec(`ALTER TABLE sound_slots ADD COLUMN fade_out_ms INTEGER NOT NULL DEFAULT 100`);
}
// Vòng lặp (27-09-2026): 1 = chạy hết đoạn thì quay lại điểm đầu, tới khi bấm
// ô lần nữa. Của Ô, như khoảng phát — hai ô cùng một bài, ô lặp làm nhạc nền,
// ô kia bấm một lần cho đoạn điệp khúc.
if (!soundSlotsColumns.includes("lap")) {
  db.exec(`ALTER TABLE sound_slots ADD COLUMN lap INTEGER NOT NULL DEFAULT 0`);
}
// Loại ô (28-09-2026): 'sfx' — bấm lại lúc đang kêu là phát lại từ đầu, không
// lặp; 'music' — có vòng lặp, bấm lại là tạm dừng / tiếp tục ('tam-dung') hoặc
// dừng hẳn ('dung'). Ô cũ đang bật vòng lặp là nhạc nền → music + dừng hẳn (giữ
// đúng cách chúng chạy xưa nay); ô cũ còn lại → sfx.
if (!soundSlotsColumns.includes("loai")) {
  db.exec(`ALTER TABLE sound_slots ADD COLUMN loai TEXT NOT NULL DEFAULT 'sfx'`);
  db.exec(`ALTER TABLE sound_slots ADD COLUMN bam_lai TEXT NOT NULL DEFAULT 'tam-dung'`);
  db.exec(`UPDATE sound_slots SET loai = 'music', bam_lai = 'dung' WHERE lap = 1`);
}

// Ô âm thanh chuyển hết về LOA MÁY (21-09-2026).
//
// channel_id = NULL nay có nghĩa "phát ra loa của máy đang chạy app", không còn
// là "chưa chọn overlay" như trước. Tiếng đi qua Browser Source thì chỉ nghe
// thấy khi đúng cái nguồn đó đang mở trong OBS — đổi cảnh là im, tắt hiển thị
// là im, và người dùng không có cách nào đoán ra vì sao. Loa máy thì lúc nào
// cũng có; muốn đưa vào sóng thì bắt Desktop Audio một lần là xong.
//
// Chỉ chạy ĐÚNG MỘT LẦN: ai cố ý chọn lại overlay cho một ô sau đó thì lựa chọn
// của họ phải được giữ.
// Khung "Tự động" (29-09-2026): ô Stream Deck dò vùng CÓ HÌNH của clip rồi
// phóng vừa ô, thay cho cắt cứng phần dưới của khung dọc — clip nền trong suốt
// có nhân vật ở giữa khung trước đây chỉ hiện một ô đen. 'bottom' là mặc định
// cũ mà gần như chẳng ai chọn tay, nên đổi MỘT LẦN mọi ô đang ở 'bottom'; ai
// muốn "Dưới" thì chọn lại trong Thiết lập ô, và lựa chọn đó được giữ.
if (!settingsGet("deck_khung_tu_dong")) {
  db.exec(`UPDATE deck_slots SET thumbnail_crop = 'auto' WHERE thumbnail_crop = 'bottom'`);
  db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?)
              ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
    .run("deck_khung_tu_dong", "1");
}

if (!settingsGet("sound_slots_ve_loa_may")) {
  db.exec(`UPDATE sound_slots SET channel_id = NULL`);
  db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?)
              ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
    .run("sound_slots_ve_loa_may", "1");
}

// Một luật kích hoạt nay có HÀNH ĐỘNG, không chỉ có video (23-09-2026).
//
//   hanh_dong = 'video'     → phát một clip lên overlay, đúng như xưa nay
//   hanh_dong = 'obs_canh'  → bảo OBS chuyển sang một cảnh, xem server/obs.js
//
// Phải DỰNG LẠI BẢNG chứ không thêm cột được: `video_id` đang là NOT NULL, mà
// một luật chuyển cảnh thì không có video nào cả. SQLite không bỏ được ràng
// buộc NOT NULL bằng ALTER TABLE — cách chính thức là tạo bảng mới, chép sang,
// xoá bảng cũ, đổi tên. Cả khối nằm trong MỘT giao dịch: hỏng giữa chừng thì
// quay về nguyên trạng chứ không để lại một nửa.
const luatCot = db.prepare(`PRAGMA table_info(trigger_rules)`).all().map((c) => c.name);
if (!luatCot.includes("hanh_dong")) {
  db.exec(`
    BEGIN;
    CREATE TABLE trigger_rules_moi (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      event_type TEXT NOT NULL,
      event_value TEXT,
      hanh_dong TEXT NOT NULL DEFAULT 'video',
      video_id INTEGER REFERENCES videos(id) ON DELETE CASCADE,
      channel_id INTEGER REFERENCES overlay_channels(id) ON DELETE SET NULL,
      obs_canh TEXT,
      obs_giay INTEGER NOT NULL DEFAULT 0,
      cooldown_seconds INTEGER NOT NULL DEFAULT 0,
      volume INTEGER NOT NULL DEFAULT 100,
      repeat_combo INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1,
      last_triggered_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    INSERT INTO trigger_rules_moi
      (id, name, event_type, event_value, video_id, channel_id,
       cooldown_seconds, volume, repeat_combo, enabled, last_triggered_at, created_at)
    SELECT
       id, name, event_type, event_value, video_id, channel_id,
       cooldown_seconds, volume, repeat_combo, enabled, last_triggered_at, created_at
    FROM trigger_rules;
    DROP TABLE trigger_rules;
    ALTER TABLE trigger_rules_moi RENAME TO trigger_rules;
    COMMIT;
  `);
}

// Luật video bị bỏ trống overlay vì overlay của nó đã bị xoá (trước 28-09-2026
// khoá ngoại đặt NULL): bộ máy vốn phát chúng lên overlay hiệu ứng đầu tiên, nên
// ghi thẳng overlay đó vào — bảng luật và hộp sửa luật hiện đúng cái đang phát.
// Đứng SAU khối dựng lại bảng ở trên: DB cũ chưa có cột hanh_dong.
{
  const firstEffect = db
    .prepare(`SELECT id FROM overlay_channels WHERE kind = 'effect' ORDER BY id ASC LIMIT 1`)
    .get();
  if (firstEffect) {
    db.prepare(
      `UPDATE trigger_rules SET channel_id = ?
       WHERE hanh_dong = 'video'
         AND (channel_id IS NULL
              OR channel_id NOT IN (SELECT id FROM overlay_channels WHERE kind = 'effect'))`
    ).run(firstEffect.id);
  }
}

// Hành động "phát âm thanh" (28-10-2026): luật phát một file trong thư viện âm
// thanh (bảng sounds) ra loa máy, chỉ trong khoảng am_tu_ms → am_den_ms (rỗng =
// tới hết file). Thêm cột SAU khối dựng lại bảng ở trên — đọc lại danh sách cột.
{
  const cot = db.prepare(`PRAGMA table_info(trigger_rules)`).all().map((c) => c.name);
  if (!cot.includes("sound_id")) {
    db.exec(`ALTER TABLE trigger_rules ADD COLUMN sound_id INTEGER REFERENCES sounds(id) ON DELETE SET NULL`);
  }
  if (!cot.includes("am_tu_ms")) {
    db.exec(`ALTER TABLE trigger_rules ADD COLUMN am_tu_ms INTEGER NOT NULL DEFAULT 0`);
  }
  if (!cot.includes("am_den_ms")) {
    db.exec(`ALTER TABLE trigger_rules ADD COLUMN am_den_ms INTEGER`);
  }
  // Fade riêng của luật (31-10-2026, chủ): mặc định 100ms vào / 100ms ra, như ô
  // của Bàn âm thanh. Trước đó cứng 30 / 120 trong trigger-engine.
  if (!cot.includes("am_fade_vao_ms")) {
    db.exec(`ALTER TABLE trigger_rules ADD COLUMN am_fade_vao_ms INTEGER NOT NULL DEFAULT 100`);
  }
  if (!cot.includes("am_fade_ra_ms")) {
    db.exec(`ALTER TABLE trigger_rules ADD COLUMN am_fade_ra_ms INTEGER NOT NULL DEFAULT 100`);
  }
  // Bộ lọc "Người chơi" (10-11-2026): '' = tất cả (luật cũ giữ nguyên hành vi),
  // 'tim-doi', 'super-fan', 'user:a,b' — xem server/nguoi-choi.js.
  if (!cot.includes("nguoi_choi")) {
    db.exec(`ALTER TABLE trigger_rules ADD COLUMN nguoi_choi TEXT NOT NULL DEFAULT ''`);
  }
}

// Kho quà mở màn (23-09-2026).
//
// Danh mục quà thật chỉ về máy sau khi app đọc được một buổi LIVE — TikTok gửi
// nó kèm phiên xem. Nghĩa là người vừa cài xong mở trang Luật kích hoạt ra thì
// nút "🎁 Kho quà" rỗng trơn, và họ không viết nổi luật đầu tiên cho tới khi đi
// live một lần. Đó là cửa ải sai chỗ: người ta cài app lên để CHUẨN BỊ trước
// buổi live, không phải sau.
//
// 39 món trong qua-mac-dinh.json là hàng THẬT — id, tên, số kim cương và ảnh
// đều lấy từ danh mục TikTok đã đọc được, trải từ 1 tới 44.999 kim cương. Vì id
// là id thật nên buổi live đầu tiên sẽ CẬP NHẬT ĐÈ đúng những dòng này (xem
// upsertMany trong models.js), không sinh ra bản trùng.
//
// Chỉ gieo khi bảng RỖNG: máy đã có danh mục thật thì không đụng tới.
{
  const daCo = db.prepare(`SELECT COUNT(*) AS n FROM gifts`).get().n;
  if (!daCo) {
    try {
      const ds = JSON.parse(
        require("node:fs").readFileSync(require("node:path").join(__dirname, "qua-mac-dinh.json"), "utf8")
      );
      const them = db.prepare(
        `INSERT OR IGNORE INTO gifts (id, name, diamond_count, image_url) VALUES (?, ?, ?, ?)`
      );
      db.transaction((list) => {
        for (const q of list) them.run(String(q.id), q.name, q.diamond_count ?? null, q.image_url || null);
      })(ds);
    } catch (err) {
      // Thiếu file hay file hỏng thì thôi, chạy tiếp: kho quà rỗng chỉ bất tiện,
      // không phải lý do để app không mở lên được.
      console.error("[db] không gieo được kho quà mở màn:", err.message);
    }
  }
}

module.exports = db;
