// Chùa Công Đức (04-11-2026, lần 3 — chủ): trò riêng, tách khỏi Donate, có URL OBS riêng /gumballz/chua.live.
//
//  1. Quà TikTok THẬT (không phải bắn thử) → điểm KC của chùa: 1 xu = 1 KC. Chỉ nghe kênh "event" — quà combo tới
//     đây MỘT lần ở tin chót (hoặc lưới đỡ choTinChot) với repeatCount đủ, nên xu = diamonds × repeatCount, đúng như
//     sổ xu Top 1–4 / hủ quà đang đếm. Tin giữa chuỗi ("combo-buoc") không bao giờ vào đây.
//     Mỗi món một dòng có `key` ngẫu nhiên tạo MỘT lần lúc nhận và lưu cùng hàng đợi (SQLite settings) → gửi lại bao
//     nhiêu lần web cũng chỉ ghi một (quaKey unique). Gom gửi POST /api/app/chua/qua mỗi ~5 giây, tối đa 200 dòng/lần.
//     Mạng hỏng: giữ hàng đợi, chờ lùi dần (tối đa 2 phút) — nhận quà chỉ là push vào mảng, không bao giờ chờ mạng, nên
//     luồng hiệu ứng livestream không chậm đi chút nào.
//  2. Có lớp phủ chùa (hoặc lớp phủ Donate bộ Chùa) đang mở: hỏi GET /api/app/chua/trang-thai mỗi ~10 giây, so với lần
//     trước → sự kiện "danh-hieu" (ai đó vào Top 7 / lên hạng tốt hơn trong Top 7) và "nang-cap" (cấp dự án tăng).
//     Lần hỏi ĐẦU sau khi mở app (hoặc đổi tài khoản, hoặc lâu không hỏi) chỉ ghi nhớ, không phát.
//  3. Phát trạng thái + sự kiện cho lớp phủ qua socket ("chua-trang-thai", "chua-hieu-ung").
//  4. Xác minh ID TikTok (04-11, sau rà soát): bình luận live có mã /\bGBZ\d{4}\b/ → hàng đợi riêng (bền như hàng quà),
//     gửi POST /api/app/chua/xac-minh {ds:[{tiktokId, ma}]} ≤100 dòng/lần. Nhận bình luận cũng chỉ là push vào mảng.
//
//  5. Chế độ chơi (06-11-2026, chủ — TikTok làm khó link chuyển khoản): "qua" = chỉ quà TikTok, chạy không cần trang
//     donate bộ Chùa; "qua-donate" = quà + donate (cần bộ Chùa). Web giữ lựa chọn (congDuc.cheDo) và chặn thật bằng 409;
//     app nhớ bản sao (local.cheDo) để biết có gom quà không khi chưa hỏi được trạng thái.
//  6. Nghi lễ theo quà (06-11): mỗi quà thật → hiệu ứng "nghi-le" trên lớp phủ ngay (không chờ web) theo bậc xu: thắp
//     nhang / dâng hoa / gõ chuông / đại lễ; quà ≥ ngưỡng docTu xu thì lớp phủ xin web giọng chùa đọc cảm ơn.
//
//  7. Mini game miễn phí (06-11, giai đoạn 2): bình luận "xin xăm" → rút quẻ vui giữa màn (mỗi người 10 phút một lần,
//     cả phòng xếp hàng 7 giây một quẻ — 08-11); follow / chia sẻ / bình luận "cầu an <điều ước>" → thả đèn hoa đăng trôi trên hồ sen
//     (khung "ho", kéo dời được). Không cộng KC — chỉ để phòng live vui và đông bình luận.
//  8. Công trình buổi live (06-11, giai đoạn 2): xu quà TikTok của BUỔI live (nghỉ quá 3 giờ không có quà = buổi mới, hoặc
//     Idol bấm "Bắt đầu buổi mới") xây dần một ngôi chùa 7 cảnh (ảnh cong-trinh-0..6). Qua mốc → hiệu ứng "cong-trinh"
//     ghi công người tặng món làm vượt mốc. Chỉ trong app (không qua web), không đổi điểm KC mùa.
// 10. Tạo Nghiệp (06-11, chủ — "phá chùa" nhẹ nhàng dễ thương): các quà Idol chọn (mặc định "GG" 1 xu; từ 09-11 nhiều quà + khoảng giá một món) là quà PHÁ:
//     trừ đúng số xu của combo khỏi công trình buổi live (1 xu xây = 1 xu phá, không xuống dưới 0 — có thể sập lùi từng
//     phần). Mỗi combo một lần phá, bậc theo tổng xu combo: <10 mèo cào · 10–99 gió lốc · 100–999 sét · ≥1000 thiên thạch.
//     Quà nghiệp KHÔNG gửi web (không cộng công đức mùa) và không có nghi lễ cúng dường. Quà khác vẫn là xây.
//  9. Cá nhân hoá (06-11, chủ): tên chùa Idol tự đặt (lưu web congDuc.tenChua) + ẢNH IDOL trên chùa (tiến độ, công trình,
//     hiệu ứng nâng cấp). anhNguon: 'tu-dong' (ảnh trang Donate → ảnh TikTok chủ phòng), 'rieng' (Idol tải lên, lưu máy
//     này, ≤ 250 KB data URL), 'tat'. Lớp phủ lấy ảnh data URL qua GET /api/chua/anh (gói trạng thái chỉ mang đường dẫn).
//
// Hàng đợi quà chịu lỗi (04-11, sau rà soát):
//  - 400/413/422: thu nhỏ lô (chia đôi) để cô lập đúng dòng hỏng, chỉ bỏ dòng đó — không bỏ cả 200 món.
//  - 5xx 3 lần liền cùng một lô: coi như có lô "độc" → chia đôi ngay; còn một món vẫn 5xx thì đẩy ra cuối hàng
//    (3 lần như vậy thì bỏ) — một món hỏng không chặn cả hàng tới 47 giờ.
//  - 409 (trang chưa dùng bộ Chùa): GIỮ hàng tới 6 giờ (đổi lại bộ Chùa là gửi tiếp), quá thì bỏ — đếm trên chua-admin.
//  - Ghi đĩa chỉ khi đổi, nhịp giãn theo kích thước hàng (20.000 món ~2 MB JSON không ghi mỗi 1,5 giây).
const { EventEmitter } = require('node:events');
const { createHash, randomUUID } = require('node:crypto');
const { rutQue } = require('./chua-xam');
const { locTu } = require('./loc-tu');

const GUI_MS = 5000;
const HOI_MS = 10000;
const LO_TOI_DA = 200;            // web nhận tối đa 200 dòng một lần
const VONG_TOI_DA = 5;            // mỗi nhịp gửi tối đa 5 lô (1.000 món) — phòng cực đông vẫn kịp
const HANG_TOI_DA = 20000;        // mất mạng cả buổi live: giữ tối đa chừng này món, bỏ món cũ nhất
const XU_TOI_DA = 1000000;        // web nhận xu 1..1.000.000 mỗi dòng; món to hơn tách nhiều dòng
const TUOI_TOI_DA = 47 * 3600 * 1000; // web nhận `luc` trong ±2 ngày — quá thì bỏ, khỏi gửi mãi
const CHO_TOI_DA = 120000;
const GOI_TOI_DA = 16;            // mỗi nhịp gửi tối đa chừng này lần gọi web (kể cả lúc chia đôi cô lập dòng hỏng)
const LAN_5XX_CO_LAP = 3;         // 5xx liền chừng này lần cùng một lô → bắt đầu chia đôi
const LAN_HONG_TOI_DA = 3;        // một món bị đẩy ra cuối vì 5xx chừng này lần thì bỏ
const GIU_409_MS = 6 * 3600 * 1000; // web 409 (trang chưa dùng bộ Chùa): giữ món tới chừng này rồi mới bỏ
const CHO_409_MS = 60000;
const XM_LO_TOI_DA = 100;         // web nhận tối đa 100 dòng xác minh một lần
const XM_HANG_TOI_DA = 1000;
const XM_TUOI_TOI_DA = 24 * 3600 * 1000; // mã xác minh web chỉ sống 24 giờ
const XM_LAP_MS = 10 * 60 * 1000; // cùng người + cùng mã bình luận lại trong 10 phút → không gửi lại
const MA_XM_RE = /\bGBZ\d{4}\b/i;
const KHOA_RE = /^[0-9a-f]{8,64}$/;
const QUEN_SAU = 2 * 60 * 1000;   // lâu chừng này không hỏi (đóng hết lớp phủ) thì lần sau coi như lần đầu
const RENDERER_TTL = 15000;
const MAU_KC_VND = 304;           // KC_VND bên web (src/lib/kc/gia.ts) — chỉ để quy dải Top mẫu sang KC
const TIKTOK_RE = /^[a-z0-9_.]{2,24}$/;
// Cấp dự án CỐ ĐỊNH toàn hệ thống (lần 3), theo KC của mùa — trùng bên web; web trả cauHinh.duAn thì dùng bản web.
const DU_AN = [[0,'Am tranh'],[50000,'Thiền thất'],[200000,'Chùa làng'],[500000,'Tự viện'],[1500000,'Thiền viện'],[4000000,'Đại Tòng Lâm'],[10000000,'Siêu dự án Chùa Đại Bảo Điện']].map(([kc, ten]) => ({ kc, ten }));
const DANH_HIEU = ['Phật tổ','Trụ trì','Đại sư','Sư thầy','Sư huynh','Chú tiểu','Chú tiểu nhí'];
// Vị trí trên khung OBS (% khung hình): x = tâm ngang, y = mép trên; scale 0,4–2. Kéo chỉnh trong mục Chùa Công Đức.
// Mặc định tiến độ góc trái, bảng bên phải (04-11: đặt giữa thì khung 16:9 nhỏ bị đè lên bảng).
// moGo (04-11): mõ gõ khi người xem thả tim — góc trái dưới.
// moGo.tieng (04-11-2026 tối, chủ): bật/tắt RIÊNG tiếng gõ mõ — tắt thì mõ vẫn hiện và gõ, chỉ im lặng.
// bang.noiDung (06-11): 'tu-dong' (chỉ quà → Top công đức; quà + donate → Top thả tim, vì Top KC đã ở dải Top donate),
// 'cong-duc', 'tim', 'xen' (luân phiên hai bảng).
const NOI_DUNG_BANG = ['tu-dong', 'cong-duc', 'tim', 'xen'];
const KHUNG_MAC_DINH = { bang: { x: 82, y: 14, scale: 0.9, an: false, noiDung: 'tim' }, tienDo: { x: 24, y: 3, scale: 0.9, an: false }, moGo: { x: 16, y: 70, scale: 1, an: false, tieng: true }, ho: { x: 50, y: 74, scale: 1, an: false }, congTrinh: { x: 18, y: 34, scale: 1, an: false }, top50: { x: 50, y: 88, scale: 1, an: true, rong: 80 } };
// Gõ mõ theo thả tim: gom tim của từng người trong một nhịp rồi mới đẩy sang lớp phủ (phòng đông tim tới hàng chục lần
// mỗi giây) — mỗi nhịp tối đa vài người, người chưa tới lượt chờ nhịp sau, hàng đợi có trần. Chỉ là hình vui, KHÔNG cộng KC.
const TIM_NHIP_MS = 300;
const TIM_MOI_NHIP = 3;
const TIM_HANG_TOI_DA = 40;
// Combo gõ mõ TRỰC TIẾP (08-11-2026, chủ: "tap nhiều lần xong mới hiện, muốn hiện trong lúc tap"): đếm chuỗi tim của từng
// người ngay tại đây — ngưng quá CHUOI_NGAT_MS là chuỗi mới. Từ COMBO_TU tim thẻ combo hiện và số nhảy theo từng lô tim,
// phát tối đa mỗi COMBO_NHIP_MS. Thẻ theo người đang có chuỗi dài nhất. Không cộng KC.
const CHUOI_NGAT_MS = 4000;
const COMBO_TU = 5;
const COMBO_NHIP_MS = 250;

const soNguyen = (v, min, max) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min; };
// Cắt theo code point (không cắt đôi emoji) và bỏ surrogate lẻ — web/Postgres từ chối chuỗi UTF-16 hỏng.
const SURROGATE_LE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const catChu = (s, max) => Array.from(String(s).replace(SURROGATE_LE, '')).slice(0, max).join('').trim();
const chu = (v, max) => typeof v === 'string' ? catChu(v.trim(), max) : '';
function tiktokIdCua(value) {
  const id = String(value || '').trim().replace(/^@+/, '').toLowerCase();
  return TIKTOK_RE.test(id) ? id : null;
}
// Số xu của MỘT sự kiện quà đã chốt (tin chót combo / quà lẻ): giá × số lượng.
function xuCua(evt) {
  const m = evt?.meta || {};
  const gia = Math.floor(Number(m.diamonds) || 0), so = Math.max(1, Math.floor(Number(m.repeatCount) || 1));
  const xu = gia * so;
  return Number.isSafeInteger(xu) && xu > 0 ? xu : 0;
}
const CHE_DO = ['qua', 'qua-donate'];
// Ngưỡng đọc cảm ơn quà (xu): 0 = tắt. Mỗi câu mới tốn tiền giọng AI ở web — mặc định 100 xu (~30.000đ).
const DOC_TU = [0, 30, 100, 300, 1000];
const DOC_TU_MD = 100;
// Bậc nghi lễ theo xu của MỘT lần tặng: 0 thắp nhang, 1 dâng hoa, 2 gõ chuông, 3 đại lễ.
const BAC_NGHI_LE = [5, 100, 1000];
const bacNghiLe = xu => BAC_NGHI_LE.filter(m => xu >= m).length;
// Mini game miễn phí (06-11, giai đoạn 2).
// \b của JS chỉ hiểu chữ ASCII ("quẻ" kết bằng ẻ) → dùng (?![\p{L}\p{N}]) với cờ u.
// 08-11-2026 (chủ: "mọi người cmt không hiện"): nhận "xin xăm" Ở BẤT KỲ ĐÂU trong bình luận, không dấu / dính liền /
// gạch nối / hashtag / dấu tổ hợp (NFD) đều được: "cho em xin xăm", "idol ơi xinxam", "🙏xin-xăm", "#xinxam", "xin xâm",
// "rút quẻ", "gieo que", "xăm" (cả bình luận). So trên chữ đã bỏ dấu, ký tự lạ thành dấu cách.
// Có chữ đệm ở giữa cũng nhận: "xin 1 quẻ", "xin một quẻ", "xin cái xăm", "rút một quẻ".
const boDau = t => String(t).normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const XIN_XAM_RE = /(?:^| )(?:xin|xim|rut|gieo|boc)(?: ?| (?:1|mot|cai|la|tam)(?: cai)? )(?:xam|que|sam)(?: |$)|^(?:xam|xam xam)$/;
const laXinXam = text => XIN_XAM_RE.test(boDau(text));
const CAU_AN_RE = /^\s*(cầu|cau)\s*(an|nguyện|nguyen)(?![\p{L}\p{N}])[\s:,.\-–]*(.*)$/isu;
const XAM_MOI_NGUOI_MS = 10 * 60 * 1000;
const XAM_CACH_MS = 7000;
const XAM_HANG_TOI_DA = 8;        // nhiều người xin cùng lúc: XẾP HÀNG (7 giây một quẻ) thay vì bỏ — đầy thì mới bỏ
const DEN_MOI_NGUOI_MS = { 'cau-an': 5 * 60 * 1000, follow: 60 * 60 * 1000, share: 10 * 60 * 1000 };
// Công trình buổi live: [xu của buổi, tên phần vừa xây]. Ảnh cong-trinh-<chỉ số>.webp.
const CONG_TRINH = [[0, 'Bãi đất trống'], [100, 'Nền móng'], [500, 'Cổng tam quan'], [1500, 'Chính điện'], [4000, 'Tháp chuông'], [10000, 'Tượng Phật'], [25000, 'Chùa hoàn thiện']].map(([xu, ten]) => ({ xu, ten }));
const BUOI_NGHI_MS = 3 * 3600 * 1000;
const TOP50_MS = 60000;
// Top 50 chùa từ web → dạng gọn chắc kiểu. Sai hẳn thì null (giữ bản cũ).
function lamSachTop50(v) {
  if (!v || typeof v !== 'object' || !Array.isArray(v.chua)) return null;
  const ds = v.chua.filter(c => c && typeof c.slug === 'string' && /^[a-z0-9._-]{2,64}$/i.test(c.slug)).slice(0, 50).map((c, i) => ({
    hang: i + 1, slug: c.slug.toLowerCase(), ten: chu(c.tenChua, 40) || 'Chùa', kc: soNguyen(c.kc, 0, Number.MAX_SAFE_INTEGER),
    cap: chu(c.capDuAn?.ten, 40) || null, anh: c.anh === true,
  }));
  const mua = v.mua && typeof v.mua === 'object' ? { ten: chu(v.mua.ten, 40) || null } : null;
  return { mua, ds };
}
// 09-11 (chủ): Tạo Nghiệp chọn được NHIỀU quà (kho quà, như Trò chơi tự động) và/hoặc một KHOẢNG giá trị.
// Khoảng tính theo GIÁ MỘT MÓN (meta.diamonds), không theo tổng combo: một loại quà luôn là xây hoặc luôn là phá,
// không đổi phe theo số lượng tặng. Bản cũ lưu {bat, id, ten} (một quà) → tự đổi thành qua: [{id, ten}].
const NGHIEP_HINH_THUC = ['qua', 'muc', 'ca-hai'];
const NGHIEP_MD = { bat: true, qua: [{ id: '6064', ten: 'GG' }], khoang: { bat: false, tu: 1, den: 9 } };   // quà "GG" 1 xu
const NGHIEP_QUA_TOI_DA = 60;
const BAC_NGHIEP = [10, 100, 1000];
const bacNghiep = xu => BAC_NGHIEP.filter(m => xu >= m).length;
function lamSachQuaNghiep(q) {
  const id = /^\d{1,20}$/.test(String(q?.id ?? '')) ? String(q.id) : null, ten = chu(String(q?.ten ?? ''), 40);
  return id || ten ? { id, ten } : null;
}
function lamSachNghiep(v = {}) {
  v = v && typeof v === 'object' ? v : {};
  let qua;
  if (Array.isArray(v.qua)) qua = v.qua;
  else if (v.id !== undefined || v.ten !== undefined) qua = [{ id: v.id, ten: v.ten }];   // cấu hình cũ một quà
  else qua = NGHIEP_MD.qua;
  const thay = new Set();
  qua = qua.map(lamSachQuaNghiep).filter(q => q && !thay.has(q.id || '#' + q.ten.toLowerCase()) && thay.add(q.id || '#' + q.ten.toLowerCase())).slice(0, NGHIEP_QUA_TOI_DA);
  const k = v.khoang && typeof v.khoang === 'object' ? v.khoang : NGHIEP_MD.khoang;
  const so = (x, md) => (x === null || x === '' ? null : Number.isFinite(Number(x)) && Number(x) >= 0 ? Math.min(Math.floor(Number(x)), 1e7) : md);
  const tu = so(k.tu, NGHIEP_MD.khoang.tu) ?? 0; let den = so(k.den, null);
  if (den !== null && den < tu) den = tu;
  // Hình thức (10-11-2026, chủ): 'qua' = theo quà đã chọn · 'muc' = theo mức giá một món · 'ca-hai'. Cấu hình cũ chưa
  // có trường này: khoảng đang bật = cả hai, không thì theo quà — đúng như cách nó vẫn chạy. khoang.bat suy từ hình thức.
  const hinhThuc = NGHIEP_HINH_THUC.includes(v.hinhThuc) ? v.hinhThuc : k.bat === true ? 'ca-hai' : 'qua';
  return { bat: v.bat === undefined ? NGHIEP_MD.bat : v.bat === true, hinhThuc, qua, khoang: { bat: hinhThuc !== 'qua', tu, den } };
}
// ---- Idol ↔ người xem (08-11-2026, chủ: "trò chơi còn ít liên quan tới idol") ----
// Lời hứa của Idol theo mốc công trình: xây xong mốc i thì Idol phải làm loiHua[i] (hát, nhảy…) — lớp phủ giữ khung
// "mời sư phụ thực hiện lời hứa" tới khi Idol bấm Đã làm. Mỗi mốc chỉ tính một lần mỗi buổi (Tạo Nghiệp kéo tụt rồi
// xây lại không đòi hứa lần nữa — buoi.dinh nhớ mốc cao nhất đã đạt).
const LOI_HUA_MAX = 60;
const CHO_HUA_TOI_DA = 6;
const lamSachLoiHua = v => CONG_TRINH.map((_, i) => i && Array.isArray(v) ? chu(String(v[i] ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' '), LOI_HUA_MAX) : '');
const capCongTrinh = xu => CONG_TRINH.reduce((c, m, i) => (xu >= m.xu ? i : c), 0);
function congTrinhView(buoi) {
  const xu = Math.max(0, Math.floor(Number(buoi?.xu) || 0)), chiSo = capCongTrinh(xu), tiep = CONG_TRINH[chiSo + 1] || null;
  return { xu, chiSo, ten: CONG_TRINH[chiSo].ten, tiep: tiep ? { ten: tiep.ten, xu: tiep.xu } : null, tu: CONG_TRINH[chiSo].xu, batDau: buoi?.batDau || null };
}
const CHOI_TOI_DA = 3000;
const ANH_NGUON = ['tu-dong', 'rieng', 'tat'];
const ANH_RE = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/;
const ANH_TOI_DA = 250000; // số người nhớ lượt chơi gần đây (RAM)
// Hiệu ứng xin xăm: hạng quẻ để ở hangQue (KHÔNG đè `loai` của hiệu ứng).
function lamSachCho(v) {
  return (Array.isArray(v) ? v : []).filter(x => x && typeof x.id === 'string' && typeof x.loi === 'string').slice(-CHO_HUA_TOI_DA)
    .map(x => ({ id: x.id.slice(0, 12), chiSo: soNguyen(x.chiSo, 1, CONG_TRINH.length - 1), ten: chu(x.ten, 40), loi: chu(x.loi, LOI_HUA_MAX), nguoi: chu(x.nguoi, 30), luc: Number(x.luc) || 0 }));
}
const queXam = extra => { const q = rutQue(); return { loai: 'xin-xam', so: q.so, hangQue: q.loai, cau: q.cau, ...extra }; };
// Âm lượng (05-11-2026, chủ): % so với mức gốc, 0–200. hieuUng = lên danh hiệu (thăng chức Trụ trì…) + nâng cấp chùa; mo = gõ mõ thả tim;
// giong (06-11) = giọng chùa đọc cảm ơn quà TikTok.
// Cỡ riêng từng hiệu ứng lớn trên lớp phủ (10-11-2026, chủ): % so với cỡ gốc, 40–160, mặc định 100.
const CO_HIEU_UNG = ['danh-hieu', 'nang-cap', 'cong-trinh', 'nghi-le', 'xin-xam', 'tao-nghiep', 'combo-mo'];
function lamSachCoHu(v = {}) { const o = {}; for (const k of CO_HIEU_UNG) { const x = Number(v?.[k]); o[k] = Number.isFinite(x) ? Math.min(160, Math.max(40, Math.round(x))) : 100; } return o; }
function lamSachAm(v = {}) { const mot = x => Number.isFinite(Number(x)) ? Math.min(200, Math.max(0, Math.round(Number(x)))) : 100; return { hieuUng: mot(v?.hieuUng), mo: mot(v?.mo), giong: mot(v?.giong) }; }
function lamSachKhung(value = {}) {
  const mot = (v = {}, d) => ({
    x: Number.isFinite(Number(v.x)) ? Math.min(100, Math.max(0, Math.round(Number(v.x) * 10) / 10)) : d.x,
    y: Number.isFinite(Number(v.y)) ? Math.min(98, Math.max(0, Math.round(Number(v.y) * 10) / 10)) : d.y,
    scale: Number.isFinite(Number(v.scale)) ? Math.min(2, Math.max(.4, Math.round(Number(v.scale) * 100) / 100)) : d.scale,
    an: v.an === undefined ? d.an : v.an === true,
  });
  return { bang: { ...mot(value?.bang, KHUNG_MAC_DINH.bang), noiDung: NOI_DUNG_BANG.includes(value?.bang?.noiDung) ? value.bang.noiDung : 'tim' }, tienDo: mot(value?.tienDo, KHUNG_MAC_DINH.tienDo), moGo: { ...mot(value?.moGo, KHUNG_MAC_DINH.moGo), tieng: value?.moGo?.tieng !== false }, ho: mot(value?.ho, KHUNG_MAC_DINH.ho), congTrinh: mot(value?.congTrinh, KHUNG_MAC_DINH.congTrinh),
    // Thanh Top 50 chùa (08-11-2026): thêm bề ngang `rong` (% màn hình, 30–100) — cỡ chữ vẫn theo scale.
    top50: { ...mot(value?.top50, KHUNG_MAC_DINH.top50), rong: Number.isFinite(Number(value?.top50?.rong)) ? Math.min(100, Math.max(30, Math.round(Number(value.top50.rong)))) : KHUNG_MAC_DINH.top50.rong } };
}
// Trạng thái web → dạng gọn, chắc chắn đúng kiểu (lớp phủ không phải đoán). Sai hẳn thì null.
function lamSachTrangThai(tt) {
  if (!tt || typeof tt !== 'object' || !tt.duAn || typeof tt.duAn !== 'object') return null;
  const cfgDuAn = Array.isArray(tt.cauHinh?.duAn) && tt.cauHinh.duAn.length === DU_AN.length
    ? tt.cauHinh.duAn.map((x, i) => ({ kc: Number.isSafeInteger(Number(x?.kc ?? x?.tu)) ? Number(x.kc ?? x.tu) : DU_AN[i].kc, ten: chu(x?.ten, 60) || DU_AN[i].ten }))
    : DU_AN;
  const chiSo = soNguyen(tt.duAn.chiSo, 0, DU_AN.length - 1);
  const kc = soNguyen(tt.duAn.kc, 0, Number.MAX_SAFE_INTEGER);
  const tiep = tt.duAn.tiep && typeof tt.duAn.tiep === 'object' ? { ten: chu(tt.duAn.tiep.ten, 60) || cfgDuAn[chiSo + 1]?.ten || '', kc: soNguyen(tt.duAn.tiep.kc, 0, Number.MAX_SAFE_INTEGER) } : null;
  const danhHieu = Array.isArray(tt.cauHinh?.danhHieu) && tt.cauHinh.danhHieu.length === 7 && tt.cauHinh.danhHieu.every(x => typeof x === 'string' && x.trim()) ? tt.cauHinh.danhHieu.map(x => x.trim().slice(0, 40)) : DANH_HIEU;
  const bxh = (Array.isArray(tt.bxh) ? tt.bxh : []).filter(r => r && typeof r.ten === 'string' && r.ten.trim()).slice(0, 20).map((r, i) => ({
    ten: chu(r.ten, 60) || 'Thí chủ', kc: soNguyen(r.kc, 0, Number.MAX_SAFE_INTEGER),
    chucVu: chu(r.chucVu, 40) || null, loai: r.loai === 'tiktok' ? 'tiktok' : 'thi-chu',
    hang: Number.isInteger(r.hang) && r.hang > 0 ? r.hang : i + 1,
    // Khoá người ổn định do web tính (sha256 pageId + d:/t:) — đổi tên không đổi khoá. Web cũ chưa có thì null.
    khoa: typeof r.khoa === 'string' && KHOA_RE.test(r.khoa) ? r.khoa : null,
  }));
  const mua = tt.mua && typeof tt.mua === 'object' ? { ma: chu(String(tt.mua.ma ?? ''), 12), ten: chu(tt.mua.ten, 30), den: Number(tt.mua.den) || null } : { ma: '', ten: '', den: null };
  return {
    // boChua = trang donate đang dùng bộ Chùa (dải Top donate đổi sang KC). chay = chùa đang nhận công đức theo chế độ
    // chơi — false thì lớp phủ chùa ẩn. Web cũ (trước 06-11) chưa có chay/cheDo → theo boChua như trước.
    boChua: tt.boChua !== false,
    cheDo: CHE_DO.includes(tt.cheDo) ? tt.cheDo : null,
    chay: typeof tt.chay === 'boolean' ? tt.chay : tt.boChua !== false,
    tenChua: chu(tt.tenChua, 40) || chu(tt.cauHinh?.tenChua, 40) || 'Chùa',
    mua,
    duAn: { kc, chiSo, ten: chu(tt.duAn.ten, 60) || cfgDuAn[chiSo].ten, tiep, phanTram: Math.min(100, Math.max(0, Number(tt.duAn.phanTram) || 0)) },
    bxh,
    cauHinh: { duAn: cfgDuAn, danhHieu, tenChua: chu(tt.cauHinh?.tenChua, 40) || null },
  };
}
// Người trên bảng: theo `khoa` của web (đổi tên vẫn là một người). Web cũ chưa có khoa → loai:tên (dự phòng).
// Chỉ dùng khoa khi CẢ HAI lần hỏi đều có khoa ở mọi dòng — trộn hai kiểu thì ai cũng thành "người mới".
const khoaTen = row => `${row.loai}:${row.ten.toLocaleLowerCase('vi')}`;
const coKhoa = tt => tt.bxh.length > 0 && tt.bxh.every(r => r.khoa);
// So hai lần hỏi → danh sách hiệu ứng cần phát. truoc null (lần đầu) hoặc sang mùa mới → không phát gì.
function soSanh(truoc, moi) {
  if (!truoc || !moi || truoc.mua?.ma !== moi.mua?.ma) return [];
  const ra = [];
  const khoaDong = coKhoa(truoc) && coKhoa(moi) ? r => 'k:' + r.khoa : khoaTen;
  const cu = new Map(truoc.bxh.map(r => [khoaDong(r), r]));
  const moiKhoa = new Set(moi.bxh.map(khoaDong));
  // Dòng biến khỏi bảng mà KHÔNG phải vì bị đẩy xuống dưới Top 20 (bảng mới chưa đủ 20, hoặc dòng đó nhiều KC hơn
  // dòng chót) = đổi tên (web cũ), gộp ID TikTok vào thí chủ, hay gỡ ID. Điểm của nó "chuyển" sang dòng khác chứ không
  // phải quà mới → mức tăng nằm trong phần chuyển đó thì KHÔNG phát hiệu ứng (khỏi bắn "lên danh hiệu" giả).
  const chot = moi.bxh.length >= 20 ? moi.bxh[moi.bxh.length - 1].kc : -1;
  const chuyen = truoc.bxh.filter(r => !moiKhoa.has(khoaDong(r)) && r.kc > chot).reduce((s, r) => s + r.kc, 0);
  // Vào Top 7 hoặc lên hạng tốt hơn trong Top 7, và điểm phải TĂNG thật. Một lần hỏi tối đa 3 người (hạng cao trước).
  const len = moi.bxh.filter(r => {
    if (r.hang > 7) return false;
    const c = cu.get(khoaDong(r));
    if (c && c.hang <= r.hang) return false;
    const tang = r.kc - (c ? c.kc : 0);
    return tang > 0 && tang > chuyen;
  }).sort((a, b) => a.hang - b.hang).slice(0, 3);
  for (const r of len) ra.push({ loai: 'danh-hieu', ten: r.ten, hang: r.hang, danhHieu: r.chucVu || moi.cauHinh.danhHieu[r.hang - 1] || DANH_HIEU[r.hang - 1], nguoi: r.loai, kc: r.kc });
  if (moi.duAn.chiSo > truoc.duAn.chiSo) ra.push({ loai: 'nang-cap', tenChua: moi.tenChua, chiSo: moi.duAn.chiSo, ten: moi.duAn.ten, kc: moi.duAn.kc });
  return ra;
}

// Lên cấp Tim đội dài nhất ~20 giây (băng rôn + video tuỳ chọn); quá 60 giây chưa báo xong thì coi như xong.
const TIM_DOI_TRAN_MS = 60_000;
class Chua extends EventEmitter {
  constructor({ settings, cloud, now = Date.now, timers = true, duocDung = () => false, boHieuLuc = () => 'chua', coLopPhuKhac = () => false, anhIdol = () => ({}), slugCuaToi = () => null, guiMs = GUI_MS, hoiMs = HOI_MS } = {}) {
    super();
    if (!settings || !cloud) throw new Error('Chùa Công Đức cần kho cấu hình và kết nối cloud.');
    Object.assign(this, { settings, cloud, now, duocDung, boHieuLuc, coLopPhuKhac, anhIdol, slugCuaToi, hoiMs });
    this.identity = null; this.local = this.rong(); this.viewers = new Map(); this.outputId = null;
    this.trangThai = null; this.truoc = null; this.hoiLuc = 0; this.hoiXongLuc = 0; this.dangHoi = false; this.dangGui = false;
    this.choDen = 0; this.lanLoi = 0; this.loiGui = ''; this.loiHoi = ''; this.guiLuc = null; this.daGui = 0; this.daBo = 0; this.closed = false;
    this.datLaiGui();
    // Số món bỏ theo lý do (hiện trên chua-admin): hong = web từ chối dòng, doc = 5xx mãi, cu = quá 47 giờ,
    // day = hàng đầy, trang = 409 quá 6 giờ.
    this.boLyDo = { hong: 0, doc: 0, cu: 0, day: 0, trang: 0 };
    this.xm = { dangGui: false, choDen: 0, lanLoi: 0, loLon: XM_LO_TOI_DA, loi: '', daGui: 0, daXacMinh: 0, ganDay: [], luc: null };
    this.xmDaGui = new Map(); // "id|MÃ" → lúc gửi (chống lặp khi người xem bình luận mã nhiều lần)
    this.ban = false;
    this.syncIdentity();
    if (timers) {
      this.timerGui = setInterval(() => { this.guiDi().catch(() => {}); this.guiXacMinh().catch(() => {}); }, guiMs); this.timerGui.unref?.();
      this.timerHoi = setInterval(() => { this.hoiTrangThai().catch(() => {}); this.hoiTop50().catch(() => {}); }, Math.min(hoiMs, 2000)); this.timerHoi.unref?.();
    }
  }
  rong() { return { batTro: true, hangDoi: [], xacMinh: [], khung: lamSachKhung(), cheDo: null, docTu: DOC_TU_MD, nghiLe: true, xinXam: true, denHoa: true, buoi: { xu: 0, luc: 0, batDau: null }, anhNguon: 'tu-dong', anhRieng: null, nghiep: lamSachNghiep(), loiHua: lamSachLoiHua(), coHieuUng: lamSachCoHu() }; }
  // Trạng thái gửi theo phiên (không lưu đĩa): cỡ lô hiện tại (thu nhỏ khi cô lập dòng hỏng), đếm 5xx liền nhau.
  datLaiGui() { this.soLoOk = 0; this.loLon = LO_TOI_DA; this.lan5xx = 0; this.lo5xx = ''; this.coLap = false; this.bi409 = false; }
  who() { const s = this.cloud.status?.(); return s?.loggedIn && s?.username ? String(s.username) : null; }
  key(identity = this.identity) { return 'chua_v1_' + createHash('sha256').update(identity || '').digest('hex').slice(0, 32); }
  syncIdentity() {
    const next = this.who();
    if (next === this.identity) return false;
    if (this.identity) this.luuNgay();
    this.identity = next; this.local = this.rong(); this.trangThai = null; this.truoc = null; this.hoiLuc = 0; this.hoiXongLuc = 0;
    this.choDen = 0; this.lanLoi = 0; this.loiGui = ''; this.loiHoi = ''; this.datLaiGui(); this.xmDaGui.clear();
    Object.assign(this.xm, { choDen: 0, lanLoi: 0, loLon: XM_LO_TOI_DA, loi: '', ganDay: [] });
    if (next) {
      try {
        const saved = JSON.parse(this.settings.get(this.key()) || '{}');
        this.local = {
          batTro: saved.batTro !== false,
          hangDoi: Array.isArray(saved.hangDoi) ? saved.hangDoi.filter(x => x && typeof x.key === 'string' && Number.isSafeInteger(x.xu) && x.xu > 0).slice(-HANG_TOI_DA).map(({ hongMoc, hongLuc, ...x }) => x) : [],
          xacMinh: Array.isArray(saved.xacMinh) ? saved.xacMinh.filter(x => x && tiktokIdCua(x.tiktokId) && typeof x.ma === 'string' && MA_XM_RE.test(x.ma) && Number.isFinite(x.luc)).slice(-XM_HANG_TOI_DA) : [],
          khung: lamSachKhung(saved.khung),
          amLuong: lamSachAm(saved.amLuong),
          coHieuUng: lamSachCoHu(saved.coHieuUng),
          cheDo: CHE_DO.includes(saved.cheDo) ? saved.cheDo : null,
          docTu: DOC_TU.includes(saved.docTu) ? saved.docTu : DOC_TU_MD,
          nghiLe: saved.nghiLe !== false,
          xinXam: saved.xinXam !== false,
          denHoa: saved.denHoa !== false,
          nghiep: lamSachNghiep(saved.nghiep),
          anhNguon: ANH_NGUON.includes(saved.anhNguon) ? saved.anhNguon : 'tu-dong',
          anhRieng: typeof saved.anhRieng === 'string' && saved.anhRieng.length <= ANH_TOI_DA && ANH_RE.test(saved.anhRieng) ? saved.anhRieng : null,
          buoi: saved.buoi && Number.isSafeInteger(saved.buoi.xu) && saved.buoi.xu >= 0 ? { xu: saved.buoi.xu, luc: Number(saved.buoi.luc) || 0, batDau: Number(saved.buoi.batDau) || null, dinh: soNguyen(saved.buoi.dinh, 0, CONG_TRINH.length - 1), cho: lamSachCho(saved.buoi.cho) } : { xu: 0, luc: 0, batDau: null },
          loiHua: lamSachLoiHua(saved.loiHua),
          bangTimMd: true,
          ttCu: saved.ttCu && typeof saved.ttCu === 'object' ? saved.ttCu : null,
        };
        // 10-11-2026 (chủ: "bảng tap tay dạng chùa sao thành bảng công đức"): 'tu-dong' ở chế độ chỉ quà ra Top công
        // đức — máy cũ chưa tự chọn thì về Top gõ mõ, MỘT lần (cờ bangTimMd); sau đó chọn gì giữ nấy.
        if (!saved.bangTimMd && this.local.khung.bang.noiDung === 'tu-dong') { this.local.khung.bang.noiDung = 'tim'; this.ban = true; }
        // Trạng thái web lần trước (tối đa 1 ngày): mở lại app là bảng hiện ngay, không đợi lần hỏi đầu.
        const cu = this.local.ttCu && this.now() - (Number(this.local.ttCu.luc) || 0) < 86400000 ? lamSachTrangThai(this.local.ttCu.tt) : null;
        if (cu) this.trangThai = cu;
      } catch { this.local = this.rong(); }
    }
    this.broadcast(); return true;
  }
  // Ghi đĩa CHỈ khi có đổi (this.ban). JSON.stringify + ghi SQLite là đồng bộ — hàng 20.000 món ~2 MB thì mỗi lần
  // ghi khựng event loop vài chục ms, nên nhịp ghi giãn theo kích thước hàng (xem henLuu).
  luuNgay() {
    clearTimeout(this.henLuuTimer); this.henLuuTimer = null;
    if (!this.identity || !this.ban) return;
    this.ban = false;
    try { this.settings.set(this.key(), JSON.stringify(this.local)); } catch { this.ban = true; }
  }
  // Quà dồn dập: ghi đĩa gộp — hàng nhỏ 1,5 giây, hàng vài nghìn món 5 giây, hàng rất lớn 15 giây.
  nhipLuu() { const n = this.local.hangDoi.length + this.local.xacMinh.length; return n < 1000 ? 1500 : n < 5000 ? 5000 : 15000; }
  henLuu() { this.ban = true; if (this.henLuuTimer) return; this.henLuuTimer = setTimeout(() => this.luuNgay(), this.nhipLuu()); this.henLuuTimer.unref?.(); }
  // Lần 4 (04-11-2026, chủ): trò chơi là tính năng riêng "tro-choi-chua" (dùng thử 15 ngày, rồi ngày / 30 ngày / trọn đời).
  daMua() { return !!this.duocDung('tro-choi-chua'); }
  // Chế độ đang dùng: web đã báo (trạng thái / Idol vừa chọn) thì theo đó; chưa biết thì như web: bộ Chùa → quà + donate.
  cheDo() { return this.trangThai?.cheDo || this.local.cheDo || (this.boHieuLuc() === 'chua' ? 'qua-donate' : 'qua'); }
  // Chỉ quà: luôn chạy. Quà + donate: web chỉ nhận khi trang donate có bộ HIỆU LỰC là Chùa — không thì đừng gom cho phí.
  dangChay() { return !!this.identity && this.local.batTro && this.daMua() && (this.cheDo() === 'qua' || this.boHieuLuc() === 'chua'); }

  // Gọi ĐỒNG BỘ từ giữa chuỗi xử lý quà: chỉ push vào mảng, không chạm mạng, không ném lỗi.
  nhanQua(evt) {
    try {
      if (!evt || evt.type !== 'gift' || evt.meta?.thu) return 0;
      this.syncIdentity();
      if (!this.dangChay()) return 0;
      const xu = xuCua(evt);
      if (!xu) return 0;
      const tiktokId = tiktokIdCua(evt.meta?.uniqueId);
      const ten = chu(String(evt.user || ''), 60).replace(/^@+/, '') || tiktokId || 'Người xem TikTok';
      // Quà Tạo Nghiệp: phá công trình buổi live, không ghi công đức (không vào hàng gửi web), không nghi lễ.
      if (this.laQuaNghiep(evt)) { this.taoNghiep(xu, chu(ten, 30), evt.meta?.avatar); return 0; }
      const luc = this.now(), goc = 'q' + randomUUID().replace(/-/g, '');
      for (let con = xu, i = 0; con > 0; i++) {
        const phan = Math.min(con, XU_TOI_DA);
        this.local.hangDoi.push({ key: i ? `${goc}-${i}` : goc, tiktokId, ten, xu: phan, luc });
        con -= phan;
      }
      if (this.local.hangDoi.length > HANG_TOI_DA) { const thua = this.local.hangDoi.length - HANG_TOI_DA; this.local.hangDoi.splice(0, thua); this.daBo += thua; this.boLyDo.day += thua; }
      this.henLuu();
      this.xayCongTrinh(xu, ten);
      if (this.local.nghiLe && this.viewers.size) {
        const m = evt.meta || {};
        this.phat({ loai: 'nghi-le', bac: bacNghiLe(xu), ten, xu, qua: chu(String(evt.value || m.giftName || ''), 40), so: Math.max(1, Math.floor(Number(m.repeatCount) || 1)),
          anh: typeof m.giftImage === 'string' && /^https?:\/\//.test(m.giftImage) ? m.giftImage.slice(0, 600) : null,
          avatar: typeof m.avatar === 'string' && /^https?:\/\//.test(m.avatar) ? m.avatar.slice(0, 600) : null,
          doc: this.local.docTu > 0 && xu >= this.local.docTu }, { im: true });
      }
      return xu;
    } catch { return 0; }
  }
  // Bình luận live (kênh "binh-luan" của browser-connection): có mã xác minh GBZ1234 → hàng đợi xác minh ID TikTok.
  // Gọi ĐỒNG BỘ từ bộ xử lý tin chat: một regex + push mảng, không chạm mạng, không ném lỗi.
  nhanBinhLuan(bl) {
    try {
      const text = typeof bl?.text === 'string' ? bl.text : '';
      if (!text || text.length > 500) return false;
      const nfc = text.normalize('NFC');
      if (this.viewers.size && (laXinXam(nfc) || CAU_AN_RE.test(nfc))) return this.choiBinhLuan(bl, nfc);
      const m = MA_XM_RE.exec(text);
      if (!m) return false;
      this.syncIdentity();
      if (!this.dangChay()) return false;
      const tiktokId = tiktokIdCua(bl.uniqueId);
      if (!tiktokId) return false;
      const ma = m[0].toUpperCase(), khoa = tiktokId + '|' + ma, luc = this.now();
      const gui = this.xmDaGui.get(khoa);
      if (gui && luc - gui < XM_LAP_MS) return false;
      if (this.local.xacMinh.some(x => x.tiktokId === tiktokId && x.ma === ma)) return false;
      this.local.xacMinh.push({ tiktokId, ma, luc });
      if (this.local.xacMinh.length > XM_HANG_TOI_DA) this.local.xacMinh.splice(0, this.local.xacMinh.length - XM_HANG_TOI_DA);
      this.henLuu();
      return true;
    } catch { return false; }
  }
  // ---- Công trình buổi live (06-11, giai đoạn 2) ----
  // Buổi live hiện tại (nghỉ quá 3 giờ không quà = buổi mới).
  buoiNay() {
    const t = this.now(); let b = this.local.buoi;
    if (!b.batDau || t - (b.luc || 0) > BUOI_NGHI_MS) b = this.local.buoi = { xu: 0, luc: t, batDau: t, dinh: 0, cho: [] };
    return b;
  }
  xayCongTrinh(xu, ten) {
    const t = this.now(), b = this.buoiNay();
    const truoc = capCongTrinh(b.xu);
    b.xu = Math.min(Number.MAX_SAFE_INTEGER, b.xu + xu); b.luc = t;
    const sau = capCongTrinh(b.xu);
    // Lời hứa: mọi mốc MỚI (cao hơn mốc từng đạt trong buổi) có lời hứa → vào hàng "chờ sư phụ thực hiện".
    let hua = null;
    if (sau > (b.dinh || 0)) {
      b.cho = Array.isArray(b.cho) ? b.cho : [];
      for (let i = (b.dinh || 0) + 1; i <= sau; i++) {
        const loi = this.local.loiHua?.[i];
        if (!loi) continue;
        b.cho.push({ id: randomUUID().slice(0, 8), chiSo: i, ten: CONG_TRINH[i].ten, loi, nguoi: chu(ten, 30), luc: t });
        hua = loi;
      }
      if (b.cho.length > CHO_HUA_TOI_DA) b.cho.splice(0, b.cho.length - CHO_HUA_TOI_DA);
      b.dinh = sau;
      this.henLuu();
    }
    // Vượt nhiều mốc một lần (quà to): chỉ phát mốc cao nhất.
    if (sau > truoc && this.viewers.size) this.phat({ loai: 'cong-trinh', chiSo: sau, ten: CONG_TRINH[sau].ten, nguoi: ten, xu: b.xu, loiHua: hua }, { im: true });
    if (hua) this.emit('su-phu', this.suPhu());
    this.henCongTrinh(hua ? 150 : 1000);
  }
  // Thanh tiến độ trên lớp phủ: gửi gộp tối đa mỗi giây (phòng thả Rose liên tục).
  // `cho` ngắn hơn hẹn đang chờ thì kéo hẹn sớm lại (quà nghiệp cần thanh tụt ngay).
  henCongTrinh(cho = 1000) {
    const den = Date.now() + cho;
    if (this.congTrinhHen && this.congTrinhHenDen <= den) return;
    clearTimeout(this.congTrinhHen); this.congTrinhHenDen = den;
    this.congTrinhHen = setTimeout(() => { this.congTrinhHen = null; this.broadcast(); }, cho); this.congTrinhHen.unref?.();
  }
  // Ảnh Idol trên chùa: data URL (riêng / trang Donate) hoặc URL https (ảnh TikTok chủ phòng). null = không hiện.
  anhChua() {
    const nguon = this.local.anhNguon;
    if (nguon === 'tat') return null;
    if (nguon === 'rieng' && this.local.anhRieng) return this.local.anhRieng;
    let a = {}; try { a = this.anhIdol() || {}; } catch {}
    for (const u of [a.donate, a.tiktok]) if (typeof u === 'string' && (ANH_RE.test(u) && u.length <= ANH_TOI_DA || /^https:\/\/[^\s"'<>]+$/.test(u))) return u.slice(0, 2000 + ANH_TOI_DA);
    return null;
  }
  // Đường dẫn cho lớp phủ: data URL đi qua /api/chua/anh (?v đổi theo nội dung để OBS khỏi giữ ảnh cũ), https giữ nguyên.
  anhView() {
    const a = this.anhChua(); if (!a) return null;
    return a.startsWith('data:') ? '/chua-overlay/anh?v=' + createHash('sha256').update(a).digest('hex').slice(0, 12) : a;
  }
  anhTep() {
    const a = this.anhChua(), m = a && /^data:(image\/[a-z]+);base64,(.*)$/.exec(a);
    if (!m) throw Object.assign(new Error('Chưa có ảnh.'), { status: 404 });
    return { type: m[1], body: Buffer.from(m[2], 'base64') };
  }
  // ---- Tạo Nghiệp (06-11) ----
  laQuaNghiep(evt) {
    const n = this.local.nghiep; if (!n?.bat) return false;
    const id = String(evt?.meta?.giftId ?? ''), ten = String(evt?.value || evt?.meta?.giftName || '').trim().toLocaleLowerCase('vi');
    // Theo MÃ quà; tên chỉ dùng khi món đã chọn không có mã, hoặc sự kiện không mang mã.
    if (n.hinhThuc !== 'muc' && n.qua.some(q => (q.id && id) ? q.id === id : !!q.ten && ten === q.ten.toLocaleLowerCase('vi'))) return true;
    const gia = Number(evt?.meta?.diamonds);
    return n.hinhThuc !== 'qua' && !!n.khoang?.bat && Number.isFinite(gia) && gia > 0 && gia >= n.khoang.tu && (n.khoang.den === null || gia <= n.khoang.den);
  }
  // 07-11 (chủ): quà nghiệp hiện NGAY giữa màn hình kèm thanh tiến độ tụt xuống → gửi kèm công trình trước/sau,
  // và đẩy thanh tiến độ của khung công trình đi gần như tức thì (không chờ gộp 1 giây).
  taoNghiep(xu, ten, avatar) {
    const b = this.buoiNay(), xuTruoc = b.xu;
    b.xu = Math.max(0, b.xu - xu); b.luc = this.now();
    this.henLuu(); this.henCongTrinh(150);
    if (!this.viewers.size) return;
    this.phat(this.goiNghiep(xu, ten, avatar, xuTruoc, b.xu), { im: true });
  }
  goiNghiep(xu, ten, avatar, xuTruoc, xuSau) {
    const truoc = capCongTrinh(xuTruoc), sau = capCongTrinh(xuSau);
    return { loai: 'tao-nghiep', bac: bacNghiep(xu), ten, xu, conLai: xuSau, chiSo: sau,
      truoc: congTrinhView({ xu: xuTruoc }), sau: congTrinhView({ xu: xuSau }),
      avatar: typeof avatar === 'string' && /^https?:\/\//.test(avatar) ? avatar.slice(0, 600) : null,
      sap: sau < truoc ? { tu: truoc, ve: sau, ten: CONG_TRINH[truoc].ten } : null };
  }
  buoiMoi() { this.local.buoi = { xu: 0, luc: this.now(), batDau: this.now(), dinh: 0, cho: [] }; this.henLuu(); this.broadcast(); }

  // ---- Idol ↔ người xem (08-11-2026) ----
  // Lời hứa kế tiếp (mốc cao hơn mọi mốc đã đạt, có lời hứa) + hàng lời hứa chờ Idol thực hiện. Gửi lớp phủ + bảng điều khiển.
  loiHuaView() {
    const b = this.local.buoi || {}, xu = Math.max(0, Math.floor(Number(b.xu) || 0));
    const tu = Math.max(Number(b.dinh) || 0, capCongTrinh(xu));
    let tiep = null;
    for (let i = tu + 1; i < CONG_TRINH.length; i++) if (this.local.loiHua?.[i]) { tiep = { chiSo: i, ten: CONG_TRINH[i].ten, xu: CONG_TRINH[i].xu, con: Math.max(0, CONG_TRINH[i].xu - xu), loi: this.local.loiHua[i] }; break; }
    return { tiep, cho: (Array.isArray(b.cho) ? b.cho : []).map(({ id, chiSo, ten, loi, nguoi }) => ({ id, chiSo, ten, loi, nguoi })) };
  }
  // Gói nhỏ cho Bảng điều khiển nổi (pad) — nút Đã làm khi đang live. (Phát lộc 08-11 đã gỡ theo ý chủ — xem git 926ed9e.)
  suPhu() { return { dangChay: this.dangChay(), hua: this.loiHuaView() }; }
  xongHua(id) {
    this.syncIdentity();
    const b = this.local.buoi; if (!Array.isArray(b?.cho)) b.cho = [];
    const i = id === '*' ? -1 : b.cho.findIndex(x => x.id === id);
    if (id !== '*' && i < 0) throw Object.assign(new Error('Lời hứa này đã xong rồi.'), { status: 404 });
    const xong = id === '*' ? b.cho.splice(0) : b.cho.splice(i, 1);
    this.henLuu(); this.broadcast(); this.emit('su-phu', this.suPhu());
    if (xong.length && this.viewers.size) this.phat({ loai: 'xong-hua', loi: xong[xong.length - 1].loi, nguoi: xong[xong.length - 1].nguoi }, { im: true });
    return this.state();
  }

  // ---- Mini game miễn phí (06-11, giai đoạn 2) ----
  // Người chơi: khoá theo userId TikTok (đổi tên vẫn là một người), thiếu thì theo ID / tên.
  nguoiChoi(x) { return x?.userId ? 'u:' + x.userId : x?.uniqueId ? 'i:' + String(x.uniqueId).toLowerCase() : 't:' + chu(String(x?.ten || x?.user || ''), 40); }
  // Còn trong thời gian chờ thì false; được chơi thì ghi lượt và true.
  luotChoi(khoa, cachMs) {
    this.choi ||= new Map();
    const t = this.now(), cu = this.choi.get(khoa);
    if (cu && t - cu < cachMs) return false;
    this.choi.delete(khoa); this.choi.set(khoa, t);
    while (this.choi.size > CHOI_TOI_DA) this.choi.delete(this.choi.keys().next().value);
    return true;
  }
  choiBinhLuan(bl, text) {
    this.syncIdentity();
    if (!this.dangChay()) return false;
    const ten = chu(String(bl.ten || ''), 30).replace(/^@+/, '') || tiktokIdCua(bl.uniqueId) || 'Thí chủ';
    const avatar = typeof bl.avatar === 'string' && /^https?:\/\//.test(bl.avatar) ? bl.avatar.slice(0, 600) : null;
    if (laXinXam(text)) {
      if (!this.local.xinXam) return false;
      this.xamCho ||= [];
      if (this.xamCho.length >= XAM_HANG_TOI_DA) return false; // hàng đầy: chưa tính lượt, người đó xin lại được
      if (!this.luotChoi('xam|' + this.nguoiChoi(bl), XAM_MOI_NGUOI_MS)) return false;
      this.xamCho.push({ ten, avatar });
      this.xaXam();
      return true;
    }
    const m = CAU_AN_RE.exec(text);
    if (!m || !this.local.denHoa) return false;
    return this.thaDen({ ten, avatar, nguon: 'cau-an', loi: m[3], khoa: this.nguoiChoi(bl) });
  }
  // Hàng xin xăm: mỗi quẻ cách nhau ≥ 7 giây (một quẻ diễn ~6,5 giây trên lớp phủ).
  xaXam() {
    if (this.xamHen || !this.xamCho?.length || this.closed) return;
    const cho = this.xamLuc ? XAM_CACH_MS - (this.now() - this.xamLuc) : 0;
    if (cho > 0) { this.xamHen = setTimeout(() => { this.xamHen = null; this.xaXam(); }, cho); this.xamHen.unref?.(); return; }
    const x = this.xamCho.shift();
    this.xamLuc = this.now();
    if (this.viewers.size) this.phat(queXam(x), { im: true });
    this.xaXam();
  }
  // Follow / chia sẻ (kênh "event") → đèn hoa đăng. Gọi ĐỒNG BỘ từ chuỗi xử lý sự kiện, không ném lỗi.
  nhanSuKien(evt) {
    try {
      if (!evt || (evt.type !== 'follow' && evt.type !== 'share') || evt.meta?.thu) return false;
      if (!this.viewers.size || !this.local.denHoa) return false;
      this.syncIdentity();
      if (!this.dangChay()) return false;
      return this.thaDen({ ten: chu(String(evt.user || ''), 30) || 'Thí chủ', avatar: null, nguon: evt.type, loi: '', khoa: this.nguoiChoi(evt) });
    } catch { return false; }
  }
  thaDen({ ten, avatar, nguon, loi, khoa }) {
    if (!this.luotChoi('den|' + nguon + '|' + khoa, DEN_MOI_NGUOI_MS[nguon] || 600000)) return false;
    // Điều ước người xem gõ: một dòng, ≤ 40 ký tự, che từ xấu (server/loc-tu.js).
    const uoc = locTu(chu(String(loi || '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' '), 40));
    this.phat({ loai: 'den', ten, avatar, nguon, loi: uoc || null }, { im: true });
    return true;
  }
  donCu() {
    const now = this.now(), han = now - TUOI_TOI_DA, han409 = now - GIU_409_MS, truoc = this.local.hangDoi.length;
    let cu = 0, trang = 0;
    this.local.hangDoi = this.local.hangDoi.filter(x => {
      if (x.luc < han) { cu++; return false; }
      if (this.bi409 && x.luc < han409) { trang++; return false; }
      return true;
    });
    if (this.local.hangDoi.length !== truoc) { this.boLyDo.cu += cu; this.boLyDo.trang += trang; this.daBo += cu + trang; this.henLuu(); }
    const hanXm = now - XM_TUOI_TOI_DA, truocXm = this.local.xacMinh.length;
    this.local.xacMinh = this.local.xacMinh.filter(x => x.luc >= hanXm);
    if (this.local.xacMinh.length !== truocXm) this.henLuu();
    for (const [k, luc] of this.xmDaGui) if (now - luc >= XM_LAP_MS) this.xmDaGui.delete(k);
  }
  boLo(lo) { const keys = new Set(lo.map(x => x.key)); this.local.hangDoi = this.local.hangDoi.filter(x => !keys.has(x.key)); }
  boMon(x, lyDo) { this.boLo([x]); this.daBo++; this.boLyDo[lyDo]++; }
  choLui() { this.lanLoi++; this.choDen = this.now() + Math.min(CHO_TOI_DA, GUI_MS * 2 ** Math.min(5, this.lanLoi)); }
  async guiDi({ ep = false } = {}) {
    if (this.closed || this.dangGui) return;
    this.syncIdentity();
    if (!this.identity) return;
    this.donCu();
    if (!this.local.hangDoi.length || (!ep && this.now() < this.choDen)) return;
    const owner = this.identity; this.dangGui = true; let doi = false;
    try {
      for (let goi = 0, xong = 0; goi < GOI_TOI_DA && xong < VONG_TOI_DA && this.local.hangDoi.length; goi++) {
        const lo = this.local.hangDoi.slice(0, Math.max(1, Math.min(LO_TOI_DA, this.loLon)));
        let kq;
        try {
          kq = await this.cloud.chua('/qua', { method: 'POST', body: { qua: lo.map(({ key, tiktokId, ten, xu, luc }) => ({ key, tiktokId, ten, xu, luc })) } });
        } catch (error) {
          if (this.who() !== owner) return;
          const st = Number(error.status) || 0;
          // Web từ chối nội dung: một dòng hỏng không được kéo 199 dòng lành đi theo → chia đôi lô cho tới khi cô lập
          // được đúng dòng hỏng, chỉ bỏ dòng đó. Web mới (04-11) chỉ 400 khi cả lô sai dạng, nên đây là phòng thủ.
          if (st === 400 || st === 413 || st === 422) {
            if (lo.length > 1) { this.loLon = Math.floor(lo.length / 2); continue; }
            this.boMon(lo[0], 'hong'); doi = true;
            this.loiGui = `Máy chủ từ chối ${this.boLyDo.hong} món quà sai dữ liệu — đã bỏ riêng các món đó.`;
            continue;
          }
          // Trang chưa dùng bộ Chùa: GIỮ hàng (đổi lại bộ Chùa là gửi tiếp), món quá 6 giờ mới bỏ (donCu).
          if (st === 409) {
            this.bi409 = true; this.choDen = this.now() + CHO_409_MS;
            this.loiGui = (error.message || 'Trang donate chưa dùng bộ Chùa.') + ` Đang giữ ${this.local.hangDoi.length} món (tối đa 6 giờ).`;
            return;
          }
          if (st >= 500) {
            // Cùng một lô 5xx 3 lần liền → nghi có món "độc" làm web lỗi: chia đôi ngay (không chờ lùi), còn một món
            // thì đẩy nó ra cuối hàng cho món khác đi trước; món đó lỗi 3 lần (có món khác gửi được ở giữa) thì bỏ.
            const sig = lo[0].key + ':' + lo.length;
            if (sig === this.lo5xx) this.lan5xx++; else { this.lo5xx = sig; this.lan5xx = 1; }
            if (this.coLap || this.lan5xx >= LAN_5XX_CO_LAP) {
              this.coLap = true; this.lan5xx = 0; this.lo5xx = '';
              if (lo.length > 1) { this.loLon = Math.floor(lo.length / 2); continue; }
              const x = lo[0];
              // Chỉ đếm là "món độc" khi giữa hai lần lỗi có món khác gửi được — web sập hẳn thì không bỏ món nào.
              // (đếm theo số lô gửi được trong phiên — hongMoc không lưu ý nghĩa qua lần mở lại app).
              if (x.hongMoc === undefined || this.soLoOk > x.hongMoc) x.hong = (x.hong || 0) + 1;
              x.hongMoc = this.soLoOk;
              if (x.hong >= LAN_HONG_TOI_DA) this.boMon(x, 'doc');
              else { this.boLo([x]); this.local.hangDoi.push(x); }
              doi = true;
            }
          }
          this.loiGui = st === 404 ? 'Máy chủ chưa có Chùa Công Đức — cần triển khai phần website.' : error.message || 'Chưa gửi được quà lên máy chủ.';
          this.choLui();
          return;
        }
        if (this.who() !== owner) return;
        this.boLo(lo); doi = true; xong++; this.soLoOk++;
        this.daGui += lo.length; this.loiGui = ''; this.lanLoi = 0; this.choDen = 0; this.guiLuc = this.now();
        this.loLon = Math.min(LO_TOI_DA, Math.max(1, this.loLon) * 2); this.lan5xx = 0; this.lo5xx = ''; this.coLap = false; this.bi409 = false;
        if (Number(kq?.nhan) > 0) this.hoiLuc = 0; // vừa có điểm mới: hỏi bảng sớm
      }
    } finally { this.dangGui = false; if (doi) this.henLuu(); this.emit('change'); }
  }
  // Hàng xác minh ID TikTok: ≤100 dòng/lần, lùi dần khi lỗi, 400 thì chia đôi rồi bỏ đúng dòng hỏng.
  async guiXacMinh({ ep = false } = {}) {
    const xm = this.xm;
    if (this.closed || xm.dangGui) return;
    this.syncIdentity();
    if (!this.identity || !this.local.xacMinh.length || (!ep && this.now() < xm.choDen)) return;
    const owner = this.identity; xm.dangGui = true; let doi = false;
    const bo = lo => { const s = new Set(lo); this.local.xacMinh = this.local.xacMinh.filter(x => !s.has(x)); doi = true; };
    try {
      for (let goi = 0; goi < 8 && this.local.xacMinh.length; goi++) {
        const lo = this.local.xacMinh.slice(0, Math.max(1, Math.min(XM_LO_TOI_DA, xm.loLon)));
        let kq;
        try {
          kq = await this.cloud.chua('/xac-minh', { method: 'POST', body: { ds: lo.map(({ tiktokId, ma }) => ({ tiktokId, ma })) } });
        } catch (error) {
          if (this.who() !== owner) return;
          const st = Number(error.status) || 0;
          if (st === 400 || st === 413 || st === 422) {
            if (lo.length > 1) { xm.loLon = Math.floor(lo.length / 2); continue; }
            bo(lo); continue;
          }
          xm.loi = st === 404 ? 'Máy chủ chưa có xác minh TikTok — cần triển khai phần website.' : error.message || 'Chưa gửi được mã xác minh.';
          xm.lanLoi++; xm.choDen = this.now() + Math.min(CHO_TOI_DA, GUI_MS * 2 ** Math.min(5, xm.lanLoi));
          return;
        }
        if (this.who() !== owner) return;
        bo(lo);
        const luc = this.now();
        for (const x of lo) this.xmDaGui.set(x.tiktokId + '|' + x.ma, luc);
        const n = Math.max(0, Math.floor(Number(kq?.xacMinh) || 0));
        xm.daGui += lo.length; xm.daXacMinh += n; xm.loi = ''; xm.lanLoi = 0; xm.choDen = 0; xm.luc = luc;
        xm.loLon = Math.min(XM_LO_TOI_DA, Math.max(1, xm.loLon) * 2);
        // Web chỉ trả số lượng, không nói ai — lô một người (thường gặp) thì biết chắc là người đó.
        if (n > 0 && lo.length === 1) xm.ganDay = [{ id: lo[0].tiktokId, luc }, ...xm.ganDay].slice(0, 5);
      }
    } finally { xm.dangGui = false; if (doi) this.henLuu(); this.emit('change'); }
  }

  coNguoiXem() { this.alive(); return this.viewers.size > 0 || !!this.coLopPhuKhac(); }
  async hoiTrangThai({ ep = false } = {}) {
    if (this.closed || this.dangHoi) return;
    this.syncIdentity();
    if (!this.identity || !this.local.batTro || !this.daMua()) return;
    if (!ep && (!this.coNguoiXem() || this.now() - this.hoiLuc < this.hoiMs)) return;
    const owner = this.identity; this.dangHoi = true; this.hoiLuc = this.now();
    try {
      const tt = lamSachTrangThai(await this.cloud.chua('/trang-thai'));
      if (this.who() !== owner) return;
      if (!tt) throw new Error('Máy chủ trả trạng thái chùa không hợp lệ.');
      this.nhanTrangThai(tt); this.loiHoi = '';
    } catch (error) {
      if (this.who() === owner) this.loiHoi = error.status === 404 ? 'Máy chủ chưa có Chùa Công Đức — cần triển khai phần website.' : error.message || 'Chưa hỏi được bảng công đức.';
    } finally { this.dangHoi = false; this.emit('change'); }
  }
  // ---- Thanh Top 50 chùa (08-11-2026, chủ) ----
  // Bảng xếp hạng CÁC CHÙA của mùa (cùng số dải Top 50 trên trang donate bộ Chùa): hỏi web mỗi phút khi có lớp phủ
  // mở và thanh không ẩn. Web đệm 60 giây nên hỏi dày hơn cũng vô ích. Ảnh: <web>/api/chua/anh/<slug> (lớp phủ tự tải).
  async hoiTop50({ ep = false } = {}) {
    if (this.closed || this.dangHoiTop) return;
    this.syncIdentity();
    if (!this.identity || !this.local.batTro || !this.daMua()) return;
    const an = lamSachKhung(this.local.khung).top50.an, coXemTruoc = [...this.viewers.values()].some(v => v.preview);
    if ((an && !coXemTruoc) || !this.viewers.size) return;   // thanh ẩn và không có khung xem trước: không hỏi (ep chỉ bỏ qua nhịp 1 phút)
    if (!ep && this.now() - (this.top50Luc || 0) < TOP50_MS) return;
    const owner = this.identity; this.dangHoiTop = true; this.top50Luc = this.now();
    try {
      const top = lamSachTop50(await this.cloud.chua('/bxh'));
      if (this.who() !== owner || !top) return;
      const doi = JSON.stringify(top) !== JSON.stringify(this.top50);
      this.top50 = top; this.loiTop50 = '';
      if (doi) this.broadcast();
    } catch (error) {
      if (this.who() === owner) this.loiTop50 = error.status === 404 ? 'Máy chủ chưa có Top 50 chùa cho app — cần triển khai phần website.' : error.message || 'Chưa hỏi được Top 50 chùa.';
    } finally { this.dangHoiTop = false; }
  }
  top50View() {
    if (!this.top50) return null;
    const goc = String(this.cloud.status?.()?.baseUrl || 'https://TODO-GumballZ-domain').replace(/\/+$/, '');
    // Chùa của chính Idol (10-11-2026, chủ: "highlight chùa của người đó"): theo slug trang donate; chưa biết slug
    // thì theo tên chùa, chỉ khi tên đó không trùng chùa nào khác trong dải.
    let toi = String(this.slugCuaToi?.() || '').toLowerCase();
    if (!toi) {
      const ten = String(this.trangThai?.tenChua || '').trim().toLowerCase();
      const trung = ten ? this.top50.ds.filter(c => String(c.ten).trim().toLowerCase() === ten) : [];
      if (trung.length === 1) toi = trung[0].slug;
    }
    return { mua: this.top50.mua, ds: this.top50.ds.map(c => ({ ...c, cuaToi: !!toi && c.slug === toi, anh: c.anh ? `${goc}/api/chua/anh/${encodeURIComponent(c.slug)}` : null })) };
  }
  nhanTrangThai(tt) {
    if (tt.cheDo && tt.cheDo !== this.local.cheDo) { this.local.cheDo = tt.cheDo; this.henLuu(); }
    // Giữ bản mới nhất xuống đĩa (gộp nhịp ghi) — xem syncIdentity.
    if (!this.local.ttCu || this.now() - (Number(this.local.ttCu.luc) || 0) > 60000) { this.local.ttCu = { luc: this.now(), tt }; this.henLuu(); }
    // Lâu không hỏi (đóng hết lớp phủ một lúc): những gì đổi trong lúc đó không phát bù — coi như lần đầu.
    const truoc = this.hoiXongLuc && this.now() - this.hoiXongLuc <= QUEN_SAU ? this.truoc : null;
    const suKien = soSanh(truoc, tt);
    const bxhDoi = JSON.stringify(this.trangThai?.bxh) !== JSON.stringify(tt.bxh);
    this.truoc = tt; this.trangThai = tt; this.hoiXongLuc = this.now();
    this.broadcast();
    for (const su of suKien) this.phat(su);
    if (bxhDoi) this.emit('bxh');
    return suKien;
  }
  // im: không phát sự kiện 'hieu-ung' ra ngoài (nghi lễ theo quà — nhiều, chỉ lớp phủ cần).
  phat(su, { im = false, chiXemTruoc = false } = {}) {
    const id = 'hu-' + randomUUID();
    this.alive();
    for (const [vid, viewer] of this.viewers) { if (chiXemTruoc && !viewer.preview) continue; try { viewer.sendHieuUng({ ...su, id, amThanh: !viewer.preview && vid === this.outputId }); } catch {} }
    if (!im) this.emit('hieu-ung', su);
  }
  // Thả tim (sự kiện "like") → mõ gõ "+N công đức" kèm avatar trên lớp phủ. Chỉ đẩy vào RAM, không bao giờ ném lỗi.
  nhanTim(evt) {
    if (this.closed || !this.dangChay() || lamSachKhung(this.local.khung).moGo.an || !this.viewers.size) return;
    const m = evt?.meta || {}, so = Math.max(1, Math.min(999, Math.floor(Number(m.likeCount) || 1)));
    const ten = chu(evt?.user, 30) || 'Thí chủ', khoa = m.userId ? 'u:' + m.userId : 't:' + ten;
    const avatar = typeof m.avatar === 'string' && /^https?:\/\//.test(m.avatar) ? m.avatar.slice(0, 600) : null;
    this.tim ||= new Map();
    const cu = this.tim.get(khoa);
    if (cu) cu.so += so; else { this.tim.set(khoa, { ten, avatar, so }); while (this.tim.size > TIM_HANG_TOI_DA) this.tim.delete(this.tim.keys().next().value); }
    if (!this.timHen) this.timHen = setTimeout(() => this.xaTim(), TIM_NHIP_MS);
    this.demChuoi(khoa, ten, avatar, so);
  }
  demChuoi(khoa, ten, avatar, so, bayGio = Date.now()) {
    this.chuoi ||= new Map();
    for (const [k, c] of this.chuoi) if (bayGio - c.luc > CHUOI_NGAT_MS) this.chuoi.delete(k);
    const c = this.chuoi.get(khoa) || { ten, avatar, chuoi: 0, luc: 0 };
    c.chuoi += so; c.luc = bayGio; c.ten = ten; if (avatar) c.avatar = avatar;
    this.chuoi.delete(khoa); this.chuoi.set(khoa, c);
    while (this.chuoi.size > TIM_HANG_TOI_DA) this.chuoi.delete(this.chuoi.keys().next().value);
    if (c.chuoi >= COMBO_TU && !this.comboHen) {
      const cho = Math.max(0, COMBO_NHIP_MS - (bayGio - (this.comboLuc || 0)));
      this.comboHen = setTimeout(() => this.xaCombo(), cho); this.comboHen.unref?.();
    }
  }
  // Phát thẻ combo của người đang có chuỗi dài nhất (đang tap). Lớp phủ giữ thẻ, cập nhật số, tự tắt khi ngưng.
  xaCombo() {
    this.comboHen = null; this.comboLuc = Date.now();
    if (this.closed || !this.chuoi?.size) return;
    let tot = null, khoaTot = null;
    for (const [k, c] of this.chuoi) if (Date.now() - c.luc <= CHUOI_NGAT_MS && (!tot || c.chuoi > tot.chuoi)) { tot = c; khoaTot = k; }
    if (!tot || tot.chuoi < COMBO_TU) return;
    const tong = this.bangTim().top.find(v => v.ten === tot.ten)?.tim || 0;
    this.phat({ loai: 'combo-mo', live: true, khoa: khoaTot, ten: tot.ten, avatar: tot.avatar, chuoi: tot.chuoi, tong, ngatMs: CHUOI_NGAT_MS }, { im: true });
  }
  // Combo thả tim (07-11-2026, chủ): BXH thả tim báo một người vừa thả liên tục thành chuỗi (thẻ "Vua Tap Tap") → lớp phủ
  // chùa hiện thẻ combo gõ mõ trước khung mõ: ai, gõ liên tục bao nhiêu cái, ×N. Không cộng KC.
  // 08-11-2026: thay bằng combo trực tiếp (demChuoi / xaCombo) — thẻ hiện ngay trong lúc tap; hàm này giữ để nút cũ không lỗi.
  nhanComboTim() {}
  xaTim() {
    this.timHen = null;
    if (!this.tim?.size) return;
    for (const [khoa, t] of [...this.tim].slice(0, TIM_MOI_NHIP)) { this.tim.delete(khoa); this.goMo(t); }
    if (this.tim.size) this.timHen = setTimeout(() => this.xaTim(), TIM_NHIP_MS);
  }
  goMo(t) {
    this.alive();
    const tieng = lamSachKhung(this.local.khung).moGo.tieng;
    for (const [vid, viewer] of this.viewers) { try { viewer.sendGoMo?.({ ...t, amThanh: tieng && !viewer.preview && vid === this.outputId }); } catch {} }
  }
  // Nút "Thử lên danh hiệu" / "Thử nâng cấp chùa" / "Thử gõ mõ": chỉ phát lên lớp phủ, không qua web, không đổi điểm.
  // chiXemTruoc (10-11-2026): kéo cỡ một hiệu ứng ở trang Chùa xong là tự chạy thử CHỈ trong khung xem trước —
  // không bắn lên nguồn OBS (có thể đang live).
  thu(loai, { chiXemTruoc = false } = {}) {
    this.syncIdentity();
    const phat = (su, o = {}) => this.phat(su, chiXemTruoc ? { ...o, im: true, chiXemTruoc: true } : o);
    // Gõ mõ thử: một tràng 6 nhịp của vài người mẫu (giống phòng đang thả tim).
    if (loai === 'go-mo') {
      const ten = ['Minh Anh', 'bé.mây.123', 'Hoàng Long', 'kem.dau'];
      for (let i = 0; i < 6; i++) { const t = setTimeout(() => this.goMo({ ten: ten[i % 4], avatar: null, so: i === 4 ? 15 : 1, thu: true }), i * 260); t.unref?.(); }
      return this.state();
    }
    // Thử Tạo Nghiệp: bốn bậc lần lượt (5 / 50 / 500 / 3.000 xu) — chỉ hiệu ứng, KHÔNG trừ xu thật của buổi.
    if (loai === 'tao-nghiep') {
      // Buổi còn ít xu thì giả như chùa đang ở Tháp chuông (4.600 xu) để thấy thanh tụt và lần cuối làm sập một phần.
      let xu0 = (this.local.buoi.xu || 0) >= 600 ? this.local.buoi.xu : 4600;
      [[5, 'Bảo Ngọc'], [50, 'Gia Huy'], [500, 'Thu Hà'], [3000, 'Hoàng Long']].forEach(([xu, ten], i) => {
        const truoc = xu0, con = Math.max(0, truoc - xu); xu0 = con;
        const t = setTimeout(() => phat({ ...this.goiNghiep(xu, ten, null, truoc, con), thu: true }, { im: true }), i * 2600);
        t.unref?.();
      });
      return this.state();
    }
    if (loai === 'cong-trinh') {
      this.thuCt = ((this.thuCt || 0) % 6) + 1;
      phat({ loai: 'cong-trinh', chiSo: this.thuCt, ten: CONG_TRINH[this.thuCt].ten, nguoi: 'Người xem thử', xu: CONG_TRINH[this.thuCt].xu, thu: true }, { im: true });
      return this.state();
    }
    if (loai === 'loi-hua') {
      const i = 2, loi = this.local.loiHua?.[i] || 'Hát một bài theo yêu cầu';
      phat({ loai: 'cong-trinh', chiSo: i, ten: CONG_TRINH[i].ten, nguoi: 'Người xem thử', xu: CONG_TRINH[i].xu, loiHua: loi, thu: true }, { im: true });
      return this.state();
    }
    if (loai === 'xong-hua') { phat({ loai: 'xong-hua', loi: this.local.loiHua?.[2] || 'Hát một bài theo yêu cầu', nguoi: 'Người xem thử', thu: true }, { im: true }); return this.state(); }
    if (loai === 'combo-mo') { phat({ loai: 'combo-mo', ten: 'Minh Anh', avatar: null, chuoi: 150, boi: 3, tong: 1234, thu: true }, { im: true }); return this.state(); }
    if (loai === 'xin-xam') { phat(queXam({ ten: 'Người xem thử', avatar: null, thu: true }), { im: true }); return this.state(); }
    if (loai === 'den') {
      const MAU = [['Bảo Ngọc', 'follow', ''], ['Gia Huy', 'share', ''], ['Thu Hà', 'cau-an', 'Cả nhà mạnh khoẻ, thi đỗ nha'], ['Minh Anh', 'cau-an', 'Idol live vui, người xem đông']];
      MAU.forEach(([ten, nguon, loi], i) => { const t = setTimeout(() => phat({ loai: 'den', ten, avatar: null, nguon, loi: loi || null, thu: true }, { im: true }), i * 1200); t.unref?.(); });
      return this.state();
    }
    // Dâng quà thử: bốn bậc nghi lễ lần lượt (Rose → Vũ trụ), quà ≥ ngưỡng thì đọc như thật (giọng từ web).
    if (loai === 'nghi-le') {
      const MAU = [['Bảo Ngọc', 'Rose', 1, 1], ['Gia Huy', 'Hoa tulip', 5, 10], ['Thu Hà', 'Nhẫn kim cương', 1, 300], ['Hoàng Long', 'Vũ trụ', 1, 34999]];
      MAU.forEach(([ten, qua, so, xu], i) => { const t = setTimeout(() => phat({ loai: 'nghi-le', bac: bacNghiLe(xu), ten, xu, qua, so, anh: null, avatar: null, doc: this.local.docTu > 0 && xu >= this.local.docTu, thu: true }, { im: true }), i * 1800); t.unref?.(); });
      return this.state();
    }
    const tt = this.trangThai;
    const danhHieu = tt?.cauHinh?.danhHieu || DANH_HIEU;
    this.thuLan = ((this.thuLan || 0) % 7) + 1;
    const su = loai === 'nang-cap'
      ? (() => { const chiSo = Math.min(DU_AN.length - 1, (tt?.duAn.chiSo ?? ((this.thuLan - 1) % 6)) + 1); return { loai: 'nang-cap', tenChua: tt?.tenChua || 'Chùa của bạn', chiSo, ten: (tt?.cauHinh?.duAn || DU_AN)[chiSo].ten, kc: (tt?.cauHinh?.duAn || DU_AN)[chiSo].kc, thu: true }; })()
      : { loai: 'danh-hieu', ten: 'Người xem thử', hang: this.thuLan, danhHieu: danhHieu[this.thuLan - 1], nguoi: 'tiktok', kc: 1000 * (8 - this.thuLan), thu: true };
    phat(su);
    return { ...this.state(), thu: su };
  }
  controls({ batTro, khung, amLuong, coHieuUng, cheDo, docTu, nghiLe, xinXam, denHoa, buoiMoi, anhNguon, anhRieng, tenChua, nghiep, loiHua } = {}) {
    this.syncIdentity();
    if (!this.identity) throw new Error('Đăng nhập tài khoản GumballZ để dùng Chùa Công Đức.');
    // cheDo: trang chùa đã lưu lên web (/api/donate/config) rồi báo app — sửa luôn bản trạng thái đang giữ cho khỏi chờ nhịp hỏi.
    if (cheDo !== undefined) { if (!CHE_DO.includes(cheDo)) throw new Error('Chế độ chơi không hợp lệ.'); this.local.cheDo = cheDo; if (this.trangThai) this.trangThai = { ...this.trangThai, cheDo, chay: cheDo === 'qua' || this.trangThai.boChua }; this.hoiLuc = 0; this.bi409 = false; this.choDen = 0; }
    if (docTu !== undefined) { if (!DOC_TU.includes(docTu)) throw new Error('Ngưỡng đọc quà không hợp lệ.'); this.local.docTu = docTu; }
    if (nghiLe !== undefined) { if (typeof nghiLe !== 'boolean') throw new Error('Lựa chọn nghi lễ không hợp lệ.'); this.local.nghiLe = nghiLe; }
    if (anhRieng !== undefined) { if (anhRieng !== null && (typeof anhRieng !== 'string' || anhRieng.length > ANH_TOI_DA || !ANH_RE.test(anhRieng))) throw new Error('Ảnh không hợp lệ hoặc quá lớn (tối đa ~180 KB).'); this.local.anhRieng = anhRieng; if (anhRieng && anhNguon === undefined) this.local.anhNguon = 'rieng'; }
    if (anhNguon !== undefined) { if (!ANH_NGUON.includes(anhNguon)) throw new Error('Nguồn ảnh không hợp lệ.'); this.local.anhNguon = anhNguon; }
    // Tên chùa vừa lưu lên web: sửa luôn bản trạng thái đang giữ để lớp phủ đổi ngay, khỏi chờ nhịp hỏi 10 giây.
    if (tenChua !== undefined) { const t = chu(String(tenChua || ''), 40); if (t && this.trangThai) this.trangThai = { ...this.trangThai, tenChua: t }; this.hoiLuc = 0; }
    if (nghiep !== undefined) { if (!nghiep || typeof nghiep !== 'object') throw new Error('Thiết lập Tạo Nghiệp không hợp lệ.'); const p = { ...nghiep };
      if (p.qua === undefined && (p.id !== undefined || p.ten !== undefined)) p.qua = [{ id: p.id, ten: p.ten }];   // gọi kiểu cũ: một quà
      delete p.id; delete p.ten;
      // Gọi kiểu cũ chỉ bật / tắt khoảng (chưa biết hình thức): khoảng bật = cả hai, tắt = theo quà.
      if (p.hinhThuc === undefined && p.khoang && typeof p.khoang.bat === 'boolean') p.hinhThuc = p.khoang.bat ? 'ca-hai' : 'qua';
      this.local.nghiep = lamSachNghiep({ ...this.local.nghiep, ...p }); }
    if (loiHua !== undefined) { if (!Array.isArray(loiHua)) throw new Error('Lời hứa không hợp lệ.'); this.local.loiHua = lamSachLoiHua(loiHua); }
    if (buoiMoi === true) this.local.buoi = { xu: 0, luc: this.now(), batDau: this.now(), dinh: 0, cho: [] };
    for (const [k, v] of [['xinXam', xinXam], ['denHoa', denHoa]]) if (v !== undefined) { if (typeof v !== 'boolean') throw new Error('Lựa chọn trò chơi không hợp lệ.'); this.local[k] = v; }
    if (coHieuUng !== undefined) { if (!coHieuUng || typeof coHieuUng !== 'object') throw new Error('Cỡ hiệu ứng không hợp lệ.'); this.local.coHieuUng = lamSachCoHu({ ...lamSachCoHu(this.local.coHieuUng), ...coHieuUng }); }
    if (amLuong !== undefined) { if (!amLuong || typeof amLuong !== 'object') throw new Error('Âm lượng không hợp lệ.'); this.local.amLuong = lamSachAm({ ...lamSachAm(this.local.amLuong), ...amLuong }); }
    if (batTro !== undefined) { if (typeof batTro !== 'boolean') throw new Error('Trạng thái trò không hợp lệ.'); this.local.batTro = batTro; if (batTro) this.hoiLuc = 0; }
    if (khung !== undefined) { if (!khung || typeof khung !== 'object') throw new Error('Vị trí khung không hợp lệ.'); const cu = lamSachKhung(this.local.khung); this.local.khung = lamSachKhung({ bang: { ...cu.bang, ...(khung.bang || {}) }, tienDo: { ...cu.tienDo, ...(khung.tienDo || {}) }, moGo: { ...cu.moGo, ...(khung.moGo || {}) }, ho: { ...cu.ho, ...(khung.ho || {}) }, congTrinh: { ...cu.congTrinh, ...(khung.congTrinh || {}) }, top50: { ...cu.top50, ...(khung.top50 || {}) } }); if (cu.top50.an && !this.local.khung.top50.an) this.hoiTop50({ ep: true }).catch(() => {}); }
    this.ban = true; this.luuNgay(); this.broadcast(); this.emit('bxh'); this.emit('su-phu', this.suPhu());
    return this.state();
  }
  // Dải Top của lớp phủ Donate khi bộ Chùa: điểm KC mùa thay cho tiền 30 ngày. null = không có (dùng dải cũ).
  topChoDonate() {
    if (!this.local.batTro || !this.trangThai || this.trangThai.boChua === false) return null;
    return this.trangThai.bxh.map(r => ({ name: r.ten, kc: r.kc, ...(r.chucVu ? { chucVu: r.chucVu } : {}), ...(r.loai === 'tiktok' ? { tiktok: true } : {}) }));
  }
  mauTopDonate(top) { return top.map(r => ({ ...r, kc: Math.floor((Number(r.amount) || 0) / MAU_KC_VND) })); }
  alive() {
    const cutoff = this.now() - RENDERER_TTL;
    for (const [id, v] of this.viewers) if (v.seenAt < cutoff) this.viewers.delete(id);
    const out = this.viewers.get(this.outputId);
    if (!out || out.preview) this.outputId = [...this.viewers].find(([, v]) => !v.preview)?.[0] || null;
    return this.outputId;
  }
  // Bảng vuông trên lớp phủ = Top THẢ TIM của buổi live (04-11-2026 tối, chủ: "bảng XH công đức tap tay"), 1 tim = 1 công
  // đức; số liệu mượn BXH thả tim có sẵn (server/like-leaderboard.js, index.js gắn topTim). Điểm KC của chùa vẫn ở dải Top donate.
  // 07-11-2026: layTim() trả nguyên trạng thái BXH thả tim {top[≤20], totalLikes, goal, progress}; bản cũ (mảng) vẫn nhận.
  bangTim() {
    try {
      const st = this.layTim?.(), ds = Array.isArray(st) ? st : Array.isArray(st?.top) ? st.top : [];
      const top = ds.slice(0, 20).map((v, i) => ({ id: chu(String(v.id ?? v.name ?? i), 60), ten: chu(v.name, 30) || 'Thí chủ',
        avatar: typeof v.avatar === 'string' && /^https?:\/\//.test(v.avatar) ? v.avatar.slice(0, 600) : null, tim: Math.max(0, Math.floor(Number(v.likes) || 0)), hang: i + 1 }));
      const so = x => Math.max(0, Math.floor(Number(x) || 0));
      return { top, tong: so(st?.totalLikes), mucTieu: so(st?.goal), tienDo: Math.max(0, Math.min(1, Number(st?.progress) || 0)) };
    } catch { return { top: [], tong: 0, mucTieu: 0, tienDo: 0 }; }
  }
  topTim() { return this.bangTim().top.slice(0, 10).map(({ ten, avatar, tim }) => ({ ten, avatar, tim })); }
  // Idol tự xác nhận ID TikTok của thí chủ quên bình luận mã (04-11-2026 khuya, chủ) — web kiểm thí chủ có ghi công đức ở
  // trang này; xong thì hỏi lại bảng để dòng TikTok + dòng thí chủ gộp làm một ngay.
  async choXacMinh() { this.syncIdentity(); const kq = await this.cloud.chua('/cho-xac-minh'); return { ds: Array.isArray(kq?.ds) ? kq.ds : [] }; }
  async xacNhan(donorId) {
    this.syncIdentity();
    if (!/^[a-z0-9]{10,40}$/i.test(donorId)) throw Object.assign(new Error('Thí chủ không hợp lệ.'), { status: 400 });
    const kq = await this.cloud.chua('/xac-nhan', { method: 'POST', body: { donorId } });
    await this.hoiTrangThai({ ep: true }).catch(() => {});
    return { ...kq, ...(await this.choXacMinh().catch(() => ({ ds: [] }))) };
  }
  // Giọng cảm ơn quà (lớp phủ hỏi): chỉ khi trò đang chạy; tham số làm sạch rồi mới chuyển lên web.
  async tiengQua(q = {}) {
    this.syncIdentity();
    if (!this.dangChay() && q.thu !== '1') throw Object.assign(new Error('Trò chơi chưa chạy.'), { status: 409 });
    const xu = soNguyen(q.xu, 0, 10000000), so = soNguyen(q.so, 1, 9999);
    if (xu < 1) throw Object.assign(new Error('Quà không hợp lệ.'), { status: 400 });
    const p = new URLSearchParams({ ten: chu(String(q.ten || ''), 40) || 'Ẩn danh', xu: String(xu), qua: chu(String(q.qua || ''), 40), so: String(so) });
    return this.cloud.chuaAmThanh('/tieng-qua?' + p);
  }
  goi() { return { batTro: this.local.batTro, daMua: this.daMua(), dangChay: this.dangChay(), cheDo: this.cheDo(), trangThai: this.trangThai, khung: lamSachKhung(this.local.khung), amLuong: lamSachAm(this.local.amLuong), coHieuUng: lamSachCoHu(this.local.coHieuUng), timDoi: this.dangTimDoi(), tim: this.topTim(), bangTim: this.bangTim(), congTrinh: congTrinhView(this.local.buoi), anh: this.anhView(), loiHua: this.loiHuaView(), top50: this.top50View() }; }
  // Bảng thả tim đổi: chỉ gửi khi top khác lần trước (BXH thả tim đã tự gom nhịp phát).
  doiTim() { const k = JSON.stringify(this.bangTim()); if (k === this.timKey) return; this.timKey = k; this.broadcast(); }
  // Lên cấp Tim đội đang diễn (04-11-2026, lần 4 — chủ: hiệu ứng trò chơi không chạy chồng lên). Trang OBS vào phòng báo
  // "tim-doi-dien" lúc bắt đầu / xong một lượt lên cấp; lớp phủ chùa nhận cờ timDoi trong gói trạng thái, giữ hiệu ứng
  // danh hiệu / nâng cấp và ẩn mõ tới khi xong. Trần TIM_DOI_TRAN_MS phòng trang OBS đóng giữa chừng không kịp báo xong.
  timDoiDien(id, dang) {
    this.timDoi ||= new Map();
    const truoc = this.dangTimDoi();
    if (dang) this.timDoi.set(id, this.now() + TIM_DOI_TRAN_MS); else this.timDoi.delete(id);
    if (truoc !== this.dangTimDoi() || dang) this.broadcast();
    clearTimeout(this.timDoiHen);
    if (this.timDoi.size) { this.timDoiHen = setTimeout(() => this.broadcast(), TIM_DOI_TRAN_MS + 50); this.timDoiHen.unref?.(); }
  }
  dangTimDoi() {
    if (!this.timDoi?.size) return false;
    const t = this.now(); for (const [k, het] of this.timDoi) if (het <= t) this.timDoi.delete(k);
    return this.timDoi.size > 0;
  }
  broadcast() {
    const goi = this.goi();
    for (const [, viewer] of this.viewers) { try { viewer.send(goi); } catch {} }
    this.emit('change');
  }
  state() {
    this.syncIdentity();
    return { loggedIn: !!this.identity, batTro: this.local.batTro, daMua: this.daMua(), boDonate: this.boHieuLuc(), dangChay: this.dangChay(), cheDo: this.cheDo(), docTu: this.local.docTu, nghiLe: this.local.nghiLe, docTuDs: DOC_TU, xinXam: this.local.xinXam, denHoa: this.local.denHoa, congTrinh: congTrinhView(this.local.buoi), congTrinhMoc: CONG_TRINH, anhNguon: this.local.anhNguon, coAnhRieng: !!this.local.anhRieng, anh: this.anhView(), nghiep: this.local.nghiep, loiHua: this.local.loiHua, hua: this.loiHuaView(),
      hangDoi: this.local.hangDoi.length, daGui: this.daGui, daBo: this.daBo, boLyDo: { ...this.boLyDo }, giu409: this.bi409, loLon: this.loLon,
      xacMinh: { cho: this.local.xacMinh.length, daGui: this.xm.daGui, daXacMinh: this.xm.daXacMinh, ganDay: this.xm.ganDay, luc: this.xm.luc, loi: this.xm.loi }, guiLuc: this.guiLuc, loiGui: this.loiGui, loiHoi: this.loiHoi,
      hoiLuc: this.hoiXongLuc || null, trangThai: this.trangThai, khung: lamSachKhung(this.local.khung), amLuong: lamSachAm(this.local.amLuong), coHieuUng: lamSachCoHu(this.local.coHieuUng), obs: !!this.alive(), duAnCoDinh: DU_AN, top50: this.top50 ? this.top50.ds.length : null, loiTop50: this.loiTop50 || '' };
  }
  register(id, { preview = false } = {}, send, sendHieuUng, sendGoMo) {
    this.syncIdentity();
    this.viewers.set(id, { preview: !!preview, seenAt: this.now(), send, sendHieuUng, sendGoMo });
    this.alive();
    try { send(this.goi()); } catch {}
    // Lớp phủ vừa mở mà chưa có số: hỏi ngay, không chờ nhịp 10 giây.
    if (!this.trangThai) this.hoiTrangThai({ ep: true }).catch(() => {});
    if (!this.top50) this.hoiTop50({ ep: true }).catch(() => {});
  }
  heartbeat(id) { const v = this.viewers.get(id); if (v) v.seenAt = this.now(); }
  unregister(id) { this.viewers.delete(id); this.alive(); }
  attachSocket(socket) {
    socket.on('chua-register', data => this.register(socket.id, { preview: data?.preview === true }, goi => socket.emit('chua-trang-thai', goi), su => socket.emit('chua-hieu-ung', su), t => socket.emit('chua-go-mo', t)));
    socket.on('chua-heartbeat', () => this.heartbeat(socket.id));
    socket.on('tim-doi-dien', d => this.timDoiDien(socket.id, d?.dang === true));
    socket.on('disconnect', () => { this.unregister(socket.id); if (this.timDoi?.has(socket.id)) this.timDoiDien(socket.id, false); });
  }
  close() { this.closed = true; clearTimeout(this.comboHen); clearTimeout(this.xamHen); clearTimeout(this.congTrinhHen); clearTimeout(this.timDoiHen); clearInterval(this.timerGui); clearInterval(this.timerHoi); clearTimeout(this.timHen); this.tim?.clear(); this.luuNgay(); this.viewers.clear(); }
}
module.exports = Chua;
// Hàm thuần cho test (tools/thu-chua.js).
Object.assign(module.exports, { xuCua, tiktokIdCua, soSanh, lamSachTrangThai, lamSachTop50, lamSachKhung, catChu, bacNghiLe, bacNghiep, lamSachNghiep, lamSachLoiHua, laXinXam, lamSachCoHu, CO_HIEU_UNG, capCongTrinh, CONG_TRINH, DU_AN, DANH_HIEU, LO_TOI_DA, MA_XM_RE, DOC_TU });
