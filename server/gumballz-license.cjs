"use strict";
// Bản quyền GumballZ Live — xác minh key LOCAL, không gọi máy chủ nào.
//
// Key vĩnh viễn 299.000đ, gắn Machine ID dạng GBZ-(WIN|MAC|LNX)-XXXX-XXXX-XXXX-XXXX,
// ký Ed25519 bằng cặp khóa RIÊNG của GumballZ Live (xem ~/workspace/gumballz-live-license-issuer/).
// Chỉ public key nằm trong file này; private key KHÔNG BAO GIỜ có trong repo app.
// Tiền tố key: GumballZ-LV- (khác TikTok Shop Manager GumballZ-TT- và AI Studio GumballZ-).
//
// Mua key: màn kích hoạt hiện mã chuyển khoản riêng của máy (GZLV-XXXXXX, tạo 1 lần
// rồi lưu purchase-code.json trong userData). Khách chuyển đúng 299.000đ qua OCB
// với nội dung đó, chụp bill gửi Zalo Admin 0388205003 kèm Machine ID để nhận key.
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const { execFileSync } = require("child_process");

const PUBLIC_KEY_PEM = "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAe82YlXUVNvv/LVT25SaTXUQZ9PG3VXJBIaZ4OpkdBhc=\n-----END PUBLIC KEY-----\n";

const KEY_PREFIX = "GumballZ-LV-";

function getActivationFingerprint(machineId, issuedAt) {
  const normalizedMachineId = String(machineId || "").trim().toUpperCase();
  const timestamp = Number(issuedAt);
  return crypto.createHash("md5")
    .update(`GumballZ-${timestamp}-${normalizedMachineId}`, "utf8")
    .digest("hex")
    .slice(0, 16);
}

let _cachedMachineId = null;

function readWindowsMachineFingerprint() {
  let machineGuid = "";
  try {
    const out = execFileSync("reg.exe", ["query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid"], {
      encoding: "utf8",
      windowsHide: true,
      timeout: 2500,
    });
    const m = out.match(/MachineGuid\s+REG_SZ\s+([A-Za-z0-9-]+)/i);
    if (m) machineGuid = m[1].trim();
  } catch {}
  let systemUuid = "";
  try {
    const out = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", "(Get-CimInstance Win32_ComputerSystemProduct).UUID"], {
      encoding: "utf8",
      windowsHide: true,
      timeout: 3500,
    });
    const uuid = String(out || "").trim();
    if (uuid && !/FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF/i.test(uuid)) systemUuid = uuid;
  } catch {}
  if (!machineGuid && !systemUuid) {
    return `fallback|${os.hostname()}|${os.arch()}|${(os.cpus()[0] || {}).model || ""}`;
  }
  return `win32|${machineGuid}|${systemUuid}`;
}

function readMacMachineFingerprint() {
  let uuid = "";
  try {
    const out = execFileSync("ioreg", ["-rd1", "-c", "IOPlatformExpertDevice"], {
      encoding: "utf8",
      timeout: 2500,
    });
    const m = out.match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/i);
    if (m) uuid = m[1].trim();
  } catch {}
  if (!uuid) {
    try {
      const out = execFileSync("system_profiler", ["SPHardwareDataType"], {
        encoding: "utf8",
        timeout: 3500,
      });
      const m = out.match(/Hardware UUID:\s*([A-Za-z0-9-]+)/i);
      if (m) uuid = m[1].trim();
    } catch {}
  }
  if (!uuid) {
    return `fallback|${os.hostname()}|${os.arch()}|${(os.cpus()[0] || {}).model || ""}`;
  }
  return `darwin|${uuid}|${os.arch()}`;
}

function readLinuxMachineFingerprint() {
  for (const file of ["/etc/machine-id", "/var/lib/dbus/machine-id"]) {
    try {
      if (fs.existsSync(file)) {
        const id = fs.readFileSync(file, "utf8").trim();
        if (id) return `linux|${id}`;
      }
    } catch {}
  }
  return `fallback|${os.hostname()}|${os.arch()}`;
}

function getMachineId() {
  if (_cachedMachineId) return _cachedMachineId;
  let fingerprint = "";
  let platform = "SYS";
  if (process.platform === "win32") {
    platform = "WIN";
    fingerprint = readWindowsMachineFingerprint();
  } else if (process.platform === "darwin") {
    platform = "MAC";
    fingerprint = readMacMachineFingerprint();
  } else {
    platform = "LNX";
    fingerprint = readLinuxMachineFingerprint();
  }
  const hash = crypto.createHash("sha256").update(fingerprint).digest("hex").toUpperCase().slice(0, 16);
  _cachedMachineId = `GBZ-${platform}-${hash.slice(0, 4)}-${hash.slice(4, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}`;
  return _cachedMachineId;
}

function verifyActivationKey(key, machineId = getMachineId()) {
  const clean = String(key || "").replace(/\s+/g, "").trim();
  if (!clean) {
    return { valid: false, reason: "Vui lòng nhập Mã Kích Hoạt!" };
  }
  if (!clean.startsWith(KEY_PREFIX)) {
    return { valid: false, reason: "Invalid activation key prefix." };
  }
  const rest = clean.slice(KEY_PREFIX.length);
  const dot = rest.indexOf(".");
  if (dot <= 0 || dot === rest.length - 1) {
    return { valid: false, reason: "Mã kích hoạt bị thiếu dữ liệu hoặc chữ ký." };
  }
  const encoded = rest.slice(0, dot);
  const signature = rest.slice(dot + 1);
  try {
    const sigBytes = Buffer.from(signature, "base64url");
    if (sigBytes.length !== 64) {
      return { valid: false, reason: "Chữ ký mã kích hoạt không đúng độ dài." };
    }
    const ok = crypto.verify(null, Buffer.from(encoded, "utf8"), PUBLIC_KEY_PEM, sigBytes);
    if (!ok) {
      return { valid: false, reason: "Mã kích hoạt giả mạo hoặc không đúng chữ ký chính chủ!" };
    }
  } catch {
    return { valid: false, reason: "Không thể xác thực chữ ký của mã kích hoạt." };
  }
  let payload = null;
  try {
    payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return { valid: false, reason: "Dữ liệu bên trong mã kích hoạt bị lỗi." };
  }
  if (!payload || typeof payload !== "object") {
    return { valid: false, reason: "Cấu trúc mã kích hoạt không hợp lệ." };
  }
  const boundMachine = String(payload.m || "").trim().toUpperCase();
  if (boundMachine !== "*" && boundMachine !== String(machineId || "").toUpperCase()) {
    return {
      valid: false,
      reason: `Mã kích hoạt này thuộc về máy khác (${boundMachine}), không dùng được trên máy này (${machineId})!`,
    };
  }
  const issuedAt = Number(payload.i || 0);
  if (payload.h !== undefined) {
    const suppliedFingerprint = String(payload.h || "").toLowerCase();
    if (boundMachine === "*" || !Number.isSafeInteger(issuedAt) || issuedAt <= 0 || !/^[a-f0-9]{16}$/.test(suppliedFingerprint)) {
      return { valid: false, reason: "Dấu băm MD5 hoặc timestamp trong key không hợp lệ." };
    }
    const expectedFingerprint = getActivationFingerprint(boundMachine, issuedAt);
    const suppliedBytes = Buffer.from(suppliedFingerprint, "ascii");
    const expectedBytes = Buffer.from(expectedFingerprint, "ascii");
    if (!crypto.timingSafeEqual(suppliedBytes, expectedBytes)) {
      return { valid: false, reason: "Dấu băm MD5 không khớp Machine ID hoặc timestamp." };
    }
  }
  const expiresAt = Number(payload.e || 0);
  if (expiresAt > 0 && Date.now() > expiresAt) {
    const date = new Date(expiresAt).toLocaleDateString("vi-VN");
    return { valid: false, reason: `Mã kích hoạt đã hết hạn vào ngày ${date}. Vui lòng gia hạn với Admin!` };
  }
  return {
    valid: true,
    machineId,
    boundMachine,
    customer: String(payload.c || "Khách hàng"),
    plan: String(payload.p || (expiresAt === 0 ? "Vĩnh viễn" : "Có thời hạn")),
    expiresAt,
    issuedAt,
    rawKey: clean,
  };
}

function getLicenseFilePath(userDataDir) {
  return path.join(userDataDir, "license.key");
}

function checkSavedLicense(userDataDir) {
  const machineId = getMachineId();
  const file = getLicenseFilePath(userDataDir);
  if (!fs.existsSync(file)) {
    return { valid: false, machineId, reason: "Chưa kích hoạt bản quyền trên máy này." };
  }
  try {
    const key = fs.readFileSync(file, "utf8").trim();
    const result = verifyActivationKey(key, machineId);
    return { ...result, machineId };
  } catch (error) {
    return { valid: false, machineId, reason: error.message || "Lỗi đọc file bản quyền." };
  }
}

function activateAndSaveLicense(userDataDir, key) {
  const machineId = getMachineId();
  const result = verifyActivationKey(key, machineId);
  if (!result.valid) return result;
  fs.mkdirSync(userDataDir, { recursive: true });
  fs.writeFileSync(getLicenseFilePath(userDataDir), result.rawKey, "utf8");
  return result;
}

function clearSavedLicense(userDataDir) {
  const file = getLicenseFilePath(userDataDir);
  if (fs.existsSync(file)) fs.unlinkSync(file);
}

// Mã nội dung chuyển khoản mua key vĩnh viễn (299.000đ).
// Tạo ngẫu nhiên 1 lần trên máy này rồi lưu vào purchase-code.json trong
// thư mục userData của app: tắt app mở lại vẫn giữ nguyên mã đó để admin
// đối soát bill. File hỏng/mất thì tạo mã mới, không làm ảnh hưởng key đã kích hoạt.
// Thông tin ngân hàng lấy nguyên từ code mẫu TikTok Shop Manager
// (src/gumballz-license.cjs): OCB, số tài khoản 0388205003, NGUYEN QUOC HUNG.
const PURCHASE_PRICE_VND = 299000;
const PURCHASE_BANK = { bank: "OCB", accountNumber: "0388205003", accountName: "NGUYEN QUOC HUNG" };
const PURCHASE_CODE_RE = /^GZLV-[A-HJ-NP-Z2-9]{6}$/;
const ZALO_ADMIN = "0388205003";

function generatePurchaseCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(6);
  let suffix = "";
  for (const byte of bytes) suffix += alphabet[byte % alphabet.length];
  return `GZLV-${suffix}`;
}

function getOrCreatePurchaseCode(userDataDir) {
  const dir = String(userDataDir || "");
  const filePath = path.join(dir, "purchase-code.json");
  try {
    const stored = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const code = String((stored && stored.code) || "").trim().toUpperCase();
    if (PURCHASE_CODE_RE.test(code)) {
      return { code, amount: PURCHASE_PRICE_VND, ...PURCHASE_BANK, zalo: ZALO_ADMIN };
    }
  } catch { /* file chưa có hoặc hỏng -> tạo mã mới bên dưới */ }
  const code = generatePurchaseCode();
  try {
    fs.mkdirSync(dir, { recursive: true });
    const temp = `${filePath}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({ code, machineId: getMachineId(), createdAt: Date.now() }, null, 2), "utf8");
    fs.renameSync(temp, filePath);
  } catch { /* vẫn trả mã cho phiên này; lần mở sau sẽ tạo lại nếu ghi file thất bại */ }
  return { code, amount: PURCHASE_PRICE_VND, ...PURCHASE_BANK, zalo: ZALO_ADMIN };
}

module.exports = {
  KEY_PREFIX,
  getMachineId,
  getActivationFingerprint,
  verifyActivationKey,
  checkSavedLicense,
  activateAndSaveLicense,
  clearSavedLicense,
  getOrCreatePurchaseCode,
  PURCHASE_PRICE_VND,
  PURCHASE_BANK,
  ZALO_ADMIN,
};
