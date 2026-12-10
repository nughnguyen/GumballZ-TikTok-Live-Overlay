const { EventEmitter } = require("events");
const { chromium } = require("playwright-core");
const {
  TikTokLiveConnection,
  WebcastEvent,
  ControlEvent,
  deserializeWebSocketMessage,
  deserializeMessage,
} = require("tiktok-live-connector");

const chromeLauncher = require("./chrome-launcher");
const { settings, gifts } = require("./models");
const { extractGifts, findGiftArray, noiChuoi, pickImage } = require("./gift-catalog");
const { docCap, docNguoiXem, docVaoPhongDacBiet, docLenCapTimDoi, chuBinhLuan } = require("./nguoi-xem");
const TEN_VIET = require("./ten-qua-viet.json");

// Bản ghi thô tim đội (10-10-2026): mỗi người vào phòng CÓ tim đội, chép các
// trường tim đội đúng như TikTok gửi vào data/nhat-ky-tim-doi.jsonl (tối đa
// ~3 MB, đầy thì thôi ghi). Để kiểm TikTok có gửi điểm / ngưỡng hay không
// trước khi làm thanh tiến độ — không đoán số.
const NHAT_KY_TIM_DOI = require("node:path").join(require("./paths").DATA_DIR, "nhat-ky-tim-doi.jsonl");
const NHAT_KY_TOI_DA = 3 * 1024 * 1024;

// Soi tin vào phòng / dải thông báo (12-10-2026) — CHỈ khi đặt biến môi trường
// GUMBALLZ_SOI_BARRAGE=1 (chạy thử, không bao giờ ở máy khách). Ghi gọn từng tin ra
// data/soi-barrage.jsonl để biết TikTok thực tế báo người tim đội cấp cao vào
// phòng bằng loại tin nào.
function soiTin(loai, data) {
  if (!process.env.GUMBALLZ_SOI_BARRAGE) return;
  try {
    const { docCap } = require("./nguoi-xem");
    const u = data?.user || data?.fansLevelParam?.user || data?.userGradeParam?.user;
    const cap = u ? docCap(u) : {};
    const dong = {
      luc: new Date().toISOString(),
      loai,
      msgType: data?.msgType,
      action: data?.action,
      fansGrade: data?.fansLevelParam?.currentGrade,
      userGrade: data?.userGradeParam?.currentGrade,
      key: data?.content?.key || data?.commonBarrageContent?.key || data?.common?.displayText?.key,
      ten: u?.nickname,
      capTimDoi: cap.capTimDoi,
      capTang: cap.capTang,
    };
    require("node:fs").appendFileSync(require("node:path").join(require("./paths").DATA_DIR, "soi-barrage.jsonl"), JSON.stringify(dong) + "\n");
  } catch {}
}
// Nhật ký tin LẠ (15-10-2026), bật sẵn ở mọi máy, tối đa 1 MB. Chủ báo người có
// "hộ vệ" vào phòng không nhận hiệu ứng mà chưa có mẫu tin thật nào của họ, nên
// ghi gọn: (1) dải BarrageMessage không phải chat thường, (2) MemberMessage có
// hành động / khoá chữ khác "vào phòng thường", (3) huy hiệu loại lạ (không phải
// cấp TikTok 8 / tim đội 10) — mỗi kiểu một lần. Đọc sau buổi live kế tiếp.
const NHAT_KY_TIN_LA = require("node:path").join(require("./paths").DATA_DIR, "nhat-ky-tin-la.jsonl");
const huyHieuDaGhi = new Set();
function ghiTinLa(loai, data, them = {}) {
  try {
    const fs = require("node:fs");
    let co = 0;
    try {
      co = fs.statSync(NHAT_KY_TIN_LA).size;
    } catch {}
    if (co > 1024 * 1024) return;
    const u = data?.user || data?.fansLevelParam?.user || data?.userGradeParam?.user;
    const dong = {
      luc: new Date().toISOString(),
      loai,
      msgType: data?.msgType,
      action: data?.action,
      key: data?.content?.key || data?.commonBarrageContent?.key || data?.common?.displayText?.key,
      chu: String(data?.content?.defaultPattern || data?.commonBarrageContent?.defaultPattern || data?.common?.displayText?.defaultPattern || "").slice(0, 160),
      ten: u?.nickname,
      id: u?.displayId || u?.uniqueId,
      ...them,
    };
    fs.appendFileSync(NHAT_KY_TIN_LA, JSON.stringify(dong, (_k, v) => (typeof v === "bigint" ? String(v) : v)) + "\n");
  } catch {}
}
// Sổ quà ghi xuống đĩa (26-10-2026). Nhật ký quà ở Bảng điều khiển chỉ nằm
// trong RAM (gift-log.js), nên chủ báo "Quỳnh Nga donate nhiều mà app không ghi
// nhận" sau khi đã tắt app thì không còn gì để tra. Mỗi tin quà TikTok gửi tới
// (kể cả tin giữa chuỗi) + mỗi lần đổi trạng thái kết nối = một dòng trong
// data/nhat-ky-qua.jsonl. Đầy 4 MB thì đổi sang .1 (giữ một bản cũ).
const NHAT_KY_QUA = require("node:path").join(require("./paths").DATA_DIR, "nhat-ky-qua.jsonl");
function ghiSoQua(dong) {
  try {
    const fs = require("node:fs");
    let co = 0;
    try {
      co = fs.statSync(NHAT_KY_QUA).size;
    } catch {}
    if (co > 4 * 1024 * 1024) fs.renameSync(NHAT_KY_QUA, NHAT_KY_QUA + ".1");
    fs.appendFileSync(NHAT_KY_QUA, JSON.stringify({ luc: new Date().toISOString(), ...dong }, (_k, v) => (typeof v === "bigint" ? String(v) : v)) + "\n");
  } catch {}
}
function soiHuyHieuLa(user) {
  for (const b of [].concat(user?.badgeList || [])) {
    const canh = Number(b?.sceneType);
    if (!b || canh === 8 || canh === 10) continue;
    const anh = b.combine?.icon?.uri || b.image?.image?.uri || "";
    const khoa = `${canh}|${anh}|${b.combine?.str || ""}`;
    if (huyHieuDaGhi.has(khoa) || huyHieuDaGhi.size > 300) continue;
    huyHieuDaGhi.add(khoa);
    ghiTinLa("huy-hieu", { user }, { sceneType: canh, displayType: b.displayType, anh, str: b.combine?.str || b.text?.defaultPattern || "", privilegeId: b.privilegeLogExtra?.privilegeId, level: b.privilegeLogExtra?.level });
  }
}
function ghiTimDoiTho(user, nx) {
  try {
    const coTimDoi = nx?.capTimDoi > 0 || user?.fansClubInfo || user?.fansClub?.data?.level;
    if (!coTimDoi) return;
    const fs = require("node:fs");
    let co = 0;
    try {
      co = fs.statSync(NHAT_KY_TIM_DOI).size;
    } catch {}
    if (co > NHAT_KY_TOI_DA) return;
    const huyHieu = [].concat(user.badgeList || []).filter((b) => Number(b?.sceneType) === 10);
    const dong = {
      luc: new Date().toISOString(),
      id: nx.id,
      cap: nx.capTimDoi,
      fansClubInfo: user.fansClubInfo || null,
      fansClub: user.fansClub || null,
      huyHieu,
    };
    fs.appendFileSync(NHAT_KY_TIM_DOI, JSON.stringify(dong, (_k, v) => (typeof v === "bigint" ? String(v) : v)) + "\n");
  } catch {
    // Ghi hỏng không được làm mất lượt chào.
  }
}

const SOCKET_WAIT_TIMEOUT_MS = 25000;
const CDP_URL = process.env.CDP_URL || `http://127.0.0.1:${chromeLauncher.DEFAULT_PORT}`;

// Backoff for the keep-alive supervisor: a Chrome the user just quit is worth
// retrying quickly, a TikTok that keeps refusing is not. The list is finite on
// purpose — an accidentally closed tab is back on the first attempt, whereas a
// LIVE that has genuinely ended never comes back, and retrying it forever would
// leave the overlay's Tap Tap board pinned on screen after the broadcast.
const RETRY_DELAYS_MS = [3000, 5000, 10000, 20000, 30000];

// Canh "đứng im" (15-10-2026). Socket phòng LIVE còn mở nhưng thôi đổ tin —
// trang TikTok trong Chrome ẩn bị treo / bị hãm, hay TikTok lặng lẽ chuyển
// sang kênh khác — thì không có sự kiện đóng socket nào cả: app vẫn báo "đã
// kết nối" mà quà, vào phòng, like… im hết, tới khi người dùng tự tắt bật lại.
// Phòng đang live luôn có tin đều đặn (số người xem cập nhật mỗi vài giây), nên
// im quá ngần này là coi như mất kết nối và tự vào lại.
const IM_LANG_TOI_DA_MS = 90_000;
const CANH_IM_MOI_MS = 15_000;

// Chờ streamer lên sóng: khoảng cách giữa hai lần dò.
//
// ĐỪNG rút ngắn con số này. Mỗi lần dò là một lần mở trang LIVE thật bằng
// Chrome; dò dồn dập sẽ khiến TikTok nghi ngờ và bắt CAPTCHA — đúng rủi ro đã
// ghi trong CLAUDE.md. Cộng thêm 25 giây chờ socket ở mỗi lần, nhịp thực tế là
// khoảng một lần rưỡi mỗi phút.
const LIVE_WATCH_INTERVAL_MS = 60 * 1000;

const prefOn = (key, fallback = "1") => (settings.get(key) ?? fallback) === "1";

// The event socket is served from webcast-ws.tiktok.com (note the hyphen), not
// webcast.tiktok.com — matching on the bare "webcast" substring covers both in
// case TikTok shuffles the hostname again.
const isWebcastSocket = (url) => url.includes("webcast");

// Tắt trình phát video trên trang LIVE mà app mượn để đọc dữ liệu.
//
// Trang đó chạy trong một cửa sổ Chrome bị ẩn hẳn khỏi màn hình, đã tắt tiếng,
// và KHÔNG AI xem. Nhưng nó vẫn giải mã livestream 1080x1920 liên tục suốt buổi
// — đo được đúng một nửa toàn bộ CPU mà Chrome của app tiêu thụ (43,8% xuống
// 21,0% của một nhân sau khi dừng), cộng thêm bộ nhớ khung hình bên tiến trình
// GPU.
//
// Dừng trình phát KHÔNG đụng gì tới dữ liệu: sự kiện quà/follow/like đi qua
// websocket riêng do JS của trang giữ, không liên quan tới việc khung hình có
// được giải mã hay không. Đã đo trên một buổi live thật — sự kiện vẫn về đều
// trong lúc video đứng yên.
//
// Bắt cả sự kiện "play" ở pha capture chứ không chỉ pause một lần: trình phát
// của TikTok tự chạy lại sau khi đổi chất lượng hoặc nối lại luồng.
const MUZZLE_PLAYER = [
  '(() => {',
  '  if (window.__gumballzPlayerMuzzled) return;',
  '  window.__gumballzPlayerMuzzled = true;',
  '  const hush = (v) => { try { v.pause(); } catch (e) {} };',
  '  const sweep = () => document.querySelectorAll("video").forEach(hush);',
  '  document.addEventListener("play", (e) => {',
  '    if (e.target && e.target.tagName === "VIDEO") hush(e.target);',
  '  }, true);',
  '  sweep();',
  '  setInterval(sweep, 5000);',
  '})()',
].join("\n");

// Tab đăng nhập TikTok do người dùng mở từ Bảng điều khiển. Xong việc thì nó
// nằm lại đó mãi, mà một tab TikTok để không vẫn là một tiến trình render
// ~200MB. Đã vào được phòng LIVE nghĩa là đăng nhập chắc chắn đã xong.
const isLoginTab = (url) => url.includes("tiktok.com") && url.includes("/login");

function userLabel(user) {
  return (user && (user.nickname || user.uniqueId)) || "Ai đó";
}

function avatarUrl(user) {
  return (
    user?.avatarThumb?.urlList?.[0] ||
    user?.avatarMedium?.urlList?.[0] ||
    user?.avatarLarge?.urlList?.[0] ||
    null
  );
}

// Nhận vào phòng dự phòng (28-11-2026): ID số của người xem và roomId của tin — sổ ở server/vao-phong.js theo
// từng buổi live (roomId), nên mọi sự kiện "hoat-dong" / "online" / "member" mang theo nó.
const maNguoi = (user) => (user?.id ? String(user.id) : user?.idStr ? String(user.idStr) : "");
const phongCua = (data) => String(data?.common?.roomId || "");

// Danh sách người xem ĐẦY ĐỦ (30-11-2026): GET webcast/ranklist/online_audience — bảng "Người xem" của TikTok, tối đa
// ~99 người, CÓ huy hiệu. Chỉ trả cho Chrome ĐÃ ĐĂNG NHẬP TikTok (chưa đăng nhập: status_code 20003). Đo trên live thật
// của chủ 29-11: người vào hiện trong danh sách 0–5 giây sau tin vào phòng, bắt được cả người TikTok không báo (Yến Nhi
// ra 23:46:20 → vào lại 23:46:51). Đọc 5 giây một lần từ CHÍNH trang LIVE (cookie của trang); chưa đăng nhập thì 60 giây
// thử lại một lần (người dùng có thể đăng nhập giữa chừng). server/vao-phong.js nhanDanhSach() so hai bản liền nhau.
const DOC_DANH_SACH_MS = 5_000;
const DOC_DANH_SACH_CHUA_DANG_NHAP_MS = 60_000;
// JSON của TikTok viết snake_case; bộ đọc huy hiệu (nguoi-xem.js) đọc kiểu protobuf camelCase của thư viện.
const camel = (k) => k.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
function sangCamel(o, sau = 0) {
  if (Array.isArray(o)) return o.map((v) => sangCamel(v, sau + 1));
  if (!o || typeof o !== "object" || sau > 12) return o;
  const ra = {};
  for (const [k, v] of Object.entries(o)) ra[camel(k)] = sangCamel(v, sau + 1);
  // ID số vượt 2^53: JSON.parse làm tròn mất — luôn lấy bản chuỗi.
  if (o.id_str) ra.id = String(o.id_str);
  return ra;
}

// Feeds WebSocket frames captured over CDP into a TikTokLiveConnection instance's
// own message-processing pipeline (protected but not network-private), so gift
// enrichment / event shaping stays identical to the library's normal signed-connection
// path. The instance's own `connect()` and wsClient are never used — only its decoder.
class BrowserConnectionManager extends EventEmitter {
  constructor() {
    super();
    this.browser = null;
    this.context = null;
    this.page = null;
    this.cdpSession = null;
    this.liveConnection = null;
    this.webcastSockets = new Set();
    this.giftNamesById = new Map();
    // giftId → món đó có phải quà nối chuỗi không, học từ danh mục quà và từ
    // chính các tin chót — dự phòng cho khi khung tin không mang loại quà.
    this.giftNoiChuoiById = new Map();
    // Chuỗi quà đã đếm tới đâu — xem demQuaRoi().
    this.soChuoi = new Map();
    // Chuỗi combo đang chạy mà chưa thấy tin chót, và chuỗi đã phải tự khép —
    // xem choTinChot().
    this.comboCho = new Map();
    // giftId đã đem khung tin ra đối chiếu với kho quà trong phiên — xem
    // khoQuaTuKhungTin().
    this.quaDaKiem = new Set();
    this.comboDaKhep = new Map();
    // Những msgId đã xử lý, để không chạy một tin hai lần — xem locTinMoi().
    this.msgIdDaXem = new Set();
    this.msgIdTheoThuTu = [];
    this.soTinTrung = 0;
    this.attachedToUserChrome = false;
    this.browserSource = null; // user-chrome | app-chrome
    this.status = "idle"; // idle | connecting | connected | reconnecting | waiting | error | disconnected
    // Hẹn giờ của chế độ chờ streamer lên sóng. Khác retryTimer: retry là
    // "vừa rớt, vào lại ngay"; chờ là "chưa lên sóng, dò đều đặn mãi".
    this.watchTimer = null;
    this.watchSince = 0;
    this.watchTries = 0;
    this.username = null;
    this.error = null;
    // Set while the user has deliberately stopped, so the supervisor below
    // doesn't immediately drag the connection back up.
    this.stoppedByUser = true;
    this.retryTimer = null;
    this.retryIndex = 0;
    // Our own teardown closes the page and the CDP connection, which fires the
    // very listeners that watch for the browser going away. This tells them the
    // loss was intentional.
    this.tearingDown = false;
  }

  getStatus() {
    return {
      status: this.status,
      username: this.username,
      error: this.error,
      browserSource: this.browserSource,
      chromeHidden: this.browserSource === "app-chrome" && chromeLauncher.hidden,
      retryInSeconds: this.retryTimer ? Math.round((this.currentDelay() ?? 0) / 1000) : null,
      // Trang quản trị dùng mấy số này để nói "đang chờ @ai, đã dò N lần".
      watching: Boolean(this.watchTimer),
      watchTries: this.watchTries,
      watchSince: this.watchSince || null,
      // Danh sách người xem đầy đủ: dang-dung | chua-dang-nhap | loi | dang-thu | null (chưa kết nối).
      danhSach: this.danhSach?.trangThai || null,
    };
  }

  currentDelay() {
    return RETRY_DELAYS_MS[this.retryIndex] ?? null;
  }

  setStatus(status, error) {
    if (status !== this.status) ghiSoQua({ ketNoi: status, kenh: this.username || null, loi: error ? String(error?.message || error).slice(0, 200) : undefined });
    // Mốc rớt GIỮA buổi live (14-11-2026) — xem scheduleRetry / NOI_LAI_SAU_ROT_MS.
    if (status === "connected") this.lucRotGiuaBuoi = 0;
    else if (this.status === "connected" && !this.stoppedByUser) this.lucRotGiuaBuoi = Date.now();
    this.status = status;
    this.error = error ?? null;
    this.emit("status", this.getStatus());
  }

  // TikTok's bot detection refuses /webcast/room/enter/ (HTTP 403) inside a
  // Playwright-launched browser, so no event socket is ever opened. Only a
  // Chrome running as an ordinary OS process gets through — which is why both
  // routes below end in connectOverCDP and there is no headless fallback.
  async openBrowser() {
    // A debug Chrome already listening — the user's own, or one we started for
    // an earlier connect and left running.
    if (await this.attachOverCdp()) {
      this.browserSource = chromeLauncher.owns ? "app-chrome" : "user-chrome";
    } else {
      // Otherwise start Chrome ourselves. Same browser, same profile every time,
      // so the TikTok login survives restarts and nothing has to be opened first.
      const wantHidden = prefOn("chrome_hidden");
      await chromeLauncher.ensure({ hidden: wantHidden });
      if (!(await this.attachOverCdp())) {
        throw new Error("Chrome đã mở nhưng không gắn được phiên gỡ lỗi. Đóng hết Chrome rồi thử lại.");
      }
      this.browserSource = "app-chrome";
    }

    // Ẩn NGAY tại đây, trước khi connect() gọi page.goto() tải trang LIVE.
    //
    // Hai lý do phải làm sớm thay vì trông vào applyWindowState() ở cuối:
    //   1. applyWindowState() chỉ chạy sau khi đã bắt được socket, mà bước đó
    //      chờ tới 25 giây (SOCKET_WAIT_TIMEOUT_MS). Trong ngần ấy thời gian
    //      người dùng phải nhìn Chrome phát livestream giữa màn hình.
    //   2. ensure() thoát sớm khi CDP đã chạy, nên nó không tự đảm bảo chế độ
    //      ẩn: sau bước đăng nhập TikTok (mở Chrome ở chế độ hiện) Chrome vẫn
    //      đang chạy, và nhánh attach ở trên bỏ qua ensure() hoàn toàn.
    //
    // Chỉ động vào Chrome do app quản lý. Chrome riêng của người dùng thì không
    // được phép ẩn — đó là trình duyệt họ đang dùng để làm việc khác.
    if (this.browserSource === "app-chrome" && prefOn("chrome_hidden")) {
      await chromeLauncher.applyVisibility(true);
    }
  }

  async attachOverCdp() {
    if (!(await chromeLauncher.isCdpUp(chromeLauncher.DEFAULT_PORT))) return false;
    try {
      this.browser = await chromium.connectOverCDP(CDP_URL);
      this.context = this.browser.contexts()[0];
      if (!this.context) throw new Error("Chrome không có cửa sổ nào đang mở");
      this.attachedToUserChrome = true;
      this.page = await this.context.newPage();
      return true;
    } catch {
      this.attachedToUserChrome = false;
      this.browser = null;
      this.context = null;
      return false;
    }
  }

  // Chốt lại trạng thái ẩn sau khi đã bắt được socket.
  //
  // openBrowser() đã ẩn một lần trước khi tải trang, nhưng lúc đó Chrome có thể
  // còn đang dựng cửa sổ nên lệnh ẩn trượt. Đây là lưới an toàn chạy lại.
  async applyWindowState() {
    if (this.browserSource !== "app-chrome" || !prefOn("chrome_hidden")) return false;

    // Ẩn hẳn ở tầng hệ điều hành là cách tốt nhất: nó bỏ cửa sổ khỏi cả màn
    // hình lẫn thanh tác vụ và Alt+Tab. Thử cách này TRƯỚC — làm ngược lại thì
    // Browser.setWindowBounds sẽ kéo cửa sổ đang ẩn hiện trở lại, và người dùng
    // thấy Chrome nháy một cái trong thanh tác vụ.
    if (await chromeLauncher.applyVisibility(true)) {
      chromeLauncher.hidden = true;
      return true;
    }

    // Không ẩn được ở tầng hệ điều hành — macOS thì do chưa cấp quyền Automation,
    // Linux thì chưa hỗ trợ. Lùi về thu nhỏ bằng CDP: cửa sổ vẫn nằm trong thanh
    // tác vụ, nhưng ít nhất không chiếm màn hình.
    //
    // Cửa sổ Chrome còn đang dựng thì bỏ qua lệnh, nên đọc lại kết quả và thử
    // lại chứ không cho là đã xong. chromeLauncher.hidden là thứ trang quản trị
    // hiển thị, nên nó phải phản ánh đúng chuyện thật sự xảy ra.
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const { windowId } = await this.cdpSession.send("Browser.getWindowForTarget");
        await this.cdpSession.send("Browser.setWindowBounds", {
          windowId,
          bounds: { windowState: "minimized" },
        });
        const { bounds } = await this.cdpSession.send("Browser.getWindowBounds", { windowId });
        if (bounds.windowState === "minimized") {
          chromeLauncher.hidden = true;
          return true;
        }
      } catch {
        break; // Chrome quá cũ, hoặc target đã rời
      }
      await new Promise((r) => setTimeout(r, 400));
    }

    chromeLauncher.hidden = false;
    return false;
  }

  // Cắt phần Chrome làm mà không ai cần. Chạy SAU khi đã bắt được socket, để
  // nếu có gì trục trặc thì cũng không bao giờ bị đổ lỗi cho một lần kết nối
  // hỏng — tới đây là kết nối đã thành công rồi.
  //
  // Chỉ động vào Chrome do app dựng lên. Nhánh "user-chrome" là trình duyệt
  // riêng của người dùng: không được tắt video, không được đóng tab của họ.
  async trimBrowserLoad() {
    if (this.browserSource !== "app-chrome") return;

    await this.page?.evaluate(MUZZLE_PLAYER).catch(() => {});

    try {
      for (const page of this.context?.pages() || []) {
        if (page === this.page || page.isClosed()) continue;
        if (isLoginTab(page.url())) await page.close().catch(() => {});
      }
    } catch {
      // Tab biến mất giữa chừng — không sao, đây chỉ là dọn dẹp.
    }
  }

  async connect(username) {
    this.clearRetry();
    this.stoppedByUser = false;
    if (this.browser) await this.teardownBrowser();

    this.username = username;
    this.phongWeb = null; // phòng đang đọc — đọc lại từ tin đầu tiên (lọc khung LIVE Studio, nhanKhungStudio)
    this.phongTraCuu = null;
    this.setStatus("connecting");

    const liveConnection = new TikTokLiveConnection(username, {});
    this.liveConnection = liveConnection;
    this.attachEventHandlers(liveConnection);

    try {
      await this.openBrowser();
      this.cdpSession = await this.context.newCDPSession(this.page);
      await this.cdpSession.send("Network.enable");

      // Watched so a 403 here can be reported as the real cause instead of the
      // downstream "no socket appeared" symptom.
      let roomEnterStatus = null;
      this.page.on("response", async (res) => {
        const url = res.url();
        if (url.includes("/webcast/room/enter")) roomEnterStatus = res.status();

        // Gift frames normally carry the gift itself (data.gift), but the id is
        // the only field we can count on; the page fetches the id→name table
        // itself, so capture it rather than paying for a signed API call.
        // The same response is the only source of gift artwork, so it is also
        // persisted — that catalogue is what the rule editor picks from, and it
        // has to outlive the session that happened to collect it.
        if (url.includes("/webcast/gift/list") && res.status() === 200) {
          try {
            const body = await res.json();
            const catalogue = extractGifts(body);
            for (const gift of catalogue) this.giftNamesById.set(gift.id, gift.name);
            // Loại quà chỉ giữ trong bộ nhớ, không ghi xuống kho: nó chỉ là dự
            // phòng cho bộ lọc chuỗi, và bảng gifts không có cột cho nó.
            for (const gift of findGiftArray(body)) {
              const id = gift?.id ?? gift?.gift_id ?? gift?.giftId;
              const noi = noiChuoi(gift);
              if (id != null && noi !== null) this.giftNoiChuoiById.set(String(id), noi);
            }
            if (catalogue.length) {
              gifts.upsertMany(catalogue);
              this.emit("gifts-updated", { count: gifts.count() });
            }
          } catch {
            // not JSON / shape changed — fall back to bare ids
          }
        }
      });

      this.cdpSession.on("Network.webSocketCreated", ({ requestId, url }) => {
        if (isWebcastSocket(url)) this.webcastSockets.add(requestId);
      });

      this.cdpSession.on("Network.webSocketFrameReceived", ({ requestId, response }) => {
        if (!this.webcastSockets.has(requestId)) return;
        this.lucTinCuoi = Date.now();
        this.handleFrame(response);
      });

      this.cdpSession.on("Network.webSocketClosed", ({ requestId }) => {
        if (!this.webcastSockets.delete(requestId)) return;
        if (this.webcastSockets.size > 0 || this.status !== "connected") return;
        // The room socket dropping usually means the LIVE ended — but it also
        // happens on a network blip, so try to come back rather than going idle.
        if (this.shouldRetry()) this.scheduleRetry("Mất socket LIVE");
        else this.setStatus("disconnected");
      });

      await this.page.goto(`https://www.tiktok.com/@${username}/live`, {
        waitUntil: "domcontentloaded",
      });

      const gotSocket = await this.waitForWebcastSocket(SOCKET_WAIT_TIMEOUT_MS);
      if (!gotSocket) {
        const err = new Error(this.explainNoSocket(roomEnterStatus));
        // Hai loại thất bại hoàn toàn khác nhau, phải tách bạch:
        //
        //   needsLogin — bị đá về trang đăng nhập, hoặc TikTok trả 403. Chờ tới
        //   sáng cũng không tự khỏi; chỉ người dùng đăng nhập lại mới xong. Máy
        //   móc thử lại ở đây là vô ích và còn có hại: mỗi lần thử là một lần
        //   mở trang LIVE thật, lặp mãi thì TikTok càng nghi ngờ tài khoản.
        //
        //   notLive — vào được phòng nhưng chưa có socket, tức streamer chưa lên
        //   sóng. Đây là trường hợp DUY NHẤT đáng chờ tiếp.
        err.needsLogin = roomEnterStatus === 403 || Boolean(this.page?.url().includes("/login"));
        err.notLive = !err.needsLogin;
        throw err;
      }

      await this.applyWindowState();
      await this.trimBrowserLoad();
      this.watchForLoss();
      this.retryIndex = 0;
      // Đã vào được phòng — thôi dò.
      this.stopWatch();
      this.setStatus("connected");
      this.emit("session-start");
      this.batDocDanhSach();
      this.docChuPhongTuTrang(username).catch(() => {});
    } catch (err) {
      await this.teardownBrowser();
      const message = err?.message || String(err);

      // Chưa đăng nhập, hoặc phiên đã hết hạn: dừng hẳn và báo ngay.
      //
      // Phải chặn TRƯỚC cả thử-lại lẫn chờ. Nếu để rơi xuống dưới thì thang
      // thử-lại chạy hết 5 nấc rồi tự chuyển sang chế độ chờ, và từ đó app cứ
      // mỗi phút bật Chrome ẩn dò một lần mãi mãi — trong khi người dùng không
      // hề thấy màn đăng nhập nào. Người mới cài app chưa quét mã bao giờ sẽ
      // rơi đúng vào cái bẫy đó.
      if (err?.needsLogin) {
        this.stopWatch();
        this.clearRetry();
        this.retryIndex = 0;
        this.setStatus("error", message);
        throw err;
      }

      // Chưa lên sóng thì không phải lỗi, chỉ là chưa tới giờ: chuyển sang chờ
      // và dò lại đều đặn, thay vì báo đỏ rồi đứng im.
      if (err?.notLive && prefOn("auto_watch") && !this.stoppedByUser && this.username) {
        this.startWatch(this.username, "Chưa lên sóng");
        throw err;
      }
      if (this.shouldRetry()) {
        this.scheduleRetry(message);
      } else {
        this.setStatus("error", message);
      }
      throw err;
    }
  }

  // ---------- Keep-alive ----------
  // The whole point of hiding Chrome is that nobody babysits it, so anything
  // that takes the browser away mid-stream — a quit, a closed tab, a dropped
  // room socket — has to bring itself back without the user noticing.

  shouldRetry() {
    return !this.stoppedByUser && prefOn("auto_reconnect") && Boolean(this.username);
  }

  watchForLoss() {
    const lost = (reason) => {
      if (this.tearingDown || this.stoppedByUser || this.status !== "connected") return;
      this.scheduleRetry(reason);
    };
    // Quitting Chrome fires both listeners and the page's "close" gets there
    // first, so it waits a beat: if the whole browser was going away, the
    // disconnect handler will have claimed the report by then. Whichever runs
    // first wins, because scheduleRetry moves the status off "connected".
    const browser = this.browser;
    this.browser.on("disconnected", () => lost("Chrome đã đóng"));
    this.page.on("close", () => setTimeout(() => lost("Tab đọc TikTok đã bị đóng"), 300));
    // Tab TikTok sập (hết RAM, "Aw, Snap!"): không có "close", phải nghe riêng.
    this.page.on("crash", () => lost("Tab đọc TikTok bị sập"));
    this.lucTinCuoi = Date.now();
    clearInterval(this.canhIm);
    this.canhIm = setInterval(() => {
      if (this.status !== "connected") return;
      const im = Date.now() - (this.lucTinCuoi || 0);
      if (im > IM_LANG_TOI_DA_MS) lost(`Không nhận được tin TikTok ${Math.round(im / 1000)} giây`);
    }, CANH_IM_MOI_MS);
    this.canhIm.unref?.();
  }

  scheduleRetry(reason) {
    this.clearRetry();
    if (!this.shouldRetry()) {
      this.setStatus("error", reason);
      return;
    }
    const delay = this.currentDelay();
    if (delay === null) {
      // Hết thang thử lại. Nguyên nhân thường gặp nhất là buổi live đã kết thúc
      // — không phải lỗi để báo. Bật "tự kết nối khi lên sóng" thì chuyển sang
      // chờ thay vì bỏ hẳn, để buổi live sau tự vào lại.
      this.retryIndex = 0;
      if (prefOn("auto_watch")) {
        this.startWatch(this.username, "Buổi live đã kết thúc");
        return;
      }
      // Rớt GIỮA buổi live mà thang 5 nấc (~70 giây) đã cạn (14-11-2026, máy
      // 0979826775: 03:53Z mất socket, 03:57Z app tạm dừng hẳn — quà sau đó
      // không ai nghe, hủ quà đứng im). TikTok mở lại phòng / mạng chập chờn
      // thường lâu hơn 70 giây. "Tự kết nối khi lên sóng" đang TẮT là lựa chọn
      // của người dùng cho lúc CHƯA live, nên không ép bật nó — chỉ dò tiếp
      // mỗi phút trong NOI_LAI_SAU_ROT_MS kể từ lúc rớt, rồi mới dừng.
      if (this.lucRotGiuaBuoi && Date.now() - this.lucRotGiuaBuoi < BrowserConnectionManager.NOI_LAI_SAU_ROT_MS) {
        this.startWatch(this.username, "Mất kết nối giữa buổi live");
        return;
      }
      this.setStatus("disconnected", `${reason} — đã thử lại ${RETRY_DELAYS_MS.length} lần, tạm dừng.`);
      return;
    }
    this.retryTimer = setTimeout(async () => {
      this.retryTimer = null;
      this.retryIndex += 1;
      try {
        await this.connect(this.username);
      } catch {
        // connect() already scheduled the next attempt or gave up.
      }
    }, delay);
    this.setStatus("reconnecting", `${reason} — tự kết nối lại sau ${Math.round(delay / 1000)}s`);
  }

  // Bật chế độ chờ: dò lại đều đặn cho tới khi streamer lên sóng.
  //
  // Khác hẳn scheduleRetry(): retry có thang 5 nấc rồi bỏ cuộc, hợp cho việc
  // vừa rớt giữa buổi. Còn chờ lên sóng thì không có lý do gì để bỏ cuộc —
  // người dùng mở app từ chiều để tối live thì nó phải chờ được tới tối.
  startWatch(username, reason) {
    if (!username) return;
    // Đang mở GumballZ Studio: không dò (xem tamDungDo) — chỉ nhớ để dò lại khi đóng.
    if (this.doTamDung) {
      this.username = username;
      this.doTamDung.canDoLai = true;
      return;
    }
    this.clearRetry();
    this.clearWatch();
    this.username = username;
    this.stoppedByUser = false;
    if (!this.watchSince) {
      this.watchSince = Date.now();
      this.watchTries = 0;
    }

    const phut = Math.round(LIVE_WATCH_INTERVAL_MS / 1000 / 60) || 1;
    this.setStatus(
      "waiting",
      `${reason} — đang chờ @${username} lên sóng, tự dò lại mỗi ${phut} phút.`
    );

    this.watchTimer = setTimeout(async () => {
      this.watchTimer = null;
      this.watchTries += 1;
      try {
        await this.connect(username);
      } catch {
        // connect() tự quyết định chờ tiếp hay báo lỗi.
      }
    }, LIVE_WATCH_INTERVAL_MS);
  }

  clearWatch() {
    if (this.watchTimer) clearTimeout(this.watchTimer);
    this.watchTimer = null;
  }

  // GumballZ Studio (17-10-2026): mở cửa sổ Studio thì tạm dừng chế độ CHỜ LÊN SÓNG — người
  // dùng hoặc không live, hoặc đã live rồi; dò mỗi vài phút chỉ bật Chrome ẩn vô ích và
  // giành CPU lúc Studio xuất video. Phiên đang kết nối / đang nối lại thì KHÔNG đụng tới.
  tamDungDo(lyDo) {
    if (this.doTamDung) return;
    const dangCho = this.status === "waiting" && Boolean(this.watchTimer);
    this.doTamDung = { canDoLai: dangCho };
    if (dangCho) {
      this.clearWatch();
      this.setStatus("waiting", `${lyDo} — tạm dừng dò @${this.username} lên sóng, đóng Studio sẽ dò lại.`);
    }
  }

  tiepTucDo(lyDo) {
    const tam = this.doTamDung;
    this.doTamDung = null;
    if (!tam) return;
    const on = prefOn("auto_watch");
    if (on && this.username && !this.stoppedByUser && (tam.canDoLai || this.status === "idle" || this.status === "waiting")) {
      this.startWatch(this.username, lyDo);
    }
  }

  // Người dùng dừng tay, hoặc đã vào được phòng: thôi chờ.
  stopWatch() {
    this.clearWatch();
    this.watchSince = 0;
    this.watchTries = 0;
  }

  clearRetry() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  explainNoSocket(roomEnterStatus) {
    if (roomEnterStatus === 403) {
      return 'TikTok từ chối vào phòng LIVE (403). Bấm "Đăng nhập TikTok" để đăng nhập lại cho Chrome của app.';
    }
    if (this.page?.url().includes("/login")) {
      return 'Phiên đăng nhập TikTok đã hết hạn. Bấm "Đăng nhập TikTok" để đăng nhập lại.';
    }
    return "Không phát hiện WebSocket LIVE. Kiểm tra username, hoặc streamer hiện không live.";
  }

  // Trần số msgId nhớ lại. Một phòng đông chạy vài chục tin mỗi giây, nên 5000
  // là khoảng vài phút — thừa sức bắt mọi bản trùng, mà vẫn không phình bộ nhớ.
  static get TRAN_NHO_MSG_ID() {
    return 5000;
  }

  // Sổ chuỗi quà nhớ bao lâu. Tin chót tới vài giây sau tin mở, nên một phút là
  // dư — và sổ không phình dù phòng đông cả buổi.
  static get SONG_SO_CHUOI_MS() {
    return 60 * 1000;
  }

  // Combo im lâu chừng này sau tin giữa chuỗi cuối cùng mà tin chót vẫn chưa
  // tới thì tự khép chuỗi. Tin chót thật tới 1–3 giây sau cú bấm cuối.
  // Rớt giữa buổi live: hết thang thử lại thì vẫn dò mỗi phút chừng này lâu
  // (kể từ lúc rớt) trước khi dừng hẳn — kể cả khi "tự kết nối khi lên sóng" tắt.
  static get NOI_LAI_SAU_ROT_MS() {
    return 30 * 60 * 1000;
  }

  static get CHO_TIN_CHOT_MS() {
    return 8 * 1000;
  }

  // Tin chót của chuỗi đã tự khép tới muộn nhất chừng này sau lúc khép; quá
  // thì coi là lần tặng mới.
  static get TIN_CHOT_MUON_MS() {
    return 15 * 1000;
  }

  // Lưới đỡ cho quà combo MẤT tin chót (03-10-2026). Nhật ký, hủ quà, bảng quà
  // chỉ đếm quà combo ở tin chót (repeatEnd); tin giữa chuỗi chỉ cho bộ máy
  // hiệu ứng chạy sớm. Tin chót mà không về (rớt khung tin, hay một món TikTok
  // gắn cờ combo nhưng chỉ gửi đúng một tin không có repeatEnd) thì hiệu ứng
  // vẫn chạy mà món quà biến mất khỏi mọi bảng — chủ báo "quà 100 xu trở lên
  // có lúc không rơi vào hủ". Chuỗi im CHO_TIN_CHOT_MS thì phát sự kiện quà
  // với số lớn nhất đã thấy; tin chót tới muộn sau đó chỉ đếm phần còn thiếu.
  //
  // LOẠT ×1 (12-11-2026, máy 0979826775: "tặng nhiều Đôi giày pha lê mà không
  // rớt vô hủ"): món đắt tặng nhiều cái một lúc tới thành NHIỀU tin cùng
  // groupId, cách nhau 1–2ms, tin nào cũng repeatCount 1 (msgId khác nhau nên
  // không phải tin trùng), và không có tin chót. Lấy số lớn nhất thì 5 chiếc
  // giày thành 1. Chuỗi mà mọi tin đều ×1 thì CỘNG DỒN; có một tin > 1 là combo
  // thường, quay về lấy số lớn nhất. Soát trên nhật ký thật của khách: 1.475
  // combo có tin chót, luật này không lần nào vượt số thật.
  // Trả số đã tính cho chuỗi (để bộ máy hiệu ứng nhận đúng số).
  choTinChot(khoa, suKien) {
    const cu = this.comboCho.get(khoa);
    if (cu) clearTimeout(cu.hen);
    const rc = Math.max(1, Number(suKien.meta.repeatCount) || 1);
    const loatMot = cu ? cu.loatMot && rc === 1 : rc === 1;
    const dem = cu && loatMot ? cu.suKien.meta.repeatCount + 1 : Math.max(cu?.suKien.meta.repeatCount || 0, rc);
    // Chuỗi đã tự khép mà cùng khoá lại có tin giữa chuỗi (10-11-2026, chủ báo
    // máy 0979826775 "thả nhiều quà mà hủ chỉ hiện 1"): khoá chuỗi KHÔNG có
    // groupId là chung cho mọi lần người đó tặng món đó. Số đếm lại từ đầu
    // (≤ số đã khép) = lần tặng MỚI → quên số cũ, nếu không tin chót của lần
    // mới bị trừ ra âm và cả lượt biến mất. Số lớn hơn = chuỗi cũ bấm tiếp.
    const khepCu = cu ? null : this.comboDaKhep.get(khoa);
    if (khepCu && dem <= khepCu.dem) this.comboDaKhep.delete(khoa);
    const daDem = cu ? cu.daDem : khepCu && dem > khepCu.dem ? khepCu.dem : 0;
    const ban = { ...suKien, meta: { ...suKien.meta, repeatCount: dem } };
    const hen = setTimeout(() => {
      this.comboCho.delete(khoa);
      this.comboDaKhep.set(khoa, { dem, luc: Date.now() });
      // Chuỗi cũ bấm tiếp sau khi đã khép một lần: chỉ phát phần chưa đếm.
      // Ghi vào sổ quà: trước đây đường tự khép không để lại dòng nào, nên đọc
      // nhật ký khách không biết món đó có được đếm hay không.
      ghiSoQua({ qua: ban.meta.giftId, ten: ban.value, nguoi: ban.user, nhom: khoa, dem, xuLy: "tu-khep", soMoi: Math.max(0, dem - daDem) });
      if (dem - daDem > 0) this.emit("event", { ...ban, meta: { ...ban.meta, repeatCount: dem - daDem } });
    }, BrowserConnectionManager.CHO_TIN_CHOT_MS);
    hen.unref?.();
    this.comboCho.set(khoa, { hen, suKien: ban, daDem, loatMot });
    return dem;
  }

  // Kho quà tự đầy lúc đang live (04-10-2026, theo yêu cầu chủ). Kho chỉ được
  // nạp từ danh sách quà của trang LIVE (/webcast/gift/list), mà danh sách đó
  // thiếu những món sự kiện, quà riêng vùng, quà mới ra — món nào không có
  // trong kho thì hủ quà, thanh báo, nhật ký chỉ vẽ được cái hộp quà 🎁 vàng.
  // Khung tin quà mang sẵn tên, giá và ảnh của chính món đó: món nào lần đầu
  // gặp trong phiên thì ghi vào kho (chỉ lấp chỗ trống — xem themNeuThieu) TRƯỚC
  // khi phát sự kiện, nên ngay món đầu tiên đã có ảnh.
  khoQuaTuKhungTin(data, giftId) {
    if (!giftId || this.quaDaKiem.has(giftId)) return;
    const g = data.gift || data.giftDetails || null;
    const anh = pickImage(g);
    const ten = this.giftNamesById.get(giftId) || g?.name || g?.giftName || "";
    const gia = Number(g?.diamondCount ?? g?.diamond_count);
    // Khung tin không mang món quà: để lần sau thử lại với khung khác.
    if (!anh || !ten) return;
    this.quaDaKiem.add(giftId);
    try {
      const doi = gifts.themNeuThieu({
        id: giftId,
        name: String(ten),
        diamond_count: Number.isFinite(gia) && gia > 0 ? gia : null,
        image_url: anh,
      });
      if (doi) this.emit("gifts-updated", { count: gifts.count() });
    } catch {
      // Kho hỏng không được chặn sự kiện quà.
    }
  }

  // Tin chót của chuỗi: bỏ hẹn tự khép. Trả số quà còn phải đếm — chuỗi đã tự
  // khép rồi thì chỉ phần vượt quá con số đã phát.
  nhanTinChot(khoa, dem) {
    const cho = this.comboCho.get(khoa);
    if (cho) {
      clearTimeout(cho.hen);
      this.comboCho.delete(khoa);
      // Loạt ×1 đã cộng dồn mà tin chót lại báo số nhỏ hơn: tin theo số đã cộng.
      if (cho.loatMot) dem = Math.max(dem, cho.suKien.meta.repeatCount);
    }
    const bayGio = Date.now();
    for (const [k, v] of this.comboDaKhep) {
      if (bayGio - v.luc > BrowserConnectionManager.SONG_SO_CHUOI_MS) this.comboDaKhep.delete(k);
    }
    const khep = this.comboDaKhep.get(khoa);
    if (!khep) return dem;
    this.comboDaKhep.delete(khoa);
    // Tin chót thật tới vài giây sau khi tự khép. Số nhỏ hơn số đã khép, hay tới
    // quá muộn, là một lần tặng MỚI — đếm đủ, đừng trừ (trước 10-11 thành âm → mất).
    if (dem < khep.dem || (!cho && bayGio - khep.luc > BrowserConnectionManager.TIN_CHOT_MUON_MS)) return dem;
    return dem - khep.dem;
  }

  // Bỏ những tin ĐÃ CHẠY RỒI, giữ lại tin mới.
  //
  // Vì sao cần (24-09-2026, sau buổi live mà một món quà ×1 nổ thành ×2): app
  // nghe khung WebSocket qua CDP, và trang LIVE của TikTok KHÔNG phải lúc nào
  // cũng chỉ có một socket. Lúc nó nối lại mà socket cũ chưa đóng hẳn, hai
  // socket cùng nằm trong webcastSockets và cùng chở một mớ tin — mọi thứ đi
  // qua hai lần. Socket mới còn hay gửi kèm một nhúm tin CŨ (isHistory) để
  // trang đuổi kịp, và với app này thì phát lại một món quà đã qua cũng tai hại
  // đúng bằng đếm nó hai lần.
  //
  // Lọc theo msgId là cách chữa không phụ thuộc nguyên nhân: cùng một msgId thì
  // theo định nghĩa là cùng một tin, dù nó tới bằng đường nào.
  locTinMoi(danhSach) {
    const giu = [];
    for (const tin of danhSach || []) {
      // Tin lịch sử là tin phát lại của chuyện đã xong. Đừng chạy lại.
      if (tin?.isHistory) continue;

      const id = tin?.msgId == null ? "" : String(tin.msgId);
      // Không có msgId thì không có cách nào biết trùng hay không — cho qua,
      // thà chạy thừa còn hơn nuốt mất một món quà thật.
      if (!id || id === "0") {
        giu.push(tin);
        continue;
      }
      if (this.msgIdDaXem.has(id)) {
        this.soTinTrung += 1;
        continue;
      }
      this.msgIdDaXem.add(id);
      this.msgIdTheoThuTu.push(id);
      if (this.msgIdTheoThuTu.length > BrowserConnectionManager.TRAN_NHO_MSG_ID) {
        this.msgIdDaXem.delete(this.msgIdTheoThuTu.shift());
      }
      giu.push(tin);
    }
    return giu;
  }

  // Một người vào phòng có thể tới qua CẢ MemberMessage lẫn BarrageMessage
  // (12-10-2026). Phát một lần trong 20 giây — trừ khi lần sau mang cấp cao hơn
  // (dải tim đội có cấp chuẩn hơn huy hiệu), lúc đó phát lại cho đúng luật.
  // Sổ cấp tim đội (24-10-2026). Live thật 24-10: bạn của chủ lên cấp tim đội
  // hai lần mà trang LIVE (bản web người xem — thứ app đọc) KHÔNG nhận tin
  // "lên cấp" nào: không có dải loại 10, cũng không có MemberMessage lạ — TikTok
  // chỉ báo cho chính người đó / app chủ phòng. Nhưng MỌI tin có người gửi (vào
  // phòng, bình luận, quà, tim, theo dõi…) đều mang huy hiệu tim đội kèm số cấp.
  // Nên nhớ cấp cao nhất đã thấy của từng người; thấy cấp TĂNG là người đó vừa
  // lên cấp. Cấp đọc ra thấp hơn (tin thiếu huy hiệu, vd tim) thì bỏ qua, không
  // bao giờ hạ sổ. 0 → 1 (đã thấy họ CHƯA có tim đội, nay có) = gia nhập.
  // Lần đầu thấy một người thì chỉ ghi sổ, không phát gì.
  // Dữ liệu người chơi cho bộ lọc "Người chơi" của luật (10-11-2026, xem
  // server/nguoi-choi.js): @ID, cấp tim đội, cờ Super Fan. Đọc huy hiệu ngay
  // trong tin (rẻ — vài vòng lặp trên badgeList), lấy thêm sổ cấp tim đội và sổ
  // Super Fan làm dự phòng khi tin này thiếu huy hiệu (vd tin tim, follow).
  metaNguoiChoi(user) {
    if (!user) return {};
    const nx = docNguoiXem(user);
    const ma = user?.id ? String(user.id) : user?.idStr ? String(user.idStr) : "";
    const soCap = ma && this.soCapTimDoi ? this.soCapTimDoi.get(ma) || 0 : 0;
    if (nx.superFan && ma) this.ghiSuperFan(ma);
    return {
      uniqueId: nx.id || null,
      capTimDoi: Math.max(Number(nx.capTimDoi) || 0, soCap),
      superFan: Boolean(nx.superFan) || Boolean(ma && this.soSuperFan?.has(ma)),
    };
  }

  ghiSuperFan(ma) {
    if (!ma) return;
    if (!this.soSuperFan) this.soSuperFan = new Set();
    if (this.soSuperFan.has(ma)) return;
    this.soSuperFan.add(ma);
    if (this.soSuperFan.size > 20000) this.soSuperFan.delete(this.soSuperFan.values().next().value);
  }

  theoDoiCapTimDoi(user, capChac = 0) {
    const id = user?.id ? String(user.id) : user?.idStr ? String(user.idStr) : "";
    if (!id) return;
    const cap = Math.max(docCap(user).capTimDoi || 0, capChac || 0);
    if (!this.soCapTimDoi) this.soCapTimDoi = new Map();
    const cu = this.soCapTimDoi.get(id);
    if (cu === undefined || cap > cu) {
      this.soCapTimDoi.delete(id); // đưa xuống cuối (mới dùng) để cắt sổ theo thứ tự cũ nhất
      this.soCapTimDoi.set(id, cap);
      if (this.soCapTimDoi.size > 20000) this.soCapTimDoi.delete(this.soCapTimDoi.keys().next().value);
    }
    if (cu === undefined || cap <= cu) return;
    // 0 → N > 1 cùng lúc: thường là tin trước thiếu huy hiệu chứ không phải nhảy
    // nhiều cấp — chỉ nhận 0 → 1 (gia nhập); còn lại phải có cấp cũ > 0.
    if (cu === 0 && cap !== 1) return;
    const nx = docNguoiXem(user);
    nx.capTimDoi = cap;
    nx.timDoi = { ...nx.timDoi, cap };
    this.emit("len-cap-tim-doi", { nx, capMoi: cap, capCu: cu });
  }

  // Nhận vào phòng dự phòng (28-11-2026). TikTok không phải lúc nào cũng báo người vào phòng cho trang web đọc tin:
  // đêm 28-11 @yennhi_vn1 (tim đội 21, đứng đầu xu) rời phòng 4 phút rồi vào lại mà KHÔNG có tin vào phòng nào ở bất
  // kỳ kênh nào (đã nghe lén websocket trang + worker + service worker + HTTP). Sổ này nhớ người xem thấy gần nhất —
  // đủ cấp và danh hiệu — vì danh sách người xem online ("online") KHÔNG kèm huy hiệu; server/vao-phong.js cần cấp
  // tim đội của họ để khớp luật. Trả bản đọc (đã gộp cấp biết từ trước) hay null.
  nhoNguoiXem(user) {
    return this.docNhoNguoiXem(user)?.nx || null;
  }

  // Người xem đã biết, mới nhất trước (dò tên đọc được trên màn hình LIVE Studio — VaoPhong.docStudio — cuối server/vao-phong.js).
  *dsNguoiXemGanDay(toiDa = 3000) {
    const ds = [...(this.soNguoiXem?.values() || [])];
    for (let i = ds.length - 1, n = 0; i >= 0 && n < toiDa; i--, n++) yield ds[i].nx;
  }

  // Như nhoNguoiXem, kèm `moi` = lần này có đọc lại tin (không phải trả bản nhớ).
  docNhoNguoiXem(user) {
    const id = maNguoi(user);
    if (!id) return null;
    const bayGio = Date.now();
    if (!this.soNguoiXem) this.soNguoiXem = new Map();
    const cu = this.soNguoiXem.get(id);
    // Like dồn dập (thường KHÔNG kèm huy hiệu): mỗi người đọc lại tối đa 5 giây một lần. Tin có huy hiệu (bình luận,
    // quà) thì luôn đọc — đừng để một lần thả tim ngay trước che mất cấp tim đội trong bình luận.
    const coHuyHieu = Array.isArray(user?.badgeList) && user.badgeList.length > 0;
    if (cu && !coHuyHieu && bayGio - cu.luc < 5000) return { nx: cu.nx, moi: false };
    const nx = docNguoiXem(user);
    // Tin sau thiếu huy hiệu (thả tim thường không kèm) thì giữ cấp đã biết.
    nx.capTimDoi = Math.max(nx.capTimDoi || 0, cu?.nx.capTimDoi || 0, this.soCapTimDoi?.get(id) || 0);
    nx.capTang = Math.max(nx.capTang || 0, cu?.nx.capTang || 0);
    if (!nx.hoVe && cu?.nx.hoVe) nx.hoVe = cu.nx.hoVe;
    if (!nx.superFan && cu?.nx.superFan) nx.superFan = cu.nx.superFan;
    this.soNguoiXem.delete(id);
    this.soNguoiXem.set(id, { luc: bayGio, nx });
    if (this.soNguoiXem.size > 5000) this.soNguoiXem.delete(this.soNguoiXem.keys().next().value);
    return { nx, moi: true };
  }

  // ---------- Danh sách người xem đầy đủ (30-11-2026) — xem DOC_DANH_SACH_MS ----------
  batDocDanhSach() {
    this.dungDocDanhSach();
    this.danhSach = { trangThai: "dang-thu", phong: null, chuPhong: null, loiLienTiep: 0 };
    const vong = async () => {
      if (!this.danhSach || this.status !== "connected") return;
      let cho = DOC_DANH_SACH_MS;
      try {
        cho = await this.docDanhSachMotLan();
      } catch (err) {
        this.danhSach.loiLienTiep++;
        if (this.danhSach.loiLienTiep === 3) console.error("[danh-sach]", err?.message || err);
      }
      if (!this.danhSach) return;
      this.henDanhSach = setTimeout(vong, cho);
      this.henDanhSach.unref?.();
    };
    this.henDanhSach = setTimeout(vong, 1_000);
    this.henDanhSach.unref?.();
  }

  dungDocDanhSach() {
    clearTimeout(this.henDanhSach);
    this.henDanhSach = null;
    this.danhSach = null;
  }

  // Một lần đọc. Trả số mili giây chờ tới lần sau.
  async docDanhSachMotLan() {
    const st = this.danhSach;
    if (!this.page || !st || !this.username || !this.listenerCount("danh-sach")) return DOC_DANH_SACH_MS;
    if (!st.phong || !st.chuPhong) {
      const tho = await this.page.evaluate(async (u) => {
        const r = await fetch(`/api-live/user/room/?aid=1988&uniqueId=${encodeURIComponent(u)}&sourceType=54`, { credentials: "include" });
        return r.text();
      }, String(this.username).replace(/^@/, ""));
      const d = JSON.parse(tho);
      st.phong = String(d?.data?.user?.roomId || "") || null;
      st.chuPhong = String(d?.data?.user?.id || "") || null;
      if (!st.phong || !st.chuPhong) return DOC_DANH_SACH_CHUA_DANG_NHAP_MS;
    }
    const tho = await this.page.evaluate(async ({ phong, chu }) => {
      const r = await fetch(`https://webcast.tiktok.com/webcast/ranklist/online_audience/?aid=1988&room_id=${phong}&anchor_id=${chu}&source=0`, { credentials: "include" });
      return r.text();
    }, { phong: st.phong, chu: st.chuPhong });
    const j = JSON.parse(tho);
    st.loiLienTiep = 0;
    if (Number(j?.status_code) !== 0 || !Array.isArray(j?.data?.ranks)) {
      // 20003 = chưa đăng nhập. Mã khác (phòng đã đổi…): đọc lại roomId lần sau.
      st.trangThai = Number(j?.status_code) === 20003 ? "chua-dang-nhap" : "loi";
      if (st.trangThai !== "chua-dang-nhap") st.phong = null;
      this.emit("danh-sach-trang-thai", st.trangThai);
      return DOC_DANH_SACH_CHUA_DANG_NHAP_MS;
    }
    if (st.trangThai !== "dang-dung") {
      st.trangThai = "dang-dung";
      this.emit("danh-sach-trang-thai", st.trangThai);
    }
    const ds = [];
    for (const r of j.data.ranks) {
      const user = sangCamel(r?.user);
      const id = maNguoi(user);
      if (!id) continue;
      // Gộp cấp đã biết từ tin (danh sách hay thiếu huy hiệu cấp TikTok).
      const nx = docNguoiXem(user);
      this.nhoNguoiXem(user); // để dò tên đọc trên màn hình LIVE Studio
      const biet = this.soNguoiXem?.get(id)?.nx;
      nx.capTimDoi = Math.max(nx.capTimDoi || 0, biet?.capTimDoi || 0, this.soCapTimDoi?.get(id) || 0);
      nx.capTang = Math.max(nx.capTang || 0, biet?.capTang || 0);
      if (!nx.hoVe && biet?.hoVe) nx.hoVe = biet.hoVe;
      if (!nx.superFan && biet?.superFan) nx.superFan = biet.superFan;
      ds.push({ nx, diem: Number(r?.score) || 0 });
    }
    this.emit("danh-sach", { ds, soNguoi: Number(j.data.total) || 0, anDanh: Number(j.data.anonymous) || 0, phong: st.phong });
    return DOC_DANH_SACH_MS;
  }

  // Một lần tương tác (bình luận / thả tim / quà / follow / share): báo "hoat-dong" để vao-phong.js chào người app
  // chưa thấy vào phòng ở lần tương tác đầu tiên. Phải rẻ và không bao giờ ném lỗi ra bộ xử lý tin.
  ghiHoatDong(user, loai, data) {
    if (!this.listenerCount("hoat-dong")) return;
    try {
      // Chỉ báo khi vừa đọc lại tin (tối đa 5 giây/người cho like) — phòng đông không dội cả nghìn lần mỗi giây.
      const r = this.docNhoNguoiXem(user);
      if (r?.moi) this.emit("hoat-dong", { nx: { ...r.nx }, loai, phong: phongCua(data) });
    } catch (err) {
      console.error("[hoat-dong]", err);
    }
  }

  phatVaoPhong(nx) {
    const khoa = nx.userId || nx.id || nx.ten;
    const bayGio = Date.now();
    if (!this.daVaoGanDay) this.daVaoGanDay = new Map();
    const cu = this.daVaoGanDay.get(khoa);
    // …hay lần sau mới mang danh hiệu hộ vệ / super fan (17-10-2026).
    const danhHieu = (nx.hoVe ? 1 : 0) + (nx.superFan ? 2 : 0);
    if (cu && bayGio - cu.luc < 20_000 && nx.capTimDoi <= cu.capTimDoi && nx.capTang <= cu.capTang && (danhHieu & ~cu.danhHieu) === 0) return;
    this.daVaoGanDay.set(khoa, { luc: bayGio, capTimDoi: nx.capTimDoi, capTang: nx.capTang, danhHieu: danhHieu | (cu?.danhHieu || 0) });
    if (this.daVaoGanDay.size > 2000) this.daVaoGanDay.delete(this.daVaoGanDay.keys().next().value);
    this.emit("member", nx);
  }

  // Khung tin đọc từ GÓI MẠNG của TikTok LIVE Studio (01-12-2026, VaoPhong.docGoiStudio cuối server/vao-phong.js).
  // Studio của chủ phòng nhận những tin TikTok không gửi cho trang web (dải vào phòng tim đội — Barrage loại 11).
  // Chỉ nhận khi app đang nối và tin CÙNG PHÒNG với phòng app đang đọc (Studio có thể đang phát phòng khác @ID app
  // nối); rồi đi đúng đường của khung web: lọc trùng theo msgId (cùng tin tới qua cả hai đường chỉ chạy một lần).
  // kieu: "ws" (khung websocket WebcastPushFrame) | "http" (thân /webcast/im/fetch/ = ProtoMessageFetchResult trần).
  async nhanKhungStudio(b64, kieu = "ws") {
    if (!this.liveConnection || !["connected", "reconnecting"].includes(this.status)) return;
    try {
      const buf = Buffer.from(b64, "base64");
      const ketQua = kieu === "http" ? deserializeMessage("ProtoMessageFetchResult", buf) : (await deserializeWebSocketMessage(buf))?.protoMessageFetchResult;
      const ds = ketQua?.messages || [];
      if (!ds.length) return;
      const phong = await this.phongDangDoc();
      if (!phong) return;
      // Danh sách trắng (soát 01-12): Studio nhận bản "chủ phòng" của chia sẻ / follow / lên cấp tim đội với msgId
      // KHÁC bản web (đo studio-1: share hongdiem619 web …1716 / Studio …5585) → lọc msgId không chặn được, sự kiện
      // chạy đôi. Chỉ nhận các loại đã đo trùng msgId 100% với web (Member, Gift, Chat, Like) + dải vào phòng TikTok
      // chỉ gửi Studio (Barrage loại 11 theo tim đội, 15 ẩn danh).
      const cungPhong = ds.filter((m) => {
        const r = String(m?.decodedData?.data?.common?.roomId || "");
        return (!r || r === phong) && BrowserConnectionManager.laTinStudioNhan(m);
      });
      if (cungPhong.length < ds.length) this.studioKhacPhong = (this.studioKhacPhong || 0) + (ds.length - cungPhong.length);
      if (!cungPhong.some((m) => String(m?.decodedData?.data?.common?.roomId || "") === phong)) return;
      this.lucTinStudio = Date.now();
      const moi = this.locTinMoi(cungPhong);
      if (moi.length) await this.liveConnection.processProtoMessageFetchResult({ ...ketQua, messages: moi });
    } catch {
      // khung không giải được — bỏ qua
    }
  }

  static laTinStudioNhan(m) {
    const loai = m?.method;
    if (loai === "WebcastMemberMessage" || loai === "WebcastGiftMessage" || loai === "WebcastChatMessage" || loai === "WebcastLikeMessage") return true;
    return loai === "WebcastBarrageMessage" && [11, 15].includes(Number(m?.decodedData?.data?.msgType));
  }

  // Khung websocket có phải khung tin IM không (cho socket Studio mở trước lúc gắn vào — không biết URL).
  static async laKhungTin(b64) {
    try {
      return Boolean((await deserializeWebSocketMessage(Buffer.from(b64, "base64")))?.protoMessageFetchResult);
    } catch {
      return false;
    }
  }

  // roomId phòng app đang đọc: từ tin của trang web; chưa có thì hỏi trang (api-live/user/room), nhớ 60 giây.
  async phongDangDoc() {
    if (this.phongWeb) return this.phongWeb;
    if (this.danhSach?.phong) return this.danhSach.phong;
    const bayGio = Date.now();
    if (this.phongTraCuu && this.phongTraCuu.user === this.username && bayGio - this.phongTraCuu.luc < 60_000) return this.phongTraCuu.phong;
    if (this.dangTraPhong) return this.dangTraPhong;
    const nguoi = this.username;
    this.dangTraPhong = (async () => {
      let phong = null;
      try {
        if (this.page && this.username) {
          const tho = await this.page.evaluate(async (u) => {
            const r = await fetch(`/api-live/user/room/?aid=1988&uniqueId=${encodeURIComponent(u)}&sourceType=54`, { credentials: "include" });
            return r.text();
          }, String(this.username).replace(/^@/, ""));
          phong = String(JSON.parse(tho)?.data?.user?.roomId || "") || null;
        }
      } catch {}
      // connect() sang @ID khác giữa chừng: đừng ghi phòng của @ID cũ dưới tên @ID mới.
      if (this.username !== nguoi) return null;
      this.phongTraCuu = { user: nguoi, phong, luc: Date.now() };
      return phong;
    })();
    try {
      return await this.dangTraPhong;
    } finally {
      this.dangTraPhong = null;
    }
  }

  async handleFrame(response) {
    const isBinary = response.opcode === 2;
    const buf = isBinary
      ? Buffer.from(response.payloadData, "base64")
      : Buffer.from(response.payloadData, "utf8");
    try {
      const decoded = await deserializeWebSocketMessage(buf);
      const ketQua = decoded?.protoMessageFetchResult;
      if (ketQua) {
        // Nhớ phòng đang đọc (để lọc khung từ LIVE Studio — nhanKhungStudio).
        // Luôn lấy phòng MỚI NHẤT: nối lại cùng @ID sang buổi live mới thì roomId đổi.
        const r = (ketQua.messages || []).map((m) => String(m?.decodedData?.data?.common?.roomId || "")).find(Boolean);
        if (r) this.phongWeb = r;
        const moi = this.locTinMoi(ketQua.messages);
        // Cả khung chỉ toàn tin trùng thì bỏ hẳn: đưa một danh sách rỗng xuống
        // bộ giải mã cũng vô hại, nhưng bỏ sớm thì đỡ cả một vòng xử lý.
        if (moi.length) {
          await this.liveConnection.processProtoMessageFetchResult({ ...ketQua, messages: moi });
        }
      }
    } catch {
      // Frame didn't decode (heartbeat/ack/unknown type) — safe to ignore.
    }
  }

  // Chủ phòng LIVE (24-10-2026): ảnh đại diện cho băng rôn Lên cấp tim đội.
  // Tải thẳng trang TikTok từ Node bị chặn (trả trang rỗng), nên đọc từ chính
  // trang LIVE app đã mở — dữ liệu dựng trang có liveRoomUserInfo.user. Dự phòng:
  // người NHẬN quà trong tin quà (toUser) trùng @ID đang kết nối (xem GIFT).
  ganChuPhong(user, nguon) {
    const id = String(user?.displayId || user?.uniqueId || "").replace(/^@/, "");
    // Tin quà: { avatarThumb: { urlList } }. Trang LIVE (SIGI_STATE): chuỗi URL.
    const chuoiAnh = (v) => (typeof v === "string" ? v : null);
    const avatar = user?.avatarThumb?.urlList?.[0] || user?.avatarMedium?.urlList?.[0] || chuoiAnh(user?.avatarMedium) || chuoiAnh(user?.avatarThumb) || chuoiAnh(user?.avatarLarger) || null;
    if (!id || typeof avatar !== "string" || !/^https?:\/\//.test(avatar)) return;
    if (this.username && id.toLowerCase() !== String(this.username).replace(/^@/, "").toLowerCase()) return;
    if (this.chuPhong?.id === id && this.chuPhong?.avatar === avatar) return;
    this.chuPhong = { id, ten: user?.nickname || id, avatar, nguon };
    this.emit("chu-phong", this.chuPhong);
  }

  async docChuPhongTuTrang(username) {
    if (!this.page) return;
    // Đọc CẢ HAI khối (26-10-2026): trang LIVE có cả hai, mà liveRoomUserInfo
    // nằm ở SIGI_STATE. Bản cũ trả ngay khối đầu (UNIVERSAL, không có nó) nên
    // chưa từng lấy được ảnh chủ phòng — băng rôn rơi về ảnh mẫu avt-mau.png.
    const ds = await this.page.evaluate(() =>
      ["SIGI_STATE", "__UNIVERSAL_DATA_FOR_REHYDRATION__"].map((id) => document.getElementById(id)?.textContent || "")
    );
    const tim = (o, sau = 0) => {
      if (!o || typeof o !== "object" || sau > 8) return null;
      if (o.liveRoomUserInfo?.user) return o.liveRoomUserInfo.user;
      for (const k of Object.keys(o)) {
        const r = tim(o[k], sau + 1);
        if (r) return r;
      }
      return null;
    };
    let user = null;
    for (const tho of ds) {
      if (user || !tho.includes("liveRoomUserInfo")) continue;
      try {
        user = tim(JSON.parse(tho));
      } catch {}
    }
    if (user) this.ganChuPhong({ ...user, uniqueId: user.uniqueId || username }, "trang-live");
  }

  waitForWebcastSocket(timeoutMs) {
    return new Promise((resolve) => {
      const start = Date.now();
      const check = () => {
        if (this.webcastSockets.size > 0) return resolve(true);
        if (Date.now() - start > timeoutMs) return resolve(false);
        setTimeout(check, 300);
      };
      check();
    });
  }

  // Đếm một tin quà mà app KHÔNG coi là quà nối chuỗi: trả về số quà MỚI mà
  // tin này mang tới (0 = đã đếm rồi, bỏ qua).
  //
  // Lưới thứ hai, sau noiChuoi(). repeatCount là số cộng dồn của cả chuỗi và
  // groupId là mã của chuỗi đó, nên dù TikTok gắn loại gì cho món quà, cùng một
  // chuỗi thì không bao giờ được đếm quá con số lớn nhất nó từng báo. Cứu đúng
  // cảnh: một món mang loại lạ vẫn gửi cặp tin mở + tin chót (cách nhau vài
  // giây, cùng repeatCount 1) — không có sổ này thì nó thành hai món.
  //
  // Chỉ làm khi CÓ groupId. Không có mã chuỗi thì không có cách nào phân biệt
  // "tin chót của món vừa đếm" với "món mới tặng tiếp", mà nuốt mất một món
  // quà thật tệ hơn đếm dư một lần.
  demQuaRoi(data, giftId) {
    const dem = Math.max(1, Number(data.repeatCount) || 1);
    const chuoi = data.groupId == null ? "" : String(data.groupId);
    if (!chuoi || chuoi === "0") return dem;

    const bayGio = Date.now();
    for (const [k, v] of this.soChuoi) {
      if (bayGio - v.luc > BrowserConnectionManager.SONG_SO_CHUOI_MS) this.soChuoi.delete(k);
    }
    const khoa = `${data.user?.id || userLabel(data.user)}|${giftId}|${chuoi}`;
    const cu = this.soChuoi.get(khoa);
    let moi;
    if (!cu) moi = dem;
    else if (dem > cu.dem) moi = dem - cu.dem;
    else if (data.repeatEnd) moi = 0; // tin chót của chuỗi đã đếm đủ
    else moi = dem; // TikTok đếm lại từ đầu: một lần tặng mới trong cùng mã
    this.soChuoi.set(khoa, { dem: moi > 0 ? dem : cu.dem, luc: bayGio });
    return moi;
  }

  attachEventHandlers(connection) {
    connection.on(WebcastEvent.GIFT, (data) => {
      const giftId = String(data.giftId ?? "");
      // Quà nối chuỗi: bỏ mọi tin giữa chuỗi, chỉ đếm tin chót (repeatEnd) mang
      // tổng cuối — xem noiChuoi() trong gift-catalog.js.
      //
      // Trước 1.8.5 dòng này đọc `data.giftDetails.giftType` theo README của
      // thư viện, nhưng tiktok-live-connector 2.x để món quà ở `data.gift`;
      // `giftDetails` không bao giờ có. Bộ lọc vì thế chưa từng chạy: tặng 1
      // bông hồng ra 2 sự kiện (tin giữa + tin chót, đều repeatCount 1), combo
      // ×5 ra 6 sự kiện 1+2+3+4+5+5 = 20 cái. Chốt bằng tools/thu-dem-qua.js.
      const noi =
        noiChuoi(data.gift) ??
        noiChuoi(data.giftDetails) ??
        this.giftNoiChuoiById.get(giftId) ??
        null;
      // Chỉ quà nối chuỗi mới có tin chót, nên gặp repeatEnd là biết chắc loại
      // của món này cho cả phần còn lại của buổi live.
      if (data.repeatEnd && giftId) this.giftNoiChuoiById.set(giftId, true);
      const dongSo = {
        qua: giftId,
        ten: data.gift?.name || undefined,
        xu: Number(data.gift?.diamondCount) || undefined,
        nguoi: data.user?.nickname,
        id: data.user?.displayId || data.user?.uniqueId,
        dem: Number(data.repeatCount) || 0,
        het: data.repeatEnd ? 1 : 0,
        nhom: data.groupId == null ? undefined : String(data.groupId),
        noi: noi,
        toi: data.toUser?.displayId || data.toUser?.uniqueId || undefined,
      };
      this.khoQuaTuKhungTin(data, giftId);
      if (data.toUser) this.ganChuPhong(data.toUser, "qua");
      // Gia nhập tim đội (24-10-2026): "thả tim đội" chính là tặng quà Heart Me
      // (7934). Người tặng CHƯA có huy hiệu tim đội (cấp 0) thì đây là lần gia
      // nhập → màn hai avatar hợp nhất (vao-phong.js nhanLenCap, cấp 1). Ai đã
      // là thành viên thì Heart Me chỉ là quà thường. Sổ chống lặp (người|cấp)
      // của VaoPhong chặn tin giữa chuỗi / tin chót của cùng lần tặng.
      if (giftId === "7934" || /^heart\s*me$/i.test(String(data.gift?.name || ""))) {
        // Live thật 24-10 (Giang Say): tin quà Heart Me đã mang SẴN huy hiệu tim
        // đội cấp 1 — TikTok cho vào đội trước rồi mới phát tin quà. Nên: cấp ≤ 1
        // và sổ CHƯA từng thấy người này có tim đội (thấy ở cấp 0, hay chưa thấy)
        // → gia nhập. Đã thấy họ có tim đội rồi thì Heart Me chỉ là quà thường.
        const nxQua = data.user ? docNguoiXem(data.user) : null;
        const idQua = data.user?.id ? String(data.user.id) : "";
        const daThay = idQua && this.soCapTimDoi ? this.soCapTimDoi.get(idQua) : undefined;
        if (nxQua && nxQua.capTimDoi <= 1 && !(daThay >= 1)) this.emit("len-cap-tim-doi", { nx: { ...nxQua, capTimDoi: 1 }, capMoi: 1, capCu: 0 });
      }
      // Sổ cấp ghi SAU luật Heart Me (luật cần biết cấp cũ trước tin này).
      if (data.user) this.theoDoiCapTimDoi(data.user);
      if (data.user) this.ghiHoatDong(data.user, "qua", data);
      // Bộ lọc Người chơi của luật — đọc SAU sổ cấp (sổ vừa cập nhật theo tin này).
      const nguoiChoi = this.metaNguoiChoi(data.user);
      // Tên theo danh mục đứng TRƯỚC tên trong khung tin: luật quà khớp bằng
      // đúng chuỗi tên này (trigger-engine ruleMatches), mà tên trong luật là
      // tên lấy từ danh mục. Khung tin chỉ lấp chỗ trống khi danh mục chưa về.
      // 10-11-2026 (chủ): tên tiếng Việt chính thức đứng trước (ten-qua-viet.json) — nhật ký, hủ quà, thanh báo, nghi
      // lễ… đều hiện tiếng Việt. Luật / thiết lập cũ lưu tên tiếng Anh vẫn khớp nhờ tenCuaQua() (gom mọi tên của MÃ).
      const tenQua =
        TEN_VIET[giftId] || this.giftNamesById.get(giftId) || data.gift?.name || data.giftDetails?.giftName || giftId;
      // Mã của MỘT chuỗi combo: người tặng + món + groupId của TikTok.
      const maNhom = data.groupId == null || String(data.groupId) === "0" ? "" : String(data.groupId);
      const khoaChuoi = `${data.user?.id || userLabel(data.user)}|${giftId}|${maNhom}`;
      if (noi && !data.repeatEnd) {
        // Quà combo đang chạy (28-09-2026): báo NGAY cho bộ máy hiệu ứng để
        // hiệu ứng chạy từ tin đầu chuỗi, không chờ tới tin chót. Đây KHÔNG phải
        // sự kiện quà — nhật ký, hủ quà, bảng quà vẫn chỉ đếm ở tin chót như cũ
        // (xem buocCombo trong trigger-engine.js).
        const buoc = {
          type: "gift",
          value: tenQua,
          user: userLabel(data.user),
          meta: {
            repeatCount: Math.max(1, Number(data.repeatCount) || 1),
            giftId,
            avatar: avatarUrl(data.user),
            // Mã người tặng PHẢI đi theo cả tin giữa chuỗi (21-10-2026): mất tin
            // chót thì choTinChot() phát chính bản này làm sự kiện quà, và thiếu
            // hai mã này là sổ xu Top tuần/tháng bỏ qua cả chuỗi combo — chủ báo
            // "thả cả ngàn xu mà BXH tuần không đủ".
            userId: data.user?.id ? String(data.user.id) : null,
            uniqueId: data.user?.displayId || data.user?.uniqueId || null,
            capTimDoi: nguoiChoi.capTimDoi || 0,
            superFan: Boolean(nguoiChoi.superFan),
            chuoi: khoaChuoi,
          },
        };
        // Tính số của chuỗi TRƯỚC khi báo bộ máy hiệu ứng: loạt ×1 cộng dồn
        // (xem choTinChot) thì hiệu ứng "lặp theo combo" cũng chạy đủ số.
        const demChuoi = this.choTinChot(khoaChuoi, buoc);
        ghiSoQua({ ...dongSo, xuLy: "giua-chuoi", demChuoi });
        this.emit("combo-buoc", { ...buoc, meta: { ...buoc.meta, repeatCount: demChuoi } });
        return;
      }
      const soMoi = noi
        ? this.nhanTinChot(khoaChuoi, Math.max(1, Number(data.repeatCount) || 1))
        : this.demQuaRoi(data, giftId);
      ghiSoQua({ ...dongSo, xuLy: "dem", soMoi });
      if (soMoi <= 0) return;
      this.emit("event", {
        type: "gift",
        value: tenQua,
        user: userLabel(data.user),
        meta: {
          repeatCount: soMoi,
          giftId,
          // Ảnh đại diện người tặng: nhật ký quà ở Bảng điều khiển hiện mặt họ
          // thay cho một biểu tượng giống nhau ở mọi dòng. Chỉ có ở đây mới lấy
          // được — kho quà không biết gì về người xem.
          avatar: avatarUrl(data.user),
          // Mã người tặng (18-10-2026): sổ xu Top 1–4 của Vào phòng ghép quà với
          // người vào phòng bằng đúng hai mã này (xem server/so-xu.js).
          userId: data.user?.id ? String(data.user.id) : null,
          uniqueId: data.user?.displayId || data.user?.uniqueId || null,
          // Bộ lọc Người chơi (10-11-2026).
          capTimDoi: nguoiChoi.capTimDoi || 0,
          superFan: Boolean(nguoiChoi.superFan),
          // Tin chót của một chuỗi combo: bộ máy hiệu ứng nối nó với các tin
          // giữa chuỗi đã chạy hiệu ứng từ trước.
          ...(noi ? { chuoi: khoaChuoi } : {}),
        },
      });
    });

    // Người xem vào phòng (08-10-2026) — chỉ cho Hiệu ứng vào phòng. Đi kênh
    // "member" riêng, KHÔNG qua "event": phòng đông có hàng chục người vào mỗi
    // giây, đẩy vào nhật ký / bộ máy luật là làm nghẽn cả hai mà chẳng để làm gì.
    connection.on(WebcastEvent.MEMBER, (data) => {
      soiTin("member", data);
      const hanhDong = Number(data?.action ?? 1);
      const khoaMem = data?.common?.displayText?.key || "";
      if ((hanhDong && hanhDong !== 1) || (khoaMem && khoaMem !== "live_room_enter_toast")) ghiTinLa("member", data);
      if (hanhDong && hanhDong !== 1) return; // chỉ "vừa vào phòng"
      if (!data?.user) return;
      this.theoDoiCapTimDoi(data.user);
      soiHuyHieuLa(data.user);
      const nx = docNguoiXem(data.user);
      nx.phong = phongCua(data);
      this.nhoNguoiXem(data.user);
      if (nx.superFan) this.ghiSuperFan(nx.userId);
      ghiTimDoiTho(data.user, nx);
      this.phatVaoPhong(nx);
    });

    // Danh sách người xem online (28-11-2026): ~4–5 người nhiều xu nhất ĐANG ở trong phòng, TikTok gửi vài giây một
    // lần (WebcastRoomUserSeqMessage.ranks). Chỉ cho nhận vào phòng dự phòng ở server/vao-phong.js — người trong danh
    // sách biến mất rồi hiện lại là ra vào thật, kể cả khi TikTok không gửi tin vào phòng cho họ. Người trong danh
    // sách KHÔNG kèm huy hiệu nên cấp lấy từ sổ nhoNguoiXem / soCapTimDoi.
    connection.on(WebcastEvent.ROOM_USER, (data) => {
      if (!this.listenerCount("online")) return;
      try {
        const ds = [];
        for (const r of data?.ranks || []) {
          const id = maNguoi(r?.user);
          if (!id) continue;
          const nx = docNguoiXem(r.user);
          const biet = this.soNguoiXem?.get(id)?.nx;
          nx.capTimDoi = Math.max(nx.capTimDoi || 0, biet?.capTimDoi || 0, this.soCapTimDoi?.get(id) || 0);
          nx.capTang = Math.max(nx.capTang || 0, biet?.capTang || 0);
          if (!nx.hoVe && biet?.hoVe) nx.hoVe = biet.hoVe;
          if (!nx.superFan && biet?.superFan) nx.superFan = biet.superFan;
          ds.push({ nx, diem: Number(r.score) || 0 });
        }
        // tong = lượt người xem từ đầu buổi (totalUser, cộng dồn); soNguoi = đang xem (total, khớp "Viewers · N");
        // anDanh = người xem chưa đăng nhập (đếm nhưng không bao giờ có tên trong danh sách).
        this.emit("online", { ds, tong: Number(data?.totalUser ?? 0) || 0, soNguoi: Number(data?.total ?? 0) || 0, anDanh: Number(data?.anonymous ?? 0) || 0, phong: phongCua(data) });
      } catch (err) {
        console.error("[online]", err);
      }
    });

    // Người vào phòng CÓ HIỆU ỨNG (12-10-2026): tim đội cấp cao / cấp TikTok cao
    // đến qua dải thông báo BarrageMessage, KHÔNG qua MemberMessage — xem
    // docVaoPhongDacBiet() trong nguoi-xem.js.
    connection.on(WebcastEvent.BARRAGE, (data) => {
      soiTin("barrage", data);
      // Lên cấp tim đội (24-10-2026): dải loại 10 — kênh riêng "len-cap-tim-doi",
      // không phải một lượt vào phòng. Ghi vào nhật ký tin lạ để còn đối chiếu
      // khung tin thật (live tới 22-10 chưa từng thấy loại này).
      const lenCap = docLenCapTimDoi(data);
      if (lenCap) {
        ghiTinLa("barrage", data, { lenCap: lenCap.capMoi });
        this.emit("len-cap-tim-doi", lenCap);
        return;
      }
      const nx = docVaoPhongDacBiet(data);
      const loaiDai = Number(data?.msgType);
      if (loaiDai !== 3 && loaiDai !== 11 && loaiDai !== 9) ghiTinLa("barrage", data, { nhan: Boolean(nx) });
      if (!nx) return;
      // Dải vào phòng tim đội (loại 11) mang cấp CHUẨN ở fansLevelParam.
      const uDai = data.user || data.fansLevelParam?.user || data.userGradeParam?.user;
      if (uDai) this.theoDoiCapTimDoi(uDai, Number(data?.msgType) === 11 ? nx.capTimDoi : 0);
      ghiTimDoiTho(data.user || data.fansLevelParam?.user || data.userGradeParam?.user || {}, { ...nx, capTimDoi: nx.capTimDoi || 1 });
      nx.phong = phongCua(data);
      this.phatVaoPhong(nx);
    });

    // Bình luận: không dùng cho hiệu ứng, chỉ để sổ cấp tim đội thấy người đó.
    // 04-11-2026: thêm kênh "binh-luan" riêng (KHÔNG qua "event" — phòng đông bình luận dồn dập, đừng đẩy vào nhật ký /
    // bộ máy luật) cho Chùa Công Đức xác minh ID TikTok bằng mã GBZ1234. Bộ nghe phải rẻ và tự nuốt lỗi.
    connection.on(WebcastEvent.CHAT, (data) => {
      if (data?.user) this.theoDoiCapTimDoi(data.user);
      if (data?.user) this.ghiHoatDong(data.user, "chat", data);
      const text = chuBinhLuan(data); // v3: `content` (đọc `comment` cũ thì mọi bình luận thật ra rỗng — xem server/nguoi-xem.js)
      if (text && this.listenerCount("binh-luan")) {
        this.emit("binh-luan", { text, uniqueId: data.user?.displayId || data.user?.uniqueId || null, userId: data.user?.id ? String(data.user.id) : null, ten: userLabel(data.user), avatar: avatarUrl(data.user) || null });
      }
    });

    connection.on(WebcastEvent.FOLLOW, (data) => {
      if (data?.user) this.theoDoiCapTimDoi(data.user);
      if (data?.user) this.ghiHoatDong(data.user, "follow", data);
      this.emit("event", { type: "follow", value: null, user: userLabel(data.user), meta: this.metaNguoiChoi(data.user) });
    });

    connection.on(WebcastEvent.SHARE, (data) => {
      if (data?.user) this.theoDoiCapTimDoi(data.user);
      if (data?.user) this.ghiHoatDong(data.user, "share", data);
      this.emit("event", { type: "share", value: null, user: userLabel(data.user), meta: this.metaNguoiChoi(data.user) });
    });

    connection.on(WebcastEvent.LIKE, (data) => {
      if (data?.user) this.theoDoiCapTimDoi(data.user);
      if (data?.user) this.ghiHoatDong(data.user, "like", data);
      this.emit("event", {
        type: "like",
        // Rules match on the room-wide running total (a "reach N likes" threshold).
        value: Number(data.total ?? data.totalLikeCount ?? 0),
        user: userLabel(data.user),
        // `count` is this viewer's own batch — what the leaderboard tallies per person.
        meta: {
          userId: data.user?.id ? String(data.user.id) : null,
          likeCount: Number(data.count ?? 0),
          avatar: avatarUrl(data.user),
          // Luật tim theo ngưỡng cả phòng không lọc người; mang theo cho đủ bộ.
          ...this.metaNguoiChoi(data.user),
        },
      });
    });

    connection.on(WebcastEvent.SUPER_FAN, (data) => {
      // Người vừa thành Super Fan: ghi sổ để luật lọc "Super Fan" nhận họ ngay cả
      // khi tin sau (quà, follow) chưa kịp mang huy hiệu.
      const maSf = data.user?.id ? String(data.user.id) : data.user?.idStr ? String(data.user.idStr) : "";
      this.ghiSuperFan(maSf);
      this.emit("event", { type: "subscribe", value: null, user: userLabel(data.user), meta: { ...this.metaNguoiChoi(data.user), superFan: true } });
    });

    connection.on(ControlEvent.ERROR, (err) => {
      this.setStatus("error", err?.message || String(err));
    });
  }

  async teardownBrowser() {
    this.tearingDown = true;
    this.dungDocDanhSach();
    clearInterval(this.canhIm);
    this.canhIm = null;
    this.webcastSockets.clear();
    this.giftNamesById.clear();
    this.giftNoiChuoiById.clear();
    this.soChuoi.clear();
    for (const c of this.comboCho.values()) clearTimeout(c.hen);
    this.comboCho.clear();
    this.comboDaKhep.clear();
    this.quaDaKiem.clear();
    // When attached over CDP the browser belongs to the user — close only our
    // own tab, never their whole Chrome.
    const closeables = this.attachedToUserChrome
      ? [this.page, this.browser]
      : [this.page, this.context, this.browser];
    for (const closeable of closeables) {
      if (!closeable) continue;
      try {
        await closeable.close();
      } catch {
        // already closed, ignore
      }
    }
    this.page = null;
    this.context = null;
    this.browser = null;
    this.cdpSession = null;
    this.liveConnection = null;
    this.attachedToUserChrome = false;
    this.browserSource = null;
    this.tearingDown = false;
  }

  async disconnect() {
    this.stoppedByUser = true;
    this.lucRotGiuaBuoi = 0;
    this.clearRetry();
    // Bấm Ngắt kết nối là dừng hẳn: không được lặng lẽ chờ rồi tự vào lại.
    this.stopWatch();
    this.retryIndex = 0;
    await this.teardownBrowser();
    // Only ever kills a Chrome this app started; one the user opened is left
    // exactly as they left it.
    chromeLauncher.stop();
    this.setStatus("idle");
  }
}

module.exports = new BrowserConnectionManager();
// Cho nơi khác (lỗi phát của overlay — index.js) ghi chung vào nhật ký quà.
module.exports.ghiSoQua = ghiSoQua;
