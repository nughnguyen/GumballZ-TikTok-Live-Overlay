// Vẽ MỘT khung hình của lớp phủ tại thời điểm t — dùng CHUNG cho lớp phủ OBS và khung xem
// trước của Studio, nên cái anh thấy trong Studio đúng là cái lên OBS.
// Mọi thứ tất định theo t (hạt dùng số ngẫu nhiên có hạt giống) → tua tới đâu vẽ đúng tới đó.
//
//   veLopPhu(c, W, H, { tracks, elements, t, anh(el) → Image|null, banKinh, chon })
//   → trả danh sách hộp Element đã vẽ { track, x, y, w, h, xoay } để Studio bắt chuột.
(function () {
  const NoiSuy = window.NoiSuy;
  const ngauNhien = (n) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  function veSao(c, x, y, r) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const g = (i * Math.PI) / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
      c.lineTo(x + Math.cos(g) * rr, y + Math.sin(g) * rr);
    }
    c.closePath();
    c.fill();
  }
  function veTim(c, x, y, r) {
    c.beginPath();
    c.moveTo(x, y + r * 0.35);
    c.bezierCurveTo(x - r * 1.1, y - r * 0.4, x - r * 0.45, y - r * 1.05, x, y - r * 0.45);
    c.bezierCurveTo(x + r * 0.45, y - r * 1.05, x + r * 1.1, y - r * 0.4, x, y + r * 0.35);
    c.fill();
  }

  // ✨ nổ sao tại một điểm
  function noSao(c, W, H, sk, t, so, banKinh) {
    const dt = t - sk.t;
    if (dt < 0 || dt > 0.9 || !sk.tai) return;
    const r0 = (banKinh || 0.06) * H;
    const mau = sk.mau ? [sk.mau, "#ffffff"] : ["#ffe066", "#ffffff", "#ff922b", "#ff6b6b"];
    const soHat = sk.soHat || 26;
    for (let i = 0; i < soHat; i++) {
      const n = so * 100 + i;
      const tho = 0.45 + ngauNhien(n) * 0.35;
      if (dt > tho) continue;
      const goc = ngauNhien(n + 0.3) * Math.PI * 2, v = (0.6 + ngauNhien(n + 0.7)) * H * 0.9;
      const k = (1 - Math.exp(-4.6 * dt)) / 4.6;
      const x = sk.tai.x * W + Math.cos(goc) * v * k;
      const y = sk.tai.y * H + Math.sin(goc) * v * k + 0.27 * H * dt * dt;
      const co = r0 * (0.12 + ngauNhien(n + 0.9) * 0.12);
      c.globalAlpha = 1 - dt / tho;
      c.fillStyle = mau[i % mau.length];
      if (i % 3 === 0) veSao(c, x, y, co);
      else {
        c.beginPath();
        c.arc(x, y, co * 0.5, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.globalAlpha = 1;
  }

  // 💖 mưa tim / 🎊 pháo giấy / ⭐ mưa sao rơi khắp màn hình trong `giay` giây
  function mua(c, W, H, sk, t, so) {
    const giay = sk.giay || 2.5;
    const dt = t - sk.t;
    if (dt < 0 || dt > giay + 1.5) return;
    const soHat = Math.round(20 + (sk.matDo ?? 0.5) * 80);
    const mauTim = ["#ff4d6d", "#ff8fab", "#ffb3c6", "#f72585"];
    const mauGiay = ["#ffbe0b", "#fb5607", "#ff006e", "#8338ec", "#3a86ff", "#06d6a0"];
    for (let i = 0; i < soHat; i++) {
      const n = so * 1000 + i;
      const tre = ngauNhien(n) * giay; // lúc hạt bắt đầu rơi
      const d = dt - tre;
      if (d < 0) continue;
      const toc = (0.35 + ngauNhien(n + 0.2) * 0.4) * H; // px / giây
      const y = -0.05 * H + d * toc;
      if (y > H * 1.08) continue;
      const lac = Math.sin(d * (2 + ngauNhien(n + 0.4) * 3) + n) * W * 0.03;
      const x = ngauNhien(n + 0.6) * W + lac;
      const co = W * (0.012 + ngauNhien(n + 0.8) * 0.018);
      c.save();
      c.translate(x, y);
      c.globalAlpha = Math.min(1, (giay + 1.2 - dt) / 0.6);
      if (sk.kieu === "giay") {
        c.rotate(d * (3 + ngauNhien(n + 1) * 5));
        c.fillStyle = mauGiay[i % mauGiay.length];
        c.fillRect(-co, -co * 0.4, co * 2, co * 0.8);
      } else if (sk.kieu === "sao") {
        c.fillStyle = i % 2 ? "#ffe066" : "#ffffff";
        veSao(c, 0, 0, co);
      } else {
        c.fillStyle = mauTim[i % mauTim.length];
        veTim(c, 0, 0, co * 1.2);
      }
      c.restore();
    }
    c.globalAlpha = 1;
  }

  // ---- kết cấu "cụm lửa / khói" vẽ sẵn một lần: đốm mềm có vân nhiễu (fbm) → nhìn ra cuộn lửa,
  // cuộn khói thật chứ không phải hình tròn trơn. Mỗi màu × 4 biến thể vân, 128px, tất định.
  const KHO_CUM = {};
  function nhieuGia(x, y, hat) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const h = (i, j) => ngauNhien(i * 57.13 + j * 113.7 + hat * 7.31);
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function cumGoc(bienThe) {
    const N = 128, cv = document.createElement("canvas");
    cv.width = cv.height = N;
    const g = cv.getContext("2d"), anh = g.createImageData(N, N);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const dx = (x - N / 2) / (N / 2), dy = (y - N / 2) / (N / 2);
        const r = Math.sqrt(dx * dx + dy * dy);
        let f = 0, bien = 1, tan = 3;
        for (let o = 0; o < 4; o++, bien *= 0.5, tan *= 2) f += bien * nhieuGia(x / N * tan + bienThe * 9, y / N * tan, bienThe + o);
        f /= 1.875;
        // mép lởm chởm theo vân nhiễu, lõi đặc
        const mep = 0.62 + (f - 0.5) * 0.7;
        let a = Math.max(0, Math.min(1, (mep - r) / 0.32));
        a *= 0.55 + f * 0.6;
        const i = (y * N + x) * 4;
        anh.data[i] = anh.data[i + 1] = anh.data[i + 2] = 255;
        anh.data[i + 3] = Math.round(Math.min(1, a) * 255);
      }
    g.putImageData(anh, 0, 0);
    return cv;
  }
  function cum(mau, bienThe) {
    const khoa = mau + bienThe;
    if (KHO_CUM[khoa]) return KHO_CUM[khoa];
    const goc = (KHO_CUM["goc" + bienThe] = KHO_CUM["goc" + bienThe] || cumGoc(bienThe));
    const cv = document.createElement("canvas");
    cv.width = cv.height = goc.width;
    const g = cv.getContext("2d");
    g.drawImage(goc, 0, 0);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = mau;
    g.fillRect(0, 0, cv.width, cv.height);
    return (KHO_CUM[khoa] = cv);
  }
  function veCum(c, mau, bienThe, x, y, r, xoay, a) {
    if (a <= 0.003 || r < 1) return;
    c.save();
    c.globalAlpha = Math.min(1, a);
    c.translate(x, y);
    c.rotate(xoay);
    c.drawImage(cum(mau, bienThe), -r, -r, r * 2, r * 2);
    c.restore();
  }
  // nhiệt độ 1 → 0: trắng nóng → vàng → cam → đỏ thẫm
  const MAU_LUA = ["#fff4d6", "#ffd23f", "#ff8a1e", "#e0400a", "#7a1a06"];
  const mauLua = (nhiet) => MAU_LUA[Math.min(4, Math.max(0, Math.floor((1 - nhiet) * 6.5)))];
  const MAU_KHOI = ["#1d1a18", "#2e2a27", "#423c37", "#5b534c"];

  // 💥 nổ lớn kiểu phim: chớp sáng cả màn → cầu lửa cuộn (nhiều cụm, nguội dần trắng→vàng→đỏ)
  // → vòng sóng xung kích → tia lửa vệt dài + mảnh vỡ kéo khói → cột khói đen bốc lên → tàn lửa bay.
  // `co` = bán kính cầu lửa theo chiều cao màn hình. Tất định theo t (tua tới đâu đúng tới đó).
  const DAI_NO_LON = 3;
  function noLon(c, W, H, sk, t, so) {
    const dt = t - sk.t;
    if (dt < 0 || dt > DAI_NO_LON || !sk.tai) return;
    const x0 = sk.tai.x * W, y0 = sk.tai.y * H, R = (sk.co || 0.35) * H;
    const ra = (p) => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3);
    const hat = so * 977;

    // 1 · ánh sáng vụ nổ hắt khắp màn hình
    if (dt < 0.7) {
      const a = Math.pow(1 - dt / 0.7, 2) * 0.55;
      const gr = c.createRadialGradient(x0, y0, 0, x0, y0, Math.max(W, H) * 0.9);
      gr.addColorStop(0, `rgba(255,200,120,${a})`);
      gr.addColorStop(0.4, `rgba(255,120,40,${a * 0.45})`);
      gr.addColorStop(1, "rgba(255,80,0,0)");
      c.save();
      c.globalCompositeOperation = "lighter";
      c.fillStyle = gr;
      c.fillRect(0, 0, W, H);
      c.restore();
    }

    // 2 · khói đen (dưới lửa): phồng ra rồi bốc lên, cuộn, tan dần
    for (let i = 0; i < 26; i++) {
      const n = hat + i * 3.1;
      const tre = 0.08 + ngauNhien(n) * 0.35;
      const d = dt - tre;
      if (d <= 0) continue;
      const g = ngauNhien(n + 0.1) * Math.PI * 2;
      const kc = R * (0.2 + ngauNhien(n + 0.2) * 0.75) * ra(d / 0.9);
      const len = Math.pow(d, 1.25) * R * (0.35 + ngauNhien(n + 0.3) * 0.4); // khói nóng bốc lên
      const x = x0 + Math.cos(g) * kc + Math.sin(d * 1.3 + i) * R * 0.05;
      const y = y0 + Math.sin(g) * kc * 0.6 - len;
      const r = R * (0.3 + ngauNhien(n + 0.4) * 0.3) * (0.5 + ra(d / 0.8) * 0.7 + d * 0.35);
      const a = Math.min(1, d / 0.25) * Math.max(0, 1 - (dt - 1.1) / (DAI_NO_LON - 1.1)) * 0.85;
      veCum(c, MAU_KHOI[i % 4], i % 4, x, y, r, ngauNhien(n + 0.5) * 6 + d * 0.4, a);
      // mặt dưới khói còn hắt ánh lửa lúc đầu
      if (dt < 1.1) {
        c.save();
        c.globalCompositeOperation = "lighter";
        veCum(c, "#ff6a10", (i + 1) % 4, x, y + r * 0.25, r * 0.8, d, (1 - dt / 1.1) * 0.35 * Math.min(1, d / 0.2));
        c.restore();
      }
    }

    // 3 · cầu lửa: các cụm lửa văng ra, phồng to, nguội dần; vẽ cộng sáng cho rực
    c.save();
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 34; i++) {
      const n = hat + 400 + i * 2.7;
      const song = 0.45 + ngauNhien(n) * 0.55; // tuổi thọ cụm
      const p = dt / song;
      if (p >= 1) continue;
      const g = ngauNhien(n + 0.1) * Math.PI * 2;
      const kc = R * (0.05 + ngauNhien(n + 0.2) * 0.62) * ra(dt / 0.32);
      const x = x0 + Math.cos(g) * kc;
      const y = y0 + Math.sin(g) * kc * 0.8 - Math.pow(dt, 1.6) * R * 0.5;
      const r = R * (0.22 + ngauNhien(n + 0.3) * 0.3) * (0.35 + ra(dt / 0.25) * 0.75 + dt * 0.3);
      const nhiet = Math.max(0, 1 - p * (0.8 + ngauNhien(n + 0.4) * 0.4));
      const a = (p < 0.08 ? p / 0.08 : 1) * Math.pow(1 - p, 0.7) * 0.55;
      veCum(c, mauLua(nhiet), i % 4, x, y, r, ngauNhien(n + 0.6) * 6 + dt * 1.5, a);
    }
    // lõi trắng chói
    if (dt < 0.2) {
      const a = 0.85 * (1 - dt / 0.2), r = R * (0.3 + dt * 1.6);
      const gr = c.createRadialGradient(x0, y0, 0, x0, y0, r);
      gr.addColorStop(0, `rgba(255,255,255,${a})`);
      gr.addColorStop(0.35, `rgba(255,240,190,${a * 0.9})`);
      gr.addColorStop(1, "rgba(255,180,60,0)");
      c.fillStyle = gr;
      c.beginPath();
      c.arc(x0, y0, r, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();

    // 4 · sóng xung kích: vòng sáng mỏng + quầng méo không khí
    const ps = dt / 0.42;
    if (ps < 1) {
      const rx = R * 2.1 * ra(ps), ry = R * 1.5 * ra(ps);
      c.save();
      c.globalCompositeOperation = "lighter";
      c.strokeStyle = `rgba(255,236,200,${0.4 * (1 - ps)})`;
      c.lineWidth = R * 0.025 * (1 - ps) + 1;
      c.beginPath();
      c.ellipse(x0, y0, rx, ry, 0, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = `rgba(255,255,255,${0.05 * (1 - ps)})`;
      c.lineWidth = R * 0.12 * (1 - ps);
      c.beginPath();
      c.ellipse(x0, y0, rx * 0.93, ry * 0.93, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    // 5 · mảnh vỡ tối văng theo quỹ đạo, xoay, kéo vệt khói
    for (let i = 0; i < 22; i++) {
      const n = hat + 800 + i * 1.9;
      const song = 1.1 + ngauNhien(n) * 0.9;
      if (dt > song) continue;
      const g = -Math.PI * (0.05 + ngauNhien(n + 0.1) * 0.9) + (ngauNhien(n + 0.15) < 0.25 ? Math.PI : 0);
      const v = R * (2.2 + ngauNhien(n + 0.2) * 3.2);
      const viTri = (tt) => {
        const k = (1 - Math.exp(-1.6 * tt)) / 1.6;
        return [x0 + Math.cos(g) * v * k, y0 + Math.sin(g) * v * k + 0.55 * H * tt * tt];
      };
      const a = Math.min(1, (song - dt) / 0.3);
      for (let j = 3; j >= 1 && dt > 0.25; j--) {
        const tt = dt - j * 0.05;
        const [vx, vy] = viTri(tt);
        veCum(c, "#3a332e", j % 4, vx, vy, R * 0.05 * (1 + j * 0.5), j, a * 0.35 / j);
      }
      const [x, y] = viTri(dt);
      const co = R * (0.025 + ngauNhien(n + 0.3) * 0.045);
      c.save();
      c.globalAlpha = a;
      c.translate(x, y);
      c.rotate(dt * (5 + ngauNhien(n + 0.4) * 10));
      c.fillStyle = i % 3 ? "#1f1915" : "#4a2a12";
      c.beginPath();
      for (let k = 0; k < 5; k++) {
        const gk = (k / 5) * Math.PI * 2, rk = co * (0.6 + ngauNhien(n + k) * 0.7);
        c.lineTo(Math.cos(gk) * rk, Math.sin(gk) * rk * 0.7);
      }
      c.closePath();
      c.fill();
      if (dt < 0.6) {
        c.globalCompositeOperation = "lighter";
        c.fillStyle = `rgba(255,120,30,${0.5 * (1 - dt / 0.6)})`;
        c.fill();
      }
      c.restore();
    }

    // 6 · tia lửa: vệt sáng dài theo hướng bay, có trọng lực + lực cản
    c.save();
    c.globalCompositeOperation = "lighter";
    c.lineCap = "round";
    for (let i = 0; i < 70; i++) {
      const n = hat + 1200 + i * 1.3;
      const song = 0.35 + ngauNhien(n) * 0.85;
      if (dt > song) continue;
      const g = ngauNhien(n + 0.1) * Math.PI * 2, v = R * (2.5 + ngauNhien(n + 0.2) * 4.5);
      const viTri = (tt) => {
        const k = (1 - Math.exp(-2.6 * tt)) / 2.6;
        return [x0 + Math.cos(g) * v * k, y0 + Math.sin(g) * v * k + 0.45 * H * tt * tt];
      };
      const [x, y] = viTri(dt), [xs, ys] = viTri(Math.max(0, dt - 0.035));
      const p = dt / song;
      c.strokeStyle = p < 0.35 ? "#fff6d8" : p < 0.7 ? "#ffc94a" : "#ff7a1a";
      c.globalAlpha = 1 - p;
      c.lineWidth = R * 0.012 + 1;
      c.beginPath();
      c.moveTo(xs, ys);
      c.lineTo(x, y);
      c.stroke();
    }
    // 7 · tàn lửa lơ lửng bay lên, chập chờn
    for (let i = 0; i < 26; i++) {
      const n = hat + 1600 + i * 2.3;
      const tre = 0.3 + ngauNhien(n) * 0.6, d = dt - tre;
      if (d <= 0) continue;
      const song = 1.2 + ngauNhien(n + 0.1) * 1;
      if (d > song) continue;
      const x = x0 + (ngauNhien(n + 0.2) - 0.5) * R * 2.2 + Math.sin(d * 3 + i) * R * 0.12;
      const y = y0 + (ngauNhien(n + 0.3) - 0.6) * R * 1.2 - d * R * (0.4 + ngauNhien(n + 0.4) * 0.5);
      c.globalAlpha = (1 - d / song) * (0.55 + 0.45 * Math.sin(d * 23 + i * 5));
      c.fillStyle = i % 2 ? "#ffb347" : "#ffd98a";
      c.beginPath();
      c.arc(x, y, R * 0.01 + 1, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
    c.globalAlpha = 1;
  }

  // ✦ lóe sao "bay mất tiêu": một ngôi sao 4 cánh chói lóe lên rồi tắt — kiểu nhân vật hoạt hình
  // bị văng ra xa tít tắp. `co` = cỡ theo chiều cao màn hình, `mau` = màu quầng.
  const DAI_LOE_SAO = 0.75;
  function loeSao(c, W, H, sk, t, so) {
    const dt = t - sk.t;
    if (dt < 0 || dt > DAI_LOE_SAO || !sk.tai) return;
    const x = sk.tai.x * W, y = sk.tai.y * H, R = (sk.co || 0.11) * H;
    const len = 0.09, tat = DAI_LOE_SAO - len;
    const k = dt < len ? 1 - Math.pow(1 - dt / len, 3) : Math.pow(1 - (dt - len) / tat, 1.6);
    if (k <= 0) return;
    const mau = sk.mau || "#9fdcff";
    c.save();
    c.globalCompositeOperation = "lighter";
    c.translate(x, y);
    // quầng
    const gr = c.createRadialGradient(0, 0, 0, 0, 0, R * 0.7 * k);
    gr.addColorStop(0, "rgba(255,255,255,0.95)");
    gr.addColorStop(0.25, mau + "cc");
    gr.addColorStop(1, mau + "00");
    c.fillStyle = gr;
    c.beginPath();
    c.arc(0, 0, R * 0.7 * k, 0, Math.PI * 2);
    c.fill();
    // cánh sao: 4 cánh dài + 4 cánh chéo ngắn, xoay nhẹ
    c.rotate(dt * 1.2);
    const canh = (dai, rong) => {
      c.beginPath();
      c.moveTo(0, -dai);
      c.quadraticCurveTo(rong * 0.15, -rong * 0.15, rong, 0);
      c.quadraticCurveTo(rong * 0.15, rong * 0.15, 0, dai);
      c.quadraticCurveTo(-rong * 0.15, rong * 0.15, -rong, 0);
      c.quadraticCurveTo(-rong * 0.15, -rong * 0.15, 0, -dai);
      c.fill();
    };
    c.fillStyle = "#ffffff";
    canh(R * k, R * 0.11 * k);
    c.rotate(Math.PI / 2);
    canh(R * 0.85 * k, R * 0.1 * k);
    c.rotate(Math.PI / 4);
    c.globalAlpha = 0.7;
    canh(R * 0.42 * k, R * 0.07 * k);
    c.rotate(Math.PI / 2);
    canh(R * 0.42 * k, R * 0.07 * k);
    c.globalAlpha = 1;
    // lõi
    c.beginPath();
    c.arc(0, 0, R * 0.09 * k, 0, Math.PI * 2);
    c.fill();
    c.restore();
    // vài hạt li ti toả ra
    c.save();
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 10; i++) {
      const n = so * 31 + i, g = (i / 10) * Math.PI * 2 + ngauNhien(n);
      const kc = R * (0.3 + ngauNhien(n + 0.5) * 0.9) * (1 - Math.exp(-6 * dt));
      c.globalAlpha = Math.max(0, 1 - dt / (DAI_LOE_SAO * 0.9));
      c.fillStyle = i % 2 ? "#ffffff" : mau;
      c.beginPath();
      c.arc(x + Math.cos(g) * kc, y + Math.sin(g) * kc, R * 0.025 + 0.5, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  // 💨 "bụp" khói bụi hoạt hình: một vòng cụm khói trắng xám phụt ra hai bên (dẹt theo chiều ngang —
  // như bụi tung dưới cú đập), vài cụm bốc lên, rồi tan. `co` = bề rộng theo chiều cao màn hình,
  // `det` = độ dẹt (0.2 dẹt sát đất … 1 tròn đều), `mau` = màu khói.
  const DAI_KHOI_BUP = 1.1;
  function khoiBup(c, W, H, sk, t, so) {
    const dt = t - sk.t;
    if (dt < 0 || dt > DAI_KHOI_BUP || !sk.tai) return;
    const x0 = sk.tai.x * W, y0 = sk.tai.y * H, R = (sk.co || 0.22) * H, det = sk.det ?? 0.35;
    const mau = sk.mau || "#efe9e1";
    const bong = ["#ffffff", mau, mau, "#c9c1b6"];
    const ra = (p) => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3);
    const hat = so * 613 + 7;
    // vòng chính: phụt ra nhanh rồi chậm lại, phồng to, mờ dần
    for (let i = 0; i < 22; i++) {
      const n = hat + i * 2.7;
      const g = (i / 22) * Math.PI * 2 + (ngauNhien(n) - 0.5) * 0.4;
      const tre = ngauNhien(n + 0.1) * 0.06;
      const d = dt - tre;
      if (d <= 0) continue;
      const xa = R * (0.35 + ngauNhien(n + 0.2) * 0.65) * ra(d / 0.45);
      const ngang = Math.abs(Math.cos(g)); // cụm hai bên bay xa hơn, cụm trên/dưới ngắn
      const x = x0 + Math.cos(g) * xa * (0.8 + ngang * 0.5);
      const y = y0 + Math.sin(g) * xa * det - d * R * 0.12 * (0.5 + ngauNhien(n + 0.3));
      const r = R * (0.13 + ngauNhien(n + 0.4) * 0.12) * (0.45 + ra(d / 0.3) * 0.75 + d * 0.3);
      const a = Math.min(1, d / 0.05) * Math.pow(Math.max(0, 1 - d / (DAI_KHOI_BUP - tre)), 1.4);
      veCum(c, bong[i % 4], i % 4, x, y, r, ngauNhien(n + 0.5) * 6 + d, a);
    }
    // cụm giữa đặc, bốc nhẹ lên
    for (let i = 0; i < 6; i++) {
      const n = hat + 90 + i * 1.9;
      const x = x0 + (ngauNhien(n) - 0.5) * R * 0.6;
      const y = y0 - ra(dt / 0.6) * R * (0.1 + ngauNhien(n + 0.1) * 0.25);
      const r = R * (0.16 + ngauNhien(n + 0.2) * 0.1) * (0.6 + ra(dt / 0.25) * 0.6);
      veCum(c, bong[(i + 1) % 4], (i + 2) % 4, x, y, r, dt * 0.8 + i, Math.pow(Math.max(0, 1 - dt / 0.8), 1.5));
    }
    // vệt tốc độ ngắn hai bên (kiểu truyện tranh)
    if (dt < 0.25) {
      c.save();
      c.strokeStyle = "#ffffff";
      c.lineCap = "round";
      c.globalAlpha = 1 - dt / 0.25;
      c.lineWidth = Math.max(2, R * 0.018);
      for (let i = 0; i < 8; i++) {
        const huong = i < 4 ? -1 : 1, n = hat + 200 + i;
        const lech = (ngauNhien(n) - 0.5) * R * det * 0.9;
        const dau = R * (0.55 + ra(dt / 0.25) * 0.6), dai = R * (0.18 + ngauNhien(n + 0.3) * 0.15);
        c.beginPath();
        c.moveTo(x0 + huong * dau, y0 + lech);
        c.lineTo(x0 + huong * (dau + dai), y0 + lech * 1.15);
        c.stroke();
      }
      c.restore();
    }
  }

  // Thời lượng hiển thị của mỗi sự kiện (để lớp phủ / Studio biết vẽ tới lúc nào).
  function doDaiSuKien(sk) {
    if (sk.viec === "no-lon") return DAI_NO_LON;
    if (sk.viec === "loe-sao") return DAI_LOE_SAO;
    if (sk.viec === "khoi-bup") return DAI_KHOI_BUP;
    if (sk.viec === "no-sao") return 0.9;
    if (sk.viec === "mua") return (sk.giay || 2.5) + 1.6;
    return sk.giay || 0.3;
  }

  // ⚡ chớp màn hình (trắng / đỏ / màu bất kỳ)
  function chop(c, W, H, sk, t) {
    const giay = sk.giay || 0.25;
    const p = (t - sk.t) / giay;
    if (p < 0 || p > 1) return;
    c.globalAlpha = (sk.doManh ?? 0.85) * (1 - p) * (1 - p);
    c.fillStyle = sk.mau || "#ffffff";
    c.fillRect(0, 0, W, H);
    c.globalAlpha = 1;
  }

  function veChu(c, el, rongMucTieu) {
    const co = Math.max(8, rongMucTieu * 0.32);
    c.font = `900 ${co}px "Arial Black", "Segoe UI Black", system-ui, sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineJoin = "round";
    c.lineWidth = co * 0.16;
    c.strokeStyle = el.vien || "#111111";
    c.strokeText(el.chu, 0, 0);
    c.fillStyle = el.mau || "#ffe066";
    c.fillText(el.chu, 0, 0);
    const w = c.measureText(el.chu).width;
    return { w: w + c.lineWidth, h: co * 1.2 };
  }

  function veLopPhu(c, W, H, o) {
    const { tracks, elements, t } = o;
    const hop = [];
    // nền / khung phủ (dưới cùng)
    for (const tr of tracks) {
      if (tr.loai !== "nen" || !tr.keyframes?.length) continue;
      const img = o.anh({ anh: tr.anh });
      if (!img || t < tr.keyframes[0].t || t > NoiSuy.doDai(tr.keyframes)) continue;
      const st = NoiSuy.trangThaiTai(tr.keyframes, t);
      const tl = img.naturalWidth / img.naturalHeight, tk = W / H;
      let w = W, h = H;
      if (tr.vua !== "fill") {
        const phu = tr.vua !== "contain";
        if (phu === tl > tk) { h = H; w = H * tl; } else { w = W; h = W / tl; }
      }
      const k = st.scale ?? 1;
      c.globalAlpha = Math.max(0, Math.min(1, st.opacity ?? 1));
      c.drawImage(img, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k);
      c.globalAlpha = 1;
    }
    // Element (ảnh / chữ)
    tracks.forEach((tr, chiSo) => {
      if (tr.loai !== "overlay") return;
      const el = elements.find((e) => e.id === tr.element);
      const kfs = tr.keyframes || [];
      if (!el || !kfs.length || t < kfs[0].t || t > NoiSuy.doDai(kfs)) return;
      const st = NoiSuy.trangThaiTai(kfs, t);
      const rong = (el.kichThuoc || 0.3) * W * (st.scale ?? 1);
      const x = (st.x ?? 0.5) * W, y = (st.y ?? 0.5) * H, xoay = st.xoay || 0;
      c.save();
      c.globalAlpha = Math.max(0, Math.min(1, st.opacity ?? 1));
      c.translate(x, y);
      c.rotate((xoay * Math.PI) / 180);
      let w = rong, h = rong;
      if (el.chu) ({ w, h } = veChu(c, el, rong));
      else {
        const img = o.anh(el);
        if (img) {
          h = (rong * img.naturalHeight) / img.naturalWidth;
          c.drawImage(img, -w / 2, -h / 2, w, h);
        } else if (o.veChoTrong) o.veChoTrong(c, el, w);
      }
      c.restore();
      hop.push({ track: o.chiSoGoc ? o.chiSoGoc(tr) : chiSo, x, y, w, h, xoay });
    });
    // hạt + chớp (trên cùng)
    tracks.forEach((sk, so) => {
      if (sk.loai !== "su-kien") return;
      if (sk.viec === "no-sao") noSao(c, W, H, sk, t, so, o.banKinh);
      else if (sk.viec === "mua") mua(c, W, H, sk, t, so);
      else if (sk.viec === "chop") chop(c, W, H, sk, t);
      else if (sk.viec === "no-lon") noLon(c, W, H, sk, t, so);
      else if (sk.viec === "loe-sao") loeSao(c, W, H, sk, t, so);
      else if (sk.viec === "khoi-bup") khoiBup(c, W, H, sk, t, so);
    });
    return hop;
  }

  window.veLopPhu = veLopPhu;
  window.veLopPhu.doDaiSuKien = doDaiSuKien;
})();
