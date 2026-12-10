// Khung vinh danh — trang OBS (26-10-2026). Câm và ngốc như mọi trang OBS
// khác: server (server/vinh-danh.js) quyết định ai đứng trên thẻ nào, trang chỉ
// vẽ theo tin "vinh-danh".
(function () {
  "use strict";

  const qs = new URLSearchParams(location.search);
  const CHI_THE = qs.get("the") || "";
  const MAU = qs.get("mau") === "1" || qs.get("chinh") === "1";
  const san = document.getElementById("vd-san");
  if (CHI_THE) san.classList.add("mot");

  const ANH_MAU = "/vao-phong/tim-doi/avt-nguoi-gui.png";
  const MAU_THEO_HANG = { 1: "vang", 2: "bac", 3: "dong" };
  // Ô ảnh của ba khung Top hoàng gia: tâm (256, 266), bán kính 145 trên 512×512
  // (cùng số với likeboard/top-frames/gumballz-live-adapter.css).
  const LO_TOP_FRAMES = { cx: 256, cy: 266, r: 145, rong: 512, cao: 512 };

  const DONG_XU =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><defs><radialGradient id="vd-xu-mau" cx="35%" cy="30%" r="75%">' +
    '<stop offset="0" stop-color="#fff4b8"/><stop offset=".45" stop-color="#ffd23f"/><stop offset="1" stop-color="#d98a00"/>' +
    '</radialGradient></defs><circle cx="12" cy="12" r="11" fill="url(#vd-xu-mau)" stroke="#a86200" stroke-width="1.2"/>' +
    '<path d="M12 7.2l1.4 3 3.2.4-2.3 2.2.6 3.2-2.9-1.6-2.9 1.6.6-3.2-2.3-2.2 3.2-.4z" fill="#c27400" opacity=".85"/></svg>';
  const so = (n) => new Intl.NumberFormat("vi-VN").format(Math.max(0, Math.round(Number(n) || 0)));

  let khungDs = [];
  const daVe = new Map(); // id thẻ → { el, khung, canvas, ctx, anhKhung, nguoiKhoa, xu }
  const anhTop = new Map(); // hạng → Promise<images>

  function napTopFrames(hang) {
    if (!anhTop.has(hang)) anhTop.set(hang, window.GumballZTopFrames.load(hang, "/likeboard/top-frames"));
    return anhTop.get(hang);
  }

  function taoThe(t) {
    const el = document.createElement("div");
    el.className = "vd-the";
    el.innerHTML =
      '<div class="vd-khung"><div class="vd-avt-trong"></div><img class="vd-avt" alt="" hidden /></div>' +
      '<div class="vd-chu"><div class="vd-ten-o"><i class="vd-ngoc trai"></i><div class="vd-ten"><span class="vd-ten-chu"></span></div><i class="vd-ngoc phai"></i></div>' +
      '<div class="vd-duoi"><span class="vd-nhan"></span><span class="vd-xu"></span></div></div>';
    return { el, khung: null };
  }

  // Đặt ảnh avatar đúng vào ô tròn của khung.
  function datLo(o, lo) {
    const s = o.el.querySelector(".vd-khung");
    const pct = (v, tong) => (v / tong) * 100 + "%";
    for (const a of s.querySelectorAll(".vd-avt, .vd-avt-trong")) {
      a.style.left = pct(lo.cx - lo.r, lo.rong);
      a.style.top = pct(lo.cy - lo.r, lo.cao);
      a.style.width = pct(lo.r * 2, lo.rong);
      a.style.height = pct(lo.r * 2, lo.cao);
    }
  }

  function datKhung(o, k, t) {
    const khoa = k.loai === "v3" ? `${k.ma}|${t?.kieuKhung || "dong"}` : k.ma;
    if (o.khung === khoa) return;
    o.khung = khoa;
    const s = o.el.querySelector(".vd-khung");
    for (const cu of s.querySelectorAll("canvas, .vd-anh-khung")) cu.remove();
    o.player?.clear?.();
    o.player = null;
    o.v3 = null;
    o.tenV3 = null;
    o.canvas = null;
    o.ctx = null;
    o.anh = null;
    if (k.loai === "v3") return dungV3(o, k, t?.kieuKhung === "tinh" ? "tinh" : "dong");
    if (k.loai === "top-frames") {
      datLo(o, LO_TOP_FRAMES);
      const c = document.createElement("canvas");
      c.width = c.height = 512;
      s.append(c);
      o.canvas = c;
      o.ctx = c.getContext("2d");
      napTopFrames(k.hang).then((imgs) => {
        if (o.canvas === c) o.anh = imgs;
      }, () => {});
      return;
    }
    datLo(o, { ...k.lo, rong: k.rong, cao: k.cao });
    if (k.loai === "lop") {
      s.append(dungLop(k));
      return;
    }
    const laVideo = /\.webm(\?|$)/i.test(k.anh);
    const m = document.createElement(laVideo ? "video" : "img");
    m.className = "vd-anh-khung";
    m.src = k.anh;
    if (laVideo) {
      m.muted = true;
      m.loop = true;
      m.autoplay = true;
      m.playsInline = true;
      m.play?.().catch(() => {});
    }
    s.append(m);
  }

  // Khung V3 (Codex, 27-10-2026). Một phép thu phóng đều cho cả khung: canvas
  // 1024×1024 hiện đúng cỡ --s, avatar danh nghĩa tâm (512,532) R210 nằm DƯỚI
  // khung — đúng công thức frameLayout() của ghep-khung.js (s = D/420). Bảng tên
  // vẽ sẵn trong khung; tên đi vào ô chữ 560×44 tại (232,932): SVGA thay bằng
  // imageKey "name", PNG đặt một canvas cùng chỗ — hai kiểu cùng một texture.
  function dungV3(o, k, kieu) {
    const s = o.el.querySelector(".vd-khung");
    datLo(o, { ...k.lo, rong: k.rong, cao: k.cao });
    o.v3 = { k, kieu };
    const pct = (v, tong) => (v / tong) * 100 + "%";
    const anhTinh = () => {
      const im = document.createElement("img");
      im.className = "vd-anh-khung vd-v3-anh";
      im.src = k.anh;
      im.alt = "";
      s.append(im);
      const c = document.createElement("canvas");
      c.className = "vd-anh-khung vd-v3-ten";
      Object.assign(c.style, {
        left: pct(k.oTen.x, k.rong),
        top: pct(k.oTen.y, k.cao),
        width: pct(k.oTen.rong, k.rong),
        height: pct(k.oTen.cao, k.cao),
      });
      s.append(c);
      o.v3.canvasTen = c;
      o.tenV3 = null;
      veTenV3(o);
    };
    if (kieu === "tinh" || !window.SVGA) return anhTinh();
    const g = document.createElement("div");
    g.className = "vd-anh-khung vd-v3-svga";
    s.append(g);
    const player = new window.SVGA.Player(g);
    player.loops = 0;
    player.setContentMode?.("AspectFit");
    o.player = player;
    const parser = new window.SVGA.Parser();
    parser.load(
      k.svga,
      (item) => {
        if (o.player !== player) return;
        o.v3.svga = true;
        player.setVideoItem(item);
        o.tenV3 = null;
        veTenV3(o);
        player.startAnimation();
      },
      () => {
        // SVGA hỏng / không nạp được: lùi về ảnh PNG cùng bố cục.
        if (o.player !== player) return;
        g.remove();
        o.player = null;
        anhTinh();
      }
    );
  }

  // Vẽ (lại) tên vào ô chữ của khung V3 — chỉ khi chữ đổi.
  // Ảnh chữ alpha đúng cỡ ô chữ của khung (V3: 560×44 chữ trắng; bộ Cute: 380×64,
  // chữ màu theo tông + viền trắng). Đo mực chữ cả hai chiều (dấu tiếng Việt) bằng
  // AvatarFrameV3.fitNameText: giảm cỡ trước, chỉ thêm "…" khi vẫn không vừa.
  function veAnhTen(canvas, chu, oTen) {
    const w = Math.max(1, Math.round(oTen?.rong || 560));
    const h = Math.max(1, Math.round(oTen?.cao || 44));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    const vien = oTen?.vien || null;
    const tuyChon = {
      weight: oTen?.dam || 800,
      family: '"Segoe UI", "Be Vietnam Pro", Arial, sans-serif',
      maxFont: h,
      // V4: bàn giao ghi minFont 12 trong khung.json; khung khác: 45% chiều cao ô.
      minFont: oTen?.minFont || Math.max(10, Math.round(h * 0.45)),
      // chừa chỗ cho nét viền để viền cũng nằm trong ô
      padding: vien ? Math.ceil(h * 0.08) + 2 : 2,
    };
    const fit = window.AvatarFrameV3.fitNameText;
    const kq = fit(ctx, chu, w, h, tuyChon);
    if (!kq.text) return kq;
    // Ô cao (bộ Cute, ≥ 56 px) mà tên dài phải thu nhỏ quá nửa chiều cao: thử
    // ngắt hai dòng ở dấu cách gần giữa nhất; chỉ dùng khi chữ to hơn rõ (≥ 15%).
    let dong = [{ ...kq, cy: h / 2 }];
    const tu = String(chu).normalize("NFC").trim().split(/\s+/);
    if (oTen?.haiDong && h >= 56 && tu.length > 1 && kq.fontSize < h * 0.55) {
      let tot = null;
      for (let i = 1; i < tu.length; i++) {
        const a = tu.slice(0, i).join(" ");
        const b = tu.slice(i).join(" ");
        const opt = { ...tuyChon, maxFont: Math.floor(h / 2), minFont: 8, padding: Math.max(1, Math.round(tuyChon.padding / 2)) };
        const ka = fit(ctx, a, w, h / 2, opt);
        const kb = fit(ctx, b, w, h / 2, opt);
        if (ka.ellipsized || kb.ellipsized) continue;
        const co = Math.min(ka.fontSize, kb.fontSize);
        if (!tot || co > tot.co) tot = { co, a, b };
      }
      if (tot && tot.co >= kq.fontSize * 1.15) {
        const ctxDo = (s) => {
          ctx.font = `${tuyChon.weight} ${tot.co}px ${tuyChon.family}`;
          const m = ctx.measureText(s);
          return { text: s, fontSize: tot.co, metrics: { left: m.actualBoundingBoxLeft || 0, right: m.actualBoundingBoxRight || m.width, ascent: m.actualBoundingBoxAscent || tot.co * 0.8, descent: m.actualBoundingBoxDescent || tot.co * 0.2 } };
        };
        dong = [{ ...ctxDo(tot.a), cy: h / 4 }, { ...ctxDo(tot.b), cy: (h * 3) / 4 }];
      }
    }
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    for (const d of dong) {
      ctx.font = `${tuyChon.weight} ${d.fontSize}px ${tuyChon.family}`;
      const px = (w + d.metrics.left - d.metrics.right) / 2;
      const py = d.cy + (d.metrics.ascent - d.metrics.descent) / 2;
      if (vien) {
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.max(2, d.fontSize * 0.16);
        ctx.strokeStyle = vien;
        ctx.strokeText(d.text, px, py);
      }
      ctx.fillStyle = oTen?.mau || "#ffffff";
      ctx.fillText(d.text, px, py);
    }
    return { ...kq, dong: dong.map((d) => d.text), fontSize: dong[0].fontSize };
  }

  // Vẽ (lại) tên vào ô chữ của khung V3 / Cute — chỉ khi chữ đổi.
  function veTenV3(o) {
    const v = o.v3;
    if (!v || !window.AvatarFrameV3) return;
    const chu = o.tenHien || "";
    if (o.tenV3 === chu) return;
    if (v.canvasTen) {
      veAnhTen(v.canvasTen, chu, v.k.oTen);
      o.tenV3 = chu;
      return;
    }
    if (!v.svga || !o.player) return;
    const c = document.createElement("canvas");
    veAnhTen(c, chu, v.k.oTen);
    const im = new Image();
    im.src = c.toDataURL("image/png");
    const player = o.player;
    o.tenV3 = chu;
    // Ảnh phải giải mã xong rồi mới đưa vào player (ghi chú bàn giao V3).
    im.decode().then(
      () => {
        if (o.player === player && o.tenV3 === chu) player.setImage(im, v.k.oTen?.imageKey || "name");
      },
      () => {}
    );
  }

  // Khung nhiều lớp: mỗi lớp một <img> cùng cỡ, chuyển động quanh tâm của nó
  // (cánh vỗ, vương miện nhấp nhô, đế thở), thêm vệt sáng chạy quanh vòng (mặt
  // nạ = chính ảnh vòng) và hạt lấp lánh. Chuyển động nhỏ thôi: lớp ChatGPT tách
  // chỉ vẽ tiếp một phần chỗ bị che, xoay mạnh là lộ mối nối.
  function dungLop(k) {
    const g = document.createElement("div");
    g.className = "vd-anh-khung vd-lop";
    const pct = (v, tong) => (v / tong) * 100 + "%";
    let vong = null;
    for (const l of k.lop) {
      const im = document.createElement("img");
      im.src = l.anh;
      im.alt = "";
      im.className = `vd-lop-anh vd-lop-${l.chuyen}`;
      if (l.tam) im.style.transformOrigin = `${pct(l.tam[0], k.rong)} ${pct(l.tam[1], k.cao)}`;
      g.append(im);
      if (l.chuyen === "vong") vong = l.anh;
    }
    if (vong) {
      const sang = document.createElement("div");
      sang.className = "vd-lop-sang";
      sang.style.webkitMaskImage = sang.style.maskImage = `url("${vong}")`;
      // Vệt sáng nằm ngay sau lớp vòng: cánh và vương miện vẫn đè lên trên.
      g.querySelector(".vd-lop-vong")?.after(sang);
    }
    for (let i = 0; i < 7; i++) {
      const h = document.createElement("i");
      h.className = "vd-hat";
      const goc = (i / 7) * Math.PI * 2 + 0.4;
      const r = (k.lo.r / k.rong) * 100 * (1.12 + (i % 3) * 0.08);
      h.style.left = 50 + Math.cos(goc) * r + "%";
      h.style.top = (k.lo.cy / k.cao) * 100 + Math.sin(goc) * r + "%";
      h.style.animationDelay = `${(i * 0.53) % 2.4}s`;
      g.append(h);
    }
    return g;
  }

  function mauCua(t, k) {
    if (k?.mau) return k.mau;
    if (k?.loai === "top-frames") return MAU_THEO_HANG[k.hang] || "vang";
    return MAU_THEO_HANG[t.hang] || "vang";
  }

  function ve(st) {
    khungDs = Array.isArray(st?.khung) ? st.khung : [];
    const tatCa = st?.config?.bat === false ? [] : Array.isArray(st?.the) ? st.the : [];
    const ds = tatCa.filter((t) => (CHI_THE ? t.id === CHI_THE : t.bat));
    const giu = new Set();
    for (const t of ds) {
      let nguoi = t.nguoi;
      let mau = false;
      if (!nguoi) {
        if (!MAU) continue;
        mau = true;
        nguoi = { ten: t.cheDo === "tay" && t.tiktokId ? "@" + t.tiktokId : `Top ${t.hang}`, avatar: ANH_MAU, xu: 99999 };
      }
      // Khung xem trước: người gõ tay chưa thấy ảnh thì dùng ảnh mẫu để thấy chỗ avatar.
      if (MAU && !nguoi.avatar) nguoi = { ...nguoi, avatar: ANH_MAU };
      giu.add(t.id);
      let o = daVe.get(t.id);
      if (!o) {
        o = taoThe(t);
        daVe.set(t.id, o);
      }
      san.append(o.el); // giữ đúng thứ tự thẻ
      const k = khungDs.find((x) => x.ma === t.khung) || khungDs[0];
      if (k) datKhung(o, k, t);
      o.el.dataset.boCuc = t.boCuc;
      o.el.dataset.loai = k?.loai || "";
      o.el.style.setProperty("--hut", k?.day && k?.cao ? String(Math.min(1, (k.day + 8) / k.cao)) : "1");
      o.el.dataset.mau = mauCua(t, k);
      o.el.classList.toggle("mau", mau);
      // 26-10-2026 (chủ: "khung trên live nhỏ, không đẹp"): 100% = 340px trên
      // khung hình 1080 (trước 220px). Top 1 to hơn 20% ở bố cục bục vinh danh.
      o.el.style.setProperty("--s0", `${Math.round(3.4 * (t.co || 100))}px`);
      o.el.dataset.hang = !CHI_THE && t.cheDo === "tu-dong" && t.hang <= 3 ? String(t.hang) : "";

      const khoa = `${nguoi.id || ""}|${nguoi.ten}`;
      if (o.nguoiKhoa && o.nguoiKhoa !== khoa) {
        o.el.classList.remove("doi-nguoi");
        void o.el.offsetWidth;
        o.el.classList.add("doi-nguoi");
      }
      if (o.xu != null && o.xu !== nguoi.xu && o.nguoiKhoa === khoa) {
        o.el.classList.remove("doi-xu");
        void o.el.offsetWidth;
        o.el.classList.add("doi-xu");
      }
      o.nguoiKhoa = khoa;
      o.xu = nguoi.xu;

      const img = o.el.querySelector(".vd-avt");
      if (nguoi.avatar) {
        if (img.getAttribute("src") !== nguoi.avatar) img.src = nguoi.avatar;
        img.hidden = false;
        img.onerror = () => (img.hidden = true);
      } else img.hidden = true;
      o.el.querySelector(".vd-ten-chu").textContent = nguoi.ten || "";
      o.tenHien = nguoi.ten || "";
      veTenV3(o);

      const hienNhan = (t.duoi === "nhan" || t.duoi === "ca-hai") && t.nhan;
      const hienXu = t.duoi === "xu" || t.duoi === "ca-hai";
      const nhanEl = o.el.querySelector(".vd-nhan");
      const xuEl = o.el.querySelector(".vd-xu");
      nhanEl.textContent = hienNhan ? t.nhan : "";
      nhanEl.hidden = !hienNhan;
      xuEl.innerHTML = hienXu ? so(nguoi.xu) + DONG_XU : "";
      xuEl.hidden = !hienXu;
      o.el.querySelector(".vd-duoi").hidden = !hienNhan && !hienXu;
    }
    // Bục vinh danh: có thẻ Top 1–3 tự động trên cùng một trang thì Top 1 đứng
    // giữa, Top 2 trái, Top 3 phải (thứ tự CSS theo data-hang).
    san.classList.toggle("buc", !CHI_THE && [...daVe.values()].some((o) => o.el.dataset.hang));
    for (const [id, o] of daVe) {
      if (giu.has(id)) continue;
      o.el.remove();
      daVe.delete(id);
    }
  }

  // Một vòng vẽ cho mọi khung canvas (30 hình/giây, 120 hình một vòng — như
  // khung Top trong hủ quà).
  let batDau = null;
  let cuoi = -1;
  function nhip(t) {
    if (batDau === null) batDau = t;
    const hinh = Math.floor((t - batDau) * 0.03) % 120;
    if (hinh !== cuoi && !document.hidden) {
      cuoi = hinh;
      for (const o of daVe.values()) {
        if (!o.ctx || !o.anh) continue;
        o.ctx.clearRect(0, 0, 512, 512);
        window.GumballZTopFrames.draw(o.ctx, o.anh, hinh, { effects: true, label: false });
      }
    }
    requestAnimationFrame(nhip);
  }
  requestAnimationFrame(nhip);

  const socket = io();
  socket.on("vinh-danh", ve);
  window.GumballZVinhDanh = { ve };
})();
