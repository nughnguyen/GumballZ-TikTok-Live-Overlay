// Thiết kế hiệu ứng video User — MÀN CHI TIẾT DỰ ÁN (mục 5.4 bản thiết kế): cổng duyệt nhân vật,
// cổng duyệt storyboard / poster / khung, theo dõi việc AI, lưới clip và màn Hoàn tất.
//
// Đăng ký màn "du-an" với FX.videoUser. thamSo: { id, duAn? } — duAn (BanXem) là bản có sẵn (vd. vừa
// tạo ở wizard) để vẽ ngay, rồi vẫn tải lại từ máy chủ.
//
// Dữ liệu: GET /api/video/du-an/:id (BanXem, URL tệp đã đổi sang /api/video/tep/…).
// Hành động: POST /api/video/du-an/:id { hanhDong, … } → BanXem mới (vẽ lại ngay, cập nhật ví).
// Khi đang chạy việc AI (DANG_CHAY): hỏi lại mỗi 3 giây, dừng khi rời màn hoặc cửa sổ bị ẩn,
// hỏi lại một lần khi cửa sổ hiện lại.
//
// Chữ từ máy chủ / người dùng luôn qua thoat() trước khi vào innerHTML.
(() => {
  if (!window.FX?.videoUser || !FX.vu) return; // vu-chung.js chưa nạp (thiếu #video-user)
  const { thoat, thongBao } = FX;
  const vu = FX.vu;
  const { DANG_CHAY, HANH_TRINH, buocHanhTrinh, so, kc, nhanChatLuong } = vu;
  const clThuong = (c) => nhanChatLuong(c).toLocaleLowerCase("vi"); // "chất lượng hình ảnh cao" giữa câu

  const HOI_LAI_MS = 3000;
  const HOI_LAI_LOI_MS = 8000;
  const ID_HOP_LE = /^[A-Za-z0-9_-]{1,64}$/;

  const TEN_LOAI = { "nhan-vat": "nhân vật", storyboard: "storyboard", poster: "poster", khung: "khung vinh danh" };
  const GOI_Y_SUA = {
    "nhan-vat": "vd: tóc ngắn hơn, áo màu đỏ, bỏ kính…",
    storyboard: "vd: khung 3 cho nhân vật giơ cúp cao hơn, khung 4 trời đêm…",
    poster: "vd: nhân vật cười tươi hơn, thêm pháo hoa phía sau…",
    khung: "vd: viền vàng mảnh hơn, bớt hoa văn ở góc dưới…",
  };

  const chuan = (t) => String(t ?? "").trim().replace(/\s+/g, " ");
  const thuong = (t) => chuan(t).toLocaleLowerCase("vi");
  const cuoi = (ds) => (ds && ds.length ? ds[ds.length - 1] : undefined);
  const coThieuKc = (chu) => /KC|nạp/i.test(String(chu || ""));
  const themThamSo = (url, k, v) => `${url}${String(url).includes("?") ? "&" : "?"}${k}=${encodeURIComponent(v)}`;

  // Nhóm mảng ảnh trộn nhiều nhân vật theo tên (giữ thứ tự xuất hiện), như banDangDung của web:
  // bản đang dùng của một nhân vật = phần tử CUỐI của nhóm đó; chiSo vẫn là chỉ số trong cả mảng.
  function nhomTheoTen(ds, tenChinh) {
    const nhom = [];
    for (const a of ds || []) {
      const ten = chuan(a.ten || tenChinh);
      const n = nhom.find((x) => thuong(x.ten) === thuong(ten));
      if (n) n.ds.push(a);
      else nhom.push({ ten, ds: [a] });
    }
    return nhom;
  }

  // ======================================================================
  // Trạng thái của một lần mở màn (mỗi lần mo() tạo mới; dong() đặt song = false)
  // ======================================================================
  let S = null;

  function taoTrangThai(el, id) {
    return {
      el,
      id,
      song: true,
      da: null,
      cheDoGia: false,
      dangGui: false,
      lanGui: 0, // tăng mỗi lần gửi hành động — bỏ kết quả hỏi vòng đã cũ
      dangTai: false,
      hen: null,
      loiHoiVong: false,
      loi: null, // câu lỗi của lần thao tác cuối (chữ thô)
      xemBuoc: null, // bước đang xem lại (null = bước hiện tại)
      xemBan: {}, // khoá khối → chỉ số trong nhóm đang xem
      moSua: {}, // khoá khối → đang mở ô yêu cầu sửa
      yeuCau: {}, // khoá khối → chữ đang gõ
      tab: "xem", // màn Hoàn tất: "xem" | "obs"
      moClip: false, // <details> "Clip AI từng đoạn" đang mở (giữ qua các lần vẽ lại)
      khoaVe: "",
      khoaTienTrinh: "",
      khiHien: null,
    };
  }

  // ======================================================================
  // Tải / hỏi vòng
  // ======================================================================
  function dungHoiVong() {
    if (S?.hen) clearTimeout(S.hen);
    if (S) S.hen = null;
  }
  function henHoiVong(ms) {
    dungHoiVong();
    if (!S?.song || !S.da || !DANG_CHAY.has(S.da.trangThai)) return;
    const s = S;
    s.hen = setTimeout(() => {
      s.hen = null;
      if (!s.song || document.hidden) return; // ẩn: khiHien hỏi lại khi cửa sổ hiện
      tai(s, { ngam: true });
    }, ms ?? HOI_LAI_MS);
  }

  async function tai(s = S, { ngam = false } = {}) {
    if (!s?.song || s.dangTai) return;
    if (ngam && s.dangGui) return henHoiVong();
    s.dangTai = true;
    const lan = s.lanGui;
    try {
      const d = await FX.api(`/api/video/du-an/${encodeURIComponent(s.id)}`);
      if (!s.song || s !== S) return;
      if (lan !== s.lanGui) return; // có hành động gửi trong lúc tải — kết quả của nó mới hơn
      s.loiHoiVong = false;
      nhan(d);
    } catch (e) {
      if (!s.song || s !== S) return;
      if (!s.da || e?.ma === "can-dang-nhap" || e?.status === 401 || e?.status === 404) return void veLoiDau(e);
      // Đang có dữ liệu: giữ nguyên màn, báo nhẹ một lần rồi thử lại chậm hơn.
      if (!s.loiHoiVong) thongBao(`Không cập nhật được tiến trình: ${thoat(e?.message || "lỗi mạng")} — sẽ thử lại.`, "loi", 4);
      s.loiHoiVong = true;
      henHoiVong(HOI_LAI_LOI_MS);
    } finally {
      s.dangTai = false;
    }
  }

  function veLoiDau(e) {
    dungHoiVong();
    const el = S.el;
    S.khoaVe = "";
    if (e?.status === 404 && e?.ma !== "chua-mo") {
      el.innerHTML = `<div class="vu-trong"><div class="vu-trong-hinh" aria-hidden="true">🔎</div><h3>Không tìm thấy dự án</h3>
        <p class="mo">Dự án này không còn, hoặc thuộc tài khoản khác.</p>
        <div class="vu-trong-nut"><button type="button" data-hd="ve-danh-sach">🎬 Video của tôi</button></div></div>`;
      return;
    }
    vu.veLoi(el, e, { thuLai: () => tai() });
  }

  // Nhận BanXem mới (từ G hoặc H).
  function nhan(d) {
    if (!d || typeof d !== "object" || !d.id) return;
    const cu = S.da;
    S.da = d;
    if (d.vi && typeof d.vi.soDu === "number") FX.capNhatVi?.(d.vi);
    if (cu && cu.trangThai !== d.trangThai) {
      // Trạng thái đổi → bước hiện tại đổi: bỏ xem lại, bỏ bản đang xem / ô sửa.
      S.xemBuoc = null;
      S.xemBan = {};
      S.moSua = {};
    } else if (cu) {
      // Danh sách phiên bản ảnh đổi (vừa sửa xong / chọn bản) → về bản đang dùng.
      for (const k of ["nhanVats", "storyboards", "posters", "khungs"])
        if ((cu[k] || []).length !== (d[k] || []).length || cuoi(cu[k])?.url !== cuoi(d[k])?.url) S.xemBan = {};
    }
    ve();
    henHoiVong();
  }

  // ======================================================================
  // Gửi hành động
  // ======================================================================
  async function gui(than) {
    const s = S;
    if (!s?.song || s.dangGui) return false;
    s.dangGui = true;
    s.lanGui++;
    s.loi = null;
    datBan();
    try {
      const d = await FX.api(`/api/video/du-an/${encodeURIComponent(s.id)}`, than, "POST", {
        sauDangNhap: () => s.song && tai(s),
        sauNapKc: () => s.song && tai(s),
      });
      if (!s.song || s !== S) return false;
      s.dangGui = false;
      nhan(d);
      return true;
    } catch (e) {
      if (!s.song || s !== S) return false;
      s.dangGui = false;
      s.loi = e?.message || "Không thực hiện được.";
      ve();
      return false;
    } finally {
      s.dangGui = false;
    }
  }

  // Khoá mọi nút hành động trong lúc đang gửi (không vẽ lại cả màn — vẽ lại khi có kết quả).
  function datBan() {
    if (!S?.el) return;
    for (const n of S.el.querySelectorAll("[data-hd-gui]")) n.disabled = true;
    const chinh = S.el.querySelector("[data-hd-chinh]");
    if (chinh) chinh.textContent = "Đang gửi…";
  }

  // ======================================================================
  // Vẽ
  // ======================================================================
  // Khoá nội dung: đổi thì vẽ lại cả màn; không đổi (chỉ tiến độ) thì chỉ cập nhật thanh tiến trình,
  // để video đang phát và ô đang gõ không bị dựng lại mỗi 3 giây.
  function khoaNoiDung(da) {
    const { vi, capNhat: _c, job, ...con } = da;
    return JSON.stringify({ ...con, soDu: vi?.soDu, giu: vi?.dangGiu, job: job ? { loai: job.loai, trangThai: job.trangThai, kcGiu: job.kcGiu } : null });
  }
  const khoaTienTrinh = (da) => JSON.stringify(da.job ? [da.job.loai, da.job.trangThai, da.job.tienDo, da.job.batDauLuc, da.job.kcGiu] : null);

  function ve() {
    const s = S;
    if (!s?.song || !s.da) return;
    const da = s.da;
    const khoa = khoaNoiDung(da) + "|" + JSON.stringify([s.xemBuoc, s.xemBan, s.moSua, s.tab, s.loi, s.cheDoGia, s.dangGui]);
    if (khoa === s.khoaVe) return void veTienTrinhNeuDoi();
    s.khoaVe = khoa;
    s.khoaTienTrinh = "";
    for (const v of s.el.querySelectorAll("video")) {
      try {
        v.pause();
      } catch {}
    }
    s.el.innerHTML = htmlMan(da);
    vu.veHanhTrinh(s.el.querySelector('[data-o="hanh-trinh"]'), thamSoHanhTrinh(da));
    veTienTrinhNeuDoi();
    for (const o of s.el.querySelectorAll("[data-anh]")) vu.anhHoac(o, o.dataset.anh, o.dataset.anhThay || "");
    // Đợt 3 — móc cho các thành phần riêng (chỗ giữ do htmlNoiDung / htmlKhoiAnh vẽ sẵn):
    //   tên trên khung do AI vẽ + nút "✨ Vẽ lại tên bằng AI" (vu-hinh-ten.js), ô tích âm thanh AI (vu-am-thanh-ai.js),
    //   xem trọn (vu-xem-tron.js).
    try {
      FX.vuHinhTen?.sauVeDuAn?.(s.el, da, { taiLai: () => s.song && s === S && tai(s) });
      const oAm = s.el.querySelector("[data-vu-am-thanh-ai]");
      if (oAm) FX.vuAmThanhAi?.gan?.(oAm, da);
      const oXem = s.el.querySelector("[data-vu-xem-tron]");
      if (oXem) FX.vuXemTron?.gan?.(oXem, da);
      else FX.vuXemTron?.dong?.(); // xem lại bước khác: không để máy xem chạy ngầm ngoài màn (giải phóng video + âm thanh)
    } catch (e) {
      console.error("[video-user] móc trang dự án:", e);
    }
  }

  function veTienTrinhNeuDoi() {
    const o = S.el.querySelector('[data-o="tien-trinh"]');
    if (!o) return;
    const k = khoaTienTrinh(S.da);
    if (k === S.khoaTienTrinh) return;
    S.khoaTienTrinh = k;
    vu.veTienTrinh(o, S.da);
  }

  function trangThaiBuoc(da) {
    const chay = DANG_CHAY.has(da.trangThai);
    const buocHT = buocHanhTrinh(da.trangThai, da.job?.loai);
    const buocXem = S.xemBuoc !== null && S.xemBuoc <= buocHT ? S.xemBuoc : buocHT;
    return { chay, buocHT, buocXem, dangXemLai: buocXem !== buocHT };
  }

  // Bước "Câu chuyện" (ảnh, tên, lời kể): ảnh khách + đoạn đầu lời kể, thiếu lời kể thì tên + số ảnh.
  function tomTatCauChuyen(da) {
    const anh = da.avatar || da.anhKhach?.[0]?.url;
    const ke = String(da.cauChuyen || "").replace(/\s+/g, " ").trim();
    const ten = da.tenDoi ? `${da.tenNhanVat} x ${da.tenDoi}` : da.tenNhanVat || "";
    const soAnh = da.anhKhach?.length || 0;
    const chu = ke ? (ke.length > 42 ? ke.slice(0, 41) + "…" : ke) : [ten, soAnh ? `${soAnh} ảnh` : ""].filter(Boolean).join(" · ");
    return { anh: anh || undefined, chu: chu || undefined };
  }

  function thamSoHanhTrinh(da) {
    const { chay, buocHT, buocXem, dangXemLai } = trangThaiBuoc(da);
    const soNv = new Set((da.nhanVats || []).map((a) => thuong(a.ten))).size;
    return {
      buoc: buocHT,
      xong: da.trangThai === "XONG",
      dangChay: chay,
      xem: dangXemLai ? buocXem : null,
      choPhep: (b) => b <= buocHT,
      onChon: (b) => {
        S.xemBuoc = b === buocHT ? null : b;
        ve();
      },
      tomTat: {
        1: { chu: `${da.mau?.ten || "Tri Ân"} · ${da.yTuong?.giay ?? da.giayTong}s` },
        2: tomTatCauChuyen(da),
        3: { anh: cuoi(da.nhanVats)?.url, chu: soNv ? `${soNv} nhân vật` : undefined },
        4: { anh: cuoi(da.storyboards)?.url, chu: da.storyboards?.length ? `${da.storyboards.length} bản · poster` : undefined },
        5: { anh: cuoi(da.posters)?.url, chu: da.clips ? `${da.clips.chinh.length} clip + lặp` : undefined },
        6: { chu: "Đã chỉnh" },
      },
    };
  }

  function htmlMan(da) {
    const { chay, buocHT, buocXem, dangXemLai } = trangThaiBuoc(da);
    const nuaMan = da.mau?.boCuc === "NUA_MAN";
    const meta = [da.mau?.ten || "Tri Ân", da.yTuong?.taoHinh, `${so(da.giayTong)}s`, nhanChatLuong(da.chatLuong)].filter(Boolean).map(thoat).join(" · ");
    const khoiLoi = htmlKhoiLoi(da, chay);
    const chinh = !chay && !dangXemLai && !khoiLoi.anChinh ? nutChinh(da) : null;

    return `<div class="vu-trang vu-da${chinh ? " vu-da-co-day" : ""}">
      <div class="vu-da-dau">
        <button type="button" class="phu nho" data-hd="ve-danh-sach">← Video của tôi</button>
        <h1 class="vu-da-ten">${thoat(da.tenNhanVat || "Dự án")}</h1>
      </div>
      <div data-o="hanh-trinh" class="vu-da-ht"></div>
      <div class="vu-da-dong">
        ${vu.chip(da.trangThai, { dangChay: chay, loi: da.loi })}
        <span class="vu-da-meta mo">${meta}</span>
        <span class="vu-da-vi">Ví: <b>${kc(da.vi?.soDu)}</b>${da.vi?.dangGiu > 0 ? ` <span class="mo">· đang giữ ${so(da.vi.dangGiu)}</span>` : ""}
          <button type="button" class="vu-lien-ket" data-hd="nap">Nạp KC</button></span>
      </div>
      ${da.kichBan?.gia || S.cheDoGia ? '<div class="vu-da-bang-thu">🧪 Chế độ thử: ảnh và clip là bản máy vẽ, không phải AI thật.</div>' : ""}
      ${nuaMan ? '<div class="vu-da-bang-thu">Dự án bố cục Nửa màn — app chỉ xem được; chỉnh sửa và xuất trên bản web của GumballZ Studio.</div>' : ""}
      ${khoiLoi.html}
      ${S.loi ? `<div class="vu-da-loi-nho" role="alert"><span>${thoat(S.loi)}${coThieuKc(S.loi) ? ' <button type="button" class="vu-lien-ket" data-hd="nap">Nạp KC</button>' : ""}</span><button type="button" class="icon nho" data-hd="bo-loi" title="Ẩn">✕</button></div>` : ""}
      ${dangXemLai ? htmlXemLai(da, buocXem, buocHT, chay) : ""}
      ${chay ? '<div data-o="tien-trinh" class="vu-da-tt"></div>' : ""}
      <div class="vu-da-noi-dung">${htmlNoiDung(da, { chay, buocXem, nuaMan })}</div>
      ${chinh ? htmlDay(da, chinh) : ""}
    </div>`;
  }

  // ---------- khối lỗi (có loi và không chạy) ----------
  function viecThuLai(da) {
    if (da.job?.trangThai === "LOI" && da.job?.loai === "SUA_ANH") return null; // sửa ảnh lỗi: gửi yêu cầu sửa lại
    if (da.mau?.boCuc === "NUA_MAN") return null;
    if (da.trangThai === "NHAP") return { hanhDong: "nhan-vat", chu: "Tạo bảng nhân vật", kc: da.gia?.lanDau || 0 };
    if (da.trangThai === "CHO_DUYET_NV") return { hanhDong: "kich-ban", chu: "Thử lại storyboard + poster", kc: da.gia?.kichBan || 0 };
    if (da.trangThai === "CHO_DUYET") return { hanhDong: "dung-video", chu: "Thử dựng lại video", kc: da.gia?.video || 0 };
    return null;
  }
  function htmlKhoiLoi(da, chay) {
    if (!da.loi || chay) return { html: "", anChinh: false };
    const job = da.job?.trangThai === "LOI" ? da.job : null;
    const tl = viecThuLai(da);
    const soDu = da.vi?.soDu ?? 0;
    const thieu = !!tl && soDu < tl.kc;
    const nutThu = tl
      ? `<button type="button" class="vu-da-nut-thu" data-hd-gui data-hd="thu-lai" ${S.dangGui ? "disabled" : ""}>↻ ${thoat(tl.chu)}${tl.kc > 0 ? ` · ${kc(tl.kc)}` : ""}</button>`
      : "";
    return {
      anChinh: !!tl,
      html: `<div class="vu-da-khoi-loi" role="alert">
        <span class="vu-da-dau-loi" aria-hidden="true">!</span>
        <div class="vu-da-loi-than">
          <div class="vu-da-loi-chu">${thoat(da.loi)}</div>
          ${job && job.kcGiu > 0 ? `<div class="vu-da-loi-phu"><b class="vu-xanh">+${kc(job.kcGiu)} đã về ví</b> — bạn không mất KC cho lần lỗi này. Ví hiện có ${kc(soDu)}.</div>` : ""}
          ${thieu || (!job && coThieuKc(da.loi)) ? `<div class="vu-da-loi-phu">Ví còn ${kc(soDu)}${tl?.kc ? `, cần ${kc(tl.kc)}` : ""}. <button type="button" class="vu-lien-ket" data-hd="nap" data-can="${tl?.kc || 0}">Nạp KC</button></div>` : ""}
          ${nutThu ? `<div class="vu-hang-nut">${nutThu}</div>` : ""}
        </div>
      </div>`,
    };
  }

  // ---------- băng xem lại ----------
  // "Làm lại từ bước này" chỉ cho những bước máy chủ cho quay về (bảng DUOC của du-an.ts).
  function lamLaiTu(da, buocXem) {
    const g = da.gia || {};
    if (buocXem === 3 && ["CHO_DUYET", "DA_DUNG", "XONG"].includes(da.trangThai))
      return {
        ve: "nhan-vat",
        tieuDe: "Làm lại từ bước Nhân vật?",
        chu: `Dự án quay về bước duyệt nhân vật. Storyboard, clip đã có vẫn được giữ để xem lại. Sửa nhân vật tốn ${kc(g.sua)} / lần; vẽ lại storyboard + poster sau đó tốn ${kc(g.sua)}.`,
        dongY: "Quay về bước Nhân vật",
      };
    if (buocXem === 4 && ["DA_DUNG", "XONG"].includes(da.trangThai))
      return {
        ve: "storyboard",
        tieuDe: "Làm lại từ bước Storyboard?",
        chu: `Dự án quay về bước duyệt storyboard để sửa cảnh / poster (${kc(g.sua)} mỗi lần sửa), rồi dựng lại video (${kc(g.video)}). Clip đã dựng vẫn giữ — đổi ý thì bấm "về video đã dựng", miễn phí.`,
        dongY: "Quay về bước Storyboard",
      };
    return null;
  }
  function htmlXemLai(da, buocXem, buocHT, chay) {
    const ll = lamLaiTu(da, buocXem);
    return `<div class="vu-da-xem-lai">
      <span><b>Đang xem lại: ${thoat(HANH_TRINH[buocXem - 1]?.ten || "")}</b> <span class="mo">· Bước hiện tại: ${thoat(HANH_TRINH[buocHT - 1]?.ten || "")}</span></span>
      <span class="vu-hang-nut">
        ${ll ? `<button type="button" class="vu-nut-vien vu-da-vien-vang nho" data-hd-gui data-hd="lam-lai" ${S.dangGui || chay ? "disabled" : ""}>↺ Làm lại từ bước này</button>` : ""}
        <button type="button" class="phu nho" data-hd="ve-hien-tai">Về bước hiện tại</button>
      </span>
    </div>`;
  }

  // ---------- nút chính ở thanh đáy ----------
  function nutChinh(da) {
    const g = da.gia || {};
    const soDu = da.vi?.soDu ?? 0;
    if (da.mau?.boCuc === "NUA_MAN") return null;
    switch (da.trangThai) {
      case "NHAP":
        return { hd: "nhan-vat", chu: `Tạo bảng nhân vật · ${kc(g.lanDau)}`, phu: "gồm cả storyboard + poster + khung", kc: g.lanDau || 0, tat: soDu < (g.lanDau || 0), haiLan: `Bấm lần nữa — trừ ${kc(g.lanDau)}` };
      case "CHO_DUYET_NV":
        return {
          hd: "kich-ban",
          chu: g.kichBan > 0 ? `Duyệt nhân vật · ${kc(g.kichBan)}` : "Duyệt nhân vật",
          phu: g.kichBan > 0 ? "vẽ lại storyboard + poster" : "vẽ storyboard + poster — đã trả ở bước đầu",
          kc: g.kichBan || 0,
          tat: soDu < (g.kichBan || 0),
          haiLan: g.kichBan > 0 ? `Bấm lần nữa — trừ ${kc(g.kichBan)}` : "Bấm lần nữa để duyệt",
        };
      case "CHO_DUYET":
        return { hd: "dung-video", chu: `Duyệt & dựng video · ${kc(g.video)}`, phu: `AI dựng ${so(da.giayAi)}s · ${clThuong(da.chatLuong)}`, kc: g.video || 0, tat: soDu < (g.video || 0) };
      case "DA_DUNG":
        return { hd: "mo-sua", chu: "Mở trình sửa · miễn phí", phu: "chỉnh chuyển cảnh, chữ, nhạc — xuất file miễn phí", kc: 0, phuNut: { hd: "xuat-luon", chu: "Xuất luôn" } };
      default:
        return null;
    }
  }
  function htmlDay(da, c) {
    const thieu = Math.max(0, c.kc - (da.vi?.soDu ?? 0));
    return `<div class="vu-da-day">
      <div class="vu-da-day-trong">
        <div class="vu-da-day-chu">
          <div class="mo">${thoat(c.phu)}</div>
          <div class="vu-da-day-gia">${c.kc > 0 ? `💎 ${so(c.kc)} <small>KC</small>` : '<span class="vu-xanh">Miễn phí</span>'}</div>
          ${c.tat ? `<button type="button" class="vu-lien-ket vu-do" data-hd="nap" data-can="${Number(c.kc) || 0}">Thiếu ${so(thieu)} KC — nạp thêm</button>` : ""}
        </div>
        ${c.phuNut ? `<button type="button" class="phu" data-hd-gui data-hd="${c.phuNut.hd}" ${S.dangGui ? "disabled" : ""}>${thoat(c.phuNut.chu)}</button>` : ""}
        <button type="button" class="vu-nut-vang vu-nut-to" data-hd-gui data-hd-chinh data-hd="${c.hd}"${c.haiLan ? ` data-hai-lan="${thoat(c.haiLan)}"` : ""} ${S.dangGui || c.tat ? "disabled" : ""}>${S.dangGui ? "Đang gửi…" : thoat(c.chu)}</button>
      </div>
    </div>`;
  }

  // ---------- nội dung theo bước đang xem ----------
  function htmlNhanVat(da, choSua) {
    const nhom = nhomTheoTen(da.nhanVats, da.tenNhanVat);
    if (!nhom.length) return "";
    return `<div class="vu-da-luoi${nhom.length > 1 ? " hai" : ""}">${nhom
      .map((n) => htmlKhoiAnh(da, { tieuDe: `Nhân vật · ${n.ten}`, loai: "nhan-vat", ds: n.ds, ten: n.ten, choSua }))
      .join("")}</div>`;
  }

  function htmlNoiDung(da, { chay, buocXem, nuaMan }) {
    const p = [];
    const loai = da.job?.loai;
    // SUA_ANH đang chạy mà chưa có storyboard = đang sửa bảng nhân vật (bước hiện tại vẫn tính là 4).
    const suaNhanVat = chay && loai === "SUA_ANH" && !(da.storyboards || []).length;

    if (buocXem <= 2 || (da.trangThai === "NHAP" && buocXem === 3)) p.push(htmlYTuong(da));

    if (buocXem === 3) {
      if (da.trangThai === "NHAP" && !chay)
        p.push(`<div class="vu-the vu-da-goi-y"><h3>Bước 3: bảng nhân vật</h3><p class="mo">AI vẽ nhân vật từ ${da.anhKhach?.length ? `${da.anhKhach.length} ảnh bạn gửi` : "câu chuyện"} theo phong cách đã chọn (chính diện · nghiêng · sau lưng). Duyệt xong mới vẽ storyboard + poster + khung — tất cả nằm trong ${kc(da.gia?.lanDau)}.</p></div>`);
      if (chay && loai === "NHAN_VAT") p.push(htmlCho("🎨", "AI đang vẽ bảng nhân vật", "Chính diện · nghiêng · sau lưng — khoảng 40 giây"));
      const duyet = da.trangThai === "CHO_DUYET_NV";
      p.push(htmlNhanVat(da, duyet));
      if (duyet) {
        const soNhom = nhomTheoTen(da.nhanVats, da.tenNhanVat).length;
        p.push(`<p class="vu-da-ghi mo">${soNhom > 1 ? `${soNhom} nhân vật — mỗi người một bảng. ` : ""}Nhân vật đúng ý chưa? Bảng này là tham chiếu cho storyboard, poster, khung vinh danh và video — bảng có ô cận mặt, AI dùng để giữ khuôn mặt giống nhau ở mọi cảnh. Chưa ưng thì gửi yêu cầu sửa ở trên.${da.gia?.kichBan > 0 ? ` Vẽ lại storyboard + poster lần này: ${kc(da.gia.kichBan)}.` : ""}</p>`);
      }
    }

    if (buocXem === 4) {
      if (suaNhanVat) {
        p.push(htmlCho("🎨", "AI đang sửa bảng nhân vật", "Khoảng 40 giây — xong sẽ về bước duyệt nhân vật"));
        p.push(htmlNhanVat(da, false));
      } else if (chay && (loai === "KICH_BAN" || loai === "SUA_ANH"))
        p.push(
          loai === "SUA_ANH"
            ? htmlCho("🖼️", "AI đang sửa ảnh", da.job?.tienDo || "Khoảng 40 giây — xong sẽ về bước duyệt")
            : htmlCho("🖼️", "AI đang viết kịch bản và vẽ storyboard", "Kịch bản 4 khung → storyboard → poster cảnh kết → khung vinh danh"),
        );
      const duyet = da.trangThai === "CHO_DUYET";
      const khoi = [];
      if (da.storyboards?.length) khoi.push(htmlKhoiAnh(da, { tieuDe: "Storyboard 2×2", loai: "storyboard", ds: da.storyboards, choSua: duyet }));
      if (da.posters?.length) khoi.push(htmlKhoiAnh(da, { tieuDe: "Poster (cảnh kết)", loai: "poster", ds: da.posters, choSua: duyet }));
      if (da.khungs?.length) khoi.push(htmlKhoiAnh(da, { tieuDe: "Khung vinh danh", loai: "khung", ds: da.khungs, choSua: duyet, trongSuot: true }));
      if (khoi.length) p.push(`<div class="vu-da-luoi hai">${khoi.join("")}</div>`);
      // Đợt 3 — ô tích "Dùng âm thanh hiệu ứng từ video AI" (vu-am-thanh-ai.js vẽ vào đây).
      if (duyet) p.push('<div data-vu-am-thanh-ai></div>');
      if (duyet)
        p.push(`<p class="vu-da-ghi mo">Ưng rồi? AI dựng ${so(da.giayAi)} giây (${thoat(clThuong(da.chatLuong))}) theo 4 khung storyboard, cộng đoạn kết lặp từ poster. Video cuối dài ${so(da.giayTong)} giây, 1080×1920.</p>`);
      if (duyet && da.clips?.loop)
        p.push(`<button type="button" class="vu-nut-vien vu-da-rong" data-hd-gui data-hd="ve-video" ${S.dangGui ? "disabled" : ""}>Huỷ quay lại — về video đã dựng · miễn phí</button>`);
      if (da.kichBan) p.push(htmlKichBan(da.kichBan));
    }

    if (buocXem === 5 || buocXem === 6) {
      if (chay && loai === "DUNG_VIDEO") p.push(htmlCho("🎬", "AI đang quay từng cảnh", da.job?.tienDo || "Dựng clip chính và đoạn kết lặp cùng lúc"));
      if (chay && loai === "TAO_THEM")
        p.push(`<div class="vu-the vu-da-goi-y"><h3>AI đang tạo thêm cảnh</h3><p class="mo">Bạn vẫn mở trình sửa được — nhưng chưa lưu / xuất được cho tới khi cảnh mới xong.</p>
          ${nuaMan ? "" : '<div class="vu-hang-nut"><button type="button" class="vu-nut-vang" data-hd="mo-sua">Mở trình sửa</button></div>'}</div>`);
      // Đợt 3 — khối "Xem trọn video" (vu-xem-tron.js vẽ vào chỗ giữ) đứng đầu; lưới clip từng đoạn thu gọn.
      const xemTron = coXemTron(da, nuaMan);
      if (xemTron) p.push(htmlXemTron(da, { nutSua: true }));
      if (da.clips) p.push(htmlClip(da, nuaMan, { gon: xemTron }));
    }

    if (buocXem === 7) {
      if (da.trangThai === "XONG") {
        // Thiếu tệp xuất: vẫn xem trọn được bản đã lưu (như bản sẽ xuất lại).
        if ((!da.fileXem || !da.fileFinal) && coXemTron(da, nuaMan)) p.push(htmlXemTron(da, { nutSua: false }));
        p.push(htmlHoanTat(da, nuaMan));
      }
      else if (da.trangThai === "DANG_XUAT") p.push(htmlCho("📦", "Đang xuất trên máy chủ", "Dự án này được xuất từ web — xong là tải về được."));
    }

    return p.join("");
  }

  function htmlCho(hinh, chu, phu) {
    return `<div class="vu-da-cho"><div class="vu-da-cho-hinh" aria-hidden="true">${hinh}</div><div><b>${thoat(chu)}</b><div class="mo">${thoat(phu || "")}</div></div></div>`;
  }

  function htmlYTuong(da) {
    const anh = (da.anhKhach || [])
      .map((a) => `<figure class="vu-da-anh-khach"><div class="vu-da-anh-o" data-anh="${thoat(a.url)}"></div><figcaption>${thoat(a.ten)}</figcaption></figure>`)
      .join("");
    const ten = da.tenDoi ? `${da.tenNhanVat} x ${da.tenDoi}` : da.tenNhanVat;
    return `<div class="vu-the vu-da-y-tuong">
      <h3>Ý tưởng</h3>
      <dl class="vu-da-bang">
        <dt>Mẫu</dt><dd>${thoat(da.mau?.ten || "Tri Ân")}</dd>
        <dt>Phong cách</dt><dd>${thoat(da.yTuong?.taoHinh || "—")}</dd>
        <dt>Độ dài · chất lượng</dt><dd>${so(da.yTuong?.giay ?? da.giayTong)}s · ${thoat(nhanChatLuong(da.yTuong?.chatLuong || da.chatLuong))}</dd>
        <dt>Người được vinh danh</dt><dd class="vu-da-nguoi">${da.avatar ? `<span class="vu-da-avatar" data-anh="${thoat(da.avatar)}"></span>` : ""}<span>${thoat(ten)}</span></dd>
      </dl>
      ${da.cauChuyen ? `<p class="vu-da-cau-chuyen">${thoat(da.cauChuyen)}</p>` : ""}
      ${anh ? `<div class="vu-da-anh-khach-ds">${anh}</div>` : ""}
      <p class="mo vu-da-nho">Ý tưởng đã chốt cho dự án này. Muốn đổi mẫu hay câu chuyện? <button type="button" class="vu-lien-ket" data-hd="tao-moi">Tạo video mới</button>.</p>
    </div>`;
  }

  function htmlKichBan(kb) {
    const khung = (kb.khung || [])
      .map((k, i) => `<li><div class="vu-da-kb-dau">Khung ${i + 1}${[k.coCanh, k.gocMay, k.chuyenDong].filter(Boolean).map((x) => " · " + thoat(x)).join("")}</div><div>${thoat(k.noiDung || "")}</div></li>`)
      .join("");
    return `<details class="vu-the vu-da-kb"><summary>Kịch bản &amp; cú máy</summary>
      ${kb.phanTich ? `<p class="mo">${thoat(kb.phanTich)}</p>` : ""}
      ${kb.phongCach ? `<p class="mo">Phong cách: ${thoat(kb.phongCach)}</p>` : ""}
      ${khung ? `<ol>${khung}</ol>` : ""}
    </details>`;
  }

  // ---------- KhoiAnh (dùng chung cho mọi loại ảnh) ----------
  const khoaKhoi = (loai, ten) => loai + ":" + (ten ? thuong(ten) : "");
  function htmlKhoiAnh(da, { tieuDe, loai, ds, ten, choSua, trongSuot }) {
    if (!ds?.length) return "";
    const k = khoaKhoi(loai, ten);
    const hienTai = ds.length - 1;
    const x = S.xemBan[k];
    const dang = Number.isInteger(x) && x >= 0 && x <= hienTai ? x : hienTai;
    const b = ds[dang];
    const gia = da.gia?.sua || 0;
    const duKc = (da.vi?.soDu ?? 0) >= gia;
    const kTh = thoat(k);
    let duoi = "";
    if (choSua && dang !== hienTai)
      duoi = `<button type="button" class="vu-nut-vien vu-da-rong vu-da-nut-dung" data-hd-gui data-hd="chon-anh" data-khoi="${kTh}" data-loai="${loai}" data-so="${Number(b.chiSo)}" ${S.dangGui ? "disabled" : ""}>Dùng bản ${dang + 1} · miễn phí</button>`;
    else if (choSua && !S.moSua[k])
      duoi = `<button type="button" class="vu-nut-vien vu-da-rong" data-hd-gui data-hd="mo-sua-anh" data-khoi="${kTh}" ${S.dangGui ? "disabled" : ""}>✎ Yêu cầu sửa · ${kc(gia)}</button>`;
    else if (choSua) {
      const chu = S.yeuCau[k] || "";
      duoi = `<div class="vu-da-sua">
        <textarea rows="3" maxlength="500" data-yeu-cau="${kTh}" placeholder="${thoat(GOI_Y_SUA[loai] || "Muốn sửa gì? Nói càng cụ thể càng đúng ý.")}">${thoat(chu)}</textarea>
        <div class="vu-da-sua-dem mo" data-dem="${kTh}">${chu.trim().length}/500</div>
        <div class="vu-hang-nut">
          <button type="button" class="phu" data-hd="huy-sua-anh" data-khoi="${kTh}">Huỷ</button>
          <button type="button" class="vu-nut-vang vu-da-gian" data-hd-gui data-hd="gui-sua" data-khoi="${kTh}" data-loai="${loai}"${ten ? ` data-ten="${thoat(ten)}"` : ""} ${S.dangGui || !duKc || chu.trim().length < 3 ? "disabled" : ""}>Gửi sửa · ${kc(gia)}</button>
        </div>
        ${!duKc ? `<p class="vu-do vu-da-nho">Ví còn ${kc(da.vi?.soDu)} — chưa đủ để sửa. <button type="button" class="vu-lien-ket" data-hd="nap" data-can="${gia}">Nạp KC</button></p>` : ""}
      </div>`;
    }
    const dai =
      ds.length > 1
        ? `<div class="vu-da-dai">${ds
            .map((a, i) => `<button type="button" class="vu-da-dai-o${i === dang ? " dang" : ""}" data-hd="xem-ban" data-khoi="${kTh}" data-i="${i}" title="Bản ${i + 1}${i === hienTai ? " (đang dùng)" : ""}" aria-label="Bản ${i + 1}"><img src="${thoat(a.url)}" alt="" loading="lazy"><span>${i + 1}</span></button>`)
            .join("")}</div>`
        : "";
    return `<section class="vu-the vu-da-khoi">
      <div class="vu-da-khoi-dau"><h3>${thoat(tieuDe)}</h3><span class="mo">${ds.length > 1 ? `bản ${dang + 1}/${ds.length}` : ""}${dang === hienTai ? (ds.length > 1 ? " · " : "") + "đang dùng" : ""}</span></div>
      <button type="button" class="vu-da-anh-lon${trongSuot ? " vu-o-co" : ""}" data-hd="phong-to" data-url="${thoat(b.url)}" data-tieu-de="${thoat(tieuDe)}" title="Phóng to">
        <span class="vu-da-anh-o" data-anh="${thoat(b.url)}" data-anh-thay="${thoat(tieuDe)}"></span>
      </button>
      ${loai === "khung" ? `<div data-vu-hinh-ten-khoi data-chi-so="${Number(b.chiSo)}"></div>` : ""}
      ${b.yeuCau ? `<p class="mo vu-da-nho">Đã sửa: “${thoat(b.yeuCau)}”</p>` : ""}
      ${dai}
      ${duoi}
    </section>`;
  }

  // ---------- xem trọn video (đợt 3) ----------
  // Cần clip lặp (trình sửa / máy xem cần đủ clip) và bố cục kín màn (Nửa màn chỉnh trên web).
  const coXemTron = (da, nuaMan) => !!da.clips?.loop && !nuaMan && !!FX.vuXemTron?.gan;
  function htmlXemTron(da, { nutSua }) {
    const tg = Number(da.giayTong) || 0;
    return `<section class="vu-the vu-da-xt">
      <div class="vu-da-xt-dau">
        <h3><span class="vu-da-xt-o" aria-hidden="true">▶</span> Xem trọn video</h3>
        <span class="mo">${tg ? `${so(tg)}s · ` : ""}1080×1920</span>
      </div>
      <p class="mo vu-da-xt-phu">Toàn bộ video từ đầu đến cuối — cảnh AI, chuyển cảnh, khung vinh danh có tên, nhạc và âm hiệu ứng, đúng như bản xuất.</p>
      <div class="vu-da-xt-o-giu" data-vu-xem-tron></div>
      ${
        nutSua
          ? `<div class="vu-da-xt-duoi">
        <span class="mo">Phím tắt: Space phát / dừng · ← → tua 1 giây · F toàn màn hình · M tắt tiếng</span>
        <button type="button" class="vu-nut-vien" data-hd="mo-sua">✎ Mở trình sửa · miễn phí</button>
      </div>`
          : ""
      }
    </section>`;
  }

  // ---------- lưới clip ----------
  // gon = đã có khối xem trọn ở trên → lưới thu vào <details> "Clip AI từng đoạn".
  function htmlClip(da, nuaMan, { gon = false } = {}) {
    const ds = [...(da.clips.chinh || []).map((c, i) => ({ ...c, nhan: `Clip ${i + 1}` })), ...(da.clips.loop ? [{ ...da.clips.loop, nhan: "Đoạn lặp" }] : [])];
    const luoi = `<div class="vu-da-clip">${ds
      .map((c) => `<figure><video src="${thoat(c.url)}" controls playsinline preload="${gon ? "none" : "metadata"}"></video><figcaption>${thoat(c.nhan)} · ${so(c.giay)}s</figcaption></figure>`)
      .join("")}</div>`;
    const nutSua = da.trangThai === "XONG" && !nuaMan ? '<div class="vu-hang-nut vu-da-clip-nut"><button type="button" class="vu-nut-vang" data-hd="mo-sua">Mở trình sửa · miễn phí</button></div>' : "";
    if (gon)
      return `<details class="vu-the vu-da-clip-gon"${S.moClip ? " open" : ""}>
      <summary>Clip AI từng đoạn <span class="mo">· ${ds.length} clip gốc, chưa ghép</span></summary>
      ${luoi}
      ${nutSua}
    </details>`;
    return `<section class="vu-the">
      <h3>Clip AI</h3>
      ${luoi}
      ${nutSua}
    </section>`;
  }

  // ---------- màn Hoàn tất ----------
  function htmlHoanTat(da, nuaMan) {
    if (!da.fileXem || !da.fileFinal)
      return `<div class="vu-the"><p class="mo">Dự án đã hoàn tất nhưng chưa có tệp xuất.</p>${nuaMan ? "" : '<div class="vu-hang-nut"><button type="button" class="vu-nut-vang" data-hd="xuat-luon">Xuất lại · miễn phí</button></div>'}</div>`;
    const obs = S.tab === "obs";
    const tenTep = chuan(String(da.tenNhanVat || "video").normalize("NFKC")).replace(/[\\/:*?"<>|]+/g, " ").trim() || "video";
    const linkWebm = themThamSo(da.fileFinal, "tai", `${tenTep}-vinh-danh.webm`);
    const linkMp4 = themThamSo(da.fileXem, "tai", `${tenTep}-vinh-danh.mp4`);
    // Nút lưu: <a href download> KHÔNG target=_blank (main.js đưa cửa sổ mới ra trình duyệt ngoài) — Electron tự hiện hộp Lưu tệp.
    return `<section class="vu-the vu-da-xong">
      <div class="vu-da-xong-dau"><span class="vu-da-xong-dau-o" aria-hidden="true">✓</span><h2>Video đã sẵn sàng</h2><span class="mo">${so(da.giayTong)}s · 1080×1920</span></div>
      <div class="vu-da-tab" role="tablist">
        <button type="button" role="tab" aria-selected="${!obs}" class="${obs ? "" : "dang"}" data-hd="tab" data-tab="xem">Bản xem</button>
        <button type="button" role="tab" aria-selected="${obs}" class="${obs ? "dang" : ""}" data-hd="tab" data-tab="obs">Bản OBS (trong suốt)</button>
      </div>
      <div class="vu-da-video${obs ? " vu-o-co" : ""}">
        <video src="${thoat(obs ? da.fileFinal : da.fileXem)}" controls autoplay muted loop playsinline></video>
      </div>
      <p class="mo vu-da-giua vu-da-nho">${obs ? "Ô cờ là phần trong suốt — trên OBS sẽ thấy cảnh live phía sau." : "Bản xem có nền live mẫu, dùng để gửi khách duyệt."}</p>
      <div class="vu-da-tai">
        <a class="vu-nut" href="${thoat(linkWebm)}" download>⬇ Lưu .webm (OBS)</a>
        <a class="vu-nut phu" href="${thoat(linkMp4)}" download>⬇ Lưu .mp4</a>
      </div>
      <p class="mo vu-da-giua vu-da-nho">File .webm thả vào OBS (Media Source) — nền trong suốt.${window.gumballzfxApp?.keoTep ? ' Lưu xong, hộp báo góc phải có "Mở thư mục" và ô kéo thẳng vào OBS.' : ""}</p>
      ${nuaMan ? "" : `<div class="vu-da-xong-nut">
        <button type="button" class="vu-nut-vien" data-hd="mo-sua">Chỉnh tiếp trong trình sửa</button>
        <button type="button" class="vu-nut-vien" data-hd="xuat-luon">Xuất lại · miễn phí</button>
      </div>`}
    </section>`;
  }

  // ======================================================================
  // Sự kiện (uỷ quyền trên khung màn)
  // ======================================================================
  function khiBam(ev) {
    const n = ev.target.closest("[data-hd]");
    if (!S || !n || !S.el.contains(n) || n.disabled) return;
    const hd = n.dataset.hd;
    const da = S.da;
    switch (hd) {
      case "ve-danh-sach":
        return void FX.videoUser.di("danh-sach", {}, { goc: true });
      case "tao-moi":
        return void FX.videoUser.di("tao-moi", {}, { goc: true });
      case "nap": {
        const can = Number(n.dataset.can) || null;
        const s = S;
        return void FX.moNapKc?.(can ? { can, co: da?.vi?.soDu } : undefined, { khiXong: () => s.song && tai(s) });
      }
      case "bo-loi":
        S.loi = null;
        return void ve();
      case "ve-hien-tai":
        S.xemBuoc = null;
        return void ve();
      case "lam-lai": {
        const ll = da && lamLaiTu(da, trangThaiBuoc(da).buocXem);
        if (!ll) return;
        return void vu.hoi({ tieuDe: ll.tieuDe, chu: ll.chu, dongY: ll.dongY, huy: "Huỷ" }).then((ok) => ok && gui({ hanhDong: "quay-lai", ve: ll.ve }));
      }
      case "ve-video":
        return void gui({ hanhDong: "quay-lai", ve: "video" });
      case "thu-lai": {
        const tl = da && viecThuLai(da);
        if (!tl) return;
        if (tl.hanhDong === "dung-video") return void hoiDung(da, true);
        return void FX.haiLan(n, tl.kc > 0 ? `Bấm lần nữa — trừ ${kc(tl.kc)}` : "Bấm lần nữa để thử lại", () => gui({ hanhDong: tl.hanhDong }));
      }
      case "nhan-vat":
      case "kich-ban":
        return void FX.haiLan(n, n.dataset.haiLan || "Bấm lần nữa để xác nhận", () => gui({ hanhDong: hd }));
      case "dung-video":
        return void (da && hoiDung(da, false));
      case "mo-sua":
        if (da?.mau?.boCuc === "NUA_MAN") return;
        return void FX.videoUser.di("sua", { id: S.id });
      case "xuat-luon":
        if (da?.mau?.boCuc === "NUA_MAN") return;
        return void FX.videoUser.di("sua", { id: S.id, xuatNgay: true });
      case "xem-ban":
        S.xemBan[n.dataset.khoi] = Number(n.dataset.i);
        return void ve();
      case "chon-anh":
        return void gui({ hanhDong: "chon-anh", loai: n.dataset.loai, so: Number(n.dataset.so) });
      case "mo-sua-anh": {
        const k = n.dataset.khoi;
        S.moSua[k] = true;
        ve();
        return void requestAnimationFrame(() => S?.el.querySelector(`[data-yeu-cau="${CSS.escape(k)}"]`)?.focus());
      }
      case "huy-sua-anh":
        delete S.moSua[n.dataset.khoi];
        return void ve();
      case "gui-sua": {
        const k = n.dataset.khoi;
        const yeuCau = String(S.yeuCau[k] || "").trim();
        if (yeuCau.length < 3) return void thongBao("Viết yêu cầu sửa ít nhất 3 ký tự.", "loi", 3);
        const than = { hanhDong: "sua-anh", loai: n.dataset.loai, yeuCau: yeuCau.slice(0, 500) };
        if (n.dataset.loai === "nhan-vat" && n.dataset.ten) than.ten = n.dataset.ten.slice(0, 40);
        const s = S;
        return void FX.haiLan(n, `Bấm lần nữa — trừ ${kc(da?.gia?.sua)}`, () =>
          gui(than).then((ok) => {
            if (!ok || !s.song) return;
            delete s.moSua[k];
            delete s.yeuCau[k];
            ve();
            thongBao(`Đã gửi yêu cầu sửa ${thoat(TEN_LOAI[than.loai] || "ảnh")} — AI đang vẽ lại.`, "ok", 4);
          }),
        );
      }
      case "phong-to": {
        const url = n.dataset.url;
        if (!url) return;
        const coNen = n.classList.contains("vu-o-co");
        FX.hop.mo(`<div class="vu-da-phong"><h3>${thoat(n.dataset.tieuDe || "")}</h3><div class="vu-da-phong-o${coNen ? " vu-o-co" : ""}"><img src="${thoat(url)}" alt=""></div></div>`, { rong: true });
        return;
      }
      case "tab":
        S.tab = n.dataset.tab === "obs" ? "obs" : "xem";
        return void ve();
    }
  }

  function hoiDung(da, thuLai) {
    const g = da.gia || {};
    vu.hoi({
      tieuDe: thuLai ? "Thử dựng lại?" : "Dựng video?",
      chu: `AI dựng ${so(da.giayAi)}s ${clThuong(da.chatLuong)}${FX.vuAmThanhAi?.ghiChu?.(da) ?? ""} — tạm giữ ${kc(g.video)}, tự hoàn nếu lỗi.`,
      dongY: thuLai ? "Dựng lại" : "Dựng video",
      huy: "Huỷ",
    }).then((ok) => ok && gui({ hanhDong: "dung-video", ...(FX.vuAmThanhAi?.giaTri?.(da) ?? {}) }));
  }

  function khiMoDong(ev) {
    const t = ev.target;
    if (S && t instanceof HTMLDetailsElement && t.classList.contains("vu-da-clip-gon")) S.moClip = t.open;
  }

  function khiGo(ev) {
    const t = ev.target;
    if (!S || !(t instanceof HTMLTextAreaElement) || !t.dataset.yeuCau) return;
    const k = t.dataset.yeuCau;
    S.yeuCau[k] = t.value;
    const dai = t.value.trim().length;
    const dem = S.el.querySelector(`[data-dem="${CSS.escape(k)}"]`);
    if (dem) dem.textContent = `${dai}/500`;
    const nut = S.el.querySelector(`[data-hd="gui-sua"][data-khoi="${CSS.escape(k)}"]`);
    if (nut) nut.disabled = S.dangGui || dai < 3 || (S.da?.vi?.soDu ?? 0) < (S.da?.gia?.sua || 0);
  }

  // ======================================================================
  // Đăng ký màn
  // ======================================================================
  function huyTrangThai() {
    if (!S) return;
    dungHoiVong();
    try {
      FX.vuXemTron?.dong?.();
    } catch {}
    S.song = false;
    if (S.khiHien) document.removeEventListener("visibilitychange", S.khiHien);
    S.el.removeEventListener("click", khiBam);
    S.el.removeEventListener("input", khiGo);
    S.el.removeEventListener("toggle", khiMoDong, true);
    // Giải phóng video (bộ giải mã) trước khi khung bị gỡ.
    for (const v of S.el.querySelectorAll("video")) {
      try {
        v.pause();
        v.removeAttribute("src");
        v.load();
      } catch {}
    }
    S = null;
  }

  FX.videoUser.dangKy("du-an", {
    nut: "danh-sach",
    mo(el, thamSo = {}) {
      if (S) huyTrangThai();
      const id = String(thamSo.id || "");
      const s = (S = taoTrangThai(el, id));
      el.addEventListener("click", khiBam);
      el.addEventListener("input", khiGo);
      el.addEventListener("toggle", khiMoDong, true); // "toggle" của <details> không nổi bọt
      if (!ID_HOP_LE.test(id)) return void veLoiDau({ status: 404 });
      s.khiHien = () => {
        if (s.song && !document.hidden && s.da && DANG_CHAY.has(s.da.trangThai)) tai(s, { ngam: true });
      };
      document.addEventListener("visibilitychange", s.khiHien);
      // Chế độ giả (băng "Chế độ thử") lấy từ route A — dùng bản nhớ, không chặn vẽ.
      vu.khoiTao()
        .then((d) => {
          if (s.song && s === S && !!d?.cheDoGia !== s.cheDoGia) {
            s.cheDoGia = !!d?.cheDoGia;
            ve();
          }
        })
        .catch(() => {});
      if (thamSo.duAn && thamSo.duAn.id === id) nhan(thamSo.duAn);
      else el.innerHTML = '<div class="vu-dang-tai"><span class="vu-quay to"></span> Đang mở dự án…</div>';
      return tai(s);
    },
    dong() {
      huyTrangThai();
      return true;
    },
    khiTaiKhoan() {
      if (!S?.song) return;
      dungHoiVong();
      S.da = null;
      S.khoaVe = "";
      S.el.innerHTML = '<div class="vu-dang-tai"><span class="vu-quay to"></span> Đang tải lại…</div>';
      tai();
    },
  });
})();
