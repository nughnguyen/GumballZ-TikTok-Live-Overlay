// Đọc thông tin một người xem từ khung tin TikTok (proto v3 của
// tiktok-live-connector) — dùng cho Hiệu ứng vào phòng (08-10-2026).
//
// Cấp của người xem không có trường riêng: nó nằm trong DANH SÁCH HUY HIỆU
// (`user.badgeList`), mỗi huy hiệu mang `sceneType`:
//   • 8  = USER_GRADE — cấp người dùng TikTok (cấp tặng quà, "Lv.25");
//   • 10 = FANS       — cấp tim đội / hội fan của chính phòng này.
// Số cấp ở `privilegeLogExtra.level` (chuỗi). Thư viện (bản legacy) cũng tính
// đúng như vậy cho `gifterLevel` / `teamMemberLevel`. Dự phòng khi huy hiệu
// vắng: `payGrade.level` và `fansClub.data.level` / `fansClubInfo.fansLevel`.
// Đọc thật lỏng (nhiều tên trường cũ / mới): TikTok đổi khung tin thì chỉ mất
// cấp — coi như 0 — chứ không làm hỏng cả sự kiện.

const so = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

// "Lv.25", "25", "LV 7"… -> số; không có số thì 0.
function soTrongChu(s) {
  const m = /(\d{1,3})/.exec(String(s || ""));
  return m ? so(m[1]) : 0;
}

function docCap(user) {
  let capTang = 0;
  let capTimDoi = 0;
  const ds = [].concat(user?.badgeList || [], user?.badges || []);
  for (const b of ds) {
    if (!b || typeof b !== "object") continue;
    const canh = Number(b.sceneType ?? b.badgeScene ?? b.badgeSceneType);
    const lv =
      so(b.privilegeLogExtra?.level) ||
      so(b.logExtra?.level) ||
      soTrongChu(b.combine?.str) ||
      soTrongChu(b.text?.defaultPattern) ||
      soTrongChu(b.str?.str);
    if (canh === 8 && lv > capTang) capTang = lv;
    if (canh === 10 && lv > capTimDoi) capTimDoi = lv;
  }
  if (!capTang) capTang = so(user?.payGrade?.level);
  if (!capTimDoi) capTimDoi = so(user?.fansClub?.data?.level) || so(user?.fansClubInfo?.fansLevel);
  return { capTang, capTimDoi };
}

// Tim đội (10-10-2026): cấp, điểm và ảnh huy hiệu do TikTok gửi.
//   • ảnh: huy hiệu sceneType 10 (combine.icon / image.image), dự phòng
//     fansClubInfo.badge, fansClub.data.badge.icons;
//   • điểm: fansClubInfo.fansScore — CHƯA thấy trong live thật, có thể TikTok
//     chỉ gửi cho chính chủ tài khoản; không có thì null (đừng hiện số 0).
// TikTok KHÔNG gửi ngưỡng điểm từng cấp, nên không có "tiến độ %" ở đây.
const urlAnh = (m) => (m && Array.isArray(m.urlList) && m.urlList.find((u) => /^https?:\/\//i.test(u))) || null;

function docTimDoi(user) {
  const { capTimDoi } = docCap(user);
  let anh = null;
  for (const b of [].concat(user?.badgeList || [], user?.badges || [])) {
    if (!b || Number(b.sceneType ?? b.badgeScene ?? b.badgeSceneType) !== 10) continue;
    anh = urlAnh(b.combine?.icon) || urlAnh(b.image?.image) || anh;
    if (anh) break;
  }
  if (!anh) anh = urlAnh(user?.fansClubInfo?.badge);
  if (!anh) {
    const icons = user?.fansClub?.data?.badge?.icons || {};
    for (const k of Object.keys(icons)) if ((anh = urlAnh(icons[k]))) break;
  }
  const diem = so(user?.fansClubInfo?.fansScore) || null;
  return { cap: capTimDoi, diem, anh };
}

// Hộ vệ + Super Fan (17-10-2026): hiện chung bảng với tim đội.
//   • SUPER FAN (tên mới của "LIVE Subscription"): huy hiệu sceneType 4
//     (SUBSCRIBER) / 7 (NEW_SUBSCRIBER), hay ảnh huy hiệu ".../sub_..." — đúng
//     cách thư viện (legacy) tính `isSubscriber`. Dự phòng:
//     `subscribeInfo.isSubscribedToAnchor` (bool). Ảnh: `subscribeInfo.badge
//     .originImg` hay ảnh của chính huy hiệu.
//   • HỘ VỆ (guardian): proto 2.4.3 KHÔNG có trường / sceneType riêng, nhật ký
//     live thật tới 16-10 cũng chưa bắt được mẫu nào. Nhận theo chữ / ảnh huy
//     hiệu mang "guard", "hộ vệ", "守护" (badgeList + các danh sách icon), hay
//     dải vào phòng có khoá chữ "guard". Nhật ký tin lạ vẫn ghi mọi huy hiệu
//     lạ — có mẫu thật thì siết lại ở đây.
const LA_HO_VE = /guard|h[oộ][\s_-]?v[eệ]|守护|守護/i;
const LA_SUPER_FAN = /(^|[/_-])sub_|subscri|super_?fan/i;
const chuHuyHieu = (b) =>
  [b?.combine?.str, b?.combine?.text?.key, b?.combine?.text?.defaultPattern, b?.text?.key, b?.text?.defaultPattern, b?.str?.str, b?.combine?.icon?.uri, b?.image?.image?.uri, ...(b?.combine?.icon?.urlList || []), ...(b?.image?.image?.urlList || [])]
    .filter((s) => typeof s === "string" && s)
    .join(" ");
const anhHuyHieu = (b) => urlAnh(b?.combine?.icon) || urlAnh(b?.image?.image);
const LA_SUPER_FAN_TIM_DOI = (b) => {
  const nen = [b?.background?.stretchableBackgroundImage?.image?.uri, ...(b?.background?.stretchableBackgroundImage?.image?.urlList || [])].join(" ");
  const anh = [b?.combine?.icon?.uri, ...(b?.combine?.icon?.urlList || [])].join(" ");
  return /super_fans_badge/i.test(nen) || /(^|\/)fans_badge_icon_lv\d+_v4/i.test(anh);
};
const chuAnh = (m) => [m?.uri, ...(m?.urlList || [])].filter((s) => typeof s === "string").join(" ");

function docDanhHieu(user) {
  let hoVe = null;
  let superFan = null;
  for (const b of [].concat(user?.badgeList || [], user?.badges || [])) {
    if (!b || typeof b !== "object") continue;
    const canh = Number(b.sceneType ?? b.badgeScene ?? b.badgeSceneType);
    // SUPER FAN (29-11-2026, gói thật @tnyenthanh / @sky.angel.002, chủ xác nhận): TikTok nay không gửi huy hiệu đăng ký
    // riêng — Super Fan là huy hiệu TIM ĐỘI KIỂU MỚI (sceneType 10): ảnh `fans_badge_icon_lv<N>_v4` trên nền
    // `super_fans_badge_icon_stretchable_bg_lv<N>`; tim đội thường là `…_v2` / `webcast-va-fans_badge_icon…`. Cấp tim
    // đội vẫn đọc ở docCap như cũ.
    if (canh === 10 && !superFan && LA_SUPER_FAN_TIM_DOI(b)) superFan = { anh: anhHuyHieu(b) };
    if (canh === 8 || canh === 10) continue; // cấp TikTok / tim đội
    const chu = chuHuyHieu(b);
    if (!hoVe && LA_HO_VE.test(chu)) hoVe = { anh: anhHuyHieu(b) };
    else if (!superFan && (canh === 4 || canh === 7 || LA_SUPER_FAN.test(chu))) superFan = { anh: anhHuyHieu(b) };
  }
  if (!hoVe) {
    const icons = [].concat(user?.badgeImageList || [], user?.realTimeIcons || [], user?.newRealTimeIcons || [], user?.mediaBadgeImageList || []);
    const m = icons.find((x) => LA_HO_VE.test(chuAnh(x)));
    if (m) hoVe = { anh: urlAnh(m) };
  }
  const sub = user?.subscribeInfo;
  if (!superFan && sub?.isSubscribedToAnchor) superFan = { anh: null };
  if (superFan && !superFan.anh) superFan.anh = urlAnh(sub?.badge?.originImg) || urlAnh(sub?.badge?.previewImg);
  return { hoVe, superFan };
}

function anhDaiDien(user) {
  return (
    user?.avatarThumb?.urlList?.[0] ||
    user?.avatarMedium?.urlList?.[0] ||
    user?.avatarLarge?.urlList?.[0] ||
    null
  );
}

// Một người xem vừa vào phòng -> dữ liệu gọn cho server/vao-phong.js.
function docNguoiXem(user) {
  const { capTang, capTimDoi } = docCap(user);
  const id = String(user?.displayId || user?.uniqueId || "").replace(/^@/, "");
  return {
    ten: user?.nickname || id || "Ai đó",
    id, // @tên TikTok, không có "@"
    userId: user?.id ? String(user.id) : user?.idStr ? String(user.idStr) : null,
    avatar: anhDaiDien(user),
    capTang,
    capTimDoi,
    timDoi: docTimDoi(user),
    tenDoi: docTenDoi(user),
    ...docDanhHieu(user),
    // Chế độ ẩn danh "Enigma" (27-11-2026, mẫu tin thật): TikTok thay @ID + tên bằng "Enigma 230802" và bỏ huy hiệu
    // cấp → luật @ID / tim đội của người đó không thể khớp. Đánh dấu để trang cài ghi rõ thay vì tưởng app hỏng.
    anDanh: Boolean(user?.enigmaInfo?.isEnigmaMaskOn),
  };
}

// Tên tim đội của phòng (24-10-2026): chữ in trên huy hiệu tim đội (sceneType
// 10, `combine.str` — nhật ký live thật 10-10 ghi "Tikk" ở mọi người), dự phòng
// `fansClub.data.clubName`. Không có thì "" — trang OBS tự dùng tên mặc định.
function docTenDoi(user) {
  for (const b of [].concat(user?.badgeList || [], user?.badges || [])) {
    if (!b || Number(b.sceneType ?? b.badgeScene ?? b.badgeSceneType) !== 10) continue;
    const s = String(b.combine?.str || "").trim();
    // Chữ chỉ có số ("12", "Lv.12") là cấp chứ không phải tên.
    if (s && !/^(lv\.?\s*)?\d+$/i.test(s)) return s.slice(0, 40);
  }
  return String(user?.fansClub?.data?.clubName || user?.fansClubInfo?.clubName || "").trim().slice(0, 40);
}

// Lên cấp tim đội (24-10-2026). TikTok báo bằng dải BarrageMessage loại 10
// (BARRAGE_TYPE_FANS_LEVEL_UPGRADE), cấp MỚI ở `fansLevelParam.currentGrade`;
// cấp cũ không có trong tin. Live thật tới 22-10 CHƯA bắt được mẫu nào (nhật ký
// tin lạ không có loại 10), nên nhận thêm mọi dải có khoá chữ mang nghĩa "tim
// đội + lên cấp" — cùng cách đã cứu dải vào phòng loại 100. Cấp lấy theo thứ
// tự: fansLevelParam › số trong chữ của dải › huy hiệu tim đội của người đó.
// Trả { nx, capMoi } hay null.
const BARRAGE_LEN_CAP_TIM_DOI = 10;
const LA_KHOA_LEN_CAP = (k) => /fans?_?(club|level|team)|fansclub|tim_?doi/i.test(k) && /upgrade|level_?up|lv_?up|levelup|promot/i.test(k);
function docLenCapTimDoi(data) {
  const loai = Number(data?.msgType);
  const khoa = khoaDai(data);
  if (loai !== BARRAGE_LEN_CAP_TIM_DOI && !LA_KHOA_LEN_CAP(khoa)) return null;
  const trongChu = (t) => (t?.pieces || []).map((p) => p?.userValue?.user).find((u) => u && (u.id || u.nickname));
  const user = data.fansLevelParam?.user || data.user || trongChu(data.content) || trongChu(data.commonBarrageContent);
  if (!user) return null;
  const nx = docNguoiXem(user);
  const soChu = (t) => (t?.pieces || []).map((p) => soTrongChu(p?.stringValue)).find((n) => n > 0) || 0;
  const capMoi = so(data.fansLevelParam?.currentGrade) || soChu(data.content) || soChu(data.commonBarrageContent) || nx.capTimDoi;
  if (!capMoi) return null;
  nx.capTimDoi = capMoi;
  nx.timDoi = { ...nx.timDoi, cap: capMoi };
  return { nx, capMoi };
}

// Người vào phòng CÓ HIỆU ỨNG (12-10-2026). TikTok không gửi họ bằng
// WebcastMemberMessage như người thường mà bằng dải thông báo
// WebcastBarrageMessage, msgType:
//   • 11 FANS_LEVEL_ENTRANCE              — thành viên tim đội cấp cao vào phòng
//     (fansLevelParam.currentGrade = cấp tim đội);
//   •  9 GRADE_USER_ENTRANCE_NOTIFICATION — người cấp TikTok cao vào phòng
//     (userGradeParam.currentGrade = cấp TikTok).
// Thiếu đường này thì ai tim đội ~25 trở lên vào phòng app không hề biết —
// nhật ký thật chưa từng ghi được ai trên cấp 23, partner báo luật 25–50 im.
// Trả null nếu không phải dải vào phòng.
//
// 15-10-2026: chủ báo người có "hộ vệ" vào phòng không nhận hiệu ứng. Live thật
// 12-10 đã thấy TikTok còn báo vào phòng bằng loại 100 (COMMON_BARRAGE, khoá
// "pm_mt_alp_join_animation_1New"), nên mọi dải có KHOÁ chữ mang nghĩa "vào
// phòng" (join / enter / entrance) cũng được nhận, loại nào cũng vậy.
const BARRAGE_VAO_TIM_DOI = 11;
const BARRAGE_VAO_CAP_CAO = 9;
const khoaDai = (data) => String(data?.content?.key || data?.commonBarrageContent?.key || "");
const LA_KHOA_VAO = (k) => /join|enter|entrance/i.test(k) && !/leave|exit/i.test(k);
function docVaoPhongDacBiet(data) {
  const loai = Number(data?.msgType);
  if (loai !== BARRAGE_VAO_TIM_DOI && loai !== BARRAGE_VAO_CAP_CAO && !LA_KHOA_VAO(khoaDai(data))) return null;
  const trongChu = (t) => (t?.pieces || []).map((p) => p?.userValue?.user).find((u) => u && (u.id || u.nickname));
  const user =
    data.user ||
    data.fansLevelParam?.user ||
    data.userGradeParam?.user ||
    trongChu(data.content) ||
    trongChu(data.commonBarrageContent);
  if (!user) return null;
  const nx = docNguoiXem(user);
  if (loai === BARRAGE_VAO_TIM_DOI) {
    const cap = so(data.fansLevelParam?.currentGrade);
    if (cap > nx.capTimDoi) {
      nx.capTimDoi = cap;
      nx.timDoi = { ...nx.timDoi, cap };
    }
  } else if (loai === BARRAGE_VAO_CAP_CAO) {
    const cap = so(data.userGradeParam?.currentGrade);
    if (cap > nx.capTang) nx.capTang = cap;
  }
  // Dải vào phòng riêng của hộ vệ / super fan (khoá chữ mang tên danh hiệu).
  const khoa = khoaDai(data);
  if (!nx.hoVe && LA_HO_VE.test(khoa)) nx.hoVe = { anh: null };
  if (!nx.superFan && /super_?fan|subscri/i.test(khoa)) nx.superFan = { anh: null };
  return nx;
}

// Chữ của một bình luận TikTok (WebcastChatMessage) — 10-11-2026, chủ: "sao mọi người cmt xin xăm vẫn không được".
//
// tiktok-live-connector 2.x giải mã bằng giao thức v3: chữ nằm ở `content`. Giao thức v1 cũ (và tài liệu cũ của thư
// viện) gọi nó là `comment`. App từng chỉ đọc `data.comment` → MỌI bình luận thật đều ra chuỗi rỗng và bị bỏ ngay ở
// browser-connection, chưa bao giờ tới Chùa: xin xăm, cầu an, mã xác minh GBZ1234 đều chết từ đầu. Giả lập
// (/api/gia-lap/su-kien) đẩy thẳng {text} nên không bắt được lỗi này — tools/thu-binh-luan.js giải mã khung thật.
function chuBinhLuan(data) {
  for (const v of [data?.content, data?.comment]) if (typeof v === "string" && v) return v;
  return "";
}

module.exports = { chuBinhLuan, docCap, docNguoiXem, docTimDoi, docTenDoi, docDanhHieu, docVaoPhongDacBiet, docLenCapTimDoi, soTrongChu, khoaDai, LA_KHOA_VAO, LA_KHOA_LEN_CAP };
