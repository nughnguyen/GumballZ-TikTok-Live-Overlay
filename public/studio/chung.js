// Trạng thái chung của Studio + tiện ích. Các tệp khác (xem-truoc, dong-thoi-gian,
// thuoc-tinh, tro-ly-ai, studio) đều đọc / sửa FX.s rồi gọi FX.doi() để mọi
// khung vẽ lại — kiểu "một nguồn sự thật", không mỗi khung giữ một bản riêng.
window.FX = (() => {
  const $ = (id) => document.getElementById(id);
  const s = {
    bo: null, // bộ hiệu ứng đang mở (đúng định dạng bo.json)
    dsBo: [],
    thietLap: { nguon: null, diem: {} },
    man: { W: 1080, H: 1920 },
    nen: null, // ảnh chụp OBS làm nền xem trước (Image) — null = mặt mẫu vẽ tay
    t: 0,
    dangPhat: false,
    lap: true,
    chon: { track: null, kf: null }, // đang chọn track nào, keyframe nào
    pxGiay: 180,
    chuaLuu: false,
    obs: { noi: false },
    ai: {},
    duyetHinh: {}, // elementId → [url phương án AI]
    chinh: null, // hệ số chỉnh nhanh {to, toc, manh} của bộ đang mở (null = 100%) — xem chinh-nhanh-ui.js
    khoaNen: false, // true khi quay bìa bằng mặt mẫu: luồng camera OBS trực tiếp không được thay s.nen
  };

  const nghe = new Set();
  let phienBan = 0; // tăng mỗi lần dữ liệu bộ đổi → FX.boXem() biết phải tính lại
  // lyDo: "bo" (đổi cấu trúc), "t" (chỉ đổi thời điểm), "chon", "nen", "thiet-lap"
  function doi(lyDo = "bo") {
    if (lyDo === "bo" || lyDo === "mo-bo" || lyDo === "chinh-nhanh") phienBan++;
    if (lyDo === "bo") {
      s.chuaLuu = true;
      const n = $("trang-thai-luu");
      n.textContent = "Chưa lưu";
      n.classList.add("chua");
    }
    for (const fn of nghe) fn(lyDo);
  }

  // tuyChon (không bắt buộc): { sauDangNhap, sauNapKc } — việc làm tiếp sau khi hộp đăng nhập /
  // nạp KC (do lỗi của chính lần gọi này mở ra) xong, ví dụ bấm lại nút mua với cùng khoá.
  async function api(url, body, method, tuyChon = {}) {
    const r = await fetch(url, body === undefined && !method ? {} : { method: method || "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      // Hai mã riêng của phần tài khoản (tai-khoan.js): mở đúng hộp rồi báo lỗi bằng lời thường.
      if (d.loi === "can-dang-nhap") {
        window.FX?.moDangNhap?.(tuyChon.sauDangNhap);
        throw Object.assign(new Error(d.thongBao || "Đăng nhập tài khoản GumballZ để dùng tiếp."), { ma: d.loi, duLieu: d, status: r.status });
      }
      if (d.loi === "thieu-kc") {
        window.FX?.moNapKc?.({ can: d.can, co: d.co }, { khiXong: tuyChon.sauNapKc });
        throw Object.assign(new Error(d.thongBao || "Ví không đủ KC — nạp thêm rồi bấm lại."), { ma: d.loi, duLieu: d, status: r.status });
      }
      throw Object.assign(new Error(d.loi || d.thongBao || "Lỗi " + r.status), { ma: d.ma, duLieu: d, status: r.status });
    }
    if (d && d.vi && typeof d.vi.soDu === "number") window.FX?.capNhatVi?.(d.vi); // việc AI trả ví mới
    return d;
  }

  function thongBao(chu, kieu = "", giay = 4) {
    const d = document.createElement("div");
    d.className = kieu;
    d.innerHTML = chu;
    $("thong-bao").appendChild(d);
    setTimeout(() => d.remove(), (kieu === "loi" ? giay + 4 : giay) * 1000);
  }

  // ---------------- chỉnh nhanh (to / tốc / mạnh) ----------------
  // s.chinh = hệ số của bộ đang mở (null = 100%). Xem trước, tiếng và thời lượng đọc FX.boXem():
  // bộ đã nhân hệ số bằng đúng hàm máy chủ dùng (shared/chinh-nhanh.js). Mọi chỗ SỬA vẫn ghi vào s.bo.
  const CN = () => window.ChinhNhanh || null;
  function dangChinhNhanh() {
    const cn = CN();
    return !!(s.chinh && cn && !cn.laMacDinh(s.chinh));
  }
  let nhoXem = { bo: null, pb: -1, h: "", kq: null };
  function boXem() {
    if (!s.bo || !dangChinhNhanh()) return s.bo;
    const h = JSON.stringify(s.chinh);
    if (nhoXem.bo === s.bo && nhoXem.pb === phienBan && nhoXem.h === h) return nhoXem.kq;
    let kq = s.bo;
    try {
      kq = CN().apDung(s.bo, s.chinh) || s.bo;
    } catch (e) {
      console.warn("[chỉnh nhanh]", e);
    }
    nhoXem = { bo: s.bo, pb: phienBan, h, kq };
    return kq;
  }

  // Thời lượng bộ: keyframe / sự kiện xa nhất (+ đuôi rung), tối thiểu 3 giây.
  function tong() {
    let m = 0;
    for (const tr of boXem()?.tracks || []) {
      if (tr.keyframes) m = Math.max(m, NoiSuy.doDai(tr.keyframes));
      else m = Math.max(m, (tr.t || 0) + (tr.loai === "su-kien" && window.veLopPhu ? veLopPhu.doDaiSuKien(tr) : tr.giay || 0.3));
    }
    return Math.max(m + 0.3, 1.5);
  }

  // "@ma.x+0.04" → số theo vị trí điểm đã khoanh (để xem trước). Số giữ nguyên.
  function giaiDiem(v) {
    if (v && typeof v === "object" && !Array.isArray(v)) return { ...v, x: giaiDiem(v.x), y: giaiDiem(v.y) }; // { x: "@ma.x+0.1", y: 0.3 }
    if (typeof v !== "string" || v[0] !== "@") return v;
    const m = /^@(\w+)(?:\.(x|y))?([+-][\d.]+)?$/.exec(v);
    const d = m && diem(m[1]);
    if (!d) return 0;
    if (!m[2]) return d;
    return d[m[2]] + (m[3] ? Number(m[3]) : 0);
  }
  function giaiKeyframes(kfs) {
    return kfs.map((k) => {
      const o = { ...k };
      for (const x in o) if (x !== "ease") o[x] = giaiDiem(o[x]);
      return o;
    });
  }

  // Vị trí điểm khoanh trên màn hình (0..1). Chưa khoanh thì lấy chỗ hợp lý trên mặt mẫu.
  const DIEM_MAC_DINH = { ma: { x: 0.37, y: 0.47 }, tran: { x: 0.5, y: 0.3 }, mat: { x: 0.41, y: 0.4 }, mieng: { x: 0.5, y: 0.53 }, dau: { x: 0.5, y: 0.2 }, mui: { x: 0.5, y: 0.45 } };
  function diem(id) {
    // Điểm người dùng khoanh chỉ đúng với CAMERA của họ; đang xem / quay bằng idol mẫu (s.nen trống) thì dùng điểm mẫu.
    const d = s.nen && !s.khoaNen ? s.thietLap.diem?.[id] : null;
    if (d && typeof d.x === "number") return { x: d.x, y: d.y, r: d.banKinhManHinh || 0.06 };
    const m = DIEM_MAC_DINH[id];
    if (!m) return null;
    const k = window.IDOL_MAU?.heSoDiem?.() ?? 1;
    return { x: 0.5 + (m.x - 0.5) * k, y: 0.42 + (m.y - 0.42) * k, r: 0.06 * k };
  }

  // ---------------- chế độ chuyên gia (che-do.js bật / tắt, ở đây chỉ đọc) ----------------
  const chuyenGia = () => !document.body.classList.contains("che-do-don-gian");

  // Tên đời thường của một điểm trên mặt ("ma" → "má"). Chế độ chuyên gia vẫn thấy mã thô ở chỗ khác.
  const TEN_DIEM = { ma: "má", tran: "trán", mat: "mắt", mieng: "miệng", dau: "đỉnh đầu", mui: "mũi", cam: "cằm", tai: "tai", mat_trai: "mắt trái", mat_phai: "mắt phải", ma_trai: "má trái", ma_phai: "má phải" };
  function tenDiem(ma) {
    const id = String(ma ?? "").replace(/^@/, "").replace(/\..*$/, "").replace(/[+-].*$/, "");
    if (TEN_DIEM[id]) return TEN_DIEM[id];
    const moTa = s.bo?.diem?.[id];
    if (moTa && moTa.length <= 24) return moTa;
    const ds = window.FX?.diemDangDung?.() || [];
    const i = ds.indexOf(id);
    return "vị trí " + (i >= 0 ? i + 1 : id);
  }

  const tenViec = { "am-thanh": "🔊 Âm thanh", "no-sao": "✨ Nổ sao", rung: "📳 Rung camera", chop: "⚡ Chớp màn hình", mua: "🌧 Mưa", "no-lon": "💥 Nổ lớn", "loe-sao": "✦ Lóe sao bay mất", "khoi-bup": "💨 Khói bụp" };
  const tenMua = { tim: "💖 Mưa tim", giay: "🎊 Pháo giấy", sao: "⭐ Mưa sao" };
  function tenTrack(tr) {
    if (tr.loai === "overlay") {
      const el = s.bo.elements.find((e) => e.id === tr.element);
      return (el?.chu ? "🔤 " : "🖼 ") + (el?.ten || el?.chu || tr.element);
    }
    if (tr.loai === "nen") return (tr.lop === "sau" ? "🏞 Nền phía sau · " : tr.vua === "contain" ? "🖼 Khung · " : "🌄 Nền · ") + (tr.ten || tr.anh || "chưa chọn hình");
    if (tr.loai === "tach-nen") return tr.cach === "phong-xanh" ? "🟩 Tách phông xanh" : "✂️ Tách nền sau người";
    if (tr.loai === "nguon") return "🎥 Camera · " + (tr.ten || "chuyển động");
    if (tr.loai === "filter") {
      const m = window.MauFilter?.MAU[tr.mau];
      if (!m?.coTam) return "🎛 " + (m?.ten || tr.mau);
      const tam = String(tr.tam || "@ma");
      return "🎛 " + (m?.ten || tr.mau) + (chuyenGia() ? " · " + tam.replace("@", "") : " ở " + tenDiem(tam));
    }
    if (tr.viec === "am-thanh") {
      if (tr.am && !window.AmTongHop?.AM_CO_SAN[tr.am]) return "🔊 " + (tr.ten || tr.am);
      return "🔊 " + (window.AmTongHop?.AM_CO_SAN[tr.am || "bop"] || "Âm thanh");
    }
    if (tr.viec === "mua") return tenMua[tr.kieu] || tenViec.mua;
    return tenViec[tr.viec] || tr.viec;
  }
  const mauTrack = (tr) => (tr.loai === "nen" ? "var(--tr-nen)" : tr.loai === "overlay" ? "var(--tr-el)" : tr.loai === "filter" ? "var(--tr-ft)" : tr.loai === "nguon" ? "var(--tr-cam)" : tr.loai === "tach-nen" ? "#22c55e" : "var(--tr-sk)");

  const dinhDangGio = (t) => {
    const p = Math.floor(t / 60);
    return `${p}:${(t - p * 60).toFixed(2).padStart(5, "0")}`;
  };
  const vnd = (n) => Math.round(n || 0).toLocaleString("vi-VN") + "đ";
  const thoat = (x) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // Ảnh Element: tải một lần, dùng lại.
  const khoAnh = new Map();
  function anhElement(el) {
    if (!el?.anh || !s.bo) return null;
    const url = `/bo-hieu-ung/${s.bo.id}/${el.anh}`;
    if (!khoAnh.has(url)) {
      const img = new Image();
      img.onload = () => doi("nen");
      img.src = url;
      khoAnh.set(url, img);
    }
    const img = khoAnh.get(url);
    return img.complete && img.naturalWidth ? img : null;
  }

  // Phát âm thanh của một sự kiện khi xem trước: tiếng có sẵn (tổng hợp) hoặc tệp của bộ.
  function nghe_am(sk) {
    if (sk.am && !window.AmTongHop.AM_CO_SAN[sk.am]) {
      try {
        const a = new Audio(`/bo-hieu-ung/${s.bo.id}/${encodeURIComponent(sk.am)}`);
        a.volume = Math.max(0, Math.min(1, sk.amLuong ?? 1));
        a.play().catch(() => {});
      } catch {}
    } else window.AmTongHop.phat(sk.am || "bop", sk.amLuong ?? 1);
  }

  // ---------------- hộp thoại dùng chung #ch-hop (nằm DƯỚI hộp đăng nhập / nạp KC #tk-hop) ----------------
  // FX.hop.mo(html, { rong }) → phần tử thẻ trong hộp; FX.hop.dong(); FX.hop.dangMo().
  // khiDong (tuỳ chọn) chạy một lần khi hộp đóng (bấm ✕, bấm ra ngoài, Esc, hoặc mở hộp khác đè lên).
  let khiDongHop = null;
  function khungHop() {
    let h = $("ch-hop");
    if (!h) {
      h = document.createElement("div");
      h.id = "ch-hop";
      h.hidden = true;
      h.innerHTML = '<div class="tk-the ch-the" role="dialog" aria-modal="true"></div>';
      document.body.appendChild(h);
      h.addEventListener("mousedown", (ev) => {
        if (ev.target === h) dongHop();
      });
      document.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape" && !h.hidden && ($("tk-hop")?.hidden ?? true)) dongHop();
      });
    }
    return h;
  }
  function moHop(html, { rong, khiDong } = {}) {
    const h = khungHop();
    const cu = khiDongHop;
    khiDongHop = null;
    try {
      cu?.();
    } catch {}
    const the = h.firstElementChild;
    the.classList.toggle("rong", !!rong);
    the.innerHTML = `<button class="icon tk-dong" title="Đóng">✕</button>${html}`;
    h.hidden = false;
    the.querySelector(".tk-dong").onclick = dongHop;
    khiDongHop = typeof khiDong === "function" ? khiDong : null;
    return the;
  }
  function dongHop() {
    const h = $("ch-hop");
    if (h) h.hidden = true;
    const fn = khiDongHop;
    khiDongHop = null;
    try {
      fn?.();
    } catch {}
  }
  const hop = { mo: moHop, dong: dongHop, dangMo: () => !($("ch-hop")?.hidden ?? true) };

  // Nút "bấm hai lần" thay cho confirm(): lần đầu đổi chữ thành câu xác nhận, 4 giây không bấm thì trở lại.
  function haiLan(nut, chuXacNhan, lam) {
    if (nut.dataset.cho === "1") {
      clearTimeout(nut._hen);
      nut.dataset.cho = "";
      nut.innerHTML = nut._chuCu;
      nut.classList.remove("ch-xac-nhan");
      return lam();
    }
    nut._chuCu = nut.innerHTML;
    nut.dataset.cho = "1";
    nut.textContent = chuXacNhan;
    nut.classList.add("ch-xac-nhan");
    nut._hen = setTimeout(() => {
      nut.dataset.cho = "";
      nut.innerHTML = nut._chuCu;
      nut.classList.remove("ch-xac-nhan");
    }, 4000);
  }

  // ---------------- ảnh bìa động trên thẻ (video webm tự lặp, không tiếng) ----------------
  // Thẻ chỉ cần ghi <img … data-bia-dong="url"> (ảnh tĩnh luôn có ở dưới). Bộ quan sát tự gắn
  // <video class="the-video"> phủ lên: CHỈ gán src khi thẻ vào tầm nhìn, ra khỏi tầm thì dừng,
  // tối đa 6 video phát cùng lúc, lỗi tải (link hết hạn, mạng) → gỡ video, còn lại ảnh tĩnh.
  const VIDEO_TOI_DA = 6;
  const giamChuyenDong = (() => {
    try {
      return matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  })();
  const dangPhatThe = []; // video đang phát, cũ nhất ở đầu
  const boDanhSach = (v) => {
    const i = dangPhatThe.indexOf(v);
    if (i >= 0) dangPhatThe.splice(i, 1);
  };
  function goVideo(v) {
    boDanhSach(v);
    try {
      quanSatThe?.unobserve(v);
      v.pause();
      v.removeAttribute("src");
      v.load();
    } catch {}
    v.remove();
  }
  const quanSatThe = typeof IntersectionObserver === "function"
    ? new IntersectionObserver((ds) => {
      for (const m of ds) {
        const v = m.target;
        if (!v.isConnected) {
          boDanhSach(v);
          quanSatThe.unobserve(v);
          continue;
        }
        if (m.isIntersecting) {
          if (!v.getAttribute("src")) v.src = v.dataset.src;
          boDanhSach(v);
          for (let i = dangPhatThe.length - 1; i >= 0; i--) if (!dangPhatThe[i].isConnected) dangPhatThe.splice(i, 1);
          dangPhatThe.push(v);
          while (dangPhatThe.length > VIDEO_TOI_DA) dangPhatThe.shift().pause();
          const p = v.play();
          if (p?.catch) p.catch((e) => e?.name !== "NotAllowedError" && e?.name !== "AbortError" && goVideo(v));
        } else {
          boDanhSach(v);
          v.pause();
        }
      }
    }, { threshold: 0.25 })
    : null;
  function videoThe(img, url) {
    if (!img || !url || giamChuyenDong || !quanSatThe || img._daGanVideo) return null;
    img._daGanVideo = true;
    const v = document.createElement("video");
    v.muted = true; // thuộc tính (không chỉ attribute) trước khi có src → được tự phát
    v.defaultMuted = true;
    v.playsInline = true;
    v.loop = true;
    v.autoplay = true;
    v.preload = "metadata";
    v.setAttribute("muted", "");
    v.setAttribute("playsinline", "");
    v.className = "the-video";
    const poster = img.dataset.poster ?? img.getAttribute("src");
    if (poster) v.poster = poster;
    v.dataset.src = url;
    v.addEventListener("error", () => goVideo(v));
    img.after(v);
    quanSatThe.observe(v);
    return v;
  }
  const ganVideoTrong = (goc) => {
    if (!goc?.querySelectorAll) return;
    if (goc.matches?.("img[data-bia-dong]")) videoThe(goc, goc.dataset.biaDong);
    for (const img of goc.querySelectorAll("img[data-bia-dong]")) videoThe(img, img.dataset.biaDong);
  };
  if (typeof MutationObserver === "function")
    new MutationObserver((ds) => {
      for (const m of ds) for (const n of m.addedNodes) if (n.nodeType === 1) ganVideoTrong(n);
    }).observe(document.body, { childList: true, subtree: true });

  // Bỏ dấu để tìm ("Hoa hồng" khớp "hoa hong").
  const khongDau = (x) => String(x ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

  return { $, s, doi, boXem, dangChinhNhanh, videoThe, ganVideoTrong, nghe_am, nghe: (fn) => nghe.add(fn), api, thongBao, tong, giaiDiem, giaiKeyframes, diem, tenTrack, mauTrack, dinhDangGio, vnd, thoat, anhElement, hop, haiLan, chuyenGia, tenDiem, khongDau };
})();
