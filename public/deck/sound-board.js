// Bàn SFX / Music, dùng chung cho trang Stream Deck (/deck) và Bảng điều khiển
// (/deck/pad.html).
//
// Mỗi ô có LOẠI (28-09-2026), dán nhãn ở góc trên của ô:
//   • SFX   — bấm lại lúc đang kêu là phát lại từ đầu; không có vòng lặp.
//   • Music — có vòng lặp; bấm lại là tắt hẳn. Tạm dừng / tiếp tục mọi nhạc
//             là MỘT nút icon giữa dòng tiêu đề (host.nhacBtn) — xem
//             batTatNhac trong trigger-engine.js.
//
// Vì sao tách khỏi deck-core.js chứ không thêm vào đó: ô Deck và ô âm thanh chỉ
// giống nhau ở chỗ đều là ô vuông bấm được. Bên kia có hàng đợi, có ảnh đại
// diện chụp từ clip, có "bấm ô này là cắt ô kia trên cùng overlay". Bên này
// không có gì trong ba thứ đó, và nhiều ô kêu cùng lúc là chuyện bình thường.
// Gộp vào một chỗ thì mỗi hàm lại phải hỏi "đang là loại nào" trước khi làm gì.
//
// Hai trang chủ nhà tự dựng phần khung (tiêu đề, nút) theo phong cách của mình
// rồi đưa các phần tử đó vào đây; module này chỉ lo lưới ô, menu và việc gọi
// server. Nhờ vậy bảng nằm trong thẻ .card của trang Deck và trong .ctl-block
// của Bảng điều khiển mà không cần hai bộ mã.
window.SoundBoard = (function () {
  const socket = Deck.socket;

  const state = {
    slots: [],
    playing: new Set(),
    paused: new Set(), // ô Music đang tạm dừng
    nhac: null, // "keu" | "dung" | null — cho nút chung tạm dừng / tiếp tục nhạc
    // Ô vừa bấm mà server chưa trả lời. Của riêng cửa sổ này, giống hệt lý do ở
    // deck-core: hai bảng cùng mở thì chỉ bảng vừa bấm mới nhấp nháy.
    pending: new Set(),
  };

  let host = null; // { grid, empty, addBtn, stopAllBtn, isEditing }
  const tiles = new Map(); // slotId -> { el, sig }

  const MENU_ID = "sound-context-menu";

  // ---------- Nhìn ----------

  const colorFor = (slot) => Deck.TILE_COLORS[slot.color] || Deck.TILE_COLORS.violet;

  // Nhãn tự đặt > tên hiển thị của file > tên tệp. Cùng thứ tự với ô Deck, vì
  // cùng một lý do: mức nào cũng do người dùng đặt ra trước.
  const labelFor = (slot) =>
    slot.label || slot.sound_display_name || slot.sound_original_name || "Chọn file…";

  // Mọi thứ làm mặt ô đổi. Trùng chữ ký thì không đụng vào DOM.
  const laMusic = (slot) => slot.loai === "music";
  const signature = (slot) =>
    [slot.sound_filename || "", slot.label || "", slot.color || "", slot.lap ? 1 : 0, slot.loai || "sfx"].join("|");

  // Biểu tượng đứng CỐ ĐỊNH ở góc trên-trái, cỡ cố định; chữ chiếm trọn ô và
  // căn giữa y hệt ô video dạng chữ.
  //
  // Trước đây biểu tượng nằm trong một cột căn giữa cùng với cái tên, và nó to
  // theo cỡ chữ của ô (1.35 lần). Hậu quả: tên dài một dòng hay ba dòng thì đẩy
  // cái loa lên xuống mỗi ô một kiểu, nhìn cả lưới thấy lô nhô — mà cái loa thì
  // chiếm mất khoảng một phần ba chiều cao ô, đúng chỗ đáng lẽ để đọc tên.
  //
  // Biểu tượng ở đây chỉ trả lời đúng một câu: ô này đã có file chưa, và có
  // đang kêu không (nó đập nhịp khi kêu — xem .sound-tile.is-keu .sound-icon).
  // Một câu hỏi nhỏ thì không cần một chỗ to.
  function paintFace(el, slot) {
    el.innerHTML = "";
    el.style.background = slot.sound_id ? colorFor(slot) : "";

    const trong = !slot.sound_id;

    // Nhãn loại ô ở góc trên-trái: SFX hay MUSIC (vẫn đập nhịp khi kêu như cái
    // loa trước đây — lớp .sound-icon). Ô chưa có file thì mờ đi.
    const icon = document.createElement("span");
    icon.className = `sound-icon sound-loai ${laMusic(slot) ? "la-music" : "la-sfx"}`;
    icon.textContent = laMusic(slot) ? "MUSIC" : "SFX";
    icon.style.opacity = trong ? "0.45" : "";

    const chu = document.createElement("span");
    chu.className = "sound-nhan";
    chu.style.fontSize = "var(--tile-font, 12px)";
    chu.style.opacity = trong ? "0.65" : "1";
    // Chữ nằm trong một span riêng để đo: quá 2 dòng thì chuyển sang chạy ngang
    // một dòng — xem doCuon().
    const chuTrong = document.createElement("span");
    chuTrong.className = "sound-nhan-chu";
    chuTrong.textContent = labelFor(slot);
    chu.append(chuTrong);

    el.append(icon, chu);

    // Equalizer nhỏ: chỉ hiện (và chỉ chạy) khi ô đang kêu — xem .sound-eq trong
    // theme.css.
    const eq = document.createElement("span");
    eq.className = "sound-eq";
    eq.setAttribute("aria-hidden", "true");
    eq.innerHTML = "<i></i><i></i><i></i>";
    el.append(eq);

    // Ô vòng lặp (chỉ Music): bấm một lần là kêu mãi, nên phải nhìn ra được ngay.
    if (laMusic(slot) && slot.lap && !trong) {
      const lap = document.createElement("span");
      lap.className = "sound-lap";
      lap.textContent = "🔁";
      el.append(lap);
    }

    // Dấu tạm dừng: chỉ hiện khi ô Music đang dừng giữa chừng (.is-tam-dung).
    const dung = document.createElement("span");
    dung.className = "sound-dung";
    dung.setAttribute("aria-hidden", "true");
    dung.textContent = "⏸";
    el.append(dung);
  }

  // ---------- Server ----------

  async function load() {
    const kq = await fetch("/api/sounds").then((r) => r.json());
    state.slots = kq.slots || [];
    state.playing.clear();
    state.paused.clear();
    state.pending.clear();
    state.slots.forEach((s) => {
      if (s.is_playing) state.playing.add(s.id);
      if (s.is_paused) state.paused.add(s.id);
    });
    state.nhac = kq.nhac ?? null;
    render();
  }

  async function patch(id, fields) {
    const res = await fetch(`/api/sounds/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });
    if (!res.ok) {
      thongBao((await res.json().catch(() => ({}))).error || "Không lưu được");
      return null;
    }
    const updated = await res.json();
    const i = state.slots.findIndex((s) => s.id === updated.id);
    if (i >= 0) state.slots[i] = { ...state.slots[i], ...updated };
    render();
    return updated;
  }

  // Bấm + là xong: ô mới hiện ra ngay và hộp chọn file mở luôn.
  //
  // Trước đây một cái ô mới là hai bước rời nhau — bấm + ra một ô trống, rồi
  // phải bấm tiếp vào chính cái ô đó mới chọn được file. Bước thứ hai không nói
  // thêm điều gì: thêm ô thì gần như luôn là để bỏ một tiếng vào đó.
  //
  // Huỷ hộp chọn file thì ô trống VẪN Ở LẠI — vẫn kéo thả hay bấm vào sau được,
  // đúng như cũ.
  async function themO({ chonFileLuon = true } = {}) {
    const res = await fetch("/api/sounds", { method: "POST" }).catch(() => null);
    const slot = res && res.ok ? await res.json().catch(() => null) : null;
    await load();
    // Gọi ngay, không await gì thêm: hộp chọn file chỉ mở được khi trình duyệt
    // còn tính cú bấm vừa rồi là thao tác của người dùng (Chrome cho khoảng 5
    // giây), mà lượt POST + load ở trên chạy trên localhost nên chỉ mất vài chục
    // mili giây.
    if (chonFileLuon && slot?.id) chonFile((file) => taiLenVaGan(slot.id, file));
  }

  async function xoaO(id) {
    if (!(await Deck.confirmDialog("Xoá ô âm thanh này?"))) return;
    await fetch(`/api/sounds/${id}`, { method: "DELETE" });
    await load();
  }

  // Bấm một ô. Server quyết định đây là bật hay tắt — xem chú thích ở route
  // /api/sounds/:id/bam: hai cửa sổ cùng mở thì chỉ server biết chắc ô đang kêu
  // hay đang im.
  async function bam(id) {
    if (state.pending.has(id)) return;
    state.pending.add(id);
    render();
    try {
      const res = await fetch(`/api/sounds/${id}/bam`, { method: "POST" });
      if (!res.ok) thongBao((await res.json().catch(() => ({}))).error || "Không phát được");
    } catch {
      thongBao("Mất kết nối tới server");
    } finally {
      state.pending.delete(id);
      render();
    }
  }

  async function tatHet() {
    await fetch("/api/sounds/tat-het", { method: "POST" }).catch(() => {});
  }

  function chonFile(onPicked) {
    const input = document.createElement("input");
    input.type = "file";
    // Video cũng được (08-11-2026): chỉ lấy tiếng — xem server/routes/sounds.js.
    input.accept = "audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.opus,video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v";
    input.addEventListener("change", () => {
      if (input.files[0]) onPicked(input.files[0]);
    });
    input.click();
  }

  async function taiLenVaGan(slotId, file) {
    const form = new FormData();
    form.append("sound", file);
    form.append("slotId", String(slotId));
    try {
      const res = await fetch("/api/sounds/tep", { method: "POST", body: form });
      if (!res.ok) {
        thongBao((await res.json().catch(() => ({}))).error || "Tải lên thất bại");
        return;
      }
      await load();
      moCaiDatSauKhiGan(slotId);
    } catch {
      thongBao("Tải lên thất bại");
      await load();
    }
  }

  // Vừa gán file xong thì mở luôn phần cài đặt của ô đó.
  //
  // Gần như lần nào cũng phải cắt: file tải về có vài giây im lặng ở đầu, hoặc
  // dài gấp mười lần thứ người ta định dùng. Bắt người dùng tự tìm đường vào
  // menu → Cài đặt sau mỗi lần thả file là bắt họ làm một việc mà máy biết chắc
  // họ sắp làm.
  function moCaiDatSauKhiGan(slotId) {
    const slot = state.slots.find((s) => s.id === slotId);
    const entry = tiles.get(slotId);
    if (!slot?.sound_id || !entry?.el.isConnected) return;
    const box = entry.el.getBoundingClientRect();
    moCaiDat(slot, box.right, box.top);
  }

  // ---------- Menu của một ô ----------

  function dongMenu() {
    // Đóng bảng cài đặt mà tiếng nghe thử vẫn kêu tiếp thì không còn nút nào để
    // tắt nó nữa — phần tử Audio đó không nằm trong DOM.
    dungNgheThu();
    document.getElementById(MENU_ID)?.remove();
  }

  function datCho(el, x, y) {
    el.style.left = "0px";
    el.style.top = "0px";
    el.style.visibility = "hidden";
    document.body.appendChild(el);
    const { width, height } = el.getBoundingClientRect();
    el.style.left = `${Math.max(4, Math.min(x, window.innerWidth - width - 4))}px`;
    el.style.top = `${Math.max(4, Math.min(y, window.innerHeight - height - 4))}px`;
    el.style.visibility = "";
  }

  function dongKhiBamRaNgoai() {
    setTimeout(() => document.addEventListener("click", dongMenu, { once: true }), 0);
  }

  function moMenu(slot, x, y) {
    dongMenu();
    const menu = document.createElement("div");
    menu.id = MENU_ID;
    menu.className =
      "fixed z-50 bg-white text-slate-900 border border-slate-200 rounded-lg shadow-lg py-1 text-sm min-w-[190px]";
    menu.innerHTML = `
      <button type="button" class="menu-file w-full text-left px-3 py-2 hover:bg-slate-50">🎵 ${
        slot.sound_id ? "Thay file khác" : "Chọn file âm thanh"
      }</button>
      <button type="button" class="menu-settings w-full text-left px-3 py-2 hover:bg-slate-50">⚙️ Cài đặt</button>
      <button type="button" class="menu-delete w-full text-left px-3 py-2 text-red-600 hover:bg-red-50">🗑️ Xoá ô</button>`;
    menu.addEventListener("click", (e) => e.stopPropagation());
    datCho(menu, x, y);

    menu.querySelector(".menu-file").addEventListener("click", () => {
      dongMenu();
      chonFile((file) => taiLenVaGan(slot.id, file));
    });
    menu.querySelector(".menu-settings").addEventListener("click", () => moCaiDat(slot, x, y));
    menu.querySelector(".menu-delete").addEventListener("click", () => {
      dongMenu();
      xoaO(slot.id);
    });
    dongKhiBamRaNgoai();
  }

  // ---------- Cắt hai đầu ----------
  //
  // File nhạc tải về gần như không bao giờ vừa khít với một nút bấm: vài giây
  // im lặng ở đầu, đoạn hay nằm ở giữa, đuôi bài dài lê thê. Không cắt được thì
  // người dùng phải mở phần mềm khác cắt file rồi tải lại — cho một nút bấm dài
  // bốn giây.
  //
  // Hai đầu cắt thuộc về Ô chứ không thuộc về file (xem sound_slots trong
  // db.js), nên hai ô cùng trỏ vào một bài vẫn lấy được hai đoạn khác nhau.

  let nghe = null; // Audio đang nghe thử, của riêng cửa sổ này

  function dungNgheThu() {
    if (!nghe) return;
    clearTimeout(nghe.hen);
    nghe.el.pause();
    nghe.el.removeAttribute("src");
    try {
      nghe.el.load();
    } catch {}
    nghe.nut.textContent = "▶ Nghe thử";
    nghe = null;
  }

  // 0:07.4 — phút:giây.phần mười. Đủ mịn để cắt vào đúng nhịp trống mà vẫn đọc
  // được bằng mắt trên một cái nhãn rộng bốn chục pixel.
  function dinhDangGiay(giay) {
    if (!isFinite(giay) || giay < 0) return "—";
    const phut = Math.floor(giay / 60);
    const con = giay - phut * 60;
    return `${phut}:${con < 10 ? "0" : ""}${con.toFixed(1)}`;
  }

  // Vẽ dáng sóng để người dùng nhìn thấy CHỖ NÀO có tiếng, thay vì kéo mù trên
  // một thanh trơn. Phải giải mã cả file nên chỉ làm với file nhỏ: một bản nhạc
  // nền 80MB giải mã xong cũng mất vài giây và ăn vài trăm MB RAM, mà thứ đổi
  // lại chỉ là một hình trang trí.
  const TRAN_VE_SONG = 12 * 1024 * 1024;

  async function veSongAm(canvas, url) {
    if (!canvas) return;
    try {
      const res = await fetch(url);
      if (Number(res.headers.get("content-length") || 0) > TRAN_VE_SONG) return;
      const buf = await res.arrayBuffer();
      if (buf.byteLength > TRAN_VE_SONG) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const am = await ctx.decodeAudioData(buf);
      ctx.close?.();
      if (!canvas.isConnected) return;

      const rong = (canvas.width = Math.max(1, canvas.clientWidth * 2));
      const cao = (canvas.height = Math.max(1, canvas.clientHeight * 2));
      const g = canvas.getContext("2d");
      const data = am.getChannelData(0);
      const buoc = Math.max(1, Math.floor(data.length / rong));
      g.fillStyle = "#94a3b8";
      for (let x = 0; x < rong; x++) {
        let dinh = 0;
        const tu = x * buoc;
        for (let i = 0; i < buoc; i += 3) {
          const v = Math.abs(data[tu + i] || 0);
          if (v > dinh) dinh = v;
        }
        const h = Math.max(2, dinh * cao * 0.92);
        g.fillRect(x, (cao - h) / 2, 1, h);
      }
    } catch {
      // File lạ, mất mạng, hay codec trình duyệt không giải mã được: thanh trơn
      // vẫn kéo được bình thường, chỉ là không có hình.
    }
  }

  function dungBoCat(panel, slot) {
    if (!panel.querySelector(".cat-khung")) return;

    const track = panel.querySelector(".cat-track");
    const tayDau = panel.querySelector(".cat-tay-dau");
    const tayCuoi = panel.querySelector(".cat-tay-cuoi");
    const moTrai = panel.querySelector(".cat-mo-trai");
    const moPhai = panel.querySelector(".cat-mo-phai");
    const nhanDau = panel.querySelector(".cat-nhan-dau");
    const nhanCuoi = panel.querySelector(".cat-nhan-cuoi");
    const nhanDai = panel.querySelector(".cat-nhan-dai");
    const nutNghe = panel.querySelector(".cat-nghe");

    const url = `/uploads/${slot.sound_filename}`;
    let daiGiay = 0; // chỉ biết sau khi đọc xong metadata
    let dauMs = Math.max(0, slot.start_ms || 0);
    let cuoiMs = slot.end_ms == null ? null : slot.end_ms;

    const cuoiThuc = () => (cuoiMs == null ? daiGiay * 1000 : cuoiMs);

    function ve() {
      const tong = daiGiay * 1000 || 1;
      const tiDau = Math.min(1, dauMs / tong);
      const tiCuoi = Math.min(1, cuoiThuc() / tong);
      tayDau.style.left = `${tiDau * 100}%`;
      tayCuoi.style.left = `${tiCuoi * 100}%`;
      moTrai.style.width = `${tiDau * 100}%`;
      moPhai.style.width = `${(1 - tiCuoi) * 100}%`;
      nhanDau.textContent = dinhDangGiay(dauMs / 1000);
      nhanCuoi.textContent = daiGiay ? dinhDangGiay(cuoiThuc() / 1000) : "—";
      nhanDai.textContent = daiGiay ? `(${((cuoiThuc() - dauMs) / 1000).toFixed(1)}s)` : "";
    }

    let luuTimer;
    function luu() {
      clearTimeout(luuTimer);
      luuTimer = setTimeout(() => {
        // Gửi end_ms = null khi tay phải đang ôm trọn file: "cả file" phải ở lại
        // là cả file, kể cả sau khi thay bằng một bản dài hơn.
        const caFile = cuoiMs == null || (daiGiay > 0 && Math.abs(cuoiMs - daiGiay * 1000) < 60);
        patch(slot.id, {
          start_ms: Math.round(dauMs),
          end_ms: caFile ? null : Math.round(cuoiMs),
        });
      }, 300);
    }

    // Hai đầu không được đổi chỗ cho nhau, và luôn chừa ít nhất 100ms ở giữa —
    // một đoạn ngắn hơn thế thì bấm ra cũng chỉ nghe thấy tiếng tách.
    const CACH_TOI_THIEU_MS = 100;

    function keo(tay, dat) {
      tay.addEventListener("pointerdown", (e) => {
        if (!daiGiay) return;
        e.preventDefault();
        e.stopPropagation();
        // Bắt con trỏ để kéo ra ngoài thanh vẫn theo. Bọc try: vài trình duyệt
        // nhúng (dock của OBS) ném lỗi ở đây, và một cái tay nắm không kéo được
        // thì cả bộ cắt thành vô dụng.
        try {
          tay.setPointerCapture(e.pointerId);
        } catch {}
        const di = (ev) => {
          const r = track.getBoundingClientRect();
          const ti = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
          dat(ti * daiGiay * 1000);
          ve();
        };
        const thoi = () => {
          tay.releasePointerCapture?.(e.pointerId);
          tay.removeEventListener("pointermove", di);
          tay.removeEventListener("pointerup", thoi);
          tay.removeEventListener("pointercancel", thoi);
          luu();
        };
        tay.addEventListener("pointermove", di);
        tay.addEventListener("pointerup", thoi);
        tay.addEventListener("pointercancel", thoi);
      });
    }

    keo(tayDau, (ms) => {
      dauMs = Math.max(0, Math.min(ms, cuoiThuc() - CACH_TOI_THIEU_MS));
    });
    keo(tayCuoi, (ms) => {
      cuoiMs = Math.min(daiGiay * 1000, Math.max(ms, dauMs + CACH_TOI_THIEU_MS));
    });

    panel.querySelector(".cat-ca-file").addEventListener("click", () => {
      dauMs = 0;
      cuoiMs = null;
      ve();
      luu();
    });

    // Nghe thử kêu ở LOA MÁY NÀY, không phải trong OBS. Đang chỉnh mà mỗi lần
    // thử lại bắn tiếng lên sóng thì không ai dám chỉnh giữa buổi live.
    nutNghe.addEventListener("click", () => {
      if (nghe) return dungNgheThu();
      const el = new Audio(url);
      el.volume = Math.min(1, Math.max(0, (slot.volume ?? 100) / 100));
      nghe = { el, nut: nutNghe, hen: null };
      nutNghe.textContent = "⏹ Dừng";
      el.onended = dungNgheThu;
      el.onerror = dungNgheThu;
      el.addEventListener(
        "loadedmetadata",
        () => {
          try {
            el.currentTime = dauMs / 1000;
          } catch {}
          nghe.hen = setTimeout(dungNgheThu, Math.max(200, cuoiThuc() - dauMs) + 60);
        },
        { once: true }
      );
      el.play().catch(dungNgheThu);
    });

    // Độ dài file chỉ đọc được ở đây, nên mọi thứ phía trên chờ nó. Trước lúc
    // đó thanh vẫn hiện nhưng chưa kéo được (daiGiay = 0).
    const doDai = new Audio(url);
    doDai.preload = "metadata";
    doDai.addEventListener("loadedmetadata", () => {
      daiGiay = isFinite(doDai.duration) ? doDai.duration : 0;
      // File đã bị thay bằng bản ngắn hơn: điểm cuối cũ nằm ngoài file, quay về
      // "cả file" thay vì để một cái tay nắm nằm ngoài thanh.
      if (cuoiMs != null && daiGiay && cuoiMs > daiGiay * 1000) cuoiMs = null;
      if (dauMs >= daiGiay * 1000) dauMs = 0;
      ve();
    });
    doDai.addEventListener("error", ve);

    ve();
    veSongAm(panel.querySelector(".cat-song"), url);

    // Fade: hai ô số chứ không phải thanh trượt. Đây là thứ đặt một lần rồi
    // quên, và 100ms mặc định đã đúng cho gần hết mọi trường hợp.
    for (const [lop, truong] of [
      [".fade-vao", "fade_in_ms"],
      [".fade-ra", "fade_out_ms"],
    ]) {
      const o = panel.querySelector(lop);
      let hen;
      o.addEventListener("input", () => {
        clearTimeout(hen);
        hen = setTimeout(() => {
          const n = Math.min(5000, Math.max(0, Math.round(Number(o.value) || 0)));
          o.value = String(n);
          patch(slot.id, { [truong]: n });
        }, 400);
      });
    }
  }

  function moCaiDat(slot, x, y) {
    dongMenu();
    const panel = document.createElement("div");
    panel.id = MENU_ID;
    panel.className =
      "fixed z-50 bg-white text-slate-900 border border-slate-200 rounded-lg shadow-lg p-3 text-sm " +
      "w-72 max-w-[calc(100vw-10px)] max-h-[92vh] overflow-y-auto";

    const kenhDeck = Deck.state.channels || [];
    panel.innerHTML = `
      <div class="mb-2 flex items-center justify-between gap-2">
        <p class="font-medium text-xs text-slate-700">Cài đặt ô âm thanh</p>
        <button type="button" class="btn-luu shrink-0 rounded-md px-3 py-1 text-xs font-bold"
                style="background: var(--gumballz-red-gradient, #e8284d); color: #fff">Lưu</button>
      </div>

      <div class="loai-seg mb-3 grid grid-cols-2 overflow-hidden rounded border border-slate-300 text-xs font-bold">
        <button type="button" data-loai="sfx" class="btn-loai py-1.5">SFX</button>
        <button type="button" data-loai="music" class="btn-loai py-1.5">Music</button>
      </div>

      <div class="music-rieng mb-3 flex flex-col gap-2">
        <label class="flex cursor-pointer items-center gap-2 rounded border border-slate-200 px-2 py-1.5">
          <input type="checkbox" class="lap-check shrink-0" ${slot.lap ? "checked" : ""} />
          <span class="text-[11px] font-medium text-slate-700">🔁 Vòng lặp</span>
        </label>
      </div>

      <label class="text-[11px] text-slate-500 block mb-1">Chữ trên nút</label>
      <input type="text" maxlength="40" class="name-input w-full border border-slate-300 rounded px-2 py-1 text-xs"
             placeholder="${(slot.sound_original_name || "Tên nút").replace(/"/g, "&quot;")}" />

      <div class="mt-3">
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

      <div class="mt-3">
        <label class="text-[11px] text-slate-500">Âm lượng: <span class="volume-label">${slot.volume}</span>%</label>
        <input type="range" min="0" max="100" value="${slot.volume}" class="volume-range w-full" />
      </div>

      ${
        slot.sound_id
          ? `
      <div class="mt-3 cat-khung">
        <div class="mb-1 flex items-center justify-between">
          <label class="text-[11px] text-slate-500">Khoảng phát <span class="cat-nhan-dai text-slate-400"></span></label>
          <button type="button" class="cat-ca-file text-[10px] text-slate-500 hover:underline">Cả file</button>
        </div>
        <div class="cat-track relative h-12 select-none overflow-hidden rounded border border-slate-300 bg-slate-100" style="touch-action:none">
          <canvas class="cat-song absolute inset-0 h-full w-full"></canvas>
          <div class="cat-mo-trai absolute inset-y-0 left-0 bg-slate-900/45"></div>
          <div class="cat-mo-phai absolute inset-y-0 right-0 bg-slate-900/45"></div>
          <div class="cat-tay cat-tay-dau absolute inset-y-0 -ml-2 w-4 cursor-ew-resize">
            <span class="mx-auto block h-full w-[3px] rounded bg-emerald-500"></span>
          </div>
          <div class="cat-tay cat-tay-cuoi absolute inset-y-0 -ml-2 w-4 cursor-ew-resize">
            <span class="mx-auto block h-full w-[3px] rounded bg-emerald-500"></span>
          </div>
        </div>
        <div class="mt-1 flex items-center justify-between text-[10px] text-slate-500">
          <span class="cat-nhan-dau">0:00.0</span>
          <button type="button" class="cat-nghe rounded px-1.5 py-0.5 text-emerald-700 hover:bg-emerald-50">▶ Nghe thử</button>
          <span class="cat-nhan-cuoi">—</span>
        </div>

        <div class="mt-2 grid grid-cols-2 gap-2">
          <label class="text-[10px] text-slate-500">Fade vào (ms)
            <input type="number" min="0" max="5000" step="10" value="${slot.fade_in_ms ?? 100}"
                   class="fade-vao mt-0.5 w-full rounded border border-slate-300 px-1.5 py-0.5 text-xs" />
          </label>
          <label class="text-[10px] text-slate-500">Fade ra (ms)
            <input type="number" min="0" max="5000" step="10" value="${slot.fade_out_ms ?? 100}"
                   class="fade-ra mt-0.5 w-full rounded border border-slate-300 px-1.5 py-0.5 text-xs" />
          </label>
        </div>
      </div>`
          : ""
      }

      <div class="mt-3">
        <label class="text-[11px] text-slate-500 block mb-1">Phát ra ở</label>
        <select class="channel-select w-full border border-slate-300 rounded px-2 py-1 text-xs">
          <option value="" ${slot.channel_id ? "" : "selected"}>🔊 Loa máy tính (khuyên dùng)</option>
          ${kenhDeck
            .map(
              (c) =>
                `<option value="${c.id}" ${c.id === slot.channel_id ? "selected" : ""}>Overlay ${c.slug}</option>`
            )
            .join("")}
        </select>
      </div>`;
    panel.addEventListener("click", (e) => e.stopPropagation());
    datCho(panel, x, y);

    // Mọi ô nhập vẫn tự lưu sau một nhịp trễ ngắn; nút Lưu đẩy ngay những gì
    // đang chờ rồi đóng hộp.
    const choLuu = new Map(); // khoá -> hàm lưu còn đang chờ
    const henLuu = (khoa, fn, ms) => {
      clearTimeout(choLuu.get(khoa)?.hen);
      const muc = { fn, hen: setTimeout(() => (choLuu.delete(khoa), fn()), ms) };
      choLuu.set(khoa, muc);
    };

    // Loại ô: SFX / Music. Phần vòng lặp + "bấm lần nữa" chỉ có ở Music.
    const musicRieng = panel.querySelector(".music-rieng");
    const veLoai = (loai) => {
      panel.querySelectorAll(".btn-loai").forEach((b) => {
        const chon = b.dataset.loai === loai;
        b.style.background = chon ? "var(--gumballz-red-gradient, #e8284d)" : "";
        b.style.color = chon ? "#fff" : "";
        b.setAttribute("aria-pressed", String(chon));
      });
      musicRieng.hidden = loai !== "music";
      musicRieng.style.display = loai === "music" ? "" : "none";
    };
    veLoai(slot.loai === "music" ? "music" : "sfx");
    panel.querySelectorAll(".btn-loai").forEach((b) =>
      b.addEventListener("click", () => {
        veLoai(b.dataset.loai);
        patch(slot.id, { loai: b.dataset.loai });
      })
    );

    const nameInput = panel.querySelector(".name-input");
    nameInput.value = slot.label || "";
    nameInput.addEventListener("input", () => {
      henLuu("label", () => patch(slot.id, { label: nameInput.value }), 350);
    });

    const veMau = (hienTai) => {
      panel.querySelectorAll(".btn-color").forEach((btn) => {
        btn.className = `btn-color h-5 rounded ${
          btn.dataset.color === hienTai ? "ring-2 ring-offset-1 ring-slate-900" : ""
        }`;
      });
    };
    veMau(slot.color || "violet");
    panel.querySelectorAll(".btn-color").forEach((btn) => {
      btn.addEventListener("click", async () => {
        veMau(btn.dataset.color);
        await patch(slot.id, { color: btn.dataset.color });
      });
    });

    const range = panel.querySelector(".volume-range");
    const label = panel.querySelector(".volume-label");
    range.addEventListener("input", () => {
      label.textContent = range.value;
      henLuu("volume", () => patch(slot.id, { volume: Number(range.value) }), 250);
    });

    // Áp dụng từ lượt bấm KẾ TIẾP: tiếng đang kêu đã nhận lệnh phát rồi. Muốn
    // đổi ngay thì bấm tắt rồi bấm lại — như mọi cài đặt khác của ô.
    panel.querySelector(".lap-check").addEventListener("change", (e) => {
      patch(slot.id, { lap: e.target.checked });
    });

    panel.querySelector(".channel-select").addEventListener("change", (e) => {
      // Giá trị rỗng = loa máy này. Phải gửi đúng null chứ không phải 0: bên
      // server, null mới là "loa máy", còn 0 là một id kênh không tồn tại.
      const v = e.target.value;
      patch(slot.id, { channel_id: v ? Number(v) : null });
    });

    dungBoCat(panel, slot);

    panel.querySelector(".btn-luu").addEventListener("click", async () => {
      const con = [...choLuu.values()];
      choLuu.clear();
      for (const muc of con) clearTimeout(muc.hen);
      await Promise.all(con.map((muc) => muc.fn()));
      dongMenu();
      thongBao("Đã lưu", "xong");
    });
    dongKhiBamRaNgoai();
  }

  // ---------- Lưới ----------

  const TILE_BASE =
    "sound-tile aspect-square rounded-xl relative overflow-hidden border outline-none " +
    "focus-visible:ring-2 focus-visible:ring-sky-400";

  function dungO(slot) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = TILE_BASE;
    const entry = { el, sig: null, slotId: slot.id };

    el.addEventListener("click", (e) => {
      const current = state.slots.find((s) => s.id === entry.slotId);
      if (!current) return;
      if (host.isEditing()) {
        const box = el.getBoundingClientRect();
        moMenu(current, box.right, box.top);
        e.stopPropagation();
        return;
      }
      if (!current.sound_id) {
        chonFile((file) => taiLenVaGan(entry.slotId, file));
        return;
      }
      bam(entry.slotId);
    });

    el.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      const current = state.slots.find((s) => s.id === entry.slotId);
      if (current) moMenu(current, e.clientX, e.clientY);
    });

    // Kéo thẳng file nhạc vào ô, đúng như ô video bên kia.
    el.addEventListener("dragover", (e) => {
      e.preventDefault();
      el.classList.add("ring-2", "ring-emerald-400");
    });
    el.addEventListener("dragleave", () => el.classList.remove("ring-2", "ring-emerald-400"));
    el.addEventListener("drop", (e) => {
      e.preventDefault();
      el.classList.remove("ring-2", "ring-emerald-400");
      const file = e.dataTransfer.files[0];
      if (file) taiLenVaGan(entry.slotId, file);
    });

    GumballZTileSwap(el,"sounds",slot.id,load);
    return entry;
  }

  const addTile = document.createElement("button");
  addTile.type = "button";
  addTile.className =
    "aspect-square rounded-xl border-2 border-dashed transition flex items-center justify-center";
  addTile.style.borderColor = "var(--line-strong)";
  addTile.style.color = "var(--ink-muted)";
  addTile.innerHTML = `<span style="font-size:calc(var(--tile-font, 12px) * 1.8)" class="leading-none">+</span>`;
  addTile.title = "Thêm ô âm thanh";
  addTile.addEventListener("click", () => themO());

  function datViTri(parent, node, index) {
    const current = parent.children[index];
    if (current !== node) parent.insertBefore(node, current || null);
  }

  // Tên ô tối đa HAI dòng (28-09-2026, theo yêu cầu chủ): đo chữ ở chế độ
  // xuống dòng tự nhiên, cần hơn hai dòng thì chuyển sang một dòng chạy ngang qua
  // lại, không để chữ tràn xuống đè lên nhãn / góc ô. Đo lại khi ô đổi cỡ.
  function doCuon(el) {
    const nhan = el.querySelector(".sound-nhan");
    const chu = nhan?.firstElementChild;
    if (!chu) return;
    nhan.classList.remove("cuon");
    chu.style.removeProperty("--cuon-px");
    const dong = parseFloat(getComputedStyle(chu).lineHeight) || 14;
    if (chu.getBoundingClientRect().height <= dong * 2 + 2) return;
    nhan.classList.add("cuon");
    const du = chu.scrollWidth - (nhan.clientWidth - 8);
    if (du > 0) {
      chu.style.setProperty("--cuon-px", `-${Math.ceil(du)}px`);
      chu.style.setProperty("--cuon-s", `${Math.max(3, du / 22).toFixed(1)}s`);
    }
  }
  const theoDoiCo = typeof ResizeObserver === "function" ? new ResizeObserver((ds) => ds.forEach((d) => doCuon(d.target))) : null;

  function veO(entry, slot) {
    const sig = signature(slot);
    if (sig !== entry.sig) {
      paintFace(entry.el, slot);
      entry.sig = sig;
      if (!entry.theoDoi && theoDoiCo) {
        theoDoiCo.observe(entry.el);
        entry.theoDoi = true;
      } else doCuon(entry.el);
    }
    const dangKeu = state.playing.has(slot.id);
    const tamDung = state.paused.has(slot.id);
    const dangCho = state.pending.has(slot.id);
    entry.el.className = `${TILE_BASE}${dangKeu ? " is-keu is-phat" : ""}${tamDung ? " is-tam-dung" : ""}${
      dangCho ? " is-pending" : ""
    }`;
    if (!dangKeu && !tamDung) entry.el.style.borderColor = "var(--line)";
    else entry.el.style.borderColor = "";
    const ten = labelFor(slot);
    entry.el.title = tamDung
      ? `${ten} — đang tạm dừng, bấm để chạy tiếp`
      : !dangKeu
        ? ten
        : !laMusic(slot)
          ? `${ten} — bấm để phát lại từ đầu`
          : `${ten} — bấm để tắt`;
  }

  function render() {
    if (!host) return;
    const seen = new Set();
    state.slots.forEach((slot, i) => {
      seen.add(slot.id);
      let entry = tiles.get(slot.id);
      if (!entry) {
        entry = dungO(slot);
        tiles.set(slot.id, entry);
      }
      veO(entry, slot);
      datViTri(host.grid, entry.el, i);
    });
    for (const [id, entry] of tiles) {
      if (!seen.has(id)) {
        theoDoiCo?.unobserve(entry.el);
        entry.el.remove();
        tiles.delete(id);
      }
    }

    datViTri(host.grid, addTile, state.slots.length);

    if (host.empty) host.empty.classList.toggle("hidden", state.slots.length > 0);
    // Nút Tắt hết chỉ có nghĩa khi thật sự có tiếng đang kêu (hay đang dừng dở).
    if (host.stopAllBtn) host.stopAllBtn.classList.toggle("hidden", state.playing.size + state.paused.size === 0);
    veNutNhac();
  }

  // ---------- Cập nhật trực tiếp ----------

  socket.on("sounds-playing", ({ ids, paused, nhac } = {}) => {
    state.playing = new Set(ids || []);
    state.paused = new Set(paused || []);
    state.nhac = nhac ?? null;
    render();
  });

  // Nút chung tạm dừng / tiếp tục nhạc: icon ⏸ khi còn nhạc đang kêu, ▶ khi
  // chỉ còn nhạc đang dừng; không có nhạc nào thì mờ đi và không bấm được.
  function veNutNhac() {
    const nut = host?.nhacBtn;
    if (!nut) return;
    const keu = state.nhac === "keu";
    const dung = state.nhac === "dung";
    nut.disabled = !keu && !dung;
    nut.classList.toggle("dang-keu", keu);
    nut.classList.toggle("dang-dung", dung);
    nut.innerHTML =
      gumballzIcon(dung ? "play" : "pause") +
      (host.nhacCoChu ? `<span class="nhac-chu">${dung ? "Tiếp tục nhạc" : "Tạm dừng nhạc"}</span>` : "");
    nut.title = keu ? "Tạm dừng nhạc (ô Music)" : dung ? "Tiếp tục nhạc" : "Chưa có nhạc nào đang phát";
    nut.setAttribute("aria-label", keu ? "Tạm dừng nhạc" : "Tiếp tục nhạc");
  }

  // Ai đó vừa sửa bàn âm thanh — ở đây, ở cửa sổ khác, hay trong trình duyệt.
  socket.on("sounds-changed", () => load());

  function init(opts) {
    host = {
      grid: opts.grid,
      empty: opts.empty || null,
      addBtn: opts.addBtn || null,
      stopAllBtn: opts.stopAllBtn || null,
      nhacBtn: opts.nhacBtn || null,
      nhacCoChu: Boolean(opts.nhacCoChu),
      isEditing: opts.isEditing || (() => false),
    };
    if (host.addBtn) host.addBtn.addEventListener("click", () => themO());
    if (host.stopAllBtn) host.stopAllBtn.addEventListener("click", () => tatHet());
    if (host.nhacBtn) {
      host.nhacBtn.addEventListener("click", () => fetch("/api/sounds/nhac", { method: "POST" }).catch(() => {}));
    }
    return load();
  }

  return { init, load, render, closeMenu: dongMenu, state };
})();
