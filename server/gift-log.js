// Nhật ký sự kiện của một phiên live, giữ ở server.
//
// Trước đây danh sách này nằm trong từng cửa sổ Bảng điều khiển, nên nó trắng
// trơn mỗi lần tải lại trang — mà một dock trong OBS thì tự tải lại bất cứ lúc
// nào, và hai cửa sổ mở cùng lúc lại thấy hai danh sách khác nhau. Giữ ở server
// thì nó chỉ mất khi buổi live thật sự kết thúc, và mọi cửa sổ nhìn thấy đúng
// một danh sách.
//
// Cố tình KHÔNG ghi xuống database: đây là thứ để nhìn trong lúc live, không
// phải sổ sách. Hết buổi là xong.

// Chặn trên cho bộ nhớ và cho cả trình duyệt: một buổi live dài có thể có hàng
// nghìn lượt tặng, mà không cửa sổ nào vẽ nổi hàng nghìn dòng. Combo đã gộp rồi
// nên mỗi dòng là một (người tặng + món quà), con số này rộng hơn thực tế nhiều.
const MAX_ENTRIES = 400;

// Cùng một người tặng cùng một món trong khoảng này thì gộp vào một dòng.
//
// Quà "streakable" TikTok đã tự gom và chỉ gửi một sự kiện lúc combo xong. Nhưng
// quà không streakable — thường là quà đắt — bắn một sự kiện cho MỖI lần tặng,
// nên tặng liền tay mười cái sẽ ra mười dòng giống nhau nếu không gộp.
const COMBO_WINDOW_MS = 12 * 1000;

class GiftLog {
  constructor(io, triggerEngine = null) {
    this.io = io;
    // Chỉ dùng để hỏi "sự kiện nào còn hiệu ứng chưa chạy xong" lúc cắt bớt danh
    // sách. Nhật ký không điều khiển gì của bộ máy phát cả.
    this.triggerEngine = triggerEngine;
    this.entries = [];
    this.seq = 0;
    // Phiên hiện tại thuộc kênh nào. Đổi kênh là đổi buổi live, nhật ký cũ không
    // còn liên quan.
    this.username = null;

    // Buổi live đã khép lại (hết sóng, hoặc rớt mạng không dựng lại được). Đánh
    // dấu thôi, KHÔNG xoá ngay — xem finishSession().
    this.finished = false;
  }

  // ---------- Ghi vào ----------

  add(evt) {
    if (evt?.eventId == null) return null;

    const merged = this.findComboTarget(evt);
    if (merged) {
      merged.count += Math.max(1, Number(evt.meta?.repeatCount) || 1);
      merged.eventIds.push(evt.eventId);
      merged.lastAt = Date.now();
      if (merged.unit != null) merged.value = merged.unit * merged.count;
      if (!merged.avatar && evt.meta?.avatar) merged.avatar = evt.meta.avatar;
      this.io.emit("gift-log-entry", merged);
      return merged;
    }

    const entry = this.makeEntry(evt);
    this.entries.unshift(entry);
    const dropped = this.catBot();
    this.io.emit("gift-log-entry", entry);
    for (const gone of dropped) this.io.emit("gift-log-remove", { id: gone.id });
    return entry;
  }

  // Cắt cho danh sách không dài quá MAX_ENTRIES — nhưng KHÔNG đụng tới dòng nào
  // còn hiệu ứng đang phát hoặc đang xếp hàng, dù nó đã trôi xuống tận đáy.
  //
  // Vì sao phải chừa: nút × trên dòng nhật ký là cách DUY NHẤT để cắt hiệu ứng
  // của đúng một món quà. Mà mỗi sự kiện chiếm một dòng — kể cả mỗi lượt thả
  // tim, thứ chạy vài trăm lượt một phút trong phòng đông. 400 dòng vì thế bị
  // thay mới trong khoảng hai phút. Một loạt hiệu ứng xếp hàng dài hơn chừng đó
  // thì dòng của nó biến mất TRƯỚC khi nó kịp lên sóng: video vẫn nổ ra trên
  // OBS, còn trong Bảng điều khiển thì không còn gì để bấm, và người vận hành
  // chỉ còn cách ngồi chờ cho hết. Đúng lỗi chủ báo ngày 19-09-2026.
  catBot() {
    if (this.entries.length <= MAX_ENTRIES) return [];
    const conBan = this.triggerEngine?.getBusyEventIds?.() ?? new Set();
    const giuLai = [];
    const boDi = [];
    this.entries.forEach((e, i) => {
      if (i < MAX_ENTRIES || e.eventIds.some((id) => conBan.has(id))) giuLai.push(e);
      else boDi.push(e);
    });
    this.entries = giuLai;
    return boDi;
  }

  makeEntry(evt) {
    const count = Math.max(1, Number(evt.meta?.repeatCount) || 1);
    // null và 0 là hai chuyện khác nhau: null = chưa tra được giá (món quà chưa
    // có trong kho), 0 = quà miễn phí. Number(null) ra 0, nên phải chặn trước —
    // không thì mọi món quà lạ đều hiện "tổng 0 kim cương", nghe như miễn phí.
    const raw = evt.meta?.diamonds;
    const unit = raw == null || !Number.isFinite(Number(raw)) ? null : Number(raw);
    return {
      id: ++this.seq,
      eventIds: [evt.eventId],
      type: evt.type,
      user: evt.user || "Ai đó",
      avatar: evt.meta?.avatar || null,
      giftKey: giftKeyOf(evt),
      giftName: evt.type === "gift" ? evt.value || "Quà" : null,
      giftImage: evt.meta?.giftImage || null,
      count,
      unit,
      // null nghĩa là chưa tra được giá, khác hẳn với 0.
      value: unit == null ? null : unit * count,
      at: Date.now(),
      lastAt: Date.now(),
    };
  }

  findComboTarget(evt) {
    if (evt.type !== "gift") return null;
    const key = giftKeyOf(evt);
    const user = evt.user || "Ai đó";
    const now = Date.now();
    return (
      this.entries.find(
        (e) =>
          e.type === "gift" &&
          e.user === user &&
          e.giftKey === key &&
          now - e.lastAt <= COMBO_WINDOW_MS
      ) || null
    );
  }

  // ---------- Đọc ----------

  get(id) {
    return this.entries.find((e) => e.id === Number(id)) || null;
  }

  getState() {
    return { entries: this.entries, username: this.username };
  }

  // ---------- Xoá ----------

  remove(id) {
    const entry = this.get(id);
    if (!entry) return null;
    this.entries = this.entries.filter((e) => e !== entry);
    this.io.emit("gift-log-remove", { id: entry.id });
    return entry;
  }

  clear(reason) {
    if (!this.entries.length) return 0;
    const count = this.entries.length;
    this.entries = [];
    this.io.emit("gift-log-clear", { reason: reason || null });
    return count;
  }

  // Buổi live khép lại: CHỈ đánh dấu, không xoá gì cả.
  //
  // Trước đây chỗ này xoá luôn, và đó là lỗi thật: "hết sóng" và "rớt một nhịp"
  // đi qua cùng những trạng thái như nhau (waiting / disconnected). Chrome bị
  // ẩn, tab đóng nhầm, mạng chớp một cái — app tự dựng lại được, nhưng nhật ký
  // thì đã trắng trơn. Người vận hành thấy quà biến mất giữa buổi live và không
  // hiểu vì sao.
  //
  // Giữ lại thì tệ nhất là nhìn thấy nhật ký của buổi vừa xong — vô hại, và nó
  // tự đi khi buổi sau bắt đầu.
  finishSession() {
    this.finished = true;
  }

  // Người dùng tự tay bấm Ngắt kết nối. Đây là lần duy nhất một sự kiện kết nối
  // được phép xoá ngay: họ chủ động dừng, không phải máy móc tự rớt.
  endSession(reason) {
    this.finished = false;
    this.username = null;
    return this.clear(reason);
  }

  // Vào phòng: dọn nếu buổi trước đã khép lại, hoặc nếu đây là kênh khác. Vào
  // lại đúng kênh cũ ngay sau một lần rớt thì giữ nguyên nhật ký.
  startSession(username) {
    const doiKenh = Boolean(this.username && this.username !== username);
    if (this.entries.length && (this.finished || doiKenh)) {
      this.clear(doiKenh ? "đổi kênh" : "buổi live mới");
    }
    this.finished = false;
    this.username = username || null;
  }
}

const giftKeyOf = (evt) => String(evt.meta?.giftId || evt.value || "");

module.exports = GiftLog;
