// Service worker của những trang dán vào OBS. Phục vụ ở /sw-overlay.js để được
// quyền trên cả gốc "/" — xem server/trang-obs.js để biết chuyện đầy đủ.
//
// Việc của nó đúng một điều: OBS mở lên TRƯỚC app, cổng 4000 chưa ai nghe, thì
// thay trang lỗi của Chromium (thứ không bao giờ tự thử lại) bằng một trang
// trong suốt tự nạp lại mỗi 3 giây. App lên là trang thật về, không ai phải xoá
// Browser Source đi thêm lại.
//
// Cố tình KHÔNG lưu cache gì cả. Luôn hỏi mạng trước, chỉ khi mạng hỏng hẳn mới
// trả trang chờ — nên không có chuyện OBS chiếu một bản overlay cũ sau khi cập
// nhật app.

// Đổi số này khi sửa file, để trình duyệt chắc chắn cài bản mới.
const PHIEN_BAN = 1;

// Bản sao của DUONG_TRANG_OBS trong server/trang-obs.js — sửa thì sửa cả hai.
// Ở đây URL còn nguyên đuôi ".live", nên cắt trước khi so.
const LA_TRANG_OBS = /^\/(gumballz\/[^/]+|overlay(\/[^/]+)?|likeboard(\/index\.html)?)\/?$/;

// Bản sao của TRANG_CHO trong server/trang-obs.js.
const TRANG_CHO =
  '<!doctype html><html><head><meta charset="utf-8">' +
  '<meta http-equiv="refresh" content="3"><title>Chờ GumballZ Live</title>' +
  "<style>html,body{margin:0;background:transparent}</style></head><body></body></html>";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  // Chỉ đụng tới lượt nạp trang. Script, video, socket.io đi thẳng như thường.
  if (e.request.mode !== "navigate") return;
  const duong = new URL(e.request.url).pathname.replace(/\.live$/, "");
  if (!LA_TRANG_OBS.test(duong)) return;

  e.respondWith(
    fetch(e.request).catch(
      () =>
        new Response(TRANG_CHO, {
          status: 503,
          headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
        })
    )
  );
});
