// ĐỒNG HỒ CHỦ — chạy một Bộ hiệu ứng.
//
// Máy chủ giữ thời gian. Cùng một lúc nó:
//   • gửi cho lớp phủ (socket.io) toàn bộ keyframe của Element đã thay sẵn toạ
//     độ thật, để lớp phủ tự vẽ 60 khung/giây (lớp phủ dùng chung noi-suy.js);
//   • tự đẩy tham số filter (độ phồng má…) và độ rung camera lên OBS ~60 lần/giây.
//
// Nguyên tắc dọn dẹp: chạy xong, bị cắt ngang bởi lượt mới, hay OBS rớt rồi nối
// lại — filter LUÔN về 0 và tắt, camera LUÔN về đúng vị trí cũ. Một camera idol
// kẹt méo giữa buổi live là lỗi tệ nhất mà app này có thể gây ra.
const path = require("node:path");
const obs = require("./obs");
const hh = require("./hinh-hoc");
const { trangThaiTai, giaTriTai, doDai } = require("../../public/shared/noi-suy");

const { MAU: MAU_FILTER } = require("../../public/shared/mau-filter");
const ChinhNhanh = require("../../public/shared/chinh-nhanh");
const caiDat = require("./cai-dat");

// OBS đọc tệp shader thật trên ổ đĩa — bản cài để obs-shaders ngoài gói asar (app.asar.unpacked).
const THU_MUC_SHADER = path.join(__dirname, "obs-shaders").replace(/app\.asar([\\/])/, "app.asar.unpacked$1");
// Mỗi track filter một filter OBS riêng (hai track "phồng" trong một bộ không giẫm lên nhau).
const TEN_FILTER = (mau, so) => `GumballZ FX · ${mau} #${so}`;
const trungTinhCua = (tenFilter) => MAU_FILTER[String(tenFilter).slice("GumballZ FX · ".length).split(" #")[0]]?.trungTinh || { do_manh: 0 };
const NHIP_MS = 1000 / 60;
const TRE_LOP_PHU_MS = Number(process.env.FX_TRE_LOP_PHU_MS ?? 130);

let io = null;
let luot = null; // lượt đang chạy
let soLuot = 0;

// Những thứ đã đụng vào OBS mà chưa trả lại — giữ ngoài `luot` để lượt sau dọn được của lượt trước.
const canTraLai = {
  filter: new Map(), // "nguon|ten" -> { nguon, ten }
  viTri: new Map(), // "canh|id" -> { canh, id, t: transform gốc (vị trí, cỡ, xoay, khung) }
};

function datIo(x) {
  io = x;
}

// "@ma.x+0.04" → số. Còn lại để nguyên.
function thayDiem(giaTri, diem) {
  if (typeof giaTri !== "string" || giaTri[0] !== "@") return giaTri;
  const m = /^@(\w+)(?:\.(x|y))?([+-][\d.]+)?$/.exec(giaTri);
  if (!m || !diem[m[1]]) return 0;
  const goc = m[2] ? diem[m[1]][m[2]] : diem[m[1]];
  return typeof goc === "number" ? goc + (m[3] ? Number(m[3]) : 0) : goc;
}

function thayTatCa(obj, diem) {
  if (Array.isArray(obj)) return obj.map((x) => thayTatCa(x, diem));
  if (obj && typeof obj === "object") {
    const kq = {};
    for (const k in obj) kq[k] = thayTatCa(obj[k], diem);
    return kq;
  }
  return thayDiem(obj, diem);
}

// Các điểm đã khoanh (ma, tran, mat…) — đọc kiểu mới { diem: {ma: {...}} } và kiểu cũ 0.1 (maUv/maManHinh).
function diemDaKhoanh(thietLap) {
  const ds = { ...(thietLap.diem || {}) };
  if (!ds.ma && (thietLap.maUv || thietLap.maManHinh)) {
    ds.ma = { u: thietLap.maUv?.u, v: thietLap.maUv?.v, x: thietLap.maManHinh?.x, y: thietLap.maManHinh?.y, banKinh: thietLap.banKinh, banKinhManHinh: thietLap.banKinhManHinh };
  }
  return ds;
}

// Chuẩn bị ngữ cảnh cho một lượt: toạ độ các điểm trên màn hình, nguồn camera thật.
async function dungNguCanh(thietLap) {
  const nc = { coObs: obs.daNoi(), W: 1080, H: 1920, diem: {}, diemUv: {}, vaiTro: {} };
  const ds = diemDaKhoanh(thietLap);
  // Không có OBS vẫn chạy được phần lớp phủ (xem trước trong trình duyệt).
  for (const [id, d] of Object.entries(ds)) {
    nc.diem[id] = { x: d.x ?? 0.5, y: d.y ?? 0.4 };
    nc.diemUv[id] = { u: d.u ?? 0.5, v: d.v ?? 0.4, banKinh: d.banKinh || 0.12, banKinhManHinh: d.banKinhManHinh || 0.06 };
  }
  if (!nc.diem.ma) {
    nc.diem.ma = { x: 0.5, y: 0.4 };
    nc.diemUv.ma = { u: 0.5, v: 0.4, banKinh: 0.12, banKinhManHinh: 0.06 };
  }
  if (!nc.coObs || !thietLap.nguon) return nc;
  try {
    const { W, H } = await obs.kichThuocManHinh();
    nc.W = W;
    nc.H = H;
    nc.canh = await obs.canhDangPhat();
    const { id, t } = await obs.layTransform(nc.canh, thietLap.nguon);
    nc.vaiTro.CAM_IDOL = { canh: nc.canh, nguon: thietLap.nguon, id, t };
    // Camera có thể đã bị kéo đi từ lúc khoanh: tính lại vị trí trên màn hình từ uv đã lưu.
    for (const [ten, d] of Object.entries(nc.diemUv)) {
      const p = hh.uvSangManHinh(t, d.u, d.v);
      nc.diem[ten] = { x: p.x / W, y: p.y / H };
      d.banKinhManHinh = hh.banKinhManHinh(t, d.banKinh) / H;
    }
  } catch (err) {
    nc.loiObs = "Không tìm thấy nguồn \"" + thietLap.nguon + "\" trong cảnh đang phát: " + err.message;
  }
  return nc;
}

// ---------------------------------------------------------------------------
// Hàng đợi: quà / tín hiệu tới dồn dập thì chạy LẦN LƯỢT, không cắt nhau.
// Bấm "Chạy thử" trong Studio (catNgang) thì cắt lượt đang chạy và xoá hàng đợi.
// ---------------------------------------------------------------------------
const TOI_DA_HANG_DOI = 20;
const CHO_TOI_DA_MS = 60_000; // chờ quá 1 phút thì bỏ — hiệu ứng trễ cả phút là vô nghĩa
const CHAN_LAP_MS = 400; // cửa bật nguồn: một sự kiện OBS bị bắn hai lần liền chỉ tính một
const CHAN_LAP_CHUYEN_CANH_MS = 60;
const hangDoi = [];
const lanCuoi = new Map(); // bo.id + goc → thời điểm
// "Đang bận" không chỉ là có `luot` (27-11-2026, mô phỏng lỗi BL-Z6LA9 "cam bay đi rồi mất"): còn lúc một lượt đang
// KHỞI ĐỘNG (chayNgay chưa tới chỗ gán luot — chờ OBS / kiểm lớp), lúc lượt vừa xong đang TRẢ OBS, và khe NGHỈ 150 ms
// trước khi lượt chờ trong hàng chạy. Trước đây quà tới đúng những khe đó được chạy NGAY rồi bị lượt kế cắt sau
// ~0,1 s (hay hai lượt khởi động chồng nhau, một lượt mất không báo).
let dangKhoi = 0; // số chayNgay đang khởi động
let dangDon = 0; // số ketThuc đang trả OBS
let henTiep = null; // hẹn chayTiep sau khe nghỉ
// Thế hệ: "Chạy thử" (catNgang) và nút Dừng tăng số này → lượt nào đang KHỞI ĐỘNG dở (chờ OBS) tự bỏ, không chạy chồng
// / không cắt lượt mới hơn (soát 27-11: bấm Chạy thử đúng lúc một quà đang khởi động → quà cũ cắt Chạy thử).
let theHe = 0;
// Bộ FX Trò chơi đã gọi lần cuối lúc nào: gọi lại cùng bộ trong 30 s = bộ LẶP (mở màn chỉ gọi một lần mỗi màn).
const goiTroChoi = new Map();
const ban = () => Boolean(luot || dangKhoi || dangDon || henTiep || hangDoi.length);
// Bộ FX của Trò chơi GumballZ Live: lượt lặp mang goc "live:tro-choi", hiệu ứng hết giờ "live:tro-choi-het".
const GOC_TRO_CHOI = "live:tro-choi";
const GOC_TRO_CHOI_HET = "live:tro-choi-het";

// chinhTam: hệ số chỉnh nhanh TẠM ({to,toc,manh}) — nút "▶ Chạy thử trên OBS" khi người dùng đang kéo thanh
// mà chưa bấm Lưu. Không có thì chayNgay dùng hệ số đã lưu của bộ (caiDat "chinh_nhanh").
async function chay(bo, thietLap, goc = "studio", { catNgang = false, chinhTam = null } = {}) {
  // Chỉ chặn lặp ở cửa chuyển cảnh / bật nguồn (OBS hay bắn đúp sự kiện). Gọi link thì
  // KHÔNG chặn: hai người tặng cùng món sát nhau là hai lượt thật, phải chạy đủ.
  const khoa = bo.id + "|" + goc;
  const bayGio = Date.now();
  // Cửa chuyển cảnh: từ 09-11 vào / ra cảnh mồi bằng cú cắt, mỗi lần phần mềm kia chuyển cảnh là
  // đúng MỘT sự kiện — combo bấm nhanh (0,1–0,3s/lần) phải đếm đủ, nên chỉ lọc trùng thật (< 60ms).
  const nguongChan = /chuyển cảnh/.test(goc) ? CHAN_LAP_CHUYEN_CANH_MS : /bật nguồn/.test(goc) ? CHAN_LAP_MS : 0;
  if (nguongChan && !catNgang && bayGio - (lanCuoi.get(khoa) || 0) < nguongChan) return { boQua: "trùng tín hiệu" };
  lanCuoi.set(khoa, bayGio);
  if (catNgang) {
    hangDoi.length = 0;
    theHe++;
    return chayNgay(bo, thietLap, goc, chinhTam);
  }
  // Tự lành: hàng còn món mà không còn gì đang chạy / chờ hẹn (lượt trước hỏng giữa chừng) → hẹn chạy tiếp.
  if (hangDoi.length && !luot && !dangKhoi && !dangDon && !henTiep) henTiep = setTimeout(chayTiepSauNghi, 0);
  // Bộ LẶP của Trò chơi lúc Studio bận: không xếp hàng (quà khách đi trước) — trả `tong` để GumballZ Live (cả bản cũ
  // 1.9.27–1.9.29 không hỏi bận trước) tự gửi lại khi rảnh.
  if (goc === GOC_TRO_CHOI) {
    const truoc = goiTroChoi.get(bo.id);
    goiTroChoi.set(bo.id, bayGio);
    if (goiTroChoi.size > 50) goiTroChoi.delete(goiTroChoi.keys().next().value);
    if (truoc && bayGio - truoc < 30_000 && ban()) {
      const con = luot ? Math.max(0.05, luot.tong - (Date.now() - luot.batDau) / 1000) : 0.3;
      return { boQua: "đang bận", tong: Math.round(con * 1000) / 1000 };
    }
  }
  // Hết giờ trò chơi: bỏ các lượt lặp còn chờ (màn đã hết) và CHEN LÊN ĐẦU hàng — không cắt hiệu ứng quà đang chạy.
  if (goc === GOC_TRO_CHOI_HET) {
    for (let i = hangDoi.length - 1; i >= 0; i--) if (hangDoi[i].goc === GOC_TRO_CHOI) hangDoi.splice(i, 1);
    if (!ban()) return chayNgay(bo, thietLap, goc, chinhTam);
    hangDoi.unshift({ bo, thietLap, goc, chinhTam, luc: bayGio });
    io?.emit("fx-hang-doi", hangDoi.length);
    return { xepHang: 1 };
  }
  if (!ban()) return chayNgay(bo, thietLap, goc, chinhTam);
  // Trò chơi GumballZ Live (27-11-2026): bộ "lặp trong lúc đếm" gửi lại liên tục. Cùng bộ đó đang chờ sẵn trong hàng thì
  // không xếp thêm — nếu không, hàng đầy bộ lặp và hiệu ứng quà phải chờ sau cả chục lượt lặp.
  if (/^live:tro-choi/.test(goc) && hangDoi.some((v) => v.bo.id === bo.id && v.goc === goc)) return { boQua: "đã có trong hàng" };
  if (hangDoi.length >= TOI_DA_HANG_DOI) return { boQua: "hàng đợi đầy" };
  hangDoi.push({ bo, thietLap, goc, chinhTam, luc: bayGio });
  io?.emit("fx-hang-doi", hangDoi.length);
  return { xepHang: hangDoi.length };
}

function chayTiep() {
  if (luot || dangKhoi || dangDon) return; // lượt khác đã chạy (vd "Chạy thử" cắt ngang) — nó xong sẽ gọi lại
  while (hangDoi.length) {
    const v = hangDoi.shift();
    io?.emit("fx-hang-doi", hangDoi.length);
    if (Date.now() - v.luc > CHO_TOI_DA_MS) {
      console.warn("[hang-doi] bỏ", v.bo.id, "(" + v.goc + "): chờ quá", CHO_TOI_DA_MS / 1000, "s");
      continue;
    }
    chayNgay(v.bo, v.thietLap, v.goc, v.chinhTam).catch(() => {});
    return;
  }
}

// Hệ số chỉnh nhanh đã lưu của một bộ (cài đặt máy). Rác / thiếu → null (= mặc định).
function heSoDaLuu(id) {
  const m = caiDat.get("chinh_nhanh", {});
  return m && typeof m === "object" ? m[id] || null : null;
}

// Trước mỗi lượt (23-11-2026): index.js gắn hàm tự lo lớp phủ / lớp sau trong cảnh đang phát (máy mới thiết lập
// thiếu "Lớp sau" → tách nền xong phía sau trống → MÀN ĐEN). Lỗi / chậm quá 2 giây thì bỏ qua, vẫn chạy hiệu ứng.
let kiemTruoc = null;
function datKiemTruoc(fn) {
  kiemTruoc = fn;
}

async function chayNgay(bo, thietLap, goc, chinhTam) {
  dangKhoi++;
  let xongKhoi = false;
  const heKhoi = () => {
    if (xongKhoi) return;
    xongKhoi = true;
    dangKhoi--;
  };
  try {
    return await chayNgayTrong(bo, thietLap, goc, chinhTam, heKhoi);
  } finally {
    heKhoi();
    // Khởi động hỏng (OBS lỗi…) mà hàng còn món: đừng để hàng kẹt chờ một lượt không bao giờ xong.
    if (!luot && !dangKhoi && !dangDon && !henTiep && hangDoi.length) henTiep = setTimeout(chayTiepSauNghi, 150);
  }
}

function chayTiepSauNghi() {
  henTiep = null;
  chayTiep();
}

async function chayNgayTrong(bo, thietLap, goc, chinhTam, heKhoi) {
  const theHeLuc = theHe;
  if (kiemTruoc) await Promise.race([kiemTruoc(bo, thietLap).catch((e) => console.warn("[kiem-truoc]", e.message)), new Promise((r) => setTimeout(r, 2000))]);
  if (theHe !== theHeLuc) return { boQua: "bị Chạy thử / Dừng thay" };
  // CHỈNH NHANH áp đúng MỘT chỗ này: mọi đường chạy (nút Chạy, quà, link /chay, GumballZ Live, hàng đợi, kích hoạt)
  // đều qua đây → lớp phủ nhận elements/tracks đã biến đổi, `tong` bên dưới tính từ bo đã biến đổi.
  // Bản thử (banthu-*) → apDung trả nguyên bo.
  bo = ChinhNhanh.apDung(bo, chinhTam || heSoDaLuu(bo.id));
  await dungLai("lượt mới", { giuHangDoi: true });
  const id = ++soLuot;
  const nc = await dungNguCanh(thietLap);
  const tracks = thayTatCa(bo.tracks.filter((x) => !x.tat), nc.diem);
  // Mưa tim / pháo giấy chỉ là lớp phủ (lớp phủ tự chạy hết đuôi) — phần OBS không cần chờ.
  const tong = Math.max(...tracks.map((tr) => (tr.keyframes ? doDai(tr.keyframes) : (tr.t || 0) + (tr.viec === "mua" ? 0 : tr.giay || 0))), 0) + 0.15;

  // Filter: tạo/cập nhật + bật TRƯỚC khi đồng hồ chạy (giá trị keyframe đầu — thường là trung tính).
  const filters = [];
  let soFilter = 0;
  for (const tr of tracks.filter((x) => x.loai === "filter")) {
    const vt = nc.vaiTro[tr.nguon || "CAM_IDOL"];
    const mau = MAU_FILTER[tr.mau];
    soFilter++;
    if (!vt || !mau) continue;
    const ten = TEN_FILTER(tr.mau, soFilter);
    const caiDat = { ...mau.trungTinh };
    if (mau.loai === "shader_filter") Object.assign(caiDat, { from_file: true, shader_file_name: path.join(THU_MUC_SHADER, mau.tep) });
    if (mau.coTam) {
      const tenDiem = String(tr.tam || "@ma").replace(/^@/, "").split(".")[0];
      const dTam = nc.diemUv[tenDiem] || nc.diemUv.ma;
      Object.assign(caiDat, { tam_x: dTam.u, tam_y: dTam.v, ban_kinh: dTam.banKinh });
    }
    for (const [k, v] of Object.entries(mau.co || {})) caiDat[k] = tr.co?.[k] ?? v.macDinh;
    Object.assign(caiDat, trangThaiTai(tr.keyframes, 0));
    try {
      await obs.damBaoFilter(vt.nguon, ten, mau.loai, caiDat);
      await obs.guiYeuCau("SetSourceFilterEnabled", { sourceName: vt.nguon, filterName: ten, filterEnabled: true });
      canTraLai.filter.set(vt.nguon + "|" + ten, { nguon: vt.nguon, ten, trungTinh: mau.trungTinh });
      filters.push({ tr, nguon: vt.nguon, ten, cuoi: {} });
    } catch (err) {
      nc.loiObs = (nc.loiObs ? nc.loiObs + " · " : "") + `Không tạo được filter ${mau.ten}` + (mau.loai === "shader_filter" ? " (cần plugin obs-shaderfilter)" : "") + ": " + err.message;
    }
  }

  // Tách nền idol: filter bật trong khoảng [t, t + giay]. Tạo sẵn (tắt) trước khi đồng hồ chạy
  // để mô hình AI nạp xong, tới lúc bật không bị khựng.
  //   cach "ai"         → plugin obs-backgroundremoval (filter "background_removal"), tách người bằng AI tại máy
  //   cach "phong-xanh" → chroma_key_filter_v2 có sẵn trong OBS (idol ngồi trước phông xanh lá)
  const tachNen = [];
  let soTach = 0;
  for (const tr of tracks.filter((x) => x.loai === "tach-nen")) {
    const vt = nc.vaiTro[tr.nguon || "CAM_IDOL"];
    soTach++;
    if (!vt) continue;
    const phongXanh = tr.cach === "phong-xanh";
    const loai = phongXanh ? "chroma_key_filter_v2" : "background_removal";
    const ten = `GumballZ FX · tach-nen #${soTach}`;
    // AI: TẮT "bỏ qua khung giống khung trước" (enable_image_similarity) — mặc định plugin bật, nên lúc
    // vừa bật filter nó chưa tính mặt nạ nào và XOÁ SẠCH cả người (đã gặp 07-11). Chỉ tốn thêm CPU
    // trong mấy giây hiệu ứng. temporal_smooth_factor thấp để người hiện ngay, không mờ dần vào.
    const caiDat = phongXanh
      ? { key_color_type: "green", similarity: tr.doNhay ?? 420, smoothness: 80 }
      : { enable_image_similarity: false, temporal_smooth_factor: 0.5, threshold: tr.nguong ?? 0.5 };
    try {
      if (!phongXanh && (await obs.coLoaiFilter("background_removal")) === false) throw new Error("chưa cài plugin obs-backgroundremoval — camera vẫn bay nhưng chưa tách được người");
      await obs.damBaoFilter(vt.nguon, ten, loai, caiDat);
      canTraLai.filter.set(vt.nguon + "|" + ten, { nguon: vt.nguon, ten, trungTinh: null });
      tachNen.push({ nguon: vt.nguon, ten, tu: tr.t || 0, den: (tr.t || 0) + (tr.giay || 3), bat: false });
    } catch (err) {
      nc.loiObs = (nc.loiObs ? nc.loiObs + " · " : "") + "Tách nền: " + err.message;
    }
  }

  // Track chuyển động nguồn camera (zoom, lắc, xoay, trượt…) + sự kiện rung — gộp thành MỘT
  // transform mỗi nhịp cho mỗi nguồn, tính từ transform GỐC (lưu ở canTraLai để luôn trả lại được).
  const tracksNguon = tracks.filter((x) => x.loai === "nguon" && x.keyframes?.length);
  const suKien = tracks.filter((x) => x.loai === "su-kien").map((x) => ({ ...x, daChay: false }));
  const rung = []; // { vaiTro, tu, den, bienDoPx }
  const vaiTroDong = new Set([...tracksNguon.map((x) => x.nguon || "CAM_IDOL")]);

  // Nguồn trình duyệt trong OBS vẽ trễ ~1 nhịp sau khi nhận gói (đo 08-11: bom chưa tới mà camera
  // đã văng). Cho phần OBS (camera, filter, tách nền) chờ lớp phủ một chút để khoảnh khắc va chạm khớp.
  const batDau = Date.now() + TRE_LOP_PHU_MS;
  if (theHe !== theHeLuc) return { boQua: "bị Chạy thử / Dừng thay" }; // filter đã bật: lượt mới / nút Dừng tự trả OBS
  luot = { id, bo: bo.id, batDau, tong, filters, rung, hen: null, nc };
  heKhoi();

  // Lớp phủ nhận một gói duy nhất: tự vẽ theo đồng hồ của nó (lệch vài ms trên localhost, không đáng kể).
  io?.emit("fx-chay", {
    id,
    boId: bo.id,
    goc: goc,
    elements: bo.elements.filter((e) => e.anh || e.chu).map((e) => ({ ...e, url: e.anh ? `/bo-hieu-ung/${bo.id}/${e.anh}` : null })),
    tracks: tracks.filter((x) => x.loai === "overlay" || x.loai === "nen" || (x.loai === "su-kien" && x.viec !== "rung")),
    tong,
    banKinh: nc.diemUv.ma?.banKinhManHinh || 0.06,
  });

  const daGui = new Map(); // vaiTro → chuỗi transform vừa gửi (khỏi gửi trùng)
  const nhipTrong = () => {
    if (!luot || luot.id !== id) return;
    const t = (Date.now() - batDau) / 1000;

    for (const f of filters) {
      const gt = trangThaiTai(f.tr.keyframes, t);
      const doi = {};
      for (const k in gt) if (Math.abs((f.cuoi[k] ?? -1e9) - gt[k]) > 0.0005) doi[k] = Number(gt[k].toFixed(4));
      if (Object.keys(doi).length) {
        Object.assign(f.cuoi, doi);
        obs.guiNhanh("SetSourceFilterSettings", { sourceName: f.nguon, filterName: f.ten, filterSettings: doi, overlay: true });
      }
    }

    for (const tn of tachNen) {
      const muon = t >= tn.tu && t < tn.den;
      if (muon !== tn.bat) {
        tn.bat = muon;
        obs.guiNhanh("SetSourceFilterEnabled", { sourceName: tn.nguon, filterName: tn.ten, filterEnabled: muon });
      }
    }

    for (const sk of suKien) {
      if (sk.daChay || t < sk.t) continue;
      sk.daChay = true;
      if (sk.viec === "rung" && nc.vaiTro[sk.nguon || "CAM_IDOL"]) {
        rung.push({ vaiTro: sk.nguon || "CAM_IDOL", tu: t, den: t + (sk.giay || 0.3), bienDoPx: (sk.bienDo ?? 0.01) * nc.W });
        vaiTroDong.add(sk.nguon || "CAM_IDOL");
      }
    }

    for (const ten of vaiTroDong) {
      const vt = nc.vaiTro[ten];
      if (!vt) continue;
      let dx = 0, dy = 0, k = 1, xoay = 0, sx = 1, sy = 1, conHoatDong = false;
      for (const tr of tracksNguon) {
        if ((tr.nguon || "CAM_IDOL") !== ten) continue;
        const st = trangThaiTai(tr.keyframes, t);
        dx += (st.dx || 0) * nc.W;
        dy += (st.dy || 0) * nc.H;
        k *= st.scale ?? 1;
        sx *= st.sx ?? 1;
        sy *= st.sy ?? 1;
        xoay += st.xoay || 0;
        if (t <= doDai(tr.keyframes)) conHoatDong = true;
      }
      for (const r of rung) {
        if (r.vaiTro !== ten || t >= r.den) continue;
        const tat = 1 - (t - r.tu) / (r.den - r.tu); // rung mạnh nhất lúc đầu rồi tắt dần
        dx += Math.sin(t * 95) * r.bienDoPx * tat;
        dy += Math.cos(t * 71) * r.bienDoPx * 0.6 * tat;
        conHoatDong = true;
      }
      const khoa = vt.canh + "|" + vt.id;
      // Lấy transform GỐC: lượt trước đang dở thì gốc là cái đã lưu, không phải cái đang lệch.
      if (!canTraLai.viTri.has(khoa)) canTraLai.viTri.set(khoa, { canh: vt.canh, id: vt.id, t: vt.t });
      const goc0 = canTraLai.viTri.get(khoa).t;
      const tf = conHoatDong || k !== 1 || sx !== 1 || sy !== 1 || xoay || dx || dy ? bienDoi(goc0, dx, dy, k, xoay, sx, sy) : traTransform(goc0);
      const chuoi = JSON.stringify(tf);
      if (daGui.get(ten) !== chuoi) {
        daGui.set(ten, chuoi);
        obs.guiNhanh("SetSceneItemTransform", { sceneName: vt.canh, sceneItemId: vt.id, sceneItemTransform: tf });
      }
    }

    if (t >= tong) {
      ketThuc(id, "xong");
      return;
    }
    luot.hen = setTimeout(nhip, NHIP_MS);
  };
  // Một nhịp ném lỗi (dữ liệu keyframe hỏng…) thì khép lượt — trước đây `luot` ở lại mãi, hàng đợi kẹt.
  const nhip = () => {
    try {
      nhipTrong();
    } catch (e) {
      console.warn("[nhip]", e?.message || e);
      ketThuc(id, "lỗi").catch(() => {});
    }
  };
  nhip();

  return { id, tong, loiObs: nc.loiObs || null, coObs: nc.coObs, diem: nc.diem };
}

async function ketThuc(id, lyDo) {
  if (!luot || luot.id !== id) return;
  clearTimeout(luot.hen);
  luot = null;
  dangDon++;
  try {
    await traLaiOBS();
  } catch (e) {
    console.warn("[tra-obs]", e?.message || e); // lỗi trả OBS không được làm kẹt hàng đợi
  } finally {
    dangDon--;
  }
  io?.emit("fx-xong", { id, lyDo });
  // Nghỉ một nhịp rồi chạy lượt đang xếp hàng. Quà tới trong khe này xếp hàng (ban() = true), không chạy chen.
  if (luot || dangKhoi) return; // "Chạy thử" đã cắt ngang trong lúc trả OBS
  clearTimeout(henTiep);
  henTiep = setTimeout(chayTiepSauNghi, 150);
}

async function dungLai(lyDo = "dừng", { giuHangDoi = false } = {}) {
  if (!giuHangDoi) {
    hangDoi.length = 0;
    io?.emit("fx-hang-doi", 0);
    theHe++; // nút Dừng: lượt đang khởi động dở cũng bỏ
  }
  if (luot) {
    const id = luot.id;
    clearTimeout(luot.hen);
    luot = null;
    io?.emit("fx-xong", { id, lyDo });
  }
  dangDon++;
  try {
    await traLaiOBS();
  } finally {
    dangDon--;
  }
}

// Trả OBS về như cũ: filter về 0 + tắt, camera về vị trí gốc. Gọi cả khi vừa nối
// lại OBS (lỡ máy chủ khởi động lại giữa lượt thì filter còn bật trong OBS).
async function traLaiOBS() {
  if (!obs.daNoi()) return;
  for (const [khoa, f] of canTraLai.filter) {
    try {
      if (f.trungTinh !== null) await obs.guiYeuCau("SetSourceFilterSettings", { sourceName: f.nguon, filterName: f.ten, filterSettings: f.trungTinh || { do_manh: 0 }, overlay: true });
      await obs.guiYeuCau("SetSourceFilterEnabled", { sourceName: f.nguon, filterName: f.ten, filterEnabled: false });
    } catch {}
    canTraLai.filter.delete(khoa);
  }
  for (const [khoa, v] of canTraLai.viTri) {
    try {
      await obs.guiYeuCau("SetSceneItemTransform", { sceneName: v.canh, sceneItemId: v.id, sceneItemTransform: traTransform(v.t) });
    } catch {}
    canTraLai.viTri.delete(khoa);
  }
}

// Vừa nối OBS: tắt mọi filter "GumballZ FX · …" còn sót trên nguồn camera đã thiết lập.
async function donSotKhiNoi(nguon) {
  if (!nguon) return;
  try {
    const { filters } = await obs.guiYeuCau("GetSourceFilterList", { sourceName: nguon });
    for (const f of filters || []) {
      if (!String(f.filterName).startsWith("GumballZ FX · ") || !f.filterEnabled) continue;
      await obs.guiYeuCau("SetSourceFilterSettings", { sourceName: nguon, filterName: f.filterName, filterSettings: trungTinhCua(f.filterName), overlay: true }).catch(() => {});
      await obs.guiYeuCau("SetSourceFilterEnabled", { sourceName: nguon, filterName: f.filterName, filterEnabled: false }).catch(() => {});
    }
  } catch {}
}

// Transform gốc → những trường cần gửi lại để trả nguồn về y như cũ.
function traTransform(g) {
  const tf = { positionX: g.positionX, positionY: g.positionY, rotation: g.rotation || 0 };
  if ((g.boundsType || "OBS_BOUNDS_NONE") === "OBS_BOUNDS_NONE") Object.assign(tf, { scaleX: g.scaleX, scaleY: g.scaleY });
  else Object.assign(tf, { boundsType: g.boundsType, boundsWidth: g.boundsWidth, boundsHeight: g.boundsHeight });
  return tf;
}

// Dời (dx, dy px), phóng k lần và xoay thêm `xoay` độ QUANH TÂM hình (không quanh góc neo của OBS).
// sx / sy: giãn riêng chiều ngang / dọc của chính hình (trước khi xoay) — ép bẹp, kéo dài.
// Nguồn đã xoay sẵn trong OBS (vd. nhóm "Cam ngang" 90°): mọi thứ tính trong hệ trục CỦA HÌNH
// (chưa xoay), rồi xoay theo góc gốc + góc thêm. Góc gốc = 0 thì y hệt cách tính cũ.
function bienDoi(g, dx, dy, k, xoay, sx = 1, sy = 1) {
  // sx / sy trong bộ là ngang / dọc THEO MÀN HÌNH (khung xem trước ép đúng như vậy; "bẹp dí xuống
  // đất" = sy nhỏ). Hình đã dựng đứng bằng góc xoay 90° / 270° thì ngang màn hình là trục dọc của
  // hình → đổi chỗ. (Góc lệch kiểu 30° thì OBS không ép xiên được — lấy bội số 90° gần nhất.)
  const gocGan = ((Math.round((g.rotation || 0) / 90) % 4) + 4) % 4;
  if (gocGan % 2 === 1) [sx, sy] = [sy, sx];
  const hop = hh.hopHienThi(g); // hộp khi chưa xoay — tương đối với điểm neo
  const cxu = hop.x + hop.w / 2, cyu = hop.y + hop.h / 2;
  const tam = hh.tamHinh(g); // tâm thật trên màn hình
  const cx = tam.x, cy = tam.y;
  const goc = ((((g.rotation || 0) + xoay) * Math.PI) / 180);
  let vx = (g.positionX - cxu) * k * sx, vy = (g.positionY - cyu) * k * sy;
  // Khung (bounds) kiểu giữ tỉ lệ thì OBS không chịu ép méo → tạm đổi sang kiểu "kéo giãn" đúng bằng
  // hình đang hiện (nhìn y hệt), rồi mới giãn riêng từng chiều. traTransform trả lại kiểu khung cũ.
  const loaiKhung = g.boundsType || "OBS_BOUNDS_NONE";
  const doiKhung = loaiKhung !== "OBS_BOUNDS_NONE" && loaiKhung !== "OBS_BOUNDS_STRETCH" && (sx !== 1 || sy !== 1);
  const w2 = hop.w * k * sx, h2 = hop.h * k * sy;
  if (doiKhung) {
    const n = hh.lechNeo(g.alignment, w2, h2);
    vx = n.x - w2 / 2;
    vy = n.y - h2 / 2;
  }
  const tf = {
    positionX: cx + dx + vx * Math.cos(goc) - vy * Math.sin(goc),
    positionY: cy + dy + vx * Math.sin(goc) + vy * Math.cos(goc),
    // obs-websocket chỉ nhận rotation trong [-360, 360] — vượt là TỪ CHỐI cả lệnh (camera đứng hình
    // giữa chừng, đã gặp 07-11 với "xoay tít" 1080°). Quy về [0, 360): nhìn y hệt.
    rotation: ((((g.rotation || 0) + xoay) % 360) + 360) % 360,
  };
  if (loaiKhung === "OBS_BOUNDS_NONE") Object.assign(tf, { scaleX: g.scaleX * k * sx, scaleY: g.scaleY * k * sy });
  else if (doiKhung) Object.assign(tf, { boundsType: "OBS_BOUNDS_STRETCH", boundsWidth: w2, boundsHeight: h2 });
  else Object.assign(tf, { boundsType: loaiKhung, boundsWidth: g.boundsWidth * k * sx, boundsHeight: g.boundsHeight * k * sy });
  return tf;
}

function dangChay() {
  if (luot) return { id: luot.id, bo: luot.bo, t: (Date.now() - luot.batDau) / 1000, tong: luot.tong, hangDoi: hangDoi.length };
  // Chưa có lượt nhưng đang khởi động / dọn / nghỉ / còn hàng: vẫn là BẬN (GumballZ Live hỏi trước khi gửi lượt lặp).
  return ban() ? { id: null, bo: null, t: 0, tong: 0.2, hangDoi: hangDoi.length } : null; // ~khe nghỉ còn lại
}

// Gói lớp phủ của một bộ, KHÔNG đụng OBS (23-11-2026) — cho nguồn Browser riêng của cảnh trò chơi
// (/fx.live?canh=…, xem canh-tro-choi.js) tự vẽ lặp. Cùng phép biến đổi với chayNgay (chỉnh nhanh, điểm khoanh).
function goiLopPhu(bo, thietLap) {
  bo = ChinhNhanh.apDung(bo, heSoDaLuu(bo.id));
  const diem = {};
  let banKinh = 0.06;
  for (const [id, d] of Object.entries(diemDaKhoanh(thietLap || {}))) {
    diem[id] = { x: d.x ?? 0.5, y: d.y ?? 0.4 };
    if (id === "ma" && d.banKinhManHinh) banKinh = d.banKinhManHinh;
  }
  if (!diem.ma) diem.ma = { x: 0.5, y: 0.4 };
  const tracks = thayTatCa(bo.tracks.filter((x) => !x.tat), diem);
  const tong = Math.max(...tracks.map((tr) => (tr.keyframes ? doDai(tr.keyframes) : (tr.t || 0) + (tr.viec === "mua" ? 0 : tr.giay || 0))), 0) + 0.15;
  return {
    id: "canh:" + bo.id,
    boId: bo.id,
    goc: "canh",
    elements: bo.elements.filter((e) => e.anh || e.chu).map((e) => ({ ...e, url: e.anh ? `/bo-hieu-ung/${bo.id}/${e.anh}` : null })),
    tracks: tracks.filter((x) => x.loai === "overlay" || x.loai === "nen" || (x.loai === "su-kien" && x.viec !== "rung")),
    tong,
    banKinh,
  };
}

module.exports = { heSoDaLuu, datIo, datKiemTruoc, chay, dungLai, donSotKhiNoi, dangChay, thayTatCa, giaTriTai, diemDaKhoanh, bienDoi, traTransform, goiLopPhu };
