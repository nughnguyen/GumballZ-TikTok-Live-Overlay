const express = require("express");
const { chromium } = require("playwright-core");
const { settings, videos, triggerRules } = require("../models");
const chromeLauncher = require("../chrome-launcher");
const tiktokAccount = require("../tiktok-account");

// Cookies TikTok only sets once a real login completes.
const AUTH_COOKIE_NAMES = ["sessionid", "sessionid_ss", "sid_tt", "sid_guard"];

// Reads the managed Chrome profile's cookies through CDP. Reading the profile
// files directly would mean decrypting Chrome's cookie store; asking the
// running browser is both simpler and always current.
async function profileHasTikTokLogin() {
  if (!(await chromeLauncher.isCdpUp(chromeLauncher.DEFAULT_PORT))) return null;
  let browser;
  try {
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${chromeLauncher.DEFAULT_PORT}`);
    const context = browser.contexts()[0];
    if (!context) return null;
    const cookies = await context.cookies("https://www.tiktok.com");
    return cookies.some((c) => AUTH_COOKIE_NAMES.includes(c.name) && c.value);
  } catch {
    return null;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

module.exports = function createConnectionRouter(tiktokConnection, triggerEngine, giftLog, lopPhu = null, vongQuay = null, troChoi) {
  const router = express.Router();

  router.get("/", (_req, res) => {
    res.json({
      ...tiktokConnection.getStatus(),
      savedUsername: settings.get("tiktok_username") || "",
      chrome: {
        ...chromeLauncher.status(),
        hiddenPref: (settings.get("chrome_hidden") ?? "1") === "1",
        autoReconnect: (settings.get("auto_reconnect") ?? "1") === "1",
        autoWatch: (settings.get("auto_watch") ?? "0") === "1",
      },
    });
  });

  // How the local browser behaves: hidden while it works, and whether it drags
  // itself back up after a crash or an accidental quit.
  router.post("/browser", (req, res) => {
    const { chrome_hidden, auto_reconnect, auto_watch } = req.body;
    if (chrome_hidden !== undefined) settings.set("chrome_hidden", chrome_hidden ? "1" : "0");
    if (auto_reconnect !== undefined) settings.set("auto_reconnect", auto_reconnect ? "1" : "0");
    if (auto_watch !== undefined) {
      settings.set("auto_watch", auto_watch ? "1" : "0");
      // Tắt giữa chừng thì dừng dò ngay, không đợi hết chu kỳ.
      if (!auto_watch) tiktokConnection.stopWatch?.();
    }
    res.json({
      chrome_hidden: (settings.get("chrome_hidden") ?? "1") === "1",
      auto_reconnect: (settings.get("auto_reconnect") ?? "1") === "1",
      auto_watch: (settings.get("auto_watch") ?? "0") === "1",
    });
  });

  // Opens the managed Chrome visibly on TikTok's login page. The profile is
  // persistent, so this is a once-ever step rather than something to repeat
  // before each stream.
  router.post("/chrome/login", async (_req, res) => {
    try {
      await chromeLauncher.ensure({ hidden: false, url: "https://www.tiktok.com/login" });
      await chromeLauncher.reveal();
      // Sắp có tài khoản mới — bỏ kết quả đang nhớ để Bảng điều khiển đọc lại.
      tiktokAccount.invalidate();
      res.json({ ok: true, profileDir: chromeLauncher.profileDir });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Không mở được Chrome" });
    }
  });

  // Polled by the admin page while the user logs in.
  router.get("/chrome/login", async (_req, res) => {
    const loggedIn = await profileHasTikTokLogin();
    // Trang quan tri poll route nay trong luc nguoi dung dang nhap. Cookie
    // sessionid chi xuat hien sau khi dang nhap hoan tat (ke ca 2FA), nen day la
    // thoi diem an duoc an toan — nguoi dung khong phai tu di tim cua so Chrome
    // ma dong nua. Ton trong lua chon cua ho: ai tat che do an thi de nguyen.
    const wantHidden = (settings.get("chrome_hidden") ?? "1") === "1";
    if (loggedIn === true && wantHidden && chromeLauncher.owns && !chromeLauncher.hidden) {
      chromeLauncher.applyVisibility(true).catch(() => {});
    }
    if (loggedIn === true) tiktokAccount.invalidate();
    // daDungHoSo: Chrome tắt thì loggedIn là null (không hỏi được), nhưng kho
    // cookie còn trên đĩa nghĩa là vẫn có thứ để đăng xuất — nút Đăng xuất
    // TikTok dựa vào cờ này để không biến mất đúng lúc chưa kết nối.
    res.json({ loggedIn, running: chromeLauncher.owns, daDungHoSo: chromeLauncher.profileHasBeenUsed() });
  });

  router.post("/chrome/stop", (_req, res) => {
    chromeLauncher.stop();
    res.json({ ok: true });
  });

  router.post("/connect", async (req, res) => {
    const username = (req.body.username || "").trim().replace(/^@/, "");
    if (!username) return res.status(400).json({ error: "Thiếu username TikTok" });
    settings.set("tiktok_username", username);
    triggerEngine.resetSession();
    // Bấm Kết nối là xoá dấu "người dùng đã dừng tay" — nếu không thì lần trước
    // bấm Ngắt kết nối sẽ khiến chế độ chờ không bao giờ khởi động lại được.
    tiktokConnection.stoppedByUser = false;
    try {
      await tiktokConnection.connect(username);
      res.json(tiktokConnection.getStatus());
    } catch (err) {
      res.status(502).json({ error: err?.message || "Kết nối thất bại" });
    }
  });

  router.post("/disconnect", async (_req, res) => {
    await tiktokConnection.disconnect();
    res.json(tiktokConnection.getStatus());
  });

  // Simulate an event without a real TikTok LIVE session, for testing overlay.
  //
  // Sự kiện thử cũng được phát ra như sự kiện thật, để nó hiện lên trong nhật ký
  // của trang quản trị và của Bảng điều khiển. Bấm Test mà nhật ký im lặng thì
  // không ai biết cú bấm đó có tới được đâu không.
  router.post("/test", (req, res) => {
    const { event_type, event_value, video_id, gift_id, repeat_count, channel_id, volume,
      obs_canh, obs_giay, rule_id } = req.body;
    // Combo: bắn đúng một sự kiện mang repeatCount = số lượng, y như TikTok gửi
    // khi một người tặng liền tay — chứ không phải n sự kiện lẻ. Nhờ vậy luật
    // "quà theo khoảng giá trị" nhận đúng tổng, và nhật ký hiện đúng một dòng ×n.
    const count = Math.max(1, Math.min(9999, Math.round(Number(repeat_count)) || 1));
    const evt = triggerEngine.tagEvent({
      type: event_type || "test",
      value: event_value ?? null,
      user: "Test",
      meta: {
        repeatCount: count,
        // giftId là khoá tra giá đáng tin; thiếu nó thì tra theo tên, và tên có
        // thể trùng ở nhiều mức giá khác nhau.
        giftId: gift_id ? String(gift_id) : undefined,
        // Quà BẮN THỬ: vẫn rơi vào hủ và hiện thanh báo để thấy hiệu ứng, nhưng
        // không được xếp vào top người tặng (xem boVaoHu trong lop-phu.js).
        thu: true,
        // Bắn thử combo (×n > 1): mang mã chuỗi riêng để overlay hiện thanh thời
        // gian còn lại y như combo thật.
        ...(count > 1 && (event_type || "test") === "gift" ? { chuoi: `thu|${Date.now()}` } : {}),
      },
    });
    triggerEngine.io?.emit("live-event", evt);
    giftLog?.add(evt);
    // Bảng quà trên lớp phủ cũng nhận quà thử, để bấm Test là thấy ô sáng lên
    // ngay trong OBS. Đặt lại số ở trang Lớp phủ màn hình.
    lopPhu?.nhanSuKien(evt);
    // Vòng quay cũng phải nhận quà thử (04-10-2026): thiếu dòng này thì "Bắn
    // thử quà" làm sáng bảng quà, rơi vào hủ, mà vòng quay đứng im — chủ tưởng
    // phải bấm Bắt đầu thì vòng quay mới chạy.
    vongQuay?.nhanSuKien(evt);
    // Trò chơi đếm giờ (18-11-2026): quà thử cũng cộng / trừ giờ.
    try { troChoi?.nhanSuKien(evt); } catch {}

    if (video_id) {
      const video = videos.get(video_id);
      if (!video) return res.status(400).json({ error: "video_id không hợp lệ" });
      triggerEngine.enqueueDefault({
        ruleId: null,
        manual: true,
        eventId: evt.eventId,
        videoUrl: `/uploads/${video.filename}`,
        videoName: video.display_name || video.original_name,
        eventType: evt.type,
        eventValue: evt.value,
        user: "Test",
        // Bắn thử một luật phải rơi vào ĐÚNG overlay và ĐÚNG âm lượng của luật
        // đó. Thiếu hai thứ này thì nó rơi vào overlay mặc định với âm lượng
        // mặc định — tức là đang thử một thứ khác với thứ sẽ chạy thật.
        channelId: channel_id ?? null,
        volume: volume ?? 100,
      });
      return res.json({ ok: true });
    }
    // Luật điều khiển OBS: làm đúng việc của LUẬT ĐÓ, không đẩy qua bộ khớp
    // luật. Cùng lý do với nhánh video ở trên — bấm Test trên một dòng là để
    // xem dòng đó chạy ra sao, chứ không phải xem dòng nào thắng vòng bốc thăm.
    // Luật phát âm thanh (28-10-2026): bấm Test là phát đúng file + khoảng của luật.
    const luatAm = rule_id ? triggerRules.list().find((r) => r.id === Number(rule_id)) : null;
    if (luatAm?.hanh_dong === "am_thanh") {
      const kq = triggerEngine.phatAmThanhLuat(luatAm, true);
      if (kq?.error || !luatAm.sound_filename) return res.status(400).json({ error: kq?.error || "Luật chưa có file âm thanh" });
      return res.json({ ok: true });
    }
    if (obs_canh) {
      // Bắn thử ×n trên luật bật "lặp theo combo": chạy y như combo thật (cảnh FX: chuyển đủ n lần).
      const lan = luatAm?.repeat_combo ? count : 1;
      require("../obs")
        .chuyenCanh(String(obs_canh), Number(obs_giay) || 0, { lan, tran: 20 })
        .then(() => res.json({ ok: true }))
        .catch((err) => res.status(400).json({ error: String(err?.message || err) }));
      return;
    }

    triggerEngine.handleEvent(evt, { force: true });
    res.json({ ok: true });
  });

  return router;
};
