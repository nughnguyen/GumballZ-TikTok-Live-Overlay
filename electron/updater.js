// Kênh cập nhật.
//
// Không có tài khoản, không có key, nên đây là đường dây duy nhất giữa người
// phát hành và người đã cài app. Vì vậy nó phải im lặng khi hỏng: một lần kiểm
// tra thất bại (mất mạng, chưa phát hành bản nào) không được phép hiện lỗi lên
// mặt người dùng đang chuẩn bị live.
//
// Luật quan trọng nhất: **không hỏi khi đang kết nối TikTok**. Người dùng đồng ý
// cập nhật thì khởi động lại là đúng ý họ, nhưng hộp thoại bật lên giữa buổi
// live rồi bấm nhầm sẽ làm overlay trong OBS đen màn hình ngay lúc đông người
// xem nhất. Bận thì để dành, lát nữa hỏi lại.
//
// Mặt người dùng nhìn thấy KHÔNG còn là hộp thoại của hệ điều hành (đổi ngày
// 20-09-2026). Nó là một cửa sổ app thật, nạp trang public/cap-nhat: cùng bộ
// màu, cùng bo góc, và quan trọng nhất là có thanh tiến độ chạy thật. Hộp thoại
// cũ chỉ nói "đang tải ở nền" rồi biến mất, để người dùng ngồi đoán xem còn bao
// lâu — và trên máy đang mở OBS toàn màn hình thì nó còn nằm lẫn phía sau.
// Xem server/cap-nhat.js để biết hai bên nói chuyện với nhau ra sao.
const { app, dialog } = require("electron");
const { autoUpdater } = require("electron-updater");
const capNhat = require("../server/cap-nhat");

// Người dùng phải được hỏi trước khi tải 100MB về máy họ.
autoUpdater.autoDownload = false;
// Đã đồng ý thì cài và mở lại ngay, không đợi tới lần thoát sau.
autoUpdater.autoInstallOnAppQuit = false;

// Mười giây: đủ để server nội bộ và cửa sổ đầu tiên dựng xong, đủ sớm để người
// dùng còn đang ngồi trước máy chứ chưa kịp chuyển sang OBS. Ba mươi giây như
// bản cũ là quá lâu — mở app lên rồi đi pha cà phê là lỡ mất lời mời.
const FIRST_CHECK_MS = 10 * 1000;
// Chu kỳ kiểm tra lại khi app đang chạy. Chỉnh được bằng biến môi trường trong
// file .env: CAP_NHAT_CHU_KY_GIO=6 (mặc định 6 giờ; kẹp trong 1–24; 0 = tắt
// kiểm tra định kỳ, chỉ còn kiểm tra lúc mở app và bấm tay).
function docChuKyMs() {
  const gio = Number(process.env.CAP_NHAT_CHU_KY_GIO || 6);
  if (!gio) return 0;
  return Math.min(24, Math.max(1, gio)) * 60 * 60 * 1000;
}
const RECHECK_MS = docChuKyMs();
const BUSY_RETRY_MS = 10 * 60 * 1000; // đang live thì 10 phút hỏi lại

// Các trạng thái coi là "đang bận, đừng làm phiền" — xem browser-connection.js.
const BUSY_STATES = new Set(["connecting", "connected", "reconnecting"]);

let prepareQuit = () => {};
let setTrayTip = () => {};
// Mở / đóng cửa sổ cập nhật, và thả bong bóng ở khay. Do main.js dựng.
let moCuaSo = () => null;
let dongCuaSo = () => {};
let baoKhay = () => {};

let askedThisSession = false;
let downloading = false;
let banMoi = null; // updateInfo của bản đang được mời cài

function isLiveBusy() {
  try {
    return BUSY_STATES.has(require("../server/connection").getStatus().status);
  } catch {
    // Server chưa nạp xong thì coi như rảnh.
    return false;
  }
}

// Chỉ kiểm tra tự động sau khi đã qua màn kích hoạt key (server/license.js
// chốt lúc khởi động, nguyên tắc "quyết định chốt lúc khởi động"). Chưa kích
// hoạt thì đừng hỏi bản mới làm gì — người dùng còn chưa vào được app. Đọc
// lười ở đây: updater.js nạp trước khi main.js đặt GUMBALLZ_LIVE_USER_DATA,
// require server ở đầu file sẽ mở nhầm database. Không đọc được trạng thái
// thì coi như đã kích hoạt (đừng chặn cập nhật vì lỗi đọc).
function daKichHoat() {
  try {
    return require("../server/license").dangChoPhep();
  } catch {
    return true;
  }
}

// Dịch lỗi kỹ thuật của electron-updater sang tiếng Việt ngắn gọn cho trang
// Cập nhật. Lỗi gốc chỉ ghi ra console để gỡ lỗi, không hiện lên mặt người
// dùng: "Cannot find latest.yml in ..." hay "net::ERR_INTERNET_DISCONNECTED"
// không nói được gì với người đang chuẩn bị live.
function giaiThichLoi(err) {
  const tho = String((err && err.message) || err || "");
  console.log("[cap-nhat] lỗi kiểm tra/tải:", tho);
  if (/latest\.yml|Cannot find.*latest|404|Not Found/i.test(tho)) {
    return "Chưa có bản phát hành nào trên GitHub (thiếu file latest.yml). Bản cập nhật sẽ có khi có release mới — thử lại sau.";
  }
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|network|socket hang up/i.test(tho)) {
    return "Không có mạng hoặc không kết nối được tới GitHub. Kiểm tra mạng rồi bấm Thử lại.";
  }
  if (/app-update\.yml|isPackaged|dev/i.test(tho)) {
    return "Chức năng cập nhật chỉ hoạt động ở bản đã cài đặt.";
  }
  return "Chưa kiểm tra được bản cập nhật, thử lại sau.";
}

// Kênh cập nhật theo vai trò tài khoản (10-10-2026).
//
// Partner và chủ nhận BẢN SỚM: feed riêng trên website (/api/app/cap-nhat/
// kenh-som/?v=<vé 24 giờ>), file cài chảy thẳng từ R2. Mọi người khác — và
// partner khi website không cấp vé — dùng kênh chính thức /tai-ve/ như cũ.
// electron-updater giữ query ?v= cho latest.yml, exe và blockmap.
//
// Đọc vai trò TẠI CHỖ (require lười): updater.js nạp trước khi main.js đặt
// GUMBALLZ_LIVE_USER_DATA, require server ở đầu file sẽ mở nhầm database.
// TODO (GumballZ rebrand): cập nhật qua GitHub Releases của repo GumballZ-TikTok-Live-Overlay.
// electron-updater dùng provider "github" + file latest.yml kèm mỗi release (pipeline build xuất bản).
const FEED_CHINH_THUC = { provider: "github", owner: "nughnguyen", repo: "GumballZ-TikTok-Live-Overlay" };
let kenhDangDung = "chinh-thuc";

async function chonKenh() {
  let feed = null;
  try {
    const cloud = require("../server/cloud");
    // Hỏi máy chủ MỖI lần kiểm, không dựa vào vai trò đã lưu (11-10-2026): chủ
    // vừa thêm partner thì lần kiểm kế tiếp đã vào kênh Partner, khỏi chờ app
    // khởi động lại. Không phải partner → máy chủ trả 404 → kênh chính thức.
    // Mac đọc kênh chính thức: kênh Partner chỉ mang bộ cài Windows.
    if (cloud.isLoggedIn() && process.platform !== "darwin") feed = (await cloud.veKenhSom())?.feed || null;
  } catch {
    feed = null; // không xin được vé: kênh chính thức
  }
  if (feed) {
    autoUpdater.setFeedURL({ provider: "generic", url: feed, channel: "latest" });
    kenhDangDung = "ban-som";
  } else {
    autoUpdater.setFeedURL(FEED_CHINH_THUC);
    kenhDangDung = "chinh-thuc";
  }
  capNhat.dat({ kenh: kenhDangDung });
}

// Ghi chú phát hành đi ra từ latest.yml (build.releaseInfo.releaseNotes trong
// package.json). Có thể là chuỗi, có thể là mảng {version, note} — và có thể
// mang thẻ HTML, mà trang của ta hiện bằng textContent.
function docGhiChu(info) {
  const tho = Array.isArray(info?.releaseNotes)
    ? info.releaseNotes.map((n) => n?.note || "").join("\n")
    : info?.releaseNotes || "";
  return String(tho)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .trim();
}

// silent = lần kiểm tra tự động. Hỏng thì nuốt lỗi.
// Ngược lại là người dùng bấm menu, họ đang chờ câu trả lời nên phải báo.
async function runCheck(silent) {
  if (downloading) {
    // Đang tải mà người dùng bấm menu: đưa họ tới đúng cửa sổ đang chạy thanh
    // tiến độ, thay vì một hộp thoại nói lại điều mà cửa sổ đó đang nói.
    if (!silent) moCuaSo();
    return;
  }

  if (silent && (askedThisSession || isLiveBusy())) {
    setTimeout(() => runCheck(true), BUSY_RETRY_MS);
    return;
  }

  // Kiểm tra tự động chỉ chạy sau khi đã kích hoạt key. Chưa kích hoạt thì
  // hỏi lại sau 10 phút (người dùng vừa nhập key xong ở màn kích hoạt thì lần
  // hỏi sau đó đã thấy). Bấm tay (không silent) thì vẫn kiểm tra bình thường.
  if (silent && !daKichHoat()) {
    setTimeout(() => runCheck(true), BUSY_RETRY_MS);
    return;
  }

  try {
    await chonKenh();
    const result = await autoUpdater.checkForUpdates();
    const info = result && result.updateInfo;

    if (!info || !isNewer(info.version, app.getVersion())) {
      if (!silent) {
        capNhat.dat({
          giaiDoan: "moi-nhat",
          phienBan: null,
          phienBanHienTai: app.getVersion(),
          ghiChu: "",
          loi: null,
        });
        moCuaSo();
      }
      return;
    }

    await moiCapNhat(info);
  } catch (err) {
    if (!silent) {
      capNhat.dat({
        giaiDoan: "loi",
        phienBan: null,
        phienBanHienTai: app.getVersion(),
        loi: giaiThichLoi(err),
      });
      moCuaSo();
    } else {
      // Im lặng khi tự động: chưa phát hành bản nào, hoặc máy đang mất mạng.
      // Vẫn ghi log để gỡ lỗi, không hiện lên mặt người dùng.
      giaiThichLoi(err);
    }
  }
}

// So sánh phiên bản dạng x.y.z. Tự làm để không kéo thêm thư viện semver.
function isNewer(candidate, current) {
  const parse = (v) => String(v).split(".").map((n) => parseInt(n, 10) || 0);
  const a = parse(candidate);
  const b = parse(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) > (b[i] || 0)) return true;
    if ((a[i] || 0) < (b[i] || 0)) return false;
  }
  return false;
}

// Mời cập nhật: dọn trạng thái, thả bong bóng khay, rồi mở cửa sổ.
//
// Bong bóng khay vẫn giữ dù đã có cửa sổ: nó là thứ duy nhất nhìn thấy được khi
// người dùng đang ở trong OBS toàn màn hình.
async function moiCapNhat(info) {
  askedThisSession = true;
  banMoi = info;

  capNhat.dat({
    giaiDoan: "co-ban-moi",
    phienBan: info.version,
    phienBanHienTai: app.getVersion(),
    ghiChu: docGhiChu(info),
    phanTram: 0,
    daTai: 0,
    tong: 0,
    tocDo: 0,
    loi: null,
  });

  baoKhay(info.version);
  const cuaSo = moCuaSo();

  // Không mở nổi cửa sổ (trường hợp gần như không xảy ra, vì server nội bộ
  // chính là app) thì vẫn phải hỏi bằng thứ gì đó, còn hơn im lặng bỏ qua một
  // bản cập nhật.
  if (!cuaSo) {
    const { response } = await dialog.showMessageBox({
      type: "question",
      buttons: ["Cập nhật ngay", "Để sau"],
      defaultId: 0,
      cancelId: 1,
      title: "Có bản mới",
      message: `GumballZ Live ${info.version} đã sẵn sàng.`,
    });
    if (response === 0) batDauTai();
  }
}

// Mac (11-10-2026): bản Mac CHƯA KÝ (chưa có tài khoản Apple Developer), mà
// Squirrel.Mac — thứ electron-updater dùng để thay app trên Mac — từ chối mọi
// bản không có chữ ký. Mở .dmg trong trình duyệt cũng hỏng: file tải bằng trình
// duyệt mang cờ cách ly, Gatekeeper đòi chuyển app vào Thùng rác.
//
// Nên trên Mac, "Cập nhật" chạy ở nền đúng lệnh cài một dòng của trang tải
// (script cài Mac, nguồn ở trien-khai/cai-mac.sh bên web).
// CHƯA BẬT: chưa có script cài Mac của GumballZ — cần viết cai-mac.sh mới cho
// GumballZ Live và đặt URL vào env GUMBALLZ_CAI_MAC_URL trước khi bật cập nhật
// tự động trên Mac. Không chạy curl|bash từ một URL placeholder.
// curl tải .zip (KHÔNG có cờ cách ly), CHỜ nếu đang live, tắt app, thay
// /Applications/GumballZ Live.app rồi mở lại. Tiến trình bash tách hẳn khỏi app nên
// app tắt nó vẫn chạy tiếp. Dữ liệu ở ~/Library/Application Support, không đụng.
function capNhatMac() {
  const { spawn } = require("child_process");
  const urlCaiMac = process.env.GUMBALLZ_CAI_MAC_URL || "";
  if (!/^https:\/\/[^/]+\//.test(urlCaiMac)) {
    capNhat.dat({ giaiDoan: "loi", loi: "Chưa có script cài Mac của GumballZ Live — cập nhật tự động trên Mac chưa bật." });
    return;
  }
  const nhatKy = require("path").join(require("os").tmpdir(), "gumballz-live-cap-nhat.log");
  const lenh = `curl -fsSL ${JSON.stringify(urlCaiMac)} | bash > "${nhatKy}" 2>&1`;
  try {
    spawn("/bin/bash", ["-c", lenh], { detached: true, stdio: "ignore" }).unref();
    // Không có phần trăm (curl chạy ngoài app): thanh tiến độ chạy kiểu "đang chờ".
    capNhat.dat({ giaiDoan: "dang-tai", phanTram: 0, daTai: 0, tong: 0, tocDo: 0, loi: null });
    setTrayTip("GumballZ Live — đang tải bản mới…");
  } catch (err) {
    capNhat.dat({ giaiDoan: "loi", loi: giaiThichLoi(err) });
  }
}

async function batDauTai() {
  if (process.platform === "darwin") return capNhatMac();
  if (downloading) return;
  downloading = true;

  capNhat.dat({ giaiDoan: "dang-tai", phanTram: 0, daTai: 0, tong: 0, tocDo: 0, loi: null });
  setTrayTip("GumballZ Live — đang tải bản mới…");

  try {
    await autoUpdater.downloadUpdate();
  } catch (err) {
    downloading = false;
    setTrayTip("GumballZ Live — đang chạy");
    // Giữ nguyên phienBan (bản đang tải dở): trang Cập nhật thấy có phienBan
    // thì nút chính thành "Tải lại" thay vì "Thử lại" (xem public/cap-nhat).
    capNhat.dat({ giaiDoan: "loi", loi: giaiThichLoi(err) });
  }
}

// electron-updater phát lỗi qua EventEmitter. Không có listener thì Node ném
// ra ngoài và làm sập tiến trình main — cả app chết chỉ vì máy mất mạng lúc
// kiểm tra. Nuốt ở đây; nhánh nào cần báo cho người dùng thì đã tự bắt riêng.
autoUpdater.on("error", () => {
  downloading = false;
  setTrayTip("GumballZ Live — đang chạy");
});

autoUpdater.on("download-progress", (p) => {
  setTrayTip(`GumballZ Live — đang tải bản mới ${Math.round(p.percent)}%`);
  capNhat.dat({
    giaiDoan: "dang-tai",
    phanTram: p.percent || 0,
    daTai: p.transferred || 0,
    tong: p.total || 0,
    tocDo: p.bytesPerSecond || 0,
  });
});

autoUpdater.on("update-downloaded", () => {
  downloading = false;
  caiKhiRanh();
});

// 28-11-2026 (đợt khảo sát): bấm "Cập nhật ngay" rồi đi live — tải xong là app TỰ TẮT để cài giữa buổi live (lớp phủ
// mất ~1 phút, mở lại không tự vào phòng), trong khi trang cập nhật hứa "đang live thì chờ live xong". Nay: đang
// kết nối / đang live thì chỉ báo "đã tải xong, sẽ cài khi hết live" và hỏi lại mỗi phút; người dùng tự thoát app
// lúc đó thì cài luôn khi thoát (caiKhiThoat).
//
// Soát 28-11: (1) "bận" ở đây rộng hơn isLiveBusy — rớt kết nối giữa buổi live thì trạng thái thành "waiting" /
// "disconnected" trong khi idol VẪN đang live; (2) phải rảnh liền 3 lần hỏi (~3 phút) mới cài; (3) KHÔNG dùng
// autoInstallOnAppQuit (cài lúc Windows tắt máy có thể bị giết giữa chừng → app hỏng, và không tự mở lại): người dùng
// bấm "Thoát hẳn" lúc đang chờ thì main.js gọi caiKhiThoat() → cài im lặng + mở lại như "Cập nhật ngay".
let henCaiKhiRanh = null;
let daTaiXong = false;
let soLanRanh = 0;
let tungBan = false; // đã từng thấy đang live kể từ khi tải xong → phải rảnh liền 3 lần mới cài
function banChoCai() {
  try {
    const m = require("../server/connection");
    const s = m.getStatus().status;
    if (BUSY_STATES.has(s)) return true;
    if (m.lucRotGiuaBuoi && Date.now() - m.lucRotGiuaBuoi < 30 * 60 * 1000) return true; // vừa rớt giữa live
    // Đang chờ lên sóng / dò lại: chỉ coi là bận khi đã từng live kể từ lúc tải xong (người bật "tự vào khi lên sóng"
    // mà chưa live thì vẫn cài được, không treo mãi).
    if (s === "waiting" && !m.stoppedByUser && tungBan) return true;
    return false;
  } catch {
    return false;
  }
}
function caiKhiRanh() {
  clearTimeout(henCaiKhiRanh);
  daTaiXong = true;
  const ban = banChoCai();
  if (ban) tungBan = true;
  soLanRanh = ban ? 0 : soLanRanh + 1;
  // Tải xong lúc KHÔNG live (vừa bấm "Cập nhật ngay" khi rảnh) → cài ngay như trước. Từng live → chờ rảnh ~3 phút.
  if (ban || (tungBan && soLanRanh < 3)) {
    capNhat.dat({ giaiDoan: "xong", phanTram: 100, choHetLive: true });
    setTrayTip("GumballZ Live — bản mới đã tải xong, sẽ tự cài khi bạn tắt live");
    henCaiKhiRanh = setTimeout(caiKhiRanh, 60 * 1000);
    henCaiKhiRanh.unref?.();
    return;
  }
  caiNgay();
}

// Người dùng bấm "Thoát hẳn" (khay / Ctrl+Q) lúc bản mới đã tải xong: cài luôn, im lặng, rồi mở lại. Trả true nếu đã
// nhận việc thoát (main.js khỏi gọi app.quit nữa).
function caiKhiThoat() {
  if (!daTaiXong) return false;
  clearTimeout(henCaiKhiRanh);
  caiNgay(0);
  // Đường lui: trình cài không chạy được (tệp hỏng…) thì "Thoát hẳn" vẫn phải thoát.
  setTimeout(() => app.quit(), 5000).unref?.();
  return true;
}

function caiNgay(treMs = 1400) {
  capNhat.dat({ giaiDoan: "xong", phanTram: 100, choHetLive: false });

  // Cờ isQuitting bên main.js phải bật, nếu không sự kiện 'close' của cửa sổ sẽ
  // chặn việc thoát và bản cập nhật không bao giờ được cài.
  prepareQuit();

  // Chờ một nhịp rồi mới thoát: người dùng phải kịp đọc "đã tải xong, đang khởi
  // động lại" chứ không phải thấy app biến mất giữa chừng và tưởng nó sập.
  setTimeout(() => {
    // (isSilent, isForceRunAfter) — cả hai đều phải là true, và mặc định của
    // electron-updater là false.
    //
    // Bộ cài của app là loại có giao diện (chọn được thư mục cài), thứ đúng cho
    // LẦN CÀI ĐẦU. Nhưng lúc cập nhật thì electron-updater chạy lại chính bộ
    // cài đó — để mặc định thì cả bộ hướng dẫn cài đặt hiện ra giữa lúc người
    // dùng chỉ vừa bấm "Cập nhật ngay", trong khi cửa sổ vừa hứa với họ là app
    // "tự khởi động lại". Người dùng bấm Cancel là bản cập nhật hỏng luôn.
    //
    // isSilent chạy bộ cài với /S: nó dùng lại đúng thư mục đã cài lần trước,
    // không hỏi gì. isForceRunAfter mở lại app khi cài xong — thiếu nó thì im
    // lặng thoát hẳn, trông y như app vừa bị sập.
    autoUpdater.quitAndInstall(true, true);
  }, treMs);
}

function initUpdater(options) {
  prepareQuit = options.prepareQuit;
  setTrayTip = options.setTrayTip || (() => {});
  moCuaSo = options.moCuaSo || (() => null);
  dongCuaSo = options.dongCuaSo || (() => {});
  baoKhay = options.baoKhay || (() => {});

  // Hai nút trên trang cập nhật gọi ngược về đây qua /api/cap-nhat.
  capNhat.dangKy({
    tai: () => {
      if (banMoi) batDauTai();
    },
    deSau: () => {
      // Chỉ đóng cửa sổ. Đang tải dở thì việc tải VẪN chạy tiếp — nó sống ở
      // tiến trình chính chứ không sống trong trang — và tooltip khay vẫn báo
      // phần trăm. Bấm "Ẩn cửa sổ" là dọn màn hình, không phải huỷ.
      dongCuaSo();
    },
    kiemTra: () => checkNow(),
  });

  // Bản chạy từ mã nguồn không có gì để cập nhật, và electron-updater sẽ ném lỗi
  // vì thiếu app-update.yml. Chỉ chạy ở bản đã đóng gói.
  if (!app.isPackaged) return;

  setTimeout(() => runCheck(true), FIRST_CHECK_MS);
  // CAP_NHAT_CHU_KY_GIO=0 thì tắt kiểm tra định kỳ (chỉ còn lúc mở app + bấm tay).
  if (RECHECK_MS > 0) setInterval(() => runCheck(true), RECHECK_MS);
}

// Người dùng chủ động bấm menu.
function checkNow() {
  if (!app.isPackaged) {
    dialog.showMessageBox({
      type: "info",
      title: "Bản chạy từ mã nguồn",
      message: "Chức năng cập nhật chỉ hoạt động ở bản đã cài đặt.",
    });
    return;
  }
  runCheck(false);
}

module.exports = { initUpdater, checkNow, caiKhiThoat };
