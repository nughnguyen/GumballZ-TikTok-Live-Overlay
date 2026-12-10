const socket = io();

// Crown, silver, bronze — the same three marks TikTok puts on its own ranking
// list, so a position here reads instantly to anyone who watches LIVE.
const MEDALS = ["\u{1F451}", "\u{1F948}", "\u{1F949}"];

const urlInput = document.getElementById("board-url");
const badgeEl = document.getElementById("status-badge");
const previewHintEl = document.getElementById("preview-hint");
const totalEl = document.getElementById("total-likes");
const goalEl = document.getElementById("goal-text");
const progressTextEl = document.getElementById("progress-text");
const progressFillEl = document.getElementById("progress-fill");
const listEl = document.getElementById("rank-list");
const paceRateEl = document.getElementById("pace-rate");
const paceCardsEl = document.getElementById("pace-cards");

const FIELDS = {
  goal: { input: document.getElementById("goal-input"), hint: document.getElementById("goal-hint") },
  burst: { input: document.getElementById("burst-input"), hint: document.getElementById("burst-hint") },
};

// Một URL cho cả lớp phủ (bảng thả tim + bảng quà). Đuôi .live để qua được
// bộ lọc liên kết của TikTok — xem URL_SUFFIX trong server/index.js.
urlInput.value = `${location.origin}/gumballz/lopphu.live`;

function fmt(n) {
  return Number(n || 0).toLocaleString("vi-VN");
}

function escapeHtml(s) {
  return String(s).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );
}

// ---------- Copy URL ----------
const copyBtn = document.getElementById("btn-copy");
let copyResetTimer;
// Giữ nguyên icon trong nút: chỉ đổi chữ rồi trả lại đúng nội dung ban đầu.
const copyBtnGoc = copyBtn.innerHTML;
copyBtn.addEventListener("click", async () => {
  await navigator.clipboard.writeText(urlInput.value);
  copyBtn.textContent = "Đã chép";
  clearTimeout(copyResetTimer);
  copyResetTimer = setTimeout(() => (copyBtn.innerHTML = copyBtnGoc), 1500);
});

// ---------- Trạng thái LIVE ----------
// Khung xem trước chạy ở chế độ kéo thả: bảng thả tim luôn hiện, và mượn số
// liệu mẫu khi chưa LIVE. Dòng chú thích nói rõ đang xem số nào.
function renderStatus(status) {
  const map = {
    idle: ["Chưa LIVE", "badge-neutral"],
    connecting: ["Đang kết nối...", "badge-warn"],
    connected: [`Đang LIVE: @${status.username}`, "badge-ok"],
    reconnecting: ["Đang kết nối lại...", "badge-warn"],
    disconnected: ["Đã ngắt kết nối", "badge-neutral"],
    error: ["Lỗi kết nối", "badge-danger"],
  };
  const [text, cls] = map[status?.status] || map.idle;
  badgeEl.innerHTML = `<span class="badge-dot"></span><span></span>`;
  badgeEl.lastElementChild.textContent = text;
  badgeEl.className = `badge shrink-0 ${cls}`;
  // Same rule as the overlay: a recovery in progress is not "not live", so the
  // hint does not flip back to "sample data" mid-stream.
  const live = status?.status === "connected" || status?.status === "reconnecting";
  if (previewHintEl) previewHintEl.textContent = live
    ? "Đang LIVE — khung xem trước hiện số liệu thật của buổi này."
    : "Chưa LIVE — bảng thả tim đang hiện số liệu mẫu để bạn đặt chỗ.";
}

fetch("/api/connection")
  .then((r) => r.json())
  .then(renderStatus)
  .catch(() => renderStatus(null));

socket.on("connection-status", renderStatus);

// ---------- Tự động / Thủ công ----------
let config = { goalMode: "auto", goalManual: 1000, burstMode: "auto", burstManual: 100 };

function renderConfig(state) {
  config = state.config || config;

  // Bốn thẻ mẫu bảng: tô thẻ đang dùng. Thẻ Rồng Vàng (trả phí) đã mua thì
  // thay giá bằng "Đã mua", chưa mua mà đang chọn thì nói là đang xem thử.
  coRong = Boolean(state.quyen?.rongVang);
  document.querySelectorAll(".the-mau").forEach((btn) => btn.classList.toggle("is-active", config.theme === btn.dataset.theme));
  document.getElementById("btn-rong").classList.toggle("da-mua", coRong);
  document.getElementById("rong-trang").textContent = coRong
    ? "✓ Đã mua"
    : config.theme === "rongvang"
      ? "Đang xem thử"
      : "";

  document.querySelectorAll(".btn-mode").forEach((btn) => {
    const active = config[`${btn.dataset.field}Mode`] === btn.dataset.mode;
    btn.className = `btn-mode seg-btn px-2 py-1${
      btn.dataset.mode === "manual" ? " seg-divider" : ""
    }${active ? " is-active" : ""}`;
  });

  const live = { goal: state.goal, burst: state.cardBurst };
  for (const [field, parts] of Object.entries(FIELDS)) {
    const manual = config[`${field}Mode`] === "manual";
    parts.input.disabled = !manual;
    // Typing is never overwritten mid-edit; in auto the box mirrors whatever the
    // algorithm currently decided.
    if (document.activeElement !== parts.input) {
      parts.input.value = manual ? config[`${field}Manual`] : live[field];
    }
  }

  FIELDS.goal.hint.textContent =
    config.goalMode === "manual"
      ? `Đạt xong sẽ tự nhân lên mốc kế tiếp (${fmt(config.goalManual * 2)} tim…).`
      : "Tính từ tốc độ phòng, nhắm khoảng 4 phút mỗi mốc.";
  FIELDS.burst.hint.textContent =
    config.burstMode === "manual"
      ? "Ai tap liền mạch đủ số này sẽ được lên khung."
      : `Bằng tốc độ phòng chia 3 (${fmt(state.likesPerMinute)} tim/phút → ${fmt(state.cardBurst)}).`;
}

async function saveConfig(patch) {
  const res = await fetch("/api/likeboard/config", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...config, ...patch }),
  });
  if (!res.ok) return thongBao("Không lưu được cấu hình", "loi");
  config = await res.json();
}

document.querySelectorAll(".btn-theme").forEach((btn) => {
  btn.addEventListener("click", async () => {
    await saveConfig({ theme: btn.dataset.theme });
    // Rồng Vàng chưa mua: vẫn đổi để khung xem trước hiện thử, rồi mở QR mua.
    if (btn.dataset.theme === "rongvang" && !coRong) muaRong();
  });
});

// ---------- Mẫu BXH Rồng Vàng (tính năng trả phí "bxh-rong-vang") ----------
let coRong = false;
let goiRong = null; // gói máy chủ bán (giá, số ngày quy ước của gói trọn đời)
const tienVN = (n) => Number(n || 0).toLocaleString("vi-VN") + "đ";

async function hoiGoiRong() {
  const st = await fetch("/api/tinh-nang?lamMoi=1").then((r) => r.json()).catch(() => null);
  const q = st?.tinhNang?.find((t) => t.ma === "bxh-rong-vang");
  goiRong = q?.goi?.[0] || null;
  if (goiRong) {
    document.getElementById("rong-gia").textContent = tienVN(goiRong.gia);
    document.getElementById("rong-goc").textContent = goiRong.giaGoc > goiRong.gia ? tienVN(goiRong.giaGoc) : "";
    document.getElementById("rong-giam").textContent = goiRong.giam ? `${goiRong.giaPartner ? "Partner " : ""}-${goiRong.giam}%` : "";
  }
  return st;
}
hoiGoiRong();

async function muaRong() {
  const st = goiRong ? null : await hoiGoiRong();
  if (!goiRong) {
    if (st && !st.dangNhap) return thongBao("Kích hoạt key GumballZ Live để dùng mẫu này", "loi");
    return thongBao("Máy chủ TODO-GumballZ-domain chưa có mẫu Rồng Vàng (website chưa được cập nhật). Thử lại sau.", "loi");
  }
  window.GumballZMuaTinhNang?.("bxh-rong-vang", goiRong.ngay);
}

document.querySelectorAll(".btn-mode").forEach((btn) => {
  btn.addEventListener("click", () => {
    const field = btn.dataset.field;
    const patch = { [`${field}Mode`]: btn.dataset.mode };
    // Switching to manual keeps whatever number is on screen, so the value the
    // algorithm had settled on becomes the starting point instead of a default.
    if (btn.dataset.mode === "manual") {
      patch[`${field}Manual`] = Number(FIELDS[field].input.value) || config[`${field}Manual`];
    }
    saveConfig(patch);
  });
});

for (const [field, parts] of Object.entries(FIELDS)) {
  parts.input.addEventListener("change", () => {
    if (parts.input.disabled) return;
    saveConfig({ [`${field}Manual`]: Number(parts.input.value) });
  });
}

// ---------- Làm mới bảng ----------
document.getElementById("btn-reset").addEventListener("click", async () => {
  if (!(await hoiDialog("Xoá toàn bộ bảng xếp hạng của phiên này? Tổng tim và số lượt vinh danh cũng về 0.", "Xoá", true)))
    return;
  const res = await fetch("/api/likeboard/reset", { method: "POST" });
  if (!res.ok) thongBao("Không làm mới được bảng", "loi");
});

// ---------- Bảng xếp hạng ----------
function renderBoard(state) {
  totalEl.textContent = fmt(state.totalLikes);
  goalEl.textContent = `Mục tiêu: ${fmt(state.goal)} tim`;
  const percent = Math.round((state.progress || 0) * 100);
  progressTextEl.textContent = `${percent}%`;
  progressFillEl.style.width = `${percent}%`;

  // Both numbers move on their own during a session; showing them makes the
  // board's decisions checkable instead of mysterious.
  paceRateEl.textContent = `${fmt(state.likesPerMinute)} tim/phút`;
  paceCardsEl.textContent = `${fmt(state.cardsTotal)} lượt`;

  renderConfig(state);

  if (!state.top || state.top.length === 0) {
    listEl.innerHTML = `<p class="tt-panel px-3 py-6 text-center text-xs" style="color: var(--tt-text-dim)">Chưa có ai thả tim trong phiên này.</p>`;
    return;
  }

  // Laid out like TikTok's own "Ranking list": crown/medal for the top three,
  // plain numerals below, and the leader on the gold bar.
  listEl.innerHTML = `<div class="tt-panel p-2">${state.top
    .map((viewer) => {
      const medal = MEDALS[viewer.rank - 1];
      const avatar = viewer.avatar
        ? `<img src="${viewer.avatar}" alt="" referrerpolicy="no-referrer" class="tt-avatar" />`
        : `<div class="tt-avatar"></div>`;
      // Rank 1 wears the phoenix frame. It is a wrapper rather than a border on
      // the avatar because the artwork overhangs the picture on every side.
      const face =
        viewer.rank === 1
          ? `<div class="rank-frame" style="--avatar: 30px">${avatar}</div>`
          : avatar;
      return `
        <div class="tt-rank${viewer.rank === 1 ? " is-top" : ""}">
          <div class="tt-rank-pos">${medal || viewer.rank}</div>
          ${face}
          <div class="tt-rank-name">${escapeHtml(viewer.name)}</div>
          <div class="tt-rank-score">${fmt(viewer.likes)}</div>
        </div>`;
    })
    .join("")}</div>`;
}

renderBoard({ top: [], totalLikes: 0, goal: 100, progress: 0 });
socket.on("likeboard", renderBoard);
