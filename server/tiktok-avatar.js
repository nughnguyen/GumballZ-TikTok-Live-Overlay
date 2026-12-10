// Ảnh đại diện TikTok của streamer, dùng làm ảnh trên trang Donate.
//
// Tải thẳng https://www.tiktok.com/@id bằng fetch của Node thì TikTok trả trang
// chống bot (~1,5 KB, không có dữ liệu), nên đọc qua Chrome mà app đã dựng để đọc
// LIVE: mở một tab ẩn, chặn ảnh/video cho nhẹ, đọc khối SIGI_STATE /
// __UNIVERSAL_DATA_FOR_REHYDRATION__, rồi đóng tab. Chrome chưa chạy thì dùng ảnh
// chủ phòng app đã ghi lại lần kết nối trước (settings "chu_phong", xem vao-phong.js).
const { chromium } = require("playwright-core");
const chromeLauncher = require("./chrome-launcher");
const { settings } = require("./models");

const ID_RE = /^[a-z0-9_.]{2,24}$/;
// Ảnh đại diện TikTok chỉ nằm trên CDN của họ; không đi tải một địa chỉ lạ do trang trả về.
const CDN_RE = /(^|\.)(tiktokcdn(-[a-z]+)?\.com|ibyteimg\.com|byteimg\.com)$/i;
const MAX_BYTES = 5 * 1024 * 1024;

function loi(message, status = 400) { return Object.assign(new Error(message), { status }); }

// Tìm đúng người có uniqueId === id trong cây JSON rồi lấy ảnh lớn nhất có.
function timAnh(text, id) {
  let data;
  try { data = JSON.parse(text); } catch { return null; }
  const stack = [data];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== "object") continue;
    if (String(node.uniqueId || "").toLowerCase() === id) {
      const url = [node.avatarLarger, node.avatarMedium, node.avatarThumb].find((v) => typeof v === "string" && /^https:\/\//.test(v));
      if (url) return url;
    }
    for (const value of Object.values(node)) if (value && typeof value === "object") stack.push(value);
  }
  return null;
}

async function anhTuTrang(context, id) {
  const page = await context.newPage();
  try {
    // Chỉ chặn ảnh/video theo đuôi file cho nhẹ; chặn theo loại tài nguyên làm trang kiểm tra của TikTok không chạy xong.
    await page.route(/\.(mp4|webm|m3u8|jpe?g|png|webp|gif)(\?|$)/i, (route) => route.abort());
    await page.goto(`https://www.tiktok.com/@${id}`, { waitUntil: "domcontentloaded", timeout: 15000 });
    // Lần đầu TikTok trả trang kiểm tra rồi tự nạp lại; chờ tới khi khối dữ liệu có hồ sơ.
    await page.waitForFunction(() => ["__UNIVERSAL_DATA_FOR_REHYDRATION__", "SIGI_STATE"].some((k) => (document.getElementById(k)?.textContent || "").includes("uniqueId")), null, { timeout: 15000 }).catch(() => {});
    const blocks = await page.evaluate(() => ["__UNIVERSAL_DATA_FOR_REHYDRATION__", "SIGI_STATE"].map((k) => document.getElementById(k)?.textContent || ""));
    for (const text of blocks) { const url = timAnh(text, id); if (url) return url; }
    return null;
  } finally {
    await page.close().catch(() => {});
  }
}

function anhDaLuu(id) {
  try {
    const cp = JSON.parse(settings.get("chu_phong") || "null");
    return cp && String(cp.id || "").replace(/^@/, "").toLowerCase() === id && typeof cp.avatar === "string" ? cp.avatar : null;
  } catch { return null; }
}

async function taiAnh(url, request) {
  let host;
  try { const parsed = new URL(url); if (parsed.protocol !== "https:") throw 0; host = parsed.hostname; } catch { throw loi("Địa chỉ ảnh TikTok không hợp lệ.", 502); }
  if (!CDN_RE.test(host)) throw loi("Ảnh không nằm trên máy chủ ảnh của TikTok.", 502);
  let type, body;
  if (request) {
    const res = await request.get(url, { timeout: 15000 });
    if (!res.ok()) throw loi("TikTok chưa trả ảnh đại diện. Thử lại sau.", 502);
    type = res.headers()["content-type"] || ""; body = await res.body();
  } else {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw loi("TikTok chưa trả ảnh đại diện. Thử lại sau.", 502);
    type = res.headers.get("content-type") || ""; body = Buffer.from(await res.arrayBuffer());
  }
  type = type.split(";")[0].trim().toLowerCase();
  if (!["image/jpeg", "image/png", "image/webp"].includes(type)) throw loi("Ảnh TikTok có định dạng app chưa đọc được. Hãy chọn ảnh từ máy.", 502);
  if (body.length > MAX_BYTES) throw loi("Ảnh TikTok quá lớn.", 502);
  return { type, body };
}

/** → { type, body } ảnh đại diện của @id; ném lỗi có .status kèm lời giải thích tiếng Việt. */
async function layAnhTiktok(rawId) {
  const id = String(rawId || "").trim().replace(/^@+/, "").toLowerCase();
  if (!ID_RE.test(id)) throw loi("ID TikTok chỉ gồm chữ, số, dấu chấm và gạch dưới.");
  if (await chromeLauncher.isCdpUp(chromeLauncher.DEFAULT_PORT)) {
    let browser;
    try {
      browser = await chromium.connectOverCDP(`http://127.0.0.1:${chromeLauncher.DEFAULT_PORT}`);
      const context = browser.contexts()[0];
      if (context) {
        const url = (await anhTuTrang(context, id).catch(() => null)) || anhDaLuu(id);
        if (url) return await taiAnh(url, context.request);
      }
    } finally {
      if (browser) await browser.close().catch(() => {});
    }
  }
  const saved = anhDaLuu(id);
  if (saved) return taiAnh(saved);
  throw loi(`Chưa lấy được ảnh của @${id}. Bấm Kết nối TikTok trong app (để mở Chrome) rồi thử lại, hoặc chọn ảnh từ máy.`, 409);
}

module.exports = { layAnhTiktok, timAnh };
