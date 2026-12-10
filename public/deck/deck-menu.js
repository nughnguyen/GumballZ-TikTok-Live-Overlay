// Right-click menu + settings panel for one deck tile. Shared by the full page
// and the pad window so a tile behaves the same wherever it is shown.
window.DeckMenu = (function () {
  const MENU_ID = "slot-context-menu";

  function close() {
    const existing = document.getElementById(MENU_ID);
    if (!existing) return;
    existing.querySelectorAll("video").forEach((v) => {
      v.pause();
      v.removeAttribute("src");
      try {
        v.load();
      } catch {}
    });
    existing.remove();
  }

  function closeOnOutsideClick() {
    // Deferred so the click that opened the menu doesn't immediately close it.
    setTimeout(() => document.addEventListener("click", close, { once: true }), 0);
  }

  // The pad window can be small enough that a menu opened near its right or
  // bottom edge would hang outside it entirely.
  function place(el, x, y) {
    el.style.left = "0px";
    el.style.top = "0px";
    el.style.visibility = "hidden";
    document.body.appendChild(el);
    const { width, height } = el.getBoundingClientRect();
    const left = Math.max(4, Math.min(x, window.innerWidth - width - 4));
    const top = Math.max(4, Math.min(y, window.innerHeight - height - 4));
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.visibility = "";
  }

  function open(slot, x, y) {
    close();
    const menu = document.createElement("div");
    menu.id = MENU_ID;
    menu.className =
      "fixed z-50 bg-white text-slate-900 border border-slate-200 rounded-lg shadow-lg py-1 text-sm min-w-[190px]";
    // Naming a button and switching it to text live in ⚙️ Cài đặt: they are
    // things you tune while looking at the tile, not one-shot commands.
    menu.innerHTML = `
      <button type="button" class="menu-replace w-full text-left px-3 py-2 hover:bg-slate-50">🔄 ${
        slot.video_id ? "Đổi video" : "Chọn video"
      }</button>
      <button type="button" class="menu-settings w-full text-left px-3 py-2 hover:bg-slate-50">⚙️ Thiết lập</button>
      <button type="button" class="menu-delete w-full text-left px-3 py-2 text-red-600 hover:bg-red-50">🗑️ Xoá ô</button>
    `;
    menu.addEventListener("click", (e) => e.stopPropagation());
    place(menu, x, y);

    // Đổi video mở hộp chọn bằng ảnh (chon-video.js): tải mới từ máy hoặc lấy
    // trong thư viện. Menu này dùng chung cho /deck và Bảng điều khiển.
    menu.querySelector(".menu-replace").addEventListener("click", () => {
      close();
      if (window.ChonVideo) ChonVideo.mo(slot);
      else Deck.pickVideoFile((file) => Deck.uploadAndAssign(slot.id, file));
    });

    menu.querySelector(".menu-settings").addEventListener("click", () => openSettings(slot, x, y));
    menu.querySelector(".menu-delete").addEventListener("click", () => {
      close();
      Deck.deleteSlot(slot.id);
    });

    closeOnOutsideClick();
  }

  function openSettings(slot, x, y) {
    close();
    const isText = Deck.displayModeFor(slot) === "text";
    const thumbPercent = slot.thumbnail_percent ?? 80;
    const panel = document.createElement("div");
    panel.id = MENU_ID;
    panel.className =
      "fixed z-50 bg-white text-slate-900 border border-slate-200 rounded-lg shadow-lg p-3 text-sm w-60 max-h-[90vh] overflow-y-auto";
    // Ô chọn overlay: trước đây nằm ngay trên mặt ô ở trang Stream Deck. Mặt ô
    // giờ chỉ còn ảnh + nút Đổi video, nên nó vào đây — và nhờ vậy Bảng điều
    // khiển cũng đổi được overlay của một ô, việc trước đây chỉ làm được ở /deck.
    const kenhs = Deck.state.channels || [];
    const htmlKenh = kenhs.length
      ? `<label class="text-[11px] text-slate-500 block mb-1">Phát ở overlay</label>
         <select class="channel-select w-full border border-slate-300 rounded px-2 py-1 text-xs mb-3">
           ${slot.channel_id ? "" : `<option value="" disabled selected>— chọn overlay —</option>`}
           ${kenhs
             .map((c) => `<option value="${c.id}" ${c.id === slot.channel_id ? "selected" : ""}>${c.slug}</option>`)
             .join("")}
         </select>`
      : "";
    panel.innerHTML = `
      <p class="font-medium text-xs mb-2 text-slate-700">Thiết lập ô</p>

      ${htmlKenh}

      <label class="text-[11px] text-slate-500 block mb-1">Tên nút</label>
      <input type="text" maxlength="40" class="name-input w-full border border-slate-300 rounded px-2 py-1 text-xs"
             placeholder="${(slot.video_display_name || slot.video_original_name || "Trống").replace(/"/g, "&quot;")}" />
      <p class="text-[10px] text-slate-400 mt-0.5">Để trống = dùng tên video</p>

      <div class="mt-3">
        <label class="text-[11px] text-slate-500 block mb-1">Kiểu nút</label>
        <div class="grid grid-cols-2 gap-1">
          <button type="button" data-mode="thumbnail" class="btn-mode text-[10px] rounded px-1 py-1 border">🖼️ Thumbnail</button>
          <button type="button" data-mode="text" class="btn-mode text-[10px] rounded px-1 py-1 border">🔤 Chữ</button>
        </div>
      </div>

      <div class="mode-text-only mt-3 ${isText ? "" : "hidden"}">
        <label class="text-[11px] text-slate-500 block mb-1">Màu nút</label>
        <div class="grid grid-cols-8 gap-1">
          ${Object.entries(Deck.TILE_COLORS)
            .map(
              ([name, hex]) =>
                `<button type="button" data-color="${name}" class="btn-color h-5 rounded" style="background:${hex}" title="${name}"></button>`
            )
            .join("")}
        </div>
      </div>

      <div class="mode-thumb-only mt-3 ${isText ? "hidden" : ""}">
        <label class="text-[11px] text-slate-500">Khung hình đại diện: <span class="thumb-label">${thumbPercent}</span>% video</label>
        ${
          slot.video_filename
            ? `<div class="w-24 h-24 mx-auto bg-black rounded mt-1 overflow-hidden">
                 <video src="/uploads/${slot.video_filename}" class="thumb-preview w-full h-full ${Deck.cropClassFor(
                   slot
                 )}" muted preload="metadata"></video>
               </div>`
            : `<p class="text-[10px] text-slate-400 mt-1">Ô chưa có video</p>`
        }
        <input type="range" min="0" max="100" value="${thumbPercent}" class="thumb-range w-full" />

        <label class="text-[11px] text-slate-500 block mt-2">Khung vuông</label>
        <div class="grid grid-cols-3 gap-1 mt-1">
          ${[
            ["auto", "Tự động"],
            ["bottom", "Dưới"],
            ["center", "Giữa"],
            ["top", "Trên"],
            ["contain", "Đủ"],
          ]
            .map(
              ([value, text]) =>
                `<button type="button" data-crop="${value}" class="btn-crop text-[10px] rounded px-1 py-1 border">${text}</button>`
            )
            .join("")}
        </div>
      </div>

      <div class="mt-3 pt-3 border-t border-slate-100">
        <label class="text-[11px] text-slate-500">Âm lượng: <span class="volume-label">${slot.volume}</span>%</label>
        <input type="range" min="0" max="100" value="${slot.volume}" class="volume-range w-full" />
        <p class="text-[10px] text-slate-400 leading-snug">Riêng ô này. Âm lượng tổng trong Bảng điều khiển nhân thêm lên trên mức này.</p>
      </div>

      <div class="flex justify-end mt-3">
        <button type="button" class="btn-close-settings text-xs text-emerald-700 hover:underline">Xong</button>
      </div>
    `;
    panel.addEventListener("click", (e) => e.stopPropagation());
    place(panel, x, y);

    const ACTIVE = "border-emerald-500 bg-emerald-50 text-emerald-700";
    const IDLE = "border-slate-200 hover:bg-slate-50";
    const paintGroup = (selector, dataKey, current, base) => {
      panel.querySelectorAll(selector).forEach((btn) => {
        btn.className = `${base} ${btn.dataset[dataKey] === current ? ACTIVE : IDLE}`;
      });
    };

    // --- name ---
    // Debounced rather than saved on blur: text tiles repaint as you type, so
    // you can see the label land in the button before letting go.
    const nameInput = panel.querySelector(".name-input");
    nameInput.value = slot.label || "";
    let nameTimer;
    nameInput.addEventListener("input", () => {
      clearTimeout(nameTimer);
      nameTimer = setTimeout(() => Deck.patchSlot(slot.id, { label: nameInput.value }), 350);
    });

    // --- overlay ---
    const channelSelect = panel.querySelector(".channel-select");
    if (channelSelect) {
      channelSelect.addEventListener("change", () =>
        Deck.patchSlot(slot.id, { channel_id: Number(channelSelect.value) })
      );
    }

    // --- volume ---
    const range = panel.querySelector(".volume-range");
    const label = panel.querySelector(".volume-label");
    let volumeTimer;
    range.addEventListener("input", () => {
      label.textContent = range.value;
      clearTimeout(volumeTimer);
      volumeTimer = setTimeout(() => Deck.patchSlot(slot.id, { volume: Number(range.value) }), 250);
    });

    // --- display mode ---
    paintGroup(".btn-mode", "mode", Deck.displayModeFor(slot), "btn-mode text-[10px] rounded px-1 py-1 border");
    panel.querySelectorAll(".btn-mode").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const display_mode = btn.dataset.mode;
        paintGroup(".btn-mode", "mode", display_mode, "btn-mode text-[10px] rounded px-1 py-1 border");
        panel.querySelector(".mode-text-only").classList.toggle("hidden", display_mode !== "text");
        panel.querySelector(".mode-thumb-only").classList.toggle("hidden", display_mode === "text");
        await Deck.patchSlot(slot.id, { display_mode });
      });
    });

    // --- colour (text tiles) ---
    const paintColors = (current) => {
      panel.querySelectorAll(".btn-color").forEach((btn) => {
        btn.className = `btn-color h-5 rounded ${
          btn.dataset.color === current ? "ring-2 ring-offset-1 ring-slate-900" : ""
        }`;
      });
    };
    paintColors(slot.color || "slate");
    panel.querySelectorAll(".btn-color").forEach((btn) => {
      btn.addEventListener("click", async () => {
        paintColors(btn.dataset.color);
        await Deck.patchSlot(slot.id, { color: btn.dataset.color });
      });
    });

    // --- thumbnail frame ---
    const thumbRange = panel.querySelector(".thumb-range");
    const thumbLabel = panel.querySelector(".thumb-label");
    const thumbPreview = panel.querySelector(".thumb-preview");
    if (thumbRange) {
      const seekPreview = () => {
        if (thumbPreview && thumbPreview.duration && isFinite(thumbPreview.duration)) {
          thumbPreview.currentTime = thumbPreview.duration * (Number(thumbRange.value) / 100);
        }
      };
      if (thumbPreview) thumbPreview.addEventListener("loadedmetadata", seekPreview, { once: true });
      let thumbTimer;
      thumbRange.addEventListener("input", () => {
        thumbLabel.textContent = thumbRange.value;
        seekPreview();
        clearTimeout(thumbTimer);
        thumbTimer = setTimeout(
          () => Deck.patchSlot(slot.id, { thumbnail_percent: Number(thumbRange.value) }),
          300
        );
      });
    }

    paintGroup(
      ".btn-crop",
      "crop",
      slot.thumbnail_crop || "auto",
      "btn-crop text-[10px] rounded px-1 py-1 border"
    );
    panel.querySelectorAll(".btn-crop").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const thumbnail_crop = btn.dataset.crop;
        paintGroup(".btn-crop", "crop", thumbnail_crop, "btn-crop text-[10px] rounded px-1 py-1 border");
        if (thumbPreview) {
          thumbPreview.className = `thumb-preview w-full h-full ${Deck.CROP_CLASSES[thumbnail_crop]}`;
        }
        await Deck.patchSlot(slot.id, { thumbnail_crop });
      });
    });

    panel.querySelector(".btn-close-settings").addEventListener("click", close);
    closeOnOutsideClick();
  }

  return { open, close };
})();
