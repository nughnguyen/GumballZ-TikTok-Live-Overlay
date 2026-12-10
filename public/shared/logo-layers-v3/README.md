# GumballZ — logo loading layers

Các layer mà loader `../brand-loading.js` ráp lại khi mở app (giữ nguyên tên
file `base` / `note` / `name` / `live` / `person.png`).

- `base.png`: 1254 × 1254, logo GumballZ (mèo xanh) đặt giữa canvas trong suốt.
- `note.png`: 1230 × 1278, biểu tượng nốt nhạc ngọc trai (không mang brand).
- `name.png`: 2172 × 724, trong suốt — chỗ cho wordmark "GumballZ" 3D khi có
  file thật (wordmark cũ đã gỡ).
- `live.png`: 1774 × 887, trong suốt — chỗ cho wordmark "LIVE" 3D khi có file thật.
- `person.png`: 1313 × 1198, trong suốt — chỗ cho chân dung khi có file thật.

Khung chân dung, huy hiệu LIVE, sao và quỹ đạo là đối tượng CSS có thể co giãn.
Mọi phần vẫn tách riêng trong suốt lần giữ cuối. Logo gốc chỉ giữ làm dự phòng
khi không có script. Loader không gọi API tạo ảnh lúc chạy.

Cài đặt chuyển động: `../brand-loading.js` và `../brand-loading.css`.

Xem trước: http://127.0.0.1:4010/likeboard-admin/loading-preview.html?v=layers3
