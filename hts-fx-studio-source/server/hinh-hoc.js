// Đổi toạ độ giữa MÀN HÌNH OBS (canvas) và ẢNH GỐC của một nguồn (uv 0..1 mà
// shader nhìn thấy).
//
// Vì sao cần: người dùng bấm chọn má trên ảnh chụp của cảnh (toạ độ màn hình) —
// dép phải bay tới đúng chỗ đó trên lớp phủ, còn shader phồng má thì làm việc
// trên ảnh gốc của camera, TRƯỚC khi OBS cắt (crop) và co giãn nó vào khung.
//
// Cách OBS đặt một nguồn (scene item): lấy hộp hình (sau crop, sau co giãn hoặc
// khung bounds), đặt ĐIỂM NEO (alignment) của hộp vào (positionX, positionY), rồi
// XOAY cả hộp quanh chính điểm neo đó, chiều kim đồng hồ (y hướng xuống).
// Scale âm = lật hình. Nguồn là nhóm (group) thì ảnh gốc là cả nhóm (sourceWidth ×
// sourceHeight của nhóm) — filter đặt trên nhóm cũng nhìn đúng ảnh đó.
//
// Máy chủ (08-11): nhóm "Cam ngang" xoay 90° để dựng camera ngang thành dọc —
// bản cũ chặn hẳn nguồn có xoay nên app "không nhận" nguồn này.

const CANH = { TRAI: 1, PHAI: 2, TREN: 4, DUOI: 8 };

// Độ lệch của điểm neo so với góc trên-trái của một hộp rộng w cao h (w, h có thể âm khi lật).
function lechNeo(alignment, w, h) {
  const a = Number(alignment) || 0;
  const x = a & CANH.TRAI ? 0 : a & CANH.PHAI ? w : w / 2;
  const y = a & CANH.TREN ? 0 : a & CANH.DUOI ? h : h / 2;
  return { x, y };
}

// Xoay điểm (x, y) quanh (ox, oy) một góc `do` độ, chiều kim đồng hồ trên màn hình.
function xoayQuanh(x, y, ox, oy, deg) {
  if (!deg) return { x, y };
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r), s = Math.sin(r);
  const dx = x - ox, dy = y - oy;
  return { x: ox + dx * c - dy * s, y: oy + dx * s + dy * c };
}
// Màn hình → toạ độ "như thể nguồn không xoay" (cùng điểm neo), và ngược lại.
const boXoay = (t, x, y) => xoayQuanh(x, y, t.positionX, t.positionY, -(t.rotation || 0));
const apXoay = (t, x, y) => xoayQuanh(x, y, t.positionX, t.positionY, t.rotation || 0);

// Hộp mà phần hình (sau crop) chiếm trên màn hình KHI CHƯA XOAY: { x, y, w, h } pixel màn hình
// (w, h luôn dương), cùng lật ngang/dọc. Có xoay thì hộp thật = hộp này xoay quanh điểm neo.
function hopHienThi(t) {
  const cw = Math.max(1, t.sourceWidth - (t.cropLeft || 0) - (t.cropRight || 0));
  const ch = Math.max(1, t.sourceHeight - (t.cropTop || 0) - (t.cropBottom || 0));
  const loaiKhung = t.boundsType || "OBS_BOUNDS_NONE";
  const latX = (t.scaleX || 1) < 0, latY = (t.scaleY || 1) < 0;
  if (loaiKhung === "OBS_BOUNDS_NONE") {
    // Không khung: OBS tính điểm neo theo kích thước CÓ DẤU — lật với neo trên-trái thì hình
    // nằm về phía trái điểm neo.
    const ws = cw * (t.scaleX || 1), hs = ch * (t.scaleY || 1);
    const neo = lechNeo(t.alignment, ws, hs);
    const gx = t.positionX - neo.x, gy = t.positionY - neo.y;
    return { x: Math.min(gx, gx + ws), y: Math.min(gy, gy + hs), w: Math.abs(ws), h: Math.abs(hs), cw, ch, latX, latY };
  }
  const bw = t.boundsWidth, bh = t.boundsHeight;
  let w, h, s;
  switch (loaiKhung) {
    case "OBS_BOUNDS_STRETCH":
      w = bw;
      h = bh;
      break;
    case "OBS_BOUNDS_SCALE_OUTER":
      s = Math.max(bw / cw, bh / ch);
      break;
    case "OBS_BOUNDS_SCALE_TO_WIDTH":
      s = bw / cw;
      break;
    case "OBS_BOUNDS_SCALE_TO_HEIGHT":
      s = bh / ch;
      break;
    case "OBS_BOUNDS_MAX_ONLY":
      s = Math.min(1, bw / cw, bh / ch);
      break;
    default: // OBS_BOUNDS_SCALE_INNER
      s = Math.min(bw / cw, bh / ch);
  }
  if (w === undefined) {
    w = cw * s;
    h = ch * s;
  }
  const neo = lechNeo(t.alignment, bw, bh);
  // Bên trong khung (bounds), hình được canh theo boundsAlignment.
  const trong = lechNeo(t.boundsAlignment, bw - w, bh - h);
  return { x: t.positionX - neo.x + trong.x, y: t.positionY - neo.y + trong.y, w, h, cw, ch, latX, latY };
}

// Tâm hình thật trên màn hình (đã tính xoay).
function tamHinh(t) {
  const hop = hopHienThi(t);
  return apXoay(t, hop.x + hop.w / 2, hop.y + hop.h / 2);
}

// Điểm trên màn hình (pixel) → uv trên ảnh gốc của nguồn. Trả null nếu nằm ngoài nguồn.
function manHinhSangUv(t, px, py) {
  const hop = hopHienThi(t);
  const p = boXoay(t, px, py);
  let fx = (p.x - hop.x) / hop.w;
  let fy = (p.y - hop.y) / hop.h;
  if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return null;
  if (hop.latX) fx = 1 - fx;
  if (hop.latY) fy = 1 - fy;
  return {
    u: ((t.cropLeft || 0) + fx * hop.cw) / t.sourceWidth,
    v: ((t.cropTop || 0) + fy * hop.ch) / t.sourceHeight,
  };
}

// Ngược lại: uv trên ảnh gốc → pixel màn hình (để dép bay tới đúng chỗ má).
function uvSangManHinh(t, u, v) {
  const hop = hopHienThi(t);
  let fx = (u * t.sourceWidth - (t.cropLeft || 0)) / hop.cw;
  let fy = (v * t.sourceHeight - (t.cropTop || 0)) / hop.ch;
  if (hop.latX) fx = 1 - fx;
  if (hop.latY) fy = 1 - fy;
  return apXoay(t, hop.x + fx * hop.w, hop.y + fy * hop.h);
}

// Bán kính (tính theo phần chiều cao ảnh gốc) → pixel màn hình. Xoay không đổi độ dài.
function banKinhManHinh(t, banKinhUv) {
  const hop = hopHienThi(t);
  return (banKinhUv * t.sourceHeight * hop.h) / hop.ch;
}

module.exports = { hopHienThi, tamHinh, manHinhSangUv, uvSangManHinh, banKinhManHinh, lechNeo, xoayQuanh };
