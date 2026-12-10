// Trình sửa video User — VÙNG XEM GIỮA (việc A9, docs/thiet-ke-video-user.md mục 5.5).
//
// Canvas 540×960 vẽ bằng StudioVe.MayXem (bundle vendor/studio-ve.js, nguồn WEB src/lib/studio/may-xem.ts):
// kho <video> ẩn, đồng bộ, nhạc Web Audio, chuyển cảnh, hiệu ứng, phần kết, cụm vinh danh — cùng thứ tự và
// mốc thời gian với bộ xuất (xuat-may-khach.ts). Tệp này KHÔNG tự vẽ gì của video, chỉ lo:
//   · gắn canvas vào ô giữa của lưới trình sửa, co giãn giữ 9:16;
//   · nút phát / dừng, lùi / tới 1 khung, về đầu, xem phần kết, đồng hồ mm:ss:ff;
//   · nút "⛶ Xem trọn" (đợt 3): hộp phủ FX.vuXemTron.moHop phát bản chưa lưu, có toàn màn hình;
//   · nền ô cờ (thấy chỗ trong suốt của bản OBS) hoặc nền bản xem .mp4 (du.nenXem);
//   · kéo chữ tên / khung vinh danh trực tiếp trên khung xem (MayXem.dieuKhienCum);
//   · chế độ KHUNG XUẤT (vs.chon.loai === "xuat", đợt 2): MayXem.datChon("vung") vẽ lớp chỉnh vùng hình;
//     kéo vùng hình (lên / xuống), tay nắm "≡ mờ viền", khung vinh danh (chỉ dọc). Bấm chỗ trống không
//     phát / dừng. Nút "⬚ Khung xuất" ở thanh dưới mở tab Khung xuất (FX.vuSuaThuVien.moTab("xuat"));
//   · đồng bộ hai chiều với FX.vuSua (vu-sua.js, A8).
//
// ─── Gắn vào lưới ───────────────────────────────────────────────────────────────────────────────
//   Cách chính (khớp vu-sua.js): lúc nạp tệp gọi FX.vuSua.dangKyPhan("xem", { mo, dong }) — lõi gọi
//   mo(#vu-sua-xem, FX.vuSua) mỗi lần dựng màn (kể cả sau napLai) và dong() khi rời màn / trước khi dựng lại.
//   FX.vuSuaXem cũng có { mo, dong } (cách 2 của lõi) và gan(el, vs?) / go() để gắn tay.
//   Dự phòng khi lõi KHÔNG có dangKyPhan: tự tìm trong #video-user một phần tử khớp
//     [data-vu-sua-vung="xem"], [data-vung="xem"], #vu-sua-xem, .vu-sua-xem, #vu-sua-giua, .vu-sua-giua
//   khi FX.vuSua.du đã có. Mọi cách đều tự gỡ (huỷ MayXem, giải phóng video / AudioContext) khi ô rời DOM.
//
// ─── Đồng bộ với FX.vuSua (hợp đồng 5.5) ────────────────────────────────────────────────────────
//   Nghe: "edit" → datEdit(vs.edit) · "chon" → hiện cụm + viền kéo khi chọn chu / khung ·
//         "dau-doc" (giây, {nguon}) → tua, BỎ QUA nguon "xem" (chính mình báo) · "phat" (bool) → phát / dừng ·
//         "nap-lai" → dựng lại MayXem nếu vs.du đổi mà lõi chưa gọi lại mo().
//   Báo: khi đang phát, mỗi khung gọi vs.baoDauDoc(giây) (không có thì vs.tua) để timeline chạy theo;
//        phát / dừng do khung xem tự đổi
//        (bấm canvas, hết video) gọi vs.phat() / vs.dung(). Mọi lời gọi / sự kiện dội lại trong lúc báo bị
//        bỏ qua (cờ baoVs) — vu-sua.js có thể vừa phát sự kiện vừa gọi FX.vuSuaXem.* mà không lặp vô hạn.
//   Kéo chữ / khung: vs.chonMuc({loai}) lúc bấm, vs.doi(x => Object.assign(x, va), {tam:true}) khi kéo,
//        vs.chotTam() khi thả (một bước lịch sử).
//
// ─── API FX.vuSuaXem (cho vu-sua.js, vu-xuat.js, thư viện, timeline) ────────────────────────────
//   mo(el, vs) / dong() (vòng đời do lõi gọi) · gan(el, vs?) → bool · go() · dangGan() · phat() · dung() · batTat() · tua(giay) · veToi(giay) → Promise
//   dangPhat() · thoiGian() · thoiLuong() · xemKet() · moXemTron() (hộp ⛶ Xem trọn, đợt 3) · may() (MayXem đang dùng hoặc null)
//   giayPhaoHoa() (độ dài THẬT của tệp pháo hoa — DuLieuXuat.phaoHoa.giay) · choNhac() → Promise<AudioBuffer|null>
//   datTaoThem({tienDo}|null) (băng "AI đang tạo thêm…" trên khung xem; mặc định đọc vs.du.taoThem.dangChay)
//
// Lớp CSS tiền tố vu-sx- nằm trong khối <style id="vu-sx-css"> tệp này tự chèn (vu-sua.css thuộc A8).
(() => {
  const FX = window.FX;
  if (!FX) return;

  const W = 540;
  const H = 960;
  const KHUNG = 1 / 30; // một khung của bản xuất 30 khung/giây
  const KHOA_NEN = "fx-vu-nen-xem";
  const CHON_O_GIUA = '[data-vu-sua-vung="xem"], [data-vung="xem"], #vu-sua-xem, .vu-sua-xem, #vu-sua-giua, .vu-sua-giua';
  const goc = document.getElementById("video-user");

  // ------------------------------------------------------------------ CSS cục bộ
  function chenCss() {
    if (document.getElementById("vu-sx-css")) return;
    const st = document.createElement("style");
    st.id = "vu-sx-css";
    st.textContent = `
.vu-sx { display: flex; flex-direction: column; height: 100%; min-height: 0; min-width: 0; position: relative; }
.vu-sx-san { flex: 1 1 auto; min-height: 0; min-width: 0; display: grid; place-items: center; padding: 12px; overflow: hidden; position: relative;
  background: radial-gradient(circle at 50% 40%, #17171b, #09090b); }
.vu-sx-khung { position: relative; overflow: hidden; border-radius: 10px; box-shadow: 0 0 0 1px #2a2a30, 0 14px 40px #0009;
  background: repeating-conic-gradient(#ffffff14 0 25%, #00000000 0 50%) 0 0 / 18px 18px, #101014; }
.vu-sx-khung.vu-sx-nen-anh { background-color: #000; background-position: center; background-size: cover; background-repeat: no-repeat; }
.vu-sx-cv { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; cursor: pointer; }
.vu-sx-khung.vu-sx-keo .vu-sx-cv { cursor: grabbing; }
.vu-sx-nut-phat { pointer-events: none; position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 54px; height: 54px;
  border-radius: 50%; background: #0009; color: #fff; display: grid; place-items: center; font-size: 20px; transition: opacity .15s; }
.vu-sx-khung.vu-sx-dang-phat .vu-sx-nut-phat, .vu-sx-khung.vu-sx-co-chon .vu-sx-nut-phat { opacity: 0; }
.vu-sx-cho { position: absolute; inset: 0; display: grid; place-items: center; color: #c9c9d1; font-size: 12px; pointer-events: none; background: #0007; }
.vu-sx-tao { position: absolute; left: 10px; right: 10px; bottom: 10px; border-radius: 10px; background: #000c; color: #fff; padding: 9px 10px;
  font-size: 12px; text-align: center; pointer-events: none; }
.vu-sx-tao i { display: block; height: 5px; border-radius: 9px; margin-bottom: 7px; overflow: hidden; background: #ffffff26; position: relative; }
.vu-sx-tao i::after { content: ""; position: absolute; top: 0; bottom: 0; left: -34%; width: 34%; border-radius: 9px; background: var(--vang, #f5c542);
  animation: vu-sx-chay 1.4s ease-in-out infinite; }
@keyframes vu-sx-chay { 0% { left: -34%; } 100% { left: 100%; } }
.vu-sx-goi-y { position: absolute; left: 50%; top: 10px; transform: translateX(-50%); background: #000b; color: #fff; border-radius: 12px;
  padding: 4px 11px; font-size: 11px; line-height: 1.4; text-align: center; width: max-content; max-width: calc(100% - 20px); pointer-events: none; }
.vu-sx-loi { max-width: 360px; text-align: center; color: #fca5a5; font-size: 13px; line-height: 1.5; padding: 16px; }
.vu-sx-loi b { display: block; color: var(--chu, #ececf1); margin-bottom: 4px; }
.vu-sx-dk { flex: 0 0 auto; display: flex; align-items: center; gap: 4px; padding: 6px 12px; border-top: 1px solid var(--vien, #2a2a30);
  background: var(--khung, #161618); min-width: 0; }
.vu-sx-dk .vu-sx-gian { flex: 1 1 auto; }
.vu-sx-gio { font-variant-numeric: tabular-nums; font-size: 12px; color: var(--mo, #8d8d98); white-space: nowrap; margin: 0 8px; }
.vu-sx-gio b { color: var(--chu, #ececf1); font-weight: 600; }
.vu-sx-dk button.icon.to { width: 38px; height: 32px; font-size: 15px; }
.vu-sx-dk button.phu.nho { white-space: nowrap; }
.vu-sx-dk button.phu.nho.dang { color: var(--vang, #f5c542); border-color: #5a4a12; background: #f5c5421a; }
#video-user.vu-dang-xuat .vu-sx-cv { pointer-events: none; }
`;
    document.head.appendChild(st);
  }

  // ------------------------------------------------------------------ tiện ích
  const kep = (v, a, b) => Math.max(a, Math.min(b, v));
  const docNen = () => {
    try {
      return localStorage.getItem(KHOA_NEN) === "anh" ? "anh" : "co";
    } catch {
      return "co";
    }
  };
  const ghiNen = (v) => {
    try {
      localStorage.setItem(KHOA_NEN, v);
    } catch {}
  };
  const giayTu = (x, vs) => {
    if (typeof x === "number" && isFinite(x)) return x;
    if (x && typeof x.giay === "number" && isFinite(x.giay)) return x.giay;
    if (x && typeof x.dauDoc === "number" && isFinite(x.dauDoc)) return x.dauDoc;
    return typeof vs?.dauDoc === "number" && isFinite(vs.dauDoc) ? vs.dauDoc : null;
  };
  const phatTu = (x, vs) => {
    if (typeof x === "boolean") return x;
    if (x && typeof x.dangPhat === "boolean") return x.dangPhat;
    if (x && typeof x.phat === "boolean") return x.phat;
    if (typeof vs?.dangPhat === "boolean") return vs.dangPhat;
    if (typeof vs?.dangPhat === "function") {
      try {
        return !!vs.dangPhat();
      } catch {}
    }
    return true;
  };
  // Mục chọn của FX.vuSua → chế độ của MayXem: chu / khung như cũ, "xuat" (tab Khung xuất) → "vung".
  const loaiCum = (m) => (m && (m.loai === "chu" || m.loai === "khung") ? m.loai : m && m.loai === "xuat" ? "vung" : null);
  const GOI_Y_KEO = {
    chu: "Kéo chữ tên trên khung xem để dời",
    khung: "Kéo khung vinh danh lên / xuống — luôn giữa theo chiều ngang",
    vung: "Kéo vùng hình để dời · kéo vạch ≡ để chỉnh mờ viền · kéo khung để đưa lên / xuống",
  };
  const CON_TRO = { chu: "move", khung: "ns-resize", vung: "grab", mo: "row-resize" };

  // ------------------------------------------------------------------ phiên gắn (một lúc chỉ một)
  let p = null; // { host, root, vs, SV, may, cv, khung, … }
  let baoVs = 0; // > 0: đang báo cho FX.vuSua — bỏ qua mọi lời gọi / sự kiện dội lại

  function baoChoVs(fn) {
    baoVs++;
    try {
      fn();
    } catch (e) {
      console.warn("[vu-sua-xem] báo FX.vuSua", e);
    } finally {
      baoVs--;
    }
  }

  // Báo giây đầu đọc cho lõi: baoDauDoc (nguon "xem", không bị coi là người dùng tua) → tua → gán.
  function baoDau(vs, g) {
    if (typeof vs.baoDauDoc === "function") vs.baoDauDoc(g);
    else if (typeof vs.tua === "function") vs.tua(g);
    else vs.dauDoc = g;
  }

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

  function editHt() {
    return p?.vs?.edit || p?.vs?.du?.edit || null;
  }

  // ---- dựng khung DOM
  function dungDom(host) {
    const root = el("div", "vu-sx");
    const san = el("div", "vu-sx-san");
    const khung = el("div", "vu-sx-khung");
    const cv = el("canvas", "vu-sx-cv");
    cv.width = W;
    cv.height = H;
    cv.setAttribute("aria-label", "Khung xem trước video");
    const nutPhatTo = el("div", "vu-sx-nut-phat", "▶");
    nutPhatTo.setAttribute("aria-hidden", "true");
    const cho = el("div", "vu-sx-cho", "Đang nạp khung xem…");
    const goiY = el("div", "vu-sx-goi-y", "");
    goiY.hidden = true;
    const tao = el("div", "vu-sx-tao");
    tao.append(el("i"), el("span"));
    tao.hidden = true;
    khung.append(cv, nutPhatTo, goiY, tao, cho);
    san.append(khung);

    const dk = el("div", "vu-sx-dk");
    const bVeDau = nut("icon", "⏮", "Về đầu", () => tuaTuKhung(0));
    const bLui = nut("icon", "‹", "Lùi 1 khung", () => buocKhung(-1));
    const bPhat = nut("icon to", "▶", "Phát (Space)", () => batTat());
    const bToi = nut("icon", "›", "Tới 1 khung", () => buocKhung(1));
    const gio = el("span", "vu-sx-gio");
    const gian = el("span", "vu-sx-gian");
    const bTron = nut("phu nho vu-sx-tron", "⛶ Xem trọn", "Xem trọn video từ đầu đến cuối, có thể toàn màn hình — bản đang sửa, chưa lưu vẫn xem được", () => moXemTron());
    const bKet = nut("phu nho", "★ Xem kết", "Nhảy tới phần kết vinh danh", () => xemKet());
    const bXuat = nut("phu nho", "⬚ Khung xuất", "Chọn phần màn hình cảnh AI chiếm (Toàn · 2/3 · Nửa) và độ mờ viền", () => moKhungXuat());
    const bNen = nut("phu nho", "", "", () => doiNen());
    bTron.hidden = typeof FX.vuXemTron?.moHop !== "function";
    dk.append(bVeDau, bLui, bPhat, bToi, gio, gian, bTron, bKet, bXuat, bNen);
    root.append(san, dk);
    host.replaceChildren(root);
    return { root, san, khung, cv, nutPhatTo, cho, goiY, tao, bPhat, gio, bTron, bKet, bXuat, bNen };
  }

  // ---- co giãn giữ 9:16 trong ô giữa
  function coGian() {
    if (!p) return;
    const r = p.san.getBoundingClientRect();
    const cs = getComputedStyle(p.san);
    const ngang = r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const doc = r.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (ngang <= 0 || doc <= 0) return;
    let h = Math.min(doc, (ngang * 16) / 9);
    h = Math.max(160, Math.floor(h));
    const w = Math.floor((h * 9) / 16);
    p.khung.style.width = `${w}px`;
    p.khung.style.height = `${h}px`;
  }

  // ---- nền
  function veNen() {
    if (!p) return;
    const url = p.vs?.du?.nenXem || null;
    const anh = p.nen === "anh" && !!url;
    p.khung.classList.toggle("vu-sx-nen-anh", anh);
    p.khung.style.backgroundImage = anh ? `url("${String(url).replace(/["\\\n\r]/g, "")}")` : "";
    p.bNen.hidden = !url;
    p.bNen.textContent = anh ? "Nền: bản xem" : "Nền: ô cờ";
    p.bNen.title = anh
      ? "Đang xem trên nền của bản .mp4 — bấm để về nền ô cờ (bản OBS trong suốt)"
      : "Đang xem trên nền ô cờ (chỗ trong suốt của bản OBS) — bấm để xem trên nền bản .mp4";
  }
  function doiNen() {
    if (!p) return;
    p.nen = p.nen === "anh" ? "co" : "anh";
    ghiNen(p.nen);
    veNen();
  }

  // ---- đồng hồ, nút, gợi ý
  function veGio(g) {
    if (!p?.SV) return;
    const t = typeof g === "number" ? g : p.may ? p.may.thoiGian() : 0;
    const T = p.may ? p.may.thoiLuong() : 0;
    const f = p.SV.dongHoKhung || ((n) => n.toFixed(2));
    p.gio.replaceChildren(el("b", null, f(t)), document.createTextNode(` / ${f(T)}`));
  }
  function veNutPhat() {
    if (!p) return;
    const dang = !!p.may?.dangPhat();
    p.bPhat.textContent = dang ? "⏸" : "▶";
    p.bPhat.title = dang ? "Dừng (Space)" : "Phát (Space)";
    p.bPhat.setAttribute("aria-label", p.bPhat.title);
    p.khung.classList.toggle("vu-sx-dang-phat", dang);
    veGoiY();
  }
  function veGoiY() {
    if (!p) return;
    const loai = p.chon;
    p.khung.classList.toggle("vu-sx-co-chon", !!loai);
    const hien = !!loai && !p.may?.dangPhat() && !p.keo;
    p.goiY.hidden = !hien;
    if (hien) p.goiY.textContent = GOI_Y_KEO[loai] || "";
    p.bXuat?.classList.toggle("dang", loai === "vung");
  }

  // Mở tab "Khung xuất" ở thư viện; thư viện chưa có tab đó thì ít nhất bật chế độ khung xuất.
  function moKhungXuat() {
    if (!p) return;
    const vs = p.vs;
    if (p.may?.dangPhat()) p.may.dung();
    let mo = false;
    try {
      mo = !!FX.vuSuaThuVien?.moTab?.("xuat");
    } catch {}
    if (!(vs?.chon && vs.chon.loai === "xuat") && typeof vs?.chonMuc === "function") vs.chonMuc({ loai: "xuat" });
    if (!mo) vs?.thongBao?.("Đang ở chế độ Khung xuất — kéo vùng hình, vạch ≡ hoặc khung vinh danh ngay trên khung xem.");
  }
  function veTaoThem() {
    if (!p) return;
    const d = p.taoThemRieng !== undefined ? p.taoThemRieng : p.vs?.du?.taoThem?.dangChay || null;
    p.tao.hidden = !d;
    if (d) {
      const td = d.tienDo;
      const chuTd = td == null || td === "" ? "" : typeof td === "number" ? ` ${Math.round(td <= 1 ? td * 100 : td)}%` : ` ${String(td)}`;
      p.tao.querySelector("span").textContent = `AI đang tạo thêm…${chuTd}`;
    }
  }

  // ---- dựng / dựng lại MayXem
  function taoMay() {
    const { SV, vs } = p;
    if (p.may) {
      try {
        p.may.huy();
      } catch {}
      p.may = null;
    }
    for (const bo of p.boNgheMay) bo();
    p.boNgheMay = [];
    const du = vs.du;
    if (!du || !du.loop || !du.clip) throw new Error("Dữ liệu trình sửa thiếu clip — mở lại dự án.");
    const may = new SV.MayXem(p.cv, { du, w: W, h: H });
    p.may = may;
    p.duMay = du;
    p.boNgheMay.push(
      may.onThoiGian((g) => {
        if (p?.may !== may) return;
        veGio(g);
        const vsNay = p.vs;
        const dd = vsNay?.dauDoc;
        if (typeof dd === "number" && Math.abs(dd - g) < 0.0005) return; // đã khớp — không dội lại
        baoChoVs(() => baoDau(vsNay, g));
      }),
      may.onPhat((dang) => {
        if (p?.may !== may) return;
        veNutPhat();
        const vsNay = p.vs;
        baoChoVs(() => {
          if (dang) vsNay.phat?.();
          else vsNay.dung?.();
        });
      }),
    );
    const e = editHt();
    if (e) may.datEdit(e);
    may.datChon(p.chon);
    veGio();
    veNutPhat();
    veNen();
    veTaoThem();
    return may;
  }

  // ---- tua gộp theo khung hình (kéo đầu đọc trên timeline bắn rất dày)
  function henTua(g) {
    if (!p) return;
    p.choTua = g;
    if (p.rafTua) return;
    const ph = p;
    ph.rafTua = requestAnimationFrame(() => {
      ph.rafTua = 0;
      const t = ph.choTua;
      ph.choTua = null;
      if (p !== ph || t == null || !ph.may) return;
      ph.may.tua(t).catch(() => {});
    });
  }
  // Tua do chính khung xem bấm (nút về đầu, ±1 khung, xem kết): tua máy, onThoiGian sẽ báo vs.tua.
  function tuaTuKhung(g) {
    if (!p?.may) return;
    const T = p.may.thoiLuong();
    p.may.tua(kep(g, 0, Math.max(0, T - 0.01))).catch(() => {});
  }
  function buocKhung(huong) {
    if (!p?.may) return;
    if (p.may.dangPhat()) p.may.dung();
    tuaTuKhung(Math.round(p.may.thoiGian() / KHUNG) * KHUNG + huong * KHUNG);
  }
  function xemKet() {
    if (!p?.may || !p.SV) return;
    const e = editHt();
    if (!e) return;
    const T = p.may.thoiLuong();
    const t1 = typeof p.SV.giayChinh === "function" ? p.SV.giayChinh(e) : T - (e.ket?.giay || 8);
    if (p.may.dangPhat()) p.may.dung();
    tuaTuKhung(Math.min(T - 0.05, t1 + 0.6));
  }
  // "⛶ Xem trọn": hộp phủ phát bản edit CHƯA lưu từ đầu (vu-xem-tron.js); dừng khung xem này trước
  // (một AudioContext phát một lúc), đóng hộp thì về đúng chỗ cũ.
  function moXemTron() {
    if (!p || FX.videoUser?.dangXuat?.()) return;
    const vs = p.vs;
    if (!vs?.du || typeof FX.vuXemTron?.moHop !== "function") return;
    try {
      vs.dung?.();
    } catch {}
    if (p.may?.dangPhat()) p.may.dung();
    let edit = null;
    try {
      edit = typeof vs.banGui === "function" ? vs.banGui() : null;
    } catch {}
    edit = edit || editHt();
    if (!edit) return;
    FX.vuXemTron.moHop({ du: vs.du, edit, tieuDe: "Xem trọn video" });
  }

  function batTat() {
    if (!p?.may) return;
    if (p.may.dangPhat()) p.may.dung();
    else if (!FX.videoUser?.dangXuat?.()) p.may.phat();
  }

  // ---- kéo chữ / khung trên khung xem
  function coTheKeo() {
    if (!p?.may || p.may.dangPhat() || FX.videoUser?.dangXuat?.()) return false;
    if (p.chon) return true;
    const e = editHt();
    if (!e || typeof p.SV?.mocKet !== "function") return false;
    return p.may.thoiGian() >= p.SV.mocKet(e) - 0.01; // đang ở phần kết: cụm vinh danh đang hiện
  }
  function trungCum(ev) {
    if (!coTheKeo()) return null;
    const dk = p.may.dieuKhienCum();
    if (!dk) return null;
    const r = p.cv.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return dk.trungO((ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height);
  }

  function baoChoVsChon(m) {
    if (!p) return;
    p.chon = loaiCum(m);
    p.may?.datChon(p.chon);
    veGoiY();
    const vs = p.vs;
    if (typeof vs?.chonMuc === "function") baoChoVs(() => vs.chonMuc(m));
  }

  function ganChuot(cv) {
    cv.addEventListener("pointerdown", (ev) => {
      if (!p || ev.button !== 0) return;
      ev.preventDefault();
      const loai = trungCum(ev);
      try {
        cv.setPointerCapture(ev.pointerId);
      } catch {}
      if (loai) {
        const dk = p.may.dieuKhienCum();
        dk.batDau(loai);
        p.keo = { loai, dk, x0: ev.clientX, y0: ev.clientY, daKeo: false, id: ev.pointerId };
        p.khung.classList.add("vu-sx-keo");
        // Chế độ khung xuất giữ nguyên mục chọn (đổi sang chu / khung sẽ rời tab Khung xuất).
        if (p.chon !== "vung" && p.chon !== loai) baoChoVsChon({ loai });
        veGoiY();
      } else {
        p.bam = { x0: ev.clientX, y0: ev.clientY, id: ev.pointerId };
      }
    });
    cv.addEventListener("pointermove", (ev) => {
      if (!p) return;
      const k = p.keo;
      if (k && ev.pointerId === k.id) {
        const r = p.cv.getBoundingClientRect();
        const ddx = ev.clientX - k.x0;
        const ddy = ev.clientY - k.y0;
        if (!k.daKeo && Math.hypot(ddx, ddy) < 3) return;
        k.daKeo = true;
        const va = k.dk.keo(k.loai, ddx / r.width, ddy / r.height);
        const vs = p.vs;
        if (typeof vs?.doi === "function") {
          baoChoVs(() => vs.doi((x) => void Object.assign(x, va), { tam: true }));
          // vs.doi phát "edit" → datEdit. Phòng khi vu-sua.js không phát trong lúc báo: tự đặt lại.
          const e = editHt();
          if (e) p.may.datEdit(e);
        }
        return;
      }
      if (p.bam) return;
      const tr = trungCum(ev);
      cv.style.cursor = tr ? CON_TRO[tr] || "move" : "";
    });
    const tha = (ev, huy) => {
      if (!p) return;
      const k = p.keo;
      if (k && ev.pointerId === k.id) {
        p.keo = null;
        p.khung.classList.remove("vu-sx-keo");
        k.dk.xong();
        if (k.daKeo && typeof p.vs?.chotTam === "function") baoChoVs(() => p.vs.chotTam());
        veGoiY();
        return;
      }
      const b = p.bam;
      p.bam = null;
      if (!b || huy || ev.pointerId !== b.id) return;
      if (Math.hypot(ev.clientX - b.x0, ev.clientY - b.y0) > 5) return;
      // Chế độ khung xuất: bấm chỗ trống không phát / dừng, không bỏ chọn (đang chỉnh trên khung xem).
      if (p.chon === "vung" && !p.may?.dangPhat()) return;
      // Bấm chỗ trống: đang chọn chữ / khung thì bỏ chọn (như CapCut), không thì phát / dừng.
      if (p.chon && !p.may?.dangPhat()) baoChoVsChon(null);
      else batTat();
    };
    cv.addEventListener("pointerup", (ev) => tha(ev, false));
    cv.addEventListener("pointercancel", (ev) => tha(ev, true));
    cv.addEventListener("lostpointercapture", (ev) => {
      if (p?.keo && ev.pointerId === p.keo.id) tha(ev, true);
    });
    cv.addEventListener("pointerleave", () => {
      if (!p?.keo) cv.style.cursor = "";
    });
  }

  // ---- sự kiện từ FX.vuSua
  function ngheVs(vs) {
    const bo = [];
    const on = (su, fn) => {
      if (typeof vs?.on !== "function") return;
      let r;
      try {
        r = vs.on(su, fn);
      } catch (e) {
        console.warn("[vu-sua-xem] vs.on", su, e);
        return;
      }
      bo.push(() => {
        try {
          if (typeof r === "function") r();
          else vs.off?.(su, fn);
        } catch {}
      });
    };
    on("edit", () => {
      if (!p?.may) return;
      const e = editHt();
      if (!e) return;
      p.may.datEdit(e);
      veGio();
      veTaoThem();
      // Bản dựng ngắn lại → máy xem kẹp đầu đọc; báo vs nếu đầu đọc của vs đã vượt cuối.
      const t = p.may.thoiGian();
      const dd = vs.dauDoc;
      if (typeof dd === "number" && dd > t + 0.001) baoChoVs(() => baoDau(vs, t));
    });
    on("chon", (m) => {
      if (!p) return;
      const loai = loaiCum(m && typeof m === "object" && "loai" in m ? m : vs.chon);
      if (loai === p.chon) return;
      p.chon = loai;
      p.may?.datChon(loai);
      veGoiY();
    });
    on("dau-doc", (x, meta) => {
      if (baoVs || !p?.may || meta?.nguon === "xem") return;
      const g = giayTu(x, vs);
      if (g == null) return;
      if (Math.abs(g - p.may.thoiGian()) < 0.0005) return;
      henTua(g);
    });
    on("phat", (x) => {
      if (baoVs || !p?.may) return;
      const muon = phatTu(x, vs);
      if (muon === p.may.dangPhat()) return;
      if (muon) {
        if (!FX.videoUser?.dangXuat?.()) p.may.phat();
      } else p.may.dung();
    });
    on("nap-lai", () => {
      // Lõi dựng lại cả màn (dong() + mo() mới) trước khi phát "nap-lai": khi đó máy xem đã dùng vs.du mới.
      if (!p?.SV || p.duMay === vs.du) return;
      p.taoThemRieng = undefined;
      const t = p.may ? p.may.thoiGian() : giayTu(null, vs) || 0;
      try {
        taoMay().tua(t).catch(() => {});
      } catch (e) {
        veLoiMay(e);
      }
    });
    return () => bo.forEach((f) => f());
  }

  function veLoiMay(e) {
    if (!p) return;
    const o = el("div", "vu-sx-loi");
    o.append(el("b", null, "Không mở được khung xem"), document.createTextNode(String(e?.message || e || "Lỗi không rõ.")));
    p.san.replaceChildren(o);
    console.warn("[vu-sua-xem]", e);
  }

  // ------------------------------------------------------------------ gắn / gỡ
  function gan(host, vs = FX.vuSua) {
    if (!(host instanceof HTMLElement)) return false;
    if (p && p.host === host && p.vs === vs && p.root.isConnected && p.root.parentNode === host) return true;
    go();
    if (!vs || !vs.du) return false;
    chenCss();
    const dom = dungDom(host);
    host.dataset.vuSxGan = "1";
    const phien = {
      host,
      vs,
      SV: null,
      may: null,
      duMay: null,
      boNgheMay: [],
      chon: loaiCum(vs.chon),
      nen: docNen(),
      keo: null,
      bam: null,
      choTua: null,
      rafTua: 0,
      taoThemRieng: undefined,
      ...dom,
    };
    p = phien;
    veNen();
    ganChuot(dom.cv);
    phien.boVs = ngheVs(vs);
    phien.ro = new ResizeObserver(() => {
      if (p === phien) coGian();
    });
    phien.ro.observe(dom.san);
    coGian();
    phien.anHien = () => {
      if (document.hidden && phien.may?.dangPhat()) phien.may.dung();
    };
    document.addEventListener("visibilitychange", phien.anHien);

    const napVe = FX.vu?.napVe
      ? FX.vu.napVe()
      : window.StudioVe
        ? Promise.resolve(window.StudioVe)
        : Promise.reject(new Error("Thiếu bộ vẽ video — cập nhật app."));
    napVe
      .then(async (SV) => {
        if (p !== phien) return;
        phien.SV = SV;
        const may = taoMay();
        await may.tua(giayTu(null, vs) || 0);
        if (p !== phien) return;
        phien.cho.remove();
        veGio();
      })
      .catch((e) => {
        if (p === phien) veLoiMay(e);
      });
    return true;
  }

  function go() {
    const ph = p;
    if (!ph) return;
    p = null;
    try {
      ph.boVs?.();
    } catch {}
    for (const bo of ph.boNgheMay) {
      try {
        bo();
      } catch {}
    }
    if (ph.rafTua) cancelAnimationFrame(ph.rafTua);
    try {
      ph.may?.huy();
    } catch (e) {
      console.warn("[vu-sua-xem] huy", e);
    }
    ph.ro?.disconnect();
    document.removeEventListener("visibilitychange", ph.anHien);
    if (ph.host) delete ph.host.dataset.vuSxGan;
    if (ph.root?.isConnected) ph.root.remove();
  }

  // Tự gắn / tự gỡ theo DOM của #video-user (dự phòng khi vu-sua.js không gọi gan()).
  let coLoi = false; // lõi có dangKyPhan → lõi lo vòng đời, tắt tự tìm
  let henTim = 0;
  let soLanTim = 0;
  function timO() {
    henTim = 0;
    if (p && !p.host.isConnected) go();
    if (p || !goc || goc.hidden || coLoi) return;
    const man = FX.videoUser?.manHienTai?.();
    if (man && man.ten !== "sua") return;
    const o = goc.querySelector(CHON_O_GIUA);
    if (!o) {
      soLanTim = 0;
      return;
    }
    if (!FX.vuSua?.du) {
      // Ô đã có nhưng FX.vuSua chưa sẵn — thử lại ít lần.
      if (soLanTim++ < 40) henTim = setTimeout(timO, 150);
      return;
    }
    soLanTim = 0;
    gan(o, FX.vuSua);
  }
  if (goc) {
    new MutationObserver(() => {
      if (p && !p.host.isConnected) go();
      if (!p && !henTim && !coLoi) henTim = setTimeout(timO, 0);
    }).observe(goc, { childList: true, subtree: true });
    // Đang xuất (vu-chung.js bật lớp vu-dang-xuat): dừng phát xem trước để dành GPU cho bộ mã hoá.
    new MutationObserver(() => {
      if (FX.videoUser?.dangXuat?.() && p?.may?.dangPhat()) p.may.dung();
    }).observe(goc, { attributes: true, attributeFilter: ["class"] });
  }

  // ------------------------------------------------------------------ API công khai
  FX.vuSuaXem = {
    mo: (el, vs) => {
      if (!gan(el, vs || FX.vuSua)) throw new Error("Trình sửa chưa có dữ liệu — mở lại dự án.");
    },
    dong: go,
    gan,
    go,
    dangGan: () => !!p,
    phat() {
      if (baoVs || !p?.may || FX.videoUser?.dangXuat?.()) return;
      p.may.phat();
    },
    dung() {
      if (baoVs || !p?.may) return;
      p.may.dung();
    },
    batTat() {
      if (baoVs) return;
      batTat();
    },
    tua(giay) {
      if (baoVs || !p?.may || typeof giay !== "number" || !isFinite(giay)) return;
      henTua(giay);
    },
    veToi(giay) {
      if (!p?.may) return Promise.resolve();
      return p.may.veToi(giay);
    },
    dangPhat: () => !!p?.may?.dangPhat(),
    thoiGian: () => (p?.may ? p.may.thoiGian() : 0),
    thoiLuong: () => (p?.may ? p.may.thoiLuong() : 0),
    xemKet,
    moXemTron,
    may: () => p?.may || null,
    giayPhaoHoa: () => (p?.may ? p.may.giayPhaoHoa() : (p?.vs?.du?.phaoHoa?.giay ?? 0)),
    choNhac: () => (p?.may ? p.may.choNhac() : Promise.resolve(null)),
    datTaoThem(d) {
      if (!p) return;
      p.taoThemRieng = d === undefined ? undefined : d || null;
      veTaoThem();
    },
  };

  // Đăng ký với lõi trình sửa (vu-sua.js nạp TRƯỚC tệp này — xem index.html).
  if (typeof FX.vuSua?.dangKyPhan === "function") {
    try {
      FX.vuSua.dangKyPhan("xem", { mo: FX.vuSuaXem.mo, dong: FX.vuSuaXem.dong });
      coLoi = true;
    } catch (e) {
      console.warn("[vu-sua-xem] dangKyPhan", e);
    }
  }
})();
