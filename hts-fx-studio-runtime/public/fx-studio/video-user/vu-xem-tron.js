// Thiết kế hiệu ứng video User — XEM TRỌN VIDEO từ đầu đến cuối (đợt 3, yêu cầu 4; gói D).
//
//   FX.vuXemTron.gan(el, da)                  khối xem trọn ở trang dự án (el = [data-vu-xem-tron]); tự GET
//                                              /api/video/du-an/:id/sua rồi dựng StudioVe.MayXem
//   FX.vuXemTron.moHop({ du, edit, tieuDe, khiDong? })  hộp phủ (trình sửa, hộp xuất) — phát bản edit CHƯA lưu;
//                                              khiDong() gọi khi hộp đóng (hộp xuất dùng để hiện lại chính nó)
//   FX.vuXemTron.dong()                       huỷ MayXem (giải phóng video + AudioContext) của khối và hộp
//   FX.vuXemTron.dongHop()                    chỉ đóng hộp phủ (khối ở trang dự án giữ nguyên)
//   FX.vuXemTron.dangMo()                     hộp phủ đang mở (hộp xuất / trình sửa nhường phím tắt)
//
// Không tự vẽ gì của video: mọi lớp (cảnh AI, chuyển cảnh, hiệu ứng, phần kết, khung vinh danh có tên,
// avatar, nhạc, SFX, tiếng clip AI) do StudioVe.MayXem vẽ / trộn — cùng mã với bản xuất (xuat-may-khach.ts).
// Tệp này lo trình phát: ▶/⏸, thanh tua có vạch mốc từng cảnh + "Kết", đồng hồ, bật / tắt tiếng (bản sao
// edit tắt nhạc / SFX / tiếng clip → datEdit, không sửa may-xem.ts), nền ô cờ | nền live (du.nenXem),
// toàn màn hình (requestFullscreen; bị từ chối thì lớp CSS phủ kín cửa sổ), phím tắt
// Space · ←/→ ±1 s · Home/End · F · M · Esc.
//
// Trang dự án vẽ lại DOM (ve()) thì khối CHUYỂN nút DOM cũ sang chỗ giữ mới, không dựng lại MayXem.
// Cửa sổ ẩn thì dừng phát. CSS ở vu-xem-tron.css (tiền tố vu-xt-). Chữ từ máy chủ đi vào DOM bằng textContent.
(() => {
  const FX = window.FX;
  if (!FX) return;

  const W = 720;
  const H = 1280;
  const KHOA_NEN = "fx-vu-nen-xem"; // chung với khung xem của trình sửa (vu-sua-xem.js): "anh" | "co"
  const KHOA_TIENG = "fx-vu-xt-tat-tieng"; // "1" = đang tắt tiếng
  const BUOC_PHIM = 1; // ←/→ nhảy 1 giây

  // ------------------------------------------------------------------ tiện ích
  const kep = (v, a, b) => Math.max(a, Math.min(b, v));
  const doc = (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  };
  const ghi = (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  };
  const mmss = (g) => {
    const s = Math.max(0, Math.floor((Number(g) || 0) + 1e-6));
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  };
  // Ô gõ chữ thật (thanh tua range không tính — phím tắt vẫn chạy khi đang cầm thanh tua).
  const laOGo = (x) =>
    !!x && ((x.tagName === "INPUT" && x.type !== "range" && x.type !== "button") || x.tagName === "TEXTAREA" || x.tagName === "SELECT" || x.isContentEditable);
  function el(tag, cls, chu) {
    const x = document.createElement(tag);
    if (cls) x.className = cls;
    if (chu != null) x.textContent = chu;
    return x;
  }
  function nut(cls, chu, title, onClick) {
    const b = el("button", cls, chu);
    b.type = "button";
    if (title) {
      b.title = title;
      b.setAttribute("aria-label", title);
    }
    b.addEventListener("click", onClick);
    return b;
  }
  const napVe = () =>
    FX.vu?.napVe ? FX.vu.napVe() : window.StudioVe ? Promise.resolve(window.StudioVe) : Promise.reject(new Error("Thiếu bộ vẽ video — cập nhật app."));
  const sao = (x) => JSON.parse(JSON.stringify(x));

  // Bản edit đưa vào máy xem khi tắt tiếng: nhạc, SFX, tiếng clip AI đều tắt (không thêm khoá mới vào edit).
  function banTatTieng(e) {
    const x = sao(e);
    if (x.nhac) x.nhac.bat = false;
    x.sfx = false;
    if (x.tiengClip) x.tiengClip.bat = false;
    return x;
  }
  // Bản edit có phát ra tiếng gì không (để nút 🔊 nói đúng): nhạc bật > 0, SFX, hoặc tiếng clip AI.
  function coTieng(e, du) {
    if (!e) return false;
    const nhac = !!e.nhac?.bat && (Number(e.nhac.amLuong) || 0) > 0;
    const sfx = !!e.sfx && Array.isArray(du?.sfx) && du.sfx.length > 0;
    const clip = !!e.tiengClip?.bat && (Number(e.tiengClip.amLuong) || 0) > 0;
    return nhac || sfx || clip;
  }

  // ------------------------------------------------------------------ toàn màn hình
  const phanTuToan = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  function thoatToan() {
    try {
      const f = document.exitFullscreen || document.webkitExitFullscreen;
      if (phanTuToan() && f) return Promise.resolve(f.call(document)).catch(() => {});
    } catch {}
    return Promise.resolve();
  }

  const dangSong = new Set(); // mọi trình phát đang sống (khối + hộp) — phát cái này thì dừng cái kia

  // ======================================================================
  // TRÌNH PHÁT — một MayXem + bộ điều khiển. kieu "khoi" (trang dự án) | "hop" (hộp phủ).
  // ======================================================================
  function taoTrinhPhat({ du, edit, kieu = "khoi", tuPhat = false, khiDong = null }) {
    const tp = {
      du,
      edit,
      kieu,
      SV: null,
      may: null,
      bo: [],
      song: true,
      tatTieng: doc(KHOA_TIENG) === "1",
      nen: doc(KHOA_NEN) === "co" || !du?.nenXem ? "co" : "anh", // chưa chọn bao giờ → nền live, như bản .mp4
      keo: null, // { dangPhat } khi đang kéo thanh tua
      choTua: null,
      rafTua: 0,
      toanCss: false,
      mocDoan: [],
      mocKet: 0,
      T: 0,
    };

    // ---- DOM
    const root = el("div", `vu-xt vu-xt-${kieu}`);
    root.tabIndex = -1;
    root.setAttribute("role", "region");
    root.setAttribute("aria-label", "Xem trọn video");
    const san = el("div", "vu-xt-san");
    const khung = el("div", "vu-xt-khung");
    const cv = el("canvas", "vu-xt-cv");
    cv.width = W;
    cv.height = H;
    cv.setAttribute("aria-label", "Video vinh danh — bấm để phát / dừng");
    const nhan = el("div", "vu-xt-nhan");
    nhan.hidden = true;
    const nutTo = el("div", "vu-xt-nut-to", "▶");
    nutTo.setAttribute("aria-hidden", "true");
    const cho = el("div", "vu-xt-cho");
    cho.append(el("span", "vu-quay"), el("span", null, "Đang nạp video…"));
    khung.append(cv, nhan, nutTo, cho);
    san.append(khung);

    const dk = el("div", "vu-xt-dk");
    const tuaO = el("div", "vu-xt-tua-o");
    const ray = el("div", "vu-xt-ray");
    const da = el("i", "vu-xt-da");
    const vach = el("div", "vu-xt-vach");
    ray.append(da, vach);
    const tua = el("input", "vu-xt-tua");
    tua.type = "range";
    tua.min = "0";
    tua.max = "1";
    tua.step = "0.01";
    tua.value = "0";
    tua.disabled = true;
    tua.setAttribute("aria-label", "Tua video");
    tuaO.append(ray, tua);

    const hang = el("div", "vu-xt-hang");
    const bPhat = nut("vu-xt-b vu-xt-b-phat", "▶", "Phát (Space)", () => batTat());
    const bDau = nut("vu-xt-b", "⏮", "Về đầu (Home)", () => tuaToi(0));
    const gio = el("span", "vu-xt-gio");
    const gian = el("span", "vu-xt-gian");
    const bTieng = nut("vu-xt-b", "🔊", "", () => doiTieng());
    const nenO = el("div", "vu-xt-nen");
    nenO.setAttribute("role", "group");
    nenO.setAttribute("aria-label", "Nền xem");
    const bCo = nut("", "Ô cờ", "Nền ô cờ — chỗ trong suốt của bản OBS", () => datNen("co"));
    const bLive = nut("", "Nền live", "Nền live mẫu — như bản .mp4", () => datNen("anh"));
    nenO.append(bCo, bLive);
    const bToan = nut("vu-xt-b", "⛶", "Toàn màn hình (F)", () => doiToan());
    hang.append(bPhat, bDau, gio, gian, bTieng, nenO, bToan);
    if (kieu === "hop" && typeof khiDong === "function") hang.append(nut("vu-xt-b vu-xt-b-dong", "✕", "Đóng (Esc)", () => khiDong()));

    const moc = el("div", "vu-xt-moc");
    moc.setAttribute("role", "group");
    moc.setAttribute("aria-label", "Nhảy tới cảnh");
    dk.append(tuaO, hang, moc);
    root.append(san, dk);
    tp.root = root;

    // ---- co giãn giữ 9:16 trong sân khấu
    function coGian() {
      const r = san.getBoundingClientRect();
      const cs = getComputedStyle(san);
      const ngang = r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const cao = r.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      if (ngang <= 0 || cao <= 0) return;
      const h = Math.max(160, Math.floor(Math.min(cao, (ngang * 16) / 9)));
      khung.style.width = `${Math.floor((h * 9) / 16)}px`;
      khung.style.height = `${h}px`;
    }
    const ro = new ResizeObserver(() => tp.song && coGian());
    ro.observe(san);

    // ---- vẽ điều khiển
    function veNen() {
      const url = tp.du?.nenXem || null;
      const anh = tp.nen === "anh" && !!url;
      khung.classList.toggle("vu-xt-nen-anh", anh);
      khung.style.backgroundImage = anh ? `url("${String(url).replace(/["\\\n\r]/g, "")}")` : "";
      nenO.hidden = !url;
      bCo.classList.toggle("dang", !anh);
      bLive.classList.toggle("dang", anh);
      bCo.setAttribute("aria-pressed", String(!anh));
      bLive.setAttribute("aria-pressed", String(anh));
    }
    function datNen(v) {
      tp.nen = v === "anh" ? "anh" : "co";
      ghi(KHOA_NEN, tp.nen);
      veNen();
    }
    function veTieng() {
      const co = coTieng(tp.edit, tp.du);
      bTieng.textContent = tp.tatTieng || !co ? "🔇" : "🔊";
      bTieng.title = !co ? "Bản này đang tắt nhạc, SFX và tiếng clip (bật trong trình sửa)" : tp.tatTieng ? "Bật tiếng (M)" : "Tắt tiếng (M)";
      bTieng.setAttribute("aria-label", bTieng.title);
      bTieng.classList.toggle("tat", tp.tatTieng && co);
      bTieng.disabled = !co;
    }
    function veNutPhat() {
      const dang = !!tp.may?.dangPhat();
      bPhat.textContent = dang ? "⏸" : "▶";
      bPhat.title = dang ? "Dừng (Space)" : "Phát (Space)";
      bPhat.setAttribute("aria-label", bPhat.title);
      khung.classList.toggle("vu-xt-dang-phat", dang);
    }
    function veToan() {
      const toan = phanTuToan() === root || tp.toanCss;
      root.classList.toggle("vu-xt-toan", toan);
      root.classList.toggle("vu-xt-toan-css", tp.toanCss);
      bToan.textContent = toan ? "🗗" : "⛶";
      bToan.title = toan ? "Thoát toàn màn hình (F · Esc)" : "Toàn màn hình (F)";
      bToan.setAttribute("aria-label", bToan.title);
      requestAnimationFrame(() => tp.song && coGian());
    }
    // Mốc cảnh / kết của bản dựng: vạch trên thanh + hàng chip nhảy nhanh.
    function veMoc() {
      const e = tp.edit;
      const SV = tp.SV;
      if (!e || !SV) return;
      tp.T = SV.tongThoiLuong(e);
      tp.mocDoan = typeof SV.mocCacDoan === "function" ? SV.mocCacDoan(e) : [0];
      tp.mocKet = typeof SV.mocKet === "function" ? SV.mocKet(e) : Math.max(0, tp.T - (e.ket?.giay || 8));
      tua.max = String(Math.max(0.01, tp.T));
      vach.replaceChildren();
      moc.replaceChildren();
      const T = tp.T || 1;
      tp.mocDoan.forEach((m, i) => {
        if (i > 0) {
          const v = el("span", "vu-xt-v");
          v.style.left = `${(m / T) * 100}%`;
          vach.append(v);
        }
        const c = nut("vu-xt-chip", `Cảnh ${i + 1}`, `Tới cảnh ${i + 1} · ${mmss(m)}`, () => tuaToi(m + 0.01));
        c.dataset.i = String(i);
        moc.append(c);
      });
      const vk = el("span", "vu-xt-v vu-xt-v-ket");
      vk.style.left = `${(tp.mocKet / T) * 100}%`;
      vk.title = `Kết vinh danh · ${mmss(tp.mocKet)}`;
      vach.append(vk);
      const ck = nut("vu-xt-chip vu-xt-chip-ket", "★ Kết vinh danh", `Tới phần kết · ${mmss(tp.mocKet)}`, () => tuaToi(tp.mocKet + 0.6));
      ck.dataset.i = "ket";
      moc.append(ck);
    }
    // Đoạn đang ở: chỉ số cảnh, hoặc "ket".
    function doanTai(g) {
      if (g >= tp.mocKet - 0.001) return "ket";
      let i = 0;
      tp.mocDoan.forEach((m, j) => {
        if (g >= m - 0.001) i = j;
      });
      return String(i);
    }
    function veGio(g) {
      const t = typeof g === "number" ? g : tp.may ? tp.may.thoiGian() : 0;
      const T = tp.T || 0;
      gio.replaceChildren(el("b", null, mmss(t)), document.createTextNode(` / ${mmss(T)}`));
      if (!tp.keo) tua.value = String(t);
      const pt = T > 0 ? kep((t / T) * 100, 0, 100) : 0;
      da.style.width = `${pt}%`;
      tua.setAttribute("aria-valuetext", `${mmss(t)} trên ${mmss(T)}`);
      const d = doanTai(t);
      for (const c of moc.children) c.classList.toggle("dang", c.dataset.i === d);
      nhan.hidden = !tp.may;
      nhan.textContent = d === "ket" ? "★ Kết vinh danh" : `Cảnh ${Number(d) + 1}/${tp.mocDoan.length || 1}`;
      nhan.classList.toggle("ket", d === "ket");
    }

    // ---- điều khiển máy xem
    function datEditMay() {
      if (!tp.may || !tp.edit) return;
      tp.may.datEdit(tp.tatTieng ? banTatTieng(tp.edit) : tp.edit);
    }
    function batTat() {
      if (!tp.may) return;
      if (tp.may.dangPhat()) tp.may.dung();
      else phat();
    }
    function phat() {
      if (!tp.may || FX.videoUser?.dangXuat?.()) return;
      // Hai MayXem phát cùng lúc = hai AudioContext chồng tiếng: dừng khung xem trình sửa + trình phát khác.
      try {
        FX.vuSua?.dung?.();
        FX.vuSuaXem?.dung?.();
      } catch {}
      for (const khac of dangSong) if (khac !== tp) khac.dung();
      tp.may.phat();
    }
    function tuaToi(g) {
      if (!tp.may) return;
      const t = kep(g, 0, Math.max(0, (tp.T || tp.may.thoiLuong()) - 0.01));
      veGio(t);
      henTua(t);
    }
    // Kéo thanh tua bắn rất dày → gộp theo khung hình.
    function henTua(g) {
      tp.choTua = g;
      if (tp.rafTua) return;
      tp.rafTua = requestAnimationFrame(() => {
        tp.rafTua = 0;
        const t = tp.choTua;
        tp.choTua = null;
        if (!tp.song || t == null || !tp.may) return;
        tp.may.tua(t).catch(() => {});
      });
    }
    function doiTieng() {
      tp.tatTieng = !tp.tatTieng;
      ghi(KHOA_TIENG, tp.tatTieng ? "1" : "0");
      datEditMay();
      veTieng();
    }
    function doiToan() {
      if (phanTuToan() === root) return void thoatToan();
      if (tp.toanCss) {
        tp.toanCss = false;
        return void veToan();
      }
      const f = root.requestFullscreen || root.webkitRequestFullscreen;
      const lui = () => {
        tp.toanCss = true; // bị từ chối (chính sách / khung nhúng) → phủ kín cửa sổ bằng CSS
        veToan();
        root.focus({ preventScroll: true });
      };
      if (!f) return lui();
      // Khung nhúng không cho toàn màn hình có thể: từ chối, nhận rồi thoát ngay, hoặc treo lời hứa mãi →
      // cả ba trường hợp đều lùi về lớp CSS phủ kín cửa sổ.
      let xong = false;
      const kiemLai = (ms) =>
        setTimeout(() => {
          if (tp.song && !tp.toanCss && phanTuToan() !== root) lui();
        }, ms);
      try {
        Promise.resolve(f.call(root, { navigationUI: "hide" })).then(
          () => {
            xong = true;
            root.focus({ preventScroll: true });
            kiemLai(350);
          },
          () => {
            xong = true;
            lui();
          },
        );
      } catch {
        xong = true;
        lui();
      }
      setTimeout(() => {
        if (!xong) kiemLai(0);
      }, 1500);
    }

    // Phím tắt — trả true khi đã xử lý.
    function phim(ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.isComposing) return false;
      const k = ev.key;
      if (k === " " || ev.code === "Space") batTat();
      else if (k === "ArrowLeft") tp.may && tuaToi(tp.may.thoiGian() - BUOC_PHIM);
      else if (k === "ArrowRight") tp.may && tuaToi(tp.may.thoiGian() + BUOC_PHIM);
      else if (k === "Home") tuaToi(0);
      else if (k === "End") tuaToi(tp.T);
      else if (k === "f" || k === "F") doiToan();
      else if (k === "m" || k === "M") {
        if (!bTieng.disabled) doiTieng();
      } else if (k === "Escape") {
        if (tp.toanCss) {
          tp.toanCss = false;
          veToan();
        } else if (phanTuToan() === root) thoatToan();
        else if (kieu === "hop" && typeof khiDong === "function") khiDong();
        else return false;
      } else return false;
      ev.preventDefault();
      return true;
    }
    tp.phim = phim;

    // ---- sự kiện DOM
    cv.addEventListener("click", () => batTat());
    cv.addEventListener("dblclick", (ev) => {
      ev.preventDefault();
      doiToan();
    });
    tua.addEventListener("pointerdown", () => {
      if (!tp.may || tp.keo) return;
      tp.keo = { dangPhat: tp.may.dangPhat() };
      if (tp.keo.dangPhat) tp.may.dung();
    });
    tua.addEventListener("input", () => {
      const g = Number(tua.value) || 0;
      veGio(g);
      henTua(g);
    });
    const thaTua = () => {
      const k = tp.keo;
      tp.keo = null;
      if (!k || !tp.may) return;
      const g = Number(tua.value) || 0;
      tp.may
        .tua(g)
        .catch(() => {})
        .then(() => tp.song && k.dangPhat && phat());
    };
    tua.addEventListener("change", thaTua);
    tua.addEventListener("pointerup", () => setTimeout(thaTua, 0));
    // Khối inline: phím tắt khi tiêu điểm nằm trong khối (bấm vào khối là có tiêu điểm).
    if (kieu === "khoi") {
      root.addEventListener("keydown", (ev) => {
        if (laOGo(ev.target)) return;
        if (phim(ev)) ev.stopPropagation();
      });
      root.addEventListener("pointerdown", (ev) => {
        if (!(ev.target instanceof HTMLButtonElement) && !(ev.target instanceof HTMLInputElement)) root.focus({ preventScroll: true });
      });
    }
    tp.khiToan = () => {
      if (!tp.song) return;
      if (phanTuToan() === root) tp.toanCss = false; // toàn màn hình thật tới muộn → bỏ lớp CSS dự phòng
      veToan();
    };
    document.addEventListener("fullscreenchange", tp.khiToan);
    document.addEventListener("webkitfullscreenchange", tp.khiToan);
    tp.anHien = () => {
      if (document.hidden && tp.may?.dangPhat()) tp.may.dung();
    };
    document.addEventListener("visibilitychange", tp.anHien);

    // ---- dựng MayXem
    function veLoi(e) {
      cho.replaceChildren();
      cho.classList.add("vu-xt-cho-loi");
      const o = el("div", "vu-xt-loi");
      o.append(el("b", null, "Không nạp được bản xem trọn"), el("span", null, String(e?.message || e || "Lỗi không rõ.")));
      cho.append(o);
      console.warn("[vu-xem-tron]", e);
    }
    napVe()
      .then(async (SV) => {
        if (!tp.song) return;
        if (!tp.du?.clip || !tp.du?.loop) throw new Error("Dữ liệu video thiếu clip — mở lại dự án.");
        tp.SV = SV;
        const may = new SV.MayXem(cv, { du: tp.du, w: W, h: H });
        tp.may = may;
        tp.bo.push(
          may.onThoiGian((g) => tp.may === may && veGio(g)),
          may.onPhat(() => tp.may === may && veNutPhat()),
        );
        veMoc();
        datEditMay();
        await may.tua(0);
        if (!tp.song) return;
        cho.remove();
        tua.disabled = false;
        veGio(0);
        veNutPhat();
        if (tuPhat) phat();
      })
      .catch((e) => tp.song && veLoi(e));

    veNen();
    veTieng();
    veNutPhat();
    veToan();
    gio.replaceChildren(el("b", null, "00:00"), document.createTextNode(" / --:--"));

    tp.dung = () => {
      if (tp.may?.dangPhat()) tp.may.dung();
    };
    tp.huy = () => {
      if (!tp.song) return;
      tp.song = false;
      dangSong.delete(tp);
      if (phanTuToan() === root) thoatToan();
      if (tp.rafTua) cancelAnimationFrame(tp.rafTua);
      for (const b of tp.bo) {
        try {
          b();
        } catch {}
      }
      try {
        tp.may?.huy();
      } catch (e) {
        console.warn("[vu-xem-tron] huy", e);
      }
      tp.may = null;
      ro.disconnect();
      document.removeEventListener("fullscreenchange", tp.khiToan);
      document.removeEventListener("webkitfullscreenchange", tp.khiToan);
      document.removeEventListener("visibilitychange", tp.anHien);
      root.remove();
    };
    dangSong.add(tp);
    return tp;
  }

  // ======================================================================
  // KHỐI Ở TRANG DỰ ÁN
  // ======================================================================
  let khoi = null; // { id, khoa, vo, tp, dangTai, song }

  // Khoá dữ liệu video của BanXem: đổi (vd. vừa tạo thêm cảnh xong, khung vừa ghép tên) thì nạp lại.
  function khoaDuAn(da) {
    const c = da.clips || {};
    const ds = [...(c.chinh || []), ...(c.them || []), c.loop].filter(Boolean).map((x) => x.url);
    const k = (da.khungs || []).slice(-1).map((x) => [x.url, x.tenGhep || null]);
    return JSON.stringify([da.id, ds, k, da.avatar || null, da.mau?.boCuc || null]);
  }

  function huyKhoi() {
    const k = khoi;
    if (!k) return;
    khoi = null;
    k.song = false;
    try {
      k.tp?.huy();
    } catch {}
    k.vo.remove();
  }

  function veTrangKhoi(k, { chu, loi }) {
    const o = el("div", "vu-xt vu-xt-khoi vu-xt-trang");
    const c = el("div", "vu-xt-cho tinh");
    if (loi) {
      c.classList.add("vu-xt-cho-loi");
      const l = el("div", "vu-xt-loi");
      l.append(el("b", null, "Không nạp được bản xem trọn"), el("span", null, `${String(loi?.message || "Lỗi mạng")}.`.replace(/\.\.$/, ".")));
      l.append(nut("vu-nut-vien nho", "↻ Thử lại", "Tải lại bản xem trọn", () => napKhoi(k)));
      c.append(l);
    } else c.append(el("span", "vu-quay"), el("span", null, chu));
    o.append(c);
    k.vo.replaceChildren(o);
  }

  async function napKhoi(k) {
    if (!k.song || k.dangTai) return;
    k.dangTai = true;
    veTrangKhoi(k, { chu: "Đang nạp video…" });
    try {
      const du = await FX.api(`/api/video/du-an/${encodeURIComponent(k.id)}/sua`);
      if (!k.song || khoi !== k) return;
      if (!du || !du.edit || !du.clip || !du.loop) throw new Error("Máy chủ trả dữ liệu không đủ — thử lại");
      const e = sao(du.edit);
      // Như trình sửa: chưa có beat lưu thì dùng beat của nhạc mẫu.
      if ((!Array.isArray(e.beats) || !e.beats.length) && Array.isArray(du.beatsMau) && du.beatsMau.length) e.beats = du.beatsMau.slice(0, 400);
      k.tp = taoTrinhPhat({ du, edit: e, kieu: "khoi" });
      k.vo.replaceChildren(k.tp.root);
    } catch (e) {
      if (!k.song || khoi !== k) return;
      veTrangKhoi(k, { loi: e });
    } finally {
      k.dangTai = false;
    }
  }

  function gan(oGiu, da) {
    if (!(oGiu instanceof HTMLElement) || !da?.id) return;
    const khoa = khoaDuAn(da);
    if (khoi && khoi.id === da.id && khoi.khoa === khoa) {
      // ve() của trang dự án dựng lại DOM → chuyển nguyên khối (canvas + MayXem đang phát) sang chỗ giữ mới.
      if (khoi.vo.parentNode !== oGiu) oGiu.replaceChildren(khoi.vo);
      return;
    }
    huyKhoi();
    const k = { id: da.id, khoa, vo: el("div", "vu-xt-vo"), tp: null, dangTai: false, song: true };
    khoi = k;
    oGiu.replaceChildren(k.vo);
    napKhoi(k);
  }

  // ======================================================================
  // HỘP PHỦ (trình sửa, hộp xuất)
  // ======================================================================
  let hop = null; // { phu, tp, khiDong, tieuDiemCu }

  function chanPhimHop(ev) {
    if (!hop) return;
    if (laOGo(ev.target)) return; // hộp đăng nhập / nạp KC mở đè lên khi phiên hết hạn
    // Không cho phím chạy xuống trình sửa / hộp xuất bên dưới.
    ev.stopImmediatePropagation();
    if (hop.tp.phim(ev)) return;
    if (ev.key === "Tab") {
      // Giữ tiêu điểm trong hộp.
      const ds = [...hop.phu.querySelectorAll("button:not([disabled]), input:not([disabled])")].filter((x) => x.offsetParent !== null);
      if (!ds.length) return;
      const dau = ds[0];
      const cuoi = ds[ds.length - 1];
      if (ev.shiftKey && (document.activeElement === dau || !hop.phu.contains(document.activeElement))) {
        ev.preventDefault();
        cuoi.focus();
      } else if (!ev.shiftKey && (document.activeElement === cuoi || !hop.phu.contains(document.activeElement))) {
        ev.preventDefault();
        dau.focus();
      }
    }
  }

  function dongHop() {
    const h = hop;
    if (!h) return;
    hop = null;
    window.removeEventListener("keydown", chanPhimHop, true);
    try {
      h.tp.huy();
    } catch {}
    h.phu.remove();
    // Trả tiêu điểm về chỗ cũ trước, rồi mới gọi khiDong (người gọi có thể đặt tiêu điểm khác).
    try {
      if (h.tieuDiemCu?.isConnected) h.tieuDiemCu.focus({ preventScroll: true });
    } catch {}
    try {
      h.khiDong?.();
    } catch (e) {
      console.warn("[vu-xem-tron] khiDong", e);
    }
  }

  function moHop({ du, edit, tieuDe, khiDong } = {}) {
    if (!du || !du.clip || !du.loop || !edit) {
      FX.thongBao?.("Chưa có dữ liệu video để xem trọn — mở lại dự án.", "loi", 4);
      return false;
    }
    if (hop) dongHop();
    // Dừng khung xem trình sửa + khối trang dự án (một AudioContext phát một lúc).
    try {
      FX.vuSua?.dung?.();
      FX.vuSuaXem?.dung?.();
    } catch {}
    for (const t of dangSong) t.dung();

    const phu = el("div", "vu-xt-phu");
    phu.setAttribute("role", "dialog");
    phu.setAttribute("aria-modal", "true");
    phu.setAttribute("aria-label", tieuDe || "Xem trọn video");
    const vo = el("div", "vu-xt-hop");
    const dau = el("div", "vu-xt-hop-dau");
    const chu = el("div", "vu-xt-hop-chu");
    chu.append(el("h3", null, tieuDe || "Xem trọn video"));
    const phuDe = el("p", null, "");
    if (du.tenNhanVat) phuDe.append(el("b", null, String(du.tenNhanVat)), document.createTextNode(" · "));
    phuDe.append(document.createTextNode("bản đang sửa, đúng như khi xuất — chưa lưu vẫn xem được"));
    chu.append(phuDe);
    dau.append(chu);
    vo.append(dau);
    phu.append(vo);

    const h = { phu, tp: null, khiDong: typeof khiDong === "function" ? khiDong : null, tieuDiemCu: document.activeElement, bamNen: false };
    h.tp = taoTrinhPhat({ du, edit: sao(edit), kieu: "hop", tuPhat: true, khiDong: dongHop });
    vo.append(h.tp.root);
    // Bấm ra nền tối (cả nhấn lẫn thả trên nền) thì đóng.
    phu.addEventListener("pointerdown", (ev) => {
      h.bamNen = ev.target === phu;
    });
    phu.addEventListener("click", (ev) => {
      if (ev.target === phu && h.bamNen) dongHop();
      h.bamNen = false;
    });
    document.body.appendChild(phu);
    hop = h;
    window.addEventListener("keydown", chanPhimHop, true);
    setTimeout(() => hop === h && h.tp.root.querySelector(".vu-xt-b-phat")?.focus({ preventScroll: true }), 0);
    return true;
  }

  // ======================================================================
  // API
  // ======================================================================
  FX.vuXemTron = {
    gan,
    moHop,
    dong() {
      dongHop();
      huyKhoi();
    },
    dongHop,
    dangMo: () => !!hop,
  };
})();
