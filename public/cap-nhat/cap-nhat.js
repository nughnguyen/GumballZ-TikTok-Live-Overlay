// Giao diện cập nhật. Trang này KHÔNG tự biết gì về autoUpdater — nó chỉ vẽ lại
// đúng cái trạng thái mà tiến trình chính đẩy sang, và gửi lại đúng hai lời
// yêu cầu: "tải đi" và "để sau". Xem server/cap-nhat.js.

const socket = io();

const el = {
  huyHieu: document.getElementById("huy-hieu"),
  tieuDe: document.getElementById("tieu-de"),
  phuDe: document.getElementById("phu-de"),
  ghiChu: document.getElementById("ghi-chu"),
  tienDo: document.getElementById("tien-do"),
  thanh: document.getElementById("thanh"),
  thanhTrong: document.getElementById("thanh-trong"),
  soTrai: document.getElementById("so-trai"),
  soPhai: document.getElementById("so-phai"),
  loi: document.getElementById("loi"),
  nutChinh: document.getElementById("nut-chinh"),
  nutPhu: document.getElementById("nut-phu"),
};

// Huy hiệu chỉ được dựng lại khi ĐỔI KIỂU.
//
// Lúc đang tải, trạng thái đổ về mỗi vài trăm mili giây. Vẽ lại cái vòng quay ở
// mỗi lượt thì hoạt ảnh bị nhảy về khung đầu liên tục và trông như đứng im —
// đúng thứ mà một vòng quay sinh ra để bác bỏ.
let kieuHuyHieu = null;
function datHuyHieu(kieu, chu) {
  if (kieuHuyHieu === kieu) return;
  kieuHuyHieu = kieu;
  el.huyHieu.classList.toggle("dang-tai", kieu === "quay");
  el.huyHieu.innerHTML = kieu === "quay" ? '<span class="gumballz-brand-loader gumballz-brand-loader--small" role="status" aria-label="Đang tải"></span>' : "";
  if (kieu !== "quay") {
    const s = document.createElement("span");
    s.textContent = chu;
    el.huyHieu.append(s);
  }
}

const MB = 1024 * 1024;
const doMB = (b) => (Number(b) / MB).toFixed(1).replace(".", ",") + " MB";

async function goi(duong) {
  await fetch(`/api/cap-nhat/${duong}`, { method: "POST" }).catch(() => {});
}

// Phiên bản đang chạy, lấy từ lần GET /api/cap-nhat đầu tiên (socket đẩy về
// sau đó không kèm số này). Hiện ở trạng thái "im" và khi kiểm tra lại hỏng.
let phienBanApp = "";

// Một nút bấm làm đúng một trong ba việc, theo dataset.viec:
//   tai      — tải bản mới đã biết (khóa nút ngay, chống bấm đúp)
//   kiem-tra — kiểm tra lại từ đầu (dùng khi lần trước hỏng ở bước kiểm tra,
//              hoặc người dùng tự mở trang mà chưa có tin gì)
//   dong     — đóng cửa sổ (mọi nút "Để sau" / "Ẩn cửa sổ" / "Đóng" đều về đây)
async function bamNut(btn) {
  const viec = btn.dataset.viec || "dong";
  if (viec === "tai") {
    // Khoá nút ngay, đừng đợi server trả lời: một cú bấm đúp ở đây là hai lượt
    // tải chồng lên nhau.
    btn.disabled = true;
    goi("tai");
    return;
  }
  if (viec === "kiem-tra") {
    el.nutChinh.disabled = true;
    el.nutPhu.disabled = true;
    const res = await fetch("/api/cap-nhat/kiem-tra", { method: "POST" }).catch(() => null);
    if (!res || !res.ok) {
      // Bản chạy từ mã nguồn: server trả 501, không có Electron đứng sau.
      ve({ giaiDoan: "loi", phienBan: null, phienBanHienTai: phienBanApp, loi: "Chức năng cập nhật chỉ hoạt động ở bản đã cài đặt." });
      return;
    }
    // Kết quả về qua socket "cap-nhat": đứng ở trạng thái đang kiểm tra chờ.
    ve({ giaiDoan: "im", phienBanHienTai: phienBanApp });
    return;
  }
  goi("de-sau");
}

el.nutChinh.addEventListener("click", () => bamNut(el.nutChinh));
el.nutPhu.addEventListener("click", () => bamNut(el.nutPhu));

function ve(tt) {
  const gd = tt?.giaiDoan || "im";
  if (tt?.phienBanApp) phienBanApp = tt.phienBanApp;

  el.loi.hidden = !tt?.loi;
  el.loi.textContent = tt?.loi || "";
  el.ghiChu.textContent = gd === "co-ban-moi" || gd === "dang-tai" ? tt.ghiChu || "" : "";
  el.tienDo.classList.toggle("hien", gd === "dang-tai" || gd === "xong");

  if (gd === "co-ban-moi") {
    datHuyHieu("len", "⬆️");
    el.tieuDe.textContent = `Có bản mới: GumballZ Live ${tt.phienBan}${tt.kenh === "ban-som" ? " (bản sớm Partner)" : ""}`;
    // Mac: cập nhật bằng lệnh cài nền (electron/updater.js capNhatMac), không qua Squirrel.
    el.phuDe.textContent = tt.nenTang === "darwin"
      ? `Bạn đang dùng ${tt.phienBanHienTai || "bản cũ hơn"}. App tải bản mới ở nền, xong thì tự tắt và mở lại (đang live thì chờ live xong).`
      : `Bạn đang dùng ${tt.phienBanHienTai || "bản cũ hơn"}. Cập nhật mất khoảng một phút.`;
    el.nutChinh.textContent = "Cập nhật ngay";
    el.nutChinh.dataset.viec = "tai";
    el.nutChinh.disabled = false;
    el.nutChinh.hidden = false;
    el.nutPhu.hidden = false;
    el.nutPhu.textContent = "Để sau";
    el.nutPhu.dataset.viec = "dong";
    el.nutPhu.disabled = false;
    return;
  }

  if (gd === "dang-tai") {
    datHuyHieu("quay");
    el.tieuDe.textContent = `Đang tải GumballZ Live ${tt.phienBan}`;
    el.phuDe.textContent = "Cứ dùng app bình thường. Tải xong app sẽ tự khởi động lại.";

    // Chưa có byte nào về thì để thanh ở kiểu "đang chờ" — một vệt chạy qua lại
    // nói đúng sự thật hơn là một thanh 0% nằm im.
    const co = Number(tt.tong) > 0;
    el.thanh.classList.toggle("cho", !co);
    el.thanhTrong.style.width = co ? `${Math.min(100, Math.max(2, tt.phanTram || 0))}%` : "";
    el.soTrai.textContent = co
      ? `${Math.round(tt.phanTram || 0)}% · ${doMB(tt.daTai)} / ${doMB(tt.tong)}`
      : "Đang chuẩn bị tải…";
    el.soPhai.textContent = tt.tocDo > 0 ? `${doMB(tt.tocDo)}/giây` : "";

    el.nutChinh.hidden = true;
    el.nutPhu.hidden = false;
    el.nutPhu.textContent = "Ẩn cửa sổ";
    el.nutPhu.dataset.viec = "dong";
    return;
  }

  if (gd === "xong") {
    datHuyHieu("xong", "✅");
    el.tieuDe.textContent = "Đã tải xong";
    el.phuDe.textContent = tt.choHetLive
      ? "Bạn đang live — app KHÔNG tắt giữa chừng. Hết live, app tự cài bản mới và mở lại (chờ tới khoảng 30 phút cho chắc buổi live đã xong). Muốn cài ngay thì bấm Ngắt kết nối, hoặc Thoát hẳn ở khay lúc nào tiện."
      : "App đang khởi động lại để cài bản mới…";
    el.thanh.classList.remove("cho");
    el.thanhTrong.style.width = "100%";
    el.soTrai.textContent = "100%";
    el.soPhai.textContent = "";
    el.nutChinh.hidden = true;
    el.nutPhu.hidden = !tt.choHetLive;
    if (tt.choHetLive) {
      el.nutPhu.textContent = "Ẩn cửa sổ";
      el.nutPhu.dataset.viec = "dong";
    }
    return;
  }

  if (gd === "moi-nhat") {
    datHuyHieu("ok", "👍");
    el.tieuDe.textContent = "Bạn đang dùng bản mới nhất";
    el.phuDe.textContent = `GumballZ Live ${tt.phienBanHienTai || ""}`;
    el.nutChinh.textContent = "Đóng";
    el.nutChinh.dataset.viec = "dong";
    el.nutChinh.disabled = false;
    el.nutChinh.hidden = false;
    el.nutPhu.hidden = false;
    el.nutPhu.textContent = "Kiểm tra lại";
    el.nutPhu.dataset.viec = "kiem-tra";
    el.nutPhu.disabled = false;
    return;
  }

  if (gd === "loi") {
    datHuyHieu("canh-bao", "⚠️");
    el.tieuDe.textContent = "Không cập nhật được";
    el.phuDe.textContent = "Chưa kết nối được tới máy chủ phát hành.";
    // Có phienBan = lần trước đã thấy bản mới nhưng tải hỏng → thử tải lại.
    // Không có = hỏng ngay từ bước kiểm tra → kiểm tra lại từ đầu (trước đây
    // nút này luôn gọi "tai" nên bấm "Thử lại" khi chưa biết bản nào thì
    // không có gì xảy ra).
    if (tt.phienBan) {
      el.nutChinh.textContent = "Tải lại";
      el.nutChinh.dataset.viec = "tai";
    } else {
      el.nutChinh.textContent = "Thử lại";
      el.nutChinh.dataset.viec = "kiem-tra";
    }
    el.nutChinh.disabled = false;
    el.nutChinh.hidden = false;
    el.nutPhu.hidden = false;
    el.nutPhu.textContent = "Đóng";
    el.nutPhu.dataset.viec = "dong";
    el.nutPhu.disabled = false;
    return;
  }

  // "im": cửa sổ được mở tay mà chưa có tin gì. Hiện phiên bản đang chạy và
  // cho bấm "Kiểm tra ngay" — thay vì đứng yên chờ như trước.
  el.tieuDe.textContent = "Kiểm tra bản cập nhật";
  el.phuDe.textContent = phienBanApp ? `Bạn đang dùng GumballZ Live v${phienBanApp}.` : "Đang kiểm tra bản cập nhật…";
  el.nutChinh.textContent = "Kiểm tra ngay";
  el.nutChinh.dataset.viec = "kiem-tra";
  el.nutChinh.disabled = false;
  el.nutChinh.hidden = false;
  el.nutPhu.hidden = false;
  el.nutPhu.textContent = "Đóng";
  el.nutPhu.dataset.viec = "dong";
  el.nutPhu.disabled = false;
}

socket.on("cap-nhat", ve);

fetch("/api/cap-nhat")
  .then((r) => r.json())
  .then(ve)
  .catch(() => {});
