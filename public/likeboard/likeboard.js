// Service worker giữ cho Browser Source sống qua một lần OBS mở trước app — xem
// server/trang-obs.js. Không đăng ký được (trình duyệt quá cũ, trang mở qua địa
// chỉ không an toàn) thì trang vẫn chạy y như cũ, chỉ thiếu lưới đỡ đó.
//
// KHÔNG đăng ký khi trang nằm trong khung xem trước của app (?chinh=1). Ở đó
// trang chạy trong phiên trình duyệt của chính GumballZ Live, và một service worker
// scope "/" cài vào phiên ấy đứng chắn MỌI lượt nạp trang của app — /admin,
// /deck, cả cửa sổ loa. Ngày 27-09-2026 cửa sổ quản trị của bản 1.8.8 treo ở
// lượt nạp /admin (không bao giờ hiện, hoặc hiện ra một khung trống) đúng lúc
// phiên của app đang có service worker này. electron/main.js cũng quét sạch
// nó mỗi lần mở app.
if (!new URLSearchParams(location.search).has("chinh")) {
  navigator.serviceWorker?.register("/sw-overlay.js", { scope: "/" }).catch(() => {});
}

const socket = io();

// Chế độ kéo thả: trang này đang nằm trong khung xem trước của trang cài đặt
// Lớp phủ màn hình (?chinh=1). Ở đó bảng phải LUÔN hiện — kể cả lúc chưa LIVE —
// để người dùng thấy mà đặt chỗ, nên nó mượn số liệu mẫu khi chưa có số thật.
const CHE_DO_CHINH = new URLSearchParams(location.search).has("chinh");
const BANG_MAU = {
  top: [
    ["Hà Anh", 2560],
    ["Minh Thư", 1504],
    ["Gia Bảo", 1170],
    ["Ngọc Lan", 842],
    ["Tuấn Kiệt", 615],
    ["Bảo Vy", 390],
  ].map(([name, likes], i) => ({ id: `mau-${i}`, rank: i + 1, name, likes, avatar: null })),
  totalLikes: 7081,
  goal: 10000,
  progress: 0.71,
};

const ROWS_VISIBLE = 5;
const ROW_HEIGHT = 32; // row height + gap, matches the CSS
const SCROLL_INTERVAL_MS = 3000;
const MEDALS = ["🥇", "🥈", "🥉"];
const CARD_VISIBLE_MS = 4500;
// Long enough to read as counting, short enough to settle before the next
// update lands (the server coalesces to one every 700ms).
const NUMBER_TWEEN_MS = 600;
const LEVEL_UP_MS = 750;
const GOAL_CELEBRATION_MS = 1700;
// Left to right the podium reads 2nd, 1st, 3rd — the winner sits in the middle.
const PODIUM_ORDER = [2, 1, 3];
// 1x1 transparent GIF: an <img> with no src draws a broken-image icon, so the
// photo-less case points at this and lets the CSS placeholder show instead.
const BLANK_PHOTO =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

// ---------- Tone màu ----------
// "rongvang" (28-09-2026) là mẫu TRẢ PHÍ, vẽ bằng canvas của
// dragon-leaderboard/leaderboard.js thay cho bảng DOM. Chưa mua thì trên OBS
// bảng hiện "tim"; trong khung xem trước (?chinh=1) vẫn hiện Rồng Vàng để xem
// thử, kèm nhãn khoá.
const THEMES = ["tim", "hong", "hoangkim", "rongvang", "halloween"];
// An explicit ?theme= on the URL wins, so a second OBS Browser Source can run a
// tone of its own; without it the board follows whatever the admin page saved.
const urlTheme = new URLSearchParams(location.search).get("theme");
let quyenRong = false;
let rongView = null;

function applyTheme(name) {
  const muon = THEMES.includes(name) ? name : THEMES[0];
  const duoc = muon !== "rongvang" || ((quyenRong || CHE_DO_CHINH) && window.GumballZDragonLeaderboard);
  const la = duoc ? muon : "tim";
  document.documentElement.dataset.theme = la;
  document.documentElement.classList.toggle("rong-khoa", muon === "rongvang" && !quyenRong);
  // Hoãn một nhịp: lần gọi đầu chạy lúc các biến bên dưới (bảng, dữ liệu) chưa dựng.
  if (la === "rongvang") setTimeout(batRong, 0);
  else tatRong();
}

// Dữ liệu cho bảng Rồng Vàng — cùng nguồn với bảng DOM (dangVe, scrollOffset).
function duLieuRong() {
  const s = dangVe();
  return {
    title: document.querySelector(".title-text")?.textContent?.trim() || "BXH TẬP TẬP",
    top: s.top,
    totalLikes: s.totalLikes,
    goal: s.goal,
    rowOffset: scrollOffset,
  };
}

function batRong() {
  if (rongView || document.documentElement.dataset.theme !== "rongvang") return;
  const board = document.getElementById("board");
  let cv = board.querySelector(".rong-canvas");
  if (!cv) {
    cv = document.createElement("canvas");
    cv.className = "rong-canvas";
    board.prepend(cv);
  }
  rongView = window.GumballZDragonLeaderboard.create(cv, { base: "/likeboard/dragon-leaderboard", data: duLieuRong() });
  // Ảnh của bộ tải lỗi: quay về bảng DOM tone Tím, không để một khung trống.
  rongView.ready.catch(() => {
    tatRong();
    document.documentElement.dataset.theme = "tim";
  });
}

function tatRong() {
  if (!rongView) return;
  rongView.destroy();
  rongView = null;
}

const capNhatRong = () => rongView?.setData(duLieuRong());
applyTheme(urlTheme);

const boardEl = document.getElementById("board");
const podiumEl = document.getElementById("podium");
const listEl = document.getElementById("list");
const progressEl = document.getElementById("progress-fill");
const totalEl = document.getElementById("total");
const goalEl = document.getElementById("goal-text");
const milestoneEl = document.getElementById("milestone");
const milestoneAvatarEl = document.getElementById("milestone-avatar");
const milestoneNameEl = document.getElementById("milestone-name");
const milestoneMultEl = document.getElementById("milestone-mult");
const milestoneDescEl = document.getElementById("milestone-desc");

let state = { top: [], totalLikes: 0, goal: 100, progress: 0 };
let live = false;
let scrollOffset = 0;
// The very first paint of a session fills the board from nothing; running the
// arrival animations there would flash every row at once for no reason.
let firstPaint = true;
let celebratingGoal = false;

// Bảng mẫu trên sóng (28-09-2026, theo yêu cầu chủ): chưa có ai thả tim thì
// trang OBS cũng hiện số liệu mẫu, để căn chỗ, căn cỡ trong OBS trước khi lên
// sóng thay vì nhìn một khoảng trống. Tắt được trong app (config.likeboard.mau
// của Lớp phủ màn hình); lop-phu.js báo sang đây qua window.BangTim.datMau().
let choMau = false;
const hienMau = () => CHE_DO_CHINH || choMau;

// Thứ đang vẽ: số thật, hoặc số mẫu khi chưa có ai thả tim.
const dangVe = () => (hienMau() && (!live || !state.top.length) ? BANG_MAU : state);

function fmt(n) {
  return Number(n || 0).toLocaleString("vi-VN");
}

// ---------- Số chạy ----------
// Counts from the old value to the new one instead of swapping the text. The
// last shown value lives on the element, so a tween interrupted by the next
// update carries on from where the eye actually is.
function setNumber(el, value, instant) {
  const from = Number(el.__value || 0);
  el.__value = value;
  cancelAnimationFrame(el.__raf);

  if (instant || from === value) {
    el.textContent = fmt(value);
    return;
  }

  const startedAt = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - startedAt) / NUMBER_TWEEN_MS);
    const eased = 1 - Math.pow(1 - p, 3); // races ahead, then settles
    el.textContent = fmt(Math.round(from + (value - from) * eased));
    if (p < 1) el.__raf = requestAnimationFrame(step);
  };
  el.__raf = requestAnimationFrame(step);
}

// Re-adding a class the element already carries does not restart a CSS
// animation, so the class is dropped and a reflow forced in between.
function replay(el, className, duration) {
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
  clearTimeout(el.__replayTimer);
  el.__replayTimer = setTimeout(() => el.classList.remove(className), duration);
}

function setPhoto(img, url) {
  const next = url || BLANK_PHOTO;
  if (img.getAttribute("src") !== next) img.src = next;
}

// ---------- Podium ----------
// Three slots built once and then only updated. Rebuilding them each tick was
// what made the medals and scores blink out and pop back every update.
const podiumSlots = new Map();
// Each viewer's rank at the previous paint. A slot changing hands is not by
// itself good news — when a new leader arrives, the old one drops into the slot
// below and would otherwise get a "levelled up" flash for being overtaken.
const lastRank = new Map();

for (const rank of PODIUM_ORDER) {
  const el = document.createElement("div");
  el.className = `podium-slot rank-${rank} empty`;
  el.innerHTML = `
    <div class="podium-avatar-wrap">
      <img class="podium-avatar" alt="" referrerpolicy="no-referrer" />
      <span class="podium-medal">${MEDALS[rank - 1]}</span>
    </div>
    <div class="podium-name"></div>
    <div class="podium-likes">0</div>`;
  podiumEl.appendChild(el);
  podiumSlots.set(rank, {
    el,
    avatar: el.querySelector(".podium-avatar"),
    name: el.querySelector(".podium-name"),
    likes: el.querySelector(".podium-likes"),
    occupant: null,
  });
}

function renderPodium(top) {
  for (const rank of PODIUM_ORDER) {
    const slot = podiumSlots.get(rank);
    const viewer = top[rank - 1];

    if (!viewer) {
      slot.el.classList.add("empty");
      slot.occupant = null;
      continue;
    }
    slot.el.classList.remove("empty");

    const previousRank = lastRank.get(viewer.id);
    const climbed = previousRank === undefined || viewer.rank < previousRank;
    // A different person now holds this step, so the score restarts from theirs
    // rather than counting across from the previous occupant's total.
    const swapped = slot.occupant !== viewer.id;

    slot.occupant = viewer.id;
    setPhoto(slot.avatar, viewer.avatar);
    slot.name.textContent = viewer.name;
    setNumber(slot.likes, viewer.likes, swapped);
    if (climbed && !firstPaint) replay(slot.el, "level-up", LEVEL_UP_MS);
  }
}

// ---------- Danh sách ----------
const rowEls = new Map(); // viewer id -> row parts

const emptyHintEl = document.createElement("div");
emptyHintEl.className = "empty-hint";
emptyHintEl.textContent = "Chưa có ai thả tim…";
listEl.appendChild(emptyHintEl);

function createRow() {
  const el = document.createElement("div");
  el.className = "row";
  el.innerHTML = `
    <div class="medal"></div>
    <img class="row-avatar" alt="" referrerpolicy="no-referrer" />
    <div class="row-name"></div>
    <div class="row-likes">0</div>`;
  listEl.appendChild(el);
  return {
    el,
    medal: el.querySelector(".medal"),
    avatar: el.querySelector(".row-avatar"),
    name: el.querySelector(".row-name"),
    likes: el.querySelector(".row-likes"),
    rank: null,
  };
}

function renderList(top) {
  emptyHintEl.hidden = top.length > 0;

  const seen = new Set();
  top.forEach((viewer, index) => {
    let row = rowEls.get(viewer.id);
    if (!row) {
      row = createRow();
      rowEls.set(viewer.id, row);
      if (!firstPaint) replay(row.el, "row-enter", 500);
    }
    seen.add(viewer.id);

    // Position by flex order rather than by moving nodes: a node that is
    // detached and re-inserted restarts its animations and drops its tween.
    row.el.style.order = index;
    row.medal.textContent = MEDALS[viewer.rank - 1] || viewer.rank;
    row.name.textContent = viewer.name;
    setPhoto(row.avatar, viewer.avatar);
    setNumber(row.likes, viewer.likes, row.rank === null);

    // Only real jumps. Neighbours in the tail trade places constantly — flashing
    // every single-place swap measured out at roughly twenty sweeps a minute,
    // which is motion for its own sake rather than something worth looking at.
    if (row.rank !== null && row.rank - viewer.rank >= 2 && !firstPaint) {
      replay(row.el, "rank-up", 900);
    }
    row.rank = viewer.rank;
  });

  for (const [id, row] of rowEls) {
    if (seen.has(id)) continue;
    row.el.remove();
    rowEls.delete(id);
  }
}

function clearBoardDom() {
  for (const [, row] of rowEls) row.el.remove();
  rowEls.clear();
  lastRank.clear();
  for (const rank of PODIUM_ORDER) {
    const slot = podiumSlots.get(rank);
    slot.el.classList.add("empty");
    slot.occupant = null;
    slot.likes.__value = 0;
  }
  totalEl.__value = 0;
  firstPaint = true;
}

// ---------- Mục tiêu ----------
function renderProgress() {
  const s = dangVe();
  if (!celebratingGoal) {
    progressEl.style.width = `${Math.round(s.progress * 100)}%`;
    goalEl.textContent = `Mục tiêu: ${fmt(s.goal)} tim`;
  }
  setNumber(totalEl, s.totalLikes, firstPaint);
}

// Fills the bar to the brim and holds it there for a beat before the next goal
// resets it — otherwise the moment of reaching the goal is never actually seen,
// because the new goal arrives in the same update that reports the total.
function celebrateGoal(reachedGoal) {
  celebratingGoal = true;
  progressEl.style.width = "100%";
  goalEl.textContent = `🎉 Đạt mục tiêu ${fmt(reachedGoal)} tim!`;
  replay(boardEl, "goal-hit", GOAL_CELEBRATION_MS);

  clearTimeout(celebrateGoal.timer);
  celebrateGoal.timer = setTimeout(() => {
    celebratingGoal = false;
    renderProgress();
  }, GOAL_CELEBRATION_MS);
}

function render() {
  const s = dangVe();
  renderPodium(s.top);
  renderList(s.top);
  renderProgress();
  // Recorded after painting: renderPodium reads the previous ranks.
  lastRank.clear();
  for (const viewer of s.top) lastRank.set(viewer.id, viewer.rank);
  firstPaint = false;
  capNhatRong();
}

// Tiêu đề bảng do lop-phu.js đặt (sửa ở trang cài đặt / bấm đúp): bảng Rồng
// Vàng vẽ chữ lên canvas nên phải vẽ lại khi chữ đổi.
{
  const tieuDe = document.querySelector(".title-text");
  if (tieuDe) new MutationObserver(capNhatRong).observe(tieuDe, { childList: true, characterData: true, subtree: true });
}

// ---------- Thẻ Vua Tap Tap ----------
let cardTimer;
let showingCard = false;
// At most one card waits its turn: the server paces them, and a backlog of
// stale celebrations would just delay the ones that are actually current.
let pendingCard = null;

function renderMilestoneCard(card) {
  milestoneNameEl.textContent = card.name;
  // How many times over the earned threshold they are — the "x3" on the card.
  milestoneMultEl.textContent = `x${Math.max(1, card.multiplier)}`;
  milestoneDescEl.textContent = `Tap liên tục ${fmt(card.burst || card.threshold)} tim`;
  // No photo: fall back to the blank pixel so the CSS placeholder fills the
  // ring, rather than hiding the element and leaving the crown looking empty.
  milestoneAvatarEl.src = card.avatar || BLANK_PHOTO;
}

function showCard(card) {
  showingCard = true;
  renderMilestoneCard(card);
  milestoneEl.classList.add("show");

  clearTimeout(cardTimer);
  cardTimer = setTimeout(() => {
    milestoneEl.classList.remove("show");
    showingCard = false;
    setTimeout(() => {
      if (!pendingCard || !live) return;
      const next = pendingCard;
      pendingCard = null;
      showCard(next);
    }, 400); // let it animate out first
  }, CARD_VISIBLE_MS);
}

socket.on("likeboard-card", (card) => {
  if (!live) return;
  if (showingCard) {
    pendingCard = card;
    return;
  }
  showCard(card);
});

// The board only exists while a LIVE session is connected: it appears on connect
// and disappears the moment the stream ends, so a stale ranking never lingers
// on screen after the broadcast is over.
function setLive(isLive) {
  if (isLive === live) return;
  live = isLive;
  boardEl.hidden = !isLive && !hienMau();
  if (!isLive) {
    milestoneEl.classList.remove("show");
    clearTimeout(cardTimer);
    pendingCard = null;
    showingCard = false;
    scrollOffset = 0;
    listEl.style.transform = "translateY(0)";
    clearBoardDom();
    // Đang hiện bảng mẫu thì bảng không được biến mất — quay về số mẫu.
    if (hienMau()) render();
  }
}

if (CHE_DO_CHINH) {
  boardEl.hidden = false;
  render();
}

window.BangTim = {
  datMau(bat) {
    if (CHE_DO_CHINH || bat === choMau) return;
    choMau = bat;
    if (!live) {
      boardEl.hidden = !choMau;
      clearBoardDom();
    }
    render();
  },
};

// Cycles the list when more viewers are ranked than fit in the window.
setInterval(() => {
  if (!live && !hienMau()) return;
  const rows = dangVe().top.length;
  if (rows <= ROWS_VISIBLE) {
    scrollOffset = 0;
    listEl.style.transform = "translateY(0)";
    return;
  }
  scrollOffset = (scrollOffset + 1) % (rows - ROWS_VISIBLE + 1);
  listEl.style.transform = `translateY(-${scrollOffset * ROW_HEIGHT}px)`;
  capNhatRong();
}, SCROLL_INTERVAL_MS);

// "connecting" and "reconnecting" are held rather than acted on. A board that
// is already up stays up while the app recovers from a closed tab or a quit
// Chrome — hiding it for the three seconds that takes would blank the overlay
// mid-stream, and clearBoardDom() would throw away the ranking on the way out.
// A board that was never up stays down, so the first connect still waits for a
// real session. Only the terminal states put it away.
const TERMINAL_STATUSES = new Set(["idle", "disconnected", "error"]);

socket.on("connection-status", (status) => {
  const state = status?.status;
  if (state === "connected") setLive(true);
  else if (TERMINAL_STATUSES.has(state)) setLive(false);
});

socket.on("likeboard", (next) => {
  // A goal only ever moves up by being reached; the server lowers it when a room
  // goes quiet, and that is not something to celebrate.
  const reached = next.goal > state.goal && next.totalLikes >= state.goal ? state.goal : null;
  const opening = firstPaint; // render() clears the flag, so read it first
  quyenRong = Boolean(next.quyen && next.quyen.rongVang);
  state = next;
  applyTheme(urlTheme || (next.config && next.config.theme));
  render();
  if (reached && live && !opening) celebrateGoal(reached);
});
