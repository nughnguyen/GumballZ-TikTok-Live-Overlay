// Tài khoản TikTok mà app đang mượn để đọc dữ liệu LIVE.
//
// Không phải tài khoản đăng nhập vào app — đây là tài khoản nằm trong hồ sơ
// Chrome riêng mà chrome-launcher dựng lên. Mọi sự kiện quà, follow, like đều
// đi qua phiên đăng nhập đó, nên khi màn hình im lìm thì câu hỏi đầu tiên luôn
// là "đang đăng nhập bằng ai, còn hạn không". Bảng điều khiển hiển thị đúng
// thông tin này.
//
// Đọc qua CDP thay vì mở file cookie của Chrome: kho cookie bị mã hoá theo máy,
// còn hỏi thẳng trình duyệt đang chạy thì vừa đơn giản vừa luôn là dữ liệu mới.
const { chromium } = require("playwright-core");
const chromeLauncher = require("./chrome-launcher");

// Cookies TikTok chỉ đặt sau khi đăng nhập thật sự hoàn tất (kể cả 2FA).
const AUTH_COOKIE_NAMES = ["sessionid", "sessionid_ss", "sid_tt", "sid_guard"];

// Endpoint TikTok tự gọi cho thanh tài khoản của chính nó. Trả JSON kèm
// username khi request mang cookie đăng nhập.
const ACCOUNT_INFO_URL = "https://www.tiktok.com/passport/web/account/info/?aid=1459";

// Mỗi lần hỏi là một lần bắt tay CDP, nên kết quả được giữ lại một lúc: bảng
// điều khiển mở nhiều cửa sổ cùng lúc thì cũng chỉ tốn một lần.
const CACHE_MS = 30 * 1000;
let cache = { at: 0, value: null };

async function withContext(fn) {
  if (!(await chromeLauncher.isCdpUp(chromeLauncher.DEFAULT_PORT))) return null;
  let browser;
  try {
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${chromeLauncher.DEFAULT_PORT}`);
    const context = browser.contexts()[0];
    if (!context) return null;
    return await fn(context);
  } catch {
    return null;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

// Tên hiển thị nằm ở vài chỗ khác nhau tuỳ phiên bản API, nên thử lần lượt
// thay vì bám cứng một đường dẫn rồi hiện ra ô trống.
function pickName(payload) {
  const data = payload?.data || payload || {};
  return (
    data.username ||
    data.unique_id ||
    data.screen_name ||
    data.nickname ||
    (Array.isArray(data.connects) && data.connects[0]?.screen_name) ||
    null
  );
}

async function read({ force = false } = {}) {
  if (!force && Date.now() - cache.at < CACHE_MS && cache.value) return cache.value;

  const result = await withContext(async (context) => {
    const cookies = await context.cookies("https://www.tiktok.com");
    const loggedIn = cookies.some((c) => AUTH_COOKIE_NAMES.includes(c.name) && c.value);
    if (!loggedIn) return { running: true, loggedIn: false, username: null };

    // Tên tài khoản là thứ đẹp-thì-có, không có cũng không sao: biết là "đã
    // đăng nhập" đã đủ để người dùng yên tâm hoặc bấm đăng xuất.
    let username = null;
    try {
      const res = await context.request.get(ACCOUNT_INFO_URL, { timeout: 8000 });
      if (res.ok()) username = pickName(await res.json());
    } catch {
      // Mạng chậm, TikTok đổi endpoint, hoặc bị chặn — bỏ qua, vẫn báo đã đăng nhập.
    }
    return { running: true, loggedIn: true, username };
  });

  const value = result || {
    running: false,
    loggedIn: chromeLauncher.profileHasBeenUsed() ? null : false,
    username: null,
  };
  cache = { at: Date.now(), value };
  return value;
}

// Đăng xuất = xoá cookie TikTok khỏi hồ sơ Chrome riêng của app. Chỉ lọc theo
// tên miền tiktok, không đụng cookie của trang khác trong cùng hồ sơ.
// Đây là MỘT NỬA của việc đăng xuất: nó chỉ dọn trong trình duyệt đang chạy.
// Nửa còn lại là xoá kho cookie trên đĩa sau khi Chrome tắt — xem
// chrome-launcher.clearProfileCookies() và route đăng xuất trong routes/controls.js.
//
// Trả về true nếu đã xác nhận sạch, false nếu xoá rồi mà cookie đăng nhập vẫn
// còn, null nếu không nối được vào Chrome (nó không chạy).
async function clearLiveCookies() {
  const result = await withContext(async (context) => {
    await context.clearCookies({ domain: /tiktok\.com$/ });
    // Kiểm lại ngay trong cùng phiên CDP. Lọc theo tên miền có thể trượt nếu
    // TikTok đặt cookie ở một tên miền khác, nên còn sót thì xoá sạch cả hồ sơ —
    // hồ sơ Chrome này là của riêng app, không có gì khác đáng giữ trong đó.
    let left = await context.cookies("https://www.tiktok.com");
    if (left.some((c) => AUTH_COOKIE_NAMES.includes(c.name) && c.value)) {
      await context.clearCookies();
      left = await context.cookies("https://www.tiktok.com");
    }
    return !left.some((c) => AUTH_COOKIE_NAMES.includes(c.name) && c.value);
  });
  cache = { at: 0, value: null };
  return result;
}

function invalidate() {
  cache = { at: 0, value: null };
}

module.exports = { read, clearLiveCookies, invalidate, AUTH_COOKIE_NAMES };
