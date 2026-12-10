// Bộ vẽ bánh xe của Vòng quay may mắn — DÙNG CHUNG cho trang OBS
// (vong-quay.js) và ô chọn kiểu trong trang cài đặt, để hình chọn trong app
// đúng y hình lên sóng.
//
// Chỉ vẽ, không giữ thời gian: người gọi đưa vào góc quay, ô đang sáng, độ
// rung của kim… rồi gọi BanhXe.ve(ctx, cỡ, trạng thái) mỗi khung hình.
//
// Ba kiểu (chủ chốt 04-10-2026):
//   • "1" Cổ điển — vẽ hoàn toàn bằng code (ô cầu vồng, vành vàng, đèn).
//   • "thien-than" Thiên thần, "ac-quy" Ác quỷ — lấy từ hai file SVGA chủ gửi
//     (bản gốc ở tools/nguon-vong-quay/). Trong SVGA chỉ có các đốm lấp lánh
//     là chuyển động; khung, kim, tâm đứng yên, còn mặt bánh xe và 5 dòng chữ
//     thì IN CỨNG (5 vạch chia, chữ "+1 REVIVE"…). Nên ở đây: khung / kim / tâm
//     / đốm sáng là ảnh tách thẳng từ SVGA (skin/<kiểu>/), nhịp lấp lánh đọc
//     từng khung từ sparkle.json; mặt bánh xe vẽ lại bằng code theo đúng màu
//     của nó, với số ô và chữ của người dùng. Toạ độ giữ nguyên hệ 640×640 của
//     SVGA.
window.BanhXe = (function () {
  const TAU = Math.PI * 2;
  const GOC_KIM = { tren: -Math.PI / 2, phai: 0, duoi: Math.PI / 2, trai: Math.PI };

  const KIEU = {
    1: {
      ten: "Cổ điển",
      o: ["#ff3b5c", "#ffb020", "#22c55e", "#0ea5e9", "#a855f7", "#f97316"],
      chu: "#ffffff",
      vienChu: "rgba(0,0,0,.35)",
      chia: "rgba(255,255,255,.85)",
    },
    "thien-than": {
      ten: "Thiên thần",
      svga: true,
      mat: ["#fefced", "#f8f1dc", "#e5cda0"],
      xenKe: "rgba(184,147,74,.07)",
      chia: "#b8934a",
      chu: "#413725",
      vienChu: "rgba(255,251,238,.9)",
      sang: "255,255,255",
    },
    "ac-quy": {
      ten: "Ác quỷ",
      svga: true,
      mat: ["#511b26", "#441924", "#1a111b"],
      xenKe: "rgba(0,0,0,.12)",
      chia: "#a26c4f",
      chu: "#ffe6c1",
      vienChu: "rgba(20,4,10,.85)",
      sang: "255,210,140",
    },
  };
  // Kiểu cũ của bản thử (2/3/4) đã bỏ — cấu hình còn giữ thì vẽ Cổ điển.
  const chuanKieu = (k) => (KIEU[k] ? k : "1");

  // ---------- Ảnh tách từ SVGA ----------
  // Hình học trong hệ 640 của SVGA (đọc từ transform của từng sprite).
  const S = 640;
  const SVGA = {
    tam: [320.5, 344.6],
    r: 182, // mặt bánh xe 364×364
    khung: [17, 40, 594, 553],
    kim: [24, 122], // ảnh kim dựng đứng, đáy kim ở tâm
    huy: 82, // huy hiệu giữa
    sang: 48, // ảnh đốm sáng
  };
  const skin = {};
  const nghe = new Set();
  function taiSkin(kieu) {
    if (skin[kieu]) return skin[kieu];
    const m = (skin[kieu] = { anh: {}, vet: null, conCho: 5, ok: false });
    const xong = () => {
      if (--m.conCho > 0) return;
      m.ok = Boolean(m.anh.khung && m.anh.kim && m.anh.huy && m.anh.sang && m.vet);
      nghe.forEach((f) => f(kieu));
    };
    for (const [ten, tep] of [
      ["khung", "ornament_frame.png"],
      ["kim", "pointer.png"],
      ["huy", "center_medallion.png"],
      ["sang", "sparkle.png"],
    ]) {
      const img = new Image();
      img.onload = () => {
        m.anh[ten] = img;
        xong();
      };
      img.onerror = xong;
      img.src = `/vong-quay/skin/${kieu}/${tep}`;
    }
    fetch(`/vong-quay/skin/${kieu}/sparkle.json`)
      .then((r) => r.json())
      .then((v) => (m.vet = Array.isArray(v) ? v : null))
      .catch(() => {})
      .finally(xong);
    return m;
  }

  // ---------- Phần chung ----------
  function veChu(ctx, k, cx, cy, r, goc, o) {
    const n = o.length;
    const seg = TAU / n;
    const dai = r * 0.66;
    const caoToiDa = Math.min(r * 0.12, 2 * r * 0.62 * Math.sin(Math.min(seg, Math.PI) / 2) * 0.62);
    for (let i = 0; i < n; i++) {
      const a = goc + (i + 0.5) * seg;
      const chu = String(o[i]);
      let co = caoToiDa;
      ctx.font = `800 ${co}px "Segoe UI", system-ui, sans-serif`;
      let w = ctx.measureText(chu).width;
      if (w > dai) {
        co = Math.max(r * 0.045, (co * dai) / w);
        ctx.font = `800 ${co}px "Segoe UI", system-ui, sans-serif`;
        w = ctx.measureText(chu).width;
      }
      let viet = chu;
      while (w > dai && viet.length > 2) {
        viet = viet.slice(0, -2) + "…";
        w = ctx.measureText(viet).width;
      }
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = Math.max(r * 0.008, co * 0.16);
      ctx.strokeStyle = k.vienChu;
      ctx.strokeText(viet, r * 0.9, 0);
      ctx.fillStyle = k.chu;
      ctx.fillText(viet, r * 0.9, 0);
      ctx.restore();
    }
  }

  function veSang(ctx, k, cx, cy, r, goc, n, oSang, t) {
    if (oSang == null || oSang >= n) return;
    const seg = TAU / n;
    const a0 = goc + oSang * seg;
    const nhip = 0.3 + 0.3 * (0.5 + 0.5 * Math.sin(t * 9));
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, a0, a0 + seg);
    ctx.closePath();
    ctx.fillStyle = `rgba(${k.sang || "255,255,255"},${nhip})`;
    ctx.fill();
  }

  function veChia(ctx, cx, cy, r, goc, n, mau, rong, tu = 0.16) {
    const seg = TAU / n;
    ctx.strokeStyle = mau;
    ctx.lineWidth = rong;
    for (let i = 0; i < n; i++) {
      const a = goc + i * seg;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * tu, cy + Math.sin(a) * r * tu);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
  }

  // Ảnh đại diện người đang quay ở tâm vòng quay (04-10-2026). Ảnh chưa tải
  // xong / lỗi thì thôi, để nguyên ngôi sao / huy hiệu.
  function veAnhNguoi(ctx, img, cx, cy, r, vien) {
    if (!img || !img.complete || !img.naturalWidth) return false;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.closePath();
    ctx.save();
    ctx.clip();
    // Cắt giữa ảnh cho vuông rồi phủ kín vòng tròn.
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const c = Math.min(w, h);
    ctx.drawImage(img, (w - c) / 2, (h - c) / 2, c, c, cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
    ctx.lineWidth = Math.max(2, r * 0.14);
    ctx.strokeStyle = vien;
    ctx.stroke();
    ctx.restore();
    return true;
  }

  // ---------- Kiểu SVGA (Thiên thần / Ác quỷ), hệ 640 ----------
  function veSvga(ctx, co, k, kieu, st, o) {
    const m = taiSkin(kieu);
    const [cx, cy] = SVGA.tam;
    const r = SVGA.r;
    const n = o.length;
    const seg = TAU / n;
    const goc = st.goc || 0;
    ctx.save();
    ctx.scale(co / S, co / S);
    // Mặt bánh xe: một lớp gradient tròn như ảnh gốc, ô xen kẽ đậm hơn rất nhẹ.
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, k.mat[0]);
    g.addColorStop(0.55, k.mat[1]);
    g.addColorStop(1, k.mat[2]);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    for (let i = 1; i < n; i += 2) {
      if (n % 2 === 1 && i === n - 1) break;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, goc + i * seg, goc + (i + 1) * seg);
      ctx.closePath();
      ctx.fillStyle = k.xenKe;
      ctx.fill();
    }
    veSang(ctx, k, cx, cy, r, goc, n, st.oSang, st.thoiGian || 0);
    veChia(ctx, cx, cy, r, goc, n, k.chia, 1.6, 0);
    veChu(ctx, k, cx, cy, r, goc, o);
    if (m.ok) {
      const [x, y, w, h] = SVGA.khung;
      ctx.drawImage(m.anh.khung, x, y, w, h);
      // Kim: ảnh dựng đứng (mũi lên trên), xoay quanh tâm theo hướng đã chọn.
      const a = (GOC_KIM[st.kim] ?? GOC_KIM.tren) + Math.PI / 2 + (st.rung || 0);
      const [kw, kh] = SVGA.kim;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.drawImage(m.anh.kim, -kw / 2, -kh, kw, kh);
      ctx.restore();
      const hz = SVGA.huy;
      ctx.drawImage(m.anh.huy, cx - hz / 2, cy - hz / 2, hz, hz);
      veAnhNguoi(ctx, st.anhNguoi, cx, cy, 25, k.chia);
      // Đốm lấp lánh: đúng nhịp SVGA (60 khung/giây, vòng 480 khung).
      const f = Math.floor((st.thoiGian || 0) * 60);
      for (const vet of m.vet) {
        const [alpha, ti, tx, ty] = vet[f % vet.length] || [0];
        if (!(alpha > 0.01)) continue;
        ctx.globalAlpha = alpha;
        ctx.drawImage(m.anh.sang, tx, ty, SVGA.sang * ti, SVGA.sang * ti);
      }
      ctx.globalAlpha = 1;
    } else {
      // Ảnh chưa tải xong / lỗi: vành + tâm vẽ tạm cho khỏi trống.
      ctx.beginPath();
      ctx.arc(cx, cy, r + 8, 0, TAU);
      ctx.lineWidth = 16;
      ctx.strokeStyle = k.chia;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 30, 0, TAU);
      ctx.fillStyle = k.chia;
      ctx.fill();
    }
    ctx.restore();
  }

  // ---------- Kiểu Cổ điển, hệ 1000 ----------
  const U = 1000;
  function gradVang(ctx, cx, cy, r1, r2) {
    const g = ctx.createRadialGradient(cx, cy - r2 * 0.3, r1 * 0.2, cx, cy, r2);
    g.addColorStop(0, "#fff6c8");
    g.addColorStop(0.55, "#f2c14e");
    g.addColorStop(0.8, "#c98a12");
    g.addColorStop(1, "#7a4d00");
    return g;
  }
  function sangHon(hex, t) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex);
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    const kenh = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(c + (255 - c) * t));
    return `rgb(${kenh.join(",")})`;
  }
  function veCoDien(ctx, co, k, st, o) {
    const cx = 500;
    const cy = 500;
    const r = 395;
    const day = r * 0.11;
    const n = o.length;
    const seg = TAU / n;
    const goc = st.goc || 0;
    ctx.save();
    ctx.scale(co / U, co / U);
    // Vành vàng.
    ctx.beginPath();
    ctx.arc(cx, cy, r + day * 0.5, 0, TAU);
    ctx.lineWidth = day;
    ctx.strokeStyle = gradVang(ctx, cx, cy, r, r + day);
    ctx.shadowColor = "rgba(0,0,0,.45)";
    ctx.shadowBlur = 18;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(cx, cy, r + day * 0.98, 0, TAU);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(122,77,0,.9)";
    ctx.stroke();
    // Đèn: nhấp nháy xen kẽ, quay thì nháy nhanh.
    const pha = Math.floor((st.thoiGian || 0) / (st.dangQuay ? 0.12 : 0.6)) % 2;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      const x = cx + Math.cos(a) * (r + day * 0.5);
      const y = cy + Math.sin(a) * (r + day * 0.5);
      const bat = i % 2 === pha;
      ctx.beginPath();
      ctx.arc(x, y, day * 0.2, 0, TAU);
      ctx.fillStyle = bat ? "#fffbe0" : "#a8741a";
      ctx.shadowColor = bat ? "rgba(255,240,170,1)" : "transparent";
      ctx.shadowBlur = bat ? 16 : 0;
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    // Ô.
    for (let i = 0; i < n; i++) {
      const a0 = goc + i * seg;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0, a0 + seg);
      ctx.closePath();
      // Số ô chia dư 1 cho bảng màu: ô cuối lấy màu giữa bảng cho khỏi trùng
      // màu ô đầu đứng sát nó.
      let mau = k.o[i % k.o.length];
      if (i === n - 1 && n % k.o.length === 1 && n > 1) mau = k.o[2];
      const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      g.addColorStop(0, sangHon(mau, 0.18));
      g.addColorStop(1, mau);
      ctx.fillStyle = g;
      ctx.fill();
    }
    veSang(ctx, k, cx, cy, r, goc, n, st.oSang, st.thoiGian || 0);
    veChia(ctx, cx, cy, r, goc, n, k.chia, 4);
    veChu(ctx, k, cx, cy, r, goc, o);
    // Tâm vàng + ngôi sao.
    const rt = r * 0.15;
    ctx.beginPath();
    ctx.arc(cx, cy, rt, 0, TAU);
    ctx.fillStyle = gradVang(ctx, cx, cy, rt * 0.3, rt);
    ctx.shadowColor = "rgba(0,0,0,.55)";
    ctx.shadowBlur = 20;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#7a4d00";
    ctx.stroke();
    const coAnh = veAnhNguoi(ctx, st.anhNguoi, cx, cy, rt * 0.8, "#fff3b8");
    ctx.beginPath();
    for (let i = 0; i < (coAnh ? 0 : 10); i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? rt * 0.3 : rt * 0.66;
      ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = "#fffbea";
    ctx.fill();
    // Kim vàng từ tâm, mũi ngọc đỏ.
    const a = (GOC_KIM[st.kim] ?? GOC_KIM.tren) + (st.rung || 0);
    const dai = r * 0.86;
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.shadowColor = "rgba(0,0,0,.5)";
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(r * 0.1, -r * 0.045);
    ctx.lineTo(dai - r * 0.06, -r * 0.014);
    ctx.lineTo(dai - r * 0.06, r * 0.014);
    ctx.lineTo(r * 0.1, r * 0.045);
    ctx.closePath();
    const gk = ctx.createLinearGradient(0, -r * 0.05, 0, r * 0.05);
    gk.addColorStop(0, "#fff3b8");
    gk.addColorStop(0.5, "#e0a526");
    gk.addColorStop(1, "#8a5a00");
    ctx.fillStyle = gk;
    ctx.fill();
    const x = dai - r * 0.04;
    ctx.beginPath();
    ctx.moveTo(x + r * 0.07, 0);
    ctx.lineTo(x, -r * 0.045);
    ctx.lineTo(x - r * 0.05, 0);
    ctx.lineTo(x, r * 0.045);
    ctx.closePath();
    const gn = ctx.createLinearGradient(x - r * 0.05, -r * 0.05, x + r * 0.07, r * 0.05);
    gn.addColorStop(0, "#ff8a9a");
    gn.addColorStop(0.5, "#e0102f");
    gn.addColorStop(1, "#7a0010");
    ctx.fillStyle = gn;
    ctx.shadowColor = "rgba(255,40,80,.8)";
    ctx.shadowBlur = 16;
    ctx.fill();
    ctx.restore();
  }

  // ctx: context 2D của canvas cỡ `co` px (đã nhân DPR). st: { kieu, kim,
  // goc, o: [chữ], oSang, rung, dangQuay, thoiGian }.
  function ve(ctx, co, st) {
    const kieu = chuanKieu(st.kieu);
    const k = KIEU[kieu];
    const o = Array.isArray(st.o) && st.o.length >= 2 ? st.o : ["…", "…"];
    if (k.svga) veSvga(ctx, co, k, kieu, st, o);
    else veCoDien(ctx, co, k, st, o);
  }

  // Ô nằm dưới kim với góc quay `goc` và n ô.
  function oDuoiKim(goc, n, kim) {
    const seg = TAU / n;
    const a = ((((GOC_KIM[kim] ?? GOC_KIM.tren) - goc) % TAU) + TAU) % TAU;
    return Math.floor(a / seg) % n;
  }

  // Góc cuối để ô `trung` dừng dưới kim, sau ít nhất `vong` vòng tính từ
  // `tu`. `lech` ∈ (-0.5, 0.5): dừng lệch tâm ô bao nhiêu.
  function gocDich(tu, n, trung, kim, vong, lech) {
    const seg = TAU / n;
    let dich = (GOC_KIM[kim] ?? GOC_KIM.tren) - (trung + 0.5 + lech) * seg;
    const it = tu + vong * TAU;
    dich += TAU * Math.ceil((it - dich) / TAU);
    return dich;
  }

  // Nạp sẵn ảnh hai kiểu SVGA để đổi kiểu không bị một nhịp trống.
  Object.keys(KIEU).forEach((ma) => KIEU[ma].svga && taiSkin(ma));

  return {
    ve,
    oDuoiKim,
    gocDich,
    KIEU: Object.fromEntries(Object.entries(KIEU).map(([ma, k]) => [ma, k.ten])),
    khiKhungSan: (f) => nghe.add(f),
  };
})();
