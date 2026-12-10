// Thiết kế hiệu ứng video User — TRÌNH SỬA: LÕI (màn "sua", bố cục máy tính kiểu CapCut PC).
//
// Tệp này giữ trạng thái + lịch sử hoàn tác, lưu, phím tắt, khung lưới, thanh trên, và tạo đối tượng
// chung FX.vuSua cho bốn phần còn lại (mỗi phần một tệp, nạp SAU tệp này — xem index.html):
//   vu-sua-xem.js            vùng giữa (canvas StudioVe.MayXem)        → phần "xem"
//   vu-sua-thu-vien.js       cột trái, 8 tab                           → phần "thu-vien"
//   vu-sua-thuoc-tinh.js     cột phải, theo mục đang chọn              → phần "thuoc-tinh"
//   vu-sua-dong-thoi-gian.js timeline dưới                             → phần "dong-thoi-gian"
//   vu-xuat.js               hộp xuất (FX.vuXuat.mo({ id, edit, du }))
//
// ---------------------------------------------------------------------------------------------
// Gắn một phần vào khung lưới (chọn MỘT trong ba cách, cách 1 là chuẩn):
//   1. FX.vuSua.dangKyPhan("xem", { mo(el, vuSua) {…}, dong() {…} })
//      → lõi gọi mo(el) mỗi lần dựng màn (kể cả sau napLai), dong() khi rời màn / trước khi dựng lại.
//   2. Đặt FX.vuSuaXem / FX.vuSuaThuVien / FX.vuSuaThuocTinh / FX.vuSuaDongThoiGian = { mo, dong }.
//   3. Nghe sự kiện "mo" (vung, du): vung = { goc, tren, xem, thuVien, thuocTinh, dongThoiGian }.
//   Ô của từng phần cũng có id cố định: #vu-sua-xem, #vu-sua-thu-vien, #vu-sua-thuoc-tinh,
//   #vu-sua-dong-thoi-gian. Phần chưa có thì lõi vẽ ô "đang làm".
//
// FX.vuSua (đối tượng CỐ ĐỊNH, có ngay lúc nạp tệp; du / edit = null khi màn chưa mở):
//   du                 DuLieuTrinhSua của route K (chỉ đọc)
//   edit               EditJson hiện tại (CHỈ ĐỌC — sửa bằng doi())
//   chon               mục đang chọn: null | { loai: "doan"|"chuyen"|"chuyen-ket"|"hieu-ung"|"push"|"chu"|"khung"|"ket"|"nhac", chiSo? }
//   dauDoc             giây ở đầu đọc
//   daDoi              bool — có thay đổi chưa lưu (studio.js chayNgam() đọc)
//   dangPhat           bool
//   ve                 window.StudioVe (đã nạp trước khi dựng màn)
//   doi(fn, { tam })   fn(editNhap) sửa tại chỗ (hoặc trả bản mới). tam = đang kéo: không kiểm, không ghi
//                      lịch sử. Không tam: kiểm (kiemNhanh của bundle) → sai thì báo + bỏ, trả false.
//                      Xong phát "edit" (edit).
//   chotTam()          thả tay sau một lần kéo: kiểm → hợp lệ thì ghi 1 bước lịch sử, sai thì trả về
//                      bản trước khi kéo + báo. Trả bool.
//   chonMuc(m)         đổi mục chọn (null = bỏ) → "chon" (chon)
//   tua(giay)          người dùng tua → "dau-doc" (giay, { nguon: "nguoi" })
//   phat() / dung() / batTat()   → "phat" (bool). Máy xem (phần "xem") nghe để phát / dừng thật; phát tới
//                      cuối thì máy xem gọi FX.vuSua.dung().
//   baoDauDoc(giay)    MÁY XEM báo giây đang phát → "dau-doc" (giay, { nguon: "xem" }) — máy xem bỏ qua nguon "xem"
//   hoanTac() / lamLai() / coTheHoanTac() / coTheLamLai()
//   luu() → Promise<bool>  POST luu-edit với banGui(). Không làm gì (không ném) khi không có thay đổi hoặc
//                      khi du.taoThem.dangChay (máy chủ từ chối). Sai dữ liệu / lỗi mạng → báo + NÉM lỗi.
//   banGui()           bản sao { ...edit, beats: beats ≤ T, tối đa 400 } — bản gửi máy chủ / bộ xuất
//   napLai()           tải lại /sua và dựng lại cả màn (sau TAO_THEM) → "mo" rồi "nap-lai" (du)
//   on(su, fn) → hàm gỡ;  off(su, fn)
//                      sự kiện: "mo", "edit", "chon", "dau-doc", "phat", "nap-lai", "trang-thai", "dong"
//   Tiện ích cho các phần: T(), mocKet(), moc(), chuHt(), khungHt(), doanTaiDauDoc(), tach(), xoaChon(),
//   xoaDoan(i), nhanBanDoan(i), chenCanh(id), datBeats(ds), kiem(edit), dangTaoThem(), batTheoDoiTaoThem(),
//   moXuat(), thongBao(chu, loi?), idDuAn(), vung(), trangThai(), dangMo()
//
// Khi TAO_THEM đang chạy (du.taoThem.dangChay ≠ null, dự án ở DANG_DUNG) máy chủ TỪ CHỐI luu-edit:
// tắt Lưu / Xuất, không tự lưu khi rời màn, không đặt chan(); lõi tự hỏi vòng dự án mỗi 3 giây, xong
// thì napLai() (bản sửa trong lúc chờ bị thay bằng bản máy chủ — thanh trên có báo trước).
// Sau khi gửi "tao-them" thành công, phần thư viện chỉ cần gọi FX.vuSua.napLai(): lõi thấy dangChay và
// tự theo dõi tới khi xong.
(() => {
  const { $, thoat } = FX;
  if (!FX.videoUser || !FX.vu) {
    console.warn("[vu-sua] thiếu FX.videoUser / FX.vu (vu-chung.js phải nạp trước)");
    return;
  }

  const LICH_SU_MAX = 60;
  const HOI_VONG_MS = 3000;
  const KHOA_KHUNG = "fx-vu-sua-khung";
  const KHUNG_MAC_DINH = { trai: 310, phai: 290, duoi: 270 };
  const GIOI_HAN_KHUNG = { trai: [240, 560], phai: [240, 480], duoi: [180, 480] };
  const GIUA_MIN = 380; // bề rộng tối thiểu vùng xem giữa
  const TEN_PHAN = ["xem", "thu-vien", "thuoc-tinh", "dong-thoi-gian"];
  const PHAN_TOAN_CUC = { xem: "vuSuaXem", "thu-vien": "vuSuaThuVien", "thuoc-tinh": "vuSuaThuocTinh", "dong-thoi-gian": "vuSuaDongThoiGian" };
  const TEN_PHAN_HIEN = { xem: "Trình phát", "thu-vien": "Thư viện", "thuoc-tinh": "Thuộc tính", "dong-thoi-gian": "Dòng thời gian" };

  const kep = (v, a, b) => Math.max(a, Math.min(b, v));
  const sao = (x) => (typeof structuredClone === "function" ? structuredClone(x) : JSON.parse(JSON.stringify(x)));
  const tron2 = (n) => Math.round(n * 100) / 100;
  const SV = () => window.StudioVe;

  // ======================================================================
  // Trạng thái
  // ======================================================================
  const st = {
    el: null, // khung màn (div.vu-man-sua)
    id: null,
    du: null,
    edit: null,
    chon: null,
    dauDoc: 0,
    dangPhat: false,
    daDoi: false,
    lich: [],
    viTri: 0,
    dangLuu: null, // Promise khi đang lưu
    phienSua: 0, // tăng mỗi lần edit đổi — biết có sửa thêm trong lúc lưu không
    loiLuu: null, // câu lỗi lần lưu gần nhất (null = ổn)
    luuLuc: 0,
    ve: null,
    hoiVong: null, // hẹn giờ theo dõi TAO_THEM
    tienDoTaoThem: null,
    phanMo: new Map(), // ten → phần đã mo()
    the: 0, // đánh dấu lượt mở — bỏ kết quả về muộn của lượt cũ
  };
  const dsPhan = new Map(); // ten → { mo, dong }
  const nghe = new Map(); // su → Set<fn>

  function phatSu(su, ...ts) {
    const ds = nghe.get(su);
    if (!ds) return;
    for (const fn of [...ds]) {
      try {
        fn(...ts);
      } catch (e) {
        console.warn("[vu-sua] lỗi khi xử lý sự kiện", su, e);
      }
    }
  }
  function on(su, fn) {
    if (typeof fn !== "function") return () => {};
    if (!nghe.has(su)) nghe.set(su, new Set());
    nghe.get(su).add(fn);
    return () => off(su, fn);
  }
  function off(su, fn) {
    nghe.get(su)?.delete(fn);
  }

  const dangMoMan = () => !!st.el && !!st.du && FX.videoUser.dangMo() && FX.videoUser.manHienTai()?.ten === "sua";
  const dangTaoThem = () => !!st.du?.taoThem?.dangChay;

  // Chữ thô → luôn thoát trước khi vào FX.thongBao (gán innerHTML).
  function thongBao(chu, loi = false) {
    FX.thongBao(thoat(String(chu || "")), loi ? "loi" : "", loi ? 4 : 2.5);
  }

  // ======================================================================
  // Tính toán trên edit (dùng hàm của bundle — một nguồn với web / bộ xuất)
  // ======================================================================
  const T = () => (st.edit ? SV().tongThoiLuong(st.edit) : 0);
  const mocKet = () => (st.edit ? SV().mocKet(st.edit) : 0);
  const moc = () => (st.edit ? SV().mocCacDoan(st.edit) : []);
  const cumKieu = () => SV().kieuCum(st.du?.boCuc || "KIN_MAN", !!st.du?.cum);
  // Mặc định theo khung xuất (edit.xuat): 2/3 · Nửa màn đưa cụm về giữa, chữ nằm dưới khung — cùng
  // phép tính với may-xem.ts chuHt/khungHt và web TrinhSua.tsx (thiếu xuat → đúng bản cũ).
  const khungHt = () => (st.edit ? st.edit.khung ?? SV().khungMacDinh(cumKieu(), st.edit.xuat?.kieu) : null);
  function chuHt() {
    const e = st.edit;
    if (!e) return null;
    const ten = e.vinhDanh?.hienDoi && st.du?.tenDoi ? e.vinhDanh.ten : st.du?.tenNhanVat || "";
    return e.chu ?? SV().chuMacDinh(cumKieu(), ten, undefined, e.xuat ? khungHt().y : undefined);
  }

  // Bản dựng còn hợp lệ không — câu lỗi hoặc null. kiemNhanh của bundle + các điều kiện kiemEdit máy chủ.
  function kiem(x) {
    if (!x || !Array.isArray(x.doan) || !Array.isArray(x.chuyen)) return "Bản sửa hỏng.";
    const loi = SV().kiemNhanh(x);
    if (loi) return loi;
    if (x.chuyen.length !== x.doan.length - 1) return "Số chuyển cảnh phải bằng số đoạn − 1.";
    for (const d of x.doan) {
      const c = st.du?.clip?.[d.clip];
      if (!c) return "Có đoạn dùng cảnh không còn trong dự án.";
      if (d.den > c.giay + 0.05 || d.tu < 0) return "Đoạn vượt quá độ dài cảnh gốc.";
    }
    return null;
  }

  function banGui() {
    if (!st.edit) return null;
    const e = sao(st.edit);
    const tong = SV().tongThoiLuong(e);
    e.beats = (Array.isArray(e.beats) ? e.beats : []).filter((b) => Number.isFinite(b) && b >= 0 && b <= tong).slice(0, 400);
    return e;
  }

  // ======================================================================
  // Sửa + lịch sử hoàn tác
  // ======================================================================
  const dangKeoDo = () => !!st.edit && st.edit !== st.lich[st.viTri];

  function ghiLich(n) {
    st.lich = st.lich.slice(0, st.viTri + 1);
    st.lich.push(n);
    if (st.lich.length > LICH_SU_MAX) st.lich.shift();
    st.viTri = st.lich.length - 1;
  }

  function apEdit(n, { danhDau = true } = {}) {
    st.edit = n;
    st.phienSua++;
    if (danhDau) datDaDoi(true);
    const tong = T();
    if (st.dauDoc > tong) st.dauDoc = Math.max(0, tong - 0.02);
    phatSu("edit", st.edit);
    veThanh();
  }

  function doi(fn, { tam = false } = {}) {
    if (!st.edit || typeof fn !== "function") return false;
    const x = sao(st.edit);
    let n;
    try {
      n = fn(x) ?? x;
    } catch (e) {
      console.warn("[vu-sua] doi()", e);
      thongBao("Không sửa được: " + (e?.message || "lỗi không rõ"), true);
      return false;
    }
    if (!n || typeof n !== "object") return false;
    if (!tam) {
      const loi = kiem(n);
      if (loi) {
        thongBao(loi, true);
        return false;
      }
    }
    apEdit(n);
    if (!tam) ghiLich(n);
    return true;
  }

  // Thả tay sau khi kéo (doi(..., { tam: true })): kiểm rồi chốt 1 bước lịch sử, sai thì trả về bản trước khi kéo.
  function chotTam() {
    if (!st.edit) return false;
    if (!dangKeoDo()) return true; // không có gì kéo
    const loi = kiem(st.edit);
    if (loi) {
      thongBao(loi, true);
      apEdit(st.lich[st.viTri]);
      return false;
    }
    ghiLich(st.edit);
    veThanh();
    return true;
  }

  function diLich(buoc) {
    if (!st.edit) return;
    // Đang kéo dở (bản tạm chưa chốt) mà bấm hoàn tác: bỏ bản tạm trước.
    if (dangKeoDo()) {
      apEdit(st.lich[st.viTri]);
      if (buoc < 0) return;
    }
    const vt = st.viTri + buoc;
    if (vt < 0 || vt >= st.lich.length) return;
    st.viTri = vt;
    if (st.chon) {
      st.chon = null;
      phatSu("chon", null);
    }
    apEdit(st.lich[vt]);
  }
  const hoanTac = () => diLich(-1);
  const lamLai = () => diLich(1);
  const coTheHoanTac = () => st.viTri > 0 || dangKeoDo();
  const coTheLamLai = () => st.viTri < st.lich.length - 1;

  function datDaDoi(b) {
    const v = !!b;
    if (st.daDoi === v) return void capNhatChan();
    st.daDoi = v;
    if (v) st.loiLuu = null;
    capNhatChan();
    phatSu("trang-thai", trangThai());
  }

  // chan(): chỉ khi rời màn mà KHÔNG tự lưu được (lần lưu trước lỗi). Bình thường rời màn là tự lưu
  // (dong()), không cần hỏi thêm. Không đụng chan() của vu-xuat khi đang xuất.
  function capNhatChan() {
    if (!dangMoMan() || FX.videoUser.dangXuat()) return;
    if (st.daDoi && !dangTaoThem() && st.loiLuu) FX.videoUser.chan(`Lần lưu trước bị lỗi (${st.loiLuu}) — rời màn sẽ thử lưu lại, không được thì hỏi tiếp`);
    else FX.videoUser.chan(null);
  }

  // ======================================================================
  // Chọn / đầu đọc / phát
  // ======================================================================
  function chonMuc(m) {
    const moi = m && typeof m === "object" && m.loai ? { ...m } : null;
    const cu = st.chon;
    if (!moi && !cu) return;
    if (moi && cu && moi.loai === cu.loai && moi.chiSo === cu.chiSo) return;
    st.chon = moi;
    phatSu("chon", st.chon);
  }

  function tua(giay) {
    if (!st.edit) return;
    const g = kep(Number(giay) || 0, 0, Math.max(0, T() - 0.02));
    st.dauDoc = g;
    phatSu("dau-doc", g, { nguon: "nguoi" });
  }
  // Máy xem báo giây đang phát (mỗi khung). Không phát "nguoi" để tránh vòng lặp tua ↔ báo.
  function baoDauDoc(giay) {
    if (!st.edit) return;
    const g = kep(Number(giay) || 0, 0, T());
    st.dauDoc = g;
    phatSu("dau-doc", g, { nguon: "xem" });
  }

  function phat() {
    if (!st.edit || st.dangPhat) return;
    if (st.dauDoc >= T() - 0.1) tua(0);
    st.dangPhat = true;
    phatSu("phat", true);
  }
  function dung() {
    if (!st.dangPhat) return;
    st.dangPhat = false;
    phatSu("phat", false);
  }
  const batTat = () => (st.dangPhat ? dung() : phat());

  // ======================================================================
  // Thao tác trên đoạn (dùng chung cho phím tắt, thuộc tính, timeline)
  // ======================================================================
  function doanTaiDauDoc() {
    const m = moc();
    let i = 0;
    for (let k = 0; k < m.length; k++) if (st.dauDoc >= m[k]) i = k;
    return i;
  }
  const doanDangChon = () => (st.chon?.loai === "doan" && Number.isInteger(st.chon.chiSo) && st.edit?.doan[st.chon.chiSo] ? st.chon.chiSo : null);

  function tach() {
    if (!st.edit) return false;
    const e = st.edit;
    const m = moc();
    const i = doanDangChon() ?? doanTaiDauDoc();
    const d = e.doan[i];
    if (!d) return false;
    const giua = d.tu + (st.dauDoc - m[i]);
    const MIN = SV().DOAN_MIN;
    if (st.dauDoc < m[i] || giua - d.tu < MIN || d.den - giua < MIN) {
      thongBao("Đưa đầu đọc vào giữa clip (cách hai đầu ≥ 0,6 giây) rồi tách.", true);
      return false;
    }
    if (e.doan.length >= 12) {
      thongBao("Tối đa 12 đoạn.", true);
      return false;
    }
    const ok = doi((x) => {
      x.doan.splice(i, 1, { ...d, den: tron2(giua) }, { ...d, tu: tron2(giua) });
      x.chuyen.splice(i, 0, SV().taoChuyen("cat"));
    });
    if (ok) chonMuc({ loai: "doan", chiSo: i + 1 });
    return ok;
  }

  function xoaDoan(i) {
    if (!st.edit || !st.edit.doan[i]) return false;
    if (st.edit.doan.length <= 1) {
      thongBao("Phải còn ít nhất một clip.", true);
      return false;
    }
    const ok = doi((x) => {
      x.doan.splice(i, 1);
      x.chuyen.splice(Math.max(0, i - 1), 1);
    });
    if (ok) chonMuc(null);
    return ok;
  }

  function nhanBanDoan(i) {
    if (!st.edit || !st.edit.doan[i]) return false;
    if (st.edit.doan.length >= 12) {
      thongBao("Tối đa 12 đoạn.", true);
      return false;
    }
    const ok = doi((x) => {
      x.doan.splice(i + 1, 0, { ...x.doan[i] });
      x.chuyen.splice(i, 0, SV().taoChuyen("cat"));
    });
    if (ok) chonMuc({ loai: "doan", chiSo: i + 1 });
    return ok;
  }

  // Chèn cảnh từ thư viện (id "chinh:N" / "them:N") sau đoạn đang chọn (hoặc đoạn ở đầu đọc).
  function chenCanh(id) {
    const c = st.du?.clip?.[id];
    if (!st.edit || !c) return false;
    if (st.edit.doan.length >= 12) {
      thongBao("Tối đa 12 đoạn — xoá bớt rồi chèn.", true);
      return false;
    }
    const sau = doanDangChon() ?? doanTaiDauDoc();
    const ok = doi((x) => {
      x.doan.splice(sau + 1, 0, { clip: id, tu: 0, den: tron2(c.giay) });
      x.chuyen.splice(sau, 0, SV().taoChuyen("mix", 0.5));
    });
    if (ok) {
      chonMuc({ loai: "doan", chiSo: sau + 1 });
      thongBao("Đã chèn cảnh");
    }
    return ok;
  }

  function xoaChon() {
    const c = st.chon;
    if (!c || !st.edit) return false;
    const i = c.chiSo;
    switch (c.loai) {
      case "doan":
        return xoaDoan(i);
      case "hieu-ung": {
        if (!st.edit.camera[i]) return false;
        const ok = doi((x) => void x.camera.splice(i, 1));
        if (ok) chonMuc(null);
        return ok;
      }
      case "push": {
        if (!st.edit.push[i]) return false;
        const ok = doi((x) => void x.push.splice(i, 1));
        if (ok) chonMuc(null);
        return ok;
      }
      case "chuyen":
        // Xoá chuyển cảnh = về "cắt thẳng" (số chuyển luôn = số đoạn − 1).
        if (!st.edit.chuyen[i]) return false;
        return doi((x) => void (x.chuyen[i] = SV().taoChuyen("cat")));
      case "chu": {
        const ht = chuHt();
        const ok = doi((x) => void (x.chu = { ...(x.chu ?? ht), bat: false }));
        if (ok) chonMuc(null);
        return ok;
      }
      case "khung": {
        const ht = khungHt();
        const ok = doi((x) => {
          const k = { ...(x.khung ?? ht), nguon: "khong" };
          delete k.mauId;
          x.khung = k;
        });
        if (ok) chonMuc(null);
        return ok;
      }
      default:
        return false;
    }
  }

  // Beat dò được (đã theo dòng thời gian video): ghi vào edit, không thêm bước lịch sử, không tính là "thay
  // đổi" trừ khi danhDau (như web: dò beat tự động không bật "chưa lưu"). Cả lịch sử nhận beat mới để hoàn
  // tác không làm mất beat.
  function datBeats(ds, { danhDau = false } = {}) {
    if (!st.edit) return;
    const b = (Array.isArray(ds) ? ds : []).filter((x) => Number.isFinite(x) && x >= 0 && x <= 60).slice(0, 400);
    const cu = st.edit;
    const n = { ...cu, beats: b };
    st.lich = st.lich.map((e) => (e === cu ? n : { ...e, beats: b }));
    apEdit(n, { danhDau });
  }

  // ======================================================================
  // Lưu
  // ======================================================================
  function trangThai() {
    return { daDoi: st.daDoi, dangLuu: !!st.dangLuu, loiLuu: st.loiLuu, dangTaoThem: dangTaoThem(), luuLuc: st.luuLuc };
  }

  function luu() {
    if (!st.edit || !st.id) return Promise.resolve(false);
    if (dangTaoThem()) return Promise.resolve(false); // máy chủ từ chối luu-edit khi TAO_THEM đang chạy
    if (st.dangLuu) return st.dangLuu;
    if (!st.daDoi) return Promise.resolve(true);
    if (dangKeoDo()) chotTam(); // đang kéo dở: chốt (hoặc trả về) trước
    const ban = banGui();
    const loi = kiem(ban);
    const kq = loi ? null : SV().EditSchema.safeParse(ban);
    if (loi || !kq.success) {
      const chu = loi || "Bản sửa không hợp lệ (" + (kq.error?.issues?.[0]?.path?.join(".") || "?") + ").";
      st.loiLuu = chu;
      capNhatChan();
      veThanh();
      thongBao("Chưa lưu được: " + chu, true);
      return Promise.reject(Object.assign(new Error(chu), { ma: "edit-sai" }));
    }
    const phien = st.phienSua;
    const id = st.id;
    const the = st.the;
    const p = FX.api(`/api/video/du-an/${encodeURIComponent(id)}`, { hanhDong: "luu-edit", edit: kq.data })
      .then(() => {
        if (the !== st.the) return true;
        st.loiLuu = null;
        st.luuLuc = Date.now();
        if (st.phienSua === phien) datDaDoi(false);
        else capNhatChan();
        return true;
      })
      .catch((e) => {
        if (the === st.the) {
          st.loiLuu = e?.message || "lỗi không rõ";
          capNhatChan();
          if (e?.ma !== "can-dang-nhap") thongBao("Chưa lưu được: " + st.loiLuu, true);
        }
        throw e;
      })
      .finally(() => {
        if (the === st.the && st.dangLuu === p) {
          st.dangLuu = null;
          veThanh();
          phatSu("trang-thai", trangThai());
        }
      });
    st.dangLuu = p;
    veThanh();
    phatSu("trang-thai", trangThai());
    return p;
  }

  async function luuBam() {
    if (!st.daDoi) return thongBao("Không có thay đổi cần lưu");
    try {
      if (await luu()) thongBao("Đã lưu");
    } catch {
      /* đã báo trong luu() */
    }
  }

  // ======================================================================
  // Theo dõi TAO_THEM (dự án DANG_DUNG): hỏi vòng G mỗi 3 giây, xong thì napLai()
  // ======================================================================
  function dungTheoDoi() {
    if (st.hoiVong) clearTimeout(st.hoiVong);
    st.hoiVong = null;
  }
  function batTheoDoiTaoThem() {
    if (!dangMoMan() || st.hoiVong) return;
    const the = st.the;
    const vong = async () => {
      st.hoiVong = null;
      if (the !== st.the || !dangMoMan()) return;
      if (document.hidden) {
        st.hoiVong = setTimeout(vong, HOI_VONG_MS); // ẩn cửa sổ: chờ, visibilitychange sẽ hỏi ngay khi hiện
        return;
      }
      try {
        const da = await FX.api(`/api/video/du-an/${encodeURIComponent(st.id)}`);
        if (the !== st.the || !dangMoMan()) return;
        const conChay = da?.trangThai === "DANG_DUNG" && da?.job?.loai === "TAO_THEM" && ["CHO", "DANG_CHAY"].includes(da?.job?.trangThai);
        if (conChay) {
          st.tienDoTaoThem = da.job.tienDo || null;
          veThanh();
          st.hoiVong = setTimeout(vong, HOI_VONG_MS);
          return;
        }
        if (da?.loi) thongBao("AI tạo thêm lỗi: " + da.loi + (da?.job?.kcGiu > 0 ? ` — ${FX.vu.so(da.job.kcGiu)} KC đã về ví` : ""), true);
        else thongBao("AI đã tạo xong — đang nạp lại trình sửa");
        await napLai();
      } catch (e) {
        if (the !== st.the) return;
        if (e?.ma === "can-dang-nhap") return; // hộp đăng nhập đã mở; khiTaiKhoan lo phần còn lại
        st.hoiVong = setTimeout(vong, HOI_VONG_MS * 2);
      }
    };
    st.hoiVong = setTimeout(vong, HOI_VONG_MS);
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && st.hoiVong && dangMoMan()) {
      clearTimeout(st.hoiVong);
      st.hoiVong = null;
      batTheoDoiTaoThem();
    }
  });

  // ======================================================================
  // Khung lưới + thanh trên
  // ======================================================================
  function docKhung() {
    try {
      const v = JSON.parse(localStorage.getItem(KHOA_KHUNG) || "null");
      if (v && ["trai", "phai", "duoi"].every((k) => typeof v[k] === "number" && Number.isFinite(v[k]))) {
        const r = {};
        for (const k of ["trai", "phai", "duoi"]) r[k] = kep(v[k], ...GIOI_HAN_KHUNG[k]);
        return r;
      }
    } catch {}
    return { ...KHUNG_MAC_DINH };
  }
  function ghiKhung(k) {
    try {
      if (k) localStorage.setItem(KHOA_KHUNG, JSON.stringify(k));
      else localStorage.removeItem(KHOA_KHUNG);
    } catch {}
  }
  function apKhung(goc, k) {
    // Ghi cỡ "đặt"; vu-sua.css tính cỡ dùng thật (màn hẹp có thể thu lại).
    goc.style.setProperty("--vu-sua-trai-dat", k.trai + "px");
    goc.style.setProperty("--vu-sua-phai-dat", k.phai + "px");
    goc.style.setProperty("--vu-sua-duoi-dat", k.duoi + "px");
  }

  function dungKhung(el) {
    const du = st.du;
    el.innerHTML = `<div class="vu-sua" tabindex="-1">
      <header class="vu-sua-tren" id="vu-sua-tren">
        <button type="button" class="vu-sua-nut-vuong" data-sua="ve" title="Về trang dự án" aria-label="Về trang dự án">←</button>
        <div class="vu-sua-ten">
          <div class="vu-sua-ten-chinh"></div>
          <div class="vu-sua-ten-phu"><span class="vu-sua-mau"></span> · <span class="vu-sua-luu" aria-live="polite"></span></div>
        </div>
        <div class="vu-sua-tren-giua"></div>
        <div class="vu-sua-tao-them" hidden role="status"></div>
        <button type="button" class="tc-vi vu-sua-vi" data-sua="vi" hidden></button>
        <span class="vu-sua-ngan" aria-hidden="true"></span>
        <button type="button" class="vu-sua-nut-vuong" data-sua="hoan-tac" title="Hoàn tác (Ctrl/⌘+Z)" aria-label="Hoàn tác">↶</button>
        <button type="button" class="vu-sua-nut-vuong" data-sua="lam-lai" title="Làm lại (Ctrl/⌘+Y hoặc Ctrl/⌘+Shift+Z)" aria-label="Làm lại">↷</button>
        <button type="button" class="phu" data-sua="luu" title="Lưu (Ctrl/⌘+S)">Lưu</button>
        <button type="button" class="vu-nut-vang" data-sua="xuat" title="Xuất video bằng máy này — miễn phí">Xuất ↑</button>
      </header>
      <aside class="vu-sua-trai vu-sua-o-phan" id="vu-sua-thu-vien" data-phan="thu-vien" aria-label="Thư viện"></aside>
      <main class="vu-sua-giua vu-sua-o-phan" id="vu-sua-xem" data-phan="xem" aria-label="Trình phát"></main>
      <aside class="vu-sua-phai vu-sua-o-phan" id="vu-sua-thuoc-tinh" data-phan="thuoc-tinh" aria-label="Thuộc tính"></aside>
      <section class="vu-sua-duoi vu-sua-o-phan" id="vu-sua-dong-thoi-gian" data-phan="dong-thoi-gian" aria-label="Dòng thời gian"></section>
      <div class="vu-sua-gian vu-sua-gian-doc vu-sua-gian-trai" data-gian="trai" role="separator" aria-orientation="vertical" title="Kéo để đổi cỡ · nhấp đúp để về mặc định"></div>
      <div class="vu-sua-gian vu-sua-gian-doc vu-sua-gian-phai" data-gian="phai" role="separator" aria-orientation="vertical" title="Kéo để đổi cỡ · nhấp đúp để về mặc định"></div>
      <div class="vu-sua-gian vu-sua-gian-ngang" data-gian="duoi" role="separator" aria-orientation="horizontal" title="Kéo để đổi cỡ · nhấp đúp để về mặc định"></div>
    </div>`;
    const goc = el.firstElementChild;
    apKhung(goc, docKhung());
    goc.querySelector(".vu-sua-ten-chinh").textContent = du.tenNhanVat || "Video vinh danh";
    // du.tenMau là MÀU chữ tên (vd "#FFE7A3"), không phải tên mẫu — app chỉ có mẫu Tri Ân.
    goc.querySelector(".vu-sua-mau").textContent = `Tri Ân · ${du.boCuc === "NUA_MAN" ? "Nửa màn" : "Full màn"} · 1080×1920`;
    FX.vu.veHanhTrinh(goc.querySelector(".vu-sua-tren-giua"), { buoc: 6, gon: true });

    goc.querySelector(".vu-sua-tren").onclick = (ev) => {
      const n = ev.target.closest("[data-sua]");
      if (!n || n.disabled) return;
      const v = n.dataset.sua;
      if (v === "ve") veDuAn();
      else if (v === "hoan-tac") hoanTac();
      else if (v === "lam-lai") lamLai();
      else if (v === "luu") luuBam();
      else if (v === "xuat") moXuat();
      else if (v === "vi") {
        if (!FX.taiKhoan?.dangNhap?.()) FX.moDangNhap?.(() => veVi());
        else FX.moNapKc?.();
      }
    };
    ganKeoGian(goc);
    veThanh();
    veVi();
    return goc;
  }

  // Kéo thanh giãn giữa các cột / trên timeline. Cỡ nhớ trong localStorage (bọc try/catch).
  function ganKeoGian(goc) {
    let keo = null;
    // Cỡ đang hiện thật (đã qua thu nhỏ của màn hẹp) — kéo bắt đầu từ đây để không bị "nhảy".
    const cuaKhung = () => {
      const ds = getComputedStyle(goc).gridTemplateColumns.split(" ").map(parseFloat);
      const dong = getComputedStyle(goc).gridTemplateRows.split(" ").map(parseFloat);
      return {
        trai: Math.round(ds[0]) || KHUNG_MAC_DINH.trai,
        phai: Math.round(ds[ds.length - 1]) || KHUNG_MAC_DINH.phai,
        duoi: Math.round(dong[dong.length - 1]) || KHUNG_MAC_DINH.duoi,
      };
    };
    const baoDoiCo = () => window.dispatchEvent(new Event("resize")); // canvas / timeline đo lại
    for (const g of goc.querySelectorAll("[data-gian]")) {
      g.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0) return;
        ev.preventDefault();
        try {
          g.setPointerCapture(ev.pointerId);
        } catch {}
        keo = { loai: g.dataset.gian, x0: ev.clientX, y0: ev.clientY, goc: cuaKhung(), w: goc.clientWidth, h: goc.clientHeight };
        goc.classList.add("vu-sua-dang-gian", g.dataset.gian === "duoi" ? "vu-sua-gian-dang-ngang" : "vu-sua-gian-dang-doc");
      });
      g.addEventListener("pointermove", (ev) => {
        if (!keo) return;
        const k = { ...keo.goc };
        const [a, b] = GIOI_HAN_KHUNG[keo.loai];
        if (keo.loai === "trai") k.trai = kep(keo.goc.trai + (ev.clientX - keo.x0), a, Math.max(a, Math.min(b, keo.w - k.phai - GIUA_MIN)));
        else if (keo.loai === "phai") k.phai = kep(keo.goc.phai - (ev.clientX - keo.x0), a, Math.max(a, Math.min(b, keo.w - k.trai - GIUA_MIN)));
        else k.duoi = kep(keo.goc.duoi - (ev.clientY - keo.y0), a, Math.max(a, Math.min(b, keo.h - 48 - 260)));
        for (const x of ["trai", "phai", "duoi"]) k[x] = Math.round(k[x]);
        apKhung(goc, k);
      });
      const xong = () => {
        if (!keo) return;
        keo = null;
        goc.classList.remove("vu-sua-dang-gian", "vu-sua-gian-dang-ngang", "vu-sua-gian-dang-doc");
        ghiKhung(cuaKhung());
        baoDoiCo();
      };
      g.addEventListener("pointerup", xong);
      g.addEventListener("pointercancel", xong);
      g.addEventListener("dblclick", () => {
        apKhung(goc, KHUNG_MAC_DINH);
        ghiKhung(null);
        baoDoiCo();
      });
    }
  }

  function veThanh() {
    const goc = st.el?.querySelector(".vu-sua");
    if (!goc || !st.du) return;
    const tt = dangTaoThem();
    const q = (s) => goc.querySelector(s);
    q('[data-sua="hoan-tac"]').disabled = !coTheHoanTac();
    q('[data-sua="lam-lai"]').disabled = !coTheLamLai();
    const nutLuu = q('[data-sua="luu"]');
    nutLuu.disabled = tt || !!st.dangLuu || !st.daDoi;
    nutLuu.textContent = st.dangLuu ? "Đang lưu…" : "Lưu";
    nutLuu.title = tt ? "AI đang tạo thêm cảnh — máy chủ chưa nhận lưu lúc này" : "Lưu (Ctrl/⌘+S)";
    const nutXuat = q('[data-sua="xuat"]');
    nutXuat.disabled = tt || !!st.dangLuu || FX.videoUser.dangXuat();
    nutXuat.title = tt ? "Đợi AI tạo thêm cảnh xong rồi xuất" : "Xuất video bằng máy này — miễn phí";
    const o = q(".vu-sua-luu");
    o.className = "vu-sua-luu";
    o.title = "";
    if (tt) {
      o.textContent = "Chưa lưu được lúc AI đang tạo thêm";
      o.classList.add("vang");
    } else if (st.dangLuu) o.textContent = "Đang lưu…";
    else if (st.loiLuu && st.daDoi) {
      o.textContent = "Lưu lỗi — bấm Lưu để thử lại";
      o.classList.add("loi");
      o.title = st.loiLuu; // title: chữ thô, không cần thoát
    } else if (st.daDoi) {
      o.textContent = "Có thay đổi chưa lưu";
      o.classList.add("vang");
    } else o.textContent = "Đã lưu";
    const bang = q(".vu-sua-tao-them");
    bang.hidden = !tt;
    if (tt) {
      const tien = st.tienDoTaoThem || st.du.taoThem.dangChay?.tienDo || "đang xếp hàng";
      bang.innerHTML = `<span class="vu-quay" aria-hidden="true"></span><span><b>AI đang tạo thêm cảnh</b> · ${thoat(tien)}</span>`;
      bang.title = "Xong sẽ tự nạp lại trình sửa. Sửa lúc này sẽ bị thay bằng bản trên máy chủ.";
    }
  }

  function veVi() {
    const o = st.el?.querySelector(".vu-sua-vi");
    if (!o) return;
    const t = FX.taiKhoan?.lay?.() || null;
    if (!t || FX.taiKhoan?.taiMay?.()) return void (o.hidden = true);
    o.hidden = false;
    if (!t.dangNhap) {
      o.className = "tc-vi vu-sua-vi";
      o.textContent = "Đăng nhập";
      o.title = "Đăng nhập tài khoản GumballZ";
      return;
    }
    const vi = t.vi || null;
    o.className = "tc-vi co vu-sua-vi";
    o.innerHTML = vi ? `💎 <b>${FX.vu.so(vi.soDu)}</b>` : "💎";
    o.title = vi ? `Ví KC: ${FX.vu.so(vi.soDu)} KC${vi.dangGiu > 0 ? ` (đang giữ ${FX.vu.so(vi.dangGiu)})` : ""} — bấm để nạp` : "Ví KC — bấm để nạp";
  }
  FX.nghe?.((lyDo) => {
    if ((lyDo === "tai-khoan" || lyDo === "ai") && dangMoMan()) veVi();
  });

  // ======================================================================
  // Các phần (xem / thư viện / thuộc tính / timeline)
  // ======================================================================
  function dangKyPhan(ten, phan) {
    if (!TEN_PHAN.includes(ten) || !phan || typeof phan.mo !== "function")
      throw new Error('dangKyPhan cần tên "xem" | "thu-vien" | "thuoc-tinh" | "dong-thoi-gian" và { mo(el) }');
    dsPhan.set(ten, phan);
    // Màn đang mở mà phần đăng ký muộn: gắn ngay.
    if (dangMoMan() && !st.phanMo.has(ten)) {
      const el = st.el.querySelector(`[data-phan="${ten}"]`);
      if (el) moPhan(ten, el);
    }
  }
  function layPhan(ten) {
    const p = dsPhan.get(ten) || FX[PHAN_TOAN_CUC[ten]];
    return p && typeof p.mo === "function" ? p : null;
  }
  function moPhan(ten, el) {
    const p = layPhan(ten);
    el.textContent = "";
    if (!p) {
      el.innerHTML = `<div class="vu-sua-trong"><b>${thoat(TEN_PHAN_HIEN[ten])}</b><span>Phần này đang được làm — có ở bản app sau.</span></div>`;
      return;
    }
    try {
      st.phanMo.set(ten, p);
      const kq = p.mo(el, api);
      if (kq && typeof kq.catch === "function")
        kq.catch((e) => {
          console.warn("[vu-sua] mo phần", ten, e);
          if (el.isConnected) el.innerHTML = `<div class="vu-sua-trong"><b>${thoat(TEN_PHAN_HIEN[ten])}</b><span>Không mở được: ${thoat(e?.message || "lỗi không rõ")}</span></div>`;
        });
    } catch (e) {
      console.warn("[vu-sua] mo phần", ten, e);
      el.innerHTML = `<div class="vu-sua-trong"><b>${thoat(TEN_PHAN_HIEN[ten])}</b><span>Không mở được: ${thoat(e?.message || "lỗi không rõ")}</span></div>`;
    }
  }
  function dongCacPhan() {
    for (const [ten, p] of st.phanMo) {
      try {
        p.dong?.();
      } catch (e) {
        console.warn("[vu-sua] dong phần", ten, e);
      }
    }
    st.phanMo.clear();
  }

  function vung() {
    const g = st.el?.querySelector(".vu-sua");
    if (!g) return null;
    return {
      goc: g,
      tren: g.querySelector("#vu-sua-tren"),
      xem: g.querySelector("#vu-sua-xem"),
      thuVien: g.querySelector("#vu-sua-thu-vien"),
      thuocTinh: g.querySelector("#vu-sua-thuoc-tinh"),
      dongThoiGian: g.querySelector("#vu-sua-dong-thoi-gian"),
    };
  }

  // ======================================================================
  // Nạp dữ liệu + dựng màn
  // ======================================================================
  function napDu(du) {
    st.du = du;
    const e = sao(du.edit);
    // Như web: chưa có beat lưu thì dùng beat của nhạc mẫu.
    if ((!Array.isArray(e.beats) || !e.beats.length) && Array.isArray(du.beatsMau) && du.beatsMau.length) e.beats = du.beatsMau.slice(0, 400);
    st.edit = e;
    st.lich = [e];
    st.viTri = 0;
    st.chon = null;
    st.dauDoc = 0;
    st.dangPhat = false;
    st.daDoi = false;
    st.loiLuu = null;
    st.dangLuu = null;
    st.phienSua++;
    st.tienDoTaoThem = du.taoThem?.dangChay?.tienDo || null;
  }

  async function taiDu(id) {
    const [ve, du] = await Promise.all([FX.vu.napVe(), FX.api(`/api/video/du-an/${encodeURIComponent(id)}/sua`)]);
    if (!du || !du.edit || !du.clip || !du.loop) throw new Error("Máy chủ trả dữ liệu trình sửa không đủ — thử lại.");
    return { ve, du };
  }

  function dungMan() {
    dongCacPhan();
    const goc = dungKhung(st.el);
    for (const ten of TEN_PHAN) moPhan(ten, goc.querySelector(`[data-phan="${ten}"]`));
    capNhatChan();
    dungTheoDoi();
    if (dangTaoThem()) batTheoDoiTaoThem();
    setTimeout(() => goc.isConnected && !goc.contains(document.activeElement) && goc.focus({ preventScroll: true }), 0);
    return goc;
  }

  // Màn sửa ẩn #vu-thanh (anThanh) → khối lỗi phải có đường về, không thì kẹt.
  function veLoiSua(el, err, tuyChon) {
    FX.vu.veLoi(el, err, tuyChon);
    const khoi = el.querySelector(".vu-khoi-loi");
    if (!khoi) return;
    let hang = khoi.querySelector(".vu-trong-nut");
    if (!hang) {
      hang = document.createElement("div");
      hang.className = "vu-trong-nut";
      khoi.appendChild(hang);
    }
    const nut = document.createElement("button");
    nut.type = "button";
    nut.className = "phu";
    nut.textContent = "← Video của tôi";
    nut.onclick = () => FX.videoUser.di("danh-sach", {}, { goc: true });
    hang.appendChild(nut);
  }

  async function mo(el, thamSo = {}) {
    const id = String(thamSo.id || "");
    st.the++;
    const the = st.the;
    st.el = el;
    st.id = id;
    st.du = null;
    st.edit = null;
    el.innerHTML = `<div class="vu-dang-tai"><span class="vu-quay to" aria-hidden="true"></span><span>Đang mở trình sửa…</span></div>`;
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
      veLoiSua(el, new Error("Mã dự án không hợp lệ."), { tieuDe: "Không mở được trình sửa" });
      return;
    }
    let kq;
    try {
      kq = await taiDu(id);
    } catch (e) {
      if (the !== st.the) return;
      if (e?.status === 409 || e?.ma === "chua-dung-xong") {
        thongBao("Video chưa dựng xong — chưa mở được trình sửa.", true);
        FX.videoUser.di("du-an", { id }, { thay: true });
        return;
      }
      if (e?.status === 404 && e?.ma !== "chua-mo") {
        veLoiSua(el, new Error("Không tìm thấy dự án này (có thể thuộc tài khoản khác)."), { tieuDe: "Không có dự án" });
        return;
      }
      veLoiSua(el, e, { tieuDe: "Không mở được trình sửa", thuLai: () => mo(el, thamSo) });
      return;
    }
    if (the !== st.the || st.el !== el || !el.isConnected) return;
    st.ve = kq.ve;
    napDu(kq.du);
    dungMan();
    phatSu("mo", vung(), st.du);
    if (thamSo.xuatNgay) {
      // Mở hộp xuất sau khi các phần đã dựng xong (một khung hình).
      requestAnimationFrame(() => setTimeout(() => the === st.the && dangMoMan() && moXuat(), 0));
    }
  }

  async function napLai() {
    if (!st.el || !st.id || !st.du) return false;
    const the = st.the;
    const el = st.el;
    dung();
    dungTheoDoi();
    let kq;
    try {
      kq = await taiDu(st.id);
    } catch (e) {
      if (the !== st.the) return false;
      if (e?.status === 409 || e?.ma === "chua-dung-xong") {
        thongBao("Dự án chưa mở được trình sửa lúc này — về trang dự án.", true);
        st.daDoi = false;
        FX.videoUser.di("du-an", { id: st.id }, { thay: true });
        return false;
      }
      thongBao("Không nạp lại được trình sửa: " + (e?.message || "lỗi không rõ"), true);
      if (dangTaoThem()) batTheoDoiTaoThem();
      return false;
    }
    if (the !== st.the || st.el !== el || !el.isConnected) return false;
    st.ve = kq.ve;
    const dauDoc = st.dauDoc;
    napDu(kq.du);
    dungMan();
    phatSu("mo", vung(), st.du);
    phatSu("nap-lai", st.du);
    if (dauDoc > 0) tua(dauDoc);
    return true;
  }

  function huyMan() {
    dung();
    dungTheoDoi();
    dongCacPhan();
    phatSu("dong");
    st.the++;
    st.el = null;
    st.du = null;
    st.edit = null;
    st.chon = null;
    st.lich = [];
    st.viTri = 0;
    st.daDoi = false;
    st.loiLuu = null;
    st.dangLuu = null;
    st.dauDoc = 0;
  }

  // Rời màn: tự lưu nếu có thay đổi (trừ khi TAO_THEM đang chạy). Lưu lỗi → hỏi bỏ thay đổi hay ở lại.
  async function dong() {
    if (FX.videoUser.dangXuat()) {
      // vu-chung đã hỏi "Huỷ xuất và rời" (chan của vu-xuat) — huỷ bản xuất đang chạy.
      try {
        if (typeof FX.vuXuat?.huy === "function") FX.vuXuat.huy();
        else FX.vuXuat?.dong?.();
      } catch {}
    }
    dung();
    if (st.du && st.daDoi && !dangTaoThem()) {
      try {
        await luu();
      } catch (e) {
        if (e?.ma === "can-dang-nhap") return false; // hộp đăng nhập đã mở — đăng nhập lại rồi rời
        const bo = await FX.vu.hoi({
          tieuDe: "Chưa lưu được bản sửa",
          chu: `${e?.message || "Lỗi không rõ"}\nRời màn bây giờ sẽ mất các thay đổi chưa lưu.`,
          dongY: "Bỏ thay đổi và rời",
          huy: "Ở lại",
          nguyHiem: true,
        });
        if (!bo) return false;
      }
    }
    huyMan();
    return true;
  }

  function veDuAn() {
    FX.videoUser.di("du-an", { id: st.id }, { thay: true });
  }

  function moXuat() {
    if (!dangMoMan()) return;
    if (dangTaoThem()) return thongBao("Đợi AI tạo thêm cảnh xong rồi xuất.", true);
    if (FX.videoUser.dangXuat()) return;
    if (dangKeoDo() && !chotTam()) return;
    const loi = kiem(st.edit);
    if (loi) return thongBao("Chưa xuất được: " + loi, true);
    if (typeof FX.vuXuat?.mo !== "function") return thongBao("Phần xuất video đang được làm — có ở bản app sau.", true);
    dung();
    try {
      FX.vuXuat.mo({ id: st.id, edit: banGui(), du: st.du });
    } catch (e) {
      thongBao("Không mở được hộp xuất: " + (e?.message || "lỗi không rõ"), true);
    }
  }

  // Đăng nhập / đăng xuất / đổi tài khoản trong lúc đang sửa: dự án không còn thuộc phiên → về danh sách.
  function khiTaiKhoan(tk) {
    veVi();
    if (!st.du) return;
    st.daDoi = false; // không còn lưu được bằng phiên cũ
    if (!tk?.dangNhap) thongBao("Đã đăng xuất — bản sửa chưa lưu không còn lưu được.", true);
    FX.videoUser.di("danh-sach", {}, { goc: true });
  }

  // ======================================================================
  // Phím tắt (chỉ khi lớp video đang mở + màn "sua" + không có hộp nào phủ)
  // ======================================================================
  function dangGoChu(dich) {
    if (!dich || !(dich instanceof Element)) return false;
    if (dich.isContentEditable || dich.tagName === "TEXTAREA" || dich.tagName === "SELECT") return true;
    return dich.tagName === "INPUT" && !["range", "color", "checkbox", "radio", "button"].includes(dich.type);
  }
  function coHopPhu() {
    if (FX.hop?.dangMo?.()) return true;
    const tk = $("tk-hop");
    if (tk && !tk.hidden) return true;
    if (FX.videoUser.dangXuat()) return true;
    if (FX.vuXuat?.dangMo?.()) return true;
    return !!document.querySelector("#video-user .vu-sua-lop-phu:not([hidden])");
  }
  window.addEventListener("keydown", (ev) => {
    if (!dangMoMan() || ev.defaultPrevented || ev.isComposing) return;
    if (coHopPhu()) return;
    const dich = ev.target;
    if (dangGoChu(dich)) return;
    const ctrl = ev.ctrlKey || ev.metaKey;
    const k = (ev.key || "").toLowerCase();
    if (ev.code === "Space" && !ctrl) {
      ev.preventDefault();
      batTat();
    } else if (ctrl && k === "b") {
      ev.preventDefault();
      dung();
      tach();
    } else if (ctrl && k === "z") {
      ev.preventDefault();
      diLich(ev.shiftKey ? 1 : -1);
    } else if (ctrl && k === "y") {
      ev.preventDefault();
      lamLai();
    } else if (ctrl && k === "s") {
      ev.preventDefault();
      if (!dangTaoThem()) luuBam();
    } else if (!ctrl && (ev.key === "Delete" || ev.key === "Backspace")) {
      if (st.chon) {
        ev.preventDefault();
        xoaChon();
        document.activeElement?.blur?.();
      }
    } else if (!ctrl && (ev.key === "ArrowLeft" || ev.key === "ArrowRight")) {
      if (dich?.type === "range") return; // ← → đang chỉnh thanh trượt
      ev.preventDefault();
      dung();
      tua(st.dauDoc + (ev.key === "ArrowLeft" ? -1 : 1) * (ev.shiftKey ? 1 : 1 / 30));
    } else if (ev.key === "Escape") {
      if (st.chon) {
        ev.preventDefault();
        chonMuc(null);
      }
    }
  });

  // ======================================================================
  // Đối tượng chung FX.vuSua
  // ======================================================================
  const api = {
    get du() {
      return st.du;
    },
    get edit() {
      return st.edit;
    },
    get chon() {
      return st.chon;
    },
    get dauDoc() {
      return st.dauDoc;
    },
    set dauDoc(g) {
      baoDauDoc(g);
    },
    get daDoi() {
      return !!st.du && st.daDoi;
    },
    get dangPhat() {
      return st.dangPhat;
    },
    get ve() {
      return st.ve || window.StudioVe || null;
    },
    get dangLuu() {
      return !!st.dangLuu;
    },
    doi, chotTam, chonMuc, tua, baoDauDoc, phat, dung, batTat,
    hoanTac, lamLai, coTheHoanTac, coTheLamLai, luu, banGui, napLai, on, off,
    dangKyPhan, vung, trangThai,
    T, mocKet, moc, chuHt, khungHt, doanTaiDauDoc, tach, xoaChon, xoaDoan, nhanBanDoan, chenCanh, datBeats, kiem,
    dangTaoThem, batTheoDoiTaoThem, moXuat, thongBao,
    idDuAn: () => st.id,
    dangMo: dangMoMan,
  };
  FX.vuSua = api;

  FX.videoUser.dangKy("sua", { mo, dong, khiTaiKhoan, nut: "danh-sach", anThanh: true, khongCuon: true });
})();
