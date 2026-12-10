const { triggerRules, overlayChannels, gifts, settings } = require("./models");
const obs = require("./obs");
const { parseRange, inRange } = require("./gift-range");
const { khopNguoiChoi } = require("./nguoi-choi");

// Tên gốc tiếng Anh của từng mã quà — 752 món, rút từ kho quà của máy chủ ngày
// 25-09-2026.
//
// Luật quà khớp bằng TÊN, mà tên TikTok trả về đi theo ngôn ngữ của trang LIVE:
// máy chủ thấy "Rose", máy khách để tiếng Việt thấy "Hoa hồng" cho cùng mã
// 5655. Một bộ luật mang từ máy này sang máy kia (cai-nhanh, sao lưu đám mây)
// vì thế im lặng không nổ. Mã quà thì không đổi theo ngôn ngữ, nên so theo mọi
// tên mà MÃ đó có thể mang: tên trong sự kiện, tên trong kho của máy này, và
// tên gốc ở đây.
const TEN_GOC = require("./ten-qua-goc.json");
// Tên tiếng Việt CHÍNH THỨC của TikTok (10-11-2026, chủ: "tên quà thay bằng tiếng Việt hết") — ten-qua-viet.json lấy
// từ /webcast/gift/list của TikTok với ngôn ngữ vi. App hiện tên này ở mọi bảng chọn quà và trong sự kiện, nhưng luật /
// thiết lập CŨ lưu tên tiếng Anh vẫn khớp: tenCuaQua() gom mọi tên của cùng MÃ.
const TEN_VIET = require("./ten-qua-viet.json");
const chuanTen = (ten) => String(ten ?? "").trim().toLowerCase();
const MA_THEO_TEN_GOC = new Map();
for (const [ma, ten] of [...Object.entries(TEN_GOC), ...Object.entries(TEN_VIET)]) {
  const k = chuanTen(ten);
  if (!MA_THEO_TEN_GOC.has(k)) MA_THEO_TEN_GOC.set(k, []);
  MA_THEO_TEN_GOC.get(k).push(ma);
}

// Mọi tên (đã chuẩn hoá) của món quà trong một sự kiện. Nhớ theo sự kiện: một
// sự kiện được hỏi lại cho từng luật.
const tenDaTra = new WeakMap();
function tenCuaQua(evt) {
  if (tenDaTra.has(evt)) return tenDaTra.get(evt);
  const ten = new Set([chuanTen(evt.value)]);
  const ma = evt.meta?.giftId;
  if (ma) {
    ten.add(chuanTen(gifts.get(ma)?.name));
    ten.add(chuanTen(TEN_GOC[ma]));
    ten.add(chuanTen(TEN_VIET[ma]));
  }
  ten.delete("");
  tenDaTra.set(evt, ten);
  return ten;
}

// Tra một món quà theo tên ghi trong luật — kể cả khi kho của máy này đã mang
// tên ở ngôn ngữ khác ("Rose" trong luật, "Hoa hồng" trong kho).
function timQuaTheoTen(ten) {
  const trongKho = gifts.findByName(ten);
  if (trongKho) return trongKho;
  for (const ma of MA_THEO_TEN_GOC.get(chuanTen(ten)) || []) {
    const qua = gifts.get(ma);
    if (qua) return qua;
  }
  return null;
}

// Fallback only, for when the overlay never reports "playback-ended" (lost
// connection, broken file). Real completion is always driven by the video's
// own "ended" event, whatever the video's actual length is — this just
// unblocks the queue if that event never arrives.
const SAFETY_TIMEOUT_MS = 10 * 60 * 1000;

// Lưới an toàn cho trường hợp KHÔNG có overlay nào đang nghe kênh.
//
// Mười phút ở trên là để phòng một overlay có mặt nhưng im lặng — nó vẫn sẽ báo
// độ dài thật ngay khi nạp xong metadata, nên trong thực tế lưới đó co lại còn
// vài giây và không ai thấy nó.
//
// Phòng trống thì khác hẳn: lệnh "play" bay vào chỗ không người, KHÔNG AI có
// thể báo gì về, và kênh nằm im đủ mười phút. Suốt quãng đó hàng đợi đứng bánh,
// mọi hiệu ứng sau đều không lên sóng, và dòng nhật ký của món quà đó sáng đèn
// "đang phát" cho một hiệu ứng chưa từng xuất hiện. Đúng là lỗi đã gặp: OBS đổi
// cảnh hoặc Browser Source vừa refresh đúng lúc quà về.
//
// Tám giây: đủ rộng để không cắt nhầm thứ gì, đủ hẹp để không ai kịp nhận ra.
const BLIND_TIMEOUT_MS = 8 * 1000;

// Phòng socket của LOA MÁY — cửa sổ ẩn mà app tự mở lúc khởi động
// (public/loa-may). Một ô âm thanh có channel_id = NULL nghĩa là nó kêu ở đây,
// tức ra thẳng loa của máy đang chạy app, chứ không đi qua Browser Source nào.
//
// Vì sao đó là đường mặc định từ 21-09-2026: tiếng đi qua overlay thì phải có
// đúng cái Browser Source đó đang mở trong OBS mới nghe thấy — cảnh khác là im,
// Browser Source tắt "hiển thị" là im, mà người dùng thì không hiểu vì sao.
// Loa máy thì lúc nào cũng có. Muốn đưa tiếng vào sóng thì bắt Desktop Audio
// (hoặc Application Audio Capture trỏ vào GumballZ Live) — một lần duy nhất.
const PHONG_LOA_MAY = "loa-may";

// Trần cho "lặp theo combo". Combo vài trăm cái là chuyện thường trên TikTok;
// không chặn thì một lần tặng có thể xếp hàng đủ cho cả tiếng đồng hồ.
const MAX_COMBO_REPEAT = 100; // 10-11-2026 (chủ): 20 → 100 lượt cho một lượt tặng combo

// KÊNH mà một luật thật sự bắn vào — và đây là phần dễ quên nhất khi so luật.
//
// Hai luật cùng quà nhưng bắn vào hai overlay khác nhau là hai LỚP khác nhau
// trong OBS — người dùng dựng hai lớp để cả hai cùng hiện, chứ không phải để
// chúng tranh nhau. Bỏ kênh ra khỏi phép so thì mỗi lần bốc chỉ một lớp được
// chạy, và lớp kia đứng im như hỏng.
//
// Luật không chọn kênh rơi về overlay hiệu ứng đầu tiên, nên phải quy về đúng
// id đó rồi mới so — nếu không, một luật để trống và một luật chọn tay cùng một
// overlay lại bị tính thành hai nhóm. Phải hỏi qua overlayChannels chứ không
// dùng thẳng rule.channel_id: kênh đó có thể ĐÃ BỊ XOÁ, và lúc phát thì
// enqueueDefault() cho rơi về overlay hiệu ứng đầu tiên. Lấy nguyên id đã chết
// thì phép so nói một đằng, clip chạy một nẻo.
function kenhCuaLuat(rule) {
  return (
    (rule.channel_id != null && overlayChannels.get(rule.channel_id)?.id) ||
    overlayChannels.getDefault()?.id ||
    0
  );
}

// Hai luật "hoà nhau" khi điều kiện kích hoạt của chúng KHÔNG phân biệt được:
// cùng loại sự kiện và cùng giá trị.
//
// CHỈ dùng cho follow / share / subscribe / mốc Like. Luật quà đi đường riêng —
// xem nhomLuatKhop() bên dưới — vì quà là chỗ duy nhất mà hai luật khác giá trị
// vẫn cùng khớp một sự kiện.
//
// Tên/mốc so không phân biệt hoa thường, vì người dùng gõ tay và "Hoa hồng" với
// "hoa hồng" là cùng một món.
function tieKeyOf(rule) {
  return `${lopCuaLuat(rule)}|${rule.event_type}|${String(rule.event_value || "").trim().toLowerCase()}`;
}

// "Lớp" mà một luật bắn vào — đơn vị để gom nhóm bốc thăm (08-11-2026).
//
// Luật VIDEO: theo overlay hiệu ứng (kenhCuaLuat) như trước.
// Luật ÂM THANH: mọi luật âm thanh chung MỘT lớp "loa", bất kể ô overlay trong form
// đang chọn gì — tiếng luôn ra loa máy, overlay chẳng liên quan. Trước đây channel_id
// cũ (form vẫn lưu ô overlay cho luật âm thanh) chia ba luật cùng quà thành ba nhóm
// → ba tiếng nổ CÙNG LÚC thay vì bốc một (khách báo 08-11). Và luật âm thanh không
// còn tranh suất với luật video: một quà có thể vừa chạy video vừa phát một tiếng.
// Luật CHUYỂN CẢNH OBS: lớp riêng, cùng lý do.
function lopCuaLuat(rule) {
  if (rule.hanh_dong === "am_thanh") return "am";
  if (rule.hanh_dong === "obs_canh") return "obs";
  return `v${kenhCuaLuat(rule)}`;
}

// Gom các luật khớp thành từng nhóm hoà.
//
// Luật có điều kiện KHÁC nhau mà cùng khớp thì vẫn chạy cả: hai mốc Like khác
// nhau cùng vượt qua trong một nhịp là hai cột mốc thật, không phải hoà. Hai
// luật ở hai overlay khác nhau cũng vậy — xem kenhCuaLuat().
function tieGroups(rules) {
  const groups = new Map();
  for (const rule of rules) {
    const key = tieKeyOf(rule);
    const group = groups.get(key);
    if (group) group.push(rule);
    else groups.set(key, [rule]);
  }
  return [...groups.values()];
}

// ---------------------------------------------------------------------------
// Luật quà: ai khớp cũng được, nhưng CHỈ MỐC CAO NHẤT được lên sóng
// ---------------------------------------------------------------------------
//
// Quà là chỗ duy nhất mà nhiều luật khác điều kiện vẫn cùng khớp một sự kiện:
// một combo 80 kim cương rơi trúng cả khoảng "1-100" lẫn khoảng "50-500", và
// trúng luôn luật "Bất kỳ quà nào". Trước đây cả ba cùng nổ, nối đuôi nhau
// trong hàng đợi — người tặng một món quà mà nhận về một tràng ba clip, trong
// đó hai clip là hiệu ứng của mốc thấp hơn hẳn thứ họ vừa bỏ tiền ra.
//
// Từ nay chỉ MỘT luật được chạy cho mỗi overlay: luật có mốc giá trị cao nhất.
// Luật thua coi như chưa từng nổ, nên nó KHÔNG bị tính thời gian nghỉ và lần
// sau vẫn đủ tư cách tham gia (xem chỗ markTriggered trong handleEvent).
//
// Ngẫu nhiên vẫn còn nguyên, chỉ lùi xuống một bậc: nhiều luật cùng đứng ở mốc
// cao nhất thì bốc thăm giữa chúng — đúng bằng tính năng "nhiều video thay
// phiên cho một mốc" mà người dùng đang dùng.

// Mốc kim cương THẤP NHẤT mà một luật quà chịu nổ. Ba loại luật, một thang đo:
//
//   • "Quà theo khoảng giá trị"  → cận dưới của khoảng   ("50-500" → 50)
//   • "Quà tặng" ghi tên món quà → giá kim cương món đó  ("Hoa hồng" → 1)
//   • "Quà tặng" để trống        → 0, vì nó nổ với bất cứ thứ gì
//
// Quy được về một con số nên "1000-4999" thắng "Bất kỳ quà nào", và luật gọi
// đúng tên quà thắng luật để trống, mà không cần ba nhánh so sánh riêng.
function mocCuaLuatQua(rule) {
  if (rule.event_type === "gift_range") {
    const range = parseRange(rule.event_value);
    return range ? range.min : 0;
  }
  const ten = String(rule.event_value || "").trim();
  if (!ten) return 0;
  const qua = timQuaTheoTen(ten);
  // Quà lạ chưa có trong kho quà vẫn hơn "bất kỳ quà nào" một bậc, vì nó có gọi
  // đúng tên một món. Kho quà tự đầy khi kết nối, nên đây chỉ là món TikTok vừa
  // thêm giữa buổi live.
  return qua?.diamond_count ?? 1;
}

// Cùng một mốc thì luật nào NHẮM HẸP HƠN được chạy. Hai bậc phân xử, theo đúng
// thứ tự này:
//
//   1. Gọi tên món quà (2) > khoảng giá trị (1) > bất kỳ quà nào (0).
//      Chỉ có ý nghĩa khi mốc bằng nhau, ví dụ luật "Hoa hồng" (1 kim cương)
//      đấu với khoảng "1-99": người viết hẳn tên món quà ra là người đang nói
//      về đúng món đó.
//
//   2. Khoảng nào NGẮN hơn thì thắng. Không có bậc này thì "1-99" và một khoảng
//      quét sạch kiểu "1-" (không giới hạn trên) sẽ hoà nhau và bốc thăm — mà
//      cái khoảng quét sạch vốn được dựng để hứng phần còn thừa, không phải để
//      tranh chỗ với từng mốc một.
function doHepCuaLuatQua(rule) {
  if (rule.event_type !== "gift_range") {
    return String(rule.event_value || "").trim() ? 2 : 0;
  }
  return 1;
}

// Trần của khoảng, quy về một số HỮU HẠN.
//
// "Không giới hạn trên" đọc ra Infinity, mà phép so bên dưới là phép trừ — và
// Infinity trừ Infinity ra NaN. Một cái NaN ở đó thì hai luật cùng mốc không
// còn bằng nhau nữa, bộ lọc gạt sạch cả nhóm, và sự kiện im lặng hoàn toàn.
// Lỗi này đã xảy ra thật khi chạy thử, nên đây không phải phòng xa.
function tranCuaLuatQua(rule) {
  if (rule.event_type !== "gift_range") return Number.MAX_SAFE_INTEGER;
  const tran = parseRange(rule.event_value)?.max;
  return Number.isFinite(tran) ? tran : Number.MAX_SAFE_INTEGER;
}

// Giữ lại đúng những luật đứng ở mốc cao nhất; số còn lại bị loại.
function locMocCaoNhat(rules) {
  // Chấm điểm MỘT lần rồi mới so: mocCuaLuatQua() có tra kho quà, gọi lại ba
  // lần cho mỗi luật là ba lần hỏi database cho cùng một câu trả lời.
  const chamDiem = (rule) => [
    mocCuaLuatQua(rule),
    doHepCuaLuatQua(rule),
    -tranCuaLuatQua(rule),
  ];
  const hon = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

  const daCham = rules.map((rule) => ({ rule, diem: chamDiem(rule) }));
  let diemTot = daCham[0].diem;
  for (const { diem } of daCham) if (hon(diem, diemTot) > 0) diemTot = diem;

  return daCham.filter(({ diem }) => hon(diem, diemTot) === 0).map(({ rule }) => rule);
}

// Tách luật quà ra khỏi phần còn lại, rồi lọc mốc cao nhất trong TỪNG overlay.
//
// Từng overlay một, không phải một lần cho tất cả: hai overlay là hai lớp trong
// OBS mà người dùng cố ý dựng để cùng hiện. Gộp chung thì lớp nào có mốc thấp
// hơn sẽ im lặng vĩnh viễn, và đó là lỗi nặng hơn hẳn lỗi đang sửa.
function nhomLuatKhop(rules) {
  const theoKenh = new Map();
  const conLai = [];

  for (const rule of rules) {
    if (rule.event_type !== "gift" && rule.event_type !== "gift_range") {
      conLai.push(rule);
      continue;
    }
    const kenh = lopCuaLuat(rule);
    const nhom = theoKenh.get(kenh);
    if (nhom) nhom.push(rule);
    else theoKenh.set(kenh, [rule]);
  }

  const groups = tieGroups(conLai);
  for (const nhom of theoKenh.values()) groups.push(locMocCaoNhat(nhom));
  return groups;
}

// Bốc một luật trong nhóm hoà.
//
// Bốc lại mỗi lần gọi, không nhớ lần trước. Xoay vòng đều tay nghe thì hay hơn,
// nhưng nó biến hai luật thành một cặp có thứ tự đoán được — mà cái người dùng
// muốn ở đây đúng là sự bất ngờ.
function pickFrom(group) {
  return group.length === 1 ? group[0] : group[Math.floor(Math.random() * group.length)];
}

const clampVolume = (value) => {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return 100;
  return Math.min(100, Math.max(0, n));
};

// Each overlay channel plays sequentially against its own queue, independent
// of every other channel — so a busy Stream Deck channel never blocks (or
// gets blocked by) the TikTok-trigger channel or another Deck channel.
class TriggerEngine {
  constructor(io) {
    this.io = io;
    this.channels = new Map(); // channelId -> { queue, playing, safetyTimer }
    // Chuỗi combo đang chạy (khoá = người tặng|mã quà|groupId) — xem buocCombo().
    this.combos = new Map();
    // Độ dài đã biết của từng video (ms), cho thanh thời gian của combo.
    this.doDaiVideo = new Map();
    this.likeFiredThresholds = new Set();

    // Every clip sent to an overlay gets a serial number. The overlay quotes it
    // back in "playback-ended" and "playback-duration", and a report quoting an
    // old number is dropped.
    //
    // Without it, a late report from the clip that was just cut short ends the
    // clip that replaced it and pulls the next item off the queue early — the
    // <video> element fires "error" when its src is torn down, which is exactly
    // what switching Stream Deck tiles does. On screen that reads as two
    // effects running into each other.
    this.playSeq = 0;

    // Số thứ tự của sự kiện TikTok. Nhật ký quà ở Bảng điều khiển dùng nó để nối
    // một dòng quà với đúng clip mà nó bắn ra — nếu không thì "quà này có hiệu
    // ứng chạy hay không" là câu hỏi không trả lời được, vì sự kiện và lượt phát
    // đi ra bằng hai đường socket khác nhau.
    this.eventSeq = 0;

    // Music / Sound Effect. `sounds` là slotId -> { playId, channelId,
    // safetyTimer } của những tiếng ĐANG kêu; nó cố tình không phải hàng đợi —
    // xem khối ở cuối file.
    this.sounds = new Map();
    this.soundSeq = 0;
    // Lượt âm thanh của luật còn chờ phát nối tiếp (lặp theo combo, 08-11-2026):
    // khoá âm (-id luật) -> { rule, force, con }.
    this.amLuatCho = new Map();

    // HAI công tắc khác nhau, đừng gộp:
    //
    //   effectsEnabled — cầu dao của cả hệ thống hiệu ứng tự động, nằm ngoài
    //     thanh bên. Tắt là quà/follow/share không bắn video nữa. Trạng thái
    //     này được ghi nhớ.
    //
    //   paused — nút Dừng trong Bảng điều khiển. Đóng băng đúng khoảnh khắc
    //     này: clip trên sóng đứng lại, hàng đợi giữ nguyên, bấm Chạy là đi
    //     tiếp. KHÔNG ghi nhớ: mở app lên bao giờ cũng ở trạng thái đang chạy.
    //
    // Trước đây hai thứ này dùng chung một biến, nên tắt cầu dao rồi bấm Dừng
    // thì Dừng không làm gì cả — trạng thái đã bằng nhau nên chẳng có gì đổi.
    this.effectsEnabled = (settings.get("effects_enabled") ?? "1") === "1";
    this.paused = false;
    // Chạy lần lượt trên MỌI overlay hiệu ứng (03-11-2026, chủ): bật thì overlay nào đang phát hiệu ứng
    // tự động là các overlay khác chờ, món xếp hàng trước chạy trước (xepLuc). Tắt (mặc định) = mỗi
    // overlay một hàng riêng, chạy song song như trước. Món bấm tay (manual) không bao giờ phải chờ.
    this.lanLuot = settings.get("hieu_ung_lan_luot") === "1";
    this.xepSeq = 0;

    // Âm lượng tổng, nhân vào âm lượng riêng của từng ô Deck và từng luật.
    this.masterVolume = clampVolume(settings.get("master_volume") ?? 100);
  }

  resetSession() {
    this.likeFiredThresholds.clear();
  }

  // Đánh dấu một sự kiện trước khi nó được phát ra cho các trang. Gọi ở đúng một
  // chỗ cho mỗi sự kiện, để bản gửi cho nhật ký và bản đưa vào luật kích hoạt
  // mang cùng một số.
  tagEvent(evt) {
    // Tin của một chuỗi combo mang CÙNG một số với tin đầu chuỗi: dòng nhật ký
    // (tạo ở tin chót) nối được với các clip đã chạy từ tin đầu.
    const chuoi = evt.meta?.chuoi && this.combos.get(evt.meta.chuoi);
    if (evt.eventId == null && chuoi) evt.eventId = chuoi.eventId;
    if (evt.eventId == null) evt.eventId = ++this.eventSeq;
    if (evt.type === "gift") this.decorateGift(evt);
    return evt;
  }

  // Ảnh quà và giá kim cương, tra từ kho quà đã thu thập được.
  //
  // Gắn ở đây chứ không ở nơi bắt sự kiện: kho quà nằm trong database, mà cả sự
  // kiện thật lẫn nút Test đều đi qua tagEvent() — nên một chỗ này là đủ cho cả
  // hai, và không có đường nào ra tới nhật ký mà thiếu ảnh.
  //
  // Không tra được thì để trống: nhật ký lùi về biểu tượng 🎁, còn ngưỡng xác
  // nhận khi xoá thì coi như không biết giá trị. Thà thiếu một cái ảnh hơn là
  // chặn cả sự kiện.
  decorateGift(evt) {
    const meta = (evt.meta = evt.meta || {});
    if (meta.giftImage !== undefined && meta.diamonds !== undefined) return;
    const gift =
      (meta.giftId && gifts.get(meta.giftId)) || (evt.value && timQuaTheoTen(evt.value));
    if (meta.giftImage === undefined) meta.giftImage = gift?.image_url ?? null;
    if (meta.diamonds === undefined) meta.diamonds = gift?.diamond_count ?? null;
  }

  // ---------- Công tắc chung ----------

  // Cầu dao của cả hệ thống hiệu ứng tự động.
  //
  // Tắt là từ giờ quà/follow/share không sinh ra hiệu ứng nào nữa. (Bản trước
  // cố tình không đụng thứ đang trên sóng — xem đoạn ĐỔI 08-11 ngay dưới.)
  //
  // ĐỔI 08-11-2026 (khách báo "tắt hiệu ứng tự động rồi mà video, nhạc vẫn chạy"):
  // tắt giờ CẮT LUÔN những gì hiệu ứng tự động đã sinh ra — clip đang chiếu +
  // hàng đợi ở các overlay hiệu ứng, và tiếng của luật âm thanh. Combo 20 lần
  // xếp sẵn 20 clip, tắt công tắc mà chúng vẫn lần lượt lên sóng thì từ phía
  // người dùng đúng là "tắt không ăn". Không đụng overlay Stream Deck và ô bàn
  // âm thanh (bấm tay).
  setEffectsEnabled(enabled) {
    this.effectsEnabled = Boolean(enabled);
    settings.set("effects_enabled", this.effectsEnabled ? "1" : "0");
    if (!this.effectsEnabled) {
      this.combos.clear();
      for (const channelId of this.moiKenh()) {
        if (this.isEffectChannel(channelId)) this.clearChannel(channelId);
      }
      this.dungTiengLuat();
    }
    this.io.emit("effects-state", { enabled: this.effectsEnabled });
    return this.effectsEnabled;
  }

  // Tiếng do LUẬT phát (khoá âm trong this.sounds — xem phatAmThanhLuat).
  // ruleId bỏ trống = mọi luật.
  dungTiengLuat(ruleId = null) {
    let co = false;
    for (const id of [...this.amLuatCho.keys()]) {
      if (ruleId == null || id === -Number(ruleId)) this.amLuatCho.delete(id);
    }
    for (const id of [...this.sounds.keys()]) {
      if (id >= 0) continue;
      if (ruleId != null && id !== -Number(ruleId)) continue;
      this.stopSound(id, { imLang: true, fadeMs: 150 });
      co = true;
    }
    if (co) this.broadcastSounds();
    return co;
  }

  // Một luật vừa bị TẮT hoặc XOÁ: bỏ mọi clip của nó còn xếp hàng, cắt clip của
  // nó đang trên sóng, tắt tiếng của nó (08-11-2026, cùng lý do như trên).
  boLuat(ruleId) {
    const id = Number(ruleId);
    if (!id) return false;
    let hit = false;
    for (const [channelId, state] of this.channels) {
      const dropped = [];
      state.queue = state.queue.filter((item) => {
        if (Number(item.ruleId) !== id) return true;
        dropped.push(item);
        return false;
      });
      for (const item of dropped) {
        this.announceStopped(channelId, item, null);
        hit = true;
      }
      if (state.playing && Number(state.currentItem?.ruleId) === id) {
        this.io.to(`overlay:${channelId}`).emit("stop");
        this.onPlaybackEnded(channelId, state.currentPlayId);
        hit = true;
      }
    }
    if (this.dungTiengLuat(id)) hit = true;
    if (hit) this.baoThoiGianQua();
    return hit;
  }

  // Dừng là CẮT, không phải đóng băng. Đổi ngày 19-09-2026 theo yêu cầu của chủ.
  //
  // Bấm Dừng: clip đang trên sóng biến mất NGAY, hàng đợi phía sau nằm im.
  // Bấm Chạy: hàng đợi chạy tiếp từ món kế tiếp.
  //
  // Bản trước đóng băng — clip đứng lại đúng khung hình đang chiếu và VẪN NẰM
  // trên sóng. Nhưng lý do người ta với tay bấm Dừng gần như luôn là "bỏ cái
  // đang hiện xuống đi"; đóng băng thì hình vẫn còn đó, chỉ là hết nhúc nhích,
  // nhìn từ phía người xem hệt như OBS bị treo.
  //
  // Hàng đợi được GIỮ chứ không xoá: Dừng là tạm ngưng, bấm Chạy phải đi tiếp
  // được. Muốn bỏ luôn mớ đang chờ thì dùng nút Xoá của nhật ký sự kiện — nó gọi
  // clearAll().
  //
  // Luôn phát lệnh xuống overlay, kể cả khi trạng thái không đổi: một Browser
  // Source vừa được nạp lại giữa chừng sẽ không biết gì về lần bấm trước, và
  // bấm Dừng lần nữa phải kéo được nó về đúng hàng.
  setPaused(paused) {
    this.paused = Boolean(paused);
    if (this.paused) this.cutAll();
    else this.resumeAll();
    this.io.emit("pause-state", { paused: this.paused });
    return this.paused;
  }

  // Dừng chỉ đụng tới lớp HIỆU ỨNG TỰ ĐỘNG.
  //
  // Video Stream Deck là lớp khác trong OBS và do người vận hành tự tay bấm —
  // nút Dừng nằm dưới tiêu đề "Hiệu ứng tự động" thì không có lý do gì nó lại
  // đóng băng luôn cái video vừa được bấm tay ở lớp trên.
  isEffectChannel(channelId) {
    return overlayChannels.get(channelId)?.kind !== "deck";
  }

  // Cắt sạch thứ đang trên sóng ở lớp hiệu ứng, GIỮ NGUYÊN hàng đợi.
  //
  // finishCurrent() dọn cả hẹn giờ an toàn và đổi playId, nên mọi báo cáo muộn
  // của clip vừa cắt (ended / error khi <video> bị gỡ src) đều rơi vào khoảng
  // trống và không kéo món kế tiếp ra sớm.
  //
  // Cố ý KHÔNG gọi processQueue() sau khi cắt. this.paused đã bật nên hàng đợi
  // phải đứng — mà processQueue có một ngoại lệ cho món do người dùng tự tay
  // bấm, và một clip nhảy lên sóng ngay sau cú bấm Dừng đúng là thứ vừa bị cấm.
  cutAll() {
    for (const channelId of this.moiKenh()) {
      if (!this.isEffectChannel(channelId)) continue;

      // Lệnh "stop" đi xuống TRƯỚC, và đi kể cả khi phía này tin rằng kênh đang
      // rỗng. Đúng lúc đó mới là lúc cần nó nhất: lưới an toàn nổ sớm, hoặc app
      // vừa khởi động lại, nên trên sóng vẫn còn clip trong khi ở đây không còn
      // dòng nào để tắt. Bấm Dừng mà hình vẫn chạy là kiểu hỏng không có đường
      // chữa — người vận hành đã dùng tới cái nút cuối cùng rồi.
      this.io.to(`overlay:${channelId}`).emit("stop");

      const state = this.getChannelState(channelId);
      if (!state.playing) continue;
      const playId = state.currentPlayId;
      const cut = this.finishCurrent(channelId);
      this.announceStopped(channelId, cut, playId);
    }
  }

  // Chạy tiếp. Sau cutAll() thì lớp hiệu ứng không còn gì đang phát, nên đường
  // thường đi là nhánh processQueue() phía dưới. Nhánh "đang phát" vẫn phải giữ:
  // món do người dùng tự tay bấm được phép lên sóng cả trong lúc đang dừng, nên
  // một clip như thế có thể đang chạy đúng lúc bấm Chạy.
  resumeAll() {
    for (const [channelId, state] of this.channels) {
      if (!this.isEffectChannel(channelId)) continue;
      if (state.playing) {
        this.io.to(`overlay:${channelId}`).emit("resume");
        // Dựng lại lưới an toàn. Không biết còn lại bao nhiêu giây nên đặt lại
        // từ đầu — nó chỉ là lưới đỡ cho trường hợp overlay không bao giờ báo
        // "đã hết", còn đường kết thúc thật vẫn là sự kiện của thẻ <video>.
        this.armSafetyTimer(channelId, state.currentPlayId);
      } else {
        this.processQueue(channelId);
      }
    }
  }

  setMasterVolume(value) {
    this.masterVolume = clampVolume(value);
    settings.set("master_volume", String(this.masterVolume));
    // Tới cả overlay đang phát dở: kéo thanh trượt phải nghe thấy đổi ngay,
    // chờ tới clip sau thì không ai chỉnh được âm lượng giữa buổi live.
    this.io.emit("master-volume", { volume: this.masterVolume });
    return this.masterVolume;
  }

  setLanLuot(bat) {
    this.lanLuot = Boolean(bat);
    settings.set("hieu_ung_lan_luot", this.lanLuot ? "1" : "0");
    this.io.emit("lan-luot-state", { lanLuot: this.lanLuot });
    // Vừa tắt: các overlay đang đứng chờ lượt thì chạy luôn, mỗi cái một hàng.
    if (!this.lanLuot) for (const id of [...this.channels.keys()]) this.processQueue(id);
    else this.chayLanLuot();
    return this.lanLuot;
  }

  // Chế độ lần lượt: còn overlay hiệu ứng nào đang phát món tự động thì thôi; không thì chọn món
  // xếp hàng SỚM NHẤT trong đầu hàng của mọi overlay hiệu ứng và cho nó lên sóng.
  chayLanLuot() {
    for (const [id, st] of this.channels) {
      if (st.playing && this.isEffectChannel(id) && !st.currentItem?.manual) return;
    }
    let chon = null;
    let som = Infinity;
    for (const [id, st] of this.channels) {
      if (!this.isEffectChannel(id) || st.playing || st.queue.length === 0) continue;
      const dau = st.queue[0];
      if (this.paused && !dau.manual) continue;
      const luc = dau.xepLuc ?? 0;
      if (luc < som) { som = luc; chon = id; }
    }
    if (chon != null) this.batDauPhat(chon);
  }

  getControls() {
    return {
      effectsEnabled: this.effectsEnabled,
      lanLuot: this.lanLuot,
      paused: this.paused,
      masterVolume: this.masterVolume,
    };
  }

  getChannelState(channelId) {
    if (!this.channels.has(channelId)) {
      this.channels.set(channelId, {
        queue: [],
        playing: false,
        safetyTimer: null,
        currentItem: null,
        currentPlayId: null,
      });
    }
    return this.channels.get(channelId);
  }

  // Quà COMBO chạy hiệu ứng ngay (28-09-2026, theo yêu cầu chủ).
  //
  // TikTok gửi một chuỗi tin cho một lần tặng liền tay: tin đầu (×1), các tin
  // giữa (số CỘNG DỒN ×2, ×3…) và tin chót (repeatEnd, tổng cuối). Trước đây
  // hiệu ứng chỉ nổ ở tin chót — tức vài giây SAU lần bấm cuối cùng. Giờ:
  //   • tin đầu / giữa chuỗi (buocCombo) chạy luật QUÀ ngay, và mỗi tin sau chỉ
  //     xếp thêm phần lặp còn thiếu cho luật "lặp theo combo";
  //   • tin chót (handleEvent) bù nốt phần lặp còn thiếu và chạy luật "quà theo
  //     giá trị" — luật đó so TỔNG giá trị, nên vẫn phải chờ tổng cuối.
  // Sổ this.combos nhớ mỗi chuỗi đã xếp bao nhiêu lần cho từng nhóm luật, để
  // không có lần nào bị chạy hai lần.
  buocCombo(evt) {
    if (!this.effectsEnabled) return;
    const khoa = evt.meta?.chuoi;
    if (!khoa) return;
    const bayGio = Date.now();
    // Chuỗi mồ côi (không bao giờ có tin chót): dọn sau một phút.
    for (const [k, c] of this.combos) if (bayGio - c.luc > 60_000) this.combos.delete(k);
    let c = this.combos.get(khoa);
    if (!c) {
      c = { eventId: evt.eventId, daXep: new Map(), luatDaChay: new Set(), luc: bayGio };
      this.combos.set(khoa, c);
    }
    c.luc = bayGio;
    this.chayLuat(evt, { combo: c, khoa, chiLuatQua: true });
  }

  // `force` dành cho nút Test ở trang quản trị: người dùng vừa tự tay bấm, nên
  // công tắc "tạm dừng sự kiện tự động" không phải là câu trả lời cho họ.
  handleEvent(evt, { force = false } = {}) {
    // Tạm dừng thì bỏ qua hẳn, không xếp vào hàng đợi — bật lại là chạy tiếp từ
    // sự kiện mới, chứ không xổ ra một tràng video của mười phút vừa rồi.
    if (!this.effectsEnabled && !force) return;
    // Tin chót của một chuỗi combo đã chạy hiệu ứng từ tin đầu: chỉ bù phần còn thiếu.
    const khoa = evt.meta?.chuoi || null;
    const combo = khoa ? this.combos.get(khoa) || null : null;
    if (combo) this.combos.delete(khoa);
    this.chayLuat(evt, { force, combo, khoa });
  }

  // Khớp luật cho một sự kiện rồi xếp hiệu ứng. `combo` (sổ của một chuỗi
  // combo) có thì mỗi nhóm luật chỉ được xếp thêm phần CHÊNH so với những gì
  // chuỗi đó đã xếp; `chiLuatQua` bỏ qua luật "quà theo giá trị" (tin giữa
  // chuỗi chưa có tổng giá trị cuối).
  chayLuat(evt, { force = false, combo = null, khoa = null, chiLuatQua = false } = {}) {
    const matchingRules = triggerRules
      .listEnabled()
      // "gift_range" is a second way of reacting to a gift rather than a second
      // kind of event, so a gift has to be offered to both sorts of rule.
      .filter(
        (rule) =>
          rule.event_type === evt.type ||
          (evt.type === "gift" && rule.event_type === "gift_range" && !chiLuatQua)
      );

    // Lọc trước, chọn sau. Luật đang trong thời gian nghỉ phải bị loại TRƯỚC khi
    // bốc thăm: nhóm hoà có một luật đang nghỉ thì luật còn lại phải được chạy,
    // chứ không phải bốc trúng luật đang nghỉ rồi cả nhóm im lặng. Luật vừa nổ
    // ở tin trước của CÙNG chuỗi combo thì không tính là đang nghỉ.
    const eligible = [];
    for (const rule of matchingRules) {
      if (!this.ruleMatches(rule, evt)) continue;
      if (this.isOnCooldown(rule) && !combo?.luatDaChay.has(rule.id)) continue;
      eligible.push(rule);
    }

    // Đã tính giờ nghỉ cho luật nào trong sự kiện này. Combo lặp 20 lần thì cũng
    // chỉ ghi một lần cho mỗi luật, không phải 20 lần ghi database.
    const marked = new Set();
    const kenhDoi = new Set();

    for (const group of nhomLuatKhop(eligible)) {
      // Số lần lặp lấy theo luật thắng vòng đầu. Trong một nhóm hoà, các luật
      // gần như luôn cùng cấu hình "lặp theo combo" — chúng vốn là mấy phiên bản
      // của cùng một tình huống.
      const first = pickFrom(group);
      const tong = this.repeatCountFor(first, evt);
      const khoaNhom = group.map((r) => r.id).sort((a, b) => a - b).join(",");
      const daXep = combo?.daXep.get(khoaNhom) || 0;
      const times = tong - daXep;
      if (times <= 0) continue;
      if (combo) combo.daXep.set(khoaNhom, tong);
      // Chuyển cảnh OBS / phát âm thanh KHÔNG lặp theo combo thì chỉ một lần
      // cho cả chuỗi. Có bật lặp (08-11-2026) thì đi tiếp với phần chênh.
      if (daXep > 0 && first.hanh_dong !== "video" && first.hanh_dong != null && !first.repeat_combo) continue;

      for (let i = 0; i < times; i += 1) {
        // Bốc lại ở MỖI lần lặp, không phải một lần cho cả combo.
        //
        // Tặng liền tay 5 cái mà bốc một lần thì ra 5 lần cùng một video — đúng
        // thứ trông như "chẳng random gì cả", vì lần duy nhất có ngẫu nhiên thì
        // người xem không thấy. Bốc từng lần mới ra một tràng khác nhau, đúng ý
        // "nhiều video thay phiên".
        const rule = i === 0 ? first : pickFrom(group);

        // Chỉ luật thật sự được chạy mới bị tính giờ nghỉ. Luật thua cuộc bốc
        // thăm coi như chưa từng nổ, nên lần sau nó vẫn đủ tư cách tham gia.
        if (!marked.has(rule.id)) {
          marked.add(rule.id);
          triggerRules.markTriggered(rule.id);
          combo?.luatDaChay.add(rule.id);
        }

        // Hành động "chuyển cảnh OBS" đi đường khác hẳn: không có clip, không
        // có hàng đợi, không có overlay. Gọi MỘT lần cho cả lượt khớp; lặp theo
        // combo (08-11-2026) = giữ cảnh lâu gấp `times` lần, và phần combo lên
        // thêm giữa chuỗi thì CỘNG NỐI vào giờ quay về chứ không đặt lại.
        if (rule.hanh_dong === "obs_canh") {
          this.chuyenCanhObs(rule, force, { lan: times, noiTiep: daXep > 0 });
          break;
        }
        // Phát âm thanh (28-10-2026): một lần mỗi lượt khớp; lặp theo combo
        // (08-11-2026) = phát nối tiếp `times` lượt, lượt sau chờ lượt trước hết.
        if (rule.hanh_dong === "am_thanh") {
          this.phatAmThanhLuat(rule, force, { lan: times });
          break;
        }

        // Mỗi luật bắn vào overlay hiệu ứng của riêng nó; chưa chọn thì rơi về
        // cái đầu tiên, đúng bằng hành vi cũ khi mọi luật dùng chung một overlay.
        this.enqueueDefault({
          ruleId: rule.id,
          // Sự kiện do nút Test bắn ra được coi là bấm tay, nên nó vẫn chạy khi
          // đang tạm dừng — đúng như bấm một ô Stream Deck.
          manual: Boolean(force),
          channelId: rule.channel_id ?? null,
          eventId: evt.eventId ?? null,
          videoUrl: `/uploads/${rule.video_filename}`,
          videoName: rule.video_display_name || rule.video_original_name,
          volume: rule.volume ?? 100,
          eventType: evt.type,
          eventValue: evt.value,
          user: evt.user,
          // Clip của một chuỗi combo: overlay hiện thanh thời gian còn lại.
          combo: khoa && evt.type === "gift" ? khoa : null,
          // Món quà đã bắn clip này (12-10-2026) — bảng quà trên lớp phủ hiện
          // thanh thời gian còn lại ngay dưới ô của đúng món đó.
          quaId: evt.type === "gift" && evt.meta?.giftId != null ? String(evt.meta.giftId) : null,
          quaTen: evt.type === "gift" ? String(evt.value ?? "") || null : null,
          soCombo: Math.max(1, Math.round(Number(evt.meta?.repeatCount)) || 1),
        });
        kenhDoi.add(kenhCuaLuat(rule));
      }
    }
    // Thêm lần lặp vào combo đang chạy thì thanh thời gian dài ra ngay.
    for (const kenh of kenhDoi) if (kenh != null) this.baoComboDem(kenh);
  }

  // ---------- Thanh thời gian còn lại của hiệu ứng combo ----------
  //
  // Clip đang phát thuộc một chuỗi combo thì báo cho overlay: còn bao lâu nữa
  // hiệu ứng của chuỗi đó mới hết = phần còn lại của clip này + các clip cùng
  // chuỗi đang chờ trong hàng. Độ dài clip chưa phát lấy từ lần phát trước của
  // cùng video; chưa biết thì ước bằng clip đang chạy. Không phải combo (hay
  // hết hàng) thì bảo overlay cất thanh đi.
  //
  // 12-10-2026 (chủ): BỎ thanh combo to trên overlay hiệu ứng — thay bằng thanh
  // mỏng dưới đúng ô quà trên bảng quà (baoThoiGianQua). Hàm này giữ tên cũ vì
  // mọi chỗ hàng đợi đổi đều gọi nó; nó chỉ còn cất thanh cũ (overlay bản trước
  // còn mở) và báo thời gian theo từng món quà.
  baoComboDem(channelId) {
    const state = this.getChannelState(channelId);
    if (!state.daCatThanhCu) {
      state.daCatThanhCu = true;
      this.io.to(`overlay:${channelId}`).emit("combo-dem", { conMs: 0 });
    }
    this.baoThoiGianQua();
  }

  // Thời gian hiệu ứng còn lại theo TỪNG MÓN QUÀ (12-10-2026). Còn lại = phần
  // còn lại của clip đang phát (nếu clip đó do món này bắn) + các clip của món
  // đó còn chờ trong hàng — cộng trên MỌI overlay hiệu ứng. Độ dài clip chưa
  // phát lấy theo lần phát trước của cùng video, chưa biết thì ước 6 giây.
  // Trang lớp phủ ("qua-dem") vẽ thanh mỏng dưới ô quà, tự chạy lùi về 0.
  baoThoiGianQua(toi = null) {
    const bayGio = Date.now();
    const ds = new Map();
    const khoaCua = (it) => (it?.quaId ? `id:${it.quaId}` : it?.quaTen ? `ten:${it.quaTen.toLowerCase()}` : null);
    // dangChayMs (12-10-2026): phần còn lại của clip ĐANG PHÁT của món đó (0 =
    // món đó chưa tới lượt / đang xen giữa món khác). Trang lớp phủ chỉ cho
    // thanh lùi trong khoảng này, còn lại thì đứng yên "chờ lượt" — để thanh
    // khớp đúng lúc hiệu ứng thật sự chạy trên sóng.
    const cong = (it, ms, dangChay = false) => {
      const k = khoaCua(it);
      if (!k || !(ms > 0)) return;
      const cu = ds.get(k) || { giftId: it.quaId, ten: it.quaTen, conMs: 0, dangChayMs: 0 };
      cu.conMs += ms;
      if (dangChay) cu.dangChayMs = Math.max(cu.dangChayMs, ms);
      ds.set(k, cu);
    };
    const UOC_MS = 6000;
    for (const state of this.channels.values()) {
      const it = state.playing ? state.currentItem : null;
      if (it) {
        const dai = state.clipDaiMs ?? this.doDaiVideo.get(it.videoUrl) ?? UOC_MS;
        cong(it, Math.max(0, dai - (bayGio - (state.clipBatDau || bayGio))), true);
      }
      for (const q of state.queue) cong(q, this.doDaiVideo.get(q.videoUrl) ?? UOC_MS);
    }
    const ra = [...ds.values()].map((x) => ({ ...x, conMs: Math.round(x.conMs), dangChayMs: Math.round(x.dangChayMs) }));
    // Một trang vừa nối (OBS nạp lại): gửi riêng cho nó, không đụng mốc chống lặp.
    if (toi) return toi.emit("qua-dem", { ds: ra });
    const dau = JSON.stringify(ra.map((x) => [x.giftId, x.ten]));
    // Hết sạch mà lần trước cũng hết sạch thì thôi, đừng phát tin rỗng liên tục.
    if (!ra.length && this.dauQuaDem === "[]") return;
    this.dauQuaDem = ra.length ? dau : "[]";
    this.io.emit("qua-dem", { ds: ra });
  }

  // Bảo OBS chuyển cảnh.
  //
  // Nuốt mọi lỗi: OBS chưa bật WebSocket, sai mật khẩu, vừa bị tắt — không cái
  // nào trong số đó được phép làm hỏng đường xử lý sự kiện TikTok đang chạy.
  // Trạng thái kết nối đã hiện sẵn ở trang quản trị cho người dùng tự thấy.
  chuyenCanhObs(rule, force = false, { lan = 1, noiTiep = false } = {}) {
    // Nút Dừng cắt cả lớp hiệu ứng tự động, và chuyển cảnh cũng là hiệu ứng tự
    // động. Món do người dùng tự tay bấm (nút Bắn thử) vẫn chạy.
    if (this.paused && !force) return;
    const n = Math.max(1, Math.min(MAX_COMBO_REPEAT, Math.round(Number(lan)) || 1));
    obs.chuyenCanh(rule.obs_canh, rule.obs_giay ?? 0, { lan: n, noiTiep, tran: MAX_COMBO_REPEAT }).catch(() => {});
  }

  // Luật "phát âm thanh" (28-10-2026): phát file trong thư viện âm thanh ra loa
  // máy, đúng khoảng am_tu_ms → am_den_ms. Đi chung đường với bàn âm thanh
  // (playSound) nên có fade, lưới an toàn và nút "tắt hết tiếng". Khoá trong
  // this.sounds là SỐ ÂM (-id luật) để không đụng ô âm thanh nào; luật nổ lại
  // khi tiếng cũ còn kêu thì tiếng cũ fade ra, tiếng mới phát từ điểm đầu.
  //
  // Lặp theo combo (08-11-2026): `lan` > 1 thì lượt đầu phát ngay, các lượt còn
  // lại xếp vào this.amLuatCho và nối tiếp khi lượt trước báo hết (onSoundEnded,
  // hoặc lưới an toàn). Luật có lặp mà nổ lại lúc tiếng còn kêu (combo lên thêm,
  // người khác tặng tiếp) thì CỘNG thêm lượt chờ, không cắt tiếng đang kêu.
  // Trần MAX_COMBO_REPEAT lượt chờ cho mỗi luật.
  phatAmThanhLuat(rule, force = false, { lan = 1 } = {}) {
    if (this.paused && !force) return { playing: false };
    const n = Math.max(1, Math.round(Number(lan)) || 1);
    const khoa = -Number(rule.id || 0) || -1e9;
    if (rule.repeat_combo) {
      const cho = this.amLuatCho.get(khoa);
      if (this.sounds.has(khoa)) {
        const con = Math.min(MAX_COMBO_REPEAT, (cho?.con || 0) + n);
        this.amLuatCho.set(khoa, { rule, force, con });
        return { playing: true, cho: con };
      }
      if (n > 1) this.amLuatCho.set(khoa, { rule, force, con: Math.min(MAX_COMBO_REPEAT, n - 1) });
      else this.amLuatCho.delete(khoa);
    } else {
      this.amLuatCho.delete(khoa);
    }
    return this.phatMotLuotAmLuat(rule, khoa);
  }

  phatMotLuotAmLuat(rule, khoa) {
    return this.playSound({
      id: khoa,
      channel_id: null,
      sound_filename: rule.sound_filename,
      volume: rule.volume ?? 100,
      start_ms: rule.am_tu_ms ?? 0,
      end_ms: rule.am_den_ms ?? null,
      fade_in_ms: rule.am_fade_vao_ms ?? 100,
      fade_out_ms: rule.am_fade_ra_ms ?? 100,
      loai: "sfx",
    });
  }

  // Lặp bao nhiêu lần cho một lần khớp luật.
  //
  // Mặc định là 1: một người tặng combo 50 cái thì hiệu ứng vẫn chỉ chạy đúng
  // một lần. Bật "lặp theo combo" thì nó chạy đủ số lần — nhưng có TRẦN, vì
  // combo mấy trăm cái là chuyện có thật, mà lặp mấy trăm lần thì overlay bị
  // chiếm hàng chục phút và mọi món quà sau đó xếp hàng chờ vô vọng.
  repeatCountFor(rule, evt) {
    if (!rule.repeat_combo) return 1;
    if (evt.type !== "gift") return 1;
    const n = Math.round(Number(evt.meta?.repeatCount));
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(n, MAX_COMBO_REPEAT);
  }

  // What the viewer spent in one gifting action: the gift's price times the
  // combo count. The id is the reliable key; the name is the fallback for
  // events that carry no id, such as the admin page's Test button.
  giftValue(evt) {
    const meta = evt.meta || {};
    const gift =
      (meta.giftId && gifts.get(meta.giftId)) || (evt.value && timQuaTheoTen(evt.value));
    if (!gift || gift.diamond_count == null) return null;
    const count = Number(meta.repeatCount) > 0 ? Number(meta.repeatCount) : 1;
    return gift.diamond_count * count;
  }

  ruleMatches(rule, evt) {
    // Bộ lọc Người chơi (10-11-2026) đứng TRƯỚC mọi điều kiện khác — nhất là
    // trước nhánh like, nơi ngưỡng bị "đánh dấu đã nổ". Bắn thử (meta.thu) luôn
    // qua; luật like theo tổng tim cả phòng không lọc người (xem nguoi-choi.js).
    if (!khopNguoiChoi(rule, evt)) return false;
    if (rule.event_type === "gift_range") {
      const total = this.giftValue(evt);
      // An unknown gift cannot be placed in a range. Rather than guess, it is
      // left to whatever plain "gift" rules exist — the catalogue fills itself
      // on connect, so this only affects a gift TikTok added mid-stream.
      if (total === null) return false;
      return inRange(total, parseRange(rule.event_value));
    }
    if (evt.type === "gift") {
      // Empty event_value ("Bất kỳ quà nào") matches every gift.
      if (!String(rule.event_value || "").trim()) return true;
      // Không phân biệt hoa thường, và khớp mọi tên của cùng MÃ quà — xem
      // tenCuaQua() ở đầu file.
      return tenCuaQua(evt).has(chuanTen(rule.event_value));
    }
    if (evt.type === "like") {
      const threshold = Number(rule.event_value);
      if (!threshold || evt.value < threshold) return false;
      const key = `${rule.id}:${threshold}`;
      if (this.likeFiredThresholds.has(key)) return false;
      this.likeFiredThresholds.add(key);
      return true;
    }
    // follow / share / subscribe: fires on every occurrence (subject to cooldown)
    return true;
  }

  isOnCooldown(rule) {
    // Mặc định của luật mới là 0 giây, nên đường nhanh này là đường thường đi.
    if (!rule.cooldown_seconds) return false;
    if (!rule.last_triggered_at) return false;
    const lastMs = new Date(rule.last_triggered_at.replace(" ", "T") + "Z").getTime();
    return Date.now() - lastMs < rule.cooldown_seconds * 1000;
  }

  // Luật tự động và nút Test bắn vào overlay HIỆU ỨNG mà item chỉ định; không
  // chỉ định thì vào overlay hiệu ứng đầu tiên. Không bao giờ vào overlay Stream
  // Deck — đó là lớp khác trong OBS, dành cho nút bấm tay.
  enqueueDefault(item) {
    const channel =
      (item.channelId && overlayChannels.get(item.channelId)) || overlayChannels.getDefault();
    if (!channel) return;
    this.enqueue(channel.id, item);
  }

  enqueue(channelId, item) {
    const state = this.getChannelState(channelId);
    if (item.xepLuc == null) item.xepLuc = ++this.xepSeq;
    state.queue.push(item);
    this.processQueue(channelId);
  }

  // Bấm tay trên Stream Deck: chen ngang, không xếp hàng.
  //
  // Hàng đợi tồn tại cho quà TikTok dồn dập — mấy chục món về liên tiếp thì phải
  // phát lần lượt. Nhưng người bấm nút là ý định tức thời: họ muốn ĐỔI sang
  // video này ngay bây giờ, không phải đặt lịch phát sau khi video hiện tại hết.
  //
  // Hàng đợi còn lại được giữ nguyên: video chen ngang phát xong thì mấy món quà
  // đang chờ vẫn chạy tiếp bình thường.
  playNow(channelId, item) {
    const state = this.getChannelState(channelId);

    // Chèn lên ĐẦU hàng đợi trước khi cắt video hiện tại, để cú chuyển tiếp bên
    // dưới nhặt đúng item vừa chèn chứ không phải món đang chờ sẵn trong hàng.
    state.queue.unshift(item);

    // Đang tạm dừng mà món này không phải do bấm tay: xếp lên đầu hàng rồi dừng
    // ở đây. Cắt clip đang đóng băng lúc này là mất thứ đang trên sóng để đổi
    // lấy một màn hình trống — vì món vừa chèn cũng không được phép chạy.
    if (this.paused && !item.manual && this.isEffectChannel(channelId)) return;

    if (state.playing) {
      // Cắt video đang chạy rồi phát ngay item vừa chèn. Đi thẳng chứ không
      // mượn đường onPlaybackEnded(): hàm đó cũng là cửa mà overlay báo về, và
      // hai luồng gặp nhau ở đây từng làm hàng đợi nhảy hai bước một lúc.
      const cutPlayId = state.currentPlayId;
      const cut = this.finishCurrent(channelId);
      this.io.to(`overlay:${channelId}`).emit("stop");
      this.announceStopped(channelId, cut, cutPlayId);
    }

    this.processQueue(channelId);
  }

  // Dọn sạch trạng thái của clip đang phát mà KHÔNG chạy tiếp hàng đợi. Mọi báo
  // cáo muộn của clip đó (ended / error / hẹn giờ an toàn) sau đây đều mang
  // playId cũ nên bị bỏ qua.
  finishCurrent(channelId) {
    const state = this.getChannelState(channelId);
    clearTimeout(state.safetyTimer);
    state.safetyTimer = null;
    state.playing = false;
    const finished = state.currentItem;
    state.currentItem = null;
    state.currentPlayId = null;
    return finished;
  }

  processQueue(channelId) {
    const state = this.getChannelState(channelId);
    // Chế độ lần lượt: món tự động ở overlay hiệu ứng không tự lên sóng — chayLanLuot() chọn món sớm
    // nhất trên mọi overlay. Gọi cả khi hàng của overlay này trống: nó vừa phát xong thì phải nhường
    // lượt cho overlay khác đang chờ.
    if (this.lanLuot && this.isEffectChannel(channelId) && !state.queue[0]?.manual) {
      if (!state.playing) this.chayLanLuot();
      return;
    }
    this.batDauPhat(channelId);
  }

  batDauPhat(channelId) {
    const state = this.getChannelState(channelId);
    if (state.playing || state.queue.length === 0) return;
    // Đang dừng: món do quà/follow sinh ra thì nằm yên trong hàng và chờ bấm
    // Chạy. Nhưng món do người dùng TỰ TAY bấm — một ô Stream Deck, hay nút Bắn
    // thử — vẫn lên sóng: Dừng là để chặn cỗ máy tự động, không phải để khoá tay
    // người vận hành. Bấm một nút rồi không thấy gì xảy ra là kiểu hỏng tệ nhất.
    if (this.paused && !state.queue[0].manual && this.isEffectChannel(channelId)) return;
    state.playing = true;
    const item = state.queue.shift();
    const playId = ++this.playSeq;
    state.currentItem = item;
    state.currentPlayId = playId;
    this.io.to(`overlay:${channelId}`).emit("play", {
      ...item,
      playId,
      masterVolume: this.masterVolume,
    });
    this.io.to(`overlay:${channelId}`).emit("queue-size", state.queue.length);
    this.broadcastActivity(channelId, item, playId);
    this.armSafetyTimer(channelId, playId);
    // Thanh combo: độ dài clip này đã biết từ lần phát trước thì hiện ngay,
    // chưa thì chờ overlay báo (setPlaybackDuration).
    state.clipBatDau = Date.now();
    state.clipDaiMs = null;
    this.baoComboDem(channelId);
  }

  // Có trang overlay nào đang mở kênh này không.
  //
  // Phòng trống nghĩa là clip vừa gửi đi không hiện ở đâu cả — và cũng không ai
  // báo "đã hết" được. Đó là điều kiện quyết định chọn lưới an toàn nào.
  hasOverlay(channelId) {
    const room = this.io.sockets?.adapter?.rooms?.get(`overlay:${channelId}`);
    return Boolean(room && room.size > 0);
  }

  // Đặt lưới an toàn cho clip đang phát.
  //
  // Cố tình chốt "có người nghe hay không" tại ĐÚNG lúc gửi clip đi, chứ không
  // kiểm lại lúc chuông reo: một overlay mới mở lên giữa chừng cũng không hề
  // nhận được lệnh "play" của clip này, nên nó không đang chiếu clip này, và
  // gia hạn thêm cho nó chỉ khoá kênh lâu hơn.
  armSafetyTimer(channelId, playId) {
    const state = this.getChannelState(channelId);
    clearTimeout(state.safetyTimer);
    state.safetyTimer = setTimeout(
      () => this.onPlaybackEnded(channelId, playId),
      this.hasOverlay(channelId) ? SAFETY_TIMEOUT_MS : BLIND_TIMEOUT_MS
    );
  }

  // Overlay cuối cùng của kênh vừa rời đi giữa lúc đang phát — OBS đổi cảnh, tắt
  // Browser Source, hoặc trang tự refresh. Clip đó chắc chắn không còn trên sóng
  // nữa, nên kết thúc ngay thay vì ngồi đợi lưới an toàn đếm nốt.
  onOverlayGone(channelId) {
    // Tiếng đi cùng trang đó, nên nó chết cùng trang đó — kể cả khi kênh không
    // có clip nào đang chạy (hai thứ độc lập nhau hoàn toàn).
    this.clearSoundsOfChannel(channelId);
    const state = this.getChannelState(channelId);
    if (!state.playing) return;
    this.onPlaybackEnded(channelId, state.currentPlayId);
  }

  // Trang overlay vừa vào phòng: nếu phía này không có gì đang phát cho kênh đó
  // thì bảo nó dọn màn hình ngay.
  //
  // Một trang overlay KHÔNG tự dừng khi mất kết nối: thẻ <video> cứ chạy nốt,
  // và nếu socket nối lại — app khởi động lại, mạng chớp một cái, máy ngủ dậy,
  // OBS bật lại Browser Source — thì trang đó quay về phòng mang theo một clip
  // mà server không hề biết. Từ giây phút ấy nó là hiệu ứng MỒ CÔI: không có
  // dòng nào trong nhật ký để bấm ×, và Bảng điều khiển thì không thấy gì cả.
  //
  // Gửi riêng cho socket vừa vào chứ không phát ra cả phòng: một overlay khác
  // trên cùng kênh có thể đang chiếu đúng clip của nó.
  // Kênh này có gì đang lên sóng không — clip hay tiếng. Chỉ hỏi, không tạo
  // trạng thái cho kênh chưa từng phát như getChannelState().
  kenhDangBan(channelId) {
    const id = Number(channelId);
    if (this.channels.get(id)?.playing) return true;
    for (const entry of this.sounds.values()) {
      if (entry.channelId === id) return true;
    }
    return false;
  }

  dongBoOverlay(socket, channelId) {
    const id = Number(channelId);
    if (!this.channels.get(id)?.playing) socket.emit("stop");

    // Tiếng cũng mồ côi được, và còn khó chịu hơn: một file nhạc nền vẫn kêu
    // trong OBS mà không ô nào sáng đèn để bấm tắt.
    let coTieng = false;
    for (const entry of this.sounds.values()) {
      if (entry.channelId === id) coTieng = true;
    }
    if (!coTieng) socket.emit("stop-all-sounds");
  }

  // Broadcast to everyone (admin, deck) for the "playback log" panel — not
  // scoped to the overlay room, which only cares about its own "play" event.
  broadcastActivity(channelId, item, playId) {
    const channel = overlayChannels.get(channelId);
    this.io.emit("playback-activity", {
      at: Date.now(),
      channelId,
      playId: playId ?? null,
      slotId: item.slotId || null,
      eventId: item.eventId ?? null,
      channelName: channel ? channel.name : `#${channelId}`,
      videoName: item.videoName || item.videoUrl.split("/").pop(),
      source: item.eventType,
      user: item.user,
    });
  }

  // Một lượt phát vừa rời sóng. Kèm cả eventId để nhật ký quà tắt đèn đúng dòng
  // đã bật lên lúc trước.
  announceStopped(channelId, item, playId) {
    this.io.emit("playback-stopped", {
      channelId,
      playId: playId ?? null,
      slotId: item?.slotId || null,
      eventId: item?.eventId ?? null,
    });
  }

  // Once the overlay reports the clip's real length, shrink the fallback timer
  // to just past it. A backgrounded browser tab gets throttled and may never
  // fire "ended", which would otherwise hold the channel for SAFETY_TIMEOUT_MS.
  setPlaybackDuration(channelId, durationSeconds, playId) {
    const state = this.getChannelState(channelId);
    if (!state.playing || !isFinite(durationSeconds)) return;
    if (playId != null && playId !== state.currentPlayId) return;
    // Nhớ độ dài theo video: clip cùng video còn chờ trong hàng của một combo
    // được tính đúng vào thanh thời gian.
    state.clipDaiMs = durationSeconds * 1000;
    if (state.currentItem?.videoUrl) this.doDaiVideo.set(state.currentItem.videoUrl, state.clipDaiMs);
    this.baoComboDem(channelId);
    clearTimeout(state.safetyTimer);
    const current = state.currentPlayId;
    state.safetyTimer = setTimeout(
      () => this.onPlaybackEnded(channelId, current),
      durationSeconds * 1000 + 2000
    );
  }

  // Sự kiện nào đang có clip trên sóng, để một Bảng điều khiển vừa mở lên tô sáng
  // đúng dòng nhật ký ngay từ đầu chứ không phải chờ sự kiện kế tiếp.
  getActiveEventIds() {
    const ids = [];
    for (const state of this.channels.values()) {
      if (state.playing && state.currentItem?.eventId != null) ids.push(state.currentItem.eventId);
    }
    return ids;
  }

  // Sự kiện nào còn "nợ" hiệu ứng: đang trên sóng, HOẶC còn nằm chờ trong hàng.
  //
  // Nhật ký sự kiện dùng danh sách này để không bao giờ vứt mất dòng của một hiệu
  // ứng chưa chạy xong. Mất dòng là mất luôn nút × — tức là mất cách duy nhất để
  // cắt đúng hiệu ứng đó. Xem gift-log.js.
  getBusyEventIds() {
    const ids = new Set();
    for (const state of this.channels.values()) {
      if (state.playing && state.currentItem?.eventId != null) {
        ids.add(state.currentItem.eventId);
      }
      for (const item of state.queue) {
        if (item.eventId != null) ids.add(item.eventId);
      }
    }
    return ids;
  }

  // Slot ids currently playing (or queued) anywhere, so a freshly loaded Deck
  // page can show the right "đang phát" state instead of waiting for an event.
  getActiveSlotIds() {
    const ids = [];
    for (const state of this.channels.values()) {
      if (state.playing && state.currentItem?.slotId) ids.push(state.currentItem.slotId);
    }
    return ids;
  }

  // Manual stop (e.g. clicking a playing Deck tile again) — tells the overlay
  // to cut the video immediately, then advances the queue like a natural end.
  // The "stop" always goes out even when this side already considers the
  // channel idle: the fallback timer can fire while the overlay is genuinely
  // still playing, and a stop the viewer asked for must never be swallowed.
  stop(channelId) {
    this.io.to(`overlay:${channelId}`).emit("stop");
    const state = this.getChannelState(channelId);
    if (state.playing) this.onPlaybackEnded(channelId);
  }

  // Dừng hẳn một overlay: cắt video đang chạy và bỏ luôn những gì đang chờ.
  clearChannel(channelId) {
    const state = this.getChannelState(channelId);
    const dropped = state.queue.splice(0, state.queue.length);
    this.io.to(`overlay:${channelId}`).emit("stop");
    const playId = state.currentPlayId;
    const cut = this.finishCurrent(channelId);
    // Chỉ báo khi thật sự có thứ vừa bị cắt. Vòng lặp của clearAll() nay đi qua
    // MỌI kênh trong cấu hình (xem moiKenh()), nên báo vô điều kiện là mỗi lần
    // bấm Xoá lại bắn ra một tràng playback-stopped rỗng cho những kênh vốn
    // đang im lìm.
    if (cut) this.announceStopped(channelId, cut, playId);
    // Những món bị bỏ khỏi hàng đợi cũng phải tắt đèn trong nhật ký, nếu không
    // chúng sáng mãi cho một hiệu ứng sẽ không bao giờ chạy.
    for (const item of dropped) this.announceStopped(channelId, item, null);
    this.baoThoiGianQua();
  }

  // Mọi kênh mà một lệnh cắt phải với tới.
  //
  // this.channels chỉ chứa kênh đã phát ít nhất một clip TRONG LẦN CHẠY NÀY.
  // Mở app lên trong khi OBS vẫn đang chiếu clip của lần chạy trước thì map đó
  // rỗng trơn, và một vòng lặp trên nó gửi lệnh đi đúng không chỗ nào: cả Dừng
  // lẫn Xoá đều bấm vào không khí. Cộng thêm danh sách kênh trong cấu hình thì
  // với tới được mọi phòng có thể có người đang nghe.
  moiKenh() {
    const ids = new Set(this.channels.keys());
    for (const kenh of overlayChannels.list()) ids.add(kenh.id);
    return [...ids];
  }

  clearAll() {
    for (const channelId of this.moiKenh()) this.clearChannel(channelId);
  }

  // Cắt hẳn mọi hiệu ứng do MỘT sự kiện quà sinh ra: clip của nó đang trên sóng
  // thì tắt ngay, và những clip cùng sự kiện còn xếp trong hàng thì bỏ luôn.
  //
  // Dùng cho nút × trong nhật ký quà: xoá dòng đó đi là bảo "tôi không muốn thấy
  // hiệu ứng của món quà này nữa", nên nó phải rời khỏi sóng ngay chứ không phát
  // hết rồi mới thôi.
  stopEvent(eventId) {
    if (eventId == null) return false;
    let hit = false;
    for (const [channelId, state] of this.channels) {
      const dropped = [];
      state.queue = state.queue.filter((item) => {
        if (item.eventId !== eventId) return true;
        dropped.push(item);
        return false;
      });
      for (const item of dropped) {
        this.announceStopped(channelId, item, null);
        hit = true;
      }
      if (state.playing && state.currentItem?.eventId === eventId) {
        this.io.to(`overlay:${channelId}`).emit("stop");
        this.onPlaybackEnded(channelId, state.currentPlayId);
        hit = true;
      }
    }
    if (hit) this.baoThoiGianQua();
    return hit;
  }

  // Bảng điều khiển dưới khung xem trước ở trang Trò chơi tự động (10-11-2026): một overlay đang chạy gì, còn
  // bao nhiêu clip chờ — và nút "Bỏ qua clip" cắt clip đang chạy để món kế tiếp lên ngay.
  trangThaiKenh(channelId) {
    const state = this.getChannelState(channelId);
    const item = state.playing ? state.currentItem : null;
    return {
      channelId,
      dangChay: item ? item.videoName || String(item.videoUrl || "").split("/").pop() : null,
      cho: state.queue.length,
      paused: this.paused,
      effectsEnabled: this.effectsEnabled,
    };
  }

  boQuaClip(channelId) {
    const state = this.getChannelState(channelId);
    if (!state.playing) return false;
    this.io.to(`overlay:${channelId}`).emit("stop");
    this.onPlaybackEnded(channelId, state.currentPlayId);
    this.baoThoiGianQua();
    return true;
  }

  onPlaybackEnded(channelId, playId) {
    const state = this.getChannelState(channelId);
    // Báo cáo của một clip đã bị thay thế thì bỏ qua, nếu không nó sẽ kết thúc
    // hộ clip đang chạy và kéo món kế tiếp ra sớm.
    if (playId != null && playId !== state.currentPlayId) return;
    const endedPlayId = state.currentPlayId;
    const finishedItem = this.finishCurrent(channelId);
    this.announceStopped(channelId, finishedItem, endedPlayId);
    this.processQueue(channelId);
    // Hết hàng (hay clip kế không thuộc combo): cất thanh thời gian.
    this.baoComboDem(channelId);
  }

  // =========================================================================
  // Music / Sound Effect
  // =========================================================================
  //
  // Tiếng KHÔNG đi qua hàng đợi của kênh, và đó là toàn bộ điểm khác biệt.
  //
  // Hàng đợi tồn tại vì hai clip không thể cùng chiếm một khung hình — món sau
  // phải chờ món trước xong. Hai tiếng động thì chồng lên nhau được, và người
  // dùng muốn đúng như vậy: vỗ tay đè lên tiếng cười đè lên nhạc nền. Cho tiếng
  // vào hàng đợi là biến một bàn hiệu ứng tiếng thành một danh sách phát.
  //
  // Nên chỗ này chỉ có một Map "đang kêu" để tô sáng ô và để bấm lần nữa thì
  // tắt. Không hàng đợi, không cắt nhau, không ai phải chờ ai.

  soundState(slotId) {
    return this.sounds.get(Number(slotId));
  }

  // Bấm một ô âm thanh. Trả về hành động đã làm, để route nói lại cho giao diện.
  // Phòng mà một lượt tiếng được gửi tới. channelId rỗng = loa của máy này.
  phongTieng(channelId) {
    return channelId ? `overlay:${channelId}` : PHONG_LOA_MAY;
  }

  // Có ai đang nghe phòng đó không. Quyết định chọn lưới an toàn nào — xem
  // BLIND_TIMEOUT_MS.
  coNguoiNghe(channelId) {
    const phong = this.io.sockets?.adapter?.rooms?.get(this.phongTieng(channelId));
    return Boolean(phong && phong.size > 0);
  }

  // Bấm một ô âm thanh (28-09-2026) — hành vi theo LOẠI ô:
  //   • SFX: đang kêu mà bấm lại → phát lại từ đầu (tiếng cũ fade ra, tiếng mới
  //     fade vào). SFX không có vòng lặp.
  //   • Music: bấm lại → tắt hẳn (có fade). Tạm dừng / tiếp tục là MỘT nút
  //     chung cho mọi nhạc trên đầu lưới — xem batTatNhac().
  bamSound(slot) {
    const entry = this.sounds.get(slot.id);
    if (!entry || slot.loai !== "music") return this.playSound(slot);
    this.stopSound(slot.id, { fadeMs: slot.fade_out_ms ?? 100 });
    return { playing: false };
  }

  // Nút chung "tạm dừng nhạc / tiếp tục nhạc" (chỉ ô Music, SFX không bị đụng):
  // còn nhạc đang kêu thì dừng tất cả, không thì cho mọi nhạc đang dừng chạy tiếp.
  batTatNhac() {
    const nhac = [...this.sounds].filter(([, e]) => e.loai === "music");
    const dangKeu = nhac.filter(([, e]) => !e.paused);
    if (dangKeu.length) {
      for (const [id, e] of dangKeu) this.pauseSound({ id, fade_out_ms: e.fadeOutMs });
      return { tamDung: true };
    }
    const dangDung = nhac.filter(([, e]) => e.paused);
    for (const [id, e] of dangDung) this.resumeSound({ id, fade_in_ms: e.fadeInMs });
    return { tamDung: false, chayTiep: dangDung.length };
  }

  pauseSound(slot) {
    const entry = this.sounds.get(slot.id);
    if (!entry) return { playing: false };
    entry.paused = true;
    // Đang tạm dừng thì không có "hết bài" nào để chờ: bỏ lưới an toàn, hẹn lại
    // khi chạy tiếp. Trang phát chết giữa lúc dừng thì đường vào lại của nó
    // (loaMayVaoLai / onOverlayGone) dọn ô này.
    clearTimeout(entry.safetyTimer);
    this.io
      .to(this.phongTieng(entry.channelId))
      .emit("pause-sound", { playId: entry.playId, fadeMs: slot.fade_out_ms ?? 100 });
    this.broadcastSounds();
    return { playing: false, paused: true };
  }

  resumeSound(slot) {
    const entry = this.sounds.get(slot.id);
    if (!entry) return { playing: false };
    entry.paused = false;
    this.io
      .to(this.phongTieng(entry.channelId))
      .emit("resume-sound", { playId: entry.playId, fadeMs: slot.fade_in_ms ?? 100 });
    this.armSoundSafety(slot.id, this.coNguoiNghe(entry.channelId) ? SAFETY_TIMEOUT_MS : BLIND_TIMEOUT_MS);
    this.broadcastSounds();
    return { playing: true };
  }

  playSound(slot) {
    // channel_id rỗng KHÔNG còn là lỗi: đó là "phát ở loa máy này", và là mặc
    // định của mọi ô mới.
    const channelId = slot.channel_id || null;
    if (!slot.sound_filename) return { error: "Ô này chưa có file âm thanh." };

    this.soundSeq += 1;
    const playId = this.soundSeq;

    // Một ô chỉ giữ MỘT tiếng: lượt cũ (nếu còn — ô SFX bấm lại lúc đang kêu,
    // hay một overlay cũ chưa kịp báo về) fade ra trong lúc lượt mới fade vào.
    this.stopSound(slot.id, { imLang: true, fadeMs: slot.fade_out_ms ?? 100 });

    this.sounds.set(slot.id, {
      playId,
      channelId,
      safetyTimer: null,
      paused: false,
      // Nút chung tạm dừng / tiếp tục nhạc cần biết ô nào là nhạc và quãng fade.
      loai: slot.loai === "music" ? "music" : "sfx",
      fadeInMs: slot.fade_in_ms ?? 100,
      fadeOutMs: slot.fade_out_ms ?? 100,
    });
    this.io.to(this.phongTieng(channelId)).emit("play-sound", {
      playId,
      slotId: slot.id,
      soundUrl: `/uploads/${slot.sound_filename}`,
      volume: slot.volume ?? 100,
      masterVolume: this.masterVolume,
      // Khoảng phát và fade của riêng ô này. Server không giải mã audio nên nó
      // chỉ chuyển tiếp mấy con số; trang overlay mới là nơi biết file dài bao
      // nhiêu và tự chặn hai đầu. Xem "play-sound" trong public/overlay.
      startMs: slot.start_ms ?? 0,
      endMs: slot.end_ms ?? null,
      fadeInMs: slot.fade_in_ms ?? 100,
      fadeOutMs: slot.fade_out_ms ?? 100,
      // Vòng lặp: chạy hết đoạn đã cắt thì quay lại điểm đầu, tới khi có người
      // bấm tắt. Trang phát tự báo lại độ dài mỗi vòng để lưới an toàn bên dưới
      // cứ thế lùi theo — xem "lap" trong public/shared/phat-tieng.js.
      // SFX không bao giờ lặp, kể cả khi cột lap còn sót từ lúc ô là Music.
      lap: slot.loai === "music" && Boolean(slot.lap),
    });

    // Lưới an toàn giống hệt bên video, và cùng một lý do: overlay có thể không
    // bao giờ báo về (OBS đổi cảnh, Browser Source refresh, phòng trống hẳn).
    // Không có nó thì ô sáng đèn "đang kêu" vĩnh viễn và bấm lần nữa chỉ tắt
    // một tiếng đã tắt từ lâu.
    this.armSoundSafety(slot.id, this.coNguoiNghe(channelId) ? SAFETY_TIMEOUT_MS : BLIND_TIMEOUT_MS);
    this.broadcastSounds();
    return { playing: true, playId };
  }

  armSoundSafety(slotId, ms) {
    const entry = this.sounds.get(Number(slotId));
    if (!entry) return;
    clearTimeout(entry.safetyTimer);
    entry.safetyTimer = setTimeout(() => this.onSoundEnded(slotId, entry.playId), ms);
  }

  // Overlay vừa đọc được độ dài thật của file: thu lưới an toàn về vừa đủ.
  setSoundDuration(slotId, durationSeconds, playId) {
    const entry = this.sounds.get(Number(slotId));
    if (!entry || !isFinite(durationSeconds)) return;
    if (playId != null && playId !== entry.playId) return;
    this.armSoundSafety(slotId, durationSeconds * 1000 + 2000);
  }

  // `imLang` dùng cho lần dọn ngay trước khi phát lại: lúc đó sẽ có một lượt
  // thông báo mới ngay sau, nên đừng bắn thêm một lượt thừa.
  // `fadeMs`: tắt bằng một quãng fade ra (bấm ô) thay vì cắt thẳng (xoá ô…).
  stopSound(slotId, { imLang = false, fadeMs = 0 } = {}) {
    const id = Number(slotId);
    const entry = this.sounds.get(id);
    if (!entry) return false;
    clearTimeout(entry.safetyTimer);
    this.sounds.delete(id);
    this.io.to(this.phongTieng(entry.channelId)).emit("stop-sound", { playId: entry.playId, fadeMs });
    if (!imLang) this.broadcastSounds();
    return true;
  }

  stopAllSounds() {
    this.amLuatCho.clear();
    const kenh = new Set();
    for (const [id, entry] of this.sounds) {
      clearTimeout(entry.safetyTimer);
      kenh.add(entry.channelId);
      this.sounds.delete(id);
    }
    // Một lệnh cho cả overlay thay vì từng tiếng một: trang bên kia còn có thể
    // đang giữ những tiếng mà bên này đã quên (lưới an toàn nổ sớm), và nút này
    // phải làm đúng cái tên của nó — tắt hết.
    //
    // Gửi tới MỌI kênh, không chỉ những kênh còn tiếng trong bộ nhớ: sau một
    // lần khởi động lại thì this.sounds rỗng, và đúng những tiếng mồ côi cần
    // tắt nhất lại là những tiếng không còn ai nhớ. Xem moiKenh().
    for (const channelId of new Set([...kenh, ...this.moiKenh()])) {
      this.io.to(this.phongTieng(channelId)).emit("stop-all-sounds");
    }
    // Và loa máy, luôn luôn: nó không nằm trong danh sách kênh nào cả.
    this.io.to(PHONG_LOA_MAY).emit("stop-all-sounds");
    this.broadcastSounds();
  }

  onSoundEnded(slotId, playId) {
    const id = Number(slotId);
    const entry = this.sounds.get(id);
    if (!entry) return;
    // Tiếng vọng của một lượt phát đã bị thay thế: bỏ qua, nếu không nó tắt đèn
    // của lượt đang kêu.
    if (playId != null && playId !== entry.playId) return;
    clearTimeout(entry.safetyTimer);
    this.sounds.delete(id);
    // Luật âm thanh lặp theo combo: còn lượt chờ thì phát lượt kế ngay.
    if (id < 0 && this.noiLuotAmLuat(id)) return;
    this.broadcastSounds();
  }

  noiLuotAmLuat(khoa) {
    const cho = this.amLuatCho.get(khoa);
    if (!cho) return false;
    if ((this.paused && !cho.force) || !(cho.con > 0)) {
      this.amLuatCho.delete(khoa);
      return false;
    }
    cho.con -= 1;
    if (cho.con <= 0) this.amLuatCho.delete(khoa);
    return Boolean(this.phatMotLuotAmLuat(cho.rule, khoa)?.playing);
  }

  // Overlay của kênh này vừa biến mất hẳn. Trang mới mở lên không mang theo
  // tiếng nào, nên mọi thứ bên này còn nhớ về kênh đó đều đã chết.
  // Cửa sổ loa vừa mất kết nối rồi vào lại (app ngủ dậy, server khởi động lại).
  // Trang bên kia được dựng lại từ đầu nên không còn giữ tiếng nào — mọi thứ
  // bên này còn nhớ về nó đều đã chết. Cùng lý do với onOverlayGone().
  loaMayVaoLai(socket) {
    this.amLuatCho.clear();
    this.clearSoundsOfChannel(null);
    socket.emit("master-volume", { volume: this.masterVolume });
  }

  clearSoundsOfChannel(channelId) {
    let doi = false;
    for (const [id, entry] of this.sounds) {
      if (entry.channelId !== channelId) continue;
      clearTimeout(entry.safetyTimer);
      this.sounds.delete(id);
      doi = true;
    }
    if (doi) this.broadcastSounds();
  }

  // "Đang kêu" = có trong Map và KHÔNG tạm dừng; ô tạm dừng đi riêng một danh
  // sách để giao diện vẽ dấu ⏸ thay cho đèn đang kêu.
  getPlayingSoundIds() {
    return [...this.sounds].filter(([, e]) => !e.paused).map(([id]) => id);
  }

  trangThaiNhac() {
    const nhac = [...this.sounds.values()].filter((e) => e.loai === "music");
    return nhac.some((e) => !e.paused) ? "keu" : nhac.length ? "dung" : null;
  }

  getPausedSoundIds() {
    return [...this.sounds].filter(([, e]) => e.paused).map(([id]) => id);
  }

  broadcastSounds() {
    this.io.emit("sounds-playing", {
      ids: this.getPlayingSoundIds(),
      paused: this.getPausedSoundIds(),
      // Trạng thái cho nút chung: "keu" = còn nhạc đang kêu, "dung" = chỉ còn nhạc
      // đang dừng, null = không có nhạc nào.
      nhac: this.trangThaiNhac(),
    });
  }
}

// Bảng quà trên Lớp phủ màn hình (server/lop-phu.js) khớp quà theo đúng luật
// này, để một ô "Hoa hồng" vẫn nhận quà khi TikTok gửi tên "Rose".
TriggerEngine.tenCuaQua = tenCuaQua;
TriggerEngine.chuanTen = chuanTen;

module.exports = TriggerEngine;
