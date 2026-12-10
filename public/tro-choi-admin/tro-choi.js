// Trang "Trò chơi đếm giờ" của GumballZ Live (/tro-choi-admin, 18-11-2026). Viết lần đầu cho GumballZ Studio rồi chủ
// chốt đặt trong GumballZ Live — FX.* ở đây là tiện ích của chung.js cùng thư mục.
//   FX.troChoi = { mo, dong, dangMo, dangKyKieu }
//
// Máy chủ: /api/tro-choi (server/tro-choi/quan-ly.js + routes/tro-choi.js). Socket: "tro-choi", "tro-choi-ds".
// Quà: /api/gifts (kho quà GumballZ Live). Cảnh: /api/obs. Bộ FX: /api/tro-choi/studio-bo (GumballZ Studio, nếu đang mở).
// Bố cục: cột trái = danh sách trò + "Tạo trò chơi"; giữa = cài trò đang chọn (OBS, hiệu ứng, phần riêng
// của kiểu, trên sóng); phải = đồng hồ, nút tay, xem trước lớp phủ, lịch sử.
//
// MỞ RỘNG: phần cài riêng của một kiểu vẽ bằng bộ vẽ đăng ký theo id kiểu:
//   FX.troChoi.dangKyKieu("cong-tru-gio", { ve(el, rieng, { luu, thu, thoat, chonQua }) {…} })
// `luu(riengMoi)` gửi PUT; `thu(qua)` bắn thử; `chonQua(daChon)` mở hộp chọn quà (GumballZ Live).
// Form KHÔNG vẽ lại theo socket (không cướp chữ đang gõ) — chỉ khối điều khiển bên phải đổi theo.
(() => {
  const { $, api, thoat, thongBao, khongDau } = FX;
  const goc = $("tro-choi");
  if (!goc) return;

  const boVeKieu = new Map();
  let daDung = false;
  let sk = null;
  let ds = []; // trạng thái đầy đủ mọi trò
  let dsKieu = [];
  let dsMau = [];
  let studioChay = false;
  let chon = null; // id trò đang mở
  let moc = 0;
  let dsBo = [];
  let dsCanh = { noi: false, ds: [] };
  let henLuu = null;
  let henDongHo = null;
  const KHOA_NHO = "fx-tro-choi-chon";

  const tro = () => ds.find((x) => x.id === chon) || null;
  const dangMo = () => !goc.hidden;

  // ---------------- khung ----------------
  function dung() {
    daDung = true;
    goc.innerHTML = `<div class="tg-khung">
      <header class="tg-thanh">
        <div class="tg-thanh-chu"><p class="trang-mo">Trò chơi Tự Động</p><h1 class="trang-ten">⏱️ Trò chơi đếm giờ</h1></div>
        <span class="gian"></span>
        <span id="tg-studio" class="tg-den" title="Ba ô bộ FX chạy hiệu ứng thiết kế trong GumballZ Studio — cần mở GumballZ Studio trên máy này">GumballZ Studio</span>
        <span id="tg-obs" class="tg-den">OBS</span>
      </header>
      <div class="tg-than">
        <aside class="tg-trai">
          <button id="tg-tao" type="button" class="rong">+ Tạo trò chơi</button>
          <div id="tg-ds" class="tg-ds"></div>
        </aside>
        <main id="tg-giua" class="tg-giua"></main>
        <aside id="tg-phai" class="tg-phai"></aside>
      </div>
    </div>`;
    $("tg-tao").onclick = moTao;
    $("tg-ds").onclick = (e) => {
      const b = e.target.closest("[data-tro]");
      if (b) chonTro(b.dataset.tro);
    };
  }

  // ---------------- dữ liệu ----------------
  async function napHet() {
    const [d, bo, o] = await Promise.all([api("/api/tro-choi"), api("/api/tro-choi/studio-bo").catch(() => ({ chay: false, ds: [] })), api("/api/obs").catch(() => null)]);
    ds = d.ds;
    dsKieu = d.kieu;
    dsMau = d.mau || [];
    studioChay = Boolean(bo.chay);
    dsBo = (bo.ds || []).filter((b) => b && b.id);
    datCanh(o);
    let nho = null;
    try {
      nho = localStorage.getItem(KHOA_NHO);
    } catch {}
    if (!chon || !tro()) chon = ds.find((x) => x.id === nho)?.id || ds[0]?.id || null;
    veDs();
    veDen();
    veTro();
  }

  function datCanh(o) {
    dsCanh = { noi: Boolean(o?.noi), bat: Boolean(o?.bat), loi: o?.loi || null, ds: Array.isArray(o?.danhSach) ? o.danhSach : [] };
  }

  // Nhờ GumballZ Studio dựng cảnh "GumballZ Trò · Nhốt tù" trong OBS rồi gắn vào trò (23-11-2026). im = không báo lỗi to
  // (gọi tự động ngay sau khi tạo từ mẫu — Studio / OBS chưa mở thì trò vẫn dùng 3 bộ FX như cũ).
  async function taoCanhStudio(idTro, im = false) {
    try {
      const t = await api(`/api/tro-choi/${encodeURIComponent(idTro)}/canh-studio`, { mau: "nhot-tu" });
      const i = ds.findIndex((x) => x.id === t.id);
      if (i >= 0) ds[i] = { ...t, cfg: { ...t.cfg } };
      datCanh(await api("/api/obs/doc-canh", {}).catch(() => null));
      veDs();
      veTro();
      thongBao(`Đã ${t.canhStudio?.daCo ? "cập nhật" : "tạo"} cảnh “${thoat(t.canhStudio?.canh || "")}” trong OBS — có quà là chuyển sang cảnh này.`, "ok");
      return true;
    } catch (err) {
      thongBao((im ? "Chưa tạo được cảnh Nhốt tù: " : "") + thoat(err.message) + (im ? " Trò vẫn chạy bằng 3 bộ FX; bấm “Tạo cảnh Nhốt tù” sau." : ""), "loi");
      return false;
    }
  }

  function noiSocket() {
    if (sk) return;
    sk = io();
    sk.on("tro-choi", (t) => {
      const i = ds.findIndex((x) => x.id === t.id);
      if (i < 0) ds.push(t);
      else ds[i] = { ...t, cfg: t.id === chon ? ds[i].cfg : t.cfg }; // cấu hình đang sửa thì giữ bản giao diện
      if (t.id === chon) {
        ds[ds.findIndex((x) => x.id === t.id)].trangThaiLuc = performance.now();
        veDieuKhien();
      }
      veDs();
    });
    sk.on("tro-choi-ds", () => {});
    // Quà vừa nhận (26-11-2026): kết quả từng món quà thật — vì sao quà không làm gì.
    sk.on("tro-choi-qua", ({ id, quaGanDay }) => {
      const t = ds.find((x) => x.id === id);
      if (!t) return;
      t.quaGanDay = quaGanDay;
      if (id === chon) veQuaGanDay();
    });
    sk.on("tro-choi-loi-phim", ({ phim, loi }) => thongBao(`Phím tắt <b>${thoat(phim)}</b> chưa bấm được: ${thoat(loi)}`, "loi", 10));
    sk.on("tro-choi-xoa", ({ id }) => {
      ds = ds.filter((x) => x.id !== id);
      if (chon === id) chon = ds[0]?.id || null;
      veDs();
      veTro();
    });
    sk.on("obs-state", (o) => {
      datCanh({ ...o, bat: o?.bat ?? dsCanh.bat });
      veDen();
    });
  }

  function veDen() {
    const h = $("tg-studio");
    if (h) {
      h.className = "tg-den" + (studioChay ? " bat" : "");
      h.textContent = studioChay ? "GumballZ Studio đang mở" : "GumballZ Studio chưa mở";
    }
    const o = $("tg-obs");
    if (o) {
      o.className = "tg-den" + (dsCanh.noi ? " bat" : "");
      o.textContent = dsCanh.noi ? "OBS đã nối" : dsCanh.bat ? "OBS chưa nối được" : "Chưa bật kết nối OBS";
      o.title = dsCanh.noi ? "Trò chơi đổi được cảnh OBS" : "Bật / sửa ở mục Kết nối OBS trang Phát Video Tự Động — đồng hồ vẫn chạy, chỉ không đổi cảnh";
    }
  }

  // ---------------- danh sách ----------------
  const dinhDang = (ms) => {
    const t = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s2 = t % 60;
    const hai = (n) => String(n).padStart(2, "0");
    return h ? `${h}:${hai(m)}:${hai(s2)}` : `${hai(m)}:${hai(s2)}`;
  };
  function veDs() {
    const o = $("tg-ds");
    if (!o) return;
    if (!ds.length) {
      o.innerHTML = '<p class="mo nho tg-trong-ds">Chưa có trò chơi nào.</p>';
      return;
    }
    o.innerHTML = ds
      .map((t) => {
        const tt = t.chay ? (t.tamDung ? "dung" : "chay") : t.cfg.bat ? "" : "tat";
        const nhan = t.chay ? (t.tamDung ? "Tạm dừng" : "Đang chạy") : t.cfg.bat ? "Chờ quà" : "Đang tắt";
        return `<button type="button" class="tg-o ${t.id === chon ? "dang" : ""}" data-tro="${thoat(t.id)}">
          <span class="tg-o-bt">${thoat(t.kieu?.bieuTuong || "🎮")}</span>
          <span class="tg-o-chu"><b>${thoat(t.cfg.ten)}</b><small class="tg-tt ${tt}">${nhan}</small></span>
        </button>`;
      })
      .join("");
  }

  function chonTro(id) {
    if (id === chon) return;
    luuNgay();
    chon = id;
    try {
      localStorage.setItem(KHOA_NHO, id);
    } catch {}
    veDs();
    veTro();
  }

  // ---------------- tạo trò ----------------
  function moTao() {
    const the = FX.hop.mo(
      `<div class="tg-tao-hop"><h3>Tạo trò chơi</h3>
        ${dsMau.length ? `<p class="mo">Mẫu có sẵn — tạo xong là chơi được, sửa quà / cảnh sau:</p>
        <div class="tg-kieu-luoi tg-mau-luoi">${dsMau
          .map((m) => `<button type="button" class="tg-kieu tg-mau" data-mau="${thoat(m.id)}"><span class="tg-kieu-bt">${thoat(m.bieuTuong)}</span><b>Mẫu ${thoat(m.ten)}</b><small>${thoat(m.moTa)}</small></button>`)
          .join("")}</div>
        <p class="mo nho">Cảnh Nhốt tù cần <b>GumballZ Studio 0.1.2</b> trở lên và OBS đang mở trên máy này (mục GumballZ Studio ở thanh bên để tải).</p>` : ""}
        <p class="mo">Hoặc tự tạo theo kiểu. Mỗi trò có đồng hồ, URL OBS và luật quà riêng — tạo bao nhiêu trò cũng được.</p>
        <div class="tg-kieu-luoi">${dsKieu
          .map((k) => `<button type="button" class="tg-kieu" data-kieu="${thoat(k.id)}"><span class="tg-kieu-bt">${thoat(k.bieuTuong)}</span><b>${thoat(k.ten)}</b><small>${thoat(k.moTa)}</small></button>`)
          .join("")}</div>
        <label>Tên trò chơi <input id="tg-ten-moi" maxlength="60" placeholder="vd: Nhốt idol, Đóng băng, Phạt hát…"></label></div>`,
      { rong: true }
    );
    the.onclick = async (e) => {
      const b = e.target.closest("[data-kieu], [data-mau]");
      if (!b) return;
      try {
        const ten = the.querySelector("#tg-ten-moi").value;
        const t = await api("/api/tro-choi", b.dataset.mau ? { mau: b.dataset.mau, ten } : { kieu: b.dataset.kieu, ten });
        FX.hop.dong();
        if (!ds.some((x) => x.id === t.id)) ds.push(t);
        chon = t.id;
        veDs();
        veTro();
        if (b.dataset.mau === "nhot-tu") {
          if (!(await taoCanhStudio(t.id, true))) return;
        } else thongBao(b.dataset.mau ? "Đã tạo từ mẫu — bấm Thử ở một món quà để xem." : "Đã tạo trò chơi — đặt quà và hiệu ứng bên dưới.", "ok");
      } catch (err) {
        thongBao(thoat(err.message), "loi");
      }
    };
  }

  // ---------------- lưu ----------------
  function luuSau() {
    clearTimeout(henLuu);
    henLuu = setTimeout(luuNgay, 450);
  }
  async function luuNgay() {
    if (!henLuu) return;
    clearTimeout(henLuu);
    henLuu = null;
    const t = tro();
    if (!t) return;
    try {
      const moi = await api(`/api/tro-choi/${t.id}`, t.cfg, "PUT");
      const i = ds.findIndex((x) => x.id === moi.id);
      if (i >= 0) ds[i] = { ...moi, cfg: { ...moi.cfg } };
      veDs();
      veDieuKhien();
    } catch (err) {
      thongBao("Không lưu được: " + thoat(err.message), "loi");
    }
  }
  const doiCfg = (fn, ngay = false) => {
    const t = tro();
    if (!t) return;
    fn(t.cfg);
    if (ngay) {
      henLuu = 1;
      luuNgay();
    } else luuSau();
  };

  // ---------------- cột giữa: cài ----------------
  // Ô thu phím (24-11-2026): bấm vào ô rồi nhấn tổ hợp; ghi lại khi nhả hết phím. Nhận cả hai phím thường
  // cùng lúc (vd A+F). Tên phím khớp server/phim-tat.js: Ctrl/Shift/Alt/Win + A–Z, 0–9, F1–F24, NUM0–9…
  const TEN_MA = { Space: "SPACE", Enter: "ENTER", Tab: "TAB", Escape: "ESC", Backspace: "BACKSPACE", Insert: "INSERT", Delete: "DELETE", Home: "HOME", End: "END", PageUp: "PAGEUP", PageDown: "PAGEDOWN", ArrowLeft: "LEFT", ArrowUp: "UP", ArrowRight: "RIGHT", ArrowDown: "DOWN", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/", Backslash: "\\", Backquote: "`" };
  function tenPhim(e) {
    const c = e.code || "";
    if (/^Key[A-Z]$/.test(c)) return c.slice(3);
    if (/^Digit\d$/.test(c)) return c.slice(5);
    if (/^Numpad\d$/.test(c)) return "NUM" + c.slice(6);
    if (/^F\d{1,2}$/.test(c)) return c;
    return TEN_MA[c] || null;
  }
  function ganOPhim(idO, khiDoi) {
    const o = $(idO);
    if (!o) return;
    let giu = new Set();
    let thu = [];
    let boTro = new Set();
    const ve = () => [...["Ctrl", "Shift", "Alt", "Win"].filter((x) => boTro.has(x)), ...thu].join("+");
    o.addEventListener("focus", () => {
      o.dataset.cu = o.value;
      o.value = "";
      o.placeholder = "Nhấn tổ hợp phím…";
      giu = new Set();
      thu = [];
      boTro = new Set();
    });
    o.addEventListener("blur", () => {
      o.placeholder = "Bấm vào đây rồi nhấn phím…";
      if (!o.value) o.value = o.dataset.cu || "";
    });
    o.addEventListener("keydown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      const bt = { Control: "Ctrl", Shift: "Shift", Alt: "Alt", Meta: "Win" }[e.key];
      if (e.ctrlKey) boTro.add("Ctrl");
      if (e.shiftKey) boTro.add("Shift");
      if (e.altKey) boTro.add("Alt");
      if (e.metaKey) boTro.add("Win");
      if (bt) boTro.add(bt);
      else {
        const t = tenPhim(e);
        if (!t) return;
        if (!thu.includes(t) && thu.length < 3) thu.push(t);
      }
      giu.add(e.code);
      o.value = ve();
    });
    o.addEventListener("keyup", (e) => {
      e.preventDefault();
      giu.delete(e.code);
      if (giu.size) return;
      if (!thu.length) {
        o.value = "";
        boTro = new Set();
        return; // chỉ có Ctrl/Shift… → chưa đủ
      }
      const v = ve();
      o.value = v;
      o.dataset.cu = v;
      khiDoi(v);
      o.blur();
      thongBao(`Đã lưu phím tắt <b>${thoat(v)}</b>.`, "ok", 3);
    });
  }
  goc.addEventListener("click", async (e) => {
    const nutThu = e.target.closest("[data-thu-phim]");
    const nutXoa = e.target.closest("[data-xoa-phim]");
    if (nutXoa) {
      const o = $(nutXoa.dataset.xoaPhim);
      o.value = o.dataset.cu = "";
      doiCfg((x) => (x.phimTat = { ...(x.phimTat || {}), [o.id === "tg-phim-mo" ? "moMan" : "het"]: "" }), true);
      return;
    }
    if (!nutThu) return;
    const phim = $(nutThu.dataset.thuPhim)?.value;
    if (!phim) return thongBao("Chưa có phím — bấm vào ô rồi nhấn tổ hợp phím.", "loi");
    nutThu.disabled = true;
    try {
      await api("/api/tro-choi/thu-phim", { phim });
      thongBao(`Đã bấm <b>${thoat(phim)}</b> — xem TikTok LIVE Studio có phản ứng không.`, "ok", 4);
    } catch (err) {
      thongBao(thoat(err.message), "loi", 8);
    } finally {
      nutThu.disabled = false;
    }
  });

  function chonNhom(el, giaTri, khiDoi) {
    for (const b of el.querySelectorAll("button[data-v]")) b.setAttribute("aria-checked", String(b.dataset.v === giaTri));
    el.onclick = (e) => {
      const b = e.target.closest("button[data-v]");
      if (!b) return;
      for (const x of el.querySelectorAll("button[data-v]")) x.setAttribute("aria-checked", String(x === b));
      khiDoi(b.dataset.v);
    };
  }
  const tuyChonBo = (dang) =>
    `<option value="">— Không —</option>` +
    dsBo.map((b) => `<option value="${thoat(b.id)}"${b.id === dang ? " selected" : ""}>${thoat(b.ten)}</option>`).join("") +
    (dang && !dsBo.some((b) => b.id === dang)
      ? `<option value="${thoat(dang)}" selected>${thoat(dang)} (${!studioChay ? "mở GumballZ Studio để chạy" : /^nhot-tu-/.test(dang) ? "Studio chưa có — cập nhật GumballZ Studio 0.1.1" : "không còn trong Studio"})</option>`
      : "");
  function tuyChonCanh(dang) {
    const dsC = dsCanh.ds || [];
    return (
      `<option value="">— Không đổi cảnh —</option>` +
      dsC.map((c) => `<option value="${thoat(c)}"${c === dang ? " selected" : ""}>${thoat(c)}</option>`).join("") +
      (dang && !dsC.includes(dang) ? `<option value="${thoat(dang)}" selected>${thoat(dang)} (chưa thấy trong OBS)</option>` : "")
    );
  }

  // Kéo thả đồng hồ trên khung xem trước (23-11-2026). Trang OBS (iframe) báo khung của thẻ đồng hồ bằng
  // postMessage "tro-choi-khung"; trong lúc kéo gửi "tro-choi-tam" để iframe vẽ theo, thả tay mới lưu.
  let khungDongHo = null;
  addEventListener("message", (e) => {
    if (e.data?.gumballz !== "tro-choi-khung" || e.source !== $("tg-xem")?.contentWindow) return;
    khungDongHo = e.data;
    if (!keo.dang) datTayNam();
  });
  const keo = { dang: false };
  function datTayNam() {
    const tn = $("tg-keo");
    if (!tn || !khungDongHo) return;
    Object.assign(tn.style, { left: khungDongHo.x * 100 + "%", top: khungDongHo.y * 100 + "%", width: khungDongHo.w * 100 + "%", height: khungDongHo.h * 100 + "%" });
    tn.hidden = false;
  }
  function ganKeoTha() {
    const tn = $("tg-keo"), khung = $("tg-xem-khung");
    if (!tn || !khung) return;
    datTayNam();
    tn.onpointerdown = (e) => {
      const t = tro();
      if (!t || !khungDongHo) return;
      e.preventDefault();
      tn.setPointerCapture(e.pointerId);
      const r = khung.getBoundingClientRect();
      const coCu = t.cfg.giaoDien.co || 100;
      // Bấm vào chấm hồng HOẶC vùng 22px quanh góc dưới phải = đổi cỡ.
      const rt = tn.getBoundingClientRect();
      const doiCo = e.target.classList.contains("tg-keo-co") || (rt.right - e.clientX < 22 && rt.bottom - e.clientY < 22);
      // Tâm hiện tại của thẻ (iframe báo theo thẻ; khối gồm cả hàng luật bên dưới — dùng tâm thẻ là đủ gần).
      const tam0 = { x: khungDongHo.x + khungDongHo.w / 2, y: khungDongHo.y + khungDongHo.h / 2 };
      const goc = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
      const lech = { x: t.cfg.giaoDien.x != null ? t.cfg.giaoDien.x - tam0.x : 0, y: t.cfg.giaoDien.y != null ? t.cfg.giaoDien.y - tam0.y : 0.06 };
      keo.dang = true;
      let moi = null;
      const gui = (gd) => $("tg-xem")?.contentWindow?.postMessage({ gumballz: "tro-choi-tam", gd }, "*");
      tn.onpointermove = (ev) => {
        const p = { x: (ev.clientX - r.left) / r.width, y: (ev.clientY - r.top) / r.height };
        if (doiCo) {
          // Theo khoảng cách tới tâm, làm dịu (mũ 0,6) cho khỏi nhảy vọt khi kéo ít.
          const kc = (a) => Math.hypot(a.x - tam0.x, (a.y - tam0.y) * 0.5625);
          const k = Math.pow(Math.max(0.2, kc(p) / Math.max(0.02, kc(goc))), 0.6);
          moi = { co: Math.round(Math.min(200, Math.max(50, coCu * k)) / 5) * 5 };
        } else {
          const cl = (v) => Math.min(0.97, Math.max(0.03, v));
          moi = { x: cl(tam0.x + lech.x + p.x - goc.x), y: cl(tam0.y + lech.y + p.y - goc.y) };
        }
        gui(moi);
      };
      tn.onpointerup = () => {
        tn.onpointermove = tn.onpointerup = null;
        keo.dang = false;
        if (!moi) return;
        doiCfg((x) => Object.assign(x.giaoDien, moi), true);
        gui(null);
        const co = $("tg-co");
        if (co && moi.co) {
          co.value = moi.co;
          $("tg-co-so").textContent = moi.co + "%";
        }
      };
    };
  }

  function veTro() {
    const giua = $("tg-giua");
    const phai = $("tg-phai");
    if (!giua) return;
    const t = tro();
    if (!t) {
      giua.innerHTML = `<div class="tg-chao"><div class="tg-chao-bt">🎮</div><h2>Trò chơi đếm giờ trên live</h2>
        <p class="mo">Người xem tặng quà là mở màn: đồng hồ đếm ngược hiện trên OBS, idol bị nhốt lồng / đóng băng / chạy bộ FX suốt màn. Quà khác cộng thêm hay trừ bớt giờ. Hết giờ là hết hiệu ứng.</p>
        <button type="button" id="tg-tao-2">+ Tạo trò chơi đầu tiên</button></div>`;
      $("tg-tao-2").onclick = moTao;
      phai.innerHTML = "";
      return;
    }
    const c = t.cfg;
    const url = new URL(`/gumballz/trochoi.live?id=${encodeURIComponent(t.id)}`, location.origin).href;
    giua.innerHTML = `<div class="tg-trang">
      <div class="tg-dau">
        <span class="tg-dau-bt">${thoat(t.kieu.bieuTuong)}</span>
        <div class="tg-dau-chu"><input id="tg-ten" class="tg-ten" maxlength="60" value="${thoat(c.ten)}" aria-label="Tên trò chơi"><small class="mo">Kiểu: ${thoat(t.kieu.ten)}</small></div>
        <label class="ngang tg-bat"><input type="checkbox" id="tg-bat" ${c.bat ? "checked" : ""}> Bật trò</label>
        <button type="button" class="phu nho" id="tg-xoa">Xoá</button>
      </div>

      <section class="tg-the"><h3><span class="tg-so">01</span> Đưa lên OBS</h3>
        <p class="mo nho">Một nguồn Browser riêng cho trò này, phủ kín màn hình. Bấm <b>Chèn vào OBS</b> là app tự tạo nguồn.</p>
        <div class="tg-hang"><input readonly value="${thoat(url)}" id="tg-url"><button type="button" class="phu" id="tg-chep">Sao chép</button></div>
      </section>

      <section class="tg-the"><h3><span class="tg-so">02</span> Hiệu ứng</h3>
        <div class="tg-hai">
          <label>Tên trò trên live <input id="tg-tieu-de" maxlength="40" value="${thoat(c.tieuDe)}" placeholder="Nhốt idol"></label>
          <label>Tối đa (phút) <input id="tg-tran" inputmode="decimal" value="${c.tranGiay ? Math.round((c.tranGiay / 60) * 10) / 10 : 0}" title="Tổng giờ còn lại không vượt quá. 0 = không giới hạn."></label>
        </div>
        <label>Cảnh OBS giữ suốt lúc đếm
          <span class="tg-hang"><select id="tg-canh">${tuyChonCanh(c.hieuUng.canh)}</select><button type="button" class="phu nho" id="tg-doc-canh" title="Đọc lại cảnh OBS và bộ FX của GumballZ Studio">↻ Đọc lại</button></span></label>
        ${studioChay || dsBo.length ? "" : '<p class="mo nho tg-chu-studio">Ba ô bộ FX lấy hiệu ứng từ <b>GumballZ Studio</b> — mở GumballZ Studio trên máy này rồi bấm ↻ Đọc lại. Không có Studio thì chỉ dùng cảnh OBS.</p>'}
        <div class="tg-ba">
          <label>Bộ FX lúc mở màn <select id="tg-fx-mo">${tuyChonBo(c.hieuUng.fxMoMan)}</select></label>
          <label>Bộ FX chạy lặp trong lúc đếm <select id="tg-fx-lap">${tuyChonBo(c.hieuUng.fxLap)}</select></label>
          <label>Bộ FX lúc hết giờ <select id="tg-fx-het">${tuyChonBo(c.hieuUng.fxHet)}</select></label>
        </div>
        <div class="tg-canh-studio">
          <button type="button" class="phu" id="tg-canh-studio">🔒 Tạo cảnh Nhốt tù bằng GumballZ Studio</button>
          <span class="mo nho">GumballZ Studio dựng cảnh OBS <b>GumballZ Trò · Nhốt tù</b> (camera + song sắt, tự chạy Vào tù → Ngồi tù) và gắn vào trò này; hết giờ chạy Ra tù.</span>
        </div>
        <p class="tg-meo">Cảnh OBS: dựng sẵn cảnh có camera + khung lồng sắt / filter băng… — hết giờ app tự trả về cảnh đang phát trước đó. Bộ FX: hiệu ứng thiết kế trong Studio (dép bay, nổ…), "chạy lặp" là cứ xong lượt lại chạy tiếp cho tới hết giờ.</p>
      </section>

      <section class="tg-the" id="tg-the-phim"><h3><span class="tg-so">⌨</span> Phím tắt</h3>
        <p class="mo nho">App bấm hộ một tổ hợp phím — vd trò <b>Nín</b>: bắt đầu đếm thì bấm phím tắt <b>tắt mic</b> của TikTok LIVE Studio, hết giờ bấm lại để <b>bật mic</b>. Đặt phím tắt trong TikTok LIVE Studio trước (Cài đặt → Phím tắt), rồi bấm vào ô dưới đây và nhấn đúng tổ hợp đó.</p>
        <div class="tg-hai">
          <label>Khi bắt đầu đếm bấm<span class="tg-hang"><input id="tg-phim-mo" class="tg-o-phim" readonly placeholder="Bấm vào đây rồi nhấn phím…" value="${thoat(c.phimTat?.moMan || "")}"><button type="button" class="phu nho" data-thu-phim="tg-phim-mo">Thử</button><button type="button" class="phu nho" data-xoa-phim="tg-phim-mo" title="Bỏ phím">✕</button></span></label>
          <label>Khi hết giờ bấm<span class="tg-hang"><input id="tg-phim-het" class="tg-o-phim" readonly placeholder="Bấm vào đây rồi nhấn phím…" value="${thoat(c.phimTat?.het || "")}"><button type="button" class="phu nho" data-thu-phim="tg-phim-het">Thử</button><button type="button" class="phu nho" data-xoa-phim="tg-phim-het" title="Bỏ phím">✕</button></span></label>
        </div>
        <p class="tg-meo">Tắt / bật mic của TikTok LIVE Studio thường là <b>cùng một phím</b> — ghi cùng tổ hợp ở cả hai ô. Bấm <b>Thử</b> rồi nhìn biểu tượng mic trong TikTok LIVE Studio. ${/Mac/i.test(navigator.platform) ? "<b>Mac:</b> lần đầu cần cho GumballZ Live quyền <b>Trợ năng</b> (System Settings → Privacy &amp; Security → Accessibility); hai phím thường (vd A+F) sẽ được bấm nối nhau." : ""}</p>
      </section>

      <section class="tg-the" id="tg-rieng"></section>

      <section class="tg-the"><h3><span class="tg-so">04</span> Trên sóng</h3>
        <div class="tg-hang tg-hang-chon">
          <span class="mo nho">Vị trí</span><span class="tg-chon" id="tg-vi-tri"><button type="button" data-v="tren">Trên</button><button type="button" data-v="giua">Giữa</button><button type="button" data-v="duoi">Dưới</button></span>
          <span class="mo nho">Màu</span><span class="tg-chon" id="tg-mau"><button type="button" data-v="lua">🔥 Lửa</button><button type="button" data-v="bang">🧊 Băng</button><button type="button" data-v="vang">⭐ Vàng</button><button type="button" data-v="hong">🌸 Hồng dễ thương</button></span>
        </div>
        <label>Cỡ <output id="tg-co-so">${c.giaoDien.co}%</output><input type="range" id="tg-co" min="50" max="200" step="5" value="${c.giaoDien.co}"></label>
        <p class="mo nho">Muốn đặt đồng hồ chỗ khác: <b>kéo đồng hồ</b> trên khung xem trước bên phải, kéo <b>góc dưới phải</b> để đổi cỡ.${c.giaoDien.x != null ? ' <button type="button" class="phu nho" id="tg-ve-cho-cu">↺ Về vị trí Trên / Giữa / Dưới</button>' : ""}</p>
        <label class="ngang"><input type="checkbox" id="tg-hien-ten" ${c.giaoDien.hienTen ? "checked" : ""}> Hiện tên + ảnh người tặng trên thẻ "+30s"</label>
      </section>
    </div>`;

    $("tg-ten").oninput = (e) => doiCfg((x) => (x.ten = e.target.value));
    $("tg-bat").onchange = (e) => doiCfg((x) => (x.bat = e.target.checked), true);
    $("tg-tieu-de").oninput = (e) => doiCfg((x) => (x.tieuDe = e.target.value));
    $("tg-tran").oninput = (e) => {
      const n = Number(String(e.target.value).replace(",", "."));
      if (Number.isFinite(n) && n >= 0) doiCfg((x) => (x.tranGiay = Math.round(n * 60)));
    };
    $("tg-canh").onchange = (e) => doiCfg((x) => (x.hieuUng.canh = e.target.value), true);
    $("tg-canh-studio").onclick = async (e) => {
      e.currentTarget.disabled = true;
      await taoCanhStudio(t.id);
      const nut = document.getElementById("tg-canh-studio");
      if (nut) nut.disabled = false;
    };
    $("tg-fx-mo").onchange = (e) => doiCfg((x) => (x.hieuUng.fxMoMan = e.target.value), true);
    $("tg-fx-lap").onchange = (e) => doiCfg((x) => (x.hieuUng.fxLap = e.target.value), true);
    $("tg-fx-het").onchange = (e) => doiCfg((x) => (x.hieuUng.fxHet = e.target.value), true);
    ganOPhim("tg-phim-mo", (v) => doiCfg((x) => (x.phimTat = { ...(x.phimTat || {}), moMan: v }), true));
    ganOPhim("tg-phim-het", (v) => doiCfg((x) => (x.phimTat = { ...(x.phimTat || {}), het: v }), true));
    chonNhom($("tg-vi-tri"), c.giaoDien.viTri, (v) => doiCfg((x) => (x.giaoDien.viTri = v), true));
    chonNhom($("tg-mau"), c.giaoDien.mau, (v) => doiCfg((x) => (x.giaoDien.mau = v), true));
    $("tg-co").oninput = (e) => {
      $("tg-co-so").textContent = e.target.value + "%";
      doiCfg((x) => (x.giaoDien.co = Number(e.target.value)));
    };
    $("tg-hien-ten").onchange = (e) => doiCfg((x) => (x.giaoDien.hienTen = e.target.checked), true);
    $("tg-ve-cho-cu")?.addEventListener("click", () => {
      doiCfg((x) => {
        x.giaoDien.x = null;
        x.giaoDien.y = null;
      }, true);
      veTro();
    });
    // Chọn Trên / Giữa / Dưới = bỏ vị trí kéo thả.
    $("tg-vi-tri").addEventListener("click", (e) => {
      if (!e.target.closest("button[data-v]") || tro()?.cfg.giaoDien.x == null) return;
      doiCfg((x) => {
        x.giaoDien.x = null;
        x.giaoDien.y = null;
      }, true);
    });
    $("tg-chep").onclick = async () => {
      try {
        await navigator.clipboard.writeText(url);
        thongBao("Đã chép URL.", "ok");
      } catch {
        $("tg-url").select();
      }
    };
    $("tg-doc-canh").onclick = async () => {
      try {
        datCanh(await api("/api/obs/doc-canh", {}));
        const bo = await api("/api/tro-choi/studio-bo").catch(() => ({ chay: false, ds: [] }));
        studioChay = Boolean(bo.chay);
        dsBo = (bo.ds || []).filter((b) => b && b.id);
        const cfg = tro()?.cfg;
        $("tg-canh").innerHTML = tuyChonCanh(cfg?.hieuUng.canh || "");
        if (cfg) {
          $("tg-fx-mo").innerHTML = tuyChonBo(cfg.hieuUng.fxMoMan);
          $("tg-fx-lap").innerHTML = tuyChonBo(cfg.hieuUng.fxLap);
          $("tg-fx-het").innerHTML = tuyChonBo(cfg.hieuUng.fxHet);
        }
        veDen();
        thongBao((dsCanh.noi ? `Đã đọc ${dsCanh.ds.length} cảnh từ OBS` : "Chưa kết nối OBS") + (studioChay ? ` · ${dsBo.length} bộ FX từ GumballZ Studio.` : " · GumballZ Studio chưa mở."), dsCanh.noi ? "ok" : "loi");
      } catch (err) {
        thongBao(thoat(err.message), "loi");
      }
    };
    $("tg-xoa").onclick = (e) =>
      FX.haiLan(e.currentTarget, "Bấm lần nữa để xoá", async () => {
        try {
          await api(`/api/tro-choi/${t.id}`, undefined, "DELETE");
        } catch (err) {
          thongBao(thoat(err.message), "loi");
        }
      });

    veRieng();
    veKhungPhai();
  }

  // Phần riêng của kiểu (mục 03).
  function veRieng() {
    const t = tro();
    const el = $("tg-rieng");
    if (!t || !el) return;
    const bv = boVeKieu.get(t.kieu.id);
    if (!bv) {
      el.innerHTML = `<h3><span class="tg-so">03</span> Luật</h3><p class="mo">Kiểu này chưa có phần cài trong bản app này.</p>`;
      return;
    }
    bv.ve(el, t.cfg.rieng, {
      luu: (rieng, ngay) => doiCfg((x) => (x.rieng = rieng), ngay),
      thu: async (qua) => {
        await luuNgay(); // món vừa sửa phải tới máy chủ trước khi bắn thử
        try {
          const kq = await api(`/api/tro-choi/${t.id}/thu`, qua);
          // Bắn thử luôn chạy — nhưng nếu quà THẬT sẽ bị bỏ qua thì nói ngay (partner báo 26-11).
          if (Array.isArray(kq?.canhBao) && kq.canhBao.length) thongBao(kq.canhBao.map(thoat).join("<br>"), "loi", 10);
        } catch (err) {
          thongBao(thoat(err.message), "loi");
        }
      },
      chonQua,
      thoat,
    });
  }

  // ---------------- cột phải: điều khiển ----------------
  function veKhungPhai() {
    const t = tro();
    const phai = $("tg-phai");
    if (!t || !phai) return;
    phai.innerHTML = `<div class="tg-the tg-dk">
      <div class="tg-dk-tt" id="tg-dk-tt"><span class="cham"></span><span id="tg-dk-chu"></span></div>
      <div class="tg-dong-ho" id="tg-dong-ho">00:00</div>
      <div class="tg-nut-luoi">
        <button type="button" class="phu" data-giay="30">+30s</button><button type="button" class="phu" data-giay="60">+1 phút</button><button type="button" class="phu" data-giay="300">+5 phút</button>
        <button type="button" class="phu" data-giay="-30">−30s</button><button type="button" class="phu" data-giay="-60">−1 phút</button><button type="button" class="phu" id="tg-dung">⏸ Dừng</button>
      </div>
      <button type="button" class="phu rong tg-ket" id="tg-ket">■ Kết thúc màn</button>
      <div class="tg-xem" id="tg-xem-khung"><iframe id="tg-xem" title="Xem trước lớp phủ trò chơi" src="/gumballz/trochoi.live?id=${encodeURIComponent(t.id)}&xemTruoc=1"></iframe>
        <div class="tg-keo" id="tg-keo" hidden title="Kéo để di chuyển đồng hồ"><i class="tg-keo-co" title="Kéo để đổi cỡ"></i></div></div>
      <div class="mo nho tg-keo-ghi">Kéo đồng hồ để di chuyển · kéo góc để đổi cỡ</div>
      <div class="mo nho tg-ls-dau">Vừa cộng / trừ</div>
      <ol class="tg-ls" id="tg-ls"></ol>
      <div class="mo nho tg-ls-dau" title="Mỗi món quà thật app nhận được và trò đã làm gì với nó — quà không chạy thì xem lý do ở đây">Quà vừa nhận</div>
      <ol class="tg-ls tg-qua-nhan" id="tg-qua-nhan"></ol>
    </div>`;
    ganKeoTha();
    phai.querySelector(".tg-nut-luoi").onclick = async (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const cur = tro();
      try {
        if (b.id === "tg-dung") await api(`/api/tro-choi/${cur.id}/tam-dung`, { tamDung: !cur.tamDung });
        else await api(`/api/tro-choi/${cur.id}/dieu-chinh`, { giay: Number(b.dataset.giay) });
      } catch (err) {
        thongBao(thoat(err.message), "loi");
      }
    };
    $("tg-ket").onclick = () => api(`/api/tro-choi/${tro().id}/ket-thuc`, {}).catch((err) => thongBao(thoat(err.message), "loi"));
    t.trangThaiLuc = performance.now();
    veDieuKhien();
  }

  function conLai(t) {
    if (!t?.chay) return 0;
    if (t.tamDung) return t.conLaiMs;
    return Math.max(0, t.conLaiMs - (performance.now() - (t.trangThaiLuc || moc)));
  }
  function veDongHo() {
    const t = tro();
    const o = $("tg-dong-ho");
    if (!t || !o) return;
    const ms = conLai(t);
    o.textContent = dinhDang(ms);
    o.classList.toggle("gan-het", Boolean(t.chay && ms <= 10_000));
  }
  function veDieuKhien() {
    const t = tro();
    if (!t || !$("tg-dk-tt")) return;
    $("tg-dk-tt").className = "tg-dk-tt" + (t.chay ? (t.tamDung ? " dung" : " chay") : "");
    $("tg-dk-chu").textContent = t.chay ? (t.tamDung ? "Tạm dừng" : "Đang chạy màn") : t.cfg.bat ? "Đang nghỉ — chờ quà mở màn" : "Trò đang tắt";
    const nd = $("tg-dung");
    nd.textContent = t.tamDung ? "▶ Tiếp" : "⏸ Dừng";
    nd.disabled = !t.chay;
    $("tg-ket").disabled = !t.chay;
    $("tg-ls").innerHTML = (t.lichSu || [])
      .map((x) => {
        const g = x.thucGiay ?? x.giay;
        const nhan = x.nguon === "tay" ? "Bấm tay" : `${x.nguoi || "?"}${x.qua ? " · " + x.qua : ""}${x.soMon > 1 ? " ×" + x.soMon : ""}`;
        return `<li><b class="${g >= 0 ? "cong" : "tru"}">${g >= 0 ? "+" : "−"}${Math.abs(g)}s</b><span title="${thoat(nhan)}">${thoat(nhan)}</span></li>`;
      })
      .join("");
    veQuaGanDay();
    veDongHo();
  }
  function veQuaGanDay() {
    const t = tro();
    const o = $("tg-qua-nhan");
    if (!t || !o) return;
    const ds_ = t.quaGanDay || [];
    o.innerHTML = ds_.length
      ? ds_
          .map((x) => {
            const ai = `${x.nguoi ? x.nguoi + " · " : ""}${x.ten}${x.soMon > 1 ? " ×" + x.soMon : ""}`;
            return `<li class="${x.ok ? "ok" : "bo-qua"}"><b>${x.ok ? "✓" : "⚠"}</b><span title="${thoat(ai + " — " + x.ketQua)}">${thoat(ai)} — ${thoat(x.ketQua)}</span></li>`;
          })
          .join("")
      : `<li class="mo">Chưa có quà nào từ lúc mở app.</li>`;
  }

  // ---------------- hộp chọn quà (GumballZ Live) ----------------
  // daChon: [{maQua, ten}] → Promise<[{maQua, ten, anh, kc}] | null>
  async function chonQua(daChon = []) {
    let d;
    try {
      d = await api("/api/gifts");
    } catch (err) {
      thongBao(thoat(err.message || "Không lấy được kho quà."), "loi", 6);
      return null;
    }
    const tatCa = (Array.isArray(d) ? d : [])
      .filter((g) => g && g.name)
      .map((g) => ({ id: String(g.id), ten: g.name, tenKhac: g.ten_khac || [], kc: g.diamond_count ?? null, anh: g.image_url || null }))
      .sort((a, b) => (a.kc ?? 1e9) - (b.kc ?? 1e9) || a.ten.localeCompare(b.ten, "vi"));
    const khoa = (q) => (q.maQua || q.id ? "#" + (q.maQua || q.id) : "@" + khongDau(q.ten));
    const dang = new Map(daChon.map((q) => [khoa(q), q]));
    return new Promise((xong) => {
      let ketQua = null;
      const the = FX.hop.mo(
        `<div class="tg-qua-hop"><h3>Chọn quà</h3>
          <input id="tg-qua-tim" type="search" placeholder="Tìm quà… hoặc gõ số xu (vd 99)" autocomplete="off" spellcheck="false">
          <div id="tg-qua-luoi" class="tg-qua-luoi"></div>
          ${tatCa.length ? "" : '<p class="mo">Kho quà đang trống — bấm Kết nối vào một phòng đang LIVE một lần là kho tự đầy.</p>'}
          <div class="tg-hang tg-qua-chan"><span class="mo nho" id="tg-qua-dem"></span><span class="gian"></span><button type="button" id="tg-qua-xong">Xong</button></div></div>`,
        { rong: true, khiDong: () => xong(ketQua) }
      );
      const luoi = the.querySelector("#tg-qua-luoi");
      const tim = the.querySelector("#tg-qua-tim");
      const ve = () => {
        const k = khongDau(tim.value.trim());
        const so = /^\d+$/.test(k) ? Number(k) : null;
        const loc = tatCa.filter((g) => (so != null ? g.kc === so : !k || [g.ten, ...(g.tenKhac || [])].some((t) => khongDau(t).includes(k)))).slice(0, 240);
        luoi.innerHTML = loc
          .map((g) => `<button type="button" class="tg-qua ${dang.has("#" + g.id) ? "chon" : ""}" data-id="${thoat(g.id)}">${g.anh ? `<img src="${thoat(g.anh)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : "🎁"}<span>${thoat(g.ten)}</span>${g.kc != null ? `<small>${g.kc} xu</small>` : ""}</button>`)
          .join("");
        the.querySelector("#tg-qua-dem").textContent = `Đã chọn ${dang.size} món`;
      };
      tim.oninput = ve;
      luoi.onclick = (e) => {
        const b = e.target.closest("[data-id]");
        if (!b) return;
        const g = tatCa.find((x) => x.id === b.dataset.id);
        const k = "#" + g.id;
        const kTen = "@" + khongDau(g.ten);
        if (dang.has(k)) dang.delete(k);
        else if (dang.has(kTen)) dang.delete(kTen);
        else dang.set(k, { maQua: g.id, ten: g.ten, anh: g.anh, kc: g.kc });
        ve();
      };
      the.querySelector("#tg-qua-xong").onclick = () => {
        // Món đã có giữ nguyên số liệu; món mới lấy ảnh / xu từ kho.
        ketQua = [...dang.values()].map((q) => {
          const g = tatCa.find((x) => x.id === q.maQua);
          return { ...q, anh: q.anh || g?.anh || null, kc: q.kc ?? g?.kc ?? null };
        });
        FX.hop.dong();
      };
      ve();
      tim.focus();
    });
  }

  // ---------------- mở / đóng ----------------
  async function mo() {
    if (!daDung) dung();
    goc.hidden = false;
    document.body.classList.add("dang-tro-choi");
    noiSocket();
    clearInterval(henDongHo);
    henDongHo = setInterval(veDongHo, 250);
    try {
      await napHet();
    } catch (err) {
      thongBao("Không tải được trò chơi: " + thoat(err.message), "loi");
    }
  }
  function dong() {
    luuNgay();
    goc.hidden = true;
    document.body.classList.remove("dang-tro-choi");
    clearInterval(henDongHo);
    // Gỡ khung xem trước: không để lớp phủ ẩn chạy hoạt ảnh tốn máy.
    const x = $("tg-xem");
    if (x) x.src = "about:blank";
    return true;
  }

  FX.troChoi = {
    mo,
    dong,
    dangMo,
    dangKyKieu: (id, bv) => boVeKieu.set(id, bv),
  };
  // Trang riêng: mở ngay khi nạp.
  mo().finally(() => window.appReady?.());
})();
