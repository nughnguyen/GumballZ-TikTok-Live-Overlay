// Trò chơi trên Hủ quà — phe TRỘM (Đạo Chích) và phe TRẢ (Thiên Thần Hộ Mệnh).
//
// 27-10-2026 (chủ): luật chơi giữ nguyên (cấp 1–4 theo xu, khiên, các kết quả),
// đổi phần diễn:
//   • TRỘM — kiểu "Đào vàng": nhân vật đứng trên trạm tời GIỮA phía trên miệng
//     hủ, lắc dây rồi phóng đầu gắp xuống lòng hủ, khép càng, kéo quà lên trạm.
//     Cấp càng cao đầu gắp càng hiện đại: móc sắt (dây thừng) → càng máy gắp thú
//     (xích) → càng robot thuỷ lực (cáp) → gắp năng lượng thiên hà (tia sáng).
//   • TRẢ — nhân vật phe cứu lái máy bay bay ngang trái → phải, quà rơi từ cửa
//     hàng ở bụng máy bay xuống miệng hủ. Cấp càng cao máy bay càng xịn: máy bay
//     giấy → hai tầng cánh → phản lực pha lê → phi thuyền phượng hoàng.
// Ảnh: public/likeboard/tro-choi/gap/ (tạo bằng ChatGPT, xuất bằng
// tools/gap-qua/xuat.py — NEO bên dưới chép từ đó). Bản diễn cũ (nhân vật đứng
// cạnh hủ) ở tools/gap-qua/hu-tro-choi.cu.js.
//
// Viên quà do hu-qua.js điều khiển; ở đây chỉ báo đúng lúc qua các hàm tc gửi
// kèm: khiKep() (càng vừa khép — quà bắt đầu bám đầu gắp, đọc vị trí đầu gắp
// bằng dauGap()), khiVao() (kéo tới trạm — quà biến mất), khiTha(i, [lx, ly])
// (cửa hàng máy bay đang ở đó — thả món thứ i), boQua() (lượt bị bỏ khỏi hàng
// chờ — xả hết cho khỏi treo viên quà). Toạ độ: hệ #hu-than (rộng 440).
(function () {
  // Sân khấu phủ kín màn hình (27-10-2026): trạm và đường bay là khối kéo thả
  // riêng (tramgap / maybay), không còn đứng trên hủ.
  const sanEl = document.getElementById("tc-san") || document.getElementById("hu-san-choi");
  const tramKhoi = document.getElementById("khoi-tramgap");
  const tramMau = document.getElementById("tg-tram-mau");
  const bayKhoi = document.getElementById("khoi-maybay");
  const bayMau = document.getElementById("tg-bay-mau");
  const khienEl = document.getElementById("hu-khien-nhan");
  const khienSoEl = document.getElementById("hu-khien-so");
  const thanEl = document.getElementById("hu-than");
  const khoiEl = document.getElementById("khoi-hu");
  if (!sanEl || !thanEl) return;

  const V = "?v=20261027-gap";
  const ANH = (ten) => `/likeboard/tro-choi/gap/${ten}.webp${V}`;
  // r × c = cỡ ảnh đã xuất; x, y = điểm neo theo tỉ lệ ảnh (trạm: chỗ dây ra;
  // máy bay: cửa hàng); gap.om = đáy càng khi khép (chỗ ôm quà ≈ 0.8 × om).
  const NEO = {"tram1": {"r": 400, "c": 495, "x": 0.5061, "y": 1}, "gap1": {"r": 220, "c": 219, "x": 0.4995, "om": 0.95}, "bay1": {"r": 560, "c": 287, "x": 0.4997, "y": 0.9889}, "tram2": {"r": 400, "c": 538, "x": 0.4817, "y": 1}, "gap2": {"r": 220, "c": 210, "x": 0.4987, "om": 0.95}, "bay2": {"r": 560, "c": 282, "x": 0.4942, "y": 0.906}, "tram3": {"r": 400, "c": 413, "x": 0.5064, "y": 1}, "gap3": {"r": 220, "c": 206, "x": 0.4975, "om": 0.95}, "bay3": {"r": 560, "c": 223, "x": 0.5023, "y": 0.9986}, "tram4": {"r": 400, "c": 381, "x": 0.494, "y": 1}, "gap4": {"r": 220, "c": 217, "x": 0.4996, "om": 0.9378}, "bay4": {"r": 560, "c": 277, "x": 0.4977, "y": 0.8023}};

  // Tải trước để lúc có quà là hình hiện ngay.
  for (let n = 1; n <= 4; n++)
    for (const t of [`tram-${n}`, `gap-${n}-mo`, `gap-${n}-dong`, `bay-${n}`]) new Image().src = ANH(t);


  const hangDoi = [];
  let dangDien = false;
  let soKhienHienTai = 0;
  let dau = null; // vị trí đầu gắp hiện tại (chỗ ôm quà) — hu-qua.js đọc mỗi khung

  const kep = (v, a, b) => Math.min(b, Math.max(a, v));
  const capCua = (tc) => kep(Number(tc?.cap) || 1, 1, 4);
  // Cỡ theo cấp (27-10-2026, chủ): cấp thấp nhỏ, cấp càng cao càng to — nhân
  // thêm vào cỡ khối mà người dùng đã chỉnh (100% khối ≈ giữa cấp 2 và 3).
  const CO_CAP = { 1: 0.78, 2: 0.92, 3: 1.1, 4: 1.32 };
  const thoat = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // ---------- Nhãn "Đã bị trộm mất … xu" (thay cho khiên, 27-10-2026) ----------
  let xuMatHienTai = 0;
  function capNhatMatXu(xu) {
    const moi = Math.max(0, Math.round(Number(xu) || 0));
    const cu = xuMatHienTai;
    xuMatHienTai = moi;
    if (!khienEl || !khienSoEl) return;
    khienSoEl.textContent = moi.toLocaleString("vi-VN");
    khienEl.hidden = moi <= 0;
    if (moi !== cu && moi > 0) {
      khienEl.classList.remove("nay");
      void khienEl.offsetWidth;
      khienEl.classList.add("nay");
    }
  }
  // Khiên đã bỏ — giữ tên hàm cho hu-qua.js cũ gọi, không làm gì.
  function capNhatKhien() {}

  // ---------- Chữ kết quả (theo số món thực tế) ----------
  function chuKetQua(tc) {
    const so = Math.max(1, Number(tc.soThucTe) || (Array.isArray(tc.vienTacDong) ? tc.vienTacDong.length : 1));
    const xu = Math.max(0, Number(tc.tongXuTacDong) || 0).toLocaleString("vi-VN");
    if (tc.phe === "trom") {
      if (tc.ketQua === "that-bai") return "💨 Gắp trượt — tay không!";
      if (tc.ketQua === "hu-trong") return "💨 Hủ đang trống trơn!";
      if (tc.ketQua === "qua-nang") return "😵 Quà trong hủ quá nặng — gắp không nổi!";
      return `🪝 Trộm ${so} món · ${xu} xu!`;
    }
    if (tc.ketQua === "qua-nang") return "😵 Quà bị trộm quá lớn — cần bậc cao hơn!";
    if (tc.ketQua === "ban-phuoc") return `✈️ Thả tặng ${so} món quà vào hủ!`;
    return `✈️ Trả lại ${so} món · ${xu} xu!`;
  }

  // ---------- Hạt lấp lánh ----------
  function hat(x, y, ds, so = 8, banKinh = 50) {
    for (let i = 0; i < so; i++) {
      const sp = document.createElement("span");
      sp.className = "tc-hat";
      sp.textContent = ds[i % ds.length];
      sp.style.left = `${x}px`;
      sp.style.top = `${y}px`;
      sanEl.appendChild(sp);
      const g = (Math.PI * 2 * i) / so + Math.random() * 0.4;
      const r = banKinh * (0.6 + Math.random() * 0.6);
      sp.animate(
        [
          { transform: "translate(-50%,-50%) scale(.3)", opacity: 1 },
          { transform: `translate(calc(-50% + ${Math.cos(g) * r}px), calc(-50% + ${Math.sin(g) * r}px)) scale(1)`, opacity: 0 },
        ],
        { duration: 700 + Math.random() * 300, easing: "cubic-bezier(.16,.84,.3,1)", fill: "forwards" }
      ).onfinish = () => sp.remove();
    }
  }

  // Chữ kết quả: lượt gắp đặt cạnh phải trạm (x), lượt máy bay đặt giữa ngay
  // dưới đường bay — không đè lên thanh báo phía trên.
  function nhanKetQua(tc, y, x, giua) {
    const el = document.createElement("div");
    el.className = `tc-ket-qua-nhan tg-kq phe-${tc.phe === "cuu" ? "cuu" : "trom"}${x != null ? " ben-phai" : ""}`;
    el.textContent = chuKetQua(tc);
    el.style.top = `${y}px`;
    el.style.left = `${x != null ? x : giua}px`;
    sanEl.appendChild(el);
  }

  // ---------- Toạ độ ----------
  // Sân khấu (#tc-san) phủ kín màn hình, tính bằng px màn hình. Hủ có hệ toạ độ
  // riêng (rộng 440) — đổi qua lại theo hộp #hu-than đang thấy.
  function heHu() {
    const r = thanEl.getBoundingClientRect();
    const s = r.width / 440 || 1;
    return { raMH: (lx, ly) => [r.left + lx * s, r.top + ly * s], veHu: (x, y) => [(x - r.left) / s, (y - r.top) / s], s };
  }

  // ---------- Lượt TRỘM: trạm (khối "tramgap") + đầu gắp ----------
  function dienGap(tc, xong) {
    const cap = capCua(tc);
    const kq = tc.ketQua || "thanh-cong";
    const nt = NEO[`tram${cap}`];
    const ng = NEO[`gap${cap}`];
    tramKhoi?.classList.add("dang-dien");
    if (tramMau) {
      tramMau.src = ANH(`tram-${cap}`);
      // Phóng quanh chỗ dây ra (đáy giữa) để trạm không trôi chỗ khi đổi cấp.
      tramMau.style.transformOrigin = `${nt.x * 100}% 100%`;
      tramMau.style.transform = `scale(${CO_CAP[cap]})`;
    }

    const tay = document.createElement("div");
    tay.className = `tg-tay cap-${cap}`;
    tay.innerHTML = `<div class="tg-day"></div><img class="tg-dau" alt="" src="${ANH(`gap-${cap}-mo`)}" />`;
    sanEl.append(tay);
    const day = tay.querySelector(".tg-day");
    const dauEl = tay.querySelector(".tg-dau");

    // Đo lại mỗi khung: khối có thể đang bị kéo, hủ có thể đổi cỡ.
    function goc0() {
      const r = (tramMau || tramKhoi).getBoundingClientRect();
      const w = r.width || 260;
      // Ảnh chưa tải xong (cao 0) thì lấy theo tỉ lệ ảnh.
      const h = r.height || (w * nt.c) / nt.r;
      return { x: r.left + nt.x * w, y: r.top + nt.y * h, w };
    }
    const hh = heHu();
    const yMieng = Number(tc.gap?.yMieng) || 60;
    const dichHu = tc.gap ? [tc.gap.lx, tc.gap.ly] : [220, 300];
    if (kq === "bi-chan") dichHu[1] = yMieng + 4;

    const T_VAO = 380;
    const T_LAC = 760;
    const T_XUONG = 760 - (cap - 1) * 50;
    const T_KEP = 260;
    const T_LEN = (kq === "bi-chan" ? 600 : 1150) - (cap - 1) * 90;
    const T_KQ = 1100;
    const t1 = T_VAO, t2 = t1 + T_LAC, t3 = t2 + T_XUONG, t4 = t3 + T_KEP, t5 = t4 + T_LEN, t6 = t5 + T_KQ;

    let daKep = false;
    let daVao = false;
    const batDau = performance.now();

    function buoc(bayGio) {
      const t = bayGio - batDau;
      const g = goc0();
      const wGap = g.w * 0.46;
      const hGap = (wGap * ng.c) / ng.r;
      const om = ng.om * 0.8 * hGap;
      const [dx0, dy0] = hh.raMH(dichHu[0], dichHu[1]);
      const dx = dx0 - g.x;
      const dy = dy0 - g.y;
      // Quà nằm cao hơn trạm (trạm kéo xuống thấp) vẫn với tới: góc theo đúng hướng.
      const gocDich = Math.atan2(-dx, dy);
      const daiDich = Math.max(20, Math.hypot(dx, dy) - om);
      const daiNgan = g.w * 0.08;
      let dai = daiNgan;
      let goc = 0;

      if (t < t1) {
        const u = t / t1;
        if (tramMau) {
          tramMau.style.opacity = String(u);
          tramMau.style.translate = `0 ${(1 - u) * -40}px`;
        }
      } else if (t < t2) {
        if (tramMau) {
          tramMau.style.opacity = "1";
          tramMau.style.translate = "0 0";
        }
        // Lắc như con lắc rồi dừng đúng hướng quà (kiểu Đào vàng).
        const u = (t - t1) / T_LAC;
        goc = gocDich * u + 0.5 * Math.sin(u * Math.PI * 3) * (1 - u);
      } else if (t < t3) {
        goc = gocDich;
        const u = (t - t2) / T_XUONG;
        dai = daiNgan + (daiDich - daiNgan) * (1 - Math.pow(1 - u, 2));
      } else if (t < t4) {
        goc = gocDich;
        dai = daiDich;
      } else if (t < t5) {
        const u = (t - t4) / T_LEN;
        // Có quà thì kéo nặng (chậm đầu), không quà thì bật lên nhanh.
        const e = kq === "thanh-cong" ? u * u * (3 - 2 * u) : 1 - Math.pow(1 - u, 2);
        dai = daiDich + (daiNgan - daiDich) * e;
        goc = gocDich * (1 - e);
      }

      tay.style.left = `${g.x}px`;
      tay.style.top = `${g.y}px`;
      tay.style.transform = `rotate(${goc}rad)`;
      day.style.height = `${dai}px`;
      dauEl.style.width = `${wGap}px`;
      dauEl.style.left = `${-ng.x * wGap}px`;
      dauEl.style.top = `${dai}px`;
      const d = dai + om;
      const tipX = g.x - Math.sin(goc) * d;
      const tipY = g.y + Math.cos(goc) * d;
      const [lx, ly] = hh.veHu(tipX, tipY);
      dau = { lx, ly };

      if (t >= t3 && !daKep) {
        daKep = true;
        dauEl.src = ANH(`gap-${cap}-dong`);
        if (kq === "bi-chan") {
          thanEl.classList.add("tc-chan-khien");
          hat(tipX, tipY, ["🛡️", "✨", "💥"], 9, 46);
        } else if (kq === "thanh-cong") {
          tc.khiKep?.();
          thanEl.classList.add("tc-rung-trom");
          hat(tipX, tipY, cap >= 3 ? ["⚡", "✨", "💎"] : ["✨", "⭐"], 6, 34);
        }
      }
      if (t >= t5 && !daVao) {
        daVao = true;
        if (kq === "thanh-cong") {
          tc.khiVao?.();
          hat(g.x, g.y - 20, cap >= 3 ? ["💸", "💎", "✨"] : ["✨", "🐾", "⭐"], 10, 60);
        }
        const r = (tramMau || tramKhoi).getBoundingClientRect();
        nhanKetQua(tc, r.top + r.height * 0.4, r.right + 8);
      }
      if (t >= t6) {
        const mo = String(kep(1 - (t - t6) / 360, 0, 1));
        if (tramMau) tramMau.style.opacity = mo;
        tay.style.opacity = mo;
        if (t >= t6 + 380) {
          dau = null;
          tramKhoi?.classList.remove("dang-dien");
          if (tramMau) {
            tramMau.style.opacity = "";
            tramMau.style.translate = "";
            tramMau.style.transform = "";
          }
          return xong();
        }
      }
      requestAnimationFrame(buoc);
    }
    requestAnimationFrame(buoc);
  }

  // ---------- Lượt TRẢ: máy bay bay ngang ở độ cao khối "maybay" ----------
  function dienMayBay(tc, xong) {
    const cap = capCua(tc);
    const nb = NEO[`bay${cap}`];
    const so = Math.max(0, Number(tc.soTha) || 0);
    bayKhoi?.classList.add("dang-dien");

    const bay = document.createElement("img");
    bay.className = `tg-bay cap-${cap}`;
    bay.src = ANH(`bay-${cap}`);
    bay.alt = "";
    sanEl.appendChild(bay);

    const hh = heHu();
    const T = 3600 - (cap - 1) * 250;
    let daTha = 0;
    let daKq = false;
    let hatLuc = 0;
    const batDau = performance.now();

    function buoc(bayGio) {
      const t = bayGio - batDau;
      const r = (bayMau || bayKhoi).getBoundingClientRect();
      const w = (r.width || 420) * CO_CAP[cap];
      const h = (w * nb.c) / nb.r;
      const yCua = r.top + nb.y * (r.height || h); // cửa hàng ở đúng độ cao khối
      const [xHu] = hh.raMH(220, 0);
      const cach = so > 1 ? Math.min(16, 130 / so) * hh.s : 0;
      const u = kep(t / T, 0, 1);
      // Vào nhanh, chậm lại giữa màn hình, ra nhanh.
      const e = u < 0.5 ? 0.5 * Math.pow(u * 2, 0.8) : 1 - 0.5 * Math.pow((1 - u) * 2, 0.8);
      const hx = -w * (1 - nb.x) - 30 + (innerWidth + w + 60) * e;
      const hy = yCua + Math.sin(t / 260) * 4;
      bay.style.width = `${w}px`;
      bay.style.left = `${hx - nb.x * w}px`;
      bay.style.top = `${hy - nb.y * h}px`;
      bay.style.rotate = `${Math.sin(t / 420) * 2 - 2}deg`;
      // Thả khi cửa hàng bay ngang qua trên hủ (hủ ở đâu cũng vậy).
      while (daTha < so && hx >= xHu + (daTha - (so - 1) / 2) * cach) {
        tc.khiTha?.(daTha, hh.veHu(hx, hy));
        if (daTha === 0) thanEl.classList.add("tc-sang-cuu");
        daTha++;
      }
      if (bayGio - hatLuc > (cap >= 3 ? 90 : 160) && hx > -20 && hx < innerWidth + 20) {
        hatLuc = bayGio;
        hat(hx - nb.x * w + w * 0.05, hy - h * 0.4, cap >= 4 ? ["🔥", "✨"] : cap >= 3 ? ["✨", "💎"] : ["✨", "💖"], 2, 18);
      }
      if (!daKq && daTha > 0) {
        daKq = true;
        nhanKetQua(tc, yCua + 18, null, xHu);
      }
      if (u >= 1) {
        while (daTha < so) tc.khiTha?.(daTha++, [220, -20]);
        bayKhoi?.classList.remove("dang-dien");
        return setTimeout(xong, 900);
      }
      requestAnimationFrame(buoc);
    }
    requestAnimationFrame(buoc);
  }

  // ---------- Hàng chờ ----------
  function dienLuot(muc) {
    const { tc } = muc;
    dangDien = true;
    sanEl.innerHTML = "";
    khoiEl?.classList.add("tc-choi");
    thanEl.classList.remove("tc-rung-trom", "tc-sang-cuu", "tc-chan-khien");
    const xong = () => {
      // Nhãn "đã bị trộm mất" đổi khi lượt diễn xong (quà đã vào trạm / đã rơi).
      if (tc.xuBiTrom != null) capNhatMatXu(tc.xuBiTrom);
      sanEl.innerHTML = "";
      thanEl.classList.remove("tc-rung-trom", "tc-sang-cuu", "tc-chan-khien");
      dangDien = false;
      if (hangDoi.length > 0) dienLuot(hangDoi.shift());
      else khoiEl?.classList.remove("tc-choi");
    };
    try {
      if (tc.phe === "cuu") dienMayBay(tc, xong);
      else dienGap(tc, xong);
    } catch (e) {
      console.error("[hu-tro-choi]", e);
      tc.boQua?.();
      xong();
    }
  }

  function dien(tc) {
    if (!tc) return;
    hangDoi.push({ tc });
    // Hàng chờ dài quá: bỏ lượt cũ nhất — nhưng xả quà của nó ngay, đừng để
    // viên quà treo lơ lửng chờ một đầu gắp không bao giờ tới.
    if (hangDoi.length > 6) {
      const bo = hangDoi.shift().tc;
      bo.boQua?.();
      if (bo.xuBiTrom != null) capNhatMatXu(bo.xuBiTrom);
    }
    if (!dangDien) dienLuot(hangDoi.shift());
  }

  // Vị trí đầu gắp (chỗ ôm quà) trong hệ toạ độ hủ — null khi không có lượt gắp.
  const dauGap = () => dau;

  // Giữ cho mã cũ: chỗ quà biến vào / bay ra khi không có lượt diễn (dự phòng).
  function toaDoNhanVat(tc) {
    return tc?.phe === "cuu" ? [220, -40] : [220, -4];
  }
  function nhunAnQua() {}

  window.HuTroChoi = { dien, capNhatKhien, capNhatMatXu, toaDoNhanVat, nhunAnQua, dauGap };
})();
