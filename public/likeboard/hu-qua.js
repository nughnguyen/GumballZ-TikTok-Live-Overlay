// Hủ quà trên Lớp phủ màn hình (28-09-2026, tính năng trả phí "hu-qua").
//
// Mỗi món quà thành một viên (ảnh món quà) HIỆN RA phía trên miệng hủ rồi RƠI
// vào hủ. Quà càng đắt viên càng to. Hủ đầy thì viên chồng cao quá miệng, lăn
// qua vành và rơi ra ngoài — rớt xuống đáy màn hình và chất đống ở đó (tắt
// "Tràn ra màn hình" thì viên ra ngoài mờ dần rồi biến mất). Phía trên hủ là
// thanh báo "ai vừa tặng gì ×N" với vạch thời gian chạy lùi ở đáy — chép theo
// video mẫu chủ gửi.
//
// Vật lý tự viết (Verlet + đẩy chồng lấn), không kéo thư viện nào: trang này
// chạy trong Browser Source của OBS (Chromium 103), và một hủ ba trăm viên
// tròn chỉ cần va chạm tròn–tròn và tròn–đoạn thẳng.
//
// Vẽ bằng MỘT canvas phủ kín khung hình, nằm DƯỚI các khối DOM: thành hủ phía
// sau → các viên → thành hủ phía trước, nên viên nằm "trong" thuỷ tinh. Khối
// #khoi-hu (DOM) chỉ mang tên trên miệng hủ, thanh báo và cái hộp trong suốt
// #hu-than để kéo thả / đổi cỡ như mọi khối khác — canvas đọc vị trí và cỡ của
// hộp đó mỗi khung hình, nên kéo hủ đi thì cả đống viên bên trong đi theo.
//
// Phong cách hủ (cfg.skin, 28-09-2026): "classic" là thành hủ vẽ tay dưới đây,
// hộp 440×560. Bốn hủ 3D (cute / luxury / mystical / minimal — tên hiện cho
// người dùng ở trang cài đặt) là ảnh PNG RGBA của jar-3d/jar-3d.js, khung VUÔNG
// 440×440: vẽ viên trước rồi PNG đè lên (kính và hoa văn che đúng viên), không
// có lớp sau. Mỗi hủ 3D một đường thành riêng đo từ kênh alpha của ảnh (HINH).
// PNG chưa tải xong hay tải lỗi thì dùng classic trọn gói — hộp, thành, vật lý
// lẫn chữ — để không bao giờ trộn hai bộ kích thước trong một khung hình.
window.HuQua = (function () {
  const CHE_DO_CHINH = new URLSearchParams(location.search).has("chinh");
  const khoiEl = document.getElementById("khoi-hu");
  const thanEl = document.getElementById("hu-than");
  const tenEl = document.getElementById("hu-ten");
  const khoaEl = document.getElementById("hu-khoa");
  const topEl = document.getElementById("hu-top");
  const chayEl = document.getElementById("hu-chay");
  const chayDong = document.getElementById("hu-chay-dong");
  const tb = {
    el: document.getElementById("hu-thong-bao"),
    avaKhung: document.getElementById("hu-tb-ava-khung"),
    hang: document.getElementById("hu-tb-hang"),
    ava: document.getElementById("hu-tb-ava"),
    ten: document.getElementById("hu-tb-ten"),
    anh: document.getElementById("hu-tb-anh"),
    qua: document.getElementById("hu-tb-qua"),
    so: document.getElementById("hu-tb-so"),
  };
  const canvas = document.getElementById("hu-canvas");
  const ctx = canvas.getContext("2d");

  // ---------- Hình hủ (đơn vị của hộp #hu-than: 440 × 560) ----------
  const W = 440;
  const H = 560;
  const DAY_THANH = 9; // nửa bề dày thành hủ (vật lý)
  // Đường giữa của thành hủ, từ vành trái đi vòng đáy sang vành phải.
  const THANH = [
    [60, 8], [60, 46], [18, 106], [18, H - 80], [26, H - 42], [50, H - 16], [86, H - 8],
    [W - 86, H - 8], [W - 50, H - 16], [W - 26, H - 42], [W - 18, H - 80], [W - 18, 106], [W - 60, 46], [W - 60, 8],
  ];
  // Hình học đang dùng: w × h của hộp #hu-than, đường thành, nửa bề rộng chỗ
  // thả viên quanh `giua`, và hai mốc cao độ: `yCo` (qua đây là đã lọt cổ hủ)
  // và `yMieng` (viên còn phía trên miệng, để giãn chỗ thả).
  // `coVien`: hệ số cỡ viên theo lòng hủ — thân hủ 3D rộng ~300 so với ~386 của
  // classic, cùng một món quà mà giữ nguyên cỡ thì trông to quá khổ.
  const HINH_CLASSIC = { w: W, h: H, thanh: THANH, giua: W / 2, nuaMieng: W / 2 - 74, yCo: 60, yMieng: 40, coVien: 1 };

  // Hủ 3D, hệ 440×440 của PNG. Số là MÉP TRONG của dải kính đục (alpha > 150,
  // đo trên ảnh thu về 440): vành miệng, đáy cổ (sau bảng tên), hết vai, cổ
  // trái/phải, thân trái/phải, đáy, bán kính góc đáy. Hoa văn nổi ở góc (sao,
  // sen, pha lê…) nằm TRƯỚC viên nên không tính vào thành. Đường giữa của thành
  // lùi ra ngoài DAY_THANH để mặt trong trùng mép kính.
  function taoHinh({ vanh, co, vai, mieng: [mL, mR], than: [tL, tR], day, bo }) {
    const d = DAY_THANH;
    const R = bo + d;
    const cy = day - bo;
    const trai = [];
    const phai = [];
    for (let i = 0; i <= 4; i++) {
      const t = (i * Math.PI) / 8; // 0 → π/2
      trai.push([tL + bo - R * Math.cos(t), cy + R * Math.sin(t)]);
      phai.unshift([tR - bo + R * Math.cos(t), cy + R * Math.sin(t)]);
    }
    const thanh = [[mL - d, vanh], [mL - d, co], [tL - d, vai], ...trai, ...phai, [tR + d, vai], [mR + d, co], [mR + d, vanh]];
    return { w: 440, h: 440, thanh, giua: (mL + mR) / 2, nuaMieng: (mR - mL) / 2 - 5, yCo: co + 8, yMieng: vanh + 8, coVien: 0.8 };
  }
  const HINH = {
    classic: HINH_CLASSIC,
    halloween: { w: 440, h: 440, giua: 220, nuaMieng: 64, yCo: 150, yMieng: 78, coVien: 0.72, thanh: [[147,70],[147,145],[113,175],[94,220],[100,270],[124,309],[168,329],[220,331],[272,329],[316,309],[340,270],[346,220],[327,175],[293,145],[293,70]] },
    cute: taoHinh({ vanh: 36, co: 128, vai: 180, mieng: [96, 344], than: [76, 367], day: 369, bo: 58 }),
    luxury: taoHinh({ vanh: 40, co: 136, vai: 186, mieng: [100, 341], than: [67, 373], day: 353, bo: 60 }),
    mystical: taoHinh({ vanh: 30, co: 132, vai: 180, mieng: [96, 345], than: [68, 376], day: 361, bo: 58 }),
    minimal: taoHinh({ vanh: 34, co: 136, vai: 186, mieng: [94, 349], than: [72, 372], day: 356, bo: 56 }),
  };
  HINH.custom = HINH.cute;
  // Cây thông Noel (02-12-2026): hộp 440×660, không thành hủ — xem cay-thong/.
  const CT = window.GumballZCayThong || null;
  if (CT) HINH.noel = HINH["noel-rieng"] = CT.HINH;
  // Cây thông riêng (AI, 02-12-2026): cùng hình học + cơ chế với cây mặc định,
  // chỉ khác ảnh (cfg.anhRieng) và chỗ treo đo từ ảnh đó.
  const laCayVe = () => skinVe === "noel" || skinVe === "noel-rieng";
  let hinh = HINH_CLASSIC;
  let skinVe = "classic"; // khoá của hinh — hủ đang thật sự vẽ

  const MAU = {
    bang: { kinh: [175, 222, 255], vien: [224, 244, 255] },
    hong: { kinh: [255, 176, 212], vien: [255, 214, 232] },
    vang: { kinh: [255, 214, 130], vien: [255, 236, 170] },
    tim: { kinh: [196, 170, 255], vien: [226, 212, 255] },
  };

  // ---------- Trạng thái ----------
  let cfg = null; // config.hu
  let khoiCfg = null; // config.khoi.hu
  let duocDung = false;
  let live = false;
  let hien = false;
  const vien = []; // { x, y, px, py, br, img, treo, mo, trong }
  const hangCho = []; // viên chờ thả { br, url }
  let henTha = 0;
  let khungCu = null; // { ox, oy, s } của khung hình trước
  let yenKhung = 0; // số khung liên tiếp không có gì nhúc nhích
  const anhDem = new Map(); // url -> { img, ok }

  // ---------- Ảnh quà ----------
  function layAnh(url) {
    if (!url) return null;
    let a = anhDem.get(url);
    if (!a) {
      const img = new Image();
      img.referrerPolicy = "no-referrer";
      a = { img, ok: false };
      img.onload = () => {
        a.ok = true;
        yenKhung = 0;
      };
      img.onerror = () => (a.hong = true);
      img.src = url;
      anhDem.set(url, a);
    }
    return a;
  }

  // Giá cao có độ chênh rõ hơn; giới hạn theo miệng hũ thực để không mắc kẹt.
  function banKinhGoc(kimCuong) {
    const r = window.GumballZGiftSize.radius(kimCuong,cfg?.coQua||1,hinh,cfg?.chenh??1);
    // Quà treo trên cây: món rẻ nhất vẫn phải đủ to để nhìn ra là món gì.
    return hinh.noel ? Math.max(8, r) : r;
  }

  // ---------- Khung (vị trí + cỡ hủ trên màn hình) ----------
  function docKhung() {
    const r = thanEl.getBoundingClientRect();
    if (!r.width) return null;
    return { ox: r.left, oy: r.top, s: r.width / hinh.w };
  }
  const raManHinh = (k, x, y) => [k.ox + x * k.s, k.oy + y * k.s];

  // Cỡ viên KHÔNG theo cỡ khối hủ (21-10-2026, chủ): kéo hủ to / nhỏ trên khung
  // xem trước chỉ đổi sức chứa, viên giữ đúng cỡ trên màn hình như hủ ở 100%
  // — chỉ "Kích thước quà" và "Độ chênh" đổi cỡ viên. `goc` là bán kính theo
  // giá (đơn vị hủ 440 ở cỡ 100%); `br` là bán kính trong đơn vị của hủ đang
  // thấy, kẹp theo miệng hủ để viên to vẫn lọt vào hủ đã thu nhỏ.
  const coManHinh = () => Math.min(innerWidth, innerHeight) / 1080;
  const brTheoHu = (goc, k) => Math.min((goc * coManHinh()) / k.s, hinh.nuaMieng * 0.95);

  // Hủ bị kéo / đổi cỡ: viên đang nằm trong hủ đi theo hủ.
  function theoHu(k) {
    if (!khungCu) return;
    if (khungCu.ox === k.ox && khungCu.oy === k.oy && khungCu.s === k.s) return;
    if (khungCu.s !== k.s) for (const b of vien) b.br = brTheoHu(b.goc ?? b.br, k);
    for (const b of vien) {
      if (!b.trong) continue;
      const lx = (b.x - khungCu.ox) / khungCu.s;
      const ly = (b.y - khungCu.oy) / khungCu.s;
      const lpx = (b.px - khungCu.ox) / khungCu.s;
      const lpy = (b.py - khungCu.oy) / khungCu.s;
      [b.x, b.y] = raManHinh(k, lx, ly);
      [b.px, b.py] = raManHinh(k, lpx, lpy);
    }
    yenKhung = 0;
  }

  // ---------- Vật lý ----------
  const DT = 1 / 60;

  function trongHu(k, b) {
    const lx = (b.x - k.ox) / k.s;
    const ly = (b.y - k.oy) / k.s;
    // Cây thông: quà còn trên cây / chân cây (trong hộp) là "trong".
    if (hinh.noel) return lx > -10 && lx < hinh.w + 10 && ly > -20 && ly < hinh.h;
    return lx > 14 && lx < hinh.w - 14 && ly > 0 && ly < hinh.h;
  }

  // Viên không tham gia va chạm: đang bị gắp lên, đang rơi từ máy bay, hay
  // đang treo trên cây thông.
  const boQuaVL = (b) => (b.keoTrom && b.keoTrom.tienDo > 0.12) || b.bayCuu || b.cay;

  // ---------- Cây thông Noel: kệ cành một chiều ----------
  let keDem = null;
  function keManHinh(k) {
    const goc = CT.KE; // cây riêng đổi ảnh → đổi bộ kệ
    if (keDem && keDem.goc === goc && keDem.ox === k.ox && keDem.oy === k.oy && keDem.s === k.s) return keDem.ds;
    const ds = goc.map(([x1, y1, x2, y2]) => {
      const [ax, ay] = raManHinh(k, x1, y1);
      const [bx, by] = raManHinh(k, x2, y2);
      const ex = bx - ax;
      const ey = by - ay;
      const l = Math.hypot(ex, ey) || 1;
      let nx = ey / l;
      let ny = -ex / l;
      if (ny > 0) {
        nx = -nx;
        ny = -ny;
      }
      return { ax, ay, ex, ey, l2: l * l, nx, ny };
    });
    keDem = { goc, ox: k.ox, oy: k.oy, s: k.s, ds };
    return ds;
  }
  // Chỉ đỡ từ PHÍA TRÊN: quà treo sâu trong tán (dưới mặt kệ) rơi xuyên qua
  // tới khi gặp tầng cành bên dưới. doiVanToc: nảy lên (hệ số đàn hồi ~0.4,
  // chạm nhẹ thì thôi nảy) + ma sát dọc kệ để quà lăn ra mép tầng.
  function vaKe(b, ds, k, doiVanToc) {
    const r = b.br * k.s;
    for (const e of ds) {
      const t = ((b.x - e.ax) * e.ex + (b.y - e.ay) * e.ey) / e.l2;
      if (t < 0 || t > 1) continue;
      const d = (b.x - e.ax) * e.nx + (b.y - e.ay) * e.ny;
      if (d >= r || d < -r * 0.6) continue;
      const dTruoc = (b.px - e.ax) * e.nx + (b.py - e.ay) * e.ny;
      if (dTruoc < -1) continue;
      const vx = b.x - b.px;
      const vy = b.y - b.py;
      b.x += e.nx * (r - d);
      b.y += e.ny * (r - d);
      if (!doiVanToc) {
        // Chỉ nắn chỗ, không sinh vận tốc (Verlet: dời x mà giữ px là bắn viên đi).
        b.px += e.nx * (r - d);
        b.py += e.ny * (r - d);
        continue;
      }
      // Chạm cành / đống quà: thôi là viên đang rơi (từ giờ va với viên khác).
      b.bay = false;
      const vn = vx * e.nx + vy * e.ny;
      if (vn >= 0) {
        // Đang rời kệ (vừa nhún khỏi cành): chỉ nắn chỗ, giữ nguyên vận tốc.
        b.px += e.nx * (r - d);
        b.py += e.ny * (r - d);
        continue;
      }
      const tx = vx - vn * e.nx;
      const ty = vy - vn * e.ny;
      const nay = -vn > 1.4 * k.s ? 0.38 + Math.random() * 0.12 : 0;
      b.px = b.x - (tx * 0.97 - vn * nay * e.nx);
      b.py = b.y - (ty * 0.97 - vn * nay * e.ny);
    }
  }

  function buoc(k) {
    const vpS = Math.min(innerWidth, innerHeight) / 1080;
    const g = 2600 * vpS;
    const sw = innerWidth;
    const sh = innerHeight;
    // Trần tốc độ mỗi bước. Hai viên thả gần nhau chồng lấn sâu; đẩy chúng ra
    // là một cú dời vị trí lớn, mà với Verlet dời vị trí = vận tốc — không có
    // trần thì viên bị bắn văng khỏi hủ, rơi xuống tận góc màn hình.
    const vMax = (hinh.noel ? 16 : 26) * k.s;
    let dong = 0;
    const bayGio = performance.now();

    for (const b of vien) {
      if (b.keoTrom) {
        // Gắp kiểu Đào vàng (27-10-2026): viên đứng yên chờ đầu gắp; càng khép
        // (HuTroChoi gọi khiKep) thì bám theo ĐÚNG vị trí đầu gắp đang chạy
        // (HuTroChoi.dauGap), kéo về trạm thì biến mất (khiVao → daBiAn).
        dong = 1;
        const kt = b.keoTrom;
        if (!kt.dangKeo) {
          kt.tuX = b.x;
          kt.tuY = b.y;
          continue;
        }
        const dau = window.HuTroChoi?.dauGap?.();
        if (dau) kt.cuoi = [dau.lx + kt.offX, dau.ly + kt.offY];
        const [denX, denY] = kt.cuoi ? raManHinh(k, kt.cuoi[0], kt.cuoi[1]) : [kt.tuX, kt.tuY];
        const t = Math.min(1, (bayGio - kt.batDau) / 200);
        const e = t * (2 - t);
        b.x = kt.tuX + (denX - kt.tuX) * e;
        b.y = kt.tuY + (denY - kt.tuY) * e;
        kt.tienDo = 0.5;
        b.px = b.x;
        b.py = b.y;
        continue;
      }
      if (b.bayCuu) {
        dong = 1;
        // Máy bay chưa bay tới chỗ thả: viên ẩn, đứng chờ (khiTha gán chỗ + giờ).
        if (b.bayCuu.cho) {
          b.bayCuu.tienDo = -1;
          continue;
        }
        const [tuX, tuY] = raManHinh(k, b.bayCuu.charLX, b.bayCuu.charLY);
        const [denX, denY] = raManHinh(k, b.bayCuu.denLX, b.bayCuu.denLY);
        if (bayGio < b.bayCuu.batDau) {
          b.x = tuX;
          b.y = tuY;
          b.px = tuX;
          b.py = tuY;
          b.bayCuu.tienDo = -1;
          continue;
        }
        const t = Math.min(1, (bayGio - b.bayCuu.batDau) / b.bayCuu.thoiLuong);
        b.bayCuu.tienDo = t;
        // Rơi từ cửa hàng máy bay: nhanh dần như rơi thật, không vồng lên.
        const ease = t * t;
        b.x = tuX + (denX - tuX) * ease;
        b.y = tuY + (denY - tuY) * ease;
        b.px = b.x;
        b.py = b.y;
        if (t >= 1 && hinh.noel) {
          // Cây thông: quà trả về móc thẳng lên cành.
          const bc = b.bayCuu;
          delete b.bayCuu;
          treoLen(b, bc.denLX, bc.denLY);
          continue;
        }
        if (t >= 1) {
          // Vừa bay từ thú thần lọt vào miệng hủ: trao trả lại cho vật lý rơi tự nhiên xuống đống quà
          b.px = b.x - (denX - tuX) * 0.012;
          b.py = b.y - 3.6 * k.s;
          delete b.bayCuu;
          b.bay = true;
        }
        continue;
      }
      if (b.cay) {
        // Treo trên cành: bám theo cây (kéo hủ thì đi theo), tới giờ thì rung
        // một nhịp rồi rời cành.
        const c = b.cay;
        [b.x, b.y] = raManHinh(k, c.lx, c.ly);
        b.px = b.x;
        b.py = b.y;
        if (!c.rung && bayGio >= c.het) c.rung = bayGio;
        if (c.rung && bayGio - c.rung > RUNG_MS) roiKhoiCay(b, k);
        continue;
      }
      if (b.treo > 0) {
        b.treo -= DT;
        dong = 1;
        continue;
      }
      let vx = (b.x - b.px) * 0.993;
      let vy = (b.y - b.py) * 0.993;
      const v = Math.hypot(vx, vy);
      if (v > vMax) {
        vx *= vMax / v;
        vy *= vMax / v;
      }
      b.px = b.x;
      b.py = b.y;
      b.x += vx;
      b.y += vy + g * DT * DT;
    }

    // Cây thông: quà rơi nảy trên các tầng cành (đổi vận tốc một lần mỗi bước).
    const ke = hinh.noel && CT ? keManHinh(k) : null;
    if (ke) for (const b of vien) if (!boQuaVL(b) && !(b.treo > 0)) vaKe(b, ke, k, true);

    const doan = [];
    const T = hinh.thanh;
    for (let i = 0; i + 1 < T.length; i++) {
      doan.push([...raManHinh(k, T[i][0], T[i][1]), ...raManHinh(k, T[i + 1][0], T[i + 1][1])]);
    }
    const rt = DAY_THANH * k.s;

    for (let lap = 0; lap < 4; lap++) {
      // Tròn–tròn, dò theo lưới ô cho khỏi so từng cặp.
      let rMax = 1;
      for (const b of vien) rMax = Math.max(rMax, b.br * k.s);
      const o = rMax * 2;
      const luoi = new Map();
      for (let i = 0; i < vien.length; i++) {
        const b = vien[i];
        if (boQuaVL(b)) continue;
        const key = `${Math.floor(b.x / o)},${Math.floor(b.y / o)}`;
        let ds = luoi.get(key);
        if (!ds) luoi.set(key, (ds = []));
        ds.push(i);
      }
      for (let i = 0; i < vien.length; i++) {
        const a = vien[i];
        if (boQuaVL(a)) continue;
        const cx = Math.floor(a.x / o);
        const cy = Math.floor(a.y / o);
        const ra = a.br * k.s;
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            const ds = luoi.get(`${cx + dx},${cy + dy}`);
            if (!ds) continue;
            for (const j of ds) {
              if (j <= i) continue;
              const b = vien[j];
              if (boQuaVL(b)) continue;
              const aTreo = a.treo > 0;
              const bTreo = b.treo > 0;
              if (aTreo && bTreo) continue;
              // Hai viên cùng đang rơi trên không thì đi xuyên nhau: chen nhau
              // giữa không trung là cách viên bị đẩy lệch khỏi miệng hủ khi hủ
              // còn chưa đầy. Viên rơi vẫn va với đống quà (viên đã nằm).
              if (a.bay && b.bay) continue;
              const rb = b.br * k.s;
              let nx = b.x - a.x;
              let ny = b.y - a.y;
              const d2 = nx * nx + ny * ny;
              const min = ra + rb;
              if (d2 >= min * min) continue;
              // Chạm đống quà: thôi là viên đang rơi.
              if (a.bay && !b.bay && !bTreo) a.bay = false;
              if (b.bay && !a.bay && !aTreo) b.bay = false;
              const d = Math.sqrt(d2) || 0.001;
              nx /= d;
              ny /= d;
              // Cây thông: quà rời cành hay đáp xuống ngay giữa đống quà đang
              // nằm trên tầng cành — chồng sâu, đẩy một phát là văng lên trời.
              // Mỗi lượt chỉ tách tối đa ~1,5px: quà trườn ra từ từ.
              const chong = hinh.noel ? Math.min((min - d) * 0.8, 1.5 * k.s) : (min - d) * 0.8;
              // Viên đang treo (vừa hiện ra) đứng yên: viên kia nhận trọn cú đẩy.
              const ma = aTreo ? Infinity : ra * ra;
              const mb = bTreo ? Infinity : rb * rb;
              const ta = aTreo ? 0 : bTreo ? chong : (chong * mb) / (ma + mb);
              const tb2 = bTreo ? 0 : aTreo ? chong : (chong * ma) / (ma + mb);
              a.x -= nx * ta;
              a.y -= ny * ta;
              b.x += nx * tb2;
              b.y += ny * tb2;
            }
          }
        }
      }

      // Tròn–thành hủ (đoạn thẳng dày), đẩy ra từ cả hai phía: viên tràn ra
      // ngoài cũng lăn theo mặt ngoài của hủ.
      for (const b of vien) {
        if (b.treo > 0 || boQuaVL(b)) continue;
        const r = b.br * k.s;
        if (ke) vaKe(b, ke, k, false);
        for (const [x1, y1, x2, y2] of doan) {
          const ex = x2 - x1;
          const ey = y2 - y1;
          const l2 = ex * ex + ey * ey || 1;
          let t = ((b.x - x1) * ex + (b.y - y1) * ey) / l2;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const qx = x1 + ex * t;
          const qy = y1 + ey * t;
          let nx = b.x - qx;
          let ny = b.y - qy;
          const d2 = nx * nx + ny * ny;
          const min = r + rt;
          if (d2 >= min * min) continue;
          const d = Math.sqrt(d2) || 0.001;
          nx /= d;
          ny /= d;
          b.x += nx * (min - d);
          b.y += ny * (min - d);
          if (lap === 3) {
            // Ma sát nhẹ dọc thành, để đống viên không trượt mãi.
            const vx = b.x - b.px;
            const vy = b.y - b.py;
            const vn = vx * nx + vy * ny;
            const tx = vx - vn * nx;
            const ty = vy - vn * ny;
            b.px = b.x - (vn * nx + tx * 0.9);
            b.py = b.y - (vn * ny + ty * 0.9);
          }
        }
        // Mép khung hình: đáy là sàn (chỗ viên tràn chất đống), hai bên là tường.
        if (b.y > sh - r) {
          b.y = sh - r;
          if (lap === 3) b.px = b.x - (b.x - b.px) * 0.85;
        }
        if (b.x < r) b.x = r;
        if (b.x > sw - r) b.x = sw - r;
      }
    }

    const [, yCo] = raManHinh(k, 0, hinh.yCo);
    for (const b of vien) {
      if (b.treo > 0 || b.keoTrom || b.bayCuu || b.cay) continue;
      dong = Math.max(dong, Math.abs(b.x - b.px) + Math.abs(b.y - b.py));
      b.trong = trongHu(k, b);
      // Đã lọt qua cổ hủ, hay rơi quá lâu: thôi là viên đang rơi.
      // (Cây thông: không có cổ hủ — thôi rơi khi chạm cành, xem vaKe.)
      if (b.bay && ((!hinh.noel && b.y > yCo) || (b.bayGiay = (b.bayGiay || 0) + DT) > 2.5)) b.bay = false;
      // Không cho tràn: viên đã ra ngoài hủ thì mờ dần rồi biến mất.
      if (!cfg?.tran && !b.trong && !b.mo) b.mo = 0.001;
      if (b.mo) b.mo += DT;
    }
    for (let i = vien.length - 1; i >= 0; i--) {
      if (vien[i].mo > 0.6 || vien[i].daBiAn) vien.splice(i, 1);
    }
    return dong;
  }

  // ---------- Cây thông Noel: treo quà lên cành ----------
  const RUNG_MS = 450;
  // 03-12-2026 (chủ: "quà trên cây nhìn không rõ"): mỗi món treo nằm trong một
  // quả bóng thuỷ tinh trong suốt — vỏ bóng to hơn món quà BONG_TO lần. Rời cành
  // thì bóng vỡ (b.vo = lúc vỡ) rồi quà rơi như cũ.
  const BONG_TO = 1.32;
  // Bóng được chồng mép lên nhau như chùm bóng thật: cây chứa nhiều hơn, "đầy thiệt đầy".
  const XEP_SAT = 0.74;
  const MAU_BONG = [[255, 150, 190], [140, 210, 255], [255, 214, 120], [170, 240, 190], [205, 170, 255], [255, 175, 140]];
  // Chỗ của khung Top 1–3 trên cây (CSS data-layout="noel"): không treo quà đè.
  const VUNG_TOP = [[220, 192, 50], [137, 304, 48], [303, 304, 48]];
  function chonCho(br) {
    const cho = CT?.CHO || [];
    if (!cho.length) return null;
    const dang = vien.filter((b) => b.cay);
    const cam = cfg?.top !== false && !topEl.hidden ? VUNG_TOP : [];
    const dau = Math.floor(Math.random() * cho.length);
    let tot = null;
    let totXa = -Infinity;
    for (let i = 0; i < cho.length; i++) {
      const [x, y] = cho[(dau + i) % cho.length];
      if (cam.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r + br * 0.4)) continue;
      let xa = Infinity;
      for (const o of dang) xa = Math.min(xa, Math.hypot(x - o.cay.lx, y - o.cay.ly) - (o.br + br) * BONG_TO * XEP_SAT);
      if (xa >= 1) return { x, y, du: true };
      if (xa > totXa) {
        totXa = xa;
        tot = { x, y, du: false };
      }
    }
    return tot;
  }
  // 02-12-2026 (chủ): quà ở lại trên cây MÃI — không hẹn giờ. Chỉ khi cây đầy kín,
  // món mới tới mới đẩy món treo lâu nhất rơi xuống (thaCay). het = Infinity.
  function treoLen(b, x, y) {
    const bayGio = performance.now();
    b.cay = { lx: x, ly: y, sinh: bayGio, het: Infinity, pha: Math.random() * 6.3, rung: 0, mau: MAU_BONG[Math.floor(Math.random() * MAU_BONG.length)] };
    b.trong = true;
    b.bay = false;
  }
  // Rời cành: nhún lên một chút rồi rơi, va các tầng cành bên dưới.
  function roiKhoiCay(b, k) {
    if (!b.cay) return;
    b.vo = { luc: performance.now(), mau: b.cay.mau };
    delete b.cay;
    b.px = b.x + (Math.random() * 2 - 1) * 0.8 * k.s;
    b.py = b.y + 2.2 * k.s;
    b.bay = true;
    b.bayGiay = 0;
    yenKhung = 0;
  }
  // Cây đầy kín: món treo lâu nhất rời cành, món mới móc vào đúng chỗ đó. Món
  // mới to hơn thì những món đè lên chỗ nó cũng bị hất rơi theo.
  function nhuongCho(br) {
    const dang = vien.filter((b) => b.cay && !b.cay.rung).sort((a, b) => a.cay.sinh - b.cay.sinh);
    const cu = dang[0];
    if (!cu) return null;
    const x = cu.cay.lx;
    const y = cu.cay.ly;
    for (const b of dang) {
      if (b === cu || Math.hypot(b.cay.lx - x, b.cay.ly - y) < (b.br + br) * BONG_TO * 0.5) b.cay.het = 0;
    }
    return { x, y };
  }

  function thaCay(k, v) {
    const goc = v.br;
    const br = brTheoHu(goc, k);
    const vn = { br, goc, url: v.url || null, k: Math.max(1, Number(v.k) || 1), ten: v.ten || "", img: layAnh(v.url), treo: 0, mo: 0, trong: true, bay: true };
    if (v.roi) {
      // Món cũ lúc dựng lại hủ: rơi thẳng xuống chân cây, không treo nữa.
      const [x, y] = raManHinh(k, 70 + Math.random() * 300, 260 + Math.random() * 220);
      Object.assign(vn, { x, y, px: x, py: y });
    } else {
      let c = chonCho(br);
      if (!c?.du && v.taiLai) {
        // Dựng lại cây (mở trang / đổi kiểu): cây đã đầy thì món cũ hơn nằm sẵn
        // dưới chân cây, không hất món đang treo.
        const [x, y] = raManHinh(k, 70 + Math.random() * 300, 260 + Math.random() * 220);
        Object.assign(vn, { x, y, px: x, py: y });
        vien.push(vn);
        yenKhung = 0;
        return;
      }
      if (!c?.du) c = nhuongCho(br) || c || { x: 220, y: 300 };
      [vn.x, vn.y] = raManHinh(k, c.x, c.y);
      vn.px = vn.x;
      vn.py = vn.y;
      treoLen(vn, c.x, c.y);
    }
    vien.push(vn);
    const toiDa = cfg?.toiDa || 10000;
    while (vien.filter((b) => !b.mo).length > toiDa) {
      const i = vien.findIndex((b) => !b.mo && !b.trong);
      (i >= 0 ? vien[i] : vien.find((b) => !b.mo)).mo = 0.001;
    }
    yenKhung = 0;
  }

  // ---------- Thả viên ----------
  function tha(k, v, nhanh) {
    if (hinh.noel) return thaCay(k, v);
    const goc = v.br;
    const br = brTheoHu(goc, k);
    // Chọn chỗ thả xa các viên đang treo / vừa thả nhất trong vài chỗ ngẫu
    // nhiên — combo 40 viên không đè lên nhau ngay từ lúc hiện ra.
    const [, yMieng] = raManHinh(k, 0, hinh.yMieng);
    const trenMieng = vien.filter((b) => b.y < yMieng);
    const xaNhat = (sx, sy) =>
      trenMieng.reduce((m, b) => Math.min(m, Math.hypot(b.x - sx, b.y - sy) - b.br * k.s), Infinity);
    let lx = hinh.giua;
    let ly = -140 - br - Math.random() * 30;
    let tot = -Infinity;
    for (let lan = 0; lan < 6; lan++) {
      const x = hinh.giua + (Math.random() * 2 - 1) * Math.max(4, hinh.nuaMieng - br);
      const [sx, sy] = raManHinh(k, x, ly);
      const xa = xaNhat(sx, sy);
      if (xa > tot) {
        tot = xa;
        lx = x;
      }
    }
    // Vẫn đè lên viên khác: nhấc lên cao dần tới khi thoáng (tối đa vài lần).
    for (let lan = 0; lan < 8; lan++) {
      const [sx, sy] = raManHinh(k, lx, ly);
      if (xaNhat(sx, sy) > br * k.s + 4) break;
      ly -= br * 1.6;
    }
    const [x, y] = raManHinh(k, lx, ly);
    // Lệch ngang RẤT nhẹ cho khỏi thẳng tắp như rơi theo dây dọi. Lệch nhiều
    // thì rơi hơn một giây là trượt ra khỏi miệng hủ.
    const troi = (Math.random() * 2 - 1) * 0.25 * k.s;
    vien.push({
      x,
      y,
      px: x - troi,
      py: y,
      br,
      goc,
      url: v.url || null,
      k: Math.max(1, Number(v.k) || 1),
      ten: v.ten || "",
      img: layAnh(v.url),
      treo: nhanh ? 0 : 0.24,
      mo: 0,
      trong: false,
      bay: true,
    });
    // Quá số viên tối đa: bớt viên cũ nhất — ưu tiên viên đã tràn ra ngoài.
    const toiDa = cfg?.toiDa || 10000;
    while (vien.filter((b) => !b.mo).length > toiDa) {
      const i = vien.findIndex((b) => !b.mo && !b.trong);
      (i >= 0 ? vien[i] : vien.find((b) => !b.mo)).mo = 0.001;
    }
    yenKhung = 0;
  }

  // ---------- Vẽ ----------
  function duongThanh(k) {
    ctx.beginPath();
    THANH.forEach(([x, y], i) => {
      const [sx, sy] = raManHinh(k, x, y);
      if (i) ctx.lineTo(sx, sy);
      else ctx.moveTo(sx, sy);
    });
  }

  // Hủ nên vẽ: skin đã chọn nếu PNG của nó đã tải xong, không thì classic
  // (chưa tải xong, tải lỗi, hay thiếu hẳn jar-3d.js).
  function skinNenVe() {
    const skin = cfg?.skin;
    if (skin === "noel") return CT?.ready() && window.GumballZJar3D?.skins?.noel ? "noel" : "classic";
    // Cây riêng chưa tải xong: tạm hiện cây mặc định (cùng khung, cùng cơ chế).
    if (skin === "noel-rieng") return CT?.readyRieng(cfg.anhRieng) ? "noel-rieng" : CT?.ready() ? "noel" : "classic";
    return skin && skin !== "classic" && HINH[skin] && window.GumballZJar3D?.ready(skin) ? skin : "classic";
  }

  // Hủ 3D không có lớp sau: kính, bóng và hoa văn đều nằm trong PNG phía trước.
  function veHuSau(k) {
    if (skinVe !== "classic") return;
    const m = MAU[cfg?.mau] || MAU.bang;
    const [r, g, b] = m.kinh;
    duongThanh(k);
    ctx.closePath();
    const [x0, y0] = raManHinh(k, 0, 0);
    const [x1] = raManHinh(k, W, 0);
    const gr = ctx.createLinearGradient(x0, y0, x1, y0);
    gr.addColorStop(0, `rgba(${r},${g},${b},0.30)`);
    gr.addColorStop(0.5, `rgba(${r},${g},${b},0.10)`);
    gr.addColorStop(1, `rgba(${r},${g},${b},0.26)`);
    ctx.fillStyle = gr;
    ctx.fill();
  }

  function veHuTruoc(k) {
    if (laCayVe()) return;
    if (skinVe !== "classic" && window.GumballZJar3D?.draw(ctx, k, skinVe)) return;
    const m = MAU[cfg?.mau] || MAU.bang;
    const [r, g, b] = m.vien;
    const s = k.s;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    // Thành hủ: một nét dày mờ + một nét mảnh sáng.
    duongThanh(k);
    ctx.strokeStyle = `rgba(${r},${g},${b},0.35)`;
    ctx.lineWidth = DAY_THANH * 2 * s;
    ctx.stroke();
    duongThanh(k);
    ctx.strokeStyle = `rgba(255,255,255,0.85)`;
    ctx.lineWidth = 3.5 * s;
    ctx.stroke();
    // Vành miệng hủ.
    const [cx, cy] = raManHinh(k, W / 2, 8);
    ctx.beginPath();
    ctx.ellipse(cx, cy, (W / 2 - 52) * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${r},${g},${b},0.9)`;
    ctx.lineWidth = 6 * s;
    ctx.stroke();
    // Vệt sáng thuỷ tinh bên trái + một vệt nhỏ bên phải.
    const veVet = (xa, ya, xb, yb, rong, alpha) => {
      const [ax, ay] = raManHinh(k, xa, ya);
      const [bx, by] = raManHinh(k, xb, yb);
      const gv = ctx.createLinearGradient(ax, ay, bx, by);
      gv.addColorStop(0, `rgba(255,255,255,0)`);
      gv.addColorStop(0.3, `rgba(255,255,255,${alpha})`);
      gv.addColorStop(0.7, `rgba(255,255,255,${alpha})`);
      gv.addColorStop(1, `rgba(255,255,255,0)`);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.strokeStyle = gv;
      ctx.lineWidth = rong * s;
      ctx.stroke();
    };
    veVet(44, 140, 44, H - 130, 16, 0.32);
    veVet(W - 42, 170, W - 42, 300, 8, 0.25);
  }

  function veMotVien(b, r, co, alpha) {
    if (alpha <= 0 || co <= 0.02) return;
    ctx.globalAlpha = alpha;
    const d = r * 2 * co;
    if (b.img?.ok) {
      ctx.drawImage(b.img.img, b.x - d / 2, b.y - d / 2, d, d);
    } else {
      ctx.font = `${Math.round(d * 0.8)}px "Segoe UI Emoji", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("🎁", b.x, b.y + d * 0.04);
    }
  }

  // Quà treo trên cành: dây vàng + móc, đung đưa nhè nhẹ; vừa mọc thì bung
  // ra kèm lấp lánh, sắp rơi thì rung lắc.
  function sao4(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
  }
  function veTreo(b, r, k) {
    const c = b.cay;
    const bayGio = performance.now();
    const tuoi = (bayGio - c.sinh) / 1000;
    let co = 1;
    if (tuoi < 0.42) {
      const u = tuoi / 0.42;
      co = u < 0.7 ? (u / 0.7) * 1.18 : 1.18 - ((u - 0.7) / 0.3) * 0.18;
    }
    let goc = Math.sin((bayGio / 1000) * 1.7 + c.pha) * 0.07;
    if (c.rung) goc += Math.sin((bayGio - c.rung) * 0.045) * 0.32;
    const s = k.s;
    const day = 7 * s;
    const R = r * BONG_TO;
    const [mr, mg, mb] = c.mau || MAU_BONG[0];
    ctx.save();
    ctx.translate(b.x, b.y - R - day);
    ctx.rotate(goc);
    ctx.strokeStyle = "rgba(255,226,140,0.95)";
    ctx.lineWidth = Math.max(1, 1.1 * s);
    ctx.beginPath();
    ctx.moveTo(0, -1.5 * s);
    ctx.lineTo(0, day);
    ctx.stroke();
    ctx.translate(0, day + R);
    if (co > 0.05) {
      const RR = Math.max(1, R * co);
      // Lòng bóng: kính trong pha màu, đậm dần ra mép (quà bên trong vẫn rõ).
      const lg = ctx.createRadialGradient(-RR * 0.25, -RR * 0.3, RR * 0.1, 0, 0, RR);
      lg.addColorStop(0, `rgba(255,255,255,0.10)`);
      lg.addColorStop(0.7, `rgba(${mr},${mg},${mb},0.16)`);
      lg.addColorStop(1, `rgba(${mr},${mg},${mb},0.50)`);
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(0, 0, RR, 0, Math.PI * 2);
      ctx.fill();
      const d = r * 2 * co * 0.94;
      if (b.img?.ok) ctx.drawImage(b.img.img, -d / 2, -d / 2, d, d);
      else {
        ctx.font = `${Math.round(d * 0.8)}px "Segoe UI Emoji", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("\u{1F381}", 0, d * 0.04);
      }
      // Vỏ bóng: viền trắng sáng + viền màu, vệt bóng lớn trên trái, đốm nhỏ dưới phải.
      ctx.lineWidth = Math.max(1, 1.6 * s);
      ctx.strokeStyle = `rgba(${mr},${mg},${mb},0.95)`;
      ctx.beginPath();
      ctx.arc(0, 0, RR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = Math.max(1, 1 * s);
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, RR - 1.4 * s), Math.PI * 0.95, Math.PI * 1.6);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.78)";
      ctx.beginPath();
      ctx.ellipse(-RR * 0.42, -RR * 0.45, RR * 0.26, RR * 0.12, -0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(RR * 0.5, RR * 0.42, RR * 0.07, 0, Math.PI * 2);
      ctx.fill();
      // Lấp lánh nhấp nháy trên vỏ bóng.
      const nhay = 0.5 + 0.5 * Math.sin((bayGio / 1000) * 3.3 + c.pha * 3);
      ctx.globalAlpha = 0.3 + 0.7 * nhay;
      ctx.fillStyle = "#fffbe6";
      const gl = c.pha + (bayGio / 1000) * 0.4;
      sao4(Math.cos(gl) * RR * 0.86, Math.sin(gl) * RR * 0.86, (2.2 + 2.6 * nhay) * s);
      ctx.globalAlpha = 1;
      // Nắp vàng + nơ đỏ nhỏ trên đỉnh bóng.
      const nw = Math.max(5 * s, RR * 0.42);
      const nh = Math.max(3 * s, RR * 0.16);
      const ng = ctx.createLinearGradient(-nw / 2, 0, nw / 2, 0);
      ng.addColorStop(0, "#b8860b");
      ng.addColorStop(0.5, "#ffe28a");
      ng.addColorStop(1, "#c8901a");
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-nw / 2, -RR - nh * 0.6, nw, nh, nh * 0.35) : ctx.rect(-nw / 2, -RR - nh * 0.6, nw, nh);
      ctx.fill();
      ctx.fillStyle = "#e0263a";
      const ny = -RR - nh * 0.6;
      const nb = Math.max(2.4 * s, nw * 0.32);
      ctx.beginPath();
      ctx.moveTo(0, ny);
      ctx.lineTo(-nb, ny - nb * 0.55);
      ctx.lineTo(-nb, ny + nb * 0.35);
      ctx.closePath();
      ctx.moveTo(0, ny);
      ctx.lineTo(nb, ny - nb * 0.55);
      ctx.lineTo(nb, ny + nb * 0.35);
      ctx.closePath();
      ctx.fill();
    }
    if (tuoi < 0.7) {
      const a = 1 - tuoi / 0.7;
      ctx.globalAlpha = a;
      ctx.fillStyle = "#fff6c2";
      for (let i = 0; i < 8; i++) {
        const g = (i / 8) * Math.PI * 2 + c.pha;
        const xa = R + tuoi * 46 * s;
        sao4(Math.cos(g) * xa, Math.sin(g) * xa, (3 + 3 * a) * s);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // Bóng vỡ: vòng kính nở ra mờ dần + mảnh lấp lánh văng ra, ~0,35 giây.
  function veVo(b, r, k) {
    const u = (performance.now() - b.vo.luc) / 350;
    if (u >= 1) {
      delete b.vo;
      return;
    }
    const [mr, mg, mb] = b.vo.mau || MAU_BONG[0];
    const R = r * BONG_TO * (1 + u * 0.7);
    ctx.save();
    ctx.globalAlpha = 1 - u;
    ctx.lineWidth = Math.max(1, 2 * k.s * (1 - u));
    ctx.strokeStyle = `rgb(${mr},${mg},${mb})`;
    ctx.beginPath();
    ctx.arc(b.x, b.y, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#fffbe6";
    for (let i = 0; i < 7; i++) {
      const g = (i / 7) * Math.PI * 2 + b.br;
      sao4(b.x + Math.cos(g) * R * 1.1, b.y + Math.sin(g) * R * 1.1, (3.5 * (1 - u) + 1) * k.s);
    }
    ctx.restore();
  }

  function veVien(k) {
    for (const b of vien) {
      // Viên đang được thú cưng kéo lên hoặc thả trả từ thú thần sẽ vẽ ở lớp trên
      // cùng (veKeoThaTroChoi) để không bị bảng tên của hủ 3D che khuất.
      if ((b.keoTrom && b.keoTrom.tienDo > 0) || b.bayCuu) continue;
      const r = b.br * k.s;
      if (b.cay) {
        veTreo(b, r, k);
        continue;
      }
      let co = 1;
      if (b.treo > 0) {
        const t = 1 - b.treo / 0.24; // nở ra rồi rơi
        co = t < 0.8 ? t * 1.25 * 1.08 : 1.08 - (t - 0.8) * 0.4;
      }
      const alpha = b.mo ? Math.max(0, 1 - b.mo / 0.6) : 1;
      veMotVien(b, r, co, alpha);
      if (b.vo) veVo(b, r, k);
    }
    ctx.globalAlpha = 1;
  }

  // Viên quà đang bị gắp lên / đang rơi từ máy bay xuống: vẽ ở lớp trên cùng
  // (không bị bảng tên hủ 3D che). Dây gắp, đầu gắp, máy bay là DOM của
  // hu-tro-choi.js nằm trên canvas — viên bị gắp lọt giữa các càng.
  function veKeoThaTroChoi(k) {
    ctx.save();
    for (const b of vien) {
      const r = b.br * k.s;
      if (b.keoTrom && b.keoTrom.tienDo > 0) {
        veMotVien(b, r, 1.04, 1);
      } else if (b.bayCuu && b.bayCuu.tienDo >= 0) {
        const t = b.bayCuu.tienDo;
        // Bung ra khỏi cửa hàng rồi rơi.
        const co = t < 0.2 ? 0.5 + (t / 0.2) * 0.58 : 1.08 - ((t - 0.2) / 0.8) * 0.08;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * co * 1.05, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(254, 240, 138, 0.85)";
        ctx.lineWidth = 2 * k.s;
        ctx.stroke();
        veMotVien(b, r, co, 1);
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function coCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(innerWidth * dpr);
    const h = Math.round(innerHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      yenKhung = 0;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ---------- Vòng lặp ----------
  let lanTruoc = performance.now();
  let lanVeCay = 0;
  let tichLuy = 0;
  function khung(bayGio) {
    requestAnimationFrame(khung);
    const troiQua = Math.min(0.1, (bayGio - lanTruoc) / 1000);
    lanTruoc = bayGio;
    if (!hien) return;
    const k = docKhung();
    if (!k) return;
    theoHu(k);
    khungCu = k;

    // Thả viên đang chờ, đều tay: combo 40 viên rơi thành dòng chứ không cục.
    henTha -= troiQua;
    while (hangCho.length && henTha <= 0) {
      const v = hangCho.shift();
      tha(k, v, v.nhanh);
      henTha += v.nhanh ? 0.008 : 0.055;
    }
    if (henTha < 0) henTha = 0;

    let dong = 0;
    tichLuy += troiQua;
    let soBuoc = 0;
    while (tichLuy >= DT && soBuoc < 3) {
      // Cây thông: còn quà treo thì vẫn phải bước để đếm giờ rơi khỏi cành.
      if (yenKhung < 90 || hangCho.length || (hinh.noel && vien.some((b) => b.cay))) dong = Math.max(dong, buoc(k));
      tichLuy -= DT;
      soBuoc++;
    }
    if (tichLuy > DT) tichLuy = 0;
    // Đứng yên hẳn một lúc thì thôi tính, thôi vẽ — đỡ CPU cho OBS.
    yenKhung = dong < 0.04 && !hangCho.length ? yenKhung + 1 : 0;
    if (laCayVe() && CT) {
      // Cây thông luôn có đèn nháy + tuyết rơi: vẽ đều ~30 khung/giây.
      if (bayGio - lanVeCay < 30) return;
      lanVeCay = bayGio;
      const t = bayGio / 1000;
      coCanvas();
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      CT.veSau(ctx, k, t);
      CT.veCay(ctx, k);
      CT.veDen(ctx, k, t);
      if (cfg?.trangTriNoel !== false) CT.veTrangTri(ctx, k, t);
      veVien(k);
      CT.veTuyet(ctx, k, t);
      veKeoThaTroChoi(k);
      return;
    }
    if (yenKhung > 91) return;

    coCanvas();
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    veHuSau(k);
    veVien(k);
    veHuTruoc(k);
    veKeoThaTroChoi(k);
  }
  requestAnimationFrame(khung);

  // ---------- Thanh báo ----------
  const tbHang = [];
  let tbDang = null;
  let tbHen = null;

  // Ảnh đại diện (hoặc chữ cái đầu khi không có ảnh) trong một khung: khung
  // vàng / bạc / đồng nếu người đó đang đứng top 1 / 2 / 3 của phiên.
  function datAnh(khung, img, url, ten) {
    khung.dataset.chu = (String(ten || "?").trim()[0] || "?").toUpperCase();
    khung.classList.toggle("khong-anh", !url);
    if (url) {
      if (img.getAttribute("src") !== url) img.src = url;
      img.onerror = () => khung.classList.add("khong-anh");
    } else img.removeAttribute("src");
  }

  function tbVe(mon) {
    tb.ten.textContent = mon.nguoi || "Ai đó";
    tb.qua.textContent = mon.ten || "quà";
    tb.so.textContent = "×" + Number(mon.soLuong || 1).toLocaleString("vi-VN");
    datAnh(tb.avaKhung, tb.ava, mon.avatar, mon.nguoi);
    tb.avaKhung.className = "hu-tb-ava-khung" + (mon.hang ? " hang-" + mon.hang : "") + (tb.avaKhung.classList.contains("khong-anh") ? " khong-anh" : "");
    tb.hang.textContent = mon.hang ? String(mon.hang) : "";
    if (mon.anh) {
      tb.anh.src = mon.anh;
      tb.anh.hidden = false;
    } else tb.anh.hidden = true;
  }

  function tbChayVach(giay) {
    tb.el.style.setProperty("--tb-giay", `${giay}s`);
    tb.el.classList.remove("chay-vach");
    void tb.el.offsetWidth;
    tb.el.classList.add("chay-vach");
  }

  function tbTiep() {
    clearTimeout(tbHen);
    const mon = tbHang.shift();
    if (!mon) {
      tbDang = null;
      tb.el.classList.remove("hien");
      return;
    }
    tbDang = mon;
    tbVe(mon);
    tb.el.classList.remove("hien");
    void tb.el.offsetWidth;
    tb.el.classList.add("hien");
    // Hàng đợi dài thì mỗi dòng hiện ngắn lại, kẻo báo trễ cả phút sau.
    const giay = tbHang.length > 2 ? 1.5 : cfg?.thongBaoGiay || 4;
    tbChayVach(giay);
    tbHen = setTimeout(() => {
      tb.el.classList.remove("hien");
      tbHen = setTimeout(tbTiep, 320);
    }, giay * 1000);
  }

  function thongBao(mon) {
    if (!cfg?.thongBao) return;
    // Cùng người, cùng món, đang hiện: cộng dồn số và chạy lại vạch thời gian.
    if (tbDang && tbDang.nguoi === mon.nguoi && tbDang.ten === mon.ten && tb.el.classList.contains("hien")) {
      tbDang.soLuong = Number(tbDang.soLuong || 0) + Number(mon.soLuong || 1);
      tbVe(tbDang);
      tb.so.classList.remove("nay");
      void tb.so.offsetWidth;
      tb.so.classList.add("nay");
      clearTimeout(tbHen);
      const giay = cfg?.thongBaoGiay || 4;
      tbChayVach(giay);
      tbHen = setTimeout(() => {
        tb.el.classList.remove("hien");
        tbHen = setTimeout(tbTiep, 320);
      }, giay * 1000);
      return;
    }
    tbHang.push({ ...mon });
    if (tbHang.length > 8) tbHang.shift();
    if (!tbDang) tbTiep();
  }

  // ---------- Top 3 người tặng ----------
  //
  // Khung vàng–ruby / bạc–sapphire / đồng–amber chuyển động (top-frames/, 29-09-
  // 2026): adapter chỉ thêm một canvas vào mỗi .hu-top-khung, ảnh + tên vẫn là
  // của veTop() bên dưới. Gắn ĐÚNG MỘT lần; ảnh khung tải lỗi thì adapter tự gỡ
  // và hàng top quay về khung tròn cũ.
  const khungTop = window.GumballZTopFrames?.attach({ root: topEl, effects: true });
  khungTop?.ready.catch(() => {});
  let topCu = [];
  const TOP_MAU = [
    { hang: 1, ten: "Top 1", avatar: null, giaTri: 1200, soQua: 12 },
    { hang: 2, ten: "Top 2", avatar: null, giaTri: 650, soQua: 30 },
    { hang: 3, ten: "Top 3", avatar: null, giaTri: 199, soQua: 5 },
  ];
  const so = (n) => Number(n || 0).toLocaleString("vi-VN");
  function veTop(top) {
    if (Array.isArray(top)) topCu = top;
    const coThat = topCu.length > 0;
    // Khung kéo thả chưa có ai tặng: hiện ba chỗ mẫu để thấy mà căn.
    const tatCa = coThat ? topCu : CHE_DO_CHINH ? TOP_MAU : [];
    veChay(tatCa, !coThat);
    // Hàng ảnh trong hủ chỉ ba bậc; server gửi tới mười cho dòng chạy ở đáy.
    const ds = tatCa.filter((t) => t.hang <= 3);
    topEl.hidden = !cfg?.top || !ds.length;
    topEl.classList.toggle("mau", !coThat);
    for (const o of topEl.querySelectorAll(".hu-top-o")) {
      const hang = Number(o.dataset.hang);
      const n = ds.find((t) => t.hang === hang);
      o.hidden = !n;
      if (!n) continue;
      const tenEl = o.querySelector(".hu-top-ten");
      // Người mới vào đúng bậc này: nảy lên một cái.
      if (tenEl.textContent && tenEl.textContent !== n.ten) {
        o.classList.remove("moi");
        void o.offsetWidth;
        o.classList.add("moi");
      }
      tenEl.textContent = n.ten;
      // Số xu người đó đã tặng trong phiên, nhỏ dưới tên, kèm đồng xu vàng
      // (04-10-2026 — thay cho "×N" số món, theo yêu cầu chủ).
      o.querySelector(".hu-top-so").innerHTML = n.giaTri ? so(n.giaTri) + DONG_XU : "";
      datAnh(o.querySelector(".hu-top-khung"), o.querySelector("img"), n.avatar, n.ten);
    }
    apTop();
  }

  // ---------- Dòng chạy ở đáy hủ: top 1 → top 10 ----------
  //
  // Mỗi dòng một người: hạng, tên, số xu đã tặng trong phiên. Đi lần lượt từ
  // top 1 tới người cuối (tối đa 10) rồi quay lại từ đầu (03-10-2026, theo yêu
  // cầu chủ). Bảng đổi giữa chừng thì dòng kế tiếp đọc bảng mới — không nhảy
  // về đầu mỗi lần có quà, kẻo phòng đông chỉ thấy mãi top 1.
  const CHAY_GIAY = 3.2;
  // Đồng xu vàng thay cho chữ "xu" (04-10-2026, theo yêu cầu chủ).
  const DONG_XU =
    '<svg class="hu-xu" viewBox="0 0 24 24" aria-hidden="true">' +
    '<defs><radialGradient id="hu-xu-mau" cx="35%" cy="30%" r="75%">' +
    '<stop offset="0" stop-color="#fff4b8"/><stop offset=".45" stop-color="#ffd23f"/><stop offset="1" stop-color="#d98a00"/>' +
    "</radialGradient></defs>" +
    '<circle cx="12" cy="12" r="11" fill="url(#hu-xu-mau)" stroke="#a86200" stroke-width="1.2"/>' +
    '<circle cx="12" cy="12" r="7.6" fill="none" stroke="#b86e00" stroke-width="1.1" opacity=".75"/>' +
    '<path d="M12 7.2l1.4 3 3.2.4-2.3 2.2.6 3.2-2.9-1.6-2.9 1.6.6-3.2-2.3-2.2 3.2-.4z" fill="#c27400" opacity=".85"/>' +
    "</svg>";
  let chayDs = [];
  let chayI = -1;
  let chayHen = null;
  let chayKhoa = "";
  function veChay(ds, mau) {
    chayDs = ds;
    const tat = !cfg?.top || !ds.length;
    chayEl.hidden = tat;
    chayEl.classList.toggle("mau", Boolean(mau));
    if (tat) {
      clearTimeout(chayHen);
      chayHen = null;
      chayI = -1;
      chayKhoa = "";
      return;
    }
    // Đang chiếu người nào thì cập nhật số của chính người đó tại chỗ.
    const dang = chayDs[chayI];
    if (dang && chayKhoa === dang.ten) veDongChay(dang, false);
    if (!chayHen) chayTiep();
  }
  function veDongChay(n, moi) {
    chayKhoa = n.ten;
    const huy = n.hang === 1 ? "🥇" : n.hang === 2 ? "🥈" : n.hang === 3 ? "🥉" : "";
    const html =
      `<span class="hu-chay-hang hang-${n.hang}">${huy || "#" + n.hang}</span>` +
      `<span class="hu-chay-ten"></span>` +
      `<span class="hu-chay-xu">${so(n.giaTri)}${DONG_XU}</span>`;
    chayDong.innerHTML = html;
    chayDong.querySelector(".hu-chay-ten").textContent = n.ten;
    if (moi) {
      chayDong.classList.remove("vao");
      void chayDong.offsetWidth;
      chayDong.classList.add("vao");
    }
  }
  function chayTiep() {
    clearTimeout(chayHen);
    chayHen = null;
    if (!chayDs.length) return;
    chayI = chayI + 1 >= chayDs.length ? 0 : chayI + 1;
    veDongChay(chayDs[chayI], true);
    chayHen = setTimeout(chayTiep, CHAY_GIAY * 1000);
  }

  // ---------- Nhận từ server ----------
  let huDu = [];
  const tuiBiTromClient = []; // nhớ chính xác những viên đã bị kéo khỏi hủ trên màn hình

  function nhanMon(mon) {
    if (Array.isArray(mon.top)) veTop(mon.top);
    if (!hien) return;
    const br = banKinhGoc(mon.kimCuong);
    for (let i = 0; i < (mon.vien || 1); i++) {
      hangCho.push({ br, url: mon.anh, k: mon.kimCuong, ten: mon.ten || "" });
      // Nhớ như danh sách của server ({a, k}): đổi hủ / đổi cỡ quà thì dựng lại
      // đủ cả những viên vừa nhận, không chỉ bản "hu-qua-du" lúc mở trang.
      huDu.push({ a: mon.anh, k: mon.kimCuong });
    }
    const toiDa = cfg?.toiDa || 10000;
    if (huDu.length > toiDa) huDu.splice(0, huDu.length - toiDa);
    thongBao(mon);
  }

  // Cả hủ (mở trang, nối lại, đổ hủ): thay sạch rồi cho viên rơi nhanh vào lại.
  function nhanDu(du) {
    huDu = Array.isArray(du?.vien) ? du.vien : [];
    if (Array.isArray(du?.top)) veTop(du.top);
    // Khiên đã bỏ (27-10-2026): nhãn "Đã bị trộm mất … xu" trên hủ.
    if (du?.xuBiTrom != null) window.HuTroChoi?.capNhatMatXu?.(du.xuBiTrom);
    if (du?.vien && du.vien.length === 0) tuiBiTromClient.length = 0;
    vien.length = 0;
    hangCho.length = 0;
    // Cây thông: treo lại từ món MỚI nhất cho tới khi cây đầy, món cũ hơn nằm dưới chân cây.
    const ds = hinh.noel ? [...huDu].reverse() : huDu;
    ds.forEach((v) => hangCho.push({ br: banKinhGoc(v.k), url: v.a, k: v.k, nhanh: true, taiLai: hinh.noel }));
    yenKhung = 0;
  }

  // Chọn `soLuong` phần tử từ mảng `ungVien` theo trọng số giá trị (k + 2)^muTrongSo
  function chonTheoTrongSo(ungVien, soLuong, muTrongSo = 0) {
    const con = [...ungVien];
    const kq = [];
    const n = Math.min(con.length, Math.max(0, soLuong));
    for (let buoc = 0; buoc < n && con.length > 0; buoc++) {
      let tongW = 0;
      const ws = con.map((b) => {
        const w = Math.max(1e-6, Math.pow(Math.max(1, Number(b.k) || 1) + 2, muTrongSo));
        tongW += w;
        return w;
      });
      let r = Math.random() * tongW;
      let idx = con.length - 1;
      for (let i = 0; i < con.length; i++) {
        r -= ws[i];
        if (r <= 0) {
          idx = i;
          break;
        }
      }
      const [picked] = con.splice(idx, 1);
      kq.push(picked);
    }
    return kq;
  }

  // Trò chơi Đạo Chích & Thiên Thần Hộ Mệnh:
  // - Phe Trộm: phóng dây móc / nam châm / tia UFO xuống lòng hủ, kéo thẳng chính viên quà
  //   đang nằm trong hủ bay lên người con vật rồi thu nhỏ biến mất vào con vật.
  // - Phe Giải Cứu: phóng chính viên quà đã bị trộm từ trong người thú thần bay thẳng vào
  //   miệng hủ và rơi tự nhiên xuống đống quà.
  function nhanTroChoi(tc) {
    if (!tc) return;
    if (Array.isArray(tc.top)) veTop(tc.top);

    const dsTacDong = Array.isArray(tc.vienTacDong) ? tc.vienTacDong : [];
    const cap = Math.max(1, Math.min(4, Number(tc.cap) || 1));
    const [charLX, charLY] = window.HuTroChoi?.toaDoNhanVat(tc) || (tc.phe === "cuu" ? [112, 118] : [328, 118]);
    let soThucTe = dsTacDong.length;
    // Gắn với sân khấu hu-tro-choi.js (27-10-2026): đích gắp + các lời gọi đúng lúc.
    const dk = {};

    if (tc.phe === "trom" && tc.ketQua === "thanh-cong") {
      const k = docKhung();
      // Nếu người dùng bấm "Thử…" khi hủ trên màn hình đang hoàn toàn trống, đặt sẵn vài viên
      // trong lòng hủ ngay lập tức để thấy rõ dây câu kéo món quà từ trong hủ lên người con vật.
      let ungVien = vien.filter((b) => !b.mo && !b.keoTrom && !b.bayCuu);
      // Cây thông: gắp thẳng quà đang treo trên cành (còn thì ưu tiên).
      if (hinh.noel && ungVien.some((b) => b.cay)) ungVien = ungVien.filter((b) => b.cay);
      if (ungVien.length === 0 && k && dsTacDong.length > 0) {
        const mauGieo = dsTacDong.length >= 2 ? dsTacDong : [
          ...dsTacDong,
          { a: "https://p16-webcast.tiktokcdn.com/img/alisg/webcast-sg/0f158a08f7886189cdabf496e8a07c21~tplv-obj.webp", k: 99 },
          { a: "https://p16-webcast.tiktokcdn.com/img/maliva/webcast-va/148eef0884fdb12058d1c6897d1e02b9~tplv-obj.webp", k: 299 },
        ];
        mauGieo.forEach((m, i) => {
          const goc = banKinhGoc(m.k || 1);
          const br = brTheoHu(goc, k);
          const lx = hinh.giua + ((i % 3) - 1) * 34;
          const ly = hinh.h - 90 - Math.floor(i / 3) * 38;
          const [sx, sy] = raManHinh(k, lx, ly);
          vien.push({
            x: sx,
            y: sy,
            px: sx,
            py: sy,
            br,
            goc,
            url: m.a || null,
            k: Math.max(1, Number(m.k) || 1),
            img: layAnh(m.a),
            treo: 0,
            mo: 0,
            trong: true,
            bay: false,
          });
        });
        ungVien = vien.filter((b) => !b.mo && !b.keoTrom && !b.bayCuu);
      }

      const soCanKeo = Math.min(ungVien.length, Math.max(1, dsTacDong.length || tc.mucTieu || 1));
      const daChon = [];
      const conLai = [...ungVien];

      // Ưu tiên khớp đúng món quà server đã chọn; nếu trên màn hình là quà thả thử khác thì
      // chọn trực tiếp viên đang nằm trong hủ theo đúng trọng số xác suất của bậc thú cưng.
      for (const m of dsTacDong) {
        if (daChon.length >= soCanKeo) break;
        const iKhop = conLai.findIndex((b) => b.url && m.a && b.url === m.a);
        if (iKhop !== -1) {
          daChon.push(conLai.splice(iKhop, 1)[0]);
        }
      }
      if (daChon.length < soCanKeo && conLai.length > 0) {
        const them = chonTheoTrongSo(conLai, soCanKeo - daChon.length, tc.muTrongSo ?? 0);
        daChon.push(...them);
      }

      soThucTe = daChon.length;
      // Đầu gắp phóng tới giữa cụm quà được chọn; các viên ôm quanh đầu gắp.
      let cx = 0;
      let cy = 0;
      for (const b of daChon) {
        cx += k ? (b.x - k.ox) / k.s : hinh.giua;
        cy += k ? (b.y - k.oy) / k.s : hinh.h * 0.7;
      }
      const n = Math.max(1, daChon.length);
      dk.gap = { lx: cx / n, ly: cy / n, yMieng: hinh.yMieng };
      daChon.forEach((b, idx) => {
        const iHu = huDu.findIndex((x) => x.a === b.url);
        if (iHu !== -1) huDu.splice(iHu, 1);
        else if (huDu.length > 0) huDu.pop();

        tuiBiTromClient.push({ url: b.url, k: b.k || 1, ten: b.ten || "" });
        const g = idx * 2.4;
        const rr = idx ? 9 + Math.sqrt(idx) * 5 : 0;
        delete b.cay;
        b.keoTrom = { cap, dangKeo: false, offX: Math.cos(g) * rr, offY: Math.sin(g) * rr * 0.6, tuX: b.x, tuY: b.y, tienDo: 0 };
      });
      dk.khiKep = () => {
        const bayGio = performance.now();
        for (const b of daChon) {
          if (!b.keoTrom || b.keoTrom.dangKeo) continue;
          Object.assign(b.keoTrom, { dangKeo: true, batDau: bayGio, tuX: b.x, tuY: b.y });
        }
        yenKhung = 0;
      };
      dk.khiVao = () => {
        for (const b of daChon) b.daBiAn = true;
        yenKhung = 0;
      };
      dk.boQua = () => dk.khiVao();
      yenKhung = 0;
    } else if (tc.phe === "cuu" && (tc.ketQua === "thanh-cong" || tc.ketQua === "ban-phuoc")) {
      const soCanCuu = Math.max(1, dsTacDong.length || tc.mucTieu || 1);
      const dsTra = [];
      if (tuiBiTromClient.length > 0) {
        const chonTuTui = chonTheoTrongSo(tuiBiTromClient, soCanCuu, tc.muTrongSo ?? 0.5);
        for (const item of chonTuTui) {
          const iTui = tuiBiTromClient.indexOf(item);
          if (iTui !== -1) tuiBiTromClient.splice(iTui, 1);
          dsTra.push({ a: item.url, k: item.k });
        }
      }
      for (const m of dsTacDong) {
        if (dsTra.length >= soCanCuu) break;
        dsTra.push({ a: m.a || tc.anhQua, k: m.k || 1 });
      }

      soThucTe = dsTra.length;
      const k = docKhung();
      const traVien = [];
      dsTra.forEach((v) => {
        const url = v.a || tc.anhQua || null;
        const kc = Math.max(1, Number(v.k) || 1);
        const goc = banKinhGoc(kc);
        if (k && hien) {
          const br = brTheoHu(goc, k);
          const [tuX, tuY] = raManHinh(k, charLX, charLY);
          const choCay = hinh.noel ? chonCho(br) : null;
          const denLX = choCay ? choCay.x : hinh.giua + (Math.random() * 2 - 1) * Math.max(6, Math.min(44, hinh.nuaMieng - br));
          const denLY = choCay ? choCay.y : hinh.yMieng + 14;
          const vn = {
            x: tuX,
            y: tuY,
            px: tuX,
            py: tuY,
            br,
            goc,
            url,
            k: kc,
            img: layAnh(url),
            treo: 0,
            mo: 0,
            trong: false,
            bay: true,
            // Ẩn, chờ máy bay bay tới chỗ thả (khiTha).
            bayCuu: { cap, cho: true, batDau: 0, thoiLuong: 520, charLX, charLY, denLX, denLY, tienDo: -1 },
          };
          vien.push(vn);
          traVien.push(vn);
        }
        huDu.push({ a: url, k: kc });
      });
      const toiDa = cfg?.toiDa || 10000;
      if (huDu.length > toiDa) huDu.splice(0, huDu.length - toiDa);
      dk.soTha = traVien.length;
      dk.khiTha = (i, [lx, ly]) => {
        const vn = traVien[i];
        if (!vn?.bayCuu?.cho) return;
        // Máy bay giờ là khối riêng, có thể ở xa hủ: rơi lâu hơn khi rơi xa hơn.
        const xa = Math.hypot(vn.bayCuu.denLX - lx, vn.bayCuu.denLY - ly);
        const thoiLuong = Math.max(450, Math.min(1400, 300 + xa * 1.1));
        Object.assign(vn.bayCuu, { cho: false, charLX: lx, charLY: ly, batDau: performance.now(), thoiLuong });
        yenKhung = 0;
      };
      dk.boQua = () => traVien.forEach((_, i) => dk.khiTha(i, [hinh.giua, -20]));
      yenKhung = 0;
    }

    // Không có sân khấu để diễn (trang ẩn / thiếu hu-tro-choi.js): xả quà ngay,
    // đừng để viên quà đứng chờ một đầu gắp / máy bay không bao giờ tới.
    if (!hien || !window.HuTroChoi?.dien) {
      dk.boQua?.();
      if (!hien) return;
    }

    // Hiện thanh báo trên miệng hủ kèm danh hiệu nhân vật
    const soM = Math.max(1, soThucTe || tc.soLuong || 1);
    const nhanTb =
      tc.phe === "trom"
        ? tc.ketQua === "thanh-cong"
          ? `${tc.danhHieu} · Kéo trộm ${soM} quà`
          : tc.ketQua === "qua-nang"
          ? `${tc.danhHieu} · Quà quá nặng!`
          : `${tc.danhHieu} · Trượt tay!`
        : tc.ketQua === "ban-phuoc"
        ? `${tc.danhHieu} · Thả tặng ${soM} quà`
        : `${tc.danhHieu} · Trả lại ${soM} quà`;
    thongBao({
      nguoi: tc.nguoi,
      avatar: tc.avatar,
      ten: nhanTb,
      anh: tc.anhQua,
      soLuong: soM,
      hang: null,
    });

    window.HuTroChoi?.dien({ ...tc, soThucTe, ...dk });
  }

  socket.on("hu-qua", nhanMon);
  socket.on("hu-qua-du", nhanDu);
  socket.on("hu-tro-choi", nhanTroChoi);

  // Khung kéo thả: thanh báo giữ sẵn một dòng mẫu (mờ, xem lop-phu.css) để
  // người dùng thấy nó chiếm chỗ nào mà căn.
  if (CHE_DO_CHINH) tbVe({ nguoi: "Fan GumballZ", ten: "Hoa hồng", soLuong: 5, avatar: null, anh: null, hang: 1 });

  const KET_THUC = new Set(["idle", "disconnected", "error"]);
  socket.on("connection-status", (st) => {
    const s = st?.status;
    if (s === "connected") live = true;
    else if (KET_THUC.has(s)) live = false;
    else return;
    apHien();
  });

  // ---------- Đổi hủ (classic ↔ 3D) ----------
  //
  // Hộp #hu-than đổi 440×560 ↔ 440×440 theo data-skin của #khoi-hu (CSS), nên
  // đổi hình là dựng lại cả hủ từ danh sách viên đã nhớ (như lúc đổi cỡ quà):
  // chỗ nằm của viên trong hủ cũ không có nghĩa gì trong hủ mới.
  let riengDang = "";
  function apHinh() {
    const moi = skinNenVe();
    const shape=moi==='custom'?window.GumballZJar3D?.customGeometry():null;
    // Cây riêng đổi sang ảnh khác: chỗ treo đổi theo → dựng lại cây.
    const riengMoi = moi === "noel-rieng" ? cfg.anhRieng : "";
    if (moi === skinVe && (!shape||shape===hinh) && riengMoi === riengDang) return;
    skinVe = moi;
    riengDang = riengMoi;
    hinh = shape || HINH[moi];
    CT?.dung(moi === "noel-rieng");
    if (moi === "classic") delete khoiEl.dataset.skin;
    // Cây riêng dùng chung CSS của cây mặc định (hộp 440×660, Top treo trên cây).
    else khoiEl.dataset.skin = moi === "noel-rieng" ? "noel" : moi;
    khungCu = null;
    nhanDu({ vien: huDu });
    apTen();
    apTop();
  }

  function apTop() {
    if (laCayVe()) {
      // Cây thông: Top 1–3 treo như ba quả châu lớn trên cây (CSS data-layout="noel").
      topEl.dataset.layout = "noel";
      topEl.style.removeProperty("top");
      topEl.style.removeProperty("left");
      topEl.style.removeProperty("--hu-top-scale");
      return;
    }
    if(skinVe==='classic'||!window.GumballZJarTopLayout){delete topEl.dataset.layout;topEl.style.removeProperty('top');topEl.style.removeProperty('left');topEl.style.removeProperty('--hu-top-scale');return;}
    const layout=window.GumballZJarTopLayout.plan(hinh,skinVe,topEl.offsetHeight||176,cfg?.anhRieng);
    topEl.dataset.layout=layout.profile||'';
    topEl.style.top=layout.top+'px';
    topEl.style.left=layout.left+'%';
    topEl.style.setProperty('--hu-top-scale',String(layout.scale));
  }
  new ResizeObserver(apTop).observe(topEl);

  // ---------- Chữ trên hủ ----------
  //
  // Nguồn tên luôn là cfg.tieuDe (không bao giờ đọc ngược textContent: chữ nổi
  // 3D là nhiều lớp SVG lặp lại cùng một chuỗi).
  //   • Hủ 3D: GumballZJar3D.styleTitle đặt chữ vào bảng tên của PNG (vị trí theo
  //     từng hủ) và text-3d.js dựng chữ nổi nhiều lớp theo chất liệu hủ — pastel
  //     phồng, vàng kim, pha lê, kem viền vàng. Tên dài tự thu cho vừa bảng.
  //   • Classic: chữ nổi viền trên miệng hủ như xưa nay; coChu 54 (mặc định) =
  //     70px cũ, tên dài tự thu cho vừa 500px.
  // Đang bấm đúp sửa thì để yên (lop-phu.js thay chữ nổi bằng chữ thường để gõ,
  // sửa xong gọi apTen(tên mới)).
  const CO_CHU_GOC = 54;
  const doChu = document.createElement("canvas").getContext("2d");
  function apTen(tenMoi) {
    if (!cfg) return;
    // Hủ AI riêng / cây thông riêng: tên đã vẽ liền trong ảnh.
    if (skinVe === "custom" || skinVe === "noel-rieng") { tenEl.hidden = true; return; }
    tenEl.hidden = !cfg.tieuDe && !CHE_DO_CHINH;
    if (typeof tenMoi === "string") cfg = { ...cfg, tieuDe: tenMoi };
    if (tenEl.classList.contains("dang-sua-chu")) return;
    const ten = cfg.tieuDe || "";
    let mauRieng = /^#[0-9a-f]{6}$/i.test(cfg.mauChu || "") ? cfg.mauChu : "";
    // Băng rôn của cây thông màu kem: màu chữ mặc định (vàng kem) sẽ chìm mất,
    // nên coi như "theo hủ" (chữ đỏ kẹo).
    if (skinVe === "noel" && mauRieng.toLowerCase() === "#ffe0a0") mauRieng = "";
    if (skinVe !== "classic") {
      tenEl.style.removeProperty("--hu-ten-co");
      tenEl.style.removeProperty("--hu-ten-mau");
      tenEl.classList.add("jar-3d__title");
      window.GumballZJar3D.styleTitle(
        tenEl,
        {
          skin: skinVe,
          label: ten,
          fontSize: Number(cfg.coChu) || CO_CHU_GOC,
          color: mauRieng,
          depth: cfg.doNoiChu ?? 1,
          gloss: cfg.doBongChu ?? 0.8,
          font: cfg.kieuChu || "auto",
        },
        440
      );
      return;
    }
    // Classic: gỡ sạch dấu vết của chữ 3D (chỗ đứng, cỡ, SVG) rồi đặt chữ thường.
    if (tenEl.classList.contains("jar-3d__title")) {
      tenEl.classList.remove("jar-3d__title");
      tenEl.removeAttribute("style");
      delete tenEl.dataset.skin;
      delete tenEl.dataset.customColor;
    }
    if (tenEl.firstElementChild || tenEl.textContent !== ten) tenEl.textContent = ten;
    const muon = (70 * (Number(cfg.coChu) || CO_CHU_GOC)) / CO_CHU_GOC;
    let co = muon;
    if (doChu && ten) {
      doChu.font = `900 ${muon}px "Segoe UI Black", "Arial Rounded MT Bold", "Segoe UI", sans-serif`;
      const rong = doChu.measureText(ten).width + ten.length; // + letter-spacing 1px
      if (rong > 500) co = (500 * muon) / rong;
    }
    tenEl.style.setProperty("--hu-ten-co", co.toFixed(1) + "px");
    if (mauRieng) tenEl.style.setProperty("--hu-ten-mau", mauRieng);
    else tenEl.style.removeProperty("--hu-ten-mau");
  }

  // PNG của hủ đang chọn tải xong (thường chậm hơn cấu hình một nhịp): lúc đó
  // mới đổi sang hình 3D.
  addEventListener("gumballz-jar-3d-ready", (e) => {
    yenKhung = 0;
    if (e.detail?.skin === cfg?.skin || (cfg?.skin === "noel-rieng" && e.detail?.skin === "noel")) apHinh();
  });

  // ---------- Cấu hình ----------
  function apHien() {
    const truoc = hien;
    // Công tắc tắt: biến mất cả trong khung kéo thả (như mọi khối khác).
    // Trên sóng còn ẩn thêm khi chưa có quyền dùng hay chưa LIVE.
    hien = Boolean(khoiCfg?.hien) && (CHE_DO_CHINH || (duocDung && (cfg?.hienKhi !== "live" || live)));
    if (!hien) khoiEl.hidden = true;
    khoaEl.hidden = !(CHE_DO_CHINH && !duocDung);
    canvas.hidden = !hien;
    if (hien && !truoc) yenKhung = 0;
  }

  function ve(config, quyen) {
    const mauCu = cfg?.mau;
    const skinCu = cfg?.skin;
    const coCu = cfg?.coQua;
    const chenhCu = cfg?.chenh;
    cfg =config?.hu ? {...config.hu,skin:!config.hu.skin||config.hu.skin==="classic"?"cute":config.hu.skin} : null;
    khoiCfg = config?.khoi?.hu || null;
    duocDung = Boolean(quyen?.hu);
    if (!cfg) return;
    if (cfg.skin === "custom") window.GumballZJar3D?.setCustom(cfg.anhRieng);
    if (cfg.skin === "noel-rieng") CT?.datRieng(cfg.anhRieng);
    tenEl.hidden = !cfg.tieuDe && !CHE_DO_CHINH;
    khoiEl.dataset.mau = cfg.mau;
    khoiEl.dataset.top = cfg.top===false?'off':'on';
    apHinh();
    apTen();
    tb.el.hidden = !cfg.thongBao;
    veTop();
    // Đổi hệ số cỡ quà / độ chênh to nhỏ: tính lại cỡ mọi viên theo giá đã nhớ.
    if (coCu != null && (coCu !== cfg.coQua || chenhCu !== cfg.chenh)) nhanDu({ vien: huDu });
    if (mauCu !== cfg.mau || skinCu !== cfg.skin) yenKhung = 0;
    apHien();
  }

  // Khung xem trước bấm "Thả thử": vài món mẫu rơi vào (không lên server).
  function thu(mau) {
    const ds = Array.isArray(mau) && mau.length ? mau : [{ anh: null, k: 1, ten: "Hoa hồng" }];
    const nguoi = ["Fan GumballZ", "Only GumballZ", "GumballZ mãi đỉnh"];
    for (let lan = 0; lan < 3; lan++) {
      const g = ds[Math.floor(Math.random() * ds.length)];
      const so = [1, 5, 10][lan];
      const mon = { nguoi: nguoi[lan], ten: g.ten, anh: g.anh, avatar: null, soLuong: so, kimCuong: g.k, vien: so, hang: lan + 1 };
      setTimeout(() => {
        const br = banKinhGoc(mon.kimCuong);
        for (let i = 0; i < so; i++) {
          hangCho.push({ br, url: mon.anh, k: mon.kimCuong || 1, ten: mon.ten || "" });
          huDu.push({ a: mon.anh, k: mon.kimCuong || 1 });
        }
        thongBao(mon);
      }, lan * 700);
    }
  }

  // _vien / _hinh: chỉ để soi vật lý từ công cụ thử, trang không dùng.
  return { ve, thu, nhanDu, apTen, skinVe: () => skinVe, soVien: () => vien.length, _vien: vien, _hinh: () => hinh };
})();
