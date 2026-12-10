// Ảnh đại diện TikTok của chủ phòng — dùng chung cho thanh bên (ô tài khoản)
// và các route cần biết phòng đang nối. Tách ra đây để cả routes/cloud.js
// (/anh-tiktok) và routes/license.js (status kèm tiktok) dùng chung một logic.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { settings } = require("./models");
const { DATA_DIR } = require("./paths");

const TEP_ANH = path.join(DATA_DIR, "anh-tiktok.bin");
const TEP_ANH_META = path.join(DATA_DIR, "anh-tiktok.json");

// Ảnh đại diện TikTok của chủ phòng (26-11-2026, chủ xin hiện ảnh ở ô tài khoản).
// settings "chu_phong" = {id, ten, avatar, luc} do vao-phong.js ghi mỗi lần kết nối live.
function chuPhong() {
  try {
    const v = JSON.parse(settings.get("chu_phong") || "null");
    const id = String(v?.id || "").replace(/^@/, "").slice(0, 40);
    // 29-11-2026 (chủ): ô tài khoản phải theo đúng @ID đang lưu ở trang Kết nối. "chu_phong" là phòng nối GẦN NHẤT —
    // nối thử phòng khác (vd @sky.angel.002) thì nó hiện tên + ảnh người ta. Khác @ID đang lưu → chỉ hiện @ID đó,
    // ảnh lấy lại qua Chrome của app (tiktok-avatar.js), tên đợi lần nối live kế tiếp.
    const daLuu = String(settings.get("tiktok_username") || "").replace(/^@/, "").trim().slice(0, 40);
    if (daLuu && daLuu.toLowerCase() !== id.toLowerCase()) return { id: daLuu, ten: "", avatar: "" };
    return id ? { id, ten: String(v.ten || "").slice(0, 60), avatar: typeof v.avatar === "string" ? v.avatar : "" } : null;
  } catch {
    return null;
  }
}

function tiktokChoGiaoDien() {
  const t = chuPhong();
  if (!t) return null;
  // Ảnh đã lưu phải là của ĐÚNG @ID này (bản lưu của phòng nối thử khác không được hiện).
  let meta = null;
  try {
    meta = JSON.parse(fs.readFileSync(TEP_ANH_META, "utf8"));
  } catch {}
  const coAnh = Boolean(t.avatar) || (fs.existsSync(TEP_ANH) && meta?.id === t.id);
  return { id: t.id, ten: t.ten, anh: coAnh ? crypto.createHash("sha1").update(t.id + "|" + t.avatar).digest("hex").slice(0, 10) : null };
}

module.exports = { chuPhong, tiktokChoGiaoDien, TEP_ANH, TEP_ANH_META };
