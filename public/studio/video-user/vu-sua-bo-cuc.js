// Trình sửa video User — KHUNG XUẤT (đợt 2, gói D — docs/thiet-ke-video-user-dot-2.md mục 5.4).
//
// Video vẫn xuất 1080×1920 nền trong suốt cho OBS; khách chọn phần màn hình cảnh AI chiếm:
//   Toàn màn hình · 2/3 màn hình · Nửa màn hình (NUA_MAN không có Toàn màn)
// rồi chỉnh vị trí vùng hình (lên / xuống), độ mờ viền ở mép nằm trong màn, lấy nét dọc khi vùng cắt
// cảnh, và vị trí cụm vinh danh (khung + ảnh đại diện LUÔN giữa ngang, mặc định lệch nhẹ lên trên).
// Mọi phép tính nằm ở bundle (StudioVe — WEB src/lib/studio/bo-cuc-xuat.ts): doiKieuXuat, doiCumY,
// xuatHt, xuatMacDinh, kieuXuatChoPhep, cumYMacDinh, gioiHanCumY, coMepTrong, vungCatDoc. Tệp này
// chỉ dựng bảng điều khiển; phần vẽ xem trước / xuất là soanKhung() chung của bundle.
//
// API FX.vuSuaBoCuc (móc ở tệp của bảng khác — mục 6.7):
//   veTab(el, vs)        bảng đầy đủ — tab "⬚ Khung xuất" cuối thư viện (vu-sua-thu-vien.js)
//   veThuocTinh(el, vs)  bản rút gọn — cột phải khi vs.chon.loai === "xuat" (vu-sua-thuoc-tinh.js)
//   dong()               gỡ hết (lõi đóng màn)
//   moTa(edit, du)       "Nửa màn hình · mờ viền 30%" — hộp xuất (vu-xuat.js) dùng
// Hai bảng gọi lại nhiều lần (bảng chứa vẽ lại theo mỗi lần sửa) là bình thường: DOM của mỗi bảng được
// giữ và gắn lại vào ô mới, chỉ cập nhật giá trị — thanh trượt đang kéo không bị thay giữa chừng.
//
// Sửa: thanh trượt khi đang kéo chỉ đổi KHUNG XEM (MayXem.datEdit bản nháp — không phát "edit", nên bảng
// chứa không vẽ lại); thả tay ("change") mới gọi vs.doi(fn) — một bước lịch sử. Nút bấm gọi vs.doi thẳng.
// Kéo trực tiếp trên khung xem (vùng hình, tay nắm ≡ mờ viền, khung vinh danh) do vu-sua-xem.js lo.
//
// CSS: vu-sua-bo-cuc.css (tiền tố vu-bc-), index.html nạp. Không alert/confirm; chữ người dùng qua textContent.
(() => {
  const FX = window.FX;
  if (!FX) return;

  const SV = () => window.StudioVe;
  const kep = (v, a, b) => Math.max(a, Math.min(b, v));
  const sao = (x) => (typeof structuredClone === "function" ? structuredClone(x) : JSON.parse(JSON.stringify(x)));
  const pt = (n) => `${Math.round((Number(n) || 0) * 100)}%`;

  const KIEU = [
    { ma: "full", ten: "Toàn màn hình", phu: "1080×1920" },
    { ma: "hai-phan-ba", ten: "2/3 màn hình", phu: "1080×1280" },
    { ma: "nua", ten: "Nửa màn hình", phu: "1080×1080" },
  ];
  const GOI_Y_KEO = "Kéo vùng hình trên khung xem để dời · kéo vạch ≡ ở mép trên để chỉnh độ mờ · kéo khung vinh danh để đưa lên hoặc xuống.";

  // ------------------------------------------------------------------ trạng thái
  // bang: Map<"tab"|"tt", { root, du, vs, truong: Map<ten, {input, so}>, nut: Map, gon }>
  const bang = new Map();
  let ngheVs = null; // { vs, bo: [] }
  let nhapTam = null; // bản nháp đang kéo thanh trượt (chưa chốt)

  const boCuc = (du) => du?.boCuc || "KIN_MAN";
  const cumKieu = (du) => SV().kieuCum(boCuc(du), !!du?.cum);
  const may = () => {
    try {
      return FX.vuSuaXem?.may?.() || null;
    } catch {
      return null;
    }
  };
  // Cao/rộng ảnh khung đang hiện (để kẹp cụm khỏi lọt màn) — đọc từ hộp khung của máy xem.
  function tiLeKhung() {
    try {
      const hp = may()?.dieuKhienCum?.()?.hop?.("khung");
      if (hp && hp.w > 0) return (hp.h * 1920) / (hp.w * 1080);
    } catch {}
    return undefined;
  }
  const xuatCua = (e, du) => SV().xuatHt(e, boCuc(du));
  const khungCua = (e, du) => e.khung ?? SV().khungMacDinh(cumKieu(du), e.xuat?.kieu);

  /** "Nửa màn hình · mờ viền 30%" — cho hộp xuất / tóm tắt. */
  function moTa(e, du) {
    const S = SV();
    if (!S?.xuatHt || !e) return "";
    const x = S.xuatHt(e, boCuc(du));
    const ten = S.KIEU_XUAT?.[x.kieu]?.ten || KIEU.find((k) => k.ma === x.kieu)?.ten || x.kieu;
    return S.coMepTrong(x) ? `${ten} · mờ viền ${pt(x.mo)}` : ten;
  }

  // ------------------------------------------------------------------ sửa
  // Bản nháp khi kéo thanh trượt: chỉ khung xem (và các bảng) thấy, chưa vào lịch sử.
  function xemTam(vs, fn) {
    if (!vs?.edit) return;
    const x = sao(vs.edit);
    fn(x);
    nhapTam = x;
    may()?.datEdit?.(x);
    capNhatTatCa(x);
  }
  function chot(vs, fn) {
    nhapTam = null;
    if (!vs?.edit || typeof vs.doi !== "function") return false;
    const ok = vs.doi((x) => void fn(x));
    if (!ok) {
      // Không hợp lệ (vs đã báo) — khung xem về bản đang có.
      may()?.datEdit?.(vs.edit);
      capNhatTatCa(vs.edit);
    }
    return ok;
  }

  // Mỗi thao tác: (x, du, giá trị) sửa tại chỗ.
  const TAC = {
    kieu(x, du, kieu) {
      SV().doiKieuXuat(x, kieu, boCuc(du), cumKieu(du));
    },
    viTri(x, du, y) {
      const ht = SV().xuatHt(x, boCuc(du));
      if (ht.kieu === "full") return;
      x.xuat = { ...ht, y: Math.round(kep(y, 0, 1 - SV().KIEU_XUAT[ht.kieu].cao) * 10000) / 10000 };
    },
    mo(x, du, mo) {
      const ht = SV().xuatHt(x, boCuc(du));
      if (ht.kieu === "full") return;
      x.xuat = { ...ht, mo: Math.round(kep(mo, 0, 0.5) * 100) / 100 };
    },
    neo(x, du, v) {
      x.xuat = { ...SV().xuatHt(x, boCuc(du)), neo: Math.round(kep(v, 0, 1) * 100) / 100 };
    },
    neoKet(x, du, v) {
      x.xuat = { ...SV().xuatHt(x, boCuc(du)), neoKet: Math.round(kep(v, 0, 1) * 100) / 100 };
    },
    cumY(x, du, y) {
      if (!x.xuat) x.xuat = { ...SV().xuatHt(x, boCuc(du)) };
      SV().doiCumY(x, y, cumKieu(du), tiLeKhung());
    },
    cumMacDinh(x, du) {
      if (!x.xuat) x.xuat = { ...SV().xuatHt(x, boCuc(du)) };
      SV().doiCumY(x, SV().cumYMacDinh(cumKieu(du), x.xuat.kieu), cumKieu(du), tiLeKhung());
    },
    macDinh(x, du) {
      const S = SV();
      const md = S.xuatMacDinh(boCuc(du));
      S.doiKieuXuat(x, md.kieu, boCuc(du), cumKieu(du));
      x.xuat = { ...md };
      S.doiCumY(x, S.cumYMacDinh(cumKieu(du), md.kieu), cumKieu(du), tiLeKhung());
    },
  };

  // ------------------------------------------------------------------ dựng DOM
  function h(tag, cls, chu) {
    const x = document.createElement(tag);
    if (cls) x.className = cls;
    if (chu != null) x.textContent = chu;
    return x;
  }
  // Hình minh hoạ nhỏ 9:16 của một kiểu: khung trong suốt, vùng hình đặc, chấm cụm vinh danh.
  function minhHoa(ma, du) {
    const o = h("span", "vu-bc-mh");
    o.setAttribute("aria-hidden", "true");
    const S = SV();
    const cao = S.KIEU_XUAT[ma].cao;
    const md = S.xuatMacDinh(boCuc(du), ma);
    const vung = h("i", "vu-bc-mh-vung");
    vung.style.top = `${md.y * 100}%`;
    vung.style.height = `${cao * 100}%`;
    if (ma !== "full") vung.classList.add("mo");
    const cum = h("b", "vu-bc-mh-cum");
    cum.style.top = `${S.cumYMacDinh(cumKieu(du), ma) * 100}%`;
    o.append(vung, cum);
    return o;
  }

  // Thanh trượt: { ten, nhan, min, max, buoc, doc(e,du), hien(v,e,du), tac, tat?(e,du), goiY? }
  function truot(b, f) {
    const dong = h("div", "vu-sua-truong vu-bc-truong");
    const id = `vu-bc-${b.loai}-${f.ten}`;
    const nhan = h("label", null, f.nhan);
    nhan.htmlFor = id;
    const inp = h("input");
    inp.type = "range";
    inp.id = id;
    inp.min = String(f.min);
    inp.max = String(f.max);
    inp.step = String(f.buoc);
    const so = h("span", "vu-sua-so");
    dong.append(nhan, inp, so);
    const giaTri = () => Number(inp.value);
    inp.addEventListener("input", () => xemTam(b.vs, (x) => TAC[f.tac](x, b.du, f.doi ? f.doi(giaTri(), x, b.du) : giaTri())));
    inp.addEventListener("change", () => chot(b.vs, (x) => TAC[f.tac](x, b.du, f.doi ? f.doi(giaTri(), x, b.du) : giaTri())));
    b.truong.set(f.ten, { ...f, dong, inp, so });
    return dong;
  }

  function nutBam(b, ten, chu, lam, lop = "") {
    const n = h("button", `vu-sua-nut-cu vu-bc-nut${lop ? " " + lop : ""}`, chu);
    n.type = "button";
    n.addEventListener("click", lam);
    b.nut.set(ten, n);
    return n;
  }

  function dungBang(loai, vs) {
    const du = vs.du;
    const S = SV();
    const gon = loai === "tt";
    const b = { loai, vs, du, gon, root: h("div", `vu-bc${gon ? " gon" : ""}`), truong: new Map(), nut: new Map(), kieu: new Map() };
    const r = b.root;

    if (!gon) {
      r.append(h("h4", "vu-bc-tieu", "Khung xuất"), h("p", "vu-bc-mo-ta", "Video vẫn xuất 1080×1920 nền trong suốt cho OBS. Chọn phần màn hình mà cảnh AI chiếm."));
    }

    // Ba kiểu.
    const cho = S.kieuXuatChoPhep(boCuc(du));
    const hang = h("div", `vu-bc-kieu${gon ? " gon" : ""}`);
    hang.setAttribute("role", "radiogroup");
    hang.setAttribute("aria-label", "Kiểu khung xuất");
    for (const k of KIEU) {
      if (!cho.includes(k.ma)) continue;
      const n = h("button", "vu-bc-kieu-nut");
      n.type = "button";
      n.setAttribute("role", "radio");
      n.dataset.kieu = k.ma;
      const chu = h("span", "vu-bc-kieu-chu");
      chu.append(h("b", null, k.ten), h("small", null, k.phu));
      n.append(minhHoa(k.ma, du), chu);
      n.addEventListener("click", () => {
        if (xuatCua(vs.edit, du).kieu === k.ma && vs.edit.xuat) return;
        chot(vs, (x) => TAC.kieu(x, du, k.ma));
      });
      b.kieu.set(k.ma, n);
      hang.append(n);
    }
    r.append(hang);

    // Vùng hình.
    const nhomVung = h("div", "vu-sua-nhom vu-bc-nhom");
    if (!gon) nhomVung.append(h("div", "vu-sua-nhom-ten", "Vùng hình"));
    nhomVung.append(
      truot(b, {
        ten: "viTri",
        nhan: gon ? "Vị trí" : "Vị trí vùng hình (lên / xuống)",
        min: 0,
        max: 1,
        buoc: 0.001,
        tac: "viTri",
        // Thanh trượt 0 → 1 = sát đỉnh → sát đáy, đổi ra y thật theo chiều cao vùng.
        doi: (v, x, du2) => {
          const ht = S.xuatHt(x, boCuc(du2));
          return v * (1 - S.KIEU_XUAT[ht.kieu].cao);
        },
        doc: (e, du2) => {
          const ht = S.xuatHt(e, boCuc(du2));
          const tam = 1 - S.KIEU_XUAT[ht.kieu].cao;
          return tam > 0 ? ht.y / tam : 1;
        },
        hien: (v, e, du2) => {
          const ht = S.xuatHt(e, boCuc(du2));
          if (ht.kieu === "full") return "Cả màn";
          if (v >= 0.995) return "Sát đáy";
          if (v <= 0.005) return "Sát đỉnh";
          return `Từ ${pt(ht.y)}`;
        },
        tat: (e, du2) => S.xuatHt(e, boCuc(du2)).kieu === "full",
      }),
      truot(b, {
        ten: "mo",
        nhan: "Độ mờ viền",
        min: 0,
        max: 0.5,
        buoc: 0.01,
        tac: "mo",
        doc: (e, du2) => S.xuatHt(e, boCuc(du2)).mo,
        hien: (v, e, du2) => (S.coMepTrong(S.xuatHt(e, boCuc(du2))) ? pt(v) : "—"),
        tat: (e, du2) => !S.coMepTrong(S.xuatHt(e, boCuc(du2))),
      }),
    );
    const goiYMo = h("p", "vu-sua-goi-y vu-bc-goi-mo", "");
    nhomVung.append(goiYMo);
    b.goiYMo = goiYMo;
    if (!gon) {
      const nhomNeo = h("div", "vu-bc-neo");
      const hienNeo = (v) => (v <= 0.02 ? "Trên" : v >= 0.98 ? "Dưới" : Math.abs(v - 0.5) < 0.02 ? "Giữa" : pt(v));
      nhomNeo.append(
        truot(b, { ten: "neo", nhan: "Lấy nét dọc cảnh chính", min: 0, max: 1, buoc: 0.01, tac: "neo", doc: (e, du2) => S.xuatHt(e, boCuc(du2)).neo, hien: hienNeo }),
        truot(b, { ten: "neoKet", nhan: "Lấy nét dọc phần kết", min: 0, max: 1, buoc: 0.01, tac: "neoKet", doc: (e, du2) => S.xuatHt(e, boCuc(du2)).neoKet, hien: hienNeo }),
        h("p", "vu-sua-goi-y", "Vùng hình thấp hơn cảnh nên phần trên / dưới cảnh bị cắt — chọn phần giữ lại."),
      );
      b.nhomNeo = nhomNeo;
      nhomVung.append(nhomNeo);
    }
    r.append(nhomVung);

    // Cụm vinh danh.
    const nhomCum = h("div", "vu-sua-nhom vu-bc-nhom");
    nhomCum.append(h("div", "vu-sua-nhom-ten", "Cụm vinh danh"));
    if (!gon) nhomCum.append(h("p", "vu-sua-goi-y vu-bc-ghi", "Khung và ảnh đại diện luôn ở giữa theo chiều ngang."));
    nhomCum.append(
      truot(b, {
        ten: "cumY",
        nhan: "Lên / xuống",
        min: 0,
        max: 1,
        buoc: 0.001,
        tac: "cumY",
        doc: (e, du2) => khungCua(e, du2).y,
        hien: (v) => {
          const lech = Math.round((0.5 - v) * 100);
          return lech === 0 ? "Giữa màn" : lech > 0 ? `↑ ${lech}%` : `↓ ${-lech}%`;
        },
        tat: (e, du2) => khungCua(e, du2).nguon === "khong",
      }),
    );
    const hangCum = h("div", "vu-bc-hang-nut");
    hangCum.append(
      nutBam(b, "cumMacDinh", gon ? "↺ Vị trí mặc định" : "↺ Về vị trí mặc định (lệch nhẹ lên trên)", () => chot(vs, (x) => TAC.cumMacDinh(x, du))),
      nutBam(b, "xemKet", "▶ Xem phần kết", () => {
        const e = vs.edit;
        if (!e) return;
        const t = S.mocKet(e) + S.giayChuyenKet(e) + 0.6;
        if (vs.dangPhat) vs.dung?.();
        vs.tua?.(Math.min(t, S.tongThoiLuong(e) - 0.05));
      }, "vang"),
    );
    nhomCum.append(hangCum);
    r.append(nhomCum);

    if (!gon) {
      const cuoi = h("div", "vu-bc-cuoi");
      cuoi.append(nutBam(b, "macDinh", "↺ Về mặc định", () => chot(vs, (x) => TAC.macDinh(x, du))), h("p", "vu-sua-goi-y", GOI_Y_KEO));
      r.append(cuoi);
    } else r.append(h("p", "vu-sua-goi-y", "Kéo vùng hình, vạch ≡ hoặc khung vinh danh ngay trên khung xem."));
    return b;
  }

  // ------------------------------------------------------------------ cập nhật giá trị
  function capNhat(b, e) {
    if (!e || !b.root.isConnected) return;
    const S = SV();
    const du = b.du;
    const x = S.xuatHt(e, boCuc(du));
    for (const [ma, n] of b.kieu) {
      const dang = ma === x.kieu;
      n.classList.toggle("dang", dang);
      n.setAttribute("aria-checked", String(dang));
    }
    const dangKeo = document.activeElement;
    for (const f of b.truong.values()) {
      const tat = !!f.tat?.(e, du);
      if (f.inp.disabled !== tat) f.inp.disabled = tat;
      f.dong.classList.toggle("tat", tat);
      if (f.ten === "cumY") {
        const [lo, hi] = S.gioiHanCumY(e, cumKieu(du), tiLeKhung());
        f.inp.min = String(lo);
        f.inp.max = String(hi);
      }
      const v = f.doc(e, du);
      // Thanh đang kéo giữ nguyên giá trị tay khách (tránh nhảy vì làm tròn).
      if (!(dangKeo === f.inp && nhapTam)) f.inp.value = String(v);
      f.so.textContent = f.hien ? f.hien(Number(f.inp.value), e, du) : String(v);
    }
    if (b.goiYMo) {
      b.goiYMo.hidden = S.coMepTrong(x);
      b.goiYMo.textContent = x.kieu === "full" ? "Toàn màn không có mép để làm mờ." : "Vùng hình đang chạm cả hai mép màn — không có mép để làm mờ.";
    }
    if (b.nhomNeo) {
      // Cảnh chính và phần kết cùng tỉ lệ khung cảnh: KIN_MAN 9:16, NUA_MAN vuông.
      b.nhomNeo.hidden = !S.vungCatDoc(x, 9, boCuc(du) === "NUA_MAN" ? 9 : 16);
    }
    const nutCum = b.nut.get("cumMacDinh");
    if (nutCum) {
      const yMd = S.cumYMacDinh(cumKieu(du), e.xuat ? x.kieu : undefined);
      nutCum.disabled = Math.abs(khungCua(e, du).y - yMd) < 0.002 || khungCua(e, du).nguon === "khong";
    }
    const nutMd = b.nut.get("macDinh");
    if (nutMd) nutMd.disabled = S.laXuatCu(e, boCuc(du)) && Math.abs(khungCua(e, du).y - S.cumYMacDinh(cumKieu(du), x.kieu)) < 0.002;
  }
  function capNhatTatCa(e) {
    for (const [loai, b] of bang) {
      if (!b.root.isConnected) continue;
      try {
        capNhat(b, e);
      } catch (err) {
        console.warn("[vu-sua-bo-cuc] cập nhật", loai, err);
      }
    }
  }

  function nghe(vs) {
    if (ngheVs?.vs === vs) return;
    boNghe();
    if (typeof vs?.on !== "function") return;
    const bo = [];
    const on = (su, fn) => {
      try {
        const r = vs.on(su, fn);
        bo.push(() => (typeof r === "function" ? r() : vs.off?.(su, fn)));
      } catch {}
    };
    on("edit", (e) => {
      nhapTam = null;
      capNhatTatCa(e || vs.edit);
    });
    on("dong", () => dong());
    ngheVs = { vs, bo };
  }
  function boNghe() {
    if (!ngheVs) return;
    for (const f of ngheVs.bo) {
      try {
        f();
      } catch {}
    }
    ngheVs = null;
  }

  function gan(loai, el, vs) {
    vs = vs || FX.vuSua;
    if (!(el instanceof HTMLElement)) return;
    const S = SV();
    if (!vs?.edit || !vs?.du || !S?.xuatHt) {
      el.replaceChildren(h("div", "vu-bc-cho", S?.xuatHt ? "Đang nạp…" : "Bản vẽ của app đã cũ — cập nhật app để dùng Khung xuất."));
      return;
    }
    let b = bang.get(loai);
    if (!b || b.du !== vs.du || b.vs !== vs) {
      b = dungBang(loai, vs);
      bang.set(loai, b);
    }
    nghe(vs);
    if (b.root.parentNode !== el) el.replaceChildren(b.root);
    capNhat(b, nhapTam || vs.edit);
    // Mở bảng mà chưa ở chế độ khung xuất (móc thư viện chưa kịp chọn) — chỉ khi chưa chọn gì.
    if (loai === "tab" && !vs.chon && typeof vs.chonMuc === "function") vs.chonMuc({ loai: "xuat" });
  }

  function dong() {
    boNghe();
    bang.clear();
    nhapTam = null;
  }

  FX.vuSuaBoCuc = {
    veTab: (el, vs) => gan("tab", el, vs),
    veThuocTinh: (el, vs) => gan("tt", el, vs),
    dong,
    moTa,
  };
})();
