// Lớp phủ màn hình — đặt chỗ cho từng khối trên khung hình, và chế độ kéo thả.
//
// Các khối: bảng xếp hạng thả tim (có sẵn trong HTML) và mỗi danh sách quà một
// khối (dựng ở đây theo cấu hình — người dùng tạo thêm, xoá bớt trong app).
//
// Chỗ đứng của một khối lưu theo MÉP GẦN NHẤT: khối ở nửa phải khung hình thì
// nhớ khoảng cách tới mép phải, khối ở nửa dưới thì nhớ khoảng cách tới mép
// dưới. Nhờ vậy khi khối dài ra (bảng thả tim thêm hàng, danh sách thêm ô) nó
// mọc về phía giữa khung hình chứ không tràn ra ngoài mép. Khoảng cách tính
// theo phần trăm khung hình, còn cỡ khối nhân theo cạnh ngắn / 1080 — nên
// Browser Source 720×1280 hay 1080×1920 đều ra đúng một bố cục.
//
// ?chinh=1 là chế độ kéo thả, dùng trong khung xem trước của trang cài đặt
// (public/likeboard-admin). Ở đó người dùng làm MỌI THỨ ngay trên khung:
//   • kéo khối để dời chỗ;
//   • kéo tay nắm ở bốn góc / bốn cạnh để đổi cỡ (phía đối diện đứng yên);
//   • bấm đúp vào chữ để sửa — chữ trên ô quà, tiêu đề bảng thả tim;
//   • bấm vào một ô quà để chọn nó, bấm vào chỗ trống "+" để đặt quà vào đó.
// Trang này không đăng nhập nên không tự lưu được: nó báo lên trang cha bằng
// postMessage, trang cha gọi API lưu, server phát lại "lop-phu" cho mọi trang —
// kể cả Browser Source trong OBS, nên trên sóng đổi theo ngay lúc thả chuột.
(function () {
  const CHE_DO_CHINH = new URLSearchParams(location.search).has("chinh");
  const CANH_GOC = 1080;
  // Bắt dính vào đường giữa và lề an toàn khi kéo gần tới, tính theo px của
  // khung 1080. Khung xem trước thu nhỏ chừng 1/3, nên 26px ở đây ≈ 9px trên
  // màn hình — vừa tầm để thấy "hít" vào mà không giật khi kéo ngang qua.
  const BAT_DINH = 26;
  const LE_AN_TOAN = 0.02;
  const TIEU_DE_GOC = "BXH Tap Tap";

  // id khối -> phần tử. "likeboard" có sẵn; danh sách quà thêm vào theo cấu hình.
  const khoiEls = {
    likeboard: document.getElementById("khoi-likeboard"),
    hu: document.getElementById("khoi-hu"),
    vongquay: document.getElementById("khoi-vongquay"),
    tramgap: document.getElementById("khoi-tramgap"),
    maybay: document.getElementById("khoi-maybay"),
    vinhdanh: document.getElementById("khoi-vinhdanh"),
    livefest: document.getElementById("khoi-livefest"),
  };
  const tieuDeEl = document.querySelector(".title-text");

  let trangThai = null; // bản mới nhất từ server
  let xemThu = null; // cấu hình trang cha đang chỉnh mà chưa lưu
  // Khối và ô đang chọn trong khung kéo thả. Khai báo ở đây chứ không ở phần
  // kéo thả bên dưới: dongBoKhoi() đọc tới nó cả ở trang OBS.
  let dangChon = null;
  let oDangChon = null;

  if (CHE_DO_CHINH) document.documentElement.classList.add("che-do-chinh");

  const coGoc = () => Math.min(innerWidth, innerHeight) / CANH_GOC;
  const cauHinh = () => xemThu || trangThai?.config || null;

  function tenKhoi(ten) {
    if (ten === "likeboard") return "Bảng xếp hạng thả tim";
    if (ten === "hu") return "Hủ quà";
    if (ten === "vongquay") return "Vòng quay may mắn";
    if (ten === "tramgap") return "Trạm gắp (trộm quà)";
    if (ten === "maybay") return "Đường bay (trả quà)";
    if (ten === "vinhdanh") return "Khung vinh danh";
    if (ten === "livefest") return "Live Fest";
    return cauHinh()?.danhSach?.find((d) => d.id === ten)?.ten || "Danh sách quà";
  }

  function timO(cfg, id) {
    for (const ds of cfg?.danhSach || []) {
      const o = ds.o.find((x) => x && x.id === id);
      if (o) return o;
    }
    return null;
  }

  // Mỗi danh sách quà một khối. Danh sách mới thì dựng khối, danh sách đã xoá
  // thì gỡ khối đi.
  function dongBoKhoi(cfg) {
    const con = new Set((cfg.danhSach || []).map((d) => d.id));
    for (const id of con) {
      if (khoiEls[id]) continue;
      const el = document.createElement("div");
      el.className = "khoi";
      el.dataset.khoi = id;
      const bang = document.createElement("div");
      bang.className = "qua-bang";
      bang.hidden = true;
      el.append(bang);
      document.body.append(el);
      khoiEls[id] = el;
      if (CHE_DO_CHINH) ganKeo(id, el);
    }
    for (const id of Object.keys(khoiEls)) {
      if (id === "likeboard" || id === "hu" || id === "vongquay" || id === "tramgap" || id === "maybay" || id === "vinhdanh" || id === "livefest" || con.has(id)) continue;
      khoiEls[id].remove();
      delete khoiEls[id];
      if (dangChon === id) dangChon = null;
    }
  }

  // ---------- Đặt chỗ ----------

  function datCho(ten, k) {
    const el = khoiEls[ten];
    if (!el || !k) return;
    if (el.classList.contains("dang-keo")) return; // đang cầm trên tay thì để yên
    el.style.left = k.ngang === "trai" ? `${k.x * 100}%` : "auto";
    el.style.right = k.ngang === "phai" ? `${k.x * 100}%` : "auto";
    el.style.top = k.doc === "tren" ? `${k.y * 100}%` : "auto";
    el.style.bottom = k.doc === "duoi" ? `${k.y * 100}%` : "auto";
    el.style.transformOrigin = `${k.ngang === "trai" ? "left" : "right"} ${k.doc === "tren" ? "top" : "bottom"}`;
    el.style.transform = `scale(${coGoc() * k.co})`;
    el.dataset.ngang = k.ngang;
    // Khối đang tắt: biến mất hẳn — cả trên sóng lẫn trong khung kéo thả
    // (28-09-2026, theo yêu cầu chủ: đỡ bấm nhầm vào khối không dùng). Bật lại
    // ở công tắc của mục đó (trong trang, hay dòng con ở thanh bên) là nó hiện
    // đúng chỗ đã đặt.
    el.hidden = !k.hien;
    // Trạm gắp / đường bay thuộc trò chơi của Hủ quà: hủ tắt thì cũng biến.
    if (ten === "tramgap" || ten === "maybay") el.hidden = !k.hien || !cauHinh()?.khoi?.hu?.hien;
    el.classList.toggle("dang-tat", !k.hien);
    // Nhãn ghi cả LOẠI lớp phủ (08-10-2026): khung xem trước giờ chồng nhiều
    // lớp (Lớp phủ, Vào phòng…), mỗi lớp là một Browser Source riêng trong OBS.
    el.dataset.nhan = "Lớp phủ · " + tenKhoi(ten) + (k.hien ? "" : " (đang tắt)");
  }

  function veLai() {
    const cfg = cauHinh();
    if (!cfg) return;
    dongBoKhoi(cfg);
    for (const ten of Object.keys(khoiEls)) datCho(ten, cfg.khoi?.[ten]);
    if (tieuDeEl && !tieuDeEl.classList.contains("dang-sua-chu")) {
      tieuDeEl.textContent = cfg.likeboard?.tieuDe || TIEU_DE_GOC;
    }
    window.BangTim?.datMau(cfg.likeboard?.mau !== false);
    // Sau datCho: hủ còn tự ẩn thêm khi chưa có quyền dùng / chưa LIVE.
    window.HuQua?.ve(cfg, trangThai?.quyen);
    window.LiveFest?.ve(cfg);
    window.BangQua?.ve({ config: cfg, tong: trangThai?.tong || {} }, (id) =>
      khoiEls[id]?.querySelector(".qua-bang")
    );
    if (CHE_DO_CHINH) requestAnimationFrame(sauKhiVe);
  }

  socket.on("lop-phu", (state) => {
    trangThai = state;
    // Server vừa phát bản đã lưu: nó mới hơn mọi thứ đang xem thử.
    xemThu = null;
    veLai();
  });

  addEventListener("resize", veLai);

  if (!CHE_DO_CHINH) return;

  // =========================================================================
  // Chế độ kéo thả
  // =========================================================================

  const guiLen = (tin) => {
    if (parent !== window) parent.postMessage(tin, location.origin);
  };

  addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data || typeof e.data !== "object") return;
    const d = e.data;
    if (d.loai === "gumballz-lop-phu-xem" && d.config) {
      xemThu = d.config;
      veLai();
    } else if (d.loai === "gumballz-lop-phu-chon") {
      chon(d.khoi, false);
    } else if (d.loai === "gumballz-lop-phu-chon-o") {
      const ds = window.BangQua?.dsCua(d.id);
      if (ds) chon(ds, false);
      chonO(d.id, false);
    } else if (d.loai === "gumballz-lop-phu-thu-o") {
      window.BangQua?.thu(d.id);
    } else if (d.loai === "gumballz-lop-phu-hu-thu") {
      window.HuQua?.thu(d.qua);
    }
  });

  function chon(ten, baoLen = true) {
    dangChon = khoiEls[ten] ? ten : null;
    for (const [t, el] of Object.entries(khoiEls)) el.classList.toggle("dang-chon", t === dangChon);
    if (oDangChon && window.BangQua?.dsCua(oDangChon) !== dangChon) chonO(null, false);
    datTayCo();
    if (baoLen && dangChon) guiLen({ loai: "gumballz-lop-phu-chon", khoi: dangChon });
  }

  function chonO(id, baoLen = true) {
    document.querySelectorAll(".qo.o-chon").forEach((el) => el.classList.remove("o-chon"));
    const p = id ? window.BangQua?.phan(id) : null;
    oDangChon = p ? id : null;
    if (p) p.el.classList.add("o-chon");
    if (baoLen && p) guiLen({ loai: "gumballz-lop-phu-chon", khoi: p.ds, o: id });
  }

  function sauKhiVe() {
    for (const el of Object.values(khoiEls)) {
      const r = el.getBoundingClientRect();
      el.classList.toggle("nhan-duoi", r.top < 90);
    }
    if (oDangChon) window.BangQua?.phan(oDangChon)?.el.classList.add("o-chon");
    datTayCo();
  }

  // ---------- Kéo để dời chỗ ----------

  // Đường gióng hiện khi khối hít vào giữa khung hay vào lề.
  const tao = (lop) => Object.assign(document.createElement("div"), { className: lop, hidden: true });
  const gioDoc = tao("duong-giong doc");
  const gioNgang = tao("duong-giong ngang");
  const coHien = tao("co-hien");
  // Tám tay nắm đổi cỡ (20-10-2026): bốn góc + bốn cạnh. [hx, hy] là hướng
  // của tay nắm so với tâm khối (-1 trái/trên, 0 giữa, 1 phải/dưới). Kéo tay
  // nào thì phía ĐỐI DIỆN đứng yên; khối luôn phóng đều (giữ tỉ lệ).
  const HUONG_CO = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
  const tayCos = HUONG_CO.map(([hx, hy]) => {
    const t = tao(`tay-co ${hx && hy ? "goc" : "canh"}`);
    t.dataset.hx = hx;
    t.dataset.hy = hy;
    t.title = "Kéo để đổi kích thước";
    t.style.cursor = !hx ? "ns-resize" : !hy ? "ew-resize" : hx === hy ? "nwse-resize" : "nesw-resize";
    return t;
  });
  document.body.append(gioDoc, gioNgang, ...tayCos, coHien);
  const laTayCo = (el) => tayCos.includes(el);

  // Bắt dính một trục: thử mép đầu, tâm, mép cuối của khối vào các đường của
  // khung hình. Trả vị trí mới của mép đầu và đường vừa hít vào (nếu có).
  function batDinh(dau, dai, tong) {
    const le = tong * LE_AN_TOAN;
    const thu = [
      [dau, 0],
      [dau, le],
      [dau + dai / 2, tong / 2],
      [dau + dai, tong - le],
      [dau + dai, tong],
    ];
    let tot = null;
    for (const [diem, duong] of thu) {
      const lech = duong - diem;
      if (Math.abs(lech) <= BAT_DINH && (!tot || Math.abs(lech) < Math.abs(tot.lech))) tot = { lech, duong };
    }
    return tot ? { dau: dau + tot.lech, duong: tot.duong } : { dau, duong: null };
  }

  // Từ khung chữ nhật đang thấy trên màn hình ra chỗ đứng theo mép gần nhất.
  function viTriTuKhung(r) {
    const W = innerWidth;
    const H = innerHeight;
    const ngang = r.left + r.width / 2 < W / 2 ? "trai" : "phai";
    const doc = r.top + r.height / 2 < H / 2 ? "tren" : "duoi";
    const lamTron = (v) => Math.round(Math.max(0, Math.min(1, v)) * 10000) / 10000;
    return {
      ngang,
      doc,
      x: lamTron(ngang === "trai" ? r.left / W : (W - r.right) / W),
      y: lamTron(doc === "tren" ? r.top / H : (H - r.bottom) / H),
    };
  }

  // Đặt ngay vào bản đang vẽ (để khối không giật về chỗ cũ trong lúc chờ
  // server phát lại) rồi báo trang cha lưu.
  function luuKhoi(ten, thay, tin) {
    const cfg = cauHinh();
    if (cfg?.khoi?.[ten]) {
      Object.assign(cfg.khoi[ten], thay);
      datCho(ten, cfg.khoi[ten]);
      sauKhiVe();
    }
    guiLen(tin);
  }
  const luuViTri = (ten, viTri) => luuKhoi(ten, viTri, { loai: "gumballz-lop-phu-vi-tri", khoi: ten, viTri });

  // Cầm khối lên: đổi sang neo trái-trên theo đúng chỗ đang thấy. Với gốc
  // phóng ở trái-trên, góc trái-trên của khung nhìn thấy trùng với góc của
  // hộp bố cục, nên đặt left/top bằng chính toạ độ đang thấy là đủ. Lớp
  // "dang-keo" khiến datCho() để yên khối này nếu server phát lại giữa chừng.
  function camLen(el) {
    // Ghim ngay chỗ đang thấy (21-10-2026): bỏ neo phải/dưới mà chưa đặt
    // left/top thì khối neo dưới (bảng thả tim, hủ) nhảy về góc trên trái
    // trong lúc chờ cú di chuột đầu tiên — cái giật khi nắm tay nắm đổi cỡ.
    const r = el.getBoundingClientRect();
    el.classList.add("dang-keo");
    el.style.left = `${r.left}px`;
    el.style.top = `${r.top}px`;
    el.style.transformOrigin = "left top";
    el.style.right = "auto";
    el.style.bottom = "auto";
  }

  // Mỗi lần chỉ một thao tác (kéo hoặc đổi cỡ). Con trỏ được theo trên CẢ cửa
  // sổ chứ không trên khối: kéo nhanh tới mức con trỏ vượt ra ngoài khối trước
  // khi kịp bắt thì khối vẫn đi theo, và thả chuột ở đâu cũng kết thúc được —
  // trước đây trường hợp đó làm khối kẹt ở trạng thái "đang kéo", mất tay nắm.
  let keo = null;
  let doiCo = null;

  function ganKeo(ten, el) {
    el.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || keo || doiCo) return;
      // Đang sửa chữ: để con trỏ đặt vào giữa chữ như ô nhập thường.
      if (e.target.closest(".dang-sua-chu")) return;
      e.preventDefault();
      // preventDefault chặn luôn việc chuyển tiêu điểm vào khung, mà phím mũi
      // tên chỉ tới được trang này khi nó đang giữ tiêu điểm.
      window.focus();
      chon(ten);
      // KHÔNG bắt chuột (setPointerCapture) ở đây: bắt thì cú bấm đúp rơi vào cả
      // khối chứ không vào dòng chữ, và không sửa chữ được.
      keo = {
        ten,
        el,
        x0: e.clientX,
        y0: e.clientY,
        r: el.getBoundingClientRect(),
        pid: e.pointerId,
        daDi: false,
        oId: e.target.closest(".qo")?.dataset.id || null,
        cho: e.target.closest(".qo-trong")?.dataset.cho ?? null,
        lf: e.target.closest(".lf-qua")?.dataset.i ?? null,
      };
    });
  }

  function diKeo(e) {
    const dx = e.clientX - keo.x0;
    const dy = e.clientY - keo.y0;
    if (!keo.daDi && Math.hypot(dx, dy) < 3) return;
    const { el, r } = keo;
    if (!keo.daDi) {
      keo.daDi = true;
      camLen(el);
      anTayCo();
    }
    // Chỉ hít vào đường gióng trên trục đã kéo đi quá tầm hít (21-10-2026):
    // khối đang đứng gần giữa / gần lề mà vừa cầm lên đã nhảy cả chục px vào
    // đường gióng — chủ thấy là "giật một cái rồi mới kéo được".
    if (Math.abs(dx) > BAT_DINH) keo.hitX = true;
    if (Math.abs(dy) > BAT_DINH) keo.hitY = true;
    const W = innerWidth;
    const H = innerHeight;
    let left = Math.max(0, Math.min(W - r.width, r.left + dx));
    let top = Math.max(0, Math.min(H - r.height, r.top + dy));
    const khongHit = (dau) => ({ dau, duong: null });
    const bx = keo.hitX ? batDinh(left, r.width, W) : khongHit(left);
    const by = keo.hitY ? batDinh(top, r.height, H) : khongHit(top);
    left = bx.dau;
    top = by.dau;
    gioDoc.hidden = bx.duong == null;
    if (bx.duong != null) gioDoc.style.left = `${bx.duong}px`;
    gioNgang.hidden = by.duong == null;
    if (by.duong != null) gioNgang.style.top = `${by.duong}px`;
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    keo.cuoi = { left, top, right: left + r.width, bottom: top + r.height, width: r.width, height: r.height };
  }

  function thaKeo(huy) {
    const k = keo;
    keo = null;
    gioDoc.hidden = gioNgang.hidden = true;
    k.el.classList.remove("dang-keo");
    if (!k.daDi || !k.cuoi) {
      if (!huy) {
        // Bấm mà không kéo: chỗ trống thì xin đặt quà vào đó, ô quà thì chọn nó.
        // Live Fest: bấm một ô quà = mở kho quà để chọn / đổi món cho ô đó.
        if (k.ten === "livefest" && k.lf != null) guiLen({ loai: "gumballz-lf-chon-qua", i: Number(k.lf) });
        else if (k.cho != null) guiLen({ loai: "gumballz-lop-phu-them-o", ds: k.ten, cho: Number(k.cho) });
        else if (k.ten !== "likeboard") chonO(k.oId);
      }
      datTayCo();
      return;
    }
    luuViTri(k.ten, viTriTuKhung(k.cuoi));
  }

  ganKeo("likeboard", khoiEls.likeboard);
  ganKeo("hu", khoiEls.hu);
  ganKeo("vongquay", khoiEls.vongquay);
  if (khoiEls.tramgap) ganKeo("tramgap", khoiEls.tramgap);
  if (khoiEls.vinhdanh) ganKeo("vinhdanh", khoiEls.vinhdanh);
  if (khoiEls.livefest) ganKeo("livefest", khoiEls.livefest);
  if (khoiEls.maybay) ganKeo("maybay", khoiEls.maybay);

  // Bấm ra chỗ trống: bỏ chọn.
  document.addEventListener("pointerdown", (e) => {
    if (!e.target.closest(".khoi") && !laTayCo(e.target)) chon(null, false);
  });

  // ---------- Đổi cỡ từ góc và cạnh ----------

  function anTayCo() {
    for (const t of tayCos) t.hidden = true;
  }

  function datTayCo() {
    if (doiCo) return; // đang kéo một tay nắm: nó tự đi theo con trỏ
    const el = dangChon ? khoiEls[dangChon] : null;
    if (!el || el.hidden || !cauHinh()?.khoi?.[dangChon] || keo?.daDi) return anTayCo();
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return anTayCo();
    for (const t of tayCos) {
      const hx = Number(t.dataset.hx);
      const hy = Number(t.dataset.hy);
      t.style.left = `${r.left + (r.width * (hx + 1)) / 2}px`;
      t.style.top = `${r.top + (r.height * (hy + 1)) / 2}px`;
      // Khối nhỏ quá thì bỏ tay nắm cạnh cho khỏi chồng lên tay nắm góc.
      t.hidden = !(hx && hy) && (hx ? r.height : r.width) < 90;
    }
  }

  for (const t of tayCos) {
    t.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || !dangChon || keo || doiCo) return;
      e.preventDefault();
      e.stopPropagation();
      const ten = dangChon;
      const co0 = cauHinh()?.khoi?.[ten]?.co;
      if (!co0) return;
      const el = khoiEls[ten];
      const r = el.getBoundingClientRect();
      const hx = Number(t.dataset.hx);
      const hy = Number(t.dataset.hy);
      // Điểm đứng yên: mép/góc đối diện tay nắm (trục không kéo thì giữ tâm).
      const ax = hx > 0 ? r.left : hx < 0 ? r.right : r.left + r.width / 2;
      const ay = hy > 0 ? r.top : hy < 0 ? r.bottom : r.top + r.height / 2;
      doiCo = { ten, el, t, r, hx, hy, ax, ay, co0, co: co0, pid: e.pointerId };
      try {
        t.setPointerCapture(e.pointerId);
      } catch {}
      camLen(el);
      for (const k of tayCos) if (k !== t) k.hidden = true;
    });
  }

  function diCo(e) {
    const { el, t, r, hx, hy, ax, ay, co0 } = doiCo;
    // Tỉ lệ = khoảng từ điểm đứng yên tới con trỏ / khoảng tới tay nắm lúc đầu.
    // Góc: chiếu lên đường chéo; cạnh: chỉ tính theo trục của cạnh đó.
    const vx = hx * r.width;
    const vy = hy * r.height;
    const ti = ((e.clientX - ax) * vx + (e.clientY - ay) * vy) / (vx * vx + vy * vy || 1);
    const co = Math.round(Math.max(0.4, Math.min(2.5, co0 * ti)) * 100) / 100;
    const s = co / co0;
    const w = r.width * s;
    const h = r.height * s;
    const left = hx > 0 ? ax : hx < 0 ? ax - w : ax - w / 2;
    const top = hy > 0 ? ay : hy < 0 ? ay - h : ay - h / 2;
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.transform = `scale(${coGoc() * co})`;
    doiCo.co = co;
    doiCo.cuoi = { left, top, right: left + w, bottom: top + h, width: w, height: h };
    t.style.left = `${left + (w * (hx + 1)) / 2}px`;
    t.style.top = `${top + (h * (hy + 1)) / 2}px`;
    coHien.textContent = `${Math.round(co * 100)}%`;
    coHien.style.left = t.style.left;
    coHien.style.top = t.style.top;
    coHien.hidden = false;
  }

  function thaCo() {
    const d = doiCo;
    doiCo = null;
    coHien.hidden = true;
    try {
      d.t.releasePointerCapture(d.pid);
    } catch {}
    d.el.classList.remove("dang-keo");
    if (!d.cuoi || d.co === d.co0) {
      const k = cauHinh()?.khoi?.[d.ten];
      if (k) datCho(d.ten, k);
      datTayCo();
      return;
    }
    // Cỡ và chỗ đứng lưu CÙNG một lần: đổi cỡ từ phía neo làm khối dời chỗ.
    const viTri = viTriTuKhung(d.cuoi);
    luuKhoi(d.ten, { ...viTri, co: d.co }, { loai: "gumballz-lop-phu-co", khoi: d.ten, co: d.co, viTri });
  }

  // Một bộ lắng nghe chung cho cả kéo lẫn đổi cỡ.
  addEventListener("pointermove", (e) => {
    if (keo && e.pointerId === keo.pid) diKeo(e);
    else if (doiCo && e.pointerId === doiCo.pid) diCo(e);
  });
  const ketThuc = (huy) => (e) => {
    if (keo && e.pointerId === keo.pid) thaKeo(huy);
    else if (doiCo && e.pointerId === doiCo.pid) thaCo();
  };
  addEventListener("pointerup", ketThuc(false));
  addEventListener("pointercancel", ketThuc(true));
  // Nhả chuột bên ngoài khung xem trước (iframe không nhận pointerup): con trỏ
  // quay vào mà nút đã nhả thì kết thúc luôn, không để khối dính theo chuột.
  addEventListener("pointermove", (e) => {
    if (e.buttons || e.pointerType !== "mouse") return;
    if (keo && e.pointerId === keo.pid) thaKeo(false);
    else if (doiCo && e.pointerId === doiCo.pid) thaCo();
  }, true);
  addEventListener("blur", () => {
    if (keo) thaKeo(true);
    if (doiCo) thaCo();
  });

  // ---------- Bấm đúp để sửa chữ ----------

  function suaChu(el, loaiChu, id) {
    const cfg = cauHinh();
    let cu;
    let toiDa;
    let dich; // phần tử mang contenteditable
    if (loaiChu === "qua") {
      const o = timO(cfg, id);
      if (!o) return;
      cu = o.nhan || o.ten || "";
      toiDa = 24;
      // Ô nhập tạm nằm TRONG khung cuộn (thay chữ đang chạy), đừng xoá khung
      // cuộn — qua-tang.js còn giữ nó để vẽ lại chữ khi sửa xong.
      const cuon = el.querySelector(".qo-nhan-cuon") || el;
      cuon.classList.remove("dang-cuon");
      el.classList.remove("co-cuon");
      cuon.innerHTML = "";
      dich = document.createElement("span");
      dich.textContent = cu;
      cuon.append(dich);
    } else if (loaiChu === "hu-ten") {
      cu = cfg?.hu?.tieuDe || "";
      toiDa = 24;
      dich = el;
      // Hủ 3D: chữ nổi là nhiều lớp SVG lặp lại tên — thay bằng chữ thường lấy
      // từ cấu hình để gõ; sửa xong hu-qua.js dựng lại chữ nổi.
      el.textContent = cu;
    } else {
      cu = cfg?.likeboard?.tieuDe || TIEU_DE_GOC;
      toiDa = 30;
      dich = el;
    }
    el.classList.add("dang-sua-chu");
    window.focus();
    dich.contentEditable = "plaintext-only";
    dich.spellcheck = false;
    dich.focus();
    const chonHet = document.createRange();
    chonHet.selectNodeContents(dich);
    getSelection().removeAllRanges();
    getSelection().addRange(chonHet);

    let daXong = false;
    const xong = (luu) => {
      if (daXong) return;
      daXong = true;
      const chu = dich.textContent.replace(/\s+/g, " ").trim().slice(0, toiDa);
      dich.contentEditable = "false";
      el.classList.remove("dang-sua-chu");
      getSelection().removeAllRanges();
      const doi = luu && chu !== cu;
      if (loaiChu === "qua") {
        const o = timO(cfg, id);
        if (doi && o) o.nhan = chu;
        window.BangQua?.veLaiChu(id, doi ? chu || o?.ten || "" : null);
        if (doi) guiLen({ loai: "gumballz-lop-phu-sua-chu", loaiChu, id, chu });
      } else if (loaiChu === "hu-ten") {
        if (doi && cfg) cfg.hu = { ...(cfg.hu || {}), tieuDe: chu };
        el.textContent = doi ? chu : cu;
        // Dựng lại chữ (nổi 3D / cỡ vừa bảng tên) theo tên mới ngay, không chờ
        // cấu hình đi một vòng qua server.
        window.HuQua?.apTen?.(doi ? chu : cu);
        if (doi) guiLen({ loai: "gumballz-lop-phu-sua-chu", loaiChu, chu });
      } else {
        if (doi && cfg) cfg.likeboard = { ...(cfg.likeboard || {}), tieuDe: chu };
        el.textContent = (doi ? chu : cu) || TIEU_DE_GOC;
        if (doi) guiLen({ loai: "gumballz-lop-phu-sua-chu", loaiChu, chu });
      }
    };
    dich.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") {
        e.preventDefault();
        xong(true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        xong(false);
      }
    });
    dich.addEventListener("blur", () => xong(true), { once: true });
  }

  document.addEventListener("dblclick", (e) => {
    if (e.target.closest(".dang-sua-chu")) return;
    // Hỏi theo toạ độ chứ không theo e.target: nếu có gì đó đang bắt chuột thì
    // e.target là phần tử bắt, không phải dòng chữ dưới con trỏ.
    const duoi = document.elementsFromPoint(e.clientX, e.clientY);
    const tim = (lop) => duoi.map((x) => x.closest?.(lop)).find(Boolean) || null;
    const nhan = tim(".qo-nhan");
    if (nhan) {
      const id = nhan.closest(".qo")?.dataset.id;
      if (id) suaChu(nhan, "qua", id);
      return;
    }
    const tieuDe = tim(".title-text");
    if (tieuDe) return suaChu(tieuDe, "tieu-de");
    const tenHu = tim(".hu-ten");
    if (tenHu) suaChu(tenHu, "hu-ten");
  });

  // ---------- Phím mũi tên ----------

  // Mũi tên nhích khối đang chọn (Shift = bước lớn), cho ai muốn căn từng li.
  let henNhich = null;
  addEventListener("keydown", (e) => {
    if (!dangChon || document.querySelector(".dang-sua-chu")) return;
    const buoc = e.shiftKey ? 20 : 3;
    const d = { ArrowLeft: [-buoc, 0], ArrowRight: [buoc, 0], ArrowUp: [0, -buoc], ArrowDown: [0, buoc] }[e.key];
    if (!d) return;
    e.preventDefault();
    const el = khoiEls[dangChon];
    const r = el.getBoundingClientRect();
    const left = Math.max(0, Math.min(innerWidth - r.width, r.left + d[0]));
    const top = Math.max(0, Math.min(innerHeight - r.height, r.top + d[1]));
    const khung = { left, top, right: left + r.width, bottom: top + r.height, width: r.width, height: r.height };
    const viTri = viTriTuKhung(khung);
    const cfg = cauHinh();
    if (cfg?.khoi?.[dangChon]) {
      Object.assign(cfg.khoi[dangChon], viTri);
      datCho(dangChon, cfg.khoi[dangChon]);
      datTayCo();
    }
    // Giữ phím thì chỉ lưu một lần khi buông tay.
    clearTimeout(henNhich);
    const ten = dangChon;
    henNhich = setTimeout(() => luuViTri(ten, viTri), 350);
  });
})();

// Xin lại trạng thái khi mọi tệp đã nạp (14-10-2026). Socket được tạo ở
// likeboard.js (tệp đầu), còn tệp này — nơi nghe "lop-phu", thứ quyết định khối
// nào hiện — nạp SAU CÙNG. Gói trạng thái server gửi lúc nối có thể tới trong
// lúc trình duyệt còn tải các tệp giữa (hủ 3D, vòng quay…): không ai nghe thì
// socket.io bỏ đi, và trang đứng trống cho tới khi người dùng bật/tắt một công
// tắc trong app (chủ báo: "đầu mỗi phiên live, URL không chạy"). Tới đây mọi
// phần nghe đã gắn xong — xin gửi lại cho chắc. Lần nối lại sau này thì server
// tự gửi lúc nối, lúc đó các phần nghe đều đã có sẵn.
if (socket.connected) socket.emit("xin-trang-thai");
else socket.once("connect", () => socket.emit("xin-trang-thai"));
