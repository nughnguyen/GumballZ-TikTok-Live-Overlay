// Nối các mảnh của Studio: mở / lưu bộ, phát xem trước, tab OBS, thư viện Element,
// thêm track, phím tắt.
(() => {
  const { $, s, api, thoat, thongBao } = FX;

  // ---------------- tabs trái ----------------
  FX.moTab = (ten) => {
    for (const x of document.querySelectorAll("[data-tab]")) x.classList.toggle("dang", x.dataset.tab === ten);
  };
  document.querySelector(".tabs").onclick = (ev) => ev.target.dataset?.tab && FX.moTab(ev.target.dataset.tab);

  // ---------------- mở / lưu bộ ----------------
  async function napDsBo() {
    s.dsBo = await api("/api/bo");
    veDsBo();
  }
  function veDsBo() {
    $("ds-bo").innerHTML = s.dsBo.map((b) => `<div class="the-bo ${b.id === s.bo?.id ? "dang" : ""}" data-id="${thoat(b.id)}">
      ${b.anh ? `<img src="${thoat(b.anh)}">` : '<div class="trong"></div>'}<div><b>${thoat(b.ten)}</b><span>${thoat(b.moTa || "")}</span></div></div>`).join("");
  }
  $("ds-bo").onclick = async (ev) => {
    const id = ev.target.closest(".the-bo")?.dataset.id;
    if (!id || id === s.bo?.id) return;
    if (s.chuaLuu) await luu();
    moBo(id);
  };

  async function moBo(id) {
    const b = await api("/api/bo/" + id);
    s.duyetHinh = {};
    for (const el of b.elements) {
      const cua = (b.tep || []).filter((t) => t.startsWith(el.id + "-ai-"));
      if (el.anh && !cua.includes(el.anh)) cua.unshift(el.anh);
      s.duyetHinh[el.id] = cua.map((t) => `/bo-hieu-ung/${b.id}/${t}`);
    }
    s.tep = b.tep || [];
    delete b.tep;
    s.bo = b;
    s.t = 0;
    s.chon = { track: null, kf: null };
    $("ten-bo").value = b.ten || b.id;
    // Bản thử (banthu-…) không bao giờ được nhớ làm hiệu ứng mở lại lần sau.
    if (!/^banthu-/.test(String(id)))
      try {
        localStorage.setItem("fx-bo", id);
      } catch {}
    s.chuaLuu = false;
    $("trang-thai-luu").textContent = b.chiXem ? "Hiệu ứng có sẵn — chỉ xem" : b.daDuyet ? "✔ Đã xong" : "Đã lưu";
    $("trang-thai-luu").classList.remove("chua");
    veDsBo();
    FX.doi("mo-bo");
  }

  async function luu() {
    if (!s.bo) return;
    // Bộ mẫu chỉ để xem: sửa thử trên màn hình được, nhưng không ghi xuống đĩa.
    if (s.bo.chiXem) {
      s.chuaLuu = false;
      $("trang-thai-luu").textContent = "Hiệu ứng có sẵn — chỉ xem";
      $("trang-thai-luu").classList.remove("chua");
      return;
    }
    s.bo.ten = $("ten-bo").value.trim() || s.bo.ten;
    const ghi = await api("/api/bo/" + s.bo.id, s.bo, "PUT");
    if (ghi?.ten && ghi.ten !== s.bo.ten) {
      thongBao(`Đã có hiệu ứng tên “${thoat(s.bo.ten)}” — đặt thành “${thoat(ghi.ten)}”.`, "", 5);
      s.bo.ten = ghi.ten;
      $("ten-bo").value = ghi.ten;
    }
    s.chuaLuu = false;
    $("trang-thai-luu").textContent = "Đã lưu";
    $("trang-thai-luu").classList.remove("chua");
    const o = s.dsBo.find((x) => x.id === s.bo.id);
    if (o) o.ten = s.bo.ten;
    veDsBo();
  }
  // Chạy ngầm (chỉ trong app Electron): lưu bộ đang sửa rồi nhờ vỏ đóng cửa sổ — máy chủ hiệu ứng
  // vẫn chạy dưới khay. Lưu lỗi thì KHÔNG đóng (mất phần vừa sửa còn tệ hơn phải bấm lại).
  // Màn video User: đang xuất video thì KHÔNG đóng (đóng cửa sổ = renderer chết = mất bản xuất); trình
  // sửa video có thay đổi chưa lưu thì lưu trước. main.js hẹn 3 giây rồi đóng bất kể → phải huỷ ngay.
  async function chayNgam() {
    if (FX.videoUser?.dangXuat?.()) {
      window.gumballzfxApp.huyChayNgam();
      thongBao("Đang xuất video — đợi xong rồi hãy đóng.", "loi", 8);
      return;
    }
    try {
      if (FX.vuSua?.daDoi && typeof FX.vuSua.luu === "function") await FX.vuSua.luu();
    } catch (e) {
      window.gumballzfxApp.huyChayNgam();
      thongBao("Chưa lưu được video đang sửa nên chưa chạy ngầm: " + thoat(e?.message || "lỗi không rõ"), "loi", 8);
      return;
    }
    try {
      clearTimeout(henLuu);
      if (s.chuaLuu) await luu();
      window.gumballzfxApp.chayNgam();
    } catch (e) {
      window.gumballzfxApp.huyChayNgam();
      thongBao("Chưa lưu được hiệu ứng đang sửa nên chưa chạy ngầm: " + thoat(e.message), "loi", 8);
    }
  }
  if (window.gumballzfxApp) {
    $("nut-chay-ngam").hidden = false;
    $("nut-chay-ngam").onclick = chayNgam;
    window.gumballzfxApp.khiXinChayNgam(chayNgam);
  }
  // Tự lưu 1,5 giây sau lần sửa cuối — như CapCut, không phải nhớ bấm Lưu.
  let henLuu = null;
  FX.nghe((lyDo) => {
    if (lyDo !== "bo") return;
    clearTimeout(henLuu);
    if (s.bo?.chiXem && s.daNhacChiXem !== s.bo.id) { // nhắc MỖI bộ mẫu một lần (trước: chỉ bộ đầu tiên của cả phiên)
      s.daNhacChiXem = s.bo.id;
      thongBao("Hiệu ứng có sẵn không sửa được — thay đổi sẽ không được lưu. Về <b>Cửa hàng</b> bấm “Làm bản của tôi” để sửa.", "", 7);
    }
    henLuu = setTimeout(() => luu().catch((e) => thongBao("Lưu lỗi: " + thoat(e.message), "loi")), 1500);
  });
  $("ten-bo").onchange = () => FX.doi("bo");
  $("nut-luu").onclick = () => luu().then(() => thongBao("Đã lưu", "ok", 2));
  // ---------------- xuất / nhập .gumballzfx ----------------
  $("bo-xuat").onclick = async () => {
    if (!s.bo) return;
    if (s.chuaLuu) await luu();
    const a = document.createElement("a");
    a.href = `/api/bo/${s.bo.id}/xuat`;
    a.download = (s.bo.ten || s.bo.id) + ".gumballzfx";
    document.body.appendChild(a);
    a.click();
    a.remove();
    thongBao("⬇ Đang xuất tệp hiệu ứng — chỉ gồm hình / tiếng đang dùng (bỏ hình AI nháp).", "ok");
  };
  // tuyChon.khongMo: chỉ nhập, không mở trong màn thiết kế (trang Cửa hàng dùng).
  async function nhapGoi(f, tuyChon = {}) {
    try {
      const r = await fetch("/api/bo/nhap", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: f });
      const d = await r.json();
      if (!r.ok) throw new Error(d.loi || "Lỗi " + r.status);
      await napDsBo();
      if (!tuyChon.khongMo) await moBo(d.id);
      thongBao(`📦 Đã mở “${thoat(d.ten)}” (${d.soTep} tệp). Nhớ chọn lại vị trí trên mặt nếu hiệu ứng cần.`, "ok", 6);
      return d;
    } catch (err) {
      thongBao("Mở tệp lỗi: " + thoat(err.message), "loi");
      return null;
    }
  }
  FX.nhapGoi = nhapGoi;
  $("bo-nhap").onchange = (ev) => {
    const f = ev.target.files[0];
    ev.target.value = "";
    if (f) nhapGoi(f);
  };

  $("bo-moi").onclick = async () => {
    const b = await api("/api/bo", { ten: "Hiệu ứng mới" });
    await napDsBo();
    moBo(b.id);
  };

  // ---------------- phát xem trước ----------------
  let henKhung = null, mocPhat = 0, tPhat0 = 0, tTruoc = 0;
  function phat() {
    if (s.t >= FX.tong() - 0.01) s.t = 0;
    s.dangPhat = true;
    mocPhat = performance.now();
    tPhat0 = s.t;
    tTruoc = s.t - 0.001;
    $("phat").textContent = "⏸";
    const buoc = (now) => {
      if (!s.dangPhat) return;
      s.t = tPhat0 + (now - mocPhat) / 1000;
      const tong = FX.tong();
      if (s.t >= tong) {
        if (s.lap) {
          tPhat0 = 0;
          mocPhat = now + 400; // nghỉ một nhịp trước khi lặp
          s.t = 0;
          tTruoc = -0.001;
        } else {
          s.t = tong;
          FX.doi("t");
          FX.ve();
          return dungPhat();
        }
      }
      for (const tr of FX.boXem().tracks) if (!tr.tat && tr.viec === "am-thanh" && tr.t > tTruoc && tr.t <= s.t) FX.nghe_am(tr); // nhịp theo chỉnh nhanh
      tTruoc = s.t;
      FX.doi("t");
      FX.ve();
      henKhung = requestAnimationFrame(buoc);
    };
    henKhung = requestAnimationFrame(buoc);
  }
  function dungPhat() {
    s.dangPhat = false;
    cancelAnimationFrame(henKhung);
    $("phat").textContent = "▶";
    FX.ve();
  }
  $("phat").onclick = () => (s.dangPhat ? dungPhat() : phat());
  $("ve-dau").onclick = () => {
    s.t = 0;
    FX.doi("t");
    FX.ve();
  };
  $("lap").onchange = () => (s.lap = $("lap").checked);
  $("hien-diem").onchange = () => FX.ve();

  // ---------------- thêm track / keyframe ----------------
  function themTrack(tr) {
    s.bo.tracks.push(tr);
    s.chon = { track: s.bo.tracks.length - 1, kf: tr.keyframes ? 0 : null };
    FX.doi("bo");
  }
  function themElementVaoDong(el, tBatDau = s.t) {
    const t = Number(Number(tBatDau).toFixed(2));
    themTrack({ loai: "overlay", element: el.id, keyframes: [
      { t, x: 1.25, y: "@ma.y-0.15", xoay: 0, scale: 0.8, opacity: 1 },
      { t: t + 0.7, x: "@ma.x", y: "@ma.y", xoay: 540, scale: 1, opacity: 1, ease: "in" },
      { t: t + 1.2, x: "@ma.x+0.35", y: "@ma.y-0.3", xoay: 760, scale: 0.8, opacity: 0, ease: "out" },
    ] });
  }
  FX.themElementVaoDong = themElementVaoDong;
  $("them-track-el").onclick = () => {
    if (!s.bo.elements.length) {
      FX.moTab(FX.chuyenGia() ? "thu-vien" : "tao-hinh");
      return thongBao("Chưa có món đồ — kéo ảnh vào, hoặc nhờ AI vẽ ở tab 🎨 Vẽ hình trước.", "loi");
    }
    themElementVaoDong(s.bo.elements[0]);
  };
  $("them-track-sk").onclick = () => themTrack({ loai: "su-kien", t: Number(s.t.toFixed(2)), viec: "am-thanh", am: "bop" });
  $("them-track-ft").onclick = () => {
    const t = Number(s.t.toFixed(2));
    themTrack({ loai: "filter", nguon: "CAM_IDOL", mau: "phong-ma", tam: "@ma", co: { do_do: 0.5 }, keyframes: [
      { t, do_manh: 0 }, { t: t + 0.3, do_manh: 0.8, ease: "elastic" }, { t: t + 2.3, do_manh: 0.8 }, { t: t + 2.9, do_manh: 0, ease: "inOut" },
    ] });
  };
  $("them-track-cam").onclick = () => {
    const t = Number(s.t.toFixed(2));
    themTrack({ loai: "nguon", nguon: "CAM_IDOL", ten: "Zoom giật", keyframes: [
      { t, dx: 0, dy: 0, scale: 1, xoay: 0 }, { t: +(t + 0.1).toFixed(2), dx: 0, dy: 0, scale: 1.25, xoay: 0, ease: "out" }, { t: +(t + 0.6).toFixed(2), dx: 0, dy: 0, scale: 1, xoay: 0, ease: "elastic" },
    ] });
  };
  function themKeyframe() {
    const tr = s.bo.tracks[s.chon.track];
    if (!tr?.keyframes) return thongBao("Chọn một lớp món đồ hoặc bộ lọc trước", "loi");
    const t = Number(s.t.toFixed(2));
    let k = tr.keyframes.find((q) => Math.abs(q.t - t) < 0.02);
    if (!k) {
      // Lấy giá trị đang hiện tại thời điểm đó, nhưng giữ tham chiếu điểm của keyframe gần nhất phía trước.
      const truoc = [...tr.keyframes].reverse().find((q) => q.t <= t) || tr.keyframes[0];
      k = { ...truoc, ...NoiSuy.trangThaiTai(FX.giaiKeyframes(tr.keyframes), t), t, ease: "linear" };
      for (const x of ["x", "y"]) if (typeof truoc[x] === "string") k[x] = truoc[x];
      tr.keyframes.push(k);
      tr.keyframes.sort((a, b) => a.t - b.t);
    }
    s.chon.kf = tr.keyframes.indexOf(k);
    FX.doi("bo");
  }
  $("them-kf").onclick = themKeyframe;
  // Nhân bản track (Ctrl/⌘ + D): bản sao nằm ngay dưới, cùng thời điểm — kéo đi chỗ khác.
  FX.nhanBanTrack = (i) => {
    const tr = s.bo.tracks[i];
    if (!tr) return;
    s.bo.tracks.splice(i + 1, 0, JSON.parse(JSON.stringify(tr)));
    s.chon = { track: i + 1, kf: null };
    FX.doi("bo");
    thongBao("⧉ Đã nhân đôi lớp", "ok", 2);
  };

  // ---------------- hoàn tác / làm lại ----------------
  // Mỗi "đợt sửa" (các thay đổi cách nhau < 0,4 giây, ví dụ cả một lần kéo) là MỘT bước hoàn tác.
  let lichSu = [], lamLai = [], banTruoc = null, henLs = null, dangKhoiPhuc = false;
  FX.nghe((lyDo) => {
    if (lyDo === "mo-bo") {
      lichSu = [];
      lamLai = [];
      banTruoc = JSON.stringify(s.bo);
      return;
    }
    if (lyDo !== "bo" || dangKhoiPhuc || banTruoc == null) return;
    if (!henLs) {
      lichSu.push(banTruoc);
      if (lichSu.length > 100) lichSu.shift();
      lamLai = [];
    }
    clearTimeout(henLs);
    henLs = setTimeout(() => {
      henLs = null;
      banTruoc = JSON.stringify(s.bo);
    }, 400);
  });
  function khoiPhuc(json) {
    dangKhoiPhuc = true;
    s.bo = JSON.parse(json);
    banTruoc = json;
    if (!s.bo.tracks[s.chon.track]) s.chon = { track: null, kf: null };
    else if (!s.bo.tracks[s.chon.track].keyframes?.[s.chon.kf]) s.chon.kf = null;
    FX.doi("bo");
    dangKhoiPhuc = false;
  }
  function hoanTac() {
    if (henLs) {
      clearTimeout(henLs);
      henLs = null;
    }
    const truoc = lichSu.pop();
    if (!truoc) return thongBao("Không còn gì để hoàn tác", "", 1.5);
    lamLai.push(JSON.stringify(s.bo));
    khoiPhuc(truoc);
  }
  function lamLaiBuoc() {
    const sau = lamLai.pop();
    if (!sau) return thongBao("Không còn gì để làm lại", "", 1.5);
    lichSu.push(JSON.stringify(s.bo));
    khoiPhuc(sau);
  }
  $("hoan-tac").onclick = hoanTac;
  $("lam-lai").onclick = lamLaiBuoc;

  FX.xoaTrack = (i) => {
    s.bo.tracks.splice(i, 1);
    s.chon = { track: null, kf: null };
    FX.doi("bo");
  };

  // ---------------- thư viện Element ----------------
  function veThuVien() {
    if (!s.bo) return;
    $("ds-element").innerHTML = s.bo.elements.map((e) => `<div class="the-el" draggable="true" data-id="${thoat(e.id)}" title="Kéo vào khung hình / dòng thời gian, hoặc bấm “+ Vào dòng”">
      <div class="anh">${e.anh ? `<img src="/bo-hieu-ung/${s.bo.id}/${e.anh}">` : e.chu !== undefined ? `<b style="font:900 15px system-ui;color:${thoat(e.mau || "#ffe066")};-webkit-text-stroke:1px ${thoat(e.vien || "#111")}">${thoat(e.chu)}</b>` : "chưa có hình"}</div>
      <div class="ten">${thoat(e.ten || e.id)}</div>
      <div class="hang"><button class="phu nho" data-v="them">+ Vào dòng</button><button class="phu nho" data-v="xoa" title="Xoá món đồ">🗑</button></div></div>`).join("")
      || '<p class="mo nho">Chưa có món đồ. Kéo ảnh từ máy / trang web vào, dán ⌘V, tải lên, hoặc dùng tab ✨ Trợ lý AI để vẽ.</p>';
  }
  $("ds-element").addEventListener("dragstart", (ev) => {
    const id = ev.target.closest?.(".the-el")?.dataset.id;
    if (!id) return;
    ev.dataTransfer.setData("fx/element", id);
    ev.dataTransfer.effectAllowed = "copy";
  });
  $("ds-element").onclick = (ev) => {
    const id = ev.target.closest(".the-el")?.dataset.id;
    const v = ev.target.dataset.v;
    const el = s.bo.elements.find((e) => e.id === id);
    if (!el || !v) return;
    if (v === "them") themElementVaoDong(el);
    if (v === "xoa") {
      if (s.bo.tracks.some((t) => t.element === id)) return thongBao("Món đồ đang dùng trên dòng thời gian — xoá lớp trước.", "loi");
      s.bo.elements = s.bo.elements.filter((e) => e.id !== id);
      FX.doi("bo");
    }
  };
  function idMoi(goc) {
    const g = String(goc || "el").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 20) || "el";
    let id = g, i = 2;
    while (s.bo.elements.some((e) => e.id === id)) id = `${g}-${i++}`;
    return id;
  }
  FX.idElementMoi = idMoi;
  $("them-element").onclick = () => {
    const el = { id: idMoi("element"), ten: "Món đồ mới", kichThuoc: 0.3, anh: null, promptAnh: "" };
    s.bo.elements.push(el);
    FX.doi("bo");
    for (const x of document.querySelectorAll("[data-tab]")) x.classList.toggle("dang", x.dataset.tab === "ai");
    thongBao("Đã thêm món đồ trống — tả hình ở mục “Vẽ hình & chọn hình” để AI vẽ, hoặc tải ảnh lên.", "ok");
  };
  $("tai-anh").onchange = (ev) => {
    const ds = [...ev.target.files];
    ev.target.value = "";
    if (ds.length) FX.nhanTep(ds);
  };

  // ---------------- OBS ----------------
  $("url-fx").textContent = location.origin + "/fx.live";
  function hienObs(o) {
    s.obs = o;
    const n = $("obs-nhan");
    n.className = "nhan " + (o.noi ? "noi" : o.loi ? "loi" : "");
    n.textContent = o.noi ? "OBS đã nối" : o.bat ? "Chưa nối OBS" : "OBS đang tắt";
    n.title = o.loi || "";
    $("obs-loi").textContent = o.noi ? "" : o.loi || "";
    if (o.noi) lamMoiCanh();
    if (o.noi !== s.obsNoiTruoc) {
      s.obsNoiTruoc = o.noi;
      napCaiObs();
    }
    FX.trangChu?.veObs?.(); // đèn OBS trên trang Cửa hàng
  }
  $("obs-nhan").onclick = () => {
    // Chế độ đơn giản không có tab OBS: mở màn kết nối OBS, xong thì ở lại màn thiết kế.
    if (!FX.chuyenGia()) return FX.thietLapLanDau.mo(null, () => {});
    FX.moTab("obs");
  };
  async function lamMoiCanh() {
    try {
      const d = await api("/api/fx-obs/canh");
      const doiCo = d.W !== s.man.W || d.H !== s.man.H;
      s.man = { W: d.W, H: d.H };
      const sel = $("nguon");
      const daChon = s.thietLap.nguon || "";
      sel.innerHTML = '<option value="">— chọn nguồn —</option>' + d.nguon.filter((x) => x.ten !== "GumballZ FX · Lớp phủ")
        .map((x) => `<option ${x.ten === daChon ? "selected" : ""}>${thoat(x.ten)}</option>`).join("");
      $("plugin").innerHTML = d.coShader === true ? '<span class="ok">✓ Có phần phụ trợ biến dạng mặt (obs-shaderfilter) — phồng má chạy được.</span>'
        : d.coShader === false ? '<span class="canh-bao">⚠ Chưa có phần phụ trợ biến dạng mặt (obs-shaderfilter): dép vẫn bay, camera vẫn rung, nhưng má chưa phồng.</span> Bấm <b>Cài</b> ở mục <i>Cài đặt OBS</i> phía trên.'
        : "Không kiểm tra được phần phụ trợ.";
      $("plugin-tach").innerHTML = d.coTachNen == null ? "Không kiểm tra được phần phụ trợ tách nền."
        : d.coTachNen ? '<span class="ok">✓ Có phần phụ trợ tách nền (obs-backgroundremoval).</span>'
        : '<span class="canh-bao">Chưa có phần phụ trợ tách nền (obs-backgroundremoval) — hiệu ứng vẫn chạy nhưng cả khung camera bay đi.</span> Bấm <b>Cài</b> ở mục <i>Cài đặt OBS</i> phía trên. (Hoặc dùng phông xanh lá — có sẵn trong OBS.)';
      if (doiCo) FX.doi("nen");
      // Mở app, OBS nối được, đã có camera mà nền vẫn là mặt mẫu → tự lấy hình idol một lần.
      if (!s.nen && s.thietLap.nguon && !s.daTuLayHinh) {
        s.daTuLayHinh = true;
        layHinhCamera({ imLang: true });
      }
    } catch (err) {
      $("obs-loi").textContent = err.message;
    }
  }
  $("obs-luu").onclick = async () => {
    const body = { url: $("obs-url").value, bat: true };
    if ($("obs-mk").value) body.matKhau = $("obs-mk").value;
    try {
      await api("/api/fx-obs/cau-hinh", body);
      $("obs-mk").value = "";
      $("obs-mk").placeholder = "(đã lưu — để trống là giữ nguyên)";
    } catch (e) {
      $("obs-loi").textContent = e.message;
    }
  };
  // ---------------- Cài đặt OBS: plugin + WebSocket bằng một nút (server/cai-plugin.js) ----------------
  const MB = (b) => (b / 1048576).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) + " MB";
  let caiObs = null;
  let henNapCaiObs = null;
  async function napCaiObs() {
    try {
      caiObs = await api("/api/plugin");
      veCaiObs();
    } catch (e) {
      $("cai-obs").innerHTML = `<p class="loi">${thoat(e.message)}</p>`;
    }
  }
  function veCaiObs() {
    const d = caiObs;
    if (!d) return;
    const o = d.obs;
    const canMoLai = d.plugin.some((p) => p.tinhTrang === "cho-mo-lai");
    let h = "";
    if (!o.daCai) {
      h += `<div class="dong-cai"><div><span class="canh-bao">⚠ Chưa thấy OBS Studio trên máy.</span> <a href="https://obsproject.com/download" target="_blank">Tải OBS</a>, cài xong quay lại đây.</div></div>`;
    } else {
      h += `<div class="dong-cai"><div><b>OBS Studio</b>${o.phienBan ? " " + thoat(o.phienBan) : ""} · ${o.dangChay ? (o.noi ? '<span class="ok">đang mở, đã nối</span>' : "đang mở") : '<span class="mo">đang tắt</span>'}</div>`;
      if (!o.dangChay) h += `<button class="nho" data-lenh="mo">Mở OBS</button>`;
      else if (canMoLai) h += `<button class="nho" data-lenh="khoi-dong-lai" title="Tắt êm rồi mở lại để OBS nạp phần phụ trợ mới. Không làm gì nếu OBS đang live / ghi hình.">↻ Mở lại OBS</button>`;
      h += `</div>`;
      if (!o.noi) {
        const ws = d.webSocket;
        h += `<div class="dong-cai"><div class="nho">${ws.bat ? "OBS đã mở cổng kết nối — bấm để app tự nối." : "OBS chưa mở cổng kết nối — app bật giúp (tắt OBS trước)."}</div><button class="nho" data-lenh="ket-noi">⚡ Tự kết nối OBS</button></div>`;
      }
    }
    for (const p of d.plugin) {
      const t = p.dangCai;
      h += `<div class="dong-cai"><div><b>${thoat(p.ten)}</b><div class="mo nho">Cho: ${thoat(p.canCho)} · bản ${thoat(p.phienBan)}</div>`;
      if (p.tinhTrang === "khong-nap" && !t) h += `<div class="canh-bao nho">Máy có bản cũ nhưng OBS không nạp được.</div>`;
      if (t) {
        const chu = t.buoc === "tai" ? `Đang tải ${t.da ? MB(t.da) + " / " + MB(t.tong) : "…"}` : "Đang giải nén và chép vào OBS…";
        h += `<div class="thanh-tien-do"><i style="width:${t.phan == null ? 100 : Math.round(t.phan * 100)}%" class="${t.phan == null ? "chay" : ""}"></i></div><div class="mo nho">${chu}</div>`;
      }
      h += `</div>`;
      const tt = p.tinhTrang;
      if (t) h += `<span class="mo nho">…</span>`;
      else if (tt === "ok") h += `<span class="ok nho" title="${thoat(p.choCai || "")}">✓ Đang chạy</span>`;
      else if (tt === "co-tep") h += `<span class="ok nho" title="${thoat(p.choCai || "")}">✓ Đã có</span>`;
      else if (tt === "cho-mo-lai") h += `<span class="canh-bao nho">Đã cài · mở lại OBS</span>`;
      else if (!p.hoTro) h += `<a class="nho" href="${p.nguon}/releases" target="_blank">Tải về tự cài</a>`;
      else h += `<button class="nho" data-cai="${p.id}" ${o.daCai ? "" : "disabled"} title="${tt === "khong-nap" ? "Máy có bản cũ nhưng OBS không nạp được — cài bản " + thoat(p.phienBan) : ""}">${tt === "khong-nap" ? "Cài bản mới" : "Cài"} (${MB(p.dungLuong)})</button>`;
      h += `</div>`;
    }
    $("cai-obs").innerHTML = h;
  }
  $("cai-obs").onclick = async (e) => {
    const nut = e.target.closest("button");
    if (!nut) return;
    nut.disabled = true;
    try {
      if (nut.dataset.cai) {
        await api(`/api/plugin/${nut.dataset.cai}/cai`, {});
      } else if (nut.dataset.lenh === "ket-noi") {
        const r = await api("/api/fx-obs/tu-ket-noi", {});
        thongBao(r.daBat ? "Đã bật kết nối OBS (WebSocket). Mở OBS là app tự nối." : "Đã lấy thông tin kết nối OBS — đang nối…", "ok");
      } else if (nut.dataset.lenh === "mo") {
        await api("/api/fx-obs/mo", {});
        thongBao("Đang mở OBS…", "ok");
        clearTimeout(henNapCaiObs);
        henNapCaiObs = setTimeout(napCaiObs, 4000);
      } else if (nut.dataset.lenh === "khoi-dong-lai") {
        thongBao("Đang tắt OBS rồi mở lại…");
        await api("/api/fx-obs/khoi-dong-lai", {});
        clearTimeout(henNapCaiObs);
        henNapCaiObs = setTimeout(napCaiObs, 5000);
      }
    } catch (err) {
      thongBao(thoat(err.message), "loi", 8);
    }
    napCaiObs();
  };
  function tienDoPlugin(t) {
    if (!caiObs) return;
    const p = caiObs.plugin.find((x) => x.id === t.id);
    if (!p) return;
    if (t.buoc === "xong" || t.buoc === "loi") {
      p.dangCai = null;
      if (t.buoc === "xong") {
        thongBao("✓ " + thoat(p.ten) + ": " + thoat(t.thongBao || "đã cài"), "ok", 8);
      } else thongBao(thoat(p.ten) + ": " + thoat(t.thongBao || "cài không được"), "loi", 10);
      napCaiObs();
      return;
    }
    p.dangCai = t;
    veCaiObs();
  }
  napCaiObs();
  $("lam-moi").onclick = lamMoiCanh;
  $("nguon").onchange = async () => {
    s.thietLap = await api("/api/thiet-lap", { nguon: $("nguon").value });
    // Chọn camera là lấy luôn hình idol trong OBS làm nền xem trước.
    if (s.thietLap.nguon) layHinhCamera();
    // Nguồn đổi → đổi lại toạ độ các điểm sang camera mới.
    for (const id of Object.keys(s.thietLap.diem || {})) await luuDiem(id);
  };
  $("chen").onclick = async () => {
    try {
      const d = await api("/api/chen-overlay", {});
      thongBao(`✓ ${d.capNhat ? "Đã cập nhật" : "Đã chèn"} “${thoat(d.ten)}” vào cảnh đang phát “${thoat(d.canh)}”.`, "ok");
    } catch (e) {
      thongBao(thoat(e.message), "loi");
    }
  };
  $("chen-lop-sau").onclick = async () => {
    try {
      const d = await api("/api/chen-lop-sau", {});
      thongBao(`✓ Đã đặt “${thoat(d.ten)}” ngay dưới “${thoat(d.duoi)}”.`, "ok");
    } catch (e) {
      thongBao(thoat(e.message), "loi");
    }
  };
  $("chen-mat-mau").onclick = async () => {
    try {
      const d = await api("/api/chen-mat-mau", {});
      s.thietLap.nguon = d.ten;
      await lamMoiCanh();
      for (const id of Object.keys(s.thietLap.diem || {})) await luuDiem(id);
      thongBao(`✓ Đã chèn “${thoat(d.ten)}” làm camera thử và chọn làm camera của bạn.`, "ok");
    } catch (e) {
      thongBao(thoat(e.message), "loi");
    }
  };
  // ---- Lấy hình camera idol từ OBS làm nền xem trước ----
  // Ghép lại đúng như OBS đặt nguồn: điểm neo, xoay quanh điểm neo (chiều kim đồng hồ), scale âm =
  // lật, crop, khung bounds; nhóm thì vẽ nguồn con trong hệ toạ độ của nhóm. Cùng quy ước với
  // server/hinh-hoc.js.
  const napAnh = (src) => new Promise((ok, hong) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => hong(new Error("ảnh hỏng"));
    i.src = src;
  });
  function neo(al, w, h) {
    const a = Number(al) || 0;
    return { x: a & 1 ? 0 : a & 2 ? w : w / 2, y: a & 4 ? 0 : a & 8 ? h : h / 2 };
  }
  // Đặt ctx sao cho toạ độ (pixel ảnh gốc của nguồn) vẽ ra đúng chỗ, rồi gọi ve().
  function datNguon(c, t, ve) {
    const cl = t.cropLeft || 0, ctp = t.cropTop || 0;
    const cw = Math.max(1, t.sourceWidth - cl - (t.cropRight || 0));
    const ch = Math.max(1, t.sourceHeight - ctp - (t.cropBottom || 0));
    c.save();
    c.translate(t.positionX, t.positionY);
    c.rotate(((t.rotation || 0) * Math.PI) / 180);
    const loai = t.boundsType || "OBS_BOUNDS_NONE";
    if (loai === "OBS_BOUNDS_NONE") {
      const sx = t.scaleX || 1, sy = t.scaleY || 1;
      const n = neo(t.alignment, cw * sx, ch * sy);
      c.translate(-n.x, -n.y);
      c.scale(sx, sy);
    } else {
      const bw = t.boundsWidth, bh = t.boundsHeight;
      let w, h, k;
      if (loai === "OBS_BOUNDS_STRETCH") [w, h] = [bw, bh];
      else {
        k = loai === "OBS_BOUNDS_SCALE_OUTER" ? Math.max(bw / cw, bh / ch) : loai === "OBS_BOUNDS_SCALE_TO_WIDTH" ? bw / cw
          : loai === "OBS_BOUNDS_SCALE_TO_HEIGHT" ? bh / ch : loai === "OBS_BOUNDS_MAX_ONLY" ? Math.min(1, bw / cw, bh / ch) : Math.min(bw / cw, bh / ch);
        [w, h] = [cw * k, ch * k];
      }
      const n = neo(t.alignment, bw, bh), tr = neo(t.boundsAlignment, bw - w, bh - h);
      c.translate(-n.x + tr.x, -n.y + tr.y);
      if ((t.scaleX || 1) < 0) c.translate(w, 0), c.scale(-1, 1);
      if ((t.scaleY || 1) < 0) c.translate(0, h), c.scale(1, -1);
      c.scale(w / cw, h / ch);
    }
    c.translate(-cl, -ctp);
    c.beginPath();
    c.rect(cl, ctp, cw, ch);
    c.clip();
    ve();
    c.restore();
  }
  // Ghép một lần lấy về vào canvas nền (dùng lại một canvas — trực tiếp ~12 khung/giây).
  let cvCamera = null;
  async function ghepCamera(d) {
    const anh = await Promise.all(d.lop.map((l) => napAnh(l.anh)));
    if (!cvCamera) cvCamera = document.createElement("canvas");
    // Trực tiếp: canvas nửa cỡ màn hình OBS là đủ nét cho khung xem trước, đỡ tốn.
    const tiLe = d.nhanh ? Math.min(1, 1080 / Math.max(d.W, d.H)) : 1;
    const w = Math.round(d.W * tiLe), h = Math.round(d.H * tiLe);
    if (cvCamera.width !== w || cvCamera.height !== h) [cvCamera.width, cvCamera.height] = [w, h];
    const c = cvCamera.getContext("2d");
    c.setTransform(tiLe, 0, 0, tiLe, 0, 0);
    c.clearRect(0, 0, d.W, d.H);
    const veLop = () => d.lop.forEach((l, i) => datNguon(c, l.t, () => c.drawImage(anh[i], 0, 0, l.t.sourceWidth, l.t.sourceHeight)));
    if (d.nhom) datNguon(c, d.nhom, veLop);
    else veLop();
    if (d.W !== s.man.W || d.H !== s.man.H) s.man = { W: d.W, H: d.H };
    if (s.khoaNen) return;
    s.nen = cvCamera;
    FX.doi("nen");
  }
  async function layHinhCamera({ imLang = false } = {}) {
    try {
      const d = await api("/api/fx-obs/chup-camera");
      await ghepCamera(d);
      if (!imLang) thongBao(`✓ Đã lấy hình camera “${thoat(d.nguon)}” từ OBS làm nền xem trước.`, "ok");
      return true;
    } catch (e) {
      if (!imLang) thongBao("Chưa lấy được hình camera từ OBS: " + thoat(e.message), "loi");
      return false;
    }
  }
  $("chup").onclick = () => layHinhCamera();

  // ---- Hình OBS trực tiếp: khung xem trước thấy idol chuyển động theo thời gian thực ----
  // Bản nhẹ (09-11):
  //   • Cấu trúc (transform cảnh / nhóm) hỏi ~1 lần/giây; mỗi khung chỉ lấy ẢNH JPEG nhị phân
  //     (/api/fx-obs/khung-camera) — khỏi base64 trong JSON.
  //   • Giải mã bằng createImageBitmap (ngoài luồng giao diện), ghép vào canvas ĐÚNG CỠ khung xem
  //     (không phải 1080×1920), xin ảnh vừa đủ nét cho cỡ đó.
  //   • Hai yêu cầu song song (so le nửa nhịp) để che độ trễ; khung về sau mà cũ hơn thì bỏ.
  //   • Server bảo nhịp (`cho`): ~25 hình/giây lúc soạn, thưa lại khi OBS đang live / ghi hình.
  const truc = { bat: true, soLuong: 0, soKhung: 0, mocDem: performance.now(), fps: 0 };
  try {
    truc.bat = localStorage.getItem("fx-obs-truc-tiep") !== "0";
  } catch {}
  $("truc-tiep").checked = truc.bat;
  $("truc-tiep").onchange = () => {
    truc.bat = $("truc-tiep").checked;
    try {
      localStorage.setItem("fx-obs-truc-tiep", truc.bat ? "1" : "0");
    } catch {}
    if (truc.bat) batTrucTiep();
    else $("nhan-truc-tiep").textContent = "";
  };
  const ngu = (ms) => new Promise((r) => setTimeout(r, ms));

  let cauTruc = null;
  let mocCauTruc = 0;
  let henCauTruc = null;
  function napCauTruc() {
    if (cauTruc && performance.now() - mocCauTruc < 1000) return Promise.resolve(cauTruc);
    // Hai luồng cùng hỏi thì dùng chung một lần hỏi.
    henCauTruc ??= api("/api/fx-obs/cau-truc-camera")
      .then((d) => {
        cauTruc = d;
        mocCauTruc = performance.now();
        return d;
      })
      .finally(() => (henCauTruc = null));
    return henCauTruc;
  }
  // Một điểm ảnh gốc của lớp này to bao nhiêu trên màn hình OBS (tích các lần phóng nhóm × nguồn).
  function tiLeTrenMan(t) {
    if ((t.boundsType || "OBS_BOUNDS_NONE") === "OBS_BOUNDS_NONE") return Math.max(Math.abs(t.scaleX || 1), Math.abs(t.scaleY || 1));
    return Math.max(t.boundsWidth / Math.max(1, t.sourceWidth), t.boundsHeight / Math.max(1, t.sourceHeight));
  }

  let soThuTu = 0;
  let daVe = 0;
  async function layMotKhung() {
    const ct = await napCauTruc();
    if (ct.dangChay) return { ct, giu: true };
    const khung = $("khung-xem");
    const dpr = Math.min(2, devicePixelRatio || 1);
    // Cỡ canvas nền = cỡ khung xem thật (pixel màn hình), không lớn hơn màn hình OBS.
    const tiLe = Math.min(1, (khung.clientHeight * dpr) / ct.H, (khung.clientWidth * dpr) / ct.W) || 0.3;
    const thu = ++soThuTu;
    const anh = await Promise.all(ct.lop.map(async (l) => {
      // Ảnh vừa đủ nét: cỡ lớp đó hiện trên khung xem (+15% cho đỡ mờ khi thu phóng).
      const k = tiLeTrenMan(l.t) * (ct.nhom ? tiLeTrenMan(ct.nhom) : 1) * tiLe * 1.15;
      const rong = Math.round(Math.max(64, Math.min(l.t.sourceWidth, l.t.sourceWidth * k)));
      const r = await fetch(`/api/fx-obs/khung-camera?ten=${encodeURIComponent(l.ten)}&rong=${rong}`, { cache: "no-store" });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).loi || "Lỗi " + r.status);
      if (r.headers.get("X-Dang-Chay") === "1") return null;
      return createImageBitmap(await r.blob());
    }));
    if (anh.some((x) => !x)) {
      anh.forEach((x) => x?.close());
      return { ct, giu: true };
    }
    // Khung này về muộn hơn một khung mới hơn → bỏ.
    if (thu < daVe) {
      anh.forEach((x) => x.close());
      return { ct };
    }
    daVe = thu;
    if (!cvCamera) cvCamera = document.createElement("canvas");
    const w = Math.round(ct.W * tiLe), h = Math.round(ct.H * tiLe);
    if (cvCamera.width !== w || cvCamera.height !== h) [cvCamera.width, cvCamera.height] = [w, h];
    const c = cvCamera.getContext("2d");
    c.setTransform(tiLe, 0, 0, tiLe, 0, 0);
    c.clearRect(0, 0, ct.W, ct.H);
    const veLop = () => ct.lop.forEach((l, i) => datNguon(c, l.t, () => c.drawImage(anh[i], 0, 0, l.t.sourceWidth, l.t.sourceHeight)));
    if (ct.nhom) datNguon(c, ct.nhom, veLop);
    else veLop();
    anh.forEach((x) => x.close());
    if (ct.W !== s.man.W || ct.H !== s.man.H) s.man = { W: ct.W, H: ct.H };
    truc.mocKhung = performance.now();
    if (s.khoaNen) return { ct }; // đang quay bìa bằng mặt mẫu — không thay nền
    s.nen = cvCamera;
    FX.doi("nen");
    truc.soKhung++;
    return { ct };
  }

  async function luongTrucTiep(lech) {
    truc.soLuong++;
    const nhan = $("nhan-truc-tiep");
    try {
      await ngu(lech);
      while (truc.bat) {
        if (document.hidden || !s.obs?.noi || !s.thietLap?.nguon) {
          nhan.textContent = "";
          await ngu(600);
          continue;
        }
        const t0 = performance.now();
        let cho = 80;
        try {
          const { ct, giu } = await layMotKhung();
          truc.ctCuoi = ct;
          cho = (ct.cho || 40) * 2; // hai luồng → mỗi luồng nhịp gấp đôi
          const bayGio = performance.now();
          if (bayGio - truc.mocDem > 1000) {
            truc.fps = (truc.soKhung * 1000) / (bayGio - truc.mocDem);
            truc.soKhung = 0;
            truc.mocDem = bayGio;
          }
          nhan.textContent = giu ? "● đang chạy trên OBS" : truc.fps ? `● ${Math.round(truc.fps)} hình/giây${ct.live ? " · đang live, thưa lại" : ""}` : "● trực tiếp";
          nhan.className = "nho " + (giu ? "mo" : "truc-tiep-bat");
        } catch (e) {
          if (nhan.title !== e.message) console.warn("[hình OBS trực tiếp]", e);
          nhan.title = e.message;
          nhan.textContent = "";
          cauTruc = null; // nguồn đổi / OBS mở lại → hỏi lại cấu trúc
          cho = 2000; // OBS bận / mất nối: thử lại chậm
        }
        await ngu(Math.max(0, cho - (performance.now() - t0)));
      }
    } finally {
      truc.soLuong--;
    }
  }
  function batTrucTiep() {
    if (truc.soLuong) return;
    luongTrucTiep(0);
    luongTrucTiep(40);
  }
  // Đổi nguồn camera → bỏ cấu trúc cũ ngay.
  FX.nghe((lyDo) => lyDo === "thiet-lap" && (cauTruc = null));
  batTrucTiep();
  // Cho quay bìa động (quay-bia.js): khung xem trước có đang là camera OBS trực tiếp, nhịp đủ dày không.
  FX.camTrucTiep = () => {
    const ct = truc.ctCuoi || null;
    return {
      bat: truc.bat,
      laCamera: !!cvCamera && s.nen === cvCamera,
      moi: !!truc.mocKhung && performance.now() - truc.mocKhung < 1500,
      live: !!(ct && (ct.live || ct.ghi || ct.dangLive || ct.dangGhi)),
      cho: ct?.cho ?? null,
      dangChay: !!ct?.dangChay,
    };
  };

  // Lưu một điểm khoanh (server đổi sang uv camera nếu đang nối OBS).
  async function luuDiem(id) {
    const p = FX.diem(id);
    try {
      s.thietLap = await api("/api/thiet-lap", { diem: { id, x: p.x, y: p.y, banKinhManHinh: p.r } });
    } catch (err) {
      thongBao(thoat(err.message), "loi");
    }
    FX.doi("thiet-lap");
  }
  const henDiem = {};
  FX.luuDiem = luuDiem;
  FX.luuDiemHen = (id) => {
    clearTimeout(henDiem[id]);
    henDiem[id] = setTimeout(() => luuDiem(id), 500);
  };

  // ---------------- chạy trên OBS ----------------
  $("nut-obs-chay").onclick = async () => {
    try {
      if (s.chuaLuu) await luu();
      // Gửi kèm mức chỉnh nhanh đang thấy (kể cả chưa lưu) — OBS chạy đúng như khung xem trước.
      const d = await api("/api/chay", { bo: s.bo.id, chinhNhanh: s.chinh || { to: 1, toc: 1, manh: 1 } });
      if (d.loiObs) thongBao("Hình đã chạy, nhưng phần camera chưa chạy được: " + thoat(d.loiObs), "loi");
      else if (!d.coObs) thongBao("Chưa nối OBS — chỉ phần hình chạy, camera chưa. Xem trước ngay ở khung giữa.", "loi");
      else thongBao("▶ Đang chạy trên OBS…", "ok", 2);
      s.t = 0;
      phat();
    } catch (e) {
      thongBao(thoat(e.message), "loi");
    }
  };
  $("nut-obs-dung").onclick = () => api("/api/dung", {}).then(() => thongBao("Đã dừng hiệu ứng — đã trả camera về như cũ.", "ok"));

  // ---------------- phím tắt ----------------
  window.addEventListener("keydown", (ev) => {
    // Màn video User / màn chọn tính năng phủ lên trên: phím tắt của màn NPC không được chạy ngầm bên dưới.
    if (FX.videoUser?.dangMo?.() || FX.chonTinhNang?.dangMo?.()) return;
    const dangGo = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
    const phim = ev.key.toLowerCase();
    if ((ev.metaKey || ev.ctrlKey) && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) {
      if (phim === "z" && !ev.shiftKey) return ev.preventDefault(), hoanTac();
      if ((phim === "z" && ev.shiftKey) || phim === "y") return ev.preventDefault(), lamLaiBuoc();
      if (phim === "d" && s.chon.track != null) return ev.preventDefault(), FX.nhanBanTrack(s.chon.track);
    }
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "s") {
      ev.preventDefault();
      return luu().then(() => thongBao("Đã lưu", "ok", 2));
    }
    if (dangGo) return;
    if (ev.code === "Space") {
      ev.preventDefault();
      s.dangPhat ? dungPhat() : phat();
    } else if (ev.key === "Home") {
      s.t = 0;
      FX.doi("t");
      FX.ve();
    } else if (ev.key.toLowerCase() === "k") themKeyframe();
    else if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
      s.t = Math.max(0, Math.min(FX.tong(), s.t + (ev.key === "ArrowLeft" ? -1 : 1) * (ev.shiftKey ? 0.1 : 1 / 30)));
      FX.doi("t");
      FX.ve();
    } else if ((ev.key === "Delete" || ev.key === "Backspace") && s.chon.track != null) {
      const tr = s.bo.tracks[s.chon.track];
      if (s.chon.kf != null && tr.keyframes?.length > 1) {
        tr.keyframes.splice(s.chon.kf, 1);
        s.chon.kf = null;
        FX.doi("bo");
      } else FX.xoaTrack(s.chon.track);
    } else if (ev.key === "Escape") {
      s.chon = { track: null, kf: null };
      FX.doi("chon");
    }
  });

  FX.nghe((lyDo) => {
    if (lyDo === "bo" || lyDo === "mo-bo") veThuVien();
  });

  // ---------------- khởi động ----------------
  Object.assign(FX, { phat, dungPhat, luu, moBo, napDsBo });
  (async () => {
    const d = await api("/api/trang-thai");
    $("obs-url").value = d.cauHinh.url;
    $("obs-mk").placeholder = d.cauHinh.coMatKhau ? "(đã lưu — để trống là giữ nguyên)" : "(chưa có)";
    s.thietLap = d.thietLap || { diem: {} };
    s.thietLap.diem = s.thietLap.diem || {};
    s.ai = d.ai;
    FX.doi("ai");
    hienObs(d.obs);
    await napDsBo();
    let id = null;
    try {
      id = localStorage.getItem("fx-bo");
    } catch {}
    if (!s.dsBo.some((b) => b.id === id)) id = s.dsBo[0]?.id;
    if (id) await moBo(id);
    const sk = io({ path: "/fx-socket.io" });
    FX.sk = sk;
    sk.on("obs-state", hienObs);
    sk.on("plugin-tien-do", tienDoPlugin);
    // Có lượt chạy (kể cả do phần mềm khác kích hoạt) → cập nhật nhật ký kích hoạt.
    sk.on("fx-chay", () => setTimeout(() => s.chon.track == null && FX.napKichHoat?.(), 300));
    // Hiệu ứng trên máy đổi (GumballZ Live đưa gói, tải về…) / bản thử hết hạn → trang Cửa hàng vẽ lại nếu đang mở.
    let henLamMoi = null;
    const lamMoiCuaHang = () => {
      clearTimeout(henLamMoi);
      henLamMoi = setTimeout(() => FX.trangChu?.dangMo?.() && FX.trangChu.lamMoi?.(), 400);
    };
    sk.on("bo-thay", lamMoiCuaHang);
    sk.on("ban-thu-het", lamMoiCuaHang);
    // Màn chọn tính năng (chon-tinh-nang.js — nạp CUỐI, định nghĩa FX.sauKhoiDong). Các thẻ <script> nạp
    // đồng bộ nhưng lúc trình phân tích còn chờ tệp sau, vòng sự kiện vẫn chạy → các await ở trên có thể
    // xong TRƯỚC khi chon-tinh-nang.js chạy. Đợi DOMContentLoaded (mọi script đồng bộ đã chạy) cho chắc.
    if (document.readyState === "loading") await new Promise((xong) => document.addEventListener("DOMContentLoaded", xong, { once: true }));
    FX.sauKhoiDong?.();
  })().catch((e) => thongBao("Khởi động lỗi: " + thoat(e.message), "loi"));
})();
