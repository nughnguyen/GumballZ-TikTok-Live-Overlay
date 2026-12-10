// Thiết kế hiệu ứng video User — WIZARD, mục "Nhạc nền" (bước 2, 21-11-2026).
//
//   FX.vuChonNhac.gan(el, { lay, giay, dsMau, doi })
//     el     <div data-vu-chon-nhac> trong bước 2 (vu-tao-moi.js veMuc2) — gọi lại mỗi lần bước vẽ lại
//     lay()  → st.nhac hiện tại ({ key, ten, url, tu, den } | null = nhạc của mẫu)
//     giay() → độ dài video (giây) = độ dài đoạn cao trào cần cắt
//     dsMau()→ 3 nhạc mẫu không bản quyền từ GET /api/video (nhacMau: { id, ten, moTa, key, url, giay })
//     doi(n) → ghi st.nhac
//   FX.vuChonNhac.doiDoDai(el)  độ dài video đổi → dò lại đoạn cao trào cho bài đang chọn
//   FX.vuChonNhac.gio(s)        "1:05,3"
//
// Chọn bài (nhạc mẫu / tải bài lên) → giải mã trên máy → FX.vuCaoTrao.tim → đoạn [tu, den] tô sáng trên dạng sóng.
// Kéo đoạn sáng sang trái / phải để dời (giữ độ dài = video), ←/→ ±0,5 s khi ô sóng đang được chọn.
// "▶ Nghe đoạn này" phát đúng đoạn (fade 0,3 s / 1,5 s như video). Bài tải lên đi qua POST /api/video/nhac
// (khoá studio/<tài khoản>/nhac/…) — đoạn chọn gửi theo thân tạo dự án; trình sửa chỉnh tinh hơn ở ✂ Cắt nhạc.
(() => {
  const FX = window.FX;
  if (!FX) return;
  const thoat = FX.thoat;
  const NHAC_MAX = 20 * 1024 * 1024;
  const DUOI = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm)$/i;
  const giaiMaNho = new Map(); // key → Promise<AudioBuffer>
  let ctx = null;
  let dangPhat = null; // { src, el }

  const gio = (s) => {
    s = Math.max(0, Number(s) || 0);
    const m = Math.floor(s / 60);
    return `${m}:${(s - m * 60).toFixed(1).padStart(4, "0").replace(".", ",")}`;
  };
  const ac = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)());

  function giaiMa(key, layBytes) {
    if (!giaiMaNho.has(key)) {
      const p = (async () => ac().decodeAudioData(await layBytes()))();
      p.catch(() => giaiMaNho.delete(key));
      giaiMaNho.set(key, p);
      while (giaiMaNho.size > 4) giaiMaNho.delete(giaiMaNho.keys().next().value);
    }
    return giaiMaNho.get(key);
  }
  const bytesTuUrl = (url) => async () => {
    const r = await fetch(url);
    if (!r.ok) throw new Error("Không tải được bài nhạc (" + r.status + ").");
    return r.arrayBuffer();
  };

  function dung() {
    if (!dangPhat) return;
    try { dangPhat.src.stop(); } catch {}
    dangPhat.el?.querySelector("[data-cn-nghe]")?.replaceChildren("▶ Nghe đoạn này");
    dangPhat = null;
  }
  function phat(el, buf, tu, den) {
    dung();
    const c = ac();
    c.resume?.();
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    const dai = Math.max(0.5, (den ?? buf.duration) - tu);
    const t0 = c.currentTime;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(1, t0 + 0.3);
    g.gain.setValueAtTime(1, t0 + Math.max(0.3, dai - 1.5));
    g.gain.linearRampToValueAtTime(0, t0 + dai);
    src.connect(g).connect(c.destination);
    src.start(t0, tu, dai);
    src.onended = () => dangPhat?.src === src && dung();
    dangPhat = { src, el };
    el.querySelector("[data-cn-nghe]")?.replaceChildren("■ Dừng");
  }

  // Dạng sóng (đỉnh mỗi cột) + đường năng lượng + vùng chọn.
  function ve(cv, buf, nhac, diem, khung) {
    const dpr = window.devicePixelRatio || 1;
    const W = cv.clientWidth || 600, H = cv.clientHeight || 64;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    const g = cv.getContext("2d");
    g.scale(dpr, dpr);
    g.clearRect(0, 0, W, H);
    const giay = buf.duration;
    const a = nhac.tu ?? 0, b = nhac.den ?? giay;
    const xa = (a / giay) * W, xb = (b / giay) * W;
    g.fillStyle = "rgba(34,211,238,.14)";
    g.fillRect(xa, 0, xb - xa, H);
    const d = buf.getChannelData(0);
    const buoc = Math.max(1, Math.floor(d.length / W));
    for (let x = 0; x < W; x++) {
      let m = 0;
      for (let i = x * buoc, het = Math.min(d.length, i + buoc); i < het; i += 8) m = Math.max(m, Math.abs(d[i]));
      const h = Math.max(1, m * (H - 6));
      g.fillStyle = x >= xa && x <= xb ? "#67e8f9" : "#3f5f6b";
      g.fillRect(x, (H - h) / 2, 1, h);
    }
    if (diem?.length) {
      g.strokeStyle = "rgba(245,197,66,.85)";
      g.lineWidth = 1.5;
      g.beginPath();
      for (let x = 0; x < W; x++) {
        const v = diem[Math.min(diem.length - 1, Math.floor(((x / W) * giay) / khung))] || 0;
        const y = H - 2 - v * (H - 8);
        x ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = "#22d3ee";
    g.fillRect(xa - 1, 0, 2, H);
    g.fillRect(xb - 1, 0, 2, H);
  }

  function htmlNguon(dsMau, nhac) {
    const chon = (k) => (k === (nhac?.key || "") ? "true" : "false");
    return `<div class="vu-cn-nguon" role="radiogroup" aria-label="Nhạc nền">
      <button type="button" role="radio" data-cn-mau-video aria-checked="${chon("")}">🎵 Nhạc của mẫu</button>
      ${dsMau.map((m) => `<button type="button" role="radio" data-cn-key="${thoat(m.key)}" aria-checked="${chon(m.key)}" title="${thoat(m.moTa || "")}">${thoat(m.ten)}</button>`).join("")}
      <label class="vu-cn-tai"><input type="file" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac" data-cn-tep hidden>⬆ Tải bài của bạn</label>
    </div>`;
  }

  function gan(el, o) {
    if (!el) return;
    el._cn = o;
    const nhac = o.lay();
    el.innerHTML = `${htmlNguon(o.dsMau(), nhac)}
      <div class="vu-cn-the" data-cn-the ${nhac ? "" : "hidden"}>
        <div class="vu-cn-dau"><b data-cn-ten>${thoat(nhac?.ten || "")}</b><span class="mo" data-cn-doan></span></div>
        <canvas class="vu-cn-song" data-cn-song tabindex="0" aria-label="Dạng sóng bài nhạc — kéo đoạn sáng để chọn"></canvas>
        <div class="vu-cn-nut">
          <button type="button" class="nho" data-cn-nghe>▶ Nghe đoạn này</button>
          <button type="button" class="nho phu" data-cn-tim>🎯 Tự tìm lại cao trào</button>
          <span class="mo" data-cn-bao></span>
        </div>
      </div>
      <p class="vu-tm-goi-y mo">Chọn bài là máy tự chèn <b>đoạn cao trào</b> dài đúng bằng video. Kéo đoạn sáng để đổi; vào trình sửa còn cắt tinh được.</p>`;
    el.onclick = (ev) => {
      if (ev.target.closest("[data-cn-mau-video]")) return chonMauVideo(el);
      const k = ev.target.closest("[data-cn-key]");
      if (k) {
        const m = o.dsMau().find((x) => x.key === k.dataset.cnKey);
        if (m) chonBai(el, { key: m.key, ten: m.ten, url: m.url }, bytesTuUrl(m.url));
        return;
      }
      if (ev.target.closest("[data-cn-nghe]")) {
        if (dangPhat) return dung();
        const n = o.lay();
        if (el._buf && n) phat(el, el._buf, n.tu ?? 0, n.den);
        return;
      }
      if (ev.target.closest("[data-cn-tim]")) return timLai(el);
    };
    el.querySelector("[data-cn-tep]").onchange = (ev) => {
      const f = ev.target.files?.[0];
      ev.target.value = "";
      if (f) taiLen(el, f);
    };
    ganKeo(el);
    if (nhac) {
      // Vẽ lại sau khi bước dựng lại DOM: giải mã (có cache) rồi vẽ.
      giaiMa(nhac.key, bytesTuUrl(nhac.url)).then((buf) => {
        if (el._cn !== o) return;
        el._buf = buf;
        const kq = FX.vuCaoTrao?.tim(buf, o.giay());
        el._diem = kq;
        veLai(el);
      }).catch(() => bao(el, "Không đọc được bài nhạc — chọn lại.", true));
    }
  }

  function bao(el, chu, loi = false) {
    const b = el.querySelector("[data-cn-bao]");
    if (b) {
      b.textContent = chu;
      b.classList.toggle("loi", loi);
    }
  }
  function veLai(el) {
    const n = el._cn?.lay();
    const the = el.querySelector("[data-cn-the]");
    if (!n || !el._buf) return void (the && (the.hidden = !n));
    the.hidden = false;
    el.querySelector("[data-cn-ten]").textContent = n.ten || "Nhạc của bạn";
    el.querySelector("[data-cn-doan]").textContent =
      n.den != null ? ` · đoạn ${gio(n.tu)} – ${gio(n.den)} / bài ${gio(el._buf.duration)}` : ` · bài ${gio(el._buf.duration)} ngắn hơn video — phát lặp cả bài`;
    ve(el.querySelector("[data-cn-song]"), el._buf, n, el._diem?.diem, el._diem?.khung || 0.1);
    for (const b of el.querySelectorAll("[role=radio]")) {
      const k = b.dataset.cnKey ?? "";
      b.setAttribute("aria-checked", String(k === (n.key || "") && !b.hasAttribute("data-cn-mau-video")));
    }
    el.querySelector("[data-cn-mau-video]")?.setAttribute("aria-checked", "false");
  }

  function chonMauVideo(el) {
    dung();
    el._buf = null;
    el._cn.doi(null);
    gan(el, el._cn);
  }

  async function chonBai(el, nhac, layBytes) {
    dung();
    bao(el, "Đang phân tích bài nhạc…");
    el.querySelector("[data-cn-the]").hidden = false;
    try {
      const buf = await giaiMa(nhac.key, layBytes);
      const kq = FX.vuCaoTrao.tim(buf, el._cn.giay());
      el._buf = buf;
      el._diem = kq;
      el._cn.doi({ ...nhac, tu: kq.tu, den: kq.den });
      veLai(el);
      bao(el, kq.den != null ? "🎯 Đã chèn đoạn cao trào — bấm nghe thử." : "");
    } catch (e) {
      bao(el, e.message || "Không đọc được bài nhạc.", true);
    }
  }

  async function taiLen(el, f) {
    if (!DUOI.test(f.name) && !/^audio\//.test(f.type)) return bao(el, "Chỉ nhận MP3, M4A, AAC, WAV, OGG, FLAC.", true);
    if (f.size > NHAC_MAX) return bao(el, "Tệp nhạc lớn quá 20 MB.", true);
    const ten = f.name.replace(/\.[^.]+$/, "").slice(0, 120);
    // Giải mã + dò ngay từ tệp trên máy (khoá tạm), tải lên song song; xong thì đổi sang khoá thật.
    const tam = "tam:" + f.name + ":" + f.size;
    let buf;
    try {
      buf = await giaiMa(tam, () => f.arrayBuffer());
    } catch {
      return bao(el, "Tệp này không phải nhạc đọc được — thử MP3 / M4A khác.", true);
    }
    const kq = FX.vuCaoTrao.tim(buf, el._cn.giay());
    el._buf = buf;
    el._diem = kq;
    el._cn.doi({ key: "", ten, url: "", tu: kq.tu, den: kq.den, dangTai: true });
    veLai(el);
    bao(el, "Đang tải bài lên… 0%");
    try {
      const r = await FX.vu.taiTep("/api/video/nhac", f, { max: NHAC_MAX, onTienDo: (pt) => bao(el, `Đang tải bài lên… ${pt}%`) });
      if (!r?.key) throw new Error("Máy chủ không trả bài vừa tải.");
      giaiMaNho.set(r.key, Promise.resolve(buf));
      const n = el._cn.lay() || {};
      el._cn.doi({ key: r.key, ten: r.ten || ten, url: r.url, tu: n.tu ?? kq.tu, den: n.den !== undefined ? n.den : kq.den });
      veLai(el);
      bao(el, kq.den != null ? "🎯 Đã chèn đoạn cao trào — bấm nghe thử." : "");
    } catch (e) {
      el._cn.doi(null);
      el._buf = null;
      gan(el, el._cn);
      bao(el, e.message || "Không tải được bài nhạc.", true);
    }
  }

  function timLai(el) {
    const n = el._cn.lay();
    if (!n || !el._buf) return;
    const kq = FX.vuCaoTrao.tim(el._buf, el._cn.giay());
    el._diem = kq;
    el._cn.doi({ ...n, tu: kq.tu, den: kq.den });
    veLai(el);
    if (dangPhat) phat(el, el._buf, kq.tu, kq.den);
  }

  function doiDoDai(el) {
    if (!el?._cn || !el._buf) return;
    const n = el._cn.lay();
    if (!n) return;
    const L = el._cn.giay();
    const giay = el._buf.duration;
    if (giay <= L + 0.5) el._cn.doi({ ...n, tu: 0, den: null });
    else {
      // Giữ điểm bắt đầu khách đã chọn, chỉ đổi độ dài (lùi lại nếu tràn cuối bài).
      const tu = Math.min(n.tu ?? 0, Math.max(0, giay - L));
      el._cn.doi({ ...n, tu: Math.round(tu * 10) / 10, den: Math.round((tu + L) * 10) / 10 });
    }
    veLai(el);
  }

  // Kéo đoạn sáng (giữ độ dài) / bấm chỗ khác để dời tới đó; phím ←/→ ±0,5 s.
  function ganKeo(el) {
    const cv = el.querySelector("[data-cn-song]");
    if (!cv) return;
    const dich = (tuMoi) => {
      const n = el._cn.lay();
      if (!n || n.den == null || !el._buf) return;
      const L = n.den - n.tu;
      const tu = Math.max(0, Math.min(el._buf.duration - L, tuMoi));
      el._cn.doi({ ...n, tu: Math.round(tu * 10) / 10, den: Math.round((tu + L) * 10) / 10 });
      veLai(el);
    };
    let keo = null;
    cv.onpointerdown = (ev) => {
      const n = el._cn.lay();
      if (!n || n.den == null || !el._buf) return;
      const r = cv.getBoundingClientRect();
      const t = ((ev.clientX - r.left) / r.width) * el._buf.duration;
      const trong = t >= n.tu && t <= n.den;
      keo = { x0: ev.clientX, tu0: trong ? n.tu : t - (n.den - n.tu) / 2, rong: r.width };
      if (!trong) dich(keo.tu0);
      cv.setPointerCapture(ev.pointerId);
      dung();
    };
    cv.onpointermove = (ev) => {
      if (!keo) return;
      dich(keo.tu0 + ((ev.clientX - keo.x0) / keo.rong) * el._buf.duration);
    };
    cv.onpointerup = cv.onpointercancel = () => (keo = null);
    cv.onkeydown = (ev) => {
      const n = el._cn.lay();
      if (!n || n.den == null) return;
      if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
        ev.preventDefault();
        dich(n.tu + (ev.key === "ArrowLeft" ? -0.5 : 0.5) * (ev.shiftKey ? 4 : 1));
      }
    };
  }

  FX.vuChonNhac = { gan, doiDoDai, gio, dung };
})();
