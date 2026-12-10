// Vỏ ứng dụng desktop cho GumballZ Live (phiên bản 1.9.32).
//
// Điều quan trọng nhất cần nhớ khi sửa file này: server HTTP KHÔNG biến mất.
// OBS Browser Source đọc /overlay và /likeboard qua HTTP, còn Stream Deck chạy
// trên điện thoại cùng WiFi đọc /deck — cả hai đều là client nằm ngoài tiến
// trình này. Electron chỉ thay phần mặt điều khiển từ tab trình duyệt thành cửa
// sổ thật; nó không thay được, và không được phép thay, lớp HTTP.
//
// Cũng đừng dùng Chromium sẵn có của Electron để đọc TikTok. Chrome mang cờ
// automation bị TikTok trả 403 nên không mở được socket sự kiện — xem bảng
// "Những quyết định đã trả giá để có" trong CLAUDE.md. server/chrome-launcher.js
// phải tiếp tục khởi chạy Chrome thật của hệ điều hành.
const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  nativeImage,
  shell,
  dialog,
  clipboard,
  session,
  screen,
  ipcMain,
  powerSaveBlocker,
} = require("electron");
const path = require("path");
const fs = require("fs");
const { initUpdater, checkNow, caiKhiThoat } = require("./updater");
const cuaSoCauNoi = require("../server/cua-so");
// Định danh của bản cũ (xem server/tuong-thich-cu.js — file duy nhất còn giữ
// các định danh này): chỉ dùng để nhận diện và dọn dẹp bản cũ khi nâng cấp.
const TUONG_THICH_CU = require("../server/tuong-thich-cu.js");

// --- Phải chạy TRƯỚC khi require bất cứ module nào của server ----------------
// Bản đã đóng gói: mã nguồn nằm trong app.asar chỉ đọc được, nên database,
// profile Chrome, video tải lên và .env phải ra thư mục hồ sơ người dùng.
// Bản dev: giữ nguyên gốc dự án, để data/ và uploads/ đang dùng không bị bỏ lại.
if (app.isPackaged) {
  // GHIM thư mục dữ liệu vào tên thương hiệu "GumballZ Live".
  //
  // Electron tự đặt userData = %APPDATA%\<productName>. productName giờ là
  // "GumballZ Live" nên thư mục dữ liệu là %APPDATA%\GumballZ Live. Đây là
  // app dưới brand mới nên dùng thư mục mới; dữ liệu của bản cũ (nếu có)
  // không tự chuyển qua — người dùng cần chép tay nếu muốn giữ thư viện video,
  // luật kích hoạt, ô Stream Deck hay phiên đăng nhập TikTok.
  //
  // Phải đặt trước requestSingleInstanceLock() ở cuối file: khoá một-phiên-bản
  // cũng nằm trong userData. Đặt sau thì bản cũ và bản mới không thấy nhau.
  app.setPath("userData", path.join(app.getPath("appData"), "GumballZ Live"));
  process.env.GUMBALLZ_LIVE_USER_DATA = app.getPath("userData");
}

const USER_ROOT = process.env.GUMBALLZ_LIVE_USER_DATA || path.join(__dirname, "..");
const LOGO_PATH = path.join(__dirname, "..", "public", "shared", "logo.png");

function gumballzFxFile(raw) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const file = fs.realpathSync(path.resolve(raw));
    if (!fs.statSync(file).isFile() || !/\.(webm|mp4|mov|m4v|png|jpe?g|wav|mp3)$/i.test(file)) return null;
    const roots = [app.getPath("home"), app.getPath("downloads"), path.join(app.getPath("appData"), "GumballZ Studio")]
      .map((root) => { try { return fs.realpathSync(root); } catch { return path.resolve(root); } });
    const inRoot = roots.some((root) => {
      const rel = path.relative(root, file);
      return rel === "" || (rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
    });
    return inRoot ? file : null;
  } catch {
    return null;
  }
}

// Gốc HTTP của chính app này — Studio chạy in-process trên cùng cổng với Live,
// không còn server riêng trên cổng 4100 nữa.
function gocLive() {
  return `http://127.0.0.1:${congDangDung()}`;
}

// Trang Studio có phải là trang Studio của app này không (cửa sổ Studio riêng
// hoặc một khung /studio/ trong cửa sổ quản trị).
function laKhungStudio(url) {
  return typeof url === "string" && url.startsWith(`${gocLive()}/studio`);
}

function installGumballzFxDesktopBridge() {
  const laCuaSoHopLe = (sender) => sender === adminWindow?.webContents || sender === studioWindow?.webContents;
  ipcMain.on("gumballz-fx:exporting", (event, value) => {
    if (laCuaSoHopLe(event.sender)) gumballzFxExporting = value === true;
  });
  ipcMain.on("gumballz-fx:keep-awake", (event, value) => {
    if (!laCuaSoHopLe(event.sender)) return;
    if (value === true && gumballzFxAwakeLock == null) gumballzFxAwakeLock = powerSaveBlocker.start("prevent-app-suspension");
    else if (value !== true && gumballzFxAwakeLock != null) {
      try { powerSaveBlocker.stop(gumballzFxAwakeLock); } catch {}
      gumballzFxAwakeLock = null;
    }
  });
  ipcMain.on("gumballz-fx:show-file", (event, raw) => {
    if (!laCuaSoHopLe(event.sender)) return;
    const file = gumballzFxFile(raw);
    if (file) shell.showItemInFolder(file);
  });
  ipcMain.on("gumballz-fx:drag-file", (event, raw) => {
    if (!laCuaSoHopLe(event.sender)) return;
    const file = gumballzFxFile(raw);
    if (file) event.sender.startDrag({ file, icon: nativeImage.createFromPath(LOGO_PATH) });
  });
}

function installGumballzFxDownloadBridge() {
  session.defaultSession.on("will-download", (_event, item, contents) => {
    // Chỉ can thiệp khi chính trang Studio khởi xướng lượt tải (xuất video,
    // tải gói hiệu ứng); lượt tải khác của cửa sổ quản trị giữ hành vi mặc định.
    const frame = contents.mainFrame.framesInSubtree.find((f) => laKhungStudio(f.url));
    if (!frame) return;
    const ten = item.getFilename() || "tep-tai-ve";
    item.setSaveDialogOptions({ title: "Lưu tệp — GumballZ Studio", defaultPath: path.join(app.getPath("downloads"), ten) });
    item.once("done", (_e, state) => {
      const detail = { ten, duong: item.getSavePath(), loi: state === "completed" ? "" : state };
      const payload = JSON.stringify(detail).replaceAll("<", "\\u003c");
      frame.executeJavaScript(`window.dispatchEvent(new CustomEvent("gumballz-fx:download-complete", { detail: ${payload} }));`).catch(() => {});
    });
  });
}

function dispatchGumballzFxEvent(name, detail = {}) {
  const payload = JSON.stringify(detail).replaceAll("<", "\\u003c");
  const ma = `window.dispatchEvent(new CustomEvent(${JSON.stringify(name)}, { detail: ${payload} }));`;
  // Cửa sổ Studio riêng là nơi chính; cửa sổ quản trị chỉ nhận khi nó đang
  // mở một khung Studio.
  if (studioWindow && !studioWindow.isDestroyed()) {
    studioWindow.webContents.executeJavaScript(ma).catch(() => {});
    return;
  }
  const frame = adminWindow?.webContents.mainFrame.framesInSubtree.find((f) => laKhungStudio(f.url));
  if (!frame) return;
  frame.executeJavaScript(ma).catch(() => {});
}

// Lần chạy đầu chưa có .env. Để trống thì config.js sẽ ném lỗi, vì mặc định
// HOST=0.0.0.0 mà không có mật khẩu — đúng theo thiết kế bảo mật của nó. Nên
// sinh sẵn một file chỉ nghe loopback: app chạy được ngay, không hỏi gì, mà
// vẫn không mở toang trang quản trị ra mạng.
const DEFAULT_ENV = [
  "# Cấu hình GumballZ Live — sinh tự động trong lần chạy đầu.",
  "",
  "# Mặc định chỉ nghe trên máy này, nên chạy không mật khẩu vẫn an toàn.",
  "HOST=127.0.0.1",
  "PORT=4000",
  "",
  "# Muốn bấm Stream Deck từ điện thoại cùng WiFi thì làm đủ hai việc rồi mở lại app:",
  "#   1. Đặt mật khẩu vào ADMIN_PASSWORD bên dưới",
  "#   2. Đổi HOST thành 0.0.0.0",
  "# Thiếu bước 1 mà vẫn đổi HOST thì server từ chối khởi động, có chủ đích: không",
  "# có mật khẩu thì nút upload và nút bắn video mở cho bất kỳ ai trong mạng.",
  "ADMIN_PASSWORD=",
  "",
].join("\r\n");

function ensureEnvFile() {
  fs.mkdirSync(USER_ROOT, { recursive: true });
  const envPath = path.join(USER_ROOT, ".env");
  if (!fs.existsSync(envPath)) fs.writeFileSync(envPath, DEFAULT_ENV, "utf8");
  return envPath;
}

// Khung cửa sổ tối (27-09-2026): bỏ thanh tiêu đề trắng và dải menu của
// Windows. titleBarStyle "hidden" cất thanh tiêu đề đi, titleBarOverlay để lại
// đúng ba nút thu nhỏ / phóng to / đóng, vẽ trên nền cùng màu --surface-app
// của theme.css. Dải trống còn lại — logo, tên trang, chỗ nắm để kéo cửa sổ —
// do trang tự vẽ: xem public/shared/thanh-tren.js. Đổi màu nền app thì đổi cả
// hai nơi.
const MAU_NEN = "#0d0c11";
const KHUNG_TOI = {
  titleBarStyle: "hidden",
  titleBarOverlay: { color: MAU_NEN, symbolColor: "#ded5e2", height: 36 },
  backgroundColor: MAU_NEN,
  // Mac: ba nút đèn nằm bên TRÁI, macOS tự vẽ (bỏ qua color/symbolColor). Hạ
  // chúng vào giữa dải 36px; thanh-tren.js tự lùi logo sang phải nhờ
  // env(titlebar-area-x).
  ...(process.platform === "darwin" ? { trafficLightPosition: { x: 14, y: 11 } } : {}),
};

// Cỡ giao diện (29-09-2026, chủ yêu cầu "chữ nhỏ lại một xíu cho gọn"): mọi
// cửa sổ app hiện ở 93%. Thu cả trang chứ không chỉ cỡ chữ — chữ, nút, khoảng
// cách nhỏ lại cùng một tỉ lệ nên bố cục không vỡ, và toạ độ chuột (menu chuột
// phải, kéo thả) vẫn khớp như ở 100%. Chỉ cửa sổ của app: dock trong OBS và
// trang overlay không bị ảnh hưởng. Ctrl + / Ctrl − / Ctrl 0 vẫn chỉnh tay.
const CO_GIAO_DIEN = 0.93;
const TRANG_WEB = { nodeIntegration: false, contextIsolation: true, preload: path.join(__dirname, "gumballz-fx-preload.js"), zoomFactor: CO_GIAO_DIEN };

let serverInfo = null; // địa chỉ server, điền sau khi start() xong
let gumballzFxExporting = false;
let gumballzFxAwakeLock = null;
let adminWindow = null;
let deckWindow = null;
let capNhatWindow = null;
let loaWindow = null;
let tray = null;
// Phân biệt "đóng cửa sổ" với "thoát hẳn". Đóng cửa sổ chỉ thu xuống khay để
// server tiếp tục phục vụ OBS; chỉ khi cờ này bật thì cửa sổ mới đóng thật.
let isQuitting = false;
let toldAboutTray = false;
// Đang thoát để cài bản cập nhật: KHÔNG để lại tiến trình giữ chỗ — bộ cài dò
// app đang chạy theo thư mục cài, gặp GumballZ Live.exe (dù ở chế độ Node) là đứng
// lại hỏi, và bản cập nhật im lặng không cài được.
let dangCapNhat = false;

// Tự chạy khi mở máy (27-09-2026, sau lỗi URL chết trong TikTok LIVE Studio —
// xem đầu server/giu-cho.js). Mục tự chạy mang thêm tham số này: mở lúc khởi
// động máy thì app chỉ nằm dưới khay, không bật cửa sổ ra giữa màn hình.
const THAM_SO_TU_CHAY = "--khoi-dong-cung-may";
const MO_LUC_KHOI_DONG_MAY = process.argv.includes(THAM_SO_TU_CHAY);

function dangTuChay() {
  // Mục cũ (không mang tham số) vẫn tính là đang bật.
  return (
    app.getLoginItemSettings({ args: [THAM_SO_TU_CHAY] }).openAtLogin ||
    app.getLoginItemSettings().openAtLogin
  );
}

function datTuChay(bat) {
  app.setLoginItemSettings({ openAtLogin: Boolean(bat), args: [THAM_SO_TU_CHAY] });
}

// --- Cửa sổ -----------------------------------------------------------------

// Trang trong app thì mở ngay tại cửa sổ; mọi thứ trỏ ra ngoài đẩy sang trình
// duyệt mặc định, để không ai lạc vào một trang web lạ bên trong vỏ ứng dụng.
function keepNavigationInside(win) {
  const isOurs = (url) => {
    try {
      const u = new URL(url);
      return u.hostname === "127.0.0.1" && u.port === String(serverInfo.port);
    } catch {
      return false;
    }
  };

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!isOurs(url)) {
      shell.openExternal(url);
      return { action: "deny" };
    }
    // Cửa sổ bật lên duy nhất trong app là Bảng điều khiển, và chỗ của nó là
    // trên đầu OBS — mở ra rồi bị OBS che mất thì bằng không.
    return {
      action: "allow",
      overrideBrowserWindowOptions: {
        ...KHUNG_TOI,
        alwaysOnTop: true,
        minWidth: 300,
        minHeight: 420,
        webPreferences: TRANG_WEB,
      },
    };
  });

  win.webContents.on("will-navigate", (event, url) => {
    if (!isOurs(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });
}

// Lượt nạp trang của một cửa sổ mà đứng chờ phản hồi quá lâu thì nạp lại.
//
// Đo 27-09-2026 trên bản cài 1.8.8: cửa sổ quản trị nạp /admin, server đã trả
// 301 sang /admin/, nhưng Chromium nhận lệnh chuyển hướng rồi đứng đó mãi —
// isWaitingForResponse() true hàng phút, ready-to-show không bao giờ bắn, cửa
// sổ không bao giờ hiện (bấm biểu tượng khay thì hiện ra một khung trống màu
// nền). Cùng lúc đó cửa sổ loa và mọi yêu cầu khác vẫn chạy bình thường. Giờ
// cửa sổ nạp thẳng /admin/ nên không còn bước chuyển hướng nào, và cái canh
// này là lưới đỡ cho mọi kiểu kẹt khác.
//
// Chỉ nhìn isWaitingForResponse(), KHÔNG nhìn isLoading(): trang quản trị còn
// tải ảnh cửa hàng từ mạng, mạng chậm thì isLoading() true rất lâu mà trang
// vẫn dùng tốt — nạp lại lúc đó là giật trang khỏi tay người dùng.
function canhLuotNap(win, url, lan = 0) {
  const hen = setTimeout(() => {
    if (win.isDestroyed() || !win.webContents.isWaitingForResponse()) return;
    console.warn("[app] cửa sổ chờ trang quá lâu, nạp lại:", url);
    win.webContents.loadURL(url).catch(() => {});
    if (lan < 2) canhLuotNap(win, url, lan + 1);
  }, 12000);
  win.webContents.once("did-finish-load", () => clearTimeout(hen));
}

// "Mở app" từ bên ngoài — bấm lối tắt khi app đang chạy dưới khay, bấm đúp
// icon khay (29-09-2026, theo yêu cầu chủ): luôn mở ở trang Kết nối tự động,
// nơi Cửa hàng hiệu ứng được chọn sẵn, để khách thấy hàng mới trước tiên.
// Cửa sổ đang HIỆN trên màn hình thì chỉ kéo lên trước — không giật người ta
// khỏi trang đang làm dở; đang ở chế độ Bảng điều khiển cũng giữ nguyên.
function moAppTuNgoai() {
  const daCo = adminWindow && !adminWindow.isDestroyed();
  const dangAn = daCo && (!adminWindow.isVisible() || adminWindow.isMinimized());
  const win = createAdminWindow();
  if (!dangAn || !serverInfo) return win;
  const url = win.webContents.getURL();
  const trangChu = serverInfo.localUrl + "/admin/";
  if (!url.includes("/deck/pad.html") && url !== trangChu) {
    win.loadURL(trangChu).catch(() => {});
  }
  return win;
}

function createAdminWindow() {
  if (adminWindow && !adminWindow.isDestroyed()) {
    if (adminWindow.isMinimized()) adminWindow.restore();
    adminWindow.show();
    adminWindow.focus();
    return adminWindow;
  }

  adminWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 640,
    title: "GumballZ Live",
    ...KHUNG_TOI,
    show: false,
    webPreferences: TRANG_WEB,
  });

  keepNavigationInside(adminWindow);
  // Có dấu "/" cuối: "/admin" trần bị server chuyển hướng, và bước chuyển
  // hướng đó chính là chỗ đã kẹt — xem canhLuotNap().
  const urlAdmin = serverInfo.localUrl + "/admin/";
  adminWindow.loadURL(urlAdmin).catch(() => {});
  canhLuotNap(adminWindow, urlAdmin);
  adminWindow.once("ready-to-show", () => adminWindow.show());

  // Bấm dấu X giữa buổi live không được phép làm sập overlay đang phát. Thu
  // xuống khay thay vì đóng, và nói cho người dùng biết đúng một lần — nếu
  // không thì trông y như app đã tắt mà OBS vẫn chạy, rất khó hiểu.
  adminWindow.on("close", (event) => {
    if (isQuitting) return;
    event.preventDefault();
    adminWindow.hide();
    if (!toldAboutTray && tray && process.platform === "win32") {
      toldAboutTray = true;
      tray.displayBalloon({
        title: "GumballZ Live vẫn đang chạy",
        content:
          "App thu xuống khay hệ thống để OBS không mất overlay. " +
          "Bấm chuột phải vào biểu tượng khay rồi chọn Thoát hẳn khi kết thúc buổi live.",
      });
    }
  });

  // Đang ở Bảng điều khiển mà người dùng kéo / co cửa sổ: nhớ chỗ đó cho lần
  // chuyển sau (và buổi live sau).
  let henLuuKhung = null;
  const luuKhungKhiDoi = () => {
    if (cheDo !== "dieu-khien") return;
    clearTimeout(henLuuKhung);
    henLuuKhung = setTimeout(() => {
      const w = adminWindow;
      if (cheDo === "dieu-khien" && w && !w.isDestroyed() && !w.isMaximized() && !w.isMinimized()) {
        ghiKhungDieuKhien(w.getBounds());
      }
    }, 600);
  };
  adminWindow.on("moved", luuKhungKhiDoi);
  adminWindow.on("resized", luuKhungKhiDoi);

  adminWindow.on("closed", () => {
    adminWindow = null;
    cheDo = "thiet-lap";
  });
  return adminWindow;
}

// Deck để cửa sổ riêng vì lúc live nó nằm cạnh OBS chứ không nằm cùng chỗ với
// trang quản trị; mặc định ghim trên cùng để không bị OBS che mất.
function createDeckWindow() {
  if (deckWindow && !deckWindow.isDestroyed()) {
    deckWindow.show();
    deckWindow.focus();
    return deckWindow;
  }

  deckWindow = new BrowserWindow({
    width: 980,
    height: 720,
    minWidth: 480,
    minHeight: 400,
    title: "Stream Deck — GumballZ Live",
    ...KHUNG_TOI,
    alwaysOnTop: true,
    show: false,
    webPreferences: TRANG_WEB,
  });

  keepNavigationInside(deckWindow);
  const urlDeck = serverInfo.localUrl + "/deck/";
  deckWindow.loadURL(urlDeck).catch(() => {});
  canhLuotNap(deckWindow, urlDeck);
  deckWindow.once("ready-to-show", () => deckWindow.show());
  deckWindow.on("closed", () => {
    deckWindow = null;
  });
  return deckWindow;
}

// --- GumballZ Studio (16-10-2026) ---------------------------------------------
//
// Studio (tạo video vinh danh) chạy in-process trong app (server/studio, cùng
// cổng với Live): cửa sổ này mở trang /studio/ của chính server này. Lý do mở
// trong app chứ không chỉ trên trình duyệt: Studio xuất webm trong suốt bằng
// WebCodecs trên CPU máy khách, và Electron là Chromium nên luôn xuất được.
//
// Vào bằng vé một lần (server/routes/cua-so.js xin vé, trang /studio/vao đổi vé
// lấy cookie phiên web). Cookie đó nằm trong phân vùng riêng, lưu bền — sống qua
// các lần mở, và không lẫn với phiên của app hay của OBS.
//
// Xuất video ngốn CPU 10–60 giây, nên: tiến trình vẽ trang bị hạ xuống Below
// Normal để nhường OBS / TikTok LIVE Studio, và đang live thì trang hiện một
// dải cảnh báo nhỏ.
const PHAN_VUNG_STUDIO = "persist:gumballz-studio";
let studioWindow = null;
let henCanhBaoStudio = null;

function phienStudio() {
  const ses = session.fromPartition(PHAN_VUNG_STUDIO);
  if (!ses.__gumballzDaGan) {
    ses.__gumballzDaGan = true;
    // Nút tải webm/mp4 của Studio: hỏi chỗ lưu bằng hộp lưu file thường, mặc
    // định ở thư mục Tải về. Không đặt setSavePath — để Electron tự bật hộp.
    // Khi tải xong thì báo cho trang Studio biết (sự kiện gumballz-fx:download-
    // complete) để nó cập nhật trạng thái xuất video.
    ses.on("will-download", (_e, item, contents) => {
      const ten = item.getFilename() || "tep-tai-ve";
      item.setSaveDialogOptions({
        title: "Lưu video — GumballZ Studio",
        defaultPath: path.join(app.getPath("downloads"), ten),
      });
      item.once("done", (_ev, state) => {
        const detail = { ten, duong: item.getSavePath(), loi: state === "completed" ? "" : state };
        const payload = JSON.stringify(detail).replaceAll("<", "\\u003c");
        contents.executeJavaScript(`window.dispatchEvent(new CustomEvent("gumballz-fx:download-complete", { detail: ${payload} }));`).catch(() => {});
      });
    });
  }
  return ses;
}

// Đang có buổi live: đã vào phòng TikTok, đang nối lại, hoặc đang chờ lên sóng.
function dangLive() {
  try {
    const st = require("../server/connection").getStatus()?.status;
    return st === "connected" || st === "reconnecting" || st === "waiting";
  } catch {
    return false;
  }
}

// Dải cảnh báo vẽ thẳng vào trang (gắn vào <html>, không vào <body>, để React
// của trang không xoá mất nó khi chuyển trang phía máy khách).
function veCanhBaoStudio(win) {
  if (!win || win.isDestroyed()) return;
  const live = dangLive();
  const ma = `(() => {
    const id = "gumballz-app-canh-bao-live";
    let o = document.getElementById(id);
    if (!${live}) { if (o) o.remove(); return; }
    if (o) return;
    o = document.createElement("div");
    o.id = id;
    o.textContent = "● Đang live — nên xuất video sau khi tắt live";
    o.style.cssText = "position:fixed;top:72px;left:50%;transform:translateX(-50%);z-index:2147483647;" +
      "padding:5px 14px;border-radius:999px;background:rgba(220,36,73,.92);color:#fff;" +
      "font:600 12px/1.4 system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.35);pointer-events:none;";
    document.documentElement.appendChild(o);
  })();`;
  win.webContents.executeJavaScript(ma, true).catch(() => {});
}

// Hạ ưu tiên tiến trình vẽ trang của cửa sổ Studio. Gọi lại sau mỗi lượt nạp:
// chuyển sang trang khác nguồn thì Chromium có thể đổi sang tiến trình mới.
function haUuTienStudio(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const pid = win.webContents.getOSProcessId();
    if (pid) require("os").setPriority(pid, require("os").constants.priority.PRIORITY_BELOW_NORMAL);
  } catch (err) {
    console.warn("[studio] không hạ được ưu tiên tiến trình:", err?.message || err);
  }
}

function duaStudioLen() {
  if (!studioWindow || studioWindow.isDestroyed()) return false;
  if (studioWindow.isMinimized()) studioWindow.restore();
  studioWindow.show();
  studioWindow.focus();
  return true;
}

function moStudio(url) {
  if (duaStudioLen()) return true;
  let goc;
  try {
    goc = new URL(url).origin;
  } catch {
    return false;
  }

  studioWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 800,
    minHeight: 560,
    title: "GumballZ Studio",
    icon: LOGO_PATH,
    // Thanh tối tự vẽ như cửa sổ chính (17-10-2026: khung Windows trắng lạc tông). Cao 52px =
    // đúng thanh trên của website Studio; trang tự chừa chỗ cho ba nút qua env(titlebar-area-*).
    ...KHUNG_TOI,
    titleBarOverlay: { color: "#0b0a0e", symbolColor: "#ded5e2", height: 52 },
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      // Phân vùng persist:gumballz-studio — cookie phiên web sống qua các lần mở.
      session: phienStudio(),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      // Preload cầu nối desktop (mở thư mục, kéo file, chặn thoát khi đang xuất).
      preload: path.join(__dirname, "gumballz-fx-preload.js"),
      // Cửa sổ Studio nằm dưới OBS lúc đang xuất: vẫn phải chạy hết tốc độ.
      backgroundThrottling: false,
    },
  });
  const win = studioWindow;
  win.setMenuBarVisibility(false);
  // Giữ tiêu đề "GumballZ Studio", đừng để <title> của trang đè lên.
  win.on("page-title-updated", (e) => e.preventDefault());

  // Ở lại trong website Studio; link ra chỗ khác mở bằng trình duyệt mặc định.
  const cungNguon = (u) => {
    try {
      return new URL(u).origin === goc;
    } catch {
      return false;
    }
  };
  win.webContents.setWindowOpenHandler(({ url: u }) => {
    if (cungNguon(u)) win.loadURL(u).catch(() => {});
    else if (/^https?:/i.test(u)) shell.openExternal(u);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, u) => {
    if (cungNguon(u)) return;
    e.preventDefault();
    if (/^https?:/i.test(u)) shell.openExternal(u);
  });

  win.webContents.on("did-finish-load", () => {
    haUuTienStudio(win);
    veCanhBaoStudio(win);
  });
  win.webContents.on("did-navigate-in-page", () => veCanhBaoStudio(win));
  win.once("ready-to-show", () => win.show());

  // Trạng thái live đổi trong lúc cửa sổ đang mở: hỏi lại vài giây một lần.
  // getStatus() chỉ đọc biến trong bộ nhớ, rẻ.
  let liveTruoc = dangLive();
  clearInterval(henCanhBaoStudio);
  henCanhBaoStudio = setInterval(() => {
    const live = dangLive();
    if (live !== liveTruoc) {
      liveTruoc = live;
      veCanhBaoStudio(win);
    }
  }, 3000);

  win.on("closed", () => {
    clearInterval(henCanhBaoStudio);
    henCanhBaoStudio = null;
    if (studioWindow === win) studioWindow = null;
    try {
      require("../server/connection").tiepTucDo?.("Đã đóng GumballZ Studio");
    } catch {}
  });
  // Mở Studio = tạm dừng dò "chờ lên sóng" (không bật Chrome ẩn mỗi vài phút);
  // phiên live đang chạy giữ nguyên. Đóng Studio thì dò lại như cũ.
  try {
    require("../server/connection").tamDungDo?.("Đang mở GumballZ Studio");
  } catch {}

  win.loadURL(url).catch(() => {});
  return true;
}

// --- Hai chế độ của cửa sổ chính (28-09-2026) ----------------------------
//
// Cửa sổ chính có hai chế độ: THIẾT LẬP (các trang có thanh bên — Kết nối tự
// động, Stream Deck, Lớp phủ màn hình) và BẢNG ĐIỀU KHIỂN (choán cả cửa sổ).
// Trước đây Bảng điều khiển là một cửa sổ riêng mở song song; chủ muốn MỘT cửa
// sổ đổi hẳn trạng thái: bấm "Chuyển sang Bảng điều khiển" ở thanh bên là phần
// thiết lập biến mất, bấm "Chuyển sang Bảng Thiết Lập" trên bảng là về lại đúng
// trang đang mở dở.
//
// Mỗi chế độ một khung: thiết lập thì to (hay phóng hết màn hình) như lúc
// trước khi chuyển; điều khiển là cái bảng hẹp ghim trên OBS như cửa sổ cũ, và
// khung của nó lưu ra đĩa để buổi live sau bảng nằm đúng chỗ cũ. Mở app luôn
// vào chế độ thiết lập.
//
// Trang /deck/pad.html vẫn là trang dán vào Custom Browser Dock của OBS; chỉ
// khi mở với ?cheDo=app nó mới có nút "Chuyển sang Bảng Thiết Lập".
let cheDo = "thiet-lap";
let urlThietLap = null; // trang thiết lập đang mở lúc chuyển đi
let khungThietLap = null; // { bounds, phongTo }
let ghimDieuKhien = true;
const FILE_CUA_SO = path.join(USER_ROOT, "data", "cua-so.json");

function docKhungDieuKhien() {
  try {
    const k = JSON.parse(fs.readFileSync(FILE_CUA_SO, "utf8")).dieuKhien;
    if (k && [k.x, k.y, k.width, k.height].every(Number.isFinite)) return k;
  } catch {
    /* chưa có / hỏng: dùng mặc định */
  }
  return null;
}

function ghiKhungDieuKhien(k) {
  try {
    fs.mkdirSync(path.dirname(FILE_CUA_SO), { recursive: true });
    fs.writeFileSync(FILE_CUA_SO, JSON.stringify({ dieuKhien: k }));
  } catch {
    /* không ghi được thì lần sau về chỗ mặc định, không sao */
  }
}

// Khung đã nhớ mà nằm ngoài mọi màn hình đang cắm (rút màn hình phụ) thì bỏ.
function khungConThay(k) {
  const wa = screen.getDisplayMatching(k).workArea;
  const thay =
    k.x < wa.x + wa.width - 80 && k.x + k.width > wa.x + 80 && k.y >= wa.y - 20 && k.y < wa.y + wa.height - 80;
  return thay ? k : null;
}

// Lần đầu: cột hẹp sát mép phải màn hình đang đứng — chỗ quen của bảng điều
// khiển, cạnh cửa sổ OBS.
function khungDieuKhienMacDinh(win) {
  const wa = screen.getDisplayMatching(win.getBounds()).workArea;
  const width = 460;
  const height = Math.min(780, wa.height - 40);
  return { x: wa.x + wa.width - width - 24, y: wa.y + 20, width, height };
}

function chuyenSangDieuKhien() {
  const win = createAdminWindow();
  if (cheDo === "dieu-khien") {
    win.moveTop();
    win.focus();
    return true;
  }
  const url = win.webContents.getURL();
  if (url && !url.includes("/deck/pad.html")) urlThietLap = url;
  khungThietLap = { bounds: win.getNormalBounds(), phongTo: win.isMaximized() };
  cheDo = "dieu-khien";
  if (win.isFullScreen()) win.setFullScreen(false);
  if (win.isMaximized()) win.unmaximize();
  win.setMinimumSize(300, 420);
  const nho = docKhungDieuKhien();
  win.setBounds((nho && khungConThay(nho)) || khungDieuKhienMacDinh(win));
  win.setAlwaysOnTop(ghimDieuKhien);
  const urlBang = serverInfo.localUrl + "/deck/pad.html?cheDo=app";
  win.loadURL(urlBang).catch(() => {});
  canhLuotNap(win, urlBang);
  // Như cửa sổ bảng cũ: kéo lên trên cùng mà không cần quyền giành tiêu điểm
  // (lời gọi đi vòng qua server nên có lúc Windows không cho giành).
  win.moveTop();
  win.focus();
  return true;
}

function chuyenSangThietLap() {
  const win = createAdminWindow();
  if (cheDo === "thiet-lap") return true;
  if (!win.isMaximized() && !win.isMinimized()) ghiKhungDieuKhien(win.getBounds());
  cheDo = "thiet-lap";
  win.setAlwaysOnTop(false);
  win.setMinimumSize(1000, 640);
  if (khungThietLap?.bounds) win.setBounds(khungThietLap.bounds);
  else {
    win.setSize(1400, 900);
    win.center();
  }
  if (khungThietLap?.phongTo) win.maximize();
  const url = urlThietLap || serverInfo.localUrl + "/admin/";
  win.loadURL(url).catch(() => {});
  canhLuotNap(win, url);
  win.focus();
  return true;
}

// Cửa sổ LOA: ẩn hoàn toàn, sống suốt phiên, và chính nó là cái loa.
//
// Ô Music / Sound Effect nay phát ra loa của máy này chứ không đi qua Browser
// Source nữa (xem sound_slots.channel_id = NULL trong server/db.js). Tiếng phải
// kêu được kể cả khi người dùng đã đóng hết cửa sổ và app chỉ còn nằm dưới
// khay — nên nó cần một trang riêng, luôn mở, không ai nhìn thấy.
//
// Hai tuỳ chọn không được thiếu:
//   • backgroundThrottling: false — cửa sổ ẩn bị Chromium hạ nhịp hẹn giờ,
//     mà fade và điểm cắt cuối của một ô âm thanh chạy bằng hẹn giờ 25ms.
//     Thiếu dòng này thì fade giật cục và tiếng cắt trễ.
//   • autoplayPolicy — trang tự phát tiếng mà không có ai bấm vào nó.
function taoCuaSoLoa() {
  if (loaWindow && !loaWindow.isDestroyed()) return loaWindow;

  loaWindow = new BrowserWindow({
    width: 420,
    height: 220,
    show: false,
    skipTaskbar: true,
    title: "Loa GumballZ Live",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: false,
      autoplayPolicy: "no-user-gesture-required",
    },
  });

  keepNavigationInside(loaWindow);
  loaWindow.loadURL(serverInfo.localUrl + "/loa-may/");

  // Trang chết (hết RAM, lỗi giải mã) thì dựng lại — im tiếng mà không báo gì
  // là kiểu hỏng người dùng sẽ đổ cho "app dở", không ai đi tìm nguyên nhân.
  loaWindow.webContents.on("render-process-gone", () => {
    if (!isQuitting && loaWindow && !loaWindow.isDestroyed()) loaWindow.reload();
  });

  loaWindow.on("closed", () => {
    loaWindow = null;
  });
  return loaWindow;
}

// Cửa sổ cập nhật. Nhỏ, không đổi cỡ được, ghim trên cùng — nó chỉ sống đúng
// một lúc và chỉ có hai nút.
//
// Vì sao là cửa sổ app chứ không phải hộp thoại của hệ điều hành: hộp thoại
// không mang được màu của app, không hiện được tiến độ tải, và trên máy đang mở
// OBS toàn màn hình thì nó nằm lẫn phía sau. Trang nó nạp là public/cap-nhat,
// nằm ngoài lớp đăng nhập vì nó bật lên trước cả khi người dùng kịp đăng nhập.
function moCuaSoCapNhat() {
  if (capNhatWindow && !capNhatWindow.isDestroyed()) {
    capNhatWindow.show();
    capNhatWindow.focus();
    return capNhatWindow;
  }

  capNhatWindow = new BrowserWindow({
    width: 460,
    height: 480,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    title: "Cập nhật GumballZ Live",
    ...KHUNG_TOI,
    alwaysOnTop: true,
    show: false,
    webPreferences: TRANG_WEB,
  });

  keepNavigationInside(capNhatWindow);
  capNhatWindow.loadURL(serverInfo.localUrl + "/cap-nhat/");
  capNhatWindow.once("ready-to-show", () => {
    capNhatWindow.show();
    capNhatWindow.focus();
  });
  capNhatWindow.on("closed", () => {
    capNhatWindow = null;
  });
  return capNhatWindow;
}

// Bấm "Để sau" / "Ẩn cửa sổ" / dấu X đều về đây. Đóng hẳn chứ không giấu: lần
// sau cần tới thì dựng lại tốn chưa tới một giây, còn một cửa sổ ẩn nhưng vẫn
// sống thì giữ luôn cả trạng thái cũ trên màn hình.
function dongCuaSoCapNhat() {
  if (capNhatWindow && !capNhatWindow.isDestroyed()) capNhatWindow.close();
  capNhatWindow = null;
}

// --- Menu và khay hệ thống --------------------------------------------------

// Mọi URL chép ra đều kết thúc bằng ".live" — bộ lọc liên kết của TikTok chặn
// những địa chỉ không có phần đuôi trông quen mắt. Server cắt đuôi đó ngay tại
// cửa vào (xem URL_SUFFIX trong server/index.js), nên đây thuần tuý là chuyện
// hình thức và URL cũ đã dán vào OBS vẫn chạy.
function copyAndTell(label, url) {
  clipboard.writeText(url);
  dialog.showMessageBox({
    type: "info",
    title: "Đã chép " + label,
    message: url,
    detail: "Dán vào một OBS Browser Source.",
  });
}

function openDataFolder() {
  shell.openPath(USER_ROOT);
}

function quitForReal() {
  isQuitting = true;
  // Bản mới đã tải xong (đang chờ hết live): thoát = cài im lặng rồi mở lại (28-11-2026).
  if (caiKhiThoat()) return;
  app.quit();
}

// Menu ứng dụng giờ KHÔNG hiện ra ở đâu cả (27-09-2026): cửa sổ dùng khung tối
// (KHUNG_TOI) nên không còn dải Tệp / Xem / OBS / Trợ giúp. Nó chỉ còn ở đây để
// giữ phím tắt. Những việc trước đây chỉ bấm được trong dải menu đã chuyển đi:
// kiểm tra cập nhật và số phiên bản xuống chân thanh bên (public/shared/
// sidebar.js), ghim cửa sổ, sửa .env và công cụ nhà phát triển vào menu khay.
// Chép URL cho OBS thì trang nào cũng có nút riêng, và khay cũng có.
function buildMenu() {
  const template = [
    {
      label: "Phím tắt",
      submenu: [
        { label: "Bảng thiết lập", accelerator: "CmdOrCtrl+1", click: chuyenSangThietLap },
        { label: "Stream Deck", accelerator: "CmdOrCtrl+2", click: createDeckWindow },
        { label: "Bảng điều khiển", accelerator: "CmdOrCtrl+3", click: chuyenSangDieuKhien },
        { label: "Thoát hẳn", accelerator: "CmdOrCtrl+Q", click: quitForReal },
        { type: "separator" },
        { label: "Tải lại", role: "reload" },
        { label: "Phóng to", role: "zoomIn" },
        { label: "Thu nhỏ", role: "zoomOut" },
        { label: "Cỡ gốc", role: "resetZoom" },
        { label: "Toàn màn hình", role: "togglefullscreen" },
        { label: "Công cụ nhà phát triển", role: "toggleDevTools" },
      ],
    },
  ];

  // Mac (11-10-2026): thanh menu luôn hiện ở đỉnh màn hình, và nó GIỮ phím tắt
  // chép / dán — thiếu menu Sửa thì Cmd+C, Cmd+V trong ô nhập (URL, tên luật…)
  // im lặng không làm gì. Mục đầu là menu mang tên app theo lệ của macOS; Cmd+Q
  // đi qua quitForReal để cờ isQuitting bật (không thì 'close' chặn việc thoát).
  if (process.platform === "darwin") {
    template[0].submenu = template[0].submenu.filter((m) => m.accelerator !== "CmdOrCtrl+Q");
    template.unshift({
      label: app.name,
      submenu: [
        { role: "about", label: "Giới thiệu GumballZ Live" },
        { type: "separator" },
        { role: "hide", label: "Ẩn GumballZ Live" },
        { role: "hideOthers", label: "Ẩn các ứng dụng khác" },
        { role: "unhide", label: "Hiện tất cả" },
        { type: "separator" },
        { label: "Thoát GumballZ Live", accelerator: "Cmd+Q", click: quitForReal },
      ],
    });
    template.splice(1, 0, {
      label: "Sửa",
      submenu: [
        { role: "undo", label: "Hoàn tác" },
        { role: "redo", label: "Làm lại" },
        { type: "separator" },
        { role: "cut", label: "Cắt" },
        { role: "copy", label: "Chép" },
        { role: "paste", label: "Dán" },
        { role: "selectAll", label: "Chọn tất cả" },
      ],
    });
    template.push({ role: "windowMenu", label: "Cửa sổ" });
  }

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// Cửa sổ app đang đứng trước mặt người dùng — cho các mục trong khay cần một
// cửa sổ để làm việc (tải lại, công cụ nhà phát triển). Không có thì lấy trang
// quản trị.
function cuaSoDangDung() {
  const w = BrowserWindow.getFocusedWindow();
  if (w && !w.isDestroyed()) return w;
  return adminWindow && !adminWindow.isDestroyed() ? adminWindow : null;
}

function createTray() {
  let icon = nativeImage.createFromPath(LOGO_PATH);
  // Giữ đúng tỉ lệ logo: ép vuông 16x16 sẽ bóp méo thấy rõ trên khay.
  // Thanh menu của Mac cao 22pt, biểu tượng ~18pt; khay Windows thì 32px.
  if (!icon.isEmpty()) icon = icon.resize({ height: process.platform === "darwin" ? 18 : 32 });
  else icon = nativeImage.createEmpty();

  tray = new Tray(icon);
  tray.setToolTip("GumballZ Live — đang chạy");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Bảng thiết lập", click: chuyenSangThietLap },
      { label: "Stream Deck", click: createDeckWindow },
      { label: "Bảng điều khiển", click: chuyenSangDieuKhien },
      { type: "separator" },
      {
        label: "🛟 Báo lỗi cho shop",
        click: () => shell.openExternal("https://zalo.me/0388205003"),
      },
      { type: "separator" },
      {
        label: "Chép URL overlay",
        click: () => copyAndTell("URL overlay", serverInfo.publicUrl + "/overlay.live"),
      },
      {
        label: "Chép URL lớp phủ (Tính năng nâng cao)",
        click: () => copyAndTell("URL lớp phủ (Tính năng nâng cao)", serverInfo.publicUrl + "/gumballz/lopphu.live"),
      },
      {
        // Chỗ chép duy nhất còn lại: nút "URL cho OBS dock" ở trang Stream Deck
        // đã bỏ (28-09-2026).
        label: "Chép URL Bảng điều khiển (OBS dock)",
        click: () => copyAndTell("URL Bảng điều khiển", serverInfo.publicUrl + "/deck/pad.html"),
      },
      { type: "separator" },
      { label: "Mở thư mục dữ liệu", click: openDataFolder },
      { label: "Kiểm tra bản cập nhật", click: checkNow },
      {
        label: "Ghim cửa sổ lên trên cùng",
        submenu: [
          {
            label: "Stream Deck",
            type: "checkbox",
            checked: true,
            click: (item) => {
              if (deckWindow && !deckWindow.isDestroyed()) deckWindow.setAlwaysOnTop(item.checked);
            },
          },
          {
            label: "Bảng điều khiển",
            type: "checkbox",
            checked: true,
            click: (item) => {
              ghimDieuKhien = item.checked;
              if (cheDo === "dieu-khien" && adminWindow && !adminWindow.isDestroyed()) {
                adminWindow.setAlwaysOnTop(item.checked);
              }
            },
          },
        ],
      },
      {
        label: "Nâng cao",
        submenu: [
          {
            label: "Sửa file cấu hình (.env)",
            click: () => shell.openPath(path.join(USER_ROOT, ".env")),
          },
          {
            label: "Tải lại cửa sổ",
            click: () => cuaSoDangDung()?.webContents.reload(),
          },
          {
            label: "Công cụ nhà phát triển",
            click: () => cuaSoDangDung()?.webContents.toggleDevTools(),
          },
        ],
      },
      {
        // Tắt đi thì sau khi mở máy phải mở app TRƯỚC TikTok LIVE Studio / OBS,
        // nếu không nguồn Link/Browser Source nạp vào lúc cổng còn trống và kẹt.
        label: "Tự chạy khi mở máy (ẩn dưới khay)",
        type: "checkbox",
        checked: dangTuChay(),
        click: (item) => datTuChay(item.checked),
      },
      { type: "separator" },
      { label: "Thoát hẳn", click: quitForReal },
    ])
  );

  tray.on("double-click", moAppTuNgoai);
}

// --- Khởi động --------------------------------------------------------------

// Hai bản chạy cùng lúc sẽ tranh cổng 4000 và tranh cả profile Chrome, nên bản
// thứ hai nhường chỗ và chỉ đánh thức cửa sổ của bản đang chạy.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (adminWindow && !adminWindow.isDestroyed()) {
      moAppTuNgoai();
    } else if (serverInfo) {
      // App đang nằm dưới khay từ lúc mở máy (chưa có cửa sổ nào): bấm lối tắt
      // là người dùng muốn thấy nó.
      createAdminWindow();
    }
  });

  app.whenReady().then(startApp);
}

// "Tự chạy khi mở máy" sống sót qua lần đổi tên bản cũ → GumballZ Live.
//
// Mục tự chạy là một giá trị trong khoá Run của registry, trỏ vào ĐƯỜNG DẪN exe.
// Bản đổi tên đổi tên exe từ tên cũ (xem server/tuong-thich-cu.js) thành
// "GumballZ Live.exe" và gỡ file cũ đi, nên mục cũ trỏ vào một file không
// còn tồn tại: máy khởi động lên
// không có app, không có lỗi nào hiện ra, và ô tích trong menu cũng báo "tắt" —
// người dùng chỉ phát hiện khi tới giờ live mà app không tự bật như mọi hôm.
//
// Nhận ra mục cũ theo ĐƯỜNG DẪN exe chứ không theo tên giá trị: tên giá trị do
// Electron tự đặt và không có tài liệu nào cam kết nó trông ra sao, còn tên
// file exe cũ thì chắc chắn. Thấy mục cũ nghĩa là người dùng từng bật — bật lại
// cho exe mới, rồi mới gỡ mục cũ.
function chuyenMucTuChayCu() {
  if (!app.isPackaged || process.platform !== "win32") return;
  const { execFileSync } = require("child_process");
  const RUN = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
  let ra;
  try {
    ra = execFileSync("reg", ["query", RUN], { encoding: "utf8", windowsHide: true, timeout: 5000 });
  } catch {
    return; // khoá Run trống hoặc không đọc được — không có gì để chuyển
  }
  const cu = [];
  for (const dong of ra.split(/\r?\n/)) {
    // Mỗi giá trị một dòng:    <tên>    REG_SZ    <dữ liệu>
    const m = dong.match(/^\s{4}(.+?)\s{4}REG_(?:EXPAND_)?SZ\s{4}(.*)$/);
    // Nhận diện mục cũ theo tên exe CŨ (xem server/tuong-thich-cu.js — file
    // duy nhất còn giữ các định danh cũ) để chuyển sang exe mới.
    if (m && new RegExp(`\\\\(?:${TUONG_THICH_CU.EXE_CU.map((e) => e.replace(/\.exe$/i, "")).join("|")})\\.exe"?(\\s|$)`, "i").test(m[2])) cu.push(m[1]);
  }
  if (!cu.length) return;

  datTuChay(true);
  for (const ten of cu) {
    try {
      execFileSync("reg", ["delete", RUN, "/v", ten, "/f"], { windowsHide: true, timeout: 5000 });
    } catch {
      // Gỡ không được thì cùng lắm còn một mục chết vô hại; mục mới đã bật rồi.
    }
  }
}

// Bật "tự chạy khi mở máy" sẵn MỘT lần cho mọi máy, rồi để người dùng tự
// quyết (bỏ tick ở menu khay là không bao giờ bật lại). Lý do: TikTok LIVE
// Studio không tự thử lại một URL đã nạp hỏng — app mà chưa chạy lúc nó dựng
// cảnh là nguồn Link chết tới khi dán lại. App nằm sẵn dưới khay từ lúc mở máy
// thì chuyện đó không xảy ra. Mục cũ không mang tham số cũng được đổi sang mục
// mới, để lần mở máy sau app vào thẳng khay chứ không bật cửa sổ.
function batTuChayMacDinh() {
  if (!app.isPackaged || process.platform !== "win32") return;
  try {
    const { settings } = require("../server/models");
    if (settings.get("tu_chay_mac_dinh") === null) {
      datTuChay(true);
      settings.set("tu_chay_mac_dinh", "1");
    } else if (app.getLoginItemSettings().openAtLogin) {
      datTuChay(true);
    }
  } catch {
    // Không ghi được registry cũng không được chặn app mở lên.
  }
}

// App thoát hẳn: để lại tiến trình giữ chỗ cổng (server/giu-cho.js), chạy
// bằng chính exe này ở chế độ Node, tách hẳn khỏi app. Nó trả trang chờ cho
// OBS / TikTok LIVE Studio tới khi app mở lại rồi tự nhường cổng.
function deLaiGiuCho() {
  if (dangCapNhat || !serverInfo) return;
  if (!app.isPackaged && process.env.GUMBALLZ_GIU_CHO !== "1") return;
  try {
    const { spawn } = require("child_process");
    // asarUnpack trong package.json: file này nằm NGOÀI app.asar để Node chạy
    // được nó như một file thường.
    const tep = path
      .join(__dirname, "..", "server", "giu-cho.js")
      .replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);
    spawn(process.execPath, [tep], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", PORT: String(serverInfo.port), HOST: serverInfo.host },
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    }).unref();
  } catch {
    // Không dựng được thì thôi — cùng lắm là quay về hành vi cũ.
  }
}

// Kênh vá ngầm — xem electron/va-ngam.js. Bản dev chỉ bật khi GUMBALLZ_VA_NGAM=1
// (để thử), kẻo mã đang sửa trên máy bị một gói vá cũ đè mất mà không biết.
let kenhVa = null;

// --- Cổng bị chiếm: tự thoát êm hay hỏi người dùng --------------------------
//
// Lỗi user gặp khi chạy `npm start` lần 2: hộp thoại "Cổng đang bị chiếm" dù
// cổng chỉ bị giữ bởi (a) tiến trình giữ chỗ CŨ của bản cũ — nó chỉ trả lời
// endpoint cũ nên nhuongCong() cũ dò /__gumballz/song thấy 503 rồi bỏ cuộc,
// (b) bản cũ đang chạy thật — userData khác nên requestSingleInstanceLock()
// của bản mới không bắt được, (c) bản GumballZ Live mới đang chạy dưới khay
// mà lock không bắt được (hai userData khác nhau), hoặc (d) tiến trình
// zombie giữ cổng mà không trả lời HTTP.
//
// Lock ở cuối file là đúng (mẫu chuẩn của Electron: app.quit() trước
// whenReady trong nhánh không có lock — xem ghi chú ở đó), nhưng nó chỉ bắt
// được bản thứ hai CÙNG userData. Mọi trường hợp còn lại phải phân biệt bằng
// cách hỏi holder trên cổng — server/xacDinhChuCong() — rồi mới quyết định.

function congDangDung() {
  return Number(process.env.PORT || 4000);
}

function thongBaoCongBiChiem() {
  return (
    "Cổng " +
    congDangDung() +
    " đã có chương trình khác dùng.\n\n" +
    "Thường là do một bản GumballZ Live (hoặc bản cũ) vẫn đang chạy (kiểm tra khay " +
    "hệ thống), hoặc một cửa sổ dòng lệnh còn mở. Đóng nó rồi mở lại app, " +
    "hoặc đổi PORT trong file .env."
  );
}

// Bản khác (mới/cũ) đang chạy thật: bản này tự thoát, KHÔNG hiện hộp thoại
// lỗi — hộp thoại đó mới là lỗi user gặp. Chỉ mở trang quản trị khi chắc
// holder là bản mới (bản cũ không hiểu /admin của bản mới thì cũng chỉ hiện
// trang của nó, nhưng đừng đánh thức nhầm).
function thoatEmViDaCoBanKhac(loai) {
  // Bản này chưa từng chạy xong nên không đánh dấu gói vá là "ổn" (xem
  // khoiDongHong trong failToStart).
  khoiDongHong = true;
  isQuitting = true;
  if (loai === "app-moi") {
    console.log("[khoi-dong] Đã có bản GumballZ Live đang chạy — bản mới tự thoát.");
    try {
      shell.openExternal(`http://127.0.0.1:${congDangDung()}/admin`);
    } catch {}
  } else {
    console.log("[khoi-dong] Đã có bản cũ đang chạy — bản mới tự thoát. Tắt bản cũ rồi mở lại app nếu muốn dùng bản mới.");
  }
  app.quit();
}

// Tìm PID đang LISTEN trên cổng (Windows: netstat -ano), rồi taskkill nó.
// Chỉ dùng trên Windows; các nền tảng khác trả null (không có nút đóng hộ).
// Không bao giờ giết chính mình, và giết hụt thì trả null để caller báo lỗi cũ.
function dongChuongTrinhChiemCong(cong) {
  if (process.platform !== "win32") return Promise.resolve(null);
  const { execFile } = require("child_process");
  return new Promise((resolve) => {
    execFile("netstat", ["-ano"], { encoding: "utf8", windowsHide: true, timeout: 8000 }, (err, ra) => {
      if (err || !ra) return resolve(null);
      // Một dòng LISTENING trông như: TCP    127.0.0.1:4000   0.0.0.0:0   LISTENING   1234
      // ":4000" phải đi kèm khoảng trắng sau, để 40000 không bị nhận nhầm.
      const m = ra.match(new RegExp(`^\\s*TCP\\s+\\S+:${cong}\\s+\\S+\\s+LISTENING\\s+(\\d+)\\s*$`, "im"));
      const pid = m ? Number(m[1]) : null;
      if (!pid || pid === process.pid) return resolve(null);
      execFile("taskkill", ["/PID", String(pid), "/F"], { windowsHide: true, timeout: 8000 }, (loi) => {
        resolve(loi ? null : pid);
      });
    });
  });
}

// Khởi động server, xử lý riêng EADDRINUSE theo holder là ai (xem đầu mục).
// Trả serverInfo khi lên được; trả null khi đã tự thoát êm (bản khác đang
// chạy); ném lỗi EADDRINUSE khi người dùng chọn Thoát / giết hụt — caller
// (startApp) đổi nó thành hộp thoại cũ qua failToStart.
async function khoiDongServer(server) {
  let daThuGiet = false;
  for (let lan = 0; ; lan++) {
    try {
      return await server.start();
    } catch (err) {
      if (!err || err.code !== "EADDRINUSE") throw err;
      // moCong() đã thử nhường giu-cho; tới đây holder không phải giu-cho
      // (hoặc nhường thất bại). Hỏi lại holder là ai rồi mới quyết định.
      const chu =
        (err.holder && { loai: err.holder }) ||
        (await server.xacDinhChuCong?.().catch(() => ({ loai: "la" }))) || { loai: "la" };
      if (chu.loai === "app-moi" || chu.loai === "app-cu") {
        thoatEmViDaCoBanKhac(chu.loai);
        return null;
      }
      if ((chu.loai === "giu-cho" || chu.loai === "khong-ai") && lan < 2) {
        // Giu-cho nhường hụt / cổng vừa được thả: thử lại, đừng doạ người dùng.
        await new Promise((r) => setTimeout(r, 300));
        continue;
      }
      // Holder lạ, hoặc zombie không trả lời HTTP: hỏi người dùng, kèm nút
      // đóng hộ chương trình chiếm cổng (chỉ Windows; các nền tảng khác chỉ
      // có nút Thoát). Giết xong mà vẫn lỗi thì vòng lặp hiện lại hộp thoại.
      const coNutGiet = process.platform === "win32" && !daThuGiet;
      const nut = coNutGiet ? ["Đóng chương trình đang chiếm cổng và thử lại", "Thoát"] : ["Thoát"];
      const chon = dialog.showMessageBoxSync({
        type: "error",
        title: "Cổng đang bị chiếm",
        message: thongBaoCongBiChiem(),
        detail:
          chu.loai === "khong-ai"
            ? "Chương trình giữ cổng không trả lời — có thể là một tiến trình treo."
            : "Chương trình giữ cổng không phải GumballZ Live.",
        buttons: nut,
        defaultId: 0,
        cancelId: nut.length - 1,
      });
      if (coNutGiet && chon === 0) {
        daThuGiet = true;
        const pid = await dongChuongTrinhChiemCong(congDangDung());
        if (pid) {
          console.log(`[khoi-dong] Đã đóng tiến trình ${pid} đang chiếm cổng ${congDangDung()}, thử lại...`);
          await new Promise((r) => setTimeout(r, 500));
          continue;
        }
        // Không tìm / không đóng được: báo lỗi cũ, đừng vòng lặp vô hạn.
        const loi = new Error(thongBaoCongBiChiem() + "\n\nKhông đóng được chương trình đang chiếm cổng (không tìm thấy tiến trình hoặc không đủ quyền).");
        loi.code = "EADDRINUSE";
        throw loi;
      }
      const loi = new Error(thongBaoCongBiChiem());
      loi.code = "EADDRINUSE";
      throw loi;
    }
  }
}

async function startApp() {
  ensureEnvFile();
  chuyenMucTuChayCu();

  // Phải chạy TRƯỚC require("../server/index.js"): móc nạp module cài ở đây.
  if (app.isPackaged || process.env.GUMBALLZ_VA_NGAM === "1") {
    try {
      kenhVa = require("./va-ngam").taoKenh({
        projectRoot: path.join(__dirname, ".."),
        thuMuc: path.join(USER_ROOT, "va-ngam"),
        phienBan: app.getVersion(),
        ...(process.env.GUMBALLZ_VA_NGAM_URL ? { gocUrl: process.env.GUMBALLZ_VA_NGAM_URL } : {}),
      });
      kenhVa.kichHoat();
    } catch (err) {
      console.log("[va-ngam] không dựng được kênh vá:", err?.message);
      kenhVa = null;
    }
  }

  let server;
  try {
    // require ở đây chứ không phải đầu file: config.js đọc .env ngay lúc được
    // nạp, nên .env phải tồn tại và GUMBALLZ_LIVE_USER_DATA phải được đặt xong trước đó.
    server = require("../server/index.js");
  } catch (err) {
    return failToStart("Không nạp được server", err, { doMa: true });
  }

  try {
    serverInfo = await khoiDongServer(server);
  } catch (err) {
    if (err && err.code === "EADDRINUSE") {
      return failToStart("Cổng đang bị chiếm", new Error(thongBaoCongBiChiem()));
    }
    return failToStart("Không khởi động được server", err, { doMa: true });
  }
  if (!serverInfo) return; // đã tự thoát êm vì có bản khác đang chạy

  installGumballzFxDesktopBridge();
  installGumballzFxDownloadBridge();

  // Service worker của trang OBS (sw-overlay.js, scope "/") không có việc gì
  // trong phiên của chính app — nó chỉ để Browser Source trong OBS sống qua
  // một lần OBS mở trước app. Khung xem trước Lớp phủ của bản 1.8.8 đầu tiên
  // từng lỡ đăng ký nó vào đây, và từ đó nó đứng chắn mọi lượt nạp trang của
  // app. Quét sạch trước khi mở cửa sổ nào. Phiên của OBS và TikTok LIVE
  // Studio là của riêng chúng, không bị đụng tới. Có hẹn giờ: dọn dẹp mà treo
  // thì cũng không được phép giữ app lại.
  await Promise.race([
    session.defaultSession.clearStorageData({ storages: ["serviceworkers"] }).catch(() => {}),
    new Promise((r) => setTimeout(r, 3000)),
  ]);

  // Server đã lên: hẹn mốc "chạy ổn" cho gói vá đang dùng + hỏi gói mới ở nền.
  kenhVa?.batDau();

  batTuChayMacDinh();
  buildMenu();
  createTray();
  taoCuaSoLoa();
  // Mở lúc khởi động máy: chỉ nằm dưới khay. Người dùng mở app (bấm lối tắt,
  // nhấp đúp biểu tượng khay) thì cửa sổ mới hiện.
  if (!MO_LUC_KHOI_DONG_MAY) createAdminWindow();

  // Truyen vao hai thu updater khong tu lam duoc: bat co isQuitting (neu khong
  // thi 'close' cua cua so se chan viec thoat, va ban cap nhat khong bao gio
  // duoc cai), va doi chu tren tooltip khay de nguoi dung thay tien do tai.
  // Nút "🎛️ Bảng điều khiển" trên trang web gọi vào đây qua /api/cua-so.
  // Nhờ vậy nút đó và mục trong menu cùng nhắm ĐÚNG MỘT cửa sổ, và bảng đang
  // nằm dưới thì bấm một cái là nó lên lại.
  cuaSoCauNoi.dangKy({
    bangDieuKhien: chuyenSangDieuKhien,
    thietLap: chuyenSangThietLap,
    dangHien: () => Boolean(adminWindow && !adminWindow.isDestroyed() && adminWindow.isVisible() && !adminWindow.isMinimized()),
    duaStudioLen,
    moStudio,
  });

  initUpdater({
    prepareQuit: () => {
      isQuitting = true;
      dangCapNhat = true;
    },
    setTrayTip: (text) => { if (tray && !tray.isDestroyed()) tray.setToolTip(text); },
    moCuaSo: moCuaSoCapNhat,
    dongCuaSo: dongCuaSoCapNhat,
    baoKhay: baoCoBanMoi,
  });
}

// Bong bóng ở khay hệ thống khi có bản mới.
//
// Cửa sổ cập nhật đã tự bật lên rồi, nhưng người dùng có thể đang ở trong OBS
// toàn màn hình — lúc đó bong bóng khay là thứ duy nhất lọt qua được.
function baoCoBanMoi(phienBan) {
  if (tray && !tray.isDestroyed() && process.platform === "win32") {
    try {
      tray.displayBalloon({
        title: `GumballZ Live ${phienBan} đã sẵn sàng`,
        content: "Có bản cập nhật mới. Mở app lên để cài — chỉ mất một lần khởi động lại.",
      });
    } catch {}
  }
}

// doMa: lỗi nằm ở mã server (không phải cổng bận). Đang chạy một gói vá thì gói đó là nghi phạm số một: chặn nó và
// MỞ LẠI app bằng bản gốc thay vì để khách kẹt (28-11-2026). Không bao giờ đánh dấu gói "ổn" khi khởi động hỏng.
let khoiDongHong = false;
function failToStart(title, err, { doMa = false } = {}) {
  khoiDongHong = true;
  isQuitting = true;
  if (doMa && kenhVa?.chanVaDangThu?.(err)) {
    app.relaunch();
    app.quit();
    return;
  }
  dialog.showErrorBox(title, String(err && err.message ? err.message : err));
  app.quit();
}

// Đóng hết cửa sổ KHÔNG thoát app: overlay trong OBS vẫn cần server sống. Muốn
// tắt hẳn thì dùng "Thoát hẳn" ở menu khay (hoặc Ctrl+Q).
app.on("window-all-closed", () => {});

app.on("before-quit", (event) => {
  if (gumballzFxExporting && !dangCapNhat) {
    event.preventDefault();
    dispatchGumballzFxEvent("gumballz-fx:quit-requested", { lyDo: "thoat" });
    return;
  }
  isQuitting = true;
  // Thoát êm = gói vá đang dùng không làm app chết (xem va-ngam.js, chống đơ). Khởi động hỏng thì KHÔNG phải thoát êm.
  if (!khoiDongHong) kenhVa?.danhDauOn();
});

// Chrome đọc TikTok là tiến trình con, và Node không tự dọn tiến trình con trên
// bất kỳ nền tảng nào. chrome-launcher.js đã gắn handler cho 'exit'/'SIGTERM',
// nhưng gọi thẳng ở đây chắc chắn hơn: không phụ thuộc vào việc Electron có
// chạy trọn vòng đời tắt của Node hay không. Bỏ qua bước này sẽ để lại một
// Chrome mồ côi giữ khoá profile, và lần mở app sau sẽ không khởi chạy được.
app.on("will-quit", () => {
  try {
    require("../server/chrome-launcher.js").stop();
  } catch {
    // Chưa từng khởi chạy Chrome trong phiên này thì không có gì để dọn.
  }
  deLaiGiuCho();
});

app.on("activate", () => {
  if (serverInfo && BrowserWindow.getAllWindows().length === 0) createAdminWindow();
});
