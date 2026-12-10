// Những công tắc chạy xuyên suốt cả app, thứ mà Bảng điều khiển cầm: bật/tắt
// hiệu ứng tự động, âm lượng tổng, nhật ký quà của phiên live, và tài khoản
// TikTok đang được mượn để đọc dữ liệu.
//
// Tách khỏi /api/connection vì đây không phải chuyện kết nối một phiên live —
// chúng là trạng thái của app, đúng và giống nhau ở mọi cửa sổ đang mở.
const express = require("express");
const tiktokAccount = require("../tiktok-account");
const chromeLauncher = require("../chrome-launcher");
const config = require("../config");

// Chrome bị `taskkill /F`, nên đợi tiến trình thật sự biến mất rồi mới đụng vào
// file cookie — còn chạy thì file đang bị giữ.
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

module.exports = function createControlsRouter(triggerEngine, tiktokConnection, giftLog) {
  const router = express.Router();

  router.get("/", async (_req, res) => {
    res.json({
      ...triggerEngine.getControls(),
      // Chỉ khi có mật khẩu quản trị thì nút "Đăng xuất app" mới có nghĩa; chạy
      // nội bộ không mật khẩu thì thanh bên không dựng nút đó ra.
      authEnabled: config.authEnabled,
      account: await tiktokAccount.read(),
    });
  });

  // Cầu dao của cả hệ thống hiệu ứng tự động (công tắc ngoài thanh bên).
  router.post("/effects", (req, res) => {
    const { enabled } = req.body || {};
    if (typeof enabled !== "boolean") {
      return res.status(400).json({ error: "enabled phải là true hoặc false" });
    }
    res.json({ effectsEnabled: triggerEngine.setEffectsEnabled(enabled) });
  });

  // Chạy lần lượt trên mọi overlay hiệu ứng (03-11-2026) — được ghi nhớ.
  router.post("/lan-luot", (req, res) => {
    const { lanLuot } = req.body || {};
    if (typeof lanLuot !== "boolean") {
      return res.status(400).json({ error: "lanLuot phải là true hoặc false" });
    }
    res.json({ lanLuot: triggerEngine.setLanLuot(lanLuot) });
  });

  // Đóng băng / chạy tiếp (nút Dừng–Chạy trong Bảng điều khiển). Khác hẳn cầu
  // dao ở trên: đây là chuyện của khoảnh khắc này, và không được ghi nhớ sang
  // lần mở app sau.
  router.post("/pause", (req, res) => {
    const { paused } = req.body || {};
    if (typeof paused !== "boolean") {
      return res.status(400).json({ error: "paused phải là true hoặc false" });
    }
    res.json({ paused: triggerEngine.setPaused(paused) });
  });

  router.post("/master-volume", (req, res) => {
    const { volume } = req.body || {};
    const n = Number(volume);
    if (!Number.isFinite(n) || n < 0 || n > 100) {
      return res.status(400).json({ error: "volume phải từ 0 đến 100" });
    }
    res.json({ masterVolume: triggerEngine.setMasterVolume(n) });
  });

  // Cắt sạch mọi overlay. Nút thoát hiểm cho lúc một clip dài lỡ bắn lên sóng.
  router.post("/stop-all", (_req, res) => {
    triggerEngine.clearAll();
    res.json({ ok: true });
  });

  // Khung xem trước ở trang Trò chơi tự động (10-11-2026): trạng thái một overlay + bỏ qua clip đang chạy.
  router.get("/kenh/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Overlay không hợp lệ" });
    res.json(triggerEngine.trangThaiKenh(id));
  });
  router.post("/bo-qua", (req, res) => {
    const id = Number(req.body?.channelId);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Overlay không hợp lệ" });
    res.json({ ok: true, boQua: triggerEngine.boQuaClip(id), ...triggerEngine.trangThaiKenh(id) });
  });

  // Cắt hiệu ứng của đúng một sự kiện quà.
  router.post("/stop-event", (req, res) => {
    const eventId = Number(req.body?.eventId);
    if (!Number.isInteger(eventId) || eventId <= 0) {
      return res.status(400).json({ error: "eventId không hợp lệ" });
    }
    res.json({ ok: true, stopped: triggerEngine.stopEvent(eventId) });
  });

  // --- Nhật ký quà ---------------------------------------------------------

  router.get("/gift-log", (_req, res) => {
    res.json({ ...giftLog.getState(), activeEventIds: triggerEngine.getActiveEventIds() });
  });

  // Xoá một dòng, và cắt luôn hiệu ứng của nó nếu đang trên sóng. Server tự biết
  // dòng đó gồm những sự kiện nào, nên phía giao diện chỉ cần gửi id của dòng.
  router.delete("/gift-log/:id", (req, res) => {
    const entry = giftLog.remove(req.params.id);
    if (!entry) return res.status(404).json({ error: "Không tìm thấy dòng nhật ký" });
    let stopped = 0;
    for (const eventId of entry.eventIds) {
      if (triggerEngine.stopEvent(eventId)) stopped++;
    }
    res.json({ ok: true, stopped });
  });

  // Xoá nhật ký = DỪNG HẲN mọi thứ. Đổi ngày 19-09-2026 theo yêu cầu của chủ.
  //
  // Trước đây nút này chỉ dọn màn hình và cố tình để hiệu ứng chạy tiếp, với lý
  // do "cắt sóng là việc của nút × trên đúng dòng đó". Lý do đó sai ở đúng cái
  // lúc người ta cần nó nhất: khi hàng đợi đã dài tới mức dòng của nó bị đẩy ra
  // khỏi nhật ký thì KHÔNG CÒN dòng nào để bấm ×, và xoá nhật ký lúc đó chỉ dọn
  // nốt những gì còn nhìn thấy rồi để lại một mớ video tiếp tục nổ trên OBS mà
  // không có cách nào chặn.
  //
  // catBot() trong gift-log.js đã chặn việc mất dòng đó từ gốc. Nút này là cửa
  // thoát hiểm còn lại: bấm một cái, sóng sạch, hàng đợi rỗng, nhật ký trắng.
  router.delete("/gift-log", (_req, res) => {
    triggerEngine.clearAll();
    res.json({ ok: true, cleared: giftLog.clear("người dùng dọn") });
  });

  // --- Tài khoản TikTok ----------------------------------------------------

  router.get("/account", async (req, res) => {
    res.json(await tiktokAccount.read({ force: req.query.force === "1" }));
  });

  // Đăng xuất tài khoản TikTok mà app đang mượn để đọc dữ liệu LIVE.
  //
  // Ba bước, và thiếu bước nào cũng thành "bấm đăng xuất mà vẫn đăng nhập":
  //
  //   1. Xoá cookie trong Chrome ĐANG CHẠY, để phiên trong bộ nhớ chết ngay.
  //   2. Ngắt kết nối — việc này cũng tắt Chrome của app. Bắt buộc phải tắt: một
  //      tab TikTok còn mở vẫn giữ phiên trong bộ nhớ và ghi cookie trở lại.
  //   3. Xoá kho cookie trên đĩa. Đây là bước quyết định: Chrome bị taskkill /F
  //      nên nó không kịp ghi những gì vừa xoá xuống đĩa, và lần mở sau sẽ nạp
  //      lại đúng file cũ — vẫn đăng nhập y như trước.
  //
  // Chỉ xoá trong hồ sơ Chrome riêng của app. Chrome hằng ngày của người dùng
  // nằm ở hồ sơ khác hẳn và không bị chạm tới.
  router.post("/account/logout", async (_req, res) => {
    const liveCleared = await tiktokAccount.clearLiveCookies();

    await tiktokConnection.disconnect().catch(() => {});

    // Cho cây tiến trình Chrome kịp chết trước khi đụng vào file của nó.
    let wiped = { removed: 0, stillThere: true };
    for (const delay of [150, 350, 700, 1200]) {
      await wait(delay);
      wiped = chromeLauncher.clearProfileCookies();
      if (!wiped.stillThere) break;
    }

    tiktokAccount.invalidate();
    const account = await tiktokAccount.read({ force: true });
    // Mọi cửa sổ đang mở phải biết ngay, không chờ nhịp dò 60 giây.
    triggerEngine.io?.emit("account-state", account);

    if (wiped.stillThere && liveCleared !== true) {
      return res.status(500).json({
        error:
          "Chưa đăng xuất được: Chrome vẫn đang giữ kho cookie. Đóng hết cửa sổ Chrome của app rồi thử lại.",
        account,
      });
    }

    res.json({
      ok: true,
      // liveCleared === null nghĩa là Chrome không chạy nên không có gì để dọn
      // trong bộ nhớ — xoá file trên đĩa là đủ.
      liveCleared,
      cookiesRemoved: wiped.removed,
      account,
    });
  });

  return router;
};
