// Giữ chỗ cổng của GumballZ Live trong lúc app đã thoát hẳn.
//
// Lỗi chủ báo 27-09-2026: live xong tắt app và TikTok LIVE Studio, tắt máy; lần
// sau mở lên thì URL trong TikTok LIVE Studio "chết", phải xoá đi dán lại mới
// chạy. Đo trên máy chủ (TikTok LIVE Studio 1.36.6):
//
//   • Nguồn Link là một cửa sổ Chromium riêng. Nó nạp URL lúc dựng cảnh — vài
//     chục giây tới vài phút sau khi mở — và nếu lúc đó cổng 4000 chưa ai nghe
//     thì nhận ERR_CONNECTION_REFUSED (did-fail-load -102) rồi đứng luôn ở trang
//     lỗi. Bật cổng lên sau đó 150 giây, nó KHÔNG gọi lại lần nào.
//   • Không có nút làm mới nguồn, không có API điều khiển như OBS WebSocket.
//   • Không giữ service worker qua các lần mở (sw-overlay.js được tải nhưng
//     không lưu xuống đĩa) — nên lớp tự hồi phục dựng cho OBS (xem
//     server/trang-obs.js) vô tác dụng ở đây.
//
// Tức là cách chữa duy nhất nằm trong tay mình: đừng bao giờ để cổng trống.
// Hai việc cùng làm việc đó:
//   1. App tự chạy ẩn dưới khay khi mở máy (electron/main.js).
//   2. Khi app THOÁT HẲN, nó để lại tiến trình này — chạy bằng chính GumballZ Live.exe
//      ở chế độ Node (ELECTRON_RUN_AS_NODE), không cửa sổ, vài chục MB. Nó nghe
//      đúng cổng của app và trả cho trang OBS / TikTok LIVE Studio một trang chờ
//      trong suốt. Trang chờ hỏi /__gumballz/song mỗi 1,5 giây; app thật mở lên là
//      trả lời "gumballz-live", trang tự nạp lại và thành overlay thật.
//      App mở lên thấy cổng đang bị giữ chỗ thì bảo nó nhường (POST
//      /__gumballz/nhuong) rồi mới nghe — xem nhuongCong() trong server/index.js.
//
// Chỉ dùng module có sẵn của Node: tiến trình này phải chạy được một mình, kể
// cả khi phần còn lại của app đang được cài đè.
const http = require("http");
const TUONG_THICH_CU = require("./tuong-thich-cu.js");

const PORT = Number(process.env.PORT || 4000);
const HOST = process.env.HOST || "127.0.0.1";
// Cổng còn bị app cũ giữ (app đang thoát dở) thì thử lại trong khoảng này.
// Hết giờ mà vẫn có người nghe — thường là app đã mở lại — thì thôi, lặng lẽ
// thoát: có người trả lời trên cổng là đủ.
const THU_LAI_MS = 300;
const THU_TOI_DA_MS = 30 * 1000;

// Cùng một mẫu với DUONG_TRANG_OBS trong server/trang-obs.js — sửa thì sửa cả hai.
const DUONG_TRANG_OBS = /^\/(gumballz\/[^/]+|overlay(\/[^/]+)?|likeboard(\/index\.html)?)\/?$/;

// Trang chờ: trong suốt, không có gì lên sóng. Hỏi thăm bằng fetch() thay vì
// meta refresh: nạp lại cả trang vào đúng khoảnh khắc app vừa nhường cổng mà
// chưa kịp nghe là rơi lại vào ERR_CONNECTION_REFUSED — trang lỗi thì không
// còn dòng code nào để thử tiếp. fetch() hỏng thì trang chờ vẫn còn đó và hỏi
// lại lượt sau; chỉ khi app thật đã trả lời mới nạp lại.
const TRANG_CHO =
  '<!doctype html><html><head><meta charset="utf-8"><title>Chờ GumballZ Live</title>' +
  "<style>html,body{margin:0;background:transparent}</style></head><body><script>" +
  "(function thu(){fetch('/__gumballz/song',{cache:'no-store'})" +
  ".then(function(r){return r.json()})" +
  ".then(function(d){if(d&&d.app==='gumballz-live')location.reload();else setTimeout(thu,1500)})" +
  ".catch(function(){setTimeout(thu,1500)})})();" +
  "</script></body></html>";

let mayChu = null;

function xuLy(req, res) {
  const cat = req.url.indexOf("?");
  const duong = (cat === -1 ? req.url : req.url.slice(0, cat)).replace(/\.live$/, "");

  // Trả lời cả endpoint CŨ của bản trước (xem server/tuong-thich-cu.js — file
  // duy nhất còn giữ các định danh cũ), để một bản cũ mở lên sau vẫn nhường
  // được cổng từ tiến trình giữ chỗ này (nó chỉ biết dò endpoint cũ — xem
  // nhuongCong() trong server/index.js).
  // KHÔNG thêm endpoint cũ vào server chính: Studio dò đúng endpoint đó để
  // nhận diện bản cũ, trả lời sai ở đó sẽ khiến Studio tưởng GumballZ Live
  // là bản cũ. Ở đây trả {app:"giu-cho"} là đúng sự thật, và Studio chỉ
  // nhận giá trị app của bản cũ nên không nhầm được.
  if (duong === "/__gumballz/song" || duong === TUONG_THICH_CU.DUONG_SONG_CU) {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    return res.end(JSON.stringify({ app: TUONG_THICH_CU.APP_GIU_CHO }));
  }

  // App thật vừa mở lên và xin lại cổng. Chỉ nhận từ chính máy này.
  if ((duong === "/__gumballz/nhuong" || duong === TUONG_THICH_CU.DUONG_NHUONG_CU) && req.method === "POST") {
    const tu = String(req.socket.remoteAddress || "").replace("::ffff:", "");
    if (tu !== "127.0.0.1" && tu !== "::1") {
      res.writeHead(403);
      return res.end();
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    // Đóng cổng ngay (không chờ các trang chờ đang nối), rồi thoát.
    mayChu.close();
    if (typeof mayChu.closeAllConnections === "function") mayChu.closeAllConnections();
    setTimeout(() => process.exit(0), 200);
    return;
  }

  if (DUONG_TRANG_OBS.test(duong)) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    return res.end(TRANG_CHO);
  }

  res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
  res.end("GumballZ Live đang tắt. Mở GumballZ Live lên là trang này chạy lại.");
}

function nghe(batDau) {
  mayChu = http.createServer(xuLy);
  mayChu.on("error", (err) => {
    if (err.code === "EADDRINUSE" && Date.now() - batDau < THU_TOI_DA_MS) {
      setTimeout(() => nghe(batDau), THU_LAI_MS);
      return;
    }
    process.exit(0);
  });
  mayChu.listen(PORT, HOST);
}

nghe(Date.now());
