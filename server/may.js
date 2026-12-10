// Mã máy ổn định (10-10-2026) — để giới hạn "2 máy / tài khoản" đếm theo MÁY
// THẬT chứ không theo số lần đăng nhập: đăng nhập lại chính máy này thì máy chủ
// thay token cũ thay vì thêm một thiết bị.
//
// Nguồn: MachineGuid của Windows (còn nguyên qua cài lại app, mất khi cài lại
// Windows — đúng ý: khi đó là "máy mới"). Gửi đi là sha256 của nó, không gửi
// GUID gốc. Không đọc được (máy lạ, quyền hạn) thì một UUID lưu trong settings.
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");

let daTinh = null;

function docMachineGuid() {
  // Mac (11-10-2026): IOPlatformUUID — mã phần cứng của máy, còn nguyên qua cài
  // lại app và cả cài lại macOS.
  if (process.platform === "darwin") {
    try {
      const ra = execFileSync("ioreg", ["-rd1", "-c", "IOPlatformExpertDevice"], { encoding: "utf8", timeout: 5000 });
      const m = /"IOPlatformUUID"\s*=\s*"([0-9A-F-]{20,})"/i.exec(ra);
      return m ? m[1].toLowerCase() : null;
    } catch {
      return null;
    }
  }
  if (process.platform !== "win32") return null;
  try {
    const ra = execFileSync(
      "reg",
      ["query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid"],
      { encoding: "utf8", windowsHide: true, timeout: 5000 }
    );
    const m = /MachineGuid\s+REG_SZ\s+([0-9a-f-]{20,})/i.exec(ra);
    return m ? m[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

function maMay() {
  if (daTinh) return daTinh;
  // Cho phép giả lập hai máy khi chạy thử từ mã nguồn (hai thư mục dữ liệu).
  let goc = process.env.HTS_MA_MAY || docMachineGuid();
  if (!goc) {
    const { settings } = require("./models");
    goc = settings.get("ma_may_du_phong");
    if (!goc) {
      goc = crypto.randomUUID();
      settings.set("ma_may_du_phong", goc);
    }
  }
  daTinh = crypto.createHash("sha256").update("htslive-may:" + goc).digest("hex");
  return daTinh;
}

module.exports = { maMay };
