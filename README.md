# GumballZ Live

Trung tâm điều khiển video lên OBS: tự động theo sự kiện TikTok LIVE, và thủ công qua bảng nút kiểu Stream Deck.

> Ghi chú nguồn gốc: app này được rebrand từ bản recovery của HTSLive 1.9.32
> (trích xuất từ file cài gốc). Tên, logo, tên miền và hệ đăng nhập đã đổi sang
> GumballZ; tính năng gốc được giữ nguyên trừ những phần đang chờ thay thế ở
> mục "Còn phải làm" bên dưới.

## Tính năng chính

- Kết nối TikTok LIVE: quà, chat, thả tim, follow, vào phòng, lên cấp tim đội.
- Luật quà → phát video / chuyển cảnh OBS / hiệu ứng, có hàng đợi phát.
- Stream Deck bấm từ điện thoại cùng WiFi (`/deck`).
- Overlay cho OBS: bảng xếp hạng thả tim, hủ quà, khung vào phòng, vinh danh,
  vòng quay may mắn, trò chơi đếm giờ, donate overlay nhiều theme.
- FX Studio: hiệu ứng vinh danh gọi qua cảnh OBS `FX · <tên bộ>`.
- Chạy ẩn khay hệ thống, tự mở cùng máy, chống ngủ máy, sao lưu đám mây.

## Contents

- `electron/`, `server/`, and `public/` contain the application code and UI.
- Static assets, templates, sound files, fonts, and other resources are retained in their original paths.
- `package.json` is the app manifest (name `gumballz-live`, productName `GumballZ Live`).
- `node_modules/` is excluded from source control; install dependencies from `package.json` for development.

## Còn phải làm (sau bước rebrand)

- **License:** ĐÃ XONG — bỏ đăng nhập cloud cũ, thay bằng mua key GumballZ
  299.000đ vĩnh viễn, gắn Machine ID (key `GumballZ-LV-`, mã mua `GZLV-XXXXXX`,
  QR VietQR OCB, Zalo Admin 0388205003); màn kích hoạt ở `public/kich-hoat/`,
  API `/api/license`; mua key trên web GumballZ Hub ở trang `/keys/apps`.
- **Cập nhật tự động:** xem mục "Cập nhật tự động" bên dưới. Script cài Mac
  + kênh vá ngầm vẫn là TODO, chưa có hạ tầng GumballZ.

## Cập nhật tự động

App tự kiểm tra bản mới qua **GitHub Releases** của repo
`nughnguyen/GumballZ-TikTok-Live-Overlay` (electron-updater, provider
`github`, xem `electron/updater.js`). Nguồn tin duy nhất là file `latest.yml`
đi kèm mỗi release — không có `latest.yml` thì app báo chưa có bản phát hành.

- **Lúc mở app:** kiểm tra ngầm sau 10 giây, nhưng CHỈ sau khi đã kích hoạt
  key. Chưa kích hoạt thì hỏi lại sau 10 phút, không chặn khởi động.
- **Định kỳ:** mặc định mỗi 6 giờ khi app đang chạy. Chỉnh bằng biến môi
  trường trong file `.env`: `CAP_NHAT_CHU_KY_GIO=6` (1–24; `0` = tắt kiểm
  tra định kỳ, chỉ còn lúc mở app và bấm tay).
- **Bấm tay:** nút "Cập nhật" ở chân thanh bên, mục "Kiểm tra bản cập nhật"
  trong menu khay hệ thống, và nút "Kiểm tra ngay" ngay trong trang Cập nhật
  (`/cap-nhat`).
- **Có bản mới:** hiện phiên bản hiện tại → phiên bản mới + ghi chú thay đổi
  (từ release notes), cho chọn "Cập nhật ngay" hoặc "Để sau". Chỉ tải khi
  người dùng đồng ý.
- **Không tự khởi động lại giữa lúc live:** tải xong mà đang nối live thì
  app báo "đã tải xong, sẽ cài khi hết live" và chờ rảnh liền ~3 phút mới
  cài; bấm "Thoát hẳn" ở khay thì cài luôn rồi mở lại.
- **Lỗi:** mất mạng hay chưa có release thì trang Cập nhật báo bằng tiếng
  Việt ngắn gọn ("Không có mạng…", "Chưa có bản phát hành nào…"), không hiện
  lỗi kỹ thuật dài, app không crash.

### Phát hành bản mới (cho người làm release)

1. Đổi `"version"` trong `package.json` (ví dụ `1.9.33`).
2. Commit rồi tạo tag trùng số đó: `git tag v1.9.33 && git push origin v1.9.33`.
3. Workflow `.github/workflows/release.yml` chạy trên `windows-latest`:
   `npm install` → `electron-builder --publish always` → đăng file cài
   `.exe` + `latest.yml` lên đúng release của tag. Token dùng sẵn
   `GITHUB_TOKEN` của repo, không cần tạo thêm.
4. Máy người dùng sẽ thấy bản mới ở lần kiểm tra kế tiếp.

Chưa có `package-lock.json` nên workflow dùng `npm install`. Sau lần build
thành công đầu tiên, commit file `package-lock.json` sinh ra rồi đổi bước cài
trong workflow sang `npm ci` cho chắc chắn. Build/packaging dùng config
`build` trong `package.json` (appId `com.gumballz.live`, target Windows
NSIS x64). Chưa chạy được build Windows trên máy này — cần chạy lần đầu trên
GitHub Actions (hoặc máy Windows có Node 22) để xác nhận pipeline và sinh
`latest.yml` đầu tiên; tới lúc đó cập nhật tự động mới hoạt động thật.
- **Logo lớp (loading animation):** `public/shared/logo-layers-v3/` vẫn là
  artwork cũ (chữ + chân dung của brand trước) — cần bộ layer GumballZ mới.
  Logo chính (`logo.png`, `loading-logo.png`) đã là logo GumballZ thật.
- **Ảnh demo:** các file `*-gumballz.png/.webp` trong `public/likeboard-admin/`
  đã đổi tên nhưng nội dung ảnh vẫn là ảnh mẫu cũ — cần ảnh mẫu GumballZ mới.
- **URL OBS đã đổi:** họ URL overlay đổi từ `/huutichsop/*` sang `/gumballz/*`
  (ví dụ `/gumballz/lopphu`). URL cũ dán trong OBS phải cập nhật tay.

## Recovery limits (từ bản gốc)

The application files were recovered as stored, preserving their original directory structure and UTF-8 text. This is source code that can be edited; it is not a reconstruction of files that were never shipped. The Electron/Chromium runtime, installer/build configuration, and a dependency lockfile are not part of this source tree. The recovered `package.json` has the app entry point and runtime dependencies but does not define development or packaging scripts, so a reproducible installer build still needs the original build configuration and matching Electron toolchain.

The source archive contained 4,143 regular files (146,328,698 bytes). REA reported complete ASAR inventory and extraction coverage, with no integrity contradictions.

Some packaged third-party assets are minified vendor distributions. Encrypted
asset files with the `.hts` suffix (AES-256-GCM, see `server/tai-nguyen-kin.js`)
are a technical format of the original app and were intentionally kept
unchanged — renaming them would break asset loading.
