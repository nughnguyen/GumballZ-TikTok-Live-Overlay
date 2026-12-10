# GumballZ Live

Trung tâm điều khiển video lên OBS: tự động theo sự kiện TikTok LIVE, và thủ công qua bảng nút kiểu Stream Deck. Kèm GumballZ Studio — app tự thiết kế hiệu ứng vinh danh, chạy trong cùng app, cùng cổng với Live.

## Tính năng chính

- Kết nối TikTok LIVE: quà, chat, thả tim, follow, vào phòng, lên cấp tim đội.
- Luật quà → phát video / chuyển cảnh OBS / hiệu ứng, có hàng đợi phát.
- Stream Deck bấm từ điện thoại cùng WiFi (`/deck`).
- Overlay cho OBS: bảng xếp hạng thả tim, hủ quà, khung vào phòng, vinh danh, vòng quay may mắn, trò chơi đếm giờ, donate overlay nhiều theme.
- GumballZ Studio (`/studio`): tự thiết kế bộ hiệu ứng, gắn quà → chạy bộ FX qua cảnh OBS `FX · <tên bộ>`, xuất video vinh danh, trợ lý AI. Studio chạy in-process trên cùng cổng với Live (4000), mở bằng cửa sổ riêng của app.
- Chạy ẩn khay hệ thống, tự mở cùng máy, chống ngủ máy, sao lưu đám mây.

## Bản quyền (mua key, không đăng nhập cloud)

App dùng key bản quyền gắn Machine ID, xác minh offline bằng khoá công khai nhúng trong app (Ed25519), không gọi server license.

- **4 gói:** dùng thử 7 ngày miễn phí (1 lần/máy) · 30 ngày 199.000đ · 1 năm 399.000đ · vĩnh viễn 799.000đ. Key đã bán trước đây vẫn dùng bình thường.
- Màn kích hoạt ở `public/kich-hoat/` (nhập key, chọn gói, Machine ID, QR VietQR OCB, Zalo Admin 0388205003); API `/api/license`; mua key trên web GumballZ Hub ở trang `/keys/apps`.
- Bộ cấp key thủ công (ngoài repo): tool GetKey — tạo key cho cả 3 app GumballZ (Live, TikTok Shop Manager, AI Studio).

## Cấu trúc

- `electron/`, `server/`, `public/` chứa mã app và giao diện.
- `server/studio/` là server của GumballZ Studio (đã gộp vào Live, mount trong `server/index.js`).
- Tài nguyên tĩnh, mẫu, âm thanh, font và tài nguyên khác giữ nguyên đường dẫn gốc.
- `package.json` là manifest của app (name `gumballz-live`, productName `GumballZ Live`, appId `com.gumballz.live`, target Windows NSIS x64).
- `node_modules/` không đưa lên git; cài dependencies từ `package.json` để dev (`npm install`, chạy bằng `npm start`).
- Asset mã hoá `.gbz` (AES-256-GCM, magic `GBZ1`, xem `server/tai-nguyen-kin.js`): ảnh/video/SVGA đóng sẵn trong app. Script đóng gói `buildResources/ma-hoa-tai-nguyen.cjs` (không có trong repo) phải dùng cùng khoá/magic/đuôi với file này.

## Cổng 4000 bị chiếm khi chạy `npm start`

Chạy lần 2 thì bản mới tự thoát và đánh thức cửa sổ bản đang chạy (không hiện lỗi). Nếu cổng bị giữ bởi bản cũ hoặc tiến trình giữ chỗ cũ, bản mới bảo nó nhường cổng rồi nghe lại. Chỉ khi cổng bị chương trình lạ giữ thì app mới hiện hộp thoại, kèm nút "Đóng chương trình đang chiếm cổng và thử lại" (Windows: tìm PID bằng `netstat -ano` rồi `taskkill`).

## Cập nhật tự động

App tự kiểm tra bản mới qua **GitHub Releases** của repo `nughnguyen/GumballZ-TikTok-Live-Overlay` (electron-updater, provider `github`, xem `electron/updater.js`). Nguồn tin duy nhất là file `latest.yml` đi kèm mỗi release — không có `latest.yml` thì app báo chưa có bản phát hành.

- **Lúc mở app:** kiểm tra ngầm sau 10 giây, nhưng CHỈ sau khi đã kích hoạt key. Chưa kích hoạt thì hỏi lại sau 10 phút, không chặn khởi động.
- **Định kỳ:** mặc định mỗi 6 giờ khi app đang chạy. Chỉnh bằng biến môi trường trong file `.env`: `CAP_NHAT_CHU_KY_GIO=6` (1–24; `0` = tắt kiểm tra định kỳ, chỉ còn lúc mở app và bấm tay).
- **Bấm tay:** nút "Cập nhật" ở chân thanh bên, mục "Kiểm tra bản cập nhật" trong menu khay hệ thống, và nút "Kiểm tra ngay" ngay trong trang Cập nhật (`/cap-nhat`).
- **Có bản mới:** hiện phiên bản hiện tại → phiên bản mới + ghi chú thay đổi (từ release notes), cho chọn "Cập nhật ngay" hoặc "Để sau". Chỉ tải khi người dùng đồng ý.
- **Không tự khởi động lại giữa lúc live:** tải xong mà đang nối live thì app báo "đã tải xong, sẽ cài khi hết live" và chờ rảnh liền ~3 phút mới cài; bấm "Thoát hẳn" ở khay thì cài luôn rồi mở lại.
- **Lỗi:** mất mạng hay chưa có release thì trang Cập nhật báo bằng tiếng Việt ngắn gọn ("Không có mạng…", "Chưa có bản phát hành nào…"), không hiện lỗi kỹ thuật dài, app không crash.

### Phát hành bản mới (cho người làm release)

1. Đổi `"version"` trong `package.json` (ví dụ `1.9.33`).
2. Commit rồi push lên `main` (workflow chạy mỗi lần push main, cả tag `v*` và bấm tay).
3. Workflow `.github/workflows/release.yml` chạy trên `windows-latest`: `npm ci` → `electron-builder --publish always` → đăng file cài `.exe` + `latest.yml` lên release (bản chính thức, nhờ `"releaseType": "release"`). Token dùng sẵn `GITHUB_TOKEN` của repo, không cần tạo thêm.
4. Máy người dùng sẽ thấy bản mới ở lần kiểm tra kế tiếp.

Chưa chạy được build Windows trên máy này — cần chạy lần đầu trên GitHub Actions (hoặc máy Windows có Node 22) để xác nhận pipeline và sinh `latest.yml` đầu tiên; tới lúc đó cập nhật tự động mới hoạt động thật.

## Còn phải làm

- **Script cài Mac + kênh vá ngầm:** chưa có hạ tầng GumballZ. Cập nhật Mac chỉ bật khi đặt URL script vào env `GUMBALLZ_CAI_MAC_URL`; kênh vá ngầm chỉ bật khi đặt gốc vào env `GUMBALLZ_VA_NGAM_GOC` và có cặp khoá ed25519 mới (khoá công khai hiện tại trong `electron/va-ngam.js` vẫn là khoá cũ).
- **Artwork:** layer `name` / `live` / `person` trong `public/shared/logo-layers-v3/` hiện là ảnh trong suốt chờ file thật (wordmark 3D + chân dung); ảnh demo trong `public/likeboard-admin/` vẫn là ảnh mẫu cũ.
- **URL OBS đã đổi:** họ URL overlay là `/gumballz/*` (ví dụ `/gumballz/lopphu`). URL cũ dán trong OBS phải cập nhật tay.
