// Những trang người dùng dán vào OBS Browser Source, và cách giữ chúng sống qua
// một lần tắt máy.
//
// Lỗi chủ báo 24-09-2026: tắt máy, hôm sau mở lên live thì Browser Source không
// còn hiện hiệu ứng, phải xoá đi thêm lại mới chạy. Đo trên máy chủ: OBS mở lúc
// 12:45:25, GumballZ Live tới 12:58:38 mới mở. OBS nạp URL ngay khi nó khởi động —
// lúc đó app chưa chạy, cổng 4000 từ chối kết nối, và Browser Source đứng lại ở
// trang lỗi của Chromium. Trang lỗi không có dòng code nào của mình nên không
// bao giờ tự thử lại; app mở lên sau đó cũng vô ích. Scene collection của chủ
// có tới năm Browser Source trỏ vào app ("Browser 3", "Browser 4"...) — dấu vết
// của những lần phải thêm lại.
//
// Ba lớp chữa, lớp nào cũng tự đứng được:
//
//   1. Service worker (public/overlay/sw.js). Trang nạp được MỘT lần là nó đăng
//      ký vào hồ sơ trình duyệt của OBS, mà hồ sơ đó sống qua các lần khởi động
//      (có thư mục "Service Worker" riêng trong plugin_config/obs-browser). Lần
//      sau app chưa chạy thì nó trả trang chờ trong suốt thay cho trang lỗi, và
//      trang chờ tự nạp lại cho tới khi app lên.
//   2. Lớp kích hoạt trả trang chờ cho trang OBS, không chuyển sang /kich-hoat —
//      xem index.js. Chuyển hướng thì OBS đứng luôn ở trang đăng nhập (hiện cả
//      lên sóng), và kích hoạt xong nó cũng không tự quay về.
//   3. Nối được OBS WebSocket thì tìm Browser Source trỏ vào app mà không có
//      trang nào đang nối, rồi bảo OBS nạp lại chúng — lamMoiTrangChet() dưới
//      đây. Đây là lớp cứu những trang đã chết TRƯỚC khi có service worker,
//      tức lần đầu tiên sau khi cập nhật lên bản có lớp 1.

const os = require("os");

// Cùng một mẫu với LA_TRANG_OBS trong public/overlay/sw.js — sửa thì sửa cả hai.
// Đường ở đây đã bị cắt đuôi ".live" (middleware đầu tiên trong index.js).
const DUONG_TRANG_OBS = /^\/(gumballz\/[^/]+|overlay(\/[^/]+)?|likeboard(\/index\.html)?)\/?$/;

const laTrangObs = (pathname) => DUONG_TRANG_OBS.test(String(pathname || "").replace(/\.live$/, ""));

// Một trang có nhiều cách viết URL: có hay không đuôi .live, có hay không dấu /
// cuối, /likeboard hay /likeboard/index.html. Đưa về một dạng để so URL của
// Browser Source với URL của trang đang nối.
function chuanHoaDuong(pathname) {
  const p = String(pathname || "")
    .replace(/\.live$/, "")
    .replace(/\/index\.html$/, "")
    .replace(/\/+$/, "");
  return p || "/";
}

// Trang chờ: trong suốt để trên sóng không thấy gì, và tự nạp lại. Không cần
// script — meta refresh đủ, và chạy được cả khi trang không có quyền gì cả.
// Bản ở public/overlay/sw.js là bản sao của trang này.
const TRANG_CHO =
  '<!doctype html><html><head><meta charset="utf-8">' +
  '<meta http-equiv="refresh" content="3"><title>Chờ GumballZ Live</title>' +
  "<style>html,body{margin:0;background:transparent}</style></head><body></body></html>";

// Browser Source này có trỏ vào chính app này không. Không so tên máy: người
// dùng dán 127.0.0.1, localhost, hay IP LAN của máy đều như nhau — chỉ cổng là
// thứ phân biệt app này với những công cụ overlay khác cũng chạy trên máy.
const MAY_NAY = new Set(["127.0.0.1", "localhost", "[::1]", "0.0.0.0"]);
function laCuaAppNay(url, port) {
  const cong = url.port || (url.protocol === "https:" ? "443" : "80");
  if (cong !== String(port)) return false;
  if (MAY_NAY.has(url.hostname)) return true;
  // IP LAN của chính máy này, cho ai dán địa chỉ kiểu 192.168.x.x.
  return Object.values(os.networkInterfaces())
    .flat()
    .some((ni) => ni?.address === url.hostname);
}

const laTrangOBSDangNoi = (socket) => /OBS|CEF/i.test(socket.handshake?.headers?.["user-agent"] || "");

// Tìm Browser Source trỏ vào app mà không có trang nào đang nối về, rồi bảo OBS
// nạp lại chúng.
//
// "Đang nối" đếm theo URL của trang: trình duyệt gửi URL trang (Referer) trong
// yêu cầu đầu tiên của socket.io, nên cách đếm này nhận ra cả trang của bản cũ
// — đúng những trang cần cứu nhất. Chỉ đếm trang từ OBS: một tab Chrome mở cùng
// URL không làm cho Browser Source trong OBS sống lại.
//
// Hai Browser Source cùng một URL mà chỉ một trang nối về thì không biết cái nào
// chết, nên nạp lại cả hai — trừ khi kênh đó đang phát, vì nạp lại cái còn sống
// là cắt ngang một hiệu ứng trên sóng. Kênh đang phát thì để lần sau.
// tatCa (28-11-2026): nạp lại MỌI nguồn của app (trừ kênh đang phát), không chỉ nguồn chết — dùng một lần sau khi
// app chạy gói vá mới, vì trang đang mở trong OBS giữ JS cũ trong bộ nhớ (nối lại socket không tải lại trang).
async function lamMoiTrangChet({ io, obs, port, kenhDangBan = () => false, tatCa = false }) {
  const { inputs = [] } = await obs.guiYeuCau("GetInputList", { inputKind: "browser_source" });

  const nguonTheoDuong = new Map();
  for (const { inputName } of inputs) {
    let url;
    try {
      const { inputSettings } = await obs.guiYeuCau("GetInputSettings", { inputName });
      url = new URL(inputSettings?.url || "");
    } catch {
      continue; // URL trống, file cục bộ, hay OBS không trả lời — không phải của mình
    }
    if (!laCuaAppNay(url, port) || !laTrangObs(url.pathname)) continue;
    const duong = chuanHoaDuong(url.pathname);
    if (!nguonTheoDuong.has(duong)) nguonTheoDuong.set(duong, []);
    nguonTheoDuong.get(duong).push(inputName);
  }

  const dangNoi = new Map();
  for (const socket of io.sockets.sockets.values()) {
    if (!laTrangOBSDangNoi(socket)) continue;
    let ref;
    try {
      ref = new URL(socket.handshake.headers.referer);
    } catch {
      continue;
    }
    const duong = chuanHoaDuong(ref.pathname);
    dangNoi.set(duong, (dangNoi.get(duong) || 0) + 1);
  }

  const daNapLai = [];
  for (const [duong, tenNguon] of nguonTheoDuong) {
    if (!tatCa && (dangNoi.get(duong) || 0) >= tenNguon.length) continue;
    if (kenhDangBan(duong)) continue;
    for (const inputName of tenNguon) {
      try {
        await obs.guiYeuCau("PressInputPropertiesButton", { inputName, propertyName: "refreshnocache" });
        daNapLai.push(inputName);
      } catch {
        // Nguồn vừa bị xoá, hay OBS từ chối — bỏ qua, nguồn khác vẫn phải được cứu.
      }
    }
  }
  return daNapLai;
}

module.exports = { laTrangObs, chuanHoaDuong, TRANG_CHO, lamMoiTrangChet, laCuaAppNay };
