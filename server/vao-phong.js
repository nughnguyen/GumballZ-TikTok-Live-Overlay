// Hiệu ứng vào phòng (08-10-2026, theo yêu cầu chủ).
//
// Người xem vào phòng LIVE -> nếu khớp một luật thì trên một LỚP PHỦ RIÊNG
// (/gumballz/vaophong) hiện khung tên SVGA (ảnh đại diện + tên + lời chào),
// một đoạn video 5–10 giây ở 35% đáy khung hình, hoặc cả hai.
//
// Luật lọc theo kiểu bộ lọc, đọc từ trên xuống, luật KHỚP ĐẦU TIÊN thắng — trừ
// luật "Dành riêng" (theo @ID) luôn được xét trước mọi luật khác:
//   • "user"    — dành riêng cho một hay nhiều @ID TikTok;
//   • "cap"     — cấp TikTok của người xem trong khoảng [từ, đến] (đến trống =
//                 không giới hạn trên);
//   • "tim-doi" — cấp tim đội (hội fan của phòng) trong khoảng;
//   • "tat-ca"  — mọi người vào phòng.
// Cấp đọc từ huy hiệu trong khung tin — xem server/nguoi-xem.js.
//
// 18-10-2026 (chủ): thêm sáu loại "đặc biệt", có sẵn trong danh sách luật:
//   • "ho-ve" / "super-fan" — người xem mang danh hiệu đó (nguoi-xem.js);
//   • "top-1" … "top-4" — hạng theo tổng xu đã thả trong kỳ `kyTop` (tuần
//     trong tháng / tháng, mặc định tuần) — sổ ở server/so-xu.js.
// Lượt của các luật này mang thêm `xu` để trang OBS ghi "· 12.450 xu tuần 3"
// dưới tên.
//
// 19-10-2026 (chủ): sáu luật này là mục "Tính năng TikTok" riêng trên trang cài,
// KHUNG CÓ SẴN, không chọn: Top N = khung Tứ Linh (public/vao-phong/tu-linh/
// top-N.webm, lượt mang `khungTop: N`, trang OBS viết tên người xem đè lên dải
// tên); Hộ vệ = khung hươu; Super Fan = khung Cánh hồng + logo. Video là thứ
// chọn thêm tuỳ ý (Khung / Video / Khung + Video).
//
// 20-10-2026 (chủ): Hộ vệ / Super Fan KHÔNG còn là luật (khung, video…). Chúng
// là hai công tắc `hienHoVe` / `hienSuperFan`: bật thì ai mang danh hiệu đó có
// bảng phụ dưới khung chính của bất kỳ luật nào họ khớp. Hai luật cũ (dbhove /
// dbsuperfan) gộp vào công tắc một lần — xem gopBangPhu.
//
// Mỗi người chỉ được chào một lần trong `choLaiPhut` phút: vào ra liên tục
// (mạng chập chờn, thoát ra vào lại) không làm hiệu ứng lặp mãi trên sóng.
//
// 24-10-2026 (chủ): "Tính năng Tim đội" — CHÚC MỪNG LÊN CẤP TIM ĐỘI. TikTok báo
// một người lên cấp tim đội (nguoi-xem.js docLenCapTimDoi) → trang OBS diễn băng
// rôn chúc mừng 6 bậc (public/vao-phong/thang-cap-tim-doi.js), kèm video tuỳ chọn.
//   • Sáu bậc là sáu LUẬT CỐ ĐỊNH `lc1`…`lc6` loại "len-cap" trong quyTac (tu =
//     bậc: 1–9, 10–19 … 50+), để dùng lại nguyên bộ chọn video / cắt đoạn / âm
//     lượng / Thử / bật-tắt của thẻ luật. Hiển thị: "khung" hay "ca-hai" (khung
//     luôn có — video chỉ là phần thêm). timLuat() không bao giờ chọn chúng.
//   • Tuỳ chọn chung ở `config.thangCap`: bat, uuTien, amThanh, tenDoi.
//   • Lượt lên cấp đi CHUNG hàng đợi với lượt vào phòng trên cùng trang OBS, nên
//     không bao giờ diễn chồng lên hiệu ứng user. `uuTien` bật: chen lên trước
//     MỌI lượt vào phòng, cấp mới cao hơn diễn trước; tắt: xếp như một người tim
//     đội cấp đó vào phòng.
//
// 28-11-2026 (chủ: "Yến Nhi ra vào phòng mà không có hiệu ứng"): NHẬN VÀO PHÒNG DỰ PHÒNG. TikTok không phải lúc nào
// cũng báo người vào phòng cho trang web app đọc tin (Chrome chưa đăng nhập): đêm đó @yennhi_vn1 (tim đội 21, đứng
// đầu xu) rời phòng 4 phút rồi vào lại mà KHÔNG có tin vào phòng nào ở bất kỳ kênh nào — đã nghe lén cả websocket
// trang, worker, service worker và HTTP, tìm theo @ID, ID số, secUid, tên. Trong lúc đó người khác vào vẫn có tin.
// Công tắc `chaoDuPhong` (mặc định bật) cho app tự đoán bằng hai tín hiệu TikTok vẫn gửi:
//   1. nhanOnline — danh sách người xem online (~4–5 người nhiều xu nhất, browser-connection "online"): người
//      biến mất khi danh sách chưa đầy / vẫn còn người ít xu hơn ở lại = rời thật; hiện lại = vào lại (TikTok chỉ báo
//      lượt vào đó cho LIVE Studio của chủ phòng — đối chiếu nhật ký LIVE Studio: thêm đúng một dải Barrage mỗi lần).
//   2. nhanHoatDong — lần tương tác ĐẦU TIÊN (bình luận / thả tim / quà / follow / share) của một người app chưa
//      thấy vào phòng trong buổi live này. Chỉ bật khi app có mặt từ đầu buổi (bản online đầu < 10 lượt xem) hoặc
//      mở lại giữa buổi mà còn sổ buổi (thêm 60 giây khởi động); nối giữa buổi không có sổ thì tắt cả buổi — không
//      phân biệt được người vừa vào với người ngồi im từ trước. Người 0 xu không được đoán theo danh sách online.
// Chỉ chào khi khớp luật ĐÍCH DANH (Dành riêng, Top, Tim đội, Cấp) — luật "Mọi người" không chào dự phòng, kẻo mở app
// giữa buổi là ai bình luận cũng bật hiệu ứng. Lượt đoán ghi `nguon` ở "Người vừa vào phòng"; tin vào phòng thật tới
// trễ ngay sau đó (≤ 3 phút) thì không chào lần hai. Sổ theo từng phòng live (roomId) — buổi mới là sổ mới.
//
// Không biết gì về socket.io — index.js nghe "update" / "vao" rồi tự phát đi.
const { EventEmitter } = require("events");

// Nhận vào phòng dự phòng (28-11-2026) — xem đoạn chú thích ở trên.
// Vắng khỏi danh sách online dù chỉ một bản rồi hiện lại cũng là ra vào thật: đối chiếu nhật ký TikTok LIVE Studio của chủ
// đêm 28-11, cả hai lần Yến Nhi 'chớp' 1 giây (23:37:51) và 6 giây (00:08:54) đều đúng phút LIVE Studio nhận dải vào phòng.
const ONLINE_VANG_TOI_THIEU_MS = 0;
const ONLINE_CHAO_LAI_MS = 20_000; // ra vào dồn dập: mỗi người tối đa một lượt đoán mỗi 20 giây (như chống trùng tin thật)
const ONLINE_DUT_MS = 180_000; // hai bản danh sách cách nhau quá lâu (rớt kết nối) → bản sau chỉ làm mốc
const DU_PHONG_CHONG_TRUNG_MS = 180_000; // tin vào phòng thật tới trễ sau lượt đoán: không chào lần hai
const KHOI_DONG_MS = 60_000; // nối giữa buổi: ai tương tác trong 60 giây đầu coi như đã ở sẵn trong phòng
const PHONG_MOI_TOI_DA = 10; // bản online đầu tiên có ít hơn 10 lượt người xem từ đầu buổi = buổi vừa mở, khỏi chờ 60 giây
const SO_NHO_TOI_DA = 20_000;
// Mở lại app GIỮA buổi (cài bản vá, app treo…): nhớ ai đã thấy trong buổi này, kẻo ai tương tác sau khi mở lại cũng
// bị coi là "vừa vào" và bật hiệu ứng một lượt. Sổ ghi vào settings, giữ 12 tiếng, tối đa 5.000 người mới nhất.
const KHOA_SO_BUOI = "vao_phong_so_buoi";
const SO_BUOI_GIU_MS = 12 * 3600_000;
const SO_BUOI_TOI_DA = 5_000;
const SO_BUOI_GHI_SAU_MS = 30_000;

// Danh sách người xem ĐẦY ĐỦ (30-11-2026, browser-connection "danh-sach"): bảng "Người xem" của TikTok (~99 người, cần
// Chrome đọc tin đã đăng nhập). Có nó thì KHÔNG cần đoán: ai mới có tên = vừa vào, mất tên ≥ 2 bản liền = đã ra.
// Còn hiệu lực trong 20 giây kể từ bản tốt gần nhất — trong lúc đó tắt hai đường đoán cũ (top online / tương tác đầu).
const DS_HIEU_LUC_MS = 20_000;
const DS_VANG_TOI_THIEU = 2; // vắng ≥ 2 bản liền (~10 giây) mới là ra — một bản thiếu lẻ là TikTok xáo danh sách
const DS_DAY = 95; // danh sách dài cỡ này là đã bị TikTok cắt (phòng đông): không suy ra ai vào / ra được
const DS_HUT_BAT_THUONG = 0.5; // bản mới hụt quá nửa so với bản trước (≥ 6 người): bản lỗi, bỏ qua

const STUDIO_TRUNG_TIN_THAT_MS = 30_000; // dải Studio của người vừa có tin vào phòng thật ≤ 30 giây = cùng một lượt

const KHOA = "vao_phong";
const TOI_DA_LUAT = 40;
const TOI_DA_ID = 50;
const LOAI_TOP = ["top-1", "top-2", "top-3", "top-4"];
const KIEU_TOP = ["tu-linh", "rong-con"]; // public/vao-phong/tu-linh | top-de-thuong
// Luật đặc biệt (thuộc Tính năng nâng cao) giờ chỉ còn Top 1–4.
const LOAI_DAC_BIET = [...LOAI_TOP];
// Loại cũ — chỉ để nhận ra khi gộp cấu hình trước 20-10-2026.
const LOAI_BANG_PHU = ["ho-ve", "super-fan"];
const LOAI_LEN_CAP = "len-cap";
const LOAI = ["user", ...LOAI_DAC_BIET, ...LOAI_BANG_PHU, "cap", "tim-doi", "tat-ca", LOAI_LEN_CAP];
// Sáu bậc tim đội — trùng THONG_TIN_BAC của trang OBS (thang-cap-tim-doi.js).
// Bậc 0 (24-10-2026): "Gia nhập" — thả tim đội lần đầu (chưa có cấp ➔ cấp 1),
// màn hai avatar người gửi + chủ phòng hợp nhất thành trái tim đội.
const BAC_TIM_DOI = [
  [0, "Gia Nhập Tim Đội", "Lv. 0 ➔ 1"],
  [1, "Tân Binh Tim Ấm", "Lv. 1–9"],
  [2, "Chiến Binh Cánh Vàng", "Lv. 10–19"],
  [3, "Hiệp Sĩ Hồng Ngọc", "Lv. 20–29"],
  [4, "Quý Tộc Tinh Tú", "Lv. 30–39"],
  [5, "Thống Lĩnh Huyền Vũ", "Lv. 40–49"],
  [6, "Đế Vương Tim Đội", "Lv. 50+"],
];
const MA_LEN_CAP = Object.fromEntries(BAC_TIM_DOI.map(([b]) => [`lc${b}`, b]));
const bacTimDoi = (cap) => Math.min(6, Math.floor(Math.max(1, cap) / 10) + 1);
// Luật bậc cho lượt lên cấp `moi`: cấp 1 là vừa gia nhập → ô bậc 0.
const maLuatLenCap = (moi) => (moi === 1 ? "lc0" : `lc${bacTimDoi(moi)}`);
const tenBac = (b) => (b === 0 ? BAC_TIM_DOI[0][1] : `Bậc ${b} — ${BAC_TIM_DOI.find((x) => x[0] === b)[1]}`);
// Một người lên cùng một cấp chỉ được chúc mừng một lần trong chừng này.
const NHO_LEN_CAP_MS = 6 * 3600_000;
// Gói "Tính năng nâng cao" (19-10-2026): sáu luật đặc biệt và bộ video này
// chỉ chạy khi tài khoản còn hạn (dùng thử / đã mua) — xem server/tinh-nang.js.
const GOI_NANG_CAO = "bo-101-video-vao-phong";
const KY_TOP = ["tuan", "thang"];
const MA_DAC_BIET = { dbtop1: "top-1", dbtop2: "top-2", dbtop3: "top-3", dbtop4: "top-4", dbhove: "ho-ve", dbsuperfan: "super-fan", ...Object.fromEntries(Object.keys(MA_LEN_CAP).map((id) => [id, LOAI_LEN_CAP])) };
const laLuatBangPhu = (q) => LOAI_BANG_PHU.includes(q?.loai) || q?.id === "dbhove" || q?.id === "dbsuperfan";

// Cấu hình trước 20-10-2026: công tắc mới = công tắc cũ VÀ dòng luật cũ đang
// bật (trước đây bảng phụ chỉ hiện khi cả hai cùng bật); rồi bỏ hai dòng luật.
// Cấu hình chưa từng có hai dòng đó giữ nguyên công tắc.
function gopBangPhu(raw) {
  if (!raw || typeof raw !== "object" || raw.bangPhuV3) return raw;
  const ds = Array.isArray(raw.quyTac) ? raw.quyTac : [];
  const dong = (ma, loai) => ds.find((q) => q?.id === ma || q?.loai === loai);
  const gop = (cong, q) => (q ? cong !== false && q.bat !== false : cong !== false);
  return {
    ...raw,
    hienHoVe: gop(raw.hienHoVe, dong("dbhove", "ho-ve")),
    hienSuperFan: gop(raw.hienSuperFan, dong("dbsuperfan", "super-fan")),
    quyTac: ds.filter((q) => !laLuatBangPhu(q)),
    bangPhuV3: true,
  };
}
const HIEN = ["khung", "video", "ca-hai"];
const LOI_CHAO_GOC = "Vừa vào phòng";

const chon = (v, ds, macDinh) => (ds.includes(v) ? v : macDinh);
const chuoi = (v, toiDa) => (typeof v === "string" ? v.trim().slice(0, toiDa) : "");
function soNguyen(v, min, max, macDinh) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : macDinh;
}
const taoMa = () => "v" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// "@Ten.Kenh " -> "ten.kenh": so ID không phân biệt hoa thường, bỏ "@".
const chuanId = (s) => String(s || "").trim().replace(/^@+/, "").toLowerCase();

// Dành riêng › Top 1…4 › Hộ vệ › Super Fan › Tim đội › Cấp TikTok › Tất cả;
// cùng loại thì cấp cao hơn trước. Trang OBS chỉ cần thứ tự (và < 2000 = lượt
// "Tất cả"), nên đổi thang số không ảnh hưởng gì khác.
const BAC_LUAT = { user: 10, "top-1": 9, "top-2": 8, "top-3": 7, "top-4": 6, "ho-ve": 5, "super-fan": 4, "tim-doi": 3, cap: 2, "tat-ca": 1 };
function uuTienLuat(q, nx) {
  const bac = BAC_LUAT[q.loai] || 1;
  const cap = q.loai === "tim-doi" ? nx.capTimDoi : q.loai === "cap" ? nx.capTang : Math.max(nx.capTimDoi || 0, nx.capTang || 0);
  return bac * 1000 + Math.min(999, Number(cap) || 0);
}
// Lượt lên cấp: ưu tiên bật → trên mọi lượt vào phòng (luật cao nhất là 10 999),
// cấp mới cao hơn trước; tắt → ngang một người tim đội cấp đó vào phòng.
const uuTienLenCap = (capMoi, uuTien) => (uuTien ? 1_000_000 + capMoi : BAC_LUAT["tim-doi"] * 1000 + Math.min(999, capMoi));

function thangCapMacDinh() {
  return {
    bat: true,
    // Chen lên trước mọi lượt vào phòng đang chờ; cấp cao hơn diễn trước.
    uuTien: true,
    // Fanfare WebAudio của băng rôn (không phải tiếng video — video theo luật).
    amThanh: true,
    // Tên tim đội trên băng rôn; trống = tên in trên huy hiệu TikTok của người đó.
    tenDoi: "",
    // Ảnh nhỏ của chủ phòng LIVE dưới ảnh người lên cấp (24-10-2026).
    hienChuPhong: true,
    // Chỗ + cỡ băng rôn trên khung hình (kéo trên khung xem trước). null = đi
    // theo khung tên Vào phòng (khungX / khungCach / khungCo) như bản đầu.
    x: null,
    cach: null,
    co: null,
  };
}
function lamSachThangCap(p, cu = thangCapMacDinh()) {
  const v = p && typeof p === "object" ? p : {};
  const bool = (k) => (typeof v[k] === "boolean" ? v[k] : cu[k] !== false);
  const so = (k, min, max) => (v[k] === null ? null : v[k] === undefined ? cu[k] ?? null : Number.isFinite(Number(v[k])) ? Math.min(max, Math.max(min, Number(v[k]))) : cu[k] ?? null);
  const co = so("co", 0.4, 2);
  return {
    bat: bool("bat"),
    uuTien: bool("uuTien"),
    amThanh: bool("amThanh"),
    hienChuPhong: bool("hienChuPhong"),
    tenDoi: typeof v.tenDoi === "string" ? chuoi(v.tenDoi, 40) : cu.tenDoi || "",
    x: so("x", 0, 100) == null ? null : Math.round(so("x", 0, 100)),
    cach: so("cach", 0, 90) == null ? null : Math.round(so("cach", 0, 90)),
    co: co == null ? null : Math.round(co * 100) / 100,
  };
}

function cauHinhMacDinh() {
  return {
    bat: true,
    choLaiPhut: 10,
    // Nhận vào phòng dự phòng (28-11-2026): chào cả người TikTok không báo vào phòng — xem chú thích đầu tệp.
    chaoDuPhong: true,
    docStudio: true, // đọc dải "… joined" trên màn hình TikTok LIVE Studio (server/doc-studio.js, chỉ Windows)
    // Cách đọc Studio (01-12-2026): "ocr" = chụp màn hình (mặc định, như cũ); "goi" = đọc gói mạng qua cổng gỡ lỗi của
    // Studio (VaoPhong.docGoiStudio, cuối tệp) — cần mở lại Studio sau khi bật.
    cachDocStudio: "ocr",
    // Video: chiếm `vungVideo`% chiều cao ở đáy khung hình, mép trên mờ dần
    // trên `vienMo`% của vùng đó. Fade vào / ra cố định 500ms (theo yêu cầu).
    vungVideo: 35,
    vienMo: 30,
    // "phu": video phủ ngang cả khung, chỉ lộ phần đáy; "gon": thu cả video vào
    // vừa vùng đáy, căn giữa.
    cheDoVideo: "phu",
    amThanh: true,
    // Khung tên: căn giữa, đáy khung cách đáy màn hình `khungCach`% chiều cao —
    // mặc định đặt ngay mép trên vùng video.
    khungCach: 30,
    khungX: 50, // tâm khung theo bề ngang (%), kéo trên khung xem trước
    khungCo: 1,
    // Kho video riêng của Vào phòng (id trong bảng videos): thêm từ thư viện
    // chính (chỉ ghi id) hay tải từ máy (video mang kho="vao-phong", không hiện
    // ở thư viện chính / Stream Deck). Luật chỉ chọn video trong kho này.
    kho: [],
    // Trái tim tim đội + số cấp trước tên trên khung (10-10-2026).
    hienTimDoi: true,
    // Hộ vệ + Super Fan: bảng phụ dưới khung chính, bật / tắt riêng (20-10-2026:
    // là công tắc duy nhất, không còn luật riêng).
    hienHoVe: true,
    hienSuperFan: true,
    bangPhuV3: true,
    // Kỳ tính Top 1–4 và số xu dưới tên: "tuan" (tuần trong tháng) | "thang".
    kyTop: "tuan",
    // Đã chèn sáu luật đặc biệt mặc định chưa (chèn một lần; chủ xoá thì thôi).
    daCoLuatDacBiet: false,
    // Đã chuyển luật Top sang khung Tứ Linh có sẵn chưa (19-10-2026, một lần).
    tiktokV2: false,
    // Chúc mừng lên cấp tim đội (24-10-2026): tuỳ chọn chung + đã chèn sáu
    // luật bậc lc1…lc6 chưa.
    thangCap: thangCapMacDinh(),
    daCoLenCap: false,
    quyTac: [
      {
        id: "mau1",
        ten: "Cấp TikTok từ 20",
        bat: true,
        loai: "cap",
        tu: 20,
        den: null,
        users: [],
        hien: "khung",
        khung: "15_canh_hong",
        videoId: null,
        videoTu: 0,
        videoDai: 6,
        videoY: 100,
        videoAmLuong: 50,
        loiChao: "",
      },
    ],
  };
}

class VaoPhong extends EventEmitter {
  // settings: models.settings; dsKhung(): các id khung có trong
  // public/vao-phong/khung; layVideo(id): dòng video của thư viện (hay null).
  // Truyền vào để tools/ chạy thử không cần database.
  constructor({ settings, dsKhung = () => [], layVideo = () => null, bayGio = () => Date.now(), duocDungKhung = () => true, quyenKhung = () => null, soXu = null, nangCao = () => true, idKetNoi = () => "" }) {
    super();
    this.idKetNoi = idKetNoi; // @ID đang lưu ở trang Kết nối — chủ phòng LIVE
    this.nangCao = nangCao; // () => tài khoản được dùng Tính năng nâng cao không
    this.soXu = soXu; // server/so-xu.js — null thì Top không ai khớp, xu = 0
    this.settings = settings;
    this.dsKhung = dsKhung;
    this.duocDungKhung = duocDungKhung;
    this.quyenKhung = quyenKhung;
    this.layVideo = layVideo;
    this.bayGio = bayGio;
    this.daChao = new Map(); // id người xem -> lúc chào gần nhất
    // Người vừa vào phòng (mới nhất trước) — trang cài hiện ra để chủ thấy cấp
    // đọc được có đúng không và chép @ID cho luật "Dành riêng".
    this.ganDay = [];
    this.config = cauHinhMacDinh();
    try {
      const raw = this.settings.get(KHOA);
      if (raw) this.apDung(gopBangPhu(JSON.parse(raw)), true);
    } catch {
      // cấu hình hỏng: giữ mặc định
    }
    this.daLenCap = new Map(); // "người|cấp" -> lúc chúc mừng
    this.capDaThay = new Map(); // người -> cấp tim đội thấy gần nhất (để biết cấp cũ)
    // Nhận vào phòng dự phòng (28-11-2026) — sổ của MỘT phòng live, doiPhong() làm mới khi roomId đổi.
    this.phongHienTai = "";
    this.daThayVao = new Map(); // người -> lúc thấy vào phòng gần nhất (tin thật hoặc đoán)
    this.duPhongLuc = new Map(); // người -> lúc chào bằng đường đoán gần nhất
    this.daXetDuPhong = new Map(); // người -> đã xét đường "tương tác đầu" (chỉ xét một lần mỗi buổi)
    this.roiPhong = new Map(); // người -> lúc biến khỏi danh sách online (đoán là rời thật)
    this.onlineTruoc = null; // { luc, ds: Map người -> { nx, diem } } — bản danh sách online trước
    this.onlineToiDa = 0; // danh sách online dài nhất từng thấy (TikTok cắt ở ~5 người)
    this.khoiDongDen = 0; // trước mốc này: tương tác đầu coi như người đã ở sẵn trong phòng
    this.daXetKhoiDong = false;
    this.dsCo = new Map(); // danh sách đầy đủ: người -> { vang: số bản liền vắng mặt, vangTu: lúc bắt đầu vắng }
    this.dsTruocLuc = 0; // lúc bản danh sách đầy đủ trước (0 = chưa có mốc)
    this.dsTruocCo = 0; // số người của bản đó
    this.dsLuc = 0; // lúc bản danh sách đầy đủ TỐT gần nhất (đủ để dùng thay đường đoán)
    this.soBuoiCu = null; // { phong, nguoi: Set } — sổ của buổi đang dở lúc app tắt (mở lại giữa buổi)
    this.henGhiSoBuoi = null;
    try {
      const s = JSON.parse(this.settings.get(KHOA_SO_BUOI) || "null");
      if (s?.phong && Array.isArray(s.nguoi) && this.bayGio() - Number(s.luc || 0) < SO_BUOI_GIU_MS) this.soBuoiCu = { phong: String(s.phong), nguoi: new Set(s.nguoi.map(String)) };
    } catch {
      // sổ hỏng: coi như buổi mới
    }
    this.chenLuatDacBiet();
    this.chuyenTiktokV2();
    this.chenLuatLenCap();
  }

  // Sáu luật bậc lên cấp (24-10-2026): chèn MỘT lần, cuối danh sách (thứ tự
  // không ảnh hưởng gì — timLuat không đụng tới chúng). Mặc định chỉ khung.
  chenLuatLenCap() {
    // Bậc không xoá được (apDung giữ lại), nên chỉ cần chèn mã CÒN THIẾU — cấu
    // hình đã có sáu bậc từ trước vẫn nhận thêm ô Gia nhập lc0.
    const moi = BAC_TIM_DOI.map(([b]) => ({ id: `lc${b}`, ten: tenBac(b), bat: true, loai: LOAI_LEN_CAP, tu: b, hien: "khung", khung: this.dsKhung()[0] || "15_canh_hong", videoId: null, videoTu: 0, videoDai: 6, videoY: 100, videoAmLuong: 50, loiChao: "" }))
      .filter((q) => !this.config.quyTac.some((x) => x.id === q.id));
    if (!moi.length) return;
    // Trần 40 luật: bậc lên cấp không bao giờ bị cắt — cắt bớt luật thường cuối.
    const thuong = this.config.quyTac.slice(0, Math.max(0, TOI_DA_LUAT - moi.length));
    this.apDung({ quyTac: [...thuong, ...moi], daCoLenCap: true });
    try {
      this.settings.set(KHOA, JSON.stringify(this.config));
    } catch {}
  }

  // Sáu luật đặc biệt có sẵn (18-10-2026): chèn MỘT lần lên đầu danh sách —
  // cấu hình cũ cũng nhận. Mặc định chỉ khung (khung có sẵn), chưa có video.
  chenLuatDacBiet() {
    if (this.config.daCoLuatDacBiet) return;
    const mau = (id, ten, loai) => ({ id, ten, bat: true, loai, hien: "khung", khung: "15_canh_hong", videoId: null, videoTu: 0, videoDai: 6, videoY: 100, videoAmLuong: 50, loiChao: "" });
    const moi = [
      ...LOAI_TOP.map((loai, i) => mau(`dbtop${i + 1}`, `Top ${i + 1}`, loai)),
    ].filter((q) => !this.config.quyTac.some((x) => x.id === q.id || x.loai === q.loai));
    this.apDung({ quyTac: [...moi, ...this.config.quyTac].slice(0, TOI_DA_LUAT), daCoLuatDacBiet: true });
    try {
      this.settings.set(KHOA, JSON.stringify(this.config));
    } catch {}
  }

  // 19-10-2026: bộ Tứ Linh giờ là KHUNG có sẵn của Top 1–4. Luật Top nào đang
  // lấy chính clip Tứ Linh trong kho làm "video" (cách làm 18-10) thì bỏ video
  // đó — để nguyên sẽ thành hai khung chồng nhau — và về "Khung". Video khác
  // chủ đã chọn thì giữ nguyên. Chạy một lần.
  chuyenTiktokV2() {
    if (this.config.tiktokV2) return;
    const laTuLinh = (id) => /^\s*top\s*[1-4]\b/i.test(this.layVideo(id)?.display_name || this.layVideo(id)?.original_name || "") || /^\s*top-[1-4]-.*alpha\.webm$/i.test(this.layVideo(id)?.original_name || "");
    const quyTac = this.config.quyTac.map((q) => (LOAI_TOP.includes(q.loai) && q.videoId && laTuLinh(q.videoId) ? { ...q, videoId: null, hien: "khung" } : q));
    this.apDung({ quyTac, tiktokV2: true });
    try {
      this.settings.set(KHOA, JSON.stringify(this.config));
    } catch {}
  }

  // Luật đặc biệt loại `loai` có đang bật không (khung hươu / logo SuperFan đi theo).
  dangBat(loai) {
    if (LOAI_DAC_BIET.includes(loai) && !this.nangCao()) return false;
    return this.config.quyTac.some((q) => q.loai === loai && q.bat);
  }

  // Video thuộc bộ của Tính năng nâng cao mà gói đã hết: không phát.
  videoBiKhoa(v) {
    return Boolean(v && v.store_slug === GOI_NANG_CAO && !this.nangCao());
  }

  // Kỳ Top hiện tại: { loai, ma, nhan, ngan }.
  kyTop() {
    const loai = this.config.kyTop || "tuan";
    return { loai, ...(this.soXu?.ky(loai) || {}) };
  }

  // Bảng Top 4 của kỳ hiện tại — trang cài hiện ra để chủ đối chiếu.
  topXu() {
    const ky = this.kyTop();
    let ds = [];
    try {
      ds = this.soXu ? this.soXu.top(ky.loai, 4) : [];
    } catch {}
    return { ky: ky.loai, nhan: ky.nhan || "", ngan: ky.ngan || "", ds };
  }

  // Gắn hạng + xu của kỳ hiện tại vào người xem (nếu chưa có sẵn).
  ganXu(nx) {
    if (!nx || !this.soXu || nx.hangTop != null) return nx;
    const loai = this.config.kyTop || "tuan";
    try {
      nx.xu = this.soXu.tong(nx, loai);
      nx.hangTop = this.soXu.hang(nx, loai);
    } catch {
      nx.xu = 0;
      nx.hangTop = 0;
    }
    return nx;
  }

  lamSachLuat(q) {
    if (!q || typeof q !== "object") return null;
    const khungCo = this.dsKhung();
    // Sáu dòng "Tính năng TikTok" giữ cứng loại theo mã (19-10-2026): app thật
    // từng bị đổi nhầm "Super Fan" / "Top 2" / "Top 4" thành Top 1 qua nút "Áp
    // dụng cho" cũ — dòng đó biến mất khỏi thẻ và danh hiệu ngừng chạy.
    let loai = MA_DAC_BIET[q.id] || chon(q.loai, LOAI, "cap");
    // "len-cap" chỉ thuộc về sáu mã lc1…lc6 — luật thường không mượn được.
    if (loai === LOAI_LEN_CAP && !(q.id in MA_LEN_CAP)) loai = "cap";
    if (loai === LOAI_LEN_CAP) {
      const b = MA_LEN_CAP[q.id];
      return {
        id: q.id,
        ten: tenBac(b),
        bat: q.bat !== false,
        loai,
        tu: b,
        den: null,
        users: [],
        // Băng rôn chúc mừng LUÔN hiện; video chỉ là phần chạy thêm.
        hien: q.hien === "ca-hai" || q.hien === "video" ? "ca-hai" : "khung",
        khung: khungCo.length ? chon(q.khung, khungCo, khungCo[0]) : chuoi(q.khung, 60),
        videoId: q.videoId == null || q.videoId === "" ? null : soNguyen(q.videoId, 1, 1e9, null),
        videoTu: soNguyen(q.videoTu, 0, 3600, 0),
        videoY: soNguyen(q.videoY, 0, 100, 100),
        videoAmLuong: soNguyen(q.videoAmLuong, 0, 100, 50),
        videoDai: soNguyen(q.videoDai, 5, 10, 6),
        loiChao: "",
      };
    }
    const tu = soNguyen(q.tu, 0, 100, 1);
    const denTho = q.den === "" || q.den == null ? null : soNguyen(q.den, 0, 100, null);
    const users = (Array.isArray(q.users) ? q.users : String(q.users || "").split(/[\s,;]+/))
      .map(chuanId)
      .filter(Boolean)
      .slice(0, TOI_DA_ID);
    const videoId = q.videoId == null || q.videoId === "" ? null : soNguyen(q.videoId, 1, 1e9, null);
    return {
      id: chuoi(String(q.id ?? ""), 32).replace(/[^a-z0-9_-]/gi, "") || taoMa(),
      ten: chuoi(q.ten, 40),
      bat: q.bat !== false,
      loai,
      tu: loai === "cap" || loai === "tim-doi" ? tu : null,
      den: loai === "cap" || loai === "tim-doi" ? (denTho != null && denTho < tu ? tu : denTho) : null,
      users: loai === "user" ? [...new Set(users)] : [],
      hien: chon(q.hien, HIEN, "khung"),
      khung: khungCo.length ? chon(q.khung, khungCo, khungCo[0]) : chuoi(q.khung, 60),
      videoId,
      videoTu: soNguyen(q.videoTu, 0, 3600, 0),
      // Phần khung hình video lộ ra trong vùng đáy: 0 = phần trên, 100 = phần
      // dưới (mặc định — đúng cách hiện trước 09-10-2026).
      videoY: soNguyen(q.videoY, 0, 100, 100),
      // Âm lượng video của luật này, 0–100 %, mặc định 50 % (12-10-2026). Công tắc
      // "Âm thanh" chung đã bỏ — tắt tiếng một luật thì kéo về 0.
      videoAmLuong: soNguyen(q.videoAmLuong, 0, 100, 50),
      videoDai: soNguyen(q.videoDai, 5, 10, 6),
      loiChao: chuoi(q.loiChao, 40),
      // Luật Top 1–4: bộ khung Tứ Linh (mặc định, như cũ) hay Rồng Con Dễ thương (25-10-2026).
      ...(LOAI_TOP.includes(loai) ? { kieuTop: chon(q.kieuTop, KIEU_TOP, "tu-linh") } : {}),
      // Luật đặc biệt: công tắc "Số xu dưới tên" (21-11-2026, chủ). Mặc định hiện — như trước.
      ...(LOAI_DAC_BIET.includes(loai) ? { hienXu: q.hienXu !== false } : {}),
    };
  }

  apDung(p = {}, thayHet = false) {
    const cu = thayHet ? cauHinhMacDinh() : this.config;
    this.config = {
      bat: typeof p.bat === "boolean" ? p.bat : cu.bat,
      choLaiPhut: soNguyen(p.choLaiPhut, 0, 240, cu.choLaiPhut),
      chaoDuPhong: typeof p.chaoDuPhong === "boolean" ? p.chaoDuPhong : cu.chaoDuPhong !== false,
      docStudio: typeof p.docStudio === "boolean" ? p.docStudio : cu.docStudio !== false,
      cachDocStudio: chon(p.cachDocStudio, ["ocr", "goi"], cu.cachDocStudio || "ocr"),
      vungVideo: soNguyen(p.vungVideo, 15, 100, cu.vungVideo),
      vienMo: soNguyen(p.vienMo, 0, 80, cu.vienMo),
      cheDoVideo: chon(p.cheDoVideo, ["phu", "gon"], cu.cheDoVideo || "phu"),
      amThanh: typeof p.amThanh === "boolean" ? p.amThanh : cu.amThanh !== false,
      khungCach: soNguyen(p.khungCach, 0, 90, cu.khungCach),
      khungX: soNguyen(p.khungX, 0, 100, cu.khungX ?? 50),
      hienTimDoi: typeof p.hienTimDoi === "boolean" ? p.hienTimDoi : cu.hienTimDoi !== false,
      hienHoVe: typeof p.hienHoVe === "boolean" ? p.hienHoVe : cu.hienHoVe !== false,
      hienSuperFan: typeof p.hienSuperFan === "boolean" ? p.hienSuperFan : cu.hienSuperFan !== false,
      kyTop: chon(p.kyTop, KY_TOP, cu.kyTop || "tuan"),
      daCoLuatDacBiet: typeof p.daCoLuatDacBiet === "boolean" ? p.daCoLuatDacBiet : Boolean(cu.daCoLuatDacBiet),
      tiktokV2: typeof p.tiktokV2 === "boolean" ? p.tiktokV2 : Boolean(cu.tiktokV2),
      thangCap: p.thangCap ? lamSachThangCap(p.thangCap, cu.thangCap || thangCapMacDinh()) : cu.thangCap || thangCapMacDinh(),
      daCoLenCap: typeof p.daCoLenCap === "boolean" ? p.daCoLenCap : Boolean(cu.daCoLenCap),
      bangPhuV3: true,
      kho: Array.isArray(p.kho)
        ? [...new Set(p.kho.map((x) => soNguyen(x, 1, 1e9, 0)).filter(Boolean))].slice(0, 300)
        : cu.kho || [],
      khungCo: Math.round(Math.min(2, Math.max(0.4, Number(p.khungCo) || cu.khungCo)) * 100) / 100,
      quyTac: Array.isArray(p.quyTac)
        ? p.quyTac.filter((q) => !laLuatBangPhu(q)).slice(0, TOI_DA_LUAT).map((q) => this.lamSachLuat(q)).filter(Boolean)
        : cu.quyTac,
    };
    // Sáu bậc lên cấp không xoá được: một bản quyTac gửi lên thiếu dòng nào
    // (trang cài cũ, bộ luật chép từ máy khác) thì giữ lại dòng cũ của nó.
    if (Array.isArray(p.quyTac)) {
      const mat = (cu.quyTac || []).filter((q) => q.loai === LOAI_LEN_CAP && !this.config.quyTac.some((x) => x.id === q.id));
      if (mat.length) this.config.quyTac = [...this.config.quyTac, ...mat];
    }
  }

  // Nhập file cấu hình / khôi phục bản sao lưu ghi thẳng settings "vao_phong" (settings-io.js): đọc lại cho bản
  // đang chạy, kẻo trang cài vẫn hiện cấu hình cũ và lần lưu kế tiếp ghi đè mất bản vừa nhập (28-11-2026).
  napLai() {
    try {
      const raw = this.settings.get(KHOA);
      if (raw) this.apDung(gopBangPhu(JSON.parse(raw)), true);
    } catch {
      // cấu hình hỏng: giữ bản đang chạy
    }
    this.chenLuatDacBiet();
    this.chuyenTiktokV2();
    this.chenLuatLenCap();
    this.emit("update", this.getState());
  }

  setConfig(patch = {}) {
    this.apDung(patch);
    this.settings.set(KHOA, JSON.stringify(this.config));
    this.emit("update", this.getState());
    return this.config;
  }

  getState() {
    const config = this.config;
    return { config, chuPhong: this.chuPhong(), khung: this.dsKhung(), quyenKhung: this.quyenKhung(), ganDay: this.ganDay, khoVideo: this.khoVideo(), topXu: this.topXu(), nangCao: this.nangCao() };
  }

  // Video trong kho (bỏ id đã bị xoá khỏi thư viện).
  khoVideo() {
    return (this.config.kho || [])
      .map((id) => this.layVideo(id))
      .filter(Boolean)
      .map((v) => ({ id: v.id, filename: v.filename, ten: v.display_name || v.original_name, rieng: v.kho === "vao-phong", nangCao: v.store_slug === GOI_NANG_CAO, khoa: this.videoBiKhoa(v) }));
  }

  // Luật nào nhận người xem này. Luật "Dành riêng" xét trước; còn lại theo
  // thứ tự trong danh sách.
  timLuat(nx) {
    return this.timCacLuat(nx)[0] || null;
  }

  // MỌI luật khớp, đúng thứ tự ưu tiên của timLuat (27-11-2026): luật đầu không tạo được lượt (luật chỉ-video mà
  // video bị khoá / đã xoá) thì nhanVaoPhong thử luật kế — trước đây cả lượt chào bị bỏ âm thầm.
  timCacLuat(nx) {
    const mo = this.nangCao();
    const bat = this.config.quyTac.filter((q) => q.bat && (mo || !LOAI_DAC_BIET.includes(q.loai)));
    const id = chuanId(nx.id);
    const rieng = id ? bat.filter((q) => q.loai === "user" && q.users.includes(id)) : [];
    const trong = (v, q) => v >= q.tu && (q.den == null || v <= q.den);
    // Thứ tự ưu tiên (11-10-2026): Dành riêng › Tim đội › Cấp TikTok › Tất cả;
    // cùng loại thì MỐC CAO HƠN thắng (bằng nhau: luật đứng trước).
    // Trước đây luật đầu tiên khớp thắng — luật mẫu "Cấp TikTok từ 20" đứng đầu
    // nuốt hết người có tim đội 25–50 (họ gần như luôn trên cấp 20), nên luật
    // tim đội cấp cao không bao giờ tới lượt. Partner báo đúng triệu chứng đó.
    // Mốc cao hơn trước; bằng nhau thì luật đứng trước (sort ổn định).
    const caoTruoc = (ds) => ds.slice().sort((a, b) => b.tu - a.tu);
    const hang = Number(nx.hangTop) || 0;
    return [
      ...rieng,
      ...(hang >= 1 && hang <= 4 ? bat.filter((q) => q.loai === `top-${hang}`) : []),
      ...caoTruoc(bat.filter((q) => q.loai === "tim-doi" && nx.capTimDoi > 0 && trong(nx.capTimDoi, q))),
      ...caoTruoc(bat.filter((q) => q.loai === "cap" && nx.capTang > 0 && trong(nx.capTang, q))),
      ...bat.filter((q) => q.loai === "tat-ca"),
    ];
  }

  // Tên hiển thị của luật — luật không đặt tên từng hiện "không luật nào" ở "Người vừa vào phòng" dù vẫn khớp.
  tenLuat(q) {
    if (!q) return null;
    if (q.ten) return q.ten;
    const khoang = q.den == null ? `từ ${q.tu}` : `${q.tu}–${q.den}`;
    if (q.loai === "tim-doi") return `Tim đội ${khoang}`;
    if (q.loai === "cap") return `Cấp TikTok ${khoang}`;
    if (q.loai === "user") return "Dành riêng @ID";
    if (q.loai === "tat-ca") return "Mọi người";
    if (LOAI_TOP.includes(q.loai)) return `Top ${q.loai.slice(4)}`;
    return "(luật không tên)";
  }

  // Vì sao luật này không tạo được lượt (taoLuot trả null) — ghi ra cho chủ thấy thay vì im lặng.
  lyDoKhongHien(q) {
    if (q.hien !== "video") return "không có khung nào dùng được";
    if (!q.videoId) return "luật chỉ video nhưng chưa chọn video";
    const v = this.layVideo(q.videoId);
    if (!v) return "video của luật đã bị xoá khỏi thư viện";
    if (this.videoBiKhoa(v)) return "video thuộc gói Tính năng nâng cao, gói chưa mở trên máy này";
    return "không hiện được";
  }

  // Một lượt hiệu ứng cho luật `q` và người xem `nx` — dữ liệu trang OBS cần.
  taoLuot(q, nx) {
    let vd = q.hien !== "khung" && q.videoId ? this.layVideo(q.videoId) : null;
    if (this.videoBiKhoa(vd)) vd = null;
    // Top N: khung Tứ Linh có sẵn thay cho khung SVGA (19-10-2026).
    const khungTop = LOAI_TOP.includes(q.loai) && q.hien !== "video" ? Number(q.loai.slice(4)) : 0;
    // Khung trả phí mà tài khoản chưa mua (hết hạn, đổi tài khoản, bộ luật chép
    // từ máy khác): dùng khung thường đầu tiên thay vì im lặng không hiện gì.
    let khung = khungTop ? null : q.khung;
    if (!khungTop && q.hien !== "video" && !this.duocDungKhung(khung)) khung = this.dsKhung().find((k) => this.duocDungKhung(k)) || null;
    const coKhung = q.hien !== "video" && Boolean(khung);
    if (!coKhung && !khungTop && !vd) return null; // luật chỉ-video mà video đã bị xoá
    return {
      id: taoMa(),
      // Thứ tự trong hàng đợi của trang OBS (15-10-2026): phòng đông, luật
      // "Tất cả" đẻ hàng chục lượt mỗi phút và đẩy người cấp cao ra sau cả phút
      // — hay bị bỏ hẳn khi hàng đầy. Số to diễn trước; xem vao-phong.js (OBS).
      uuTien: uuTienLuat(q, nx),
      luat: q.ten || "",
      nguoi: String(nx.ten || "Ai đó").slice(0, 60),
      avatar: nx.avatar || null,
      loiChao: q.loiChao || LOI_CHAO_GOC,
      khung: coKhung ? khung : null,
      khungTop,
      kieuTop: khungTop ? q.kieuTop || "tu-linh" : null,
      video: vd ? { url: `/uploads/${vd.filename}`, tu: q.videoTu, dai: q.videoDai, y: q.videoY ?? 100, am: q.videoAmLuong ?? 50, luatId: q.id } : null,
      capTang: nx.capTang || 0,
      capTimDoi: nx.capTimDoi || 0,
      timDoi:
        this.config.hienTimDoi !== false && (nx.capTimDoi || 0) > 0
          ? { cap: nx.capTimDoi, diem: nx.timDoi?.diem || null, anh: nx.timDoi?.anh || null }
          : null,
      // Danh hiệu cạnh tim đội, cùng một bảng: { anh } hay null (ảnh huy hiệu
      // TikTok gửi; null thì trang OBS dùng biểu tượng sẵn có).
      // Khung hươu / logo SuperFan: theo dòng Hộ vệ / Super Fan trong "Tính năng
      // TikTok" (tắt dòng là tắt luôn trang trí) — công tắc riêng phía trên đã bỏ.
      hoVe: this.config.hienHoVe !== false && this.nangCao() && nx.hoVe ? { anh: nx.hoVe.anh || null } : null,
      superFan: this.config.hienSuperFan !== false && this.nangCao() && nx.superFan ? { anh: nx.superFan.anh || null } : null,
      // Luật đặc biệt: số xu đã thả trong kỳ (trang OBS ghi dưới tên khi > 0).
      xu: LOAI_DAC_BIET.includes(q.loai) && q.hienXu !== false ? { so: Math.max(0, Math.floor(Number(nx.xu) || 0)), ky: this.kyTop().ngan || "" } : null,
      hangTop: Number(nx.hangTop) || 0,
    };
  }

  // ---------- Chúc mừng lên cấp tim đội (24-10-2026) ----------

  // Khoá một người xem cho hai sổ lên cấp.
  khoaNguoi(nx) {
    return String(nx?.userId || chuanId(nx?.id) || nx?.ten || "");
  }

  // Chủ phòng LIVE (ảnh nhỏ dưới ảnh người lên cấp): bản nhớ do kết nối TikTok
  // báo (browser-connection "chu-phong"), chỉ dùng khi đúng @ID đang lưu ở
  // trang Kết nối. { id, ten, avatar, khop } hay null.
  chuPhong() {
    let cp = null;
    try {
      cp = JSON.parse(this.settings.get("chu_phong") || "null");
    } catch {}
    const id = chuanId(this.idKetNoi());
    if (!cp && !id) return null;
    return { id: id || cp?.id || "", ten: cp?.ten || "", avatar: cp && (!id || chuanId(cp.id) === id) ? cp.avatar : null };
  }
  datChuPhong(cp) {
    if (!cp?.avatar) return;
    try {
      this.settings.set("chu_phong", JSON.stringify({ id: cp.id, ten: cp.ten, avatar: cp.avatar, luc: this.bayGio() }));
    } catch {}
    this.emit("update", this.getState());
  }

  // Lượt diễn băng rôn cho luật bậc `q`. capCu < capMoi.
  taoLuotLenCap(q, nx, capCu, capMoi) {
    const tc = this.config.thangCap || thangCapMacDinh();
    let vd = q.hien === "ca-hai" && q.videoId ? this.layVideo(q.videoId) : null;
    if (this.videoBiKhoa(vd)) vd = null;
    return {
      id: taoMa(),
      loai: LOAI_LEN_CAP,
      uuTien: uuTienLenCap(capMoi, tc.uuTien),
      luat: q.ten || "",
      nguoi: String(nx.ten || "Ai đó").slice(0, 60),
      avatar: nx.avatar || null,
      capCu,
      capMoi,
      bac: bacTimDoi(capMoi),
      diemTimDoi: nx.timDoi?.diem || null,
      tenDoi: tc.tenDoi || nx.tenDoi || "Tim Đội",
      amThanh: tc.amThanh !== false,
      chuPhong: tc.hienChuPhong !== false ? this.chuPhong()?.avatar || null : null,
      // Thả tim đội đầu tiên (Lv.0 ➔ Lv.1, 24-10-2026): màn kết hợp 2 avatar luôn cần
      // ảnh + tên chủ phòng, không phụ thuộc công tắc "Ảnh chủ phòng dưới avatar".
      giaNhap: capCu <= 0 && capMoi === 1,
      avatarChuPhong: this.chuPhong()?.avatar || null,
      tenChuPhong: this.chuPhong()?.ten || this.chuPhong()?.id || "",
      video: vd ? { url: `/uploads/${vd.filename}`, tu: q.videoTu, dai: q.videoDai, y: q.videoY ?? 100, am: q.videoAmLuong ?? 50, luatId: q.id } : null,
    };
  }

  // TikTok báo một người lên cấp tim đội (browser-connection "len-cap-tim-doi").
  // capCu: cấp tim đội của chính người đó thấy trong buổi này nếu thấp hơn, còn
  // không thì capMoi - 1 (TikTok không gửi cấp cũ).
  nhanLenCap({ nx, capMoi, capCu } = {}) {
    if (!nx) return null;
    const moi = soNguyen(capMoi, 0, 100, 0);
    // Cấp 1 = vừa thả tim đội lần đầu (24-10-2026): màn Gia nhập (ô lc0).
    if (moi < 1) return null;
    const khoa = this.khoaNguoi(nx);
    const daThay = this.capDaThay.get(khoa);
    const cu = moi === 1 ? 0 : soNguyen(capCu, 1, moi - 1, 0) || (daThay > 0 && daThay < moi ? daThay : moi - 1);
    this.capDaThay.set(khoa, moi);
    const tc = this.config.thangCap || thangCapMacDinh();
    const q = this.config.quyTac.find((x) => x.id === maLuatLenCap(moi));
    // TikTok có thể gửi một tin hai lần (hai socket, tin lịch sử), và một lần
    // gia nhập tới bằng HAI đường (luật Heart Me + sổ cấp 0→1, browser-
    // connection): cùng người, cùng cấp chỉ tính một lần trong 6 giờ — kể cả
    // dòng ở "Người vừa vào phòng" (live 24-10 từng ghi hai dòng).
    const bayGio = this.bayGio();
    const khoaCap = `${khoa}|${moi}`;
    const lan = this.daLenCap.get(khoaCap);
    if (lan && bayGio - lan < NHO_LEN_CAP_MS) return null;
    this.ganDay.unshift({ luc: this.bayGio(), ten: String(nx.ten || "").slice(0, 60), id: nx.id || "", capTang: nx.capTang || 0, capTimDoi: moi, lenCap: moi === 1 ? "gia nhập" : `${cu} → ${moi}`, luat: tc.bat && q?.bat && this.nangCao() ? q.ten : null });
    if (this.ganDay.length > 30) this.ganDay.length = 30;
    this.emit("gan-day", this.ganDay);
    // Bán chung gói "Tính năng nâng cao" như Top 1–4 (24-10-2026): hết hạn thì im.
    if (!tc.bat || !q?.bat || !this.nangCao()) return null;
    this.daLenCap.set(khoaCap, bayGio);
    if (this.daLenCap.size > 3000) this.daLenCap.delete(this.daLenCap.keys().next().value);
    const luot = this.taoLuotLenCap(q, nx, cu, moi);
    this.emit("vao", luot);
    return luot;
  }

  // Thử một bậc / giả lập lên cấp từ trang cài: bỏ qua sổ chống lặp, nhưng vẫn
  // theo công tắc bật / tắt của bậc đó để chủ thấy đúng cái sẽ lên sóng.
  // Trả { luat, luot, loi }.
  giaLapLenCap(p = {}) {
    // capMoi = 1 (capCu = 0): thử màn "Gia nhập Tim Đội lần đầu" — dùng luật bậc 1.
    const moi = soNguyen(p.capMoi, 1, 100, 20);
    const cu = moi === 1 ? 0 : soNguyen(p.capCu, 1, moi - 1, moi - 1);
    const q = this.config.quyTac.find((x) => x.id === maLuatLenCap(moi));
    if (!q) return { luat: null, luot: null, loi: "Thiếu luật bậc này" };
    const nx = {
      ten: String(p.ten || "").trim().slice(0, 60) || "Ngọc Ánh",
      id: chuanId(p.id) || "khach.thu",
      avatar: p.avatar || "/vao-phong/avt-mau.png",
      timDoi: { diem: soNguyen(p.diem, 0, 1e9, 0) || null },
      tenDoi: String(p.tenDoi || "").trim().slice(0, 40),
    };
    const luot = this.taoLuotLenCap(q, nx, cu, moi);
    // Lượt THỬ (24-10-2026): trang OBS cho nó cắt ngang lượt thử đang diễn và
    // lên ngay, không xếp hàng chờ như lượt thật.
    luot.thu = true;
    if (typeof p.amThanh === "boolean") luot.amThanh = p.amThanh;
    // Ô "Tên Tim Đội" của bàn thử thắng tên đã lưu.
    if (nx.tenDoi) luot.tenDoi = nx.tenDoi;
    // Ô "Tên chủ phòng" của bàn thử (màn Gia nhập) thắng tên lấy từ trang Kết nối.
    const tenChu = String(p.tenChuPhong || "").trim().slice(0, 40);
    if (tenChu) luot.tenChuPhong = tenChu;
    this.emit("vao", luot);
    return { luat: q.ten, luot, tat: !q.bat || this.config.thangCap?.bat === false, khoa: !this.nangCao() };
  }

  // Người xem vào phòng (browser-connection "member").
  nhanVaoPhong(nx) {
    if (!nx) return null;
    // Sổ nhận vào phòng dự phòng (28-11-2026): ai đã thấy vào, lượt đoán nào vừa chào.
    if (nx.phong) this.doiPhong(nx.phong);
    const khoaVao = this.khoaNguoi(nx);
    const lucVao = this.bayGio();
    let trungDuPhong = false;
    if (khoaVao) {
      if (!nx.duPhong) {
        // Tin vào phòng THẬT tới ngay sau một lượt đoán của cùng người (TikTok gửi trễ): ghi lại, không chào lần hai.
        const dp = this.duPhongLuc.get(khoaVao);
        trungDuPhong = dp !== undefined && lucVao - dp < DU_PHONG_CHONG_TRUNG_MS;
        this.roiPhong.delete(khoaVao); // đã có tin vào thật: lần hiện lại trong danh sách online không phải lượt mới
      }
      this.ghiSo(this.daThayVao, khoaVao, lucVao);
    }
    if (nx.capTimDoi > 0) {
      this.capDaThay.set(this.khoaNguoi(nx), nx.capTimDoi);
      if (this.capDaThay.size > 5000) this.capDaThay.delete(this.capDaThay.keys().next().value);
    }
    this.ganXu(nx);
    const ds = this.config.bat ? this.timCacLuat(nx) : [];
    // Luật đầu tiên TẠO ĐƯỢC lượt thắng; không luật nào tạo được thì ghi lý do của luật đứng đầu.
    let q = null;
    let luot = null;
    for (const x of ds) {
      luot = this.taoLuot(x, nx);
      if (luot) {
        q = x;
        break;
      }
    }
    const khongHien = !luot && ds[0] ? this.lyDoKhongHien(ds[0]) : null;
    this.ganDay.unshift({ luc: this.bayGio(), ten: String(nx.ten || "").slice(0, 60), id: nx.id || "", capTang: nx.capTang || 0, capTimDoi: nx.capTimDoi || 0, diemTimDoi: nx.timDoi?.diem || null, hoVe: Boolean(nx.hoVe), superFan: Boolean(nx.superFan), anDanh: Boolean(nx.anDanh), xu: nx.xu || 0, hangTop: nx.hangTop || 0, luat: this.tenLuat(q || ds[0]), khongHien, nguon: nx.duPhong || null, daChaoDoan: Boolean(luot && trungDuPhong) });
    if (this.ganDay.length > 30) this.ganDay.length = 30;
    this.emit("gan-day", this.ganDay);
    if (!luot || trungDuPhong) return null;
    const khoa = chuanId(nx.id) || nx.userId || nx.ten;
    const bayGio = this.bayGio();
    const lan = this.daChao.get(khoa);
    if (lan && bayGio - lan < this.config.choLaiPhut * 60_000) return null;
    this.daChao.set(khoa, bayGio);
    if (this.daChao.size > 5000) this.daChao.delete(this.daChao.keys().next().value);
    if (nx.duPhong && khoaVao) this.ghiSo(this.duPhongLuc, khoaVao, bayGio); // chỉ ghi lượt đoán ĐÃ phát
    this.emit("vao", luot);
    return luot;
  }

  // ---------- Nhận vào phòng dự phòng (28-11-2026) — xem chú thích đầu tệp ----------

  // Ghi một mục vào sổ, đưa xuống cuối (mới nhất) để cắt sổ từ mục cũ nhất.
  ghiSo(so, khoa, giaTri) {
    const moi = !so.has(khoa);
    so.delete(khoa);
    so.set(khoa, giaTri);
    if (so.size > SO_NHO_TOI_DA) so.delete(so.keys().next().value);
    if (moi && (so === this.daThayVao || so === this.daXetDuPhong)) this.henGhiSo();
  }

  // Sổ là của MỘT buổi live: roomId đổi (buổi mới) thì làm mới hết.
  doiPhong(phong) {
    const p = String(phong || "");
    if (!p || p === this.phongHienTai) return;
    this.phongHienTai = p;
    this.daThayVao.clear();
    this.duPhongLuc.clear();
    this.daXetDuPhong.clear();
    this.roiPhong.clear();
    this.onlineTruoc = null;
    this.onlineToiDa = 0;
    this.dsCo.clear();
    this.dsTruocLuc = 0;
    this.dsTruocCo = 0;
    this.dsLuc = 0;
    this.khoiDongDen = this.bayGio() + KHOI_DONG_MS;
    this.daXetKhoiDong = false;
    // Đường "tương tác đầu": null = chưa biết (đợi bản online đầu), true = bật, false = tắt cả buổi (nối giữa buổi
    // mà không có sổ buổi — không phân biệt được người vừa vào với người ngồi im từ trước).
    this.tuongTacDau = null;
    this.coSoBuoi = false;
    // Mở lại app giữa CHÍNH buổi này: người đã thấy trước khi tắt không bị coi là "vừa vào" ở lần tương tác tới.
    if (this.soBuoiCu?.phong === p) {
      for (const k of this.soBuoiCu.nguoi) this.ghiSo(this.daXetDuPhong, k, 0);
      this.coSoBuoi = true;
    }
    this.soBuoiCu = null;
  }

  // Ghi sổ buổi (ai đã thấy trong buổi này) — giãn 30 giây, không bao giờ ném lỗi ra bộ xử lý tin.
  henGhiSo() {
    if (this.henGhiSoBuoi || !this.phongHienTai) return;
    this.henGhiSoBuoi = setTimeout(() => {
      this.henGhiSoBuoi = null;
      this.ghiSoBuoiNgay();
    }, SO_BUOI_GHI_SAU_MS);
    this.henGhiSoBuoi.unref?.();
  }

  ghiSoBuoiNgay() {
    if (!this.phongHienTai) return;
    try {
      const nguoi = [...new Set([...this.daThayVao.keys(), ...this.daXetDuPhong.keys()])].slice(-SO_BUOI_TOI_DA);
      this.settings.set(KHOA_SO_BUOI, JSON.stringify({ phong: this.phongHienTai, luc: this.bayGio(), nguoi }));
    } catch (err) {
      console.error("[vao-phong] ghi sổ buổi", err);
    }
  }

  laChuPhong(nx) {
    const id = chuanId(this.idKetNoi());
    return Boolean(id) && chuanId(nx?.id) === id;
  }

  // Người này có khớp một luật ĐÍCH DANH (không tính "Mọi người") đang bật không.
  coLuatDichDanh(nx) {
    const thu = this.ganXu({ ...nx, hangTop: undefined });
    return this.timCacLuat(thu).some((q) => q.loai !== "tat-ca");
  }

  duocChaoDuPhong(nx) {
    return Boolean(nx) && this.config.bat && this.config.chaoDuPhong !== false && !nx.anDanh && !this.laChuPhong(nx);
  }

  // Lần tương tác (bình luận / thả tim / quà / follow / share — browser-connection "hoat-dong") của một người.
  // Lần ĐẦU TIÊN của người app chưa thấy vào phòng trong buổi này = họ vào mà TikTok không báo → chào như vào phòng.
  // Trả lượt đã phát (hay null).
  nhanHoatDong(x) {
    const nx = x?.nx;
    if (!nx) return null;
    if (x.phong) this.doiPhong(x.phong);
    const khoa = this.khoaNguoi(nx);
    if (!khoa || this.daThayVao.has(khoa) || this.daXetDuPhong.has(khoa)) return null;
    const bayGio = this.bayGio();
    // Công tắc đang tắt: vẫn ghi là "đã thấy" — bật lại giữa buổi thì không chào dồn cả phòng.
    if (!this.config.bat || this.config.chaoDuPhong === false) {
      this.ghiSo(this.daXetDuPhong, khoa, bayGio);
      return null;
    }
    // Đang có danh sách người xem đầy đủ: ai vào đã hiện trong đó, khỏi đoán theo tương tác.
    if (this.dangCoDanhSach()) {
      this.ghiSo(this.daXetDuPhong, khoa, bayGio);
      return null;
    }
    // Chưa có bản online đầu của buổi: chưa biết buổi vừa mở hay app nối giữa buổi — đợi lần tương tác sau.
    if (this.tuongTacDau === null) return null;
    // Nối giữa buổi (không có sổ buổi) hoặc đang 60 giây khởi động: người này coi như đã ở sẵn trong phòng.
    if (this.tuongTacDau === false || bayGio < this.khoiDongDen || nx.anDanh || this.laChuPhong(nx)) {
      this.ghiSo(this.daXetDuPhong, khoa, bayGio);
      return null;
    }
    const dichDanh = this.coLuatDichDanh(nx);
    // Tin thả tim thường KHÔNG kèm huy hiệu: chưa biết cấp thì đợi tin sau (bình luận, quà) rồi mới xét.
    if (!dichDanh && !(nx.capTimDoi > 0 || nx.capTang > 0)) return null;
    this.ghiSo(this.daXetDuPhong, khoa, bayGio);
    if (!dichDanh) return null;
    return this.nhanVaoPhong({ ...nx, duPhong: "hoat-dong" });
  }

  // Danh sách người xem online (browser-connection "online": { ds: [{ nx, diem }], tong, phong }) — TikTok gửi vài
  // giây một lần, ~4–5 người nhiều xu nhất ĐANG ở trong phòng. Ai biến mất rồi hiện lại = ra vào thật, kể cả khi
  // TikTok không gửi tin vào phòng cho họ. Trả các lượt đã phát.
  nhanOnline(x) {
    if (x?.phong) this.doiPhong(x.phong);
    const bayGio = this.bayGio();
    const moi = new Map();
    for (const r of Array.isArray(x?.ds) ? x.ds : []) {
      const k = r?.nx ? this.khoaNguoi(r.nx) : "";
      if (k) moi.set(k, { nx: r.nx, diem: Number(r.diem) || 0 });
    }
    const truoc = this.onlineTruoc;
    this.onlineTruoc = { luc: bayGio, ds: moi };
    this.onlineToiDa = Math.max(this.onlineToiDa, moi.size);
    // Bản đầu tiên của buổi quyết đường "tương tác đầu": ít người xem từ đầu buổi = buổi vừa mở → bật ngay; nối giữa
    // buổi mà có sổ buổi (mở lại app) → bật sau 60 giây; nối giữa buổi không có sổ → TẮT cả buổi (chỉ còn đường này).
    if (!this.daXetKhoiDong) {
      this.daXetKhoiDong = true;
      const tong = Number(x?.tong) || 0;
      if (tong > 0 && tong < PHONG_MOI_TOI_DA) {
        this.tuongTacDau = true;
        this.khoiDongDen = 0;
      } else this.tuongTacDau = this.coSoBuoi;
    }
    // Người đang có mặt lúc đường "tương tác đầu" chưa tin được = người đã ở sẵn: đánh dấu đã xét.
    if (this.tuongTacDau !== true || bayGio < this.khoiDongDen) for (const k of moi.keys()) if (!this.daThayVao.has(k)) this.ghiSo(this.daXetDuPhong, k, bayGio);
    if (truoc) {
      const conLai = [...moi.values()];
      for (const [k, r] of truoc.ds) {
        if (moi.has(k)) continue;
        // Người 0 xu ở cuối danh sách bị TikTok thay qua thay lại dù vẫn ngồi trong phòng — không đoán theo họ.
        if (!(r.diem > 0)) continue;
        // Vừa có tin vào phòng thật (≤ 90 giây): bản danh sách thiếu tới sau tin đó, chưa chắc là rời phòng.
        const vaoGan = this.daThayVao.get(k);
        if (vaoGan !== undefined && bayGio - vaoGan < 90_000 && !this.duPhongLuc.has(k)) continue;
        // Rời thật khi danh sách chưa đầy, hay vẫn còn người ÍT xu hơn ở lại. Không thì có thể chỉ bị đẩy khỏi top.
        // KHÔNG dựa vào số đang xem / ẩn danh (soNguoi, anDanh): số đếm chạy trễ hơn danh sách (live thật 00:09:00).
        if (moi.size < this.onlineToiDa || conLai.some((m) => m.diem < r.diem)) this.ghiSo(this.roiPhong, k, bayGio);
      }
    }
    // Bản đầu, hay bản sau một quãng mất tin > 3 phút (rớt kết nối): chỉ ghi ai đã rời, không đoán ai vừa vào.
    // Đang có danh sách người xem đầy đủ (nhanDanhSach): nó lo hết, top online chỉ còn để làm mốc.
    if (!truoc || bayGio - truoc.luc > ONLINE_DUT_MS || this.dangCoDanhSach()) return [];
    const daPhat = [];
    for (const [k, r] of moi) {
      if (truoc.ds.has(k)) continue;
      const roi = this.roiPhong.get(k);
      // Lần đầu vào top (tặng quà / leo hạng) chứ không phải quay lại — đường "tương tác đầu" đã lo người mới.
      if (roi === undefined) continue;
      this.roiPhong.delete(k);
      if (bayGio - roi < ONLINE_VANG_TOI_THIEU_MS) continue;
      const doanTruoc = this.duPhongLuc.get(k);
      if (doanTruoc !== undefined && bayGio - doanTruoc < ONLINE_CHAO_LAI_MS) continue;
      const vao = this.daThayVao.get(k);
      if (vao !== undefined && vao >= roi) continue; // TikTok có báo vào lại (đã chào theo tin thật)
      // Chỉ luật đích danh (Dành riêng / Top / Tim đội / Cấp) — như đường "tương tác đầu", không chào bằng "Mọi người".
      if (!this.duocChaoDuPhong(r.nx) || !this.coLuatDichDanh(r.nx)) continue;
      const luot = this.nhanVaoPhong({ ...r.nx, duPhong: "online" });
      if (luot) daPhat.push(luot);
    }
    return daPhat;
  }

  // Dải "… joined" đọc được trên màn hình TikTok LIVE Studio (server/doc-studio.js) — tín hiệu THẬT TikTok chỉ gửi
  // cho Studio của chủ phòng (người tim đội cao như Enter @vayaha_04 ra vào mà trang web không nhận gì). Studio hiện cả
  // lượt vào thường (trang web cũng có) → tin thật ≤ 30 giây trước thì bỏ; tin thật tới SAU ≤ 3 phút thì nhanVaoPhong
  // tự không chào lần hai (daChaoDoan). Chào theo MỌI luật như tin thật.
  nhanTuStudio(nx) {
    if (!nx || this.config.docStudio === false || !this.duocChaoDuPhong(nx)) return null;
    const khoa = this.khoaNguoi(nx);
    if (!khoa) return null;
    const bayGio = this.bayGio();
    const vao = this.daThayVao.get(khoa);
    if (vao !== undefined && bayGio - vao < STUDIO_TRUNG_TIN_THAT_MS) return null;
    const doanTruoc = this.duPhongLuc.get(khoa);
    if (doanTruoc !== undefined && bayGio - doanTruoc < ONLINE_CHAO_LAI_MS) return null;
    this.ghiSo(this.daXetDuPhong, khoa, bayGio);
    return this.nhanVaoPhong({ ...nx, phong: undefined, duPhong: "studio" });
  }

  dangCoDanhSach() {
    return this.dsLuc > 0 && this.bayGio() - this.dsLuc < DS_HIEU_LUC_MS;
  }

  // Danh sách người xem ĐẦY ĐỦ (browser-connection "danh-sach": { ds: [{ nx, diem }], soNguoi, phong }) — xem DS_*.
  // Người MỚI có tên (chưa từng thấy trong danh sách buổi này, hay đã vắng ≥ 2 bản liền) mà TikTok không gửi tin vào
  // phòng = vào phòng → chào như tin thật, chỉ theo luật đích danh (không "Mọi người").
  // Tin thật tới trước → không chào lần hai (daThayVao); tới sau ≤ 3 phút → nhanVaoPhong tự bỏ (daChaoDoan).
  nhanDanhSach(x) {
    if (x?.phong) this.doiPhong(x.phong);
    const bayGio = this.bayGio();
    const moi = new Map();
    for (const r of Array.isArray(x?.ds) ? x.ds : []) {
      const k = r?.nx ? this.khoaNguoi(r.nx) : "";
      if (k) moi.set(k, r.nx);
    }
    // Phòng đông (TikTok cắt danh sách): không biết người ngoài danh sách đi hay ở — trả lại cho hai đường cũ.
    if (moi.size >= DS_DAY) {
      this.dsLuc = 0;
      this.dsTruocLuc = 0;
      return [];
    }
    // Bản hụt bất thường so với bản trước: TikTok trả thiếu, bỏ qua bản này (không ghi ai vắng).
    if (this.dsTruocLuc && this.dsTruocCo >= 6 && moi.size < this.dsTruocCo * DS_HUT_BAT_THUONG) return [];
    const coMoc = this.dsTruocLuc > 0 && bayGio - this.dsTruocLuc <= ONLINE_DUT_MS;
    this.dsTruocLuc = bayGio;
    this.dsTruocCo = moi.size;
    this.dsLuc = bayGio;
    const daPhat = [];
    for (const [k, nx] of moi) {
      const cu = this.dsCo.get(k);
      const quayLai = cu && cu.vang >= DS_VANG_TOI_THIEU ? cu.vangTu : undefined;
      const laMoi = !cu;
      this.dsCo.delete(k);
      this.dsCo.set(k, { vang: 0, vangTu: 0 });
      // Bản đầu (hay sau quãng mất tin): chỉ làm mốc — ai đang có mặt coi như đã ở sẵn.
      if (!coMoc) {
        if (!this.daThayVao.has(k)) this.ghiSo(this.daXetDuPhong, k, bayGio);
        continue;
      }
      if (!laMoi && quayLai === undefined) continue; // vẫn ở trong phòng (hay chỉ vắng một bản lẻ)
      const vao = this.daThayVao.get(k);
      // Tin thật đã báo: mới thấy lần đầu mà đã có tin vào (trong buổi) / quay lại mà tin vào tới sau lúc vắng.
      if (vao !== undefined && (laMoi || vao >= quayLai)) continue;
      const doanTruoc = this.duPhongLuc.get(k);
      if (doanTruoc !== undefined && bayGio - doanTruoc < ONLINE_CHAO_LAI_MS) continue;
      this.ghiSo(this.daXetDuPhong, k, bayGio);
      // Chỉ luật ĐÍCH DANH: danh sách không có đủ mọi người (đo 30-11: 34/58 người có tên, Enter tim đội 34 không bao giờ
      // có) và chưa rõ TikTok cho ai vào danh sách lúc nào — không chào "Mọi người" kẻo chào nhầm người ngồi sẵn.
      if (!this.duocChaoDuPhong(nx) || !this.coLuatDichDanh(nx)) continue;
      const luot = this.nhanVaoPhong({ ...nx, duPhong: "danh-sach" });
      if (luot) daPhat.push(luot);
    }
    for (const [k, v] of this.dsCo) {
      if (moi.has(k)) continue;
      if (v.vang === 0) v.vangTu = bayGio;
      v.vang++;
    }
    if (this.dsCo.size > SO_NHO_TOI_DA) this.dsCo.delete(this.dsCo.keys().next().value);
    return daPhat;
  }

  // Nút "Thử" của một luật trong app: bỏ qua bộ lọc và giới hạn lặp lại.
  thu(id, nx) {
    const q = this.config.quyTac.find((x) => x.id === id);
    if (!q) return null;
    // Bậc lên cấp: diễn bước đột phá vào đúng bậc đó (9 → 10, 19 → 20 …; bậc 1: 4 → 5).
    if (q.loai === LOAI_LEN_CAP) {
      const [cu, moi] = q.tu === 0 ? [0, 1] : q.tu === 1 ? [4, 5] : [(q.tu - 1) * 10 - 1, (q.tu - 1) * 10];
      return this.giaLapLenCap({ capCu: cu, capMoi: moi, ten: q.tu === 0 ? "Ngọc Ánh" : "GumballZ", diem: 12450 }).luot;
    }
    const luot = this.taoLuot(q, nx || { ten: "GumballZ", id: "gumballz", avatar: "/vao-phong/avt-mau.png", capTang: q.tu || 25, capTimDoi: q.tu || 10, hoVe: { anh: null }, superFan: { anh: null }, xu: 12450, hangTop: LOAI_TOP.includes(q.loai) ? Number(q.loai.slice(4)) : 0 });
    if (luot) {
      luot.thu = true;
      this.emit("vao", luot);
    }
    return luot;
  }

  // Ô "Chạy thử" dưới khung xem trước: giả lập một người vào phòng với cấp tự
  // nhập, chạy qua ĐÚNG bộ lọc (để biết luật nào sẽ khớp) nhưng bỏ qua giới hạn
  // chào lại. Trả { luat, luot } — luat null là không luật nào khớp.
  giaLap(nx) {
    const ten = String(nx?.ten || "").trim() || "Khách thử";
    const nguoi = {
      ten,
      id: chuanId(nx?.id) || "khach.thu",
      avatar: nx?.avatar || "/vao-phong/avt-mau.png",
      capTang: soNguyen(nx?.capTang, 0, 100, 0),
      capTimDoi: soNguyen(nx?.capTimDoi, 0, 100, 0),
      hoVe: nx?.hoVe ? { anh: null } : null,
      superFan: nx?.superFan ? { anh: null } : null,
      // Chạy thử Top: nhập hạng (0 = không Top) và số xu, không đụng sổ thật.
      hangTop: soNguyen(nx?.hangTop, 0, 4, 0),
      xu: soNguyen(nx?.xu, 0, 1e9, 0),
    };
    const ds = this.timCacLuat(nguoi);
    let q = null;
    let luot = null;
    for (const x of ds) {
      luot = this.taoLuot(x, nguoi);
      if (luot) {
        q = x;
        break;
      }
    }
    if (luot) {
      luot.thu = true;
      this.emit("vao", luot);
    }
    return { luat: this.tenLuat(q || ds[0]), luot, khongHien: !luot && ds[0] ? this.lyDoKhongHien(ds[0]) : null };
  }

  // Buổi live mới: ai cũng được chào lại.
  datLaiPhien() {
    this.daChao.clear();
  }
}

VaoPhong.KHOA = KHOA;
VaoPhong.chuanId = chuanId;
VaoPhong.LOAI_DAC_BIET = LOAI_DAC_BIET;
VaoPhong.GOI_NANG_CAO = GOI_NANG_CAO;

// Đọc dải "… joined" trên màn hình TikTok LIVE Studio (30-11-2026) — CHỈ Windows.
//
// Vì sao: người tim đội cao (đo live thật của chủ 29/30-11: Enter @vayaha_04 tim đội 34, Yến Nhi tim đội 21) ra vào
// phòng mà TikTok KHÔNG gửi tin vào phòng nào cho trang web — đã nghe lén mọi kênh của Chrome đọc tin (mọi tab /
// worker / service worker / websocket / HTTP, dò cả byte thô theo ID số). Chỉ LIVE Studio của chủ phòng nhận (nhật ký
// Studio dư đúng các BarrageMessage đó) và Studio HIỆN chúng lên ô LIVE chat: "Tikk Enter joined" lúc 01:09:02 trong
// khi trang web không có gì. Studio thì KHÔNG được sửa / móc vào (điều khoản TikTok — chủ chốt 04-11), nên app chỉ
// CHỤP MÀN HÌNH cửa sổ Studio và đọc chữ bằng bộ OCR có sẵn của Windows (Windows.Media.Ocr), như người ngồi nhìn.
//
// Một tiến trình powershell.exe (5.1, có WinRT) chạy nền: ~0,8 giây một lần tìm mọi cửa sổ hiện của "TikTok LIVE
// Studio", chụp, OCR, in một dòng JSON gồm các dòng chữ có "joined" / "tham gia". Ở đây đếm số dòng "joined" của từng
// NGƯỜI (sau khi dò tên ra người xem) trong mỗi khung: số tăng so với ~3 khung trước = có lượt vào mới. Đếm theo người
// chứ không theo chữ vì OCR đọc cùng một dải lúc "Enter joined" lúc "GTikkénter joined".
//
// Giới hạn: cửa sổ Studio phải hiện trên màn hình (không thu nhỏ, ô LIVE chat không bị che) — chụp màn hình thường.
// Nằm TRONG vao-phong.js (không tách tệp riêng) vì kênh vá ngầm của bản đã cài chỉ THAY tệp có sẵn — tệp mới không
// require được (gói 1.9.31 số 8 bị app chặn vì server/doc-studio.js "không tìm thấy", 30-11). Không thụt lề khối dưới:
// script PowerShell bên trong có here-string @" … "@ phải sát lề.
VaoPhong.docStudio = (() => {
const { spawn } = require("node:child_process");

const CHU_KY_MS = 800;
const SO_KHUNG_NEN = 3; // số lượt "joined" của một người phải VƯỢT mức cao nhất của 3 khung trước mới là lượt mới
const NGHI_MOI_NGUOI_MS = 15_000; // một người tối đa một lượt mỗi 15 giây (dải + dòng chat của cùng một lần vào)

// Dòng có chữ báo vào phòng (Studio tiếng Anh: "joined" / "joined from posts"; tiếng Việt: "đã tham gia").
const LA_DONG_VAO = /\bjoin(ed)?\b|tham\s*gia/i;
// Phần tên: bỏ đuôi "joined …" / "đã tham gia".
const catTen = (s) => String(s || "").replace(/\s*(joined\b.*|(đ|d)(ã|a|ä|å)?\s*tham\s*gia.*)$/i, "").trim();

const PS = String.raw`
param([int]$Cha=0,[int]$Ky=800,[string]$ThuMuc='')
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.Encoding]::UTF8
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.BitmapDecoder,Windows.Foundation,ContentType=WindowsRuntime]
$null=[Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null=[Windows.Globalization.Language,Windows.Foundation,ContentType=WindowsRuntime]
Add-Type @"
using System;using System.Collections.Generic;using System.Runtime.InteropServices;
public class GumballZCs{
 public delegate bool EnumProc(IntPtr h,IntPtr l);
 [DllImport("user32.dll")]static extern bool EnumWindows(EnumProc f,IntPtr l);
 [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
 [DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")]static extern bool IsIconic(IntPtr h);
 [DllImport("user32.dll")]static extern bool GetWindowRect(IntPtr h,out RECT r);
 [DllImport("user32.dll")]public static extern bool SetProcessDPIAware();
 public struct RECT{public int L,T,R,B;}
 public static List<int[]> Ds(int[] pids){
  var ra=new List<int[]>();var tap=new HashSet<uint>();foreach(var p in pids)tap.Add((uint)p);
  EnumWindows((h,l)=>{uint pid;GetWindowThreadProcessId(h,out pid);
   if(tap.Contains(pid)&&IsWindowVisible(h)&&!IsIconic(h)){RECT r;GetWindowRect(h,out r);int w=r.R-r.L,ht=r.B-r.T;if(w>=280&&ht>=280)ra.Add(new int[]{r.L,r.T,w,ht});}
   return true;},IntPtr.Zero);
  return ra;}
}
"@
[GumballZCs]::SetProcessDPIAware()|Out-Null
$asTask=([System.WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation` + "`" + String.raw`1'})[0]
function Cho($op,[Type]$t){$tk=$asTask.MakeGenericMethod($t).Invoke($null,@($op));$tk.Wait()|Out-Null;$tk.Result}
$eng=$null
try{$eng=[Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('vi'))}catch{}
if(-not $eng){$eng=[Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()}
if(-not $eng){'{"loi":"khong-co-ocr"}';exit}
'{"san":"' + $eng.RecognizerLanguage.LanguageTag + '"}'
$tam=Join-Path $env:TEMP ('gumballz-studio-' + $PID + '.bmp')
function Doc([string]$duong){
 $f=Cho ([Windows.Storage.StorageFile]::GetFileFromPathAsync($duong)) ([Windows.Storage.StorageFile])
 $st=Cho ($f.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
 try{
  $dec=Cho ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($st)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bmp=Cho ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $r=Cho ($eng.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
  $ds=@();foreach($l in $r.Lines){ if($l.Text -match 'join|tham'){ $o=@($l.Words)[0].BoundingRect; $ds+=,@([int]$o.Y,[int]$o.X,$l.Text) } }
  return ,$ds
 } finally { $st.Dispose() }
}
if($ThuMuc){
 foreach($tep in Get-ChildItem $ThuMuc -Filter *.png | Sort-Object Name){ $ds=Doc $tep.FullName; (@{t=$tep.BaseName;c=@(@{w=0;d=$ds})}|ConvertTo-Json -Compress -Depth 6) }
 exit
}
while($true){
 if($Cha -and -not (Get-Process -Id $Cha -ErrorAction SilentlyContinue)){exit}
 $pids=@((Get-Process -Name 'TikTok LIVE Studio' -ErrorAction SilentlyContinue).Id)
 if(-not $pids.Count){'{"c":null}';Start-Sleep -Seconds 3;continue}
 $cs=@()
 foreach($w in [GumballZCs]::Ds([int[]]$pids)){
  try{
   $bmp=New-Object System.Drawing.Bitmap $w[2],$w[3]
   $g=[System.Drawing.Graphics]::FromImage($bmp);$g.CopyFromScreen($w[0],$w[1],0,0,$bmp.Size);$g.Dispose()
   $bmp.Save($tam,[System.Drawing.Imaging.ImageFormat]::Bmp);$bmp.Dispose()
   $cs+=@{w=$w[2];h=$w[3];d=(Doc $tam)}
  }catch{}
 }
 (@{c=$cs}|ConvertTo-Json -Compress -Depth 6)
 Start-Sleep -Milliseconds $Ky
}
`;

// Bộ đếm (tách riêng để thử bằng dữ liệu thật): nhận từng khung { c: [{ w, h, d: [[y, x, chữ]] }] }, trả các người
// vừa vào. timNguoi(tên OCR) → nx (người xem đã biết) hay null.
class DemVaoStudio {
  constructor({ timNguoi, bayGio = () => Date.now() }) {
    this.timNguoi = timNguoi;
    this.bayGio = bayGio;
    this.lichSu = []; // mỗi khung: Map khoá người -> số dòng "joined"
    this.dangCua = ""; // dấu cửa sổ (số cửa sổ + cỡ) — đổi cửa sổ (mở ô chat nổi…) thì khung đó chỉ làm mốc
    this.lanCuoi = new Map(); // khoá người -> lúc báo gần nhất
    this.khongRo = new Map(); // tên OCR không dò ra ai -> số lần (để chẩn đoán)
  }

  nhanKhung(k) {
    if (!Array.isArray(k?.c)) {
      this.lichSu = [];
      this.dangCua = "";
      return [];
    }
    const dau = k.c.map((c) => `${c.w}x${c.h}`).sort().join(",");
    const dem = new Map();
    const nguoiCua = new Map();
    for (const c of k.c)
      for (const dong of Array.isArray(c.d) ? c.d : []) {
        const chu = String(dong?.[2] || "");
        if (!LA_DONG_VAO.test(chu)) continue;
        const ten = catTen(chu);
        if (!ten) continue;
        const nx = this.timNguoi(ten);
        if (!nx) {
          this.khongRo.set(ten, (this.khongRo.get(ten) || 0) + 1);
          if (this.khongRo.size > 200) this.khongRo.delete(this.khongRo.keys().next().value);
          continue;
        }
        const khoa = String(nx.userId || nx.id || nx.ten);
        dem.set(khoa, (dem.get(khoa) || 0) + 1);
        nguoiCua.set(khoa, nx);
      }
    const doiCua = dau !== this.dangCua;
    this.dangCua = dau;
    const truoc = this.lichSu;
    this.lichSu = [...truoc, dem].slice(-SO_KHUNG_NEN - 1);
    if (doiCua || !truoc.length) return [];
    const bayGio = this.bayGio();
    const ra = [];
    for (const [khoa, so] of dem) {
      const nen = Math.max(0, ...truoc.slice(-SO_KHUNG_NEN).map((m) => m.get(khoa) || 0));
      if (so <= nen) continue;
      const cu = this.lanCuoi.get(khoa);
      if (cu !== undefined && bayGio - cu < NGHI_MOI_NGUOI_MS) continue;
      this.lanCuoi.set(khoa, bayGio);
      if (this.lanCuoi.size > 2000) this.lanCuoi.delete(this.lanCuoi.keys().next().value);
      ra.push(nguoiCua.get(khoa));
    }
    return ra;
  }
}

// Dò tên OCR ra người xem đã biết (sổ người xem của browser-connection: chat / quà / vào phòng / danh sách).
// OCR không có gói tiếng Việt thì mất dấu ("Văn Tài" → "Vän Tåi"), dính huy hiệu phía trước ("GTikkénter", "26 Tikk
// Enter") → so theo chữ đã CHUẨN HOÁ (bỏ dấu, NFKD cho chữ kiểu 𝐭𝐮𝐚𝐧, chỉ giữ a-z0-9), tên người xem phải khớp ĐUÔI
// chuỗi OCR (gần đúng, ≥ 80%). Nhiều người khớp: lấy tên dài nhất rồi người thấy gần nhất.
const chuan = (s) =>
  String(s || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
function giongNhau(a, b) {
  // 1 − khoảng cách Levenshtein / độ dài dài hơn.
  if (a === b) return 1;
  const m = a.length, n = b.length;
  if (!m || !n) return 0;
  let truoc = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const nay = [i];
    for (let j = 1; j <= n; j++) nay[j] = Math.min(truoc[j] + 1, nay[j - 1] + 1, truoc[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    truoc = nay;
  }
  return 1 - truoc[n] / Math.max(m, n);
}
const NGUONG_GIONG = 0.8;
function taoBoDoTen(layDs) {
  // Huy hiệu có khi đứng SAU tên ("Anh em bốn bể tìm bồ 😀 [Tikk] joined" → OCR "… tim b6 •TiV"): thử cả chuỗi đã bỏ
  // 1–2 từ cuối. Chuỗi gốc thử trước (tên dài khớp trước).
  return (tenOcr) => {
    const tu = String(tenOcr || "").trim().split(/\s+/);
    for (let bo = 0; bo <= 2 && bo < tu.length; bo++) {
      const r = doMot(tu.slice(0, tu.length - bo).join(" "));
      if (r) return r;
    }
    return null;
  };
  function doMot(tenOcr) {
    const t = chuan(tenOcr);
    if (t.length < 2) return null;
    let tot = null;
    for (const nx of layDs()) {
      const n = chuan(nx?.ten);
      if (n.length < 2 || n.length > t.length + 2) continue;
      // Tên ngắn (≤ 3 ký tự) phải khớp đúng đuôi; dài hơn cho sai lệch OCR.
      const duoi = t.slice(-n.length);
      const diem = n.length <= 3 ? (duoi === n ? 1 : 0) : Math.max(giongNhau(duoi, n), giongNhau(t.slice(-(n.length + 1)), n), giongNhau(t.slice(-Math.max(1, n.length - 1)), n));
      if (diem < NGUONG_GIONG) continue;
      if (!tot || n.length > tot.dai || (n.length === tot.dai && diem > tot.diem)) tot = { nx, dai: n.length, diem };
    }
    return tot?.nx || null;
  }
}

// Tiến trình nền. Sự kiện: "vao" (nx), "trang-thai" ("dang-doc" | "khong-thay-studio" | "khong-co-ocr" | "tat").
class DocStudio extends EventEmitter {
  constructor({ timNguoi }) {
    super();
    this.dem = new DemVaoStudio({ timNguoi });
    this.ps = null;
    this.trangThai = "tat";
  }

  datTrangThai(tt) {
    if (tt === this.trangThai) return;
    this.trangThai = tt;
    this.emit("trang-thai", tt);
  }

  batDau() {
    if (process.platform !== "win32" || this.ps) return;
    const maHoa = Buffer.from(PS.replace(/^\s*param\(.*\)$/m, `param([int]$Cha=${process.pid},[int]$Ky=${CHU_KY_MS},[string]$ThuMuc='')`), "utf16le").toString("base64");
    let ps;
    try {
      ps = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", maHoa], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    } catch (err) {
      console.error("[doc-studio]", err?.message || err);
      return;
    }
    this.ps = ps;
    let bo = "";
    ps.stdout.on("data", (c) => {
      bo += c.toString("utf8");
      let i;
      while ((i = bo.indexOf("\n")) >= 0) {
        const dong = bo.slice(0, i).trim();
        bo = bo.slice(i + 1);
        if (dong) this.nhanDong(dong);
      }
    });
    ps.stderr.on("data", () => {});
    ps.on("exit", () => {
      if (this.ps === ps) this.ps = null;
      this.datTrangThai("tat");
    });
  }

  nhanDong(dong) {
    let k;
    try {
      k = JSON.parse(dong.replace(/^﻿/, ""));
    } catch {
      return;
    }
    if (k.loi) return this.datTrangThai("khong-co-ocr");
    if (k.san) return;
    // PowerShell 5.1 đổi mảng một phần tử thành phần tử đơn — gói lại.
    if (k.c && !Array.isArray(k.c)) k.c = [k.c];
    for (const c of k.c || []) if (c && Array.isArray(c.d) && c.d.length && !Array.isArray(c.d[0])) c.d = [c.d];
    this.datTrangThai(k.c ? (k.c.length ? "dang-doc" : "khong-thay-studio") : "khong-thay-studio");
    try {
      for (const nx of this.dem.nhanKhung(k)) this.emit("vao", nx);
    } catch (err) {
      console.error("[doc-studio]", err);
    }
  }

  dung() {
    const ps = this.ps;
    this.ps = null;
    if (ps) {
      try {
        ps.kill();
      } catch {}
    }
    this.dem.lichSu = [];
    this.datTrangThai("tat");
  }
}


return { DocStudio, DemVaoStudio, taoBoDoTen, chuan, giongNhau, catTen, LA_DONG_VAO, PS };
})();

// Đọc GÓI MẠNG của TikTok LIVE Studio (01-12-2026) — thay cho chụp màn hình + OCR ở trên.
//
// Đo 01-12 (E:\Claude\tiktok-thu-nghiem, buổi studio-1, phòng chủ): dải vào phòng theo tim đội (BarrageMessage
// msgType 11) TikTok CHỈ gửi cho Studio của chủ phòng — đường web nhận 0. Studio nhận tin IM bằng WebSocket thường
// trong cửa sổ ẩn serviceWindow (dự phòng: polling /webcast/im/fetch/), cùng định dạng khung với trang web.
//
// Studio có sẵn công tắc gỡ lỗi của chính TikTok: biến môi trường DEVTOOLS_MCP=1 → Studio tự mở cổng CDP (cổng =
// PLAYWRIGHT_CDP_PORT). Studio tự nâng quyền Administrator nên biến phải đặt ở cấp TÀI KHOẢN (đặt cho tiến trình thì
// mất). Không sửa tệp nào của Studio. Ở đây CHỈ NGHE: Network.enable + đọc thân phản hồi — không tạm dừng cửa sổ nào
// (waitForDebuggerOnStart luôn false), không gửi lệnh nào khác. Studio đang phát trực tiếp, đừng thêm lệnh chủ động.
//
// Cảnh báo: khi cổng mở, chương trình nào trên máy cũng điều khiển được Studio (đã đăng nhập tài khoản live).
VaoPhong.docGoiStudio = (() => {
const { EventEmitter: Ev } = require("node:events");
const { execFile } = require("node:child_process");

const CONG = 9333;
const BIEN = { DEVTOOLS_MCP: "1", PLAYWRIGHT_CDP_PORT: String(CONG), LIVE_E2E_MAIN_PORT: "9334", LIVE_E2E_SDK_PORT: "9335", LIVE_E2E_SERVICE_PORT: "9336" };
const LA_KENH_TIN = (u) => /webcast/i.test(String(u || "")) && !/socket\.io/i.test(String(u || ""));

// Đặt (bat=true) hoặc xoá biến môi trường cấp tài khoản cho Studio. Có hiệu lực ở lần mở Studio SAU.
function datBienStudio(bat) {
  if (process.platform !== "win32") return Promise.resolve(false);
  const lenh = Object.entries(BIEN).map(([k, v]) => `[Environment]::SetEnvironmentVariable('${k}',${bat ? `'${v}'` : "$null"},'User')`).join(";");
  return new Promise((ok) => execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", lenh], { windowsHide: true, timeout: 20000 }, (e) => ok(!e)));
}

// CDP tối giản bằng WebSocket có sẵn của Node (bản cài KHÔNG có thư viện ws).
class Cdp {
  constructor(url) {
    this.url = url;
    this.so = 1;
    this.cho = new Map();
    this.nghe = new Map();
  }
  mo() {
    return new Promise((ok, loi) => {
      const ws = new globalThis.WebSocket(this.url);
      this.ws = ws;
      const hen = setTimeout(() => loi(new Error("CDP quá hạn mở")), 5000);
      ws.onopen = () => (clearTimeout(hen), ok());
      ws.onerror = () => (clearTimeout(hen), loi(new Error("CDP lỗi")));
      ws.onclose = () => {
        for (const [, c] of this.cho) c.loi(new Error("CDP đóng"));
        this.cho.clear();
        (this.nghe.get("__dong") || []).forEach((f) => f());
      };
      ws.onmessage = (ev) => {
        let m;
        try {
          m = JSON.parse(typeof ev.data === "string" ? ev.data : Buffer.from(ev.data).toString("utf8"));
        } catch {
          return;
        }
        if (m.id && this.cho.has(m.id)) {
          const c = this.cho.get(m.id);
          this.cho.delete(m.id);
          return m.error ? c.loi(new Error(m.error.message)) : c.ok(m.result);
        }
        if (m.method) (this.nghe.get(m.method) || []).forEach((f) => f(m.params || {}, m.sessionId));
      };
    });
  }
  gui(method, params = {}, sessionId) {
    if (!this.ws || this.ws.readyState !== 1) return Promise.reject(new Error("CDP chưa mở"));
    const id = this.so++;
    return new Promise((ok, loi) => {
      const hen = setTimeout(() => this.cho.delete(id) && loi(new Error("CDP quá hạn: " + method)), 15000);
      this.cho.set(id, { ok: (v) => (clearTimeout(hen), ok(v)), loi: (e) => (clearTimeout(hen), loi(e)) });
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }
  on(m, f) {
    if (!this.nghe.has(m)) this.nghe.set(m, []);
    this.nghe.get(m).push(f);
  }
  dong() {
    try {
      this.ws?.close();
    } catch {}
  }
}

// Sự kiện: "khung" (b64, kieu "ws" | "http"), "trang-thai" ("tat" | "cho-studio" | "da-noi").
//
// Chạy SUỐT khi chọn "goi" (không theo trạng thái nối TikTok của app): kênh tin của Studio mở lúc bấm Phát, và CDP
// KHÔNG báo webSocketCreated cho socket đã mở trước lúc gắn vào — nên (1) nối CDP sớm, giữ mãi; (2) khung của socket
// chưa biết vẫn được thử: socket nào ra khung giải được (có "webcast" trong URL nếu biết URL) thì nhận, socket nào
// khung đầu không giải được thì bỏ qua từ đó. Việc lọc phòng / trạng thái nối nằm ở browser-connection.nhanKhungStudio.
class DocGoiStudio extends Ev {
  constructor({ cong = CONG, thuGiai = null } = {}) {
    super();
    this.cong = cong;
    this.thuGiai = thuGiai; // async (b64) => true nếu là khung tin IM (cho socket không rõ URL)
    this.trangThai = "tat";
    this.chay = false;
    this.the = 0; // thế hệ: batDau/dung nhanh liên tiếp không để hai vòng cũ - mới chạy song song
    this.cdp = null;
  }
  datTrangThai(tt) {
    if (tt === this.trangThai) return;
    this.trangThai = tt;
    this.emit("trang-thai", tt);
  }
  batDau() {
    if (this.chay || process.platform !== "win32" || typeof globalThis.WebSocket !== "function") return;
    this.chay = true;
    const the = ++this.the;
    this.vong(the);
  }
  conSong(the) {
    return this.chay && this.the === the;
  }
  async vong(the) {
    while (this.conSong(the)) {
      try {
        await this.noiMotLan(the);
      } catch {}
      if (!this.conSong(the)) break;
      this.datTrangThai("cho-studio");
      await new Promise((r) => {
        this.thucDay = r;
        this.henLai = setTimeout(r, 5000);
        this.henLai.unref?.();
      });
    }
  }
  // Một phiên nối: chờ tới khi CDP đóng (Studio tắt) rồi trả về.
  async noiMotLan(the) {
    const r = await fetch(`http://127.0.0.1:${this.cong}/json/version`, { signal: AbortSignal.timeout(2000) });
    const v = await r.json();
    if (!/TikTokLIVEStudio/i.test(String(v["User-Agent"] || ""))) throw new Error("cổng không phải TikTok LIVE Studio");
    const cdp = new Cdp(v.webSocketDebuggerUrl);
    await cdp.mo();
    if (!this.conSong(the)) return cdp.dong();
    this.cdp = cdp;
    // Một hàm nghe cho mỗi loại sự kiện; trạng thái từng phiên (target) trong Map, gỡ khi target bị tháo.
    const phien = new Map(); // sessionId → { nhan: Set requestId, bo: Set requestId, url: Map requestId→url, http: Set }
    const daGan = new Map(); // targetId → sessionId
    const gan = async (t) => {
      if (daGan.has(t.targetId) || !["page", "iframe", "webview"].includes(t.type)) return;
      daGan.set(t.targetId, null);
      try {
        const { sessionId } = await cdp.gui("Target.attachToTarget", { targetId: t.targetId, flatten: true });
        daGan.set(t.targetId, sessionId);
        phien.set(sessionId, { nhan: new Set(), bo: new Set(), url: new Map(), http: new Set() });
        // Bộ đệm DevTools nhỏ: Studio không phải giữ thân mọi phản hồi (thân im/fetch chỉ vài KB).
        await cdp.gui("Network.enable", { maxTotalBufferSize: 2 * 1024 * 1024, maxResourceBufferSize: 512 * 1024 }, sessionId);
      } catch {
        daGan.delete(t.targetId);
      }
    };
    cdp.on("Target.detachedFromTarget", (p) => {
      phien.delete(p.sessionId);
      for (const [tid, sid] of daGan) if (sid === p.sessionId) daGan.delete(tid);
    });
    cdp.on("Target.targetDestroyed", (p) => {
      const sid = daGan.get(p.targetId);
      daGan.delete(p.targetId);
      if (sid) phien.delete(sid);
    });
    cdp.on("Network.webSocketCreated", (p, s) => {
      const ph = phien.get(s);
      if (!ph) return;
      ph.url.set(p.requestId, p.url);
      (LA_KENH_TIN(p.url) ? ph.nhan : ph.bo).add(p.requestId);
    });
    cdp.on("Network.webSocketClosed", (p, s) => {
      const ph = phien.get(s);
      if (ph) ph.nhan.delete(p.requestId), ph.bo.delete(p.requestId), ph.url.delete(p.requestId);
    });
    cdp.on("Network.webSocketFrameReceived", async (p, s) => {
      const ph = phien.get(s);
      if (!ph || p.response?.opcode !== 2 || ph.bo.has(p.requestId)) return;
      const b64 = p.response.payloadData;
      if (!ph.nhan.has(p.requestId)) {
        // Socket mở trước lúc gắn vào: không biết URL — thử giải khung đầu (một lần cho mỗi socket).
        let la = false;
        try {
          la = this.thuGiai ? await this.thuGiai(b64) : false;
        } catch {}
        if (!la) return void ph.bo.add(p.requestId);
        ph.nhan.add(p.requestId);
      }
      this.emit("khung", b64, "ws");
    });
    cdp.on("Network.responseReceived", (p, s) => {
      const ph = phien.get(s);
      if (ph && /\/webcast\/im\/fetch\/(\?|$)/.test(p.response?.url || "")) ph.http.add(p.requestId);
    });
    const xongHttp = async (p, s) => {
      const ph = phien.get(s);
      if (!ph || !ph.http.delete(p.requestId) || p.errorText) return;
      try {
        const b = await cdp.gui("Network.getResponseBody", { requestId: p.requestId }, s);
        if (b?.body) this.emit("khung", b.base64Encoded ? b.body : Buffer.from(b.body).toString("base64"), "http");
      } catch {}
    };
    cdp.on("Network.loadingFinished", xongHttp);
    cdp.on("Network.loadingFailed", (p, s) => phien.get(s)?.http.delete(p.requestId));
    const dong = new Promise((r) => cdp.on("__dong", r));
    cdp.on("Target.targetCreated", (p) => this.conSong(the) && gan(p.targetInfo));
    await cdp.gui("Target.setDiscoverTargets", { discover: true });
    const { targetInfos } = await cdp.gui("Target.getTargets");
    for (const t of targetInfos) await gan(t);
    if (!this.conSong(the)) return cdp.dong();
    this.datTrangThai("da-noi");
    await dong;
    if (this.cdp === cdp) this.cdp = null;
  }
  dung() {
    this.chay = false;
    this.the++;
    clearTimeout(this.henLai);
    this.thucDay?.();
    const cdp = this.cdp;
    this.cdp = null;
    cdp?.dong();
    this.datTrangThai("tat");
  }
}

return { DocGoiStudio, datBienStudio, CONG, LA_KENH_TIN };
})();

module.exports = VaoPhong;
