// HTS Studio — trang "cửa" (10-11-2026). Server: server/routes/studio-fx.js (/api/studio-fx/*).
//
// Hai việc: (1) vẽ lại ô #st-cua theo tình trạng Studio trên máy này (đang chạy / đã cài / có bản để tải /
// chưa phát hành — khi đó GIỮ NGUYÊN phần "Sắp ra mắt" viết sẵn trong index.html); (2) Cửa hàng hiệu ứng FX.
// Tên bộ, mô tả, tên tác giả là chữ do người dùng khác gõ → chỉ đưa vào trang bằng textContent, không innerHTML.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const bao = (chu, kieu) => (typeof window.thongBao === "function" ? window.thongBao(chu, kieu) : console.warn(chu));
  const hoi = (chu, nut) => (typeof window.hoiDialog === "function" ? window.hoiDialog(chu, nut) : Promise.resolve(false));
  const tao = (the, lop, chu) => {
    const e = document.createElement(the);
    if (lop) e.className = lop;
    if (chu != null) e.textContent = chu;
    return e;
  };
  async function goi(duong, body) {
    let res;
    try {
      res = await fetch("/api/studio-fx" + duong, body === undefined
        ? { cache: "no-store" }
        : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    } catch {
      throw Object.assign(new Error("Không gọi được app. Thử lại."), { matApp: true });
    }
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(d.error || `Lỗi ${res.status}.`), d, { status: res.status });
    return d;
  }
  const mb = (b) => (b >= 1048576 ? (b / 1048576).toFixed(b >= 10485760 ? 0 : 1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB");
  const kc = (n) => Number(n).toLocaleString("vi-VN") + " KC";

  // --- 1. Cửa: Studio trên máy này ------------------------------------------
  const cua = $("st-cua");
  const banDau = cua ? cua.innerHTML : ""; // phần "Sắp ra mắt" viết sẵn
  const ghiBanDau = $("st-cua-ghi")?.textContent || "";
  let tt = null; // trạng thái gần nhất
  let khoaVe = "";

  const appShell = $("st-app-shell");
  const appFrame = $("st-app-frame");
  function hienStudioTrongApp(url) {
    if (!appShell || !appFrame) return;
    appFrame.src = url;
    appShell.hidden = false;
    document.body.classList.add("st-dang-nhung");
  }
  window.addEventListener("message", (event) => {
    if (event.origin !== "http://127.0.0.1:4100" || event.source !== appFrame?.contentWindow) return;
    if (event.data?.source !== "hts-fx-studio") return;
    const { type, detail = {} } = event.data;
    if (type === "hide") {
      appShell.hidden = true;
      appFrame.removeAttribute("src");
      document.body.classList.remove("st-dang-nhung");
    } else if (type === "exporting") window.htsfxDesktop?.setExporting(detail.active === true);
    else if (type === "keep-awake") window.htsfxDesktop?.keepAwake(detail.active === true);
    else if (type === "show-file") window.htsfxDesktop?.showFile(detail.file);
    else if (type === "drag-file") window.htsfxDesktop?.dragFile(detail.file);
  });
  $("st-quay-lai")?.addEventListener("click", () => {
    appShell.hidden = true;
    appFrame?.removeAttribute("src");
    document.body.classList.remove("st-dang-nhung");
  });

  async function moStudio(nut) {
    nut.disabled = true;
    try {
      const kq = await goi("/mo", {});
      if (kq.url) hienStudioTrongApp(kq.url);
      else if (kq.cach === "app" && !tt?.studio?.dangChay) bao("Đang mở HTS Studio…");
      setTimeout(napTrangThai, 2500);
    } catch (e) {
      bao(e.message, "loi");
    } finally {
      nut.disabled = false;
    }
  }

  function nutTai(nenTang, tep, chinh) {
    const a = tao("a", "st-tai st-tai-bat" + (chinh ? " st-tai-chinh" : ""));
    a.href = tep.url;
    a.target = "_blank";
    a.rel = "noopener";
    a.append(tao("span", "st-tai-hdh", nenTang === "mac" ? "🍎" : "⊞"));
    const chu = tao("span");
    chu.append(tao("small", "", "Tải cho"), document.createTextNode(nenTang === "mac" ? "macOS" : "Windows"));
    a.append(chu);
    if (tep.soByte) a.title = `${tep.tenFile || ""} · ${mb(tep.soByte)}`.trim();
    return a;
  }

  // "0.1.10" > "0.1.9"
  function soSanhBan(a, b) {
    const x = String(a).split(/[.+-]/).map((n) => parseInt(n, 10) || 0);
    const y = String(b).split(/[.+-]/).map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
    return 0;
  }

  function veCua() {
    if (!cua || !tt) return;
    const s = tt.studio || {};
    const b = tt.banTai;
    const khoa = JSON.stringify([s.dangChay, s.daCai, s.phienBan, s.phienBanCai, b?.phienBan, b?.win?.url, b?.mac?.url]);
    if (khoa === khoaVe) return;
    khoaVe = khoa;
    const nhan = $("st-nhan-tt");
    const ghi = $("st-cua-ghi");
    const co = Boolean(s.dangChay || s.daCai || b);
    // Mục bên thanh trái bỏ nhãn "SẮP RA MẮT" từ lần tải trang sau (sidebar.js đọc khoá này).
    try { co ? localStorage.setItem("hts-studio-co", "1") : localStorage.removeItem("hts-studio-co"); } catch { /* chế độ riêng tư */ }
    if ($("st-cuoi")) $("st-cuoi").hidden = co;
    if (!co) {
      cua.innerHTML = banDau;
      if (nhan) { nhan.textContent = "Sắp ra mắt"; nhan.classList.remove("st-ok"); }
      if (ghi) ghi.textContent = ghiBanDau;
      return;
    }
    cua.textContent = "";
    if (s.dangChay || s.daCai) {
      const nut = tao("button", "st-tai st-tai-bat st-tai-chinh");
      nut.type = "button";
      nut.append(tao("span", "st-tai-hdh", "🎨"));
      const chu = tao("span");
      chu.append(tao("small", "", s.dangChay ? "Đang chạy trên máy này" : "Đã cài trên máy này"), document.createTextNode("Mở HTS FX Studio"));
      nut.append(chu);
      nut.addEventListener("click", () => moStudio(nut));
      cua.append(nut);
      cua.append(tao("span", "st-dang" + (s.dangChay ? "" : " st-tat"), s.dangChay ? "Đang chạy" + (s.phienBan ? " · bản " + s.phienBan : "") : "Chưa mở" + (s.phienBanCai ? " · bản " + s.phienBanCai : "")));
      // Bản cài cũ hơn bản trên web (24-11-2026): Studio ≤ 0.1.9 KHÔNG tự cập nhật → mời tải bộ cài mới, cài đè.
      const dangCo = s.phienBan || s.phienBanCai;
      const tep = b && (b[tt.nenTang] || null);
      if (tep && (!dangCo || soSanhBan(b.phienBan, dangCo) > 0)) {
        const a = nutTai(tt.nenTang, tep, true);
        a.classList.add("st-tai-moi");
        const chu = a.querySelector("span:last-child");
        if (chu) {
          chu.textContent = "";
          chu.append(tao("small", "", dangCo ? `Đang dùng bản ${dangCo}` : "Bản mới nhất"), document.createTextNode(`⬆ Cập nhật lên bản ${b.phienBan}`));
        }
        a.title = "Tải bộ cài mới rồi chạy — cài đè lên bản cũ, giữ nguyên hiệu ứng và cài đặt. Từ bản này Studio tự cập nhật.";
        cua.prepend(a);
      }
      if (nhan) { nhan.textContent = s.dangChay ? "Đang chạy" : "Đã cài"; nhan.classList.add("st-ok"); }
      if (ghi) ghi.textContent = s.dangChay
        ? "Bộ hiệu ứng mua ở Cửa hàng bên dưới sẽ tự vào HTS Studio. Gắn vào quà ở Trò chơi tự động → Thêm luật → “Chạy bộ FX”."
        : "Mở HTS Studio lên để nhận bộ hiệu ứng đã tải và để hiệu ứng chạy được lúc live.";
    } else {
      const thuTu = tt.nenTang === "mac" ? ["mac", "win"] : ["win", "mac"];
      for (const nt of thuTu) if (b[nt]) cua.append(nutTai(nt, b[nt], nt === tt.nenTang || !b[thuTu[0]]));
      cua.append(tao("span", "st-dang st-tat", "Bản " + b.phienBan));
      if (nhan) { nhan.textContent = "Đã phát hành"; nhan.classList.add("st-ok"); }
      if (ghi) ghi.textContent = (b.ghiChu ? b.ghiChu + " " : "") + "Tải về, cài như HTSLive rồi mở lên — trang này sẽ tự nhận ra. Tài khoản HTS đang dùng đăng nhập được luôn.";
    }
    veCuaHang(); // nút "Đưa sang Studio" phụ thuộc Studio có đang chạy không
  }

  async function napTrangThai() {
    try {
      tt = await goi("/trang-thai");
      veCua();
    } catch { /* app đang tắt/khởi động lại: giữ hình cũ */ }
  }

  // --- 2. Cửa hàng hiệu ứng FX ----------------------------------------------
  const luoi = $("st-ch-luoi");
  let dsBo = null; // cửa hàng; null = chưa nạp
  let dsMua = null; // bộ đã mua (kể cả bộ tác giả đã gỡ bán); null = chưa nạp / nạp hỏng
  let che = "cua-hang"; // đang xem: "cua-hang" | "da-mua"
  let tuKhoa = ""; // ô tìm
  // Một bộ có thể nằm ở cả hai danh sách: dùng CHUNG một đối tượng để mua/tải ở bên này thì bên kia đổi theo.
  const kho = new Map();
  const gop = (x) => {
    const co = kho.get(x.id);
    if (!co) { kho.set(x.id, x); return x; }
    const muaLuc = co.muaLuc;
    Object.assign(co, x); // conBan: /cua-hang luôn true (đang bán), /da-mua trả đúng thật — cái nạp sau là cái đúng
    if (x.muaLuc == null && muaLuc != null) co.muaLuc = muaLuc; // /cua-hang không biết ngày mua
    return co;
  };
  const dangLam = new Map(); // boId -> { chu, phanTram }

  function trong(tieuDe, chu, nut) {
    luoi.textContent = "";
    const p = tao("p", "st-ch-trong");
    if (tieuDe) p.append(tao("b", "", tieuDe));
    p.append(document.createTextNode(chu));
    if (nut) { p.append(document.createElement("br")); p.append(nut); }
    luoi.append(p);
  }

  async function taiVe(bo, lai) {
    dangLam.set(bo.id, { chu: "Đang tải gói…", phanTram: 0 });
    veCuaHang();
    try {
      const kq = await goi("/tai", { boId: bo.id, ten: bo.ten, lai: lai === true });
      bo.daTai = true;
      if (kq.studio) {
        bo.studioId = kq.studio.id;
        bao(kq.studio.daCo ? `“${bo.ten}” đã có sẵn trong HTS Studio.` : kq.studio.thay ? `Đã thay “${bo.ten}” trong HTS Studio bằng bản vừa tải.` : `Đã đưa “${bo.ten}” vào HTS Studio.`);
      } else if (kq.studioTat) {
        bao(`Đã tải “${bo.ten}” về máy. Mở HTS Studio để nhận bộ này.`);
      } else {
        bao(`Đã tải về máy nhưng HTS Studio chưa nhận: ${kq.studioLoi || "lỗi không rõ"}`, "loi");
      }
    } catch (e) {
      if (e.status === 401 || e.needLogin) bao("Đăng nhập tài khoản HuuTichSop trước khi tải.", "loi");
      else if (e.chuaMua) {
        // Web bảo tài khoản này CHƯA mua (mua hỏng giữa chừng, hoặc mua bằng tài khoản khác): đưa nút Mua trở lại
        // chứ đừng mời nạp KC — ví có thể vẫn đủ tiền.
        bo.daMua = false;
        if (e.giaKc != null) bo.giaKc = Number(e.giaKc) || 0;
        bao(`Tài khoản đang đăng nhập chưa mua “${bo.ten}”. Bấm Mua để lấy bộ này.`, "loi");
      } else bao(e.message, "loi");
    } finally {
      dangLam.delete(bo.id);
      veCuaHang();
    }
  }

  // daHoi = người dùng vừa đồng ý đúng giá này ở hộp "giá vừa đổi" — không hỏi hai lần.
  async function mua(bo, daHoi) {
    const giaThay = Number(bo.giaKc) || 0; // giá đang hiện = giá người dùng đồng ý; gửi kèm để web không trừ giá khác
    const mienPhi = !giaThay;
    if (!mienPhi && daHoi !== true) {
      const dongY = await hoi(`Mua bộ hiệu ứng “${bo.ten}” với giá ${kc(bo.giaKc)}?\n\nKC trừ ngay vào ví. Mua một lần, tải lại bao nhiêu lần cũng được.`, "Mua " + kc(bo.giaKc));
      if (!dongY) return;
    }
    // Một khoá cho một lần bấm: gửi lại (mạng chập chờn) không bị trừ hai lần.
    bo._khoa = bo._khoa || (crypto.randomUUID ? crypto.randomUUID() : "k" + Date.now() + Math.random().toString(36).slice(2, 12));
    dangLam.set(bo.id, { chu: mienPhi ? "Đang nhận…" : "Đang thanh toán…" });
    veCuaHang();
    try {
      await goi("/mua", { boId: bo.id, khoa: bo._khoa, gia: giaThay });
      bo.daMua = true;
      bo._khoa = null;
      window.HTSKc?.refreshWallet?.();
      napDaMua();
    } catch (e) {
      dangLam.delete(bo.id);
      veCuaHang();
      if (e.thieuKc) {
        const nap = await hoi(`Ví chưa đủ KC để mua “${bo.ten}”${e.can ? ` (cần ${kc(e.can)})` : ""}.\n\nNạp thêm KC?`, "Nạp KC");
        if (nap) window.HTSKc?.openTopUp?.();
        return;
      }
      if (e.giaDoi || e.ma === "gia-doi") {
        // Tác giả đổi giá sau khi trang nạp: web CHƯA trừ gì. Nạp lại cho đúng giá rồi hỏi lại bằng giá mới.
        bo._khoa = null;
        await napCuaHang();
        if (e.gia != null) bo.giaKc = Number(e.gia) || 0;
        const giaMoi = Number(bo.giaKc) || 0;
        veCuaHang();
        if (giaMoi === giaThay) return bao(`Giá bộ “${bo.ten}” vừa đổi. Bấm Tải lại để xem giá mới rồi mua lại.`, "loi");
        const dongY = await hoi(
          giaMoi
            ? `Giá bộ “${bo.ten}” vừa đổi: ${giaThay ? kc(giaThay) : "Miễn phí"} → ${kc(giaMoi)}.\n\nMua với giá mới ${kc(giaMoi)}? KC trừ ngay vào ví.`
            : `Bộ “${bo.ten}” vừa chuyển thành miễn phí (trước đó ${kc(giaThay)}).\n\nNhận bộ này?`,
          giaMoi ? "Mua " + kc(giaMoi) : "Nhận miễn phí");
        if (!dongY) return;
        return mua(bo, true);
      }
      if (e.status === 401 || e.needLogin) return bao("Đăng nhập tài khoản HuuTichSop trước khi mua.", "loi");
      return bao(e.message, "loi");
    }
    await taiVe(bo);
  }

  async function dayLai(bo, lai) {
    dangLam.set(bo.id, { chu: "Đang đưa sang HTS Studio…" });
    veCuaHang();
    try {
      const kq = await goi("/day", { boId: bo.id, lai: lai === true });
      bo.studioId = kq.studio?.id || bo.studioId;
      bao(kq.studio?.daCo ? `“${bo.ten}” đã có sẵn trong HTS Studio.` : kq.studio?.thay ? `Đã thay “${bo.ten}” trong HTS Studio bằng bản mới.` : `Đã đưa “${bo.ten}” vào HTS Studio.`);
    } catch (e) {
      bao(e.studioTat ? "HTS Studio chưa mở. Mở HTS Studio rồi bấm lại để nhận bộ này." : e.message, e.studioTat ? undefined : "loi");
    } finally {
      dangLam.delete(bo.id);
      veCuaHang();
    }
  }

  // --- Ảnh bìa động trên thẻ (đợt 2, 12-11) -------------------------------------------------------
  // Quy tắc chung với Studio: <video muted loop playsinline> phủ lên <img> bìa tĩnh (ảnh luôn nằm dưới);
  // chỉ gán src khi thẻ vào tầm nhìn; tối đa 6 video phát cùng lúc; lỗi tải (link ký hết hạn 1 giờ, R2 lỗi)
  // → gỡ video, còn ảnh, không tự gọi lại. Lưới bị vẽ lại liên tục (thanh % lúc tải) nên giữ lại phần tử
  // video theo bộ + link, khỏi tải lại và khỏi giật từ đầu mỗi lần vẽ.
  const VIDEO_TOI_DA = 6;
  const videoThe = new Map(); // "id|url" → <video>
  const videoHong = new Set(); // link đã lỗi: lần vẽ sau chỉ hiện ảnh
  const dangPhat = []; // theo thứ tự vào tầm nhìn
  const itChuyenDong = () => { try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
  const boPhat = (v) => { const i = dangPhat.indexOf(v); if (i >= 0) dangPhat.splice(i, 1); };
  function goVideo(v) {
    videoHong.add(v.dataset.url);
    boPhat(v);
    if (quanSat) quanSat.unobserve(v);
    videoThe.delete(v.dataset.khoa);
    v.removeAttribute("src");
    try { v.load(); } catch { /* đã gỡ */ }
    v.remove();
  }
  function phat(v) {
    if (!v.isConnected || videoHong.has(v.dataset.url)) return;
    if (!v.getAttribute("src")) v.src = v.dataset.url;
    boPhat(v);
    dangPhat.push(v);
    while (dangPhat.length > VIDEO_TOI_DA) dangPhat.shift().pause();
    const p = v.play();
    if (p && p.catch) {
      p.catch((e) => {
        // NotAllowedError = trình duyệt chặn tự chạy (vẫn còn ảnh/poster); AbortError = vừa pause khi đang
        // chờ phát (cuộn qua nhanh). Còn lại (NotSupportedError…) = video hỏng → về ảnh.
        if (e && (e.name === "NotAllowedError" || e.name === "AbortError")) return;
        goVideo(v);
      });
    }
  }
  const quanSat = typeof IntersectionObserver === "function"
    ? new IntersectionObserver((muc) => {
      for (const m of muc) {
        if (m.isIntersecting) phat(m.target);
        else { boPhat(m.target); m.target.pause(); }
      }
    }, { threshold: 0.25 })
    : null;
  // Sau mỗi lần vẽ lưới: phần tử video không còn trên trang (đổi tab, tìm, lỗi) thì thả hẳn.
  function donVideo() {
    for (const [khoa, v] of videoThe) {
      if (v.isConnected) continue;
      boPhat(v);
      v.pause();
      if (quanSat) quanSat.unobserve(v);
      v.removeAttribute("src");
      try { v.load(); } catch { /* bỏ */ }
      videoThe.delete(khoa);
    }
  }
  function videoBia(bo) {
    const url = bo.biaDong;
    if (!url || typeof url !== "string" || !quanSat || videoHong.has(url) || itChuyenDong()) return null;
    const khoa = bo.id + "|" + url;
    let v = videoThe.get(khoa);
    if (v) return v;
    v = document.createElement("video");
    // muted/playsInline đặt bằng thuộc tính TRƯỚC khi có src (luật tự chạy); src gán khi vào tầm nhìn.
    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.loop = true;
    v.autoplay = true;
    v.preload = "metadata";
    v.setAttribute("muted", "");
    v.setAttribute("playsinline", "");
    v.setAttribute("aria-hidden", "true");
    v.disablePictureInPicture = true;
    if (bo.bia) v.poster = bo.bia;
    v.dataset.url = url;
    v.dataset.khoa = khoa;
    v.addEventListener("error", () => goVideo(v));
    videoThe.set(khoa, v);
    quanSat.observe(v);
    return v;
  }

  function theBo(bo) {
    const the = tao("article", "st-ch-the");
    const bia = tao("div", "st-ch-bia", "✨");
    if (bo.bia) {
      const img = document.createElement("img");
      img.loading = "lazy";
      img.alt = "";
      img.referrerPolicy = "no-referrer";
      img.addEventListener("error", () => img.remove());
      img.src = bo.bia;
      bia.append(img);
    }
    const vd = videoBia(bo); // nằm trên ảnh, dưới nhãn giá
    if (vd) bia.append(vd);
    bia.append(tao("span", "st-ch-gia" + (bo.giaKc ? "" : " st-free"), bo.giaKc ? kc(bo.giaKc) : "Miễn phí"));
    const than = tao("div", "st-ch-than");
    than.append(tao("h3", "", bo.ten));
    if (bo.tacGia || bo.luotMua) than.append(tao("span", "st-ch-tg", [bo.tacGia && "bởi " + bo.tacGia, bo.luotMua && bo.luotMua + " lượt mua"].filter(Boolean).join(" · ")));
    if (bo.moTa) than.append(tao("p", "st-ch-mo", bo.moTa));
    if (bo.daMua && bo.conBan === false) {
      const go = tao("span", "st-ch-go", "Tác giả đã gỡ bán");
      go.title = "Bộ này không còn trong cửa hàng, nhưng bạn đã mua nên vẫn tải lại được.";
      than.append(go);
    }
    const chi = tao("div", "st-ch-chi");
    if (bo.thoiLuongMs) chi.append(tao("span", "", "khoảng " + Math.max(1, Math.round(bo.thoiLuongMs / 1000)) + " giây"));
    if (bo.dungLuong) chi.append(tao("span", "", mb(bo.dungLuong)));
    for (const p of bo.canPlugin || []) chi.append(tao("span", "st-can", "cần " + p));
    if (chi.childNodes.length) than.append(chi);

    const hang = tao("div", "st-ch-nut");
    const lam = dangLam.get(bo.id);
    const nut = (chu, viec, phu) => {
      const n = tao("button", "st-nut" + (phu ? " st-nut-phu" : ""), chu);
      n.type = "button";
      n.addEventListener("click", viec);
      hang.append(n);
    };
    const chuNho = (chu, viec) => {
      const n = tao("button", "st-nut-chu", chu);
      n.type = "button";
      n.addEventListener("click", viec);
      hang.append(n);
    };
    if (lam) {
      hang.append(tao("span", "st-ch-tt st-cho", lam.chu + (lam.phanTram ? " " + lam.phanTram + "%" : "")));
      const thanh = tao("div", "st-ch-thanh");
      const i = document.createElement("i");
      i.style.width = (lam.phanTram || 4) + "%";
      thanh.append(i);
      than.append(hang, thanh);
    } else {
      if (!bo.daMua) nut(bo.giaKc ? "Mua · " + kc(bo.giaKc) : "Nhận miễn phí", () => mua(bo));
      else if (!bo.daTai) nut("Tải về", () => taiVe(bo));
      else if (!bo.studioId) {
        if (tt?.studio?.dangChay) nut("Đưa sang HTS Studio", () => dayLai(bo));
        else hang.append(tao("span", "st-ch-tt st-cho", "Đã tải — mở HTS Studio để nhận"));
      } else {
        hang.append(tao("span", "st-ch-tt", "✓ Đã có trong HTS Studio"));
        if (tt?.studio?.dangChay) chuNho("Nhập lại", () => dayLai(bo, true));
      }
      if (bo.daMua && bo.daTai) chuNho("Tải lại gói", () => taiVe(bo, true));
      than.append(hang);
    }
    the.append(bia, than);
    return the;
  }

  let trangCh = 1; // trang cửa hàng đã nạp tới (web: 60 bộ/trang)
  let conNua = false;
  let dangXemThem = false;

  const khop = (bo, q) => !q || (bo.ten + " " + bo.moTa + " " + bo.tacGia).toLocaleLowerCase("vi").includes(q.toLocaleLowerCase("vi"));

  function veTab() {
    for (const [id, ten] of [["st-ch-tab-cua-hang", "cua-hang"], ["st-ch-tab-da-mua", "da-mua"]]) {
      const n = $(id);
      if (!n) continue;
      n.classList.toggle("chon", che === ten);
      n.setAttribute("aria-selected", che === ten ? "true" : "false");
    }
    const so = $("st-ch-so-mua");
    if (so) {
      so.hidden = !(Array.isArray(dsMua) && dsMua.length);
      so.textContent = Array.isArray(dsMua) ? String(dsMua.length) : "";
    }
    const tim = $("st-ch-tim");
    if (tim) tim.placeholder = che === "da-mua" ? "Tìm trong bộ đã mua…" : "Tìm bộ hiệu ứng…";
  }

  let loiCuaHang = null; // hàm vẽ trạng thái lỗi của cửa hàng (chưa đăng nhập / chưa mở / mất mạng)
  let loiDaMua = null;

  function veCuaHang() {
    if (!luoi) return;
    queueMicrotask(donVideo); // chạy sau khi vẽ xong (kể cả các nhánh return sớm bên dưới)
    veTab();
    if (che === "da-mua") {
      if (!Array.isArray(dsMua)) return loiDaMua ? loiDaMua() : trong("", "Đang tải danh sách bộ đã mua…");
      const ds = dsMua.filter((bo) => khop(bo, tuKhoa));
      if (!dsMua.length) return trong("Chưa mua bộ nào", "Bộ hiệu ứng bạn mua (hoặc nhận miễn phí) ở Cửa hàng sẽ nằm ở đây — kể cả khi tác giả gỡ bán, bạn vẫn tải lại được.");
      if (!ds.length) return trong("Không thấy bộ nào", `Trong các bộ đã mua không có bộ nào khớp “${tuKhoa}”.`);
      luoi.textContent = "";
      for (const bo of ds) luoi.append(theBo(bo));
      return;
    }
    if (!Array.isArray(dsBo)) { if (loiCuaHang) loiCuaHang(); return; }
    if (!dsBo.length) {
      if (tuKhoa) return trong("Không thấy bộ nào", `Cửa hàng không có bộ hiệu ứng nào khớp “${tuKhoa}”. Thử từ khác, hoặc xoá ô tìm để xem tất cả.`);
      return trong("Chưa có bộ nào", "Cửa hàng vừa mở — các bộ hiệu ứng đầu tiên đang chờ duyệt. Bạn cũng có thể tự làm một bộ trong HTS Studio rồi đăng bán.");
    }
    luoi.textContent = "";
    for (const bo of dsBo) luoi.append(theBo(bo));
    if (conNua) {
      const p = tao("p", "st-ch-trong");
      const nut = tao("button", "st-nut st-nut-phu", dangXemThem ? "Đang tải thêm…" : "Xem thêm bộ hiệu ứng");
      nut.type = "button";
      nut.disabled = dangXemThem;
      nut.style.marginTop = "0";
      nut.addEventListener("click", xemThem);
      p.append(nut);
      luoi.append(p);
    }
  }

  async function xemThem() {
    if (dangXemThem || !conNua || !Array.isArray(dsBo)) return;
    dangXemThem = true;
    veCuaHang();
    const luot = luotNap;
    try {
      const kq = await goi("/cua-hang?" + new URLSearchParams({ ...(tuKhoa ? { q: tuKhoa } : {}), trang: String(trangCh + 1) }));
      if (luot !== luotNap) return; // người dùng vừa đổi từ khoá: trang này thuộc về lượt tìm cũ
      const da = new Set(dsBo.map((b) => b.id));
      // Có bộ vừa được duyệt chen lên đầu thì trang sau lặp lại vài bộ — bỏ bộ trùng.
      for (const bo of Array.isArray(kq.bo) ? kq.bo : []) if (!da.has(bo.id)) dsBo.push(gop(bo));
      trangCh += 1;
      conNua = kq.conNua === true;
    } catch (e) {
      bao(e.message || "Chưa tải thêm được. Thử lại.", "loi");
    } finally {
      dangXemThem = false;
      veCuaHang();
    }
  }

  let luotNap = 0; // chống trả lời cũ về sau đè trả lời mới khi gõ tìm nhanh

  async function napCuaHang() {
    if (!luoi) return;
    const luot = ++luotNap;
    const q = tuKhoa;
    const nutLai = $("st-ch-nap-lai");
    if (nutLai) nutLai.disabled = true;
    try {
      const kq = await goi("/cua-hang" + (q ? "?" + new URLSearchParams({ q }) : ""));
      if (luot !== luotNap) return;
      dsBo = (Array.isArray(kq.bo) ? kq.bo : []).map(gop);
      loiCuaHang = null;
      trangCh = 1;
      conNua = kq.conNua === true;
    } catch (e) {
      if (luot !== luotNap) return;
      dsBo = null;
      conNua = false;
      if (e.status === 401 || e.needLogin) {
        loiCuaHang = () => {
          const a = tao("a", "st-nut", "Đăng nhập");
          a.href = "/kich-hoat/";
          trong("Chưa đăng nhập", "Đăng nhập tài khoản HuuTichSop để xem và mua bộ hiệu ứng.", a);
        };
      } else if (e.khacMay) {
        loiCuaHang = () => trong("Chỉ dùng trên máy live", "Cửa hàng hiệu ứng FX chỉ dùng được trên chính máy đang chạy HTSLive (gói tải về và HTS Studio nằm ở máy đó).");
      } else if (e.chuaMo || e.status === 404) {
        loiCuaHang = () => trong("Cửa hàng sắp mở", "Cửa hàng hiệu ứng FX đang được chuẩn bị. Khi mở, các bộ hiệu ứng sẽ hiện ngay tại đây.");
      } else {
        const chu = e.message || "Kiểm tra mạng rồi bấm Tải lại.";
        loiCuaHang = () => trong("Chưa tải được cửa hàng", chu);
      }
    } finally {
      if (luot === luotNap) {
        if (nutLai) nutLai.disabled = false;
        veCuaHang();
      }
    }
  }

  // Bộ đã mua. Hỏng thì chỉ mục "Đã mua" báo lỗi — cửa hàng vẫn dùng bình thường.
  let luotMua = 0;
  async function napDaMua() {
    if (!luoi) return;
    const luot = ++luotMua;
    try {
      const kq = await goi("/da-mua");
      if (luot !== luotMua) return;
      dsMua = (Array.isArray(kq.bo) ? kq.bo : []).map(gop);
      loiDaMua = null;
    } catch (e) {
      if (luot !== luotMua) return;
      // Giữ danh sách cũ nếu đã có (mạng chập chờn không được làm trắng mục này).
      if (!Array.isArray(dsMua)) {
        const chu = e.status === 401 || e.needLogin ? "Đăng nhập tài khoản HuuTichSop để xem bộ đã mua."
          : e.khacMay ? "Mục này chỉ dùng được trên chính máy đang chạy HTSLive."
          : e.chuaMo || e.status === 404 ? "Cửa hàng hiệu ứng FX đang được chuẩn bị — chưa có danh sách bộ đã mua."
          : (e.message || "Kiểm tra mạng rồi bấm Tải lại.");
        loiDaMua = () => trong("Chưa đọc được bộ đã mua", chu);
      }
    }
    veCuaHang();
  }

  function doiChe(moi) {
    if (che === moi) return;
    che = moi;
    veCuaHang();
    if (moi === "da-mua") napDaMua();
  }
  $("st-ch-tab-cua-hang")?.addEventListener("click", () => doiChe("cua-hang"));
  $("st-ch-tab-da-mua")?.addEventListener("click", () => doiChe("da-mua"));

  // Ô tìm: cửa hàng hỏi server (lọc theo tên/mô tả, có phân trang); "Đã mua" lọc ngay trên máy.
  let henTim = null;
  const timNgay = () => {
    clearTimeout(henTim);
    const moi = String($("st-ch-tim")?.value || "").trim().slice(0, 80);
    if (moi === tuKhoa) return;
    tuKhoa = moi;
    veCuaHang();
    napCuaHang();
  };
  $("st-ch-tim")?.addEventListener("input", () => { clearTimeout(henTim); henTim = setTimeout(timNgay, 350); });
  $("st-ch-tim")?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); timNgay(); } });
  $("st-ch-tim")?.addEventListener("search", timNgay); // nút × của ô tìm

  $("st-ch-nap-lai")?.addEventListener("click", () => { napCuaHang(); napDaMua(); });

  // Tiến độ tải gói (server bắn "studio-fx-tai"). Không có socket thì chỉ mất con số %, việc tải vẫn chạy.
  if (typeof window.io === "function") {
    try {
      window.io().on("studio-fx-tai", (d) => {
        const lam = d && dangLam.get(d.boId);
        if (!lam || d.done) return;
        const pt = d.total ? Math.min(99, Math.round((d.bytes / d.total) * 100)) : 0;
        if (pt !== lam.phanTram) { lam.phanTram = pt; veCuaHang(); }
      });
    } catch { /* bỏ qua */ }
  }

  napTrangThai();
  napCuaHang();
  napDaMua();
  // Người dùng cài/mở Studio trong lúc trang đang mở: tự nhận ra, không bắt bấm tải lại.
  setInterval(() => { if (!document.hidden) napTrangThai(); }, 5000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) napTrangThai(); });
})();
