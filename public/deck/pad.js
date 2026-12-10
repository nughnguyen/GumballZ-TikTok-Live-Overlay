// Bảng điều khiển: cửa sổ nổi đặt chồng lên OBS, cầm toàn bộ những gì phải
// bấm giữa buổi live — ô Stream Deck, công tắc sự kiện tự động, âm lượng tổng,
// nhật ký quà, và tài khoản TikTok đang được mượn để đọc dữ liệu.
//
// Nó nói chuyện thẳng với server (socket riêng qua deck-core), nên đóng trang
// /deck lại thì bảng này vẫn chạy nguyên vẹn.
const grid = document.getElementById("pad-grid");
const emptyHint = document.getElementById("pad-empty");
const bar = document.getElementById("pad-bar");
const resizeGrip = document.getElementById("pad-resize");

const STORE = {
  tile: "deckPad.tileSize",
  soundTile: "deckPad.soundTileSize",
  logFilter: "deckPad.logFilter",
};

// moveBy()/resizeBy() chỉ có tác dụng với cửa sổ do chính script này mở ra.
// Khi được dock vào OBS, hoặc mở bằng cách dán URL, kích thước do nơi chứa nó
// quyết định — nên nó giấu luôn những chỗ bấm sẽ không làm gì, thay vì chìa ra
// một thanh không kéo được và một góc không co được.
const ownsWindow = Boolean(window.opener) && window.top === window.self;

const tiles = new Map(); // slot id -> { el, faceSig }

// ---------- Cỡ ô ----------
//
// Hai lưới, hai con số RIÊNG, và mỗi bộ nút nằm ngay cạnh tiêu đề của lưới nó
// chỉnh. Trước đây cả hai dùng chung một thanh trượt nằm tít trên thanh công
// cụ: kéo nó thì ô nhạc cũng to theo ô video, mà hai thứ đó chẳng liên quan gì
// nhau — người ta để ô video to cho dễ nhận mặt clip, còn ô nhạc thì nhỏ để
// nhét được nhiều nút.
function dungBoChinhCo({ grid, input, nhoBtn, toBtn, khoa, macDinh }) {
  let co = Number(localStorage.getItem(khoa)) || macDinh;

  function apDung() {
    co = Math.min(150, Math.max(44, Math.round(co)));
    grid.style.setProperty("--tile", `${co}px`);
    // Chữ trên ô phải co theo ô, nếu không nó tràn ra ngoài.
    grid.style.setProperty("--tile-font", `${Math.min(18, Math.max(9, Math.round(co / 5.5)))}px`);
    grid.style.setProperty("--tile-gap", `${co < 60 ? 4 : 6}px`);
    input.value = String(co);
    localStorage.setItem(khoa, String(co));
  }

  input.addEventListener("input", () => {
    co = Number(input.value);
    apDung();
  });
  nhoBtn.addEventListener("click", () => {
    co -= 8;
    apDung();
  });
  toBtn.addEventListener("click", () => {
    co += 8;
    apDung();
  });
  apDung();
}

// ---------- Trạng thái buổi LIVE ----------
//
// Cả thanh trên cùng giờ chỉ còn dòng này. Giữa buổi live, câu hỏi duy nhất
// người ta liếc lên đó để hỏi là "app còn đọc được phòng không" — ổ khoá, ô
// tài khoản và mớ nút chỉnh đều đã dọn đi chỗ khác.
const TRANG_THAI = {
  idle: "Chưa kết nối",
  connecting: "Đang kết nối…",
  connected: "Đang LIVE",
  reconnecting: "Đang kết nối lại…",
  waiting: "Đang chờ lên sóng",
  disconnected: "Đã ngắt kết nối",
  error: "Lỗi kết nối",
};

const statusEl = document.getElementById("pad-status");
const statusText = document.getElementById("pad-status-text");
let tenTaiKhoan = null;
let ttCuoi = null;

// Chế độ app: cửa sổ chính của app đang LÀ Bảng điều khiển (xem
// chuyenSangDieuKhien trong electron/main.js). Có nút về Bảng Thiết Lập, và
// trạng thái chỉ còn chấm tín hiệu + tên tài khoản. Không có tham số này là
// trang đang nằm trong dock của OBS (hay mở tay) — giữ thanh như cũ.
const CHE_DO_APP = new URLSearchParams(location.search).get("cheDo") === "app";
if (CHE_DO_APP) {
  document.body.classList.add("che-do-app");
  const nut = document.getElementById("pad-thiet-lap");
  nut.hidden = false;
  nut.addEventListener("click", async () => {
    nut.disabled = true;
    // Trong app: tiến trình chính trả cửa sổ về khung và trang thiết lập cũ.
    const xong = /Electron/i.test(navigator.userAgent)
      ? await fetch("/api/cua-so/thiet-lap", { method: "POST" })
          .then((r) => r.ok)
          .catch(() => false)
      : false;
    if (xong) return;
    // Trình duyệt (hay tiến trình chính không đáp): tự quay về trang đã nhớ.
    let ve = "/admin/";
    try {
      ve = sessionStorage.getItem("gumballz-trang-thiet-lap") || ve;
    } catch {
      /* dùng /admin/ */
    }
    location.href = ve;
  });
}

function veTooltipTrangThai() {
  const dong = (TRANG_THAI[ttCuoi?.status] || TRANG_THAI.idle) + (ttCuoi?.username ? ` @${ttCuoi.username}` : "");
  statusEl.title =
    (CHE_DO_APP ? dong + "\n" : "Trạng thái đọc dữ liệu buổi LIVE. ") +
    (tenTaiKhoan
      ? `Đang mượn tài khoản @${tenTaiKhoan} để đọc.`
      : "Chưa đăng nhập TikTok — vào trang Phát Video Tự Động.");
  // Dòng trạng thái đã nhường chỗ cho ô kết nối trên thanh trên cùng — thông
  // tin của nó (trạng thái + tài khoản TikTok đang mượn) sang tooltip của ô.
  const oKetNoi = document.getElementById("ket-noi");
  if (oKetNoi) oKetNoi.title = dong + "\n" + statusEl.title.split("\n").pop();
  if (CHE_DO_APP) {
    // Tên tài khoản TikTok đang đăng nhập; chưa đăng nhập thì tên phòng đang đọc.
    statusText.textContent = tenTaiKhoan
      ? tenTaiKhoan === "đã đăng nhập"
        ? "Đã đăng nhập"
        : `@${tenTaiKhoan}`
      : ttCuoi?.username
        ? `@${ttCuoi.username}`
        : "Chưa đăng nhập";
  }
}

function veTrangThai(tt) {
  ttCuoi = tt || null;
  const ma = tt?.status || "idle";
  const lop =
    ma === "connected"
      ? "is-live"
      : ma === "error"
        ? "is-error"
        : ma === "connecting" || ma === "reconnecting" || ma === "waiting"
          ? "is-warn"
          : "";
  statusEl.className = `pad-status${lop ? " " + lop : ""}`;
  if (!CHE_DO_APP) {
    statusText.textContent = (TRANG_THAI[ma] || TRANG_THAI.idle) + (tt?.username ? ` @${tt.username}` : "");
  }
  veTooltipTrangThai();
}

Deck.socket.on("connection-status", veTrangThai);
fetch("/api/connection")
  .then((r) => r.json())
  .then((tt) => {
    veTrangThai(tt);
    veKetNoi(tt, { dienId: true });
  })
  .catch(() => {});

// ---------- Kết nối nhanh: ID TikTok + "Kết nối ngay" ----------
//
// Cùng hai lệnh với nút Kết nối / Ngắt kết nối ở trang Phát Video Tự Động
// (POST /api/connection/connect, /disconnect), nên kết nối ở đâu thì hai nơi
// cũng thấy như nhau — trạng thái đi về qua socket "connection-status".
const knKhoi = document.getElementById("ket-noi");
const knId = document.getElementById("kn-id");
const knNut = document.getElementById("kn-nut");
const knNhan = document.getElementById("kn-nhan");
const knLoi = document.getElementById("kn-loi");
let knTrangThai = "idle";
// Lệnh kết nối chờ tới khi vào được phòng (mở Chrome, tải trang LIVE — có khi
// vài chục giây), nên nút KHÔNG khoá trong lúc đó: nó đã đổi thành "Dừng" và
// phải bấm được. Chỉ chặn cú bấm đúp vô tình (bấm kết nối rồi lỡ tay bấm tiếp
// thành dừng).
let knBamLuc = 0;

const KN_NHAN = {
  connecting: "Đang vào phòng…",
  reconnecting: "Đang nối lại…",
  waiting: "Chờ lên sóng",
  connected: "ĐANG LIVE",
};

function veKetNoi(tt, { dienId = false } = {}) {
  const ma = tt?.status || "idle";
  knTrangThai = ma;
  knKhoi.dataset.tt = ma;

  // Ô ID: đang trong phòng thì khoá lại và hiện đúng phòng đang đọc; lúc rảnh
  // thì để người dùng gõ — chỉ điền hộ lần đầu (ID đã lưu), không đè lên thứ họ
  // đang gõ dở mỗi lần trạng thái đổi.
  const dangTrongPhong = ma === "connected" || ma === "connecting" || ma === "reconnecting";
  if (dangTrongPhong && tt?.username) knId.value = tt.username;
  else if (dienId && !knId.value) knId.value = tt?.username || tt?.savedUsername || "";
  knId.readOnly = dangTrongPhong;

  const nhan = KN_NHAN[ma];
  knNhan.hidden = !nhan;
  knNhan.textContent = nhan || "";

  const chu = knNut.querySelector("span");
  if (ma === "connected") {
    chu.textContent = "Ngắt";
    knNut.title = "Ngắt kết nối khỏi phòng LIVE";
  } else if (ma === "connecting" || ma === "reconnecting") {
    chu.textContent = "Dừng";
    knNut.title = "Dừng vào phòng";
  } else {
    chu.textContent = "Kết nối ngay";
    knNut.title = ma === "waiting" ? "Thử vào phòng ngay, không chờ lượt dò kế tiếp" : "Vào phòng LIVE của ID này";
  }
  knNut.classList.toggle("la-ngat", dangTrongPhong);

  const loi = ma === "error" || ma === "reconnecting" ? tt?.error : null;
  knLoi.hidden = !loi;
  knLoi.textContent = loi || "";
}

async function knGui(duong, than) {
  try {
    const res = await fetch(duong, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(than || {}),
    });
    if (!res.ok) {
      const loi = (await res.json().catch(() => ({}))).error || "Kết nối thất bại";
      knKhoi.dataset.tt = "error";
      knLoi.hidden = false;
      knLoi.textContent = loi;
    }
  } catch {
    knLoi.hidden = false;
    knLoi.textContent = "Mất kết nối tới app.";
  }
}

async function knBam() {
  if (Date.now() - knBamLuc < 900) return;
  knBamLuc = Date.now();
  if (knTrangThai === "connected") {
    const ok = await Deck.confirmDialog(
      `Ngắt kết nối khỏi phòng LIVE @${knId.value}? Hiệu ứng theo quà sẽ ngừng chạy cho tới khi kết nối lại.`,
      "Ngắt"
    );
    if (ok) await knGui("/api/connection/disconnect");
    return;
  }
  if (knTrangThai === "connecting" || knTrangThai === "reconnecting") {
    await knGui("/api/connection/disconnect");
    return;
  }
  const username = knId.value.trim().replace(/^@/, "");
  if (!username) {
    knId.focus();
    thongBao("Nhập ID TikTok của phòng LIVE trước đã.");
    return;
  }
  knId.value = username;
  // Phản hồi ngay: lệnh kết nối mất vài giây (mở Chrome, vào trang LIVE) trước
  // khi server kịp báo "connecting".
  veKetNoi({ status: "connecting", username });
  await knGui("/api/connection/connect", { username });
}

knNut.addEventListener("click", knBam);
knId.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !knId.readOnly) knBam();
});
Deck.socket.on("connection-status", (tt) => veKetNoi(tt));

// Chế độ sửa (nút bút ✎ cạnh tiêu đề mỗi lưới) đã BỎ 29-09-2026 theo yêu cầu
// chủ. Cài đặt một ô: chuột phải lên ô — hoặc ở trang Stream Deck của cửa sổ
// chính, nếu dock của OBS nuốt mất chuột phải.

// ---------- Moving and resizing the window itself ----------
// A popup opened by script may move and resize itself, which lets the bar act
// as a title bar even when the browser draws almost no chrome around it.

bar.addEventListener("mousedown", (e) => {
  if (!ownsWindow || e.button !== 0 || e.target.closest("button, input")) return;
  let lastX = e.screenX;
  let lastY = e.screenY;
  document.body.classList.add("dragging");
  const onMove = (ev) => {
    window.moveBy(ev.screenX - lastX, ev.screenY - lastY);
    lastX = ev.screenX;
    lastY = ev.screenY;
  };
  const onUp = () => {
    document.body.classList.remove("dragging");
    window.removeEventListener("mousemove", onMove);
    window.removeEventListener("mouseup", onUp);
  };
  window.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", onUp);
});

// Góc co và con trỏ "move" chỉ có nghĩa với cửa sổ do chính script này mở ra.
resizeGrip.classList.toggle("hidden", !ownsWindow);
bar.style.cursor = ownsWindow ? "move" : "";

resizeGrip.addEventListener("mousedown", (e) => {
  if (!ownsWindow || e.button !== 0) return;
  e.preventDefault();
  let lastX = e.screenX;
  let lastY = e.screenY;
  const onMove = (ev) => {
    window.resizeBy(ev.screenX - lastX, ev.screenY - lastY);
    lastX = ev.screenX;
    lastY = ev.screenY;
  };
  const onUp = () => {
    window.removeEventListener("mousemove", onMove);
    window.removeEventListener("mouseup", onUp);
  };
  window.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", onUp);
});

// ---------- Tiles ----------

// Đặt một node vào đúng ô thứ index. Dùng cho lưới ô Stream Deck: ở đó số ô chỉ
// vài chục, thứ tự đổi khi người dùng tự kéo thả, và không có kiểu chèn-lên-đầu
// làm lệch cả danh sách như nhật ký quà — nên cách đơn giản này vẫn đủ.
function placeAt(parent, node, index) {
  const current = parent.children[index];
  if (current !== node) parent.insertBefore(node, current || null);
}

// Xếp các dòng vào đúng thứ tự, với SỐ LẦN ĐỘNG VÀO DOM ÍT NHẤT có thể.
//
// Đây là chỗ từng làm cả app đứng hình, nên đáng để giải thích cho kỹ.
//
// Dòng mới luôn được chèn lên ĐẦU nhật ký. Cách cũ là duyệt danh sách rồi gán
// từng dòng vào đúng ô thứ i của nó — nghe thì hợp lý, nhưng thêm một dòng lên
// đầu là toàn bộ 400 dòng còn lại tụt xuống một bậc, tức cả 400 đều "sai chỗ" và
// cả 400 đều bị chuyển. Mỗi lần chuyển node buộc trình duyệt tính lại bố cục, và
// ảnh đại diện gắn loading="lazy" lại bị đem ra xét lần nữa.
//
// Một buổi live nhộn nhịp có hơn một sự kiện mỗi giây, và mỗi clip lên sóng rồi
// rời sóng lại gọi vẽ thêm hai lần nữa. Cộng lại là hàng nghìn lần chuyển node
// mỗi giây trên một danh sách càng lúc càng dài.
//
// Và vì MỌI cửa sổ của app dùng CHUNG một tiến trình render, Bảng điều khiển bận
// nghĩa là Trang quản trị và Stream Deck cũng đơ theo — bấm vào ô chọn nào cũng
// như không có gì xảy ra.
//
// Cách dưới đây đi song song hai danh sách và chỉ chèn đúng những node lệch chỗ:
// thêm một dòng lên đầu tốn ĐÚNG MỘT lần chèn, còn thứ tự không đổi thì không
// đụng vào DOM lấy một lần.
function syncOrder(parent, nodes) {
  let ref = parent.firstElementChild;
  for (const node of nodes) {
    if (ref === node) {
      ref = ref.nextElementSibling;
      continue;
    }
    parent.insertBefore(node, ref);
  }
}

const addTile = document.createElement("button");
addTile.type = "button";
addTile.className =
  "aspect-square rounded-xl border-2 border-dashed transition flex items-center justify-center";
addTile.style.borderColor = "var(--line-strong)";
addTile.style.color = "var(--ink-muted)";
addTile.innerHTML = `<span style="font-size:calc(var(--tile-font, 12px) * 1.8)" class="leading-none">+</span>`;
addTile.title = "Thêm ô";
addTile.addEventListener("click", () => Deck.createSlot());

// The emerald ring means "đang phát" and nothing else, so keyboard focus gets
// its own colour instead of the UA outline that looks just like it.
const TILE_BASE =
  "tile aspect-square rounded-xl relative overflow-hidden group bg-black border " +
  "outline-none focus-visible:ring-2 focus-visible:ring-sky-400";

function buildTile(slot) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = TILE_BASE;
  const entry = { el, faceSig: null, slotId: slot.id };

  el.addEventListener("click", () => {
    const current = Deck.state.slots.find((s) => s.id === entry.slotId);
    if (!current) return;
    if (!current.video_id) {
      ChonVideo.mo(current);
      return;
    }
    Deck.toggle(entry.slotId);
  });

  el.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    const current = Deck.state.slots.find((s) => s.id === entry.slotId);
    if (current) DeckMenu.open(current, e.clientX, e.clientY);
  });

  el.addEventListener("dragover", (e) => {
    e.preventDefault();
    el.classList.add("ring-2", "ring-emerald-400");
  });
  el.addEventListener("dragleave", () => el.classList.remove("ring-2", "ring-emerald-400"));
  el.addEventListener("drop", (e) => {
    e.preventDefault();
    el.classList.remove("ring-2", "ring-emerald-400");
    const file = e.dataTransfer.files[0];
    if (file) Deck.uploadAndAssign(entry.slotId, file);
  });

  GumballZTileSwap(el,"deck",slot.id,Deck.loadSlots);
  return entry;
}

function setPlaying(entry, isPlaying) {
  const isPending = Deck.state.pending.has(entry.slotId);
  entry.el.className = `${TILE_BASE} ${
    isPlaying ? "is-phat" : "border-transparent"
  }${isPending ? " is-pending" : ""}`;
  entry.el.style.borderColor = isPlaying ? "" : "var(--line)";
  const hover = entry.el.querySelector(".tile-hover");
  if (hover) {
    hover.className = `tile-hover absolute inset-0 transition ${
      isPlaying ? "bg-black/20" : "bg-black/0 group-hover:bg-black/25"
    }`;
  }
}

function updateTile(entry, slot) {
  const faceSig = Deck.faceSignature(slot);
  if (faceSig !== entry.faceSig) {
    Deck.paintFace(entry.el, slot);
    entry.faceSig = faceSig;
  }
  entry.el.title = Deck.labelFor(slot);
  setPlaying(entry, Deck.state.playing.has(slot.id));
}

function syncGrid() {
  const seen = new Set();
  Deck.state.slots.forEach((slot, index) => {
    seen.add(slot.id);
    let entry = tiles.get(slot.id);
    if (!entry) {
      entry = buildTile(slot);
      tiles.set(slot.id, entry);
    }
    updateTile(entry, slot);
    placeAt(grid, entry.el, index);
  });
  for (const [id, entry] of tiles) {
    if (!seen.has(id)) {
      entry.el.remove();
      tiles.delete(id);
    }
  }

  placeAt(grid, addTile, Deck.state.slots.length);
  emptyHint.classList.toggle("hidden", Deck.state.slots.length > 0);
}

function syncPlaying() {
  for (const [id, entry] of tiles) setPlaying(entry, Deck.state.playing.has(id));
}

Deck.on("slots", syncGrid);
Deck.on("slot", (slot) => {
  const entry = tiles.get(slot.id);
  if (entry) updateTile(entry, slot);
});
Deck.on("playing", syncPlaying);

// ---------- Dừng / chạy tiếp ----------
// Hai nút này điều khiển ĐÓNG BĂNG, không phải cầu dao hiệu ứng.
//
// Cầu dao (bật/tắt cả hệ thống hiệu ứng tự động) nằm ngoài thanh bên và là một
// trạng thái khác hẳn. Trước đây hai chỗ dùng chung một công tắc, nên tắt cầu
// dao rồi bấm Dừng thì Dừng chẳng làm gì cả — trạng thái vốn đã bằng nhau.
//
// Cả hai nút luôn bấm được, và bấm lại lần nữa vẫn gửi lệnh xuống: một Browser
// Source trong OBS vừa tự nạp lại thì không biết gì về lần bấm trước, nên phải
// kéo được nó về đúng hàng bằng một cú bấm nữa.

const fxPauseBtn = document.getElementById("btn-fx-pause");
const fxResumeBtn = document.getElementById("btn-fx-resume");

function paintPaused(paused) {
  const frozen = Boolean(paused);
  fxPauseBtn.classList.toggle("is-off", frozen);
  fxResumeBtn.classList.toggle("is-on", !frozen);
}

async function setPaused(paused) {
  paintPaused(paused); // phản hồi ngay; "pause-state" sẽ chốt lại ngay sau đó
  const res = await fetch("/api/controls/pause", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ paused }),
  }).catch(() => null);
  if (!res || !res.ok) paintPaused(!paused);
}

fxPauseBtn.addEventListener("click", () => setPaused(true));
fxResumeBtn.addEventListener("click", () => setPaused(false));

Deck.socket.on("pause-state", ({ paused }) => paintPaused(paused));

// Cầu dao ngoài thanh bên tắt thì cả mục này biến mất: hệ thống hiệu ứng đã
// ngắt, Dừng/Chạy không còn gì để điều khiển. Một cặp nút bấm vào không ra gì
// còn tệ hơn là không có nút.
const fxSection = document.getElementById("fx-section");

function paintEffectsMaster(enabled) {
  fxSection.classList.toggle("hidden", !enabled);
}

Deck.socket.on("effects-state", ({ enabled }) => paintEffectsMaster(enabled));

// ---------- Bắn thử quà ----------
// Cùng một lệnh với khối "Bắn thử quà (combo)" ở trang Phát Video Tự Động: ĐÚNG
// MỘT sự kiện mang số lượng, như TikTok gửi khi một người tặng liền tay — luật
// thắng chạy thật lên overlay hiệu ứng của nó.
const tqChon = document.getElementById("tq-chon");
const tqAnh = document.getElementById("tq-anh");
const tqTen = document.getElementById("tq-ten");
const tqSl = document.getElementById("tq-sl");
const tqTong = document.getElementById("tq-tong");
const tqBan = document.getElementById("tq-ban");
const tqBao = document.getElementById("tq-bao");
const TQ_NHO = "deckPad.quaThu";
// "Heart Me" là món rẻ nhất ai cũng tặng được — mặc định hợp lý nhất.
const TQ_MAC_DINH = ["heart me", "heartme", "tim toi", "tha tim", "tha tim cho toi"];
let tqKho = [];
let tqQua = null;
let tqHenTat = null;

const boDau = (chu) =>
  String(chu || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

function tqDatQua(qua) {
  tqQua = qua || null;
  tqTen.textContent = qua ? qua.name : "Chọn quà";
  if (qua?.image_url) {
    tqAnh.src = qua.image_url;
    tqAnh.classList.remove("is-empty");
  } else {
    tqAnh.removeAttribute("src");
    tqAnh.classList.add("is-empty");
  }
  if (qua) localStorage.setItem(TQ_NHO, String(qua.id));
  tqVeTong();
}

function tqVeTong() {
  const sl = Math.max(1, Number(tqSl.value) || 1);
  if (!tqQua) tqTong.textContent = "—";
  else if (tqQua.diamond_count == null) tqTong.textContent = "?";
  else tqTong.innerHTML = `<span class="dia"></span>${(tqQua.diamond_count * sl).toLocaleString("vi-VN")}`;
}

async function tqNapKho() {
  tqKho = await fetch("/api/gifts")
    .then((r) => r.json())
    .catch(() => []);
  if (!Array.isArray(tqKho)) tqKho = [];
  if (tqQua) {
    // Kho vừa học thêm giá / ảnh mới cho đúng món đang chọn.
    const moi = tqKho.find((g) => String(g.id) === String(tqQua.id));
    if (moi) tqDatQua(moi);
    return;
  }
  const nho = localStorage.getItem(TQ_NHO);
  const qua =
    (nho && tqKho.find((g) => String(g.id) === nho)) ||
    tqKho.find((g) => TQ_MAC_DINH.includes(boDau(g.name))) ||
    tqKho[0];
  if (qua) tqDatQua(qua);
  else tqTen.textContent = "Kho quà trống";
}

function tqBaoTin(chu, loi = false) {
  tqBao.textContent = chu;
  tqBao.classList.toggle("loi", loi);
  tqBao.hidden = false;
  clearTimeout(tqHenTat);
  tqHenTat = setTimeout(() => (tqBao.hidden = true), loi ? 6000 : 3000);
}

// Hộp kho quà: tìm theo tên (bỏ dấu), rẻ trước — đúng thứ tự /api/gifts trả.
function tqMoKho() {
  const lop = document.createElement("div");
  lop.className = "gumballz-lop-mo fixed inset-0 z-[110] flex items-center justify-center p-3";
  lop.innerHTML = `
    <div class="tq-hop" role="dialog" aria-modal="true" aria-label="Chọn quà để bắn thử">
      <div class="tq-hop-dau">
        <input type="search" class="input" placeholder="Tìm tên quà, hoặc gõ số xu (vd 99, 10-99)…" aria-label="Tìm quà" />
        <button type="button" class="pad-btn tq-dong" title="Đóng (Esc)" aria-label="Đóng">×</button>
      </div>
      <div class="tq-luoi"></div>
    </div>`;
  const tim = lop.querySelector("input");
  const luoi = lop.querySelector(".tq-luoi");
  const dong = () => {
    document.removeEventListener("keydown", phim);
    lop.remove();
  };
  const phim = (e) => {
    if (e.key === "Escape") dong();
  };
  const ve = () => {
    const loc = GumballZTimQua.doc(tim.value); // số = theo giá, chữ = theo tên (public/shared/tim-qua.js)
    luoi.replaceChildren();
    for (const g of tqKho) {
      if (loc && !GumballZTimQua.khop(g, loc)) continue;
      const o = document.createElement("button");
      o.type = "button";
      o.className = `tq-o${tqQua && String(g.id) === String(tqQua.id) ? " dang-chon" : ""}`;
      o.title = g.name;
      o.innerHTML = `<img alt="" loading="lazy" /><b></b><small></small>`;
      if (g.image_url) o.querySelector("img").src = g.image_url;
      o.querySelector("b").textContent = g.name;
      o.querySelector("small").innerHTML =
        g.diamond_count == null ? "?" : `<span class="dia"></span>${Number(g.diamond_count).toLocaleString("vi-VN")}`;
      o.addEventListener("click", () => {
        tqDatQua(g);
        dong();
      });
      luoi.append(o);
    }
    if (!luoi.children.length) {
      const p = document.createElement("p");
      p.className = "ctl-empty";
      p.textContent = tqKho.length ? "Không có quà nào khớp tên này." : "Kho quà trống — kho đầy đủ tự về sau buổi live đầu tiên.";
      luoi.append(p);
    }
  };
  tim.addEventListener("input", ve);
  lop.querySelector(".tq-dong").addEventListener("click", dong);
  lop.addEventListener("mousedown", (e) => {
    if (e.target === lop) dong();
  });
  document.addEventListener("keydown", phim);
  document.body.append(lop);
  ve();
  luoi.querySelector(".dang-chon")?.scrollIntoView({ block: "center" });
  tim.focus();
}

tqChon.addEventListener("click", tqMoKho);
tqSl.addEventListener("input", tqVeTong);
tqSl.addEventListener("keydown", (e) => {
  if (e.key === "Enter") tqBan.click();
});
tqBan.addEventListener("click", async () => {
  if (!tqQua) {
    tqBaoTin("Chọn một món quà trước đã.", true);
    return;
  }
  const sl = Math.max(1, Math.min(9999, Number(tqSl.value) || 1));
  tqSl.value = String(sl);
  const res = await fetch("/api/connection/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "gift", event_value: tqQua.name, gift_id: tqQua.id, repeat_count: sl }),
  }).catch(() => null);
  if (res && res.ok) tqBaoTin(`Đã bắn ${tqQua.name} ×${sl} — luật nào khớp sẽ chạy trên overlay hiệu ứng.`);
  else tqBaoTin("Không bắn được — mất kết nối tới app.", true);
});

// Kho quà học thêm giữa buổi live (ảnh, giá) — nạp lại cho đúng.
Deck.socket.on("gifts-updated", tqNapKho);
tqNapKho();

// ---------- Âm lượng tổng ----------

const masterRange = document.getElementById("master-volume");
const masterRow = document.getElementById("master-volume-row");
const masterLabel = document.getElementById("master-volume-label");
const masterIcon = document.getElementById("master-volume-icon");
let masterTimer = null;
// Trong lúc người dùng còn đang kéo thì bỏ qua giá trị server dội về, nếu không
// thanh trượt sẽ tự nhảy ngược lại dưới ngón tay họ.
let masterDragging = false;

function paintMaster(value) {
  const n = Math.min(100, Math.max(0, Math.round(Number(value)) || 0));
  masterRange.value = String(n);
  gumballzVol(masterRange);
  masterLabel.textContent = String(n);
  masterIcon.innerHTML = gumballzIcon(n === 0 ? "mute" : "volume", "gumballz-icon--sm");
  masterRow.classList.toggle("is-muted", n === 0);
}

masterRange.addEventListener("input", () => {
  masterDragging = true;
  paintMaster(masterRange.value);
  clearTimeout(masterTimer);
  masterTimer = setTimeout(() => {
    masterDragging = false;
    fetch("/api/controls/master-volume", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ volume: Number(masterRange.value) }),
    }).catch(() => {});
  }, 200);
});

Deck.socket.on("master-volume", ({ volume }) => {
  if (!masterDragging) paintMaster(volume);
});

// ---------- Nhật ký sự kiện quà ----------
// Danh sách này thuộc về SERVER, không thuộc cửa sổ này (xem server/gift-log.js).
//
// Trước đây nó nằm trong từng cửa sổ, nên nó trắng trơn mỗi lần tải lại trang —
// mà một dock trong OBS thì tự tải lại bất cứ lúc nào. Giờ trang chỉ vẽ lại theo
// những gì server phát ra, nên nhật ký sống hết buổi live và hai cửa sổ mở cùng
// lúc thấy đúng một danh sách.

const logEl = document.getElementById("ctl-log");
const logEmptyEl = document.getElementById("ctl-log-empty");

// Trên ngưỡng này thì xoá dòng phải hỏi lại. Một combo lớn là tiền thật của một
// người xem thật, và nút × nằm sát ngón tay giữa lúc bận nhất.
const CONFIRM_OVER_DIAMONDS = 500;

// Mốc giá trị để đổi khung. Càng đắt càng nổi, để một món 10.000 💎 không trôi
// qua lẫn giữa hai chục đóa hoa hồng.
const TIERS = [
  { at: 10000, cls: "tier-3" },
  { at: 1000, cls: "tier-2" },
  { at: 100, cls: "tier-1" },
];

function tierClassOf(value) {
  if (value == null) return "";
  return (TIERS.find((t) => value >= t.at) || { cls: "" }).cls;
}

let logFilter = localStorage.getItem(STORE.logFilter) === "all" ? "all" : "gift";
let logEntries = []; // bản sao của danh sách trên server, mới nhất trước

// Một sự kiện quà có thể khớp nhiều luật, và một dòng gộp combo còn mang nhiều
// sự kiện — nên dòng sáng lên khi CÒN ÍT NHẤT MỘT clip của nó trên sóng. Phải
// đếm chứ không chỉ bật/tắt: clip đầu tiên kết thúc mà tắt đèn ngay thì dòng đó
// tối trong khi hiệu ứng thứ hai vẫn đang chạy.
const livePlays = new Map(); // eventId -> số clip đang phát

const EVENT_ICONS = {
  gift: "\u{1F381}",
  like: "❤️",
  follow: "➕",
  share: "\u{1F501}",
  subscribe: "⭐",
};
const EVENT_LABELS = {
  gift: "Quà",
  like: "Like",
  follow: "Follow",
  share: "Chia sẻ",
  subscribe: "Subscribe",
};

const clockOf = (ms) => new Date(ms).toLocaleTimeString("vi-VN");
const entryPlaying = (entry) => entry.eventIds.some((id) => (livePlays.get(id) || 0) > 0);
const nameOf = (entry) => entry.giftName || EVENT_LABELS[entry.type] || entry.type;

function visibleEntries() {
  return logFilter === "gift" ? logEntries.filter((e) => e.type === "gift") : logEntries;
}

// ---- Vẽ ----

const rowCache = new Map(); // id -> { el, sig }

function initialNode(entry) {
  const span = document.createElement("span");
  span.className = "ctl-log-initial";
  span.textContent = (entry.user || "?").trim().charAt(0).toUpperCase() || "?";
  return span;
}

function avatarNode(entry) {
  const box = document.createElement("span");
  box.className = "ctl-log-avatar";
  if (!entry.avatar) {
    box.appendChild(initialNode(entry));
    return box;
  }
  const img = document.createElement("img");
  img.src = entry.avatar;
  img.alt = "";
  img.loading = "lazy";
  // Link ảnh của TikTok có hạn, và dock trong OBS đôi khi chặn ảnh ngoài — hỏng
  // thì lùi về chữ cái đầu, vẫn tròn và vẫn thẳng hàng với các dòng khác.
  img.addEventListener("error", () => img.replaceWith(initialNode(entry)), { once: true });
  box.appendChild(img);
  return box;
}

function giftNode(entry) {
  const box = document.createElement("span");
  box.className = "ctl-log-gift";
  if (entry.type === "gift" && entry.giftImage) {
    const img = document.createElement("img");
    img.src = entry.giftImage;
    img.alt = "";
    img.loading = "lazy";
    img.addEventListener(
      "error",
      () => {
        const fallback = document.createElement("span");
        fallback.textContent = EVENT_ICONS.gift;
        img.replaceWith(fallback);
      },
      { once: true }
    );
    box.appendChild(img);
    return box;
  }
  const span = document.createElement("span");
  span.textContent = EVENT_ICONS[entry.type] || "•";
  box.appendChild(span);
  return box;
}

function buildRow(entry) {
  const row = document.createElement("div");
  row.dataset.id = String(entry.id);

  row.appendChild(avatarNode(entry));

  const name = document.createElement("span");
  name.className = "ctl-log-who";
  name.textContent = entry.user;
  name.title = entry.user;
  row.appendChild(name);

  row.appendChild(giftNode(entry));

  const count = document.createElement("span");
  count.className = "ctl-log-count";
  row.appendChild(count);

  const time = document.createElement("span");
  time.className = "ctl-log-time";
  row.appendChild(time);

  const x = document.createElement("button");
  x.type = "button";
  x.className = "ctl-log-x";
  x.textContent = "×";
  row.appendChild(x);

  return row;
}

function paintRow(row, entry) {
  const playing = entryPlaying(entry);
  const tier = tierClassOf(entry.value);
  row.className = `ctl-log-row${tier ? " " + tier : ""}${playing ? " is-playing" : ""}`;
  row.querySelector(".ctl-log-count").textContent = entry.count > 1 ? `×${entry.count}` : "";
  row.querySelector(".ctl-log-time").textContent = clockOf(entry.lastAt);

  // Tên quà và giá đi vào tooltip: cái ảnh là thứ nhận ra nhanh hơn hẳn một dòng
  // chữ, nhưng khi không chắc thì vẫn phải tra được.
  // Tooltip là chữ thuần, không nhúng được thẻ — nên viết ra chữ thay vì dùng
  // biểu tượng kim cương.
  const total =
    entry.value != null ? ` — tổng ${entry.value.toLocaleString("vi-VN")} kim cương` : "";
  row.querySelector(".ctl-log-gift").title =
    `${nameOf(entry)}${entry.count > 1 ? ` ×${entry.count}` : ""}${total}`;

  const x = row.querySelector(".ctl-log-x");
  // Cùng một nút ×, nhưng trên dòng đang phát nó là nút CẮT — hậu quả của hai cú
  // bấm đó khác nhau hẳn, nên nói ra trong tooltip.
  x.title = playing ? "Cắt hiệu ứng này và xoá dòng" : "Xoá dòng này";
}

function renderLog() {
  const rows = visibleEntries();
  logEmptyEl.classList.toggle("hidden", rows.length > 0);
  logEmptyEl.textContent = logFilter === "gift" ? "Chưa có quà." : "Chưa có sự kiện.";

  const seen = new Set();
  const wanted = [];
  for (const entry of rows) {
    seen.add(entry.id);
    let cached = rowCache.get(entry.id);
    if (!cached) {
      cached = { el: buildRow(entry), sig: null };
      rowCache.set(entry.id, cached);
    }
    const sig = `${entry.count}|${entry.lastAt}|${entry.value}|${entryPlaying(entry)}`;
    if (sig !== cached.sig) {
      paintRow(cached.el, entry);
      cached.sig = sig;
    }
    wanted.push(cached.el);
  }

  // Dọn dòng đã biến mất TRƯỚC khi xếp thứ tự, để bước xếp làm việc trên một
  // danh sách đã sạch và không phải bước qua xác chết.
  for (const [id, cached] of rowCache) {
    if (!seen.has(id)) {
      cached.el.remove();
      rowCache.delete(id);
    }
  }

  syncOrder(logEl, wanted);
}

// ---- Xoá ----

// Xoá một dòng đang phát nghĩa là "tôi không muốn thấy hiệu ứng của món quà này
// nữa" — nên nó phải rời khỏi sóng ngay, chứ không phát cho hết rồi mới thôi.
// Server biết dòng đó gồm những sự kiện nào, nên nó tự lo phần cắt.
async function removeEntry(entry) {
  if (entry.value != null && entry.value > CONFIRM_OVER_DIAMONDS) {
    const ok = await Deck.confirmDialog(
      `Xoá ${nameOf(entry)} ×${entry.count} — ${entry.value.toLocaleString("vi-VN")} kim cương của ` +
        `${entry.user}?` +
        (entryPlaying(entry) ? " Hiệu ứng đang phát sẽ bị cắt ngay." : ""),
      "Xoá"
    );
    if (!ok) return;
  }
  await fetch(`/api/controls/gift-log/${entry.id}`, { method: "DELETE" }).catch(() => {});
}

logEl.addEventListener("click", (e) => {
  const btn = e.target.closest(".ctl-log-x");
  if (!btn) return;
  const id = Number(btn.closest(".ctl-log-row").dataset.id);
  const entry = logEntries.find((x) => x.id === id);
  if (entry) removeEntry(entry);
});

document.getElementById("btn-log-clear").addEventListener("click", async () => {
  // Hỏi lại trước khi dọn. Nút này nằm sát mấy cái chip lọc, mà nó xoá sạch nhật
  // ký của MỌI cửa sổ — bấm nhầm một cái là mất hết những gì đã trôi qua, không
  // lấy lại được.
  //
  // Từ 19-09-2026 nó còn CẮT SẠCH SÓNG nữa, nên câu hỏi phải nói thẳng điều đó:
  // hiệu ứng đang chạy tắt ngay và mọi thứ đang xếp hàng bị bỏ. Đây là cửa thoát
  // hiểm cho lúc hàng đợi dài tới mức không còn bấm × từng dòng kịp nữa.
  // Nhật ký RỖNG thì vẫn bấm được, và đây mới là lần bấm quan trọng nhất.
  //
  // Hiệu ứng mồ côi — video còn nổ trong OBS trong khi bảng này không còn dòng
  // nào nói về nó (app vừa khởi động lại, hoặc socket của overlay vừa nối lại)
  // — chỉ còn đúng nút này để cắt. Bỏ về sớm ở đây nghĩa là người vận hành bấm
  // cái nút cuối cùng mà không có gì xảy ra, kể cả một lệnh gửi đi.
  //
  // Không hỏi lại khi rỗng: chẳng có dòng nhật ký nào để mất, việc duy nhất nó
  // làm là dọn sóng.
  const rows = logEntries.length;
  if (!rows) {
    await fetch("/api/controls/gift-log", { method: "DELETE" }).catch(() => {});
    return;
  }
  const playing = logEntries.filter(entryPlaying).length;
  const ok = await Deck.confirmDialog(
    `Xoá sạch ${rows} dòng nhật ký và dừng hẳn hiệu ứng?` +
      (playing ? ` ${playing} hiệu ứng đang chạy sẽ bị cắt ngay.` : "") +
      " Mọi hiệu ứng đang xếp hàng cũng bị bỏ.",
    "Xoá hết"
  );
  if (!ok) return;
  await fetch("/api/controls/gift-log", { method: "DELETE" }).catch(() => {});
});

function paintFilterChips() {
  document.querySelectorAll(".ctl-chip[data-filter]").forEach((chip) => {
    chip.classList.toggle("is-active", chip.dataset.filter === logFilter);
  });
}

document.querySelectorAll(".ctl-chip[data-filter]").forEach((chip) => {
  chip.addEventListener("click", () => {
    logFilter = chip.dataset.filter;
    localStorage.setItem(STORE.logFilter, logFilter);
    paintFilterChips();
    renderLog();
  });
});

// ---- Tin từ server ----

function applyLogState(state) {
  logEntries = Array.isArray(state?.entries) ? state.entries : [];
  livePlays.clear();
  for (const id of state?.activeEventIds || []) {
    livePlays.set(id, (livePlays.get(id) || 0) + 1);
  }
  renderLog();
}

// Một dòng mới, hoặc một dòng cũ vừa được cộng thêm combo.
Deck.socket.on("gift-log-entry", (entry) => {
  const index = logEntries.findIndex((e) => e.id === entry.id);
  if (index >= 0) logEntries[index] = entry;
  else logEntries.unshift(entry);
  renderLog();
});

Deck.socket.on("gift-log-remove", ({ id }) => {
  logEntries = logEntries.filter((e) => e.id !== id);
  renderLog();
});

Deck.socket.on("gift-log-clear", () => {
  logEntries = [];
  livePlays.clear();
  renderLog();
});

// Hiệu ứng của một sự kiện vừa lên sóng / vừa rời sóng. Mỗi ô Deck được bấm cũng
// bắn ra hai sự kiện này, nhưng chúng không mang eventId nên rơi ra ở đây.
Deck.socket.on("playback-activity", ({ eventId }) => {
  if (eventId == null) return;
  livePlays.set(eventId, (livePlays.get(eventId) || 0) + 1);
  renderLog();
});

Deck.socket.on("playback-stopped", ({ eventId }) => {
  if (eventId == null) return;
  const left = (livePlays.get(eventId) || 0) - 1;
  if (left > 0) livePlays.set(eventId, left);
  else livePlays.delete(eventId);
  renderLog();
});

// Mất socket rồi nối lại thì đã bỏ lỡ một khúc: nạp lại cả danh sách chứ không
// chắp vá từ chỗ dở dang.
Deck.socket.on("connect", () => {
  fetch("/api/controls/gift-log")
    .then((r) => r.json())
    .then(applyLogState)
    .catch(() => {});
});

// ---------- Tài khoản lấy dữ liệu ----------
// Tài khoản TikTok nằm trong hồ sơ Chrome riêng của app — mọi sự kiện quà đều
// đi qua phiên đăng nhập đó. Không phải tài khoản đăng nhập vào app.
//
// Từ 20-09-2026 nó KHÔNG còn là một cái nút trên bảng này nữa, chỉ còn là một
// dòng trong tooltip của trạng thái. Lý do: đăng xuất TikTok không phải việc
// người ta làm giữa buổi live, mà cái nút thì chiếm mất cả một hàng trên một
// bảng thường xuyên bị co còn một dải hẹp cạnh OBS. Nút đăng xuất vẫn nằm ở
// thanh bên của cửa sổ chính.
function ghiNhoTaiKhoan(info) {
  tenTaiKhoan = info?.loggedIn === true ? info.username || "đã đăng nhập" : null;
  veTooltipTrangThai();
}

// Đăng xuất từ thanh bên, hoặc từ một cửa sổ khác — tooltip phải theo ngay.
Deck.socket.on("account-state", ghiNhoTaiKhoan);

// ---------- Init ----------

dungBoChinhCo({
  grid,
  input: document.getElementById("tile-size"),
  nhoBtn: document.getElementById("btn-smaller"),
  toBtn: document.getElementById("btn-bigger"),
  khoa: STORE.tile,
  macDinh: 76,
});
dungBoChinhCo({
  grid: document.getElementById("sound-grid"),
  input: document.getElementById("sound-tile-size"),
  nhoBtn: document.getElementById("btn-sound-smaller"),
  toBtn: document.getElementById("btn-sound-bigger"),
  khoa: STORE.soundTile,
  macDinh: 76,
});
veTrangThai(null);
veTooltipTrangThai();
paintFilterChips();
renderLog();

// Bàn Music / Sound Effect. Nó tự lo lưới của mình; bảng này chỉ đưa cho nó
// mấy phần tử khung. Nút nhạc mang CHỮ ("Tạm dừng nhạc" / "Tiếp tục nhạc").
SoundBoard.init({
  grid: document.getElementById("sound-grid"),
  empty: document.getElementById("sound-empty"),
  stopAllBtn: document.getElementById("btn-sound-stop-all"),
  nhacBtn: document.getElementById("btn-nhac"),
  nhacCoChu: true,
});

(async function init() {
  await Deck.loadVideos();
  await Deck.loadChannels();
  await Deck.loadSlots();

  const controls = await fetch("/api/controls")
    .then((r) => r.json())
    .catch(() => null);
  if (controls) {
    paintPaused(controls.paused);
    paintEffectsMaster(controls.effectsEnabled);
    paintMaster(controls.masterVolume);
    ghiNhoTaiKhoan(controls.account);
  }

  // Nhật ký đi đường riêng: nó nặng (tới 400 dòng kèm ảnh) và chỉ cửa sổ này
  // cần, nên không nhét vào /api/controls mà mọi cửa sổ khác đều gọi.
  await fetch("/api/controls/gift-log")
    .then((r) => r.json())
    .then(applyLogState)
    .catch(() => {});

  window.appReady?.();
})();

// ---------- Chùa — sư phụ (08-11-2026) ----------
// Idol đang live bấm ngay ở đây: Đã làm cho lời hứa theo mốc công trình.
// Máy chủ đẩy "chua-su-phu" mỗi khi đổi; hỏi lại mỗi 15 giây cho số người tương tác.
const spSection = document.getElementById("chua-section");
const spCho = document.getElementById("su-phu-cho");
const spBao = document.getElementById("su-phu-bao");
let spHenBao = null;
function spNoi(chu) { spBao.textContent = chu; clearTimeout(spHenBao); spHenBao = setTimeout(() => { spHenBao = null; spVe(spCuoi); }, 5000); }
let spCuoi = null, spChoKey = '';
function spVe(v) {
  spCuoi = v;
  if (!v) return;
  spSection.classList.toggle("hidden", !v.dangChay);
  const cho = v.hua?.cho || [];
  const choKey = JSON.stringify(cho);
  if (choKey !== spChoKey) { spChoKey = choKey; spCho.replaceChildren(...cho.map((x) => {
    const d = document.createElement("div"); d.className = "su-phu-hua";
    const t = document.createElement("span"); t.textContent = "🔔 " + x.loi; t.title = `${x.loi} — ${x.ten}, nhờ ${x.nguoi || "ẩn danh"}`;
    const b = document.createElement("button"); b.type = "button"; b.textContent = "✓ Đã làm";
    b.addEventListener("click", async () => {
      b.disabled = true;
      const r = await fetch("/api/chua/xong-hua", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: x.id }) }).catch(() => null);
      if (!r || !r.ok) { b.disabled = false; spNoi("Chưa đánh dấu được — thử lại."); }
    });
    d.append(t, b); return d;
  })); }
  if (spHenBao) return;
  const tiep = v.hua?.tiep;
  spBao.textContent = tiep ? `Còn ${tiep.con.toLocaleString("vi-VN")} xu → ${tiep.loi}` : (cho.length ? "" : "Chưa có lời hứa nào sắp tới");
}
async function spHoi() { try { const r = await fetch("/api/chua/su-phu", { cache: "no-store" }); if (r.ok) spVe(await r.json()); } catch {} }
Deck.socket.on("chua-su-phu", spVe);
Deck.socket.on("connect", spHoi);
setInterval(() => { if (!document.hidden) spHoi(); }, 15000);
spHoi();
