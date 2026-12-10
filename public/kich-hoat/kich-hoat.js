// Màn kích hoạt bằng key GumballZ — không còn đăng nhập tài khoản đám mây.
//
// Mở trang: hỏi /api/license/status để lấy Machine ID, mã chuyển khoản riêng
// của máy (GZLV-XXXXXX) và thông tin ngân hàng. Có 4 gói như mẫu chung:
// dùng thử 7 ngày (miễn phí, 1 lần/máy), 30 ngày 199.000đ, 1 năm 399.000đ,
// vĩnh viễn 799.000đ. Chọn gói nào thì mã QR, số tiền và nội dung chuyển
// khoản đổi theo gói đó (nội dung = mã của máy + mã gói, vd "GZLV-K7M2P9 30D")
// để admin đối soát bill và cấp đúng key. Nhập key đúng (chữ ký + đúng
// Machine ID + còn hạn) thì server lưu key và mở khoá ngay, trang tự chuyển
// sang /admin/.
const oMsg = document.getElementById("msg");
const oMachine = document.getElementById("mid");
const oNote = document.getElementById("note");
const oAmount = document.getElementById("amount");
const oQr = document.getElementById("qr");
const oOwner = document.getElementById("owner");
const oKey = document.getElementById("key");
const oPay = document.getElementById("pay");
const oTrial = document.getElementById("trial");
const nutKichHoat = document.getElementById("activate");
const nutZalo = document.getElementById("zalo");
const nutTrial = document.getElementById("startTrial");

const GOI = {
  TRIAL: { gia: 0, ten: "Dùng thử 7 ngày" },
  "30D": { gia: 199000, ten: "Gói 30 ngày" },
  "1Y": { gia: 399000, ten: "Gói 1 năm" },
  LIFE: { gia: 799000, ten: "Gói vĩnh viễn" },
};
const plan = () => document.querySelector("[name=p]:checked");

let maCk = "";
let nganHang = "OCB";
let soTaiKhoan = "";
let tenChuTk = "";
let daCoThongTin = false;

function bao(chu, laLoi) {
  oMsg.textContent = chu;
  oMsg.classList.toggle("err", Boolean(laLoi));
}

async function saoChep(chu, thongBao) {
  try {
    await navigator.clipboard.writeText(chu);
    bao(thongBao, false);
    return true;
  } catch {
    bao("Không sao chép được — bôi đen rồi bấm Ctrl+C.", true);
    return false;
  }
}

function noiDungCk() {
  return maCk ? `${maCk} ${plan().value}` : "";
}

function veLai() {
  const p = plan();
  const laThu = p.value === "TRIAL";
  oPay.hidden = laThu;
  oTrial.hidden = !laThu;
  if (laThu || !daCoThongTin) return;
  const goi = GOI[p.value];
  oAmount.textContent = goi.gia.toLocaleString("vi-VN") + "đ";
  oNote.textContent = noiDungCk();
  oQr.innerHTML = "";
  const anh = document.createElement("img");
  anh.alt = "Mã QR thanh toán";
  anh.src =
    `https://img.vietqr.io/image/${nganHang}-${soTaiKhoan}-payos.svg` +
    `?amount=${goi.gia}&addInfo=${encodeURIComponent(noiDungCk())}` +
    `&accountName=${encodeURIComponent(tenChuTk)}`;
  oQr.appendChild(anh);
}

document.querySelectorAll("[name=p]").forEach((r) => {
  r.addEventListener("change", veLai);
});

document.getElementById("copy").addEventListener("click", () => {
  if (oMachine.value && !oMachine.value.startsWith("Đang đọc")) {
    saoChep(oMachine.value, "Đã sao chép Machine ID.");
  }
});

nutZalo.addEventListener("click", async () => {
  if (!daCoThongTin) return bao("Đang tải thông tin thanh toán, thử lại sau giây lát.", true);
  const goi = GOI[plan().value];
  const tinNhan = `Mình đã thanh toán ${goi.ten} (${goi.gia.toLocaleString("vi-VN")}đ), nội dung CK ${noiDungCk()}. Machine ID: ${oMachine.value}`;
  await saoChep(tinNhan, "Đã sao chép tin nhắn. Dán vào Zalo và đính kèm ảnh bill.");
  window.open("https://zalo.me/0388205003", "_blank", "noopener");
});

nutTrial.addEventListener("click", async () => {
  const tinNhan = `Mình muốn nhận key dùng thử 7 ngày GumballZ Live. Machine ID: ${oMachine.value}`;
  await saoChep(tinNhan, "Đã sao chép tin nhắn. Dán vào Zalo để nhận key dùng thử.");
  window.open("https://zalo.me/0388205003", "_blank", "noopener");
});

// --- Mở trang ---------------------------------------------------------------
(async function moTrang() {
  let tt = null;
  try {
    tt = await fetch("/api/license/status").then((r) => r.json());
  } catch {
    tt = null;
  }
  if (!tt) {
    bao("Không lấy được thông tin kích hoạt từ app. Khởi động lại app rồi thử lại.", true);
    return;
  }
  // Máy đã kích hoạt rồi (mở trang này trong lúc app vẫn chạy) thì về thẳng admin.
  if (tt.license && tt.license.dangChoPhep) {
    location.href = "/admin/";
    return;
  }
  oMachine.value = tt.machineId || "Không đọc được Machine ID";
  maCk = String(tt.purchaseCode || "");
  nganHang = tt.bank || "OCB";
  soTaiKhoan = String(tt.accountNumber || "");
  tenChuTk = String(tt.accountName || "");
  oOwner.textContent = tenChuTk ? `${tenChuTk} (${nganHang} ${soTaiKhoan})` : "";
  daCoThongTin = Boolean(maCk && soTaiKhoan);
  if (!daCoThongTin) {
    oQr.innerHTML = "<span>Không tạo được mã QR — thử mở lại app.</span>";
    oNote.textContent = "Không tạo được mã";
  }
  veLai();
})();

// --- Kích hoạt --------------------------------------------------------------
nutKichHoat.addEventListener("click", async () => {
  const key = oKey.value.trim();
  if (!key) return bao("Nhập key GumballZ-LV- để tiếp tục.", true);
  nutKichHoat.disabled = true;
  nutKichHoat.textContent = "Đang kiểm tra key…";
  try {
    const res = await fetch("/api/license/activate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Key không hợp lệ.");
    bao("Kích hoạt thành công. Đang mở ứng dụng…", false);
    setTimeout(() => {
      location.href = "/admin/";
    }, 1200);
  } catch (error) {
    bao(error.message, true);
    nutKichHoat.disabled = false;
    nutKichHoat.textContent = "Kích hoạt";
  }
});
