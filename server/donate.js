// Donate cloud -> hàng đợi cục bộ -> MỘT lớp phủ được cấp lượt phát.
// Không tự xác nhận tiền, không giả thành quà TikTok, không phát khi chưa có OBS.
const { EventEmitter } = require('node:events');
const { createHash, randomUUID } = require('node:crypto');

const TYPES = new Set(['thanks','voice','mystery','duck','dice','wheel','quiz','claw']);
const MAX_HISTORY = 300;
const RENDERER_TTL = 15000;
const MAX_EVENT_AGE = 10 * 60 * 1000;
const durationOf = type => ['mystery','quiz'].includes(type) ? 18000 : type === 'duck' ? 14000 : 12000;
const timestamp = value => typeof value === 'number' ? value : Date.parse(value);
// Dải xếp hạng top donate chạy ngang trên lớp phủ OBS. Vị trí/độ rộng tính theo % khung hình,
// x là tâm theo chiều ngang, y là mép trên — streamer kéo chỉnh trong mục Donate.
// Kiểu dải: khớp các khối .tk-* trong public/donate-overlay/ticker-themes.css.
const TICKER_STYLES = ['keo','meo','bien','dem','matcha'];
const TICKER_DEFAULT = { enabled:true, x:50, y:3, width:70, scale:1, style:'keo' };
const TOP_EVERY = 60 * 1000;
// Nút "Thử trên OBS" (30-10-2026): một lượt giả chỉ sống trong bộ nhớ app — không
// qua web, không vào hàng đợi, không ACK, không ghi lịch sử — để streamer thấy
// hiệu ứng và dải Top nằm đâu trên OBS khi chưa có ai donate thật.
// Lượt thử: khung chạy THU_KHUNG_MS; lớp phủ đang đọc thì giữ tới khi đọc xong (báo 'donate-thu-xong'), muộn nhất
// THU_MS rồi tự tắt (04-11-2026: trước cố định 12 giây → giọng AI tải về + chuông chùa xong là bị cắt giữa câu).
const THU_MS = 40 * 1000, THU_KHUNG_MS = 10500;
// Âm lượng (05-11-2026, chủ): % so với mức gốc, 0–200. giong = giọng đọc donate; chuong = mõ / chuông khi donate (bộ Chùa).
function cleanAmLuong(v = {}) { const mot = x => Number.isFinite(Number(x)) ? Math.min(200, Math.max(0, Math.round(Number(x)))) : 100; return { giong: mot(v?.giong), chuong: mot(v?.chuong) }; }
// Mỗi lần app khởi động một mã mới: lớp phủ OBS đang mở thấy mã khác lúc nó nạp thì tự nạp lại khi rảnh (04-11-2026 —
// trước đó cài bản mới mà nguồn OBS vẫn chạy code cũ tới khi Idol bấm Refresh).
const BAN_CHAY = Date.now().toString(36);
// Lớp phủ giữ khung tới khi đọc xong (tối đa +30 s, overlay.js GIU_THEM_MS) — quá hạn chỉ tính sau mốc này.
const GIU_DOC_MS = 35 * 1000;
// Công đức bộ Chùa (04-11-2026): Idol sửa được ở mục Donate (profile.congDuc, web lưu DonatePage.congDuc).
// Thiếu/sai thì dùng mặc định — trùng CONG_DUC_MAC_DINH bên web (src/lib/donate/cong-duc.ts).
// Lần 2 (04-11-2026, chủ): `muc` là các MỐC vui (số tiền + tên); bỏ thang chức vụ theo ngưỡng tiền tháng, thay bằng
// `danhHieu` = 7 tên cho Top 1–7 bảng công đức (lần 3: theo MÙA năm âm lịch) (Phật tổ → Chú tiểu nhí), hạng 8 trở đi là "Thí chủ".
// Tên trường `chucVu` trên lượt/dải Top giữ nguyên, nay mang danh hiệu theo hạng (web chốt lúc thanh toán).
const CONG_DUC_MAC_DINH = {
  muc: [[10000,'Công đức +1'],[20000,'Phước báu +10'],[50000,'Tích đức dày dày'],[100000,'Công đức vô lượng'],[200000,'Đại thí chủ'],[500000,'Bồ Tát ghi danh'],[1000000,'Đắc đạo tại chỗ']].map(([tu, ten]) => ({ tu, ten })),
  danhHieu: ['Phật tổ','Trụ trì','Đại sư','Sư thầy','Sư huynh','Chú tiểu','Chú tiểu nhí'],
};
// Lần 3 (04-11-2026): cấp dự án chùa là bậc KC CỐ ĐỊNH toàn hệ thống — nằm ở server/chua.js (DU_AN), không còn
// bảng VND do Idol sửa ở đây. congDuc.duAn cũ trên web bị bỏ qua.
const DANH_HIEU_NGOAI_TOP = 'Thí chủ';
// Mỗi nhóm giữ đúng số phần tử; nhóm nào sai (thiếu, không tăng dần, tên rỗng) thì lấy mặc định của nhóm đó.
// Khoá cũ `chucVu` (thang ngưỡng) bị bỏ qua.
function congDucCua(value) {
  const ra = {};
  for (const [nhom, macDinh] of Object.entries(CONG_DUC_MAC_DINH)) {
    const ds = Array.isArray(value?.[nhom]) ? value[nhom] : null;
    if (nhom === 'danhHieu') {
      const tot = ds && ds.length === macDinh.length && ds.every(x => typeof x === 'string' && x.trim());
      ra[nhom] = (tot ? ds : macDinh).map(x => x.trim().slice(0, 40));
      continue;
    }
    const tot = ds && ds.length === macDinh.length && ds.every((x, i) => x && Number.isSafeInteger(x.tu) && typeof x.ten === 'string' && x.ten.trim() && (i === 0 || x.tu > ds[i - 1].tu));
    ra[nhom] = (tot ? ds : macDinh).map(x => ({ tu: x.tu, ten: x.ten.trim().slice(0, 40) }));
  }
  return ra;
}
// Chỉ số mức lớn nhất có tu ≤ số tiền (dưới mức đầu vẫn là 0) — khớp mucCua bên web.
function mucCua(cfg, soTien) { let i = 0; cfg.muc.forEach((m, k) => { if (Number(soTien) >= m.tu) i = k; }); return i; }
// Danh hiệu theo hạng mùa (năm âm lịch) — khớp danhHieuCua bên web: hạng 1..7 → danhHieu[hang-1], hạng sau → "Thí chủ", chưa có hạng → null.
function danhHieuCua(cfg, hang) { return Number.isInteger(hang) && hang > 0 ? (hang <= cfg.danhHieu.length ? cfg.danhHieu[hang - 1] : DANH_HIEU_NGOAI_TOP) : null; }
const THU_MAU = [
  // Lời nhắn mẫu TRÙNG câu web đọc cho lượt thử (/tieng-mau, src/lib/donate/service.ts) — màn hình và giọng khớp nhau.
  { type:'thanks', message:'Chúc idol live thật vui nha!' },
  { type:'quiz', message:'Chúc idol live thật vui nha!', options:{ question:'Idol thích màu gì nhất?', answers:['Hồng','Xanh','Tím','Vàng'] }, result:{ index:0, label:'Đáp án: Hồng' } },
  { type:'voice', message:'Chúc idol live thật vui nha!' },
];
const THU_TOP = [{ name:'Bạn dễ thương', amount:200000, chucVu:'Phật tổ' }, { name:'Fan cứng', amount:100000, chucVu:'Trụ trì' }, { name:'Người donate sẽ hiện ở đây', amount:50000, chucVu:'Đại sư' }];
// Khung cảm ơn (thẻ hiệu ứng donate) trên lớp phủ — 31-10-2026: x/y = TÂM thẻ (% khung hình),
// scale 0,4–1,6, kiểu dùng chung bảng màu với dải (.tk-* trong ticker-themes.css). Mặc định = giữa
// khung, kiểu Đêm sao: đúng dáng cũ trước khi có tuỳ chỉnh.
const CARD_DEFAULT = { x:50, y:50, scale:1, style:'dem' };
// Ba bộ giao diện (31-10-2026): MỘT lựa chọn (appearance.theme trên web) áp cho trang người xem,
// khung cảm ơn, dải Top và trò chơi. Mẫu cũ → gumballz-live. Bộ trả phí (BO_TRA_PHI): khung xem trước trong
// app luôn hiện; nguồn OBS chỉ hiện khi tính năng của bộ đó đang được dùng.
// 03-11-2026: thêm năm bộ trả phí Noel · Hoàng Kim · Ngân Hà · Anh Đào · Tết — mỗi bộ một tính năng
// trọn đời 149 KC (khớp BO_TRA_PHI bên web, src/lib/donate/domain.ts).
const BO_GIAO_DIEN = ['gumballz-live','trongsuot','dangyeu','noel','hoangkim','nganha','anhdao','tet','chua'];
const BO_TRA_PHI = { dangyeu:'giao-dien-dang-yeu', noel:'giao-dien-noel', hoangkim:'giao-dien-hoang-kim', nganha:'giao-dien-ngan-ha', anhdao:'giao-dien-anh-dao', tet:'giao-dien-tet', chua:'giao-dien-chua' };
const boGiaoDien = value => BO_GIAO_DIEN.includes(value) ? value : 'gumballz-live';
function cleanCard(value = {}) {
  const num = (v, min, max, d) => Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Math.round(Number(v) * 10) / 10)) : d;
  return { x: num(value.x, 0, 100, CARD_DEFAULT.x), y: num(value.y, 0, 100, CARD_DEFAULT.y),
    scale: Number.isFinite(Number(value.scale)) ? Math.min(1.6, Math.max(.4, Math.round(Number(value.scale) * 100) / 100)) : CARD_DEFAULT.scale,
    style: TICKER_STYLES.includes(value.style) ? value.style : CARD_DEFAULT.style };
}
function cleanTicker(value = {}) {
  const num = (v, min, max, d) => Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Math.round(Number(v) * 10) / 10)) : d;
  return { enabled: value.enabled === undefined ? TICKER_DEFAULT.enabled : value.enabled === true,
    x: num(value.x, 0, 100, TICKER_DEFAULT.x), y: num(value.y, 0, 95, TICKER_DEFAULT.y), width: num(value.width, 20, 100, TICKER_DEFAULT.width),
    scale: Number.isFinite(Number(value.scale)) ? Math.min(2, Math.max(.6, Math.round(Number(value.scale) * 100) / 100)) : TICKER_DEFAULT.scale,
    style: TICKER_STYLES.includes(value.style) ? value.style : TICKER_DEFAULT.style };
}

class Donate extends EventEmitter {
  constructor({ settings, cloud, now = Date.now, pollMs = 4000, timers = true, duocDung = () => false, batKhiMo = false } = {}) {
    super();
    this.duocDung = duocDung;
    // Mở app (hoặc đăng nhập tài khoản) là Donate BẬT nhận (03-11-2026, chủ) — tắt bằng nút trượt chỉ có
    // hiệu lực tới lần mở app sau. Test để tắt (mặc định false) cho các ca kiểm "đang tắt thì không nhận".
    this.batKhiMo = batKhiMo;
    if (!settings || !cloud) throw new Error('Donate cần kho cấu hình và kết nối cloud.');
    this.settings = settings; this.cloud = cloud; this.now = now;
    this.identity = null; this.local = this.empty(); this.profile = null; this.setup = null;
    this.viewers = new Map(); this.outputId = null; this.error = ''; this.lastSyncAt = null;
    this.syncing = false; this.lastReveal = false; this.closed = false; this.top = []; this.topAt = 0;
    this.syncIdentity();
    if (timers) {
      this.timer = setInterval(() => this.cycle().catch(() => {}), pollMs); this.timer.unref?.();
      this.watchTimer = setInterval(() => this.watch(), 750); this.watchTimer.unref?.();
    }
  }
  empty() { return { enabled:false, paused:false, history:[], active:null, acks:[] }; }
  who() { const status = this.cloud.status?.(); return status?.loggedIn && status?.username ? String(status.username) : null; }
  key(identity = this.identity) { return 'donate_v1_' + createHash('sha256').update(identity || '').digest('hex').slice(0,32); }
  syncIdentity() {
    const next = this.who();
    if (next === this.identity) return false;
    this.identity = next; this.profile = null; this.setup = null; this.top = []; this.topAt = 0; this.error = ''; this.lastSyncAt = null; this.local = this.empty(); this.outputId = null;
    if (next) {
      try {
        const saved = JSON.parse(this.settings.get(this.key()) || '{}');
        this.local = { ...this.empty(), ...saved, history:Array.isArray(saved.history)?saved.history.slice(-MAX_HISTORY):[], acks:Array.isArray(saved.acks)?saved.acks:[] };
        // Khởi động lại hoặc đổi tài khoản đều không phát lại lượt đã bắt đầu.
        if(this.local.active?.phase==='playing'){
          const old=this.local.active;this.record(old.event,'expired');
          if(old.leaseToken)this.local.acks.push({id:old.event.id,leaseToken:old.leaseToken,status:'expired'});
          this.local.active=null;this.persist();
        }
      } catch { this.error = 'Không đọc được lịch sử donate cục bộ.'; }
      if (this.batKhiMo && !this.local.enabled) { this.local.enabled = true; this.persist(); }
    }
    this.broadcast(); return true;
  }
  persist() { if (this.identity) this.settings.set(this.key(), JSON.stringify(this.local)); }
  alive() {
    const cutoff = this.now() - RENDERER_TTL;
    for (const [id, viewer] of this.viewers) if (viewer.seenAt < cutoff) this.viewers.delete(id);
    const output = this.viewers.get(this.outputId);
    if (!output || output.preview) this.outputId = [...this.viewers].find(([,viewer]) => !viewer.preview)?.[0] || null;
    return this.outputId;
  }
  state() {
    this.syncIdentity();
    return { enabled:this.local.enabled, paused:this.local.paused, loggedIn:!!this.identity, connected:!!this.lastSyncAt&&!this.error,
      error:this.error, lastSyncAt:this.lastSyncAt, rendererReady:!!this.alive(), active:this.publicActive(),
      history:[...this.local.history].reverse(), pendingAcks:this.local.acks.length, profile:this.profile, setup:this.setup, ticker:cleanTicker(this.local.ticker), card:cleanCard(this.local.card), amLuong:cleanAmLuong(this.local.amLuong), giaoDien:this.giaoDien(), top:this.top };
  }
  publicActive() {
    const item = this.local.active;
    if (!item || item.phase!=='playing') return null;
    const elapsed = (this.local.paused&&item.pausedAt?item.pausedAt:this.now()) - item.startedAt;
    const reveal = elapsed >= item.durationMs * .6;
    const event = item.event;
    const { correctIndex, ...options } = event.options || {};
    // 04-11-2026: chuyển dư thì web tính giọng / danh hiệu / bảng xếp hạng theo paidAmount — lớp phủ cũng cần số này.
    const paidAmount = Number.isSafeInteger(event.paidAmount) && event.paidAmount > event.amount && event.paidAmount <= 100000000000 ? event.paidAmount : null;
    return { id:event.id, donorName:event.donorName, amount:event.amount, paidAmount, type:event.type, message:event.message,
      chucVu:typeof event.chucVu==='string'&&event.chucVu.trim()?event.chucVu.trim().slice(0,40):null, tts:!!event.tts, voice:event.voice || 'vi-standard', options:event.type==='mystery'&&!reveal?{}:options,
      result:['quiz','mystery'].includes(event.type)&&!reveal?undefined:event.result,
      startedAt:item.startedAt, durationMs:item.durationMs, paused:this.local.paused, pausedAt:item.pausedAt };
  }
  broadcast() {
    const real = this.publicActive();
    const demo = this.demo && this.demo.until > this.now() ? this.demo : null;
    // Lượt thật luôn được ưu tiên; lượt thử chỉ lấp chỗ trống.
    const thu = !real && !!demo;
    const active = real || (thu ? { ...demo.active, paused:false } : null);
    const top = thu && !this.top.length ? THU_TOP : this.top;
    const gd = this.giaoDien();
    // Lần 3 (04-11-2026): bộ Chùa → dải Top là bảng công đức MÙA tính bằng KC (server/chua.js hỏi web), mỗi dòng có `kc`.
    // Chưa có số thì giữ dải cũ; lượt thử mà trống thì dùng mẫu quy ra KC.
    let topChua = null; try { topChua = this.topChua?.() || null; } catch {}
    const topCua = bo => bo !== 'chua' || !topChua ? top : topChua.length || !thu ? topChua : THU_TOP.map(r => ({ ...r, kc: Math.floor(r.amount / 304) }));
    // Lớp phủ chỉ cần cấu hình công đức (mốc + tên mức) — không gửi cả hồ sơ (tài khoản ngân hàng…).
    const profile = this.profile ? { congDuc: congDucCua(this.profile.congDuc) } : undefined;
    for (const [id, viewer] of this.viewers) {
      try { viewer.send({ ban:BAN_CHAY, amLuong:cleanAmLuong(this.local.amLuong), active, thu, profile, bo:viewer.preview?gd.chon:gd.hieuLuc, ticker:cleanTicker(this.local.ticker), card:cleanCard(this.local.card), top:topCua(viewer.preview?gd.chon:gd.hieuLuc), paused:this.local.paused, allowed:!thu&&!viewer.preview&&id===this.outputId, thuTieng:thu&&!viewer.preview&&id===this.outputId, audioAllowed:id===this.local.active?.audioOutputId, playbackToken:this.local.active&&id===this.outputId?this.local.active.playbackToken:null }); } catch {}
    }
    this.emit('change');
  }
  register(id, { preview = false } = {}, send) {
    this.syncIdentity(); this.viewers.set(id,{preview:!!preview,seenAt:this.now(),send});
    const before=this.outputId; this.alive();
    if (this.local.active && this.outputId !== before) { this.local.active.playbackToken=randomUUID(); this.persist(); }
    this.broadcast(); this.cycle().catch(()=>{});
  }
  heartbeat(id) { const viewer=this.viewers.get(id); if(viewer) {viewer.seenAt=this.now();this.alive();} }
  unregister(id) {
    this.viewers.delete(id); const before=this.outputId; this.alive();
    if (this.local.active && this.outputId !== before) { this.local.active.playbackToken=randomUUID(); this.persist(); }
    this.broadcast();
  }
  // Bộ đã chọn (nhớ trên máy, để mở app mà chưa hỏi web vẫn đúng bộ) và bộ thật sự lên OBS.
  giaoDien() {
    const chon = boGiaoDien(this.local.bo);
    // daMua: bộ đang chọn dùng được chưa (bộ miễn phí luôn được); daMuaBo: các bộ trả phí đã mua (nhãn trên thẻ).
    // Bộ Chùa đi kèm Trò chơi nâng cấp (04-11-2026, lần 4): còn hạn "tro-choi-chua" là dùng được — khớp QUYEN_KEM bên web.
    const daMuaBo = Object.keys(BO_TRA_PHI).filter(bo => this.duocDung(BO_TRA_PHI[bo]) || (bo === 'chua' && this.duocDung('tro-choi-chua')));
    const daMua = !BO_TRA_PHI[chon] || daMuaBo.includes(chon);
    return { chon, daMua, daMuaBo, maTinhNang: BO_TRA_PHI[chon] || null, hieuLuc: daMua ? chon : 'gumballz-live' };
  }
  nhoBo() {
    const bo = boGiaoDien(this.profile?.appearance?.theme);
    if (bo !== this.local.bo) { this.local.bo = bo; this.persist(); }
  }
  thu(loai) {
    if (this.local.active?.phase === 'playing') throw new Error('Đang phát một lượt donate thật — thử lại sau khi phát xong.');
    // Có `loai` (nút chạy thử trò chơi ở màn Idol thấy) thì thử đúng trò đó; không thì xoay vòng.
    const mau = THU_MAU.find(m => m.type === loai) || THU_MAU[(this.thuLan = ((this.thuLan || 0) + 1)) % THU_MAU.length];
    const now = this.now();
    // Có giọng đọc (04-11-2026) để nghe thử trên OBS; bộ Chùa thì mỗi lần thử lên một mức (theo cấu hình công đức
    // của Idol) để nghe đủ giọng + mõ/chuông chú tiểu → Phật tổ, kèm một danh hiệu Top 1–7 mẫu xoay vòng (chucVu).
    const chua = this.giaoDien().hieuLuc === 'chua', cd = congDucCua(this.profile?.congDuc);
    const muc = chua ? (this.thuMoc = ((this.thuMoc ?? -1) + 1)) % cd.muc.length : null;
    const amount = chua ? cd.muc[muc].tu : 50000;
    const chucVu = chua ? danhHieuCua(cd, ((this.thuChucVu = ((this.thuChucVu ?? -1) + 1)) % cd.danhHieu.length) + 1) : null;
    this.demo = { until: now + THU_MS, active: { id:'thu-' + randomUUID(), donorName:'Người xem thử', amount, chucVu, muc, type:mau.type,
      message:mau.message, tts:true, voice:'vi-standard', options:mau.options || {}, result:mau.result, startedAt:now, durationMs:THU_KHUNG_MS } };
    clearTimeout(this.demoTimer);
    this.demoTimer = setTimeout(() => { this.demo = null; this.broadcast(); }, THU_MS);
    this.demoTimer.unref?.();
    this.broadcast();
    return { ...this.state(), thu:{ type:mau.type, giay:Math.round(THU_KHUNG_MS / 1000), daiBat:cleanTicker(this.local.ticker).enabled } };
  }
  // Tiếng đọc tiếng Việt (04-11-2026): lớp phủ hỏi mp3 của lượt ĐANG phát (thật hoặc thử); web tạo giọng bằng AI
  // và lưu đệm, ở đây giữ thêm vài bản trong RAM để không hỏi lại. Lượt thử dùng lời mẫu (/tieng-mau).
  tiengDoc(id) {
    const thu = this.demo?.active?.id === id ? this.demo.active : null;
    const that = this.local.active?.event?.id === id ? this.local.active.event : null;
    if (!thu && !(that && that.tts)) throw Object.assign(new Error('Lượt này không có giọng đọc.'), { status: 404 });
    this.amDem ||= new Map();
    if (!this.amDem.has(id)) {
      const lay = thu
        ? this.cloud.donateAmThanh(`/tieng-mau?bo=${encodeURIComponent(this.giaoDien().hieuLuc)}&muc=${Number.isInteger(thu.muc) ? thu.muc : mucCua(congDucCua(this.profile?.congDuc), thu.amount)}&so=${thu.amount}&giong=${encodeURIComponent(thu.voice || 'vi-standard')}&loai=${encodeURIComponent(thu.type || '')}`)
        : this.cloud.donateAmThanh(`/events/${encodeURIComponent(id)}/tieng`);
      this.amDem.set(id, lay); lay.catch(() => this.amDem.delete(id));
      while (this.amDem.size > 12) this.amDem.delete(this.amDem.keys().next().value);
    }
    return this.amDem.get(id);
  }
  controls({ enabled, paused, ticker, card, amLuong } = {}) {
    this.syncIdentity();
    if (amLuong !== undefined) { if (!amLuong || typeof amLuong !== 'object') throw new Error('Âm lượng không hợp lệ.'); this.local.amLuong = cleanAmLuong({ ...cleanAmLuong(this.local.amLuong), ...amLuong }); }
    if (ticker !== undefined) { if (!ticker || typeof ticker !== 'object') throw new Error('Cài đặt dải xếp hạng không hợp lệ.'); this.local.ticker = cleanTicker({ ...cleanTicker(this.local.ticker), ...ticker }); }
    if (card !== undefined) { if (!card || typeof card !== 'object') throw new Error('Cài đặt khung cảm ơn không hợp lệ.'); this.local.card = cleanCard({ ...cleanCard(this.local.card), ...card }); }
    if (enabled !== undefined && typeof enabled !== 'boolean') throw new Error('Trạng thái Donate không hợp lệ.');
    if (paused !== undefined && typeof paused !== 'boolean') throw new Error('Trạng thái tạm dừng không hợp lệ.');
    if (enabled !== undefined) this.local.enabled=enabled;
    if (paused !== undefined) {
      const active=this.local.active;
      if(paused&&!this.local.paused&&active?.phase==='playing')active.pausedAt=this.now();
      if(!paused&&this.local.paused&&active?.phase==='playing'&&active.pausedAt){active.startedAt+=this.now()-active.pausedAt;delete active.pausedAt;}
      this.local.paused=paused;
    }
    this.persist(); this.broadcast(); this.cycle().catch(()=>{}); return this.state();
  }
  async config() {
    this.syncIdentity(); if(!this.identity) throw new Error('Đăng nhập tài khoản GumballZ để thiết lập Donate.');
    const owner=this.identity; const result=await this.cloud.donate('/config');
    if(this.who()!==owner) throw new Error('Tài khoản đã thay đổi. Vui lòng tải lại.');
    this.profile={...(result.profile||{}),...(result.config||{})};this.nhoBo(); this.setup=result.setup||null; this.error='';this.lastSyncAt=this.now();this.broadcast();return result;
  }
  async saveConfig(body) {
    this.syncIdentity(); if(!this.identity) throw new Error('Đăng nhập tài khoản GumballZ để thiết lập Donate.');
    const owner=this.identity; const result=await this.cloud.donate('/config',{method:'POST',body});
    if(this.who()!==owner) throw new Error('Tài khoản đã thay đổi. Vui lòng tải lại.');
    this.profile={...(result.profile||{}),...(result.config||{})};this.nhoBo();this.setup=result.setup||null;this.error='';this.lastSyncAt=this.now();this.broadcast();return result;
  }
  async webhookSecret() {
    this.syncIdentity();if(!this.identity)throw new Error('Đăng nhập tài khoản GumballZ để thiết lập Donate.');
    const owner=this.identity;const result=await this.cloud.donate('/webhook-secret',{method:'POST',body:{}});
    if(this.who()!==owner)throw new Error('Tài khoản đã thay đổi. Vui lòng tải lại.');
    this.setup={...(this.setup||{}),hasWebhookSecret:true,webhookVerifiedAt:null,ready:false};this.broadcast();return result;
  }
  valid(event) {
    return event && typeof event.id==='string' && event.id.length<=180 && TYPES.has(event.type)
      && Number.isSafeInteger(event.amount) && event.amount>=10000 && event.amount<=5000000
      && typeof event.donorName==='string' && event.donorName.length<=60
      && typeof event.message==='string' && event.message.length<=255
      && Number.isFinite(timestamp(event.paidAt));
  }
  stale(event) { const expires=timestamp(event.expiresAt); return this.now()-timestamp(event.paidAt)>MAX_EVENT_AGE || (Number.isFinite(expires)&&expires<=this.now()); }
  record(event,status) {
    const index=this.local.history.findIndex(item=>item.id===event.id);
    // Lịch sử có NỘI DUNG (04-11-2026 khuya, chủ): lời nhắn + câu đố (câu hỏi, đáp án, đáp án đúng) để xem lại sau buổi live.
    const o=event.options&&typeof event.options==='object'?event.options:{};
    const hoi=(event.type==='quiz'||event.type==='mystery')&&typeof o.question==='string'?{question:o.question.slice(0,120),answers:Array.isArray(o.answers)?o.answers.filter(a=>typeof a==='string').slice(0,4).map(a=>a.slice(0,40)):[],dung:Number.isInteger(o.correctIndex)?o.correctIndex:Number.isInteger(event.result?.index)?event.result.index:null}:null;
    const record={id:event.id,donorName:event.donorName,amount:event.amount,type:event.type,message:typeof event.message==='string'?event.message.slice(0,300):'',...(hoi?{hoi}:{}),paidAt:event.paidAt,status,at:this.now()};
    if(index>=0)this.local.history[index]=record;else this.local.history.push(record);
    this.local.history=this.local.history.slice(-MAX_HISTORY);
  }
  async ackStored(owner) {
    for(const item of [...this.local.acks]) {
      if(this.who()!==owner)return;
      try {
        await this.cloud.donate(`/events/${encodeURIComponent(item.id)}/ack`,{method:'POST',body:{leaseToken:item.leaseToken,status:item.status}});
      } catch(error) { if(![404,409,410].includes(error.status))throw error; }
      if(this.who()!==owner)return;
      this.local.acks=this.local.acks.filter(ack=>ack.id!==item.id);this.persist();
    }
  }
  finish(status='completed') {
    const active=this.local.active;if(!active)return false;
    this.record(active.event,status);
    if(active.leaseToken)this.local.acks.push({id:active.event.id,leaseToken:active.leaseToken,status});
    this.local.active=null;this.lastReveal=false;this.persist();this.broadcast();this.cycle().catch(()=>{});return true;
  }
  ended(id,{eventId,playbackToken}={}) {
    this.syncIdentity();const active=this.local.active;
    if(!active||active.phase!=='playing'||this.local.paused||id!==this.outputId||eventId!==active.event.id||playbackToken!==active.playbackToken)return false;
    // Không chấp nhận kết thúc ngay khi sự kiện vừa được nhận.
    if(this.now()<active.startedAt+active.durationMs-500)return false;
    return this.finish('completed');
  }
  // Lớp phủ đọc xong lượt thử (khung đã chạy hết THU_KHUNG_MS) → tắt ngay, khỏi chờ THU_MS.
  thuXong({ id } = {}) {
    const d = this.demo?.active; if (!d || id !== d.id || this.now() < d.startedAt + d.durationMs - 500) return false;
    clearTimeout(this.demoTimer); this.demo = null; this.broadcast(); return true;
  }
  skip() { this.syncIdentity();this.finish('skipped');return this.state(); }
  watch() {
    this.syncIdentity();const before=this.outputId;this.alive();
    if(before!==this.outputId) {if(this.local.active){this.local.active.playbackToken=randomUUID();this.persist();}this.broadcast();}
    const active=this.local.active;if(!active||active.phase!=='playing')return;
    const played=(this.local.paused&&active.pausedAt?active.pausedAt:this.now())-active.startedAt;
    if(played>=active.durationMs*.6&&!this.lastReveal){this.lastReveal=true;this.broadcast();}
    // Quá tuổi chỉ lưu "hết lượt phát", không báo đã phát khi OBS đã đóng.
    if(this.stale(active.event)||(!this.local.paused&&this.now()>active.startedAt+active.durationMs+GIU_DOC_MS))this.finish('expired');
  }
  async startActive(owner) {
    const active=this.local.active;
    if(!active||active.phase!=='claimed'||this.local.paused||!this.local.enabled||!this.alive())return;
    if(this.stale(active.event)){this.finish('expired');return;}
    // Cloud chốt PLAYING trước khi gửi khung hình đầu tiên, chống hai máy phát.
    try {
      await this.cloud.donate(`/events/${encodeURIComponent(active.event.id)}/ack`,{method:'POST',body:{leaseToken:active.leaseToken,status:'started'}});
    } catch(error) {
      if([404,409,410].includes(error.status)){
        // CLAIMED hết hạn chưa hề phát: bỏ claim cũ, để cloud quyết định có cấp
        // lại hay không. Không đưa vào lịch sử chống lặp trước khi đã bắt đầu.
        if(error.status!==409||this.stale(active.event))this.record(active.event,'expired');
        this.local.active=null;this.persist();this.broadcast();return;
      }
      throw error;
    }
    if(this.who()!==owner)return;
    active.phase='playing';active.startedAt=this.now();active.lastHeartbeatAt=this.now();active.audioOutputId=this.outputId;this.persist();this.broadcast();
  }
  async cycle() {
    if(this.closed||this.syncing)return;
    this.syncIdentity();if(!this.identity)return;
    const owner=this.identity;this.syncing=true;
    try {
      await this.ackStored(owner);
      if(this.who()!==owner)return;
      await this.refreshTop(owner);
      if(this.local.active?.phase==='playing') {
        const active=this.local.active;
        if(this.now()-(active.lastHeartbeatAt||0)>=8000) {
          await this.cloud.donate(`/events/${encodeURIComponent(active.event.id)}/heartbeat`,{method:'POST',body:{leaseToken:active.leaseToken}});
          if(this.who()===owner){active.lastHeartbeatAt=this.now();this.persist();}
        }
        return;
      }
      if(this.local.active){await this.startActive(owner);return;}
      if(!this.local.enabled||this.local.paused||!this.alive())return;
      const response=await this.cloud.donate('/events?limit=20');
      if(this.who()!==owner)return;
      this.error='';this.lastSyncAt=this.now();
      for(const event of response.events||[]) {
        if(!this.valid(event))continue;
        if(this.local.history.some(item=>item.id===event.id))continue;
        const claim=await this.cloud.donate(`/events/${encodeURIComponent(event.id)}/claim`,{method:'POST',body:{}});
        if(this.who()!==owner)return;
        const claimed=claim.event||event;
        if(!claim.leaseToken||!this.valid(claimed))throw new Error('Máy chủ trả lượt donate không hợp lệ.');
        if(this.stale(claimed)) {
          this.record(claimed,'expired');this.local.acks.push({id:claimed.id,leaseToken:claim.leaseToken,status:'expired'});this.persist();await this.ackStored(owner);continue;
        }
        // Mất renderer/đổi công tắc trong lúc đợi mạng: giữ một lượt, chưa phát.
        this.local.active={event:claimed,leaseToken:claim.leaseToken,phase:'claimed',startedAt:null,durationMs:Math.max(1000,Math.min(60000,Number(claimed.durationMs)||durationOf(claimed.type))),playbackToken:randomUUID()};
        this.lastReveal=false;this.persist();await this.startActive(owner);break;
      }
    } catch(error) {if(this.who()===owner)this.error=error.status===404?'Máy chủ chưa bật Donate. Cần triển khai phần website.':error.message||'Chưa kết nối được Donate.';}
    finally{this.syncing=false;this.emit('change');}
  }
  // Top 20 trong 30 ngày, hỏi máy chủ mỗi phút. Web cũ chưa có /top (404) thì để trống, không báo lỗi Donate.
  async refreshTop(owner) {
    if (!this.local.enabled || this.now() - this.topAt < TOP_EVERY) return;
    this.topAt = this.now();
    try {
      const result = await this.cloud.donate('/top');
      if (this.who() !== owner) return;
      const next = (Array.isArray(result.top) ? result.top : []).filter(row => row && typeof row.name === 'string' && Number.isFinite(Number(row.amount))).slice(0, 20).map(row => ({ name: row.name.slice(0, 60), amount: Number(row.amount), ...(typeof row.chucVu === 'string' && row.chucVu.trim() ? { chucVu: row.chucVu.trim().slice(0, 40) } : {}) }));
      if (JSON.stringify(next) !== JSON.stringify(this.top)) { this.top = next; this.broadcast(); }
    } catch {}
  }
  attachSocket(socket) {
    socket.on('donate-register',data=>this.register(socket.id,{preview:data?.preview===true},payload=>socket.emit('donate-playback',payload)));
    socket.on('donate-heartbeat',()=>this.heartbeat(socket.id));
    socket.on('donate-ended',data=>this.ended(socket.id,data));
    socket.on('donate-thu-xong',data=>this.thuXong(data));
    socket.on('disconnect',()=>this.unregister(socket.id));
  }
  close(){this.closed=true;clearInterval(this.timer);clearInterval(this.watchTimer);this.viewers.clear();}
}
module.exports=Donate;
// Hàm thuần cho test (tools/thu-donate.js).
Object.assign(module.exports,{congDucCua,mucCua,danhHieuCua,CONG_DUC_MAC_DINH});
