// Lớp phủ Trò chơi (GumballZ Live, 18-11-2026) — /gumballz/trochoi.live?id=<mã trò>. Nghe socket:
//   "tro-choi"      trạng thái một trò (lọc theo ?id=)
//   "tro-choi-doi"  một lần cộng / trừ — thẻ "+30s" bay lên
//   "tro-choi-het"  hết màn — dấu HẾT GIỜ! rồi ẩn
//   (máy chủ không phát "phien" thì thôi — đoạn nghe "phien" vô hại)
// Giờ còn lại tính bằng performance.now() của trang từ lúc nhận gói, không so giờ hai máy.
//
// MỞ RỘNG: kiểu trò chơi nào cần vẽ thêm (điểm hai đội, người giữ ngôi…) thì đặt `veLopPhu` trong kiểu
// phía máy chủ và đăng ký bộ vẽ cùng tên ở đây: window.GumballZTroChoi.dangKy(ten, (el, them, st) => {…}).
// Bộ vẽ nhận khung #dg-them và `hienThi.them` của trò.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const tham = new URLSearchParams(location.search);
  const ID = tham.get("id") || "";
  const XEM_TRUOC = tham.get("xemTruoc") === "1";
  const san = $("dg-san");
  const khoi = $("dg-khoi");
  const oSo = $("dg-so");
  const thanh = $("dg-thanh");
  const bay = $("dg-bay");

  const boVe = new Map();
  window.GumballZTroChoi = { dangKy: (ten, fn) => boVe.set(ten, fn) };

  let st = null;
  let moc = 0;
  let dangHien = false;
  let dangHet = false;
  let henAn = null;
  let chuCu = "";
  let soThe = 0;

  const esc = (x) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function dinhDang(ms) {
    const tong = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(tong / 3600);
    const m = Math.floor((tong % 3600) / 60);
    const s = tong % 60;
    const hai = (n) => String(n).padStart(2, "0");
    return h ? `${h}:${hai(m)}:${hai(s)}` : `${hai(m)}:${hai(s)}`;
  }
  const giayGon = (g) => {
    const a = Math.abs(g);
    const chu = a >= 60 && a % 60 === 0 ? `${a / 60} phút` : a >= 60 ? `${Math.floor(a / 60)}:${String(a % 60).padStart(2, "0")}` : `${a}s`;
    return (g > 0 ? "+" : "−") + chu;
  };

  function conLai() {
    if (!st) return 0;
    if (!st.chay) return XEM_TRUOC ? 90_000 : 0;
    if (st.tamDung) return st.conLaiMs;
    return Math.max(0, st.conLaiMs - (performance.now() - moc));
  }

  // Kéo thả trên trang cài (23-11-2026): giaoDien.x / y (0..1, tâm khối đồng hồ) đè lên viTri. Lúc đang kéo,
  // trang cài gửi postMessage { loai: "tam-gd" } để xem ngay, chưa lưu.
  let gdTam = null;
  const CHU_DE_THUONG = { dung: "⏸ Tạm dừng xíu nha", het: "Hết giờ rồi nè ✨" };
  const CHU_THUONG = { dung: "⏸ TẠM DỪNG", het: "HẾT GIỜ!" };
  function apCauHinh() {
    const c = st.cfg || {};
    const gd = { ...(c.giaoDien || {}), ...(gdTam || {}) };
    const tuDo = gd.x != null && gd.y != null;
    san.className = `dg-san ${tuDo ? "tu-do" : gd.viTri || "tren"} ${gd.mau || "lua"}`;
    khoi.style.left = tuDo ? `${gd.x * 100}%` : "";
    khoi.style.top = tuDo ? `${gd.y * 100}%` : "";
    san.style.setProperty("--co", String((Number(gd.co) || 100) / 100));
    const chu = gd.mau === "hong" ? CHU_DE_THUONG : CHU_THUONG;
    $("dg-dung").textContent = chu.dung;
    $("dg-het").textContent = chu.het;
    baoKhung();
    $("dg-tieu-de").textContent = c.tieuDe ? `${st.kieu?.bieuTuong === "⏱️" ? "🔒" : st.kieu?.bieuTuong || "🔒"} ${c.tieuDe}` : "";
    $("dg-luat").innerHTML = (st.hienThi?.luat || [])
      .map((l) => `<span class="${l.loai === "cong" ? "cong" : l.loai === "tru" ? "tru" : ""}">${l.anh ? `<img src="${esc(l.anh)}" alt="" referrerpolicy="no-referrer">` : "🎁"}<b>${esc(l.chu)}</b></span>`)
      .join("");
    const ve = st.kieu?.veLopPhu && boVe.get(st.kieu.veLopPhu);
    const them = $("dg-them");
    if (ve) {
      try {
        ve(them, st.hienThi?.them, st);
      } catch {}
    } else them.replaceChildren();
  }

  function hien() {
    clearTimeout(henAn);
    if (dangHien) return;
    dangHien = true;
    khoi.hidden = false;
    khoi.classList.remove("ra", "vao");
    void khoi.offsetWidth;
    khoi.classList.add("vao");
  }
  function an() {
    if (!dangHien) return;
    dangHien = false;
    khoi.classList.remove("vao");
    khoi.classList.add("ra");
    henAn = setTimeout(() => {
      if (!dangHien) khoi.hidden = true;
    }, 520);
  }

  function veSo() {
    const ms = conLai();
    const chu = dinhDang(ms);
    if (chu !== chuCu) {
      oSo.textContent = chu;
      chuCu = chu;
    }
    const dinh = Math.max(st?.dinhMs || 0, ms, 1);
    thanh.style.transform = `scaleX(${st?.chay ? Math.min(1, ms / dinh) : XEM_TRUOC ? 0.6 : 0})`;
    khoi.classList.toggle("gan-het", Boolean(st?.chay && !st.tamDung && ms <= 10_000));
  }

  function nhanTrangThai(moi) {
    if (!moi || moi.id !== ID) return;
    st = moi;
    moc = performance.now();
    apCauHinh();
    $("dg-dung").hidden = !(st.chay && st.tamDung);
    if (st.chay) {
      dangHet = false;
      $("dg-het").hidden = true;
      hien();
    } else if (XEM_TRUOC) hien();
    else if (!dangHet) an();
    veSo();
  }

  function theBay(d) {
    if (!d || d.id !== ID || !d.giay) return;
    const hienTen = st?.cfg?.giaoDien?.hienTen !== false;
    const tag = document.createElement("div");
    tag.className = d.giay > 0 ? "cong" : "tru";
    const anh = hienTen && d.avatar
      ? `<img src="${esc(d.avatar)}" alt="" referrerpolicy="no-referrer">`
      : d.anh ? `<img class="qua" src="${esc(d.anh)}" alt="" referrerpolicy="no-referrer">` : "";
    const ai = hienTen && d.nguoi ? `<small>${esc(d.nguoi)}${d.soMon > 1 ? ` ×${d.soMon}` : ""}</small>` : d.soMon > 1 ? `<small>×${d.soMon}</small>` : "";
    tag.innerHTML = `${anh}<span class="dg-giay">${giayGon(Math.round(d.giay))}</span>${ai}`;
    // Nhiều thẻ cùng lúc: giữa → trái → phải (thẻ rộng ~30–35 đơn vị, lệch 30 là gần như không chồng).
    const lech = [0, -1, 1][soThe++ % 3];
    tag.style.left = `calc(var(--u) * ${lech * 30})`;
    bay.append(tag);
    setTimeout(() => tag.remove(), 2700);
    while (bay.childElementCount > 6) bay.firstElementChild.remove();
    oSo.classList.remove("nhay");
    void oSo.offsetWidth;
    oSo.classList.add("nhay");
  }

  function hetMan(d) {
    if (!d || d.id !== ID) return;
    if (XEM_TRUOC && !dangHien) return;
    dangHet = true;
    hien();
    oSo.textContent = chuCu = "00:00";
    thanh.style.transform = "scaleX(0)";
    khoi.classList.remove("gan-het");
    $("dg-het").hidden = false;
    setTimeout(() => {
      if (!dangHet) return;
      dangHet = false;
      $("dg-het").hidden = true;
      if (!st?.chay && !XEM_TRUOC) an();
    }, 3500);
  }

  // Xem trước trong trang cài: báo khung của khối đồng hồ (tỉ lệ 0..1) để trang cài vẽ tay nắm kéo / đổi cỡ.
  function baoKhung() {
    if (!XEM_TRUOC || window.parent === window) return;
    setTimeout(() => {
      const r = khoi.querySelector(".dg-the")?.getBoundingClientRect();
      if (!r || !r.width) return;
      window.parent.postMessage({ gumballz: "tro-choi-khung", x: r.left / innerWidth, y: r.top / innerHeight, w: r.width / innerWidth, h: r.height / innerHeight }, "*");
    }, 650); // chờ hoạt ảnh vào (0,6 s) xong mới đo
  }
  if (XEM_TRUOC) {
    addEventListener("message", (e) => {
      if (e.source !== window.parent || e.data?.gumballz !== "tro-choi-tam") return;
      gdTam = e.data.gd || null;
      if (st) apCauHinh();
    });
    addEventListener("resize", baoKhung);
    setInterval(baoKhung, 1500);
  }

  setInterval(() => {
    if (st && dangHien && !dangHet) veSo();
  }, 250);

  const socket = io();
  let phien = null;
  socket.on("phien", (p) => {
    if (phien && p !== phien) location.reload();
    phien = p;
  });
  socket.on("tro-choi", nhanTrangThai);
  socket.on("tro-choi-doi", theBay);
  socket.on("tro-choi-het", hetMan);
  socket.on("tro-choi-xoa", (d) => {
    if (d?.id === ID) {
      st = null;
      an();
    }
  });
})();
