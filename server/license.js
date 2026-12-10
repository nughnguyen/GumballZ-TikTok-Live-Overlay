// Kích hoạt bằng key GumballZ — xác minh LOCAL, không gọi máy chủ nào.
//
// Ba nguyên tắc, giữ nguyên từ bản kích hoạt bằng tài khoản đám mây cũ, vì
// cả ba đều là để app không bao giờ làm hỏng một buổi live:
//
//   1. QUYẾT ĐỊNH CHỐT LÚC KHỞI ĐỘNG, không xét lại giữa chừng. Key lưu trên
//      máy này đã hợp lệ thì buổi đó vẫn chạy hết; lần mở app sau mới kiểm
//      tra lại. Không có chuyện đang live thì key "hết hạn" rồi tắt phụt.
//
//   2. CHẠY NGOẠI TUYẾN HOÀN TOÀN. Key vĩnh viễn gắn Machine ID, xác minh
//      bằng public key nhúng trong app — mạng nhà rớt hay máy chủ bảo trì
//      cũng không ảnh hưởng gì tới buổi live.
//
//   3. CHỈ NÂNG, KHÔNG HẠ trong một phiên. Nhập key đúng giữa phiên thì mở
//      khoá ngay (không cần khởi động lại app). Không có đường tự động nào
//      khoá lại giữa chừng.
//
// Ngoại lệ duy nhất: người dùng TỰ BẤM huỷ kích hoạt. Xem hàm khoa() ở dưới.
const { USER_ROOT } = require("./paths");
const gzLicense = require("./gumballz-license.cjs"); // Node khong tu tim duoi .cjs khi require khong co duoi file

// Quyết định của PHIÊN NÀY. Middleware chỉ nhìn vào đây, không tính toán lại
// theo từng yêu cầu — đó là thứ giữ đúng nguyên tắc 1.
let choPhep = false;
let thongTinKey = null; // kết quả verify của key đang lưu (null khi chưa kích hoạt)

// Tình trạng theo dữ liệu đang lưu, không gọi mạng.
function trangThai() {
  const kq = gzLicense.checkSavedLicense(USER_ROOT);
  if (!kq.valid) return { ok: false, lyDo: "chua-kich-hoat", machineId: kq.machineId, reason: kq.reason };
  return {
    ok: true,
    machineId: kq.machineId,
    customer: kq.customer,
    plan: kq.plan,
    expiresAt: kq.expiresAt,
    issuedAt: kq.issuedAt,
  };
}

// Chốt quyết định cho phiên này, gọi đúng một lần lúc khởi động.
function chot() {
  const tt = trangThai();
  choPhep = tt.ok;
  thongTinKey = tt.ok ? tt : null;
  return choPhep;
}

const dangChoPhep = () => choPhep;

// Kiểm tra lại key đã lưu (không gọi mạng). Dùng khi người dùng vừa nhập key
// xong ở màn kích hoạt, hoặc bấm "Thử lại". Thành công thì mở khoá ngay cho
// phiên này (nguyên tắc 3).
function xacThuc() {
  const tt = trangThai();
  if (tt.ok) {
    choPhep = true;
    thongTinKey = tt;
    return { ok: true, ...tt };
  }
  return { ok: false, lyDo: "chua-kich-hoat", machineId: tt.machineId, message: tt.reason };
}

// Nhập key mới và lưu lại. Key đúng (chữ ký + đúng Machine ID) thì mở khoá
// ngay, không cần khởi động lại app.
function kichHoat(key) {
  const kq = gzLicense.activateAndSaveLicense(USER_ROOT, key);
  if (!kq.valid) return { ok: false, lyDo: "key-khong-hop-le", machineId: kq.machineId, message: kq.reason };
  choPhep = true;
  thongTinKey = { ok: true, machineId: kq.machineId, customer: kq.customer, plan: kq.plan, expiresAt: kq.expiresAt, issuedAt: kq.issuedAt };
  return { ok: true, ...thongTinKey };
}

// Thông tin mua key cho màn kích hoạt: Machine ID, mã chuyển khoản riêng của
// máy, giá, ngân hàng, Zalo admin, link QR VietQR.
function thongTinMua() {
  const purchase = gzLicense.getOrCreatePurchaseCode(USER_ROOT);
  const machineId = gzLicense.getMachineId();
  const qrUrl =
    `https://img.vietqr.io/image/${purchase.bank}-${purchase.accountNumber}-payos.svg` +
    `?amount=${purchase.amount}&addInfo=${encodeURIComponent(purchase.code)}` +
    `&accountName=${encodeURIComponent(purchase.accountName.replace(/ /g, "+"))}`;
  return {
    machineId,
    purchaseCode: purchase.code,
    amount: purchase.amount,
    bank: purchase.bank,
    accountNumber: purchase.accountNumber,
    accountName: purchase.accountName,
    zalo: purchase.zalo,
    qrUrl,
  };
}

// Huỷ kích hoạt ngay lập tức, không chờ tới lần mở app sau.
//
// Đây là NGOẠI LỆ DUY NHẤT của nguyên tắc 1, và nó có lý do: đăng xuất là việc
// người dùng CHỦ ĐỘNG làm. Người vừa bấm huỷ kích hoạt mong thấy app quay về
// màn kích hoạt; bắt họ đóng rồi mở lại mới thấy tác dụng thì cái nút đó trông
// như hỏng.
//
// Chỉ gọi từ đường huỷ kích hoạt do người dùng bấm. Đừng dùng cho bất cứ tình
// huống tự động nào.
function khoa() {
  choPhep = false;
  thongTinKey = null;
  gzLicense.clearSavedLicense(USER_ROOT);
}

// Trạng thái đầy đủ cho giao diện: vừa quyết định của phiên, vừa tình hình thật
// theo dữ liệu lưu.
function baoCao() {
  const tt = trangThai();
  return {
    dangChoPhep: choPhep,
    hopLe: tt.ok,
    lyDo: tt.ok ? null : "chua-kich-hoat",
    machineId: tt.machineId,
    customer: tt.customer || null,
    plan: tt.plan || null,
    expiresAt: tt.expiresAt ?? null,
    reason: tt.reason || null,
  };
}

// Màn kích hoạt bấm "Thử lại": kiểm tra lại key đã lưu.
const thuLai = () => xacThuc();

// Giữ lại tên hàm cũ để các chỗ gọi cũ không vỡ — nhưng giờ không còn "suất
// đang chạy" trên máy chủ nữa nên chúng chỉ là no-op.
async function nhipGiuSuat() {
  return { ok: true, bo: true };
}

async function traSuat() {
  return;
}

module.exports = {
  trangThai,
  xacThuc,
  chot,
  khoa,
  dangChoPhep,
  baoCao,
  nhipGiuSuat,
  traSuat,
  thuLai,
  kichHoat,
  thongTinMua,
  get thongTinKey() {
    return thongTinKey;
  },
};