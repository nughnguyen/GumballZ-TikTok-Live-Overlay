const socket = io();

const EVENT_LABELS = {
  gift: "Quà tặng",
  gift_range: "Quà theo giá trị",
  follow: "Follow",
  share: "Chia sẻ",
  like: "Đạt mốc Like",
  subscribe: "Subscribe",
};

const VALUE_FIELD = {
  gift: { label: "Tên quà (để trống = bất kỳ quà nào)", show: true, type: "text" },
  gift_range: { label: "Khoảng giá trị quà (kim cương)", show: true, range: true },
  follow: { label: "", show: false },
  share: { label: "", show: false },
  like: { label: "Ngưỡng số like (vd 100)", show: true, type: "number" },
  subscribe: { label: "", show: false },
};

// A gift_range rule keeps its two numbers in the one event_value column as
// "min-max"; an empty max means no upper limit. Kept in step with
// server/gift-range.js, which is the side that decides whether a gift matches.
function parseRangeValue(value) {
  const match = String(value ?? "").trim().match(/^(\d+)\s*-\s*(\d*)$/);
  if (!match) return { min: "", max: "" };
  return { min: match[1], max: match[2] };
}

function formatRangeValue(min, max) {
  const hasMax = String(max).trim() !== "" && Number(max) > 0;
  return `${Number(min) || 0}-${hasMax ? Number(max) : ""}`;
}

function describeRange(value) {
  const { min, max } = parseRangeValue(value);
  if (min === "") return value ?? "—";
  const dia = '<span class="dia"></span>';
  return max === "" ? `từ ${min}${dia} trở lên` : `${min} – ${max}${dia}`;
}

let videosCache = [];

// ---------- Overlay channels ----------
let channelsCache = [];

// Đuôi URL do server đặt và không đổi đời — người dùng đã dán nó vào một Browser
// Source trong OBS rồi. Cái tên thì sửa thoải mái, nó chỉ để người đọc.
//
// ".live" ở cuối là để lọt qua bộ lọc liên kết của TikTok, thứ chặn những địa
// chỉ không có phần đuôi trông quen mắt. Server cắt đuôi này ngay tại cửa vào
// nên nó không phải một route riêng, và URL cũ chưa có đuôi vẫn chạy.
function channelUrl(channel) {
  return `${location.origin}/gumballz/${channel.slug}.live`;
}

// Khung xám nhấp nháy đứng thay chỗ dữ liệu đang tải. Dùng nó thay vì để danh
// sách rỗng rồi đổ dữ liệu vào: rỗng nhấp một cái rồi đầy lên chính là kiểu
// chớp mà người dùng thấy khó chịu.
function showSkeleton(id, count, cls) {
  const el = document.getElementById(id);
  if (!el) return;
  el.innerHTML = Array.from({ length: count }, () => `<div class="skel ${cls}"></div>`).join("");
}

// Trang này chỉ quản overlay HIỆU ỨNG. URL của Stream Deck nằm ở trang Stream
// Deck, cạnh chính mấy cái ô phát ra nó.
async function loadChannels() {
  showSkeleton("channel-list-effect", 1, "skel-row");
  channelsCache = await fetch("/api/channels?kind=effect").then((r) => r.json());
  renderChannels("channel-list-effect", channelsCache);
  renderRuleChannelOptions();
  veChonKenhXem();
  if (luatXemKenh == null || !channelsCache.some((c) => c.id === luatXemKenh)) { luatXemKenh = null; xemLuat("video"); }
}

// Danh sách overlay cho form luật: chỉ overlay HIỆU ỨNG. Luật tự động không
// được phép bắn vào lớp Stream Deck.
function renderRuleChannelOptions(selected) {
  const select = document.getElementById("rule-channel-id");
  if (!select) return;
  const keep = selected ?? select.value;
  select.innerHTML = channelsCache
    .map((c) => `<option value="${c.id}">${c.slug}</option>`)
    .join("");
  if (keep && channelsCache.some((c) => String(c.id) === String(keep))) select.value = String(keep);
}

// Bao nhiêu cửa sổ đang mở một overlay. Máy chủ đẩy con số này qua socket mỗi
// khi có trang vào hoặc ra.
//
// Hai cửa sổ = mỗi hiệu ứng phát hai lần, tiếng chồng lên tiếng. Người dùng
// không có cách nào tự nhận ra: trong OBS thì hai Browser Source giống hệt
// nhau, còn một tab trình duyệt mở quên thì nằm ngoài tầm nhìn.
const soCuaSoOverlay = new Map();

function veSoCuaSo(channelId) {
  const o = document.querySelector(`[data-so-cua-so="${channelId}"]`);
  if (!o) return;
  const n = soCuaSoOverlay.get(Number(channelId)) ?? 0;

  o.hidden = n === 0;
  o.textContent = n === 1 ? "1 cửa sổ đang mở" : `${n} cửa sổ đang mở`;
  o.className = `badge shrink-0 ${n > 1 ? "badge-warn" : "badge-ok"}`;
  // Kể tên từng cửa sổ. "2 cửa sổ" mà không nói hai cửa sổ nào thì người dùng
  // vẫn phải đi mò từng cảnh trong OBS.
  const ds = aiMoOverlay.get(Number(channelId)) || [];
  const ke = ds.map((x, i) => `  ${i + 1}. ${x.ten}${x.ip ? " · " + x.ip : ""}`).join("\n");
  o.title =
    n > 1
      ? "Cùng một overlay đang mở ở nhiều nơi. Mỗi hiệu ứng phát bấy nhiêu lần, hình và tiếng chồng lên nhau.\n\n" +
        ke +
        "\n\nHai OBS = một Browser Source bị nhân đôi (hoặc nằm ở hai cảnh, OBS giữ nguồn sống cả ở cảnh đang ẩn — bật 'Shutdown source when not visible' để tắt). Một OBS + một trình duyệt = còn một tab bỏ quên."
      : n === 1
        ? "Overlay này đang mở ở một nơi:\n" + ke
        : "Chưa có cửa sổ nào mở overlay này.";
}

const aiMoOverlay = new Map();

socket.on("overlay-listeners", ({ channelId, count, danhSach }) => {
  soCuaSoOverlay.set(Number(channelId), Number(count) || 0);
  aiMoOverlay.set(Number(channelId), Array.isArray(danhSach) ? danhSach : []);
  veSoCuaSo(channelId);
});

function renderChannels(listId, channels) {
  const list = document.getElementById(listId);
  if (!list) return;
  list.innerHTML = "";
  channels.forEach((channel) => {
    const url = channelUrl(channel);
    const row = document.createElement("div");
    row.className = "channel-url-row flex items-center gap-2";
    row.innerHTML = `
      <span class="badge badge-neutral shrink-0" style="height:26px; font-family: ui-monospace, monospace">${channel.slug}</span>
      <input readonly value="${url}" class="input min-w-0 flex-1" style="font-family: ui-monospace, monospace; font-size: 12px" />
      <button data-url="${url}" class="btn-copy-channel btn btn-primary btn-sm">${gumballzIcon("copy")}Sao chép</button>
      <button data-id="${channel.id}" class="btn-delete-channel btn btn-danger btn-sm" ${channels.length <= 1 ? "disabled" : ""}>${gumballzIcon("delete")}Xoá</button>
      <span class="badge badge-neutral shrink-0" data-so-cua-so="${channel.id}" hidden></span>
    `;
    list.appendChild(row);
    veSoCuaSo(channel.id);
  });

  list.querySelectorAll(".btn-copy-channel").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await navigator.clipboard.writeText(btn.dataset.url).catch(() => {});
      // innerHTML chứ không phải textContent: nút mang icon SVG, trả lại
      // bằng textContent là mất icon.
      const original = btn.innerHTML;
      btn.textContent = "✓ Đã chép";
      setTimeout(() => (btn.innerHTML = original), 1400);
    });
  });
  list.querySelectorAll(".btn-delete-channel").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!(await hoiDialog("Xoá overlay này? Luật đang dùng nó sẽ chuyển sang overlay đầu tiên còn lại.", "Xoá", true))) return;
      const res = await fetch(`/api/channels/${btn.dataset.id}`, { method: "DELETE" });
      if (!res.ok) return thongBao((await res.json()).error || "Không xoá được");
      await loadChannels();
      // Luật của overlay vừa xoá đã được chuyển sang overlay khác — vẽ lại bảng
      // để cột overlay nói đúng chỗ chúng đang phát.
      await loadRules();
    });
  });
}

// ---------- Hộp thoại nhập ----------
// Electron KHÔNG hỗ trợ window.prompt(): gọi nó ném thẳng
// "prompt() is not supported." (đã đo trên Electron 43.4.1). Handler ném lỗi
// ngay tại đó nên nút "Thêm overlay" im lặng không làm gì — chạy trên trình
// duyệt thì bình thường, cài thành app desktop mới lộ ra.
//
// alert() và confirm() thì CHẠY được trong Electron — nhưng đó mới là vấn đề
// (23-09-2026). Chúng là hộp thoại của hệ điều hành, khoá cứng cả cửa sổ cho
// tới khi có người bấm OK. Máy đang live thì OBS chiếm hết màn hình, cái hộp
// đó rơi ra sau lưng OBS (hoặc sang màn hình phụ) và người dùng không thấy nó:
// app "đứng hình", bấm gì cũng không ăn, gõ gì cũng không vào.
//
// Đúng lời người dùng báo: tải một hiệu ứng từ cửa hàng xong — chỗ duy nhất
// báo thành công bằng alert() — rồi bấm Thêm luật thì không sửa được tên nữa.
//
// Nên cả trang này dùng thongBao() và hoiDialog() bên dưới; không còn alert(),
// không còn confirm(). Cùng lý do với phần Dialogs trong deck-core.js.
function promptDialog(message, initial = "", okText = "Thêm", choPhepRong = false) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "fixed inset-0 z-[100] flex items-center justify-center p-4";
    overlay.style.background = "rgba(0, 0, 0, 0.55)";

    const box = document.createElement("div");
    box.className = "card card-pad w-80 fade-in";
    box.innerHTML = `
      <p class="dlg-msg mb-2 text-sm" style="color: var(--ink)"></p>
      <input type="text" maxlength="40" class="dlg-input input w-full" />
      <div class="mt-4 flex justify-end gap-2">
        <button type="button" class="btn btn-ghost btn-sm dlg-cancel">Huỷ</button>
        <button type="button" class="btn btn-primary btn-sm dlg-ok"></button>
      </div>`;
    overlay.appendChild(box);

    const input = box.querySelector(".dlg-input");
    const finish = (value) => {
      document.removeEventListener("keydown", onKey);
      overlay.remove();
      resolve(value);
    };
    // choPhepRong: ô để trống là một câu trả lời có nghĩa ("bỏ tên riêng"),
    // không phải là huỷ. Mặc định vẫn coi trống là huỷ, đúng như những chỗ gọi
    // cũ vẫn trông đợi.
    const submit = () => finish(input.value.trim() || (choPhepRong ? "" : null));
    function onKey(e) {
      if (e.key === "Escape") finish(null);
      else if (e.key === "Enter") submit();
    }

    box.querySelector(".dlg-msg").textContent = message;
    box.querySelector(".dlg-ok").textContent = okText;
    input.value = initial;
    box.querySelector(".dlg-cancel").addEventListener("click", () => finish(null));
    box.querySelector(".dlg-ok").addEventListener("click", submit);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) finish(null);
    });
    document.addEventListener("keydown", onKey);

    document.body.appendChild(overlay);
    chotHoatAnh(overlay);
    input.focus();
    input.select();
  });
}

// thongBao() và hoiDialog() nay ở public/shared/hop-thoai.js — trang Stream
// Deck và thanh bên cũng cần chúng.

async function addChannel(kind, label) {
  const count = channelsCache.length + 1;
  const name = await promptDialog(`Tên ${label} mới:`, `${label} ${count}`);
  if (!name) return;
  const res = await fetch("/api/channels", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, kind }),
  });
  if (!res.ok) {
    thongBao((await res.json().catch(() => ({}))).error || "Không thêm được overlay");
    return;
  }
  await loadChannels();
}

document
  .getElementById("btn-new-effect-channel")
  .addEventListener("click", () => addChannel("effect", "Hiệu ứng"));

// ---------- TikTok connection ----------
// Trạng thái kết nối gần nhất. Giữ lại để nút Đăng xuất biết mà cảnh báo mạnh
// hơn khi đang có buổi live trên sóng — đăng xuất lúc đó tắt overlay ngay lập
// tức, và đó là thứ người ta cần biết TRƯỚC khi bấm.
let trangThaiKetNoi = "idle";

function renderStatus(status) {
  trangThaiKetNoi = status?.status || "idle";
  const badge = document.getElementById("status-badge");
  const errorEl = document.getElementById("status-error");
  const btnConnect = document.getElementById("btn-connect");
  const btnDisconnect = document.getElementById("btn-disconnect");

  const map = {
    idle: ["Chưa kết nối", "badge-neutral"],
    connecting: ["Đang kết nối...", "badge-warn"],
    connected: [`Đã kết nối: @${status.username}`, "badge-ok"],
    reconnecting: ["Đang kết nối lại...", "badge-warn"],
    waiting: [
      status.username ? `Đang chờ @${status.username} lên sóng` : "Đang chờ lên sóng",
      "badge-warn",
    ],
    disconnected: ["Đã ngắt kết nối", "badge-neutral"],
    error: ["Lỗi kết nối", "badge-danger"],
  };
  const [text, cls] = map[status.status] || map.idle;
  // The dot only breathes on the "ok" badge, so a live session is visible from
  // across the room without anything else on the page moving.
  badge.innerHTML = `<span class="badge-dot"></span><span></span>`;
  badge.lastElementChild.textContent = text;
  badge.className = `badge ${cls}`;

  const isConnected = ["connected", "connecting", "reconnecting"].includes(status.status);
  btnConnect.classList.toggle("hidden", isConnected);
  btnDisconnect.classList.toggle("hidden", !isConnected);

  if (status.error) {
    errorEl.textContent = status.error;
    errorEl.className = "mt-3 text-xs";
    errorEl.style.color =
      status.status === "reconnecting" ? "var(--warn)" : "var(--danger)";
    errorEl.classList.remove("hidden");
  } else {
    errorEl.classList.add("hidden");
  }

  if (status.browserSource) renderBrowserSource(status);
}

const BROWSER_SOURCE_LABELS = {
  "user-chrome": "Đang dùng Chrome bạn tự mở (cổng gỡ lỗi 9222).",
  "app-chrome": "App tự mở Chrome riêng, hồ sơ riêng — không đụng vào Chrome hằng ngày của bạn.",
};

function renderBrowserSource(status) {
  const detail = document.getElementById("chrome-detail");
  const hidden = status.chromeHidden ? " Cửa sổ đã thu nhỏ." : "";
  detail.textContent = (BROWSER_SOURCE_LABELS[status.browserSource] || "") + hidden;
}

document.getElementById("btn-connect").addEventListener("click", async () => {
  const username = document.getElementById("tiktok-username").value.trim();
  if (!username) return thongBao("Nhập username TikTok trước đã");
  await fetch("/api/connection/connect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username }),
  });
});

document.getElementById("btn-disconnect").addEventListener("click", async () => {
  await fetch("/api/connection/disconnect", { method: "POST" });
});

// ---------- Local Chrome ----------
// The browser that reads TikTok is always Google Chrome: only an ordinary
// Chrome process gets past TikTok's 403 on /webcast/room/enter. The app starts
// one itself, in its own profile, so nothing has to be opened by hand first.

const chromeBadge = document.getElementById("chrome-badge");
const chromeLoginBtn = document.getElementById("btn-chrome-login");
const chromeLoginHint = document.getElementById("chrome-login-hint");

function setChromeBadge(text, cls) {
  chromeBadge.textContent = text;
  chromeBadge.className = `badge ${cls}`;
  chromeBadge.style.height = "24px";
  chromeBadge.style.fontSize = "11px";
}

function renderChrome(info) {
  // Ẩn Chrome và tự kết nối lại luôn bật, không còn ô tick. Chỉ "tự động kết
  // nối" là lựa chọn thật của người dùng.
  document.getElementById("chk-auto-watch").checked = Boolean(info.autoWatch);

  if (!info.chromePath) {
    setChromeBadge("Không tìm thấy Chrome", "badge-danger");
    document.getElementById("chrome-detail").textContent =
      "Cài Google Chrome, hoặc đặt biến môi trường CHROME_PATH trỏ tới file chạy của Chrome.";
    chromeLoginBtn.disabled = true;
    chromeLoginBtn.disabled = true;
    return;
  }

  setChromeBadge(
    info.owned ? "App đang chạy Chrome riêng" : "Sẵn sàng",
    info.owned ? "badge-ok" : "badge-neutral"
  );
  if (!document.getElementById("chrome-detail").textContent) {
    document.getElementById("chrome-detail").textContent =
      "Bấm Kết nối là app tự mở Chrome — không cần mở sẵn gì cả.";
  }
  refreshLoginState();
}

const chromeLogoutBtn = document.getElementById("btn-chrome-logout");

async function refreshLoginState() {
  const { loggedIn, daDungHoSo } = await fetch("/api/connection/chrome/login").then((r) => r.json());
  // Có thứ để đăng xuất thì mới hiện nút: đang đăng nhập, hoặc Chrome đang tắt
  // (không hỏi được) mà kho cookie vẫn còn trên đĩa.
  chromeLogoutBtn.classList.toggle("hidden", !(loggedIn === true || (loggedIn === null && daDungHoSo)));
  chromeLoginHint.className = "text-[11px]";
  if (loggedIn === null) {
    chromeLoginHint.style.color = "var(--ink-muted)";
    chromeLoginHint.textContent = daDungHoSo
      ? "Chrome chưa chạy — hồ sơ này đã từng đăng nhập TikTok."
      : "Chrome chưa chạy — trạng thái đăng nhập sẽ kiểm tra khi mở.";
    return;
  }
  chromeLoginHint.style.color = loggedIn ? "var(--ok)" : "var(--warn)";
  chromeLoginHint.textContent = loggedIn
    ? "✓ Hồ sơ Chrome này đã đăng nhập TikTok."
    : "⚠ Hồ sơ Chrome này chưa đăng nhập TikTok — người xem tim đội cao vào phòng sẽ KHÔNG được TikTok báo (hiệu ứng Vào phòng phải đoán). Bấm Đăng nhập TikTok để bắt đủ.";
  if (!loggedIn) return;
  // Tên nick là thứ có-thì-đẹp: người muốn đổi nick cần biết đang ở nick nào.
  // Không đọc được thì giữ nguyên câu trên.
  const tk = await fetch("/api/controls/account").then((r) => r.json()).catch(() => null);
  if (tk?.loggedIn && tk.username) chromeLoginHint.textContent = `✓ Đang đăng nhập @${tk.username}`;
}

// Đăng xuất để đổi nick xem. Đường phía server (POST /api/controls/account/logout)
// làm đủ ba bước — xoá cookie trong Chrome đang chạy, tắt Chrome của app, xoá
// kho cookie trên đĩa — nên chạy được cả khi Chrome đang tắt. Nút cùng chức
// năng ở ô tài khoản thanh bên chỉ bấm được lúc Chrome chạy; nút này thì không.
chromeLogoutBtn.addEventListener("click", async () => {
  // Đăng xuất luôn ngắt kết nối: Chrome của app phải tắt thì phiên mới chết
  // hẳn. Đang đọc một buổi LIVE thì phải nói thẳng, vì đó là hiệu ứng ngừng
  // nhận quà ngay giữa sóng.
  const dangDoc = ["connected", "connecting", "reconnecting", "waiting"].includes(trangThaiKetNoi);
  const cauHoi = dangDoc
    ? "App đang đọc LIVE bằng nick này. Đăng xuất sẽ NGẮT KẾT NỐI ngay — hiệu ứng ngừng nhận quà cho tới khi đăng nhập và kết nối lại. Vẫn đăng xuất?"
    : "Đăng xuất nick TikTok khỏi app? Xong thì bấm \"Đăng nhập TikTok\" để vào nick khác.";
  if (!(await hoiDialog(cauHoi, "Đăng xuất", dangDoc))) return;

  chromeLogoutBtn.disabled = true;
  chromeLoginBtn.disabled = true;
  chromeLoginHint.className = "text-[11px]";
  chromeLoginHint.style.color = "var(--ink-muted)";
  chromeLoginHint.textContent = "Đang đăng xuất…";
  const res = await fetch("/api/controls/account/logout", { method: "POST" }).catch(() => null);
  const body = res ? await res.json().catch(() => ({})) : {};
  chromeLogoutBtn.disabled = false;
  chromeLoginBtn.disabled = false;
  if (!res || !res.ok) {
    chromeLoginHint.textContent = body.error || "Không đăng xuất được — thử lại.";
    chromeLoginHint.style.color = "var(--danger)";
    return;
  }
  chromeLogoutBtn.classList.add("hidden");
  chromeLoginHint.textContent = "Đã đăng xuất. Bấm \"Đăng nhập TikTok\" để vào nick khác.";
  chromeLoginHint.style.color = "var(--ok)";
  thongBao("Đã đăng xuất TikTok");
});

// Đăng xuất từ chỗ khác (ô tài khoản ở thanh bên, Bảng điều khiển) thì dòng
// trạng thái ở đây cũng phải theo — server phát account-state cho mọi cửa sổ.
socket.on("account-state", () => {
  if (!chromeLogoutBtn.disabled) refreshLoginState().catch(() => {});
});

chromeLoginBtn.addEventListener("click", async () => {
  chromeLoginBtn.disabled = true;
  chromeLoginHint.className = "text-[11px]";
  chromeLoginHint.style.color = "var(--ink-muted)";
  chromeLoginHint.textContent = "Đang mở Chrome…";
  const res = await fetch("/api/connection/chrome/login", { method: "POST" });
  if (!res.ok) {
    chromeLoginHint.textContent = (await res.json()).error || "Không mở được Chrome";
    chromeLoginHint.style.color = "var(--danger)";
    chromeLoginBtn.disabled = false;
    return;
  }
  chromeLoginHint.textContent = "Đăng nhập TikTok trong cửa sổ vừa mở — trang này tự nhận ra khi xong.";

  // Poll rather than ask the user to click something afterwards: they are busy
  // scanning a QR code in another window.
  const started = Date.now();
  const poll = setInterval(async () => {
    const { loggedIn } = await fetch("/api/connection/chrome/login").then((r) => r.json());
    if (loggedIn) {
      clearInterval(poll);
      chromeLoginBtn.disabled = false;
      chromeLogoutBtn.classList.remove("hidden");
      chromeLoginHint.textContent = "✓ Đăng nhập xong. Giờ bấm Kết nối là chạy.";
      chromeLoginHint.style.color = "var(--ok)";
    } else if (Date.now() - started > 5 * 60 * 1000) {
      clearInterval(poll);
      chromeLoginBtn.disabled = false;
    }
  }, 3000);
});

document.getElementById("chk-auto-watch").addEventListener("change", (e) => {
  fetch("/api/connection/browser", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ auto_watch: e.target.checked }),
  });
});

fetch("/api/connection")
  .then((r) => r.json())
  .then((status) => {
    renderStatus(status);
    if (status.savedUsername) {
      document.getElementById("tiktok-username").value = status.savedUsername;
    }
    if (status.chrome) renderChrome(status.chrome);
  });

socket.on("connection-status", renderStatus);

// ---------- Activity log ----------
// Rendered as TikTok-style pill chips on a near-black stage rather than a
// terminal dump: the same shape the events have on the phone this data comes
// from, which makes a fast-moving feed far easier to skim.
function logActivity(text, icon = "•") {
  const log = document.getElementById("activity-log");
  const line = document.createElement("div");
  line.className = "tt-chip pop";
  const time = new Date().toLocaleTimeString("vi-VN");
  line.innerHTML = `<span class="tt-log-icon"></span><span class="tt-log-text"></span><span class="tt-log-time"></span>`;
  line.querySelector(".tt-log-icon").textContent = icon;
  line.querySelector(".tt-log-text").textContent = text;
  line.querySelector(".tt-log-time").textContent = time;
  log.prepend(line);
  while (log.childElementCount > 100) log.removeChild(log.lastChild);
}

const EVENT_ICONS = {
  gift: "\u{1F381}",
  like: "\u2764\uFE0F",
  follow: "\u2795",
  share: "\u{1F501}",
  subscribe: "\u2B50",
};

socket.on("live-event", (evt) => {
  const label = EVENT_LABELS[evt.type] || evt.type;
  const extra = evt.type === "gift" ? ` — ${evt.value} x${evt.meta?.repeatCount ?? 1}` : evt.type === "like" ? ` — tổng ${evt.value}` : "";
  logActivity(`${evt.user}: ${label}${extra}`, EVENT_ICONS[evt.type] || "\u2022");
});

// ---------- Videos ----------
async function loadVideos() {
  showSkeleton("video-list", 4, "skel-card");
  videosCache = await fetch("/api/videos").then((r) => r.json());
  renderVideos();
  renderVideoOptions();
  // Trang này là nơi duy nhất biết đủ danh sách video, nên cũng là nơi duy nhất
  // được phép dọn ảnh đại diện của những clip đã bị xoá.
  Thumbs.keepOnly(videosCache.map((v) => v.filename));
}

// Tỉ lệ thời lượng dùng để lấy khung hình xem trước.
//
// Không lấy khung đầu tiên: clip hiệu ứng cho OBS gần như luôn mở đầu bằng vài
// giây trong suốt để hiện dần lên, nên khung 0 là một ô trống — đúng hiện tượng
// "thư viện toàn ô đen". Tua tới gần cuối mới thấy nội dung thật. Deck cũng
// dùng đúng cách này, xem paintFace() trong deck-core.js.
const THUMB_AT = 80; // phần trăm thời lượng

// Tên để NHÌN. Khác với original_name, thứ vẫn là danh tính của clip khi
// mang cấu hình sang máy khác — xem ghi chú ở models.js. Chưa đặt tên riêng thì
// rơi về tên gốc, nên không bao giờ có ô nào trống tên.
const tenVideo = (v) =>
  (v.display_name || "").trim() || v.original_name || "(không tên)";

const tenVideoLuat = (r) =>
  (r.video_display_name || "").trim() || r.video_original_name || "";

// Rê chuột vào một ô hiệu ứng thì quãng chờ phải NÓI ra là đang tải.
//
// Trước đây ô chuyển sang thẻ <video> ngay lúc mouseenter, trong khi video chưa
// giải mã nổi một khung hình nào: người dùng nhìn một ô đứng im vài giây và
// không phân biệt được "đang tải" với "clip hỏng". Giờ ảnh tĩnh ở lại nguyên
// chỗ cũ, một vòng quay nói hộ quãng chờ, và chỉ khi video THẬT SỰ chạy (sự
// kiện `playing`) nó mới mờ dần chồng lên ảnh.
//
// Vì sao `playing` chứ không phải `canplay`: canplay chỉ nói "đủ dữ liệu để bắt
// đầu", nó bắn ra trước khi khung hình đầu tiên lên màn hình — đúng bằng khoảnh
// khắc ô đen mà chúng ta đang muốn xoá bỏ.
//
// Vòng quay hiện NGAY từ khoảnh khắc rê chuột vào, không hoãn một nhịp nào.
//
// Bản đầu hoãn 180ms cho clip đã nằm sẵn trong bộ nhớ đệm khỏi làm lưới nhấp
// nháy. Nghe hợp lý, nhưng đo trên máy thật thì clip đọc từ ổ cứng gần như luôn
// chạy trong khoảng 100–270ms — tức là nó thường xuyên thắng cái hẹn giờ, và
// người dùng KHÔNG BAO GIỜ thấy vòng quay, kể cả những lần thật sự phải chờ.
// Một cái nháy rất ngắn ở ô chạy nhanh là cái giá đáng trả để ô chạy chậm không
// còn đứng im mà không nói gì.
//
// Rời chuột là THÁO hẳn nguồn video ra, không chỉ pause. Một thẻ <video> đã
// nạp mà chỉ dừng lại vẫn giữ nguyên bộ giải mã cùng các khung hình đã giải —
// clip hiệu ứng 1080x1920 có kênh trong suốt nên giải mã bằng CPU, ngay trong
// tiến trình của trang. Đo 27-09-2026 trên bản cài 1.8.8: rê chuột lướt qua 20
// ô thư viện đẩy tiến trình cửa sổ quản trị từ 78MB lên 1347MB, và nó nằm yên
// ở đó tới khi tắt app. Nạp lại ở lần trỏ sau thì rẻ: clip thư viện đọc từ ổ
// cứng, clip cửa hàng đã nằm trong bộ nhớ đệm của trình duyệt.
function gaVongChoVideo(khung, video) {
  const vong = document.createElement("span");
  vong.className = "tile-spinner";
  khung.append(vong);

  const nguon = video.getAttribute("src");
  let dangTro = false;
  // Nhớ riêng chuyện clip hỏng: tháo nguồn rồi load() là trình duyệt xoá luôn
  // video.error, nên không dựa vào đó được nữa.
  let hong = false;

  const hienCho = () => {
    if (dangTro) vong.classList.add("hien");
  };
  const tatCho = () => {
    vong.classList.remove("hien");
  };

  video.addEventListener("playing", () => {
    tatCho();
    // Chuột đã rời đi trong lúc còn đang tải thì đừng bật video lên nữa: lời
    // hứa play() vẫn hoàn tất sau đó, và không có chốt này thì ô vừa rời chuột
    // lại sáng lên một mình.
    if (dangTro) {
      video.style.opacity = "1";
      // Cất ảnh tĩnh bên dưới đi (29-09-2026): clip hiệu ứng nền TRONG SUỐT
      // chạy đè lên ảnh chụp của chính nó thì thấy hai con cùng lúc — một
      // đứng yên, một đang chạy. Clip nền đặc thì che kín nên trước giờ không
      // ai để ý.
      khung.classList.add("dang-xem");
    }
  });
  // Tải hụt giữa chừng thì quay lại chờ — đừng để ô đứng im thêm lần nữa.
  video.addEventListener("waiting", () => {
    if (dangTro) hienCho();
  });
  // File hỏng, mất mạng: bỏ vòng quay và trả ô về cho ảnh tĩnh. Thà không có
  // xem trước, còn hơn một vòng quay quay mãi không bao giờ dừng.
  video.addEventListener("error", () => {
    // Lỗi của lúc ĐÃ tháo nguồn thì không tính — chỉ lỗi của chính clip.
    if (!video.getAttribute("src")) return;
    hong = true;
    tatCho();
    video.style.opacity = "0";
    khung.classList.remove("dang-xem");
  });

  return {
    vao() {
      dangTro = true;
      // Clip đã hỏng ở lần trỏ vào trước thì ĐỪNG bật vòng quay lại. Sự kiện
      // `error` chỉ bắn đúng một lần cho mỗi nguồn: bật lần hai thì không còn
      // ai tắt nó, và ô ngồi quay mãi để hứa một thứ sẽ không bao giờ tới.
      if (hong) return;
      if (!video.getAttribute("src")) video.src = nguon;
      hienCho();
      video.play().catch(() => {});
    },
    ra() {
      dangTro = false;
      tatCho();
      video.style.opacity = "0";
      khung.classList.remove("dang-xem");
      video.pause();
      video.removeAttribute("src");
      video.load();
    },
  };
}

function renderVideos() {
  const list = document.getElementById("video-list");
  demTab("so-video", videosCache.length);
  list.innerHTML = "";
  if (videosCache.length === 0) {
    list.innerHTML = `<p class="col-span-full py-6 text-center text-sm" style="color: var(--ink-muted)">Chưa có video nào.</p>`;
    return;
  }
  for (const v of videosCache) {
    const card = document.createElement("div");
    card.className = "video-card group relative overflow-hidden rounded-lg border fade-in";
    card.style.borderColor = "var(--line)";
    card.innerHTML = `
      <div class="video-thumb relative">
        <span class="tile-loading"></span>
        <img class="h-full w-full object-contain" alt="" draggable="false" />
      </div>
      <p class="truncate px-1.5 py-1 text-[11px] font-medium" style="color: var(--ink)"></p>
      <button type="button" class="video-del btn-delete-video" title="Xoá video">×</button>`;

    // Rê chuột thì chạy chính clip đó, giống ô bên Cửa hàng — nhưng đọc thẳng
    // từ /uploads trên máy này, không tải gì về. Thẻ <video> chỉ được tạo khi
    // trỏ vào lần đầu: dựng sẵn 22 thẻ video là bắt trình duyệt giữ 22 bộ giải
    // mã cho một thứ chưa ai xem.
    const khung = card.querySelector(".video-thumb");
    let xemTruoc = null;
    card.addEventListener("mouseenter", () => {
      if (!xemTruoc) {
        const video = document.createElement("video");
        video.src = `/uploads/${v.filename}`;
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.className =
          "absolute inset-0 h-full w-full object-contain opacity-0 transition-opacity";
        khung.append(video);
        // Clip nằm trên chính máy này nên thường chạy ngay — nhưng "thường"
        // không phải "luôn": file 60MB vừa tải về còn chưa vào bộ nhớ đệm của
        // đĩa, và lần trỏ vào đầu tiên vẫn phải chờ giải mã.
        xemTruoc = gaVongChoVideo(khung, video);
      }
      xemTruoc.vao();
    });
    card.addEventListener("mouseleave", () => {
      if (xemTruoc) xemTruoc.ra();
    });

    card.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      moMenuVideo(e, v);
    });

    // Ảnh chụp sẵn thay cho thẻ <video>: xem shared/thumbs.js. Lần đầu vẫn phải
    // giải mã clip nên ô chờ vẫn quay, từ lần sau là đọc thẳng ảnh đã cất.
    const img = card.querySelector("img");
    Thumbs.get(v.filename, THUMB_AT).then((url) => {
      if (url && img.isConnected) img.src = url;
      card.querySelector(".tile-loading")?.remove();
    });

    // Clip mua từ cửa hàng: gắn nhãn ngay trên ảnh. Đây là thứ người dùng
    // tiếc nhất nếu lỡ tay xoá, nên nó phải khác biệt rõ với clip tự tải lên.
    //
    // store_gia: null = tự tải lên · 0 = hàng miễn phí lấy từ cửa hàng ·
    // > 0 = đã trả tiền. Ba trạng thái, và chỉ cái cuối mới là "Đã mua".
    if (v.store_gia != null) {
      const daMua = Number(v.store_gia) > 0;
      const nhan = document.createElement("span");
      nhan.className =
        "pointer-events-none absolute left-1 top-1 rounded px-1 py-0.5 text-[10px] font-semibold leading-none";
      nhan.textContent = daMua ? "Đã mua" : "Cửa hàng";
      nhan.style.background = daMua ? "rgba(22, 163, 74, .92)" : "rgba(15, 23, 42, .78)";
      nhan.style.color = daMua ? "#fff" : "#e2e8f0";
      nhan.title = daMua
        ? `Mua từ cửa hàng — ${doTien(Number(v.store_gia))}`
        : "Tải miễn phí từ cửa hàng hiệu ứng";
      card.querySelector(".video-thumb").append(nhan);
    }

    const name = card.querySelector("p");
    name.textContent = tenVideo(v);
    // Tên gốc vẫn nằm trong tooltip: khi ghép cấu hình giữa hai máy thì đó mới
    // là cái tên có ý nghĩa, và người dùng cần tra được nó ở đâu đó.
    name.title =
      tenVideo(v) === v.original_name ? v.original_name : `${tenVideo(v)}  (tệp: ${v.original_name})`;
    card.querySelector(".btn-delete-video").dataset.id = v.id;

    list.appendChild(card);
  }
  chotHoatAnh(list);
  list.querySelectorAll(".btn-delete-video").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!(await hoiDialog("Xoá video này? Các luật đang dùng video này cũng sẽ bị xoá.", "Xoá", true))) return;
      await fetch(`/api/videos/${btn.dataset.id}`, { method: "DELETE" });
      await loadVideos();
      await loadRules();
    });
  });
}

// Menu chuột phải của một ô video. Một cái menu tự dựng chứ không phải menu
// của trình duyệt: ở đây chỉ có hai việc, và cả hai đều thuộc về đúng cái ô vừa
// bấm — nên nó phải hiện ngay tại đầu con trỏ.
let menuVideoDangMo = null;

function dongMenuVideo() {
  menuVideoDangMo?.remove();
  menuVideoDangMo = null;
}

function moMenuVideo(e, v) {
  dongMenuVideo();

  const menu = document.createElement("div");
  menu.className = "pop fixed z-50 min-w-[190px] overflow-hidden rounded-lg border py-1 text-sm";
  menu.style.borderColor = "var(--line)";
  menu.style.background = "var(--surface-card)";
  menu.style.boxShadow = "var(--shadow-lift)";
  menu.style.left = e.clientX + "px";
  menu.style.top = e.clientY + "px";

  const them = (chu, chay, mau) => {
    const nut = document.createElement("button");
    nut.type = "button";
    nut.className = "block w-full px-3 py-1.5 text-left hover:opacity-80";
    nut.textContent = chu;
    if (mau) nut.style.color = mau;
    nut.addEventListener("click", () => {
      dongMenuVideo();
      chay();
    });
    menu.append(nut);
  };

  them("Đổi tên hiển thị…", () => doiTenVideo(v));
  them("Mở trong thư mục", () => moThuMucVideo(v));
  them("Xoá video", () => xoaVideo(v), "var(--danger)");

  document.body.append(menu);
  chotHoatAnh(menu);
  menuVideoDangMo = menu;

  // Mép phải/dưới màn hình: kéo menu vào trong. Đo SAU khi đã gắn vào trang,
  // vì trước đó nó chưa có kích thước.
  const r = menu.getBoundingClientRect();
  if (r.right > innerWidth) menu.style.left = Math.max(4, innerWidth - r.width - 4) + "px";
  if (r.bottom > innerHeight) menu.style.top = Math.max(4, innerHeight - r.height - 4) + "px";
}

document.addEventListener("click", dongMenuVideo);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") dongMenuVideo();
});
window.addEventListener("blur", dongMenuVideo);

async function doiTenVideo(v) {
  const cu = (v.display_name || "").trim() || v.original_name;
  // window.prompt() KHÔNG chạy trong Electron — xem ghi chú ở promptDialog().
  // Cờ thứ tư cho phép trả về chuỗi rỗng, vì "xoá tên riêng" là một lựa chọn
  // thật, khác hẳn với bấm Huỷ.
  const moi = await promptDialog(
    `Tên hiển thị. Để trống là quay về tên tệp (${v.original_name}).`,
    cu,
    "Lưu",
    true
  );
  if (moi === null) return;

  const res = await fetch(`/api/videos/${v.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ displayName: moi }),
  }).catch(() => null);

  if (!res || !res.ok) {
    const data = await res?.json().catch(() => ({}));
    thongBao(data?.error || "Không đổi được tên.");
    return;
  }
  // Tên hiện ở ba chỗ: thư viện, ô chọn video trong form luật, và bảng luật.
  await loadVideos();
  await loadRules();
}

// Mở File Explorer và bôi đen đúng file clip này.
//
// Việc mở cửa sổ do SERVER làm, không phải trang này: trang web không có cách
// nào chạm tới File Explorer, còn server thì nằm ngay trong tiến trình chính
// của Electron nên gọi thẳng shell.showItemInFolder() được. Xem
// server/mo-thu-muc.js.
async function moThuMucVideo(v) {
  const res = await fetch(`/api/videos/${v.id}/mo-thu-muc`, { method: "POST" }).catch(() => null);
  if (res && res.ok) return;
  const data = await res?.json().catch(() => ({}));
  thongBao(data?.error || "Không mở được thư mục.");
}

async function xoaVideo(v) {
  if (!(await hoiDialog(`Xoá "${tenVideo(v)}"? Các luật đang dùng video này cũng sẽ bị xoá.`, "Xoá", true))) return;
  const res = await fetch(`/api/videos/${v.id}`, { method: "DELETE" }).catch(() => null);
  if (!res || !res.ok) {
    thongBao("Không xoá được video.");
    return;
  }
  await loadVideos();
  await loadRules();
}

function renderVideoOptions() {
  const select = document.getElementById("rule-video-id");
  select.innerHTML = videosCache
    .map((v) => `<option value="${v.id}">${tenVideo(v)}</option>`)
    .join("");
}

// ---------- Tải video lên ----------
//
// Nhận nhiều file một lúc, kéo thả được, và tự chạy ngay khi chọn — bỏ hẳn bước
// bấm nút "Tải lên" riêng.
//
// Gửi TUẦN TỰ từng file chứ không song song: mỗi clip hiệu ứng nặng 50–60MB,
// bắn cùng lúc năm cái thì chúng tranh băng thông và không cái nào xong sớm cả.
// Tuần tự thì người dùng thấy từng cái hoàn tất một, và API giữ nguyên
// upload.single() không phải sửa gì.

// Dùng XMLHttpRequest chứ không fetch(): fetch không báo được tiến độ GỬI LÊN,
// mà với file 60MB thì thanh tiến độ là thứ duy nhất cho biết máy còn đang chạy.
function uploadOne(file, onProgress) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("video", file);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/videos");
    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    });
    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        // Server trả lại dòng video — hoặc dòng CŨ kèm `trung: true` khi clip
        // này đã có sẵn trong thư viện (xem server/video-trung.js).
        let kq = null;
        try {
          kq = JSON.parse(xhr.responseText);
        } catch {
          // không phải JSON — coi như tải lên được, không có gì để báo thêm
        }
        return resolve(kq);
      }
      let msg = "Tải lên thất bại";
      try {
        msg = JSON.parse(xhr.responseText).error || msg;
      } catch {
        // Server trả về không phải JSON — giữ thông báo mặc định.
      }
      reject(new Error(msg));
    });
    xhr.addEventListener("error", () => reject(new Error("Mất kết nối khi tải lên")));
    xhr.addEventListener("abort", () => reject(new Error("Đã huỷ")));
    xhr.send(form);
  });
}

function makeUploadTile(name) {
  const tile = document.createElement("div");
  tile.className = "upload-tile";
  tile.innerHTML = `
    <div class="up-pct">0%</div>
    <div class="up-name"></div>
    <div class="up-track"><div class="up-bar"></div></div>`;
  tile.querySelector(".up-name").textContent = name;
  tile.querySelector(".up-name").title = name;
  return tile;
}

let dangTaiLen = false;

async function uploadFiles(fileList) {
  const all = [...fileList];
  const files = all.filter((f) => f.type.startsWith("video/"));
  const boQua = all.length - files.length;

  if (!files.length) {
    if (boQua) thongBao("Chỉ nhận file video.");
    return;
  }
  if (dangTaiLen) {
    thongBao("Đang tải lượt trước, chờ xong rồi thả tiếp.");
    return;
  }

  dangTaiLen = true;
  const list = document.getElementById("video-list");
  const loi = [];
  const trung = [];

  for (const file of files) {
    const tile = makeUploadTile(file.name);
    list.prepend(tile);
    const bar = tile.querySelector(".up-bar");
    const pct = tile.querySelector(".up-pct");
    try {
      const kq = await uploadOne(file, (p) => {
        const v = Math.round(p * 100);
        bar.style.width = v + "%";
        pct.textContent = v + "%";
      });
      if (kq?.trung) trung.push(`${file.name} → đã có “${tenVideo(kq)}”`);
    } catch (err) {
      loi.push(file.name + " — " + err.message);
    }
    tile.remove();
  }

  dangTaiLen = false;
  await loadVideos();

  const báo = [];
  if (boQua) báo.push(boQua + " file bị bỏ qua vì không phải video.");
  if (trung.length) {
    báo.push("Video đã có sẵn trong thư viện, không lưu thêm bản sao:\n" + trung.join("\n"));
  }
  if (loi.length) báo.push("Không tải được:\n" + loi.join("\n"));
  if (báo.length) thongBao(báo.join("\n\n"));
}

document.getElementById("btn-pick-video").addEventListener("click", () => {
  document.getElementById("upload-input").click();
});

document.getElementById("upload-input").addEventListener("change", (e) => {
  uploadFiles(e.target.files);
  e.target.value = ""; // để chọn lại đúng file đó lần nữa vẫn kích hoạt
});

// Thả file ra ngoài vùng nhận thì Electron sẽ ĐIỀU HƯỚNG cả cửa sổ sang file đó
// — trang quản trị biến mất, phải mở lại app. Chặn ở tầng window để lỡ tay thả
// đâu cũng không sao.
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => e.preventDefault());

const dropZone = document.getElementById("video-section");
// Đếm chiều sâu thay vì bật/tắt theo từng sự kiện: kéo qua các phần tử con sẽ
// bắn dragleave liên tục, chỉ nghe sự kiện đó thì viền nhấp nháy loạn lên.
let dragDepth = 0;
const coFile = (e) => [...(e.dataTransfer?.types || [])].includes("Files");

dropZone.addEventListener("dragenter", (e) => {
  if (!coFile(e)) return;
  e.preventDefault();
  dragDepth++;
  dropZone.classList.add("drop-active");
});
dropZone.addEventListener("dragover", (e) => {
  if (coFile(e)) e.preventDefault();
});
dropZone.addEventListener("dragleave", () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) dropZone.classList.remove("drop-active");
});
dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dragDepth = 0;
  dropZone.classList.remove("drop-active");
  if (!e.dataTransfer?.files?.length) return;
  // Thả file trong lúc đang xem cửa hàng: chuyển về tab máy trước, nếu không thì
  // ô tiến trình tải lên vẽ vào một danh sách đang bị ẩn và trông như không có
  // gì xảy ra.
  doKho("may");
  uploadFiles(e.dataTransfer.files);
});


// ---------- Gift catalogue ----------
// TikTok's gift list is only served to a real LIVE page, so the catalogue is
// harvested while sniffing and kept in the database. The picker reads whatever
// has been collected so far — writing rules does not require being live.

let giftsCache = [];

const pickerEl = document.getElementById("gift-picker");
const giftGridEl = document.getElementById("gift-grid");
const giftSearchEl = document.getElementById("gift-search");

async function loadGifts() {
  giftsCache = await fetch("/api/gifts").then((r) => r.json());
  // Bảng luật vẽ trước khi kho quà về thì vẽ lại để cột quà có icon.
  if (rulesCache.length) renderRules(rulesCache);
  const uniqueNames = new Set(giftsCache.map((g) => g.name)).size;
  // Kho mở màn chỉ có vài chục món (xem server/qua-mac-dinh.json). Nói rõ là
  // còn nữa, nếu không người dùng tưởng TikTok chỉ có ngần này quà rồi đi tìm
  // món của họ trong vô vọng.
  const moMan = giftsCache.length > 0 && giftsCache.length <= 60;
  document.getElementById("gift-picker-count").textContent = giftsCache.length
    ? `${uniqueNames} quà — bấm để chọn` +
      (moMan ? " · kho đầy đủ tự về sau buổi live đầu tiên" : "")
    : "";
  pickDefaultComboGift();
}

// Bỏ dấu, gộp quà trùng tên, nhãn giá, ô quà và icon quà nằm ở /shared/kho-qua.js (09-11-2026) để
// Tạo Nghiệp của Chùa dùng đúng bộ chọn này. Luật ở đây khớp theo TÊN nên lưới gộp quà trùng tên.
const foldAccents = KhoQua.boDau;
const groupByName = KhoQua.nhomTheoTen;

function renderGiftGrid() {
  // Gõ số = tìm theo giá trị quà, "10-99" = khoảng giá (public/shared/tim-qua.js); chữ = theo tên.
  const query = GumballZTimQua.doc(giftSearchEl.value);
  const matches = groupByName(query ? giftsCache.filter((g) => GumballZTimQua.khop(g, query)) : giftsCache);

  // The hint takes the whole panel when there is nothing to show, otherwise it
  // would sit stranded under an empty grid that still claims the space.
  const isEmpty = giftsCache.length === 0;
  const emptyEl = document.getElementById("gift-empty");
  emptyEl.classList.toggle("hidden", !isEmpty);
  emptyEl.classList.toggle("flex", isEmpty);
  giftGridEl.classList.toggle("hidden", isEmpty);
  giftGridEl.innerHTML = matches
    .map((gift) =>
      KhoQua.oQua(gift, {
        data: `data-gift-name="${KhoQua.esc(gift.name)}" data-gift-id="${gift.id}" data-gift-price="${gift.minPrice ?? ""}" data-gift-image="${KhoQua.esc(gift.image_url || "")}"`,
      })
    )
    .join("");
}

// Cùng một kho quà phục vụ hai chỗ: ô "Tên quà" của luật, và ô bắn thử combo ở
// cuối trang. Nhớ lại nơi vừa mở nó ra để trả quà về đúng chỗ.
let giftPickerTarget = "rule";

giftGridEl.addEventListener("click", (e) => {
  const tile = e.target.closest(".gift-tile");
  if (!tile) return;
  if (giftPickerTarget === "combo") {
    setComboGift({
      id: tile.dataset.giftId,
      name: tile.dataset.giftName,
      price: tile.dataset.giftPrice === "" ? null : Number(tile.dataset.giftPrice),
      image: tile.dataset.giftImage || null,
    });
  } else {
    document.getElementById("rule-event-value").value = tile.dataset.giftName;
  }
  pickerEl.classList.add("hidden");
});

giftSearchEl.addEventListener("input", renderGiftGrid);

async function openGiftPicker(target) {
  giftPickerTarget = target;
  await loadGifts();
  giftSearchEl.value = "";
  renderGiftGrid();
  pickerEl.classList.remove("hidden");
  giftSearchEl.focus();
}

document.getElementById("btn-pick-gift").addEventListener("click", () => openGiftPicker("rule"));

// ---------- Bắn thử combo ----------
// Gửi ĐÚNG MỘT sự kiện mang số lượng, không phải n sự kiện lẻ: TikTok cũng gửi
// như vậy, và chỉ như vậy thì luật theo khoảng giá trị mới nhận đúng tổng.
let comboGift = null;

const comboCountEl = document.getElementById("combo-count");
const comboTotalEl = document.getElementById("combo-total");
const comboNoteEl = document.getElementById("combo-note");
const comboImgEl = document.getElementById("combo-gift-img");
const comboNameEl = document.getElementById("combo-gift-name");

// Quà mặc định. "Heart Me" là món rẻ nhất ai cũng tặng được, nên nó là thứ hợp
// lý nhất để bắn thử ngay khi vừa mở trang. Dò theo tên đã bỏ dấu, vì TikTok
// viết món này bằng vài kiểu hoa thường khác nhau.
const DEFAULT_GIFT_HINTS = ["heart me", "heartme", "tim toi", "tha tim", "tha tim cho toi"];

function setComboGift(gift) {
  comboGift = gift;
  comboNameEl.textContent = gift ? gift.name : "Chọn quà";
  if (gift && gift.image) {
    comboImgEl.src = gift.image;
    comboImgEl.classList.remove("is-empty");
  } else {
    comboImgEl.removeAttribute("src");
    comboImgEl.classList.add("is-empty");
  }
  renderComboTotal();
}

// Chọn sẵn một món ngay khi kho quà về, để nút Bắn thử không bao giờ ở trạng
// thái "chưa chọn gì".
function pickDefaultComboGift() {
  if (comboGift || !giftsCache.length) return;
  const found =
    giftsCache.find((g) => DEFAULT_GIFT_HINTS.includes(foldAccents(g.name))) ||
    [...giftsCache].sort(
      (a, b) => (a.diamond_count ?? 1e9) - (b.diamond_count ?? 1e9)
    )[0];
  if (found) {
    setComboGift({
      id: found.id,
      name: found.name,
      price: found.diamond_count ?? null,
      image: found.image_url || null,
    });
  }
}

function renderComboTotal() {
  const count = Math.max(1, Number(comboCountEl.value) || 1);
  if (!comboGift) {
    comboTotalEl.innerHTML = "—";
    return;
  }
  if (comboGift.price == null) {
    comboTotalEl.textContent = "chưa biết giá";
    return;
  }
  comboTotalEl.innerHTML = `<span class="dia"></span>${(
    comboGift.price * count
  ).toLocaleString("vi-VN")}`;
}

comboCountEl.addEventListener("input", renderComboTotal);
document
  .getElementById("btn-pick-combo-gift")
  .addEventListener("click", () => openGiftPicker("combo"));

document.getElementById("btn-combo-test").addEventListener("click", async () => {
  if (!comboGift) {
    comboNoteEl.textContent = "Chọn một món quà trước đã.";
    comboNoteEl.style.color = "var(--danger)";
    return;
  }
  const count = Math.max(1, Math.min(9999, Number(comboCountEl.value) || 1));
  const res = await fetch("/api/connection/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "gift",
      event_value: comboGift.name,
      gift_id: comboGift.id,
      repeat_count: count,
    }),
  }).catch(() => null);
  comboNoteEl.style.color = res && res.ok ? "var(--ok)" : "var(--danger)";
  comboNoteEl.textContent =
    res && res.ok
      ? `Đã bắn ${comboGift.name} ×${count}. Luật nào khớp sẽ chạy trên overlay hiệu ứng của nó.`
      : "Không bắn được — mất kết nối tới server.";
});

document.getElementById("btn-close-gift-picker").addEventListener("click", () => {
  pickerEl.classList.add("hidden");
});

pickerEl.addEventListener("click", (e) => {
  if (e.target === pickerEl) pickerEl.classList.add("hidden");
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") pickerEl.classList.add("hidden");
});

// Harvested mid-session: refresh so a rule editor left open sees the new gifts.
socket.on("gifts-updated", loadGifts);

loadGifts();

// ---------- Trigger rules ----------
// ===========================================================================
// Điều khiển OBS
// ===========================================================================
//
// Trang này chỉ là mặt kính: mọi thứ thật nằm ở server/obs.js, và trạng thái
// kết nối được đẩy về bằng sự kiện socket "obs-state". Nhờ vậy mở hai cửa sổ
// quản trị thì cả hai cùng thấy một sự thật.

let obsTrangThai = { bat: false, noi: false, loi: null, canhHienTai: null, danhSach: [] };

// "ws://127.0.0.1:4455" → { host: "127.0.0.1", cong: 4455 }. Địa chỉ hỏng hay
// rỗng thì về mặc định — người dùng không bao giờ phải tự gõ lại phần đầu.
function tachDiaChiObs(url) {
  const mac = { host: "127.0.0.1", cong: 4455 };
  const m = String(url || "").match(/^wss?:\/\/([^/:]+)(?::(\d+))?/i);
  if (!m) return mac;
  return { host: m[1] || mac.host, cong: Number(m[2]) || mac.cong };
}

function veTrangThaiObs() {
  const the = document.getElementById("obs-trang-thai");
  const dong = document.getElementById("obs-canh-hien-tai");
  if (!the) return;

  if (!obsTrangThai.bat) {
    the.className = "badge badge-neutral";
    the.textContent = "Đang tắt";
  } else if (obsTrangThai.noi) {
    the.className = "badge badge-ok";
    the.textContent = "Đã kết nối";
  } else {
    the.className = "badge badge-warn";
    the.textContent = "Chưa nối được";
  }
  the.style.height = "24px";

  dong.textContent = obsTrangThai.noi
    ? `Cảnh đang chiếu: ${obsTrangThai.canhHienTai || "(chưa đọc được)"} · ${obsTrangThai.danhSach.length} cảnh`
    : obsTrangThai.loi || "";

  veDanhSachCanh();
  veTinhTrangCanhTrongForm();
}

// Ô chọn cảnh trong form luật. Luôn GIỮ LẠI cảnh đã lưu của luật đang sửa, kể
// cả khi OBS đang tắt và danh sách rỗng — nếu không, mở form ra rồi bấm Lưu là
// cái tên cảnh người dùng chọn hôm qua biến mất.
function veDanhSachCanh(giuLai) {
  const o = document.getElementById("rule-obs-canh");
  if (!o) return;
  const dangChon = giuLai !== undefined ? giuLai : o.value;
  const ten = [...obsTrangThai.danhSach];
  if (dangChon && !ten.includes(dangChon)) ten.unshift(dangChon);
  o.innerHTML = ten.length
    ? ten.map((t) => `<option value="${t}">${t}</option>`).join("")
    : `<option value="">(chưa đọc được cảnh nào từ OBS)</option>`;
  if (dangChon) o.value = dangChon;
}

function veTinhTrangCanhTrongForm() {
  const p = document.getElementById("rule-obs-tinh-trang");
  if (!p) return;
  if (!obsTrangThai.bat) {
    p.textContent = "Điều khiển OBS đang tắt — bật ở khối “Kết nối OBS” phía trên.";
    p.style.color = "var(--warn)";
  } else if (!obsTrangThai.noi) {
    p.textContent = obsTrangThai.loi || "Chưa nối được tới OBS.";
    p.style.color = "var(--warn)";
  } else {
    p.textContent = `Đọc được ${obsTrangThai.danhSach.length} cảnh từ OBS.`;
    p.style.color = "var(--ink-muted)";
  }
}

async function napObs() {
  const d = await fetch("/api/obs").then((r) => r.json()).catch(() => null);
  if (!d) return;
  obsTrangThai = d;
  // Địa chỉ lưu trong DB vẫn là URL đầy đủ; giao diện chỉ chìa ra cái cổng.
  // Máy nào đã trỏ sang host khác từ trước thì phần đầu hiện đúng host đó chứ
  // không nói dối là 127.0.0.1.
  const dc = tachDiaChiObs(d.url);
  document.getElementById("obs-tien-to").textContent = `ws://${dc.host}:`;
  document.getElementById("obs-cong").value = String(dc.cong);
  document.getElementById("obs-bat").checked = Boolean(d.bat);
  // Mật khẩu không bao giờ đi ra khỏi server. Ô để trống mà server bảo "đã có"
  // thì hiện một chuỗi giả để người dùng biết là đang có mật khẩu — và chỉ khi
  // họ gõ lại thì mới gửi cái mới lên.
  const oMk = document.getElementById("obs-mat-khau");
  oMk.value = "";
  oMk.placeholder = d.coMatKhau ? "••••••• (đã lưu — gõ để đổi)" : "Để trống nếu OBS không đặt mật khẩu";
  veTrangThaiObs();
}

if (document.getElementById("btn-obs-luu")) {
  document.getElementById("btn-obs-luu").addEventListener("click", async (e) => {
    const nut = e.currentTarget;
    const mk = document.getElementById("obs-mat-khau").value;
    // Cổng sai hay bỏ trống thì về 4455 thay vì gửi lên một URL hỏng.
    const cong = Math.min(65535, Math.max(1, Number(document.getElementById("obs-cong").value) || 4455));
    document.getElementById("obs-cong").value = String(cong);
    const host = tachDiaChiObs(obsTrangThai.url).host;
    const than = {
      url: `ws://${host}:${cong}`,
      bat: document.getElementById("obs-bat").checked,
    };
    // Chỉ gửi mật khẩu khi người dùng thật sự gõ gì đó: gửi chuỗi rỗng nghĩa là
    // "xoá mật khẩu", mà lưu lại địa chỉ không nên kéo theo việc đó.
    if (mk) than.matKhau = mk;

    nut.disabled = true;
    nut.textContent = "Đang nối…";
    const res = await fetch("/api/obs", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(than),
    }).catch(() => null);
    nut.disabled = false;
    nut.textContent = "Lưu & kết nối";
    if (!res || !res.ok) {
      thongBao(((await res?.json().catch(() => ({}))) || {}).error || "Không lưu được");
      return;
    }
    await napObs();
  });

  document.getElementById("btn-obs-doc-canh").addEventListener("click", async (e) => {
    const nut = e.currentTarget;
    nut.disabled = true;
    const d = await fetch("/api/obs/doc-canh", { method: "POST" })
      .then((r) => r.json())
      .catch(() => null);
    nut.disabled = false;
    if (d) {
      obsTrangThai = { ...obsTrangThai, ...d };
      veTrangThaiObs();
    }
  });

  napObs();

  // Server đẩy trạng thái mỗi lần nối được / mất kết nối / đổi cảnh. Không hỏi
  // theo nhịp: người dùng đang mở trang này thì phải thấy ngay lúc OBS rớt.
  socket.on("obs-state", (d) => {
    obsTrangThai = { ...obsTrangThai, ...d };
    veTrangThaiObs();
  });
}

// Hai ô thời lượng nói cùng một con số: thanh trượt cho nhanh, ô số cho chính
// xác và cho những giá trị dài hơn thanh trượt.
// Nhận "2.5" lẫn "2,5", làm tròn tới 0,1 giây, chặn trong 0–600.
function docGiay(v) {
  const so = Number(String(v ?? "").trim().replace(",", "."));
  if (!Number.isFinite(so) || so <= 0) return 0;
  return Math.min(600, Math.round(so * 10) / 10);
}

const moTaGiay = (giay) => (giay > 0 ? `${String(giay).replace(".", ",")}s` : "10s");

function datGiayObs(n, giuNguyenOSo = false) {
  const giay = docGiay(n);
  document.getElementById("rule-obs-giay").value = String(Math.min(120, giay));
  gumballzVol(document.getElementById("rule-obs-giay"));
  // Đang gõ dở ("2." hay "2,") thì ĐỪNG ghi đè ô số — làm vậy là cướp mất dấu
  // chấm ngay khi người ta vừa bấm, và không ai gõ nổi số lẻ nữa.
  if (!giuNguyenOSo) {
    document.getElementById("rule-obs-giay-so").value = String(giay).replace(".", ",");
  }
  document.getElementById("rule-obs-giay-nhan").textContent =
    giay === 0 ? "10 giây (mặc định)" : `${String(giay).replace(".", ",")} giây`;
  return giay;
}

if (document.getElementById("rule-obs-giay")) {
  document.getElementById("rule-obs-giay").addEventListener("input", (e) => datGiayObs(e.target.value));
  // Gõ tay thì giữ nguyên ô số cho tới khi rời ô, lúc đó mới chuẩn hoá lại.
  document
    .getElementById("rule-obs-giay-so")
    .addEventListener("input", (e) => datGiayObs(e.target.value, true));
  document
    .getElementById("rule-obs-giay-so")
    .addEventListener("blur", (e) => datGiayObs(e.target.value));
}

// Đổi hành động thì đổi luôn những ô được hỏi. Không chỉ ẩn đi cho gọn: một ô
// "âm lượng video" đứng chình ình trong một luật không có video nào là lời mời
// hiểu sai.
function capNhatHanhDongUI() {
  const viec = document.getElementById("rule-hanh-dong").value;
  for (const el of document.querySelectorAll(".viec-video, .viec-obs, .viec-am, .viec-fx")) {
    const hien =
      (viec === "video" && el.classList.contains("viec-video")) ||
      (viec === "obs_canh" && el.classList.contains("viec-obs")) ||
      (viec === "am_thanh" && el.classList.contains("viec-am")) ||
      (viec === "fx_bo" && el.classList.contains("viec-fx"));
    el.classList.toggle("hidden", !hien);
  }
  if (viec === "fx_bo") napDanhSachFx();
  for (const el of document.querySelectorAll(".nhan-am-luong")) {
    el.textContent = viec === "am_thanh" ? "Âm lượng âm thanh này" : "Âm lượng video này";
  }
  if (viec === "am_thanh") veDanhSachAm();
  // Ô combo còn phụ thuộc loại sự kiện nữa, nên trả lại quyền quyết định cho nó.
  updateValueFieldUI();
}

if (document.getElementById("rule-hanh-dong")) {
  document.getElementById("rule-hanh-dong").addEventListener("change", capNhatHanhDongUI);
}

// ---------------------------------------------------------------------------
// "Chạy bộ FX (GumballZ Studio)" (10-11-2026)
// ---------------------------------------------------------------------------
//
// GumballZ Studio (app riêng) tạo trong OBS một cảnh mồi "FX · <tên bộ>"; chuyển vào cảnh đó là bộ hiệu ứng
// chạy một lượt (server/obs.js: chuyenCanhFx). Vậy "Chạy bộ FX" KHÔNG phải một hành động mới: form có lựa
// chọn riêng cho dễ hiểu ("fx_bo"), nhưng luật lưu xuống vẫn là hanh_dong = "obs_canh", obs_canh = "FX · <tên>".
// Bản app cũ, tệp sao lưu, máy chủ đều chỉ thấy một luật chuyển cảnh bình thường.
// Mọi chỗ cần hành động THẬT của form phải hỏi viecLuat()/canhLuat()/giayLuat(), không đọc thẳng ô chọn.
const TIEN_TO_FX_LUAT = "FX · "; // khớp TIEN_TO_FX ở server/obs.js
const laCanhFx = (ten) => String(ten || "").normalize("NFC").startsWith(TIEN_TO_FX_LUAT);
const GIAY_FX_MAC_DINH = 5; // chỉ là lưới an toàn về cảnh cũ khi GumballZ Studio không chạy (Studio tự về cảnh chính)
let fxLuat = { dangChay: null, bo: [], giay: GIAY_FX_MAC_DINH, khacMay: false };
function viecLuat() {
  const v = document.getElementById("rule-hanh-dong")?.value || "video";
  return v === "fx_bo" ? "obs_canh" : v;
}
function canhLuat() {
  const laFx = document.getElementById("rule-hanh-dong").value === "fx_bo";
  return document.getElementById(laFx ? "rule-fx-bo" : "rule-obs-canh").value || "";
}
function giayLuat() {
  if (document.getElementById("rule-hanh-dong").value === "fx_bo") return fxLuat.giay;
  return docGiay(document.getElementById("rule-obs-giay-so").value);
}
// Như ô chọn cảnh: luôn GIỮ LẠI bộ đã lưu của luật đang sửa, kể cả khi GumballZ Studio đang tắt.
function veDanhSachFx(giuLai) {
  const o = document.getElementById("rule-fx-bo");
  if (!o) return;
  const dangChon = giuLai !== undefined ? giuLai : o.value;
  const ds = fxLuat.bo.map((b) => ({ canh: b.canh, ten: b.ten, id: b.id }));
  if (dangChon && !ds.some((b) => b.canh.normalize("NFC") === dangChon.normalize("NFC"))) {
    ds.unshift({ canh: dangChon, ten: dangChon.slice(TIEN_TO_FX_LUAT.length) + (fxLuat.dangChay ? " (không còn trong GumballZ Studio)" : ""), id: "" });
  }
  o.textContent = "";
  if (!ds.length) o.append(new Option(fxLuat.khacMay ? "(chỉ đọc được trên máy đang chạy GumballZ Live)" : fxLuat.dangChay ? "(GumballZ Studio chưa có bộ nào)" : "(mở GumballZ Studio để đọc danh sách bộ)", ""));
  for (const b of ds) {
    const op = new Option(b.ten, b.canh);
    op.dataset.boId = b.id;
    o.append(op);
  }
  if (dangChon) {
    const khop = [...o.options].find((op) => op.value.normalize("NFC") === dangChon.normalize("NFC"));
    if (khop) o.value = khop.value;
  }
  const p = document.getElementById("rule-fx-tinh-trang");
  if (!p) return;
  if (fxLuat.khacMay) {
    // /api/studio-fx/* chỉ nhận từ chính máy chạy app (403 khacMay) — đừng bảo người dùng đi mở lại Studio.
    p.textContent = "Luật “Chạy bộ FX” chỉ cài được trên chính máy đang chạy GumballZ Live. Bạn đang mở trang quản trị từ máy khác — sang máy live để chọn bộ.";
    p.style.color = "var(--warn)";
  } else if (fxLuat.dangChay === null) {
    p.textContent = "Đang hỏi GumballZ Studio…";
    p.style.color = "var(--ink-muted)";
  } else if (!fxLuat.dangChay) {
    p.textContent = "GumballZ Studio chưa mở trên máy này — mở nó lên rồi bấm nút đọc lại.";
    p.style.color = "var(--warn)";
  } else if (!obsTrangThai.bat || !obsTrangThai.noi) {
    p.textContent = "Đọc được " + fxLuat.bo.length + " bộ. Nhưng GumballZ Live chưa nối OBS — bật ở khối “Kết nối OBS” phía trên thì luật mới chạy.";
    p.style.color = "var(--warn)";
  } else {
    p.textContent = "Đọc được " + fxLuat.bo.length + " bộ từ GumballZ Studio.";
    p.style.color = "var(--ink-muted)";
  }
}
let fxDangNap = null;
let fxThuLai = 0;
function napDanhSachFx() {
  if (fxDangNap) return fxDangNap;
  veDanhSachFx();
  fxDangNap = fetch("/api/studio-fx/bo", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : r.status === 403 ? { khacMay: true } : null))
    .catch(() => null)
    .then((d) => {
      fxLuat.khacMay = d?.khacMay === true;
      fxLuat.dangChay = d?.dangChay === true;
      fxLuat.bo = Array.isArray(d?.bo) ? d.bo.filter((b) => b && b.canh && b.ten) : [];
      veDanhSachFx();
      // 27-11-2026: máy đang live bận → lần hỏi đầu có thể hụt dù Studio đang mở. Tự hỏi lại 3 lần, cách 3 giây.
      if (!fxLuat.dangChay && !fxLuat.khacMay && (fxThuLai = (fxThuLai || 0) + 1) <= 3) setTimeout(() => napDanhSachFx(), 3000);
      else if (fxLuat.dangChay) fxThuLai = 0;
    })
    .finally(() => { fxDangNap = null; });
  return fxDangNap;
}
// Lưu luật xong: nhờ GumballZ Studio tạo cảnh mồi trong OBS nếu chưa có. Không được thì chỉ nhắc — luật vẫn đã lưu.
async function caiCanhFxSauKhiLuu(boId, ten) {
  if (!boId) return;
  const res = await fetch(`/api/studio-fx/bo/${encodeURIComponent(boId)}/cai-canh`, { method: "POST" }).catch(() => null);
  if (res?.ok) return;
  const d = await res?.json().catch(() => ({}));
  if (res?.status === 403 || d?.khacMay) {
    return thongBao(`Đã lưu luật. Cảnh “${TIEN_TO_FX_LUAT}${ten}” chỉ tạo được từ chính máy đang chạy GumballZ Live — sang máy đó mở bộ này trong GumballZ Studio, bấm “Cài vào OBS”.`);
  }
  if (d?.studioKhongCo) {
    // Bộ vừa bị xoá bên Studio: danh sách trong form đã cũ.
    napDanhSachFx();
    return thongBao(`Đã lưu luật, nhưng bộ “${ten}” không còn trong GumballZ Studio. Vào trang GumballZ Studio đưa bộ này sang lại, hoặc chọn bộ khác cho luật.`);
  }
  thongBao(
    d?.studioTat
      ? `Đã lưu luật. GumballZ Studio đang tắt — mở nó lên trước khi live thì bộ “${ten}” mới chạy.`
      : `Đã lưu luật. Chưa tạo được cảnh “${TIEN_TO_FX_LUAT}${ten}” trong OBS (${d?.error || "GumballZ Studio chưa nối OBS"}) — mở bộ này trong GumballZ Studio, bấm “Cài vào OBS”.`
  );
}
if (document.getElementById("btn-fx-doc-bo")) {
  document.getElementById("btn-fx-doc-bo").addEventListener("click", async (e) => {
    e.currentTarget.disabled = true;
    await napDanhSachFx();
    e.currentTarget.disabled = false;
  });
}

// ---------- Hành động "phát âm thanh" (28-10-2026) ----------
// Danh sách file lấy từ thư viện của Bàn âm thanh (/api/sounds → files).
let amThanhCache = [];
const tenAm = (f) => f?.display_name || f?.original_name || f?.filename || "";
async function napDanhSachAm() {
  const d = await fetch("/api/sounds").then((r) => r.json()).catch(() => null);
  if (d?.files) amThanhCache = d.files;
  return amThanhCache;
}
function veDanhSachAm(chon) {
  const sel = document.getElementById("rule-sound-id");
  if (!sel) return;
  const giu = chon !== undefined ? String(chon ?? "") : sel.value;
  sel.innerHTML = amThanhCache.length
    ? amThanhCache.map((f) => `<option value="${f.id}">${escLuat(tenAm(f))}</option>`).join("")
    : '<option value="">(Thư viện âm thanh trống — bấm Tải lên)</option>';
  if (giu && amThanhCache.some((f) => String(f.id) === giu)) sel.value = giu;
  doDaiAm();
}
// "12,5" hay "12.5" đều là 12,5 giây. Rỗng / sai → null.
function docGiayAm(v) {
  const s = String(v ?? "").trim().replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
const giayRaChu = (ms) => (ms == null ? "" : String(Math.round(ms / 10) / 100));
// Ô fade (ms): 0–5000, trống / sai thì 100 — mặc định giống Bàn âm thanh.
function docFadeAm(id) {
  const n = Math.round(Number(document.getElementById(id)?.value));
  return document.getElementById(id)?.value === "" || !Number.isFinite(n) ? 100 : Math.min(5000, Math.max(0, n));
}
// Đọc độ dài file đang chọn để người dùng biết gõ tới giây bao nhiêu.
let amNghe = null;
function doDaiAm() {
  const nhan = document.getElementById("rule-am-dai");
  const f = amThanhCache.find((x) => String(x.id) === document.getElementById("rule-sound-id")?.value);
  if (!nhan) return;
  nhan.textContent = "";
  // Bộ cắt có sóng (cat-am-luat.js) đi theo file đang chọn.
  window.CatAmLuat?.chon(f ? `/uploads/${f.filename}` : "");
  if (!f) return;
  const a = new Audio(`/uploads/${f.filename}`);
  a.preload = "metadata";
  a.addEventListener("loadedmetadata", () => {
    if (Number.isFinite(a.duration)) nhan.textContent = `— file dài ${Math.round(a.duration * 10) / 10} giây`;
  });
}
function dungNgheAm() {
  if (!amNghe) return;
  clearTimeout(amNghe.hen);
  clearInterval(amNghe.fade);
  amNghe.a.pause();
  amNghe = null;
  window.CatAmLuat?.theoNghe(null);
  const nut = document.getElementById("btn-rule-nghe-am");
  if (nut) nut.textContent = "Nghe thử";
}
if (document.getElementById("rule-sound-id")) {
  document.getElementById("rule-sound-id").addEventListener("change", () => {
    dungNgheAm();
    doDaiAm();
  });
  document.getElementById("btn-rule-nghe-am").addEventListener("click", (e) => {
    if (amNghe) return dungNgheAm();
    const f = amThanhCache.find((x) => String(x.id) === document.getElementById("rule-sound-id").value);
    if (!f) return thongBao("Chưa chọn file âm thanh");
    const tu = docGiayAm(document.getElementById("rule-am-tu").value) ?? 0;
    const den = docGiayAm(document.getElementById("rule-am-den").value);
    if (den != null && den <= tu) return thongBao("Giây kết thúc phải sau giây bắt đầu");
    const a = new Audio(`/uploads/${f.filename}`);
    const vol = Math.min(1, Math.max(0, Number(document.getElementById("rule-volume").value) / 100));
    // Nghe thử có fade y như lúc phát thật (nhịp 25ms trên volume, giống overlay).
    const fadeVao = docFadeAm("rule-am-fade-vao");
    const fadeRa = docFadeAm("rule-am-fade-ra");
    a.volume = fadeVao ? 0 : vol;
    a.currentTime = tu;
    a.addEventListener("ended", dungNgheAm);
    a.play().catch(() => thongBao("Không phát được file này"));
    const batDau = performance.now();
    amNghe = { a, hen: null, fade: null };
    amNghe.fade = setInterval(() => {
      const da = performance.now() - batDau;
      const conLai = den != null ? (den - tu) * 1000 - da : Infinity;
      let k = 1;
      if (fadeVao && da < fadeVao) k = Math.min(k, da / fadeVao);
      if (fadeRa && conLai < fadeRa) k = Math.min(k, Math.max(0, conLai / fadeRa));
      a.volume = vol * k;
    }, 25);
    if (den != null) amNghe.hen = setTimeout(dungNgheAm, (den - tu) * 1000);
    window.CatAmLuat?.theoNghe(a);
    e.currentTarget.textContent = "Dừng";
  });
  document.getElementById("btn-rule-tai-am").addEventListener("click", () =>
    document.getElementById("rule-tai-am-file").click()
  );
  document.getElementById("rule-tai-am-file").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const fd = new FormData();
    fd.append("sound", file);
    const res = await fetch("/api/sounds/tep", { method: "POST", body: fd }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok) return thongBao(d.error || "Tải file âm thanh thất bại");
    await napDanhSachAm();
    veDanhSachAm(d.id);
  });
}

function updateValueFieldUI() {
  const type = document.getElementById("rule-event-type").value;
  const conf = VALUE_FIELD[type];
  const wrap = document.getElementById("rule-value-wrap");
  const label = document.getElementById("rule-value-label");
  const input = document.getElementById("rule-event-value");
  const isRange = Boolean(conf.range);
  wrap.classList.toggle("hidden", !conf.show);
  document.getElementById("rule-value-single").classList.toggle("hidden", isRange);
  document.getElementById("rule-value-single").classList.toggle("flex", !isRange);
  document.getElementById("rule-value-range").classList.toggle("hidden", !isRange);
  document.getElementById("rule-value-range").classList.toggle("flex", isRange);
  document.getElementById("rule-range-hint").classList.toggle("hidden", !isRange);
  document.getElementById("btn-pick-gift").classList.toggle("hidden", type !== "gift");
  // Combo chỉ có ở sự kiện quà. Follow hay share không có "số lượng" nào để lặp
  // theo, nên ô này biến mất thay vì đứng đó làm người dùng phân vân.
  // Lặp theo combo có ở cả ba hành động (08-11-2026): video chạy N lần, âm
  // thanh phát nối tiếp N lượt, OBS giữ cảnh lâu gấp N lần.
  const viecLapTho = document.getElementById("rule-hanh-dong")?.value || "video";
  const viecLap = viecLapTho === "fx_bo" ? "obs_canh" : viecLapTho;
  document
    .getElementById("rule-repeat-wrap")
    .classList.toggle("hidden", type !== "gift" && type !== "gift_range");
  const goiYLap = document.getElementById("rule-repeat-goi-y");
  if (goiYLap) {
    goiYLap.textContent =
      viecLap === "am_thanh"
        ? "Lặp: tặng 5 cái thì đoạn âm thanh phát nối tiếp 5 lượt. Tối đa 100 lượt."
        : viecLapTho === "fx_bo"
          ? "Lặp: tặng 5 cái thì bộ hiệu ứng chạy 5 lượt nối nhau. Tối đa 100 lượt."
        : viecLap === "obs_canh"
          ? "Lặp: tặng 5 cái thì giữ cảnh gấp 5 lần số giây, combo lên thêm thì cộng nối. Tối đa 100 lần."
          : "Tối đa 100 lần cho một lượt tặng.";
  }
  if (conf.show) {
    label.textContent = conf.label;
    if (!isRange) input.type = conf.type;
  }
}

document.getElementById("rule-event-type").addEventListener("change", updateValueFieldUI);

// Bộ lọc Người chơi (10-11-2026). Giá trị lưu: '' | 'tim-doi' | 'super-fan' |
// 'user:a,b' (bỏ @, chữ thường) — server chuẩn hoá lại lần nữa (nguoi-choi.js).
function tachIdNguoiChoi(chu) {
  return [...new Set(String(chu || "").split(/[\s,;]+/).map((s) => s.trim().replace(/^@+/, "").toLowerCase()).filter(Boolean))];
}
function datNguoiChoi(giaTri) {
  const s = String(giaTri || "");
  const loai = s.startsWith("user:") ? "user" : s === "tim-doi" || s === "super-fan" ? s : "";
  document.getElementById("rule-nguoi-choi").value = loai;
  document.getElementById("rule-nguoi-choi-id").value =
    loai === "user" ? s.slice(5).split(",").filter(Boolean).map((id) => "@" + id).join(", ") : "";
  capNhatNguoiChoiUI();
}
function docNguoiChoi() {
  const loai = document.getElementById("rule-nguoi-choi").value;
  if (loai !== "user") return loai;
  const ds = tachIdNguoiChoi(document.getElementById("rule-nguoi-choi-id").value);
  return ds.length ? `user:${ds.join(",")}` : "user:";
}
function capNhatNguoiChoiUI() {
  const loai = document.getElementById("rule-nguoi-choi").value;
  const type = document.getElementById("rule-event-type").value;
  document.getElementById("rule-nguoi-choi-id").classList.toggle("hidden", loai !== "user");
  const goiY = document.getElementById("rule-nguoi-choi-goi-y");
  goiY.textContent =
    type === "like" && loai
      ? "Luật thả tim tính theo tổng tim của CẢ PHÒNG nên không lọc theo người chơi."
      : loai === "user"
        ? "Chỉ các @ID này kích hoạt được luật (không phân biệt hoa thường). Nút Test luôn chạy."
        : loai === "tim-doi"
          ? "Chỉ người có huy hiệu tim đội (cấp 1 trở lên). Nút Test luôn chạy."
          : loai === "super-fan"
            ? "Chỉ Super Fan của kênh. Nút Test luôn chạy."
            : "Ai cũng kích hoạt được luật này.";
}
document.getElementById("rule-nguoi-choi").addEventListener("change", capNhatNguoiChoiUI);
document.getElementById("rule-event-type").addEventListener("change", capNhatNguoiChoiUI);
// Nhãn nhỏ ở bảng luật khi luật lọc người chơi.
function nhanNguoiChoi(r) {
  const s = String(r.nguoi_choi || "");
  if (!s) return "";
  const kieu = 'class="badge badge-neutral" style="height:20px; font-size:10px; margin-left:4px"';
  if (s === "tim-doi") return ` <span ${kieu} title="Chỉ người có tim đội kích hoạt">tim đội</span>`;
  if (s === "super-fan") return ` <span ${kieu} title="Chỉ Super Fan kích hoạt">Super Fan</span>`;
  if (s.startsWith("user:")) {
    const ds = s.slice(5).split(",").filter(Boolean);
    const tom = ds.length === 1 ? "@" + ds[0] : `${ds.length} user`;
    return ` <span ${kieu} title="${KhoQua.esc(ds.map((id) => "@" + id).join(", "))}">${KhoQua.esc(tom)}</span>`;
  }
  return "";
}

// Âm lượng riêng của từng video. Biểu tượng loa đổi theo mức để nhìn lướt qua
// bảng luật là biết ngay cái nào đã bị tắt tiếng — con số 0 dễ đọc nhầm hơn.
// Icon SVG của bộ đỏ–đen (xem /shared/icon.js): loa có sóng, hoặc loa gạch
// chéo khi tắt tiếng.
function volumeIcon(value) {
  return gumballzIcon(Number(value) === 0 ? "mute" : "volume", "gumballz-icon--xs");
}

function setRuleVolume(value) {
  const n = Math.min(100, Math.max(0, Math.round(Number(value)) || 0));
  const range = document.getElementById("rule-volume");
  range.value = String(n);
  gumballzVol(range);
  document.getElementById("rule-volume-label").textContent = String(n);
  document.getElementById("rule-volume-icon").innerHTML = volumeIcon(n);
}

document.getElementById("rule-volume").addEventListener("input", (e) => {
  setRuleVolume(e.target.value);
});

// Hiện một khối đang bị ẩn, và ĐẢM BẢO nó nhìn thấy được.
//
// Class `.pop` trong theme.css chạy hoạt ảnh fade-scale bắt đầu từ opacity:0.
// Chromium không nhích hoạt ảnh trong trang đang ẩn, nên nếu cửa sổ này bị che
// hoặc thu nhỏ đúng lúc khối được hiện ra, hoạt ảnh đứng ở khung hình đầu và
// khối nằm đó với opacity 0: có trong bố cục, cuộn tới được, con trỏ vào được ô
// đầu tiên — mà trên màn hình thì không thấy gì. Người dùng bấm Sửa, thấy màn
// hình không đổi, và không gõ được vào ô mình không nhìn thấy.
//
// finish() kéo hoạt ảnh tới khung cuối (opacity 1) ngay lập tức. Chỉ làm khi
// trang đang ẩn — lúc trang hiện thì hoạt ảnh chạy bình thường và vẫn đẹp.
function hienRa(el) {
  el.classList.remove("hidden");
  chotHoatAnh(el);
}

// Cùng một cái bẫy, nhưng cho khối vừa được TẠO RA chứ không phải vừa bỏ class
// "hidden": hộp thoại, menu chuột phải, từng ô trong thư viện video. Tất cả đều
// mang .pop / .fade-in, tất cả đều bắt đầu từ opacity 0.
//
// Đây chính là "bấm Đổi tên mà app đứng hình": hộp thoại đổi tên hiện ra sau
// một tấm nền đen mờ phủ kín trang, nhưng cái hộp thì trong suốt. Trang không
// treo — nó vẫn nhận phím Esc và vẫn bấm được — mà nhìn thì y như chết đứng.
//
// subtree: true vì phần lớn chỗ gọi đưa vào cả một khối, và hoạt ảnh nằm ở
// phần tử con (ô video nằm trong danh sách, hộp nằm trong tấm nền).
// Luật chung nằm ở shared/hoat-anh.js — cùng một danh sách tên hoạt ảnh, và
// quan trọng hơn: cùng một cách bỏ qua hoạt ảnh lặp vô hạn. Gọi finish() lên
// một vòng quay là ném lỗi giữa vòng lặp và bỏ dở mọi khối phía sau.
function chotHoatAnh(el) {
  window.chotHoatAnhVao?.(el);
}

// ---------- Khung xem trước trong form luật (10-11-2026, chủ) ----------
// iframe = chính trang overlay hiệu ứng của luật (?xemTruoc=1: tắt tiếng, server không đếm là nguồn OBS và chỉ
// nhận báo "hết clip" của nó khi OBS không mở — xem baoDuoc() ở server/index.js). Đóng form thì gỡ src để khỏi
// giữ bộ giải mã video.
const luatXem = {
  khung: document.getElementById("luat-xem-khung"),
  iframe: document.getElementById("luat-xem-iframe"),
  chu: document.getElementById("luat-xem-chu"),
};
function tiXemLuat(ti) {
  ti = ti === "doc" ? "doc" : "ngang";
  try { localStorage.setItem("gumballz-luat-xem-ti", ti); } catch {}
  luatXem.khung.classList.toggle("doc", ti === "doc");
  luatXem.khung.classList.toggle("ngang", ti === "ngang");
  for (const b of document.getElementById("luat-xem-ti").children) b.setAttribute("aria-checked", String(b.dataset.ti === ti));
}
// Khung xem trước đứng cạnh BẢNG luật (dùng chung với form sửa). xemLuat(viec, kenhId) chuyển khung sang overlay
// cần xem và trả Promise khi trang overlay đã nạp xong + vào phòng — bắn thử sau đó mới không lỡ clip.
let luatXemKenh = null;
function veChonKenhXem() {
  const sel = document.getElementById("luat-xem-kenh");
  if (!sel) return;
  const giu = sel.value || (luatXemKenh != null ? String(luatXemKenh) : "");
  sel.innerHTML = channelsCache.map((c) => `<option value="${c.id}">${KhoQua.esc(c.slug)}</option>`).join("");
  if (giu && channelsCache.some((c) => String(c.id) === giu)) sel.value = giu;
}
function xemLuat(viec = "video", kenhId = null) {
  if (!luatXem.iframe) return Promise.resolve();
  let chu = "";
  if (viec === "obs_canh") chu = "Luật này chuyển cảnh OBS — xem kết quả trong OBS.";
  else if (viec === "am_thanh") chu = "Luật này phát âm thanh ra loa máy — nghe ở loa.";
  luatXem.chu.hidden = !chu;
  luatXem.chu.textContent = chu;
  if (chu) return Promise.resolve();
  const kenh = channelsCache.find((c) => String(c.id) === String(kenhId ?? luatXemKenh ?? "")) || channelsCache[0];
  if (!kenh) return Promise.resolve();
  luatXemKenh = kenh.id;
  hoiDkSau();
  const sel = document.getElementById("luat-xem-kenh");
  if (sel && sel.value !== String(kenh.id)) sel.value = String(kenh.id);
  const src = `/gumballz/${encodeURIComponent(kenh.slug)}?xemTruoc=1`;
  if (luatXem.iframe.getAttribute("src") === src) return Promise.resolve();
  return new Promise((xong) => {
    const het = setTimeout(xong, 4000);
    luatXem.iframe.addEventListener("load", () => { clearTimeout(het); setTimeout(xong, 700); }, { once: true });
    luatXem.iframe.setAttribute("src", src);
  });
}
// ---- Nút điều khiển dưới khung xem trước (10-11-2026) ----
const luatDk = {
  tt: document.getElementById("luat-dk-tt"),
  chu: document.getElementById("luat-dk-chu"),
  cho: document.getElementById("luat-dk-cho"),
  dung: document.getElementById("luat-dk-dung"),
  bat: document.getElementById("luat-dk-bat"),
};
let luatDkHen = null;
function veDk(s) {
  if (!luatDk.tt || !s) return;
  luatDk.tt.classList.toggle("chay", !!s.dangChay && !s.paused);
  luatDk.tt.classList.toggle("dung", !!s.paused || s.effectsEnabled === false);
  luatDk.chu.textContent = s.effectsEnabled === false
    ? "Hiệu ứng tự động đang TẮT"
    : s.paused
      ? "Đang tạm dừng" + (s.dangChay ? ` · ${s.dangChay}` : "")
      : s.dangChay ? `Đang chạy: ${s.dangChay}` : "Đang rảnh";
  luatDk.cho.textContent = s.cho ? `chờ ${s.cho}` : "";
  luatDk.dung.textContent = s.paused ? "▶ Chạy tiếp" : "⏸ Tạm dừng";
  luatDk.dung.classList.toggle("dang", !!s.paused);
  luatDk.bat.checked = s.effectsEnabled !== false;
  document.getElementById("luat-dk-cong-chu").textContent = s.effectsEnabled === false ? "Đang tắt — quà không bắn hiệu ứng" : "Quà khớp luật là chạy";
}
async function hoiDk() {
  if (!luatDk.tt || luatXemKenh == null) return;
  const s = await fetch(`/api/controls/kenh/${luatXemKenh}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  veDk(s);
}
const hoiDkSau = () => { clearTimeout(luatDkHen); luatDkHen = setTimeout(hoiDk, 120); };
if (luatDk.tt) {
  const goiDk = async (url, body) => {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) }).catch(() => null);
    if (!res || !res.ok) thongBao(((await res?.json().catch(() => ({}))) || {}).error || "Không thực hiện được");
    hoiDkSau();
    return res;
  };
  document.getElementById("luat-dk-bo-qua").addEventListener("click", async () => {
    if (luatXemKenh == null) return;
    const res = await goiDk("/api/controls/bo-qua", { channelId: luatXemKenh });
    const d = res?.ok ? await res.json().catch(() => ({})) : {};
    if (res?.ok && !d.boQua) thongBao("Overlay này đang không chạy clip nào");
  });
  luatDk.dung.addEventListener("click", () => goiDk("/api/controls/pause", { paused: luatDk.dung.textContent.includes("Tạm dừng") }));
  document.getElementById("luat-dk-xoa").addEventListener("click", () => goiDk("/api/controls/stop-all"));
  document.getElementById("luat-dk-tieng").addEventListener("click", () => goiDk("/api/sounds/tat-het"));
  luatDk.bat.addEventListener("change", () => goiDk("/api/controls/effects", { enabled: luatDk.bat.checked }));
  for (const ev of ["playback-activity", "playback-stopped", "pause-state", "effects-state"]) socket.on(ev, hoiDkSau);
}

function capNhatXemLuat() {
  xemLuat(viecLuat(), document.getElementById("rule-channel-id").value || null);
}
function tatXemLuat() {
  document.getElementById("btn-luat-xem-thu").hidden = true;
}
if (luatXem.iframe) {
  let ti = "ngang";
  try { ti = localStorage.getItem("gumballz-luat-xem-ti") || "ngang"; } catch {}
  tiXemLuat(ti);
  document.getElementById("luat-xem-ti").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ti]");
    if (b) tiXemLuat(b.dataset.ti);
  });
  document.getElementById("rule-hanh-dong").addEventListener("change", capNhatXemLuat);
  document.getElementById("luat-xem-kenh").addEventListener("change", (e) => xemLuat("video", e.target.value));
  document.getElementById("rule-channel-id").addEventListener("change", capNhatXemLuat);
  document.getElementById("btn-luat-xem-thu").addEventListener("click", async () => {
    const viec = viecLuat(); // "fx_bo" của form = obs_canh
    if (viec === "am_thanh") return document.getElementById("btn-rule-nghe-am")?.click();
    const event_type = document.getElementById("rule-event-type").value;
    const conf = VALUE_FIELD[event_type];
    let event_value = null;
    if (conf.range) event_value = formatRangeValue(document.getElementById("rule-range-min").value, document.getElementById("rule-range-max").value);
    else if (conf.show) event_value = document.getElementById("rule-event-value").value || null;
    const body = {
      event_type,
      event_value: event_type === "like" ? Number(event_value) : event_value,
      channel_id: Number(document.getElementById("rule-channel-id").value) || null,
      volume: Number(document.getElementById("rule-volume").value),
    };
    if (viec === "obs_canh") {
      body.obs_canh = canhLuat() || null;
      body.obs_giay = giayLuat();
      if (!body.obs_canh) return thongBao(document.getElementById("rule-hanh-dong").value === "fx_bo" ? "Chưa chọn bộ FX" : "Chưa chọn cảnh OBS");
    } else {
      body.video_id = Number(document.getElementById("rule-video-id").value) || null;
      if (!body.video_id) return thongBao("Chưa chọn video để phát");
    }
    await xemLuat(viec, body.channel_id);
    const res = await fetch("/api/connection/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    if (!res || !res.ok) {
      const data = await res?.json().catch(() => ({}));
      thongBao(data?.error || "Không bắn thử được. Xem lại kết nối tới app.");
    }
  });
}

function openRuleForm(rule) {
  const form = document.getElementById("rule-form");
  hienRa(form);

  // Nói rõ đang sửa cái gì. Mười ba luật tên gần giống nhau thì một cái form
  // không tiêu đề là chỗ rất dễ sửa nhầm dòng mà không ai nhận ra.
  document.getElementById("rule-form-title").textContent = rule
    ? `Đang sửa: ${rule.name || "luật #" + rule.id}`
    : "Thêm luật mới";
  document.getElementById("rule-id").value = rule?.id || "";
  document.getElementById("rule-name").value = rule?.name || "";
  document.getElementById("rule-event-type").value = rule?.event_type || "gift";
  document.getElementById("rule-event-value").value =
    rule?.event_type === "gift_range" ? "" : rule?.event_value || "";
  const range = parseRangeValue(rule?.event_type === "gift_range" ? rule.event_value : "");
  document.getElementById("rule-range-min").value = range.min === "" ? "1" : range.min;
  document.getElementById("rule-range-max").value = range.max;
  setRuleVolume(rule?.volume ?? 100);
  document.getElementById("rule-repeat-combo").value = rule?.repeat_combo ? "1" : "0";
  datNguoiChoi(rule?.nguoi_choi || "");
  // Luật chuyển cảnh mà cảnh là cảnh mồi "FX · …" thì mở ra ở lựa chọn "Chạy bộ FX".
  const moFx = rule?.hanh_dong === "obs_canh" && laCanhFx(rule.obs_canh);
  document.getElementById("rule-hanh-dong").value = moFx
    ? "fx_bo"
    : rule?.hanh_dong === "obs_canh" || rule?.hanh_dong === "am_thanh" ? rule.hanh_dong : "video";
  fxLuat.giay = moFx && Number(rule.obs_giay) > 0 ? Number(rule.obs_giay) : GIAY_FX_MAC_DINH;
  veDanhSachFx(moFx ? rule.obs_canh : "");
  dungNgheAm();
  document.getElementById("rule-am-tu").value = giayRaChu(rule?.am_tu_ms ?? 0);
  document.getElementById("rule-am-den").value = giayRaChu(rule?.am_den_ms ?? null);
  document.getElementById("rule-am-fade-vao").value = String(rule?.am_fade_vao_ms ?? 100);
  document.getElementById("rule-am-fade-ra").value = String(rule?.am_fade_ra_ms ?? 100);
  veDanhSachAm(rule?.sound_id ?? "");
  napDanhSachAm().then(() => veDanhSachAm(rule?.sound_id ?? undefined));
  veDanhSachCanh(moFx ? "" : rule?.obs_canh || "");
  datGiayObs(moFx ? 10 : rule?.obs_giay ?? 10);
  capNhatHanhDongUI();
  renderVideoOptions();
  renderRuleChannelOptions(rule?.channel_id ?? undefined);
  if (rule?.video_id) document.getElementById("rule-video-id").value = rule.video_id;
  updateValueFieldUI();
  document.getElementById("btn-luat-xem-thu").hidden = false;
  capNhatXemLuat();

  // Cuộn form vào giữa màn hình rồi đặt con trỏ vào ô đầu.
  //
  // Không có bước này thì với danh sách dài, bấm Sửa ở dòng cuối là form mở
  // cách đó cả màn hình — người dùng thấy màn hình không đổi và kết luận nút
  // hỏng. Đây chính là lỗi "không bấm Sửa được" ngày 31-08-2026.
  // Tự tính scrollTop thay vì gọi scrollIntoView.
  //
  // Khung cuộn thật của trang KHÔNG phải window: thanh bên (shared/sidebar.js)
  // gói toàn bộ nội dung vào một <div class="app-content"> có overflow-y:auto,
  // còn body thì thành flex. Đo trên chính app: gọi scrollIntoView xong,
  // scrollTop của khung đó vẫn y nguyên, và form vẫn nằm trên mép màn hình
  // 258px — tức là vẫn không thấy gì.
  const noiCuon = form.closest(".app-content") || document.scrollingElement;
  const lech = form.getBoundingClientRect().top - noiCuon.getBoundingClientRect().top;
  noiCuon.scrollTop = noiCuon.scrollTop + lech - 16;

  document.getElementById("rule-name").focus({ preventScroll: true });
}

document.getElementById("btn-new-rule").addEventListener("click", async () => {
  // Luật phát âm thanh không cần video (28-10-2026): chỉ chặn khi cả hai thư viện đều trống.
  if (videosCache.length === 0 && (await napDanhSachAm()).length === 0) {
    return thongBao("Tải lên ít nhất 1 video hoặc 1 file âm thanh trước đã");
  }
  openRuleForm(null);
});

document.getElementById("btn-cancel-rule").addEventListener("click", () => {
  dungNgheAm();
  tatXemLuat();
  document.getElementById("rule-form").classList.add("hidden");
});

document.getElementById("btn-save-rule").addEventListener("click", async () => {
  const id = document.getElementById("rule-id").value;
  const event_type = document.getElementById("rule-event-type").value;
  const conf = VALUE_FIELD[event_type];
  let event_value = null;
  if (conf.range) {
    event_value = formatRangeValue(
      document.getElementById("rule-range-min").value,
      document.getElementById("rule-range-max").value
    );
  } else if (conf.show) {
    event_value = document.getElementById("rule-event-value").value || null;
  }
  const hanh_dong = viecLuat(); // "Chạy bộ FX" lưu thành obs_canh + cảnh "FX · <tên>"
  const luuFx = document.getElementById("rule-hanh-dong").value === "fx_bo";
  if (luuFx && !canhLuat()) return thongBao("Chưa chọn bộ FX. Mở GumballZ Studio rồi bấm nút đọc lại danh sách.");
  const fxChon = luuFx ? document.getElementById("rule-fx-bo").selectedOptions[0] : null;
  const payload = {
    // Để trống thì server tự đặt hieuung1, hieuung2… — xem tenLuatDuyNhat().
    name: document.getElementById("rule-name").value.trim(),
    event_type,
    event_value,
    hanh_dong,
    obs_canh: hanh_dong === "obs_canh" ? canhLuat() : null,
    obs_giay: hanh_dong === "obs_canh" ? giayLuat() : 0,
    sound_id: hanh_dong === "am_thanh" ? Number(document.getElementById("rule-sound-id").value) || null : null,
    am_tu_ms: hanh_dong === "am_thanh" ? Math.round((docGiayAm(document.getElementById("rule-am-tu").value) ?? 0) * 1000) : 0,
    am_den_ms: (() => {
      if (hanh_dong !== "am_thanh") return null;
      const den = docGiayAm(document.getElementById("rule-am-den").value);
      return den == null ? null : Math.round(den * 1000);
    })(),
    am_fade_vao_ms: docFadeAm("rule-am-fade-vao"),
    am_fade_ra_ms: docFadeAm("rule-am-fade-ra"),
    video_id: Number(document.getElementById("rule-video-id").value),
    channel_id: Number(document.getElementById("rule-channel-id").value) || null,
    repeat_combo: document.getElementById("rule-repeat-combo").value === "1" ? 1 : 0,
    nguoi_choi: docNguoiChoi(),
    volume: Number(document.getElementById("rule-volume").value),
    // Cooldown đã bỏ khỏi giao diện — hiệu ứng không còn chờ nhau nữa, hàng đợi
    // theo từng overlay đã lo việc phát lần lượt.
    cooldown_seconds: 0,
    // Sửa một luật đang tắt thì nó phải vẫn tắt sau khi lưu — trước đây mọi lần
    // lưu đều bật lại, nên cái công tắc coi như không tồn tại.
    enabled: id ? (rulesCache.find((r) => String(r.id) === String(id))?.enabled ?? 1) : 1,
  };
  const url = id ? `/api/triggers/${id}` : "/api/triggers";
  const method = id ? "PUT" : "POST";
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) return thongBao((await res.json()).error || "Lưu thất bại");
  dungNgheAm();
  tatXemLuat();
  document.getElementById("rule-form").classList.add("hidden");
  await loadRules();
  if (fxChon?.dataset.boId) caiCanhFxSauKhiLuu(fxChon.dataset.boId, fxChon.textContent);
});

// Một dòng trong bảng nói luật đó LÀM GÌ, chứ không chỉ nói nó phát video nào.
function moTaHanhDong(r) {
  if (r.hanh_dong === "am_thanh") {
    const ten = r.sound_display_name || r.sound_original_name || "(chưa chọn file)";
    const khoang = r.am_den_ms != null
      ? ` · ${giayRaChu(r.am_tu_ms)}s → ${giayRaChu(r.am_den_ms)}s`
      : r.am_tu_ms ? ` · từ ${giayRaChu(r.am_tu_ms)}s` : "";
    return `🔊 ${KhoQua.esc(ten)}${khoang}`;
  }
  if (r.hanh_dong !== "obs_canh") return KhoQua.esc(tenVideoLuat(r));
  if (laCanhFx(r.obs_canh)) return `🎨 Bộ FX → ${KhoQua.esc(String(r.obs_canh).normalize("NFC").slice(TIEN_TO_FX_LUAT.length))}`;
  const giay = Number(r.obs_giay) || 0;
  return `OBS → ${KhoQua.esc(r.obs_canh || "(chưa chọn cảnh)")} · ${KhoQua.esc(moTaGiay(giay))}`;
}

// Cột "Giá trị" của luật quà: hiện ICON món quà (tra kho quà theo tên), tên
// nằm trong tooltip. Kho chưa có món đó (hay chưa nạp xong) thì hiện chữ.
const escLuat = KhoQua.esc;
const oQuaLuat = (ten) => KhoQua.icon(giftsCache, { ten });

function renderRules(rules) {
  const tbody = document.getElementById("rule-list");
  tbody.innerHTML = "";
  if (rules.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-7 text-center" style="color: var(--ink-muted)">Chưa có luật nào.</td></tr>`;
    return;
  }
  for (const r of rules) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="max-w-[160px] truncate" style="font-weight:600; color: var(--ink-strong)" title="${escLuat(r.name || "")}">${
        escLuat(r.name || "—")
      }</td>
      <td><div class="luat-kh">${
        r.event_type === "gift"
          ? oQuaLuat(r.event_value)
          : ""
      }<span class="luat-kh-chu">${
        r.event_type === "gift_range"
          ? `<span>${describeRange(r.event_value)}</span>`
          : r.event_type === "gift"
            ? ""
            : r.event_value != null && r.event_value !== ""
              ? `<span>${escLuat(r.event_value)}</span>`
              : ""
      }<small>${EVENT_LABELS[r.event_type] || r.event_type}${nhanNguoiChoi(r)}</small></span></div></td>
      <td class="max-w-[230px] truncate" title="${moTaHanhDong(r)}">${moTaHanhDong(r)}</td>
      <td><div class="luat-phat">${
        r.hanh_dong === "obs_canh"
          ? '<span class="badge badge-neutral" style="height:22px; font-size:11px">OBS</span>'
          : r.hanh_dong === "am_thanh"
            ? '<span class="badge badge-neutral" style="height:22px; font-size:11px">loa máy</span>'
          : `<span class="badge badge-neutral" style="height:22px; font-size:11px; font-family: ui-monospace, monospace">${
              r.channel_slug || channelsCache[0]?.slug || "hieuung1"
            }</span>`
      }<small>${
        r.hanh_dong === "obs_canh" ? "" : `${volumeIcon(r.volume ?? 100)} ${r.volume ?? 100}%`
      }${r.repeat_combo ? ` · <span title="Lặp lại hiệu ứng theo số lượng combo">⟳ combo</span>` : ""}</small></div></td>
      <td><button type="button" data-id="${r.id}" class="btn-toggle-rule badge ${
        r.enabled ? "badge-ok" : "badge-neutral"
      }" style="height:22px; font-size:11px; cursor:pointer; border:none" title="${
        r.enabled ? "Đang chạy — bấm để tắt luật này" : "Đang tắt — bấm để bật lại"
      }">${r.enabled ? "Bật" : "Tắt"}</button></td>
      <td class="text-right whitespace-nowrap">
        <!-- Chỉ icon, không chữ (28-09-2026): cột thao tác lặp lại trên mọi dòng,
             chữ ở đó chỉ ăn bề ngang của các cột có nội dung. Tên nút vẫn ở
             title / aria-label. -->
        <button type="button" data-id="${r.id}" class="btn-test-rule btn btn-quiet btn-sm btn-icon" title="Test — bắn thử luật này lên overlay" aria-label="Test">${gumballzIcon("play")}</button>
        <button type="button" data-id="${r.id}" class="btn-edit-rule btn btn-quiet btn-sm btn-icon" title="Sửa luật" aria-label="Sửa">${gumballzIcon("edit")}</button>
        <button type="button" data-id="${r.id}" class="btn-delete-rule btn btn-quiet btn-sm btn-icon" title="Xoá luật" aria-label="Xoá">${gumballzIcon("delete")}</button>
      </td>`;
    tbody.appendChild(tr);
  }

  // Công tắc từng luật. Gửi riêng `enabled` qua PATCH chứ không lưu lại cả luật:
  // gạt công tắc không được phép đụng vào những gì người dùng đang sửa dở.
  tbody.querySelectorAll(".btn-toggle-rule").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const rule = rules.find((r) => String(r.id) === btn.dataset.id);
      const next = !rule.enabled;
      btn.disabled = true;
      const res = await fetch(`/api/triggers/${btn.dataset.id}/enabled`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      }).catch(() => null);
      if (!res || !res.ok) thongBao("Không đổi được trạng thái luật");
      await loadRules();
    });
  });

  tbody.querySelectorAll(".btn-test-rule").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const rule = rules.find((r) => r.id == btn.dataset.id);
      // Khung xem trước cạnh bảng chuyển sang overlay của luật này trước (10-11-2026).
      await xemLuat(rule.hanh_dong || "video", rule.channel_id ?? null);

      // Gửi kèm VIDEO và OVERLAY của chính luật này, thay vì chỉ giả lập sự kiện
      // rồi để bộ luật tự khớp.
      //
      // Vì sao đổi: luật theo mốc tim chỉ bắn MỘT LẦN cho mỗi mốc trong một
      // phiên (xem likeFiredThresholds bên trigger-engine). Bấm Test lần thứ hai
      // là im lặng không có gì xảy ra — và với luật đang trong thời gian nghỉ
      // thì cũng vậy. Người bấm Test đang hỏi "cho tôi xem cái này chạy ra sao",
      // nên câu trả lời phải luôn là chạy nó.
      const res = await fetch("/api/connection/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event_type: rule.event_type,
          event_value: rule.event_type === "like" ? Number(rule.event_value) : rule.event_value,
          video_id: rule.video_id,
          channel_id: rule.channel_id,
          volume: rule.volume,
          obs_canh: rule.hanh_dong === "obs_canh" ? rule.obs_canh : null,
          obs_giay: rule.obs_giay ?? 0,
          rule_id: rule.hanh_dong === "am_thanh" ? rule.id : null,
        }),
      }).catch(() => null);

      // Nút im lặng nuốt lỗi là thứ đã khiến "Test không hoạt động" mất một buổi
      // để tìm ra. Có hỏng thì phải nói.
      if (!res || !res.ok) {
        const data = await res?.json().catch(() => ({}));
        thongBao(data?.error || "Không bắn thử được. Xem lại kết nối tới app.");
      }
    });
  });
  tbody.querySelectorAll(".btn-edit-rule").forEach((btn) => {
    btn.addEventListener("click", () => {
      const rule = rules.find((r) => r.id == btn.dataset.id);
      openRuleForm(rule);
    });
  });
  tbody.querySelectorAll(".btn-delete-rule").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!(await hoiDialog("Xoá luật này?", "Xoá", true))) return;
      await fetch(`/api/triggers/${btn.dataset.id}`, { method: "DELETE" });
      await loadRules();
    });
  });
}

let rulesCache = [];

async function loadRules() {
  showSkeleton("rule-list", 3, "skel-row");
  rulesCache = await fetch("/api/triggers").then((r) => r.json());
  renderRules(rulesCache);
}


// ---------- Sao lưu thiết lập ----------
// Xuất ra file JSON và nhập lại, để dựng cấu hình trên máy mới mà không phải
// bấm lại từng luật. File video KHÔNG nằm trong JSON — chúng nặng 50-60MB và
// bắt buộc phải là file trên ổ cứng máy đang live.

// Hộp thoại chọn phần muốn xuất.
//
// Mấy ô tick này trước đây nằm thẳng trên trang, chiếm một mảng lớn cho một
// việc mỗi tháng làm một lần. Đưa vào hộp thoại: ngoài trang chỉ còn một nút,
// và lúc bấm thì mọi lựa chọn nằm gọn trước mắt cùng với nút xác nhận.
const EXPORT_PARTS = [
  { value: "triggers", label: "Luật hiệu ứng tự động", count: (n) => `${n} luật` },
  { value: "deck", label: "Ô Stream Deck", count: (n) => `${n} ô` },
  { value: "likeboard", label: "Tính năng nâng cao (bảng thả tim, bảng quà, Hủ quà, Vòng quay)" },
  { value: "settings", label: "Công tắc chung của app" },
];

async function exportCounts() {
  const [rules, slots] = await Promise.all([
    fetch("/api/triggers").then((r) => r.json()).catch(() => []),
    fetch("/api/deck").then((r) => r.json()).catch(() => []),
  ]);
  return { triggers: rules.length, deck: slots.length };
}

function openExportDialog(counts) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "fixed inset-0 z-[100] flex items-center justify-center p-4";
    overlay.style.background = "rgba(0, 0, 0, 0.55)";

    const box = document.createElement("div");
    box.className = "card card-pad w-96 max-w-full fade-in";
    box.innerHTML = `
      <h3 class="card-title mb-1">Xuất file JSON</h3>
      <p class="card-hint mb-3.5">
        Phần không tick sẽ không nằm trong file, và khi nhập lại ở máy khác thì
        phần đó được giữ nguyên chứ không bị xoá.
      </p>
      <div class="flex flex-col gap-2">
        ${EXPORT_PARTS.map(
          (part) => `
          <label class="check">
            <input type="checkbox" class="export-part" value="${part.value}" checked />
            <span>${part.label}${
              part.count
                ? ` <span class="badge badge-neutral" style="height:19px; font-size:10px">${part.count(
                    counts[part.value] ?? 0
                  )}</span>`
                : ""
            }</span>
          </label>`
        ).join("")}
      </div>
      <p class="card-hint mt-3">Danh sách overlay luôn đi kèm, vì luật và ô Deck đều trỏ tới chúng.</p>
      <div class="mt-4 flex items-center justify-end gap-2">
        <span class="dlg-warn mr-auto text-[11px]" style="color: var(--danger)"></span>
        <button type="button" class="btn btn-quiet btn-sm dlg-cancel">Huỷ</button>
        <button type="button" class="btn btn-primary btn-sm dlg-ok">Xuất file</button>
      </div>`;
    overlay.appendChild(box);

    const boxes = [...box.querySelectorAll(".export-part")];
    const ok = box.querySelector(".dlg-ok");
    const warn = box.querySelector(".dlg-warn");

    const refresh = () => {
      const picked = boxes.filter((b) => b.checked);
      ok.disabled = picked.length === 0;
      warn.textContent = picked.length === 0 ? "Chọn ít nhất một phần." : "";
    };
    boxes.forEach((b) => b.addEventListener("change", refresh));
    refresh();

    const finish = (value) => {
      document.removeEventListener("keydown", onKey);
      overlay.remove();
      resolve(value);
    };
    function onKey(e) {
      if (e.key === "Escape") finish(null);
    }

    box.querySelector(".dlg-cancel").addEventListener("click", () => finish(null));
    ok.addEventListener("click", () => {
      const picked = boxes.filter((b) => b.checked).map((b) => b.value);
      if (picked.length) finish(picked);
    });
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) finish(null);
    });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(overlay);
    chotHoatAnh(overlay);
  });
}

document.getElementById("btn-export-settings").addEventListener("click", async () => {
  const btn = document.getElementById("btn-export-settings");
  const parts = await openExportDialog(await exportCounts());
  if (!parts) return;

  const chu = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Đang xuất...";
  try {
    const res = await fetch(`/api/settings/export?parts=${parts.join(",")}`);
    if (!res.ok) throw new Error("Không xuất được");
    const blob = await res.blob();

    // Tự dựng thẻ <a download> thay vì để trình duyệt điều hướng: điều hướng
    // sang một URL tải file trong Electron sẽ rời khỏi trang quản trị.
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const tag = parts.length === EXPORT_PARTS.length ? "tat-ca" : parts.join("-");
    a.download = `gumballz-${tag}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch (err) {
    thongBao(err.message || "Không xuất được");
  } finally {
    btn.disabled = false;
    btn.textContent = chu;
  }
});

// Hỏi trước khi ghi đè. Dùng chung cho cả nhập từ file lẫn khôi phục từ đám mây:
// hai đường vào khác nhau nhưng hậu quả y hệt — luật và ô Deck đang có bị thay
// sạch — nên người dùng phải đọc đúng một lời cảnh báo, không phải hai bản viết
// lệch nhau.
async function hoiTruocKhiNhap(xem, tieuDe) {
  // "giữ nguyên" khác hẳn "0": file không mang phần đó thì phần đang có trên máy
  // này không bị đụng tới. Phải nói rõ, vì hai trường hợp đó dẫn tới hai kết quả
  // trái ngược nhau.
  const moTa = (phan, ten) =>
    phan === null
      ? `  ${ten}: giữ nguyên (bản này không có phần đó)`
      : `  ${ten}: ${phan.dungDuoc}/${phan.tong} dùng được`;
  const dong = [
    tieuDe,
    "",
    `  Overlay       : ${xem.overlayChannels}`,
    moTa(xem.triggerRules, "Luật kích hoạt"),
    moTa(xem.deckSlots, "Ô Stream Deck "),
  ];
  if (xem.coLikeboard) dong.push("  Có kèm cấu hình bảng thả tim");
  if (xem.videoThieu.length) {
    // Từ 10-11-2026 danh sách này gồm cả file âm thanh của luật "Phát âm thanh".
    dong.push("", `THIẾU ${xem.videoThieu.length} file (video / âm thanh) trên máy này:`);
    for (const ten of xem.videoThieu.slice(0, 8)) dong.push("  - " + ten);
    if (xem.videoThieu.length > 8) dong.push(`  ...và ${xem.videoThieu.length - 8} file nữa`);
    dong.push("", "Chép / tải các file đó vào rồi làm lại thì chúng sẽ tự nối vào đúng chỗ.");
  }
  const thayThe = [
    xem.triggerRules ? "luật kích hoạt" : null,
    xem.deckSlots ? "ô Stream Deck" : null,
  ].filter(Boolean);
  if (thayThe.length) {
    dong.push("", `LƯU Ý: toàn bộ ${thayThe.join(" và ")} đang có sẽ bị thay thế.`);
  }
  return hoiDialog(dong.join("\n"), "Nhập vào", true);
}

function baoKetQuaNhap(kq) {
  const bao = [
    "Đã nhập xong.",
    "",
    `  Overlay tạo mới : ${kq.kenh}`,
    `  Luật kích hoạt  : ${kq.luat}`,
    `  Ô Stream Deck   : ${kq.o}`,
  ];
  if (kq.boQua) bao.push(`  Bỏ qua vì thiếu video: ${kq.boQua}`);
  thongBao(bao.join("\n"));
}

document.getElementById("btn-import-settings").addEventListener("click", () => {
  document.getElementById("import-input").click();
});

document.getElementById("import-input").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;

  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    thongBao("File không phải JSON hợp lệ.");
    return;
  }

  // Xem trước trước khi ghi đè. Nhập là thao tác XOÁ SẠCH luật và ô Deck đang
  // có, nên người dùng phải biết mình sắp đổi lấy cái gì.
  let xem;
  try {
    const res = await fetch("/api/settings/import/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    xem = await res.json();
    if (!res.ok) throw new Error(xem.error || "File không dùng được");
  } catch (err) {
    thongBao(err.message || "Không đọc được file");
    return;
  }

  if (!(await hoiTruocKhiNhap(xem, "Nhập thiết lập từ file này?"))) return;

  try {
    const res = await fetch("/api/settings/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const kq = await res.json();
    if (!res.ok) throw new Error(kq.error || "Nhập thất bại");

    baoKetQuaNhap(kq);

    await loadChannels();
    await loadVideos();
    await loadRules();
  } catch (err) {
    thongBao(err.message || "Nhập thất bại");
  }
});

// ---------- Bản quyền GumballZ Live ----------

const licenseBadge = document.getElementById("license-badge");
const licenseInfoBox = document.getElementById("license-info");
const licenseMachineId = document.getElementById("license-machine-id");
const licenseNote = document.getElementById("license-note");

async function apiCloud(path, options = {}) {
  const res = await fetch("/api/cloud" + path, {
    ...options,
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
  });
  const data = await res.json().catch(() => ({}));
  // Kèm cả mã trạng thái: có những lỗi tự hết (mất mạng) và những lỗi không
  // bao giờ tự hết (404). Gộp chúng làm một là chờ mãi một thứ sẽ không tới.
  if (!res.ok) throw Object.assign(new Error(data.error || "Lỗi đám mây."), data, { status: res.status });
  return data;
}

async function apiLicense(path, options = {}) {
  const res = await fetch("/api/license" + path, {
    ...options,
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Lỗi bản quyền."), data, { status: res.status });
  return data;
}

function veLicense(tt) {
  const lic = tt?.license;
  // Số trên cột trái phải đổi theo ngay, không đợi tải lại trang.
  window.veTaiKhoanMay?.(tt);
  if (lic?.dangChoPhep) {
    licenseBadge.className = "badge badge-ok shrink-0";
    licenseBadge.textContent = "Đã kích hoạt · Key vĩnh viễn";
    licenseInfoBox.style.display = "block";
    licenseMachineId.textContent = lic.machineId || tt.machineId || "—";
    const phan = [];
    if (lic.customer) phan.push(`Khách hàng: ${lic.customer}`);
    if (lic.plan) phan.push(`Gói: ${lic.plan}`);
    licenseNote.textContent = phan.join(" · ");
  } else {
    licenseBadge.className = "badge badge-warn shrink-0";
    licenseBadge.textContent = "Chưa kích hoạt";
    licenseInfoBox.style.display = "none";
  }
}

async function loadLicenseStatus() {
  try {
    veLicense(await apiLicense("/status"));
  } catch {
    // Không lấy được trạng thái thì coi như chưa kích hoạt. Mục này không bao
    // giờ được phép chặn phần còn lại của trang.
    veLicense({ license: { dangChoPhep: false } });
  }
}

document.getElementById("btn-license-copy-mid").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(licenseMachineId.textContent);
    thongBao("Đã sao chép Machine ID.", "ok");
  } catch {
    thongBao("Không sao chép được.");
  }
});

document.getElementById("btn-license-deactivate").addEventListener("click", async () => {
  // Huỷ kích hoạt khoá app NGAY. Nói rõ điều đó trước khi bấm, và nói mạnh hơn
  // hẳn khi đang có buổi live trên sóng — lúc đó một cú bấm nhầm là tắt overlay
  // giữa lúc khán giả đang xem.
  const dangLive = ["connected", "connecting", "reconnecting"].includes(trangThaiKetNoi);
  const dong = ["Huỷ kích hoạt key GumballZ Live trên máy này?", ""];
  if (dangLive) {
    dong.push(
      "  ĐANG KẾT NỐI VỚI MỘT BUỔI LIVE.",
      "  Huỷ kích hoạt bây giờ sẽ TẮT HIỆU ỨNG NGAY LẬP TỨC.",
      ""
    );
  }
  dong.push(
    "  • App khoá lại ngay, quay về màn mua key",
    "  • Overlay và Stream Deck ngừng hoạt động cho tới khi nhập key lại",
    "  • Luật, video và thiết lập trên máy giữ nguyên"
  );
  if (!(await hoiDialog(dong.join("\n"), "Huỷ kích hoạt", true))) return;

  await apiLicense("/deactivate", { method: "POST" });
  // Không vẽ lại gì cả — app vừa bị khoá, mọi thứ trên trang này đã hết hiệu
  // lực. Đi thẳng về màn kích hoạt, đúng như lần mở app đầu tiên.
  location.href = "/kich-hoat/";
});

// ---------- Hai kho video: trên máy và cửa hàng ----------
//
// Cùng một thẻ, hai tab. Với người dùng thì đây là một việc duy nhất — tìm clip
// để gán vào luật — và cửa hàng cũng đổ thẳng vào thư viện trên máy, nên tách
// ra hai mục cách nhau nửa trang chỉ khiến họ phải nhớ là có cái thứ hai.

function demTab(id, so) {
  const o = document.getElementById(id);
  if (!o) return;
  o.textContent = so;
  o.hidden = !so;
}

function doKho(kho) {
  for (const nut of document.querySelectorAll("#tab-kho .tab-nut")) {
    nut.classList.toggle("dang-chon", nut.dataset.kho === kho);
  }
  for (const o of document.querySelectorAll("[data-kho-noi-dung]")) {
    o.hidden = o.dataset.khoNoiDung !== kho;
  }
  // Thanh công cụ đổi bằng LỚP chứ không bằng thuộc tính hidden: chúng mang
  // class flex của Tailwind, mà [hidden] cùng độ ưu tiên và đứng trước nên thua.
  for (const o of document.querySelectorAll("[data-cong-cu]")) {
    const hien = o.dataset.congCu === kho;
    o.classList.toggle("flex", hien);
    o.classList.toggle("hidden", !hien);
  }
}

for (const nut of document.querySelectorAll("#tab-kho .tab-nut")) {
  nut.addEventListener("click", () => doKho(nut.dataset.kho));
}

const storeList = document.getElementById("store-list");
const storeCanhBao = document.getElementById("store-canh-bao");
const storeNguon = document.getElementById("store-nguon");
// Nút của từng hiệu ứng, để tiến trình tải bắn qua socket tìm đúng nút mà cập
// nhật — thay vì vẽ lại cả danh sách hai lần mỗi giây. CHỈ chứa nút Tải về:
// sau khi mua xong, chỗ này được bấm hộ để việc tải chạy tiếp luôn.
const nutTaiVe = new Map();

const doMB = (bytes) => (bytes / 1024 / 1024).toFixed(1) + "MB";
const doTien = (dong) => new Intl.NumberFormat("vi-VN").format(dong) + "₫";

function nhanKho(chu, className = "card-hint") {
  const p = document.createElement("p");
  p.className = className;
  p.textContent = chu;
  storeList.replaceChildren(p);
  demTab("so-cua-hang", 0);
}

async function loadStore() {
  nutTaiVe.clear();
  storeCanhBao.classList.add("hidden");
  // Cửa hàng hiệu ứng cần tài khoản đám mây — app không còn dùng tài khoản nữa
  // nên mục này chưa khả dụng, sẽ trở lại sau khi có hệ thống tài khoản mới.
  nhanKho("Cửa hàng hiệu ứng hiện chưa khả dụng — cần tài khoản GumballZ (sẽ trở lại sau).");
  return;
  const products = kq.products || [];

  // Website bán hàng chết thì kho vẫn phải mở với phần hàng miễn phí. Nói ra
  // bằng một dòng nhỏ, vì "hôm nay cửa hàng ít hàng hơn hôm qua" mà không có
  // lời giải thích nào thì trông y như app hỏng.
  const web = kq.web || {};
  if (web.noi === false && web.loi) {
    storeCanhBao.textContent = "Chưa xem được hàng bán trên web: " + web.loi;
    storeCanhBao.classList.remove("hidden");
  } else {
    storeCanhBao.classList.add("hidden");
  }
  if (storeNguon) {
    storeNguon.textContent = web.noi
      ? "Hiệu ứng do GumballZ phát hành và bán trên TODO-GumballZ-domain"
      : "Hiệu ứng do GumballZ phát hành";
  }

  if (!products.length) {
    nhanKho("Cửa hàng chưa có hiệu ứng nào.");
    return;
  }

  // Số trên tab là số hiệu ứng CHƯA có trên máy, không phải tổng số. Tổng thì
  // sau lần tải đầu tiên nó đứng yên mãi và không còn nói lên điều gì; con số
  // này thì đúng bằng số thứ người dùng còn bấm được.
  demTab("so-cua-hang", products.filter((p) => !p.daCo).length);

  const luoi = document.createElement("div");
  // grid-flow-row-dense: ô combo chiếm 2×2, không có "dense" thì mỗi lần nó
  // không vừa chỗ trống cuối hàng là bỏ lại một cái lỗ giữa lưới.
  luoi.className = "grid grid-flow-row-dense grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-9";
  for (const p of products) luoi.append(veTheHieuUng(p));
  storeList.replaceChildren(luoi);
  chotHoatAnh(luoi);
}

function veTheHieuUng(p) {
  // Ô ảnh ở đây là ô VUÔNG (.store-thumb), không phải khung 9:16 của ô video
  // trên máy — và đó là chủ ý, không phải quên đồng bộ.
  //
  // Ảnh sản phẩm website gửi sang là ảnh vuông 1:1 kèm `viTriCat` (người bán đã
  // chọn cắt lấy phần trên / giữa / dưới của khung dọc). Nhét ảnh vuông ấy vào
  // khung 9:16 rồi "contain" thì nó chỉ cao được hơn nửa ô: hai dải trống to
  // trên dưới, hoa văn chìm của nền ô lòi ra ở đó, và vì mỗi ảnh hụt một kiểu
  // theo viTriCat nên cả lưới trông so le như hỏng. Ô vuông + "cover" cho ra
  // đúng thứ khách đã thấy trên TODO-GumballZ-domain: cùng ảnh, cùng chỗ cắt.
  //
  // Muốn xem clip trọn khổ dọc thì bấm vào ô — cửa sổ xem trước vẫn để 9:16.
  //
  // Thêm ba thứ so với ô video trên máy: nhãn trạng thái ở góc trái, phần trăm
  // giảm ở góc phải, và một hàng giá dưới tên (giá bán + giá gốc gạch ngang,
  // đúng như cửa hàng trên web). Nút thao tác hiện khi rê chuột — đúng cách nút
  // Xoá của ô video bên kia ẩn hiện.
  const the = document.createElement("div");
  // Combo (gói nhiều clip) chiếm ô 2×2: ảnh của nó là cả một lưới clip, nhét
  // vào một ô nhỏ thì mỗi clip chỉ còn bằng cái móng tay.
  const laCombo = p.goi || p.loai === "combo";
  the.className = `video-card group relative overflow-hidden rounded-lg border fade-in${
    laCombo ? " col-span-2 row-span-2 the-combo" : ""
  }`;
  the.style.borderColor = laCombo ? "var(--line-accent)" : "var(--line)";

  const khung = document.createElement("div");
  khung.className = "store-thumb relative";

  const viTri = { tren: "top", giua: "center", duoi: "bottom" }[p.viTriCat] || "center";

  if (p.anh) {
    const anh = document.createElement("img");
    anh.src = p.anh;
    anh.alt = "";
    anh.loading = "lazy";
    anh.draggable = false;
    anh.className = "h-full w-full object-cover";
    anh.style.objectPosition = `center ${viTri}`;
    anh.onerror = () => anh.remove();
    khung.append(anh);
  }

  if (p.videoXemTruoc) {
    const video = document.createElement("video");
    video.src = p.videoXemTruoc;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "none";
    // Cắt y hệt tấm ảnh nó đang thay chỗ, kể cả vị trí cắt: rê chuột vào mà
    // khung hình nhảy sang một tỉ lệ khác thì mắt đọc thành "ô vừa đổi thứ
    // khác", chứ không thành "ảnh vừa động đậy".
    video.className = "absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity";
    video.style.objectPosition = `center ${viTri}`;
    khung.append(video);

    // Chỉ chạy khi người ta thật sự trỏ vào. Kho ba mươi hiệu ứng mà tải sẵn cả
    // ba mươi video là cướp băng thông của chính buổi live đang chạy — nên lần
    // trỏ vào đầu tiên bao giờ cũng có quãng chờ tải, và quãng đó cần vòng quay
    // hơn bất cứ chỗ nào khác trong app.
    const xemTruoc = gaVongChoVideo(khung, video);
    the.addEventListener("mouseenter", () => xemTruoc.vao());
    the.addEventListener("mouseleave", () => xemTruoc.ra());

    khung.style.cursor = "pointer";
    khung.title = "Bấm để xem video";
    khung.addEventListener("click", () => moXemTruoc(p));
  }

  // Nhãn góc, phần trăm giảm và nút thao tác đều nằm TRÊN lớp vòng quay chờ
  // (.tile-spinner, z-index 3). Không nâng lên thì trong lúc video đang tải,
  // lớp phủ mờ của vòng quay làm chúng xỉn đi — mà "Đã có" và nút Mua là hai
  // thứ người dùng nhìn nhiều nhất, không có lý do gì để chúng mờ theo.
  const TREN_VONG_CHO = "4";

  // Nhãn góc nói TRẠNG THÁI, không nói giá — giá đã có hàng riêng dưới tên,
  // nơi còn chỗ cho cả giá gốc gạch ngang và phần trăm giảm. Trước đây nhồi cả
  // hai vào một cái nhãn 10px thì hoặc mất giá gốc, hoặc không đọc nổi.
  const trangThai =
    (p.daCo && "Đã có") || (p.daMua && !p.mienPhi && "Đã mua") || (p.mienPhi && "Miễn phí") || null;
  // Góc trái xếp thành một cột: nhãn trạng thái rồi tới nhãn dán (HOT…).
  const gocTrai = document.createElement("div");
  gocTrai.className = "pointer-events-none absolute left-1 top-1 flex flex-col items-start gap-1";
  gocTrai.style.zIndex = TREN_VONG_CHO;
  khung.append(gocTrai);
  if (trangThai) {
    const nhan = document.createElement("span");
    nhan.className = "rounded px-1 py-0.5 text-[10px] font-semibold leading-none";
    nhan.textContent = trangThai;
    const xanh = trangThai !== "Miễn phí";
    nhan.style.background = xanh ? "rgba(22, 163, 74, .92)" : "rgba(15, 23, 42, .78)";
    nhan.style.color = xanh ? "#fff" : "#e2e8f0";
    gocTrai.append(nhan);
  }
  // Nhãn dán người bán đặt trên web ("HOT"…). Chưa có thì thôi — đừng tự bịa.
  if (p.nhan && !p.daCo) {
    const dan = document.createElement("span");
    dan.className = "nhan-dan";
    dan.innerHTML = `<span aria-hidden="true">🔥</span>`;
    dan.append(document.createTextNode(String(p.nhan)));
    gocTrai.append(dan);
  }

  // Phần trăm giảm ở góc phải, chỉ khi có giá gốc cao hơn — giống ô ngoài web.
  if (!p.mienPhi && p.giaGoc > p.gia) {
    const giam = document.createElement("span");
    giam.className =
      "pointer-events-none absolute right-1 top-1 rounded px-1 py-0.5 text-[10px] font-bold leading-none";
    giam.textContent = (p.giaPartner ? "Partner -" : "-") + Math.round((1 - p.gia / p.giaGoc) * 100) + "%";
    // Giá Partner (10-10-2026): chip vàng kim, cùng màu huy hiệu PARTNER.
    giam.style.background = p.giaPartner ? "linear-gradient(135deg, #ffe08a, #e8901a)" : "rgba(254, 44, 85, .92)";
    giam.style.color = p.giaPartner ? "#2a1a00" : "#fff";
    giam.style.zIndex = TREN_VONG_CHO;
    khung.append(giam);
  }

  const ten = document.createElement("p");
  ten.className = `truncate px-1.5 pt-1 ${laCombo ? "text-[13px] font-bold" : "text-[11px] font-medium"}`;
  ten.style.color = "var(--ink)";
  ten.textContent = p.title;
  ten.title = p.description ? `${p.title} — ${p.description}` : p.title;

  // Hàng giá: giá bán, rồi giá gốc gạch ngang — đúng cách cửa hàng trên web
  // hiển thị, để người mua thấy cùng một con số ở cả hai nơi.
  const hangGia = document.createElement("p");
  hangGia.className = `flex items-baseline gap-1 truncate px-1.5 pb-1 leading-tight ${
    laCombo ? "text-[13px]" : "text-[11px]"
  }`;
  if (p.mienPhi) {
    hangGia.innerHTML = `<span class="font-bold" style="color: var(--ok)">Miễn phí</span>`;
  } else {
    const goc =
      p.giaGoc > p.gia
        ? `<span class="line-through" style="color: var(--ink-muted)">${doTien(p.giaGoc)}</span>`
        : "";
    hangGia.innerHTML =
      `<span class="font-bold" style="color: var(--accent)">${doTien(p.gia)}</span>${goc}`;
  }

  the.append(khung, ten, hangGia);

  if (p.daCo) return the;

  // Nút thao tác: nằm đè dưới đáy ô, mờ đi cho tới khi rê chuột vào — giống nút
  // Xoá của ô video trên máy, để ô giữ được kích thước nhỏ mà vẫn bấm được.
  const nut = document.createElement("button");
  nut.type = "button";
  nut.className =
    "absolute inset-x-1 bottom-1 rounded px-1 py-1 text-[10px] font-semibold leading-none opacity-0 transition-opacity group-hover:opacity-100";
  nut.style.background = "var(--accent)";
  nut.style.color = "#fff";
  nut.style.zIndex = TREN_VONG_CHO;

  if (p.mienPhi || p.daMua) {
    nut.textContent = "Tải về";
    nut.addEventListener("click", (e) => {
      e.stopPropagation();
      taiHieuUng(p, nut);
    });
    nutTaiVe.set(p.id, nut);
  } else {
    nut.textContent = "Mua";
    nut.addEventListener("click", (e) => {
      e.stopPropagation();
      muaHieuUng(p, nut);
    });
  }
  khung.append(nut);

  return the;
}


// Xem video review to hơn. Cùng file mà cửa hàng web dùng — có watermark, nền
// là ảnh chụp một buổi live thật — nên thứ người mua thấy ở đây đúng bằng thứ
// họ thấy trước khi trả tiền, không hơn một khung hình nào.
function moXemTruoc(p) {
  if (!p.videoXemTruoc) return;
  document.getElementById("xem-truoc-ten").textContent = p.title;
  const v = document.getElementById("xem-truoc-video");
  // Ảnh sản phẩm làm poster: clip 5MB trên mạng nhà dân mất vài giây mới có
  // khung hình đầu, và một ô đen to giữa màn hình trông y như cửa sổ hỏng.
  if (p.anh) v.poster = p.anh;
  else v.removeAttribute("poster");
  v.src = p.videoXemTruoc;
  v.currentTime = 0;
  document.getElementById("xem-truoc-lop").classList.remove("hidden");
  v.play().catch(() => {});
}

function dongXemTruoc() {
  const v = document.getElementById("xem-truoc-video");
  v.pause();
  // Bỏ hẳn nguồn: để nguyên thì video vẫn tải tiếp trong nền sau khi đóng, và
  // với một clip 5MB trên mạng nhà dân thì đó là băng thông cướp mất của chính
  // buổi live đang chạy.
  v.removeAttribute("src");
  v.load();
  document.getElementById("xem-truoc-lop").classList.add("hidden");
}

async function taiHieuUng(product, nut) {
  nut.disabled = true;
  nut.textContent = "Đang tải…";
  try {
    const kq = await apiCloud("/cua-hang/tai-ve", {
      method: "POST",
      body: JSON.stringify({ id: product.id }),
    });
    // Thư viện video vừa có thêm một dòng, nên mọi ô chọn video trong trang này
    // phải biết — nếu không, người dùng vừa tải xong mà không gán được vào luật.
    await loadVideos();
    await loadStore();
    if (kq.goi) {
      // Gói combo: nói rõ bao nhiêu clip vừa vào thư viện và bao nhiêu clip
      // dùng lại bản đã có — người dùng sẽ đi tìm đúng N clip mới trong thư viện.
      const moi = kq.videos?.length || 0;
      const lai = kq.dungLai?.length || 0;
      thongBao(
        moi
          ? `Đã thêm ${moi} hiệu ứng của “${product.title}” vào thư viện.` +
              (lai ? ` ${lai} hiệu ứng đã có sẵn nên dùng lại, không lưu thêm bản sao.` : "")
          : `Thư viện đã có đủ ${lai} hiệu ứng của “${product.title}”, không tải thêm bản sao.`
      );
      return;
    }
    thongBao(
      kq.daCoSan
        ? `Thư viện đã có sẵn “${product.title}”, không tải lại.`
        : `Đã tải “${product.title}” vào thư viện.`
    );
  } catch (err) {
    nut.disabled = false;
    nut.textContent = "Tải về";
    // Quyền mua biến mất giữa chừng (đơn bị huỷ, hoàn tiền) thì đừng báo một
    // dòng lỗi cụt: vẽ lại kho cho nút đổi thành Mua, rồi hãy nói.
    if (err.chuaMua) {
      await loadStore();
      thongBao("Hiệu ứng này chưa mua. Bấm nút Mua để lấy mã QR chuyển khoản.");
      return;
    }
    thongBao(err.message);
    if (err.needLogin) {
      await loadLicenseStatus();
      await loadStore();
    }
  }
}

socket.on("cua-hang-tai", ({ id, bytes, total, done }) => {
  const nut = nutTaiVe.get(id);
  if (!nut) return;
  if (done) return; // Danh sách sắp được vẽ lại, để nguyên chữ trên nút.
  nut.textContent = total
    ? `Đang tải ${Math.floor((bytes / total) * 100)}%`
    : `Đang tải ${doMB(bytes)}`;
});

// ---------- Mua hiệu ứng ----------
//
// Không có nút "tôi đã chuyển khoản rồi": website nghe SePay báo giao dịch rồi
// tự chuyển đơn sang PAID, còn cửa sổ này chỉ hỏi lại đơn vài giây một lần. Một
// cái nút tự khai như vậy chỉ tạo ra hai sự thật mâu thuẫn nhau.
const muaLop = document.getElementById("mua-lop");
let phienMua = null;

function moCuaSoMua(product, don) {
  const bank = don.bank || {};
  document.getElementById("mua-ten").textContent = product.title;
  document.getElementById("mua-gia").textContent = doTien(don.amount);
  document.getElementById("mua-nh").textContent = bank.bankCode || "—";
  document.getElementById("mua-stk").textContent = bank.accountNumber || "—";
  document.getElementById("mua-chutk").textContent = bank.accountName || "—";
  document.getElementById("mua-sotien").textContent = doTien(don.amount);
  document.getElementById("mua-noidung").textContent = don.orderCode;

  const anh = document.getElementById("mua-qr");
  anh.classList.remove("hidden");
  // Ảnh QR lấy từ img.vietqr.io. Không ra được Internet thì vẫn chuyển khoản
  // tay được bằng đúng những con số ngay bên dưới — nên chỉ giấu cái ảnh đi,
  // đừng để một khung vỡ ám chỉ rằng đơn hỏng.
  anh.onerror = () => {
    anh.classList.add("hidden");
    datTrangThaiMua("Không tải được ảnh QR. Chuyển khoản tay theo thông tin bên dưới cũng được.");
  };
  anh.src = don.vietQrUrl || "";

  phienMua = {
    product,
    ma: don.orderCode,
    hetHan: don.expiresAt ? new Date(don.expiresAt).getTime() : 0,
    dem: 0,
    dong: false,
  };
  muaLop.classList.remove("hidden");
  datTrangThaiMua("Đang chờ chuyển khoản…");
  phienMua.nhip = setInterval(nhipMua, 1000);
}

function dongCuaSoMua() {
  if (phienMua) {
    phienMua.dong = true;
    clearInterval(phienMua.nhip);
    phienMua = null;
  }
  muaLop.classList.add("hidden");
}

function datTrangThaiMua(chu, mau = "var(--ink-muted)") {
  const o = document.getElementById("mua-trang-thai");
  o.textContent = chu;
  o.style.color = mau;
}

const conLai = (giay) =>
  `${String(Math.floor(giay / 60)).padStart(2, "0")}:${String(giay % 60).padStart(2, "0")}`;

async function nhipMua() {
  const phien = phienMua;
  if (!phien || phien.dong) return;

  if (phien.hetHan) {
    const giay = Math.floor((phien.hetHan - Date.now()) / 1000);
    if (giay <= 0) {
      clearInterval(phien.nhip);
      datTrangThaiMua("Đơn đã hết hạn. Đóng cửa sổ rồi bấm Mua lại để lấy mã mới.", "var(--warn)");
      return;
    }
    datTrangThaiMua(`Đang chờ chuyển khoản… còn ${conLai(giay)}`);
  }

  // Hỏi lại đơn 4 giây một lần. Dày hơn thì tốn lượt gọi mà chẳng biết sớm hơn
  // được bao nhiêu — tiền còn phải qua ngân hàng rồi mới tới SePay.
  phien.dem += 1;
  if (phien.dem % 4 !== 0) return;

  let don;
  try {
    don = await apiCloud(`/cua-hang/don/${encodeURIComponent(phien.ma)}`);
    phien.lienTiepHong = 0;
  } catch (err) {
    // 404 = máy chủ không thấy đơn này THUỘC VỀ tài khoản đang đăng nhập. Chờ
    // thêm bao lâu cũng vô ích, mà người dùng thì vừa chuyển tiền thật.
    if (err.status === 404) {
      clearInterval(phien.nhip);
      datTrangThaiMua(
        "Không tra được đơn này bằng tài khoản đang đăng nhập. Tiền (nếu đã chuyển) không mất — " +
          "kiểm tra xem có phải bạn đã đặt đơn bằng một tài khoản khác không.",
        "var(--warn)"
      );
      return;
    }
    // Còn lại là mạng chớp: thử tiếp, nhưng đừng im lặng mãi.
    phien.lienTiepHong = (phien.lienTiepHong || 0) + 1;
    if (phien.lienTiepHong >= 5) {
      datTrangThaiMua("Đang mất kết nối tới máy chủ, vẫn thử lại…", "var(--warn)");
    }
    return;
  }
  if (phien.dong) return;

  if (don.status === "PAID") {
    clearInterval(phien.nhip);
    datTrangThaiMua("Đã nhận thanh toán. Đang tải hiệu ứng về…", "var(--ok)");
    const sanPham = phien.product;
    dongCuaSoMua();
    await loadStore();
    // Mua xong là để dùng, nên tải luôn thay vì bắt bấm thêm một nút nữa. Nút
    // Tải về của đúng hiệu ứng đó vừa được vẽ lại ở vòng loadStore ngay trên.
    const nut = nutTaiVe.get(sanPham.id);
    if (nut) nut.click();
    return;
  }
  if (don.status && don.status !== "PENDING") {
    clearInterval(phien.nhip);
    datTrangThaiMua(`Đơn đang ở trạng thái ${don.status}. Đóng cửa sổ rồi bấm Mua lại.`, "var(--warn)");
  }
}

async function muaHieuUng(product, nut) {
  const chuCu = nut.textContent;
  nut.disabled = true;
  nut.textContent = "Đang tạo đơn…";

  let don;
  try {
    don = await apiCloud("/cua-hang/dat-don", {
      method: "POST",
      body: JSON.stringify({ id: product.id }),
    });
  } catch (err) {
    thongBao(err.message);
    if (err.needLogin) await loadLicenseStatus();
    return;
  } finally {
    nut.disabled = false;
    nut.textContent = chuCu;
  }

  // Đã mua từ trước: mua trên web bằng cùng số điện thoại, hoặc mua ở máy khác.
  if (don.daMua) {
    await loadStore();
    thongBao(`Tài khoản này đã mua “${product.title}”. Bấm Tải về là dùng được ngay.`);
    return;
  }
  moCuaSoMua(product, don);
}

document.getElementById("xem-truoc-dong").addEventListener("click", dongXemTruoc);
document.getElementById("xem-truoc-lop").addEventListener("click", (e) => {
  if (e.target.id === "xem-truoc-lop") dongXemTruoc();
});

// Trình duyệt bóp nhịp hẹn giờ của tab đang ẩn xuống còn một lần mỗi phút. Cửa
// sổ chờ chuyển khoản mà nằm sau một cửa sổ khác thì có thể đứng im vài phút sau
// khi tiền đã vào — người dùng quay lại, thấy vẫn "đang chờ", và tưởng mất tiền.
// Quay lại tab là hỏi lại ngay, không đợi nhịp kế tiếp.
document.addEventListener("visibilitychange", () => {
  if (document.hidden || !phienMua || phienMua.dong) return;
  phienMua.dem = 3; // nhịp kế tiếp rơi đúng vào lần hỏi máy chủ
  nhipMua();
});

document.getElementById("mua-kiem-tra").addEventListener("click", async () => {
  if (!phienMua || phienMua.dong) return;
  datTrangThaiMua("Đang hỏi lại máy chủ…");
  phienMua.dem = 3; // nhịp này rơi đúng vào lần hỏi
  await nhipMua();
});

document.getElementById("mua-dong").addEventListener("click", dongCuaSoMua);
muaLop.addEventListener("click", (e) => {
  // Bấm ra ngoài thẻ để đóng. Đóng cửa sổ KHÔNG huỷ đơn: mã chuyển khoản vẫn
  // sống tới lúc hết hạn, và bấm Mua lần nữa sẽ trả về đúng đơn cũ chứ không
  // sinh mã mới — nếu không thì người vừa chuyển tiền theo mã đầu sẽ chờ mãi.
  if (e.target === muaLop) dongCuaSoMua();
});

document.getElementById("btn-store-refresh").addEventListener("click", loadStore);

// ---------- Init ----------
(async function init() {
  await loadChannels();
  await loadVideos();
  await loadRules();
  // Dữ liệu đầu tiên đã xong — gỡ màn chờ. Không gọi thì lưới an toàn ở
  // sự kiện "load" vẫn tự gỡ, chỉ là muộn hơn một nhịp.
  window.appReady?.();
  // Sau màn chờ: mục đám mây không phải thứ người ta mở trang này để xem, và
  // không có lý do gì để nó giữ màn chờ thêm một nhịp nào.
  await loadLicenseStatus();
  await loadStore();
})();

// ---------- Chạy lần lượt trên mọi overlay hiệu ứng (03-11-2026) ----------
// Công tắc ghi nhớ ở máy chủ (settings hieu_ung_lan_luot); mọi cửa sổ đang mở cùng đổi theo socket.
(function () {
  const o = document.getElementById("lan-luot");
  if (!o) return;
  fetch("/api/controls").then((r) => r.json()).then((d) => { o.checked = Boolean(d.lanLuot); }).catch(() => {});
  o.addEventListener("change", async () => {
    const muon = o.checked;
    const res = await fetch("/api/controls/lan-luot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lanLuot: muon }) }).catch(() => null);
    if (!res || !res.ok) { o.checked = !muon; return thongBao("Chưa đổi được chế độ chạy lần lượt"); }
    thongBao(muon ? "Đã bật: hiệu ứng trên các overlay chạy lần lượt" : "Đã tắt: mỗi overlay chạy riêng");
  });
  if (typeof socket !== "undefined") socket.on("lan-luot-state", (d) => { o.checked = Boolean(d?.lanLuot); });
})();
