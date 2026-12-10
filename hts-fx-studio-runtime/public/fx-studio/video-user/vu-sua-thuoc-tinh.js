// Trình sửa video User — BẢNG THUỘC TÍNH (cột phải, việc A12, docs/thiet-ke-video-user.md mục 5.5).
//
// Chép thuocTinh() + các bảng con của WEB src/components/studio/TrinhSua.tsx, viết lại bằng JS thuần. Nội dung
// đổi theo FX.vuSua.chon:
//   null          Dự án: tóm tắt, nhãn AI / lọc màu / âm hiệu ứng, phím tắt
//   doan          cắt đầu / cuối, tách, nhân bản, xoá, dời trước / sau, chuyển cảnh hai bên, cảnh AI sau
//   chuyen        kiểu (theo NHOM_CHUYEN) + thời lượng 0,2–3 giây (giới hạn giayToiDa), xem thử, áp cho mọi điểm nối,
//                 lý do máy chọn (✨ tuDong / lyDo) + "Để máy chọn điểm này" (StudioVe.chonChuyenCanh chiChon)
//   chuyen-ket    kiểu chuyển vào kết + thời lượng
//   hieu-ung      kiểu, bắt đầu, thời lượng, cường độ, xem thử, nhân bản, xoá
//   push          bắt đầu, thời lượng, xem, nhân bản, xoá
//   chu           bật / nội dung / kiểu / phông / cỡ / vị trí / màu (cụm vinh danh)
//   khung         nguồn khung (AI / không / thư viện), cỡ, vị trí, về chỗ cũ
//   ket           độ dài 4–12 giây, chuyển vào kết, lọc màu, làm lại bằng AI
//   nhac          nguồn nhạc (của mẫu video / của bạn / nhạc mẫu không bản quyền — đợt 3), "✂ Cắt nhạc" (hộp cắt
//                 của vu-sua-nhac.js, thay thanh "Bắt đầu từ"), bật / âm lượng, 🔊 tiếng clip AI, âm hiệu ứng
//   xuat          móc: FX.vuSuaBoCuc.veThuocTinh(el, vs) (vu-sua-bo-cuc.js) — bản rút gọn Khung xuất
//
// Sửa: thanh trượt / ô gõ / ô màu gọi FX.vuSua.doi(fn, { tam: true }) khi đang chỉnh và chotTam() khi thả
// (sự kiện "change") — một bước lịch sử mỗi lần chỉnh. Công tắc, nút, ô chọn gọi doi(fn) thẳng.
// Khi edit đổi mà vẫn cùng mục / cùng dáng bảng, chỉ CẬP NHẬT giá trị (không dựng lại DOM) — thanh trượt
// đang kéo không bị thay giữa chừng.
//
// Gắn vào lưới: FX.vuSua.dangKyPhan("thuoc-tinh", { mo, dong }). FX.vuSuaThuocTinh = { mo, dong, ve }.
// CSS: khối /* A12 */ cuối vu-sua.css (tiền tố vu-tt-) + các lớp chung vu-sua-* của A8.
(() => {
  const FX = window.FX;
  if (!FX) return;
  const thoat = FX.thoat;

  const SV = () => window.StudioVe;
  const kep = (v, a, b) => Math.max(a, Math.min(b, v));
  const tron2 = (n) => Math.round(n * 100) / 100;
  const s1 = (n) => (Math.round((Number(n) || 0) * 10) / 10).toFixed(1).replace(".", ",");
  const s2 = (n) => (Math.round((Number(n) || 0) * 100) / 100).toFixed(2).replace(".", ",");
  const phanTram = (n) => `${Math.round((Number(n) || 0) * 100)}%`;
  const MAU_NHOM = { camera: "#ff8fa8", "anh-sang": "#ffd166", "mau-phim": "#8ecbff" };
  const MAU_NHANH = ["#FFFFFF", "#FFE36B", "#FFB347", "#FF5FB8", "#B26BFF", "#6FD6FF", "#2FB344", "#FE2C55", "#000000"];

  // Thư viện / tạo thêm: dùng chung helper của timeline (cùng việc A12), thiếu thì tự làm gọn.
  const moThuVien = (tab, them) => FX.vuSuaDongThoiGian?.moThuVien?.(tab, them) ?? false;
  function moTaoThem(kieu) {
    if (typeof FX.vuSuaDongThoiGian?.moTaoThem === "function") return FX.vuSuaDongThoiGian.moTaoThem(kieu);
    if (typeof FX.vuSuaThuVien?.moTaoThem === "function") return FX.vuSuaThuVien.moTaoThem(kieu);
    p?.vs?.thongBao?.("Mở thư viện “AI · Tạo thêm” ở cột trái để tạo thêm bằng AI.");
  }

  // ======================================================================
  // Trạng thái
  // ======================================================================
  // p = { el, than, vs, go: [], khoa, truong: Map, hd: Map, dongChu: Map, dungXem: fn|null, dem, cho: {} }
  let p = null;
  const beatCua = new WeakMap(); // AudioBuffer → beat trong bài (giây)

  function hen() {
    if (!p || p.raf) return;
    p.raf = requestAnimationFrame(() => {
      if (!p) return;
      p.raf = 0;
      capNhat();
    });
  }

  // Tiện ích đọc trên edit hiện tại.
  const ctx = () => {
    const vs = p.vs;
    const e = vs.edit;
    const S = SV();
    return { vs, e, du: vs.du, S, T: S.tongThoiLuong(e), tKet: S.mocKet(e), dKet: S.giayChuyenKet(e), moc: S.mocCacDoan(e) };
  };
  function xemThu(tu) {
    const vs = p?.vs;
    if (!vs) return;
    vs.tua(Math.max(0, tu));
    vs.phat();
  }

  // ======================================================================
  // Dựng trường (trả HTML, ghi cách đọc / ghi vào p.truong; capNhat() đổ giá trị)
  // ======================================================================
  function idMoi() {
    p.dem++;
    return p.dem;
  }
  // f = { doc(e) → số, ghi(x, v), min(e), max(e), buoc, hien(v, e), tat?(e), sau?(v), xong?() }
  function truot(nhan, f) {
    const id = idMoi();
    p.truong.set(id, { ...f, loai: "truot" });
    return `<div class="vu-sua-truong"><label for="vu-tt-${id}">${thoat(nhan)}</label><input type="range" id="vu-tt-${id}" data-f="${id}"><span class="vu-sua-so" data-so="${id}"></span></div>`;
  }
  // f = { doc(e) → bool, ghi(x, b), tat?(e) }
  function cong(nhan, f, phu = "") {
    const id = idMoi();
    p.truong.set(id, { ...f, loai: "cong" });
    return `<label class="vu-sua-bat vu-tt-cong"><input type="checkbox" data-f="${id}"><span>${nhan}${phu ? ` <small>${phu}</small>` : ""}</span></label>`;
  }
  // f = { doc(e) → chuỗi, ghi(x, s), toiDa, xong?() }
  function oChu(nhan, f) {
    const id = idMoi();
    p.truong.set(id, { ...f, loai: "chu" });
    return `<div class="vu-sua-truong doc"><label for="vu-tt-${id}">${thoat(nhan)}</label><input type="text" id="vu-tt-${id}" data-f="${id}" maxlength="${f.toiDa || 60}" spellcheck="false"></div>`;
  }
  // f = { doc(e) → "#rrggbb", ghi(x, m) }
  function oMau(nhan, f) {
    const id = idMoi();
    p.truong.set(id, { ...f, loai: "mau" });
    return `<label class="vu-tt-mau"><input type="color" data-f="${id}" aria-label="${thoat(nhan)}"><span>${thoat(nhan)}</span></label>`;
  }
  // ds = [{ gt, ten, nhom? }], f = { doc(e) → gt, ghi(x, gt), sau?(gt) }
  function oChon(nhan, ds, f) {
    const id = idMoi();
    p.truong.set(id, { ...f, loai: "chon" });
    const nhom = new Map();
    for (const o of ds) {
      const k = o.nhom || "";
      if (!nhom.has(k)) nhom.set(k, []);
      nhom.get(k).push(o);
    }
    const opt = (o) => `<option value="${thoat(o.gt)}">${thoat(o.ten)}</option>`;
    const inner = [...nhom].map(([k, xs]) => (k ? `<optgroup label="${thoat(k)}">${xs.map(opt).join("")}</optgroup>` : xs.map(opt).join(""))).join("");
    return `<div class="vu-sua-truong"><label for="vu-tt-${id}">${thoat(nhan)}</label><select id="vu-tt-${id}" data-f="${id}">${inner}</select><span></span></div>`;
  }
  // Nút hành động: lam() khi bấm; tat?(e) → bool.
  function nut(chu, lam, { nguy = false, tat, title = "", lop = "" } = {}) {
    const id = idMoi();
    p.hd.set(id, { lam, tat });
    return `<button type="button" class="vu-sua-nut-cu vu-tt-nut${nguy ? " nguy" : ""}${lop ? " " + lop : ""}" data-hd="${id}"${title ? ` title="${thoat(title)}"` : ""}>${chu}</button>`;
  }
  // Ô chọn dạng chip (một trong vài): ds = [{ gt, ten, title? }], dang(e) → gt đang chọn, chon(gt).
  function chip(ds, dang, chon) {
    const e = p.vs.edit;
    const hien = dang(e);
    return `<div class="vu-tt-chip-hang">${ds
      .map((o) => {
        const id = idMoi();
        p.hd.set(id, { lam: () => chon(o.gt) });
        const la = o.gt === hien;
        return `<button type="button" class="vu-tt-chip${la ? " dang" : ""}" aria-pressed="${la}" data-hd="${id}"${o.title ? ` title="${thoat(o.title)}"` : ""}>${thoat(o.ten)}</button>`;
      })
      .join("")}</div>`;
  }
  // Chữ động: fn(e) → chuỗi THÔ (gán textContent).
  function dongChu(fn, the = "span", lop = "") {
    const id = idMoi();
    p.dongChu.set(id, fn);
    return `<${the} data-dong="${id}"${lop ? ` class="${lop}"` : ""}></${the}>`;
  }
  const bang = (dong) => `<dl class="vu-tt-bang">${dong.map(([a, b]) => `<dt>${thoat(a)}</dt><dd>${b}</dd>`).join("")}</dl>`;
  const dau = (tieu, phu = "", them = "") =>
    `<div class="vu-sua-tt-dau">${them}<h4>${tieu}${phu ? ` <span class="vu-tt-phu">${phu}</span>` : ""}</h4></div>`;
  const hangNut = (...ds) => `<div class="vu-sua-tt-nut">${ds.filter(Boolean).join("")}</div>`;
  const goiY = (chu) => `<p class="vu-sua-goi-y">${chu}</p>`;
  const nhom = (ten, noiDung) => `<div class="vu-sua-nhom">${ten ? `<div class="vu-sua-nhom-ten">${thoat(ten)}</div>` : ""}${noiDung}</div>`;
  // Ô xem thử preset (StudioVe.xemThuPreset) — dựng sau khi gắn DOM.
  function oXem(xem) {
    p.xem = xem;
    return `<div class="vu-tt-xem vu-o-co"><canvas width="180" height="240" aria-hidden="true"></canvas></div>`;
  }

  // ======================================================================
  // Các bảng theo mục chọn
  // ======================================================================
  // Khoá dáng bảng: đổi khoá → dựng lại DOM; cùng khoá → chỉ cập nhật giá trị.
  function khoaBang() {
    const vs = p.vs;
    const e = vs.edit;
    const c = vs.chon;
    const du = vs.du;
    if (!e || !du) return "trong";
    const i = c?.chiSo;
    switch (c?.loai) {
      case "doan":
        return e.doan[i] ? `doan:${i}:${e.doan[i].clip}:${e.doan.length}:${e.chuyen.length}` : "du-an";
      case "chuyen":
        return e.chuyen[i] ? `chuyen:${i}:${e.chuyen[i].kieu}:${!!e.chuyen[i].tuDong}:${e.chuyen.length}` : "du-an";
      case "chuyen-ket":
        return `ck:${e.ket.chuyen}`;
      case "hieu-ung":
        return e.camera[i] ? `hu:${i}:${e.camera[i].kieu}` : "du-an";
      case "push":
        return e.push[i] ? `push:${i}:${e.push[i].key}` : "du-an";
      case "chu": {
        const ch = vs.chuHt();
        return `chu:${ch?.kieu}:${ch?.font}:${!!ch?.bat}`;
      }
      case "khung": {
        const k = vs.khungHt();
        return `khung:${k?.nguon}:${k?.mauId || ""}:${du.thuVienKhung?.length || 0}`;
      }
      case "ket":
        return `ket:${e.ket.chuyen}`;
      case "nhac":
        return `nhac:${e.nhac.key || ""}:${du.nhacRieng?.key || ""}:${(du.nhacMau || []).length}:${!!e.tiengClip?.bat}:${FX.vuSuaNhac?.moTa?.(e) || ""}`;
      case "xuat":
        return "xuat";
      default:
        return "du-an";
    }
  }

  function bangDuAn() {
    const { vs, du } = ctx();
    const nhan = (fn) => dongChu(fn);
    return (
      dau("Dự án") +
      bang([
        ["Nhân vật", thoat(du.tenNhanVat || "—")],
        ["Mẫu", `Tri Ân · ${du.boCuc === "NUA_MAN" ? "Nửa màn" : "Full màn"}`],
        ["Độ dài", nhan((e) => `${s1(SV().tongThoiLuong(e))} giây`)],
        ["Đoạn / nối", nhan((e) => `${e.doan.length} / ${e.chuyen.length}`)],
        ["Hiệu ứng", nhan((e) => String(e.camera.length))],
        ["Lớp phủ", nhan((e) => String(e.push.length))],
        ["Khung xuất", "1080×1920 · 30 khung/giây"],
      ]) +
      nhom(
        "Tuỳ chọn",
        cong("Nhãn “AI” góc trên trái", { doc: (e) => e.nhanAi, ghi: (x, b) => void (x.nhanAi = b) }, "(nên bật)") +
          cong("Lọc màu rực (Pure Joy)", { doc: (e) => e.locMau, ghi: (x, b) => void (x.locMau = b) }) +
          cong(`Âm hiệu ứng${du.sfx?.length ? ` (${thoat(du.sfx.map((s) => s.ten).join(", "))})` : ""}`, { doc: (e) => e.sfx, ghi: (x, b) => void (x.sfx = b) })
      ) +
      goiY("Bấm một clip, chuyển cảnh, hiệu ứng, lớp phủ, nhạc hay phần kết trên dòng thời gian — hoặc chữ / khung trên khung xem — để chỉnh ở đây.") +
      `<div class="vu-tt-phim">
        <div class="vu-sua-nhom-ten">Phím tắt</div>
        <div><kbd>Space</kbd> phát / dừng</div>
        <div><kbd>Ctrl/⌘</kbd>+<kbd>B</kbd> tách clip tại đầu đọc</div>
        <div><kbd>Delete</kbd> xoá thứ đang chọn · <kbd>Esc</kbd> bỏ chọn</div>
        <div><kbd>Ctrl/⌘</kbd>+<kbd>Z</kbd> / <kbd>Y</kbd> hoàn tác / làm lại</div>
        <div><kbd>←</kbd> <kbd>→</kbd> lùi / tới 1 khung (<kbd>Shift</kbd>: 1 giây)</div>
        <div><kbd>Ctrl/⌘</kbd>+<kbd>S</kbd> lưu · <kbd>Ctrl/⌘</kbd>+lăn chuột: phóng dòng thời gian</div>
      </div>` +
      (vs.dangTaoThem() ? goiY("AI đang tạo thêm cảnh — sửa lúc này sẽ bị thay bằng bản trên máy chủ khi xong.") : "")
    );
  }

  function bangDoan(i) {
    const { vs, e, du, S } = ctx();
    const d = e.doan[i];
    const c = du.clip?.[d.clip];
    const them = d.clip.startsWith("them");
    const MIN = S.DOAN_MIN;
    const giayClip = c?.giay ?? d.den;
    const mocI = (x) => S.mocCacDoan(x)[i];
    const cuoiI = (x) => (i === x.doan.length - 1 ? S.mocKet(x) : S.mocCacDoan(x)[i + 1]);
    return (
      dau(`🎬 ${thoat(c?.ten || (them ? "Cảnh AI thêm" : "Cảnh"))}`, `· đoạn ${i + 1}/${e.doan.length}`) +
      (them ? goiY("Cảnh do AI tạo thêm trong trình sửa.") : "") +
      truot("Cắt đầu", {
        doc: (x) => x.doan[i]?.tu ?? 0,
        min: () => 0,
        max: (x) => Math.max(0, (x.doan[i]?.den ?? MIN) - MIN),
        buoc: 0.01,
        hien: (v) => `${s2(v)}s`,
        ghi: (x, v) => void (x.doan[i].tu = tron2(kep(v, 0, x.doan[i].den - MIN))),
        sau: () => vs.tua(mocI(vs.edit) + 0.01),
      }) +
      truot("Cắt cuối", {
        doc: (x) => x.doan[i]?.den ?? 0,
        min: (x) => Math.min(giayClip, (x.doan[i]?.tu ?? 0) + MIN),
        max: () => giayClip,
        buoc: 0.01,
        hien: (v) => `${s2(v)}s`,
        ghi: (x, v) => void (x.doan[i].den = tron2(kep(v, x.doan[i].tu + MIN, giayClip))),
        sau: () => {
          const x = vs.edit;
          const y = x.doan[i];
          vs.tua(mocI(x) + (y.den - y.tu) - 0.05);
        },
      }) +
      bang([
        ["Dài", dongChu((x) => `${s2((x.doan[i]?.den ?? 0) - (x.doan[i]?.tu ?? 0))} giây`)],
        ["Cảnh gốc", `${s2(giayClip)} giây`],
        ["Trên video", dongChu((x) => (x.doan[i] ? `${s2(mocI(x))}s → ${s2(cuoiI(x))}s` : "—"))],
      ]) +
      hangNut(
        nut("✂ Tách", () => (vs.dung(), vs.tach()), { title: "Tách tại đầu đọc (Ctrl/⌘+B)" }),
        nut("⧉ Nhân bản", () => vs.nhanBanDoan(i), { tat: (x) => x.doan.length >= 12 }),
        nut("🗑 Xoá", () => vs.xoaDoan(i), { nguy: true, tat: (x) => x.doan.length < 2 })
      ) +
      hangNut(
        nut("◀ Dời trước", () => doiCho(i, i - 1), { tat: () => i === 0 }),
        nut("Dời sau ▶", () => doiCho(i, i + 1), { tat: (x) => i >= x.doan.length - 1 }),
        nut("▶ Xem đoạn", () => xemThu(mocI(vs.edit)))
      ) +
      hangNut(
        i > 0 && nut("⧓ Chuyển cảnh trước", () => vs.chonMuc({ loai: "chuyen", chiSo: i - 1 })),
        i < e.chuyen.length ? nut("⧓ Chuyển cảnh sau", () => vs.chonMuc({ loai: "chuyen", chiSo: i })) : nut("⧓ Chuyển vào kết", () => vs.chonMuc({ loai: "chuyen-ket" })),
        nut("✚ Cảnh AI sau", () => moTaoThem("clip"), { lop: "vang" })
      ) +
      goiY("Kéo hai mép clip trên dòng thời gian để cắt; kéo thân clip để đổi chỗ.")
    );
  }
  function doiCho(i, j) {
    const vs = p.vs;
    if (j < 0 || j >= vs.edit.doan.length) return;
    const ok = vs.doi((x) => {
      const [d] = x.doan.splice(i, 1);
      x.doan.splice(j, 0, d);
    });
    if (ok) vs.chonMuc({ loai: "doan", chiSo: j });
  }

  function datChuyen(i, kieu) {
    const { vs, S } = ctx();
    const cu = vs.edit.chuyen[i];
    const giay = cu && cu.kieu === kieu ? cu.giay : S.CHUYEN_CANH[kieu].giay;
    if (vs.doi((x) => void (x.chuyen[i] = S.taoChuyen(kieu, Math.min(giay, S.giayToiDa(x, i)))))) xemThu(S.mocCacDoan(vs.edit)[i + 1] - 0.6);
  }
  function datChuyenKet(kieu) {
    const { vs, S } = ctx();
    if (vs.doi((x) => void ((x.ket.chuyen = kieu), (x.ket.giayChuyen = tron2(Math.min(S.CHUYEN_KET[kieu].giay, S.giayToiDaKet(x)))))))
      xemThu(S.mocKet(vs.edit) - 0.8);
  }
  function truotChuyen(i) {
    const { S } = ctx();
    return truot("Thời lượng", {
      doc: (x) => S.giayChuyen(x.chuyen[i]),
      min: () => S.GIAY_CHUYEN_MIN,
      max: (x) => (x.chuyen[i] ? S.giayToiDa(x, i) : S.GIAY_CHUYEN_MAX),
      buoc: 0.05,
      tat: (x) => x.chuyen[i]?.kieu === "cat",
      hien: (v, x) => (x.chuyen[i]?.kieu === "cat" ? "—" : `${s2(v)}s`),
      ghi: (x, v) => {
        if (x.chuyen[i].kieu === "cat") return;
        x.chuyen[i].giay = tron2(kep(v, S.GIAY_CHUYEN_MIN, S.giayToiDa(x, i)));
      },
    });
  }
  function truotChuyenKet() {
    const { S } = ctx();
    return truot("Thời lượng", {
      doc: (x) => S.giayChuyenKet(x),
      min: () => S.GIAY_CHUYEN_MIN,
      max: (x) => S.giayToiDaKet(x),
      buoc: 0.05,
      hien: (v) => `${s2(v)}s`,
      ghi: (x, v) => void (x.ket.giayChuyen = tron2(kep(v, S.GIAY_CHUYEN_MIN, S.giayToiDaKet(x)))),
    });
  }

  // "Để máy chọn điểm này": chọn lại riêng điểm nối i bằng bộ luật chon-chuyen.ts (các điểm khác giữ nguyên).
  let lanMay = 0;
  function mayChonDiem(i) {
    const { vs, e, S } = ctx();
    if (typeof S.chonChuyenCanh !== "function" || !e.chuyen[i]) return;
    const goc = typeof S.hatTu === "function" ? S.hatTu(String(vs.du?.id || "")) : 0;
    const cu = e.chuyen[i];
    // Điểm đang do máy chọn → "phương án khác": thử hạt kế tiếp tới khi ra kiểu khác (tối đa 8 lần).
    let moi = null;
    try {
      for (let lan = 0; lan < 8; lan++) {
        const hat = goc + (cu.tuDong ? ++lanMay : lan);
        const kq = S.chonChuyenCanh({ doan: e.doan, chuyenCu: e.chuyen, phanTich: vs.du?.phanTich || null, beats: e.beats || [], ketGiay: S.giayChuyenKet(e), hat, chiChon: [i], giuDoan: true });
        moi = kq.chuyen[i] || null;
        if (!cu.tuDong || !moi || moi.kieu !== cu.kieu) break;
      }
    } catch (err) {
      console.warn("[vu-tt] máy chọn chuyển cảnh", err);
      return vs.thongBao?.("Không tự chọn được chuyển cảnh.", true);
    }
    if (!moi) return;
    if (cu.tuDong && moi.kieu === cu.kieu) return vs.thongBao?.("Máy không còn phương án khác cho điểm nối này.");
    if (vs.doi((x) => void (x.chuyen[i] = { ...moi }))) {
      vs.thongBao?.(`✨ ${moi.lyDo || S.CHUYEN_CANH[moi.kieu]?.ten || moi.kieu}`);
      xemThu(S.mocCacDoan(vs.edit)[i + 1] - 0.6);
    }
  }

  function bangChuyen(i) {
    const { vs, e, S } = ctx();
    const c = e.chuyen[i];
    const cat = c.kieu === "cat";
    const coMay = typeof S.chonChuyenCanh === "function";
    const nhomChuyen = Object.entries(S.NHOM_CHUYEN)
      .map(([ma, ten]) => {
        const ds = Object.entries(S.CHUYEN_CANH)
          .filter(([, v]) => v.nhom === ma)
          .map(([k, v]) => ({ gt: k, ten: v.ten, title: k === "cat" ? "Cắt thẳng — tức thì" : `${v.ten} · mặc định ${s1(v.giay)}s` }));
        return nhom(ten, chip(ds, (x) => x.chuyen[i]?.kieu, (k) => datChuyen(i, k)));
      })
      .join("");
    return (
      dau(`${c.tuDong ? "✨" : "⧓"} ${thoat(S.CHUYEN_CANH[c.kieu]?.ten || c.kieu)}`, `· nối ${i + 1} → ${i + 2}`) +
      (c.tuDong
        ? `<p class="vu-tt-ly-do">${dongChu((x) => `Máy chọn: ${x.chuyen[i]?.lyDo || "theo nội dung cảnh"}`)}</p>`
        : `<p class="vu-tt-ly-do khach">Bạn tự chọn kiểu này.</p>`) +
      (cat ? "" : oXem({ loai: "chuyen", kieu: c.kieu, giay: Math.max(0.3, S.giayChuyen(c)) })) +
      truotChuyen(i) +
      hangNut(
        nut("▶ Xem thử", () => xemThu(S.mocCacDoan(vs.edit)[i + 1] - 0.6)),
        e.chuyen.length > 1 &&
          nut("Áp cho mọi điểm nối", () => {
            const c0 = vs.edit.chuyen[i];
            vs.doi((x) => void (x.chuyen = x.chuyen.map((_, j) => S.taoChuyen(c0.kieu, Math.min(c0.giay, S.giayToiDa(x, j))))));
          }),
        !cat && nut("Bỏ chuyển cảnh", () => vs.doi((x) => void (x.chuyen[i] = S.taoChuyen("cat"))), { nguy: true })
      ) +
      (coMay
        ? hangNut(
            nut(c.tuDong ? "✨ Máy chọn phương án khác" : "✨ Để máy chọn điểm này", () => mayChonDiem(i), {
              lop: "vang",
              title: "Chọn theo kịch bản, cỡ cảnh và nhịp nhạc — có thể là cắt thẳng",
            })
          )
        : "") +
      nhomChuyen +
      goiY("Trên dòng thời gian: kéo mép trái khối chuyển cảnh để đổi thời lượng.")
    );
  }

  function bangChuyenKet() {
    const { vs, e, S, dKet } = ctx();
    const ds = Object.entries(S.CHUYEN_KET).map(([k, v]) => ({ gt: k, ten: v.ten }));
    return (
      dau("⧓ Chuyển vào phần kết", `· ${thoat(S.CHUYEN_KET[e.ket.chuyen]?.ten || "")}`) +
      oXem({ loai: "chuyen", kieu: e.ket.chuyen, giay: Math.max(0.3, dKet) }) +
      nhom("Kiểu", chip(ds, (x) => x.ket.chuyen, datChuyenKet)) +
      truotChuyenKet() +
      hangNut(nut("▶ Xem thử", () => xemThu(S.mocKet(vs.edit) - 0.8)), nut("★ Phần kết", () => vs.chonMuc({ loai: "ket" }))) +
      goiY("Chuyển từ cảnh AI sang phần kết vinh danh. Kéo mép trái khối trên rãnh Chuyển cũng đổi được thời lượng.")
    );
  }

  function bangHieuUng(i) {
    const { vs, e, S } = ctx();
    const c = e.camera[i];
    const loai = S.CAMERA[c.kieu];
    const ds = Object.entries(S.CAMERA).map(([k, v]) => ({ gt: k, ten: v.ten, nhom: S.NHOM_HIEU_UNG[v.nhom] || "" }));
    const cham = `<span class="vu-tt-cham" style="background:${MAU_NHOM[loai?.nhom] || MAU_NHOM.camera}"></span>`;
    return (
      dau(thoat(loai?.ten || c.kieu), `· ${loai?.lien ? "liên tục" : "một nhịp"}`, cham) +
      oXem({ loai: "hieu-ung", kieu: c.kieu }) +
      oChon("Kiểu", ds, {
        doc: (x) => x.camera[i]?.kieu,
        ghi: (x, k) => {
          x.camera[i].kieu = k;
          delete x.camera[i].cuong; // về cường độ mặc định của kiểu mới
        },
        sau: () => xemThu((vs.edit.camera[i]?.luc ?? 0) - 0.3),
      }) +
      truot("Bắt đầu", {
        doc: (x) => x.camera[i]?.luc ?? 0,
        min: () => 0,
        max: (x) => Math.max(0, S.mocKet(x) - 0.2),
        buoc: 0.05,
        hien: (v) => `${s2(v)}s`,
        ghi: (x, v) => void (x.camera[i].luc = tron2(kep(v, 0, Math.max(0, S.mocKet(x) - 0.2)))),
        sau: (v) => vs.tua(v),
      }) +
      truot("Thời lượng", {
        doc: (x) => (x.camera[i] ? S.daiCamera(x.camera[i]) : 0.15),
        min: () => 0.15,
        max: (x) => Math.min(30, Math.max(0.15, S.mocKet(x) - (x.camera[i]?.luc ?? 0))),
        buoc: 0.05,
        hien: (v) => `${s2(v)}s`,
        ghi: (x, v) => void (x.camera[i].dai = tron2(kep(v, 0.15, Math.min(30, Math.max(0.15, S.mocKet(x) - x.camera[i].luc))))),
      }) +
      truot("Cường độ", {
        doc: (x) => (x.camera[i] ? S.cuongCamera(x.camera[i]) : 0),
        min: () => 0,
        max: () => 1,
        buoc: 0.01,
        hien: (v) => `${Math.round(v * 100)}`,
        ghi: (x, v) => void (x.camera[i].cuong = tron2(kep(v, 0, 1))),
      }) +
      hangNut(
        nut("▶ Xem", () => xemThu((vs.edit.camera[i]?.luc ?? 0) - 0.3)),
        nut("⧉ Nhân bản", () => FX.vuSuaDongThoiGian?.nhanBanChon?.(), { tat: (x) => x.camera.length >= 60 }),
        nut("🗑 Xoá", () => vs.xoaChon(), { nguy: true })
      ) +
      goiY("Thêm hiệu ứng khác ở thư viện “Hiệu ứng” bên trái. Trên dòng thời gian: kéo thân khối để dời, kéo mép phải để đổi độ dài.")
    );
  }

  function bangPush(i) {
    const { vs, e, du, S } = ctx();
    const q = e.push[i];
    const a = du.push.find((y) => y.key === q.key);
    const giayGoc = a?.giay ?? 1;
    return (
      dau(`⬆ ${thoat(a?.ten || "Lớp phủ")}`) +
      (a?.url ? `<div class="vu-tt-xem vu-o-co"><video src="${thoat(a.url)}" muted loop autoplay playsinline preload="metadata"></video></div>` : "") +
      truot("Bắt đầu", {
        doc: (x) => x.push[i]?.luc ?? 0,
        min: () => 0,
        max: (x) => Math.max(0, S.tongThoiLuong(x) - 0.3),
        buoc: 0.05,
        hien: (v) => `${s2(v)}s`,
        ghi: (x, v) => void (x.push[i].luc = tron2(kep(v, 0, Math.max(0, S.tongThoiLuong(x) - 0.3)))),
        sau: (v) => vs.tua(v),
      }) +
      truot("Thời lượng", {
        doc: (x) => x.push[i]?.dai ?? giayGoc,
        min: () => 0.2,
        max: () => 10,
        buoc: 0.05,
        hien: (v) => `${s2(v)}s`,
        ghi: (x, v) => void (x.push[i].dai = tron2(kep(v, 0.2, 10))),
      }) +
      hangNut(
        nut("▶ Xem", () => xemThu((vs.edit.push[i]?.luc ?? 0) - 0.5)),
        nut("⧉ Nhân bản", () => FX.vuSuaDongThoiGian?.nhanBanChon?.(), { tat: (x) => x.push.length >= 20 }),
        nut("🗑 Xoá", () => vs.xoaChon(), { nguy: true })
      ) +
      goiY(`Tệp gốc dài ${s2(giayGoc)}s — kéo dài hơn sẽ tự lặp.`)
    );
  }

  // ---- chữ tên + khung ----
  const suaChu = (fn) => (x) => {
    x.chu = { ...(x.chu ?? p.vs.chuHt()) };
    fn(x.chu, x);
  };
  const suaKhung = (fn) => (x) => {
    x.khung = { ...(x.khung ?? p.vs.khungHt()) };
    fn(x.khung, x);
  };
  const cumKieu = () => SV().kieuCum(p.vs.du?.boCuc || "KIN_MAN", !!p.vs.du?.cum);
  // Dừng ở giữa phần kết (sau chuyển vào kết) để thấy cụm vinh danh — như xemPhanKet của web.
  function xemPhanKet() {
    const vs = p.vs;
    const S = SV();
    const x = vs.edit;
    vs.dung();
    vs.tua(Math.min(S.tongThoiLuong(x) - 0.05, S.mocKet(x) + S.giayChuyenKet(x) + 0.6));
  }

  function bangChu() {
    const { vs, S } = ctx();
    const ht = vs.chuHt();
    const kieu = Object.entries(S.KIEU_CHU).map(([k, v]) => ({ gt: k, ten: v.ten }));
    const phong = Object.entries(S.PHONG_CHU).map(([k, v]) => ({ gt: k, ten: v.ten }));
    const docChu = (x, k) => (x.chu ?? vs.chuHt())?.[k];
    return (
      dau("Aa Chữ tên", ht?.bat ? "" : "· đang ẩn") +
      cong("Hiện chữ tên ở phần kết", { doc: (x) => !!docChu(x, "bat"), ghi: (x, b) => suaChu((c) => void (c.bat = b))(x) }) +
      // toiDa đếm đơn vị UTF-16 (emoji dài 2–11 đơn vị); cắt 60 ký tự thật bằng catKyTu (ten-hien-thi.ts).
      oChu("Nội dung", {
        doc: (x) => docChu(x, "noiDung") || "",
        ghi: (x, s) => suaChu((c) => void (c.noiDung = typeof S.catKyTu === "function" ? S.catKyTu(String(s), 60) : String(s).slice(0, 60)))(x),
        toiDa: 160,
      }) +
      oChon("Kiểu chữ", kieu, {
        doc: (x) => docChu(x, "kieu"),
        ghi: (x, k) =>
          suaChu((c) => {
            const kc = S.KIEU_CHU[k];
            if (kc) Object.assign(c, { kieu: k, font: kc.font, mau1: kc.mau1, mau2: kc.mau2, vien: kc.vien, bat: true });
          })(x),
      }) +
      oChon("Phông", phong, { doc: (x) => docChu(x, "font"), ghi: (x, f) => suaChu((c) => void (c.font = f))(x) }) +
      truot("Cỡ chữ", {
        doc: (x) => docChu(x, "co") ?? 1,
        min: () => 0.3,
        max: () => 2.5,
        buoc: 0.02,
        hien: phanTram,
        ghi: (x, v) => suaChu((c) => void (c.co = tron2(kep(v, 0.3, 2.5))))(x),
      }) +
      truot("Ngang", {
        doc: (x) => docChu(x, "x") ?? 0.5,
        min: () => 0,
        max: () => 1,
        buoc: 0.005,
        hien: phanTram,
        ghi: (x, v) => suaChu((c) => void (c.x = Math.round(kep(v, 0, 1) * 1000) / 1000))(x),
      }) +
      truot("Dọc", {
        doc: (x) => docChu(x, "y") ?? 0.5,
        min: () => 0,
        max: () => 1,
        buoc: 0.005,
        hien: phanTram,
        ghi: (x, v) => suaChu((c) => void (c.y = Math.round(kep(v, 0, 1) * 1000) / 1000))(x),
      }) +
      nhom(
        "Màu",
        `<div class="vu-tt-mau-hang">${oMau("Màu trên", { doc: (x) => docChu(x, "mau1"), ghi: (x, m) => suaChu((c) => void (c.mau1 = m))(x) })}${oMau("Màu dưới", {
          doc: (x) => docChu(x, "mau2"),
          ghi: (x, m) => suaChu((c) => void (c.mau2 = m))(x),
        })}${oMau("Viền", { doc: (x) => docChu(x, "vien"), ghi: (x, m) => suaChu((c) => void (c.vien = m))(x) })}</div>
        <div class="vu-sua-mau-o vu-tt-nhanh">${MAU_NHANH.map((m) => {
          const id = idMoi();
          p.hd.set(id, { lam: () => vs.doi(suaChu((c) => void ((c.mau1 = m), (c.mau2 = m)))) });
          return `<button type="button" data-hd="${id}" style="background:${m}" title="Màu ${m}" aria-label="Màu ${m}"></button>`;
        }).join("")}</div>`
      ) +
      hangNut(
        nut("↺ Về chỗ cũ", () => {
          // Có khung xuất (2/3 · Nửa màn) thì "chỗ cũ" là ngay dưới khung đang đặt, không phải 0,42 của Toàn màn.
          const ky = vs.edit?.xuat && typeof vs.khungHt === "function" ? vs.khungHt()?.y : undefined;
          const md = S.chuMacDinh(cumKieu(), "", undefined, ky);
          vs.doi(suaChu((c) => void Object.assign(c, { x: md.x, y: md.y, co: md.co })));
        }),
        nut("▶ Xem phần kết", xemPhanKet),
        nut("▣ Khung", () => vs.chonMuc({ loai: "khung" }))
      ) +
      goiY("Kéo chữ trực tiếp trên khung xem để dời. Thêm kiểu chữ có ô xem ở thư viện “Chữ & khung”.")
    );
  }

  function chonKhung(nguon, mauId) {
    const vs = p.vs;
    vs.doi((x) => {
      const k = { ...(x.khung ?? vs.khungHt()), nguon };
      if (mauId) k.mauId = mauId;
      else delete k.mauId;
      x.khung = k;
      // Khung thư viện không có chữ → bật chữ tuỳ biến cho tên hiện ra (như web).
      if (nguon === "mau" && !x.chu?.bat) x.chu = { ...(x.chu ?? vs.chuHt()), bat: true };
    });
  }

  function bangKhung() {
    const { vs, du, S } = ctx();
    const ht = vs.khungHt();
    const o = (nhan, anh, dang, lam) => {
      const id = idMoi();
      p.hd.set(id, { lam });
      return `<button type="button" class="vu-sua-o-chon${dang ? " dang" : ""}" aria-pressed="${dang}" data-hd="${id}" title="${thoat(nhan)}">
        <span class="vu-sua-o-hinh vuong vu-o-co">${anh ? `<img src="${thoat(anh)}" alt="" style="object-fit:contain">` : `<span class="vu-tt-khong">⊘</span>`}</span>
        <span class="vu-tt-o-ten">${thoat(nhan)}</span></button>`;
    };
    const ds = [
      o(du.cum ? "Khung của mẫu" : "Khung AI", du.cum || du.khung || null, ht.nguon === "mac-dinh", () => chonKhung("mac-dinh")),
      o("Không khung", null, ht.nguon === "khong", () => chonKhung("khong")),
      ...(du.thuVienKhung || []).map((k) => o(k.ten, k.url, ht.nguon === "mau" && ht.mauId === k.id, () => chonKhung("mau", k.id))),
    ];
    const docK = (x, k) => (x.khung ?? vs.khungHt())?.[k];
    return (
      dau("▣ Khung vinh danh") +
      nhom("Nguồn khung", `<div class="vu-sua-luoi">${ds.join("")}</div>`) +
      truot("Cỡ khung", {
        doc: (x) => docK(x, "co") ?? 1,
        min: () => 0.4,
        max: () => 1.8,
        buoc: 0.02,
        hien: phanTram,
        tat: (x) => docK(x, "nguon") === "khong",
        ghi: (x, v) => suaKhung((k) => void (k.co = tron2(kep(v, 0.4, 1.8))))(x),
      }) +
      // Khung + ảnh đại diện luôn ở giữa theo chiều ngang — chỉ chỉnh lên / xuống (bo-cuc-xuat.ts doiCumY, chữ dời theo).
      truot("Lên / xuống", {
        doc: (x) => docK(x, "y") ?? 0.5,
        min: () => 0,
        max: () => 1,
        buoc: 0.005,
        hien: phanTram,
        tat: (x) => docK(x, "nguon") === "khong",
        ghi: (x, v) => {
          const y = Math.round(kep(v, 0, 1) * 1000) / 1000;
          if (typeof S.doiCumY === "function") S.doiCumY(x, y, cumKieu());
          else suaKhung((k) => void Object.assign(k, { x: 0.5, y }))(x);
        },
      }) +
      hangNut(
        nut("↺ Về chỗ cũ", () => {
          const md = S.khungMacDinh(cumKieu());
          const kx = typeof S.xuatHt === "function" ? S.xuatHt(vs.edit, du.boCuc || "KIN_MAN").kieu : undefined;
          const y = typeof S.cumYMacDinh === "function" && vs.edit.xuat ? S.cumYMacDinh(cumKieu(), kx) : md.y;
          vs.doi((x) => {
            suaKhung((k) => void Object.assign(k, { x: 0.5, co: 1 }))(x);
            if (typeof S.doiCumY === "function") S.doiCumY(x, y, cumKieu());
            else suaKhung((k) => void (k.y = y))(x);
          });
        }),
        nut("▶ Xem phần kết", xemPhanKet),
        nut("Aa Chữ tên", () => vs.chonMuc({ loai: "chu" }))
      ) +
      (du.taoThem?.giaKhung !== null && du.taoThem?.giaKhung !== undefined
        ? hangNut(nut("✚ Khung AI mới", () => moTaoThem("khung"), { lop: "vang", title: "Vẽ lại khung vinh danh bằng AI (tốn KC — xem giá ở thư viện)" }))
        : "") +
      goiY(
        (du.thuVienKhung?.length ? "Khung thư viện tự ghép ảnh đại diện vào ô tròn; tên vẽ bằng chữ tuỳ biến. " : "") +
          "Kéo khung trực tiếp trên khung xem để dời."
      )
    );
  }

  function bangKet() {
    const { vs, du, S } = ctx();
    const ds = Object.entries(S.CHUYEN_KET).map(([k, v]) => ({ gt: k, ten: v.ten }));
    return (
      dau("★ Phần kết vinh danh") +
      truot("Dài", {
        doc: (x) => x.ket.giay,
        min: () => 4,
        max: () => 12,
        buoc: 0.5,
        hien: (v) => `${s1(v)}s`,
        ghi: (x, v) => void (x.ket.giay = Math.round(Math.max(4, Math.min(v, 12, 30 - S.mocKet(x))) * 10) / 10),
      }) +
      nhom("Chuyển vào phần kết", chip(ds, (x) => x.ket.chuyen, datChuyenKet) + truotChuyenKet()) +
      cong("Lọc màu rực (Pure Joy)", { doc: (x) => x.locMau, ghi: (x, b) => void (x.locMau = b) }) +
      hangNut(
        nut("▶ Xem phần kết", () => xemThu(S.mocKet(vs.edit) - 0.8)),
        nut("Aa Chữ tên", () => vs.chonMuc({ loai: "chu" })),
        nut("▣ Khung", () => vs.chonMuc({ loai: "khung" }))
      ) +
      hangNut(
        nut("↻ Làm lại đoạn kết bằng AI", () => moTaoThem("ket"), { lop: "vang" }),
        du.taoThem?.giaKhung !== null && du.taoThem?.giaKhung !== undefined && nut("✎ Sửa khung bằng AI", () => moTaoThem("khung"), { lop: "vang" })
      ) +
      goiY("Kéo mép phải khối Kết trên dòng thời gian để đổi độ dài (tổng video tối đa 30 giây).")
    );
  }

  function bangNhac() {
    const { vs, e, du } = ctx();
    const N = FX.vuSuaNhac;
    const ng = typeof N?.nguonDangDung === "function" ? N.nguonDangDung(du, e) : null;
    const dungRieng = ng ? ng.loai === "rieng" : !!e.nhac.key && du.nhacRieng?.key === e.nhac.key;
    const o = (chon, ten, phu, lam) => {
      const id = idMoi();
      p.hd.set(id, { lam });
      return `<button type="button" class="vu-tt-nhac${chon ? " dang" : ""}" aria-pressed="${chon}" data-hd="${id}">
        <span aria-hidden="true">♪</span><span class="vu-tt-nhac-chu"><b>${thoat(ten)}</b><small>${thoat(phu)}</small></span>${chon ? `<em>Đang dùng</em>` : ""}</button>`;
    };
    // Đổi nguồn = bỏ đoạn cắt / fade của bài cũ (thuộc về bài đó).
    const doiNguon = (moi) => {
      N?.dungNghe?.();
      return vs.doi((x) => void (x.nhac = { bat: true, amLuong: x.nhac.amLuong, ...moi }));
    };
    const nguon = [
      du.nhac &&
        o(ng ? ng.loai === "mau-video" : !dungRieng, "Nhạc của mẫu video", "Đi kèm mẫu Tri Ân", () => {
          if (doiNguon({})) {
            if (Array.isArray(du.beatsMau) && du.beatsMau.length) vs.datBeats(du.beatsMau);
            else setTimeout(() => doLaiBeat(), 0);
          }
        }),
      du.nhacRieng &&
        o(dungRieng, du.nhacRieng.ten || "Nhạc của bạn", "Nhạc bạn đã chèn", () => {
          if (doiNguon({ key: du.nhacRieng.key, ten: String(du.nhacRieng.ten || "Nhạc của bạn").slice(0, 120) })) setTimeout(() => doLaiBeat(), 0);
        }),
      ...(Array.isArray(du.nhacMau) ? du.nhacMau : []).map((m) =>
        o(ng?.loai === "mau" && ng.key === m.key, m.ten, `Nhạc mẫu không bản quyền · ${m.moTa}`, () => {
          if (doiNguon({ key: m.key, ten: m.ten })) setTimeout(() => doLaiBeat(), 0);
        }),
      ),
    ].filter(Boolean);
    const coNhac = !!ng || !!(du.nhac || dungRieng);
    const moTaDoan = (x) => (typeof N?.moTa === "function" ? N.moTa(x) : null) || "Cả bài, lặp lại tới hết video";
    return (
      dau("♪ Âm thanh") +
      (nguon.length ? nhom("Nhạc nền", nguon.join("")) : "") +
      hangNut(
        coNhac && typeof N?.moCat === "function" && nut("✂ Cắt nhạc", () => N.moCat(vs), { lop: "vang", title: "Chọn đoạn nhạc, fade vào / ra, khớp độ dài video" }),
        nut(du.nhacRieng ? "⬆ Đổi nhạc khác…" : "⬆ Chèn nhạc từ máy…", () => moThuVien("am") || vs.thongBao("Chèn nhạc ở thư viện “Âm thanh” bên trái."))
      ) +
      (coNhac
        ? dongChu(moTaDoan, "p", "vu-tt-nhac-doan") +
          cong("Bật nhạc", { doc: (x) => x.nhac.bat, ghi: (x, b) => void (x.nhac.bat = b) }) +
          truot("Âm lượng", {
            doc: (x) => x.nhac.amLuong,
            min: () => 0,
            max: () => 1,
            buoc: 0.05,
            hien: phanTram,
            tat: (x) => !x.nhac.bat,
            ghi: (x, v) => void (x.nhac.amLuong = tron2(kep(v, 0, 1))),
          }) +
          bang([["Beat", dongChu((x) => (p?.cho?.beat ? "Đang dò beat…" : `${(x.beats || []).filter((b) => b <= SV().tongThoiLuong(x)).length} vạch trên rãnh Âm thanh`))]])
        : goiY("Mẫu này chưa có nhạc — thả tệp nhạc của bạn hoặc chọn nhạc mẫu ở thư viện “Âm thanh”.")) +
      nhom(
        "Tiếng clip",
        cong("🔊 Tiếng clip AI", { doc: (x) => !!x.tiengClip?.bat, ghi: (x, b) => void (x.tiengClip = { bat: b, amLuong: x.tiengClip?.amLuong ?? 0.9 }) }) +
          truot("Âm lượng clip", {
            doc: (x) => x.tiengClip?.amLuong ?? 0.9,
            min: () => 0,
            max: () => 1,
            buoc: 0.05,
            hien: phanTram,
            tat: (x) => !x.tiengClip?.bat,
            ghi: (x, v) => void (x.tiengClip = { bat: x.tiengClip?.bat ?? true, amLuong: tron2(kep(v, 0, 1)) }),
          }) +
          goiY(du.amThanhAi ? "Âm thanh hiệu ứng AI tạo kèm clip (không nhạc nền)." : "Dự án không tích âm thanh AI — clip có thể im lặng.")
      ) +
      cong(`Âm hiệu ứng${du.sfx?.length ? ` (${thoat(du.sfx.map((s) => s.ten).join(", "))})` : ""}`, { doc: (x) => x.sfx, ghi: (x, b) => void (x.sfx = b) }) +
      goiY("Chỉ dùng nhạc bạn có quyền sử dụng — video xuất ra sẽ phát công khai trên live.")
    );
  }

  // Dò lại beat theo bài đang dùng + điểm bắt đầu (beat theo dòng thời gian video).
  async function doLaiBeat() {
    const cur = p;
    if (!cur) return;
    const S = SV();
    if (typeof S?.doBeat !== "function" || typeof S?.beatTheoVideo !== "function") return;
    cur.cho.beat = true;
    hen();
    try {
      // Giải mã đúng bài đang dùng (vu-sua-nhac.js biết cả nhạc mẫu đợt 3); thiếu thì lấy bài của máy xem.
      const N = FX.vuSuaNhac;
      const url = typeof N?.urlDangDung === "function" ? N.urlDangDung(cur.vs.du, cur.vs.edit) : null;
      const buf = url && typeof N?.giaiMa === "function" ? await N.giaiMa(url) : await FX.vuSuaXem?.choNhac?.();
      if (!buf || p !== cur || !cur.vs.edit) return;
      let bai = beatCua.get(buf);
      if (!bai) {
        bai = S.doBeat(buf);
        beatCua.set(buf, bai);
      }
      cur.vs.datBeats(S.beatTheoVideo(bai, cur.vs.edit.nhac.tu ?? 0));
    } catch (e) {
      console.warn("[vu-tt] dò beat", e);
    } finally {
      cur.cho.beat = false;
      if (p === cur) hen();
    }
  }

  // ======================================================================
  // Dựng / cập nhật
  // ======================================================================
  function dungXemThu() {
    p.dungXem?.();
    p.dungXem = null;
    const cv = p.than.querySelector(".vu-tt-xem canvas");
    if (!cv || !p.xem || typeof SV()?.xemThuPreset !== "function") return;
    try {
      p.dungXem = SV().xemThuPreset(cv, p.xem, [null, null], true);
    } catch (e) {
      console.warn("[vu-tt] xem thử", e);
    }
  }

  function ve() {
    if (!p) return;
    const vs = p.vs;
    // Ô gõ / thanh trượt đang chỉnh dở bị gỡ khỏi DOM thì không có "change": chốt bước lịch sử trước.
    if (p.dangChinh) {
      p.dangChinh = false;
      vs.chotTam();
    }
    p.dungXem?.();
    p.dungXem = null;
    p.truong.clear();
    p.hd.clear();
    p.dongChu.clear();
    p.xem = null;
    if (!vs.edit || !vs.du || !SV()) {
      p.khoa = "trong";
      p.than.innerHTML = `<div class="vu-sua-trong"><span>Đang nạp…</span></div>`;
      return;
    }
    p.khoa = khoaBang();
    const c = vs.chon;
    const e = vs.edit;
    const i = c?.chiSo;
    let html;
    try {
      if (c?.loai === "doan" && e.doan[i]) html = bangDoan(i);
      else if (c?.loai === "chuyen" && e.chuyen[i]) html = bangChuyen(i);
      else if (c?.loai === "chuyen-ket") html = bangChuyenKet();
      else if (c?.loai === "hieu-ung" && e.camera[i]) html = bangHieuUng(i);
      else if (c?.loai === "push" && e.push[i]) html = bangPush(i);
      else if (c?.loai === "chu") html = bangChu();
      else if (c?.loai === "khung") html = bangKhung();
      else if (c?.loai === "ket") html = bangKet();
      else if (c?.loai === "nhac") html = bangNhac();
      else if (c?.loai === "xuat") html = `<div class="vu-tt-bo-cuc" data-bo-cuc></div>`;
      else html = bangDuAn();
    } catch (err) {
      console.warn("[vu-tt] dựng bảng", err);
      html = `<div class="vu-sua-trong"><b>Thuộc tính</b><span>Không hiện được: ${thoat(err?.message || "lỗi không rõ")}</span></div>`;
    }
    const cuon = p.than.scrollTop;
    p.than.innerHTML = html;
    if (c?.loai === "xuat") {
      // Móc gói Khung xuất: bản rút gọn kiểu / vị trí / mờ viền do vu-sua-bo-cuc.js vẽ và tự cập nhật.
      const o = p.than.querySelector("[data-bo-cuc]");
      if (o && typeof FX.vuSuaBoCuc?.veThuocTinh === "function") {
        try {
          FX.vuSuaBoCuc.veThuocTinh(o, vs);
        } catch (err) {
          console.warn("[vu-tt] khung xuất", err);
          o.innerHTML = `<div class="vu-sua-trong"><b>Khung xuất</b><span>Không hiện được: ${thoat(err?.message || "lỗi không rõ")}</span></div>`;
        }
      } else if (o) o.innerHTML = `<div class="vu-sua-trong"><span>Đang tải…</span></div>`;
    }
    if (p.khoaCu === p.khoa) p.than.scrollTop = cuon;
    p.khoaCu = p.khoa;
    capNhat(true);
    dungXemThu();
  }

  function capNhat(moi = false) {
    if (!p) return;
    const vs = p.vs;
    if (!moi && khoaBang() !== p.khoa) return ve();
    const e = vs.edit;
    if (!e) return;
    const dang = document.activeElement;
    for (const [id, f] of p.truong) {
      const el = p.than.querySelector(`[data-f="${id}"]`);
      if (!el) continue;
      try {
        const tat = !!f.tat?.(e);
        if (el.disabled !== tat) el.disabled = tat;
        if (f.loai === "truot") {
          const mn = f.min(e);
          const mx = Math.max(mn, f.max(e));
          el.min = String(mn);
          el.max = String(mx);
          el.step = String(f.buoc || 0.01);
          if (el !== dang) el.value = String(kep(Number(f.doc(e)) || 0, mn, mx));
          const so = p.than.querySelector(`[data-so="${id}"]`);
          if (so) so.textContent = f.hien(Number(el.value), e);
        } else if (f.loai === "cong") {
          el.checked = !!f.doc(e);
        } else if (f.loai === "chu" || f.loai === "mau" || f.loai === "chon") {
          const v = f.doc(e);
          if (el !== dang && v !== undefined && v !== null && el.value !== String(v)) el.value = String(v);
        }
      } catch (err) {
        console.warn("[vu-tt] cập nhật trường", err);
      }
    }
    for (const [id, h] of p.hd) {
      if (!h.tat) continue;
      const el = p.than.querySelector(`[data-hd="${id}"]`);
      if (el) el.disabled = !!h.tat(e);
    }
    for (const [id, fn] of p.dongChu) {
      const el = p.than.querySelector(`[data-dong="${id}"]`);
      if (!el) continue;
      try {
        el.textContent = fn(e);
      } catch {}
    }
  }

  // ======================================================================
  // Sự kiện (uỷ quyền trên thân bảng)
  // ======================================================================
  function truongCua(ev) {
    const el = ev.target.closest?.("[data-f]");
    if (!el || !p) return null;
    const f = p.truong.get(Number(el.dataset.f));
    return f ? { el, f } : null;
  }

  function khiNhap(ev) {
    const t = truongCua(ev);
    if (!t) return;
    const { el, f } = t;
    const vs = p.vs;
    if (f.loai === "truot") {
      const v = Number(el.value);
      vs.doi((x) => void f.ghi(x, v), { tam: true });
      p.dangChinh = true;
      const so = p.than.querySelector(`[data-so="${el.dataset.f}"]`);
      if (so) so.textContent = f.hien(v, vs.edit);
      try {
        f.sau?.(v);
      } catch {}
    } else if (f.loai === "chu" || f.loai === "mau") {
      vs.doi((x) => void f.ghi(x, el.value), { tam: true });
      p.dangChinh = true;
    }
  }

  function khiDoi(ev) {
    const t = truongCua(ev);
    if (!t) return;
    const { el, f } = t;
    const vs = p.vs;
    if (f.loai === "truot" || f.loai === "chu" || f.loai === "mau") {
      p.dangChinh = false;
      vs.chotTam();
      try {
        f.xong?.();
      } catch {}
      capNhat();
    } else if (f.loai === "cong") {
      vs.doi((x) => void f.ghi(x, el.checked));
      capNhat();
    } else if (f.loai === "chon") {
      const ok = vs.doi((x) => void f.ghi(x, el.value));
      if (ok)
        try {
          f.sau?.(el.value);
        } catch {}
      capNhat();
    }
  }

  function khiBam(ev) {
    const n = ev.target.closest?.("[data-hd]");
    if (!n || n.disabled || !p) return;
    const h = p.hd.get(Number(n.dataset.hd));
    if (!h) return;
    try {
      h.lam();
    } catch (e) {
      console.warn("[vu-tt] hành động", e);
      p.vs.thongBao("Không làm được: " + (e?.message || "lỗi không rõ"), true);
    }
  }

  function khiPhim(ev) {
    // Enter trong ô gõ chữ = chốt (chotTam) rồi rời ô; Esc = rời ô.
    if (ev.target?.tagName === "INPUT" && ev.target.type === "text" && (ev.key === "Enter" || ev.key === "Escape")) {
      ev.preventDefault();
      ev.target.blur();
    }
  }

  // ======================================================================
  // Vòng đời
  // ======================================================================
  function mo(el, vs) {
    dong();
    vs = vs || FX.vuSua;
    if (!el || !vs) return;
    el.innerHTML = `<div class="vu-sua-tieu">Thuộc tính</div><div class="vu-sua-cuon vu-tt"></div>`;
    const cur = {
      el,
      vs,
      than: el.querySelector(".vu-tt"),
      go: [],
      khoa: null,
      khoaCu: null,
      truong: new Map(),
      hd: new Map(),
      dongChu: new Map(),
      dungXem: null,
      xem: null,
      dem: 0,
      raf: 0,
      cho: {},
      dangChinh: false,
    };
    p = cur;
    const on = (su, fn) => cur.go.push(vs.on(su, fn));
    on("edit", hen);
    on("chon", () => p === cur && ve());
    on("trang-thai", hen);
    on("dong", () => p === cur && dong());
    cur.than.addEventListener("input", khiNhap);
    cur.than.addEventListener("change", khiDoi);
    cur.than.addEventListener("click", khiBam);
    cur.than.addEventListener("keydown", khiPhim);
    ve();
  }

  function dong() {
    if (!p) return;
    const cu = p;
    p = null;
    if (cu.raf) cancelAnimationFrame(cu.raf);
    cu.dungXem?.();
    // Đang chỉnh dở (ô gõ / thanh trượt chưa "change"): chốt luôn để không mất một bước lịch sử.
    if (cu.dangChinh) {
      try {
        cu.vs.chotTam();
      } catch {}
    }
    for (const go of cu.go) {
      try {
        go();
      } catch {}
    }
    for (const v of cu.than.querySelectorAll("video")) {
      try {
        v.pause();
        v.removeAttribute("src");
        v.load();
      } catch {}
    }
  }

  FX.vuSuaThuocTinh = { mo, dong, ve: () => p && ve() };

  if (typeof FX.vuSua?.dangKyPhan === "function") {
    try {
      FX.vuSua.dangKyPhan("thuoc-tinh", { mo, dong });
    } catch (e) {
      console.warn("[vu-tt] dangKyPhan", e);
    }
  }
})();
