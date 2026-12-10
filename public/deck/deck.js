// Full Stream Deck page. Tiles are built once and then patched in place —
// see deck-core.js for why re-rendering the grid is what made the page blink.
const grid = document.getElementById("deck-grid");
const logEl = document.getElementById("activity-log");
const cards = new Map(); // slot id -> { card, face, faceSig, optionsSig, ... }

const addBtn = document.createElement("button");
addBtn.type = "button";
addBtn.className = "deck-add aspect-square rounded-2xl flex items-center justify-center text-3xl";
addBtn.textContent = "+";
addBtn.title = "Thêm ô";
addBtn.addEventListener("click", () => Deck.createSlot());

// Moves `node` to `index` only if it isn't already there. Blindly re-appending
// every tile would re-insert its <video> on every update.
function placeAt(parent, node, index) {
  const current = parent.children[index];
  if (current !== node) parent.insertBefore(node, current || null);
}

// Kept as one string because setPlaying() rewrites the whole className to
// toggle the playing ring, and the base has to survive that.
const DECK_CARD_BASE = "deck-card relative aspect-square overflow-hidden rounded-2xl";

function buildCard(slot) {
  const card = document.createElement("div");
  card.className = DECK_CARD_BASE;
  // Ảnh chiếm TRỌN ô; ngoài mặt chỉ còn một nút nhỏ "Đổi video" ở đáy.
  //
  // Bản trước (tới 28-09-2026) đè cả một mảng điều khiển lên nửa dưới ảnh — tên,
  // ô chọn video dạng danh sách chữ, ô chọn overlay, nút Xoá — kèm lớp làm mờ,
  // nên ô nào cũng chỉ còn thấy được một mẩu ảnh mờ mờ. Giờ:
  //   • đổi video: nút ở đáy → hộp chọn bằng ẢNH (chon-video.js), tải mới từ
  //     máy hoặc lấy trong thư viện;
  //   • Thiết lập (tên, kiểu nút, khung hình, âm lượng, overlay) và Xoá: chuột
  //     phải — CÙNG một menu với Bảng điều khiển (deck-menu.js);
  //   • tên ô: tooltip.
  card.innerHTML = `
    <button type="button" class="btn-face deck-face absolute inset-0 overflow-hidden bg-black"></button>
    <button type="button" class="deck-doi" title="Đổi video: tải mới từ máy hoặc chọn trong thư viện">
      ${gumballzIcon("refresh")}<span class="deck-doi-chu">Đổi video</span>
    </button>`;

  const entry = {
    card,
    face: card.querySelector(".btn-face"),
    doiBtn: card.querySelector(".deck-doi"),
    faceSig: null,
    slotId: slot.id,
  };

  const hienTai = () => Deck.state.slots.find((s) => s.id === entry.slotId);

  entry.face.addEventListener("click", () => {
    const current = hienTai();
    if (!current) return;
    if (!current.video_id) {
      ChonVideo.mo(current);
      return;
    }
    Deck.toggle(entry.slotId);
  });

  entry.doiBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const current = hienTai();
    if (current) ChonVideo.mo(current);
  });

  // Chuột phải ở BẤT CỨ đâu trên ô (kể cả trên nút Đổi video) đều mở menu.
  card.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    const current = hienTai();
    if (current) DeckMenu.open(current, e.clientX, e.clientY);
  });

  card.addEventListener("dragover", (e) => {
    e.preventDefault();
    entry.face.classList.add("ring-2", "ring-emerald-400");
  });
  card.addEventListener("dragleave", (e) => {
    if (!card.contains(e.relatedTarget)) entry.face.classList.remove("ring-2", "ring-emerald-400");
  });
  card.addEventListener("drop", (e) => {
    e.preventDefault();
    entry.face.classList.remove("ring-2", "ring-emerald-400");
    const file = e.dataTransfer.files[0];
    if (file) Deck.uploadAndAssign(entry.slotId, file);
  });

  GumballZTileSwap(card,"deck",slot.id,Deck.loadSlots);
  return entry;
}

function updateCard(entry, slot) {
  const faceSig = Deck.faceSignature(slot);
  if (faceSig !== entry.faceSig) {
    Deck.paintFace(entry.face, slot);
    entry.faceSig = faceSig;
  }

  const name = Deck.labelFor(slot);
  const kenh = Deck.state.channels.find((c) => c.id === slot.channel_id);
  entry.card.title = slot.video_id
    ? `${name}${kenh ? " · phát ở " + kenh.slug : ""}\nBấm để phát · chuột phải: Thiết lập / Xoá`
    : "Ô trống — bấm để chọn video";
  entry.face.setAttribute("aria-label", name);
  const chu = slot.video_id ? "Đổi video" : "Chọn video";
  const nhan = entry.doiBtn.querySelector(".deck-doi-chu");
  if (nhan.textContent !== chu) nhan.textContent = chu;
  entry.doiBtn.classList.toggle("la-trong", !slot.video_id);

  setPlaying(entry, Deck.state.playing.has(slot.id));
}

function setPlaying(entry, isPlaying) {
  const isPending = Deck.state.pending.has(entry.slotId);
  entry.card.className =
    `${DECK_CARD_BASE}${isPlaying ? " is-playing" : ""}${isPending ? " is-pending" : ""}`;
  const hover = entry.face.querySelector(".tile-hover");
  if (hover) {
    hover.className = `tile-hover absolute inset-0 transition ${
      isPlaying ? "bg-black/20" : "bg-black/0 group-hover:bg-black/25"
    }`;
  }
}

function syncGrid() {
  const seen = new Set();
  Deck.state.slots.forEach((slot, index) => {
    seen.add(slot.id);
    let entry = cards.get(slot.id);
    if (!entry) {
      entry = buildCard(slot);
      cards.set(slot.id, entry);
    }
    updateCard(entry, slot);
    placeAt(grid, entry.card, index);
  });
  for (const [id, entry] of cards) {
    if (!seen.has(id)) {
      entry.card.remove();
      cards.delete(id);
    }
  }
  placeAt(grid, addBtn, Deck.state.slots.length);
}

function syncPlaying() {
  for (const [id, entry] of cards) setPlaying(entry, Deck.state.playing.has(id));
}

function renderActivityLog() {
  if (Deck.state.activity.length === 0) {
    logEl.innerHTML = `<p class="px-1 text-xs" style="color: var(--tt-text-dim)">Chưa có video nào được phát.</p>`;
    return;
  }
  logEl.innerHTML = Deck.state.activity
    .map((e) => {
      const time = new Date(e.at).toLocaleTimeString("vi-VN");
      return `
        <div class="tt-chip pop${e.playing ? " tt-chip-live" : ""}" style="width: 100%">
          <span class="tt-log-icon">${e.playing ? "\u25B6\uFE0F" : "\u{1F3AC}"}</span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-xs font-semibold" title="${e.videoName}">${e.videoName}</p>
            <p class="truncate text-[10px]" style="color: var(--tt-text-dim)">${e.channelName} · ${Deck.sourceLabelFor(
              e.source
            )} · ${time}</p>
          </div>
          ${
            e.playing
              ? `<span class="tt-live-tag shrink-0">Đang phát</span>`
              : ""
          }
        </div>`;
    })
    .join("");
}

// Hai nút "URL cho OBS dock" và "Mở Bảng điều khiển" ở đầu trang đã bỏ
// (28-09-2026, theo yêu cầu chủ). Bảng điều khiển mở ở thanh bên; URL dock
// chép ở menu khay ("Chép URL Bảng điều khiển (OBS dock)").

// ---------- URL overlay Stream Deck ----------
// Cùng dữ liệu mà lưới ô ở trên đang dùng (Deck.state.channels đã lọc kind=deck),
// nên thêm hay xoá một overlay là mấy cái select trong từng ô cập nhật theo ngay.

const channelListEl = document.getElementById("channel-list-deck");

// Bao nhiêu cửa sổ đang mở mỗi overlay, và cửa sổ đó là ai.
//
// Hai cửa sổ cùng mở một overlay = mỗi video phát hai lần, hình chồng hình và
// tiếng chồng tiếng. Từ trong OBS thì hai Browser Source giống hệt nhau, nên
// không có cách nào tự nhận ra — app phải nói.
const soCuaSoDeck = new Map();
const aiMoDeck = new Map();

function veSoCuaSoDeck(channelId) {
  const o = channelListEl.querySelector(`[data-so-cua-so="${channelId}"]`);
  if (!o) return;
  const n = soCuaSoDeck.get(Number(channelId)) ?? 0;
  o.hidden = n === 0;
  o.textContent = n === 1 ? "1 cửa sổ đang mở" : `${n} cửa sổ đang mở`;
  o.className = `badge shrink-0 ${n > 1 ? "badge-warn" : "badge-ok"}`;

  const ds = aiMoDeck.get(Number(channelId)) || [];
  const ke = ds.map((x, i) => `  ${i + 1}. ${x.ten}${x.ip ? " · " + x.ip : ""}`).join("\n");
  o.title =
    n > 1
      ? "Cùng một overlay đang mở ở nhiều nơi. Mỗi video phát bấy nhiêu lần, hình và tiếng chồng lên nhau.\n\n" +
        ke +
        "\n\nHai OBS = một Browser Source bị nhân đôi (hoặc nằm ở hai cảnh, OBS giữ nguồn sống cả ở cảnh đang ẩn — bật 'Shutdown source when not visible')."
      : n === 1
        ? "Overlay này đang mở ở một nơi:\n" + ke
        : "";
}

Deck.socket.on("overlay-listeners", ({ channelId, count, danhSach }) => {
  soCuaSoDeck.set(Number(channelId), Number(count) || 0);
  aiMoDeck.set(Number(channelId), Array.isArray(danhSach) ? danhSach : []);
  veSoCuaSoDeck(channelId);
});

// ".live" ở cuối: xem chú thích cùng tên trong admin/app.js.
function channelUrl(channel) {
  return `${location.origin}/gumballz/${channel.slug}.live`;
}

function renderChannelList() {
  const channels = Deck.state.channels;
  channelListEl.innerHTML = "";
  channels.forEach((channel) => {
    const url = channelUrl(channel);
    const row = document.createElement("div");
    row.className = "channel-url-row flex items-center gap-2";
    row.innerHTML = `
      <span class="badge badge-neutral shrink-0" style="height:26px; font-family: ui-monospace, monospace">${channel.slug}</span>
      <span class="badge badge-neutral shrink-0" data-so-cua-so="${channel.id}" hidden></span>
      <input readonly value="${url}" class="input min-w-0 flex-1" style="font-family: ui-monospace, monospace; font-size: 12px" />
      <button data-url="${url}" class="btn-copy-channel btn btn-primary btn-sm">${gumballzIcon("copy")}Sao chép</button>
      <button data-id="${channel.id}" class="btn-delete-channel btn btn-danger btn-sm" ${
        channels.length <= 1 ? "disabled" : ""
      }>${gumballzIcon("delete")}Xoá</button>`;
    channelListEl.appendChild(row);
    veSoCuaSoDeck(channel.id);
  });

  channelListEl.querySelectorAll(".btn-copy-channel").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await navigator.clipboard.writeText(btn.dataset.url).catch(() => {});
      const original = btn.innerHTML;
      btn.textContent = "✓ Đã chép";
      setTimeout(() => (btn.innerHTML = original), 1400);
    });
  });
  channelListEl.querySelectorAll(".btn-delete-channel").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!(await Deck.confirmDialog("Xoá overlay này? Ô nào đang dùng nó sẽ chuyển sang overlay đầu tiên còn lại."))) return;
      const res = await fetch(`/api/channels/${btn.dataset.id}`, { method: "DELETE" });
      if (!res.ok) return thongBao((await res.json()).error || "Không xoá được");
      await reloadChannels();
    });
  });
}

async function reloadChannels() {
  await Deck.loadChannels();
  renderChannelList();
  await Deck.loadSlots();
}

document.getElementById("btn-new-deck-channel").addEventListener("click", async () => {
  const name = await Deck.promptDialog("Tên overlay mới:", `Video ${Deck.state.channels.length + 1}`);
  if (!name) return;
  const res = await fetch("/api/channels", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, kind: "deck" }),
  });
  if (!res.ok) return thongBao((await res.json().catch(() => ({}))).error || "Không thêm được overlay");
  await reloadChannels();
});

Deck.on("slots", syncGrid);
Deck.on("slot", (slot) => {
  const entry = cards.get(slot.id);
  if (entry) updateCard(entry, slot);
});
Deck.on("playing", syncPlaying);
Deck.on("activity", renderActivityLog);

// Bàn Music / Sound Effect. Trang này không có khoá và không có chế độ sửa —
// chuột phải luôn mở được menu — nên hai công tắc đó để nguyên mặc định.
SoundBoard.init({
  grid: document.getElementById("sound-grid"),
  stopAllBtn: document.getElementById("btn-sound-stop-all"),
  nhacBtn: document.getElementById("btn-nhac"),
  nhacCoChu: true,
});

(async function init() {
  await Deck.loadVideos();
  await Deck.loadChannels();
  renderChannelList();
  await Deck.loadSlots();
  window.appReady?.();
})();
