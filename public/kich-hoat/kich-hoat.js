// Màn kích hoạt bằng key GumballZ — không còn đăng nhập tài khoản đám mây.
//
// Mở trang: hỏi /api/license/status để lấy Machine ID, mã chuyển khoản riêng
// của máy (GZLV-XXXXXX), thông tin ngân hàng và link QR VietQR. Nhập key đúng
// (chữ ký + đúng Machine ID) thì server lưu key và mở khoá ngay, trang tự
// chuyển sang /admin/.
const oLoi = document.getElementById("loi");
const oMachine = document.getElementById("machineId");
const oPayCode = document.getElementById("payCode");
const oPayQr = document.getElementById("payQr");
const oKey = document.getElementById("licenseKey");
const nutKichHoat = document.getElementById("kich-hoat");

let maCk = "";
let soTaiKhoan = "";

function bao(chu, laTin) {
  oLoi.textContent = chu;
  oLoi.classList.toggle("la-tin", Boolean(laTin));
  oLoi.hidden = false;
}

async function saoChep(chu, thongBao) {
  try {
    await navigator.clipboard.writeText(chu);
    bao(thongBao, true);
  } catch {
    bao("Không sao chép được — bôi đen rồi bấm Ctrl+C.", false);
  }
}

document.getElementById("copyMachine").addEventListener("click", () => saoChep(oMachine.textContent, "Đã sao chép Machine ID."));
document.getElementById("copyPayCode").addEventListener("click", () => {
  if (maCk) saoChep(maCk, "Đã sao chép nội dung chuyển khoản.");
});
document.getElementById("copyPayAccount").addEventListener("click", () => {
  if (soTaiKhoan) saoChep(soTaiKhoan, "Đã sao chép số tài khoản OCB.");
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
    bao("Không lấy được thông tin kích hoạt từ app. Khởi động lại app rồi thử lại.");
    return;
  }
  // Máy đã kích hoạt rồi (mở trang này trong lúc app vẫn chạy) thì về thẳng admin.
  if (tt.license?.dangChoPhep) {
    location.href = "/admin/";
    return;
  }
  oMachine.textContent = tt.machineId || "Không đọc được Machine ID";
  maCk = String(tt.purchaseCode || "");
  soTaiKhoan = String(tt.accountNumber || "");
  oPayCode.textContent = maCk || "Không tạo được mã";
  document.getElementById("payBank").textContent = tt.bank || "OCB";
  document.getElementById("payAccount").textContent = soTaiKhoan || "—";
  document.getElementById("payName").textContent = tt.accountName || "—";
  if (tt.qrUrl) oPayQr.src = tt.qrUrl;
})();

// --- Kích hoạt --------------------------------------------------------------
nutKichHoat.addEventListener("click", async () => {
  const key = oKey.value.trim();
  if (!key) return bao("Nhập key GumballZ-LV- để tiếp tục.");
  nutKichHoat.disabled = true;
  nutKichHoat.textContent = "Đang kiểm tra key…";
  oLoi.hidden = true;
  try {
    const res = await fetch("/api/license/activate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Key không hợp lệ.");
    bao("Kích hoạt thành công. Đang mở ứng dụng…", true);
    setTimeout(() => {
      location.href = "/admin/";
    }, 1200);
  } catch (error) {
    bao(error.message);
    nutKichHoat.disabled = false;
    nutKichHoat.textContent = "Kích hoạt bằng key đã mua";
  }
});
