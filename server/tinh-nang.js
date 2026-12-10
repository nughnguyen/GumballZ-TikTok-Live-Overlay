// Tính năng của app — nay mở hết cho máy đã kích hoạt key GumballZ vĩnh viễn.
//
// Trước đây quyền nằm ở MÁY CHỦ (TODO-GumballZ-domain, bảng AppFeature): dùng
// thử 30 ngày một lần cho mỗi tài khoản, rồi mua theo gói ngày, trả bằng KC.
// Từ bản này: máy nào đã kích hoạt key vĩnh viễn thì dùng được TẤT CẢ tính
// năng, không còn dùng thử, không còn mua gói, không còn trả KC.
//
// Giữ nguyên giao diện lớp cũ (duocDung / trangThai / lamMoi / batDauDungThu /
// datMua / muaBangKc / traDon + sự kiện "doi") để các trang quản trị cũ không
// phải sửa — chúng chỉ thấy mọi tính năng đều "đã mở, trọn đời". Các đường mua
// / dùng thử cũ giờ trả về "đã mở sẵn" thay vì gọi máy chủ.
//
// Ba luật của lớp kích hoạt (server/license.js) vẫn giữ: chốt lúc mở app, chạy
// ngoại tuyến hoàn toàn, chỉ mở thêm trong phiên.
const { EventEmitter } = require("events");

// Mọi mã tính năng từng bị khoá sau paywall: Hủ quà, trò chơi trong hủ, tính
// năng nâng cao (Vào phòng), vòng quay, trò chơi Chùa, mẫu BXH Rồng Vàng, và
// các bộ giao diện Donate trả phí (khớp BO_TRA_PHI bên server/donate.js).
const MA_TINH_NANG = [
  "hu-qua",
  "tro-choi-hu",
  "nang-cao",
  "vong-quay",
  "tro-choi-chua",
  "bxh-rong-vang",
  "giao-dien-dang-yeu",
  "giao-dien-noel",
  "giao-dien-hoang-kim",
  "giao-dien-ngan-ha",
  "giao-dien-anh-dao",
  "giao-dien-tet",
  "giao-dien-chua",
];

// Hạn "trọn đời": các trang cũ nhận ra gói trọn đời bằng hạn năm 9999.
const HAN_TRON_DOI = "9999-12-31T00:00:00.000Z";

class TinhNang extends EventEmitter {
  // `license` là server/license.js (quyết định chốt lúc khởi động). Truyền vào
  // để tools/ chạy thử được không cần license thật.
  constructor({ settings, license, cloud } = {}) {
    super();
    // Tham số `cloud` cũ giữ lại cho tương thích với chỗ gọi cũ, nhưng lớp
    // này không còn gọi máy chủ nữa.
    void settings;
    void cloud;
    this.license = license || null;
  }

  // Máy đã kích hoạt key thì được dùng mọi tính năng. Chưa kích hoạt thì lớp
  // kích hoạt ở server/index.js đã chặn từ trước, nên ở đây không bao giờ
  // phải tự khoá thêm.
  daKichHoat() {
    if (!this.license) return false;
    if (typeof this.license.dangChoPhep === "function") return this.license.dangChoPhep();
    return false;
  }

  // Câu hỏi duy nhất phần còn lại của app cần.
  duocDung(_ma) {
    return this.daKichHoat();
  }

  danhSach() {
    return MA_TINH_NANG.map((ma) => ({
      ma,
      hetHan: HAN_TRON_DOI,
      tronDoi: true,
      trangThai: "da-mo",
      daDungThu: false,
    }));
  }

  // Bản gọn cho giao diện.
  trangThai() {
    const kichHoat = this.daKichHoat();
    return {
      layLuc: Date.now(),
      loi: null,
      // Giữ tên trường cũ cho các trang quản trị: chúng dùng `dangNhap` để
      // biết có được dùng tính năng không. Từ bản này nó có nghĩa là "máy
      // đã kích hoạt key" — không còn đăng nhập tài khoản nữa. (Máy chưa
      // kích hoạt thì lớp kích hoạt đã chặn từ trước, nên trang không bao
      // giờ thấy giá trị false này trong thực tế.)
      dangNhap: kichHoat,
      kichHoat,
      tinhNang: this.danhSach().map((q) => ({
        ...q,
        duocDung: kichHoat,
        conNgay: null, // trọn đời: không đếm ngày
        quaHanTrongPhien: false,
      })),
    };
  }

  // Không còn máy chủ để hỏi: trạng thái chỉ đổi khi key đổi, mà key đổi thì
  // app đã quay về màn kích hoạt. Trả luôn trạng thái hiện tại.
  async lamMoi() {
    return this.trangThai();
  }

  lamMoiNeuCu() {
    return Promise.resolve(this.trangThai());
  }

  batHoiDinhKy() {
    // Không còn gì để hỏi định kỳ nữa.
  }

  // Các đường mua / dùng thử cũ: tính năng đã mở sẵn với key vĩnh viễn nên
  // trả về thành công ngay, không gọi máy chủ, không trừ tiền. Giữ lại để các
  // nút cũ trên giao diện không báo lỗi.
  async batDauDungThu(_ma) {
    this.emit("doi", { moThem: true });
    return { ok: true, daMo: true, message: "Tính năng đã mở sẵn với key GumballZ vĩnh viễn — không cần dùng thử." };
  }

  datMua(_ma, _ngay) {
    this.emit("doi", { moThem: true });
    return Promise.resolve({ ok: true, daMo: true, message: "Tính năng đã mở sẵn với key GumballZ vĩnh viễn — không cần mua thêm." });
  }

  async muaBangKc(_ma, _ngay, _maGiaoDich) {
    this.emit("doi", { moThem: true });
    return { ok: true, daMo: true, message: "Tính năng đã mở sẵn với key GumballZ vĩnh viễn — không cần trả KC." };
  }

  // Không còn đơn mua nào để tra: tính năng đã mở sẵn.
  async traDon(_maDon) {
    return { status: "DA_MO", message: "Tính năng đã mở sẵn với key GumballZ vĩnh viễn." };
  }
}

module.exports = TinhNang;
