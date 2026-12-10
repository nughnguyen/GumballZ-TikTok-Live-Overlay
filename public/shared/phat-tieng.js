// Bộ phát tiếng dùng chung cho HAI trang:
//
//   • public/overlay      — tiếng đi ra bằng Browser Source trong OBS
//   • public/loa-may      — tiếng đi ra bằng LOA MÁY NÀY, qua chính app
//
// Từ 21-09-2026 loa máy là đường mặc định (xem sound_slots.channel_id = NULL
// trong server/db.js). Hai trang chạy đúng một bộ mã vì mọi thứ khó ở đây —
// cắt hai đầu, fade, lưới chặn điểm cuối, báo về cho server — không được phép
// có hai bản khác nhau rồi lệch nhau dần.
//
// Cách dùng: taoBoPhatTieng(socket). Nó tự nghe "master-volume", "play-sound",
// "stop-sound", "pause-sound", "resume-sound" và "stop-all-sounds" trên chính
// socket đó.
window.taoBoPhatTieng = function (socket) {
  // Âm lượng tổng của app, nhân với âm lượng riêng của từng ô. Server đẩy
  // xuống lúc vào phòng và mỗi lần người dùng kéo thanh trượt.
  let masterVolume = 100;

  socket.on("master-volume", ({ volume } = {}) => {
    if (!Number.isFinite(Number(volume))) return;
    masterVolume = Number(volume);
    apDungAmLuongTieng();
  });

  // Tiếng chạy HOÀN TOÀN tách khỏi video hiệu ứng. Không dùng chung phần tử,
  // không dùng chung playId, không đụng tới hàng đợi của kênh — nên một tiếng vỗ
  // tay không bao giờ cắt được clip đang trên sóng, và năm tiếng cùng lúc thì
  // chồng lên nhau đúng như người bấm mong đợi.
  //
  // Mỗi lượt phát là một phần tử Audio dựng mới rồi vứt đi khi hết. Giữ sẵn một
  // phần tử cho mỗi ô rồi phát lại nghe có vẻ tiết kiệm hơn, nhưng một phần tử
  // chỉ chạy được một lượt tại một thời điểm — bấm ô đó lần thứ hai lúc nó còn
  // đang kêu sẽ tua tiếng cũ về đầu thay vì chồng thêm một tiếng nữa.
  const tiengDangKeu = new Map(); // playId -> { el, slotId, volume, fade, nhip, hen }

  function amLuongTieng(volume) {
    return Math.min(1, Math.max(0, (Number(volume) / 100) * (masterVolume / 100)));
  }

  // Âm lượng thật của một lượt phát = âm lượng ô × âm lượng tổng × hệ số fade
  // của hai đầu đoạn × hệ số fade "tay" (bấm tắt / tạm dừng / chạy tiếp). Giữ
  // tách nhau vì chúng đổi vào những lúc khác nhau: ô thì lúc người dùng chỉnh,
  // tổng thì lúc kéo thanh trượt giữa buổi live, fade thì mỗi 25ms.
  function apDungAmLuong(t) {
    t.el.volume = Math.min(1, Math.max(0, amLuongTieng(t.volume) * t.fade * (t.tay ?? 1)));
  }

  // Kéo hệ số "tay" từ chỗ đang đứng tới `den` trong `ms` mili giây (28-09-2026):
  // bấm tắt / tạm dừng thì nhỏ dần về 0, chạy tiếp thì to dần về 1 — không còn
  // cắt cái "tách" giữa bài.
  function keoTay(t, den, ms, xong) {
    clearInterval(t.nhipTay);
    t.nhipTay = null;
    const tu = t.tay ?? 1;
    if (!(ms > 0)) {
      t.tay = den;
      apDungAmLuong(t);
      xong?.();
      return;
    }
    const luc = performance.now();
    t.nhipTay = setInterval(() => {
      const k = Math.min(1, (performance.now() - luc) / ms);
      t.tay = tu + (den - tu) * k;
      apDungAmLuong(t);
      if (k >= 1) {
        clearInterval(t.nhipTay);
        t.nhipTay = null;
        xong?.();
      }
    }, NHIP_FADE_MS);
  }

  function apDungAmLuongTieng() {
    for (const t of tiengDangKeu.values()) apDungAmLuong(t);
  }

  // `fadeMs` > 0: nhỏ dần rồi mới tháo (bấm ô). Rời Map ngay từ đầu — lượt mới
  // của cùng ô (SFX bấm lại) mang playId khác và chạy song song trong lúc lượt
  // cũ đang nhỏ dần.
  function boTieng(playId, { baoVe = false, fadeMs = 0 } = {}) {
    const t = tiengDangKeu.get(playId);
    if (!t) return;
    tiengDangKeu.delete(playId);
    clearTimeout(t.hen);
    t.el.onended = null;
    t.el.onerror = null;
    if (fadeMs > 0 && !t.el.paused) {
      keoTay(t, 0, fadeMs, () => thaoTieng(t));
    } else thaoTieng(t);
    if (baoVe) socket.emit("sound-ended", { slotId: t.slotId, playId });
  }

  function thaoTieng(t) {
    clearInterval(t.nhip);
    clearInterval(t.nhipTay);
    clearTimeout(t.hen);
    t.el.pause();
    // Cắt nguồn hẳn: để nguyên thì file vẫn tải tiếp trong nền sau khi đã tắt.
    // Gỡ src làm phần tử bắn ra "error", nên hai tay nghe đã bị tháo trước đó —
    // nếu không, cú dọn dẹp này tự báo về server một lần nữa cho một lượt phát đã
    // xong, và server sẽ tắt đèn của lượt phát KẾ TIẾP.
    t.el.onended = null;
    t.el.onerror = null;
    t.el.removeAttribute("src");
    try {
      t.el.load();
    } catch {}
  }

  // Khoảng phát và fade (từ 20-09-2026).
  //
  // Ô âm thanh cắt được hai đầu: chạy từ startMs tới endMs thay vì cả file, với
  // một quãng fade ở mỗi đầu (mặc định 100ms) để không nghe thấy tiếng "tách" khi
  // cắt giữa sóng âm. Mấy con số này thuộc về Ô chứ không thuộc về file — xem
  // sound_slots trong server/db.js.
  //
  // Vì sao KHÔNG dùng Web Audio cho fade dù nó mượt hơn:
  // createMediaElementSource() dời hẳn đường tiếng của phần tử sang AudioContext,
  // và một context đang "suspended" (trình duyệt thường, chưa ai bấm vào trang)
  // thì phần tử im hoàn toàn — mất tiếng còn tệ hơn nhiều so với một quãng fade
  // hơi gằn. Nhịp 25ms trên el.volume thì tệ nhất cũng chỉ trở về đúng hành vi cũ
  // là cắt thẳng.
  const NHIP_FADE_MS = 25;

  socket.on("play-sound", ({ playId, slotId, soundUrl, volume, startMs, endMs, fadeInMs, fadeOutMs, lap } = {}) => {
    if (!soundUrl || playId == null) return;

    const batDau = Math.max(0, Number(startMs) || 0) / 1000;
    const cuoiDat = Number(endMs) > 0 ? Number(endMs) / 1000 : null;
    const fadeVao = Math.max(0, Number(fadeInMs) || 0) / 1000;
    const fadeRa = Math.max(0, Number(fadeOutMs) || 0) / 1000;

    const el = new Audio(soundUrl);
    el.preload = "auto";

    // Bắt đầu ở 0 nếu có fade vào, để khung âm thanh đầu tiên đã nằm trong quãng
    // tăng dần chứ không bật lên hết cỡ rồi mới tụt xuống.
    const t = { el, slotId, volume, fade: fadeVao > 0 ? 0 : 1, tay: 1, nhip: null, nhipTay: null, hen: null };
    t.fadeRaMs = Math.round(fadeRa * 1000);
    tiengDangKeu.set(playId, t);
    apDungAmLuong(t);

    const xong = () => boTieng(playId, { baoVe: true });

    // Vòng lặp (từ 27-09-2026): tới điểm cuối thì quay về điểm đầu thay vì tắt,
    // cho tới khi có người bấm ô lần nữa (server gửi "stop-sound").
    //
    // Không dùng el.loop của trình duyệt: nó chỉ biết lặp CẢ FILE, còn ô âm
    // thanh thì thường lặp một đoạn đã cắt. Tự quay về cũng cho một chỗ để báo
    // lại độ dài mỗi vòng — server thu lưới an toàn về "độ dài một vòng + 2
    // giây", nên trang chết giữa chừng thì đèn ô vẫn tự tắt, còn trang sống thì
    // mỗi vòng lại lùi lưới đó ra thêm một vòng.
    let dau = batDau;
    let cuoi = null;
    const baoDoDai = () => {
      if (cuoi != null && isFinite(cuoi)) {
        socket.emit("sound-duration", { slotId, duration: Math.max(0.1, cuoi - dau), playId });
      }
    };
    const henDiemCuoi = () => {
      clearTimeout(t.hen);
      if (cuoi == null || !isFinite(cuoi)) return;
      // Đệm rất mỏng: hẹn lại chỉ xảy ra sát điểm cuối, trễ thêm chút nào là
      // bấy nhiêu mili giây im lặng giữa hai vòng.
      t.hen = setTimeout(denCuoi, Math.max(0, (cuoi - el.currentTime) * 1000) + 8);
    };
    const vongLai = () => {
      try {
        el.currentTime = dau;
      } catch {}
      if (el.paused) el.play().catch(xong);
      baoDoDai();
      henDiemCuoi();
    };
    // Tạm dừng / chạy tiếp (ô Music, 28-09-2026). Lúc dừng bỏ hẹn điểm cuối;
    // chạy tiếp thì hẹn lại theo chỗ đang đứng và báo server quãng CÒN LẠI để
    // nó hẹn lại lưới an toàn cho đúng.
    t.dungLai = (ms) => {
      if (t.dung) return;
      t.dung = true;
      clearTimeout(t.hen);
      keoTay(t, 0, ms, () => {
        if (t.dung) el.pause();
      });
    };
    t.chayTiep = (ms) => {
      if (!t.dung) return;
      t.dung = false;
      el.play().catch(xong);
      keoTay(t, 1, ms);
      if (cuoi != null && isFinite(cuoi)) {
        socket.emit("sound-duration", { slotId, duration: Math.max(0.1, cuoi - el.currentTime), playId });
      }
      henDiemCuoi();
    };

    function denCuoi() {
      if (!tiengDangKeu.has(playId) || t.dung) return;
      if (!lap) return xong();
      // Hẹn giờ có thể nổ SỚM hơn đồng hồ phát (file đang nạp dở, tiếng khựng
      // lại mà hẹn giờ thì vẫn chạy). Chưa tới điểm cuối thì hẹn lại cho phần
      // còn thiếu, đừng cắt hụt đuôi vòng đang phát.
      if (cuoi != null && el.currentTime < cuoi - 0.02 && !el.ended) return henDiemCuoi();
      vongLai();
    }

    el.addEventListener(
      "loadedmetadata",
      () => {
        const daiFile = isFinite(el.duration) ? el.duration : null;
        // Điểm cuối thật: điểm người dùng đặt, nhưng không vượt quá file. File có
        // thể đã bị thay bằng bản ngắn hơn kể từ lúc cắt.
        cuoi = cuoiDat != null ? (daiFile != null ? Math.min(cuoiDat, daiFile) : cuoiDat) : daiFile;

        // Điểm bắt đầu nằm ngoài file (file bị thay bằng bản ngắn hơn) thì chạy
        // từ đầu còn hơn là im lặng một cách khó hiểu.
        dau = daiFile != null && batDau >= daiFile ? 0 : batDau;
        if (dau > 0) {
          try {
            el.currentTime = dau;
          } catch {}
        }

        // Báo độ dài ĐÃ CẮT, không phải độ dài file: lưới an toàn của server phải
        // vừa với quãng thật sự kêu, nếu không ô sáng đèn thêm mấy phút sau khi
        // tiếng đã tắt. Ô lặp thì báo độ dài MỘT VÒNG, và báo lại mỗi vòng.
        baoDoDai();

        // Nhịp fade + chốt điểm cuối. Chỉ dựng khi thật sự có việc để làm.
        if (fadeVao > 0 || fadeRa > 0) {
          t.nhip = setInterval(() => {
            const vao = fadeVao > 0 ? (el.currentTime - dau) / fadeVao : 1;
            const ra = fadeRa > 0 && cuoi != null ? (cuoi - el.currentTime) / fadeRa : 1;
            t.fade = Math.max(0, Math.min(1, vao, ra));
            apDungAmLuong(t);
          }, NHIP_FADE_MS);
        }

        if (cuoi != null && isFinite(cuoi)) {
          // Hai lớp chặn cho điểm cuối, vì mỗi lớp hỏng một kiểu: setTimeout bị
          // bóp ga khi OBS hạ nhịp trang, còn "timeupdate" chỉ bắn khoảng 4 lần
          // mỗi giây nên một mình nó thì trễ tới một phần tư giây.
          t.hen = setTimeout(denCuoi, Math.max(0, (cuoi - dau) * 1000) + 30);
          el.addEventListener("timeupdate", () => {
            if (el.currentTime >= cuoi) denCuoi();
          });
        }
      },
      { once: true }
    );

    // Hết bài là tự tắt và tự báo về — không ai phải bấm gì cả. Ô lặp thì quay
    // lại điểm đầu.
    el.onended = denCuoi;
    el.onerror = xong;

    el.play().catch(() => {
      // Trình duyệt thường chặn tự phát khi trang chưa được bấm vào. Browser
      // Source của OBS không có hạn chế đó, nên nhánh này chỉ chạm tới khi ai đó
      // mở /overlay bằng tab thường để xem thử.
      xong();
    });
  });

  socket.on("stop-sound", ({ playId, fadeMs } = {}) => boTieng(playId, { fadeMs: Number(fadeMs) || 0 }));
  socket.on("pause-sound", ({ playId, fadeMs } = {}) => tiengDangKeu.get(playId)?.dungLai?.(Number(fadeMs) || 0));
  socket.on("resume-sound", ({ playId, fadeMs } = {}) => tiengDangKeu.get(playId)?.chayTiep?.(Number(fadeMs) || 0));

  // Tắt hết: mỗi tiếng nhỏ dần theo quãng fade ra của chính ô đó.
  function tatHet() {
    for (const [playId, t] of [...tiengDangKeu]) boTieng(playId, { fadeMs: t.fadeRaMs || 0 });
  }

  socket.on("stop-all-sounds", tatHet);

  return { tatHet };
};
