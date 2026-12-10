const express = require("express");
const path = require("path");
const fs = require("fs");
const http = require("http");
const { Server } = require("socket.io");

const tiktokConnection = require("./connection");
const TriggerEngine = require("./trigger-engine");
const GiftLog = require("./gift-log");
const LikeLeaderboard = require("./like-leaderboard");
const LopPhu = require("./lop-phu");
const VongQuay = require("./vong-quay");
const { taoQuanLy: taoTroChoi } = require("./tro-choi/quan-ly");
const videosRouter = require("./routes/videos");
const triggersRouter = require("./routes/triggers");
const createConnectionRouter = require("./routes/connection");
const createDeckRouter = require("./routes/deck");
const createSoundsRouter = require("./routes/sounds");
const channelsRouter = require("./routes/channels");
const giftsRouter = require("./routes/gifts");
const overlayRouter = require("./routes/overlay");
const createSettingsIoRouter = require("./routes/settings-io");
const createCloudRouter = require("./routes/cloud");
const TinhNang = require("./tinh-nang");
const { createTinhNangRouter } = require("./routes/tinh-nang");
const license = require("./license");
const createControlsRouter = require("./routes/controls");
const capNhatRouter = require("./routes/cap-nhat");
const cuaSoRouter = require("./routes/cua-so");
const obsRouter = require("./routes/obs");
const obs = require("./obs");
const trangObs = require("./trang-obs");
const capNhat = require("./cap-nhat");
const { createLikeboardRouter, loadConfig } = require("./routes/likeboard");
const { createLopPhuRouter } = require("./routes/lop-phu");
const { createVongQuayRouter } = require("./routes/vong-quay");
const settingsIo = require("./routes/settings-io");
const config = require("./config");
const paths = require("./paths");
const { settings, overlayChannels, videos: thuVienVideo } = require("./models");
const VaoPhong = require("./vao-phong");
const { createVaoPhongRouter, createAnhNgoaiRouter } = require("./routes/vao-phong");
const chromeLauncher = require("./chrome-launcher");
const { requireAuth, createAuthRouter } = require("./auth");
const { mountStudio, laDuongStudio } = require("./studio"); // GumballZ Studio gộp in-process (10-12-2026)

const app = express();
const server = http.createServer(app);
const io = new Server(server);
// Lớp cập nhật (electron/updater.js) đẩy tiến độ tải qua đây để cửa sổ cập nhật
// vẽ lại — xem server/cap-nhat.js.
capNhat.dungIo(io);
// Điều khiển OBS qua obs-websocket. Trạng thái kết nối đẩy về trang quản trị
// bằng sự kiện "obs-state" — xem server/obs.js.
obs.datIo(io);

// Ba công tắc này không còn ở giao diện nữa — chúng luôn bật. Ép lại mỗi lần mở
// app: máy nào từng tắt chúng trước đây thì lần này cũng về đúng trạng thái mới,
// chứ không mắc kẹt ở một lựa chọn cũ mà không còn chỗ nào sửa.
// Ẩn Chrome và tự kết nối lại thì luôn bật — chúng chỉ còn là hai cách để tự
// làm hỏng buổi live. Còn "tự canh username và vào phòng khi lên sóng" thì
// KHÔNG ép: đó là lựa chọn thật của người dùng, có ô tick riêng, và mặc định tắt.
for (const key of ["chrome_hidden", "auto_reconnect"]) settings.set(key, "1");
if (settings.get("auto_watch") === null) settings.set("auto_watch", "0");

// Hiệu ứng tự động LUÔN chạy khi mở app. Tạm dừng là động tác trong buổi live,
// không phải một lựa chọn để mang sang buổi sau — mở app lên thấy im lìm mà
// không nhớ hôm qua đã bấm dừng là kiểu lỗi khó tìm nhất.
settings.set("effects_enabled", "1");

const triggerEngine = new TriggerEngine(io);
// routes/triggers.js gọi boLuat() khi tắt/xoá luật (08-11-2026).
app.locals.triggerEngine = triggerEngine;
// Nhật ký hỏi bộ máy phát xem sự kiện nào còn hiệu ứng chưa chạy xong, để không
// cắt mất dòng mang nút × của chúng. Xem catBot() trong gift-log.js.
const giftLog = new GiftLog(io, triggerEngine);
const likeLeaderboard = new LikeLeaderboard();
const savedLikeboardConfig = loadConfig();
if (savedLikeboardConfig) likeLeaderboard.setConfig(savedLikeboardConfig);
// Lớp phủ màn hình: bố cục các khối trên trang OBS và bảng quà tặng — xem
// server/lop-phu.js. Khớp quà theo đúng luật của bộ máy phát (mã quà + mọi tên).
// Tính năng trả phí (Hủ quà…): quyền chốt lúc mở app, mất mạng vẫn chạy tới
// hạn đã nhớ, mua / dùng thử xong mở ngay — xem server/tinh-nang.js.
const tinhNang = new TinhNang({ settings, license });
const lopPhu = new LopPhu({
  settings,
  tenCuaQua: TriggerEngine.tenCuaQua,
  chuanTen: TriggerEngine.chuanTen,
  duocDung: (ma) => tinhNang.duocDung(ma),
});
// Vòng quay may mắn (04-10-2026, tính năng trả phí "vong-quay"): quà khớp
// luật thì quay — xem server/vong-quay.js.
const vongQuay = new VongQuay({
  settings,
  tenCuaQua: TriggerEngine.tenCuaQua,
  chuanTen: TriggerEngine.chuanTen,
  duocDung: (ma) => tinhNang.duocDung(ma),
});
// Trò chơi (18-11-2026): đồng hồ đếm ngược chung + kiểu trò cắm thêm (kieu/*.js), quà cộng / trừ giờ,
// OBS giữ cảnh suốt màn, bộ FX của GumballZ Studio — xem server/tro-choi/quan-ly.js.
const troChoiFx = require("./routes/tro-choi");
const troChoi = taoTroChoi({
  settings,
  obs,
  studio: troChoiFx.studio,
  io,
  dangBat: () => triggerEngine.effectsEnabled,
  tenCuaQua: TriggerEngine.tenCuaQua,
  anhQua: (ma) => { try { return require("./models").gifts.get(ma)?.image_url || null; } catch { return null; } },
});
// Hiệu ứng vào phòng (08-10-2026): khung tên SVGA + đoạn video trên một lớp
// phủ riêng khi người xem khớp luật — xem server/vao-phong.js.
const THU_MUC_KHUNG = path.join(__dirname, "..", "public", "vao-phong", "khung");
let dsKhungVaoPhong = [];
try {
  dsKhungVaoPhong = fs
    .readdirSync(THU_MUC_KHUNG)
    // Bản cài chỉ có bản kín "abc.svga.gbz" — xem server/tai-nguyen-kin.js.
    .map(require("./tai-nguyen-kin").tenGoc)
    .filter((f) => f.endsWith(".svga"))
    .map((f) => f.slice(0, -5))
    .sort();
} catch {
  // thiếu thư mục khung: chỉ còn hiệu ứng video
}
// Sổ xu người xem theo tuần / tháng (18-10-2026) — Top 1–4 của Vào phòng.
const SoXu = require("./so-xu");
const soXu = new SoXu({ db: require("./db") });
const vaoPhong = new VaoPhong({
  settings,
  soXu,
  dsKhung: () => dsKhungVaoPhong,
  duocDungKhung: (id) => require("./cloud").duocDungKhung(id),
  quyenKhung: () => require("./cloud").quyenKhung(),
  layVideo: (id) => thuVienVideo.get(id) || null,
  nangCao: () => tinhNang.duocDung("nang-cao"),
  idKetNoi: () => settings.get("tiktok_username") || "",
});
// Khung vinh danh (26-10-2026): khung avatar chuyển động cho Top / user gõ tay.
const VinhDanh = require("./vinh-danh");
const vinhDanh = new VinhDanh({ settings, soXu });
// Donate đã xác nhận trên web đi qua cầu nối riêng, không giả thành quà TikTok.
const Donate = require("./donate");
const donate = new Donate({ settings, cloud: require("./cloud"), duocDung: (ma) => tinhNang.duocDung(ma), batKhiMo: true });
// Mua bộ giao diện Đáng yêu xong: nguồn OBS đổi bộ ngay.
tinhNang.on("doi", () => donate.broadcast());
donate.on("change", () => io.emit("donate-status", { enabled: donate.local.enabled }));
process.on("exit", () => donate.close());
// Chùa Công Đức (04-11-2026, lần 3): trò riêng — quà TikTok thành điểm KC của chùa, URL OBS riêng chua.live.
// Chỉ gom quà khi trang Donate đang có bộ HIỆU LỰC là Chùa (web chỉ nhận khi đó).
const Chua = require("./chua");
const chua = new Chua({
  settings,
  cloud: require("./cloud"),
  duocDung: (ma) => tinhNang.duocDung(ma),
  boHieuLuc: () => donate.giaoDien().hieuLuc,
  // Lớp phủ Donate bộ Chùa cũng cần bảng KC (dải Top) — có nó đang mở thì vẫn hỏi web.
  coLopPhuKhac: () => donate.viewers.size > 0 && donate.giaoDien().chon === "chua",
  // Ảnh Idol trên chùa (06-11-2026): ảnh trang Donate, không có thì ảnh TikTok chủ phòng (vaoPhong.chuPhong).
  anhIdol: () => ({ donate: donate.profile?.appearance?.avatar || null, tiktok: vaoPhong.chuPhong()?.avatar || null }),
  // Thanh Top 50 chùa tô sáng chùa của chính Idol (slug trang donate).
  slugCuaToi: () => donate.profile?.slug || null,
});
donate.topChua = () => chua.topChoDonate();
chua.on("bxh", () => donate.broadcast());
chua.on("su-phu", (v) => io.emit("chua-su-phu", v)); // Bảng điều khiển nổi: lời hứa chờ làm
// Bảng thả tim của Chùa (07-11-2026): lấy cả Top 20 + tổng tim + mục tiêu như BXH thả tim.
chua.layTim = () => likeLeaderboard.getState(20);
likeLeaderboard.on("update", () => chua.doiTim());
tinhNang.on("doi", () => chua.broadcast());
process.on("exit", () => chua.close());
// Gói Tính năng nâng cao vừa mở / đổi tài khoản: trang cài vẽ lại khoá.
tinhNang.on("doi", () => io.emit("vao-phong", vaoPhong.getState()));
require("./quyen-khung").on("doi", () => io.emit("vao-phong", vaoPhong.getState()));
// Quyền vừa đổi (dùng thử, mua xong): trang OBS hiện / ẩn hủ ngay.
tinhNang.on("doi", () => {
  lopPhu.phatNgay();
  io.emit("vong-quay", vongQuay.getState());
  // Mẫu BXH Rồng Vàng vừa mua xong: trang OBS đổi ngay, không chờ lượt tim sau.
  likeLeaderboard.broadcast();
});
likeLeaderboard.duocDung = (ma) => tinhNang.duocDung(ma);
// Tổng quà ghi xuống đĩa có hãm nhịp; tắt app thì ghi nốt phần đang chờ.
process.on("exit", () => lopPhu.xaHet());
// Sổ buổi của Vào phòng dự phòng (ai đã thấy trong buổi): ghi nốt khi tắt app, để mở lại giữa buổi không chào lại họ.
process.on("exit", () => {
  clearTimeout(vaoPhong.henGhiSoBuoi);
  vaoPhong.ghiSoBuoiNgay();
});

// Nhập file cấu hình hay khôi phục từ đám mây ghi thẳng vào settings. Hai thứ
// đang sống trong bộ nhớ phải đọc lại ngay, nếu không bảng trên OBS vẫn chạy
// cấu hình cũ cho tới lần mở app sau.
settingsIo.datSauKhiNhap(() => {
  const cfg = loadConfig();
  if (cfg) likeLeaderboard.setConfig(cfg);
  lopPhu.napLai();
  vongQuay.napLai();
  troChoi.napLai();
  vaoPhong.napLai();
});

if (config.TRUST_PROXY) app.set("trust proxy", 1);
// 1 MB (15-10-2026): ảnh mã QR ngân hàng của partner đi qua đây dạng data URL
// (~100–400 KB) — mặc định 100 KB của express trả 413.
app.use("/api/hu-qua-ai", express.json({ limit: "18mb" }));
// Đường của Studio (server/studio) do bộ đọc JSON 30 MB riêng của nó đọc —
// bỏ qua ở đây để tệp dataURL tới 20 MB không bị chặn 413 bởi giới hạn 1 MB.
app.use((req, res, next) => {
  if (laDuongStudio(req.path)) return next();
  express.json({ limit: "1mb" })(req, res, next);
});

// Đuôi ".live" ở cuối mọi URL dán vào OBS.
//
// Bộ lọc liên kết của TikTok nhìn một địa chỉ như .../gumballz/hieuung1 mà
// không thấy phần đuôi quen thuộc thì chặn. Nên mọi URL app đưa ra để chép đều
// kết thúc bằng ".live" — nó chỉ là một cái đuôi cho đẹp mặt bộ lọc, không phải
// một route riêng.
//
// Cắt ngay tại cửa vào, TRƯỚC mọi route: bên dưới không nơi nào phải biết tới nó
// cả. Và vì cắt chứ không đổi, những Browser Source đã dán URL cũ (không có
// đuôi) vẫn chạy y nguyên sau khi cập nhật — không ai phải đi sửa lại OBS.
const URL_SUFFIX = ".live";
app.use((req, _res, next) => {
  const cut = req.url.indexOf("?");
  const pathname = cut === -1 ? req.url : req.url.slice(0, cut);
  if (pathname.endsWith(URL_SUFFIX)) {
    req.url = pathname.slice(0, -URL_SUFFIX.length) + (cut === -1 ? "" : req.url.slice(cut));
  }
  next();
});

const publicDir = (...parts) => express.static(path.join(__dirname, "..", ...parts));

// Service worker giữ cho Browser Source sống qua một lần OBS mở trước app —
// xem server/trang-obs.js. Phải nằm ở gốc để được quyền trên cả "/", và phải
// đứng TRƯỚC lớp kích hoạt: trình duyệt không cài một service worker mà yêu cầu
// tải nó bị chuyển hướng. "no-cache" để OBS luôn hỏi lại xem có bản mới không.
app.get("/sw-overlay.js", (_req, res) => {
  res.set("Cache-Control", "no-cache");
  res.sendFile(path.join(__dirname, "..", "public", "overlay", "sw.js"));
});

// "Có phải GumballZ Live thật đang nghe cổng này không?" — trang chờ của tiến trình
// giữ chỗ (server/giu-cho.js) hỏi câu này mỗi 1,5 giây, thấy "gumballz-live" là tự
// nạp lại thành overlay thật. Đứng TRƯỚC lớp kích hoạt: máy chưa kích hoạt thì
// trang chờ vẫn phải biết app đã lên, rồi lớp kích hoạt trả trang chờ của nó.
app.get("/__gumballz/song", (_req, res) => {
  res.set("Cache-Control", "no-store").json({ app: "gumballz-live" });
});

// --- Kích hoạt --------------------------------------------------------------
//
// Đặt TRƯỚC cả phần mở công khai, vì overlay cũng phải dừng: một bản chưa kích
// hoạt mà vẫn bắn được video lên OBS thì lớp kích hoạt này chẳng có nghĩa gì.
//
// Quyết định cho phép hay không được chốt một lần lúc khởi động — xem
// server/license.js để biết vì sao không xét lại theo từng yêu cầu.
app.use("/kich-hoat", publicDir("public", "kich-hoat"));

const MO_KHI_CHUA_KICH_HOAT = [
  "/kich-hoat", // trang kích hoạt
  "/shared", // logo và theme cho trang đó
  "/api/license", // nhập key, và chỉ có đường này mới gỡ được chặn
  // Cửa sổ cập nhật phải mở được ngay cả khi app chưa kích hoạt: một bản mới có
  // thể chính là thứ sửa được lý do khiến máy đó không kích hoạt nổi.
  "/cap-nhat",
  "/api/cap-nhat",
  // Trang loa nạp một lần lúc app khởi động. Chặn nó ở đây nghĩa là máy nào
  // kích hoạt SAU khi mở app sẽ câm tiếng cho tới lần mở lại — mà bản thân
  // trang thì không phát gì cho tới khi server bảo nó phát, và đường bảo nó
  // (/api/sounds/:id/bam) vẫn nằm sau lớp kích hoạt.
  "/loa-may",
];

app.use((req, res, next) => {
  if (license.dangChoPhep()) return next();
  if (MO_KHI_CHUA_KICH_HOAT.some((tien) => req.path.startsWith(tien))) return next();

  // Gọi API thì trả mã lỗi kèm cờ, để giao diện phân biệt "chưa kích hoạt" với
  // mọi thứ khác và đưa người dùng tới đúng chỗ.
  if (req.path.startsWith("/api/")) {
    return res.status(402).json({ error: "Ứng dụng chưa được kích hoạt.", chuaKichHoat: true });
  }
  // Trang dán vào OBS thì KHÔNG chuyển sang /kich-hoat: Browser Source sẽ đứng
  // luôn ở trang đăng nhập — hiện nguyên lên sóng — và kích hoạt xong cũng
  // không tự quay về. Trả trang chờ trong suốt, nó tự nạp lại cho tới khi app
  // được kích hoạt.
  if (trangObs.laTrangObs(req.path)) {
    return res.status(503).set("Cache-Control", "no-store").type("html").send(trangObs.TRANG_CHO);
  }
  res.redirect("/kich-hoat/");
});

// Tài nguyên kín (20-10-2026): ảnh / video / SVGA đóng sẵn nằm trong bộ cài ở
// dạng mã hoá; giải mã tại đây, đúng đường dẫn cũ. Đứng SAU lớp kích hoạt và
// TRƯỚC mọi express.static — xem server/tai-nguyen-kin.js.
app.use(require("./tai-nguyen-kin").middleware);

// --- Mở công khai -----------------------------------------------------------
// OBS Browser Source không đăng nhập được, nên mọi thứ một overlay cần phải
// nằm ngoài lớp xác thực: trang overlay, script của nó, bảng thả tim, tài
// nguyên dùng chung và file video mà thẻ <video> tải về.
app.use("/uploads", express.static(paths.UPLOADS_DIR));
const huQuaAi = require("./routes/hu-qua-ai");
app.use("/hu-qua-ai/anh", express.static(huQuaAi.THU_MUC, { index: false, dotfiles: "deny" }));
app.use("/overlay-assets", publicDir("public", "overlay"));
app.use("/shared", publicDir("public", "shared"));
app.use("/likeboard", publicDir("public", "likeboard"));
app.use("/login-assets", publicDir("public", "login"));

// Cửa sổ cập nhật cũng nằm ngoài lớp đăng nhập, vì nó bật lên TRƯỚC khi người
// dùng kịp đăng nhập — và vì thứ duy nhất nó làm được là cập nhật chính app
// này. Các đường bấm (POST) vẫn chỉ nhận lệnh từ chính máy đang chạy app; xem
// chiMayNay() trong routes/cap-nhat.js.
// Cửa sổ loa: một trang ẩn do chính app mở, phát tiếng ra loa máy này. Ngoài
// lớp đăng nhập vì nó được nạp lúc app vừa khởi động, trước khi ai kịp đăng
// nhập — và vì nó không làm gì khác ngoài việc kêu.
app.use("/loa-may", publicDir("public", "loa-may"));

app.use("/cap-nhat", publicDir("public", "cap-nhat"));
app.use("/api/cap-nhat", capNhatRouter);
app.use("/overlay", overlayRouter);
app.use("/donate-overlay", publicDir("public", "donate-overlay"));
app.get("/gumballz/donate", (_req, res) => res.sendFile(path.join(__dirname, "..", "public", "donate-overlay", "index.html")));
// Chùa Công Đức: lớp phủ riêng (bảng công đức, tiến độ chùa, hiệu ứng lên danh hiệu / nâng cấp) — ngoài lớp đăng nhập.
// Ảnh Idol trên chùa + giọng đọc quà cho lớp phủ chua.live (06-11-2026): nằm TRƯỚC lớp đăng nhập — nguồn Browser của OBS
// không có cookie, máy đặt ADMIN_PASSWORD (điều khiển từ xa) thì /api/chua/* trả 401 → mất ảnh, mất giọng.
app.get("/chua-overlay/anh", (_req, res) => { try { const { type, body } = chua.anhTep(); res.set("Cache-Control", "no-store").type(type).send(body); } catch (error) { res.status(error.status || 404).end(); } });
app.get("/chua-overlay/tieng-qua", async (req, res) => {
  try { const mp3 = await chua.tiengQua(req.query || {}); res.set("Cache-Control", "no-store").type("audio/mpeg").send(mp3); }
  catch (error) { res.status(error.status >= 400 && error.status < 600 ? error.status : 502).json({ error: error.message || "Chưa có giọng đọc." }); }
});
app.use("/chua-overlay", publicDir("public", "chua-overlay"));
app.get("/gumballz/chua", (_req, res) => res.sendFile(path.join(__dirname, "..", "public", "chua-overlay", "index.html")));

// Bảng thả tim cũng vào chung một họ URL cho đồng bộ: /gumballz/taptap.
// Đứng TRƯỚC bộ định tuyến theo đuôi overlay, nếu không "taptap" sẽ bị nó nhận
// rồi trả 404 vì không có overlay nào mang đuôi đó.
// Trả thẳng trang, không đẩy qua một lần chuyển hướng: đây là URL người dùng
// dán vào OBS, và một Browser Source chỉ nên phải đi đúng một chặng.
//
// Từ 27-09-2026 trang này là LỚP PHỦ MÀN HÌNH: bảng thả tim và bảng quà tặng
// trên cùng một trang, mỗi khối một chỗ — xem server/lop-phu.js. Đường chính
// thức mới là /gumballz/lopphu; đường cũ /gumballz/likeboard trả ĐÚNG trang
// đó, nên Browser Source đã dán từ trước tự có thêm bảng quà mà không ai phải
// sửa OBS.
const TRANG_LOP_PHU = path.join(__dirname, "..", "public", "likeboard", "index.html");
app.get(["/gumballz/lopphu", "/gumballz/likeboard"], (_req, res) => res.sendFile(TRANG_LOP_PHU));
// Vòng quay may mắn: trang OBS riêng (một Browser Source riêng, đặt đâu tuỳ
// người dùng), tài nguyên ở /vong-quay — cùng nằm ngoài lớp đăng nhập.
app.use("/vong-quay", publicDir("public", "vong-quay"));
const TRANG_VONG_QUAY = path.join(__dirname, "..", "public", "vong-quay", "index.html");
app.get("/gumballz/vongquay", (_req, res) => res.sendFile(TRANG_VONG_QUAY));
// Trò chơi: một trang OBS cho mọi trò, chọn trò bằng ?id= — ngoài lớp đăng nhập như mọi trang OBS.
app.use("/tro-choi", publicDir("public", "tro-choi"));
const TRANG_TRO_CHOI = path.join(__dirname, "..", "public", "tro-choi", "index.html");
app.get("/gumballz/trochoi", (_req, res) => res.sendFile(TRANG_TRO_CHOI));
// Hiệu ứng vào phòng: lớp phủ riêng + tài nguyên (khung SVGA, thư viện SVGA
// player) + đường tải hộ ảnh đại diện TikTok — cùng nằm ngoài lớp đăng nhập.
app.use("/vao-phong/khung", require("./quyen-khung").chanTep(id => require("./cloud").duocDungKhung(id)));
app.use("/vao-phong", publicDir("public", "vao-phong"));
const TRANG_VAO_PHONG = path.join(__dirname, "..", "public", "vao-phong", "index.html");
app.get("/gumballz/vaophong", (_req, res) => res.sendFile(TRANG_VAO_PHONG));
app.use("/anh-ngoai", createAnhNgoaiRouter());
// Khung vinh danh: trang OBS + khung (ngoài lớp đăng nhập, như mọi trang OBS).
app.use("/vinh-danh", publicDir("public", "vinh-danh"));
const TRANG_VINH_DANH = path.join(__dirname, "..", "public", "vinh-danh", "index.html");
app.get("/gumballz/vinhdanh", (_req, res) => res.sendFile(TRANG_VINH_DANH));

// Đường chính thức để dán overlay vào OBS. Cũng nằm ngoài lớp đăng nhập, vì
// Browser Source của OBS không đăng nhập được.
app.use("/gumballz", overlayRouter.slugRouter);

// GumballZ Studio (gộp in-process, 10-12-2026): màn dựng FX + lớp phủ /fx + API /api/bo… —
// chạy cùng cổng Live, Socket.IO riêng "/fx-socket.io". Đứng TRƯỚC requireAuth như các
// publicDir trên: OBS Browser Source không đăng nhập được, và Studio vốn không qua lớp
// đăng nhập của Live; lớp kích hoạt (license) đứng TRƯỚC nên Studio chỉ mở khi Live đã kích hoạt.
mountStudio({ app, server, port: config.PORT });

app.use(createAuthRouter());

// --- Yêu cầu đăng nhập ------------------------------------------------------
// Từ đây trở xuống là các mặt điều khiển: upload/xoá video, sửa luật, bắn video
// lên livestream, bật Chrome đọc TikTok.
app.use(requireAuth);

// Ảnh nền để xem trước clip hiệu ứng.
//
// Clip hiệu ứng gần như luôn có nền trong suốt, nên xem nó trên ô ca-rô thì
// không biết trên sóng nó sẽ ra sao. Đặt một ảnh chụp màn hình LIVE thật vào
// thư mục dữ liệu là mọi ô xem trước hiện đúng bối cảnh nó sẽ chạy.
//
// Để trong thư mục dữ liệu chứ không nhét vào app: người dùng đổi ảnh nền lúc
// nào cũng được, không phải chờ bản cập nhật.
const PREVIEW_BG_NAMES = ["preview-bg.png", "preview-bg.jpg", "preview-bg.jpeg", "preview-bg.webp"];
app.get("/preview-bg", (_req, res) => {
  for (const name of PREVIEW_BG_NAMES) {
    const file = path.join(paths.DATA_DIR, name);
    if (fs.existsSync(file)) return res.sendFile(file);
  }
  // Không có ảnh riêng thì để CSS dùng lớp nền dự phòng của nó.
  res.status(404).end();
});

app.use("/admin", publicDir("public", "admin"));
app.use("/deck", publicDir("public", "deck"));
app.use("/likeboard-admin", publicDir("public", "likeboard-admin"));
app.use("/donate-admin", publicDir("public", "donate-admin"));
app.use("/chua-admin", publicDir("public", "chua-admin"));
// GumballZ Studio (10-11-2026, chủ): trang giới thiệu app tự thiết kế hiệu ứng — chưa phát hành, nút tải "Sắp ra mắt".
app.use("/gumballz-studio", publicDir("public", "gumballz-studio"));
// Trang cài Vòng quay riêng của bản đầu đã gộp vào Tính năng nâng cao (04-10-2026):
// đường cũ chuyển về đúng mục; thư mục chỉ còn CSS + JS mà trang đó nạp.
app.get(["/vong-quay-admin", "/vong-quay-admin/"], (_req, res) => res.redirect("/likeboard-admin/#vongquay"));
app.use("/vong-quay-admin", publicDir("public", "vong-quay-admin"));
// Trang cài riêng của bản đầu đã gộp vào Tính năng nâng cao (08-10-2026): đường
// cũ chuyển về đúng mục; thư mục chỉ còn JS + CSS mà mục đó nạp.
app.get(["/vao-phong-admin", "/vao-phong-admin/"], (_req, res) => res.redirect("/likeboard-admin/#vaophong"));
app.use("/vao-phong-admin", publicDir("public", "vao-phong-admin"));
app.use("/vinh-danh-admin", publicDir("public", "vinh-danh-admin"));
app.use("/tro-choi-admin", publicDir("public", "tro-choi-admin"));
app.use("/thiet-lap-nhanh", publicDir("public", "thiet-lap-nhanh")); // 23-11-2026: cài một lượt mọi thứ miễn phí

app.use("/api/videos", videosRouter);
app.use("/api/triggers", triggersRouter);
app.use("/api/connection", createConnectionRouter(tiktokConnection, triggerEngine, giftLog, lopPhu, vongQuay, troChoi));
app.use("/api/deck", createDeckRouter(triggerEngine, io));
app.use("/api/sounds", createSoundsRouter(triggerEngine, io));
app.use("/api/channels", channelsRouter);
app.use("/api/controls", createControlsRouter(triggerEngine, tiktokConnection, giftLog));
app.use("/api/gifts", giftsRouter);
// Nhờ tiến trình chính mở/đưa ra trước một cửa sổ app. Nằm sau lớp đăng nhập vì
// mọi trang gọi tới nó đều đã ở sau lớp đó rồi.
app.use("/api/cua-so", cuaSoRouter);
app.use("/api/obs", obsRouter);
app.use("/api/likeboard", createLikeboardRouter(likeLeaderboard));
app.use("/api/lop-phu", createLopPhuRouter(lopPhu));
app.use("/api/hu-qua-ai", huQuaAi.createHuQuaAiRouter());
app.use("/api/vong-quay", createVongQuayRouter(vongQuay));
app.use("/api/tro-choi", troChoiFx.createTroChoiRouter(troChoi));
app.use("/api/vinh-danh", require("./routes/vinh-danh").createVinhDanhRouter(vinhDanh));
app.use("/api/vao-phong", createVaoPhongRouter(vaoPhong));
app.use("/api/license", require("./routes/license").createLicenseRouter());
app.use("/api/tinh-nang", createTinhNangRouter(tinhNang));
// Nằm SAU requireAuth: file xuất ra chứa toàn bộ cấu hình hiệu ứng, và nhập vào
// thì ghi đè sạch thiết lập đang có.
app.use("/api/settings", createSettingsIoRouter(triggerEngine, io));
// Cũng nằm sau requireAuth: khôi phục thì ghi đè sạch thiết lập đang có.
// (Các đường sao lưu / cửa hàng trong này cần tài khoản đám mây — giờ không còn
// đường đăng nhập nữa nên chúng báo chưa khả dụng cho tới khi có hệ tài khoản mới.)
app.use("/api/cloud", createCloudRouter(io, { vaoPhong }));
// Cửa GumballZ Studio (đã gộp in-process, cùng cổng Live) + chợ hiệu ứng FX. Sau requireAuth: tiêu KC và ghi tệp xuống đĩa.
app.use("/api/studio-fx", require("./routes/studio-fx").createStudioFxRouter(io));
app.use("/api/donate", require("./routes/donate")(donate, require("./tiktok-avatar").layAnhTiktok));
app.use("/api/chua", require("./routes/chua")(chua));
// GIẢ LẬP buổi live để kiểm thử đầu-cuối trên máy dev (06-11-2026): CHỈ có khi chạy với GUMBALLZ_GIA_LAP=1 — bản cài của khách
// không bao giờ có. Đẩy sự kiện vào ĐÚNG chỗ kết nối TikTok thật đẩy: {kenh: "event" | "binh-luan" | "chu-phong", ...dữ liệu}.
if (process.env.GUMBALLZ_GIA_LAP === "1") {
  console.log("  ⚠ GUMBALLZ_GIA_LAP=1: bật /api/gia-lap/su-kien (chỉ dùng kiểm thử)");
  app.post("/api/gia-lap/su-kien", (req, res) => {
    const { kenh = "event", ...du } = req.body || {};
    if (!["event", "binh-luan", "chu-phong"].includes(kenh)) return res.status(400).json({ error: "kenh không hợp lệ" });
    tiktokConnection.emit(kenh, du);
    res.json({ ok: true });
  });
}

app.get("/", (_req, res) => res.redirect("/admin/"));

// Nhật ký quà chỉ bị xoá ở HAI chỗ, và không chỗ nào là một cú rớt mạng:
//
//   • người dùng tự bấm Ngắt kết nối  -> xoá ngay
//   • buổi live mới bắt đầu           -> xoá (xem giftLog.startSession)
//
// "waiting" và "disconnected" chỉ ĐÁNH DẤU là buổi đã khép lại. Hai trạng thái
// đó vừa là "hết sóng" vừa là "vừa rớt một nhịp" — không phân biệt được, mà xoá
// nhầm giữa buổi live thì người vận hành thấy quà biến mất và không hiểu vì sao.
const SESSION_FINISHED = new Set(["waiting", "disconnected"]);

tiktokConnection.on("status", (status) => {
  io.emit("connection-status", status);
  // Mac: giữ app thức (chặn App Nap) suốt lúc kết nối/live — xem chong-ngu-mac.js.
  try {
    require("./chong-ngu-mac").theoTrangThai(status?.status);
  } catch {}
  if (SESSION_FINISHED.has(status?.status)) giftLog.finishSession();
  if (status?.status === "idle") giftLog.endSession("người dùng ngắt kết nối");
});

tiktokConnection.on("session-start", () => {
  triggerEngine.resetSession();
  // Vào phòng của kênh khác là buổi live khác; vào lại đúng kênh cũ sau khi kết
  // nối lại thì nhật ký được giữ nguyên.
  giftLog.startSession(tiktokConnection.getStatus()?.username || null);
  // Bảng quà tự về 0 khi đây là buổi live khác (đổi kênh, hay phòng đã im quá
  // lâu) — nối lại sau một lần rớt thì giữ nguyên. Xem batDauPhien().
  lopPhu.batDauPhien(tiktokConnection.getStatus()?.username || null);
  vinhDanh.batDauPhien();
});

// The gift catalogue fills itself the moment a LIVE page hands over its gift
// list; the admin page listens so a rule editor left open picks it up.
tiktokConnection.on("gifts-updated", (info) => io.emit("gifts-updated", info));

// The leaderboard is not cleared on disconnect or on reconnect any more. A drop
// lasting seconds should not wipe the tallies of viewers who never went
// anywhere, and "session-start" fires on every successful connect, reconnects
// included — so it cannot mark a new stream either. The board expires itself
// instead: each viewer is dropped after 20 minutes away, and a room silent for
// that long is treated as a new session on the next like.
setInterval(() => {
  likeLeaderboard.sweep();
  // Buổi live dài mà ít quà vẫn là buổi đang sống — đừng để lần nối lại kế
  // tiếp tưởng là buổi mới rồi xoá bảng quà.
  const trangThai = tiktokConnection.getStatus()?.status;
  if (trangThai === "connected") {
    lopPhu.conSong();
    vinhDanh.conSong();
  }
  // Không còn trong phòng (hết sóng, đang chờ kênh lên sóng…) quá 15 phút:
  // bảng quà, hủ và top về trống ngay, đừng chiếu số của buổi trước tới tận
  // lần kết nối sau. "reconnecting" là còn trong buổi — để yên.
  else if (trangThai !== "reconnecting") lopPhu.hetPhienNeuIm();
}, 60 * 1000);

// Tin giữa chuỗi combo: chỉ bộ máy hiệu ứng nghe (chạy ngay, không chờ tin
// chót) — không vào nhật ký, hủ quà hay bảng quà. Xem buocCombo().
tiktokConnection.on("combo-buoc", (evt) => {
  triggerEngine.tagEvent(evt);
  triggerEngine.buocCombo(evt);
  // Trò chơi Hủ quà, chế độ chuyên nghiệp: mở cửa sổ quà gọi / giữ chỗ combo.
  lopPhu.nhanComboBuoc(evt);
  // Trò chơi: cộng giờ theo từng món của chuỗi, không chờ tin chót.
  try { troChoi.nhanComboBuoc(evt); } catch (err) { console.error("[combo-buoc] troChoi:", err); ghiLoiSuKien("troChoi", evt, err); }
});

tiktokConnection.on("event", (evt) => {
  // Đánh số trước khi phát ra: nhật ký quà ở Bảng điều khiển nối dòng của nó với
  // clip mà sự kiện này bắn ra bằng đúng con số này.
  // Mỗi bước chạy riêng (26-10-2026): trước đây một bước ném lỗi là mọi bước
  // SAU nó bỏ qua món quà — hiệu ứng lỗi thì hũ quà, sổ xu, vòng quay cũng mất.
  const buoc = (ten, fn) => {
    try {
      fn();
    } catch (err) {
      console.error(`[event] ${ten}:`, err);
      ghiLoiSuKien(ten, evt, err);
    }
  };
  buoc("tag", () => triggerEngine.tagEvent(evt));
  buoc("io", () => io.emit("live-event", evt)); // for admin activity log
  buoc("giftLog", () => giftLog.add(evt));
  buoc("trigger", () => triggerEngine.handleEvent(evt));
  // Quà thật (không phải bắn thử) → sổ xu Top 1–4. tagEvent đã điền meta.diamonds.
  if (evt.type === "gift" && !evt.meta?.thu) {
    const m = evt.meta || {};
    buoc("soXu", () => soXu.cong({ userId: m.userId, id: m.uniqueId, ten: evt.user, avatar: m.avatar, xu: (Number(m.diamonds) || 0) * Math.max(1, Number(m.repeatCount) || 1) }));
    // Chùa Công Đức: chỉ đẩy vào hàng đợi trong RAM — gửi web là việc của nhịp nền 5 giây.
    buoc("chua", () => chua.nhanQua(evt));
  }
  if (evt.type === "like") { buoc("like", () => likeLeaderboard.handleLike(evt)); buoc("chuaTim", () => chua.nhanTim(evt)); }
  // Chùa: follow / chia sẻ → thả đèn hoa đăng (06-11-2026).
  if (evt.type === "follow" || evt.type === "share") buoc("chuaDen", () => chua.nhanSuKien(evt));
  buoc("lopPhu", () => lopPhu.nhanSuKien(evt));
  buoc("vongQuay", () => vongQuay.nhanSuKien(evt));
  buoc("troChoi", () => troChoi.nhanSuKien(evt));
  buoc("vinhDanh", () => vinhDanh.nhanSuKien(evt));
});

// Lỗi trong chuỗi xử lý sự kiện → data/nhat-ky-qua.jsonl, cạnh sổ quà, để tra
// sau buổi live (console của bản cài không ra đâu cả).
function ghiLoiSuKien(buoc, evt, err) {
  try {
    const fs = require("node:fs");
    const tep = path.join(require("./paths").DATA_DIR, "nhat-ky-qua.jsonl");
    fs.appendFileSync(tep, JSON.stringify({ luc: new Date().toISOString(), loi: buoc, loai: evt?.type, nguoi: evt?.user, qua: evt?.meta?.giftId, chiTiet: String(err?.stack || err).slice(0, 600) }) + "\n");
  } catch {}
}

likeLeaderboard.on("update", (state) => io.emit("likeboard", state));
// Which viewer earns a "Vua Tap Tap" card, and when, is decided here rather
// than in the overlay: the OBS page and the preview in the admin page would
// otherwise each pick their own moments and drift apart.
likeLeaderboard.on("card", (card) => io.emit("likeboard-card", card));
// Chùa (07-11-2026): cùng thẻ combo "thả tim liên tục" của BXH thả tim (máy chủ đã tính chuỗi + giãn nhịp) → thẻ combo gõ mõ.
likeLeaderboard.on("card", (card) => { try { chua.nhanComboTim(card); } catch {} });
// Trang lớp phủ trong OBS không gọi được API (không đăng nhập được) — cấu hình
// và tổng quà tới nó bằng đường này, như mọi thứ khác của overlay.
lopPhu.on("update", (state) => io.emit("lop-phu", state));
// Hủ quà: từng món một (để trang OBS thả viên và hiện thanh báo), và cả hủ khi
// đổ hủ / bắt đầu buổi mới.
lopPhu.on("hu", (mon) => io.emit("hu-qua", mon));
lopPhu.on("hu-du", (hu) => io.emit("hu-qua-du", hu));
lopPhu.on("hu-tro-choi", (tc) => io.emit("hu-tro-choi", tc));
vongQuay.on("update", (st) => io.emit("vong-quay", st));
vongQuay.on("quay", (lan) => io.emit("vong-quay-quay", lan));
vongQuay.on("lich-su", (ds) => io.emit("vong-quay-lich-su", ds));
vongQuay.on("ket-thuc", () => io.emit("vong-quay-ket-thuc"));
// Ba kênh này phát ĐỒNG BỘ từ giữa bộ xử lý tin quà / tim / bình luận
// (theoDoiCapTimDoi trong browser-connection), nên lỗi ở đây mà để lọt ra thì
// món quà đang xử lý bị rơi theo (26-10-2026). Nuốt lỗi tại chỗ, ghi lại.
const anToan = (ten, fn) => (x) => {
  try {
    fn(x);
  } catch (err) {
    console.error(`[${ten}]`, err);
    ghiLoiSuKien(ten, { type: ten, user: x?.nx?.ten || x?.ten }, err);
  }
};
tiktokConnection.on("member", anToan("member", (nx) => vaoPhong.nhanVaoPhong(nx)));
// Nhận vào phòng dự phòng (28-11-2026): người TikTok không báo vào phòng — đoán qua danh sách online + lần tương tác đầu.
tiktokConnection.on("online", anToan("vao-phong-online", (x) => vaoPhong.nhanOnline(x)));
tiktokConnection.on("danh-sach", anToan("vao-phong-danh-sach", (x) => vaoPhong.nhanDanhSach(x)));
// Trạng thái danh sách người xem đầy đủ cho mục "Người vừa vào phòng" (dang-dung | chua-dang-nhap | loi).
tiktokConnection.on("danh-sach-trang-thai", (tt) => io.emit("vao-phong-danh-sach", tt));
// Đọc dải "… joined" trên màn hình TikTok LIVE Studio (30-11-2026, chỉ Windows) — xem VaoPhong.docStudio — cuối server/vao-phong.js.
const { DocStudio, taoBoDoTen } = VaoPhong.docStudio;
const docStudio = new DocStudio({ timNguoi: taoBoDoTen(() => tiktokConnection.dsNguoiXemGanDay()) });
docStudio.on("vao", anToan("vao-phong-studio", (nx) => vaoPhong.nhanTuStudio(nx)));
docStudio.on("trang-thai", (tt) => io.emit("vao-phong-studio", tt));
// Đọc GÓI MẠNG của LIVE Studio (01-12-2026) — VaoPhong.docGoiStudio cuối server/vao-phong.js; cachDocStudio "goi"
// thay cho chụp màn hình. Khung Studio đi vào cùng đường khung web (tiktokConnection.nhanKhungStudio, lọc cùng phòng).
const { DocGoiStudio, datBienStudio } = VaoPhong.docGoiStudio;
const docGoiStudio = new DocGoiStudio({ thuGiai: (b64) => tiktokConnection.constructor.laKhungTin(b64) });
docGoiStudio.on("khung", (b64, kieu) => tiktokConnection.nhanKhungStudio?.(b64, kieu).catch?.(() => {}));
// Trạng thái cho trang cài đặt: tat | cho-studio (cổng chưa mở) | da-noi (đã nối, chưa có tin phòng này) | dang-doc.
let trangThaiGoiStudio = "tat";
const baoGoiStudio = () => {
  let tt = docGoiStudio.trangThai;
  if (tt === "da-noi" && Date.now() - (tiktokConnection.lucTinStudio || 0) < 90_000) tt = "dang-doc";
  if (tt === trangThaiGoiStudio) return;
  trangThaiGoiStudio = tt;
  io.emit("vao-phong-studio-goi", tt);
};
setInterval(baoGoiStudio, 5000).unref?.();
// Biến môi trường cho Studio: đặt khi chọn "goi", xoá khi bỏ. Giá trị đầu = biến đang có (tiến trình app thừa hưởng
// biến cấp tài khoản lúc mở) → máy sạch để mặc định không chạy PowerShell; máy còn sót biến thì tự dọn. Chạy TUẦN TỰ
// (đổi Gói ↔ Chụp nhanh không sinh nhiều PowerShell đè nhau); xong một lượt thì so lại với cấu hình mới nhất.
let bienStudioDaDat = process.env.DEVTOOLS_MCP === "1" && process.env.PLAYWRIGHT_CDP_PORT === String(VaoPhong.docGoiStudio.CONG);
let dangDatBien = false;
const apBienStudio = async () => {
  if (dangDatBien) return;
  const muon = vaoPhong.config.cachDocStudio === "goi";
  if (muon === bienStudioDaDat) return;
  dangDatBien = true;
  try {
    if (await datBienStudio(muon)) bienStudioDaDat = muon;
  } finally {
    dangDatBien = false;
  }
  if ((vaoPhong.config.cachDocStudio === "goi") !== bienStudioDaDat) setTimeout(apBienStudio, 1000).unref?.();
};
const canDocStudio = () => {
  const st = tiktokConnection.getStatus()?.status;
  const c = vaoPhong.config;
  const goi = c.cachDocStudio === "goi";
  apBienStudio().catch(() => {});
  const bat = c.bat && c.docStudio !== false && c.chaoDuPhong !== false;
  // Gói mạng: chạy SUỐT (kể cả trước khi live / lúc app nối lại) — kênh tin Studio mở lúc bấm Phát, nối muộn là lỡ.
  // nhanKhungStudio tự bỏ khung khi app chưa nối / khác phòng.
  if (goi && bat) docGoiStudio.batDau();
  else docGoiStudio.dung();
  // Chụp màn hình: như cũ; ở chế độ gói thì chỉ làm DỰ PHÒNG khi chưa nối được cổng Studio (vừa chọn gói, Studio chưa
  // mở lại) — đã nối thì tắt để không đếm hai lần.
  const ocr = bat && (!goi || docGoiStudio.trangThai !== "da-noi");
  if (st === "connected" && ocr) docStudio.batDau();
  else if (st !== "reconnecting" || !ocr) docStudio.dung();
};
docGoiStudio.on("trang-thai", () => (baoGoiStudio(), canDocStudio()));
tiktokConnection.on("status", () => canDocStudio());
vaoPhong.on("update", () => canDocStudio());
canDocStudio(); // lúc mở app: đã chọn "goi" thì đặt sẵn biến môi trường cho lần mở Studio tới
process.on("exit", () => (docStudio.dung(), docGoiStudio.dung()));
tiktokConnection.on("hoat-dong", anToan("vao-phong-hoat-dong", (x) => vaoPhong.nhanHoatDong(x)));
tiktokConnection.on("member", anToan("vinh-danh", (nx) => vinhDanh.nhanVaoPhong(nx)));
vinhDanh.on("update", (st) => io.emit("vinh-danh", st));
tiktokConnection.on("len-cap-tim-doi", anToan("len-cap", (x) => vaoPhong.nhanLenCap(x)));
tiktokConnection.on("chu-phong", anToan("chu-phong", (cp) => vaoPhong.datChuPhong(cp)));
tiktokConnection.on("chu-phong", anToan("chua-anh", () => chua.broadcast())); // ảnh Idol trên chùa đổi theo ảnh TikTok mới
// Chùa Công Đức: bình luận có mã GBZ1234 → hàng đợi xác minh ID TikTok (chỉ push mảng; gửi web ở nhịp nền 5 giây).
tiktokConnection.on("binh-luan", anToan("chua-xac-minh", (bl) => chua.nhanBinhLuan(bl)));
vaoPhong.on("update", (st) => io.emit("vao-phong", st));
vaoPhong.on("vao", (luot) => io.emit("vao-phong-luot", luot));
// Bảng Top 4 trên trang cài đổi theo quà — gộp, tối đa một lần mỗi 3 giây.
let henTopXu = null;
soXu.on("doi", () => {
  if (henTopXu) return;
  henTopXu = setTimeout(() => {
    henTopXu = null;
    io.emit("vao-phong-top-xu", vaoPhong.topXu());
  }, 3000);
});
// Phòng đông: gộp danh sách "vừa vào phòng" thành một lần phát mỗi giây.
let henGanDay = null;
vaoPhong.on("gan-day", (ds) => {
  if (henGanDay) return;
  henGanDay = setTimeout(() => {
    henGanDay = null;
    io.emit("vao-phong-gan-day", vaoPhong.ganDay);
  }, 1000);
});

// Nguồn tiếng ngoài theo trang (12-10-2026): OBS / TikTok LIVE Studio mở URL
// Vào phòng thì khung xem trước trong app phải im, kẻo hai tiếng lệch nhau
// thành vọng. Mỗi trang tự báo "am-dang-ky" {trang, xemTruoc}; server đếm số
// trang KHÔNG phải xem trước và phát "am-nguon" {vaophong: true/false}.
const trangAm = new Map(); // socket.id -> { trang, xemTruoc }
function baoNguonAm(toi = io) {
  const coNgoai = {};
  for (const v of trangAm.values()) if (!v.xemTruoc) coNgoai[v.trang] = true;
  toi.emit("am-nguon", coNgoai);
}

// Mọi thứ một trang URL (OBS / LIVE Studio) cần để vẽ đúng ngay lần đầu.
function guiTrangThaiTrang(socket) {
  socket.emit("donate-status", { enabled: donate.local.enabled });
  socket.emit("connection-status", tiktokConnection.getStatus());
  socket.emit("likeboard", likeLeaderboard.getState());
  socket.emit("lop-phu", lopPhu.getState());
  socket.emit("hu-qua-du", lopPhu.getHu());
  socket.emit("vong-quay", vongQuay.getState());
  troChoi.guiChoSocket(socket);
  socket.emit("vao-phong", vaoPhong.getState());
  socket.emit("vao-phong-danh-sach", tiktokConnection.getStatus()?.danhSach || null);
  socket.emit("vao-phong-studio", docStudio.trangThai);
  socket.emit("vao-phong-studio-goi", trangThaiGoiStudio);
  socket.emit("vinh-danh", vinhDanh.getState());
  triggerEngine.baoThoiGianQua(socket); // thanh thời gian dưới ô quà đang chạy (12-10-2026)
  baoNguonAm(socket);
}

io.on("connection", (socket) => {
  donate.attachSocket(socket);
  chua.attachSocket(socket);
  socket.emit("connection-status", tiktokConnection.getStatus());
  baoNguonAm(socket);
  socket.on("am-dang-ky", ({ trang, xemTruoc } = {}) => {
    if (typeof trang !== "string" || trang.length > 32) return;
    trangAm.set(socket.id, { trang, xemTruoc: Boolean(xemTruoc) });
    baoNguonAm();
  });
  guiTrangThaiTrang(socket);
  // Trang xin lại trạng thái (14-10-2026). Trang Lớp phủ tạo socket ở tệp ĐẦU
  // (likeboard.js) nhưng nghe "lop-phu" ở tệp CUỐI (lop-phu.js); gói gửi lúc nối
  // tới trong lúc trình duyệt còn tải các tệp giữa thì rơi mất — không ai nghe —
  // và mọi khối không hiện cho tới khi người dùng bật/tắt công tắc (chủ báo: "đầu
  // mỗi phiên live URL không chạy"). Nạp xong hết, trang tự xin lại ở đây.
  socket.on("xin-trang-thai", () => guiTrangThaiTrang(socket));
  // Công tắc chung đi kèm ngay lúc nối máy, để một cửa sổ vừa mở không phải
  // hiện trạng thái mặc định rồi mới giật sang trạng thái thật.
  const controls = triggerEngine.getControls();
  socket.emit("effects-state", { enabled: controls.effectsEnabled });
  socket.emit("pause-state", { paused: controls.paused });
  socket.emit("master-volume", { volume: controls.masterVolume });

  // Kênh mà chính máy này đang mở overlay. Cần nhớ lại vì lúc ngắt kết nối thì
  // socket đã rời hết phòng, không hỏi ngược ra được nữa.
  const joinedOverlays = new Set();
  // Socket này có phải cửa sổ loa không — để lúc nó rời đi thì biết mà dọn.
  let daVaoLoaMay = false;

  // Bao nhiêu trang đang mở một overlay. Hai trang cùng mở nghĩa là mỗi hiệu
  // ứng phát hai lần, chồng cả hình lẫn tiếng — nhìn từ OBS thì rất khó đoán ra,
  // nên app nói thẳng con số.
  // Một cửa sổ tự khai mình là ai, đọc từ User-Agent.
  //
  // Không cố nhận diện cho hoa mỹ: chỉ cần tách được OBS với trình duyệt thường,
  // vì đó đúng là hai câu trả lời khác nhau — "bạn có hai Browser Source" và
  // "bạn quên một tab đang mở".
  const aiDo = (ua) => {
    const u = String(ua || "");
    if (/OBS|CEF/i.test(u)) return "OBS";
    if (/Edg\//.test(u)) return "Edge";
    if (/Chrome\//.test(u)) return "Chrome";
    if (/Firefox\//.test(u)) return "Firefox";
    if (/Electron/i.test(u)) return "Cửa sổ app";
    return "Trình duyệt khác";
  };

  // Khung xem trước trong form luật (10-11-2026): cũng vào phòng overlay để thấy đúng clip, nhưng KHÔNG phải
  // nguồn OBS — không đếm là "đang mở", và chỉ được báo hết clip khi phòng không có nguồn thật nào.
  const nguonThat = (channelId) => {
    let n = 0;
    for (const id of io.sockets.adapter.rooms.get(`overlay:${channelId}`) || []) if (!io.sockets.sockets.get(id)?.data?.xemTruoc) n++;
    return n;
  };
  const baoDuoc = (socket, channelId) => !socket.data?.xemTruoc || nguonThat(channelId) === 0;
  const demCuaSo = (channelId) => {
    const room = io.sockets.adapter.rooms.get(`overlay:${channelId}`);
    const ds = [];
    for (const id of room || []) {
      const s = io.sockets.sockets.get(id);
      if (!s || s.data?.xemTruoc) continue;
      ds.push({
        ten: aiDo(s.handshake.headers["user-agent"]),
        ip: s.handshake.address?.replace("::ffff:", "") || "",
      });
    }
    io.emit("overlay-listeners", {
      channelId: Number(channelId),
      count: ds.length,
      danhSach: ds,
    });
  };

  // Trang quản trị vừa mở: cho nó biết hiện trạng ngay, đừng bắt đợi tới lần
  // có người vào/ra tiếp theo.
  for (const kenh of overlayChannels.list()) demCuaSo(kenh.id);

  socket.on("join-overlay", ({ channelId, xemTruoc } = {}) => {
    if (xemTruoc) socket.data.xemTruoc = true;
    if (channelId) {
      socket.join(`overlay:${channelId}`);
      joinedOverlays.add(channelId);
      demCuaSo(channelId);
      // Dọn tàn dư của lần kết nối trước. Trang overlay không tự tắt khi mất
      // socket, nên một trang vừa nối lại có thể đang chiếu clip mà server
      // không còn biết — xem dongBoOverlay().
      triggerEngine.dongBoOverlay(socket, channelId);
    }
    // Overlay chạy trong OBS thì không đăng nhập được, nên nó không gọi API
    // lấy âm lượng tổng — gửi thẳng qua socket là đường duy nhất tới được nó.
    socket.emit("master-volume", { volume: triggerEngine.getControls().masterVolume });
  });

  // Trang overlay vừa đóng: OBS đổi cảnh, tắt Browser Source, hay trang tự
  // refresh. Nếu đó là trang CUỐI CÙNG của kênh thì clip đang phát không còn
  // chỗ nào để hiện — kết thúc ngay, đừng để hàng đợi đứng bánh và dòng nhật ký
  // sáng đèn cho một hiệu ứng đã biến mất.
  //
  // Phải bắt ở "disconnect" chứ không phải "disconnecting": chỉ tới lúc này
  // socket mới thật sự rời phòng, nên đếm số còn lại mới ra đúng.
  socket.on("disconnect", () => {
    if (trangAm.delete(socket.id)) baoNguonAm();
    // Cửa sổ loa đóng lại (app đang thoát, hoặc trang tự nạp lại): quên hết
    // những tiếng nó đang giữ, nếu không mấy ô đó sáng đèn "đang kêu" mãi.
    if (daVaoLoaMay && (io.sockets.adapter.rooms.get("loa-may")?.size || 0) === 0) {
      triggerEngine.clearSoundsOfChannel(null);
    }
    for (const channelId of joinedOverlays) {
      const room = io.sockets.adapter.rooms.get(`overlay:${channelId}`);
      if (!room || room.size === 0) triggerEngine.onOverlayGone(channelId);
      demCuaSo(channelId);
    }
  });

  // Cửa sổ loa vào phòng. Nó gọi lại mỗi lần nối lại, nên đây cũng là chỗ dọn
  // những tiếng mà bên này còn nhớ về một trang đã chết — xem loaMayVaoLai().
  socket.on("join-loa-may", () => {
    socket.join("loa-may");
    daVaoLoaMay = true;
    triggerEngine.loaMayVaoLai(socket);
  });

  socket.on("playback-duration", ({ channelId, duration, playId } = {}) => {
    if (channelId && baoDuoc(socket, channelId)) triggerEngine.setPlaybackDuration(channelId, duration, playId);
  });

  socket.on("playback-ended", ({ channelId, playId } = {}) => {
    if (channelId && baoDuoc(socket, channelId)) triggerEngine.onPlaybackEnded(channelId, playId);
  });

  // Overlay báo một clip không nạp được / lỗi giải mã / không cho phát (10-11-2026).
  // Chỉ ghi nhật ký — việc nhả hàng đợi thì overlay đã tự báo "playback-ended".
  // Lần sau khách kêu "hiệu ứng cái chạy cái không": đọc data/nhat-ky-qua.jsonl.
  socket.on("playback-loi", (d = {}) => {
    const cat = (v, n = 200) => (v == null ? undefined : String(v).slice(0, n));
    tiktokConnection.ghiSoQua?.({
      phatLoi: cat(d.ly, 40),
      kenhOverlay: Number(d.channelId) || undefined,
      playId: Number(d.playId) || undefined,
      video: cat(d.video),
      ma: d.ma ?? undefined,
      chu: cat(d.chu),
      ten: cat(d.ten, 60),
      readyState: d.readyState ?? undefined,
      networkState: d.networkState ?? undefined,
    });
  });

  // Music / Sound Effect. Tiếng không đi qua hàng đợi của kênh nên nó có cặp
  // báo cáo riêng, khoá theo slotId chứ không theo channelId: một kênh có thể
  // đang kêu năm tiếng cùng lúc, còn một ô thì chỉ giữ đúng một.
  socket.on("sound-duration", ({ slotId, duration, playId } = {}) => {
    if (slotId) triggerEngine.setSoundDuration(slotId, duration, playId);
  });

  socket.on("sound-ended", ({ slotId, playId } = {}) => {
    if (slotId) triggerEngine.onSoundEnded(slotId, playId);
  });
});
// Mở app lên là bắt đầu dò username đã lưu: tới giờ streamer lên sóng thì app
// tự vào phòng, không phải ngồi canh bấm Kết nối.
//
// Hoãn một nhịp rồi mới dò: lúc app vừa mở còn đang dựng cửa sổ và nạp dữ liệu,
// bật Chrome ngay lúc đó làm máy khựng đúng lúc người dùng đang nhìn.
const WATCH_BOOT_DELAY_MS = 10 * 1000;

function startLiveWatch() {
  setTimeout(() => {
    const saved = (settings.get("tiktok_username") || "").trim();
    const on = (settings.get("auto_watch") ?? "0") === "1";

    // Chưa từng đăng nhập TikTok thì đừng dò. Người mới cài app mà cứ mỗi phút
    // bật Chrome ẩn lên rồi báo lỗi thì vừa vô ích vừa khó hiểu — thứ họ cần
    // thấy là nút "Đăng nhập TikTok", không phải một lỗi đỏ lặp lại.
    if (!chromeLauncher.profileHasBeenUsed()) return;

    // Chỉ dò khi đang thật sự rảnh. Người dùng bấm Kết nối tay trong 10 giây
    // đó thì để yên cho họ.
    if (saved && on && tiktokConnection.getStatus().status === "idle") {
      tiktokConnection.startWatch(saved, "Mở app");
    }
  }, WATCH_BOOT_DELAY_MS);
}

// OBS vừa nối: soát Browser Source trỏ vào app mà không có trang nào nối về, rồi
// bảo OBS nạp lại — lớp 3 trong server/trang-obs.js.
//
// Đợi trước khi soát: app vừa tắt một lúc lâu thì socket.io của những trang còn
// sống đã lùi tới ~5 giây (cộng trừ một nửa) giữa hai lần thử, nên soát sớm quá
// sẽ tưởng nhầm trang sống là trang chết.
const CHO_TRANG_NOI_LAI_MS = 10 * 1000;

function kenhCuaDuong(duong) {
  const m = duong.match(/^\/(gumballz|overlay)(?:\/([^/]+))?$/);
  if (!m) return null;
  if (m[1] === "gumballz") return m[2] ? overlayChannels.getBySlug(m[2])?.id ?? null : null;
  return m[2] ? Number(m[2]) : overlayChannels.getDefault()?.id ?? null;
}

// Gói vá ngầm đang chạy (28-11-2026, chủ: "khách vẫn báo lỗi — có phải phải refresh link trong OBS?"): Browser
// Source đang mở giữ JS cũ của trang lớp phủ trong bộ nhớ — app khởi động lại thì socket nối lại nhưng trang KHÔNG
// tải lại. Nên lần đầu nối OBS sau khi chạy một gói vá MỚI (hay bản mới): nạp lại mọi nguồn của app một lần.
function dauBanDangChay() {
  let so = 0;
  try {
    const tt = JSON.parse(fs.readFileSync(path.join(paths.USER_ROOT, "va-ngam", "trang-thai.json"), "utf8"));
    if (tt?.dangThu?.phienBan === PHIEN_BAN_APP) so = Number(tt.dangThu.soVa) || 0;
  } catch {}
  return `${PHIEN_BAN_APP}#${so}`;
}
const KHOA_LAM_MOI_OBS = "obs_da_lam_moi_ban";
const PHIEN_BAN_APP = (() => {
  try {
    return require("../package.json").version;
  } catch {
    return "?";
  }
})();

obs.khiNoiDuoc(() => {
  setTimeout(() => {
    const dau = dauBanDangChay();
    const tatCa = settings.get(KHOA_LAM_MOI_OBS) !== dau;
    trangObs
      .lamMoiTrangChet({
        io,
        obs,
        port: config.PORT,
        tatCa,
        kenhDangBan: (duong) => {
          const id = kenhCuaDuong(duong);
          return id != null && triggerEngine.kenhDangBan(id);
        },
      })
      .then((ds) => {
        if (tatCa) settings.set(KHOA_LAM_MOI_OBS, dau);
        if (ds.length) console.log(`Đã bảo OBS nạp lại Browser Source ${tatCa ? "(bản / gói vá mới " + dau + ")" : "không nối về"}: ${ds.join(", ")}`);
      })
      .catch(() => {
        // OBS vừa tắt, hay bản OBS cũ không có lệnh này — không có gì phải làm.
      });
  }, CHO_TRANG_NOI_LAI_MS);
});

// Khởi động server. Trả về Promise để electron/main.js biết chính xác lúc nào
// cổng đã sẵn sàng rồi mới mở cửa sổ — mở sớm hơn thì cửa sổ hiện trang lỗi
// kết nối thay vì trang quản trị.
// Kiểm tra tài khoản định kỳ. Sáu tiếng một lần là đủ: hạn dùng ngoại tuyến là
// bảy ngày, nên nhịp này chỉ cần đảm bảo một máy có mạng thì gần như luôn ở
// trạng thái vừa xác thực xong.

// Cổng đang bị chiếm: hỏi xem AI đang giữ nó.
//
// Thứ tự dò theo khả năng (xem xacDinhChuCong):
//   1. /__gumballz/song — endpoint mới. Trả {app:"giu-cho"} là tiến trình giữ
//      chỗ của chính app này (server/giu-cho.js); {app:"gumballz-live"} là
//      một bản GumballZ Live đang chạy thật.
//   2. Endpoint CŨ của bản trước khi đổi tên (xem server/tuong-thich-cu.js —
//      file duy nhất còn giữ các định danh cũ). Bản cũ trả giá trị app cũ ở
//      đây. Tiến trình giữ chỗ CŨ (nếu còn) cũng trả {app:"giu-cho"} ở đây —
//      dạng trả lời này chưa kiểm chứng trực tiếp (không còn mã nguồn giu-cho
//      cũ trong repo), mà suy theo tính đối xứng với giu-cho mới: cùng một
//      file, chỉ đổi tiền tố endpoint khi đổi tên. Vì vậy mọi HTTP 200 trên
//      endpoint cũ mà KHÔNG phải giu-cho đều được coi là app cũ đang chạy.
//
// Trả {loai, duongNhuong?} với loai là một trong:
//   "giu-cho"  — giữ chỗ (mới/cũ), nhường được qua POST duongNhuong
//   "app-moi"  — GumballZ Live đang chạy thật
//   "app-cu"   — bản cũ đang chạy thật
//   "la"       — có chương trình lạ nghe cổng (trả lỗi / trả thứ khác)
//   "khong-ai" — không ai trả lời (holder vừa chết, hoặc zombie chỉ giữ cổng)
const TUONG_THICH_CU = require("./tuong-thich-cu.js");
async function xacDinhChuCong() {
  const goc = `http://127.0.0.1:${config.PORT}`;
  try {
    const hoi = await fetch(`${goc}/__gumballz/song`, { signal: AbortSignal.timeout(1200) });
    if (hoi.ok) {
      const ai = await hoi.json().catch(() => null);
      if (ai?.app === TUONG_THICH_CU.APP_GIU_CHO) return { loai: "giu-cho", duongNhuong: "/__gumballz/nhuong" };
      // Mọi JSON 200 khác trên endpoint mới đều là app của mình đang chạy
      // (bản đang chạy trả "gumballz-live"; giữ dạng này cho cả bản sau).
      return { loai: "app-moi" };
    }
    // 404/503: không phải app mới — có thể là app cũ / giu-cho cũ, hỏi tiếp.
  } catch {
    // Không nối được (holder vừa chết...): vẫn hỏi endpoint cũ một lượt, vì
    // holder có thể chỉ chậm trả lời trên endpoint mới.
  }
  try {
    const hoi = await fetch(`${goc}${TUONG_THICH_CU.DUONG_SONG_CU}`, { signal: AbortSignal.timeout(1200) });
    if (hoi.ok) {
      const ai = await hoi.json().catch(() => null);
      if (ai?.app === TUONG_THICH_CU.APP_GIU_CHO) return { loai: "giu-cho", duongNhuong: TUONG_THICH_CU.DUONG_NHUONG_CU };
      return { loai: "app-cu" };
    }
    return { loai: "la" };
  } catch {
    return { loai: "khong-ai" };
  }
}

// Cổng đang bị chiếm: nếu đó là tiến trình giữ chỗ của chính app này
// (server/giu-cho.js — app lần trước thoát hẳn thì để lại nó — hoặc giu-cho
// CŨ của bản trước, dò qua endpoint cũ), bảo nó nhường.
// Trả true khi đã nhường; false khi là chương trình khác, để báo lỗi như cũ.
async function nhuongCong() {
  const chu = await xacDinhChuCong();
  if (chu.loai !== "giu-cho") return false;
  try {
    const goc = `http://127.0.0.1:${config.PORT}`;
    const tra = await fetch(`${goc}${chu.duongNhuong}`, { method: "POST", signal: AbortSignal.timeout(1500) });
    return tra.ok;
  } catch {
    return false;
  }
}

function ngheCong() {
  return new Promise((resolve, reject) => {
    const loi = (err) => {
      server.off("listening", xong);
      reject(err);
    };
    const xong = () => {
      server.off("error", loi);
      resolve();
    };
    server.once("error", loi);
    server.once("listening", xong);
    server.listen(config.PORT, config.HOST);
  });
}

async function moCong() {
  try {
    return await ngheCong();
  } catch (err) {
    if (err?.code !== "EADDRINUSE" || !(await nhuongCong())) {
      // Để electron/main.js quyết định đúng: bản khác đang chạy thì tự thoát
      // êm, chương trình lạ thì hiện hộp thoại — thay vì báo lỗi chung chung.
      if (err?.code === "EADDRINUSE") err.holder = (await xacDinhChuCong().catch(() => ({ loai: "la" }))).loai;
      throw err;
    }
  }
  // Tiến trình giữ chỗ đã nhận lệnh; nó đóng cổng trong vài chục mili giây.
  for (let lan = 0; ; lan++) {
    await new Promise((r) => setTimeout(r, 150));
    try {
      return await ngheCong();
    } catch (err) {
      if (err?.code !== "EADDRINUSE" || lan >= 40) {
        if (err?.code === "EADDRINUSE") err.holder = (await xacDinhChuCong().catch(() => ({ loai: "la" }))).loai;
        throw err;
      }
    }
  }
}

async function start() {
  // Chốt quyền chạy TRƯỚC khi mở cổng, bằng key đã lưu trên máy (xác minh
  // local, không chờ mạng): máy chưa kích hoạt thì màn kích hoạt hiện lên, máy
  // đã kích hoạt thì vào thẳng, không ai phải ngồi nhìn màn hình trắng.
  license.chot();

  // Key xác minh local nên không còn gì để hỏi ở nền: quyết định đã chốt ở
  // license.chot() phía trên, và key vĩnh viễn thì không hết hạn giữa phiên.

  await moCong();

  // PUBLIC_URL cho biết địa chỉ người dùng thực sự gõ vào (tên miền khi chạy
  // sau nginx), để các URL in ra đây dán thẳng vào OBS được.
  const base = process.env.PUBLIC_URL || `http://localhost:${config.PORT}`;
  console.log(`GumballZ Live đang chạy — nghe trên ${config.HOST}:${config.PORT}`);
  console.log(`  Trang quản trị : ${base}/admin`);
  console.log(`  Stream Deck    : ${base}/deck`);
  console.log(`  URL cho OBS    : ${base}/overlay.live`);
  console.log(`  Lớp phủ OBS    : ${base}/gumballz/lopphu.live`);
  console.log(`  Cài lớp phủ    : ${base}/likeboard-admin`);
  console.log(`  Vòng quay OBS  : ${base}/gumballz/vongquay.live`);
  console.log(`  Trò chơi OBS   : ${base}/gumballz/trochoi.live?id=<mã trò>`);
  console.log(`  Vào phòng OBS  : ${base}/gumballz/vaophong.live`);
  console.log(`  Vinh danh OBS  : ${base}/gumballz/vinhdanh.live`);
  console.log(`  Chùa OBS       : ${base}/gumballz/chua.live`);
  console.log(
    config.authEnabled
      ? "  Bảo mật        : đã bật mật khẩu quản trị"
      : "  Bảo mật        : KHÔNG mật khẩu (chỉ an toàn vì đang nghe trên loopback)"
  );
  startLiveWatch();
  // Nối tới OBS nếu người dùng đã bật. Tự thử lại theo bậc thang, nên OBS
  // chưa chạy lúc này cũng không sao — xem server/obs.js.
  obs.khoiDong();
  return {
    host: config.HOST,
    port: config.PORT,
    // Cửa sổ Electron luôn vào bằng loopback, kể cả khi HOST là 0.0.0.0 để
    // Stream Deck trên điện thoại vào được qua LAN.
    localUrl: `http://127.0.0.1:${config.PORT}`,
    publicUrl: base,
  };
}

// Chạy thẳng `node server/index.js` thì tự khởi động như trước. Khi được
// electron/main.js require thì nằm im chờ nó gọi start().
if (require.main === module) {
  start().catch((err) => {
    console.error(`Không khởi động được server: ${err.message}`);
    process.exit(1);
  });
}

module.exports = { app, server, io, start, nhuongCong, xacDinhChuCong };
