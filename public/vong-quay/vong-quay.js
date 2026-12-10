// Vòng quay may mắn trên OBS (04-10-2026) — diễn lại các lượt quay server gửi.
//
// Server chọn ô trúng (server/vong-quay.js) và gửi "vong-quay-quay" kèm danh
// sách ô + ô trúng; trang này chỉ quay bánh xe tới đúng ô đó, hiện kết quả,
// rồi tới lượt kế trong hàng đợi. Trang OBS và khung xem trước trong app nhận
// cùng sự kiện nên luôn dừng ở cùng một ô.
//
// Service worker giữ trang sống khi OBS mở trước app — như mọi trang OBS khác
// (xem server/trang-obs.js). Khung xem trước (?chinh=1) không đăng ký.
//
// Chạy ở HAI nơi (04-10-2026): trang riêng /gumballz/vongquay (bản đầu), và
// làm KHỐI "vongquay" trên Lớp phủ (/gumballz/lopphu — trang "Tính năng nâng
// cao" trong app) — ở đó sân khấu là .vq-san.trong-khoi cỡ cố định, lop-phu.js
// đặt chỗ / đổi cỡ / bật tắt như mọi khối. Trên Lớp phủ đã có sẵn socket và
// hằng CHE_DO_CHINH của likeboard.js (khai báo toàn cục), nên mọi thứ ở đây
// nằm TRONG hàm và dùng tên riêng — khai báo trùng là SyntaxError giết cả file.
(function () {
  const CHE_DO_CHINH = new URLSearchParams(location.search).has("chinh");
  const TRONG_LOP_PHU = Boolean(document.getElementById("khoi-vongquay"));
  if (!CHE_DO_CHINH && !TRONG_LOP_PHU) navigator.serviceWorker?.register("/sw-overlay.js", { scope: "/" }).catch(() => {});
  // eslint-disable-next-line no-undef
  const sk = TRONG_LOP_PHU && typeof socket !== "undefined" ? socket : io();
  const $ = (id) => document.getElementById(id);
  const sanEl = $("vq-san");
  const banh = $("vq-banh");
  const ctx = banh.getContext("2d");
  const tieuDeEl = $("vq-tieu-de");
  const kqEl = $("vq-kq");
  const kqKhung = $("vq-kq-khung");
  const kqCtx = kqKhung.getContext("2d");
  const choEl = $("vq-cho");
  const phao = $("vq-phao");
  const pctx = phao.getContext("2d");
  if (CHE_DO_CHINH) document.documentElement.classList.add("che-do-chinh");

  let cfg = null;
  let duocDung = false;
  let tamDung = false; // nút Tạm dừng trong app: xong lượt đang quay thì đứng chờ

  // Ảnh đại diện người đang quay — vẽ ở tâm vòng quay (BanhXe, st.anhNguoi).
  const anhNguoi = new Map(); // url -> Image (đã tải xong mới dùng)
  function layAnhNguoi(url) {
    if (!url) return null;
    let img = anhNguoi.get(url);
    if (!img) {
      img = new Image();
      img.referrerPolicy = "no-referrer";
      img.src = url;
      anhNguoi.set(url, img);
      if (anhNguoi.size > 60) anhNguoi.delete(anhNguoi.keys().next().value);
    }
    return img;
  }

  // Trạng thái vẽ.
  const st = { kieu: "1", kim: "tren", goc: -Math.PI / 2, o: [], oSang: null, rung: 0, dangQuay: false, thoiGian: 0 };
  const hang = []; // lượt chờ quay
  let dang = null; // lượt đang diễn: { lan, tu, den, batDau, dai, oCu }
  let henKetThuc = null;
  let dangHien = false; // vòng quay đang trên sóng (chế độ chỉ hiện lúc quay)

  // ---------- Âm thanh (tự tạo bằng WebAudio, không cần file) ----------
  let am = null;
  function amThanh() {
    if (!cfg?.amThanh) return null;
    try {
      am = am || new (window.AudioContext || window.webkitAudioContext)();
      if (am.state === "suspended") am.resume();
      return am;
    } catch {
      return null;
    }
  }
  function tach() {
    const a = amThanh();
    if (!a) return;
    const t = a.currentTime;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = "square";
    o.frequency.setValueAtTime(1800, t);
    o.frequency.exponentialRampToValueAtTime(600, t + 0.03);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + 0.06);
  }
  function tiengTrung() {
    const a = amThanh();
    if (!a) return;
    const t = a.currentTime;
    [523, 659, 784, 1047].forEach((f, i) => {
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = "triangle";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.18, t + i * 0.09 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.5);
      o.connect(g).connect(a.destination);
      o.start(t + i * 0.09);
      o.stop(t + i * 0.09 + 0.55);
    });
  }

  // ---------- Pháo giấy ----------
  const giay = [];
  function banPhao() {
    const r = banh.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height * 0.45;
    const mau = ["#ffd76a", "#ff4f73", "#5ff3ff", "#7cff8a", "#ffffff", "#b388ff"];
    for (let i = 0; i < 140; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (4 + Math.random() * 9) * (r.width / 700);
      giay.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 4,
        w: 6 + Math.random() * 8,
        h: 4 + Math.random() * 5,
        goc: Math.random() * 6,
        xoay: (Math.random() - 0.5) * 0.4,
        mau: mau[i % mau.length],
        song: 1,
      });
    }
  }
  function vePhao() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(innerWidth * dpr);
    const h = Math.round(innerHeight * dpr);
    if (phao.width !== w || phao.height !== h) {
      phao.width = w;
      phao.height = h;
    }
    pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pctx.clearRect(0, 0, innerWidth, innerHeight);
    for (let i = giay.length - 1; i >= 0; i--) {
      const p = giay[i];
      p.vy += 0.25;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.goc += p.xoay;
      p.song -= 0.006;
      if (p.song <= 0 || p.y > innerHeight + 20) {
        giay.splice(i, 1);
        continue;
      }
      pctx.save();
      pctx.globalAlpha = Math.min(1, p.song * 2);
      pctx.translate(p.x, p.y);
      pctx.rotate(p.goc);
      pctx.fillStyle = p.mau;
      pctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      pctx.restore();
    }
  }

  // ---------- Hiện / ẩn ----------
  const boDangMo = () => cfg?.cauHinh?.[(cfg.cauHinhDang || 1) - 1] || { tieuDe: "", o: [] };

  function apHien() {
    const coLuot = Boolean(dang || hang.length || henKetThuc);
    const hien = CHE_DO_CHINH || (duocDung && cfg && (cfg.hienKhi === "luon" || coLuot));
    $("vq-khoa").hidden = !(CHE_DO_CHINH && cfg && !duocDung);
    if (hien && !dangHien) {
      sanEl.hidden = false;
      sanEl.classList.add("an");
      void sanEl.offsetWidth;
      sanEl.classList.remove("an");
    } else if (!hien && dangHien) {
      sanEl.classList.add("an");
      setTimeout(() => {
        if (!dangHien) sanEl.hidden = true;
      }, 400);
    }
    dangHien = hien;
  }

  function veTieuDe(chu) {
    tieuDeEl.textContent = chu || "";
    tieuDeEl.hidden = !chu;
  }

  // Đứng yên: bày bộ cấu hình đang mở.
  function veDungYen() {
    if (dang || henKetThuc) return;
    const bo = boDangMo();
    st.o = bo.o.filter(Boolean);
    st.oSang = null;
    st.anhNguoi = null;
    veTieuDe(bo.tieuDe);
  }

  // ---------- Quay ----------
  function chayTiep() {
    if (dang || henKetThuc) return;
    if (tamDung && hang.length) {
      // Đang tạm dừng: giữ các lượt chờ, vòng quay đứng yên (vẫn hiện số lượt).
      veCho();
      return;
    }
    const lan = hang.shift();
    veCho();
    if (!lan) {
      apHien();
      veDungYen();
      return;
    }
    // Chưa có quyền thì trên sóng bỏ qua (khung xem trước vẫn diễn).
    if (!CHE_DO_CHINH && !duocDung) {
      hang.length = 0;
      veCho();
      return;
    }
    anKetQua();
    st.o = lan.o;
    st.oSang = null;
    st.anhNguoi = layAnhNguoi(lan.avatar);
    veTieuDe(lan.tieuDe);
    const n = lan.o.length;
    const vong = lan.nhanh ? 3 : 7;
    const lech = (Math.random() - 0.5) * 0.7;
    const den = BanhXe.gocDich(st.goc, n, lan.trung, st.kim, vong, lech);
    dang = {
      lan,
      tu: st.goc,
      den,
      batDau: performance.now() + (dangHienMoi ? 450 : 0),
      dai: lan.nhanh ? 2600 : 7200,
      oCu: BanhXe.oDuoiKim(st.goc, n, st.kim),
    };
    dangHienMoi = false;
    st.dangQuay = true;
    apHien();
  }
  let dangHienMoi = false;

  // ---------- Khung kết quả SVGA (Thiên thần / Ác quỷ) ----------
  //
  // Hai file SVGA khung kết quả chủ gửi (04-10-2026, bản gốc ở
  // tools/nguon-vong-quay/): khung đứng yên + 4 đốm lấp lánh; dòng tiêu đề và
  // dòng kết quả trong SVGA là ảnh chữ mẫu, nên ở đây vẽ chữ thật vào VÙNG TỐI
  // bên trong khung (đo từ ảnh, hệ 640×200 — chừa viền và hai viên ngọc giữa
  // trên/dưới). Chữ dài tự co, quá nhỏ thì cắt "…" — không bao giờ tràn viền.
  const KQ = {
    "thien-than": { x0: 130, x1: 510, y0: 80, y1: 140, tieu: "#f6e3b0", kq: ["#fff6c8", "#f2c14e"], vien: "rgba(40,20,0,.9)", sang: "rgba(255,210,90,.75)" },
    "ac-quy": { x0: 150, x1: 490, y0: 80, y1: 132, tieu: "#f3c9a8", kq: ["#ffe6c4", "#ff9a5c"], vien: "rgba(30,0,6,.95)", sang: "rgba(255,90,60,.75)" },
  };
  const kqAnh = {};
  function taiKq(kieu) {
    if (kqAnh[kieu]) return kqAnh[kieu];
    const m = (kqAnh[kieu] = { ok: false, khung: new Image(), sang: new Image(), du: null });
    let con = 3;
    const xong = () => --con === 0 && (m.ok = Boolean(m.du && m.khung.naturalWidth && m.sang.naturalWidth));
    m.khung.onload = m.khung.onerror = xong;
    m.sang.onload = m.sang.onerror = xong;
    m.khung.src = `/vong-quay/skin/${kieu}/kq_frame.png`;
    m.sang.src = `/vong-quay/skin/${kieu}/kq_sparkle.png`;
    fetch(`/vong-quay/skin/${kieu}/kq.json`)
      .then((r) => r.json())
      .then((d) => (m.du = d))
      .catch(() => {})
      .finally(xong);
    return m;
  }
  Object.keys(KQ).forEach(taiKq);
  let kqDang = null; // { kieu, tieu, chu, tu }

  // Viết một dòng vừa bề ngang `rong`: co chữ từ `coMax` xuống `coMin`, vẫn dài
  // thì cắt "…".
  function vietVua(g, chu, x, y, rong, coMax, coMin, kieuChu) {
    let co = coMax;
    g.font = `${kieuChu} ${co}px "Segoe UI", system-ui, sans-serif`;
    let w = g.measureText(chu).width;
    if (w > rong) {
      co = Math.max(coMin, (co * rong) / w);
      g.font = `${kieuChu} ${co}px "Segoe UI", system-ui, sans-serif`;
      w = g.measureText(chu).width;
    }
    let viet = chu;
    while (w > rong && viet.length > 2) {
      viet = viet.slice(0, -2) + "…";
      w = g.measureText(viet).width;
    }
    return { viet, co };
  }

  function veKq() {
    const d = kqDang;
    const m = d && kqAnh[d.kieu];
    if (!m?.ok) return;
    const v = KQ[d.kieu];
    const r = kqKhung.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(r.width * dpr);
    const h = Math.round(r.height * dpr);
    if (!w || !h) return;
    if (kqKhung.width !== w || kqKhung.height !== h) {
      kqKhung.width = w;
      kqKhung.height = h;
    }
    const g = kqCtx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.scale(w / 640, h / 200);
    const [kx, ky, kw, kh] = m.du.khung;
    g.drawImage(m.khung, kx, ky, kw, kh);
    const rong = v.x1 - v.x0;
    const cao = v.y1 - v.y0;
    const giua = (v.x0 + v.x1) / 2;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    // Kết quả: một dòng to; dài quá (phải co dưới 70% cỡ) thì xuống hai dòng
    // ngắt ở khoảng trắng gần giữa nhất, mỗi dòng cỡ vừa — đọc được hơn một
    // dòng chữ li ti.
    let dong = [d.chu];
    let co2 = cao * 0.5;
    const motDong = vietVua(g, d.chu, giua, 0, rong, co2, 13, "900");
    const cach = [...d.chu.matchAll(/ /g)].map((x) => x.index);
    if (motDong.co < co2 * 0.7 && cach.length) {
      const nua = d.chu.length / 2;
      const i = cach.reduce((a, b) => (Math.abs(b - nua) < Math.abs(a - nua) ? b : a));
      dong = [d.chu.slice(0, i), d.chu.slice(i + 1)];
      co2 = cao * 0.3;
    }
    // Dòng trên: ai quay trúng — giữ cỡ đọc được, tên dài thì cắt "…".
    const coTieu = dong.length > 1 ? cao * 0.22 : cao * 0.27;
    const t1 = vietVua(g, d.tieu, giua, 0, rong, coTieu, coTieu * 0.85, "700");
    g.fillStyle = v.tieu;
    g.fillText(t1.viet, giua, v.y0 + cao * (dong.length > 1 ? 0.15 : 0.2));
    const yDong = dong.length > 1 ? [0.5, 0.82] : [0.66];
    dong.forEach((chu, k) => {
      const t2 = vietVua(g, chu, giua, 0, rong, co2, 12, "900");
      const yk = v.y0 + cao * yDong[k];
      const gr = g.createLinearGradient(0, yk - t2.co / 2, 0, yk + t2.co / 2);
      gr.addColorStop(0, v.kq[0]);
      gr.addColorStop(1, v.kq[1]);
      g.lineWidth = Math.max(2, t2.co * 0.14);
      g.strokeStyle = v.vien;
      g.shadowColor = v.sang;
      g.shadowBlur = t2.co * 0.5;
      g.strokeText(t2.viet, giua, yk);
      g.shadowBlur = 0;
      g.fillStyle = gr;
      g.fillText(t2.viet, giua, yk);
    });
    // Đốm lấp lánh: đúng nhịp SVGA (60 khung/giây, vòng 240 khung).
    const f = Math.floor(((performance.now() - d.tu) / 1000) * 60);
    for (const vet of m.du.sang) {
      const [alpha, ti, tx, ty] = vet[f % vet.length] || [0];
      if (!(alpha > 0.01)) continue;
      g.globalAlpha = alpha;
      g.drawImage(m.sang, tx, ty, 48 * ti, 48 * ti);
    }
    g.globalAlpha = 1;
  }

  // Hiện kết quả: kiểu SVGA thì dùng khung SVGA, Cổ điển giữ thẻ cũ.
  function hienKetQua(lan) {
    const tieu = lan.nguoi ? `🎉 ${lan.nguoi} quay trúng` : "🎉 Kết quả";
    if (KQ[st.kieu] && taiKq(st.kieu).ok) {
      kqDang = { kieu: st.kieu, tieu, chu: String(lan.ketQua), tu: performance.now() };
      kqKhung.hidden = false;
      kqEl.hidden = true;
      return;
    }
    $("vq-kq-ai").textContent = tieu;
    $("vq-kq-chu").textContent = lan.ketQua;
    kqEl.hidden = false;
  }
  function anKetQua() {
    kqEl.hidden = true;
    kqKhung.hidden = true;
    kqDang = null;
  }

  // Chậm dần rất lâu ở cuối — lúc kim bò qua từng ô là lúc hồi hộp nhất.
  const eQuay = (t) => 1 - Math.pow(1 - t, 4);

  function xongLuot() {
    const lan = dang.lan;
    st.goc = dang.den;
    st.dangQuay = false;
    st.oSang = lan.trung;
    dang = null;
    hienKetQua(lan);
    tiengTrung();
    banPhao();
    henKetThuc = setTimeout(() => {
      henKetThuc = null;
      anKetQua();
      st.oSang = null;
      if (hang.length) chayTiep();
      else {
        apHien();
        veDungYen();
      }
    }, (cfg?.giayKetQua || 6) * 1000);
  }

  function veCho() {
    choEl.hidden = !hang.length;
    choEl.textContent = `+${hang.length} lượt`;
  }

  sk.on("vong-quay-quay", nhanLuot);
  // _nhan: chỉ để công cụ thử bắn một lượt giả vào trang, trang không dùng.
  window.VongQuayObs = { _nhan: (lan) => nhanLuot(lan) };
  function nhanLuot(lan) {
    if (!lan || !Array.isArray(lan.o) || lan.o.length < 2) return;
    if (hang.length > 40) return;
    if (!dangHien) dangHienMoi = true;
    hang.push(lan);
    veCho();
    chayTiep();
  }

  // Kết thúc (nút trong app): dừng ngay lượt đang quay, bỏ mọi lượt đang chờ.
  sk.on("vong-quay-ket-thuc", () => {
    hang.length = 0;
    dang = null;
    st.dangQuay = false;
    st.oSang = null;
    clearTimeout(henKetThuc);
    henKetThuc = null;
    anKetQua();
    veCho();
    apHien();
    veDungYen();
  });

  sk.on("vong-quay", (s) => {
    cfg = s?.config || null;
    duocDung = Boolean(s?.quyen?.vongQuay);
    const vuaTiep = tamDung && !s?.tamDung;
    tamDung = Boolean(s?.tamDung);
    if (vuaTiep) chayTiep();
    if (!cfg) return;
    st.kieu = cfg.kieu;
    st.kim = cfg.kim;
    if (!dang && !henKetThuc) veDungYen();
    apHien();
  });

  // ---------- Vòng lặp vẽ ----------
  let truoc = performance.now();
  function khung(bayGio) {
    requestAnimationFrame(khung);
    const dt = Math.min(0.1, (bayGio - truoc) / 1000);
    truoc = bayGio;
    st.thoiGian += dt;
    if (giay.length) vePhao();
    else if (phao.width) {
      pctx.setTransform(1, 0, 0, 1, 0, 0);
      pctx.clearRect(0, 0, phao.width, phao.height);
    }
    if (sanEl.hidden) return;

    if (dang) {
      const t = Math.max(0, Math.min(1, (bayGio - dang.batDau) / dang.dai));
      st.goc = dang.tu + (dang.den - dang.tu) * eQuay(t);
      const oMoi = BanhXe.oDuoiKim(st.goc, dang.lan.o.length, st.kim);
      if (oMoi !== dang.oCu) {
        dang.oCu = oMoi;
        tach();
        st.rung = -0.22; // kim bật ngược chiều quay
      }
      if (t >= 1) xongLuot();
    } else if (cfg?.hienKhi === "luon" && !henKetThuc) {
      st.goc += dt * 0.08; // đứng yên thì trôi rất chậm cho sống động
    }
    st.rung *= 0.82;

    const r = banh.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const co = Math.round(r.width * dpr);
    if (!co) return;
    if (banh.width !== co || banh.height !== co) banh.width = banh.height = co;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, co, co);
    BanhXe.ve(ctx, co, st);
    if (kqDang) veKq();
  }
  requestAnimationFrame(khung);
})();
