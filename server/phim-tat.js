// GỬI PHÍM TẮT TOÀN HỆ THỐNG (24-11-2026, chủ — theo khách): trò chơi đếm giờ bấm hộ một tổ hợp phím,
// vd trò "Nín": bắt đầu đếm → bấm phím tắt tắt mic của TikTok LIVE Studio, hết giờ → bấm lại để bật mic.
// Phím tắt do người dùng tự đặt trong TikTok LIVE Studio (phím tắt TOÀN CỤC — nhận cả phím giả lập).
//
// Chuỗi phím: "Ctrl+Shift+M", "A+F", "F9"… (tên lấy từ ô thu phím trong trang trò chơi).
//   Windows: MỘT tiến trình PowerShell chạy sẵn (Add-Type keybd_event một lần), mỗi lần bấm chỉ gửi một dòng
//            "mã mã mã" qua stdin → nhấn lần lượt, giữ ~60 ms, nhả ngược lại. Không cần thư viện native.
//   macOS:   osascript System Events "key code … using {…}" — cần quyền Trợ năng (Accessibility) cho GumballZ Live.
//            Mac không giữ được hai phím thường cùng lúc: "A+F" thành bấm A rồi F (kèm các phím bổ trợ).
const { spawn, execFile } = require("child_process");

const BO_TRO = { CTRL: "ctrl", CONTROL: "ctrl", SHIFT: "shift", ALT: "alt", OPTION: "alt", WIN: "win", META: "win", CMD: "win", COMMAND: "win" };

// Windows Virtual-Key codes.
const VK = {
  ctrl: 0x11, shift: 0x10, alt: 0x12, win: 0x5b,
  SPACE: 0x20, ENTER: 0x0d, TAB: 0x09, ESC: 0x1b, BACKSPACE: 0x08, INSERT: 0x2d, DELETE: 0x2e,
  HOME: 0x24, END: 0x23, PAGEUP: 0x21, PAGEDOWN: 0x22, LEFT: 0x25, UP: 0x26, RIGHT: 0x27, DOWN: 0x28,
  "-": 0xbd, "=": 0xbb, "[": 0xdb, "]": 0xdd, ";": 0xba, "'": 0xde, ",": 0xbc, ".": 0xbe, "/": 0xbf, "\\": 0xdc, "`": 0xc0,
};
for (let i = 0; i < 26; i++) VK[String.fromCharCode(65 + i)] = 0x41 + i;
for (let i = 0; i < 10; i++) {
  VK[String(i)] = 0x30 + i;
  VK["NUM" + i] = 0x60 + i;
}
for (let i = 1; i <= 24; i++) VK["F" + i] = 0x6f + i;

// macOS key codes (bàn phím ANSI).
const MAC = {
  A: 0, S: 1, D: 2, F: 3, H: 4, G: 5, Z: 6, X: 7, C: 8, V: 9, B: 11, Q: 12, W: 13, E: 14, R: 15, Y: 16, T: 17,
  1: 18, 2: 19, 3: 20, 4: 21, 6: 22, 5: 23, "=": 24, 9: 25, 7: 26, "-": 27, 8: 28, 0: 29, "]": 30, O: 31, U: 32,
  "[": 33, I: 34, P: 35, ENTER: 36, L: 37, J: 38, "'": 39, K: 40, ";": 41, "\\": 42, ",": 43, "/": 44, N: 45, M: 46,
  ".": 47, TAB: 48, SPACE: 49, "`": 50, BACKSPACE: 51, ESC: 53, DELETE: 117, HOME: 115, END: 119, PAGEUP: 116, PAGEDOWN: 121,
  LEFT: 123, RIGHT: 124, DOWN: 125, UP: 126,
  F1: 122, F2: 120, F3: 99, F4: 118, F5: 96, F6: 97, F7: 98, F8: 100, F9: 101, F10: 109, F11: 103, F12: 111,
  NUM0: 82, NUM1: 83, NUM2: 84, NUM3: 85, NUM4: 86, NUM5: 87, NUM6: 88, NUM7: 89, NUM8: 91, NUM9: 92,
};

// "Ctrl + a + F" → { boTro: ["ctrl"], phim: ["A","F"] } ; sai → null.
function phanTich(chuoi) {
  const phan = String(chuoi || "").split("+").map((x) => x.trim()).filter(Boolean);
  if (!phan.length || phan.length > 5) return null;
  const boTro = [];
  const phim = [];
  for (const p of phan) {
    const k = p.toUpperCase();
    if (BO_TRO[k]) {
      if (!boTro.includes(BO_TRO[k])) boTro.push(BO_TRO[k]);
    } else if (VK[k] !== undefined) phim.push(k);
    else return null;
  }
  if (!phim.length) return null;
  return { boTro, phim };
}
// Chuỗi chuẩn để lưu: "Ctrl+Shift+A+F".
const TEN_BO_TRO = { ctrl: "Ctrl", shift: "Shift", alt: "Alt", win: "Win" };
function chuan(chuoi) {
  const p = phanTich(chuoi);
  if (!p) return "";
  return [...["ctrl", "shift", "alt", "win"].filter((x) => p.boTro.includes(x)).map((x) => TEN_BO_TRO[x]), ...p.phim].join("+");
}

// ---------- Windows ----------
const PS = String.raw`
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
Add-Type -Namespace GumballZ -Name Phim -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, System.UIntPtr dwExtraInfo); [DllImport("user32.dll")] public static extern uint MapVirtualKey(uint uCode, uint uMapType);'
[Console]::Out.WriteLine('san-sang')
while ($true) {
  $dong = [Console]::In.ReadLine()
  if ($dong -eq $null) { break }
  $ma = @($dong.Trim().Split(' ') | Where-Object { $_ } | ForEach-Object { [byte][int]$_ })
  foreach ($m in $ma) { [GumballZ.Phim]::keybd_event($m, [byte][GumballZ.Phim]::MapVirtualKey($m, 0), 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 15 }
  Start-Sleep -Milliseconds 60
  [array]::Reverse($ma)
  foreach ($m in $ma) { [GumballZ.Phim]::keybd_event($m, [byte][GumballZ.Phim]::MapVirtualKey($m, 0), 2, [UIntPtr]::Zero); Start-Sleep -Milliseconds 10 }
  [Console]::Out.WriteLine('xong')
}
`;
let ps = null;
let cho = []; // hàng chờ "xong"
let sanSang = null;
function tienTrinhPs() {
  if (ps && !ps.killed && ps.exitCode === null) return sanSang;
  // Script qua -EncodedCommand (UTF-16LE base64) — stdin để dành RIÊNG cho các dòng phím.
  const maHoa = Buffer.from(PS, "utf16le").toString("base64");
  ps = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", maHoa], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
  cho = [];
  let bo = "";
  let baoSan;
  sanSang = new Promise((ok, loi) => {
    baoSan = ok;
    setTimeout(() => loi(new Error("PowerShell không khởi động được")), 15000).unref?.();
  });
  sanSang.catch(() => {});
  ps.stdout.on("data", (c) => {
    bo += c.toString();
    let i;
    while ((i = bo.indexOf("\n")) >= 0) {
      const dong = bo.slice(0, i).trim();
      bo = bo.slice(i + 1);
      if (dong === "san-sang") baoSan();
      else if (dong === "xong") cho.shift()?.();
    }
  });
  ps.stderr.on("data", (c) => console.warn("[phim-tat]", c.toString().trim().slice(0, 300)));
  ps.on("exit", () => {
    ps = null;
    for (const f of cho.splice(0)) f();
  });
  return sanSang;
}
async function bamWin(p) {
  await tienTrinhPs();
  const ma = [...p.boTro.map((x) => VK[x]), ...p.phim.map((k) => VK[k])];
  await new Promise((ok) => {
    cho.push(ok);
    ps.stdin.write(ma.join(" ") + "\r\n");
    setTimeout(ok, 3000).unref?.();
  });
}

// ---------- macOS ----------
function bamMac(p) {
  const using = p.boTro.map((x) => ({ ctrl: "control down", shift: "shift down", alt: "option down", win: "command down" })[x]);
  const lenh = p.phim
    .filter((k) => MAC[k] !== undefined)
    .map((k) => `key code ${MAC[k]}${using.length ? ` using {${using.join(", ")}}` : ""}`)
    .join("\n");
  if (!lenh) return Promise.reject(new Error("Phím này chưa hỗ trợ trên Mac"));
  return new Promise((ok, loi) => {
    execFile("osascript", ["-e", `tell application "System Events"\n${lenh}\nend tell`], { timeout: 5000 }, (err, _o, e) => {
      if (!err) return ok();
      const chu = String(e || err.message);
      loi(new Error(/not allowed|1002|assistive|-25211|-1719/i.test(chu)
        ? "macOS chưa cho GumballZ Live gửi phím: System Settings → Privacy & Security → Accessibility → bật GumballZ Live."
        : "Không gửi được phím: " + chu.slice(0, 200)));
    });
  });
}

// Bấm một tổ hợp. Trả Promise; lỗi thì reject với câu tiếng Việt.
let hangDoi = Promise.resolve();
function bam(chuoi) {
  const p = phanTich(chuoi);
  if (!p) return Promise.reject(new Error(`Phím tắt “${chuoi}” không hợp lệ`));
  const lam = () => {
    if (process.platform === "win32") return bamWin(p);
    if (process.platform === "darwin") return bamMac(p);
    return Promise.reject(new Error("Gửi phím tắt chỉ có trên Windows và macOS"));
  };
  const kq = hangDoi.then(lam, lam);
  hangDoi = kq.catch(() => {});
  return kq;
}

function tat() {
  try {
    ps?.stdin.end();
    ps?.kill();
  } catch {}
  ps = null;
}

module.exports = { bam, chuan, phanTich, tat };
