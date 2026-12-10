// Đưa tài nguyên bên ngoài vào app — không cần bấm nút tải lên:
//   • kéo tệp từ Finder / Explorer / màn hình nền (ảnh PNG/WEBP/GIF/SVG/JPG, âm thanh MP3/WAV/OGG/M4A);
//   • kéo một tấm hình từ trang web khác (trình duyệt chỉ đưa link → máy chủ tải về);
//   • dán ảnh vừa chụp / vừa copy (⌘V / Ctrl+V);
//   • kéo thẻ Element trong thư viện vào khung hình / dòng thời gian.
// Thả ở đâu thì dùng ở đó:
//   khung hình      → ảnh thành Element đứng đúng chỗ thả, bắt đầu từ đầu phát;
//   dòng thời gian  → ảnh bay vào theo mẫu / âm thanh thành sự kiện, đúng giây chỗ thả;
//   chỗ khác        → ảnh vào thư viện Element, âm thanh thành sự kiện tại đầu phát.
(() => {
  const { $, s, api, thoat, thongBao } = FX;
  const KIEU_ANH = /^image\/(png|webp|gif|svg\+xml|jpeg)$/;
  const KIEU_AM = /^audio\//;
  const DUOI_ANH = /\.(png|webp|gif|svg|jpe?g)(\?|#|$)/i;

  // Lớp phủ "thả vào đây"
  const man = document.createElement("div");
  man.id = "vung-tha";
  man.innerHTML = `<div class="hop"><b>Thả vào để thêm vào hiệu ứng</b><span id="vung-tha-goi-y">Ảnh → món đồ · Âm thanh → sự kiện</span></div>`;
  document.body.appendChild(man);

  const coGiDeTha = (dt) => dt && [...dt.types].some((x) => x === "Files" || x === "text/uri-list" || x === "text/html" || x === "fx/element");

  // Màn video User / màn chọn tính năng đang phủ lên: KHÔNG nhập gì vào hiệu ứng NPC đang mở bên dưới.
  // Màn video tự lo vùng thả của nó (gọi preventDefault trước, ở phần tử). Ở đây chỉ chặn trình duyệt
  // tự mở tệp / link bị thả lạc chỗ (Chromium sẽ điều hướng cả cửa sổ app sang tệp đó) — trừ khi thả
  // vào ô gõ chữ (kéo chữ / link vào textarea vẫn chạy như thường).
  const manKhac = () => !!(FX.videoUser?.dangMo?.() || FX.chonTinhNang?.dangMo?.());
  const oGo = (el) => !!el?.closest?.("input, textarea, [contenteditable=''], [contenteditable=true]");
  const seMoTep = (dt) => dt && [...dt.types].some((x) => x === "Files" || x === "text/uri-list");
  function chanThaLac(ev, laTha) {
    if (ev.defaultPrevented || !seMoTep(ev.dataTransfer) || oGo(ev.target)) return;
    ev.preventDefault();
    if (!laTha) ev.dataTransfer.dropEffect = "none";
  }

  // Thả ở vùng nào?
  function vungTai(ev) {
    const trong = (el) => {
      const r = el.getBoundingClientRect();
      return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom ? r : null;
    };
    const rk = trong($("khung-xem"));
    if (rk) return { loai: "khung", x: (ev.clientX - rk.left) / rk.width, y: (ev.clientY - rk.top) / rk.height };
    if (trong($("dong-tg"))) {
      const rn = $("dtg-noi").getBoundingClientRect();
      return { loai: "dong", t: Math.max(0, Number(((ev.clientX - rn.left - 16) / s.pxGiay).toFixed(2))) };
    }
    return { loai: "khac" };
  }

  let demVao = 0;
  window.addEventListener("dragenter", (ev) => {
    if (manKhac()) return;
    if (!coGiDeTha(ev.dataTransfer)) return;
    demVao++;
    man.classList.add("hien");
  });
  window.addEventListener("dragleave", () => {
    if (--demVao <= 0) {
      demVao = 0;
      man.classList.remove("hien");
    }
  });
  window.addEventListener("dragover", (ev) => {
    if (manKhac()) return chanThaLac(ev, false);
    if (!coGiDeTha(ev.dataTransfer)) return;
    ev.preventDefault();
    ev.dataTransfer.dropEffect = "copy";
    const v = vungTai(ev);
    $("vung-tha-goi-y").textContent =
      v.loai === "khung" ? "Thả ở đây: món đồ đứng đúng chỗ này, từ chỗ đang xem"
      : v.loai === "dong" ? `Thả ở đây: thêm vào dòng thời gian ở giây ${v.t.toFixed(1).replace(".", ",")}`
      : "Ảnh → kho món đồ · Âm thanh → sự kiện ở chỗ đang xem";
    man.dataset.vung = v.loai;
  });
  window.addEventListener("drop", async (ev) => {
    if (manKhac()) return chanThaLac(ev, true);
    if (!coGiDeTha(ev.dataTransfer)) return;
    ev.preventDefault();
    demVao = 0;
    man.classList.remove("hien");
    const vung = vungTai(ev);
    const dt = ev.dataTransfer;
    if (!s.bo && ![...dt.files].some((f) => /\.(gumballzfx|htsfx)$/i.test(f.name))) return thongBao("Mở hoặc tạo một hiệu ứng trước", "loi");

    // thẻ Element kéo từ thư viện
    const idEl = dt.getData("fx/element");
    if (idEl) {
      const el = s.bo.elements.find((e) => e.id === idEl);
      if (el) datVaoDong(el, vung);
      return;
    }
    const tep = [...dt.files];
    const goi = tep.filter((f) => /\.(gumballzfx|htsfx)$/i.test(f.name)); // .htsfx: gói cũ, vẫn nhập được
    for (const f of goi) await FX.nhapGoi(f);
    const conLai = tep.filter((f) => !/\.(gumballzfx|htsfx)$/i.test(f.name));
    if (conLai.length) return nhanNhieu(conLai, vung);
    if (goi.length) return;
    // hình kéo từ trang web khác: lấy link
    let url = (dt.getData("text/uri-list") || "").split("\n").find((x) => x && !x.startsWith("#"));
    const html = dt.getData("text/html");
    const src = html && /<img[^>]+src=["']([^"']+)["']/i.exec(html)?.[1];
    if (src && (!url || !DUOI_ANH.test(url))) url = src;
    if (url) return nhanLink(url.trim(), vung);
    thongBao("Không đọc được thứ vừa thả vào", "loi");
  });

  // Dán ảnh (⌘V) khi không gõ chữ.
  window.addEventListener("paste", (ev) => {
    if (manKhac()) return; // màn video tự nghe dán nếu cần
    if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
    const tep = [...(ev.clipboardData?.files || [])];
    if (!tep.length || !s.bo) return;
    ev.preventDefault();
    nhanNhieu(tep, { loai: "khac", dan: true });
  });

  FX.nhanTep = (dsTep, vung = { loai: "khac" }) => nhanNhieu([...dsTep], vung);
  async function nhanNhieu(dsTep, vung) {
    let lech = 0;
    for (const f of dsTep) {
      if (!KIEU_ANH.test(f.type) && !KIEU_AM.test(f.type)) {
        thongBao(`Bỏ qua “${thoat(f.name)}”: chưa hỗ trợ loại tệp này`, "loi");
        continue;
      }
      if (f.size > 20 * 1024 * 1024) {
        thongBao(`“${thoat(f.name)}” quá lớn (tối đa 20MB)`, "loi");
        continue;
      }
      const dataUrl = await new Promise((ok, hong) => {
        const r = new FileReader();
        r.onload = () => ok(r.result);
        r.onerror = hong;
        r.readAsDataURL(f);
      });
      await nhanKetQua(() => api(`/api/bo/${s.bo.id}/tep`, { dataUrl, ten: f.name }), f.name, lechVung(vung, lech++));
    }
  }
  async function nhanLink(url, vung) {
    if (url.startsWith("data:")) return nhanKetQua(() => api(`/api/bo/${s.bo.id}/tep`, { dataUrl: url, ten: "anh-dan" }), "ảnh", vung);
    thongBao("Đang tải hình từ trang web…", "", 2);
    await nhanKetQua(() => api(`/api/bo/${s.bo.id}/tai-link`, { url }), url.split("/").pop().split("?")[0] || "ảnh web", vung);
  }
  // Thả nhiều tệp cùng lúc: xếp lệch nhau chút cho khỏi chồng khít.
  const lechVung = (v, i) => (v.loai === "khung" ? { ...v, x: v.x + i * 0.04, y: v.y + i * 0.04 } : v.loai === "dong" ? { ...v, t: v.t + i * 0.25 } : v);

  async function nhanKetQua(goi, tenGoc, vung) {
    try {
      if (s.chuaLuu) await FX.luu();
      const kq = await goi();
      s.tep = [...new Set([...(s.tep || []), kq.tep])];
      const ten = String(tenGoc).replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim().slice(0, 30) || "Tài nguyên";
      if (kq.loai === "am") {
        const t = vung.loai === "dong" ? vung.t : Number(s.t.toFixed(2));
        s.bo.tracks.push({ loai: "su-kien", t, viec: "am-thanh", am: kq.tep, amLuong: 1, ten });
        s.chon = { track: s.bo.tracks.length - 1, kf: null };
        FX.doi("bo");
        thongBao(`🔊 Đã thêm âm thanh “${thoat(ten)}” tại ${t.toFixed(2)}s`, "ok");
      } else {
        const el = { id: FX.idElementMoi(ten), ten, kichThuoc: 0.3, anh: kq.tep };
        s.bo.elements.push(el);
        if (vung.loai === "khac") {
          FX.doi("bo");
          thongBao(`🖼 Đã thêm “${thoat(ten)}” vào kho món đồ${vung.dan ? " (dán)" : ""} — ${FX.chuyenGia() ? "kéo thẻ vào khung hình để dùng" : "bấm “+ Món đồ” dưới dòng thời gian để dùng"}.`, "ok");
          if (FX.chuyenGia()) FX.moTab?.("thu-vien");
        } else datVaoDong(el, vung);
      }
    } catch (err) {
      thongBao(`Không thêm được “${thoat(tenGoc)}”: ${thoat(err.message)}`, "loi");
    }
  }

  function datVaoDong(el, vung) {
    if (vung.loai === "khung") {
      // Đứng yên đúng chỗ thả, hiện 2 giây kể từ đầu phát — chỉnh tiếp trên dòng thời gian.
      const t = Number(s.t.toFixed(2));
      const x = Number(vung.x.toFixed(3)), y = Number(vung.y.toFixed(3));
      s.bo.tracks.push({ loai: "overlay", element: el.id, keyframes: [
        { t, x, y, xoay: 0, scale: 1, opacity: 1 },
        { t: Number((t + 2).toFixed(2)), x, y, xoay: 0, scale: 1, opacity: 1, ease: "linear" },
      ] });
      s.chon = { track: s.bo.tracks.length - 1, kf: 0 };
      FX.doi("bo");
      thongBao(`🖼 “${thoat(el.ten)}” đã vào khung hình — kéo để dời, ◆ để chỉnh chuyển động.`, "ok");
    } else {
      FX.themElementVaoDong(el, vung.loai === "dong" ? vung.t : s.t);
      thongBao(`🖼 “${thoat(el.ten)}” đã vào dòng thời gian (bay vào mặt theo mẫu).`, "ok");
    }
  }
})();
