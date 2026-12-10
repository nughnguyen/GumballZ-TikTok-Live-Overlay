// Đồng hồ đếm ngược dùng chung cho MỌI trò chơi (18-11-2026). Không biết gì về quà, OBS hay socket —
// chỉ giữ "còn bao nhiêu ms", cộng / trừ, tạm dừng, và báo "het" khi về 0. Kiểu trò chơi (kieu/*.js)
// quyết định quà nào làm gì với đồng hồ; bộ quản lý (quan-ly.js) lo OBS + lớp phủ.
//
// `gio` (hàm trả ms) truyền vào được để chạy thử không phải chờ đồng hồ thật.
const { EventEmitter } = require("node:events");

class DongHo extends EventEmitter {
  constructor({ gio = () => Date.now() } = {}) {
    super();
    this.gio = gio;
    this.hen = null;
    this.datLai();
  }

  datLai() {
    clearTimeout(this.hen);
    this.hen = null;
    this.chay = false;
    this.tamDung = false;
    this.hetLuc = 0; // mốc về 0 khi đang chạy (không dừng)
    this.giuMs = 0; // ms còn lại lúc tạm dừng
    this.batDauLuc = 0;
    this.dinhMs = 0; // lượng còn lại lớn nhất của màn — thanh tiến độ trên sóng tính theo nó
  }

  conLai() {
    if (!this.chay) return 0;
    if (this.tamDung) return this.giuMs;
    return Math.max(0, this.hetLuc - this.gio());
  }

  batDau(ms = 0) {
    this.datLai();
    this.chay = true;
    this.batDauLuc = this.gio();
    this.hetLuc = this.batDauLuc;
    return this.dat(ms);
  }

  // Đặt thẳng lượng còn lại (ms). Về 0 → "het".
  dat(ms) {
    if (!this.chay) return 0;
    const sau = Math.max(0, Math.round(Number(ms) || 0));
    if (this.tamDung) this.giuMs = sau;
    else this.hetLuc = this.gio() + sau;
    this.dinhMs = Math.max(this.dinhMs, sau);
    this.henHet();
    return sau;
  }

  // Cộng (âm = trừ). Trả số ms THỰC đổi sau khi chặn trần / chặn 0.
  cong(ms, { tran = Infinity } = {}) {
    if (!this.chay) return 0;
    const truoc = this.conLai();
    const sau = Math.max(0, Math.min(tran, truoc + (Number(ms) || 0)));
    this.dat(sau);
    return sau - truoc;
  }

  datTamDung(bat) {
    bat = Boolean(bat);
    if (!this.chay || bat === this.tamDung) return this.tamDung;
    if (bat) {
      this.giuMs = this.conLai();
      this.tamDung = true;
    } else {
      this.tamDung = false;
      this.hetLuc = this.gio() + this.giuMs;
    }
    this.henHet();
    return this.tamDung;
  }

  dung() {
    const daChay = this.chay;
    this.datLai();
    return daChay;
  }

  henHet() {
    clearTimeout(this.hen);
    this.hen = null;
    if (!this.chay || this.tamDung) return;
    const ms = this.hetLuc - this.gio();
    if (ms <= 0) {
      this.chay = false; // emit sau khi đã ở trạng thái nghỉ — người nghe đọc conLai() ra 0
      this.emit("het");
      return;
    }
    this.hen = setTimeout(() => this.henHet(), ms + 15);
    this.hen.unref?.();
  }
}

module.exports = DongHo;
