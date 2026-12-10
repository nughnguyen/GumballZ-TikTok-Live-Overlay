// Thiết kế hiệu ứng video User — WIZARD TRI ÂN (màn "tao-moi", mục 5.3 bản thiết kế).
//
// Bố cục: trên là thanh hành trình (bước 1–2), trái là 4 mục mở lần lượt (mục đã xong thu gọn còn một dòng
// kết quả + "Sửa"), phải là cột tóm tắt dính (giá, ví, nút "Bắt đầu"). Không có mục "Bố cục" (app chỉ Full màn).
//   1. Mẫu & phong cách       — thẻ Tri Ân (xemTruoc / minhHoa / ô thay vẽ bằng CSS) + phong cách từ taoHinh
//   2. Độ dài & chất lượng    — 15/20/25/30 giây ("gợi ý" theo giayGoiY), "Chất lượng hình ảnh cao" / "Chất lượng
//                               trung bình" (gửi máy chủ vẫn là 720p / 480p — không hiện số cho khách) kèm giá KC mỗi giây
//                               + ô tích "Dùng âm thanh hiệu ứng từ video AI" (vu-am-thanh-ai.js, gửi amThanhAi khi tích)
//   3. Người được vinh danh   — ô tròn ảnh (bấm chọn tệp, chuột phải ra menu), TikTok ID (tự lấy ảnh + tên: thẻ tên
//                               hiện ngay dưới ô ID, giữ nguyên emoji / ký tự lạ), tên đếm theo ký tự thật (FX.vu.demKyTu)
//   4. Nhân vật & câu chuyện  — tối đa 6 ảnh có tên (datalist), câu chuyện 20–2000 ký tự
//
// Gọi: GET /api/video (FX.vu.khoiTao), POST /api/video/anh (FX.vu.taiTep, thân thô), POST /api/video/tiktok,
//      POST /api/video/du-an (MỘT lần, không tự thử lại — máy chủ không có khoá chống lặp). Ngay trước đó tải ngầm
//      ẢNH MẪU CHỮ của tên (FX.vuHinhTen.taiMauChu → POST /api/video/anh) và gửi kèm mauTenKey — hỏng thì bỏ qua.
// Nháp: localStorage "fx-vu-nhap" giữ key ảnh, tên, chữ (không giữ tệp ảnh), gắn với tài khoản lúc mở màn.
// Chữ từ máy chủ / người dùng luôn qua thoat() (hoặc textContent) trước khi vào DOM.
(() => {
  if (!window.FX?.videoUser || !FX.vu) return; // khung chung (vu-chung.js) chưa nạp → khung tự báo "đang làm"
  const { thoat, thongBao } = FX;
  const { so, kc, nhanChatLuong, demKyTu, catKyTu } = FX.vu;

  const KHOA_NHAP = "fx-vu-nhap";
  // 26-11-2026 (chủ): tới 60 s, chọn bằng THANH KÉO theo từng giây + nút nhanh. Máy chủ cũ (giayTongMax 30) thì nút
  // vượt trần tự ẩn, thanh kéo theo trần máy chủ.
  const THOI_LUONG = [15, 20, 30, 45, 60];
  const MAC_DINH_GIOI_HAN = {
    giayTongMin: 15, giayTongMax: 30, giayKet: 8, giayLoop: 5, soAnh: 6, soNhanVat: 3,
    tenMax: 40, cauChuyenMin: 20, cauChuyenMax: 2000, anhByte: 12 * 1024 * 1024,
  };
  // Loại ảnh nhận được + chuẩn hoá trước khi tải: vu-chung.js (dùng chung với trình sửa).
  const KIEU_ANH = FX.vu.KIEU_ANH;
  const CHU_LOAI_ANH = FX.vu.CHU_LOAI_ANH;
  const laAnh = (f) => FX.vu.laAnhTep(f);
  const chuanAnh = (f) => FX.vu.chuanAnh(f);
  const thuong = (t) => String(t ?? "").trim().toLocaleLowerCase("vi");
  const laUrlTep = (u) => typeof u === "string" && u.startsWith("/api/video/tep/studio/") && !u.includes("..");
  const laKeyTaiLen = (k) => typeof k === "string" && /^studio\/[A-Za-z0-9_-]+\/tai-len\/[A-Za-z0-9_\-.]+$/.test(k) && !k.includes("..");
  const laVideo = (u) => typeof u === "string" && !/\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(u);
  const coTep = (dt) => [...(dt?.types || [])].includes("Files");
  function dungVideo(goc) {
    for (const v of goc?.querySelectorAll?.("video") || []) {
      try {
        v.pause();
        v.removeAttribute("src");
        v.load();
      } catch {}
    }
  }

  // ======================================================================
  // Trạng thái màn (một bản cho lần mở đang chạy)
  // ======================================================================
  let el = null; // khung màn (div.vu-man)
  let phien = 0; // tăng mỗi lần mở / đóng — kết quả mạng về muộn của lần mở cũ bị bỏ
  let d = null; // dữ liệu route A
  // Vừa kích hoạt giá trải nghiệm (tai-khoan.js) → lấy lại bảng giá rồi vẽ lại cột tóm tắt.
  window.addEventListener("fx-trai-nghiem", async () => {
    if (!d || !st) return;
    try {
      d = await FX.vu.khoiTao({ moi: true });
      veTomTat();
    } catch {}
  });
  let st = null; // trạng thái wizard (null khi chưa sẵn sàng — lúc đó không ghi nháp)
  let tkLucMo = ""; // tài khoản lúc mở màn — nháp gắn với tài khoản này
  let henNhap = null;
  let henVi = null;
  let henTikTok = null;
  let luotTikTok = 0;
  let menu = null; // menu chuột phải của ô ảnh đại diện
  let soDuCu = null;
  let soTam = 0;

  function trangThaiMoi() {
    return {
      mo: 1, // mục đang mở (1–4), 0 = tất cả đã thu gọn
      daXong: new Set(),
      mauId: "",
      taoHinh: "",
      giayTong: 20,
      chatLuong: "720p",
      nhip: [], // 26-11: nhịp / không khí bấm chọn (mã gioiHan.nhip từ máy chủ) — ghép vào prompt AI
      amThanhAi: false, // đợt 3: "Dùng âm thanh hiệu ứng từ video AI" — mặc định tắt (Q5)
      nhac: null, // 21-11: nhạc nền chọn ở bước 2 { key, ten, url, tu, den } (vu-chon-nhac.js); null = nhạc của mẫu
      tiktok: "",
      ten: "",
      avatar: null, // { key, url }
      anh: [], // [{ key, url, ten }]
      cauChuyen: "",
      tkBao: null, // { ok, chu } — dòng báo dưới ô TikTok / ảnh đại diện
      dangTikTok: false,
      tkHoSo: null, // { id, ten, anh } — hồ sơ TikTok lấy được lần cuối (thẻ tên dưới ô ID)
      tenTuTikTok: "", // tên lần tự điền trước — ô tên còn đúng tên này thì lần lấy sau được ghi đè
      avatarTai: null, // null | phần trăm (0–100) khi đang tải ảnh đại diện
      dangTaiAnh: [], // [{ id, ten, phanTram }]
      loiAnh: null,
      loi: null, // lỗi khi bấm "Bắt đầu"
      dangGui: false,
    };
  }

  const gh = () => ({ ...MAC_DINH_GIOI_HAN, ...(d?.gioiHan || {}) });
  // "⚡ Nhịp nhanh, 🎬 Điện ảnh…" — tên các nhịp đang chọn (rỗng nếu không chọn).
  const tenNhip = () => (gh().nhip || []).filter((x) => st?.nhip?.includes(x.ma)).map((x) => `${x.icon} ${x.ten}`).join(", ");
  const gia = () => ({ kichBan: 0, sua: 0, giay720: 0, giay480: 0, loop720: 0, loop480: 0, ...(d?.gia || {}) });
  // Giá thường — khác `gia()` khi tài khoản đang giá trải nghiệm 10 ngày (web cũ không gửi → bằng gia()).
  const giaGoc = () => ({ ...gia(), ...(d?.giaGoc || {}) });
  // "<s>110</s> 28 KC -74%" khi đang giảm, không thì như kc() cũ.
  const kcGiam = (x, goc) => (FX.htmlKc && goc != null && goc > x ? FX.htmlKc(x, goc) : kc(x));
  const mauChon = () => (d?.mau || []).find((m) => m.id === st?.mauId) || null;
  const thChon = () => (d?.taoHinh || []).find((t) => t.ma === st?.taoHinh) || null;
  const tenDangNhap = () => {
    const t = FX.taiKhoan?.lay?.();
    return t?.dangNhap ? String(t.taiKhoan?.username || "") : "";
  };
  function soDu() {
    const v = FX.taiKhoan?.lay?.()?.vi;
    if (v && typeof v.soDu === "number") return v.soDu;
    return Number(d?.vi?.soDu || 0);
  }

  // Giá — cùng công thức tinhGiaDung (gia-tien.ts): giây chính × giá giây + giây lặp × giá lặp (rẻ hơn).
  function tinhGia(g = gia()) {
    const h = gh();
    const giayChinh = Math.max(0, st.giayTong - h.giayKet);
    const thap = st.chatLuong === "480p";
    const video = giayChinh * (thap ? g.giay480 : g.giay720) + h.giayLoop * (thap ? g.loop480 : g.loop720);
    return { kichBan: g.kichBan, video, tong: g.kichBan + video, giayAi: giayChinh + h.giayLoop, giayChinh };
  }

  const tenNhanVat = () => [...new Set(st.anh.map((a) => thuong(a.ten)).filter(Boolean))];
  // Tên nhân vật để hiện (gộp hoa / thường như máy chủ, giữ cách viết gặp trước).
  function tenHienThi() {
    const gap = new Map();
    for (const a of st.anh) if (a.ten.trim() && !gap.has(thuong(a.ten))) gap.set(thuong(a.ten), a.ten.trim());
    return [...gap.values()];
  }

  // Lý do mục i chưa xong (null = xong được).
  function lyDo(i) {
    const h = gh();
    if (i === 1) {
      if (!mauChon()) return "Máy chủ chưa có mẫu Tri Ân.";
      if (!thChon()) return "Chọn phong cách nhân vật.";
      return null;
    }
    if (i === 2) return st.giayTong >= h.giayTongMin && st.giayTong <= h.giayTongMax ? null : "Chọn độ dài video.";
    if (i === 3) {
      if (st.avatarTai != null || st.dangTikTok) return "Đợi ảnh đại diện tải xong.";
      if (!st.ten.trim()) return "Nhập tên người được vinh danh.";
      if (demKyTu(st.ten.trim()) > h.tenMax) return `Tên tối đa ${h.tenMax} ký tự.`;
      return null;
    }
    if (i === 4) {
      if (st.dangTaiAnh.length) return "Đợi ảnh tải xong.";
      if (st.anh.some((a) => !a.ten.trim())) return "Điền tên cho từng ảnh nhân vật.";
      if (tenNhanVat().length > h.soNhanVat) return `Tối đa ${h.soNhanVat} nhân vật — ảnh cùng một người thì đặt cùng tên.`;
      const n = st.cauChuyen.trim().length;
      if (n < h.cauChuyenMin) return `Câu chuyện cần ít nhất ${h.cauChuyenMin} ký tự (đang có ${n}).`;
      if (n > h.cauChuyenMax) return `Câu chuyện tối đa ${so(h.cauChuyenMax)} ký tự.`;
      return null;
    }
    return null;
  }
  const lyDoChuaDu = () => [1, 2, 3, 4].map(lyDo).find(Boolean) || null;
  const moDuoc = (i) => [1, 2, 3, 4].filter((k) => k < i).every((k) => st.daXong.has(k) || !lyDo(k));

  // ======================================================================
  // Nháp (localStorage, bọc try/catch — mọi lỗi lưu trữ bỏ qua)
  // ======================================================================
  function luuNhap() {
    clearTimeout(henNhap);
    henNhap = null;
    if (!st) return;
    try {
      const nhap = {
        tk: tkLucMo,
        luc: Date.now(),
        mauId: st.mauId, taoHinh: st.taoHinh, giayTong: st.giayTong, chatLuong: st.chatLuong, amThanhAi: st.amThanhAi, nhac: st.nhac, nhip: st.nhip,
        tiktok: st.tiktok, ten: st.ten, cauChuyen: st.cauChuyen, tkHoSo: st.tkHoSo, tenTuTikTok: st.tenTuTikTok,
        avatar: st.avatar ? { key: st.avatar.key, url: st.avatar.url } : null,
        anh: st.anh.map((a) => ({ key: a.key, url: a.url, ten: a.ten })),
        daXong: [...st.daXong], mo: st.mo,
      };
      localStorage.setItem(KHOA_NHAP, JSON.stringify(nhap));
    } catch {}
  }
  function henLuuNhap() {
    clearTimeout(henNhap);
    henNhap = setTimeout(luuNhap, 400);
  }
  function xoaNhap() {
    clearTimeout(henNhap);
    henNhap = null;
    try {
      localStorage.removeItem(KHOA_NHAP);
    } catch {}
  }
  function docNhap() {
    try {
      const j = JSON.parse(localStorage.getItem(KHOA_NHAP) || "null");
      return j && typeof j === "object" ? j : null;
    } catch {
      return null;
    }
  }
  // Áp nháp lên trạng thái mới, kiểm từng trường. Nháp của tài khoản khác: bỏ ảnh (key thuộc tài khoản đó).
  function apNhap(n) {
    if (!n) return;
    const h = gh();
    const cungTk = !!n.tk && n.tk === tkLucMo;
    if (typeof n.mauId === "string" && (d.mau || []).some((m) => m.id === n.mauId)) st.mauId = n.mauId;
    if (typeof n.taoHinh === "string" && (d.taoHinh || []).some((t) => t.ma === n.taoHinh)) st.taoHinh = n.taoHinh;
    if (Number.isInteger(n.giayTong) && n.giayTong >= h.giayTongMin && n.giayTong <= h.giayTongMax) st.giayTong = n.giayTong;
    if (Array.isArray(n.nhip)) st.nhip = n.nhip.filter((m) => (h.nhip || []).some((x) => x.ma === m)).slice(0, h.nhipToiDa || 3);
    if (n.chatLuong === "480p" || n.chatLuong === "720p") st.chatLuong = n.chatLuong;
    if (typeof n.amThanhAi === "boolean") st.amThanhAi = n.amThanhAi;
    // Bỏ bài đang tải dở (khoá rỗng) — chỉ nhớ bài đã lên máy chủ.
    if (n.nhac && typeof n.nhac.key === "string" && n.nhac.key && typeof n.nhac.url === "string" && n.nhac.url) st.nhac = n.nhac;
    if (typeof n.tiktok === "string") st.tiktok = n.tiktok.slice(0, 60);
    if (typeof n.ten === "string") st.ten = catKyTu(n.ten, h.tenMax);
    if (typeof n.tenTuTikTok === "string") st.tenTuTikTok = catKyTu(n.tenTuTikTok, h.tenMax);
    const hs = n.tkHoSo;
    if (hs && typeof hs.id === "string" && typeof hs.ten === "string")
      st.tkHoSo = { id: hs.id.slice(0, 30), ten: catKyTu(hs.ten, h.tenMax), anh: cungTk && laUrlTep(hs.anh) ? hs.anh : null };
    if (typeof n.cauChuyen === "string") st.cauChuyen = n.cauChuyen.slice(0, h.cauChuyenMax);
    if (cungTk) {
      if (n.avatar && laKeyTaiLen(n.avatar.key) && laUrlTep(n.avatar.url)) st.avatar = { key: n.avatar.key, url: n.avatar.url };
      if (Array.isArray(n.anh))
        st.anh = n.anh
          .filter((a) => a && laKeyTaiLen(a.key) && laUrlTep(a.url))
          .slice(0, h.soAnh)
          .map((a) => ({ key: a.key, url: a.url, ten: catKyTu(String(a.ten ?? ""), h.tenMax) }));
    }
    if (Array.isArray(n.daXong)) for (const i of n.daXong) if ([1, 2, 3, 4].includes(i) && !lyDo(i)) st.daXong.add(i);
    const ke = [1, 2, 3, 4].find((k) => !st.daXong.has(k));
    const moCu = [0, 1, 2, 3, 4].includes(n.mo) ? n.mo : -1;
    st.mo = moCu === 0 ? (ke ?? 0) : moCu > 0 && moDuoc(moCu) ? moCu : (ke ?? 0);
  }

  // ======================================================================
  // Mở / đóng màn
  // ======================================================================
  async function mo(khung) {
    el = khung;
    const ph = ++phien;
    st = null;
    tkLucMo = tenDangNhap();
    el.innerHTML = '<div class="vu-dang-tai"><span class="vu-quay to"></span>Đang mở trình tạo video…</div>';
    let duLieu;
    try {
      duLieu = await FX.vu.khoiTao();
    } catch (e) {
      if (ph !== phien) return;
      FX.vu.veLoi(el, e, { thuLai: () => FX.videoUser.di("tao-moi", {}, { thay: true }) });
      return;
    }
    if (ph !== phien) return;
    d = duLieu;
    tkLucMo = tenDangNhap() || tkLucMo;
    if (!d?.mau?.length) {
      el.innerHTML = `<div class="vu-trong"><div class="vu-trong-hinh" aria-hidden="true">🎞️</div><h3>Máy chủ chưa có mẫu Tri Ân</h3>
        <p class="mo">Mẫu video Tri Ân chưa được bật trên máy chủ. Thử lại sau ít phút.</p>
        <div class="vu-trong-nut"><button type="button" class="phu" data-tm="thu-lai">↻ Thử lại</button><button type="button" class="phu" data-tm="ds">🎬 Video của tôi</button></div></div>`;
      el.querySelector('[data-tm="thu-lai"]').onclick = () => {
        FX.vu.xoaKhoiTao();
        FX.videoUser.di("tao-moi", {}, { thay: true });
      };
      el.querySelector('[data-tm="ds"]').onclick = () => FX.videoUser.di("danh-sach", {}, { goc: true });
      return;
    }
    st = trangThaiMoi();
    st.mauId = d.mau[0].id;
    st.taoHinh = d.taoHinh?.[0]?.ma || "";
    const goiY = Number(d.mau[0].giayGoiY);
    st.giayTong = THOI_LUONG.includes(goiY) ? goiY : 20;
    apNhap(docNhap());
    soDuCu = soDu();
    dungKhung();
    ganNgheChung();
  }

  function dong() {
    phien++;
    luuNhap();
    clearTimeout(henTikTok);
    clearInterval(henVi);
    henTikTok = henVi = null;
    dongMenu();
    document.removeEventListener("paste", onPaste);
    dungVideo(el);
    el = null;
    st = null;
    return true;
  }

  // Đăng nhập / đăng xuất / đổi tài khoản trong lúc màn đang mở: lưu nháp (gắn tài khoản cũ) rồi dựng lại —
  // nháp của tài khoản khác sẽ bỏ ảnh khi nạp lại.
  function khiTaiKhoan() {
    if (!el) return;
    luuNhap();
    st = null; // dong() sắp chạy: đừng ghi đè nháp
    FX.videoUser.di("tao-moi", {}, { thay: true });
  }

  // ---------- bộ nghe chung (chỉ khi màn đang mở) ----------
  // Dán ảnh (⌘V) khi không gõ chữ: mục 4 → thêm ảnh nhân vật, mục 3 → ảnh đại diện.
  function onPaste(ev) {
    if (!st || !el?.isConnected) return;
    if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName || "")) return;
    const tep = [...(ev.clipboardData?.files || [])].filter(laAnh);
    if (!tep.length) return;
    if (st.mo === 4) {
      ev.preventDefault();
      themAnh(tep);
    } else if (st.mo === 3) {
      ev.preventDefault();
      taiAvatar(tep[0]);
    }
  }
  function ganNgheChung() {
    document.removeEventListener("paste", onPaste);
    document.addEventListener("paste", onPaste);
    // Ví đổi ở chỗ khác (nạp xong, việc AI) không bắn sự kiện riêng cho màn → so số dư mỗi 1,5 giây.
    clearInterval(henVi);
    henVi = setInterval(() => {
      if (!st || document.hidden) return;
      const v = soDu();
      if (v !== soDuCu) {
        soDuCu = v;
        veTomTat();
      }
    }, 1500);
  }

  // ======================================================================
  // Dựng khung màn
  // ======================================================================
  const o = (ten) => el?.querySelector(`[data-o="${ten}"]`) || null;

  function dungKhung() {
    el.innerHTML = `<div class="vu-trang vu-tm">
      <div class="vu-tm-dau">
        <div><h1>Tạo video Tri Ân</h1><p class="mo">Video vinh danh bằng AI · xuất .webm trong suốt cho OBS và .mp4 để đăng.</p></div>
        <button type="button" class="phu" data-tm="thoat">← Video của tôi</button>
      </div>
      ${d.cheDoGia ? '<div class="vu-tm-gia-lap">🧪 Chế độ thử: ảnh và clip là bản máy vẽ, không phải AI thật.</div>' : ""}
      <div class="vu-tm-hanh-trinh" data-o="hanh-trinh"></div>
      <div class="vu-tm-luoi">
        <div class="vu-tm-trai">
          <ol class="vu-tm-muc-ds" data-o="muc"></ol>
          <div class="vu-tm-loi" data-o="loi" role="alert" hidden></div>
        </div>
        <aside class="vu-tm-phai">
          <div class="vu-tm-dinh">
            <div data-o="tom-tat"></div>
            <p class="vu-tm-ly-do-chung" data-o="ly-do-chung" hidden></p>
            <button type="button" class="vu-nut-vang vu-nut-to vu-tm-bat-dau" data-o="bat-dau"></button>
            <p class="vu-tm-chu-thich mo">KC chỉ bị <b>tạm giữ</b> khi AI làm việc — AI lỗi thì tự hoàn về ví.</p>
          </div>
        </aside>
      </div>
    </div>`;
    el.querySelector('[data-tm="thoat"]').onclick = () => FX.videoUser.di("danh-sach", {}, { goc: true });
    o("bat-dau").onclick = (ev) => bamBatDau(ev.currentTarget);
    veHanhTrinh();
    veMuc();
    veTomTat();
  }

  function veHanhTrinh() {
    const khung = o("hanh-trinh");
    if (!khung || !st) return;
    const buoc = st.daXong.has(1) && st.daXong.has(2) ? 2 : 1;
    FX.vu.veHanhTrinh(khung, {
      buoc,
      tomTat: { 1: { chu: `Tri Ân · ${thChon()?.ten || "—"} · ${st.giayTong}s` } },
      onChon: (s) => s === 1 && moMuc(1),
      choPhep: (s) => s === 1 && buoc === 2,
    });
  }

  // ======================================================================
  // Danh sách mục (trái)
  // ======================================================================
  const TIEU_DE = { 1: "Mẫu & phong cách", 2: "Độ dài & chất lượng", 3: "Người được vinh danh", 4: "Nhân vật & câu chuyện" };

  function ketQua(i) {
    const m = mauChon();
    const th = thChon();
    if (i === 1) {
      const anh = th?.anh ? `<img class="vu-tm-kq-anh" src="${thoat(th.anh)}" alt="">` : "";
      return `${thoat(m?.ten || "Tri Ân")} · ${anh}<b>${thoat(th?.ten || "—")}</b>`;
    }
    if (i === 2)
      return `<b>${st.giayTong}s · ${thoat(nhanChatLuong(st.chatLuong))}</b> · AI dựng ${tinhGia().giayAi}s${st.amThanhAi ? " · 🔊 âm thanh AI" : ""}${tenNhip() ? " · " + thoat(tenNhip()) : ""}`;
    if (i === 3) {
      const anh = st.avatar ? `<img class="vu-tm-kq-anh tron" src="${thoat(st.avatar.url)}" alt="">` : "";
      return `${anh}<b>${thoat(st.ten.trim() || "—")}</b>`;
    }
    if (i === 4) {
      const n = tenNhanVat().length;
      const cc = st.cauChuyen.trim();
      return `${n ? `${n} nhân vật · ` : st.anh.length ? "" : "Không ảnh · "}${thoat(cc.slice(0, 70))}${cc.length > 70 ? "…" : ""}`;
    }
    return "";
  }

  function veMuc() {
    const ds = o("muc");
    if (!ds || !st) return;
    dongMenu();
    dungVideo(ds); // dừng video xem trước của mục 1 cũ trước khi thay DOM
    ds.innerHTML = [1, 2, 3, 4]
      .map((i) => {
        const dang = st.mo === i;
        const xong = st.daXong.has(i) && !dang;
        const duoc = moDuoc(i);
        const bam = !dang && duoc;
        const lop = dang ? "vu-tm-dang" : xong ? "vu-tm-xong" : "vu-tm-chua";
        const kq = !dang && (xong || duoc) ? ketQua(i) : "";
        return `<li class="vu-tm-muc ${lop}" data-muc="${i}">
          <span class="vu-tm-cham" aria-hidden="true">${xong ? "✓" : i}</span>
          <div class="vu-tm-muc-than">
            <button type="button" class="vu-tm-muc-dau" data-mo-muc="${i}" ${bam ? "" : "disabled"} aria-expanded="${dang}">
              <span class="vu-tm-muc-ten">${TIEU_DE[i]}</span><span class="vu-tm-kq">${kq}</span>${xong ? '<span class="vu-tm-sua">Sửa</span>' : ""}
            </button>
            ${dang ? `<div class="vu-tm-noi-dung" data-noi-dung="${i}"></div>` : ""}
          </div>
        </li>`;
      })
      .join("");
    ds.onclick = (ev) => {
      const n = ev.target.closest("[data-mo-muc]");
      if (n && !n.disabled) moMuc(Number(n.dataset.moMuc));
    };
    const nd = ds.querySelector("[data-noi-dung]");
    if (nd) [null, veMuc1, veMuc2, veMuc3, veMuc4][Number(nd.dataset.noiDung)]?.(nd);
  }

  function moMuc(i) {
    if (!st || (i !== 0 && !moDuoc(i))) return;
    st.mo = i;
    veMuc();
    veHanhTrinh();
    henLuuNhap();
    o("muc")?.querySelector(`[data-muc="${i}"]`)?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }

  // Chốt mục i rồi mở mục kế tiếp chưa xong.
  function tiep(i) {
    if (!st) return;
    if (lyDo(i)) return capNhat();
    st.daXong.add(i);
    const ke = [1, 2, 3, 4].find((k) => k > i && !st.daXong.has(k)) ?? [1, 2, 3, 4].find((k) => !st.daXong.has(k) && moDuoc(k));
    st.mo = ke ?? 0;
    veMuc();
    veHanhTrinh();
    veTomTat();
    henLuuNhap();
    if (!ke) o("bat-dau")?.focus();
    else o("muc")?.querySelector(`[data-muc="${ke}"]`)?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }

  function htmlNutTiep(i, chu = "Tiếp") {
    const ly = lyDo(i);
    return `<div class="vu-tm-tiep"><span class="vu-tm-ly-do" data-ly-do="${i}">${ly ? thoat(ly) : ""}</span>
      <button type="button" class="vu-nut-vang" data-tiep="${i}" ${ly ? "disabled" : ""}>${thoat(chu)} →</button></div>`;
  }
  const ganNutTiep = (nd, i) => (nd.querySelector(`[data-tiep="${i}"]`).onclick = () => tiep(i));

  // Cập nhật nhẹ sau mỗi lần gõ / chọn: lý do + nút Tiếp của mục đang mở, cột tóm tắt, nháp.
  // KHÔNG dựng lại ô nhập (giữ con trỏ).
  function capNhat() {
    if (!st || !el) return;
    const i = st.mo;
    if (i) {
      const ly = lyDo(i);
      const n = el.querySelector(`[data-ly-do="${i}"]`);
      if (n) n.textContent = ly || "";
      const b = el.querySelector(`[data-tiep="${i}"]`);
      if (b) b.disabled = !!ly;
    }
    // Mục đã chốt mà nay không còn hợp lệ (vd tên ảnh bị xoá) → bỏ dấu xong.
    let doi = false;
    for (const k of [...st.daXong])
      if (k !== i && lyDo(k)) {
        st.daXong.delete(k);
        doi = true;
      }
    if (doi) veHanhTrinh();
    veTomTat();
    henLuuNhap();
  }

  // ---------- Mục 1: Mẫu & phong cách ----------
  // Ảnh minh hoạ cục bộ (video-user/minh-hoa/) — dùng khi web trả anh / minhHoa / xemTruoc = null hoặc ảnh web lỗi tải.
  const MINH_HOA = "video-user/minh-hoa/";
  const ANH_TAO_HINH = {
    "anime-2d": MINH_HOA + "phong-cach-anime-2d.webp",
    "3d-that": MINH_HOA + "phong-cach-3d-that.webp",
    "3d-chibi": MINH_HOA + "phong-cach-3d-chibi.webp",
  };
  const ANH_MAU = MINH_HOA + "mau-tri-an.webp";
  const htmlAnh = (src, cucBo) => `<img src="${thoat(src)}" alt="" aria-hidden="true" loading="lazy" decoding="async"${cucBo ? ' data-cuc-bo="1"' : ""}>`;
  function htmlAnhTaoHinh(t) {
    if (t.anh) return htmlAnh(t.anh, false);
    if (ANH_TAO_HINH[t.ma]) return htmlAnh(ANH_TAO_HINH[t.ma], true);
    return minhHoaTaoHinh(t);
  }
  function minhHoaTaoHinh(t) {
    const lop = t.ma === "anime-2d" ? "anime" : t.ma === "3d-chibi" ? "chibi" : t.ma === "3d-that" ? "that" : "khac";
    const bieu = t.ma === "anime-2d" ? "✦" : t.ma === "3d-chibi" ? "◕‿◕" : "◆";
    return `<div class="vu-tm-minh-hoa vu-tm-mh-${lop}"><b>${bieu}</b><span>${thoat(t.ten)}</span></div>`;
  }
  // Xem trước mẫu: video (xemTruoc) → ảnh (xemTruoc ảnh / minhHoa) → ảnh minh hoạ cục bộ → ô thay vẽ bằng CSS.
  // cucBo: "co" = dùng ảnh cục bộ, "khong" = bỏ qua ảnh cục bộ (nó đã lỗi) → ô CSS.
  function htmlXemMau(m, nho, cucBo = "co") {
    if (m?.xemTruoc && laVideo(m.xemTruoc))
      return `<video src="${thoat(m.xemTruoc)}" muted loop autoplay playsinline preload="metadata" poster="${thoat(m.minhHoa || ANH_MAU)}"></video>`;
    const anh = m?.xemTruoc || m?.minhHoa;
    if (anh) return htmlAnh(anh, false);
    if (cucBo === "co") return htmlAnh(ANH_MAU, true);
    return `<div class="vu-tm-mau-thay${nho ? " nho" : ""}"><span class="vu-tm-mau-sao">★</span><b>Tri Ân</b>${nho ? "" : "<i>Khung vinh danh · 9:16</i>"}</div>`;
  }
  function ganLoiXem(goc, nho) {
    for (const x of goc.querySelectorAll(".vu-tm-xem-mau > img, .vu-tm-xem-mau > video"))
      x.onerror = () => {
        const cha = x.parentElement;
        if (!cha) return;
        // Ảnh/video của web lỗi → thử ảnh minh hoạ cục bộ; ảnh cục bộ cũng lỗi → ô CSS.
        cha.innerHTML = htmlXemMau(null, nho, x.dataset.cucBo ? "khong" : "co");
        if (!x.dataset.cucBo) ganLoiXem(cha, nho);
      };
  }
  function veMuc1(nd) {
    const dsMau = d.mau || [];
    const dsTh = d.taoHinh || [];
    nd.innerHTML = `
      <div class="vu-tm-nhan">Mẫu video</div>
      <div class="vu-tm-mau-luoi">${dsMau
        .map((m) => `<button type="button" class="vu-tm-the vu-tm-mau${m.id === st.mauId ? " chon" : ""}" data-mau="${thoat(m.id)}" aria-pressed="${m.id === st.mauId}">
            <div class="vu-tm-mau-xem vu-tm-xem-mau vu-o-co">${htmlXemMau(m)}</div>
            <div class="vu-tm-mau-chu"><span class="vu-tm-the-ten"><b>${thoat(m.ten)}</b>${m.id === st.mauId ? '<span class="vu-tm-tick">✓</span>' : ""}</span>
              <span class="mo">${thoat(m.moTa || "Video vinh danh người xem — AI vẽ nhân vật, storyboard, poster và khung theo tên.")}</span>
              <span class="vu-tm-the-phu">Full màn 9:16 · gợi ý ${so(m.giayGoiY || 20)} giây · khung vinh danh AI vẽ riêng theo tên</span></div>
          </button>`)
        .join("")}</div>
      <div class="vu-tm-nhan">Phong cách nhân vật</div>
      ${dsTh.length
        ? `<div class="vu-tm-th-luoi">${dsTh
          .map((t) => `<button type="button" class="vu-tm-the vu-tm-th${t.ma === st.taoHinh ? " chon" : ""}" data-th="${thoat(t.ma)}" aria-pressed="${t.ma === st.taoHinh}">
            <div class="vu-tm-th-anh">${htmlAnhTaoHinh(t)}</div>
            <div class="vu-tm-th-chu"><span class="vu-tm-the-ten"><b>${thoat(t.ten)}</b>${t.ma === st.taoHinh ? '<span class="vu-tm-tick">✓</span>' : ""}</span><span class="mo">${thoat(t.moTa || "")}</span></div>
          </button>`)
          .join("")}</div>`
        : '<p class="vu-tm-bao hong">Máy chủ chưa có phong cách nhân vật nào.</p>'}
      ${htmlNutTiep(1)}`;
    // Ảnh phong cách của web lỗi tải → ảnh minh hoạ cục bộ; cục bộ cũng lỗi (hoặc không có) → minh hoạ CSS.
    for (const img of nd.querySelectorAll(".vu-tm-th-anh img"))
      img.onerror = () => {
        const t = dsTh.find((x) => x.ma === img.closest("[data-th]")?.dataset.th);
        if (!t) return;
        if (!img.dataset.cucBo && ANH_TAO_HINH[t.ma]) {
          img.dataset.cucBo = "1";
          img.src = ANH_TAO_HINH[t.ma];
          return;
        }
        if (img.parentElement) img.parentElement.innerHTML = minhHoaTaoHinh(t);
      };
    ganLoiXem(nd, false);
    nd.onclick = (ev) => {
      const bm = ev.target.closest("[data-mau]");
      if (bm) {
        if (bm.dataset.mau === st.mauId) return;
        st.mauId = bm.dataset.mau;
        const g = Number(mauChon()?.giayGoiY);
        if (!st.daXong.has(2) && THOI_LUONG.includes(g)) st.giayTong = g;
        veMuc();
        veHanhTrinh();
        capNhat();
        return;
      }
      const bt = ev.target.closest("[data-th]");
      if (!bt || bt.dataset.th === st.taoHinh) return;
      st.taoHinh = bt.dataset.th;
      for (const b of nd.querySelectorAll("[data-th]")) {
        const c = b.dataset.th === st.taoHinh;
        b.classList.toggle("chon", c);
        b.setAttribute("aria-pressed", String(c));
        b.querySelector(".vu-tm-tick")?.remove();
        if (c) b.querySelector(".vu-tm-the-ten").insertAdjacentHTML("beforeend", '<span class="vu-tm-tick">✓</span>');
      }
      veHanhTrinh();
      capNhat();
    };
    ganNutTiep(nd, 1);
  }

  // ---------- Mục 2: Độ dài & chất lượng ----------
  function veMuc2(nd) {
    const h = gh();
    const g = gia();
    const m = mauChon();
    const ds = THOI_LUONG.filter((x) => x >= h.giayTongMin && x <= h.giayTongMax);
    const dsNhip = Array.isArray(h.nhip) ? h.nhip : [];
    nd.innerHTML = `
      <div class="vu-tm-nhan">Độ dài cả video <b class="vu-tm-giay-so" data-o="giay-so">${st.giayTong} giây</b></div>
      <input type="range" class="vu-tm-thanh-giay" data-o="thanh-giay" min="${h.giayTongMin}" max="${h.giayTongMax}" step="1" value="${st.giayTong}" aria-label="Độ dài video (giây)">
      <div class="vu-tm-phan-doan vu-tm-giay-nhanh" role="radiogroup" aria-label="Độ dài nhanh">${ds
        .map((x) => `<button type="button" role="radio" data-giay="${x}" aria-checked="${x === st.giayTong}">${x}s${Number(m?.giayGoiY) === x ? "<i>gợi ý</i>" : ""}</button>`)
        .join("")}</div>
      ${dsNhip.length ? `<div class="vu-tm-nhan">Nhịp / không khí video <span class="mo">· chọn tối đa ${h.nhipToiDa || 3}, AI làm theo</span></div>
      <div class="vu-tm-nhip" data-o="nhip">${dsNhip
        .map((x) => `<button type="button" data-nhip="${thoat(x.ma)}" aria-pressed="${st.nhip.includes(x.ma)}" title="${thoat(x.moTa)}"><span>${thoat(x.icon)}</span>${thoat(x.ten)}</button>`)
        .join("")}</div>` : ""}
      <div class="vu-tm-nhan">Chất lượng</div>
      <div class="vu-tm-phan-doan vu-tm-cl" role="radiogroup" aria-label="Chất lượng">${["720p", "480p"]
        .map(
          (c) =>
            `<button type="button" role="radio" data-cl="${c}" aria-checked="${c === st.chatLuong}">${
              c === "720p" ? '<em class="vu-tm-khuyen">Khuyên dùng</em>' : ""
            }<span>${nhanChatLuong(c)}</span><i>${so(c === "480p" ? g.giay480 : g.giay720)} KC/giây</i></button>`
        )
        .join("")}</div>
      <p class="vu-tm-goi-y mo" data-o="phu-2"></p>
      <div class="vu-tm-nhan">Âm thanh</div>
      ${FX.vuAmThanhAi?.htmlO?.(st.amThanhAi, { ten: "vu-tm-am-thanh-ai" }) ?? ""}
      <div class="vu-tm-nhan">Nhạc nền</div>
      <div data-vu-chon-nhac></div>
      ${htmlNutTiep(2)}`;
    const vePhu = () => {
      const p = o("phu-2");
      const t = tinhGia();
      if (p) p.textContent = `Gồm ${h.giayKet}s kết vinh danh · AI dựng ${t.giayAi}s (${t.giayChinh}s cảnh chính + ${h.giayLoop}s đoạn lặp) · ${st.chatLuong === "720p" ? "hình nét nhất, khuyên dùng" : "tiết kiệm KC"}.`;
    };
    vePhu();
    // Nhạc nền: chọn bài → tự dò đoạn cao trào dài bằng video, kéo dời được (vu-chon-nhac.js).
    FX.vuChonNhac?.gan(nd.querySelector("[data-vu-chon-nhac]"), {
      lay: () => st.nhac,
      giay: () => st.giayTong,
      dsMau: () => d?.nhacMau || [],
      doi: (nhac) => {
        st.nhac = nhac;
        capNhat();
      },
    });
    const oAm = nd.querySelector("[data-vu-at]");
    oAm?.addEventListener("change", () => {
      st.amThanhAi = oAm.checked;
      FX.vuAmThanhAi?.capNhatThe?.(oAm.closest(".vu-at-o"), st.amThanhAi);
      capNhat();
    });
    const thanh = o("thanh-giay");
    const doiGiay = () => {
      if (thanh) thanh.value = String(st.giayTong);
      const so = o("giay-so");
      if (so) so.textContent = `${st.giayTong} giây`;
      for (const b of nd.querySelectorAll("[data-giay]")) b.setAttribute("aria-checked", String(Number(b.dataset.giay) === st.giayTong));
      vePhu();
      veHanhTrinh();
      capNhat();
    };
    if (thanh) {
      thanh.oninput = () => {
        st.giayTong = Math.round(Number(thanh.value));
        doiGiay();
      };
      // Thả tay mới cắt lại đoạn nhạc cao trào (kéo liên tục thì khỏi dò lại mỗi giây).
      thanh.onchange = () => FX.vuChonNhac?.doiDoDai?.(nd.querySelector("[data-vu-chon-nhac]"));
    }
    nd.onclick = (ev) => {
      const bn = ev.target.closest("[data-nhip]");
      if (bn) {
        const ma = bn.dataset.nhip;
        const toiDa = h.nhipToiDa || 3;
        if (st.nhip.includes(ma)) st.nhip = st.nhip.filter((x) => x !== ma);
        else if (st.nhip.length < toiDa) st.nhip = [...st.nhip, ma];
        else thongBao(`Chọn tối đa ${toiDa} nhịp — bỏ bớt một cái trước.`, "", 3);
        for (const b of nd.querySelectorAll("[data-nhip]")) b.setAttribute("aria-pressed", String(st.nhip.includes(b.dataset.nhip)));
        capNhat();
        return;
      }
      const bg = ev.target.closest("[data-giay]");
      const bc = ev.target.closest("[data-cl]");
      if (bg) st.giayTong = Number(bg.dataset.giay);
      else if (bc) st.chatLuong = bc.dataset.cl;
      else return;
      if (thanh) thanh.value = String(st.giayTong);
      if (o("giay-so")) o("giay-so").textContent = `${st.giayTong} giây`;
      for (const b of nd.querySelectorAll("[data-giay]")) b.setAttribute("aria-checked", String(Number(b.dataset.giay) === st.giayTong));
      for (const b of nd.querySelectorAll("[data-cl]")) b.setAttribute("aria-checked", String(b.dataset.cl === st.chatLuong));
      vePhu();
      FX.vuChonNhac?.doiDoDai?.(nd.querySelector("[data-vu-chon-nhac]")); // độ dài đổi → cắt lại đoạn cao trào
      veHanhTrinh();
      capNhat();
    };
    ganNutTiep(nd, 2);
  }

  // ---------- Mục 3: Người được vinh danh ----------
  function veMuc3(nd) {
    const h = gh();
    nd.innerHTML = `
      <div class="vu-tm-vd">
        <button type="button" class="vu-tm-avatar" data-o="avatar" title="Bấm để chọn ảnh · chuột phải để thay đổi" aria-label="Ảnh đại diện — bấm để chọn, chuột phải để thay đổi"></button>
        <input type="file" accept="${KIEU_ANH}" hidden data-o="tep-avatar">
        <div class="vu-tm-vd-o">
          <label class="vu-tm-o">
            <span class="vu-tm-nhan-o">TikTok ID <span class="mo">· tự lấy ảnh + tên</span></span>
            <span class="vu-tm-tiktok">
              <span class="vu-tm-a" aria-hidden="true">@</span>
              <input type="text" data-o="tiktok" maxlength="60" placeholder="linhan.99" autocapitalize="none" autocomplete="off" spellcheck="false">
              <span class="vu-quay" data-o="quay-tiktok" hidden></span>
            </span>
          </label>
          <label class="vu-tm-o">
            <span class="vu-tm-nhan-o">Tên trên khung <span class="mo">· AI vẽ lên khung</span><span class="vu-tm-dem" data-o="dem-ten"></span></span>
            <input type="text" data-o="ten" maxlength="160" placeholder="vd: Linh An" autocomplete="off">
            <span class="mo" style="display:block;margin-top:4px;font-size:11.5px;line-height:1.45">Tên sẽ được AI vẽ thành chữ nghệ thuật trên khung vinh danh — giữ cả emoji và ký tự đặc biệt.</span>
          </label>
          <div class="vu-tm-tk-ten" data-o="tk-ten" role="status" aria-live="polite" hidden></div>
        </div>
      </div>
      <p class="vu-tm-bao" data-o="tk-bao" role="status" hidden></p>
      <p class="vu-tm-goi-y mo">Không có TikTok? Gõ tên rồi bấm vào ô tròn để chọn ảnh (hoặc kéo thả / dán ảnh). Chuột phải vào ảnh để thay đổi hoặc bỏ. Ảnh đại diện là tuỳ chọn.</p>
      ${htmlNutTiep(3)}`;
    const oTk = o("tiktok");
    const oTen = o("ten");
    const oTep = o("tep-avatar");
    const nut = o("avatar");
    oTk.value = st.tiktok;
    oTen.value = st.ten;
    veAvatar();
    veBaoTikTok();
    veDemTen();

    nut.onclick = () => {
      if (st.avatarTai == null && !st.dangTikTok) oTep.click();
    };
    nut.oncontextmenu = (ev) => {
      ev.preventDefault();
      moMenu(ev.clientX, ev.clientY, oTep);
    };
    nut.onkeydown = (ev) => {
      if (ev.key === "ContextMenu" || (ev.shiftKey && ev.key === "F10")) {
        ev.preventDefault();
        const r = nut.getBoundingClientRect();
        moMenu(r.left + r.width / 2, r.bottom, oTep);
      }
    };
    // Thả ảnh vào ô tròn (chặn ở phần tử — trước bộ nghe kéo-thả của màn NPC trên window).
    nut.ondragover = (ev) => {
      if (!coTep(ev.dataTransfer)) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = "copy";
      nut.classList.add("tha");
    };
    nut.ondragleave = () => nut.classList.remove("tha");
    nut.ondrop = (ev) => {
      nut.classList.remove("tha");
      if (!coTep(ev.dataTransfer)) return;
      ev.preventDefault();
      const f = [...(ev.dataTransfer.files || [])].find(laAnh);
      if (f) taiAvatar(f);
      else thongBao(CHU_LOAI_ANH, "loi");
    };
    oTep.onchange = () => {
      const f = oTep.files?.[0];
      oTep.value = "";
      if (f) taiAvatar(f);
    };
    oTk.oninput = () => doiTikTok(oTk.value);
    oTk.onkeydown = (ev) => {
      if (ev.key === "Enter" && oTk.value.trim()) {
        ev.preventDefault();
        layTikTok();
      }
    };
    oTen.oninput = () => doiTen(oTen.value);
    // Nút "Dùng tên TikTok" trên thẻ tên (khi khách đã tự gõ tên khác).
    o("tk-ten").onclick = (ev) => {
      if (!ev.target.closest("[data-tk-dung]") || !st.tkHoSo?.ten) return;
      dienTenTikTok(st.tkHoSo.ten);
      st.tkBao = { ok: true, chu: "Đã điền tên vào ô Tên trên khung — sửa được." };
      veBaoTikTok();
      oTen.focus({ preventScroll: true });
    };
    oTen.onkeydown = (ev) => {
      if (ev.key === "Enter" && !lyDo(3)) {
        ev.preventDefault();
        tiep(3);
      }
    };
    ganNutTiep(nd, 3);
    setTimeout(() => {
      if (st?.mo === 3) (st.tiktok || st.ten ? oTen : oTk).focus({ preventScroll: true });
    }, 0);
  }

  function veAvatar() {
    const nut = o("avatar");
    if (!nut || !st) return;
    nut.classList.toggle("co", !!st.avatar);
    if (st.avatarTai != null || st.dangTikTok) {
      nut.innerHTML = `<span class="vu-quay"></span>${st.avatarTai != null ? `<span class="vu-tm-avatar-pt">${st.avatarTai}%</span>` : ""}`;
      return;
    }
    if (st.avatar) {
      nut.textContent = "";
      const img = document.createElement("img");
      img.alt = "";
      img.src = st.avatar.url;
      img.onerror = () => (nut.innerHTML = '<span class="vu-tm-avatar-trong"><b>!</b>Lỗi ảnh</span>');
      nut.appendChild(img);
    } else nut.innerHTML = '<span class="vu-tm-avatar-trong"><b>＋</b>Ảnh</span>';
  }

  function veBaoTikTok() {
    const p = o("tk-bao");
    const q = o("quay-tiktok");
    if (q) q.hidden = !st?.dangTikTok;
    veTheTen();
    if (!p || !st) return;
    p.hidden = !st.tkBao;
    p.className = "vu-tm-bao " + (st.tkBao?.ok ? "ok" : "hong");
    p.textContent = st.tkBao?.chu || "";
  }

  const idDangGo = () => (st?.tiktok || "").trim().replace(/^@/, "").replace(/^.*tiktok\.com\/@/i, "").replace(/[/?#].*$/, "");

  // Thẻ tên ngay dưới ô TikTok ID: ảnh tròn nhỏ · TÊN HIỂN THỊ (giữ nguyên emoji / ký tự lạ) · @id · ✓.
  // Chữ từ TikTok chỉ vào DOM bằng textContent.
  function veTheTen() {
    const the = o("tk-ten");
    if (!the || !st) return;
    const id = idDangGo();
    const hs = st.tkHoSo;
    the.textContent = "";
    the.classList.remove("dang");
    if (st.dangTikTok) {
      the.hidden = false;
      the.classList.add("dang");
      const q = document.createElement("span");
      q.className = "vu-quay";
      const c = document.createElement("span");
      c.className = "vu-tm-tk-cho";
      c.textContent = `Đang tìm @${id}…`;
      the.append(q, c);
      return;
    }
    if (!hs || !id || hs.id.toLowerCase() !== id.toLowerCase()) {
      the.hidden = true;
      return;
    }
    the.hidden = false;
    const anh = document.createElement("span");
    anh.className = "vu-tm-tk-anh";
    if (hs.anh) {
      const img = document.createElement("img");
      img.alt = "";
      img.src = hs.anh;
      img.onerror = () => img.remove();
      anh.appendChild(img);
    } else anh.textContent = "@";
    const chu = document.createElement("span");
    chu.className = "vu-tm-tk-chu";
    const ten = document.createElement("b");
    ten.className = "vu-tm-tk-tenhien";
    ten.textContent = hs.ten || hs.id;
    ten.title = hs.ten || hs.id;
    const phu = document.createElement("span");
    phu.className = "vu-tm-tk-id";
    phu.textContent = `@${hs.id}`;
    const dau = document.createElement("span");
    dau.className = "vu-tm-tk-dau";
    dau.setAttribute("aria-label", "đã tìm thấy");
    dau.textContent = "✓";
    phu.append(" ", dau);
    chu.append(ten, phu);
    the.append(anh, chu);
    if (hs.ten && st.ten.trim() !== hs.ten) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "phu nho vu-tm-tk-dung";
      b.dataset.tkDung = "1";
      b.textContent = "Dùng tên TikTok";
      the.appendChild(b);
    }
  }

  function veDemTen() {
    const dem = o("dem-ten");
    if (!dem || !st) return;
    const n = demKyTu(st.ten.trim());
    const max = gh().tenMax;
    dem.textContent = `${n}/${max} ký tự`;
    dem.classList.toggle("vuot", n > max);
  }

  // Đổi tên người được vinh danh: ảnh nhân vật đang mang tên cũ đổi theo. Không cắt khi gõ (ô chặn 160
  // đơn vị UTF-16) — quá 40 ký tự thật thì bộ đếm đỏ và lyDo(3) báo.
  function doiTen(moi) {
    const cu = st.ten;
    st.ten = String(moi).slice(0, 160);
    if (cu.trim() && thuong(cu) !== thuong(st.ten)) for (const a of st.anh) if (thuong(a.ten) === thuong(cu)) a.ten = catKyTu(st.ten.trim(), gh().tenMax);
    veDemTen();
    veTheTen();
    capNhat();
  }

  // Điền tên TikTok vào ô "Tên trên khung" (và nhớ là tên tự điền).
  function dienTenTikTok(ten) {
    const moi = catKyTu(String(ten || "").trim(), gh().tenMax);
    if (!moi) return;
    st.tenTuTikTok = moi;
    doiTen(moi);
    const oTen = o("ten");
    if (oTen) oTen.value = st.ten;
  }

  async function taiAvatar(file) {
    if (!st || st.avatarTai != null) return;
    if (!laAnh(file)) return thongBao(CHU_LOAI_ANH, "loi");
    const ph = phien;
    const conMo = () => ph === phien && !!st;
    st.avatarTai = 0;
    st.tkBao = null;
    veAvatar();
    veBaoTikTok();
    capNhat();
    try {
      const r = await FX.vu.taiTep("/api/video/anh", await chuanAnh(file), {
        max: gh().anhByte,
        onTienDo: (pt) => {
          if (!conMo()) return;
          st.avatarTai = pt;
          veAvatar();
        },
      });
      if (!conMo()) return;
      if (!laKeyTaiLen(r?.key) || !laUrlTep(r?.url)) throw new Error("Máy chủ trả ảnh không hợp lệ — thử lại.");
      st.avatar = { key: r.key, url: r.url };
    } catch (e) {
      if (!conMo()) return;
      st.tkBao = { ok: false, chu: e?.message || "Không tải được ảnh." };
    }
    if (!conMo()) return;
    st.avatarTai = null;
    veAvatar();
    veBaoTikTok();
    capNhat();
  }

  // Gõ TikTok ID xong (ngừng gõ 0,8 giây) là tự lấy ảnh + tên.
  function doiTikTok(v) {
    st.tiktok = String(v).slice(0, 60);
    clearTimeout(henTikTok);
    if (st.dangTikTok) {
      // Đang chờ kết quả của ID cũ → bỏ lượt đó (kết quả về muộn bị lờ đi).
      luotTikTok++;
      st.dangTikTok = false;
      veAvatar();
      veBaoTikTok();
      capNhat();
    } else henLuuNhap();
    veTheTen(); // ID khác hồ sơ đang hiện → thẻ tên ẩn
    const id = st.tiktok.trim().replace(/^@/, "");
    if (id.length < 2) return;
    henTikTok = setTimeout(() => layTikTok(), 800);
  }

  async function layTikTok() {
    if (!st) return;
    clearTimeout(henTikTok);
    const raw = st.tiktok.trim();
    if (!raw.replace(/^@/, "")) return;
    const luot = ++luotTikTok;
    const ph = phien;
    const conLuot = () => ph === phien && !!st && luot === luotTikTok;
    st.dangTikTok = true;
    st.tkBao = null;
    veBaoTikTok();
    veAvatar();
    capNhat();
    try {
      const r = await FX.api("/api/video/tiktok", { id: raw }, "POST", { sauDangNhap: () => conLuot() && layTikTok() });
      if (!conLuot()) return; // khách đã gõ ID khác / rời màn — bỏ kết quả cũ
      const coAnh = laKeyTaiLen(r?.key) && laUrlTep(r?.url);
      if (coAnh) st.avatar = { key: r.key, url: r.url };
      // ID mới không có ảnh: bỏ ảnh lấy từ TikTok của ID cũ (key "…/tiktok-…"), giữ ảnh khách tự tải.
      else if (st.avatar && st.avatar.key.includes("/tai-len/tiktok-")) st.avatar = null;
      const id = String(r?.id || idDangGo()).slice(0, 30);
      // Máy chủ đã chuẩn hoá tên (NFC, bỏ ký tự điều khiển, cắt theo ký tự thật) — giữ nguyên emoji / ký tự lạ.
      const coTen = r?.nguonTen !== "id" && !!String(r?.ten || "").trim();
      const ten = catKyTu(String(r?.ten || id).trim(), gh().tenMax);
      st.tkHoSo = { id, ten: coTen ? ten : "", anh: coAnh ? r.url : null };
      // Chỉ ghi đè ô tên khi ô trống hoặc vẫn đúng tên lần tự điền trước — tên khách tự gõ thì giữ.
      const duocDe = !st.ten.trim() || st.ten === st.tenTuTikTok;
      const chu = [];
      if (!coTen) {
        if (duocDe && !st.ten.trim()) dienTenTikTok(id);
        chu.push("TikTok không trả tên hiển thị — hãy gõ tên vào ô Tên trên khung.");
      } else if (duocDe) {
        dienTenTikTok(ten);
        chu.push("Đã điền tên vào ô Tên trên khung — sửa được.");
      } else chu.push("Ô tên đang giữ tên bạn tự gõ — bấm “Dùng tên TikTok” nếu muốn thay.");
      if (!coAnh) chu.push("TikTok không trả ảnh đại diện — bấm vào ô tròn để tải ảnh lên.");
      st.tkBao = { ok: coTen && coAnh, chu: chu.join(" ") };
    } catch (e) {
      if (!conLuot()) return;
      st.tkHoSo = null;
      st.tkBao = { ok: false, chu: e?.message || "Không lấy được hồ sơ TikTok." };
    }
    st.dangTikTok = false;
    veAvatar();
    veBaoTikTok();
    capNhat();
  }

  // ---------- menu chuột phải của ô ảnh đại diện ----------
  // Đóng khi bấm ra ngoài (pointerdown), Esc, cuộn, hoặc cửa sổ mất tiêu điểm.
  function moMenu(x, y, oTep) {
    dongMenu();
    if (!st || !el) return;
    const m = document.createElement("div");
    m.className = "vu-tm-menu";
    m.setAttribute("role", "menu");
    const coTk = !!st.tiktok.trim().replace(/^@/, "");
    m.innerHTML = `<button type="button" role="menuitem" data-mn="thay">🖼 Thay đổi hình…</button>
      ${coTk ? '<button type="button" role="menuitem" data-mn="tiktok">↻ Lấy lại từ TikTok</button>' : ""}
      ${st.avatar ? '<button type="button" role="menuitem" data-mn="bo">✕ Bỏ hình</button>' : ""}`;
    el.appendChild(m);
    const r = m.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + "px";
    m.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + "px";
    m.onpointerdown = (ev) => ev.stopPropagation();
    m.onclick = (ev) => {
      const b = ev.target.closest("[data-mn]");
      if (!b) return;
      const v = b.dataset.mn;
      dongMenu();
      if (!st) return;
      if (v === "thay") oTep.click();
      else if (v === "tiktok") layTikTok();
      else if (v === "bo") {
        st.avatar = null;
        veAvatar();
        capNhat();
      }
    };
    const dong = () => dongMenu();
    const phim = (ev) => {
      if (ev.key !== "Escape") return;
      ev.stopPropagation();
      dongMenu();
    };
    const go = () => {
      window.removeEventListener("pointerdown", dong);
      window.removeEventListener("keydown", phim, true);
      window.removeEventListener("scroll", dong, true);
      window.removeEventListener("blur", dong);
    };
    menu = { el: m, go };
    setTimeout(() => {
      if (menu?.el !== m) return;
      window.addEventListener("pointerdown", dong);
      window.addEventListener("keydown", phim, true);
      window.addEventListener("scroll", dong, true);
      window.addEventListener("blur", dong);
    }, 0);
    m.querySelector("button")?.focus({ preventScroll: true });
  }
  function dongMenu() {
    if (!menu) return;
    menu.go();
    menu.el.remove();
    menu = null;
  }

  // ---------- Mục 4: Nhân vật & câu chuyện ----------
  function veMuc4(nd) {
    const h = gh();
    nd.innerHTML = `
      <div class="vu-tm-nhan">Ảnh nhân vật <span class="mo">(tuỳ chọn · tối đa ${h.soAnh} ảnh)</span></div>
      <ul class="vu-tm-meo">
        <li><b>Đẹp nhất với 1–${h.soNhanVat} nhân vật</b> — người, thú cưng đều được. Càng ít nhân vật, AI giữ mặt càng giống.</li>
        <li>Mỗi nhân vật 1–2 ảnh <b>rõ mặt</b>, đủ sáng, không đeo kính râm hay bị che.</li>
        <li>Gõ tên dưới mỗi ảnh; <b>cùng một người thì đặt cùng tên</b>. Ảnh đầu tiên mặc định là người được vinh danh.</li>
      </ul>
      <datalist id="vu-tm-ten-ds" data-o="ten-ds"></datalist>
      <div class="vu-tm-anh-luoi" data-o="luoi-anh"></div>
      <input type="file" accept="${KIEU_ANH}" multiple hidden data-o="tep-anh">
      <p class="vu-tm-dem-nv" data-o="dem-nv" hidden></p>
      <p class="vu-tm-bao hong" data-o="loi-anh" role="alert" hidden></p>
      <label class="vu-tm-o vu-tm-cau-chuyen">
        <span class="vu-tm-nhan-o">Câu chuyện</span>
        <textarea data-o="cau-chuyen" rows="6" maxlength="${h.cauChuyenMax}" placeholder="Kể ngắn: nhân vật là ai, đi cùng ai (thú cưng, bạn bè…), ở đâu, khoảnh khắc nào đáng vinh danh… Gọi đúng tên các nhân vật như ở phần ảnh."></textarea>
        <span class="vu-tm-dem" data-o="dem-cc"></span>
      </label>
      ${htmlNutTiep(4, "Xong")}`;
    const oCc = o("cau-chuyen");
    const oTep = o("tep-anh");
    const luoi = o("luoi-anh");
    oCc.value = st.cauChuyen;
    veLuoiAnh();
    veDemCc();
    oCc.oninput = () => {
      st.cauChuyen = oCc.value.slice(0, h.cauChuyenMax);
      veDemCc();
      capNhat();
    };
    oTep.onchange = () => {
      const ds = [...(oTep.files || [])];
      oTep.value = "";
      if (ds.length) themAnh(ds);
    };
    luoi.onclick = (ev) => {
      const bo = ev.target.closest("[data-bo-anh]");
      if (bo) {
        st.anh.splice(Number(bo.dataset.boAnh), 1);
        veLuoiAnh();
        capNhat();
        return;
      }
      if (ev.target.closest("[data-them-anh]")) oTep.click();
    };
    luoi.oninput = (ev) => {
      const inp = ev.target.closest("[data-ten-anh]");
      const a = inp && st.anh[Number(inp.dataset.tenAnh)];
      if (!a) return;
      a.ten = catKyTu(inp.value, h.tenMax);
      inp.classList.toggle("thieu", !a.ten.trim());
      veDatalist();
      veDemNv();
      capNhat();
    };
    luoi.ondragover = (ev) => {
      if (!coTep(ev.dataTransfer)) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = "copy";
      luoi.classList.add("tha");
    };
    luoi.ondragleave = (ev) => {
      if (!luoi.contains(ev.relatedTarget)) luoi.classList.remove("tha");
    };
    luoi.ondrop = (ev) => {
      luoi.classList.remove("tha");
      if (!coTep(ev.dataTransfer)) return;
      ev.preventDefault();
      themAnh([...(ev.dataTransfer.files || [])]);
    };
    ganNutTiep(nd, 4);
  }

  function veDemCc() {
    const n = o("dem-cc");
    if (!n) return;
    const h = gh();
    const dai = st.cauChuyen.trim().length;
    n.textContent = `${so(dai)}/${so(h.cauChuyenMax)} · ít nhất ${h.cauChuyenMin} ký tự`;
    n.classList.toggle("thieu", dai < h.cauChuyenMin);
  }
  function veDatalist() {
    const dl = o("ten-ds");
    if (!dl) return;
    const ds = [...new Set([st.ten.trim(), ...st.anh.map((a) => a.ten.trim())].filter(Boolean))];
    dl.innerHTML = ds.map((t) => `<option value="${thoat(t)}"></option>`).join("");
  }
  function veDemNv() {
    const p = o("dem-nv");
    if (!p) return;
    const n = tenNhanVat().length;
    const max = gh().soNhanVat;
    p.hidden = !n;
    p.classList.toggle("qua", n > max);
    p.textContent = n ? `Nhân vật: ${n}/${max} — ${tenHienThi().join(", ")}` : "";
  }

  // Dựng lại lưới ảnh, giữ con trỏ trong ô tên đang gõ (nếu có).
  function veLuoiAnh() {
    const luoi = o("luoi-anh");
    if (!luoi || !st) return;
    const h = gh();
    const dang = document.activeElement?.closest?.("[data-ten-anh]");
    const giu = dang && luoi.contains(dang) ? { key: st.anh[Number(dang.dataset.tenAnh)]?.key, a: dang.selectionStart, b: dang.selectionEnd } : null;
    luoi.textContent = "";
    st.anh.forEach((a, i) => {
      const o1 = document.createElement("div");
      o1.className = "vu-tm-anh";
      o1.innerHTML = `<div class="vu-tm-anh-khung"><button type="button" class="vu-tm-anh-bo" data-bo-anh="${i}" title="Bỏ ảnh" aria-label="Bỏ ảnh ${i + 1}">✕</button>${i === 0 && thuong(a.ten) === thuong(st.ten) && st.ten.trim() ? '<span class="vu-tm-anh-nhan">★ vinh danh</span>' : ""}</div>
        <input type="text" data-ten-anh="${i}" list="vu-tm-ten-ds" maxlength="${h.tenMax}" placeholder="Tên" aria-label="Tên nhân vật ảnh ${i + 1}" class="${a.ten.trim() ? "" : "thieu"}">`;
      o1.querySelector("input").value = a.ten;
      const khung = o1.querySelector(".vu-tm-anh-khung");
      const img = document.createElement("img");
      img.alt = "";
      img.decoding = "async";
      img.src = a.url;
      img.onerror = () => {
        img.remove();
        khung.insertAdjacentHTML("afterbegin", '<div class="vu-tm-anh-hong">Không tải được ảnh</div>');
      };
      khung.prepend(img);
      luoi.appendChild(o1);
    });
    for (const t of st.dangTaiAnh) {
      const o2 = document.createElement("div");
      o2.className = "vu-tm-anh";
      o2.dataset.dangTai = t.id;
      o2.innerHTML = `<div class="vu-tm-anh-khung vu-tm-anh-dang"><span class="vu-quay"></span><span class="vu-tm-anh-pt">${t.phanTram}%</span><div class="vu-tien-do"><i style="width:${t.phanTram}%"></i></div></div><span class="vu-tm-anh-ten-tep"></span>`;
      const tenTep = o2.querySelector(".vu-tm-anh-ten-tep");
      tenTep.textContent = t.ten;
      tenTep.title = t.ten;
      luoi.appendChild(o2);
    }
    if (st.anh.length + st.dangTaiAnh.length < h.soAnh)
      luoi.insertAdjacentHTML("beforeend", '<button type="button" class="vu-tm-anh-them" data-them-anh><b>＋</b><span>Thêm ảnh</span><i>hoặc kéo thả / dán</i></button>');
    if (giu?.key) {
      const i = st.anh.findIndex((a) => a.key === giu.key);
      const inp = i >= 0 ? luoi.querySelector(`[data-ten-anh="${i}"]`) : null;
      if (inp) {
        inp.focus({ preventScroll: true });
        try {
          inp.setSelectionRange(giu.a, giu.b);
        } catch {}
      }
    }
    veDatalist();
    veDemNv();
    const loi = o("loi-anh");
    if (loi) {
      loi.hidden = !st.loiAnh;
      loi.textContent = st.loiAnh || "";
    }
  }

  // Thêm nhiều ảnh: tải lần lượt từng tệp (máy chủ giới hạn 20 lần / 10 phút).
  async function themAnh(dsTep) {
    if (!st) return;
    const h = gh();
    const conCho = h.soAnh - st.anh.length - st.dangTaiAnh.length;
    const anh = dsTep.filter(laAnh);
    if (!anh.length) return thongBao(CHU_LOAI_ANH, "loi");
    if (conCho <= 0) return thongBao(`Tối đa ${h.soAnh} ảnh nhân vật.`, "loi");
    if (anh.length > conCho) thongBao(`Chỉ thêm ${conCho} ảnh — tối đa ${h.soAnh} ảnh nhân vật.`, "", 5);
    const ph = phien;
    const conMo = () => ph === phien && !!st;
    st.loiAnh = null;
    const viec = anh.slice(0, conCho).map((f) => ({ f, t: { id: "t" + ++soTam, ten: String(f.name || "ảnh"), phanTram: 0 } }));
    st.dangTaiAnh.push(...viec.map((x) => x.t));
    veLuoiAnh();
    capNhat();
    for (const { f, t } of viec) {
      if (!conMo()) return;
      if (!st.dangTaiAnh.includes(t)) continue; // đã bị bỏ (hết phiên đăng nhập giữa chừng)
      try {
        const r = await FX.vu.taiTep("/api/video/anh", await chuanAnh(f), {
          max: h.anhByte,
          onTienDo: (pt) => {
            if (!conMo()) return;
            t.phanTram = pt;
            const o3 = o("luoi-anh")?.querySelector(`[data-dang-tai="${t.id}"]`);
            if (o3) {
              o3.querySelector(".vu-tm-anh-pt").textContent = pt + "%";
              o3.querySelector(".vu-tien-do i").style.width = pt + "%";
            }
          },
        });
        if (!conMo()) return;
        if (!laKeyTaiLen(r?.key) || !laUrlTep(r?.url)) throw new Error("Máy chủ trả ảnh không hợp lệ — thử lại.");
        // Ảnh đầu mặc định là người được vinh danh; ảnh sau để trống cho khách đặt tên.
        st.anh.push({ key: r.key, url: r.url, ten: st.anh.length === 0 ? st.ten.trim() : "" });
      } catch (e) {
        if (!conMo()) return;
        st.loiAnh = `${f.name ? f.name + ": " : ""}${e?.message || "Không tải được ảnh."}`;
        if (e?.ma === "can-dang-nhap") st.dangTaiAnh = []; // hết phiên: bỏ các ảnh còn chờ, đăng nhập rồi thêm lại
      }
      const k = st.dangTaiAnh.indexOf(t);
      if (k >= 0) st.dangTaiAnh.splice(k, 1);
      veLuoiAnh();
      capNhat();
    }
  }

  // ======================================================================
  // Cột tóm tắt (phải)
  // ======================================================================
  function veTomTat() {
    const khung = o("tom-tat");
    if (!khung || !st) return;
    const m = mauChon();
    const th = thChon();
    const p = tinhGia();
    const pGoc = tinhGia(giaGoc());
    const vi = soDu();
    const thieuDau = vi < p.kichBan;
    const thieuCa = vi < p.tong;
    const htmlThan = `
      <dl class="vu-tm-tt-dl">
        <div><dt>Mẫu · bố cục</dt><dd>${thoat(m?.ten || "—")} · Full màn</dd></div>
        <div><dt>Phong cách</dt><dd>${thoat(th?.ten || "—")}</dd></div>
        <div><dt>Độ dài · chất lượng</dt><dd>${st.giayTong}s · ${thoat(nhanChatLuong(st.chatLuong))}</dd></div>
        ${tenNhip() ? `<div><dt>Nhịp / không khí</dt><dd>${thoat(tenNhip())}</dd></div>` : ""}
        <div><dt>Âm thanh AI</dt><dd>${st.amThanhAi ? "Có · tiếng hiệu ứng" : "Không"}</dd></div>
        <div><dt>Nhạc nền</dt><dd>${st.nhac ? thoat(st.nhac.ten || "Nhạc của bạn") + (st.nhac.den != null ? ` · ${FX.vuChonNhac?.gio?.(st.nhac.tu) ?? st.nhac.tu}–${FX.vuChonNhac?.gio?.(st.nhac.den) ?? st.nhac.den}` : "") : "Nhạc của mẫu"}</dd></div>
        <div><dt>Vinh danh</dt><dd>${thoat(st.ten.trim() || "—")}</dd></div>
      </dl>`;
    const htmlGia = `
      <div class="vu-tm-tt-gia">
        <div><span>Bây giờ: nhân vật + storyboard + poster + khung</span><b>${kcGiam(p.kichBan, pGoc.kichBan)}</b></div>
        <div><span>Sau khi duyệt: AI dựng ${p.giayAi}s · ${thoat(nhanChatLuong(st.chatLuong).toLocaleLowerCase("vi"))}</span><b>${kcGiam(p.video, pGoc.video)}</b></div>
        <div><span>Trình sửa + xuất file</span><b class="mien-phi">Miễn phí</b></div>
        <div class="tong"><span>Cả video ≈</span><b>${kcGiam(p.tong, pGoc.tong)}</b></div>
      </div>
      <div class="vu-tm-tt-vi ${thieuDau ? "do" : thieuCa ? "vang" : ""}">
        💎 Ví: <b>${kc(vi)}</b>${thieuDau ? " — chưa đủ cho bước đầu. " : thieuCa ? ` — cần thêm ${kc(p.tong - vi)} trước khi dựng video. ` : " — đủ cho cả video."}
        ${thieuCa ? '<button type="button" class="vu-lien-ket" data-tm="nap">Nạp KC</button>' : ""}
      </div>`;
    // Cùng mẫu → giữ ô xem trước (video không phát lại từ đầu mỗi lần gõ).
    const xemCu = khung.querySelector(".vu-tm-tt-xem");
    if (xemCu && xemCu.dataset.mau === String(m?.id || "")) {
      khung.querySelector(".vu-tm-tt-chu").innerHTML = htmlThan;
      khung.querySelector(".vu-tm-tt-duoi").innerHTML = htmlGia;
    } else {
      dungVideo(khung);
      khung.innerHTML = `<div class="vu-the vu-tm-tt">
        <div class="vu-tm-tt-dau"><div class="vu-tm-tt-xem vu-tm-xem-mau vu-o-co" data-mau="${thoat(m?.id || "")}">${htmlXemMau(m, true)}</div><div class="vu-tm-tt-chu">${htmlThan}</div></div>
        <div class="vu-tm-tt-duoi">${htmlGia}</div></div>`;
      ganLoiXem(khung, true);
    }
    khung.querySelector('[data-tm="nap"]')?.addEventListener("click", () => moNap());
    veNutBatDau();
  }

  function moNap() {
    if (!st) return;
    const p = tinhGia();
    const vi = soDu();
    FX.moNapKc?.({ can: vi < p.kichBan ? p.kichBan : p.tong, co: vi }, { khiXong: () => st && veTomTat() });
  }

  function veNutBatDau() {
    const nut = o("bat-dau");
    const lyDoO = o("ly-do-chung");
    if (!nut || !st) return;
    const ly = lyDoChuaDu();
    const p = tinhGia();
    const thieu = soDu() < p.kichBan;
    if (lyDoO) {
      lyDoO.hidden = !ly && !st.dangGui;
      lyDoO.textContent = st.dangGui ? "Đang gửi — đừng tắt app." : ly || "";
    }
    nut.disabled = !!ly || st.dangGui;
    if (nut.dataset.cho === "1") return; // đang chờ bấm lần hai (FX.haiLan) — giữ chữ xác nhận
    nut.dataset.kieu = thieu && !ly ? "nap" : "bat-dau";
    nut.innerHTML = st.dangGui
      ? '<span class="vu-quay"></span> Đang tạo dự án…'
      : thieu && !ly
        ? `💎 Nạp KC để bắt đầu · cần ${kc(p.kichBan)}`
        : `Bắt đầu · ${kc(p.kichBan)}`;
  }

  // ======================================================================
  // Gửi (route F) — một lần, không tự thử lại
  // ======================================================================
  function bamBatDau(nut) {
    if (!st || st.dangGui || lyDoChuaDu()) return;
    if (nut.dataset.kieu === "nap" && nut.dataset.cho !== "1") return moNap();
    FX.vu.nutHaiLan(nut, `Bấm lần nữa để bắt đầu · giữ ${kc(tinhGia().kichBan)}`, () => gui());
  }

  async function gui() {
    if (!st || st.dangGui || lyDoChuaDu()) return;
    const ph = phien;
    const h = gh();
    st.dangGui = true;
    st.loi = null;
    veLoiGui();
    veNutBatDau();
    const ten = catKyTu(st.ten.trim(), h.tenMax);
    // Ảnh mẫu chữ của tên (dựng tại máy, tải lên ngầm) — AI chép đúng từng ký tự khi vẽ tên lên khung.
    // Bundle cũ / lỗi / quá 20 giây → null, vẫn tạo dự án (máy chủ tự dựng mẫu).
    const mauTenKey = (await FX.vuHinhTen?.taiMauChu?.(ten, { hanMs: 20_000 }).catch(() => null)) || null;
    if (ph !== phien || !st) return;
    const than = {
      mauId: st.mauId,
      taoHinh: st.taoHinh,
      tenNhanVat: ten,
      cauChuyen: st.cauChuyen.trim().slice(0, h.cauChuyenMax),
      anhKeys: st.anh.slice(0, h.soAnh).map((a) => ({ key: a.key, ten: catKyTu(a.ten.trim() || ten, h.tenMax) })),
      avatarKey: st.avatar?.key || null,
      chatLuong: st.chatLuong,
      giayTong: st.giayTong,
      // 26-11 — nhịp / không khí (rỗng thì không gửi → thân y như cũ).
      ...(st.nhip.length ? { nhip: st.nhip } : {}),
      // Chỉ gửi khi tích — không tích thì thân yêu cầu y như cũ (tuyChon để trống).
      ...(st.amThanhAi ? { amThanhAi: true } : {}),
      ...(mauTenKey ? { mauTenKey } : {}),
      // Nhạc nền + đoạn cao trào (null = nhạc của mẫu, thân y như cũ).
      ...(st.nhac?.key ? { nhac: { key: st.nhac.key, ...(st.nhac.ten ? { ten: String(st.nhac.ten).slice(0, 120) } : {}), ...(st.nhac.tu > 0 ? { tu: st.nhac.tu } : {}), ...(st.nhac.den != null ? { den: st.nhac.den } : {}) } } : {}),
    };
    try {
      const r = await FX.api("/api/video/du-an", than, "POST");
      if (!r?.id) throw new Error("Máy chủ không trả mã dự án — mở Video của tôi để kiểm tra.");
      xoaNhap();
      if (typeof r.duAn?.vi?.soDu === "number") FX.capNhatVi?.(r.duAn.vi);
      FX.vu.xoaKhoiTao(); // ví đã đổi — lần sau đọc lại route A
      // taoDuAn nuốt lỗi thiếu KC vào duAn.loi (vẫn NHAP) — màn dự án hiện nút "Tạo bảng nhân vật".
      if (r.duAn?.loi) thongBao(`Đã tạo dự án, nhưng chưa vẽ được nhân vật: ${thoat(r.duAn.loi)}`, "loi", 6);
      if (ph !== phien || !st) return;
      st.dangGui = false;
      st = null; // nháp đã xoá — dong() không ghi lại
      await FX.videoUser.di("du-an", { id: r.id }, { thay: true });
    } catch (e) {
      if (ph !== phien || !st) return;
      st.dangGui = false;
      if (e?.ma === "khong-ro" || e?.duLieu?.ma === "khong-ro") {
        // Mạng rớt giữa chừng: dự án có thể đã được tạo — đưa về danh sách để kiểm trước khi bấm lại.
        thongBao("Mạng chậm — không rõ dự án đã được tạo chưa. Kiểm tra danh sách trước khi bấm lại.", "loi", 8);
        luuNhap();
        await FX.videoUser.di("danh-sach", {}, { goc: true });
        return;
      }
      st.loi = e?.ma === "thieu-kc" ? "Ví không đủ KC cho bước đầu — nạp thêm rồi bấm lại." : e?.message || "Không tạo được dự án.";
      veLoiGui();
      veNutBatDau();
    }
  }

  function veLoiGui() {
    const n = o("loi");
    if (!n) return;
    n.hidden = !st?.loi;
    n.textContent = st?.loi || "";
  }

  FX.videoUser.dangKy("tao-moi", { mo, dong, khiTaiKhoan, nut: "tao-moi" });
})();
