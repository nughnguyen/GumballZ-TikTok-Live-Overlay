// Thiết kế hiệu ứng video User — THÊM NHANH NHẠC + TRÌNH CẮT NHẠC trực quan (đợt 3, yêu cầu 5; gói F).
//
//   FX.vuSuaNhac.gan(el, vs)       tab Âm thanh của trình sửa: ô thả tệp, nguồn nhạc (nhạc của mẫu video, nhạc của
//                                  bạn, 3 nhạc mẫu không bản quyền có ▶ nghe thử), thẻ tóm tắt đoạn nhạc (sóng mini +
//                                  "✂ Cắt & chỉnh nhạc"), "🔊 Tiếng clip AI" (edit.tiengClip)
//                                  (el = [data-vu-sua-nhac], vs = FX.vuSua). Gọi lại mỗi lần tab vẽ lại — rẻ, có cache.
//   FX.vuSuaNhac.moCat(vs)         mở hộp "✂ Cắt nhạc": dạng sóng (phóng ×1/×4/×16, cuộn ngang), hai tay nắm
//                                  Bắt đầu / Kết thúc (kéo chuột; Tab tới rồi ←/→ ±0,1 s, Shift ±1 s), bấm sóng để
//                                  dời đầu nghe, "▶ Nghe thử đoạn chọn" (AudioContext riêng, fade như thật),
//                                  "⇔ Khớp độ dài video", "↺ Cả bài", âm lượng, fade vào / ra, công tắc lặp.
//                                  "Áp dụng" = MỘT bước lịch sử (vs.doi); thư viện tự dò lại beat theo `tu`.
//   FX.vuSuaNhac.nhanTep(file, vs) nhận một tệp nhạc (kéo thả / chọn tệp) → tải lên → dùng ngay → mở hộp cắt
//
// Tiện ích cho các phần khác (thư viện, bảng thuộc tính, dòng thời gian):
//   giaiMa(url) → Promise<AudioBuffer>       giải mã một lần, giữ 3 bài gần nhất (dò beat dùng chung)
//   urlDangDung(du, e) / nguonDangDung(du, e) → { loai: "mau-video"|"mau"|"rieng", ten, url, key }
//   thamSo(e, giayBai, T)                     = StudioVe.thamSoNhac (bundle đợt 3) — bundle cũ thì tính y hệt ở đây
//   moTa(e) → "0:05,0 – 0:27,0 · fade 2 s / 1,5 s"  (null khi chưa cắt / chỉnh gì)
//   dungNghe()                                 dừng nghe thử nhạc mẫu;  dangMo() → hộp cắt đang mở
//
// Ngữ nghĩa nhạc (edit.ts, am-thanh.ts): thiếu `den` = lặp cả bài từ 0 (bắt đầu ở `tu`); có `den` = vùng [tu, den],
// `lap === false` thì dừng ở min(T, den − tu); `vao` fade-in từ giây 0; `ra` fade-out kết thúc lúc nhạc dừng.
// Áp dụng chỉ GHI trường khác mặc định (vao 0 / ra 1 / lap true / den thiếu) → dự án không cắt vẫn y như cũ.
//
// CSS ở vu-sua-nhac.css (tiền tố vu-nh-). Chữ từ máy chủ / người dùng luôn qua FX.thoat().
(() => {
  const FX = window.FX;
  if (!FX) return;
  const thoat = FX.thoat;
  const SV = () => window.StudioVe;

  const NHAC_MAX = 20 * 1024 * 1024;
  const DUOI_NHAC = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm)$/i;
  const KHOANG_MIN = 0.5; // den ≥ tu + 0,5 (kiemEdit máy chủ)
  const GIAY_MAX = 900; // edit.ts: tu / den ≤ 900
  const PHONG = [1, 4, 16];
  const MAU_SAC = { song: "#3fa9c4", songChon: "#67e8f9", vung: "#22d3ee1f", fade: "#f5c542", thuoc: "#8b8b96" };

  const kep = (v, a, b) => Math.max(a, Math.min(b, v));
  const tron1 = (n) => Math.round(n * 10) / 10;
  const tron2 = (n) => Math.round(n * 100) / 100;
  const s1 = (n) => (Math.round((Number(n) || 0) * 10) / 10).toFixed(1).replace(".", ",");
  const hai = (n) => String(n).padStart(2, "0");
  const dongHo = (n) => {
    const g = Math.max(0, Math.floor(Number(n) || 0));
    return `${Math.floor(g / 60)}:${hai(g % 60)}`;
  };
  const dongHo1 = (n) => {
    const v = Math.round(Math.max(0, Number(n) || 0) * 10) / 10;
    const p = Math.floor(v / 60);
    const g = v - p * 60;
    return `${p}:${hai(Math.floor(g))},${Math.round((g - Math.floor(g)) * 10) % 10}`;
  };
  const giayChu = (n) => `${s1(n).replace(/,0$/, "")} s`;

  // ======================================================================
  // Nguồn nhạc + tham số (dùng chung)
  // ======================================================================
  function nguonDangDung(du, e) {
    if (!du || !e?.nhac) return null;
    const k = e.nhac.key;
    if (k) {
      if (du.nhacRieng?.key === k) return { loai: "rieng", ten: du.nhacRieng.ten || e.nhac.ten || "Nhạc của bạn", url: du.nhacRieng.url, key: k };
      const m = (du.nhacMau || []).find((x) => x.key === k);
      if (m) return { loai: "mau", ten: m.ten, url: m.url, key: k, id: m.id };
    }
    return du.nhac ? { loai: "mau-video", ten: "Nhạc của mẫu video", url: du.nhac, key: null } : null;
  }
  const urlDangDung = (du, e) => nguonDangDung(du, e)?.url || null;

  // Bản tính tại chỗ = am-thanh.ts thamSoNhac (bundle trước đợt 3 chưa có hàm này).
  function thamSoTaiCho(e, giayBai, T) {
    const n = e?.nhac || {};
    const tu = n.tu ?? 0;
    const den = typeof n.den === "number" ? n.den : null;
    const lap = n.lap ?? true;
    const vao = n.vao ?? 0;
    const ra = n.ra ?? 1;
    const dung = den !== null && !lap ? Math.min(T, Math.max(0, den - tu)) : T;
    return { tu, den, lap, vao, ra, dung };
  }
  function thamSo(e, giayBai, T) {
    const S = SV();
    if (typeof S?.thamSoNhac === "function") {
      try {
        const r = S.thamSoNhac(e, giayBai, T);
        if (r && Number.isFinite(r.dung)) return r;
      } catch {}
    }
    return thamSoTaiCho(e, giayBai, T);
  }

  // "0:05,0 – 0:27,0 · fade 2 s / 1,5 s · không lặp"; null = chưa cắt / chỉnh gì.
  function moTa(e) {
    const n = e?.nhac;
    if (!n) return null;
    const ds = [];
    if (typeof n.den === "number") ds.push(`${dongHo1(n.tu ?? 0)} – ${dongHo1(n.den)}`);
    else if (n.tu) ds.push(`từ ${dongHo1(n.tu)}, cả bài`);
    if (n.vao || (n.ra !== undefined && n.ra !== 1)) ds.push(`fade ${giayChu(n.vao ?? 0)} / ${giayChu(n.ra ?? 1)}`);
    if (typeof n.den === "number" && n.lap === false) ds.push("không lặp");
    return ds.length ? ds.join(" · ") : null;
  }

  // ======================================================================
  // Giải mã + đỉnh dạng sóng (cache)
  // ======================================================================
  const giaiMaNho = new Map(); // url → Promise<AudioBuffer>
  const dinhNho = new WeakMap(); // AudioBuffer → { buoc, min, max, sr }
  let ctxGiaiMa = null;

  function giaiMa(url) {
    if (!url) return Promise.reject(new Error("Chưa có nhạc."));
    if (giaiMaNho.has(url)) {
      const pr = giaiMaNho.get(url);
      giaiMaNho.delete(url); // đưa lên cuối (mới dùng)
      giaiMaNho.set(url, pr);
      return pr;
    }
    const pr = (async () => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`Không tải được nhạc (${r.status}).`);
      const ab = await r.arrayBuffer();
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!ctxGiaiMa) ctxGiaiMa = new Ctx();
      try {
        return await ctxGiaiMa.decodeAudioData(ab);
      } catch {
        throw new Error("Không đọc được tệp nhạc này.");
      }
    })();
    giaiMaNho.set(url, pr);
    pr.catch(() => giaiMaNho.delete(url));
    while (giaiMaNho.size > 3) giaiMaNho.delete(giaiMaNho.keys().next().value);
    return pr;
  }

  // Đỉnh min/max theo ô 256 mẫu (trộn mono) — vẽ mọi mức phóng bằng cách gộp ô.
  function dinhCua(buf) {
    let d = dinhNho.get(buf);
    if (d) return d;
    const buoc = 256;
    const n = Math.ceil(buf.length / buoc);
    const mn = new Float32Array(n);
    const mx = new Float32Array(n);
    const kenh = [];
    for (let c = 0; c < Math.min(2, buf.numberOfChannels); c++) kenh.push(buf.getChannelData(c));
    const k = 1 / kenh.length;
    for (let o = 0; o < n; o++) {
      let a = 1;
      let b = -1;
      const het = Math.min(buf.length, (o + 1) * buoc);
      for (let i = o * buoc; i < het; i++) {
        let v = 0;
        for (const ch of kenh) v += ch[i];
        v *= k;
        if (v < a) a = v;
        if (v > b) b = v;
      }
      mn[o] = a;
      mx[o] = b;
    }
    d = { buoc, min: mn, max: mx, sr: buf.sampleRate };
    dinhNho.set(buf, d);
    return d;
  }

  // Vẽ dạng sóng đoạn [g0, g1] giây lên canvas (chiều cao CSS h), vùng chọn [a, b] sáng hơn.
  function veSong(cv, buf, { g0, g1, a, b, h, thuoc = false, fade = null }) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth;
    if (!w || !(g1 > g0)) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const g = cv.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const hSong = thuoc ? h - 16 : h;
    const giua = hSong / 2;
    const xCua = (t) => ((t - g0) / (g1 - g0)) * w;
    if (b > a) {
      g.fillStyle = MAU_SAC.vung;
      g.fillRect(xCua(a), 0, xCua(b) - xCua(a), hSong);
    }
    if (buf) {
      const d = dinhCua(buf);
      const oMoiGiay = d.sr / d.buoc;
      for (let x = 0; x < w; x++) {
        const t0 = g0 + ((g1 - g0) * x) / w;
        const t1 = g0 + ((g1 - g0) * (x + 1)) / w;
        const i0 = Math.floor(t0 * oMoiGiay);
        const i1 = Math.max(i0 + 1, Math.floor(t1 * oMoiGiay));
        let lo = 0;
        let hi = 0;
        for (let i = i0; i < i1 && i < d.min.length; i++) {
          if (d.min[i] < lo) lo = d.min[i];
          if (d.max[i] > hi) hi = d.max[i];
        }
        const trong = t0 >= a && t0 < b;
        g.fillStyle = trong ? MAU_SAC.songChon : MAU_SAC.song;
        g.globalAlpha = trong ? 1 : 0.35;
        const y0 = giua - hi * giua * 0.95;
        const y1 = giua - lo * giua * 0.95;
        g.fillRect(x, y0, 1, Math.max(1, y1 - y0));
      }
      g.globalAlpha = 1;
    } else {
      g.fillStyle = "#ffffff14";
      g.fillRect(0, giua - 0.5, w, 1);
    }
    // Đường fade (vàng) trên vùng chọn.
    if (fade && b > a) {
      g.strokeStyle = MAU_SAC.fade;
      g.lineWidth = 1.5;
      g.beginPath();
      const xa = xCua(a);
      const xb = xCua(b);
      const xv = xCua(Math.min(b, a + fade.vao));
      const xr = xCua(Math.max(a, b - fade.ra));
      g.moveTo(xa, fade.vao > 0 ? hSong - 2 : 2);
      g.lineTo(xv, 2);
      g.lineTo(xr, 2);
      g.lineTo(xb, fade.ra > 0 ? hSong - 2 : 2);
      g.stroke();
    }
    if (thuoc) {
      const nhip = [0.5, 1, 2, 5, 10, 15, 30, 60].find((s) => (s / (g1 - g0)) * w >= 56) || 60;
      g.fillStyle = MAU_SAC.thuoc;
      g.font = "10px system-ui, sans-serif";
      g.textBaseline = "top";
      for (let t = Math.ceil(g0 / nhip) * nhip; t <= g1; t += nhip) {
        const x = Math.round(xCua(t)) + 0.5;
        g.fillRect(x, hSong, 1, 4);
        g.fillText(nhip < 1 ? dongHo1(t) : dongHo(t), x + 3, hSong + 3);
      }
    }
  }

  // ======================================================================
  // Nghe thử nhạc trong danh sách nguồn — một <audio> chung
  // ======================================================================
  let nghe = null; // { id, audio }
  function dungNghe() {
    if (!nghe) return;
    const n = nghe;
    nghe = null;
    try {
      n.audio.pause();
      n.audio.removeAttribute("src");
      n.audio.load();
    } catch {}
    capNhatNutNghe();
  }
  function ngheThu(id, url, vs) {
    if (nghe?.id === id) return dungNghe();
    dungNghe();
    dungCatNghe();
    try {
      vs?.dung?.();
    } catch {}
    const audio = new Audio(url);
    audio.volume = 0.8;
    nghe = { id, audio };
    audio.addEventListener("ended", () => nghe?.audio === audio && dungNghe());
    audio.addEventListener("error", () => {
      if (nghe?.audio !== audio) return;
      dungNghe();
      vs?.thongBao?.("Không phát được bài này.", true);
    });
    audio.play().catch(() => nghe?.audio === audio && dungNghe());
    capNhatNutNghe();
  }
  function capNhatNutNghe() {
    for (const b of document.querySelectorAll("[data-nh-nghe]")) {
      const dang = nghe?.id === b.dataset.nhNghe;
      b.textContent = dang ? "❚❚" : "▶";
      b.setAttribute("aria-label", dang ? "Dừng nghe thử" : "Nghe thử");
      b.classList.toggle("dang", dang);
    }
  }

  // ======================================================================
  // Tải tệp nhạc
  // ======================================================================
  let tai = { chu: null, loi: null }; // trạng thái tải lên (hiện trong ô thả)
  // Các bài đã tải lên trong lần mở này (key → { key, url, ten }): du chỉ có MỘT ô nhacRieng, nên hoàn tác về
  // bài tải trước đó thì trả lại ô này cho đúng (máy xem + bộ xuất đọc du.nhacRieng).
  const daTai = new Map();
  let ganCuoi = null; // { el, vs } — khối tab đang gắn

  function laTepNhac(f) {
    if (!f) return false;
    if (/^audio\//.test(f.type || "")) return true;
    return DUOI_NHAC.test(String(f.name || ""));
  }

  async function nhanTep(file, vs) {
    vs = vs || FX.vuSua;
    if (!vs?.du || !vs?.edit || tai.chu) return false;
    if (vs.dangTaoThem?.()) {
      vs.thongBao("AI đang tạo thêm cảnh — đợi xong rồi chèn nhạc.", true);
      return false;
    }
    if (!laTepNhac(file)) {
      tai = { chu: null, loi: "Tệp này không phải nhạc — chọn MP3, M4A, WAV, OGG hoặc FLAC." };
      veLai();
      return false;
    }
    if (file.size > NHAC_MAX) {
      tai = { chu: null, loi: "Tệp nhạc quá lớn (tối đa 20 MB)." };
      veLai();
      return false;
    }
    const id = vs.idDuAn();
    tai = { chu: "Đang kiểm tệp nhạc…", loi: null };
    veLai();
    // Giải mã thử TRƯỚC khi tải lên: tệp hỏng (đuôi .mp3 nhưng không đọc được) mà đã chèn vào edit thì
    // bản xem câm và bộ xuất máy khách hỏng hẳn ("Unable to decode audio data").
    let bufThu = null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!ctxGiaiMa) ctxGiaiMa = new Ctx();
      bufThu = await ctxGiaiMa.decodeAudioData(await file.arrayBuffer());
    } catch {
      bufThu = null;
    }
    if (!bufThu || !(bufThu.duration > 0.5)) {
      tai = { chu: null, loi: bufThu ? "Tệp nhạc ngắn quá (dưới 0,5 giây)." : "Không đọc được tệp nhạc này — tệp hỏng hoặc định dạng lạ. Thử xuất lại thành MP3 / M4A / WAV." };
      veLai();
      return false;
    }
    tai = { chu: "Đang tải lên…", loi: null };
    veLai();
    try {
      const d = await FX.vu.taiTep(`/api/video/du-an/${encodeURIComponent(id)}/nhac`, file, {
        max: NHAC_MAX,
        onTienDo: (pt) => {
          tai.chu = `Đang tải lên ${pt}%…`;
          const o = document.querySelector(".vu-nh-tha b");
          if (o) o.textContent = tai.chu;
        },
      });
      if (!vs.du || vs.idDuAn() !== id) {
        tai = { chu: null, loi: null };
        return false; // đã rời dự án
      }
      if (!d?.key || !d?.url) throw new Error("Máy chủ không trả nhạc vừa tải.");
      const ten = String(d.ten || file.name || "Nhạc của bạn").slice(0, 120);
      // du là bản của máy chủ; nhạc vừa tải chưa có trong đó — máy xem + bộ xuất đọc du.nhacRieng.
      vs.du.nhacRieng = { key: d.key, url: d.url, ten };
      daTai.set(d.key, vs.du.nhacRieng);
      giaiMaNho.set(d.url, Promise.resolve(bufThu)); // hộp cắt khỏi tải + giải mã lại
      tai = { chu: null, loi: null };
      dungNghe();
      vs.doi((x) => void (x.nhac = { bat: true, amLuong: x.nhac.amLuong, key: d.key, ten }));
      vs.thongBao("Đã chèn nhạc — chọn đoạn muốn dùng");
      veLai();
      moCat(vs);
      return true;
    } catch (e) {
      tai = { chu: null, loi: e?.ma === "can-dang-nhap" ? "Đăng nhập lại rồi chèn nhạc." : e?.message || "Không tải được nhạc." };
      veLai();
      return false;
    }
  }

  // ======================================================================
  // Khối trong tab Âm thanh
  // ======================================================================
  // Sửa mà thư viện KHÔNG vẽ lại cả tab (đang kéo thanh trượt của khối này).
  function suaKhongVe(vs, fn, tam) {
    const tv = FX.vuSuaThuVien;
    if (typeof tv?.sua === "function") return tv.sua(fn, tam);
    return vs.doi(fn, { tam });
  }

  function chonNguon(vs, loai, m) {
    dungNghe();
    const ok = vs.doi((x) => {
      const giu = { bat: true, amLuong: x.nhac.amLuong };
      x.nhac = loai === "mau-video" ? giu : { ...giu, key: m.key, ten: String(m.ten || "Nhạc").slice(0, 120) };
    });
    if (ok && loai === "mau-video" && Array.isArray(vs.du.beatsMau) && vs.du.beatsMau.length) vs.datBeats(vs.du.beatsMau);
    return ok;
  }

  const nhom = (ten, than) => `<div class="vu-sua-nhom"><div class="vu-sua-nhom-ten">${thoat(ten)}</div>${than}</div>`;

  function htmlKhoi(vs) {
    const { du, edit: e } = vs;
    const ng = nguonDangDung(du, e);
    const dsMau = Array.isArray(du.nhacMau) ? du.nhacMau : [];
    const oNguon = ({ loai, id, ten, phu, url, chon }) => `
      <div class="vu-nh-nguon${chon ? " dang" : ""}">
        <button type="button" class="vu-nh-nghe" data-nh-nghe="${thoat(id)}" data-url="${thoat(url)}" aria-label="Nghe thử">▶</button>
        <button type="button" class="vu-nh-nguon-chon" data-nh="nguon" data-loai="${loai}" data-id="${thoat(id)}" aria-pressed="${chon}"
          title="${chon ? "Đang dùng — bấm để cắt đoạn" : "Dùng bài này"}">
          <span class="vu-nh-nguon-chu"><b>${thoat(ten)}</b><span>${thoat(phu)}</span></span>
          <span class="vu-nh-dung${chon ? "" : " mo"}" aria-label="${chon ? "Đang dùng" : "Dùng"}">${chon ? "✓" : "＋"}</span>
        </button>
      </div>`;
    let nguon = "";
    if (du.nhac) nguon += oNguon({ loai: "mau-video", id: "mau-video", ten: "Nhạc của mẫu video", phu: "Đi kèm mẫu Tri Ân", url: du.nhac, chon: ng?.loai === "mau-video" });
    if (du.nhacRieng) nguon += oNguon({ loai: "rieng", id: "rieng", ten: du.nhacRieng.ten || "Nhạc của bạn", phu: "Nhạc bạn đã chèn", url: du.nhacRieng.url, chon: ng?.loai === "rieng" });
    for (const m of dsMau) nguon += oNguon({ loai: "mau", id: m.id, ten: m.ten, phu: `${m.moTa} · không bản quyền`, url: m.url, chon: ng?.loai === "mau" && ng.key === m.key });

    const tha = `<label class="vu-nh-tha${tai.chu ? " dang" : ""}" data-nh-tha>
        <span class="vu-nh-tha-bieu" aria-hidden="true">${tai.chu ? '<span class="vu-quay"></span>' : "⬇"}</span>
        <span class="vu-nh-tha-chu"><b>${thoat(tai.chu || "Thả tệp nhạc vào đây hoặc bấm để chọn")}</b><span>MP3, M4A, WAV, OGG, FLAC · tối đa 20 MB</span></span>
        <input type="file" data-nh-tep accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac" hidden${tai.chu ? " disabled" : ""}>
      </label>${tai.loi ? `<p class="vu-nh-loi">${thoat(tai.loi)}</p>` : ""}`;

    let tom = "";
    if (ng) {
      const mt = moTa(e);
      tom = `<div class="vu-sua-the vu-nh-tom${e.nhac.bat ? "" : " tat"}">
        <div class="vu-nh-tom-dau"><span class="vu-nh-tom-ten" title="${thoat(ng.ten)}">♪ ${thoat(ng.ten)}</span>${e.nhac.bat ? "" : '<span class="vu-chip vu-chip-xam">Đang tắt</span>'}</div>
        <canvas class="vu-nh-tom-song" data-nh-song aria-hidden="true"></canvas>
        <div class="vu-nh-tom-duoi"><span data-nh-tom-chu>${thoat(mt || "Cả bài, lặp lại tới hết video")}</span>
          <button type="button" class="vu-nut-vang nho" data-nh="cat">✂ Cắt &amp; chỉnh nhạc</button></div>
      </div>`;
    }

    const tc = e.tiengClip;
    const batTc = !!tc?.bat;
    const amTc = tc?.amLuong ?? 0.9;
    const tiengClip = `<div class="vu-sua-the vu-nh-tc${batTc ? " bat" : ""}">
        <label class="vu-sua-bat vu-nh-tc-bat"><input type="checkbox" data-nh-tc-bat${batTc ? " checked" : ""}><span><b>🔊 Tiếng clip AI</b></span></label>
        <div class="vu-sua-truong"><label for="vu-nh-tc-am">Âm lượng</label>
          <input id="vu-nh-tc-am" type="range" data-nh-tc-am min="0" max="1" step="0.05" value="${amTc}"${batTc ? "" : " disabled"}>
          <span class="vu-sua-so" data-nh-tc-so>${Math.round(amTc * 100)}%</span></div>
        <p class="vu-sua-goi-y">${
          du.amThanhAi
            ? "Clip AI của dự án này được tạo kèm âm thanh hiệu ứng (tiếng động, gió, phép thuật…), không nhạc nền. Bật để giữ tiếng trong video, chỉnh to nhỏ so với nhạc."
            : "Dự án này không tích “Dùng âm thanh hiệu ứng từ video AI”. Clip có thể im lặng hoặc có tiếng AI tự thêm — bật thử để nghe."
        }</p>
      </div>`;

    return `${nhom("Thêm nhanh nhạc", tha)}${nguon ? nhom("Nguồn nhạc", `<div class="vu-nh-nguon-ds">${nguon}</div>`) : ""}${tom ? nhom("Đoạn nhạc", tom) : ""}${nhom("Tiếng clip", tiengClip)}`;
  }

  function veSongMini(el, vs) {
    const cv = el.querySelector("[data-nh-song]");
    if (!cv) return;
    const url = urlDangDung(vs.du, vs.edit);
    if (!url) return;
    const ve = (buf) => {
      if (!cv.isConnected || !vs.edit) return;
      const giay = buf ? buf.duration : 30;
      const ts = thamSoTaiCho(vs.edit, giay, vs.T());
      veSong(cv, buf, { g0: 0, g1: giay, a: ts.tu, b: ts.den ?? giay, h: 40, fade: { vao: ts.vao, ra: ts.den !== null ? ts.ra : 0 } });
    };
    ve(null);
    giaiMa(url)
      .then(ve)
      .catch((e) => {
        const o = el.querySelector("[data-nh-tom-chu]");
        if (o && cv.isConnected) o.textContent = e?.message || "Không đọc được tệp nhạc này.";
      });
  }

  function gan(el, vs) {
    vs = vs || FX.vuSua;
    if (!el || !vs?.du || !vs?.edit) return;
    ganCuoi = { el, vs };
    el.classList.add("vu-nh");
    el.innerHTML = htmlKhoi(vs);
    capNhatNutNghe();
    veSongMini(el, vs);
    if (el.dataset.nhGan) return; // sự kiện chỉ gắn MỘT lần trên mỗi phần tử
    el.dataset.nhGan = "1";
    const vsCua = () => (ganCuoi?.el === el ? ganCuoi.vs : vs);
    el.addEventListener("click", (ev) => {
      const v = vsCua();
      const b = ev.target.closest("[data-nh], [data-nh-nghe]");
      if (!b || !el.contains(b)) return;
      if (b.dataset.nhNghe) return ngheThu(b.dataset.nhNghe, b.dataset.url, v);
      if (b.dataset.nh === "cat") return moCat(v);
      if (b.dataset.nh === "nguon") {
        const loai = b.dataset.loai;
        if (b.getAttribute("aria-pressed") === "true") return moCat(v);
        if (loai === "mau-video") return void chonNguon(v, loai);
        if (loai === "rieng" && v.du.nhacRieng) return void chonNguon(v, loai, v.du.nhacRieng);
        const m = (v.du.nhacMau || []).find((x) => x.id === b.dataset.id);
        if (m && chonNguon(v, "mau", m)) v.thongBao(`Đã dùng nhạc mẫu “${m.ten}”`);
      }
    });
    el.addEventListener("change", (ev) => {
      const v = vsCua();
      const t = ev.target;
      if (t.matches("[data-nh-tep]")) {
        const f = t.files?.[0];
        t.value = "";
        if (f) nhanTep(f, v);
      } else if (t.matches("[data-nh-tc-bat]")) {
        const bat = t.checked;
        v.doi((x) => void (x.tiengClip = { bat, amLuong: x.tiengClip?.amLuong ?? 0.9 }));
      } else if (t.matches("[data-nh-tc-am]")) {
        v.chotTam();
      }
    });
    el.addEventListener("input", (ev) => {
      const t = ev.target;
      if (!t.matches("[data-nh-tc-am]")) return;
      const a = tron2(kep(Number(t.value), 0, 1));
      suaKhongVe(vsCua(), (x) => void (x.tiengClip = { bat: x.tiengClip?.bat ?? true, amLuong: a }), true);
      const so = el.querySelector("[data-nh-tc-so]");
      if (so) so.textContent = `${Math.round(a * 100)}%`;
    });
    // Kéo thả tệp nhạc lên cả khối.
    el.addEventListener("dragover", (ev) => {
      if (!coTep(ev)) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = "copy";
      el.querySelector(".vu-nh-tha")?.classList.add("tha-vao");
    });
    el.addEventListener("dragleave", (ev) => {
      if (!el.contains(ev.relatedTarget)) el.querySelector(".vu-nh-tha")?.classList.remove("tha-vao");
    });
    el.addEventListener("drop", (ev) => {
      if (!coTep(ev)) return;
      ev.preventDefault();
      el.querySelector(".vu-nh-tha")?.classList.remove("tha-vao");
      const f = ev.dataTransfer.files?.[0];
      if (f) nhanTep(f, vsCua());
    });
  }
  const coTep = (ev) => Array.from(ev.dataTransfer?.types || []).includes("Files");

  function veLai() {
    if (ganCuoi?.el?.isConnected && ganCuoi.vs?.edit) gan(ganCuoi.el, ganCuoi.vs);
  }

  // ======================================================================
  // Hộp "✂ Cắt nhạc"
  // ======================================================================
  let hop = null;

  function dungCatNghe() {
    if (!hop?.nghe) return;
    const n = hop.nghe;
    hop.nghe = null;
    try {
      n.src.onended = null;
      n.src.stop();
      n.src.disconnect();
      n.gain.disconnect();
    } catch {}
    cancelAnimationFrame(hop.raf);
    hop.raf = 0;
    capNhatHop();
  }

  async function moCat(vs) {
    vs = vs || FX.vuSua;
    if (!vs?.du || !vs?.edit) return;
    const ng = nguonDangDung(vs.du, vs.edit);
    if (!ng) return vs.thongBao("Chưa có nhạc — chèn nhạc của bạn hoặc chọn nhạc mẫu trước.", true);
    if (hop) dongHop(false);
    dungNghe();
    try {
      vs.dung();
    } catch {}
    const goc = document.getElementById("video-user") || document.body;
    const el = document.createElement("div");
    el.className = "vu-sua-lop-phu vu-nh-phu";
    el.innerHTML = `<div class="vu-nh-hop" role="dialog" aria-modal="true" aria-labelledby="vu-nh-tieu" tabindex="-1">
      <div class="vu-nh-hop-dau"><h3 id="vu-nh-tieu">✂ Cắt nhạc</h3><span class="vu-nh-hop-ten" title="${thoat(ng.ten)}">${thoat(ng.ten)}</span>
        <button type="button" class="vu-nh-dong" data-c="huy" aria-label="Đóng">✕</button></div>
      <div class="vu-nh-dang-doc"><span class="vu-quay"></span> Đang đọc tệp nhạc…</div>
    </div>`;
    goc.appendChild(el);
    const n = vs.edit.nhac;
    hop = {
      el,
      vs,
      url: ng.url,
      buf: null,
      giay: 0,
      T: vs.T(),
      nhap: { tu: n.tu ?? 0, den: typeof n.den === "number" ? n.den : null, vao: n.vao ?? 0, ra: n.ra ?? 1, lap: n.lap ?? true, amLuong: n.amLuong },
      phong: 1,
      dauNghe: n.tu ?? 0,
      nghe: null,
      ctx: null,
      raf: 0,
      tieuDiemTruoc: document.activeElement,
    };
    window.addEventListener("keydown", chanPhim, true);
    el.addEventListener("pointerdown", (ev) => {
      if (ev.target === el) dongHop(false); // bấm nền tối = huỷ
    });
    el.addEventListener("click", (ev) => {
      if (ev.target.closest('.vu-nh-hop-dau [data-c="huy"]')) dongHop(false);
    });
    el.querySelector(".vu-nh-hop").focus({ preventScroll: true });
    const h = hop;
    try {
      const buf = await giaiMa(ng.url);
      if (hop !== h) return;
      h.buf = buf;
      h.giay = buf.duration;
      const d = h.nhap;
      d.tu = tron1(kep(d.tu, 0, Math.max(0, Math.min(GIAY_MAX, h.giay) - KHOANG_MIN)));
      if (d.den !== null) d.den = tron1(kep(d.den, d.tu + KHOANG_MIN, Math.min(GIAY_MAX, h.giay)));
      h.dauNghe = d.tu;
      h.phong = h.giay > 150 ? 4 : 1; // bài dài: mở sẵn mức phóng thấy rõ đoạn
      dungHop();
    } catch (e) {
      if (hop !== h) return;
      h.el.querySelector(".vu-nh-dang-doc").innerHTML = `<p class="vu-nh-loi">${thoat(e?.message || "Không đọc được tệp nhạc này.")}</p>`;
    }
  }

  function dungHop() {
    const h = hop;
    const than = h.el.querySelector(".vu-nh-hop");
    than.querySelector(".vu-nh-dang-doc")?.remove();
    const d = h.nhap;
    than.insertAdjacentHTML(
      "beforeend",
      `<div class="vu-nh-cong-cu">
        <div class="vu-nh-phong" role="group" aria-label="Phóng to dạng sóng">${PHONG.map((z) => `<button type="button" data-c="phong" data-z="${z}" aria-pressed="${h.phong === z}">×${z}</button>`).join("")}</div>
        <span class="vu-nh-dau-nghe" data-o="dau-nghe"></span>
        <span class="vu-nh-dai-bai">Bài dài ${dongHo1(h.giay)}</span>
      </div>
      <div class="vu-nh-song" data-o="song">
        <div class="vu-nh-noi" data-o="noi">
          <canvas data-o="cv"></canvas>
          <div class="vu-nh-che trai" data-o="che-trai"></div><div class="vu-nh-che phai" data-o="che-phai"></div>
          <div class="vu-nh-vach-nghe" data-o="vach-nghe"></div>
          <button type="button" class="vu-nh-tay bat-dau" data-tay="tu" role="slider" aria-label="Bắt đầu"><span>Bắt đầu</span></button>
          <button type="button" class="vu-nh-tay ket-thuc" data-tay="den" role="slider" aria-label="Kết thúc"><span>Kết thúc</span></button>
        </div>
      </div>
      <p class="vu-nh-khop" data-o="khop"></p>
      <div class="vu-nh-nut-hang">
        <button type="button" class="vu-nut-vang" data-c="nghe"></button>
        <button type="button" class="phu" data-c="cao-trao" title="Máy tự tìm đoạn to + dồn nhịp nhất của bài, dài bằng video (vu-cao-trao.js)">🎯 Tự tìm cao trào</button>
        <button type="button" class="phu" data-c="khop" title="Kết thúc = Bắt đầu + độ dài video, không lặp, tắt dần 1,5 s">⇔ Khớp độ dài video</button>
        <button type="button" class="phu" data-c="ca-bai" title="Bỏ điểm kết thúc: dùng tới hết bài, lặp lại cả bài">↺ Cả bài</button>
      </div>
      <div class="vu-nh-chinh">
        <div class="vu-sua-truong"><label for="vu-nh-am">Âm lượng</label><input id="vu-nh-am" type="range" data-tr="amLuong" min="0" max="1" step="0.05" value="${d.amLuong}"><span class="vu-sua-so" data-so="amLuong"></span></div>
        <div class="vu-sua-truong"><label for="vu-nh-vao">Fade vào</label><input id="vu-nh-vao" type="range" data-tr="vao" min="0" max="5" step="0.1" value="${d.vao}"><span class="vu-sua-so" data-so="vao"></span></div>
        <div class="vu-sua-truong"><label for="vu-nh-ra">Fade ra</label><input id="vu-nh-ra" type="range" data-tr="ra" min="0" max="5" step="0.1" value="${d.ra}"><span class="vu-sua-so" data-so="ra"></span></div>
        <label class="vu-sua-bat vu-nh-lap"><input type="checkbox" data-c="lap"${d.lap ? " checked" : ""}><span>Lặp lại khi đoạn ngắn hơn video</span></label>
      </div>
      <p class="vu-sua-goi-y vu-nh-meo">Kéo hai tay nắm để chọn đoạn · bấm vào sóng để nghe từ chỗ đó · Tab tới tay nắm rồi ←/→ dời 0,1 s (Shift: 1 s) · Phím cách: nghe / dừng.</p>
      <div class="vu-nh-hop-duoi"><button type="button" class="phu" data-c="huy">Huỷ</button><button type="button" class="vu-nut-vang" data-c="ap">Áp dụng</button></div>`,
    );
    const q = (o) => than.querySelector(`[data-o="${o}"]`);
    h.o = { song: q("song"), noi: q("noi"), cv: q("cv"), cheTrai: q("che-trai"), chePhai: q("che-phai"), vach: q("vach-nghe"), khop: q("khop"), dauNghe: q("dau-nghe") };
    h.tay = { tu: than.querySelector('[data-tay="tu"]'), den: than.querySelector('[data-tay="den"]') };
    than.addEventListener("click", khiBamHop);
    than.addEventListener("input", khiNhapHop);
    than.addEventListener("change", khiDoiHop);
    than.addEventListener("keydown", khiPhimTay);
    h.o.noi.addEventListener("pointerdown", khiXuongSong);
    h.o.song.addEventListener("scroll", () => veHop(), { passive: true });
    h.ro = new ResizeObserver(() => veHop());
    h.ro.observe(h.o.song);
    datPhong(h.phong, true);
    capNhatHop();
  }

  const denHt = () => hop.nhap.den ?? hop.giay; // điểm kết thúc đang hiệu lực
  const rongNoi = () => (hop.o.song.clientWidth || 700) * hop.phong;
  const xCuaGiay = (t) => (t / hop.giay) * rongNoi();

  function datPhong(z, quanhDoan = false) {
    const h = hop;
    const song = h.o.song;
    const tGiua = h.giay * ((song.scrollLeft + song.clientWidth / 2) / Math.max(1, rongNoi()));
    h.phong = z;
    h.o.noi.style.width = `${rongNoi()}px`;
    for (const b of h.el.querySelectorAll('[data-c="phong"]')) b.setAttribute("aria-pressed", String(Number(b.dataset.z) === z));
    const tam = quanhDoan ? (h.nhap.tu + denHt()) / 2 : tGiua;
    song.scrollLeft = Math.max(0, xCuaGiay(tam) - song.clientWidth / 2);
    veHop();
  }

  function veHop() {
    const h = hop;
    if (!h?.o || !h.buf) return;
    const song = h.o.song;
    const w = song.clientWidth;
    const R = rongNoi();
    if (Math.abs(parseFloat(h.o.noi.style.width) - R) > 0.5) h.o.noi.style.width = `${R}px`;
    const g0 = (song.scrollLeft / R) * h.giay;
    const g1 = ((song.scrollLeft + w) / R) * h.giay;
    h.o.cv.style.width = `${w}px`;
    h.o.cv.style.left = `${song.scrollLeft}px`;
    const d = h.nhap;
    veSong(h.o.cv, h.buf, { g0, g1, a: d.tu, b: denHt(), h: 112, thuoc: true, fade: { vao: d.vao, ra: d.den !== null ? d.ra : 0 } });
    const xa = xCuaGiay(d.tu);
    const xb = xCuaGiay(denHt());
    h.o.cheTrai.style.width = `${xa}px`;
    h.o.chePhai.style.left = `${xb}px`;
    h.o.chePhai.style.width = `${Math.max(0, R - xb)}px`;
    h.tay.tu.style.left = `${xa}px`;
    h.tay.den.style.left = `${xb}px`;
    h.o.vach.style.left = `${xCuaGiay(h.dauNghe)}px`;
  }

  function capNhatHop() {
    const h = hop;
    if (!h?.o) return;
    const d = h.nhap;
    const den = denHt();
    const dai = den - d.tu;
    for (const [k, el] of Object.entries(h.tay)) {
      const v = k === "tu" ? d.tu : den;
      el.setAttribute("aria-valuemin", k === "tu" ? "0" : String(tron1(d.tu + KHOANG_MIN)));
      el.setAttribute("aria-valuemax", String(tron1(k === "tu" ? den - KHOANG_MIN : Math.min(GIAY_MAX, h.giay))));
      el.setAttribute("aria-valuenow", String(tron1(v)));
      el.setAttribute("aria-valuetext", dongHo1(v));
      el.title = `${k === "tu" ? "Bắt đầu" : "Kết thúc"}: ${dongHo1(v)}`;
    }
    // Dòng khớp độ dài: xanh khi đủ dài, vàng khi ngắn hơn video.
    const T = h.T;
    let chu;
    let lop;
    if (d.den === null) {
      chu = `Từ ${dongHo1(d.tu)} tới hết bài (${dongHo1(dai)}) · video dài ${dongHo1(T)}${dai < T - 0.05 ? " — hết bài sẽ lặp lại từ đầu bài" : " ✓"}`;
      lop = dai >= T - 0.05 ? "khop" : "ngan";
    } else if (dai >= T - 0.05) {
      chu = `Đoạn chọn ${dongHo1(dai)} · video dài ${dongHo1(T)} ✓${dai > T + 0.3 ? " (phần thừa ở cuối không phát)" : ""}`;
      lop = "khop";
    } else {
      chu = `Đoạn chọn ${dongHo1(dai)} · video dài ${dongHo1(T)} — ${d.lap ? "sẽ lặp lại đoạn này" : `sẽ dừng sớm ở giây ${s1(dai)}`}`;
      lop = "ngan";
    }
    h.o.khop.textContent = chu;
    h.o.khop.className = `vu-nh-khop ${lop}`;
    const so = { amLuong: `${Math.round(d.amLuong * 100)}%`, vao: giayChu(d.vao), ra: giayChu(d.ra) };
    for (const [k, v] of Object.entries(so)) {
      const o = h.el.querySelector(`[data-so="${k}"]`);
      if (o) o.textContent = v;
    }
    const lap = h.el.querySelector('[data-c="lap"]');
    if (lap) {
      lap.checked = d.den === null ? true : d.lap;
      lap.disabled = d.den === null;
      lap.closest("label").title = d.den === null ? "Dùng tới hết bài thì luôn lặp — kéo tay nắm Kết thúc để chọn đoạn" : "";
    }
    const raO = h.el.querySelector('[data-tr="ra"]');
    // Fade ra luôn có tác dụng (cả bài: tắt dần ở cuối video) — không làm mờ, chỉ ghi chú.
    if (raO) raO.closest(".vu-sua-truong").title = d.den === null ? "Dùng cả bài: nhạc tắt dần ở cuối video" : "Nhạc tắt dần khi hết đoạn chọn (hoặc hết video)";
    const nut = h.el.querySelector('[data-c="nghe"]');
    if (nut) nut.textContent = h.nghe ? "❚❚ Dừng nghe" : "▶ Nghe thử đoạn chọn";
    if (!h.nghe) h.o.dauNghe.textContent = `Nghe từ ${dongHo1(h.dauNghe)}`;
    veHop();
  }

  // Sửa bản nháp: giữ den ≥ tu + 0,5, trong [0, min(giây bài, 900)].
  function datDiem(loai, v) {
    const h = hop;
    const d = h.nhap;
    const tran = Math.min(GIAY_MAX, h.giay);
    if (loai === "tu") {
      // "Cả bài" (den null) với bài > 15 phút: denHt() = độ dài bài > 900 → vẫn kẹp tu ≤ 900 − 0,5 (EditSchema).
      d.tu = tron1(kep(v, 0, Math.min(denHt(), GIAY_MAX) - KHOANG_MIN));
      if (h.dauNghe < d.tu || h.dauNghe > denHt()) h.dauNghe = d.tu;
    } else {
      const den = tron1(kep(v, d.tu + KHOANG_MIN, tran));
      // Kéo sát hết bài khi đang "Cả bài" thì giữ "Cả bài" (không ghi den).
      d.den = d.den === null && den >= h.giay - 0.05 ? null : den;
      if (h.dauNghe > denHt()) h.dauNghe = d.tu;
    }
    if (h.nghe) batNghe(); // đang nghe: phát lại theo đoạn mới
    capNhatHop();
  }

  function khiXuongSong(ev) {
    const h = hop;
    if (!h?.buf || ev.button !== 0) return;
    const tay = ev.target.closest("[data-tay]");
    const giayTai = (x) => kep(((x - h.o.noi.getBoundingClientRect().left) / rongNoi()) * h.giay, 0, h.giay);
    if (!tay) {
      // Bấm vào sóng: dời đầu nghe (trong đoạn chọn).
      h.dauNghe = kep(giayTai(ev.clientX), h.nhap.tu, denHt() - 0.05);
      if (h.nghe) batNghe();
      capNhatHop();
      return;
    }
    ev.preventDefault();
    tay.focus({ preventScroll: true });
    const loai = tay.dataset.tay;
    const lech = giayTai(ev.clientX) - (loai === "tu" ? h.nhap.tu : denHt());
    tay.classList.add("keo");
    const di = (e2) => {
      if (hop !== h) return;
      datDiem(loai, giayTai(e2.clientX) - lech);
      const r = h.o.song.getBoundingClientRect(); // tự cuộn khi kéo sát mép
      if (e2.clientX > r.right - 24) h.o.song.scrollLeft += 12;
      else if (e2.clientX < r.left + 24) h.o.song.scrollLeft -= 12;
    };
    const len = () => {
      window.removeEventListener("pointermove", di);
      window.removeEventListener("pointerup", len);
      window.removeEventListener("pointercancel", len);
      tay.classList.remove("keo");
    };
    window.addEventListener("pointermove", di);
    window.addEventListener("pointerup", len);
    window.addEventListener("pointercancel", len);
  }

  function khiPhimTay(ev) {
    const tay = ev.target.closest?.("[data-tay]");
    if (!tay || !hop?.buf) return;
    const buoc = ev.shiftKey ? 1 : 0.1;
    const loai = tay.dataset.tay;
    const v = loai === "tu" ? hop.nhap.tu : denHt();
    let moi = null;
    if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") moi = v - buoc;
    else if (ev.key === "ArrowRight" || ev.key === "ArrowUp") moi = v + buoc;
    else if (ev.key === "Home") moi = loai === "tu" ? 0 : hop.nhap.tu + KHOANG_MIN;
    else if (ev.key === "End") moi = loai === "tu" ? denHt() - KHOANG_MIN : hop.giay;
    if (moi === null) return;
    ev.preventDefault();
    if (loai === "den" && hop.nhap.den === null && moi < hop.giay) hop.nhap.den = hop.giay; // rời "Cả bài"
    datDiem(loai, moi);
    const x = xCuaGiay(loai === "tu" ? hop.nhap.tu : denHt()); // giữ tay nắm trong tầm nhìn
    const s = hop.o.song;
    if (x < s.scrollLeft + 20 || x > s.scrollLeft + s.clientWidth - 20) s.scrollLeft = x - s.clientWidth / 2;
  }

  function khiBamHop(ev) {
    const b = ev.target.closest("[data-c]");
    if (!b || !hop) return;
    const h = hop;
    const d = h.nhap;
    switch (b.dataset.c) {
      case "huy":
        return dongHop(false);
      case "ap":
        return dongHop(true);
      case "phong":
        return datPhong(Number(b.dataset.z) || 1);
      case "nghe":
        return h.nghe ? dungCatNghe() : batNghe();
      case "khop":
        d.den = tron1(Math.min(h.giay, GIAY_MAX, d.tu + h.T));
        if (d.den - d.tu < KHOANG_MIN) d.tu = Math.max(0, tron1(d.den - KHOANG_MIN));
        d.lap = false;
        d.ra = 1.5;
        h.el.querySelector('[data-tr="ra"]').value = "1.5";
        h.dauNghe = d.tu;
        if (h.nghe) batNghe();
        capNhatHop();
        return datPhong(h.phong, true);
      case "cao-trao": {
        // 21-11: đoạn cao trào dài bằng video (FX.vuCaoTrao). Bài ngắn hơn video → cả bài, lặp.
        if (!h.buf || !FX.vuCaoTrao) return;
        const kq = FX.vuCaoTrao.tim(h.buf, h.T);
        d.tu = tron1(Math.min(kq.tu, GIAY_MAX));
        d.den = kq.den == null ? null : tron1(Math.min(kq.den, GIAY_MAX));
        d.lap = kq.den == null;
        if (kq.den != null) {
          d.vao = 0.3;
          d.ra = 1.5;
          const oVao = h.el.querySelector('[data-tr="vao"]'), oRa = h.el.querySelector('[data-tr="ra"]');
          if (oVao) oVao.value = "0.3";
          if (oRa) oRa.value = "1.5";
        }
        h.dauNghe = d.tu;
        if (h.nghe) batNghe();
        capNhatHop();
        return datPhong(h.phong, true);
      }
      case "ca-bai":
        d.den = null;
        d.lap = true;
        if (h.nghe) batNghe();
        return capNhatHop();
    }
  }
  function khiNhapHop(ev) {
    const k = ev.target.dataset?.tr;
    if (!k || !hop) return;
    hop.nhap[k] = k === "amLuong" ? tron2(kep(Number(ev.target.value), 0, 1)) : tron1(kep(Number(ev.target.value), 0, 5));
    if (k === "amLuong" && hop.nghe) hop.nghe.gain.gain.setTargetAtTime(hop.nhap.amLuong, hop.ctx.currentTime, 0.03);
    capNhatHop();
  }
  function khiDoiHop(ev) {
    if (!hop) return;
    if (ev.target.dataset?.c === "lap") {
      hop.nhap.lap = ev.target.checked;
      capNhatHop();
    } else if (hop.nghe && (ev.target.dataset?.tr === "vao" || ev.target.dataset?.tr === "ra")) batNghe(); // fade đổi → nghe lại
  }

  // Nghe thử [dauNghe, den] với fade-in (đường fade tính từ `tu`) và fade-out kết thúc ở `den`, như bản xuất.
  function batNghe() {
    const h = hop;
    if (!h?.buf) return;
    if (h.nghe) {
      const n = h.nghe;
      h.nghe = null;
      try {
        n.src.onended = null;
        n.src.stop();
        n.src.disconnect();
        n.gain.disconnect();
      } catch {}
    }
    dungNghe();
    try {
      h.vs.dung();
    } catch {}
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!h.ctx) h.ctx = new Ctx();
    const ctx = h.ctx;
    ctx.resume?.()?.catch?.(() => {});
    const d = h.nhap;
    const den = denHt();
    if (h.dauNghe >= den - 0.05) h.dauNghe = d.tu;
    const tu = h.dauNghe;
    const dai = den - tu;
    const src = ctx.createBufferSource();
    src.buffer = h.buf;
    const gain = ctx.createGain();
    src.connect(gain).connect(ctx.destination);
    const t0 = ctx.currentTime + 0.03;
    const g = gain.gain;
    const am = d.amLuong;
    const daQua = tu - d.tu; // bắt đầu giữa đoạn: fade-in đã chạy một phần
    const vao = Math.max(0, d.vao - daQua);
    g.setValueAtTime(vao > 0 ? Math.max(0.0001, (am * daQua) / Math.max(0.001, d.vao)) : am, t0);
    if (vao > 0) g.linearRampToValueAtTime(am, t0 + vao);
    const ra = Math.min(d.ra, dai);
    if (ra > 0 && d.den !== null) {
      g.setValueAtTime(am, t0 + Math.max(vao, dai - ra));
      g.linearRampToValueAtTime(0.0001, t0 + dai);
    }
    src.start(t0, tu, dai);
    const n = { src, gain, t0, tu };
    h.nghe = n;
    src.onended = () => {
      if (hop?.nghe !== n) return;
      hop.nghe = null;
      hop.dauNghe = hop.nhap.tu;
      cancelAnimationFrame(hop.raf);
      capNhatHop();
    };
    const chay = () => {
      if (!hop || hop.nghe !== n) return;
      hop.dauNghe = Math.min(den, n.tu + Math.max(0, ctx.currentTime - n.t0));
      hop.o.vach.style.left = `${xCuaGiay(hop.dauNghe)}px`;
      hop.o.dauNghe.textContent = `Đang nghe ${dongHo1(hop.dauNghe)}`;
      hop.raf = requestAnimationFrame(chay);
    };
    cancelAnimationFrame(h.raf);
    h.raf = requestAnimationFrame(chay);
    capNhatHop();
  }

  function chanPhim(ev) {
    if (!hop) return;
    const goChu = ev.target?.tagName === "TEXTAREA" || (ev.target?.tagName === "INPUT" && !["range", "checkbox", "button"].includes(ev.target.type));
    if (goChu) return; // hộp đăng nhập mở đè khi phiên hết hạn
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      return dongHop(false);
    }
    if (!hop.el.contains(ev.target)) {
      ev.stopImmediatePropagation(); // phím tắt trình sửa không chạy bên dưới hộp
      if (ev.key === " ") ev.preventDefault();
      return;
    }
    if (ev.key === " " && !ev.target.closest?.("button, input")) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      return hop.nghe ? dungCatNghe() : batNghe();
    }
    if (ev.key === "Enter" && ev.target.closest?.("[data-tay]")) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      return dongHop(true);
    }
    // ←/→/Tab… trong hộp: để hộp tự xử lý (khiPhimTay ở pha nổi bọt). Phím tắt trình sửa tự nhường vì hộp
    // mang lớp .vu-sua-lop-phu (vu-sua.js coHopPhu).
  }

  function dongHop(apDung) {
    const h = hop;
    if (!h) return;
    if (apDung && h.buf && h.vs.edit) {
      const d = h.nhap;
      const ok = h.vs.doi((x) => {
        const n = { ...x.nhac, bat: true, amLuong: d.amLuong };
        delete n.den;
        delete n.vao;
        delete n.ra;
        delete n.lap;
        if (d.tu > 0) n.tu = d.tu;
        else delete n.tu;
        if (d.den !== null) {
          n.den = d.den;
          if (!d.lap) n.lap = false;
        }
        if (d.vao > 0) n.vao = d.vao;
        if (d.ra !== 1) n.ra = d.ra;
        x.nhac = n;
      });
      if (!ok) return; // lõi đã báo lỗi — để hộp mở cho sửa
      h.vs.thongBao("Đã áp dụng đoạn nhạc");
    }
    hop = null;
    window.removeEventListener("keydown", chanPhim, true);
    if (h.nghe) {
      try {
        h.nghe.src.onended = null;
        h.nghe.src.stop();
      } catch {}
    }
    cancelAnimationFrame(h.raf);
    try {
      h.ro?.disconnect();
    } catch {}
    try {
      h.ctx?.close()?.catch?.(() => {});
    } catch {}
    h.el.remove();
    try {
      if (h.tieuDiemTruoc?.isConnected) h.tieuDiemTruoc.focus({ preventScroll: true });
    } catch {}
  }

  // Trình sửa phát / đóng → dừng nghe thử; rời màn thì đóng hộp.
  try {
    FX.vuSua?.on?.("phat", (dang) => {
      if (!dang) return;
      dungNghe();
      dungCatNghe();
    });
    FX.vuSua?.on?.("edit", (e) => {
      const du = FX.vuSua.du;
      const k = e?.nhac?.key;
      if (!du || !k || du.nhacRieng?.key === k || !daTai.has(k)) return;
      du.nhacRieng = daTai.get(k);
    });
    FX.vuSua?.on?.("mo", (_vung, du) => {
      daTai.clear();
      if (du?.nhacRieng?.key) daTai.set(du.nhacRieng.key, du.nhacRieng);
    });
    FX.vuSua?.on?.("dong", () => {
      dungNghe();
      if (hop) dongHop(false);
      tai = { chu: null, loi: null };
      ganCuoi = null;
    });
  } catch (e) {
    console.warn("[vu-sua-nhac] nghe sự kiện trình sửa", e);
  }

  FX.vuSuaNhac = {
    gan,
    moCat,
    nhanTep,
    giaiMa,
    urlDangDung,
    nguonDangDung,
    thamSo,
    moTa,
    dungNghe,
    laTepNhac,
    dangMo: () => !!hop,
  };
})();
