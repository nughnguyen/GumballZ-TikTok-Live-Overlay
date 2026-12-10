// Hủ quà kiểu "Cây thông Noel" (02-12-2026, chủ gửi video mẫu "hủ quà mùa Noel").
//
// Phần VẼ của cây — hu-qua.js lo quà (treo, rơi, chất đống). Hộp #hu-than của
// kiểu này là 440×660 (ảnh cây ChatGPT 1024×1536, jar-3d/assets/jar-noel.png).
// Mọi toạ độ dưới đây là đơn vị của hộp đó; so-do.js (sinh bởi
// tools/cay-thong-noel/xuat.py) giữ chỗ bóng đèn thật trong ảnh và các chỗ treo
// quà rải đều trong tán cây.
//
// Thứ tự vẽ mỗi khung (hu-qua.js gọi): veSau (hào quang sau sao + quầng ấm) →
// veCay (ảnh) → veDen (quầng đèn thật + dây đèn màu chạy đuổi) →
// veTrangTri (người tuyết, tuần lộc) → [quà] → veTuyet (lấp lánh quanh sao,
// tuyết rơi).
(function () {
  "use strict";
  const W = 440;
  const H = 660;
  const SO_DO = window.GumballZCayThongSoDo || { den: [], cho: [] };
  const goc = new URL(".", document.currentScript.src).href;
  const anh = (url, baoSan) => {
    const img = new Image();
    const a = { img, ok: false };
    // Gói vá ngầm chỉ mang được html/js/css/json/svg: máy nhận cây qua gói vá có
    // bản .svg (bọc ảnh gốc) thay cho .png/.webp — tải ảnh gốc hỏng thì thử .svg.
    img.onerror = () => {
      if (a.doiSvg || !/\.(png|webp)(\?|$)/i.test(img.src)) return;
      a.doiSvg = true;
      img.src = img.src.replace(/\.(png|webp)(\?|$)/i, ".svg$2");
    };
    img.onload = () => {
      a.ok = true;
      // hu-qua.js chỉ đổi sang cây khi ảnh cây đã tải (như các hủ 3D).
      if (baoSan) window.dispatchEvent(new CustomEvent("gumballz-jar-3d-ready", { detail: { skin: "noel" } }));
    };
    img.src = url;
    return a;
  };
  const CAY = anh(new URL("../jar-3d/assets/jar-noel.png", goc).href, true);

  // ---------- Cây thông riêng (skin "noel-rieng", 02-12-2026) ----------
  // Ảnh AI (web tools/cay-thong-ai) vẽ theo KHUÔN là chính cây mặc định, nên
  // tầng cành / chậu / Top 1–3 giữ nguyên toạ độ (KE, VUNG_TOP). Chỉ chỗ treo
  // quà đo lại: giữ chỗ mặc định nào còn nằm gọn trong phần đặc của ảnh mới
  // (vòng 11 đơn vị quanh chỗ treo đều đặc), và không xuống thấp quá tầng cành
  // dưới cùng — vùng đó giờ có chibi nhân vật. Bóng đèn thật của ảnh mặc định
  // không còn đúng chỗ → cây riêng chỉ có dây đèn màu tự vẽ.
  let rieng = null; // { url, a: { img, ok }, cho, ke }
  let dungRieng = false;
  function docAlpha(img) {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const x2 = c.getContext("2d", { willReadFrequently: true });
    x2.drawImage(img, 0, 0, W, H);
    const d = x2.getImageData(0, 0, W, H).data;
    return (x, y) => x >= 0 && y >= 0 && x < W && y < H && d[(Math.round(y) * W + Math.round(x)) * 4 + 3] > 200;
  }
  function doCho(dac) {
    return SO_DO.cho.filter(([x, y]) => {
      // Góc dưới trái là chibi (lệnh vẽ đặt nó ở x<0.30, đầu có thể chạm tầng cành cuối).
      if (y > 468 || (x < 150 && y > 380) || !dac(x, y)) return false;
      for (let i = 0; i < 8; i++) {
        const g = (i * Math.PI) / 4;
        if (!dac(x + Math.cos(g) * 11, y + Math.sin(g) * 11)) return false;
      }
      return true;
    });
  }
  // Mặt đáy dưới tán (03-12-2026): tên AI giờ là chữ KHỔNG LỒ đứng trước chậu,
  // chibi ngồi góc trái — kệ cố định của cây mặc định (miệng chậu, nóc hộp quà)
  // không còn đúng. Dò từng cột 10 đơn vị: điểm đặc đầu tiên dưới tầng cành cuối
  // (đỉnh chữ / chậu / chibi / tuyết) → nối thành kệ một chiều cho quà đáp lên.
  function doDay(dac) {
    const diem = [];
    for (let x = 4; x <= W - 4; x += 10) {
      let gap = null;
      for (let y = 492; y < H - 2; y++) {
        if (dac(x, y) && dac(x, y + 3) && dac(x, y + 6)) {
          gap = y;
          break;
        }
      }
      diem.push(gap == null ? null : [x, gap]);
    }
    const ds = [];
    for (let i = 0; i + 1 < diem.length; i++) {
      const a = diem[i];
      const b = diem[i + 1];
      if (a && b && Math.abs(a[1] - b[1]) < 70) ds.push([a[0], a[1], b[0], b[1]]);
    }
    return ds;
  }
  const KE_TANG = () => KE.slice(0, TANG.length * 2);
  function datRieng(url) {
    if (!url || rieng?.url === url) return;
    const a = { img: new Image(), ok: false };
    const r = { url, a, cho: [] };
    rieng = r;
    a.img.onload = () => {
      if (rieng !== r) return;
      try {
        const dac = docAlpha(a.img);
        r.cho = doCho(dac);
        const day = doDay(dac);
        r.ke = day.length >= 8 ? [...KE_TANG(), ...day] : KE;
      } catch (e) {
        console.warn("Không đo được cây riêng:", e);
        r.cho = SO_DO.cho.filter(([x, y]) => y <= 468 && !(x < 150 && y > 380));
        r.ke = KE;
      }
      a.ok = true;
      window.dispatchEvent(new CustomEvent("gumballz-jar-3d-ready", { detail: { skin: "noel-rieng" } }));
    };
    a.img.src = url;
  }
  const anhDang = () => (dungRieng && rieng?.a.ok ? rieng.a : CAY);
  const NGUOI_TUYET = anh(goc + "nguoi-tuyet.webp");
  const TUAN_LOC = anh(goc + "tuan-loc.webp");

  // Hình học cho hu-qua.js: không có thành hủ — quà treo trên cành rồi rơi,
  // va các "kệ cành" một chiều (KE) và đế tuyết, tràn ra đáy màn hình.
  const HINH = { w: W, h: H, thanh: [], giua: 220, nuaMieng: 70, yCo: 0, yMieng: 110, coVien: 0.85, noel: true };

  // Kệ một chiều [x1,y1,x2,y2]: mép dưới mỗi tầng cành (dốc ra ngoài như mái
  // nhà, quà rơi xuống thì nảy rồi lăn ra mép tầng, rớt xuống tầng dưới), rồi
  // miệng chậu, hai hộp quà và đế tuyết dưới chân cây.
  const KE = [];
  const TANG = [
    [115, 118, 168, 318, 168],
    [185, 88, 250, 354, 250],
    [262, 58, 333, 387, 333],
    [345, 18, 428, 424, 428],
    [440, 52, 486, 388, 486],
  ];
  for (const [dinh, xl, yl, xr, yr] of TANG) {
    KE.push([xl, yl, 220, dinh], [220, dinh, xr, yr]);
  }
  KE.push(
    [128, 505, 312, 505], // miệng chậu (khuất sau cành dưới cùng)
    [58, 548, 136, 546], // nóc hộp quà hồng
    [312, 562, 392, 558], // nóc hộp quà xanh
    [276, 586, 340, 584], // hộp quà vàng nhỏ
    [8, 650, 44, 626], [44, 626, 220, 632], [220, 632, 400, 626], [400, 626, 436, 650] // đế tuyết
  );

  // Dây đèn màu tự vẽ: võng từ mép trái sang mép phải ở bốn tầng.
  const MAU_DEN = [
    [255, 72, 92],
    [255, 205, 60],
    [80, 170, 255],
    [255, 120, 210],
    [90, 230, 140],
  ];
  const DAY = [
    [[140, 162], [222, 214], [306, 152]],
    [[104, 242], [226, 304], [348, 232]],
    [[72, 322], [220, 392], [380, 318]],
    [[42, 414], [226, 486], [408, 406]],
  ];
  const BONG = []; // { x, y, mau, i }
  DAY.forEach(([a, c, b], d) => {
    let truoc = null;
    let quang = 0;
    for (let s = 0; s <= 200; s++) {
      const t = s / 200;
      const x = (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0];
      const y = (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1];
      if (truoc) quang += Math.hypot(x - truoc[0], y - truoc[1]);
      truoc = [x, y];
      if (s === 0 || quang >= 21) {
        quang = 0;
        BONG.push({ x, y, mau: MAU_DEN[(BONG.length + d) % MAU_DEN.length], i: BONG.length });
      }
    }
  });

  // Tuyết rơi quanh cây (đơn vị hộp, vùng rộng hơn hộp một chút).
  const TUYET = [];
  for (let i = 0; i < 70; i++) {
    TUYET.push({ x: -90 + Math.random() * 620, y: -80 + Math.random() * 760, r: 1.2 + Math.random() * 3.2, vy: 18 + Math.random() * 30, pha: Math.random() * 6.3, bong: Math.random() < 0.22 });
  }
  let lanTuyet = 0;

  const P = (k, x, y) => [k.ox + x * k.s, k.oy + y * k.s];
  const mo = (t, pha, toc) => 0.5 + 0.5 * Math.sin(t * toc + pha);

  function veSau(ctx, k, t) {
    const s = k.s;
    // Quầng ấm sau tán cây, thở nhẹ.
    const [cx, cy] = P(k, 220, 330);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 300 * s);
    const a = 0.1 + 0.05 * mo(t, 0, 1.3);
    g.addColorStop(0, `rgba(255,214,140,${a})`);
    g.addColorStop(1, "rgba(255,214,140,0)");
    ctx.fillStyle = g;
    ctx.fillRect(cx - 300 * s, cy - 300 * s, 600 * s, 600 * s);
    // Hào quang xoay sau ngôi sao đỉnh.
    const [sx, sy] = P(k, 220, 47);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(t * 0.35);
    const R = (95 + 10 * mo(t, 1, 2.2)) * s;
    const gt = ctx.createRadialGradient(0, 0, 10 * s, 0, 0, R);
    gt.addColorStop(0, "rgba(255,236,150,0.75)");
    gt.addColorStop(0.45, "rgba(255,214,90,0.28)");
    gt.addColorStop(1, "rgba(255,200,60,0)");
    ctx.fillStyle = gt;
    for (let i = 0; i < 12; i++) {
      const g0 = (i / 12) * Math.PI * 2;
      const rong = i % 2 ? 0.09 : 0.15;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, i % 2 ? R * 0.72 : R, g0 - rong, g0 + rong);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function veCay(ctx, k) {
    const a = anhDang();
    if (!a.ok) return false;
    ctx.drawImage(a.img, k.ox, k.oy, W * k.s, H * k.s);
    return true;
  }

  function quang(ctx, x, y, r, mau, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${mau[0]},${mau[1]},${mau[2]},${a})`);
    g.addColorStop(0.35, `rgba(${mau[0]},${mau[1]},${mau[2]},${a * 0.45})`);
    g.addColorStop(1, `rgba(${mau[0]},${mau[1]},${mau[2]},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function veDen(ctx, k, t) {
    const s = k.s;
    ctx.save();
    // Dây điện mảnh, xanh thẫm.
    ctx.strokeStyle = "rgba(20,60,30,0.75)";
    ctx.lineWidth = 1.4 * s;
    for (const [a, c, b] of DAY) {
      const [ax, ay] = P(k, ...a);
      const [cx, cy] = P(k, ...c);
      const [bx, by] = P(k, ...b);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(cx, cy, bx, by);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "lighter";
    // Bóng đèn thật trong ảnh: nhấp nháy lệch nhịp (cây riêng: không có).
    (dungRieng ? [] : SO_DO.den).forEach(([x, y], i) => {
      const [px, py] = P(k, x, y);
      const a = 0.25 + 0.75 * Math.pow(mo(t, i * 2.399, 2.6 + (i % 4) * 0.5), 2);
      quang(ctx, px, py, 16 * s, [255, 220, 130], a * 0.85);
    });
    // Dây đèn màu: chạy đuổi theo dây, ba nhịp luân phiên mỗi vài giây.
    const kieu = Math.floor(t / 6) % 3;
    for (const b of BONG) {
      const [px, py] = P(k, b.x, b.y);
      let a;
      if (kieu === 0) a = Math.max(0, Math.sin(t * 4 - b.i * 0.55));
      else if (kieu === 1) a = (Math.floor(t * 3) + b.i) % 2 ? 1 : 0.15;
      else a = Math.pow(mo(t, b.i * 1.7, 3.1), 3);
      a = 0.18 + 0.82 * a;
      quang(ctx, px, py, 13 * s, b.mau, a * 0.8);
    }
    ctx.globalCompositeOperation = "source-over";
    for (const b of BONG) {
      const [px, py] = P(k, b.x, b.y);
      const [r, g, bl] = b.mau;
      ctx.fillStyle = `rgb(${r},${g},${bl})`;
      ctx.beginPath();
      ctx.ellipse(px, py + 1.5 * s, 2.6 * s, 3.6 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.arc(px - 0.8 * s, py + 0.4 * s, 1 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function sao4(ctx, x, y, r, a) {
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
  }

  // Người tuyết + tuần lộc: vẽ TRƯỚC quà (đống quà tràn ra che lên được).
  function veTrangTri(ctx, k, t) {
    const s = k.s;
    ctx.save();
    {
      // Người tuyết vẫy tay bên trái chân cây, tuần lộc nhún nhảy bên phải.
      // Cây riêng: góc trái đã có chibi nhân vật → chỉ còn tuần lộc.
      if (NGUOI_TUYET.ok && !dungRieng) {
        const [x, y] = P(k, -12, 652);
        const w = 128 * s;
        const h = (w * NGUOI_TUYET.img.height) / NGUOI_TUYET.img.width;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.sin(t * 2.1) * 0.05);
        ctx.drawImage(NGUOI_TUYET.img, -w / 2, -h, w, h);
        ctx.restore();
      }
      // Cây riêng: tên AI khổng lồ chạy gần hết bề ngang — tuần lộc sẽ đè lên chữ cuối.
      if (TUAN_LOC.ok && !dungRieng) {
        const [x, y] = P(k, 450, 652);
        const w = 122 * s;
        const h = (w * TUAN_LOC.img.height) / TUAN_LOC.img.width;
        const nhay = Math.pow(Math.max(0, Math.sin(t * 2.6)), 3) * 9 * s;
        const ep = 1 - 0.04 * Math.max(0, -Math.sin(t * 2.6));
        ctx.save();
        ctx.translate(x, y - nhay);
        ctx.scale(2 - ep, ep);
        ctx.drawImage(TUAN_LOC.img, -w / 2, -h, w, h);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // Lấp lánh quanh sao + tuyết rơi: vẽ SAU quà, nổi trên cùng.
  function veTuyet(ctx, k, t) {
    const s = k.s;
    ctx.save();
    ctx.fillStyle = "#fffbe0";
    for (let i = 0; i < 6; i++) {
      const g = i * 1.047 + t * 0.4;
      const [x, y] = P(k, 220 + Math.cos(g) * (58 + (i % 2) * 18), 47 + Math.sin(g) * (46 + (i % 3) * 10));
      sao4(ctx, x, y, (5 + 4 * mo(t, i * 1.3, 3.4)) * s, 0.35 + 0.65 * mo(t, i * 1.3, 3.4));
    }
    // Tuyết rơi — chậm, lắc ngang, vài bông to có cánh.
    const dt = Math.min(0.1, lanTuyet ? t - lanTuyet : 0);
    lanTuyet = t;
    ctx.globalAlpha = 1;
    for (const b of TUYET) {
      b.y += b.vy * dt;
      if (b.y > 690) {
        b.y = -70;
        b.x = -90 + Math.random() * 620;
      }
      const x = b.x + Math.sin(t * 0.9 + b.pha) * 14;
      const [px, py] = P(k, x, b.y);
      const r = b.r * s;
      if (b.bong) {
        ctx.strokeStyle = "rgba(255,255,255,0.85)";
        ctx.lineWidth = Math.max(1, 0.8 * s);
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const g = (i * Math.PI) / 3 + t * 0.6 + b.pha;
          ctx.moveTo(px - Math.cos(g) * r * 1.8, py - Math.sin(g) * r * 1.8);
          ctx.lineTo(px + Math.cos(g) * r * 1.8, py + Math.sin(g) * r * 1.8);
        }
        ctx.stroke();
      } else {
        ctx.fillStyle = "rgba(255,255,255,0.8)";
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  window.GumballZCayThong = Object.freeze({
    HINH,
    // Kệ đang dùng: cây riêng có mặt đáy đo từ ảnh (doDay).
    get KE() {
      return dungRieng && rieng?.a.ok && rieng.ke ? rieng.ke : KE;
    },
    get CHO() {
      return dungRieng && rieng?.a.ok ? rieng.cho : SO_DO.cho;
    },
    ready: () => CAY.ok,
    datRieng,
    readyRieng: (url) => Boolean(url && rieng?.url === url && rieng.a.ok),
    dung: (laRieng) => {
      dungRieng = Boolean(laRieng);
    },
    veSau,
    veCay,
    veDen,
    veTrangTri,
    veTuyet,
  });
})();
