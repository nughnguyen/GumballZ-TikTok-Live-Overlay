// Khuôn mặt mẫu vẽ tay — dùng khi chưa có camera thật:
//   • nền xem trước trong Studio (khi chưa lấy hình OBS);
//   • trang /mat-mau để chèn vào OBS làm "camera idol" thử (filter phồng má chạy lên nó được).
// khongNen = true: chỉ vẽ NGƯỜI (nền trong suốt) — để xem trước hiệu ứng tách nền.
// 23-11-2026 (chủ): idol nữ MẪU bằng ảnh (gpt-image, người không có thật) thay mặt vẽ tay — xem trước, quay bìa động,
// thẻ cửa hàng đều dùng ảnh này, KHÔNG BAO GIỜ dùng camera của người tạo hiệu ứng. Ảnh chưa nạp xong → vẽ tay như cũ.
// Mặt idol đặt quanh (0,5; 0,42) cho khớp điểm mặc định của chung.js (ma 0,37/0,47, mắt 0,41/0,4…).
const IDOL_MAU = (() => {
  const nap = (src) => {
    const im = new Image();
    im.src = src;
    im.onload = () => window.dispatchEvent(new Event("idol-mau-san"));
    return im;
  };
  return { nguoi: nap("/shared/idol-mau/idol.webp"), phong: nap("/shared/idol-mau/phong.webp") };
})();
const sanAnh = (im) => im.complete && im.naturalWidth > 0;
const TI_LE_IDOL = 0.9;
// Điểm mặc định (má, mắt…) đo trên mặt vẽ tay cỡ 1,2 → idol ảnh nhỏ hơn thì co lại quanh tâm mặt (0,5; 0,42).
IDOL_MAU.heSoDiem = () => (sanAnh(IDOL_MAU.nguoi) ? TI_LE_IDOL / 1.2 : 1);
function veIdolAnh(c, w, h, khongNen) {
  const { nguoi, phong } = IDOL_MAU;
  if (!sanAnh(nguoi)) return false;
  if (!khongNen && sanAnh(phong)) {
    const k = Math.max(w / phong.naturalWidth, h / phong.naturalHeight);
    c.drawImage(phong, (w - phong.naturalWidth * k) / 2, (h - phong.naturalHeight * k) / 2, phong.naturalWidth * k, phong.naturalHeight * k);
  }
  // Ảnh người 2:3, mặt ở (0,47; 0,30) của ảnh → đưa về (0,5; 0,42) của khung. Cao TI_LE lần khung — 23-11-2026 chủ
  // muốn khung "trung" như phòng live (thấy phòng), nên 0,9 thay 1,2; chung.js diem() co điểm mặc định theo IDOL_MAU.heSoDiem().
  const ih = h * TI_LE_IDOL, iw = (ih * nguoi.naturalWidth) / nguoi.naturalHeight;
  c.drawImage(nguoi, w * 0.5 - iw * 0.47, h * 0.42 - ih * 0.3, iw, ih);
  return true;
}
window.IDOL_MAU = IDOL_MAU;

function veMatMau(c, w, h, coChu, khongNen) {
  if (veIdolAnh(c, w, h, khongNen)) return;
  if (!khongNen) {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#2b2f4a");
    g.addColorStop(1, "#141522");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }
  // vai áo
  c.fillStyle = "#c2185b";
  c.beginPath();
  c.ellipse(w * 0.5, h * 0.92, w * 0.62, h * 0.24, 0, Math.PI, 0);
  c.fill();
  // cổ
  c.fillStyle = "#e9b48f";
  c.fillRect(w * 0.42, h * 0.56, w * 0.16, h * 0.12);
  // tóc sau
  c.fillStyle = "#1d1410";
  c.beginPath();
  c.ellipse(w * 0.5, h * 0.42, w * 0.36, h * 0.25, 0, 0, Math.PI * 2);
  c.fill();
  // mặt
  const da = c.createRadialGradient(w * 0.46, h * 0.38, 4, w * 0.5, h * 0.42, w * 0.32);
  da.addColorStop(0, "#ffd9bf");
  da.addColorStop(1, "#eab08a");
  c.fillStyle = da;
  c.beginPath();
  c.ellipse(w * 0.5, h * 0.43, w * 0.27, h * 0.175, 0, 0, Math.PI * 2);
  c.fill();
  // mái tóc
  c.fillStyle = "#1d1410";
  c.beginPath();
  c.ellipse(w * 0.5, h * 0.29, w * 0.3, h * 0.07, 0, Math.PI, 0);
  c.ellipse(w * 0.4, h * 0.31, w * 0.16, h * 0.05, -0.4, 0, Math.PI * 2);
  c.fill();
  // mắt
  for (const x of [0.41, 0.59]) {
    c.fillStyle = "#fff";
    c.beginPath();
    c.ellipse(w * x, h * 0.405, w * 0.05, h * 0.018, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#2b1a12";
    c.beginPath();
    c.arc(w * x, h * 0.405, w * 0.025, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#2b1a12";
    c.lineWidth = w * 0.012;
    c.beginPath();
    c.moveTo(w * (x - 0.06), h * 0.375);
    c.quadraticCurveTo(w * x, h * 0.36, w * (x + 0.06), h * 0.377);
    c.stroke();
  }
  // mũi + miệng + má hồng
  c.strokeStyle = "#c98a68";
  c.lineWidth = w * 0.01;
  c.beginPath();
  c.moveTo(w * 0.5, h * 0.43);
  c.quadraticCurveTo(w * 0.485, h * 0.47, w * 0.51, h * 0.472);
  c.stroke();
  c.fillStyle = "#d9534f";
  c.beginPath();
  c.ellipse(w * 0.5, h * 0.522, w * 0.065, h * 0.012, 0, 0, Math.PI);
  c.fill();
  c.fillStyle = "rgba(255,120,130,.35)";
  for (const x of [0.37, 0.63]) {
    c.beginPath();
    c.ellipse(w * x, h * 0.475, w * 0.055, h * 0.02, 0, 0, Math.PI * 2);
    c.fill();
  }
  if (!coChu) return;
  c.fillStyle = "rgba(255,255,255,.35)";
  c.font = `${Math.round(w * 0.035)}px system-ui`;
  c.textAlign = "center";
  c.fillText("Mặt mẫu — tab OBS → “Lấy hình OBS” để dùng camera thật", w * 0.5, h * 0.06);
}

window.veMatMau = veMatMau;
