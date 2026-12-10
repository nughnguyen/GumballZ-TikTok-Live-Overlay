// Bộ cắt đoạn nhạc cho luật "Phát âm thanh" (31-10-2026, chủ yêu cầu): nhìn thấy
// dáng sóng, kéo hai tay nắm, kéo cả đoạn, hoặc quét một đoạn mới ngay trên sóng.
//
// Hai ô "Từ giây / đến giây" vẫn là nơi giữ số thật (app.js đọc chúng khi Lưu):
// kéo trên sóng thì ghi vào ô, gõ vào ô thì sóng vẽ lại — hai đường luôn khớp.
// Cùng kiểu với bộ cắt của Bàn âm thanh (public/deck/sound-board.js), kể cả trần
// 12MB cho việc giải mã để vẽ sóng: file lớn hơn vẫn kéo được, chỉ không có hình.
window.CatAmLuat = (function () {
  const TRAN_VE_SONG = 12 * 1024 * 1024;
  const CACH_TOI_THIEU_MS = 100;
  const $ = (id) => document.getElementById(id);

  const track = $("rule-am-song");
  if (!track) return { chon() {}, theoNghe() {} };
  const canvas = track.querySelector(".cl-song");
  const moTrai = track.querySelector(".cl-mo-trai");
  const moPhai = track.querySelector(".cl-mo-phai");
  const vung = track.querySelector(".cl-vung");
  const tayDau = track.querySelector(".cl-tay-dau");
  const tayCuoi = track.querySelector(".cl-tay-cuoi");
  const vach = track.querySelector(".cl-vach");
  const oTu = $("rule-am-tu");
  const oDen = $("rule-am-den");
  const nhanDau = $("rule-am-nhan-dau");
  const nhanCuoi = $("rule-am-nhan-cuoi");
  const nhanDai = $("rule-am-nhan-dai");
  const nhanSong = $("rule-am-song-trang-thai");

  let url = "";
  let daiMs = 0; // chỉ biết sau loadedmetadata; 0 = chưa kéo được
  let dinh = null; // đỉnh sóng đã giải mã (Float32Array, mỗi phần tử một cột) của `url`
  const boNho = new Map(); // url -> dinh, để mở lại luật không phải giải mã lại

  const docGiay = (v) => {
    const s = String(v ?? "").trim().replace(",", ".");
    if (!s) return null;
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? n * 1000 : null;
  };
  const raChu = (ms) => String(Math.round(ms / 10) / 100);
  const dinhDang = (ms) => {
    const g = Math.max(0, ms) / 1000;
    const p = Math.floor(g / 60);
    return `${p}:${(g - p * 60).toFixed(2).padStart(5, "0")}`;
  };
  const tuMs = () => docGiay(oTu.value) ?? 0;
  const denMs = () => {
    const d = docGiay(oDen.value);
    return d == null ? daiMs : Math.min(d, daiMs || d);
  };

  // ---------- Vẽ ----------

  function veSong() {
    const rong = (canvas.width = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio)));
    const cao = (canvas.height = Math.max(1, Math.round(canvas.clientHeight * devicePixelRatio)));
    const g = canvas.getContext("2d");
    g.clearRect(0, 0, rong, cao);
    if (!dinh) return;
    const mau = g.createLinearGradient(0, 0, 0, cao);
    mau.addColorStop(0, "#ff6b81");
    mau.addColorStop(0.5, "#ff2d55");
    mau.addColorStop(1, "#ff6b81");
    g.fillStyle = mau;
    for (let x = 0; x < rong; x++) {
      const v = dinh[Math.floor((x / rong) * dinh.length)] || 0;
      const h = Math.max(1.5, v * cao * 0.9);
      g.fillRect(x, (cao - h) / 2, 1, h);
    }
  }

  function ve() {
    const tong = daiMs || 1;
    const a = Math.min(1, tuMs() / tong);
    const b = Math.min(1, Math.max(a, denMs() / tong));
    tayDau.style.left = `${a * 100}%`;
    tayCuoi.style.left = `${b * 100}%`;
    moTrai.style.width = `${a * 100}%`;
    moPhai.style.width = `${(1 - b) * 100}%`;
    vung.style.left = `${a * 100}%`;
    vung.style.width = `${(b - a) * 100}%`;
    track.classList.toggle("chua-san-sang", !daiMs);
    nhanDau.textContent = dinhDang(tuMs());
    nhanCuoi.textContent = daiMs ? dinhDang(denMs()) : "—";
    nhanDai.textContent = daiMs ? `Đoạn dài ${((denMs() - tuMs()) / 1000).toFixed(2)} giây / file ${(daiMs / 1000).toFixed(1)} giây` : "";
  }

  // Ghi vào hai ô. "đến giây" ôm tới cuối file thì để TRỐNG = "tới hết file",
  // để thay file dài hơn sau này vẫn phát hết.
  function ghi(tu, den) {
    oTu.value = raChu(Math.max(0, tu));
    oDen.value = daiMs && Math.abs(den - daiMs) < 40 ? "" : raChu(den);
    ve();
  }

  // ---------- Kéo ----------

  const msTaiX = (clientX) => {
    const r = track.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * daiMs;
  };

  function batDauKeo(e, di) {
    if (!daiMs) return;
    e.preventDefault();
    try {
      track.setPointerCapture(e.pointerId);
    } catch {}
    const move = (ev) => di(ev);
    const thoi = () => {
      track.releasePointerCapture?.(e.pointerId);
      track.removeEventListener("pointermove", move);
      track.removeEventListener("pointerup", thoi);
      track.removeEventListener("pointercancel", thoi);
      track.classList.remove("dang-keo");
    };
    track.classList.add("dang-keo");
    track.addEventListener("pointermove", move);
    track.addEventListener("pointerup", thoi);
    track.addEventListener("pointercancel", thoi);
  }

  track.addEventListener("pointerdown", (e) => {
    if (!daiMs || e.button > 0) return;
    const tu0 = tuMs();
    const den0 = denMs();
    if (e.target.closest(".cl-tay-dau")) {
      return batDauKeo(e, (ev) => ghi(Math.min(msTaiX(ev.clientX), denMs() - CACH_TOI_THIEU_MS), denMs()));
    }
    if (e.target.closest(".cl-tay-cuoi")) {
      return batDauKeo(e, (ev) => ghi(tuMs(), Math.max(msTaiX(ev.clientX), tuMs() + CACH_TOI_THIEU_MS)));
    }
    const moc = msTaiX(e.clientX);
    if (moc > tu0 && moc < den0) {
      // Bấm trong đoạn đang chọn: kéo cả đoạn, giữ nguyên độ dài.
      const dai = den0 - tu0;
      return batDauKeo(e, (ev) => {
        const tu = Math.min(daiMs - dai, Math.max(0, tu0 + msTaiX(ev.clientX) - moc));
        ghi(tu, tu + dai);
      });
    }
    // Bấm ngoài đoạn: quét một đoạn mới từ chỗ bấm.
    batDauKeo(e, (ev) => {
      const x = msTaiX(ev.clientX);
      const a = Math.min(moc, x);
      const b = Math.max(moc, x);
      if (b - a >= CACH_TOI_THIEU_MS) ghi(a, b);
    });
  });

  for (const o of [oTu, oDen]) o.addEventListener("input", ve);
  new ResizeObserver(() => {
    veSong();
    ve();
  }).observe(track);

  // ---------- Nạp file ----------

  async function giaiMa(u) {
    if (boNho.has(u)) return boNho.get(u);
    const res = await fetch(u);
    if (Number(res.headers.get("content-length") || 0) > TRAN_VE_SONG) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength > TRAN_VE_SONG) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    try {
      const am = await ctx.decodeAudioData(buf);
      // Gộp sẵn 2000 cột đỉnh: đủ nét cho mọi bề rộng khung, khỏi giữ cả file trong RAM.
      const data = am.getChannelData(0);
      const cot = 2000;
      const buoc = Math.max(1, Math.floor(data.length / cot));
      const out = new Float32Array(cot);
      let cao = 0;
      for (let c = 0; c < cot; c++) {
        let m = 0;
        for (let i = c * buoc, het = Math.min(data.length, i + buoc); i < het; i += 4) {
          const v = Math.abs(data[i]);
          if (v > m) m = v;
        }
        out[c] = m;
        if (m > cao) cao = m;
      }
      // Bài thu nhỏ tiếng vẫn thấy rõ dáng: chuẩn hoá theo đỉnh cao nhất.
      if (cao > 0) for (let c = 0; c < cot; c++) out[c] /= cao;
      boNho.set(u, out);
      return out;
    } finally {
      ctx.close?.();
    }
  }

  function chon(u) {
    url = u || "";
    daiMs = 0;
    dinh = null;
    veSong();
    ve();
    nhanSong.textContent = url ? "Đang đọc file…" : "Chưa chọn file âm thanh";
    if (!url) return;
    const dangChon = url;
    const a = new Audio(url);
    a.preload = "metadata";
    a.addEventListener("loadedmetadata", () => {
      if (url !== dangChon) return;
      daiMs = Number.isFinite(a.duration) ? a.duration * 1000 : 0;
      // Điểm cũ nằm ngoài file (file đã thay bằng bản ngắn hơn): quay về cả file.
      if (tuMs() >= daiMs) oTu.value = "0";
      if (docGiay(oDen.value) != null && docGiay(oDen.value) > daiMs) oDen.value = "";
      ve();
    });
    a.addEventListener("error", () => {
      if (url === dangChon) nhanSong.textContent = "Không đọc được file này";
    });
    giaiMa(url)
      .then((d) => {
        if (url !== dangChon) return;
        dinh = d;
        nhanSong.textContent = d ? "" : "File lớn hơn 12MB: không vẽ sóng, vẫn kéo chọn được";
        veSong();
      })
      .catch(() => {
        if (url === dangChon) nhanSong.textContent = "Không vẽ được sóng — vẫn kéo chọn được";
      });
  }

  // Vạch chạy theo tiếng khi Nghe thử.
  let raf = 0;
  function theoNghe(audio) {
    cancelAnimationFrame(raf);
    if (!audio) {
      vach.hidden = true;
      return;
    }
    const buoc = () => {
      if (!daiMs || audio.paused) {
        vach.hidden = true;
        return;
      }
      vach.hidden = false;
      vach.style.left = `${Math.min(100, (audio.currentTime * 1000 * 100) / daiMs)}%`;
      raf = requestAnimationFrame(buoc);
    };
    raf = requestAnimationFrame(buoc);
  }

  return { chon, theoNghe, ve };
})();
