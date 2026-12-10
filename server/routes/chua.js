// Chùa Công Đức (04-11-2026) — trang cài nằm sau lớp đăng nhập. Lớp phủ OBS không gọi được tới đây, nó nhận mọi
// thứ qua socket ("chua-trang-thai", "chua-hieu-ung"). Cấu hình mốc / danh hiệu / tên chùa lưu trên web qua
// /api/donate/config như mục Donate — ở đây chỉ có phần sống trong app (bật trò, vị trí khung, nút thử).
const express = require('express');
module.exports = function createChuaRouter(chua) {
  const router = express.Router();
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  // Như routes/donate.js: cookie quản trị không được biến form ở website khác thành lệnh điều khiển app.
  router.use((req, res, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
    if (!req.is('application/json')) return res.status(415).json({ error: 'Vui lòng gửi dữ liệu JSON.' });
    const origin = req.get('origin');
    if (origin && origin !== `${req.protocol}://${req.get('host')}`) return res.status(403).json({ error: 'Yêu cầu phải được gửi từ chính ứng dụng GumballZ.' });
    next();
  });
  const action = fn => async (req, res) => { try { res.json(await fn(req)); } catch (error) { res.status(error.status >= 400 && error.status < 600 ? error.status : 400).json({ error: error.message || 'Không thực hiện được thao tác.' }); } };
  router.get('/', (_req, res) => res.json(chua.state()));
  router.post('/controls', action(req => chua.controls(req.body || {})));
  router.post('/thu', action(req => chua.thu(String(req.body?.loai || ''), { chiXemTruoc: req.body?.chiXemTruoc === true })));
  // Idol ↔ người xem (08-11-2026): Đã làm xong lời hứa — trang Chùa và Bảng điều khiển nổi (pad) bấm khi live.
  router.get('/su-phu', (_req, res) => res.json(chua.suPhu()));
  router.post('/xong-hua', action(req => chua.xongHua(String(req.body?.id || ''))));
  // mp3 giọng chùa cảm ơn quà TikTok (06-11-2026) — lớp phủ chua.live hỏi khi hiệu ứng nghi lễ có cờ doc (web tạo giọng).
  // Ảnh Idol trên chùa (data URL lưu trong app) — lớp phủ chua.live nạp bằng <img>.
  router.get('/anh', (_req, res) => { try { const { type, body } = chua.anhTep(); res.type(type).send(body); } catch (error) { res.status(error.status || 404).json({ error: error.message }); } });
  router.get('/tieng-qua', async (req, res) => {
    try { const mp3 = await chua.tiengQua(req.query || {}); res.type('audio/mpeg').send(mp3); }
    catch (error) { res.status(error.status >= 400 && error.status < 600 ? error.status : 502).json({ error: error.message || 'Chưa có giọng đọc.' }); }
  });
  // Thí chủ đang chờ xác minh ID TikTok trên trang này + Idol bấm Gộp (04-11-2026 khuya) — chuyển thẳng lên web.
  router.get('/cho-xac-minh', action(() => chua.choXacMinh()));
  router.post('/xac-nhan', action(req => chua.xacNhan(String(req.body?.donorId || ''))));
  // Gửi ngay hàng đợi quà + hỏi lại bảng công đức (nút "Kiểm tra lại").
  router.post('/sync', action(async () => { await chua.guiDi({ ep: true }); await chua.guiXacMinh({ ep: true }); await chua.hoiTrangThai({ ep: true }); return chua.state(); }));
  return router;
};
