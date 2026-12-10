// Chặn App Nap của macOS trong lúc đang live (10-11-2026).
//
// Lỗi chủ báo từ máy Mac của khách: "lần đầu chạy toàn bộ, sau đó cái còn cái
// mất; vào app đổi quà thì chạy lại, lâu lâu lại bị". Windows không bị.
//
// App Nap: macOS tự "ru ngủ" một app khi nó không hiện trên màn hình (bị cửa sổ
// khác che kín, thu nhỏ, ẩn xuống khay), không phát tiếng và không giữ khoá
// chống ngủ. App bị ru ngủ thì hẹn giờ bị dồn cục, CPU và I/O bị hạ ưu tiên. Lúc
// live thì OBS nằm trên cùng, cửa sổ GumballZ Live bị che — đúng điều kiện để ngủ. Mà
// toàn bộ server (hàng đợi hiệu ứng, socket.io tới Browser Source, bộ đọc tin
// quà qua CDP) chạy trong CHÍNH tiến trình Electron này; còn Chrome đọc TikTok
// thì bị app ẩn hẳn đi (chrome-launcher setAppVisible) — cũng ngủ nốt.
//
// Khớp từng chữ triệu chứng: vừa thiết lập xong (cửa sổ app đang ở trước) thì
// mọi thứ chạy; chuyển sang OBS một lúc là hụt; bấm vào app để đổi quà = đánh
// thức app = chạy lại; rời app một lúc lại ngủ.
//
// Ba lớp, đều chỉ trên Mac:
//   1. powerSaveBlocker "prevent-app-suspension" trong lúc đang kết nối/đang
//      live: app giữ một khoá nguồn (IOPMAssertion), mà app giữ khoá nguồn thì
//      không bị App Nap. Thả khoá khi ngắt kết nối, để máy vẫn ngủ bình thường
//      lúc app chỉ nằm dưới khay cả ngày.
//   2. NSAppSleepDisabled = YES trong defaults của chính app — công tắc tắt App
//      Nap chính thức của Apple, có hiệu lực từ lần mở app kế tiếp.
//   3. Cùng công tắc đó cho Chrome đọc TikTok (theo bundle id đọc từ Info.plist
//      của chính file Chrome sẽ chạy), ghi TRƯỚC khi mở Chrome nên có hiệu lực
//      ngay lần mở đó. Chỉ tắt App Nap của Chrome, không đụng gì khác.
//
// Nằm trong server/ chứ không ở electron/main.js là cố ý: kênh vá ngầm chỉ vá
// được server/*.js và public/**, nên bản 1.9.25 đang chạy trên máy khách vẫn
// nhận được bản sửa này mà không cần phát hành.
const { execFile } = require("child_process");

// Trạng thái kết nối mà trong đó app phải thức. "waiting" (chờ chủ kênh lên
// sóng, dò mỗi phút) cố ý KHÔNG có: nó có thể kéo dài cả ngày, và lượt dò trễ
// vài giây vì App Nap thì chẳng hại gì.
const CAN_THUC = new Set(["connecting", "connected", "reconnecting"]);

function taiElectron() {
  try {
    const e = require("electron");
    // Chạy bằng node trần (npm run thu, bản dev không Electron) thì require trả
    // về ĐƯỜNG DẪN tới file chạy Electron, không phải module.
    return e && typeof e === "object" ? e : null;
  } catch {
    return null;
  }
}

function chayLenh(lenh, thamSo) {
  return new Promise((resolve) => {
    execFile(lenh, thamSo, { timeout: 5000 }, (err, stdout) => {
      resolve(err ? null : String(stdout || "").trim());
    });
  });
}

// ".../Google Chrome.app/Contents/MacOS/Google Chrome" → ".../Google Chrome.app"
function goiAppCua(duongChay) {
  const m = /^(.*?\.app)\/Contents\/MacOS\/[^/]+$/.exec(String(duongChay || ""));
  return m ? m[1] : null;
}

function taoChongNgu({ electron = taiElectron(), nenTang = process.platform, chay = chayLenh } = {}) {
  const laMac = nenTang === "darwin";
  let idKhoa = null;
  let daGhiApp = false;
  const daGhiBundle = new Set();

  function ghiTatNguChoApp() {
    if (!laMac || daGhiApp || !electron?.systemPreferences?.setUserDefault) return;
    daGhiApp = true;
    try {
      electron.systemPreferences.setUserDefault("NSAppSleepDisabled", "boolean", true);
    } catch {}
  }

  // Gọi mỗi khi trạng thái kết nối TikTok đổi.
  function theoTrangThai(trangThai) {
    if (!laMac) return false;
    ghiTatNguChoApp();
    const psb = electron?.powerSaveBlocker;
    if (!psb) return false;
    const canThuc = CAN_THUC.has(String(trangThai || ""));
    try {
      if (canThuc && (idKhoa == null || !psb.isStarted(idKhoa))) {
        idKhoa = psb.start("prevent-app-suspension");
      } else if (!canThuc && idKhoa != null) {
        if (psb.isStarted(idKhoa)) psb.stop(idKhoa);
        idKhoa = null;
      }
    } catch {}
    return idKhoa != null;
  }

  // Tắt App Nap cho Chrome sắp mở. Không bao giờ ném lỗi, không bao giờ chặn
  // việc mở Chrome quá vài giây.
  async function tatNguChoChrome(duongChay) {
    if (!laMac) return null;
    const goi = goiAppCua(duongChay);
    if (!goi) return null;
    const bundle = await chay("defaults", ["read", `${goi}/Contents/Info`, "CFBundleIdentifier"]);
    if (!bundle || !/^[\w.-]+$/.test(bundle)) return null;
    if (daGhiBundle.has(bundle)) return bundle;
    const hienTai = await chay("defaults", ["read", bundle, "NSAppSleepDisabled"]);
    if (hienTai !== "1") await chay("defaults", ["write", bundle, "NSAppSleepDisabled", "-bool", "YES"]);
    daGhiBundle.add(bundle);
    return bundle;
  }

  return {
    theoTrangThai,
    tatNguChoChrome,
    get dangGiu() {
      return idKhoa != null;
    },
  };
}

module.exports = Object.assign(taoChongNgu(), { taoChongNgu, goiAppCua, CAN_THUC });
