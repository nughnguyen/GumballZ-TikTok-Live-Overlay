// Service worker giữ cho Browser Source sống qua một lần OBS mở trước app — xem
// server/trang-obs.js. Không đăng ký được (trình duyệt quá cũ, trang mở qua địa
// chỉ không an toàn) thì trang vẫn chạy y như cũ, chỉ thiếu lưới đỡ đó.
if (new URLSearchParams(location.search).get("xemTruoc") !== "1") navigator.serviceWorker?.register("/sw-overlay.js", { scope: "/" }).catch(() => {});

const socket = io();
const player = document.getElementById("player");
const channelId = window.CHANNEL_ID;
// ?xemTruoc=1 (10-11-2026): khung xem trước trong form luật của trang Trò chơi tự động — thấy đúng clip của
// overlay này, tắt tiếng (OBS đã phát tiếng), server không đếm nó là nguồn OBS.
const xemTruoc = new URLSearchParams(location.search).get("xemTruoc") === "1";
if (xemTruoc) player.muted = true;

// Phải khớp với transition trong index.html.
const FADE_MS = 180;
let fadeTimer = null;

// Clip đang được giao cho trang này phát. `playId` do server đánh số; mọi báo
// cáo gửi ngược lên đều kèm nó, để server bỏ qua tiếng vọng của một clip đã bị
// thay thế. Xem chú thích playSeq trong server/trigger-engine.js.
let current = null;

// Âm lượng tổng của app, nhân với âm lượng riêng của ô Deck / luật kích hoạt.
// Trang này chạy trong OBS nên không đăng nhập được và không gọi API được —
// server đẩy giá trị qua socket ngay khi join phòng, và mỗi lần nó đổi.
let masterVolume = 100;

// Người vận hành đã bấm Dừng. Clip đứng nguyên tại khung hình đó, giữ cả src
// lẫn vị trí, và KHÔNG được ai cho chạy lại cho tới khi có lệnh "resume".
let frozen = false;

socket.on("connect", () => {
  socket.emit("join-overlay", { channelId, xemTruoc });
});

function applyVolume() {
  const own = current?.volume ?? 100;
  player.volume = Math.min(1, Math.max(0, (own / 100) * (masterVolume / 100)));
}

socket.on("master-volume", ({ volume } = {}) => {
  if (!Number.isFinite(Number(volume))) return;
  masterVolume = Number(volume);
  // Áp ngay cả khi đang phát dở: kéo thanh trượt trong Bảng điều khiển mà phải
  // chờ tới clip sau thì coi như không chỉnh được gì giữa buổi live.
  applyVolume();
  // Tiếng có bộ phát riêng và tự nghe "master-volume" lấy — xem phat-tieng.js.
});

function showPlayer() {
  player.classList.add("visible");
}

function hidePlayer() {
  player.classList.remove("visible");
}

// Gán src và chỉ hiện lên khi đã có khung hình thật để hiện.
//
// Điểm mấu chốt: chờ "loadeddata" rồi mới bật hiện. Bật ngay lúc gán src thì
// giữa hai thời điểm đó phần tử <video> rỗng — trên sóng nó hiện ra thành một
// mảng trống nhấp nháy trước khi video chạy.
// Báo lỗi phát về server để ghi vào nhật ký (data/nhat-ky-qua.jsonl). Trang này
// chạy trong OBS, không ai mở được console của nó — không báo về thì lần sau
// khách kêu "cái chạy cái không" lại chẳng có dấu vết gì để đọc.
function baoLoi(item, ly, them = {}) {
  socket.emit("playback-loi", {
    channelId,
    playId: item?.playId ?? null,
    video: item?.videoUrl ?? null,
    ly,
    ...them,
  });
}

// Clip không nạp nổi metadata trong chừng này thì coi như hỏng (10-11-2026).
// Một clip nằm trên máy này nạp metadata trong vài chục mili giây; đứng im 8 giây
// là kẹt thật — và nếu không ai nhả thì server giữ kênh đủ 10 phút (lưới
// SAFETY_TIMEOUT_MS), mọi hiệu ứng sau đó xếp hàng chờ vô vọng.
const CHO_NAP_MS = 8000;
let henNap = null;

function startLoad(item) {
  current = item;
  // Có clip mới nghĩa là server đã cho chạy tiếp; cờ đóng băng thuộc về clip cũ.
  frozen = false;
  clearTimeout(henNap);
  player.src = item.videoUrl;
  applyVolume();
  player.currentTime = 0;

  henNap = setTimeout(() => {
    if (current !== item || player.readyState >= 1) return;
    baoLoi(item, "khong-nap", { readyState: player.readyState, networkState: player.networkState });
    reportEnded();
  }, CHO_NAP_MS);

  // Report the real length so the server can size its own fallback timer to
  // this clip. Without it a throttled/backgrounded tab that never reaches
  // "ended" would wedge the channel's queue until the long safety timeout.
  player.addEventListener(
    "loadedmetadata",
    () => {
      if (current !== item) return;
      clearTimeout(henNap);
      if (isFinite(player.duration)) {
        socket.emit("playback-duration", {
          channelId,
          duration: player.duration,
          playId: item.playId,
        });
      }
    },
    { once: true }
  );

  player.addEventListener("loadeddata", showPlayer, { once: true });

  const playPromise = player.play();
  if (playPromise && playPromise.catch) {
    playPromise.catch((err) => {
      // Autoplay with sound blocked (e.g. plain browser tab without prior
      // interaction). OBS's browser source does not have this restriction.
      // AbortError = clip bị thay/dọn giữa chừng — chuyện thường, không ghi.
      if (current === item && err?.name !== "AbortError") baoLoi(item, "khong-phat", { ten: err?.name || null });
    });
  }
}

// Đổi sang video khác khi đang phát thì mờ đi trước rồi mới đổi src.
//
// Bấm một ô Stream Deck khác lúc đang phát sẽ khiến server gửi "stop" rồi "play"
// ngay trong cùng một nhịp. Nếu gán src mới lúc phần tử vẫn còn rõ thì nó trắng
// mất một khung — đúng cú chớp gây khó chịu. Mờ hết rồi mới đổi thì cú đổi nằm
// gọn sau lớp trong suốt.
function playVideo(item) {
  clearTimeout(fadeTimer);
  if (player.classList.contains("visible")) {
    hidePlayer();
    fadeTimer = setTimeout(() => startLoad(item), FADE_MS);
    return;
  }
  startLoad(item);
}

// Mờ đi trước, dọn src sau khi mờ xong — gỡ src ngay sẽ làm phần tử trắng bốp
// một cái thay vì tắt dần.
function resetPlayer() {
  clearTimeout(fadeTimer);
  hidePlayer();
  current = null;
  fadeTimer = setTimeout(() => {
    player.pause();
    player.removeAttribute("src");
    player.load();
  }, FADE_MS);
}

// Báo về đúng MỘT lần cho mỗi clip.
//
// "ended" và "error" cùng gọi vào đây, và việc dọn src ở resetPlayer() cũng làm
// phần tử bắn ra "error" — nên nếu không chốt lại thì một clip có thể báo kết
// thúc hai lần, và lần thứ hai rơi vào lúc clip kế tiếp vừa bắt đầu. Server sẽ
// tưởng clip mới đã xong và kéo tiếp món sau ra: trên sóng thành hai hiệu ứng
// chồng lên nhau.
function reportEnded() {
  const finished = current;
  resetPlayer();
  if (!finished) return;
  socket.emit("playback-ended", { channelId, playId: finished.playId });
}

player.addEventListener("ended", reportEnded);
player.addEventListener("error", () => {
  // "error" muộn của một src đã bị thay (dọn src ở resetPlayer) tới lúc clip
  // mới đã bắt đầu nạp thì player.error đã về null — không được kết thúc hộ
  // clip mới, nếu không nó bị nhảy qua mà không ai thấy.
  if (!player.error) return;
  if (current) baoLoi(current, "loi-video", { ma: player.error.code, chu: String(player.error.message || "").slice(0, 160) });
  reportEnded();
});

// A background browser tab (e.g. testing Overlay and Deck in two tabs) gets
// paused mid-playback by Chrome's tab throttling and never reaches "ended",
// wedging the queue forever. Resume it the moment the tab is visible again.
// A real OBS Browser Source is not a backgrounded tab, so this never fires there.
document.addEventListener("visibilitychange", () => {
  // `frozen` phải chặn ở đây, nếu không lưới an toàn này sẽ tự cho chạy lại một
  // clip mà người vận hành vừa cố ý bấm dừng.
  if (!frozen && !document.hidden && player.src && player.paused && !player.ended) {
    player.play().catch(() => {});
  }
});

// Dừng / chạy tiếp. Cố tình không đụng tới src và không đổi độ mờ: đóng băng là
// giữ NGUYÊN khung hình đang có trên sóng, chứ không phải làm nó biến mất.
// ---------- Thanh thời gian còn lại của hiệu ứng combo (28-09-2026) ----------
//
// Server (baoComboDem trong trigger-engine.js) gửi "combo-dem" { conMs, tongMs,
// dem } mỗi khi clip của một chuỗi combo bắt đầu, biết độ dài, hay combo tăng
// thêm lần lặp. Thanh chạy tuyến tính về 0 trong conMs; conMs = 0 là cất đi.
const demEl = document.getElementById("combo-dem");
const demRay = demEl?.querySelector(".ray i");
const demNhan = demEl?.querySelector(".nhan");
const demGiay = demEl?.querySelector(".giay");
let demHet = 0; // mốc (performance.now) thanh về 0
let demTong = 1;
let demCon = 0; // còn bao nhiêu ms lúc bị đóng băng (nút Dừng)
let demNhip = null;

function veGiayDem() {
  const con = Math.max(0, demHet - performance.now());
  demGiay.textContent = `${Math.ceil(con / 1000)}s`;
  if (con <= 0) anDem();
}

function chayDem(conMs) {
  const tiLe = Math.max(0, Math.min(1, conMs / (demTong || conMs)));
  demRay.style.transition = "none";
  demRay.style.transform = `scaleX(${tiLe})`;
  void demRay.offsetWidth; // chốt vị trí rồi mới cho chạy
  demRay.style.transition = `transform ${conMs}ms linear`;
  demRay.style.transform = "scaleX(0)";
  demHet = performance.now() + conMs;
  clearInterval(demNhip);
  demNhip = setInterval(veGiayDem, 200);
  veGiayDem();
}

function anDem() {
  if (!demEl) return;
  clearInterval(demNhip);
  demNhip = null;
  demCon = 0;
  demEl.classList.remove("hien");
}

socket.on("combo-dem", ({ conMs, tongMs, dem } = {}) => {
  if (!demEl) return;
  const con = Number(conMs) || 0;
  if (con <= 0) return anDem();
  demTong = Math.max(con, Number(tongMs) || con);
  demNhan.textContent = `COMBO ×${Math.max(1, Number(dem) || 1)}`;
  demEl.classList.add("hien");
  if (frozen) {
    demCon = con;
    return;
  }
  chayDem(con);
});

socket.on("pause", () => {
  // Đóng băng thanh combo đúng chỗ đang đứng.
  if (demEl?.classList.contains("hien") && demNhip) {
    demCon = Math.max(0, demHet - performance.now());
    const tiLe = demTong ? demCon / demTong : 0;
    demRay.style.transition = "none";
    demRay.style.transform = `scaleX(${tiLe})`;
    clearInterval(demNhip);
    demNhip = null;
  }
  frozen = true;
  player.pause();
});

socket.on("resume", () => {
  if (demEl?.classList.contains("hien") && demCon > 0) chayDem(demCon);
  frozen = false;
  if (player.src && player.paused && !player.ended) player.play().catch(() => {});
});

socket.on("play", playVideo);
// Server-initiated stop (e.g. clicking a playing Deck tile again) — the
// server already advances the queue itself, so just cut the video locally
// without reporting back.
socket.on("stop", () => {
  anDem();
  resetPlayer();
});

// Tiếng thì giao hẳn cho bộ phát dùng chung — xem public/shared/phat-tieng.js.
// Trang loa máy (public/loa-may) chạy đúng bộ mã này, nên một ô âm thanh nghe
// y hệt nhau dù nó đi ra bằng Browser Source hay bằng loa của máy.
taoBoPhatTieng(socket);
