// Vé cài nhanh của partner (10-10-2026).
//
// Công cụ "HTSLive-CaiNhanh-Partner.exe" (tools/cai-nhanh-partner) cài app lên
// máy khách, rồi ghi `data/partner-cai.json` = { ve, tenPartner, maPartner, luc }.
// Màn kích hoạt đọc file này để hiện "Máy này do Partner … cài đặt"; khách đăng
// ký / đăng nhập xong thì app gửi vé lên máy chủ để gắn tài khoản khách vào
// partner, rồi xoá file (gắn được hay không — vé chỉ dùng một lần).
//
// 18-10-2026: trước đây vé CHỈ được gửi lúc bấm đăng nhập ở màn kích hoạt. Máy
// khách đã đăng nhập sẵn (khách cũ, partner cài lại / cập nhật cho họ) thì app
// mở thẳng vào, vé nằm im tới khi hết hạn 7 ngày — DB thật: 7/15 vé của PE9WE9
// như vậy, một máy partner chạy công cụ 4 lần liền. Giờ app tự gửi vé khi mở
// và mỗi phút một lần nếu thấy file vé mà máy đang đăng nhập.
const fs = require("node:fs");
const path = require("node:path");
const { DATA_DIR } = require("./paths");
const cloud = require("./cloud");

const TEP = path.join(DATA_DIR, "partner-cai.json");
const NHIP_MS = 60_000;

// Máy chủ từ chối vì người đang đăng nhập là CHÍNH partner (hoặc tài khoản chủ):
// partner thường đăng nhập thử trên máy khách trước khi giao máy. Vé KHÔNG bị
// đánh dấu đã dùng ở các lý do này, nên giữ file lại cho khách đăng nhập sau —
// và đừng hỏi lại mỗi phút khi vẫn là tài khoản đó.
const GIU_VE = new Set(["chinh-partner", "chu"]);

let dangGan = null;
let boQuaCho = null; // username vừa bị từ chối kiểu GIU_VE
let ketQuaCuoi = null; // { ok, partner?, lyDo?, note?, tenPartner, maPartner, luc }

function doc() {
  try {
    const j = JSON.parse(fs.readFileSync(TEP, "utf8").replace(/^﻿/, ""));
    return j && typeof j.ve === "string" && j.ve ? j : null;
  } catch {
    return null;
  }
}

// Thông tin để giao diện hiện — KHÔNG trả vé.
function thongTin() {
  const j = doc();
  return j ? { tenPartner: j.tenPartner || null, maPartner: j.maPartner || null, luc: j.luc || null } : null;
}

const ghiKetQua = (j, kq) => {
  ketQuaCuoi = { ...kq, tenPartner: j.tenPartner || null, maPartner: j.maPartner || null, luc: Date.now() };
  return ketQuaCuoi;
};

async function guiVe() {
  const j = doc();
  if (!j || !cloud.isLoggedIn()) return null;
  const ten = cloud.status().username || null;
  try {
    const kq = await cloud.ganPartner(j.ve);
    if (!kq?.ok && GIU_VE.has(kq?.lyDo)) {
      boQuaCho = ten;
    } else {
      fs.rmSync(TEP, { force: true });
      boQuaCho = null;
    }
    return ghiKetQua(j, kq || { ok: false });
  } catch (error) {
    // 400 = máy chủ nói vé hỏng: xoá. Còn lại giữ file để lần sau thử tiếp —
    // mất mạng, máy chủ lỗi, và cả 401/403 (cloud.js đã đăng xuất máy này; vé
    // vẫn còn nguyên cho lần đăng nhập kế tiếp).
    if (error.status === 400) {
      fs.rmSync(TEP, { force: true });
      return ghiKetQua(j, { ok: false, note: error.message });
    }
    return { ok: false, note: error.message };
  }
}

// Gọi sau khi đăng nhập thành công, lúc mở app, và theo nhịp. Một lượt một lúc.
function ganNeuCo() {
  if (!dangGan) dangGan = guiVe().finally(() => (dangGan = null));
  return dangGan;
}

// Nhịp nền: chỉ chạm mạng khi CÓ file vé và máy đang đăng nhập — máy thường
// (không do partner cài) chỉ tốn một lần stat mỗi phút.
function batTuDong() {
  const nhip = () => {
    if (!fs.existsSync(TEP) || !cloud.isLoggedIn()) return;
    if (boQuaCho && boQuaCho === cloud.status().username) return;
    ganNeuCo().catch(() => {});
  };
  const dau = setTimeout(nhip, 20_000);
  const dongHo = setInterval(nhip, NHIP_MS);
  if (dau.unref) dau.unref();
  if (dongHo.unref) dongHo.unref();
}

module.exports = { thongTin, ganNeuCo, batTuDong, ketQuaCuoi: () => ketQuaCuoi, TEP };
