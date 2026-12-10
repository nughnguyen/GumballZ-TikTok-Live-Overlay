// Starts and supervises the Chrome that reads TikTok.
//
// Why a real Chrome and not a Playwright-launched one: TikTok's bot detection
// answers /webcast/room/enter/ with 403 inside a browser carrying automation
// flags, so no event socket is ever opened. A Chrome started as a plain OS
// process has none of those flags, so that is what this module starts — into a
// profile of its own, leaving the user's everyday Chrome (and its running
// instance, which would refuse a second --remote-debugging-port) alone.
const path = require("path");
const fs = require("fs");
const os = require("os");
const { spawn, execFile } = require("child_process");

const { DATA_DIR } = require("./paths");

const PROFILE_DIR = path.join(DATA_DIR, "chrome-profile");
const DEFAULT_PORT = Number(process.env.CDP_PORT || 9222);

// Windows is the deployment target, so its candidates are built from the
// environment rather than hardcoded to C:\ — a machine with Windows installed
// on another drive, or a per-user Chrome install, still resolves.
function windowsCandidates() {
  const roots = [
    process.env.PROGRAMFILES,
    process.env["PROGRAMFILES(X86)"],
    process.env.LOCALAPPDATA,
    "C:\\Program Files",
    "C:\\Program Files (x86)",
  ].filter(Boolean);
  return roots.map((root) => path.join(root, "Google", "Chrome", "Application", "chrome.exe"));
}

const CHROME_PATHS = {
  darwin: [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    path.join(os.homedir(), "Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
  ],
  linux: [
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/opt/google/chrome/chrome",
  ],
};

function findChrome() {
  const candidates = [
    ...(process.env.CHROME_PATH ? [process.env.CHROME_PATH] : []),
    ...(process.platform === "win32" ? windowsCandidates() : CHROME_PATHS[process.platform] || []),
  ];
  return candidates.find((p) => {
    try {
      return fs.existsSync(p);
    } catch {
      return false;
    }
  }) || null;
}

async function cdpVersion(port, timeoutMs = 800) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/version`, {
      signal: controller.signal,
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const isCdpUp = async (port = DEFAULT_PORT) => Boolean(await cdpVersion(port));

// Hiding happens in two layers. The reliable one is CDP's minimized window
// state, applied by browser-connection over the session it already holds — it
// needs no OS permission and, with the anti-throttling flags below, a minimized
// window still runs its timers and sockets at full speed. On macOS we also try
// to hide the app outright via System Events, which additionally takes it out
// of Cmd-Tab; that needs Automation permission the user may never have granted,
// so it is strictly a bonus and its failure is ignored.
function runOsascript(script) {
  return new Promise((resolve) => {
    execFile("osascript", ["-e", script], (err) => resolve(!err));
  });
}

// Windows không có System Events. Cách tương đương là gọi thẳng user32.dll qua
// PowerShell — không cần module native, đúng nguyên tắc "không biên dịch mã máy"
// của dự án (xem CLAUDE.md, lý do chọn node:sqlite).
//
// Vì sao cần thêm bước này: cờ --window-position=-32000 chỉ đẩy cửa sổ ra ngoài
// vùng nhìn thấy, Windows vẫn coi đó là cửa sổ đang hiện nên nó còn nguyên trong
// thanh tác vụ và Alt+Tab. Chỉ ShowWindow(SW_HIDE) mới bỏ hẳn. Đã đo trên máy
// thật: CDP vẫn trả lời bình thường sau khi ẩn, nhờ ba cờ chống throttle trong
// argsFor() — bỏ mấy cờ đó thì cửa sổ bị che sẽ bị bóp timer và đứng luôn
// WebSocket mà trình duyệt này sinh ra để nghe.
function runPowerShell(script) {
  return new Promise((resolve) => {
    execFile(
      "powershell",
      ["-NoProfile", "-NonInteractive", "-Command", script],
      { windowsHide: true },
      (err) => resolve(!err)
    );
  });
}

const SW_HIDE = 0;
const SW_RESTORE = 9;

// Tìm cửa sổ chính của Chrome bằng cách duyệt cửa sổ top-level qua FindWindowEx.
//
// Ba chi tiết dưới đây đều là bẫy đã vấp phải khi viết hàm này, đừng "đơn giản
// hoá" lại:
//
// 1. KHÔNG dùng Process.MainWindowHandle. Nó chỉ thấy cửa sổ đang hiện, nên ẩn
//    xong là trả về 0 và không còn gì để bật lên — ẩn được một chiều rồi kẹt.
//
// 2. Hai tham số tên lớp và tiêu đề của FindWindowEx phải khai báo là IntPtr,
//    không phải string. PowerShell biến $null thành chuỗi RỖNG khi truyền vào
//    tham số string, nên hàm đi tìm cửa sổ có tên lớp rỗng và duyệt ra đúng 0
//    kết quả — hỏng im lặng, trông y như Chrome không có cửa sổ nào.
//
// 3. Phải lọc theo tên lớp Chrome_WidgetWin_1. Cùng một PID Chrome còn có các
//    cửa sổ phụ "MSCTFIME UI" và "Default IME" cũng mang tiêu đề khác rỗng, nên
//    chỉ lọc theo tiêu đề sẽ tóm nhầm cửa sổ IME rồi ẩn nhầm thứ.
//
// 4. Xử lý MỌI cửa sổ khớp chứ không chỉ cái đầu tiên. attachOverCdp() gọi
//    context.newPage(), và tuỳ phiên bản Chrome mà trang mới có thể thành cửa
//    sổ riêng thay vì một tab — bỏ sót nó là bỏ sót đúng cửa sổ đang phát LIVE.
function windowsVisibilityScript(pid, visible) {
  const lines = [
    "$sig = @'",
    '[DllImport("user32.dll", CharSet=CharSet.Auto)] public static extern IntPtr FindWindowEx(IntPtr p, IntPtr c, IntPtr cls, IntPtr win);',
    '[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);',
    '[DllImport("user32.dll", CharSet=CharSet.Auto)] public static extern int GetClassName(IntPtr h, System.Text.StringBuilder s, int m);',
    '[DllImport("user32.dll", CharSet=CharSet.Auto)] public static extern int GetWindowTextLength(IntPtr h);',
    '[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);',
    '[DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int t, bool r);',
    '[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);',
    "'@",
    "Add-Type -MemberDefinition $sig -Namespace GumballZWin -Name Api",
    // Chrome dựng xong cửa sổ chậm hơn lúc tiến trình sinh ra, nên thử lại ~5s.
    "$hs = @()",
    "foreach ($i in 1..20) {",
    "  $hs = @()",
    "  $cur = [IntPtr]::Zero",
    "  while ($true) {",
    "    $cur = [GumballZWin.Api]::FindWindowEx([IntPtr]::Zero, $cur, [IntPtr]::Zero, [IntPtr]::Zero)",
    "    if ($cur -eq [IntPtr]::Zero) { break }",
    "    $wp = [uint32]0",
    "    [void][GumballZWin.Api]::GetWindowThreadProcessId($cur, [ref]$wp)",
    "    if ($wp -ne " + pid + ") { continue }",
    "    $cls = New-Object System.Text.StringBuilder 128",
    "    [void][GumballZWin.Api]::GetClassName($cur, $cls, 128)",
    "    if ($cls.ToString() -eq 'Chrome_WidgetWin_1' -and [GumballZWin.Api]::GetWindowTextLength($cur) -gt 0) { $hs += $cur }",
    "  }",
    "  if ($hs.Count -gt 0) { break }",
    "  Start-Sleep -Milliseconds 250",
    "}",
    "if ($hs.Count -eq 0) { exit 1 }",
  ];

  if (visible) {
    // Hiện lại thì phải kéo cửa sổ về trong màn hình trước: nó đang nằm ngoài
    // vùng nhìn thấy do cờ --window-position, bật lên mà không dời thì vẫn
    // không ai thấy gì.
    lines.push("foreach ($h in $hs) {");
    lines.push("  [void][GumballZWin.Api]::MoveWindow($h, 60, 60, 1280, 800, $true)");
    lines.push("  [void][GumballZWin.Api]::ShowWindow($h, " + SW_RESTORE + ")");
    lines.push("}");
    lines.push("[void][GumballZWin.Api]::SetForegroundWindow($hs[0])");
  } else {
    lines.push("foreach ($h in $hs) { [void][GumballZWin.Api]::ShowWindow($h, " + SW_HIDE + ") }");
  }

  return lines.join("\n");
}

async function setAppVisible(pid, visible) {
  if (!pid) return false;
  if (process.platform === "darwin") {
    return runOsascript(
      "tell application \"System Events\" to set visible of (first process whose unix id is " +
        pid +
        ") to " +
        (visible ? "true" : "false")
    );
  }
  if (process.platform === "win32") {
    return runPowerShell(windowsVisibilityScript(pid, visible));
  }
  return false;
}

class ChromeLauncher {
  constructor() {
    this.child = null;
    this.pid = null;
    this.port = DEFAULT_PORT;
    this.hidden = false;
  }

  get profileDir() {
    return PROFILE_DIR;
  }

  // True when this module owns the running Chrome, as opposed to having
  // attached to one the user started themselves.
  get owns() {
    return Boolean(this.child && this.child.exitCode === null);
  }

  argsFor({ port, hidden, url }) {
    const args = [
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${PROFILE_DIR}`,
      "--remote-allow-origins=*",
      "--no-first-run",
      "--no-default-browser-check",
      "--hide-crash-restore-bubble",
      // Trình duyệt này chỉ tồn tại để đọc frame WebSocket — không ai nghe nó.
      // Không tắt tiếng thì trang LIVE tự phát âm thanh, mà cửa sổ đang ẩn nên
      // người dùng không có cách nào với tới để tắt, ngoài việc thoát hẳn app.
      // Tắt ở tầng dòng lệnh chứ không tắt từng thẻ <video>: trình phát của
      // TikTok dựng lại phần tử liên tục, còn cờ này thì phủ cả tiến trình.
      "--mute-audio",
      // A hidden or occluded window gets its timers throttled hard, which
      // stalls the very WebSocket traffic this browser exists to receive.
      "--disable-background-timer-throttling",
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding",
    ];
    if (hidden && process.platform !== "darwin") {
      args.push("--window-position=-32000,-32000");
    }
    args.push(url || "about:blank");
    return args;
  }

  // Resolves once a CDP endpoint answers on `port` — either one that was
  // already there (the user's own debug Chrome wins) or the one just spawned.
  async ensure({ port = DEFAULT_PORT, hidden = true, url } = {}) {
    this.port = port;

    if (await isCdpUp(port)) {
      // Something is already listening — the user's own debug Chrome, or one we
      // started earlier. Either way, attach to it rather than starting a rival.
      return { started: false, owned: this.owns, port };
    }

    const chromePath = findChrome();
    if (!chromePath) {
      throw new Error(
        "Không tìm thấy Google Chrome trên máy. Cài Chrome, hoặc đặt biến môi trường CHROME_PATH trỏ tới file chạy của Chrome."
      );
    }

    fs.mkdirSync(PROFILE_DIR, { recursive: true });

    // Mac: Chrome này bị ẩn hẳn suốt buổi live → macOS cho nó App Nap, tin quà
    // TikTok tới trễ/rơi. Tắt App Nap cho Chrome TRƯỚC khi mở — xem chong-ngu-mac.js.
    if (process.platform === "darwin") {
      await require("./chong-ngu-mac").tatNguChoChrome(chromePath).catch(() => null);
    }

    this.child = spawn(chromePath, this.argsFor({ port, hidden, url }), {
      detached: false, // dies with the server, so no orphan Chrome is left behind
      stdio: "ignore",
      windowsHide: hidden,
    });
    this.pid = this.child.pid;
    this.child.on("exit", () => {
      this.child = null;
      this.pid = null;
    });

    const ready = await this.waitForCdp(port, 20000);
    if (!ready) {
      this.stop();
      throw new Error("Chrome đã mở nhưng không phản hồi cổng gỡ lỗi. Thử lại, hoặc đóng hết Chrome rồi thử lại.");
    }

    this.hidden = hidden;
    if (hidden) await this.tryHideApp();
    return { started: true, owned: true, port };
  }

  async waitForCdp(port, timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await isCdpUp(port)) return true;
      if (this.child && this.child.exitCode !== null) return false;
      await new Promise((r) => setTimeout(r, 300));
    }
    return false;
  }

  // Best effort, permission-gated, never load-bearing. See the note above.
  async tryHideApp() {
    if (!this.owns) return false;
    return setAppVisible(this.pid, false);
  }

  // Đưa Chrome trở lại màn hình — cho đúng một khoảnh khắc người dùng cần nhìn
  // thấy nó, là lúc đăng nhập TikTok.
  async reveal() {
    if (!this.owns) return false;
    this.hidden = false;
    const shown = await setAppVisible(this.pid, true);
    // 29-11-2026: cửa sổ đã bị đẩy ra ngoài màn hình (--window-position=-32000 / thu nhỏ qua CDP) thì hiện lên vẫn nằm
    // ở −21845,−21845 — chủ bấm "Đăng nhập TikTok" mà không thấy cửa sổ đâu. Kéo nó về giữa màn hình bằng CDP.
    await this.keoVeManHinh().catch(() => {});
    if (process.platform !== "darwin") return shown;
    return runOsascript(
      "tell application \"System Events\" to set frontmost of (first process whose unix id is " +
        this.pid +
        ") to true"
    );
  }

  async keoVeManHinh() {
    // Bản cài không mang thư viện "ws": dùng WebSocket có sẵn của Node/Electron (Node ≥ 22); không có thì thôi.
    const WS = globalThis.WebSocket;
    if (!WS) return;
    const ds = await (await fetch(`http://127.0.0.1:${this.port}/json`)).json();
    const tab = ds.find((t) => t.type === "page");
    const v = await (await fetch(`http://127.0.0.1:${this.port}/json/version`)).json();
    if (!tab || !v.webSocketDebuggerUrl) return;
    await new Promise((xong) => {
      const ws = new WS(v.webSocketDebuggerUrl);
      const het = setTimeout(() => (ws.close(), xong()), 4000);
      ws.onerror = () => (clearTimeout(het), xong());
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: "Browser.getWindowForTarget", params: { targetId: tab.id } }));
      ws.onmessage = (ev) => {
        const j = JSON.parse(String(ev.data));
        if (j.id === 1 && j.result?.windowId) {
          ws.send(JSON.stringify({ id: 2, method: "Browser.setWindowBounds", params: { windowId: j.result.windowId, bounds: { windowState: "normal" } } }));
          ws.send(JSON.stringify({ id: 3, method: "Browser.setWindowBounds", params: { windowId: j.result.windowId, bounds: { left: 120, top: 80, width: 1100, height: 850 } } }));
        }
        if (j.id === 3 || (j.id === 1 && !j.result?.windowId)) (clearTimeout(het), ws.close(), xong());
      };
    });
  }

  // Áp dụng chế độ ẩn cho Chrome ĐANG chạy.
  //
  // Tách hẳn khỏi ensure() là có lý do: ensure() thoát sớm khi thấy CDP đã sẵn
  // sàng. Sau bước đăng nhập TikTok — vốn mở Chrome ở chế độ hiện — Chrome vẫn
  // đang chạy, nên nếu chỉ trông vào ensure({ hidden: true }) thì nó nằm nguyên
  // giữa màn hình suốt buổi live. Gọi hàm này sau ensure() để chế độ ẩn được áp
  // dụng bất kể Chrome vừa mới mở hay đã mở từ trước.
  async applyVisibility(hidden) {
    if (!this.owns || !this.pid) return false;
    const ok = await setAppVisible(this.pid, !hidden);
    if (ok) this.hidden = hidden;
    return ok;
  }

  // Chrome is a process tree. On Windows, killing only the parent leaves the
  // renderer and GPU processes alive holding a lock on the profile, so the next
  // launch fails — taskkill /T takes the whole tree.
  stop() {
    if (!this.child) return;
    const pid = this.pid;
    this.child = null;
    this.pid = null;
    this.hidden = false;
    if (process.platform === "win32" && pid) {
      execFile("taskkill", ["/pid", String(pid), "/T", "/F"], () => {});
      return;
    }
    try {
      process.kill(pid, "SIGTERM");
    } catch {
      // already gone
    }
  }

  status() {
    return {
      chromePath: findChrome(),
      owned: this.owns,
      hidden: this.owns ? this.hidden : false,
      port: this.port,
      profileDir: PROFILE_DIR,
    };
  }
}

const launcher = new ChromeLauncher();

// Node does not clean up child processes on exit, on any platform. Without
// this, quitting the server (or crashing) strands a headless-looking Chrome
// holding the profile lock, and the next start cannot launch its own.
for (const signal of ["exit", "SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    launcher.stop();
    if (signal !== "exit") process.exit(0);
  });
}

// Xoá kho cookie của HỒ SƠ RIÊNG mà app tự dựng. Chỉ gọi khi Chrome đó đã tắt:
// còn chạy thì file đang bị giữ, và Chrome sẽ ghi lại trạng thái trong bộ nhớ ra
// đúng chỗ vừa xoá.
//
// Vì sao phải xoá tận file: stop() ở trên dùng `taskkill /F`, tức là giết ngay
// không cho Chrome dọn dẹp. Cookie đã xoá qua CDP nằm trong bộ nhớ chưa kịp ghi
// xuống đĩa, nên lần mở sau Chrome nạp lại file cũ và vẫn đăng nhập y như trước
// — đúng hiện tượng "bấm đăng xuất mà không đăng xuất".
//
// Chỉ đụng vào PROFILE_DIR của app. Chrome hằng ngày của người dùng nằm ở hồ sơ
// khác hẳn và không bao giờ bị chạm tới.
function clearProfileCookies() {
  const dir = path.join(PROFILE_DIR, "Default", "Network");
  let removed = 0;
  for (const name of ["Cookies", "Cookies-journal", "Cookies-wal", "Cookies-shm"]) {
    const file = path.join(dir, name);
    try {
      if (fs.existsSync(file)) {
        fs.rmSync(file, { force: true });
        removed++;
      }
    } catch {
      // File còn bị giữ — báo về false để nơi gọi nói thật với người dùng.
    }
  }
  return { removed, stillThere: fs.existsSync(path.join(dir, "Cookies")) };
}

// Profile này đã từng được dùng để đăng nhập chưa.
//
// Chỉ kiểm tra kho cookie có tồn tại hay không — không mở Chrome, không đọc nội
// dung, nên gọi lúc app vừa khởi động cũng không tốn gì. Đủ để phân biệt "người
// mới cài, chưa quét mã bao giờ" với "đã đăng nhập rồi, có thể hết hạn".
function profileHasBeenUsed() {
  return fs.existsSync(path.join(PROFILE_DIR, "Default", "Network", "Cookies"));
}

module.exports = launcher;
module.exports.findChrome = findChrome;
module.exports.profileHasBeenUsed = profileHasBeenUsed;
module.exports.clearProfileCookies = clearProfileCookies;
module.exports.isCdpUp = isCdpUp;
module.exports.PROFILE_DIR = PROFILE_DIR;
module.exports.DEFAULT_PORT = DEFAULT_PORT;
