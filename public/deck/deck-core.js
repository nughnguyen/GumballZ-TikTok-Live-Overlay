// Shared brain for both Stream Deck views: the full page (/deck) and the
// floating pad window (/deck/pad.html). Both are live views of the same deck
// on the server, so state, server calls and the tile "face" live here and the
// views only decide layout and which editing controls they expose.
//
// The one rule that keeps the deck from blinking: nothing in here ever asks a
// view to rebuild everything. Playback changes emit "playing" (a class
// toggle), one edited slot emits "slot", and only an added/removed slot emits
// "slots". Re-creating a tile re-creates its <video>, which the browser
// re-fetches and re-seeks — that flash was the whole grid resetting on every
// button press.
window.Deck = (function () {
  const socket = io();

  const state = {
    videos: [],
    channels: [],
    slots: [],
    playing: new Set(),
    // Ô đã bấm nhưng server chưa xác nhận. Tách khỏi "playing" vì đây là trạng
    // thái của riêng máy này: hai cửa sổ deck cùng mở thì chỉ cửa sổ vừa bấm
    // mới nhấp nháy, không phải cả hai.
    pending: new Set(),
    activity: [], // { at, channelId, slotId, channelName, videoName, source, user, playing }
  };

  const listeners = {};
  function on(event, fn) {
    (listeners[event] = listeners[event] || []).push(fn);
  }
  function emit(event, payload) {
    (listeners[event] || []).forEach((fn) => fn(payload));
  }

  // ---------- Looks ----------

  // Tailwind classes that fit the frame into the square tile. "contain" shows
  // the whole frame (letterboxed); the others crop to a square anchored there.
  const CROP_CLASSES = {
    // "auto": trong lúc chưa đo xong vùng có hình thì hiện cả khung.
    auto: "object-contain",
    contain: "object-contain",
    top: "object-cover object-top",
    center: "object-cover object-center",
    bottom: "object-cover object-bottom",
  };
  const cropClassFor = (slot) => CROP_CLASSES[slot.thumbnail_crop] || CROP_CLASSES.bottom;

  // ---------- Khung "Tự động" ----------
  //
  // Clip hiệu ứng gần như luôn là khung DỌC 9:16 nền trong suốt, nhân vật nằm ở
  // đâu đó giữa khung. Cắt cứng một ô vuông ở đáy (mặc định cũ) thì với nửa số
  // clip ô chỉ còn một mảng đen. Ở đây đo vùng có hình (alpha) trên chính ảnh
  // đã chụp rồi phóng cho vùng đó vừa khít ô — ô hiện đúng cái nhân vật, to nhất
  // có thể. Clip nền đặc (không có chỗ trong suốt) thì cắt vuông ở giữa.
  const hopDaDo = new Map(); // src ảnh -> { dac } | { x, y, w, h, W, H }

  function doVungCoHinh(img) {
    if (hopDaDo.has(img.src)) return hopDaDo.get(img.src);
    const W = img.naturalWidth;
    const H = img.naturalHeight;
    let kq = { dac: true };
    try {
      // Đo trên bản thu nhỏ ~96px: đủ chính xác cho một ô vài trăm pixel, và
      // không tốn gì kể cả khi cả bàn deck vẽ lại một lúc.
      const k = Math.min(1, 96 / Math.max(W, H));
      const w = Math.max(1, Math.round(W * k));
      const h = Math.max(1, Math.round(H * k));
      const cv = document.createElement("canvas");
      cv.width = w;
      cv.height = h;
      const ctx = cv.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, w, h);
      const du = ctx.getImageData(0, 0, w, h).data;
      let x0 = w, y0 = h, x1 = -1, y1 = -1, dem = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (du[(y * w + x) * 4 + 3] > 24) {
            dem++;
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      // Gần như kín hình (clip nền đặc) hoặc trống trơn: không có gì để dò.
      if (x1 >= 0 && dem < w * h * 0.9) {
        kq = { x: x0 / k, y: y0 / k, w: (x1 - x0 + 1) / k, h: (y1 - y0 + 1) / k, W, H };
      }
    } catch {
      // canvas bị "bẩn" hay trình duyệt không cho đọc điểm ảnh — cắt giữa.
    }
    hopDaDo.set(img.src, kq);
    return kq;
  }

  function dungKhungTuDong(img) {
    const hop = doVungCoHinh(img);
    if (hop.dac) {
      img.className = "preview-thumb w-full h-full object-cover object-center";
      img.removeAttribute("style");
      return;
    }
    // Ô vuông bao lấy vùng có hình, chừa lề 10%. Không phóng quá tay: cạnh ô
    // ít nhất bằng 38% bề ngang khung, nếu không một đốm nhỏ sẽ thành ô vỡ hạt.
    const canh = Math.max(Math.max(hop.w, hop.h) * 1.2, hop.W * 0.38);
    const cx = hop.x + hop.w / 2;
    const cy = hop.y + hop.h / 2;
    img.className = "preview-thumb";
    img.style.cssText =
      `position:absolute;max-width:none;object-fit:fill;` +
      `width:${(hop.W / canh) * 100}%;height:${(hop.H / canh) * 100}%;` +
      `left:${(0.5 - cx / canh) * 100}%;top:${(0.5 - cy / canh) * 100}%;`;
  }

  // Pulled towards the brand ramp so a text tile sitting next to a thumbnail
  // still reads as part of the same product. Deep enough for white label text
  // to stay legible at the smallest pad size.
  const TILE_COLORS = {
    slate: "#2c2c33",
    emerald: "#0e7c5a",
    sky: "#1c7fd6",
    violet: "#6b4ce0",
    amber: "#c07818",
    rose: "#d63f74",
    teal: "#0f7a72",
    zinc: "#3a3d55",
  };
  const colorFor = (slot) => TILE_COLORS[slot.color] || TILE_COLORS.slate;
  const displayModeFor = (slot) => (slot.display_mode === "text" ? "text" : "thumbnail");
  // Nhãn tự đặt cho ô > tên hiển thị của video > tên tệp. Ba mức, và mức nào
  // cũng do người dùng đặt ra trước — nên đừng đảo thứ tự.
  const labelFor = (slot) =>
    slot.label || slot.video_display_name || slot.video_original_name || "Trống";

  // Everything that changes what a face looks like. Views compare this against
  // what they last painted and skip the DOM write when it is unchanged.
  function faceSignature(slot) {
    return [
      displayModeFor(slot),
      slot.video_filename || "",
      slot.thumbnail_percent,
      slot.thumbnail_crop,
      slot.label || "",
      slot.color || "",
    ].join("|");
  }

  // Paints the inside of a tile. `el` should be position:relative and clip its
  // overflow. Call only when faceSignature() changed.
  function paintFace(el, slot) {
    el.innerHTML = "";
    el.style.background = "";

    if (displayModeFor(slot) === "text") {
      const span = document.createElement("span");
      span.className =
        "absolute inset-0 flex items-center justify-center px-1 text-center font-semibold text-white leading-tight";
      span.style.fontSize = "var(--tile-font, 12px)";
      span.style.wordBreak = "break-word";
      span.textContent = labelFor(slot);
      el.style.background = colorFor(slot);
      el.appendChild(span);
      return;
    }

    if (!slot.video_filename) {
      const empty = document.createElement("span");
      empty.className =
        "absolute inset-0 flex flex-col items-center justify-center gap-0.5 text-slate-400";
      empty.innerHTML = `<span class="leading-none" style="font-size:calc(var(--tile-font, 12px) * 2)">+</span>`;
      el.appendChild(empty);
      return;
    }

    // Chờ tải: một ô sáng chạy qua chạy lại.
    //
    // Clip hiệu ứng nặng 50–60MB, và trước khi tua được tới khung hình đại diện
    // thì ô chỉ là một mảng trống. Cả lưới trống trơn vài giây lúc mở bảng trông
    // y như app hỏng, nên chỗ đó phải nói được rằng nó đang bận.
    const loading = document.createElement("span");
    loading.className = "tile-loading";
    el.appendChild(loading);

    // <img> chứ không phải <video>. Xem shared/thumbs.js: một bàn deck 30 ô từng
    // nghĩa là 30 bộ giải mã video sống suốt buổi live, chỉ để đứng yên ở một
    // khung hình. Giờ khung hình đó được chụp một lần rồi cất, ô chỉ còn là ảnh.
    const img = document.createElement("img");
    img.className = `preview-thumb w-full h-full ${cropClassFor(slot)}`;
    img.alt = "";
    img.draggable = false;
    el.appendChild(img);

    if (slot.thumbnail_crop === "auto") {
      img.addEventListener("load", () => dungKhungTuDong(img), { once: true });
    }
    Thumbs.get(slot.video_filename, slot.thumbnail_percent ?? 80).then((url) => {
      // Ô có thể đã được vẽ lại (đổi video, đổi mốc tua) trong lúc chờ chụp —
      // lúc đó img cũ không còn trong DOM và kết quả này là của ô đã cũ.
      if (!img.isConnected) return;
      if (url) img.src = url;
      loading.remove();
    });

    const hover = document.createElement("span");
    hover.className = "tile-hover absolute inset-0 transition bg-black/0 group-hover:bg-black/25";
    el.appendChild(hover);
  }

  // ---------- Server ----------

  async function loadVideos() {
    state.videos = await fetch("/api/videos").then((r) => r.json());
  }

  // Chỉ overlay Stream Deck. Ô bấm tay không được trỏ vào overlay hiệu ứng —
  // đó là lớp khác trong OBS, và trộn vào thì quà tự động lại cắt mất video vừa
  // bấm, đúng thứ mà việc tách hai loại sinh ra để tránh.
  async function loadChannels() {
    state.channels = await fetch("/api/channels?kind=deck").then((r) => r.json());
  }

  async function loadSlots() {
    state.slots = await fetch("/api/deck").then((r) => r.json());
    // Re-seed from the server's authoritative view so a reload (or a play
    // triggered from another window) shows the right "đang phát" highlight.
    state.playing.clear();
    state.pending.clear();
    state.slots.forEach((s) => {
      if (s.is_playing) state.playing.add(s.id);
    });
    emit("slots");
    emit("playing");
  }

  // Writes one or more fields of a slot and patches the local cache in place,
  // so only that tile is repainted.
  async function patchSlot(id, patch) {
    const res = await fetch(`/api/deck/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      thongBao((await res.json().catch(() => ({}))).error || "Không lưu được");
      return null;
    }
    const updated = await res.json();
    const index = state.slots.findIndex((s) => s.id === updated.id);
    if (index >= 0) {
      state.slots[index] = { ...state.slots[index], ...updated };
      emit("slot", state.slots[index]);
      return state.slots[index];
    }
    return updated;
  }

  // Tạo ô mới rồi mở luôn hộp chọn video — cùng lý do với ô âm thanh, xem
  // themO() trong sound-board.js. Trả về ô vừa tạo cho chỗ nào cần dùng tiếp.
  async function createSlot({ chonFileLuon = true } = {}) {
    const res = await fetch("/api/deck", { method: "POST" }).catch(() => null);
    const slot = res && res.ok ? await res.json().catch(() => null) : null;
    await loadSlots();
    if (chonFileLuon && slot?.id) {
      // Hộp chọn (tải mới từ máy HOẶC lấy trong thư viện) thay cho hộp chọn file
      // của hệ điều hành — thư viện đã có sẵn clip thì khỏi phải đi tìm file.
      if (window.ChonVideo) window.ChonVideo.mo(slot);
      else pickVideoFile((file) => uploadAndAssign(slot.id, file));
    }
    return slot;
  }

  async function deleteSlot(id) {
    if (!(await confirmDialog("Xoá ô này?"))) return;
    await fetch(`/api/deck/${id}`, { method: "DELETE" });
    await loadSlots();
  }

  async function toggle(slotId) {
    // Bấm hai lần liên tiếp lúc lệnh đầu chưa xong sẽ gửi hai lệnh trái ngược
    // nhau, nên bỏ qua lần bấm sau.
    if (state.pending.has(slotId)) return;

    const action = state.playing.has(slotId) ? "stop" : "play";

    // Đánh dấu trước khi gọi mạng. Trước đây nút đứng im cho tới khi video thật
    // sự chạy, nên người dùng tưởng bấm hụt rồi bấm lại — lần bấm thứ hai bị
    // hiểu thành "dừng", hoặc xếp thêm một lượt phát trùng.
    state.pending.add(slotId);
    emit("playing");

    try {
      const res = await fetch(`/api/deck/${slotId}/${action}`, { method: "POST" });
      if (!res.ok) thongBao((await res.json().catch(() => ({}))).error || "Không thực hiện được");
    } catch {
      thongBao("Mất kết nối tới server");
    } finally {
      state.pending.delete(slotId);
      emit("playing");
    }
  }

  async function uploadAndAssign(slotId, file, onStatus) {
    if (!file.type.startsWith("video/")) {
      thongBao("Chỉ nhận file video");
      return;
    }
    if (onStatus) onStatus("Đang tải...");
    const formData = new FormData();
    formData.append("video", file);
    try {
      const res = await fetch("/api/videos", { method: "POST", body: formData });
      if (!res.ok) {
        thongBao((await res.json().catch(() => ({}))).error || "Tải lên thất bại");
        return;
      }
      const video = await res.json();
      // Clip này đã có trong thư viện (giống từng byte) — server không lưu bản
      // sao mà trả lại dòng cũ. Nói ra, để người dùng lần sau chọn thẳng trong
      // thư viện thay vì tải lại.
      if (video.trung) {
        const ten = (video.display_name || "").trim() || video.original_name;
        thongBao(`Video này đã có trong thư viện (“${ten}”) — dùng luôn bản có sẵn, không lưu thêm bản sao.`);
      }
      await patchSlot(slotId, { video_id: video.id });
      await loadVideos();
      await loadSlots();
    } catch {
      thongBao("Tải lên thất bại");
      await loadSlots();
    } finally {
      if (onStatus) onStatus(null);
    }
  }

  function pickVideoFile(onPicked) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "video/*";
    input.addEventListener("change", () => {
      if (input.files[0]) onPicked(input.files[0]);
    });
    input.click();
  }

  // ---------- Live updates ----------

  function sourceLabelFor(source) {
    if (source === "deck") return "Stream Deck";
    if (source === "test") return "Test";
    return `TikTok ${source}`;
  }

  // A channel only ever plays one item, so a new activity on a channel means
  // any other slot/log entry that thought it was playing on it is done.
  function clearPlayingOnChannel(channelId) {
    for (const id of [...state.playing]) {
      const slot = state.slots.find((s) => s.id === id);
      if (slot && slot.channel_id === channelId) state.playing.delete(id);
    }
    state.activity.forEach((e) => {
      if (e.channelId === channelId) e.playing = false;
    });
  }

  socket.on("playback-activity", (entry) => {
    clearPlayingOnChannel(entry.channelId);
    state.activity.unshift({ ...entry, playing: true });
    if (state.activity.length > 50) state.activity.length = 50;
    if (entry.slotId) state.playing.add(entry.slotId);
    emit("activity");
    emit("playing");
  });

  socket.on("playback-stopped", ({ channelId }) => {
    clearPlayingOnChannel(channelId);
    emit("activity");
    emit("playing");
  });

  // Someone edited the deck — here, in a pad window, or in another browser.
  socket.on("deck-changed", () => loadSlots());

  // ---------- Dialogs ----------
  // Native window.confirm()/prompt() are unreliable in some embedded/webview
  // contexts (silently blocked, no dialog ever shown), and never appear in a
  // popup window that has focus elsewhere.

  function modal(buildBody) {
    return new Promise((resolve) => {
      const overlay = document.createElement("div");
      overlay.className = "gumballz-lop-mo fixed inset-0 z-[100] flex items-center justify-center p-4";
      const box = document.createElement("div");
      // max-w-full: Bảng điều khiển có thể bị co còn 300px khi dán vào dock của
      // OBS, và một hộp thoại rộng 288px cộng lề sẽ tràn ra ngoài mép cửa sổ.
      box.className = "gumballz-popup bg-white text-slate-900 rounded-lg shadow-xl p-4 w-72 max-w-full text-sm";
      overlay.appendChild(box);
      const finish = (result) => {
        overlay.remove();
        resolve(result);
      };
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) finish(null);
      });
      buildBody(box, finish);
      document.body.appendChild(overlay);
    });
  }

  function confirmDialog(message, okText = "Xoá") {
    return modal((box, finish) => {
      box.innerHTML = `
        <p class="text-slate-700 mb-4"></p>
        <div class="flex justify-end gap-2">
          <button type="button" class="btn-cancel h-8 px-3 rounded-md border border-slate-300 text-xs hover:bg-slate-50">Huỷ</button>
          <button type="button" class="btn-ok h-8 px-3 rounded-md bg-red-600 text-white text-xs hover:bg-red-700"></button>
        </div>`;
      box.querySelector("p").textContent = message;
      box.querySelector(".btn-ok").textContent = okText;
      box.querySelector(".btn-cancel").addEventListener("click", () => finish(false));
      box.querySelector(".btn-ok").addEventListener("click", () => finish(true));
    }).then((result) => result === true);
  }

  function promptDialog(message, initial = "") {
    return modal((box, finish) => {
      box.innerHTML = `
        <p class="text-slate-700 mb-2 text-xs"></p>
        <input type="text" maxlength="40" class="dlg-input w-full border border-slate-300 rounded-md px-2 py-1.5 text-sm" />
        <div class="flex justify-end gap-2 mt-3">
          <button type="button" class="btn-cancel h-8 px-3 rounded-md border border-slate-300 text-xs hover:bg-slate-50">Huỷ</button>
          <button type="button" class="btn-ok h-8 px-3 rounded-md bg-emerald-600 text-white text-xs hover:bg-emerald-700">Lưu</button>
        </div>`;
      box.querySelector("p").textContent = message;
      const input = box.querySelector(".dlg-input");
      input.value = initial;
      box.querySelector(".btn-cancel").addEventListener("click", () => finish(null));
      box.querySelector(".btn-ok").addEventListener("click", () => finish(input.value));
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") finish(input.value);
        if (e.key === "Escape") finish(null);
      });
      setTimeout(() => input.focus(), 0);
    });
  }

  return {
    socket,
    state,
    on,
    emit,
    CROP_CLASSES,
    TILE_COLORS,
    cropClassFor,
    khungTuDong: dungKhungTuDong,
    colorFor,
    displayModeFor,
    labelFor,
    faceSignature,
    paintFace,
    sourceLabelFor,
    loadVideos,
    loadChannels,
    loadSlots,
    patchSlot,
    createSlot,
    deleteSlot,
    toggle,
    uploadAndAssign,
    pickVideoFile,
    confirmDialog,
    promptDialog,
  };
})();

// Kéo ô trong cùng bàn để hoán đổi; drop file vẫn đi qua bộ tải file cũ.
window.GumballZTileSwap = (() => {
 let active=null;
 return function bind(el,group,id,reload) {
  el.draggable=true;el.dataset.slotId=id;el.dataset.swapGroup=group;
  let suppressUntil=0;
  el.addEventListener('click',e=>{if(Date.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
  el.addEventListener('dragstart',e=>{
   if(e.target.closest('input,select,textarea'))return e.preventDefault();
   active={group,id};e.dataTransfer.effectAllowed='move';
   e.dataTransfer.setData('application/x-gumballz-slot',JSON.stringify(active));
   el.dataset.dragging='true';suppressUntil=Date.now()+1000;
  });
  el.addEventListener('dragover',e=>{
   if(!active)return;
   e.preventDefault();e.stopImmediatePropagation();
   e.dataTransfer.dropEffect=active.group===group?'move':'none';
   if(active.group===group&&active.id!==id)el.dataset.dropTarget='true';
  },true);
  el.addEventListener('dragleave',e=>{if(!el.contains(e.relatedTarget))delete el.dataset.dropTarget;});
  el.addEventListener('drop',async e=>{
   if(!active)return;
   const source=active;active=null;e.preventDefault();e.stopImmediatePropagation();
   delete el.dataset.dropTarget;suppressUntil=Date.now()+500;
   if(source.group!==group||source.id===id)return;
   try{
    const r=await fetch('/api/'+group+'/swap',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({from:source.id,to:id})});
    if(!r.ok)throw Error((await r.json()).error||'Không đổi được vị trí');
    await reload();
   }catch(err){thongBao(err.message);}
  },true);
  el.addEventListener('dragend',()=>{
   active=null;suppressUntil=Date.now()+500;
   document.querySelectorAll('[data-dragging],[data-drop-target]').forEach(n=>{delete n.dataset.dragging;delete n.dataset.dropTarget;});
  });
 };
})();
