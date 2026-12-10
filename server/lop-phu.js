// Lớp phủ màn hình: MỘT trang OBS mang nhiều khối — bảng xếp hạng thả tim và
// các danh sách quà tặng — mỗi khối một chỗ riêng trên khung hình.
//
// Vì sao một trang chứ không phải mỗi khối một URL: mỗi Browser Source là một
// trình duyệt riêng trong OBS, tốn RAM riêng, và mỗi cái lại phải căn chỉnh
// kích thước, vị trí bằng tay trong OBS. Một trang phủ kín khung hình thì
// người dùng dán ĐÚNG MỘT URL, còn việc khối nào nằm đâu thì kéo thả ngay trong
// app — xem public/likeboard-admin.
//
// Module này giữ hai thứ:
//   • cấu hình: khối nào hiện, nằm ở đâu, to cỡ nào; mỗi danh sách quà là một
//     lưới cột × dòng CỐ ĐỊNH, mỗi chỗ trong lưới hoặc trống (null) hoặc là một
//     ô quà. Ghi xuống settings mỗi lần đổi.
//   • tổng quà của buổi live: mỗi ô đã nhận bao nhiêu món, trị giá bao nhiêu
//     kim cương. Ghi xuống settings (có hãm nhịp), để lỡ tắt app giữa buổi thì
//     mở lên các con số vẫn còn.
//
// Nhiều danh sách (28-09-2026, theo yêu cầu chủ): mỗi danh sách là một khối
// riêng trên lớp phủ — kéo, đổi cỡ, bật tắt riêng — và hiện theo một trong hai
// kiểu: "luoi" (ô vuông, ảnh trồi lên mép trên) hoặc "thanh" (thanh ngang: ảnh
// bên trái, chữ bên phải). Các tuỳ chọn về số và hiệu ứng thì dùng chung.
//
// Hủ quà (28-09-2026, tính năng trả phí "hu-qua" — xem server/tinh-nang.js):
// một cái hủ thuỷ tinh trên lớp phủ, mỗi món quà rơi vào thành một viên, quà
// càng đắt viên càng to, đầy thì tràn ra màn hình; phía trên có thanh báo ai
// vừa tặng gì. Ở đây giữ cấu hình, danh sách viên đang có trong hủ (lưu lại để
// OBS nạp lại trang hay tắt app giữa buổi thì hủ vẫn đầy như cũ), và phát sự
// kiện "hu" cho từng món. Vật lý rơi, chồng, tràn là việc của trang overlay.
//
// Không đụng tới database trực tiếp ngoài ba khoá settings, và không biết gì
// về socket.io — index.js nghe sự kiện "update" / "hu" / "hu-du" rồi tự phát đi.
const { EventEmitter } = require("events");

const KHOA_CAU_HINH = "lop_phu";
// Đã xét "khách cũ về chế độ Thủ công" chưa (một lần mỗi máy) — xem load().
const KHOA_CHE_DO_CU = "lop_phu_tro_choi_che_do_cu";
const KHOA_TONG = "lop_phu_tong";
const KHOA_HU = "lop_phu_hu";
const KHOA_HU_TOP = "lop_phu_hu_top";
const KHOA_HU_TROM = "lop_phu_hu_trom";

// Một danh sách là một "thực đơn" cho người xem đọc lướt: quá chừng này ô thì
// nó chiếm nửa khung hình và không ai đọc hết.
// 31-10-2026 chủ nâng lên 12 cột × 12 dòng (đủ cả lưới 144 ô): có "Cuộn trên sóng"
// thì lưới dài không còn phải hiện hết một lúc.
const TOI_DA_COT = 12;
const TOI_DA_HANG = 12;
const TOI_DA_O = 144;
const TOI_DA_DS = 6;
const KIEU = ["luoi", "thanh"];
const CUON = ["tat", "ngang", "doc"];

// Coi là buổi live MỚI khi phòng im hẳn quá khoảng này rồi mới vào lại. Rớt
// mạng vài chục giây, Chrome đọc TikTok tự dựng lại — đều ngắn hơn nhiều. Một
// lần rớt mà xoá sạch tổng quà giữa buổi thì người xem thấy mục tiêu tụt về 0.
const PHIEN_MOI_SAU_MS = 15 * 60 * 1000;

// Gộp các lượt cập nhật dồn dập (phòng đông, combo) thành một lượt phát mỗi
// khoảng này. Trang overlay tự chạy số nên không mất gì về mặt nhìn.
const NHIP_PHAT_MS = 250;
// Ghi tổng xuống đĩa thưa hơn nữa: đây chỉ là lưới đỡ cho một lần tắt app.
const NHIP_GHI_MS = 3000;

// Bảng thả tim nằm đúng chỗ cũ (góc dưới phải, cách mép 16px trên khung
// 1080×1920) để máy đã dán URL cũ vào OBS mở bản mới lên thấy y nguyên.
const KHOI_LIKEBOARD = { hien: true, ngang: "phai", doc: "duoi", x: 16 / 1080, y: 16 / 1920, co: 1 };
// Hủ quà: góc dưới bên trái, chừa chỗ cho khung bình luận TikTok phía dưới.
const KHOI_HU = { hien: true, ngang: "trai", doc: "duoi", x: 0.03, y: 0.2, co: 1 };
// Vòng quay may mắn (04-10-2026: dời vào Lớp phủ — nay là "Tính năng nâng
// cao" — thành một khối như hủ): góc trên phải, dưới thanh tên kênh TikTok.
// Nội dung và luật của vòng quay vẫn ở server/vong-quay.js; ở đây chỉ chỗ đứng.
const KHOI_VQ = { hien: true, ngang: "phai", doc: "tren", x: 0.03, y: 0.12, co: 1 };
// Trò chơi Hủ quà (27-10-2026, chủ): hai khối kéo thả RIÊNG, mặc định giữa màn
// hình (không dính vào hủ). "tramgap" = nhân vật trộm đứng trên trạm tời (khối
// rộng 260 × cao 322 ở khung 1080); "maybay" = độ cao đường bay của máy bay trả
// quà (khối 420 × 215). x / y tính từ mép trái / trên để tâm khối vào giữa.
const KHOI_TRAM = { hien: true, ngang: "trai", doc: "tren", x: Math.round(((1080 - 260) / 2 / 1080) * 10000) / 10000, y: Math.round(((1920 - 322) / 2 / 1920) * 10000) / 10000, co: 1 };
const KHOI_BAY = { hien: true, ngang: "trai", doc: "tren", x: Math.round(((1080 - 420) / 2 / 1080) * 10000) / 10000, y: 0.24, co: 1 };

// Khung vinh danh (28-10-2026, chủ: "để mục khung BXH vô URL lớp phủ luôn"):
// một khối của Lớp phủ, mặc định giữa phía trên khung hình. Nội dung (thẻ,
// khung, ai lên Top) vẫn ở server/vinh-danh.js; ở đây chỉ chỗ đứng / cỡ / bật tắt.
const KHOI_VD = { hien: true, ngang: "trai", doc: "tren", x: 0.0, y: 0.06, co: 1 };

// Live Fest (21-11-2026, chủ — mẫu: cột icon sự kiện Live Fest của TikTok): một
// khối TĨNH chỉ để người xem biết tặng món nào được điểm — dòng "1 xu = 2 điểm",
// các quà Live Fest, phiếu, dòng "1 phiếu = 1 điểm". Không đếm gì. Mặc định TẮT:
// máy đang live mở bản mới không tự dưng thấy một cột lạ trên sóng. Quà chọn từ
// kho quà (trang cài tự điền món có chữ "fest" đúng giá khi kho đã học).
// Mép TRÁI: mép phải đã có danh sách quà mặc định và vòng quay.
const KHOI_LF = { hien: false, ngang: "trai", doc: "tren", x: 0.01, y: 0.1, co: 1 };
// Quà Live Fest THẬT của đợt này (21-11-2026, chủ: "mở app là đã điền sẵn"), đọc
// từ /webcast/gift/list của một phòng LIVE VN (tên tiếng Việt). Năm món đầu theo
// đúng cột mẫu (1 · 99 · 299 · 2999 · 9999) bật sẵn; hai món 1599 có trong sự kiện
// nhưng không nằm trên cột mẫu nên để TẮT sẵn — bật ở trang cài nếu muốn.
// Phiếu Live Fest không phải món quà (không có trong danh sách quà) — vẽ SVG.
const LF_ANH = (ma) => `https://p16-webcast.tiktokcdn.com/img/alisg/webcast-sg/resource/${ma}.png~tplv-obj.webp`;
const LF_QUA_MAC_DINH = [
  { giftId: "1444192", ten: "LIVE FEST 26", kimCuong: 1, anh: LF_ANH("b0b440049293eda3417b84fc38509f9e"), hien: true },
  { giftId: "1444195", ten: "Nhà thám hiểm FEST", kimCuong: 99, anh: LF_ANH("bbc20119febe901ad92142bbeee58d20"), hien: true },
  { giftId: "1444198", ten: "Năng lượng FEST", kimCuong: 299, anh: LF_ANH("643b667609e655a3720a756cd1faaded"), hien: true },
  { giftId: "1444186", ten: "Nhạc sĩ FEST", kimCuong: 1599, anh: LF_ANH("9f330019109efbff27d27e544fd5f003"), hien: false },
  { giftId: "1444188", ten: "Vũ công FEST", kimCuong: 1599, anh: LF_ANH("adc8dae696e194007b1a0aebad828f61"), hien: false },
  { giftId: "1444204", ten: "Giờ diễn FEST!", kimCuong: 2999, anh: LF_ANH("b4b66f3dbd21d8363ad934b8e40a8908"), hien: true },
  { giftId: "1444208", ten: "Thế giới FEST", kimCuong: 9999, anh: LF_ANH("68a216f3fc9632aa6a4472f866101eaa"), hien: true },
];
const LF_TOI_DA_QUA = 8;

// Máy đã có cấu hình Live Fest từ trước (ô trống, chờ kho quà học): ô nào còn
// trống mà trùng giá một món mặc định chưa dùng thì điền món đó. Ô người dùng đã
// chọn quà thì không đụng. Trả true nếu có điền.
function dienQuaLiveFest(lf) {
  if (!lf || !Array.isArray(lf.qua)) return false;
  const daDung = new Set(lf.qua.map((q) => q.giftId).filter(Boolean));
  let doi = false;
  lf.qua = lf.qua.map((q) => {
    if (q.anh || q.giftId) return q;
    const m = LF_QUA_MAC_DINH.find((x) => !daDung.has(x.giftId) && x.kimCuong === q.kimCuong);
    if (!m) return q;
    daDung.add(m.giftId);
    doi = true;
    return { ...q, giftId: m.giftId, ten: m.ten, anh: m.anh };
  });
  return doi;
}
function liveFestMacDinh() {
  return {
    huong: "doc", // doc | ngang
    tenQua: false, // tên quà nhỏ dưới icon
    gia: true, // giá xu dưới icon
    xu: { hien: true, so: 1, diem: 2 }, // dòng "1 xu = 2 điểm"
    phieu: { hien: true }, // icon phiếu
    dongPhieu: { hien: true, so: 1, diem: 1 }, // dòng "1 phiếu = 1 điểm"
    qua: LF_QUA_MAC_DINH.map((q, i) => ({ id: `lf${i + 1}`, ...q })),
  };
}

const TRO_CHOI_TROM_MAC_DINH = [
  { giftId: "6064", ten: "GG", anh: "https://p16-webcast.tiktokcdn.com/img/maliva/webcast-va/3f02fa9594bd1495ff4e8aa5ae265eef~tplv-obj.webp", kimCuong: 1 },
  { giftId: "6427", ten: "Hat and Mustache", anh: "https://p16-webcast.tiktokcdn.com/img/maliva/webcast-va/2f1e4f3f5c728ffbfa35705b480fdc92~tplv-obj.webp", kimCuong: 99 },
  { giftId: "5509", ten: "Sunglasses", anh: "https://p16-webcast.tiktokcdn.com/img/alisg/webcast-sg/08af67ab13a8053269bf539fd27f3873.png~tplv-obj.webp", kimCuong: 199 },
  { giftId: "7168", ten: "Money Gun", anh: "https://p16-webcast.tiktokcdn.com/img/maliva/webcast-va/e0589e95a2b41970f0f30f6202f5fce6~tplv-obj.webp", kimCuong: 500 },
];
const TRO_CHOI_CUU_MAC_DINH = [
  { giftId: "7934", ten: "Heart Me", anh: "https://p16-webcast.tiktokcdn.com/img/alisg/webcast-sg/resource/composed.b326356a360b67b367c5cae58fe337b1.png~tplv-resize:258:258.webp", kimCuong: 1 },
  { giftId: "5659", ten: "Paper Crane", anh: "https://p16-webcast.tiktokcdn.com/img/alisg/webcast-sg/0f158a08f7886189cdabf496e8a07c21~tplv-obj.webp", kimCuong: 99 },
  { giftId: "6267", ten: "Corgi", anh: "https://p16-webcast.tiktokcdn.com/img/maliva/webcast-va/148eef0884fdb12058d1c6897d1e02b9~tplv-obj.webp", kimCuong: 299 },
  { giftId: "5897", ten: "Swan", anh: "https://p16-webcast.tiktokcdn.com/img/maliva/webcast-va/97a26919dbf6afe262c97e22a83f4bf1~tplv-obj.webp", kimCuong: 699 },
];
const TOI_DA_QUA_TRO_CHOI = 24;
// Chế độ CHUYÊN NGHIỆP (28-10-2026, chủ — mặc định): mỗi phe một "quà gọi" nhỏ.
// Người xem tặng quà gọi, rồi trong CHO_KICH_MS tặng tiếp một món bất kỳ: món
// đó quyết định bậc theo giá trị của nó (và dùng để kích hoạt, không rơi vào
// hủ). Chế độ "thu-cong" là cách cũ: quà trong danh sách tự kích hoạt.
const KICH_TROM_MAC_DINH = { giftId: "5269", ten: "TikTok", anh: "https://p16-webcast.tiktokcdn.com/img/maliva/webcast-va/802a21ae29f9fae5abe3693de9f874bd~tplv-obj.webp", kimCuong: 1 };
const KICH_CUU_MAC_DINH = { giftId: "5655", ten: "Rose", anh: "https://p16-webcast.tiktokcdn.com/img/maliva/webcast-va/eba3a9bb85c33e017f3648eaf88d7189~tplv-obj.webp", kimCuong: 1 };
const CHE_DO_TRO_CHOI = ["chuyen-nghiep", "thu-cong"];
const CHO_KICH_MS = 5000;
// Món quyết định là combo đã BẮT ĐẦU trong 5 giây: giữ chỗ tới khi combo khép.
const GIU_COMBO_MS = 60000;
const TOI_DA_BI_TROM = 2000;
const TOI_DA_KHIEN = 10;

const HU_MAC_DINH = {
  tieuDe: "HỦ QUÀ", // chữ nổi trên miệng hủ; rỗng = không hiện
  mau: "bang", // tông thuỷ tinh: bang | hong | vang | tim
  coQua: 1.4, // hệ số cỡ viên quà (0.6–30; trên 1.6 là phóng đều — 21-10-2026; tới 3000% từ 03-11-2026, chủ). Viên vẫn bị chặn ở cỡ miệng hủ (gift-size.js).
  chenh: 1, // độ chênh to nhỏ giữa quà rẻ và quà đắt (0.5–2.0; 1 = như cũ)
  tran: true, // đầy thì tràn ra màn hình (tắt: viên rơi ra ngoài thì mờ dần biến mất)
  // Số viên tối đa cùng lúc trên màn hình. 21-10-2026 chủ bỏ ô chỉnh này, nâng
  // hẳn lên TOI_DA_VIEN cho mọi máy (lamSachHu không nhận số khác nữa).
  toiDa: 10000,
  thongBao: true, // thanh "ai vừa tặng gì ×N" phía trên hủ
  thongBaoGiay: 3,
  hienKhi: "luon",
  tuDatLai: true, // buổi live mới thì hủ trống lại
  top: true, // ảnh 3 người tặng nhiều nhất phiên, khung vinh danh 1-2-3
  // Phong cách hủ: "classic" = thành hủ vẽ tay (tông theo `mau`); bốn cái còn
  // lại là hủ 3D ảnh PNG ở public/likeboard/jar-3d/ (Kẹo ngọt / Sen vàng / Pha
  // lê băng / Ngọc trai). Cấu hình cũ chưa có trường này thì nhận classic —
  // hủ của ai vẫn y như trước.
  skin: "cute",
  mauChu: "#ffe0a0", // màu chữ vàng kem theo mẫu mặc định
  coChu: 54, // cỡ chữ 20–80 (54 = cỡ gốc); tên dài tự thu nhỏ cho vừa
  // Chữ nổi của hủ 3D (text-3d.js); classic không dùng.
  doNoiChu: 1, // độ dày khối chữ 0–2
  doBongChu: 0.8, // độ bóng mặt chữ 0–1
  kieuChu: "auto", // auto = theo hủ | rounded | serif | modern
  // Cây thông Noel (skin "noel", 02-12-2026): số giây một món treo trên cành
  // trước khi rơi xuống chân cây (±25% cho khỏi rơi cùng lúc), và người tuyết +
  // tuần lộc đứng hai bên chân cây.
  treoGiay: 20,
  trangTriNoel: true,
  giaoDienGon: 1,
  // Trò chơi Trộm & Trả quà trên Hủ quà (tính năng trả phí "tro-choi-hu"): phe
  // trộm gắp quà trong hủ, phe trả lái máy bay thả quà bị trộm về hủ, mỗi bậc
  // cùng một mức xu (NGAN_SACH_CAP). Kích hoạt theo cheDo — xem xetTroChoi().
  troChoi: {
    bat: true,
    cheDo: "chuyen-nghiep",
    kichTrom: { ...KICH_TROM_MAC_DINH },
    kichCuu: { ...KICH_CUU_MAC_DINH },
    trom: structuredClone(TRO_CHOI_TROM_MAC_DINH),
    cuu: structuredClone(TRO_CHOI_CUU_MAC_DINH),
  },
};
const MAU_HU = ["bang", "hong", "vang", "tim"];
// "noel-rieng" (02-12-2026): cây thông AI riêng — ảnh ở anhRieng như "custom".
const SKIN_HU = ["cute", "luxury", "mystical", "minimal", "halloween", "noel", "noel-rieng", "custom"];
const KIEU_CHU_HU = ["auto", "rounded", "serif", "modern"];
// Combo 99 bông hồng là 99 viên nhỏ — đẹp — nhưng 999 là cả màn hình rơi cùng
// một lúc. Mỗi lượt tặng góp tối đa chừng này viên; con số ×N trên thanh báo
// vẫn nói đúng số thật.
const VIEN_MOT_LUOT = 40;
const TOI_DA_VIEN = 10000;
// Số người trên dòng chữ chạy ở đáy hủ (hàng ảnh trong hủ vẫn chỉ 3).
const TOP_HU = 10;

// Chỗ mặc định của danh sách thứ i: cái đầu ở giữa mép phải như bảng quà xưa
// nay, các cái sau so le trái / phải, lên dần — để danh sách vừa tạo không đè
// khít lên cái cũ mà người dùng tưởng là không có gì xảy ra.
function khoiMacDinhDs(i) {
  return {
    hien: true,
    ngang: i % 2 ? "trai" : "phai",
    doc: "tren",
    x: 0.02,
    y: Math.max(0.06, 0.46 - Math.floor(i / 2) * 0.2),
    co: 1,
  };
}

const QUA_MAC_DINH = {
  // Con số nhỏ dưới mỗi ô: tổng giá trị (kim cương) hay số món đã nhận.
  so: "gia-tri",
  // Ô nền vàng CỐ ĐỊNH: không ô nào (mặc định — mọi ô cùng nền tối), ô đang
  // dẫn đầu, hoặc ô chọn tay. Khác với ánh vàng lúc nhận quà bên dưới.
  noiBat: "tat",
  // Nhận quà: ô đó chuyển vàng, một vệt sáng chạy vòng quanh viền và ảnh quà
  // chuyển động — như bản mẫu chủ gửi. Hết `sangGiay` giây không có quà mới
  // thì ô về lại nền tối, ảnh đứng yên.
  hieuUng: true,
  sangGiay: 8,
  // Bảng quà là một thực đơn tĩnh ("tặng món này để làm việc kia"), nên mặc
  // định nó hiện cả trước khi kết nối LIVE — khác với bảng thả tim.
  hienKhi: "luon",
  tuDatLai: true,
};

const chon = (v, cacGiaTri, macDinh) => (cacGiaTri.includes(v) ? v : macDinh);

function soTrongKhoang(v, min, max, macDinh) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : macDinh;
}

const soNguyen = (v, min, max, macDinh) => Math.round(soTrongKhoang(v, min, max, macDinh));

function chuoi(v, toiDa) {
  return typeof v === "string" ? v.trim().slice(0, toiDa) : "";
}

function taoMa(tienTo = "o") {
  return tienTo + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

const maSach = (v) => chuoi(String(v ?? ""), 32).replace(/[^a-z0-9_-]/gi, "");

function lamSachKhoi(moi = {}, cu) {
  return {
    hien: typeof moi.hien === "boolean" ? moi.hien : cu.hien,
    ngang: chon(moi.ngang, ["trai", "phai"], cu.ngang),
    doc: chon(moi.doc, ["tren", "duoi"], cu.doc),
    x: soTrongKhoang(moi.x, 0, 1, cu.x),
    y: soTrongKhoang(moi.y, 0, 1, cu.y),
    co: soTrongKhoang(moi.co, 0.4, 2.5, cu.co),
  };
}

// Ảnh quà là URL của TikTok (https) hoặc đường trong app. Không nhận gì khác:
// chuỗi này đi thẳng vào src của một thẻ <img> trên sóng.
function lamSachAnh(v) {
  const s = chuoi(v, 800);
  return /^(https?:\/\/|\/)/i.test(s) ? s : null;
}

function lamSachO(o, daDung) {
  let id = maSach(o.id);
  if (!id || daDung.has(id)) id = taoMa();
  daDung.add(id);
  const kc = o.kimCuong == null || o.kimCuong === "" ? null : Number(o.kimCuong);
  return {
    id,
    giftId: chuoi(String(o.giftId ?? ""), 40) || null,
    ten: chuoi(o.ten, 80),
    nhan: chuoi(o.nhan, 24),
    anh: lamSachAnh(o.anh),
    kimCuong: Number.isFinite(kc) && kc >= 0 ? kc : null,
    vang: o.vang === true,
  };
}

// Đặt các ô vào một lưới `sucChua` chỗ. Lưới thu nhỏ lại thì ô ở những chỗ bị
// cắt đi dồn lên các chỗ trống phía trước (giữ thứ tự) — thu lưới không bao
// giờ lặng lẽ xoá mất một ô quà người dùng đã đặt. Chỉ khi hết chỗ thật sự thì
// phần thừa mới rơi (giao diện không cho thu tới mức đó).
function xepVaoLuoi(oTho, sucChua, daDung) {
  const cho = (Array.isArray(oTho) ? oTho : []).map((o) =>
    o && typeof o === "object" ? lamSachO(o, daDung) : null
  );
  const thua = cho.slice(sucChua).filter(Boolean);
  const luoi = cho.slice(0, sucChua);
  while (luoi.length < sucChua) luoi.push(null);
  for (let i = 0; i < luoi.length && thua.length; i++) {
    if (!luoi[i]) luoi[i] = thua.shift();
  }
  return luoi;
}

function lamSachDs(moi, cu, thuTu, daDungDs, daDungO) {
  let id = maSach(moi.id);
  if (!id || daDungDs.has(id)) id = taoMa("ds");
  daDungDs.add(id);
  const kieu = chon(moi.kieu, KIEU, cu?.kieu ?? "luoi");
  const cot = soNguyen(moi.cot, 1, TOI_DA_COT, cu?.cot ?? (kieu === "thanh" ? 1 : 3));
  let hang = soNguyen(moi.hang, 1, TOI_DA_HANG, cu?.hang ?? (kieu === "thanh" ? 4 : 2));
  hang = Math.max(1, Math.min(hang, Math.floor(TOI_DA_O / cot)));
  return {
    id,
    ten: chuoi(moi.ten, 30) || cu?.ten || `Danh sách ${thuTu + 1}`,
    kieu,
    cot,
    hang,
    // Cuộn trên sóng (30-10-2026): khung chỉ hiện `hien` cột (ngang) hoặc
    // `hien` dòng (dọc) của lưới rồi tự trượt qua hết và quay lại; tocDo là
    // px mỗi giây trong khung 1080. "tat" = đứng yên như cũ.
    cuon: chon(moi.cuon, CUON, cu?.cuon ?? "tat"),
    // "qua-lai": trượt tới cuối rồi về; "lap": chạy một chiều, nối đuôi liền mạch (31-10-2026).
    cuonKieu: chon(moi.cuonKieu, ["qua-lai", "lap"], cu?.cuonKieu ?? "qua-lai"),
    hien: soNguyen(moi.hien, 1, Math.max(TOI_DA_COT, TOI_DA_HANG), cu?.hien ?? 2),
    tocDo: soNguyen(moi.tocDo, 10, 200, cu?.tocDo ?? 45),
    o: xepVaoLuoi(Array.isArray(moi.o) ? moi.o : cu?.o, cot * hang, daDungO),
  };
}

function lamSachLiveFest(moi, cu) {
  moi = moi && typeof moi === "object" ? moi : {};
  cu = cu && typeof cu === "object" ? cu : liveFestMacDinh();
  const bool = (v, c) => (typeof v === "boolean" ? v : c);
  const dong = (m = {}, c) => ({
    hien: bool(m?.hien, c.hien),
    so: soNguyen(m?.so, 1, 999999, c.so),
    diem: soNguyen(m?.diem, 0, 999999, c.diem),
  });
  const daDung = new Set();
  const qua = (Array.isArray(moi.qua) ? moi.qua : cu.qua)
    .filter((q) => q && typeof q === "object")
    .slice(0, LF_TOI_DA_QUA)
    .map((q) => {
      let id = maSach(q.id);
      if (!id || daDung.has(id)) id = taoMa("lf");
      daDung.add(id);
      const kc = q.kimCuong == null || q.kimCuong === "" ? null : Number(q.kimCuong);
      return {
        id,
        hien: q.hien !== false,
        giftId: chuoi(String(q.giftId ?? ""), 40) || null,
        ten: chuoi(q.ten, 80),
        anh: lamSachAnh(q.anh),
        kimCuong: Number.isFinite(kc) && kc >= 0 ? Math.round(kc) : null,
      };
    });
  return {
    huong: chon(moi.huong, ["doc", "ngang"], cu.huong),
    tenQua: bool(moi.tenQua, cu.tenQua),
    gia: bool(moi.gia, cu.gia),
    xu: dong(moi.xu, cu.xu),
    phieu: { hien: bool(moi.phieu?.hien, cu.phieu.hien) },
    dongPhieu: dong(moi.dongPhieu, cu.dongPhieu),
    qua,
  };
}

function lamSachQuaChung(moi = {}, cu) {
  return {
    so: chon(moi.so, ["gia-tri", "so-luong"], cu.so),
    noiBat: chon(moi.noiBat, ["dan-dau", "chon", "tat"], cu.noiBat),
    hieuUng: typeof moi.hieuUng === "boolean" ? moi.hieuUng : cu.hieuUng,
    sangGiay: soNguyen(moi.sangGiay, 2, 60, cu.sangGiay ?? QUA_MAC_DINH.sangGiay),
    hienKhi: chon(moi.hienKhi, ["luon", "live"], cu.hienKhi),
    tuDatLai: typeof moi.tuDatLai === "boolean" ? moi.tuDatLai : cu.tuDatLai,
  };
}

// Cấu hình của bản 1.8.8 đầu tiên (một bảng quà, `qua.items` + `qua.cot`, chỗ
// đứng ở `khoi.qua`) → danh sách đầu tiên của bản nhiều danh sách. Giữ nguyên
// id từng ô để tổng quà đã lưu vẫn bám đúng ô.
function chuyenCauHinhCu(cfg) {
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg.danhSach)) return cfg;
  if (!Array.isArray(cfg.qua?.items)) return cfg;
  const items = cfg.qua.items.slice(0, TOI_DA_O);
  // Bản cũ không có chỗ trống: bảng co về đúng số ô (6 cột mà 2 ô thì hiện 2
  // cột). Giữ nguyên 6 cột ở đây thì 4 chỗ trống vô hình làm khối rộng gấp ba,
  // và khối neo mép phải đẩy 2 ô thật văng ra ngoài mép trái khung hình.
  const cotCu = soNguyen(cfg.qua.cot, 1, TOI_DA_COT, 3);
  const cot = items.length ? Math.min(cotCu, items.length) : 3;
  const hang = items.length ? Math.min(TOI_DA_HANG, Math.ceil(items.length / cot)) : 2;
  const { items: _bo, cot: _bo2, ...chung } = cfg.qua;
  const khoi = { ...(cfg.khoi || {}) };
  if (khoi.qua) {
    khoi.ds1 = khoi.qua;
    delete khoi.qua;
  }
  return {
    ...cfg,
    qua: chung,
    khoi,
    danhSach: [{ id: "ds1", ten: "Danh sách 1", kieu: "luoi", cot, hang, o: items }],
  };
}

function lamSachHu(moi = {}, cu) {
  return {
    tieuDe: typeof moi.tieuDe === "string" ? chuoi(moi.tieuDe, 24) : cu.tieuDe,
    mau: chon(moi.mau, MAU_HU, cu.mau),
    coQua: Math.round(soTrongKhoang(moi.coQua, 0.6, 30, cu.coQua) * 10) / 10,
    chenh: motLe(moi.chenh, 0.5, 2, motLe(cu.chenh, 0.5, 2, HU_MAC_DINH.chenh)),
    tran: typeof moi.tran === "boolean" ? moi.tran : cu.tran,
    toiDa: TOI_DA_VIEN,
    thongBao: typeof moi.thongBao === "boolean" ? moi.thongBao : cu.thongBao,
    thongBaoGiay: soNguyen(moi.thongBaoGiay, 2, 10, cu.thongBaoGiay),
    hienKhi: chon(moi.hienKhi, ["luon", "live"], cu.hienKhi),
    tuDatLai: typeof moi.tuDatLai === "boolean" ? moi.tuDatLai : cu.tuDatLai,
    top: typeof moi.top === "boolean" ? moi.top : cu.top !== false,
    skin: chon(moi.skin, SKIN_HU, chon(cu.skin, SKIN_HU, HU_MAC_DINH.skin)),
    anhRieng: /^\/hu-qua-ai\/anh\/[0-9a-f-]{36}\.png$/i.test(moi.anhRieng || "") ? moi.anhRieng : (cu.anhRieng || ""),
    mauChu: lamSachMauChu(moi.mauChu, cu.mauChu),
    coChu: soNguyen(moi.coChu, 20, 80, soNguyen(cu.coChu, 20, 80, HU_MAC_DINH.coChu)),
    doNoiChu: motLe(moi.doNoiChu, 0, 2, motLe(cu.doNoiChu, 0, 2, HU_MAC_DINH.doNoiChu)),
    doBongChu: motLe(moi.doBongChu, 0, 1, motLe(cu.doBongChu, 0, 1, HU_MAC_DINH.doBongChu)),
    kieuChu: chon(moi.kieuChu, KIEU_CHU_HU, chon(cu.kieuChu, KIEU_CHU_HU, HU_MAC_DINH.kieuChu)),
    treoGiay: soNguyen(moi.treoGiay, 5, 120, soNguyen(cu.treoGiay, 5, 120, HU_MAC_DINH.treoGiay)),
    trangTriNoel: typeof moi.trangTriNoel === "boolean" ? moi.trangTriNoel : cu.trangTriNoel !== false,
    troChoi: lamSachTroChoi(moi.troChoi, cu.troChoi),
    giaoDienGon: 1,
  };
}

function lamSachQuaTroChoi(ds, macDinh) {
  if (!Array.isArray(ds)) return structuredClone(macDinh);
  const kq = [];
  const daCo = new Set();
  for (const x of ds) {
    if (!x || typeof x !== "object") continue;
    const giftId = x.giftId != null && String(x.giftId).trim() ? chuoi(String(x.giftId), 32) : null;
    const ten = chuoi(x.ten, 60);
    if (!giftId && !ten) continue;
    const khoa = giftId ? `id:${giftId}` : `ten:${ten.toLowerCase()}`;
    if (daCo.has(khoa)) continue;
    daCo.add(khoa);
    kq.push({
      giftId,
      ten: ten || "Quà",
      anh: lamSachAnh(x.anh),
      kimCuong: soNguyen(x.kimCuong, 0, 1e6, 1),
    });
    if (kq.length >= TOI_DA_QUA_TRO_CHOI) break;
  }
  return kq;
}

function lamSachTroChoi(moi, cu) {
  const goc = cu && typeof cu === "object" ? cu : HU_MAC_DINH.troChoi;
  const m = moi && typeof moi === "object" ? moi : {};
  const motQua = (x, macDinh) => (x && typeof x === "object" ? lamSachQuaTroChoi([x], [macDinh])[0] : null);
  return {
    bat: typeof m.bat === "boolean" ? m.bat : typeof goc.bat === "boolean" ? goc.bat : true,
    // Cấu hình cũ chưa có trường này: nhận chế độ chuyên nghiệp (mặc định mới).
    cheDo: chon(m.cheDo, CHE_DO_TRO_CHOI, chon(goc.cheDo, CHE_DO_TRO_CHOI, "chuyen-nghiep")),
    kichTrom: motQua(m.kichTrom, KICH_TROM_MAC_DINH) || motQua(goc.kichTrom, KICH_TROM_MAC_DINH) || { ...KICH_TROM_MAC_DINH },
    kichCuu: motQua(m.kichCuu, KICH_CUU_MAC_DINH) || motQua(goc.kichCuu, KICH_CUU_MAC_DINH) || { ...KICH_CUU_MAC_DINH },
    trom: Array.isArray(m.trom) ? lamSachQuaTroChoi(m.trom, TRO_CHOI_TROM_MAC_DINH) : lamSachQuaTroChoi(goc.trom, TRO_CHOI_TROM_MAC_DINH),
    cuu: Array.isArray(m.cuu) ? lamSachQuaTroChoi(m.cuu, TRO_CHOI_CUU_MAC_DINH) : lamSachQuaTroChoi(goc.cuu, TRO_CHOI_CUU_MAC_DINH),
  };
}

// Bậc nhân vật theo tổng xu (đơn giá × số lượng) của lượt thả quà: 1–9 / 10–99 /
// 100–499 / ≥500. Từ 27-10-2026 bậc quyết định MỨC XU mỗi lượt (NGAN_SACH_CAP,
// trộm và trả cùng mức) và hình nhân vật / đầu gắp / máy bay. Trộm bậc thấp còn
// có tỉ lệ trượt tay (tiLeThanhCong). minVien / maxVien / muTrongSo / khiên là
// thông số cũ, không còn quyết định quà nào bị lấy.
function capTroChoi(phe, tongXu) {
  const xu = Math.max(1, Number(tongXu) || 1);
  if (phe === "trom") {
    if (xu >= 500) {
      return { cap: 4, danhHieu: "Leon & Sư Tử Galaxy", tiLeThanhCong: 1.0, minVien: 3, maxVien: 4, muTrongSo: 1.45, phaKhien: 2 };
    }
    if (xu >= 100) {
      return { cap: 3, danhHieu: "Boss Leon Bắn Tiền", tiLeThanhCong: 0.98, minVien: 2, maxVien: 3, muTrongSo: 0.85, phaKhien: 1 };
    }
    if (xu >= 10) {
      return { cap: 2, danhHieu: "Điệp Viên Corgi", tiLeThanhCong: 0.90, minVien: 1, maxVien: 2, muTrongSo: 0.25, phaKhien: 0 };
    }
    return { cap: 1, danhHieu: "Leon Đeo Mặt Nạ", tiLeThanhCong: 0.72, minVien: 1, maxVien: 1, muTrongSo: -0.9, phaKhien: 0 };
  }
  if (xu >= 500) {
    return { cap: 4, danhHieu: "Phượng Hoàng Tối Cao", tiLeThanhCong: 1.0, minVien: 3, maxVien: 4, muTrongSo: 1.55, khienTang: 3 };
  }
  if (xu >= 100) {
    return { cap: 3, danhHieu: "Thiên Nga Thánh Quang", tiLeThanhCong: 1.0, minVien: 2, maxVien: 3, muTrongSo: 1.0, khienTang: 2 };
  }
  if (xu >= 10) {
    return { cap: 2, danhHieu: "Corgi Thiên Thần", tiLeThanhCong: 1.0, minVien: 1, maxVien: 2, muTrongSo: 0.45, khienTang: 1 };
  }
  return { cap: 1, danhHieu: "Hạc Giấy Tinh Linh", tiLeThanhCong: 1.0, minVien: 1, maxVien: 1, muTrongSo: -0.25, khienTang: 0 };
}

// Mức xu mỗi lượt theo bậc (27-10-2026, chủ): trộm và trả CÙNG mức — bậc 1
// trộm được bao nhiêu xu thì bậc 1 trả lại bấy nhiêu. Gom quà ngẫu nhiên tới đủ
// mức: nhiều quà nhỏ, một quà lớn, hay lẫn cả hai đều được, miễn tổng ≤ mức.
const NGAN_SACH_CAP = { 1: 10, 2: 100, 3: 500, 4: 2000 };
// Trần số viên một lượt — mức 2.000 xu toàn hoa hồng 1 xu là 2.000 viên.
const TOI_DA_VIEN_LUOT = 100;

// Lấy (và XOÁ khỏi danhSach) các món ngẫu nhiên có tổng giá trị ≤ nganSach.
// Xáo thứ tự rồi nhặt dần món nào còn vừa phần còn lại.
function chonTheoNganSach(danhSach, nganSach, rng = Math.random) {
  const thuTu = danhSach.map((_, i) => i);
  for (let i = thuTu.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [thuTu[i], thuTu[j]] = [thuTu[j], thuTu[i]];
  }
  let con = nganSach;
  const chiSoDaChon = [];
  for (const i of thuTu) {
    if (con <= 0 || chiSoDaChon.length >= TOI_DA_VIEN_LUOT) break;
    const k = Math.max(1, Number(danhSach[i]?.k) || 1);
    if (k <= con) {
      chiSoDaChon.push(i);
      con -= k;
    }
  }
  const daChon = chiSoDaChon.map((i) => ({ a: danhSach[i].a, k: danhSach[i].k }));
  for (const i of [...chiSoDaChon].sort((a, b) => b - a)) danhSach.splice(i, 1);
  return { daChon, chiSoDaChon };
}

// Rút ngẫu nhiên không hoàn lại `soLuong` phần tử từ mảng `danhSach` theo trọng số
// w_i = (k_i + 2) ^ muTrongSo. Trả về { daChon, chiSoDaChon } theo thứ tự rút.
function rutTheoTrongSo(danhSach, soLuong, muTrongSo, rng = Math.random) {
  const n = Math.min(danhSach.length, Math.max(0, soLuong));
  if (n <= 0) return { daChon: [], chiSoDaChon: [] };
  const conLai = danhSach.map((item, idx) => ({
    item,
    idx,
    w: Math.max(1e-6, Math.pow(Math.max(1, Number(item?.k) || 1) + 2, muTrongSo)),
  }));
  const daChon = [];
  const chiSoDaChon = [];
  for (let buoc = 0; buoc < n && conLai.length > 0; buoc++) {
    let tongW = 0;
    for (const c of conLai) tongW += c.w;
    let r = rng() * tongW;
    let chonIdx = conLai.length - 1;
    for (let i = 0; i < conLai.length; i++) {
      r -= conLai[i].w;
      if (r <= 0) {
        chonIdx = i;
        break;
      }
    }
    const [picked] = conLai.splice(chonIdx, 1);
    daChon.push({ a: picked.item.a, k: picked.item.k });
    chiSoDaChon.push(picked.idx);
  }
  // Xoá các phần tử đã chọn khỏi danhSach gốc (từ chỉ số lớn xuống nhỏ để không lệch).
  const sapGiam = [...chiSoDaChon].sort((a, b) => b - a);
  for (const idx of sapGiam) danhSach.splice(idx, 1);
  return { daChon, chiSoDaChon };
}

// Số trong khoảng, làm tròn một chữ số lẻ (0.1).
const motLe = (v, min, max, macDinh) => Math.round(soTrongKhoang(v, min, max, macDinh) * 10) / 10;

// "" = theo phong cách; "#rrggbb" = màu riêng. Giá trị lạ thì giữ màu cũ.
function lamSachMauChu(v, cu) {
  if (v === "") return "";
  if (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v.trim())) return v.trim().toLowerCase();
  return typeof cu === "string" && /^#[0-9a-f]{6}$/.test(cu) ? cu : "";
}

// Danh sách quà mặc định (25-10-2026, chủ: mua / dùng thử là dùng được ngay): 3 quà phe
// Trộm + 3 quà phe Giải cứu của trò chơi Hủ quà, chữ trên ô nói luôn tặng để làm gì —
// thay cho 6 ô trống (lên sóng không thấy gì cho tới khi tự đặt từng ô).
function oGoiYMacDinh() {
  const o = (q, nhan, i) => ({ id: `goiy${i}`, giftId: q.giftId, ten: q.ten, nhan, anh: q.anh, kimCuong: q.kimCuong, vang: false });
  return [
    ...TRO_CHOI_TROM_MAC_DINH.slice(0, 3).map((q, i) => o(q, "Trộm quà", i + 1)),
    ...TRO_CHOI_CUU_MAC_DINH.slice(0, 3).map((q, i) => o(q, "Giải cứu", i + 4)),
  ];
}

function cauHinhMacDinh() {
  const ds = { id: "ds1", ten: "Trộm & Giải cứu quà", kieu: "luoi", cot: 3, hang: 2, o: oGoiYMacDinh() };
  return {
    khoi: { likeboard: { ...KHOI_LIKEBOARD }, hu: { ...KHOI_HU }, vongquay: { ...KHOI_VQ }, tramgap: { ...KHOI_TRAM }, maybay: { ...KHOI_BAY }, vinhdanh: { ...KHOI_VD }, livefest: { ...KHOI_LF }, ds1: khoiMacDinhDs(0) },
    qua: structuredClone(QUA_MAC_DINH),
    liveFest: liveFestMacDinh(),
    danhSach: [ds],
    hu: structuredClone(HU_MAC_DINH),
    // Chữ riêng của bảng thả tim, sửa thẳng trên khung xem trước. Rỗng = chữ
    // mặc định của trang ("BXH Tap Tap"). `mau`: chưa ai thả tim thì bảng
    // hiện số liệu mẫu — cả trên OBS — để căn chỗ trước khi lên sóng.
    likeboard: { tieuDe: "", mau: true },
    khung: "doc",
    // Đã đặt danh sách quà gợi ý chưa (một lần; chủ xoá / sửa thì thôi).
    goiYQua: true,
  };
}

class LopPhu extends EventEmitter {
  // `settings` là models.settings (get/set chuỗi). Truyền vào chứ không require
  // thẳng, để tools/ chạy thử được module này mà không mở database thật.
  // `tenCuaQua(evt)` trả mọi tên (đã chuẩn hoá) của món quà trong sự kiện — xem
  // trigger-engine: tên TikTok trả về đi theo ngôn ngữ của trang LIVE.
  // `duocDung(ma)` hỏi quyền dùng tính năng trả phí (server/tinh-nang.js);
  // bỏ trống = được hết (tools/ chạy thử).
  constructor({ settings, tenCuaQua, chuanTen, duocDung = () => true, ngauNhien = Math.random }) {
    super();
    this.settings = settings;
    this.tenCuaQua = tenCuaQua;
    this.chuanTen = chuanTen;
    this.duocDung = duocDung;
    // Chế độ chuyên nghiệp: người xem (khoá) -> { phe, het, chuoi? } — cửa sổ 5
    // giây sau khi họ tặng quà gọi. Mỗi người một cửa sổ, không chen nhau.
    this.choKich = new Map();
    // Chuỗi combo của QUÀ GỌI đã mở cửa sổ từ tin giữa chuỗi (28-10-2026): tin
    // chốt của chính chuỗi đó về muộn (TikTok chốt combo sau vài giây) không
    // được mở lại / ghi đè cửa sổ — nó từng xoá chỗ đang giữ cho món quyết định.
    this.chuoiKich = new Map();
    this.ngauNhien = typeof ngauNhien === "function" ? ngauNhien : Math.random;
    this.hu = []; // viên trong hủ: { a: ảnh quà, k: kim cương }
    this.huBiTrom = []; // túi đồ bị trộm trong phiên: { a, k }
    this.huKhien = 0; // số lượt khiên ánh sáng bảo vệ hủ
    // Người tặng trong phiên, để xếp top 3: khoá -> { ten, avatar, giaTri }.
    this.huNguoi = new Map();

    this.config = cauHinhMacDinh();
    this.tong = {}; // id ô -> { giaTri, soLuong }
    this.phien = { username: null, lanCuoi: 0 };
    this.henPhatTimer = null;
    this.henGhi = null;

    this.nap();
  }

  // Mọi ô quà của mọi danh sách (bỏ chỗ trống).
  tatCaO() {
    return this.config.danhSach.flatMap((ds) => ds.o.filter(Boolean));
  }

  // ---------- Đọc / ghi ----------

  nap() {
    const doc = (khoa) => {
      try {
        const raw = this.settings.get(khoa);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    };
    const cfg = doc(KHOA_CAU_HINH);
    if (cfg) {
      // Adopt the compact panel's defaults once, including existing installs.
      // Preserve artwork, personal title and the jar's on/off state.
      const doiMacDinh = cfg.hu?.giaoDienGon !== 1;
      if (doiMacDinh) {
        cfg.hu = { ...cfg.hu, coQua: 1.4, toiDa: TOI_DA_VIEN, mauChu: "#ffe0a0", coChu: 54,
          doNoiChu: 1, doBongChu: 0.8, kieuChu: "auto", tran: true, thongBao: true,
          thongBaoGiay: 3, top: true, hienKhi: "luon", tuDatLai: true, giaoDienGon: 1 };
        cfg.khoi = { ...cfg.khoi, hu: { ...KHOI_HU, hien: cfg.khoi?.hu?.hien !== false } };
      }
      this.config = cauHinhMacDinh();
      this.apDung(chuyenCauHinhCu(cfg), true);
      // Máy đã có cấu hình từ trước nhưng bảng quà vẫn là lưới trống nguyên mặc định
      // (chưa đặt ô nào): đặt danh sách gợi ý MỘT lần. Đã đặt ô nào thì không đụng.
      let doiGoiY = false;
      if (!this.config.goiYQua) {
        const ds = this.config.danhSach;
        if (ds.length === 1 && ds[0].o.every((x) => !x)) {
          this.apDung({ danhSach: [{ ...ds[0], ten: "Trộm & Giải cứu quà", cot: 3, hang: 2, o: oGoiYMacDinh() }] });
        }
        this.config.goiYQua = true;
        doiGoiY = true;
      }
      // Khách cũ về chế độ Thủ công (chủ quyết 28-10-2026): 1.9.14–1.9.16 trò
      // chơi chạy theo DANH SÁCH quà; 1.9.18 lặng lẽ đổi mọi máy sang chế độ
      // chuyên nghiệp (quà gọi + 5 giây) nên tặng quà trong danh sách không còn
      // gì xảy ra. Máy có cấu hình trò chơi từ bản cũ (chưa có quà gọi / chế độ)
      // hay đã tự sửa danh sách quà thì về Thủ công — MỘT lần; sau đó người dùng
      // chọn gì giữ nấy. Máy mới vẫn mặc định Chuyên nghiệp.
      let doiCheDo = false;
      if (!this.settings.get(KHOA_CHE_DO_CU)) {
        const tcCu = cfg.hu?.troChoi;
        const maDs = (ds) => (Array.isArray(ds) ? ds : []).map((q) => String(q?.giftId || q?.ten || "")).join(",");
        const tuSua =
          tcCu && typeof tcCu === "object" &&
          ((Array.isArray(tcCu.trom) && maDs(tcCu.trom) !== maDs(TRO_CHOI_TROM_MAC_DINH)) ||
            (Array.isArray(tcCu.cuu) && maDs(tcCu.cuu) !== maDs(TRO_CHOI_CUU_MAC_DINH)));
        if (tcCu && typeof tcCu === "object" && (!tcCu.kichTrom || !tcCu.cheDo || tuSua) && this.config.hu.troChoi.cheDo !== "thu-cong") {
          this.apDung({ hu: { troChoi: { cheDo: "thu-cong" } } });
          doiCheDo = true;
        }
        this.settings.set(KHOA_CHE_DO_CU, "1");
      }
      const doiLf = dienQuaLiveFest(this.config.liveFest);
      if (doiMacDinh || doiGoiY || doiCheDo || doiLf) this.settings.set(KHOA_CAU_HINH, JSON.stringify(this.config));
    }
    const tong = doc(KHOA_TONG);
    if (tong && typeof tong === "object") {
      const conO = new Set(this.tatCaO().map((o) => o.id));
      for (const [id, t] of Object.entries(tong.tong || {})) {
        if (!conO.has(id)) continue;
        this.tong[id] = {
          giaTri: Math.max(0, Number(t?.giaTri) || 0),
          soLuong: Math.max(0, Number(t?.soLuong) || 0),
        };
      }
      this.phien.username = tong.username || null;
      this.phien.lanCuoi = Number(tong.lanCuoi) || 0;
    }
    const nguoi = doc(KHOA_HU_TOP);
    if (Array.isArray(nguoi)) {
      this.huNguoi = new Map(
        nguoi
          .filter((n) => n && typeof n === "object" && n.khoa)
          .slice(0, 200)
          .map((n) => [
            String(n.khoa),
            {
              ten: chuoi(n.ten, 60),
              avatar: lamSachAnh(n.avatar),
              giaTri: Math.max(0, Number(n.giaTri) || 0),
              soQua: Math.max(0, Number(n.soQua) || 0),
            },
          ])
      );
    }
    const hu = doc(KHOA_HU);
    if (Array.isArray(hu)) {
      this.hu = hu
        .filter((v) => v && typeof v === "object")
        .map((v) => ({ a: lamSachAnh(v.a), k: Math.max(0, Number(v.k) || 0) }))
        .slice(-this.config.hu.toiDa);
    }
    const trom = doc(KHOA_HU_TROM);
    if (trom && typeof trom === "object") {
      if (Array.isArray(trom.biTrom)) {
        this.huBiTrom = trom.biTrom
          .filter((v) => v && typeof v === "object")
          .map((v) => ({ a: lamSachAnh(v.a), k: Math.max(0, Number(v.k) || 0) }))
          .slice(-TOI_DA_BI_TROM);
      }
      this.huKhien = 0; // khiên đã bỏ (27-10-2026)
    }
    // Mở app sau khi buổi trước đã khép hẳn (tắt máy qua đêm…): xoá ngay lúc
    // nạp, đừng để OBS chiếu số của hôm qua tới tận lúc kết nối được phòng mới.
    this.hetPhienNeuIm();
  }

  // Buổi live đã khép hẳn — phòng im quá PHIEN_MOI_SAU_MS — thì tổng quà, hủ
  // và top về trống NGAY, theo đúng công tắc "tự đặt lại" của từng phần.
  //
  // Trước 03-10-2026 chỉ batDauPhien() mới xoá, tức là phải KẾT NỐI được vào
  // buổi live mới. Từ lúc mở máy tới lúc đó (mà app tự canh phòng thì có khi
  // cả tiếng) OBS vẫn chiếu bảng quà, hủ đầy và top 3 của buổi trước — chủ báo
  // "không reset sau mỗi phiên". index.js gọi hàm này mỗi phút khi KHÔNG có
  // kết nối; rớt mạng vài chục giây thì còn xa mới tới ngưỡng.
  hetPhienNeuIm(bayGio = Date.now()) {
    if (!(this.phien.lanCuoi > 0 && bayGio - this.phien.lanCuoi > PHIEN_MOI_SAU_MS)) return false;
    let doi = false;
    if (this.config.qua.tuDatLai && Object.keys(this.tong).length) {
      this.tong = {};
      doi = true;
      this.phatNgay();
    }
    const coHu = this.config.hu.tuDatLai && (this.hu.length || this.huBiTrom.length || this.huKhien > 0);
    if (coHu || this.huNguoi.size) {
      if (coHu) {
        this.hu = [];
        this.huBiTrom = [];
        this.huKhien = 0;
      }
      this.huNguoi.clear();
      doi = true;
      this.emit("hu-du", this.getHu());
    }
    if (doi) this.henGhiTong();
    return doi;
  }

  // Nạp lại sau khi nhập file cấu hình hay khôi phục từ đám mây — hai đường đó
  // ghi thẳng vào settings.
  napLai() {
    this.nap();
    const conO = new Set(this.tatCaO().map((o) => o.id));
    for (const id of Object.keys(this.tong)) if (!conO.has(id)) delete this.tong[id];
    this.phatNgay();
  }

  // `thayHet`: bản đọc từ đĩa — danh sách nào không có trong đó là không có.
  apDung(patch = {}, thayHet = false) {
    patch = chuyenCauHinhCu(patch);
    const cu = this.config;

    let danhSach = cu.danhSach;
    if (Array.isArray(patch.danhSach)) {
      const cuTheoId = new Map(cu.danhSach.map((d) => [d.id, d]));
      const daDungDs = new Set();
      const daDungO = new Set();
      danhSach = patch.danhSach
        .filter((d) => d && typeof d === "object")
        .slice(0, TOI_DA_DS)
        .map((d, i) => lamSachDs(d, thayHet ? null : cuTheoId.get(maSach(d.id)), i, daDungDs, daDungO));
    }

    const khoi = {
      likeboard: lamSachKhoi(patch.khoi?.likeboard, cu.khoi.likeboard || KHOI_LIKEBOARD),
      hu: lamSachKhoi(patch.khoi?.hu, cu.khoi.hu || KHOI_HU),
      vongquay: lamSachKhoi(patch.khoi?.vongquay, cu.khoi.vongquay || KHOI_VQ),
      tramgap: lamSachKhoi(patch.khoi?.tramgap, cu.khoi.tramgap || KHOI_TRAM),
      maybay: lamSachKhoi(patch.khoi?.maybay, cu.khoi.maybay || KHOI_BAY),
      vinhdanh: lamSachKhoi(patch.khoi?.vinhdanh, cu.khoi.vinhdanh || KHOI_VD),
      livefest: lamSachKhoi(patch.khoi?.livefest, cu.khoi.livefest || KHOI_LF),
    };
    danhSach.forEach((d, i) => {
      khoi[d.id] = lamSachKhoi(patch.khoi?.[d.id], cu.khoi[d.id] || khoiMacDinhDs(i));
    });

    const lbCu = cu.likeboard || { tieuDe: "", mau: true };
    const lb = patch.likeboard || {};
    this.config = {
      khoi,
      qua: lamSachQuaChung(patch.qua, cu.qua),
      liveFest: lamSachLiveFest(patch.liveFest, cu.liveFest),
      danhSach,
      hu: lamSachHu(patch.hu, cu.hu || HU_MAC_DINH),
      likeboard: {
        tieuDe: typeof lb.tieuDe === "string" ? chuoi(lb.tieuDe, 30) : lbCu.tieuDe,
        mau: typeof lb.mau === "boolean" ? lb.mau : lbCu.mau !== false,
      },
      khung: chon(patch.khung, ["doc", "ngang"], cu.khung),
      // Bản đọc từ đĩa mà chưa có cờ = cấu hình trước 25-10-2026 → nap() xét gợi ý một lần.
      goiYQua: typeof patch.goiYQua === "boolean" ? patch.goiYQua : thayHet ? false : cu.goiYQua !== false,
    };
  }

  setConfig(patch = {}) {
    const oCu = new Map(this.tatCaO().map((o) => [o.id, o]));
    this.apDung(patch);

    // Ô bị xoá, hoặc đổi sang món quà khác, thì tổng cũ không còn thuộc về nó.
    const giu = {};
    for (const o of this.tatCaO()) {
      const cu = oCu.get(o.id);
      if (cu && cu.giftId === o.giftId && cu.ten === o.ten && this.tong[o.id]) giu[o.id] = this.tong[o.id];
    }
    this.tong = giu;

    // Hạ số viên tối đa thì bỏ bớt viên cũ nhất ngay.
    if (this.hu.length > this.config.hu.toiDa) {
      this.hu = this.hu.slice(-this.config.hu.toiDa);
      this.emit("hu-du", this.getHu());
    }

    this.settings.set(KHOA_CAU_HINH, JSON.stringify(this.config));
    this.henGhiTong();
    this.phatNgay();
    return this.config;
  }

  getState() {
    return { config: this.config, tong: this.tong, quyen: { hu: this.duocDung("hu-qua"), troChoi: this.duocDung("tro-choi-hu") } };
  }

  getHu() {
    return {
      vien: this.hu,
      top: this.topHu(),
      biTrom: this.huBiTrom.length,
      xuBiTrom: this.tongXuBiTrom(),
      khien: this.huKhien,
    };
  }

  tongXuBiTrom() {
    let t = 0;
    for (const v of this.huBiTrom) t += Math.max(0, Number(v?.k) || 0);
    return t;
  }

  // Mười người tặng nhiều nhất phiên (theo tổng kim cương; quà chưa rõ giá
  // tính mỗi món 1). Bằng điểm thì ai đạt trước đứng trước (Map giữ thứ tự
  // chèn). Ba người đầu lên hàng ảnh trong hủ (kèm số món "×N" dưới tên); cả
  // mười chạy lần lượt trên dòng chữ ở đáy hủ (03-10-2026, theo yêu cầu chủ).
  topHu() {
    return [...this.huNguoi.values()]
      .sort((a, b) => b.giaTri - a.giaTri)
      .slice(0, TOP_HU)
      .map((n, i) => ({ hang: i + 1, ten: n.ten, avatar: n.avatar, giaTri: n.giaTri, soQua: n.soQua || 0 }));
  }

  // ---------- Buổi live ----------

  // Vào phòng (mỗi lần kết nối thành công, kể cả nối lại sau một lần rớt).
  batDauPhien(username) {
    const bayGio = Date.now();
    const doiKenh = Boolean(this.phien.username && username && this.phien.username !== username);
    const imLau = this.phien.lanCuoi > 0 && bayGio - this.phien.lanCuoi > PHIEN_MOI_SAU_MS;
    if (this.config.qua.tuDatLai && (doiKenh || imLau) && Object.keys(this.tong).length) {
      this.tong = {};
      this.phatNgay();
    }
    if (this.config.hu.tuDatLai && (doiKenh || imLau) && (this.hu.length || this.huBiTrom.length || this.huKhien > 0)) this.doHu();
    // Top 3 là của MỘT phiên live — phiên mới thì xếp lại từ đầu, kể cả khi
    // người dùng chọn giữ quà trong hủ qua các buổi.
    if ((doiKenh || imLau) && this.huNguoi.size) {
      this.huNguoi.clear();
      this.emit("hu-du", this.getHu());
    }
    if (username) this.phien.username = username;
    this.phien.lanCuoi = bayGio;
    this.henGhiTong();
  }

  // Phòng vẫn đang sống. index.js gọi mỗi phút khi còn kết nối, để một buổi
  // live dài mà ít quà không bị nhầm là đã hết.
  conSong() {
    this.phien.lanCuoi = Date.now();
    this.henGhiTong();
  }

  // Ô này có nhận món quà trong sự kiện không. So theo MÃ trước (chắc chắn),
  // rồi theo mọi tên của món đó: TikTok có vài món trùng tên ở nhiều mức giá,
  // và tên đổi theo ngôn ngữ ("Rose" = "Hoa hồng").
  khop(o, evt) {
    const ma = evt.meta?.giftId ? String(evt.meta.giftId) : null;
    if (o.giftId && ma && o.giftId === ma) return true;
    return Boolean(o.ten) && this.tenCuaQua(evt).has(this.chuanTen(o.ten));
  }

  nhanSuKien(evt) {
    if (!evt) return;
    // Quà bắn thử (nút Test) không phải dấu hiệu phòng đang sống: thử hiệu ứng
    // trước giờ lên sóng mà làm mới mốc này thì buổi mới tưởng là buổi cũ nối
    // lại, và số của hôm trước được giữ nguyên.
    if (!evt.meta?.thu) this.phien.lanCuoi = Date.now();
    if (evt.type !== "gift") return;
    const soLuong = Math.max(1, Number(evt.meta?.repeatCount) || 1);
    const giaSuKien = Number(evt.meta?.diamonds);
    let trung = false;
    // Cùng một món có thể nằm ở nhiều danh sách: ô nào khớp cũng được cộng.
    for (const o of this.tatCaO()) {
      if (!this.khop(o, evt)) continue;
      // Giá của đúng món vừa tặng (tra từ kho quà) đứng trước giá ghi trong ô:
      // hai món trùng tên có thể khác giá.
      const donGia = Number.isFinite(giaSuKien) && evt.meta?.diamonds != null ? giaSuKien : o.kimCuong ?? 0;
      this.cong(o.id, soLuong, donGia * soLuong);
      trung = true;
    }
    if (trung) this.henPhat();
    this.boVaoHu(evt, soLuong);
    this.henGhiTong();
  }

  // Kiểm tra sự kiện quà có khớp danh sách Trộm hoặc Giải cứu của Hủ quà không.
  // Trò chơi có được chạy không: bật, và đã mở tính năng trả phí "tro-choi-hu"
  // (dùng thử / đã mua). Không thì mọi quà rơi vào hủ như thường.
  troChoiChay() {
    const tc = this.config.hu?.troChoi;
    return Boolean(tc && tc.bat !== false && this.duocDung("tro-choi-hu"));
  }

  // Chế độ THỦ CÔNG: quà nằm trong danh sách phe nào thì kích hoạt phe đó.
  timPheTroChoi(evt) {
    const tc = this.config.hu?.troChoi;
    if (!tc || tc.bat === false) return null;
    for (const q of tc.trom || []) {
      if (this.khop(q, evt)) return { phe: "trom", qua: q };
    }
    for (const q of tc.cuu || []) {
      if (this.khop(q, evt)) return { phe: "cuu", qua: q };
    }
    return null;
  }

  // Chế độ CHUYÊN NGHIỆP: món này có phải quà gọi của phe nào không.
  kichCuaQua(evt) {
    const tc = this.config.hu?.troChoi;
    if (!tc) return null;
    if (tc.kichTrom && this.khop(tc.kichTrom, evt)) return "trom";
    if (tc.kichCuu && this.khop(tc.kichCuu, evt)) return "cuu";
    return null;
  }

  khoaNguoiXem(evt) {
    const m = evt.meta || {};
    return String(m.userId || m.uniqueId || evt.user || "?");
  }

  // Tin GIỮA chuỗi combo (index.js chuyển từ "combo-buoc"): quà gọi mở cửa sổ
  // ngay từ cú bấm đầu; món quyết định mà là combo bắt đầu trong cửa sổ thì
  // giữ chỗ cho đúng chuỗi đó tới khi tin chốt về (combo có thể dài hơn 5 giây).
  nhanComboBuoc(evt) {
    if (!evt || evt.type !== "gift" || !this.troChoiChay()) return;
    if (this.config.hu.troChoi.cheDo === "thu-cong") return;
    const khoa = this.khoaNguoiXem(evt);
    const bayGio = Date.now();
    const phe = this.kichCuaQua(evt);
    if (phe) {
      if (evt.meta?.chuoi) {
        if (this.chuoiKich.size > 300) for (const [k, t] of this.chuoiKich) if (bayGio - t > GIU_COMBO_MS) this.chuoiKich.delete(k);
        this.chuoiKich.set(evt.meta.chuoi, bayGio);
      }
      const dangGiu = this.choKich.get(khoa);
      // Đang giữ chỗ cho combo món quyết định: bấm thêm quà gọi không xoá chỗ đó.
      if (dangGiu?.chuoi && bayGio <= dangGiu.het) return;
      this.choKich.set(khoa, { phe, het: bayGio + CHO_KICH_MS });
      return;
    }
    const cho = this.choKich.get(khoa);
    if (cho && !cho.chuoi && bayGio <= cho.het && evt.meta?.chuoi) {
      cho.chuoi = evt.meta.chuoi;
      cho.het = bayGio + GIU_COMBO_MS;
    }
  }

  // Quyết định một món quà thật (tin chốt) có kích hoạt trò chơi không.
  // Trả { phe, tongXu } khi kích hoạt — món đó KHÔNG rơi vào hủ; null = quà thường.
  xetTroChoi(evt, soLuong, kc) {
    if (!this.troChoiChay()) return null;
    const tc = this.config.hu.troChoi;
    if (tc.cheDo === "thu-cong") {
      const p = this.timPheTroChoi(evt);
      if (!p) return null;
      const donGia = kc > 0 ? kc : Math.max(1, Number(p.qua?.kimCuong) || 1);
      return { phe: p.phe, qua: p.qua, donGia, tongXu: donGia * soLuong };
    }
    const bayGio = Date.now();
    if (this.choKich.size > 300) for (const [k, v] of this.choKich) if (v.het < bayGio) this.choKich.delete(k);
    const khoa = this.khoaNguoiXem(evt);
    const phe = this.kichCuaQua(evt);
    if (phe) {
      // Tin chốt của combo quà gọi đã mở cửa sổ từ tin đầu chuỗi: chỉ là quà nhỏ.
      if (evt.meta?.chuoi && this.chuoiKich.has(evt.meta.chuoi)) {
        this.chuoiKich.delete(evt.meta.chuoi);
        return null;
      }
      // Quà gọi: mở (hoặc làm mới / đổi phe) cửa sổ 5 giây — còn bản thân nó
      // vẫn là một món quà nhỏ rơi vào hủ như thường.
      this.choKich.set(khoa, { phe, het: bayGio + CHO_KICH_MS });
      return null;
    }
    const cho = this.choKich.get(khoa);
    if (!cho) return null;
    if (bayGio > cho.het) {
      this.choKich.delete(khoa);
      return null;
    }
    // Đang giữ chỗ cho một combo cụ thể: chỉ đúng chuỗi đó mới kích hoạt.
    if (cho.chuoi && evt.meta?.chuoi && evt.meta.chuoi !== cho.chuoi) return null;
    this.choKich.delete(khoa);
    const donGia = Math.max(1, kc || 1);
    return { phe: cho.phe, qua: null, donGia, tongXu: donGia * soLuong };
  }

  // Một lượt tặng -> viên vào hủ (hoặc kích hoạt Đạo Chích / Thiên Thần Hộ Mệnh) + một dòng trên thanh báo.
  // Không có quyền dùng Hủ quà, hay khối đang tắt, thì không tích gì cả: bật lên là hủ trống, chứ
  // không phải một hủ đầy quà của lúc mình không xem.
  boVaoHu(evt, soLuong) {
    if (!this.duocDung("hu-qua") || !this.config.khoi.hu?.hien) return;
    const anh = lamSachAnh(evt.meta?.giftImage) || null;
    const kc = Math.max(0, Number(evt.meta?.diamonds) || 0);
    const ten = chuoi(String(evt.user ?? ""), 60) || "Ai đó";
    const avatar = lamSachAnh(evt.meta?.avatar);
    // Quà bắn thử (nút Test) không vào bảng xếp hạng: "Test" đứng top 1 trong
    // hủ của một buổi live thật là sai (chủ báo 28-09-2026).
    if (!evt.meta?.thu) {
      // Khoá theo tên hiển thị: sự kiện không mang mã người xem ổn định, và hai
      // người trùng tên hiển thị trong cùng một buổi là chuyện hiếm.
      const khoa = ten;
      const cu = this.huNguoi.get(khoa) || { ten, avatar: null, giaTri: 0, soQua: 0 };
      cu.giaTri += (kc || 1) * soLuong;
      // Số món THẬT (combo ×99 là 99), không phải số viên đã giới hạn.
      cu.soQua = (cu.soQua || 0) + soLuong;
      if (avatar) cu.avatar = avatar;
      this.huNguoi.set(khoa, cu);
    }
    const top = this.topHu();
    const hang = evt.meta?.thu ? null : top.find((t) => t.ten === ten && t.hang <= 3)?.hang || null;

    const pheTc = this.xetTroChoi(evt, soLuong, kc);
    if (pheTc) {
      this.chayTroChoi({
        phe: pheTc.phe,
        nguoi: ten,
        avatar,
        tenQua: chuoi(String(evt.value ?? pheTc.qua?.ten ?? ""), 60) || "quà",
        anhQua: anh || pheTc.qua?.anh || null,
        soLuong,
        donGia: pheTc.donGia,
        tongXu: pheTc.tongXu,
        top,
      });
      return;
    }

    const n = Math.min(soLuong, VIEN_MOT_LUOT);
    for (let i = 0; i < n; i++) this.hu.push({ a: anh, k: kc });
    if (this.hu.length > this.config.hu.toiDa) this.hu.splice(0, this.hu.length - this.config.hu.toiDa);

    this.emit("hu", { nguoi: ten, avatar, ten: chuoi(String(evt.value ?? ""), 60) || "quà", anh, soLuong, kimCuong: kc, vien: n, hang, top });
  }

  // Thực thi một lượt Trộm Quà hoặc Giải Cứu Quà trên hủ và phát sự kiện `hu-tro-choi`.
  chayTroChoi({ phe, nguoi, avatar, tenQua, anhQua, soLuong = 1, donGia = 1, tongXu = 1, top = this.topHu() }) {
    const thongSo = capTroChoi(phe, tongXu);
    const mucTieu = thongSo.minVien + Math.floor(this.ngauNhien() * (thongSo.maxVien - thongSo.minVien + 1));
    let ketQua = "thanh-cong";
    let vienTacDong = [];
    let chiSoBiTrom = [];

    const nganSach = NGAN_SACH_CAP[thongSo.cap] || 10;
    if (phe === "trom") {
      if (this.hu.length === 0) {
        ketQua = "hu-trong";
      } else if (this.ngauNhien() > thongSo.tiLeThanhCong) {
        ketQua = "that-bai";
      } else {
        const rut = chonTheoNganSach(this.hu, nganSach, this.ngauNhien);
        vienTacDong = rut.daChon;
        chiSoBiTrom = rut.chiSoDaChon;
        // Quà nào trong hủ cũng đắt hơn mức của bậc: gắp không nổi.
        if (!vienTacDong.length) ketQua = "qua-nang";
        for (const v of vienTacDong) this.huBiTrom.push({ a: v.a, k: v.k });
        if (this.huBiTrom.length > TOI_DA_BI_TROM) {
          this.huBiTrom.splice(0, this.huBiTrom.length - TOI_DA_BI_TROM);
        }
      }
    } else if (this.huBiTrom.length > 0) {
      const rut = chonTheoNganSach(this.huBiTrom, nganSach, this.ngauNhien);
      vienTacDong = rut.daChon;
      ketQua = vienTacDong.length ? "thanh-cong" : "qua-nang";
      for (const v of vienTacDong) this.hu.push({ a: v.a, k: v.k });
      if (this.hu.length > this.config.hu.toiDa) {
        this.hu.splice(0, this.hu.length - this.config.hu.toiDa);
      }
    } else {
      // Chưa có gì bị trộm: máy bay thả chính món quà người xem vừa tặng.
      ketQua = "ban-phuoc";
      for (let i = 0; i < Math.min(Math.max(1, soLuong), 10); i++) vienTacDong.push({ a: anhQua || null, k: donGia });
      for (const v of vienTacDong) this.hu.push({ a: v.a, k: v.k });
      if (this.hu.length > this.config.hu.toiDa) {
        this.hu.splice(0, this.hu.length - this.config.hu.toiDa);
      }
    }

    let tongXuTacDong = 0;
    let vienLonNhat = 0;
    for (const v of vienTacDong) {
      const k = Math.max(1, Number(v?.k) || 1);
      tongXuTacDong += k;
      if (k > vienLonNhat) vienLonNhat = k;
    }

    const payload = {
      id: `${Date.now()}-${Math.floor(this.ngauNhien() * 1e6)}`,
      phe: phe === "cuu" ? "cuu" : "trom",
      cap: thongSo.cap,
      danhHieu: thongSo.danhHieu,
      ketQua,
      nguoi: nguoi || "Ai đó",
      avatar: avatar || null,
      tenQua: tenQua || "quà",
      anhQua: anhQua || null,
      soLuong,
      donGia,
      tongXu,
      mucTieu,
      muTrongSo: thongSo.muTrongSo,
      vienTacDong,
      chiSoBiTrom,
      tongXuTacDong,
      vienLonNhat,
      biTrom: this.huBiTrom.length,
      xuBiTrom: this.tongXuBiTrom(),
      nganSach,
      // Khiên đã bỏ (27-10-2026) — giữ trường cho trang cũ, luôn 0.
      khien: 0,
      khienMoi: 0,
      top,
    };
    this.henGhiTong();
    this.emit("hu-tro-choi", payload);
    return payload;
  }

  // Thả thử một đợt quà vào Hủ quà (không cộng vào BXH top người tặng).
  thaThuHu(dsMau = []) {
    if (!this.duocDung("hu-qua")) return false;
    const ds = Array.isArray(dsMau) && dsMau.length
      ? dsMau
      : [
          { anh: TRO_CHOI_TROM_MAC_DINH[0].anh, k: 1, ten: "GG" },
          { anh: TRO_CHOI_CUU_MAC_DINH[1].anh, k: 99, ten: "Paper Crane" },
          { anh: TRO_CHOI_CUU_MAC_DINH[2].anh, k: 299, ten: "Corgi" },
          { anh: TRO_CHOI_CUU_MAC_DINH[3].anh, k: 699, ten: "Swan" },
        ];
    for (const g of ds) {
      const anh = lamSachAnh(g?.anh) || null;
      const kc = Math.max(1, Number(g?.k) || 1);
      const so = Math.max(1, Math.min(10, Number(g?.so) || 2));
      for (let i = 0; i < so; i++) this.hu.push({ a: anh, k: kc });
    }
    if (this.hu.length > this.config.hu.toiDa) {
      this.hu.splice(0, this.hu.length - this.config.hu.toiDa);
    }
    this.henGhiTong();
    return true;
  }

  // Bắn thử một lượt Trộm / Giải Cứu từ trang quản trị (không cộng vào BXH người tặng thật).
  thuTroChoi({ phe = "trom", cap = 1, nguoi, avatar } = {}) {
    if (!this.duocDung("hu-qua") || !this.duocDung("tro-choi-hu")) return null;
    const laCuu = phe === "cuu";
    const capSo = soNguyen(cap, 1, 4, 1);
    const mocXu = { 1: 1, 2: 30, 3: 199, 4: 699 }[capSo] || 1;
    const dsQua = (laCuu ? this.config.hu?.troChoi?.cuu : this.config.hu?.troChoi?.trom) || [];
    const mau = dsQua[Math.min(dsQua.length - 1, capSo - 1)] || (laCuu ? TRO_CHOI_CUU_MAC_DINH[0] : TRO_CHOI_TROM_MAC_DINH[0]);
    // Nếu bấm thử Trộm mà hủ trên server đang trống, nạp ngầm vài viên mẫu (KHÔNG phát `hu-du`
    // để không làm xoá / reset các viên đang nằm sẵn trên canvas phía client).
    if (!laCuu && this.hu.length === 0) {
      const mauVien = [
        { a: TRO_CHOI_TROM_MAC_DINH[0].anh, k: 1 },
        { a: TRO_CHOI_CUU_MAC_DINH[0].anh, k: 5 },
        { a: TRO_CHOI_TROM_MAC_DINH[1].anh, k: 99 },
        { a: TRO_CHOI_CUU_MAC_DINH[2].anh, k: 299 },
        { a: TRO_CHOI_CUU_MAC_DINH[3].anh, k: 699 },
      ];
      for (let i = 0; i < 8; i++) this.hu.push({ ...mauVien[i % mauVien.length] });
    }
    return this.chayTroChoi({
      phe: laCuu ? "cuu" : "trom",
      nguoi: chuoi(nguoi, 60) || (laCuu ? "Thiên Sứ Hộ Mệnh" : "Siêu Đạo Chích"),
      avatar: lamSachAnh(avatar) || mau?.anh || null,
      tenQua: mau?.ten || (laCuu ? "Quà Giải Cứu" : "Quà Trộm"),
      anhQua: mau?.anh || null,
      soLuong: 1,
      donGia: mocXu,
      tongXu: mocXu,
    });
  }

  // Đổ hủ: trống trơn (nút trong app, hay buổi live mới). Nút trong app đổ
  // cả top 3 (`caTop`) — người bấm muốn làm lại từ đầu.
  doHu(caTop = false) {
    this.hu = [];
    this.huBiTrom = [];
    this.huKhien = 0;
    if (caTop) this.huNguoi.clear();
    this.henGhiTong();
    this.emit("hu-du", this.getHu());
  }

  // Cộng thử vào một ô (API /thu) — để xem hoạt ảnh trên cả OBS.
  thu(id, soLuong = 1) {
    const o = this.tatCaO().find((x) => x.id === id);
    if (!o) return false;
    const n = Math.max(1, Math.min(999, Math.round(Number(soLuong)) || 1));
    this.cong(o.id, n, (o.kimCuong ?? 0) * n);
    this.henGhiTong();
    this.phatNgay();
    return true;
  }

  cong(id, soLuong, giaTri) {
    const t = this.tong[id] || (this.tong[id] = { giaTri: 0, soLuong: 0 });
    t.soLuong += soLuong;
    t.giaTri += giaTri;
  }

  datLai() {
    this.tong = {};
    this.henGhiTong();
    this.phatNgay();
  }

  // ---------- Phát / ghi có hãm nhịp ----------

  henPhat() {
    if (this.henPhatTimer) return;
    this.henPhatTimer = setTimeout(() => {
      this.henPhatTimer = null;
      this.emit("update", this.getState());
    }, NHIP_PHAT_MS);
  }

  phatNgay() {
    clearTimeout(this.henPhatTimer);
    this.henPhatTimer = null;
    this.emit("update", this.getState());
  }

  henGhiTong() {
    if (this.henGhi) return;
    this.henGhi = setTimeout(() => {
      this.henGhi = null;
      this.ghiTong();
    }, NHIP_GHI_MS);
  }

  ghiTong() {
    this.settings.set(
      KHOA_TONG,
      JSON.stringify({ username: this.phien.username, lanCuoi: this.phien.lanCuoi, tong: this.tong })
    );
    this.settings.set(KHOA_HU, JSON.stringify(this.hu));
    this.settings.set(
      KHOA_HU_TROM,
      JSON.stringify({ biTrom: this.huBiTrom, khien: this.huKhien })
    );
    this.settings.set(
      KHOA_HU_TOP,
      JSON.stringify([...this.huNguoi.entries()].slice(-200).map(([khoa, n]) => ({ khoa, ...n })))
    );
  }

  // Tắt app: ghi nốt phần còn đang chờ.
  xaHet() {
    if (this.henGhi) {
      clearTimeout(this.henGhi);
      this.henGhi = null;
      this.ghiTong();
    }
  }
}

LopPhu.KHOA_CAU_HINH = KHOA_CAU_HINH;
LopPhu.PHIEN_MOI_SAU_MS = PHIEN_MOI_SAU_MS;
LopPhu.GIOI_HAN = { TOI_DA_COT, TOI_DA_HANG, TOI_DA_O, TOI_DA_DS, VIEN_MOT_LUOT };
LopPhu.TRO_CHOI_MAC_DINH = { trom: TRO_CHOI_TROM_MAC_DINH, cuu: TRO_CHOI_CUU_MAC_DINH };

module.exports = LopPhu;
