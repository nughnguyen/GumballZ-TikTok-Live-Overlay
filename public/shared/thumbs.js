// Ảnh đại diện cho clip hiệu ứng: chụp một lần, cất lại, không giữ <video> nào sống.
//
// Vì sao cần file này. Thư viện và Stream Deck đều vẽ hàng chục ô, mỗi ô là một
// clip 20–60MB. Trước đây mỗi ô là một thẻ <video> thật: nạp metadata, tua tới
// 80% rồi ĐỨNG NGUYÊN ở đó suốt buổi. Trình duyệt không dọn thứ còn nằm trong
// DOM, nên 28 ô nghĩa là 28 bộ giải mã cùng sống cộng với phần video đã tải nằm
// lại trong RAM — riêng cửa sổ quản trị đo được gần 3GB, và mỗi lần mở lại cửa
// sổ là đọc lại ~60MB từ đĩa.
//
// Cách làm ở đây: mượn thẻ <video> đúng một lần, vẽ khung hình ra canvas, nén
// WebP rồi THÁO thẻ <video> ra ngay. Ảnh cất trong IndexedDB nên lần mở sau
// không đọc lại một byte video nào.
//
// WebP chứ không phải JPEG: clip hiệu ứng gần như luôn có nền trong suốt, mà
// JPEG không mang nổi kênh alpha — nền trong suốt sẽ thành một mảng đen đặc,
// che mất đúng cái ảnh nền xem trước đặt ở dưới. WebP giữ được alpha. Trình
// duyệt nào không mã hoá được WebP thì canvas tự lùi về PNG, vẫn có alpha, chỉ
// nặng hơn.
window.Thumbs = (function () {
  // Đổi tên kho khi đổi cỡ ảnh (29-09-2026: 200 → 360px) để ảnh cũ nhỏ không
  // bị dùng lại; kho cũ xoá đi trong openDb().
  const DB_NAME = "gumballz-thumbs-360";
  const DB_CU = ["gumballz-thumbs"];
  const STORE = "frames";

  // 360px: khung "Tự động" của ô Stream Deck phóng riêng vùng có hình của clip
  // (thường chỉ chiếm 40–60% bề ngang khung) lên cả ô — ảnh 200px cũ phóng lên
  // như vậy thì nhoè. Một ảnh ~50–80KB, trần 400 ảnh vẫn chỉ vài chục MB.
  const WIDTH = 360;
  const QUALITY = 0.72;

  // Chỉ cho hai clip được giải mã cùng lúc. Đây là toàn bộ lý do bản cũ nặng:
  // không giới hạn thì mở thư viện là bật cùng lúc mấy chục bộ giải mã.
  const MAX_ACTIVE = 2;

  // Clip nặng nằm trên ổ chậm vẫn phải kịp. Quá hạn thì bỏ ô đó chứ không giữ
  // một thẻ <video> treo lơ lửng.
  const CAPTURE_TIMEOUT_MS = 30000;

  // Trần số ảnh giữ lại, ~30KB một ảnh nên nhiều nhất khoảng 12MB. Xem keepOnly().
  const MAX_ENTRIES = 400;

  // Nghỉ giữa hai clip lúc nạp sẵn. Xem warm(): nạp sẵn phải là việc làm lúc
  // rảnh, không được biến thành một đợt tải nặng thứ hai.
  const WARM_GAP_MS = 500;

  const urls = new Map(); // key -> object URL, sống theo vòng đời trang
  const failed = new Set(); // key hỏng — đừng thử lại mỗi lần vẽ lại ô
  const inFlight = new Map(); // key -> Promise, để hai ô cùng clip chỉ chụp một lần
  const waiting = []; // hàng đợi chờ tới lượt giải mã
  let active = 0;

  const keyOf = (filename, percent) => `${filename}@${Math.round(Number(percent) || 0)}`;
  const fileOf = (key) => key.slice(0, key.lastIndexOf("@"));

  // ---------- Kho ảnh ----------
  // IndexedDB chứ không phải localStorage: ảnh cất thẳng dạng Blob nhị phân,
  // không phải cõng thêm 33% vì base64, và không đụng trần 5MB.

  let dbPromise = null;
  function openDb() {
    if (dbPromise) return dbPromise;
    for (const cu of DB_CU) {
      try {
        indexedDB.deleteDatabase(cu);
      } catch {
        /* không xoá được thì thôi, chỉ tốn chỗ */
      }
    }
    dbPromise = new Promise((resolve) => {
      let req;
      try {
        req = indexedDB.open(DB_NAME, 1);
      } catch {
        return resolve(null);
      }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      // Không mở được kho thì vẫn chạy, chỉ là mỗi lần mở cửa sổ phải chụp lại.
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    });
    return dbPromise;
  }

  async function store(mode, fn) {
    const db = await openDb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        // Đừng đổi undefined thành một giá trị "coi như có": get() trượt khoá
        // cũng trả undefined, mà lúc đó phải là null để bên gọi biết là chưa có
        // ảnh và đi chụp.
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  const readBlob = (key) => store("readonly", (s) => s.get(key));
  const writeBlob = (key, blob) => store("readwrite", (s) => s.put(blob, key));
  const allKeys = () => store("readonly", (s) => s.getAllKeys());
  const dropKey = (key) => store("readwrite", (s) => s.delete(key));
  // Hỏi "đã có chưa" mà không kéo cả ảnh ra khỏi kho.
  const hasKey = async (key) => Boolean(await store("readonly", (s) => s.getKey(key)));

  // ---------- Chụp khung hình ----------

  function capture(filename, percent) {
    return new Promise((resolve) => {
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.preload = "metadata";

      let settled = false;
      const finish = (blob) => {
        if (settled) return;
        settled = true;
        clearTimeout(watchdog);
        // Tháo nguồn rồi load() lại: đây mới là lúc trình duyệt thả bộ giải mã
        // và phần video đã tải. Bỏ tham chiếu JS không thôi thì phải chờ GC.
        video.removeAttribute("src");
        try {
          video.load();
        } catch {}
        resolve(blob);
      };
      const watchdog = setTimeout(() => finish(null), CAPTURE_TIMEOUT_MS);

      video.addEventListener(
        "loadedmetadata",
        () => {
          if (!video.duration || !isFinite(video.duration)) return finish(null);
          video.currentTime = video.duration * (percent / 100);
        },
        { once: true }
      );

      // Chỉ vẽ khi ĐÃ tua xong. Vẽ lúc vừa có metadata thì bắt phải khung đen
      // đầu clip — clip hiệu ứng nào cũng mở đầu bằng vài giây trong suốt.
      video.addEventListener(
        "seeked",
        () => {
          const w = video.videoWidth;
          const h = video.videoHeight;
          if (!w || !h) return finish(null);
          const scale = Math.min(1, WIDTH / w);
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          try {
            canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
          } catch {
            return finish(null);
          }
          canvas.toBlob((blob) => finish(blob), "image/webp", QUALITY);
        },
        { once: true }
      );

      video.addEventListener("error", () => finish(null), { once: true });
      video.src = `/uploads/${encodeURIComponent(filename)}`;
    });
  }

  // Xếp hàng để không bao giờ có quá MAX_ACTIVE bộ giải mã cùng chạy.
  function queued(filename, percent) {
    return new Promise((resolve) => {
      waiting.push(() => capture(filename, percent).then(resolve));
      pump();
    });
  }

  function pump() {
    while (active < MAX_ACTIVE && waiting.length) {
      const job = waiting.shift();
      active++;
      job().finally(() => {
        active--;
        pump();
      });
    }
  }

  // ---------- Bên ngoài dùng ----------

  // Lo cho ảnh có mặt trong kho, trả về Blob. KHÔNG tạo object URL: người gọi
  // chỉ muốn nạp sẵn thì không việc gì phải giữ thêm một tham chiếu trong RAM.
  async function ensure(filename, percent) {
    const key = keyOf(filename, percent);
    if (failed.has(key)) return null;
    if (inFlight.has(key)) return inFlight.get(key);

    const work = (async () => {
      let blob = await readBlob(key);
      if (!blob) {
        blob = await queued(filename, Math.min(100, Math.max(0, Number(percent) || 0)));
        if (blob) await writeBlob(key, blob);
      }
      if (!blob) failed.add(key);
      return blob;
    })();

    inFlight.set(key, work);
    try {
      return await work;
    } finally {
      inFlight.delete(key);
    }
  }

  // Trả về địa chỉ ảnh dùng được cho <img src>, hoặc null nếu không chụp nổi —
  // ô để trống thì vẫn còn lớp nền xem trước ở dưới, không phải mảng đen.
  async function get(filename, percent) {
    if (!filename) return null;
    const key = keyOf(filename, percent);
    if (urls.has(key)) return urls.get(key);
    const blob = await ensure(filename, percent);
    if (!blob) return null;
    // Hai ô cùng một clip chờ song song thì cả hai cùng tới đây; ô nào tới sau
    // dùng lại URL của ô trước, đừng để rơi lại một object URL mồ côi.
    if (urls.has(key)) return urls.get(key);
    const url = URL.createObjectURL(blob);
    urls.set(key, url);
    return url;
  }

  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // Chờ tới lúc trình duyệt rảnh tay. Không có requestIdleCallback thì nhường
  // một nhịp là đủ — phần hãm chính nằm ở WARM_GAP_MS.
  const idleTick = () =>
    new Promise((resolve) => {
      if (typeof requestIdleCallback === "function") {
        requestIdleCallback(() => resolve(), { timeout: 3000 });
      } else {
        setTimeout(resolve, 0);
      }
    });

  // Nạp sẵn cả bộ, chậm rãi, lúc máy rảnh.
  //
  // Vì sao cần. Chuyển giữa "Phát Video Tự Động" và "Stream Deck" là hai lần dựng
  // lại trang từ đầu, và ô nào chưa có ảnh trong kho thì phải giải mã clip ngay
  // tại chỗ — CPU vọt lên đúng vào giây người dùng vừa bấm chuyển. Nạp trước
  // một lượt lúc rảnh thì từ đó về sau mọi lần chuyển chỉ còn là đọc ảnh.
  //
  // MỘT clip một lúc và có nghỉ giữa hai clip. Hàng đợi cho phép chạy hai, nên
  // luôn còn đúng một chỗ trống cho ô mà người dùng đang thật sự nhìn: việc nạp
  // sẵn không bao giờ được chen trước việc đang cần.
  let warming = false;
  async function warm(items) {
    if (warming) return;
    warming = true;
    try {
      const have = new Set((await allKeys()) || []);
      const todo = [];
      const seen = new Set();
      for (const item of items || []) {
        if (!item || !item.filename) continue;
        const key = keyOf(item.filename, item.percent);
        if (have.has(key) || seen.has(key)) continue;
        seen.add(key);
        todo.push(item);
      }

      for (const item of todo) {
        await idleTick();
        // Hỏi lại ngay trước khi chụp: một cửa sổ khác cũng đang nạp sẵn có thể
        // đã làm xong clip này rồi.
        if (!(await hasKey(keyOf(item.filename, item.percent)))) {
          await ensure(item.filename, item.percent);
        }
        await pause(WARM_GAP_MS);
      }
    } finally {
      warming = false;
    }
  }

  function forget(key) {
    const url = urls.get(key);
    if (url) URL.revokeObjectURL(url);
    urls.delete(key);
    failed.delete(key);
  }

  // Video bị xoá thì ảnh của nó cũng đi theo, kể cả các mốc tua khác nhau.
  async function purge(filename) {
    const keys = (await allKeys()) || [];
    for (const key of keys) {
      if (fileOf(key) !== filename) continue;
      await dropKey(key);
      forget(key);
    }
  }

  // Dọn ảnh của những video không còn trong thư viện. Trang quản trị biết danh
  // sách đầy đủ nên gọi hàm này mỗi lần nạp — Stream Deck chỉ biết các ô của nó
  // nên không được phép dọn.
  //
  // Dọn xong còn chốt một trần số lượng. Mỗi mốc tua là một khoá riêng, nên một
  // người hay kéo thanh "khung hình đại diện" có thể để lại cả trăm ảnh cho
  // cùng một clip. Cắt bớt thì lần sau chụp lại, không mất gì ngoài vài giây.
  async function keepOnly(filenames) {
    const alive = new Set(filenames);
    let keys = (await allKeys()) || [];
    const dead = keys.filter((key) => !alive.has(fileOf(key)));
    for (const key of dead) {
      await dropKey(key);
      forget(key);
    }
    keys = keys.filter((key) => alive.has(fileOf(key)));

    // Bỏ mốc tua lạ trước, giữ mốc mặc định 80% tới cùng: đó là mốc mà thư viện
    // và mọi ô deck chưa chỉnh tay đều dùng, tức là thứ hay được cần nhất.
    if (keys.length > MAX_ENTRIES) {
      const spare = keys.filter((key) => !key.endsWith("@80"));
      const rest = keys.filter((key) => key.endsWith("@80"));
      for (const key of [...spare, ...rest].slice(0, keys.length - MAX_ENTRIES)) {
        await dropKey(key);
        forget(key);
      }
    }
  }

  return { get, warm, purge, keepOnly };
})();
