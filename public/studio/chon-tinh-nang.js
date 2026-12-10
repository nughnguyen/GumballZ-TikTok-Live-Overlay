// Màn chọn tính năng — mở app là vào đây (lần nào mở cũng vậy), chọn một trong hai tính năng chính:
//   1. "Thiết kế hiệu ứng nâng cao NPC": màn FX cũ (Cửa hàng, trình thiết kế, OBS) — logic giữ nguyên:
//      chưa xong thiết lập OBS thì qua màn thiết lập lần đầu, rồi vào Cửa hàng.
//   2. "Thiết kế hiệu ứng video User": video vinh danh Tri Ân bằng AI (video-user/*.js, FX.videoUser) —
//      KHÔNG qua thiết lập OBS.
// Tệp này nạp CUỐI trong index.html vì nó định nghĩa lại FX.sauKhoiDong (trước nằm ở trang-chu.js).
// Lớp phủ #chon-tinh-nang z-index 42: trên Cửa hàng (41), dưới màn video (43) và thiết lập lần đầu (45).
//
// API: FX.chonTinhNang = { mo, dong, dangMo, chuyen, boChuyen, veVi }
//   · boChuyen(dangChon) → HTML bộ chuyển [NPC | Video User] cho thanh trên (Cửa hàng, #vu-thanh).
//     Bấm nút có data-chuyen-tinh-nang="npc|video" ở bất kỳ đâu là chuyển (bắt chung ở document).
//   · Phần tử có data-ve-chon-tinh-nang (logo thanh trên) → về màn chọn.
//   · veVi() — trang-chu.js gọi mỗi lần ví / tài khoản đổi.
(() => {
  const { $, api, thoat, thongBao } = FX;
  const goc = $("chon-tinh-nang");
  const so = (n) => Number(n || 0).toLocaleString("vi-VN");
  const KHOA_NHO = "fx-tinh-nang";

  let daDung = false;
  let dangChuyen = false; // khoá bấm liên tiếp trong lúc đang đóng / mở màn

  const dangMo = () => !!goc && !goc.hidden;
  const tk = () => FX.taiKhoan?.lay?.() || null;
  const daDangNhap = () => !!FX.taiKhoan?.dangNhap?.();
  const taiMayAi = () => !!FX.taiKhoan?.taiMay?.();

  function docNho() {
    try {
      const x = localStorage.getItem(KHOA_NHO);
      return x === "npc" || x === "video" ? x : null;
    } catch {
      return null;
    }
  }
  function ghiNho(x) {
    try {
      localStorage.setItem(KHOA_NHO, x);
    } catch {}
  }

  // ---------------- bộ chuyển [NPC | Video User] ----------------
  function boChuyen(dangChon) {
    const nut = (ma, chu, title) =>
      `<button type="button" data-chuyen-tinh-nang="${ma}" class="${ma === dangChon ? "dang" : ""}" aria-pressed="${ma === dangChon}" title="${title}">${chu}</button>`;
    return `<div class="ctn-chuyen" role="group" aria-label="Chọn tính năng">${nut("npc", "NPC", "Thiết kế hiệu ứng nâng cao NPC — hiệu ứng tác động lên idol trong OBS")}${nut("video", "Video User", "Thiết kế hiệu ứng video User — video vinh danh Tri Ân bằng AI")}</div>`;
  }

  // ---------------- khung màn ----------------
  function dung() {
    daDung = true;
    goc.innerHTML = `<div class="ctn-trang">
      <header class="ctn-thanh">
        <div class="logo">GumballZ <b>FX</b> Studio</div>
        <span class="gian"></span>
        <span class="tn-cho" data-tn-cho></span><button id="ctn-vi" class="tc-vi" hidden>Đăng nhập</button>
      </header>
      <main class="ctn-than">
        <div class="ctn-chao">
          <h1>Hôm nay bạn muốn làm gì?</h1>
          <p class="mo">Chọn một tính năng. Đổi qua lại lúc nào cũng được bằng nút <b>NPC | Video User</b> trên thanh trên cùng.</p>
        </div>
        <div class="ctn-luoi">
          <button type="button" class="ctn-the ctn-npc" data-tinh-nang="npc">
            <span class="ctn-hinh" aria-hidden="true">
              <img class="ctn-anh" src="video-user/minh-hoa/chon-npc.webp" alt="" aria-hidden="true" loading="lazy" decoding="async" width="1200" height="520">
            </span>
            <span class="ctn-chu">
              <span class="ctn-lan-truoc">Dùng lần trước</span>
              <b>Thiết kế hiệu ứng nâng cao NPC</b>
              <span class="mo">Hiệu ứng tác động lên idol ngay trong OBS: dép bay, má sưng, nổ tung… Có Cửa hàng hiệu ứng, trình thiết kế kiểu CapCut và gắn quà TikTok.</span>
              <span class="ctn-di">Vào Cửa hàng hiệu ứng →</span>
            </span>
          </button>
          <button type="button" class="ctn-the ctn-video" data-tinh-nang="video">
            <span class="ctn-hinh" aria-hidden="true">
              <img class="ctn-anh" src="video-user/minh-hoa/chon-video-user.webp" alt="" aria-hidden="true" loading="lazy" decoding="async" width="960" height="640">
            </span>
            <span class="ctn-chu">
              <span class="ctn-lan-truoc">Dùng lần trước</span>
              <b>Thiết kế hiệu ứng video User <i class="ctn-moi">Mới</i></b>
              <span class="mo">Video vinh danh Tri Ân bằng AI cho người xem tặng quà — duyệt nhân vật, storyboard, sửa kiểu CapCut rồi xuất <b>.webm trong suốt</b> dùng trên OBS.</span>
              <span class="ctn-di">Vào Video của tôi →</span>
            </span>
          </button>
        </div>
      </main>
    </div>`;
    goc.querySelector(".ctn-luoi").onclick = (ev) => {
      const the = ev.target.closest("[data-tinh-nang]");
      if (the) chuyen(the.dataset.tinhNang);
    };
    $("ctn-vi").onclick = () => {
      if (!daDangNhap()) FX.moDangNhap?.(() => veVi());
      else FX.moNapKc?.();
    };
    veLanTruoc();
    veVi();
  }

  function veLanTruoc() {
    const x = docNho();
    for (const the of goc.querySelectorAll(".ctn-the")) the.classList.toggle("lan-truoc", the.dataset.tinhNang === x);
  }

  // Ô ví / đăng nhập góc phải — cùng kiểu với Cửa hàng. Chế độ AI tại máy thì ẩn (không có ví).
  function veVi() {
    FX.veNutTraiNghiem?.(); // nút 🎁 giá trải nghiệm cạnh ví (tai-khoan.js)
    const o = goc && $("ctn-vi");
    if (!o) return;
    const t = tk();
    if (!t || taiMayAi()) return void (o.hidden = true);
    o.hidden = false;
    if (!daDangNhap()) {
      o.className = "tc-vi";
      o.textContent = "Đăng nhập";
      o.title = "Đăng nhập tài khoản GumballZ (cùng tài khoản GumballZ Live)";
    } else {
      o.className = "tc-vi co";
      o.innerHTML = t.vi ? `💎 <b>${so(t.vi.soDu)}</b> KC` : "💎 Ví KC";
      o.title = `${t.taiKhoan?.displayName || t.taiKhoan?.username || "Tài khoản GumballZ"} — bấm để nạp KC`; // thuộc tính title: chữ thô, không cần thoát
    }
  }

  // ---------------- vào từng tính năng ----------------
  // Đóng màn video (nếu đang mở). Trả false nếu không đóng được (đang xuất / người dùng chọn ở lại).
  async function dongVideo() {
    const vu = FX.videoUser;
    if (!vu?.dangMo?.()) return true;
    if (vu.dangXuat?.()) {
      thongBao("Đang xuất video — đợi xong đã.", "loi", 5);
      return false;
    }
    const ok = await vu.dong?.();
    return ok !== false && !vu.dangMo?.();
  }

  // NPC: logic cũ của FX.sauKhoiDong — chưa thiết lập (và chưa bỏ qua) thì chặn bằng màn thiết lập, rồi vào Cửa hàng.
  async function vaoNpc() {
    let d = null;
    try {
      d = await api("/api/thiet-lap");
    } catch {}
    dong();
    if (d && !d.xong && !d.boQua) FX.thietLapLanDau.mo(d, (x) => FX.trangChu.mo(x));
    else FX.trangChu.mo(d);
  }

  function vaoVideo() {
    const vu = FX.videoUser;
    if (!vu?.mo) {
      thongBao("Tính năng video User đang được làm — có ở bản app sau.", "", 5);
      return false;
    }
    FX.trangChu?.dangMo?.() && FX.trangChu.dong();
    if (FX.s?.dangPhat) FX.dungPhat?.(); // không để xem trước NPC tốn GPU bên dưới
    dong();
    vu.mo();
    return true;
  }

  // Chuyển sang một tính năng (thẻ ở màn chọn hoặc bộ chuyển trên thanh trên).
  async function chuyen(ma) {
    if (dangChuyen || (ma !== "npc" && ma !== "video")) return;
    dangChuyen = true;
    try {
      if (ma === "video") {
        if (FX.videoUser?.dangMo?.()) return dong();
        if (vaoVideo()) ghiNho("video");
      } else {
        if (FX.trangChu?.dangMo?.()) return dong();
        if (!(await dongVideo())) return;
        ghiNho("npc");
        await vaoNpc();
      }
    } catch (e) {
      thongBao(thoat(e?.message || "Lỗi không rõ"), "loi");
    } finally {
      dangChuyen = false;
      if (dangMo()) veLanTruoc();
    }
  }

  // ---------------- mở / đóng ----------------
  async function mo() {
    if (FX.videoUser?.dangXuat?.()) return void thongBao("Đang xuất video — đợi xong đã.", "loi", 5);
    if (!(await dongVideo())) return;
    FX.trangChu?.dangMo?.() && FX.trangChu.dong();
    if (!daDung || !goc.firstElementChild) dung();
    else {
      veLanTruoc();
      veVi();
    }
    goc.hidden = false;
    goc.querySelector(`.ctn-the[data-tinh-nang="${docNho() || "npc"}"]`)?.focus({ preventScroll: true });
  }
  function dong() {
    if (!goc) return;
    goc.hidden = true;
  }

  // Bắt chung: bộ chuyển ở mọi thanh trên + logo về màn chọn.
  document.addEventListener("click", (ev) => {
    const nut = ev.target.closest?.("[data-chuyen-tinh-nang]");
    if (nut && !nut.disabled) {
      ev.preventDefault();
      if (nut.classList.contains("dang")) return;
      return void chuyen(nut.dataset.chuyenTinhNang);
    }
    const logo = ev.target.closest?.("[data-ve-chon-tinh-nang]");
    if (logo) {
      ev.preventDefault();
      mo();
    }
  });
  // Đang ở màn chọn: phím 1 / 2 chọn nhanh.
  window.addEventListener("keydown", (ev) => {
    if (!dangMo() || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
    if ($("tk-hop") && !$("tk-hop").hidden) return;
    if (FX.hop?.dangMo?.()) return;
    if (ev.key === "1") chuyen("npc");
    else if (ev.key === "2") chuyen("video");
  });

  FX.chonTinhNang = { mo, dong, dangMo, chuyen, boChuyen, veVi };
  FX.nghe((lyDo) => {
    if (lyDo === "tai-khoan" || lyDo === "ai") veVi();
  });

  // studio.js gọi (sau DOMContentLoaded) khi đã nạp xong hiệu ứng + nối socket: vào màn chọn.
  FX.sauKhoiDong = () => mo();
})();
