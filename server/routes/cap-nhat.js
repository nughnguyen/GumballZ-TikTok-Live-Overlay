// Đường đi của giao diện cập nhật. Xem server/cap-nhat.js để biết vì sao có
// cái cầu nối này.
const express = require("express");
const capNhat = require("../cap-nhat");
const { laMayNay } = require("../mo-thu-muc");

const router = express.Router();

// Đọc thì mở: trạng thái cập nhật không phải bí mật, và trang này nằm ngoài lớp
// đăng nhập nên nó phải hỏi được ngay lúc vừa mở ra.
const { version: PHIEN_BAN_APP } = require("../../package.json");

// phienBanApp: số phiên bản đang chạy, cho chân thanh bên (public/shared/
// sidebar.js). phienBanHienTai trong trạng thái chỉ có sau lần kiểm tra đầu
// tiên, nên không dựa vào nó được.
router.get("/", (_req, res) => res.json({ ...capNhat.doc(), phienBanApp: PHIEN_BAN_APP }));

// Nhưng BẤM thì chỉ máy này. Server có thể đang nghe trên cả mạng LAN để xem
// Stream Deck bằng điện thoại — mà "tải bản mới rồi khởi động lại" là việc cắt
// sóng giữa buổi live. Đó phải là quyết định của người ngồi trước máy.
function chiMayNay(req, res, next) {
  if (laMayNay(req)) return next();
  res.status(403).json({ error: "Chỉ bấm được từ chính máy đang chạy app." });
}

router.post("/tai", chiMayNay, (_req, res) => {
  capNhat.hanhDong().tai();
  res.json({ ok: true });
});

// Nút "Kiểm tra cập nhật" ở chân thanh bên — thay cho mục cùng tên trong dải
// menu đã bỏ. Kết quả hiện ở cửa sổ cập nhật như khi bấm từ khay.
router.post("/kiem-tra", chiMayNay, (_req, res) => {
  const duoc = capNhat.hanhDong().kiemTra() !== false;
  res.status(duoc ? 200 : 501).json(duoc ? { ok: true } : { error: "Chỉ bản cài đặt mới kiểm tra được." });
});

router.post("/de-sau", chiMayNay, (_req, res) => {
  capNhat.hanhDong().deSau();
  res.json({ ok: true });
});

module.exports = router;
