const { EventEmitter } = require("events");

// ---------- Nhịp mục tiêu ----------
// A goal is aimed roughly this far ahead in time rather than at a fixed number:
// close enough that the bar visibly moves while people watch, far enough that
// reaching it still feels earned.
const GOAL_HORIZON_MS = 4 * 60 * 1000;
// Nothing has been measured yet at session start, so the first goal is fixed
// and every goal after it is projected from the pace actually observed.
const GOAL_START = 100;
const GOAL_MIN_LEAD_ABS = 50;
const GOAL_RETARGET_AFTER_MS = 60 * 1000;
// Past this, the goal reads as "don't bother" and gets pulled back.
const GOAL_HOPELESS_MS = 15 * 60 * 1000;

// ---------- Tốc độ thả tim ----------
const RATE_WINDOW_MS = 90 * 1000;
// Guards the first seconds of a session: dividing 3 likes by 0.4s would report
// a rate of hundreds per second and blow the goal out to an absurd number.
const RATE_MIN_SPAN_MS = 15 * 1000;

// ---------- Tổng của phòng ----------
// TikTok gửi kèm tổng tim của phòng trong mỗi sự kiện (totalLikeCount). Khi
// streamer mở phiên live MỚI, con số đó tụt về gần 0. Chỉ coi là phiên mới khi
// nó tụt quá nửa — tin nhắn tới lệch thứ tự có thể làm số lùi lại vài đơn vị,
// và lùi vài đơn vị thì không được phép xoá sạch bảng xếp hạng.
const NEW_BROADCAST_RATIO = 0.5;

// ---------- Giữ số liệu người xem ----------
// A viewer who steps away keeps their tally for this long. Coming back inside
// the window continues where they left off; past it they drop off the board.
const VIEWER_TTL_MS = 20 * 60 * 1000;

// ---------- Mốc tap liên tục ----------
// The card is earned by a streak of uninterrupted tapping, not by a running
// total. The bar for that streak is a share of what the whole room produces in
// a minute: at 300 taps/minute it lands on 100.
const BURST_RATE_DIVISOR = 3;
const BURST_MIN = 50;
// Measured on a live room: a viewer who is tapping continuously has their likes
// delivered in batches about every 3s (p90 4,3s, longest seen 5,8s). Eight
// seconds of silence is therefore a real pause, not a gap in the feed.
const BURST_GAP_MS = 8 * 1000;

// ---------- Nhịp thẻ Vua Tap Tap ----------
// Nothing in the opening seconds: the board has only just appeared and the
// ranking has not sorted itself out yet.
const CARD_WARMUP_MS = 45 * 1000;
const CARD_MIN_GAP_MS = 45 * 1000;
// Each card already shown in the window stretches the next gap, so a hot start
// spreads itself out instead of firing three cards in the first minute.
const CARD_GAP_STEP_MS = 30 * 1000;
const CARD_VIEWER_GAP_MS = 2 * 60 * 1000;
const CARD_BUDGET_WINDOW_MS = 10 * 60 * 1000;
const CARD_BUDGET = 5;

const BROADCAST_THROTTLE_MS = 700;

// Tone màu của overlay. Kept in sync with the [data-theme] blocks in
// public/likeboard/likeboard.css. "xanh" (Xanh Đại Dương) đã bỏ 28-09-2026 —
// cấu hình cũ còn "xanh" thì quay về "tim". "rongvang" là mẫu TRẢ PHÍ
// (tính năng "bxh-rong-vang"): chưa mua thì trang OBS tự hiện "tim".
const THEMES = ["tim", "hong", "hoangkim", "rongvang", "halloween"];

// A readable rounding step for a quantity of this size: 100 -> 20, 2.400 -> 500.
function niceStep(value) {
  const magnitude = Math.pow(10, Math.floor(Math.log10(Math.max(10, value))));
  const leading = Math.max(10, value) / magnitude;
  if (leading >= 5) return magnitude;
  if (leading >= 2) return magnitude / 2;
  return magnitude / 5;
}

// Rounds to the nearest readable step. Used for the streak threshold, where
// rounding *up* would drag the anchor off its mark: a room measured at 303
// taps/minute wants a threshold of 100, and rounding up turns that into 120.
function roundNear(value) {
  if (value <= 100) return Math.max(50, Math.round(value / 10) * 10);
  const step = niceStep(value);
  return Math.round(value / step) * step;
}

// Rounds up to a number a viewer reads at a glance (350, 1.400, 7.000) instead
// of the raw projection (337, 1.382, 6.914).
function niceRound(value) {
  if (value <= 100) return Math.max(50, Math.ceil(value / 10) * 10);
  const step = niceStep(value);
  return Math.ceil(value / step) * step;
}

// Tallies per-viewer like counts for the current LIVE session and exposes a
// ranked view for the overlay. Everything is in memory: a leaderboard is only
// meaningful for the session it belongs to, and resets when a new one starts.
//
// Two things adapt to the session instead of being hard-coded, because a room
// doing 20 taps a minute and a room doing 2.000 need completely different
// numbers to feel fair:
//   - the goal, projected from the measured tap rate;
//   - the "Vua Tap Tap" card, earned by a tapping streak measured against that
//     same rate.
class LikeLeaderboard extends EventEmitter {
  constructor() {
    super();
    // Configuration, not session data: it survives a board reset and is applied
    // again after a restart from whatever the admin page last saved.
    this.config = {
      goalMode: "auto",
      goalManual: 1000,
      burstMode: "auto",
      burstManual: 100,
      theme: "tim",
    };
    // Hỏi quyền dùng tính năng trả phí (server/tinh-nang.js), index.js gắn vào.
    this.duocDung = () => true;
    this.clearState();
  }

  setConfig(patch = {}) {
    const modeOf = (value, fallback) => (value === "manual" || value === "auto" ? value : fallback);
    const amountOf = (value, fallback) => {
      const n = Math.round(Number(value));
      return Number.isFinite(n) ? Math.min(10_000_000, Math.max(10, n)) : fallback;
    };

    this.config = {
      goalMode: modeOf(patch.goalMode, this.config.goalMode),
      goalManual: amountOf(patch.goalManual, this.config.goalManual),
      burstMode: modeOf(patch.burstMode, this.config.burstMode),
      burstManual: amountOf(patch.burstManual, this.config.burstManual),
      theme: THEMES.includes(patch.theme) ? patch.theme : this.config.theme,
    };

    // A goal that just switched mode should not wait for the next like to catch
    // up — the admin page is showing the number right now.
    this.updateGoal(Date.now());
    this.broadcast();
    return this.config;
  }

  // Wipes the session — ranking, total, goal and card history — while leaving
  // the configuration alone.
  reset() {
    clearTimeout(this.pendingTimer);
    this.clearState();
    // clearState drops back to the opening goal; a manual goal has to be put
    // straight back or the board would show 100 until the next like arrives.
    this.updateGoal(Date.now());
    this.broadcast();
  }

  clearState() {
    this.viewers = new Map(); // userId (or name) -> { id, name, avatar, likes, ... }
    this.totalLikes = 0;
    this.lastBroadcast = 0;
    this.pendingTimer = null;
    this.sessionStartedAt = Date.now();

    this.lastLikeAt = 0;
    this.likeLog = []; // { t, count } inside the rate window
    this.goal = GOAL_START;
    this.goalSetAt = Date.now();
    // Tổng tim tại thời điểm mục tiêu hiện tại được đặt. Thanh tiến độ đo từ
    // mốc này chứ không đo từ 0 — xem getState().
    this.goalFrom = 0;

    this.cardLog = []; // timestamps inside the budget window
    this.cardsTotal = 0;
    this.lastCardAt = 0;
  }

  handleLike(evt) {
    const meta = evt.meta || {};
    // Fall back to the display name when TikTok omits the numeric id, so an
    // anonymous-ish viewer still accumulates into one row instead of many.
    const key = meta.userId || evt.user || "?";
    const batch = Number(meta.likeCount) || 0;
    if (batch <= 0) return;
    const now = Date.now();

    // The whole room has been silent for longer than a viewer is kept: nobody
    // from before can still be "carrying on", so this counts as a new session.
    if (this.lastLikeAt && now - this.lastLikeAt > VIEWER_TTL_MS) this.clearState();
    this.lastLikeAt = now;
    this.pruneViewers(now);

    const existing = this.viewers.get(key) || {
      id: key,
      name: evt.user || "Ai đó",
      avatar: meta.avatar || null,
      likes: 0,
      burst: 0, // taps in the streak still running
      burstLevel: 0, // multiples of the threshold already celebrated in it
      lastTapAt: 0,
      celebratedAt: 0,
    };

    // Long enough since their last batch that they stopped and started again:
    // the streak — and any credit built up in it — begins from zero.
    if (now - existing.lastTapAt > BURST_GAP_MS) {
      existing.burst = 0;
      existing.burstLevel = 0;
    }
    existing.burst += batch;
    existing.lastTapAt = now;

    existing.likes += batch;
    existing.name = evt.user || existing.name;
    if (meta.avatar) existing.avatar = meta.avatar;
    this.viewers.set(key, existing);

    // Lấy thẳng tổng của phòng do TikTok gửi, để con số hiển thị TRÙNG KHỚP với
    // số tim đang chạy trên phiên live. Cộng dồn từng lô không bao giờ khớp
    // được: nối vào giữa buổi thì bỏ lỡ toàn bộ tim trước đó, và mỗi lần rớt
    // mạng lại hụt thêm một đoạn.
    //
    // Trước đây chỗ này cố tình KHÔNG dùng tổng phòng, vì sợ nối vào một phòng
    // đang có hàng triệu tim sẽ làm thanh tiến độ vô nghĩa. Nỗi lo đó có thật,
    // nhưng cách chữa đúng là đổi cách đo thanh tiến độ — nó đo từ mốc goalFrom
    // tới mục tiêu, chứ không đo từ 0 — chứ không phải hiển thị sai con số.
    const roomTotal = Number(evt.value) || 0;
    if (roomTotal > 0) {
      if (roomTotal < this.totalLikes * NEW_BROADCAST_RATIO) {
        // Tổng phòng tụt hẳn: streamer đã mở phiên live khác, đếm lại từ đầu.
        this.clearState();
        this.lastLikeAt = now;
        // Người vừa thả tim được giữ lại, nhưng số tim phải về đúng lô này —
        // không mang theo thành tích của phiên live trước sang phiên mới.
        existing.likes = batch;
        existing.burst = batch;
        existing.burstLevel = 0;
        this.viewers.set(key, existing);
      }
      // Không bao giờ để số lùi: tin nhắn tới lệch thứ tự sẽ làm thanh tiến độ
      // chạy giật lùi, nhìn như bảng đang gian lận.
      this.totalLikes = Math.max(this.totalLikes, roomTotal);
    } else {
      // TikTok không gửi tổng (hiếm, và nút Test ở trang quản trị cũng vậy):
      // lùi về cộng dồn để bảng vẫn nhúc nhích.
      this.totalLikes += batch;
    }

    this.likeLog.push({ t: now, count: batch });
    this.pruneLikeLog(now);

    this.updateGoal(now);
    this.considerCard(existing, now);

    this.scheduleBroadcast();
  }

  pruneViewers(now) {
    let removed = 0;
    for (const [key, viewer] of this.viewers) {
      if (now - viewer.lastTapAt <= VIEWER_TTL_MS) continue;
      this.viewers.delete(key);
      removed += 1;
    }
    return removed;
  }

  // Nothing arrives from someone who has left, so the expiry also has to be
  // checked on a clock — otherwise a quiet room keeps showing viewers who
  // stopped watching half an hour ago.
  sweep(now = Date.now()) {
    // Cả phòng im quá lâu: buổi đó đã khép. Xoá hẳn — tổng tim, mục tiêu, thẻ
    // — ngay bây giờ, chứ không đợi lượt tim đầu tiên của buổi sau: trước
    // 03-10-2026 bảng chỉ rụng người xem, còn tổng tim và mục tiêu của buổi
    // trước vẫn đứng trên OBS tới khi buổi mới có người thả tim.
    if (this.lastLikeAt && now - this.lastLikeAt > VIEWER_TTL_MS) {
      this.reset();
      return;
    }
    if (this.pruneViewers(now) > 0) this.broadcast();
  }

  // ---------- Tốc độ ----------
  pruneLikeLog(now) {
    while (this.likeLog.length && now - this.likeLog[0].t > RATE_WINDOW_MS) {
      this.likeLog.shift();
    }
  }

  likesPerSecond(now = Date.now()) {
    this.pruneLikeLog(now);
    if (this.likeLog.length === 0) return 0;
    // Measuring over the full window while only 20s of session exists would
    // report a third of the real pace, so the divisor grows with the session.
    const elapsed = now - this.sessionStartedAt;
    const span = Math.max(RATE_MIN_SPAN_MS, Math.min(RATE_WINDOW_MS, elapsed));
    let sum = 0;
    for (const entry of this.likeLog) {
      if (now - entry.t <= span) sum += entry.count;
    }
    return sum / (span / 1000);
  }

  // ---------- Mục tiêu ----------
  projectGoal(now) {
    const reach = this.likesPerSecond(now) * (GOAL_HORIZON_MS / 1000);
    const lead = Math.max(reach, GOAL_MIN_LEAD_ABS);
    // Rounded by the size of the *lead*, not of the goal. Rounding 21.787 by its
    // own magnitude snaps to 25.000 — which at a quiet 25 taps/minute is over an
    // hour away, so a goal meant as a rescue would land right back out of reach.
    const step = niceStep(lead);
    const goal = Math.ceil((this.totalLikes + lead) / step) * step;
    return goal > this.totalLikes ? goal : this.totalLikes + step;
  }

  // A live goal is only ever replaced (on being reached) or lowered (when the
  // room goes quiet). It is never raised mid-flight: that would slide the
  // progress bar backwards, which reads as the board cheating.
  updateGoal(now) {
    if (this.config.goalMode === "manual") {
      // Read as a rung rather than a finish line: pass 5.000 and the next goal
      // is 10.000, so the bar keeps its meaning for the rest of the stream.
      const step = this.config.goalManual;
      this.goal = Math.ceil((this.totalLikes + 1) / step) * step;
      // Mốc là nấc ngay dưới: thanh đo quãng giữa hai nấc liền nhau.
      this.goalFrom = this.goal - step;
      this.goalSetAt = now;
      return;
    }
    if (this.totalLikes >= this.goal) {
      // Vừa đạt mục tiêu (hoặc vừa nối vào giữa buổi live và tổng nhảy vọt lên):
      // đặt mục tiêu mới và lấy chính con số hiện tại làm mốc, để thanh bắt đầu
      // lại từ 0 thay vì đứng sát 100%.
      this.goalFrom = this.totalLikes;
      this.goal = this.projectGoal(now);
      this.goalSetAt = now;
      return;
    }
    if (now - this.goalSetAt < GOAL_RETARGET_AFTER_MS) return;
    // Nothing has been tapped yet. Rescuing a goal from a pace that was never
    // measured just walks the opening goal down to the floor before the first
    // viewer even arrives.
    if (!this.lastLikeAt) return;

    const perSecond = this.likesPerSecond(now);
    const remaining = this.goal - this.totalLikes;
    const eta = perSecond > 0 ? (remaining / perSecond) * 1000 : Infinity;
    if (eta <= GOAL_HOPELESS_MS) return;

    const rescued = this.projectGoal(now);
    if (rescued < this.goal) {
      this.goal = rescued;
      this.goalSetAt = now;
    }
  }

  // ---------- Thẻ Vua Tap Tap ----------
  // How long an unbroken streak has to be to earn the card, read off the room's
  // current pace: a busy room asks for more taps than a quiet one, so the honour
  // costs roughly the same effort either way.
  burstThreshold(now = Date.now()) {
    if (this.config.burstMode === "manual") return this.config.burstManual;
    const perMinute = this.likesPerSecond(now) * 60;
    return Math.max(BURST_MIN, roundNear(perMinute / BURST_RATE_DIVISOR));
  }

  pruneCardLog(now) {
    while (this.cardLog.length && now - this.cardLog[0] > CARD_BUDGET_WINDOW_MS) {
      this.cardLog.shift();
    }
  }

  considerCard(viewer, now) {
    if (now - this.sessionStartedAt < CARD_WARMUP_MS) return;

    const threshold = this.burstThreshold(now);
    const level = Math.floor(viewer.burst / threshold);
    // Nothing new crossed in this streak. Keeps a viewer who is still tapping
    // from re-earning the same card on every batch.
    if (level <= viewer.burstLevel) return;
    if (now - viewer.celebratedAt < CARD_VIEWER_GAP_MS) return;

    this.pruneCardLog(now);
    // Blocked candidates are deliberately not recorded: the streak stays over
    // the line, so the card fires as soon as the pacing allows, showing where
    // the viewer stands by then rather than where they stood when blocked.
    if (now - this.lastCardAt < CARD_MIN_GAP_MS + this.cardLog.length * CARD_GAP_STEP_MS) {
      return;
    }
    if (this.cardLog.length >= CARD_BUDGET) return;

    viewer.burstLevel = level;
    viewer.celebratedAt = now;
    this.lastCardAt = now;
    this.cardsTotal += 1;
    this.cardLog.push(now);

    this.emit("card", {
      id: viewer.id,
      name: viewer.name,
      avatar: viewer.avatar,
      likes: viewer.likes,
      threshold,
      // What they actually tapped in this streak, not the rounded rung they
      // cleared — the card claims a streak, so it should state the real one.
      burst: viewer.burst,
      multiplier: level,
    });
  }

  // ---------- Phát ----------
  // Likes arrive in bursts; repainting the overlay on every one would be wasted
  // work, so coalesce into at most one update per throttle window.
  scheduleBroadcast() {
    const since = Date.now() - this.lastBroadcast;
    if (since >= BROADCAST_THROTTLE_MS) {
      this.broadcast();
      return;
    }
    if (this.pendingTimer) return;
    this.pendingTimer = setTimeout(() => {
      this.pendingTimer = null;
      this.broadcast();
    }, BROADCAST_THROTTLE_MS - since);
  }

  broadcast() {
    this.lastBroadcast = Date.now();
    this.emit("update", this.getState());
  }

  getState(limit = 20) {
    const ranked = [...this.viewers.values()]
      .sort((a, b) => b.likes - a.likes)
      .slice(0, limit)
      .map((v, i) => ({ id: v.id, name: v.name, avatar: v.avatar, likes: v.likes, rank: i + 1 }));

    const now = Date.now();
    const goal = this.goal;
    return {
      top: ranked,
      totalLikes: this.totalLikes,
      goal,
      // Đo quãng từ lúc đặt mục tiêu tới mục tiêu, KHÔNG đo từ 0. Nối vào một
      // phòng đang có 2 triệu tim thì 2tr/2,05tr luôn ra 97% và thanh gần như
      // đứng yên; đo theo quãng thì nó chạy đúng phần vừa kiếm được.
      progress: goal > this.goalFrom
        ? Math.max(0, Math.min(1, (this.totalLikes - this.goalFrom) / (goal - this.goalFrom)))
        : 0,
      // Pacing figures — the overlay ignores these, the admin page shows them.
      likesPerMinute: Math.round(this.likesPerSecond(now) * 60),
      cardBurst: this.burstThreshold(now),
      cardsTotal: this.cardsTotal,
      config: { ...this.config },
      quyen: { rongVang: Boolean(this.duocDung("bxh-rong-vang")) },
    };
  }
}

module.exports = LikeLeaderboard;
