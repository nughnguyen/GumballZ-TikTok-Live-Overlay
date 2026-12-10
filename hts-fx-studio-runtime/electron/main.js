// Vỏ Electron: chạy máy chủ cục bộ trong cùng tiến trình rồi mở cửa sổ Studio.
//
// Chạy ngầm (09-11-2026): lúc live chỉ cần hiệu ứng chạy, không cần sửa gì. Bấm X hoặc nút
// "Chạy ngầm" → Studio lưu bộ đang sửa rồi cửa sổ ĐÓNG HẲN (trả bộ nhớ, WebGL, vòng lấy hình
// OBS); máy chủ hiệu ứng + cửa kích hoạt (chuyển cảnh, bật nguồn, gọi link, HTSLive) vẫn chạy,
// lớp phủ trong OBS không mất. Biểu tượng khay: mở lại Studio / dọn hiệu ứng / thoát hẳn.
//
// Đang xuất video (video User, 14-11-2026): renderer dựng video bằng WebCodecs rồi tải lên — đóng cửa sổ
// hay thoát app giữa chừng là mất bản xuất. Trang báo qua IPC "dang-xuat" (preload: htsfxApp.dangXuat).
// Trong lúc đó: "Thoát hẳn" / ⌘Q / before-quit bị chặn (hiện lại cửa sổ + trang báo, không dùng dialog),
// bấm X / "Chạy ngầm" không đóng cửa sổ, tắt hãm nền (thu nhỏ cửa sổ không làm chậm dựng) và giữ máy
// không ngủ. Bấm "Thoát hẳn" lần nữa trong EP_THOAT_MS = chủ ý huỷ xuất và thoát.
//
// Tải tệp về (video User, 16-11-2026): <a download> / blob của trang → will-download: hộp Lưu mở sẵn ở
// thư mục Tải về với đúng tên tệp; lưu xong báo trang qua IPC "da-tai" để trang hiện "Mở thư mục" và
// cho kéo thẳng tệp vào OBS (htsfxApp.moThuMuc / keoTep — chỉ nhận đường dẫn vỏ vừa lưu, không nhận bừa).
const { app, BrowserWindow, shell, Tray, Menu, nativeImage, ipcMain, clipboard, Notification, powerSaveBlocker, session, dialog } = require("electron");
const path = require("node:path");

process.env.HTSFX_DATA = process.env.HTSFX_DATA || path.join(app.getPath("userData"), "data");
// Bản cài: bộ hiệu ứng nằm cạnh dữ liệu (thư mục trong app chỉ đọc). Chạy từ mã nguồn thì giữ trong kho.
if (app.isPackaged) process.env.HTSFX_BO = process.env.HTSFX_BO || path.join(app.getPath("userData"), "bo-hieu-ung");

const ANH_KHAY = path.join(__dirname, "khay.png");
const ANH_CUA_SO = path.join(__dirname, "icon-cua-so.png"); // logo HTS FX Studio (24-11-2026) — thanh tác vụ / Alt-Tab
const CHO_LUU_MS = 3000; // Studio lưu chưa xong sau chừng này thì vẫn đóng (đừng để kẹt cửa sổ)

let cuaSo = null;
let khay = null;
let dangThoat = false;
let daBaoKhay = false;
let henDong = null;
let PORT = 4100;
const EP_THOAT_MS = 10_000; // bấm thoát lần hai trong chừng này khi đang xuất = thoát thật
let dangXuatVideo = false;
let lanChanThoat = 0; // lúc chặn thoát gần nhất (ms)
let chanNguXuat = null; // id powerSaveBlocker trong lúc xuất
let chanNguTrang = null; // id powerSaveBlocker do trang xin riêng (htsfxApp.giuThuc)
let kenhVa = null; // kênh vá ngầm (electron/va-ngam.js)
let khoiDongHong = false; // server không nạp được → không đánh dấu gói vá là "ổn"

// Hai bản cùng chạy sẽ tranh cổng 4100 → bản sau chỉ đánh thức bản đang chạy.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => moCuaSo());
  // Kênh vá ngầm (24-11-2026, electron/va-ngam.js): PHẢI chạy trước require server (cài móc nạp module).
  // Chạy từ mã nguồn chỉ bật khi HTSFX_VA_NGAM=1, kẻo mã đang sửa bị một gói vá cũ đè mà không biết.
  if (app.isPackaged || process.env.HTSFX_VA_NGAM === "1") {
    try {
      kenhVa = require("./va-ngam").taoKenh({
        projectRoot: path.join(__dirname, ".."),
        thuMuc: path.join(app.getPath("userData"), "va-ngam"),
        phienBan: app.getVersion(),
        ...(process.env.HTSFX_VA_NGAM_URL ? { gocUrl: process.env.HTSFX_VA_NGAM_URL } : {}),
      });
      kenhVa.kichHoat();
    } catch (err) {
      console.log("[va-ngam] không dựng được kênh vá:", err?.message);
      kenhVa = null;
    }
  }
  // 28-11-2026 (như HTSLive 1.9.31): server không nạp được (thường do gói vá lỗi) → chặn gói đang thử và MỞ LẠI bằng
  // bản gốc, thay vì để khách kẹt (trước đây lỗi văng ra, will-quit vẫn đánh dấu gói "ổn" → mọi máy cùng bản hỏng mãi).
  try {
    ({ PORT } = require("../server/index.js"));
  } catch (err) {
    khoiDongHong = true;
    if (kenhVa?.chanVaDangThu?.(err)) {
      app.relaunch();
      app.exit(0);
    } else {
      dialog.showErrorBox("HTS FX Studio không khởi động được", String(err?.stack || err?.message || err));
      app.exit(1);
    }
    return;
  }
  kenhVa?.batDau();
  app.whenReady().then(() => {
    ganTaiVe();
    taoKhay();
    moCuaSo();
  });
}

function moCuaSo() {
  if (cuaSo && !cuaSo.isDestroyed()) {
    if (cuaSo.isMinimized()) cuaSo.restore();
    cuaSo.show();
    cuaSo.focus();
    return;
  }
  cuaSo = new BrowserWindow({
    width: 1280,
    height: 860,
    backgroundColor: "#0e0e10",
    title: "HTS FX Studio",
    icon: ANH_CUA_SO,
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.js") },
  });
  cuaSo.loadURL(`http://127.0.0.1:${PORT}/studio/`);
  // Link ngoài (trang tải plugin) mở bằng trình duyệt của máy, không mở trong app.
  cuaSo.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
  // Bấm X = chạy ngầm: nhờ Studio lưu trước, Studio báo xong (hoặc quá giờ) mới đóng.
  cuaSo.on("close", (e) => {
    if (dangThoat || !cuaSo || cuaSo.__duocDong) return;
    e.preventDefault();
    xinChayNgam();
  });
  cuaSo.on("closed", () => {
    cuaSo = null;
    datDangXuat(false); // renderer đã chết → bản xuất (nếu có) cũng mất, đừng chặn thoát nữa
    datGiuThucTrang(false);
    capNhatKhay();
  });
  // Trang tải lại / renderer chết giữa lúc xuất → cờ cũ vô nghĩa.
  cuaSo.webContents.on("did-navigate", () => {
    datDangXuat(false);
    datGiuThucTrang(false);
  });
  cuaSo.webContents.on("render-process-gone", () => {
    datDangXuat(false);
    datGiuThucTrang(false);
  });
  capNhatKhay();
}

function xinChayNgam() {
  if (!cuaSo || cuaSo.isDestroyed()) return;
  clearTimeout(henDong);
  henDong = null;
  // Đang xuất video: KHÔNG hẹn đóng. Vẫn nhờ trang (studio.js chayNgam) — trang thấy đang xuất thì báo
  // "đợi xong" và huỷ; nhỡ trang treo thì cửa sổ cũng không tự đóng.
  if (!dangXuatVideo) henDong = setTimeout(dongCuaSo, CHO_LUU_MS);
  else hienCuaSo();
  cuaSo.webContents.send("xin-chay-ngam");
}

function dongCuaSo() {
  clearTimeout(henDong);
  henDong = null;
  if (!cuaSo || cuaSo.isDestroyed()) return;
  if (dangXuatVideo) return baoChanThoat("dong"); // phòng hờ: không bao giờ đóng giữa lúc xuất
  cuaSo.__duocDong = true;
  cuaSo.close();
  if (!daBaoKhay) {
    daBaoKhay = true;
    baoNho("HTS FX Studio đang chạy ngầm", "Hiệu ứng vẫn chạy trên OBS. Bấm biểu tượng FX dưới khay để mở lại, chuột phải → Thoát hẳn khi xong buổi live.");
  }
}

// Studio đã lưu xong → đóng. Studio lưu lỗi → huỷ (người dùng xem lỗi rồi tự quyết).
ipcMain.on("chay-ngam", () => dongCuaSo());
ipcMain.on("huy-chay-ngam", () => {
  clearTimeout(henDong);
  henDong = null;
});

// ---------- Đang xuất video ----------
// Chỉ nghe cửa sổ Studio của mình (trang khác — nếu có — không được giữ app lại).
const tuCuaSo = (e) => !!(cuaSo && !cuaSo.isDestroyed() && e.sender === cuaSo.webContents);
ipcMain.on("dang-xuat", (e, bat) => {
  if (tuCuaSo(e)) datDangXuat(bat === true);
});
ipcMain.on("giu-thuc", (e, bat) => {
  if (tuCuaSo(e)) datGiuThucTrang(bat === true);
});

function datDangXuat(bat) {
  if (bat === dangXuatVideo) return;
  dangXuatVideo = bat;
  lanChanThoat = 0;
  if (bat) clearTimeout(henDong), (henDong = null); // đang hẹn đóng (chạy ngầm) thì huỷ
  // Thu nhỏ / che cửa sổ: Chromium hãm timer + rAF của trang nền → dựng chậm hẳn. Tắt hãm khi xuất.
  if (cuaSo && !cuaSo.isDestroyed()) {
    try {
      cuaSo.webContents.setBackgroundThrottling(!bat);
    } catch {}
  }
  // Giữ máy không ngủ (màn hình vẫn được tắt) trong lúc dựng + tải lên.
  if (bat && chanNguXuat === null) {
    try {
      chanNguXuat = powerSaveBlocker.start("prevent-app-suspension");
    } catch {}
  } else if (!bat && chanNguXuat !== null) {
    try {
      if (powerSaveBlocker.isStarted(chanNguXuat)) powerSaveBlocker.stop(chanNguXuat);
    } catch {}
    chanNguXuat = null;
  }
  capNhatKhay();
}

function datGiuThucTrang(bat) {
  if (bat && chanNguTrang === null) {
    try {
      chanNguTrang = powerSaveBlocker.start("prevent-app-suspension");
    } catch {}
  } else if (!bat && chanNguTrang !== null) {
    try {
      if (powerSaveBlocker.isStarted(chanNguTrang)) powerSaveBlocker.stop(chanNguTrang);
    } catch {}
    chanNguTrang = null;
  }
}

// ---------- Tải tệp về ----------
const tepDaTai = new Set(); // đường dẫn vỏ đã lưu trong phiên này — chỉ những tệp này được mở thư mục / kéo ra
function ganTaiVe() {
  session.defaultSession.on("will-download", (_e, item, wc) => {
    if (!cuaSo || cuaSo.isDestroyed() || wc !== cuaSo.webContents) return; // trang khác: để mặc định
    const ten = item.getFilename() || "tep-tai-ve";
    try {
      item.setSaveDialogOptions({ title: "Lưu tệp", defaultPath: path.join(app.getPath("downloads"), ten) });
    } catch {}
    item.once("done", (_ev, trangThai) => {
      if (!cuaSo || cuaSo.isDestroyed()) return;
      if (trangThai === "completed") {
        const duong = item.getSavePath();
        tepDaTai.add(duong);
        cuaSo.webContents.send("da-tai", { ten: path.basename(duong), duong });
      } else if (trangThai === "interrupted") {
        cuaSo.webContents.send("da-tai", { ten, loi: "Tải về bị ngắt giữa chừng — bấm lưu lại." });
      } // "cancelled": người dùng tự bấm Huỷ ở hộp Lưu → im
    });
  });
}
ipcMain.on("mo-thu-muc", (e, duong) => {
  if (tuCuaSo(e) && typeof duong === "string" && tepDaTai.has(duong)) shell.showItemInFolder(duong);
});
// Kéo tệp đã lưu ra ngoài (thả vào OBS → Media Source). Gọi ngay trong dragstart của trang.
ipcMain.on("keo-tep", (e, duong) => {
  if (!tuCuaSo(e) || typeof duong !== "string" || !tepDaTai.has(duong)) return;
  let icon = nativeImage.createFromPath(ANH_KHAY);
  if (!icon.isEmpty()) icon = icon.resize({ height: 32 });
  try {
    e.sender.startDrag({ file: duong, icon });
  } catch {}
});

function hienCuaSo() {
  if (!cuaSo || cuaSo.isDestroyed()) return;
  if (cuaSo.isMinimized()) cuaSo.restore();
  cuaSo.show();
  cuaSo.focus();
}

// Chặn một lần thoát / đóng khi đang xuất: hiện cửa sổ, nhờ trang báo (trang vẽ hộp báo, không dialog).
function baoChanThoat(lyDo) {
  lanChanThoat = Date.now();
  hienCuaSo();
  if (cuaSo && !cuaSo.isDestroyed()) cuaSo.webContents.send("chan-thoat", { lyDo, epTrongMs: EP_THOAT_MS });
  else baoNho("HTS FX Studio đang xuất video", "Đợi xuất xong rồi hãy thoát.");
}

// "Thoát hẳn" (khay) và ⌘Q / before-quit đều đi qua đây. Trả true = được thoát.
function duocThoat() {
  if (!dangXuatVideo) return true;
  if (lanChanThoat && Date.now() - lanChanThoat < EP_THOAT_MS) return true; // bấm lần hai = chủ ý huỷ xuất
  baoChanThoat("thoat");
  return false;
}

function thoatHan() {
  if (!duocThoat()) return;
  dangThoat = true;
  app.quit();
}

function baoNho(tieuDe, noiDung) {
  if (process.platform === "win32" && khay && !khay.isDestroyed()) khay.displayBalloon({ title: tieuDe, content: noiDung, iconType: "info" });
  else if (Notification.isSupported()) new Notification({ title: tieuDe, body: noiDung, silent: true }).show();
}

function goiMayChu(duong) {
  return fetch(`http://127.0.0.1:${PORT}${duong}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
}

function taoKhay() {
  let anh = nativeImage.createFromPath(ANH_KHAY);
  if (!anh.isEmpty()) anh = anh.resize({ height: process.platform === "darwin" ? 18 : 32 });
  khay = new Tray(anh);
  khay.on("click", () => moCuaSo());
  khay.on("double-click", () => moCuaSo());
  capNhatKhay();
}

function capNhatKhay() {
  if (!khay || khay.isDestroyed()) return;
  const dangMo = !!(cuaSo && !cuaSo.isDestroyed());
  khay.setToolTip(dangMo ? "HTS FX Studio — đang mở" : "HTS FX Studio — đang chạy ngầm (hiệu ứng vẫn chạy)");
  khay.setContextMenu(
    Menu.buildFromTemplate([
      { label: dangMo ? "Hiện cửa sổ Studio" : "Mở HTS FX Studio", click: moCuaSo },
      { label: "Chạy ngầm (đóng cửa sổ, hiệu ứng vẫn chạy)", enabled: dangMo, click: xinChayNgam },
      { type: "separator" },
      {
        label: "Chép URL lớp phủ OBS",
        click: () => {
          clipboard.writeText(`http://127.0.0.1:${PORT}/fx.live`);
          baoNho("Đã chép URL lớp phủ", `http://127.0.0.1:${PORT}/fx.live`);
        },
      },
      { label: "Dọn hiệu ứng (trả filter / camera về như cũ)", click: () => goiMayChu("/api/dung") },
      { label: "🛟 Báo lỗi cho shop", click: () => shell.openExternal(`https://huutichsop.com/bao-loi?nguon=studio&phienBan=${encodeURIComponent(app.getVersion())}`) },
      { type: "separator" },
      ...(dangXuatVideo ? [{ label: "Đang xuất video — đợi xong rồi hãy thoát", enabled: false }] : []),
      { label: "Thoát hẳn", click: thoatHan },
    ])
  );
}

app.on("before-quit", (e) => {
  // ⌘Q, Dock → Thoát, app.quit() từ chỗ khác: đang xuất thì chặn (bấm lần hai trong 10 giây mới thoát).
  if (!dangThoat && !duocThoat()) {
    e.preventDefault();
    return;
  }
  dangThoat = true;
});
// Không còn cửa sổ nào ≠ thoát: máy chủ hiệu ứng vẫn chạy dưới khay.
app.on("window-all-closed", () => {});
// Mac: bấm biểu tượng trên Dock thì mở lại Studio.
app.on("activate", () => moCuaSo());

// Thoát êm = gói vá đang dùng không làm app chết (kênh vá ngầm, chống đơ — electron/va-ngam.js).
app.on("will-quit", () => {
  if (!khoiDongHong) kenhVa?.danhDauOn();
});
