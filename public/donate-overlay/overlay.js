(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  const preview = params.get('preview') === '1';
  const muted = params.get('muted') === '1';
  // ?mau=1 (màn "Idol thấy" trong mục Donate): luôn có một khung cảm ơn MẪU đứng yên để kéo
  // chỗ / đổi kiểu, không chữ chờ, không viền xem trước. Lượt thật / lượt thử vẫn đè lên nó.
  const mau = preview && params.get('mau') === '1';
  if (mau) document.body.classList.add('mau');
  // Bộ giao diện (31-10-2026; thêm năm bộ 03-11): gumballz-live · trongsuot · dangyeu · noel · hoangkim · nganha · anhdao · tet — áp cùng lúc cho dải Top, khung cảm ơn
  // và cảnh trò chơi. Máy chủ app gửi `bo` (OBS: bộ thật sự được dùng; xem trước: bộ đang chọn);
  // mục Donate gửi `gumballz-bo-draft` khi đang chọn mà chưa lưu.
  let bo = 'gumballz-live', draftBo = null;
  const boHienTai = () => draftBo || bo;
  // Năm bộ trả phí 03-11-2026: ảnh + màu ở ticker-themes.css (.tk-<bộ>), kiểu chung .bo-anh ở overlay.css.
  // HAT = hiệu ứng riêng của bộ, vẽ bằng hạt ảnh trong #bo-hat (giống #decor của trang người xem bên web).
  const HAT = { noel:{kieu:'roi',so:18}, hoangkim:{kieu:'lap-lanh',so:14}, nganha:{kieu:'lap-lanh',so:12,saoBang:2}, anhdao:{kieu:'roi-xoay',so:14}, tet:{kieu:'roi-xoay',so:12}, chua:{kieu:'roi-xoay',so:12} };
  const lopBo = id => `tk-${id}${HAT[id] ? ' bo-anh' : ''}`;
  let hatCua = '';
  function veHat(id) {
    const lop = byId('bo-hat'), h = HAT[id];
    lop.hidden = !h; if (!h || hatCua === id) return; hatCua = id; lop.dataset.kieu = h.kieu;
    const r = (a, b) => a + Math.random() * (b - a);
    const hat = Array.from({ length: h.so }, () => { const el = document.createElement('span'); const d = h.kieu === 'lap-lanh' ? r(2.2, 4.5) : r(5, 10);
      el.style.cssText = `--x:${r(0, 96).toFixed(1)}%;--y:${r(0, 92).toFixed(1)}%;--s:${Math.round(r(12, 28))}px;--d:${d.toFixed(1)}s;--t:${(-r(0, d)).toFixed(1)}s;--dx:${Math.round(r(-50, 50))}px`; return el; });
    const sao = Array.from({ length: h.saoBang || 0 }, (_, i) => { const el = document.createElement('span'); el.className = 'sao-bang'; el.style.cssText = `--x:${r(55, 100).toFixed(0)}%;--y:${r(0, 30).toFixed(0)}%;--t:${-(i * 3.4 + r(0, 2)).toFixed(1)}s`; return el; });
    lop.replaceChildren(...hat, ...sao);
  }
  // Bộ Chùa (04-11-2026, chủ): số tiền nằm GIỮA khung thành "+50.000 CÔNG ĐỨC" kèm mức công đức vui; lời trên
  // khung / dải Top đổi sang lời nhà chùa; mõ gõ "+1 công đức" (CSS).
  // 04-11-2026: số tiền + tên 7 mốc công đức lấy từ cấu hình của Idol (profile.congDuc, mục Donate gửi bản nháp qua
  // 'gumballz-congduc-draft'); thiếu thì dùng mặc định trùng web (src/lib/donate/cong-duc.ts). Lần 2 (04-11-2026, chủ): tên
  // mốc là câu vui ("Bồ Tát ghi danh", "Đắc đạo tại chỗ"…); chú tiểu → Phật tổ chuyển thành danh hiệu Top 1–7 (chucVu).
  // Biểu tượng + câu phụ đi theo CHỈ SỐ mốc (0..6), không theo số tiền.
  const MUC_MAC_DINH = [[10000,'Công đức +1'],[20000,'Phước báu +10'],[50000,'Tích đức dày dày'],[100000,'Công đức vô lượng'],[200000,'Đại thí chủ'],[500000,'Bồ Tát ghi danh'],[1000000,'Đắc đạo tại chỗ']].map(([tu,ten]) => ({ tu, ten }));
  const CO_EMOJI = /\p{Extended_Pictographic}/u;
  const CAU_VUI = [['🪵','Mõ vừa kêu "cốc" một tiếng'],['🪷','Kiếp sau đẹp hơn kiếp này một xíu'],['🙏','Nghiệp tan bớt ba tầng, crush sắp rep'],['✨','Thiện tai, thiện tai!'],['🌟','Tên được khắc lên bia công đức'],['🏯','Phước lành lan tới tận ba đời'],['☸️','Tây Phương mở làn ưu tiên, khỏi xếp hàng']];
  let draftCongDuc = null;
  function mucCongDuc() {
    const ds = (draftCongDuc || profile.congDuc)?.muc;
    return Array.isArray(ds) && ds.length === MUC_MAC_DINH.length && ds.every((m, i) => m && Number.isFinite(Number(m.tu)) && typeof m.ten === 'string' && m.ten.trim() && (!i || Number(m.tu) > Number(ds[i - 1].tu))) ? ds : MUC_MAC_DINH;
  }
  // Chỉ số mức lớn nhất có mốc ≤ số tiền; dưới mức đầu vẫn là 0 (khớp mucCua bên web).
  function chiSoMuc(soTien) { let i = 0; mucCongDuc().forEach((m, k) => { if (Number(soTien) >= Number(m.tu)) i = k; }); return i; }
  // 04-11-2026: số tiền THẬT của lượt = số đã chuyển (paidAmount) nếu chuyển dư — web chọn giọng, chốt danh hiệu, cộng
  // bảng xếp hạng theo paidAmount, nên khung / mõ-chuông / cao độ giọng ở đây cũng phải theo đó cho khớp.
  const soTienCua = item => { const a = Number(item?.amount) || 0, p = Number(item?.paidAmount); return Number.isFinite(p) && p > a ? p : a; };
  const NAMES_CHUA = {thanks:'Thư cầu an',voice:'Tụng lời nhắn',quiz:'Vấn đáp thiền'};
  const laChua = () => boHienTai() === 'chua';
  function loiBo() {
    const chua = laChua();
    document.querySelector('.donor-caption').textContent = chua ? 'vừa cúng dường hòm công đức 🙏' : 'vừa gửi một chút yêu thương';
    document.querySelector('.ticker-label').childNodes[1].textContent = chua ? 'BẢNG CÔNG ĐỨC' : 'TOP DONATE';
    if (!active) return;
    byId('effect-label').textContent = (chua && NAMES_CHUA[active.type]) || names[active.type] || 'Donate yêu thương';
    const so = soTienCua(active), i = chiSoMuc(so);
    byId('cd-so').textContent = '+' + new Intl.NumberFormat('vi-VN').format(so) + 'đ'; // số TIỀN (04-11, chủ: trước ghi "công đức")
    // Idol tự gõ emoji vào tên mốc thì không ghép thêm emoji theo chỉ số.
    const tenMoc = mucCongDuc()[i].ten.trim();
    byId('cd-ten').textContent = CO_EMOJI.test(tenMoc) ? tenMoc : CAU_VUI[i][0] + ' ' + tenMoc; byId('cd-cau').textContent = CAU_VUI[i][1];
    // Huy hiệu danh hiệu theo hạng bảng công đức mùa (năm âm lịch) (Phật tổ, Trụ trì… / Thí chủ; web chốt lúc thanh toán) — chỉ bộ Chùa.
    const cv = chua && typeof active.chucVu === 'string' ? active.chucVu.trim() : '';
    byId('donor-chuc-vu').hidden = !cv; byId('donor-chuc-vu').textContent = cv ? '🏅 ' + cv : '';
  }
  const SAMPLE = { id:'mau', donorName:'Bạn dễ thương', amount:50000, chucVu:'Trụ trì', type:'thanks', message:'Chúc idol live thật vui nha! 💖', tts:false };
  const MAU_MS = 10000;
  const MAU_LOAI = {
    thanks: { type:'thanks', amount:50000, message:'Chúc idol live thật vui nha! 💖' },
    quiz: { type:'quiz', amount:30000, message:'Đoán đúng có quà không idol ơi?', options:{ question:'Idol thích màu gì nhất?', answers:['Hồng','Xanh','Tím','Vàng'] }, result:{ index:0, label:'Đáp án: Hồng' } },
    voice: { type:'voice', amount:20000, message:'Lời nhắn này sẽ được đọc to trên live 🎙️' },
  };
  let mauLoai = 'thanks', mauBatDau = 0, lastState = {}, banDau = null;
  if (mau) setInterval(() => receive(lastState), 1000);
  const byId = id => document.getElementById(id);
  const names = {thanks:'Lời cảm ơn',voice:'Giọng nói yêu thương',mystery:'Hộp quà bí mật',duck:'Đường đua vịt',dice:'Xúc xắc may mắn',wheel:'Vòng quay bất ngờ',quiz:'Đố vui cùng idol',claw:'Gắp thú yêu thương'};
  const money = value => new Intl.NumberFormat('vi-VN').format(Number(value) || 0) + 'đ';
  const voicePresets = {'vi-standard':{rate:.98,pitch:1},'vi-bright':{rate:1.08,pitch:1.18},'vi-warm':{rate:.92,pitch:.82}};
  let active = null;
  let currentId = null;
  let queueLength = 0;
  let profile = {wheelItems:['Một bài hát','Một lời chúc','Thả tim','Gửi lời yêu','Thử thách','Cười thật tươi','Kể chuyện','Bất ngờ']};
  let audioEnabled = !preview && !muted;
  let lastReveal = false;
  let wheel = null;
  let ducks = [];
  let allowed = false;
  let audioAllowed = false;
  let playbackToken = null;
  let completedId = null;
  let ticking = false;
  const spoken = new Set();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function node(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = String(text);
    return el;
  }
  if (preview) {
    document.body.classList.add('is-preview');
    byId('preview-chrome').hidden = false;
    byId('preview-bottom').hidden = false;
    byId('idle').hidden = false;
    byId('audio-toggle').hidden = true;
  }
  const audioButton = byId('audio-toggle');
  audioButton.setAttribute('aria-pressed','false');
  audioButton.addEventListener('click', () => {
    audioEnabled = !audioEnabled;
    audioButton.textContent = audioEnabled ? 'Giọng đọc đang bật' : 'Bật giọng đọc';
    audioButton.setAttribute('aria-pressed', String(audioEnabled));
    if (!audioEnabled) dungDoc();
    if (audioEnabled && active) speak(active);
  });
  // ---- Giọng đọc (04-11-2026, chủ): mp3 tiếng Việt chuẩn do web tạo bằng AI (app: GET /api/donate/tieng/:id),
  // phát bằng WebAudio. Không lấy được mp3 thì lùi về giọng trình duyệt.
  // Bộ Chùa: tiền nhỏ gõ mõ nhẹ, tiền lớn chuông chùa vang — phát file thu sẵn /donate-overlay/chua/am/*.mp3 theo
  // CHỈ SỐ mức (cấu hình công đức của Idol); file lỗi thì lùi về tiếng tổng hợp mo()/chuong(). Tiếng mõ/chuông phát
  // cả khi lượt không đọc lời nhắn. Giọng: chú tiểu cao, tiền càng cao càng trầm + vang như trong chánh điện.
  // GIONG_CHUA[chỉ số] = [tốc độ = cao độ, độ vang, giây vang]
  const GIONG_CHUA = [[1.13,0,0],[1.07,0,0],[1,0,0],[1,.16,1.6],[.97,.28,2.4],[.94,.42,3.2],[.9,.55,4.2]];
  // AM_CHUA[chỉ số] = các tiếng [file, giây bắt đầu]; chuông thì giọng chen vào khi chuông còn ngân.
  const AM_CHUA = [
    [['mo-nhe',0]], [['mo',0],['mo',.32]], [['mo',0],['mo',.3],['mo',.6]],
    [['chuong-nho',0]], [['chuong-dong',0]], [['dai-hong-chung',0]],
    [['mo',0],['dai-hong-chung',.45],['dai-hong-chung',2.65],['dai-hong-chung',4.85]],
  ];
  const AM_TO = { 'mo-nhe':.7, mo:.85, 'chuong-nho':.8, 'chuong-dong':.85, 'dai-hong-chung':.9 };
  let am = null, amNguon = [], thuTieng = false, henNoi = null;
  // Đang đọc tới lúc nào (ms, đồng hồ máy) — khung chưa tắt khi giọng chưa đọc xong (04-11-2026, chủ: trước khung sống
  // cố định ~12 giây nên câu dài / bộ Chùa có chuông bị cắt giữa chừng). Giữ thêm tối đa GIU_THEM_MS sau durationMs
  // (máy chủ chỉ coi là quá hạn sau durationMs + 15 giây).
  let doiGiong = { id: null, den: 0 };
  // Âm lượng do Idol chỉnh (mục Donate, 05-11-2026): % so với mức gốc — giọng đọc và mõ/chuông bộ Chùa riêng.
  let amLuong = { giong: 100, chuong: 100 };
  const heSo = k => Math.max(0, Math.min(2, (Number(amLuong[k]) || 0) / 100));
  const GIU_THEM_MS = 30000; // câu Chùa mốc cao: chuông ~6 s + giọng chậm tới ~21 s
  // Đố vui (04-11-2026 tối, chủ): giọng đọc cả câu hỏi + 4 đáp án; Idol có TRA_LOI_MS kể từ khi đọc xong rồi mới lộ đáp
  // án, lộ xong giữ khung thêm SAU_LO_MS cho người xem kịp thấy. Không có giọng (den = 0) thì lộ ở 65% như cũ.
  const TRA_LOI_MS = 5000, SAU_LO_MS = 3500;
  const coGiong = item => !!item && doiGiong.id === item.id && doiGiong.den > 0;
  const lucLo = item => coGiong(item) ? doiGiong.den + TRA_LOI_MS : Number(item.startedAt) + Number(item.durationMs) * .65;
  const choGiong = item => !!item && doiGiong.id === item.id && Date.now() < Math.min(item.type === 'quiz' && coGiong(item) ? lucLo(item) + SAU_LO_MS : doiGiong.den, Number(item.startedAt) + Number(item.durationMs) + GIU_THEM_MS);
  const amCtx = () => am ||= new (window.AudioContext || window.webkitAudioContext)();
  function dungDoc() {
    for (const n of amNguon) { try { n.stop(); } catch {} } amNguon = [];
    clearTimeout(henNoi); henNoi = null;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }
  function tamDungDoc(dung) {
    if (am) (dung ? am.suspend() : am.resume()).catch(() => {});
    if ('speechSynthesis' in window) { if (dung) speechSynthesis.pause(); else speechSynthesis.resume(); }
  }
  // File âm thanh bộ Chùa: tải + giải mã một lần, giữ trong bộ nhớ. Lỗi thì bỏ khỏi bộ đệm (lần sau thử lại).
  const amDem = new Map();
  function amFile(ctx, ten) {
    if (!amDem.has(ten)) {
      const p = fetch(`/donate-overlay/chua/am/${ten}.mp3`).then(r => { if (!r.ok) throw new Error('khong-co-am'); return r.arrayBuffer(); }).then(b => ctx.decodeAudioData(b));
      amDem.set(ten, p); p.catch(() => amDem.delete(ten));
    }
    return amDem.get(ten);
  }
  // Tiếng vang: đáp ứng xung là tiếng ồn tắt dần, hai kênh lệch nhau cho rộng.
  function vang(ctx, giay) {
    const n = Math.floor(ctx.sampleRate * giay), buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let k = 0; k < 2; k++) { const d = buf.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6); }
    const c = ctx.createConvolver(); c.buffer = buf; return c;
  }
  // Tiếng tổng hợp cũ — chỉ dùng khi không tải được file mp3.
  function chuong(ctx, ra, t) {
    for (const [f, g, d] of [[392, .3, 4.5], [786, .13, 3], [1176, .07, 2.2], [1960, .035, 1.2]]) {
      const o = ctx.createOscillator(), v = ctx.createGain(); o.frequency.value = f;
      v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .005); v.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(v).connect(ra); o.start(t); o.stop(t + d); amNguon.push(o);
    }
  }
  function mo(ctx, ra, t, nhe) {
    const o = ctx.createOscillator(), v = ctx.createGain(); o.type = 'triangle';
    o.frequency.setValueAtTime(1150, t); o.frequency.exponentialRampToValueAtTime(520, t + .07);
    v.gain.setValueAtTime(nhe ? .3 : .5, t); v.gain.exponentialRampToValueAtTime(.001, t + .16);
    o.connect(v).connect(ra); o.start(t); o.stop(t + .18); amNguon.push(o);
  }
  // Phát mõ/chuông của một mức (tải xong file mới đặt giờ, để nhịp không dồn). Trả về GIỜ (ctx):
  // giong = lúc giọng vào bình thường (sau tiếng cuối), som = lúc sớm nhất được chen giọng (sau tiếng chuông ĐẦU còn
  // ngân), kèm các nút âm lượng chuông để hạ nhỏ khi giọng chen sớm.
  async function phatAmChua(ctx, ra, chiSo) {
    const ds = AM_CHUA[chiSo] || AM_CHUA[0];
    const bufs = await Promise.all(ds.map(([ten]) => amFile(ctx, ten).catch(() => null)));
    const t0 = ctx.currentTime + .05;
    const raC = ctx.createGain(); raC.gain.value = heSo('chuong'); raC.connect(ra); // tiếng tổng hợp dự phòng cũng theo âm lượng
    let giong = 0, som = Infinity; const chuongs = [];
    ds.forEach(([ten, luc], k) => {
      const t = t0 + luc, laChuong = !ten.startsWith('mo'), buf = bufs[k];
      if (buf) {
        const src = ctx.createBufferSource(), g = ctx.createGain(), to = (AM_TO[ten] || .8) * heSo('chuong'); src.buffer = buf; g.gain.value = to;
        src.connect(g).connect(ra); src.start(t); amNguon.push(src);
        if (laChuong) chuongs.push({ g, to, t });
      } else if (laChuong) chuong(ctx, raC, t); else mo(ctx, raC, t, ten === 'mo-nhe');
      // Mõ: giọng sau tiếng cuối ~0,3 s; chuông: giọng chen vào khi chuông còn ngân ~1,2 s sau tiếng cuối.
      const het = laChuong ? luc + 1.2 : luc + Math.min(buf ? buf.duration : .18, .6) + .3;
      giong = Math.max(giong, het);
      if (laChuong) som = Math.min(som, het);
    });
    return { giong: t0 + giong, som: t0 + Math.min(som, giong), chuongs };
  }
  // 04-11-2026: Phật tổ có 3 tiếng đại hồng chung nên giọng thường vào ~6 s — khung chỉ sống durationMs (12 s) rồi
  // dừng giọng. Chọn lúc vào giọng sao cho đọc HẾT trước khi khung tắt: muộn nhất là sau tiếng cuối như thường,
  // sớm nhất là khi chuông đầu còn ngân. Chen sớm thì các tiếng chuông sau hạ nhỏ làm nền cho giọng.
  function lucVaoGiong(ctx, item, amChua, dai) {
    if (!amChua) return ctx.currentTime + .05;
    // Khung nay chờ đọc xong (choGiong) nên cho giọng vào trễ hơn mốc tắt khung tới 6 giây — đỡ phải chen vào chuông.
    const hetKhung = ctx.currentTime + (Number(item.startedAt) + Number(item.durationMs) - Date.now()) / 1000 + 6;
    const muon = Number.isFinite(hetKhung - dai) ? Math.max(amChua.som, hetKhung - dai) : amChua.giong;
    const luc = Math.max(ctx.currentTime + .05, Math.min(amChua.giong, muon));
    if (luc < amChua.giong - .05) for (const { g, to, t } of amChua.chuongs) {
      const nen = to * .3;
      if (t >= luc) g.gain.setValueAtTime(nen, ctx.currentTime);
      else { g.gain.setValueAtTime(to, luc); g.gain.linearRampToValueAtTime(nen, luc + .5); }
    }
    return luc;
  }
  async function speak(item) {
    if (!((allowed && audioAllowed) || thuTieng) || preview || !audioEnabled || muted || !item || item.paused || spoken.has(item.id)) return;
    const chua = laChua();
    if (!item.tts && !chua) return;
    if (Date.now() - Number(item.startedAt) > Number(item.durationMs) * .2) return;
    spoken.add(item.id);
    doiGiong = { id: item.id, den: Date.now() + 8000 }; // đang tải giọng / chuông
    const chiSo = chiSoMuc(soTienCua(item));
    let ctx = null, ra = null, amChua = null;
    try {
      ctx = amCtx();
      if (ctx.state === 'suspended' && !active?.paused) await ctx.resume().catch(() => {});
      ra = ctx.createGain(); ra.gain.value = 1; ra.connect(ctx.destination);
      const raGiong = ctx.createGain(); raGiong.gain.value = .95 * heSo('giong'); raGiong.connect(ra);
      const tieng = item.tts ? fetch('/api/donate/tieng/' + encodeURIComponent(item.id), { cache: 'no-store' }) : null;
      tieng?.catch(() => {});
      if (chua) { dungDoc(); amChua = await phatAmChua(ctx, ra, chiSo); }
      if (!item.tts || currentId !== item.id) { doiGiong.den = amChua ? Date.now() + Math.max(0, amChua.giong - ctx.currentTime) * 1000 : 0; return; }
      const res = await tieng;
      if (!res.ok) throw new Error('chua-co-tieng');
      const buf = await ctx.decodeAudioData(await res.arrayBuffer());
      if (currentId !== item.id || !audioEnabled) return;
      const [toc, muc, giay] = chua ? GIONG_CHUA[chiSo] : [1, 0, 0];
      const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = toc; src.connect(raGiong);
      if (muc) { const g = ctx.createGain(); g.gain.value = muc; src.connect(vang(ctx, giay)).connect(g).connect(raGiong); }
      if (!chua) dungDoc();
      amNguon.push(src);
      const luc = lucVaoGiong(ctx, item, amChua, buf.duration / toc);
      src.start(luc);
      doiGiong = { id: item.id, den: Date.now() + (luc - ctx.currentTime + buf.duration / toc + (muc ? giay : 0)) * 1000 + 300 };
      src.onended = () => { if (doiGiong.id === item.id) doiGiong.den = Math.max(1, Math.min(doiGiong.den, Date.now() + (muc ? giay * 1000 : 0) + 300)); };
    } catch {
      if (item.tts && currentId === item.id && !active?.paused) {
        // Giọng trình duyệt: không biết trước độ dài, ước ~13 ký tự mỗi giây.
        const tre = ctx && amChua ? Math.max(0, (lucVaoGiong(ctx, item, amChua, loiTrinhDuyet(item).length / 13) - ctx.currentTime) * 1000) : 0;
        doiGiong = { id: item.id, den: Date.now() + tre + loiTrinhDuyet(item).length / 13 * 1000 + 800 };
        clearTimeout(henNoi); henNoi = setTimeout(() => { if (currentId === item.id && !active?.paused) noiTrinhDuyet(item); }, tre);
      }
    }
  }
  // Lời đọc dự phòng (04-11-2026, lần 2) — cùng câu với web (src/lib/donate/giong-doc.ts): có lời nhắn thì đọc kèm
  // ("kèm lời nguyện" ở bộ Chùa, "với lời nhắn" ở bộ thường). Danh hiệu chỉ chèn khi thí chủ đang trong Top 7.
  function loiTrinhDuyet(item) {
    const tien = new Intl.NumberFormat('vi-VN').format(soTienCua(item)) + ' đồng';
    // Máy chủ che từ xấu thành ***: bỏ chỗ đó TRƯỚC khi xét có lời nhắn hay không (như sach/cau bên web),
    // lời nhắn bị che hết thì coi như không có — đọc câu kết thay vì "kèm lời nguyện:" rồi im.
    const sach = t => String(t || '').replace(/\*{2,}/g, ' ').replace(/\s+/g, ' ').trim();
    const nhan = sach(item.message), cham = t => /[.!?…]$/.test(t) ? t : t + '.', ai = sach(item.donorName) || 'Ẩn danh';
    if (laChua()) {
      const dh = typeof item.chucVu === 'string' ? sach(item.chucVu) : '';
      const ten = `Thí chủ ${ai}${dh && dh !== 'Thí chủ' ? `, ${dh} của chùa,` : ''}`;
      return nhan ? `${ten} vừa cúng dường ${tien}, kèm lời nguyện: ${cham(nhan)}` : `${ten} vừa cúng dường ${tien}. Công đức vô lượng, thiện tai thiện tai!`;
    }
    return nhan ? `${ai} vừa ủng hộ ${tien}, với lời nhắn: ${cham(nhan)}` : `${ai} vừa ủng hộ ${tien}. Cảm ơn bạn đã đồng hành!`;
  }
  function noiTrinhDuyet(item) {
    if (!('speechSynthesis' in window)) return;
    const utterance = new SpeechSynthesisUtterance(loiTrinhDuyet(item));
    utterance.lang = 'vi-VN';
    utterance.volume = Math.min(1, heSo('giong'));
    const preset = voicePresets[item.voice] || voicePresets['vi-standard'];
    utterance.rate = preset.rate;
    utterance.pitch = preset.pitch;
    const voice = speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith('vi'));
    if (voice) utterance.voice = voice;
    utterance.onend = () => { if (doiGiong.id === item.id) doiGiong.den = Date.now(); };
    utterance.onerror = () => {
      if (doiGiong.id === item.id) doiGiong.den = 0;
      if (preview && !muted) byId('connection-state').textContent = 'Trình duyệt chưa phát được giọng đọc. Thử bật lại âm thanh.';
    };
    speechSynthesis.speak(utterance);
  }
  function drawScene(item) {
    const scene = byId('scene');
    scene.replaceChildren();
    scene.className = `scene scene-${item.type}`;
    wheel = null;
    ducks = [];
    const options = item.options || {};
    if (item.type === 'thanks') {
      scene.append(node('div','thank-glow'),node('div','thank-heart','♥'));
      [[15,24,0],[77,23,-1],[25,72,-2],[72,70,-.4],[45,8,-1.5]].forEach(([x,y,d],i) => {
        const heart = node('span','floating-heart',i % 2 ? '✦' : '♥');
        heart.style.setProperty('--x',`${x}%`);heart.style.setProperty('--y',`${y}%`);heart.style.setProperty('--d',`${d}s`);scene.append(heart);
      });
      scene.append(node('div','tiny-label',laChua()?'Một chút công đức, cả năm an vui':'Một chút yêu thương, thật nhiều niềm vui'));
    } else if (item.type === 'voice') {
      scene.append(node('div','voice-bubble','♫'));
      const wave = node('div','voice-art');
      [25,42,65,88,54,98,72,42,79,95,57,37,62,43,25].forEach((h,i) => {const bar=node('i');bar.style.setProperty('--h',`${h}px`);bar.style.setProperty('--d',`${i*-.12}s`);wave.append(bar);});
      scene.append(wave,node('div','tiny-label',muted?'Bản xem trước đang tắt tiếng':audioEnabled?'Lời nhắn của bạn đang được cất lên':'Bật giọng đọc để nghe lời nhắn'));
    } else if (item.type === 'mystery') {
      const box=node('div','mystery-box');box.append(node('div','box-lid'),node('div','box-bow','∞'),node('div','box-star','✦'));scene.append(box,node('div','tiny-label','Một món quà đang chờ được mở…'));
    } else if (item.type === 'duck') {
      const track=node('div','duck-race');
      [item.donorName,'Vịt Mây','Vịt Nắng','Vịt Kem'].forEach((name,i)=>{const lane=node('div','duck-lane');const duck=node('div','racing-duck','🦆');duck.dataset.name=name;lane.append(duck);track.append(lane);ducks.push({duck,lane,name,index:i});});
      scene.append(track);
    } else if (item.type === 'dice') {
      const group=node('div','dice-group');
      const count=Math.max(1,Math.min(3,Number(options.diceCount)||2));
      for(let i=0;i<count;i++)group.append(node('div','die','?'));
      scene.append(group,node('div','tiny-label','Lắc một chút, bất ngờ một chút'));
    } else if (item.type === 'wheel') {
      const wrap=node('div','wheel-wrap');
      wheel=node('div','wheel');
      const snapshot=options.wheelItems;
      const baseItems=Array.isArray(snapshot)&&snapshot.length>=2?snapshot:Array.isArray(profile.wheelItems)&&profile.wheelItems.length>=2?profile.wheelItems:Array(8).fill('Bất ngờ');
      const items=snapshot?baseItems:options.customSlice?[...baseItems,options.customSlice]:baseItems;
      const colors=['#ffb1b3','#a7e4d4','#b8a3e9','#ffdaa5','#a0c7f6','#efaddb','#c5d89b','#b6aef5'];
      wheel.dataset.count=String(items.length);
      wheel.style.background=`conic-gradient(${items.map((_,i)=>`${colors[i%colors.length]} ${i/items.length*360}deg ${(i+1)/items.length*360}deg`).join(',')})`;
      items.forEach((item,i)=>{const label=node('span','wheel-label',typeof item==='string'?item:(item.label||item.name||'Bất ngờ'));label.style.setProperty('--angle',`${(i+.5)/items.length*360}deg`);wheel.append(label);});
      wrap.append(wheel,node('div','wheel-pointer'),node('div','wheel-hub','✦'));scene.append(wrap);
    } else if (item.type === 'quiz') {
      const quiz=node('div','quiz-art');quiz.append(node('p','quiz-question',options.question||'Hôm nay bạn muốn gửi điều gì đến idol?'));
      const answers=node('div','quiz-options');
      const source=Array.isArray(options.answers)?options.answers:['Một lời chúc','Một bài hát','Một nụ cười','Một trái tim'];
      source.slice(0,6).forEach((answer,i)=>answers.append(node('div','quiz-option',`${String.fromCharCode(65+i)}. ${typeof answer==='string'?answer:(answer.label||answer.text||'')}`)));
      quiz.append(answers);scene.append(quiz);
    } else if (item.type === 'claw') {
      const machine=node('div','claw-machine');const cable=node('div','claw-cable');cable.append(node('div','claw-hook','♧'));
      const toys=node('div','claw-toys');toys.append(node('span','','🧸'),node('span','',''),node('span','','🐰'));
      machine.append(node('div','claw-top'),cable,toys,node('div','claw-prize','🧸'));scene.append(machine);
    } else {
      scene.append(node('div','thank-heart','♥'));
    }
  }
  // Khung cảm ơn: tâm đặt ở card.x / card.y (% khung hình), cỡ card.scale — nhưng không bao giờ
  // tràn khung (khung nhỏ như xem trước trong app thì tự thu thêm). Kiểu = lớp .tk-<kiểu> trên vỏ.
  let card = { x:50, y:50, scale:1, style:'dem' }, draftCard = null;
  function fitEffect() {
    const c = draftCard || card;
    const shell = byId('effect-shell'), effect = byId('effect');
    shell.className = `effect-shell ${lopBo(boHienTai())}`; veHat(boHienTai()); loiBo();
    shell.style.left = c.x + '%';
    shell.style.top = c.y + '%';
    if (effect.hidden) return;
    const s = Number(c.scale) || 1;
    const fit = Math.min(1, innerHeight * .94 / Math.max(1, effect.offsetHeight * s), innerWidth * .96 / Math.max(1, effect.offsetWidth * s));
    shell.style.setProperty('--card-s', String(s * fit));
  }
  addEventListener('resize', fitEffect);
  function reveal(item) {
    byId('effect').classList.add('revealed');
    const result=item.result||{};
    const label=typeof result.label==='string'?result.label:'';
    byId('result').textContent=label;
    byId('result').hidden=!label;
    if(item.type==='dice'&&Array.isArray(result.dice))document.querySelectorAll('.die').forEach((die,i)=>{const value=Number(result.dice[i]);die.textContent=value>=1&&value<=6?['⚀','⚁','⚂','⚃','⚄','⚅'][value-1]:'?';});
    if(item.type==='quiz') {
      let answerIndex=Number.isInteger(result.index)?result.index:-1;
      if(answerIndex<0&&typeof result.winner==='string')answerIndex=(item.options?.answers||[]).findIndex(a=>(typeof a==='string'?a:a.label)===result.winner);
      if(answerIndex>=0)document.querySelectorAll('.quiz-option')[answerIndex]?.classList.add('correct');
    }
    if(item.type==='claw')byId('scene').querySelector('.claw-machine')?.classList.add(result.success?'success':'failed');
    if(item.type==='mystery'){
      const content=node('div','quiz-art mystery-content');
      content.append(node('div','opened-caption','✦ HỘP QUÀ ĐÃ MỞ'),node('p','quiz-question',item.options?.question||'Một bất ngờ dành riêng cho bạn'));
      if(Array.isArray(item.options?.answers)){
        const answers=node('div','quiz-options');
        item.options.answers.forEach((answer,i)=>answers.append(node('div',`quiz-option${result.index===i?' correct':''}`,`${String.fromCharCode(65+i)}. ${answer}`)));
        content.append(answers);
      }
      byId('scene').replaceChildren(content);
    }
    fitEffect();
  }
  // Dải top donate: vị trí theo % khung hình (x = tâm ngang, y = mép trên), chạy ngang liên tục.
  let tickerKey='';
  function renderTicker(ticker,top){
    const bar=byId('ticker');
    const rows=Array.isArray(top)?top:[];
    // Chưa có ai donate (03-11-2026, chủ): dải vẫn hiện và chạy, ghi "Chưa có ai donate" — cả trên OBS lẫn xem trước.
    const TRONG={trong:true,name:laChua()?'Chưa có thí chủ nào — người đầu tiên được phước gấp đôi 🙏':'Chưa có ai donate — hãy là người đầu tiên ♥'};
    const list=rows.length?rows:[TRONG,TRONG,TRONG];
    bar.hidden=!ticker||!ticker.enabled;
    if(bar.hidden)return;
    const scale=Number(ticker.scale)||1;
    Object.assign(bar.style,{left:ticker.x+'%',top:ticker.y+'%',width:(ticker.width/scale)+'%'});bar.style.setProperty('--s',scale);
    bar.className='ticker '+lopBo(boHienTai());
    const key=JSON.stringify(list)+boHienTai()+'|'+ticker.width+'|'+scale;if(key===tickerKey)return;tickerKey=key;
    const track=byId('ticker-track');track.replaceChildren();
    const medals=['👑','🥈','🥉'];
    // Bộ Chùa (07-11-2026, chủ): bỏ nhãn TikTok + chữ "Bảng công đức", mỗi người một Ô (hạng · tên · danh hiệu · KC mùa),
    // chữ không chân to đậm — VẪN CHẠY NGANG như dải cũ (cùng vòng lặp phủ kín + nhân đôi bên dưới). Đầu dải là chú tiểu
    // vẫy tay (CSS .tk-chua .ticker-label), khung chùa nhẹ: viền vàng đôi + hoa văn mây góc.
    const chua=laChua();
    track.className='ticker-track'+(chua?' ticker-o-chay':'');

    // Một lượt danh sách; sau đó lặp cho phủ kín khung rồi nhân đôi để vòng chạy liền mạch (keyframes chạy -50%).
    const veLuot=copy=>list.forEach((row,i)=>{
      if(chua){
        // Hạng cao (07-11-2026, chủ: "đẳng cấp hơn mà không thô"): Top 1–3 viền ánh kim vàng / bạc sâm panh / đồng hồng
        // + vệt sáng lướt chậm; Top 1–7 có hình nhân vật theo hạng (top-N.webp) thay huy chương; danh hiệu mỗi bậc một màu.
        const hang=i+1;
        const o=node('div','ticker-o'+(row.trong?' trong':' h'+Math.min(hang,8)));if(copy)o.setAttribute('aria-hidden','true');
        if(row.trong){o.append(node('span','to-ten',row.name));track.append(o);return;}
        const huy=node('span','to-huy');
        if(hang<=7){const a=node('img','to-anh');a.src=`/donate-overlay/chua/top-${hang}.webp`;a.alt='';huy.append(a);}
        huy.append(node('b','to-hang',String(hang)));
        const than=node('div','to-than');
        const dau=node('div','to-dau');dau.append(node('span','to-ten',row.name));
        const duoi=node('div','to-duoi');
        if(typeof row.chucVu==='string'&&row.chucVu.trim())duoi.append(node('span','to-dh d'+Math.min(hang,8),row.chucVu.trim()));
        const kc=node('span','to-kc');const dia=node('img','to-dia');dia.src='/donate-overlay/chua/kc.svg';dia.alt='KC';
        kc.append(node('span','',new Intl.NumberFormat('vi-VN').format(Number(row.kc??row.amount)||0)),dia);duoi.append(kc);
        than.append(dau,duoi);o.append(huy,than);if(hang<=3)o.append(node('i','to-sang'));track.append(o);return;
      }
      const item=node('span','ticker-item');if(copy)item.setAttribute('aria-hidden','true');
      if(row.trong){item.classList.add('ticker-trong');item.append(node('span','ticker-name',row.name));track.append(item);return;}
      const rank=node('b','ticker-rank r'+Math.min(i+1,4),i<3?medals[i]:String(i+1));item.append(rank,node('span','ticker-name',row.name));
      // Bộ Chùa: danh hiệu theo hạng mùa (năm âm lịch) cạnh tên (web gửi row.chucVu: Phật tổ, Trụ trì… / Thí chủ).
      if(laChua()&&typeof row.chucVu==='string'&&row.chucVu.trim())item.append(node('span','ticker-chuc-vu',row.chucVu.trim()));
      // Lần 3 (04-11-2026): bộ Chùa → điểm KC mùa (server/chua.js), kèm hoa sen thay cá; người TikTok có nhãn nhỏ.
      if(laChua()&&Number.isFinite(Number(row.kc))){
        if(row.tiktok)item.append(node('span','ticker-tiktok','TikTok'));
        const diem=node('span','ticker-amount ticker-kc');const sen=node('img','ticker-sen');sen.src='/donate-overlay/chua/sen.svg';sen.alt='';
        const dia=node('img','ticker-dia');dia.src='/donate-overlay/chua/kc.svg';dia.alt='KC';
        diem.append(sen,node('span','',new Intl.NumberFormat('vi-VN').format(row.kc)),dia);item.append(diem);track.append(item);return;
      }
      // Số tiền đi kèm con cá dễ thương thay cho chữ "đ".
      if(row.amount){const amount=node('span','ticker-amount',new Intl.NumberFormat('vi-VN').format(row.amount));const fish=node('img','ticker-fish');fish.src=laChua()?'/donate-overlay/chua/hat.webp':'/donate-overlay/ca.svg';fish.alt='';amount.append(fish);item.append(amount);}
      track.append(item);
    });
    veLuot(0);
    tickerLuot={veLuot,soMuc:track.children.length,nua:0};
    phuKinTicker();
  }
  // Ít người (1–3) thì một lượt ngắn hơn khung → trước chỉ thấy MỘT người trôi qua rồi trống (04-11-2026, chủ).
  // Lặp lượt tới khi một nửa dải ≥ bề rộng khung, rồi nhân đôi nửa đó. Lúc vẽ đầu khung có thể chưa có bề rộng
  // (0) → ResizeObserver gọi lại khi khung đổi cỡ.
  let tickerLuot=null;
  function phuKinTicker(){
    if(!tickerLuot)return;
    const track=byId('ticker-track');const khung=byId('ticker').querySelector('.ticker-window')?.clientWidth||0;
    const items=[...track.children];const motLuot=items.slice(0,tickerLuot.soMuc).reduce((t,el)=>t+el.offsetWidth,0)||1;
    const nua=Math.min(40,Math.max(1,Math.ceil(khung/motLuot)));
    if(nua===tickerLuot.nua)return;tickerLuot.nua=nua;
    items.slice(tickerLuot.soMuc).forEach(el=>el.remove());
    for(let k=1;k<nua*2;k++)tickerLuot.veLuot(k);
    // Tốc độ đều theo độ dài: khoảng 70px mỗi giây.
    track.style.animationDuration=Math.max(12,motLuot*nua/70)+'s';
  }
  try{new ResizeObserver(()=>phuKinTicker()).observe(byId('ticker').querySelector('.ticker-window'));}catch{}
  // Mục Donate gửi bản nháp vị trí/cỡ khi đang kéo, để khung 16:9 đổi ngay chưa cần lưu.
  // Bỏ bản nháp (ticker: null) thì vẽ lại theo cài đặt đã lưu, KHÔNG phải ẩn dải.
  let lastTop=[],lastTicker=null,draftTicker=null;
  window.addEventListener('message',event=>{if(event.origin!==location.origin)return;if(event.data?.type==='gumballz-ticker-draft'){draftTicker=event.data.ticker||null;renderTicker(draftTicker||lastTicker,lastTop);}else if(event.data?.type==='gumballz-card-draft'){draftCard=event.data.card||null;fitEffect();}else if(event.data?.type==='gumballz-bo-draft'){draftBo=event.data.bo||null;renderTicker(draftTicker||lastTicker,lastTop);fitEffect();}else if(event.data?.type==='gumballz-congduc-draft'){draftCongDuc=event.data.congDuc||null;loiBo();}else if(event.data?.type==='gumballz-mau-loai'){mauLoai=event.data.loai||'thanks';mauBatDau=0;currentId=null;receive(lastState);}});
  if(params.get('chiTop')==='1')document.body.classList.add('chi-top');
  function receive(state) {
    if (!state || typeof state!=='object')return;
    // App vừa cài bản mới (mã ban đổi): nạp lại trang khi đang rảnh để chạy code mới, khỏi chờ Idol bấm Refresh.
    if(state.ban){if(!banDau)banDau=state.ban;else if(state.ban!==banDau&&!state.active&&!state.thu&&!preview){location.reload();return;}}
    if(state.amLuong&&typeof state.amLuong==='object')amLuong=state.amLuong;
    lastState=state;if(state.bo)bo=state.bo;
    lastTop=state.top||[];lastTicker=state.ticker||lastTicker;renderTicker(draftTicker||lastTicker,state.top);if(state.card)card=state.card;fitEffect();
    allowed=state.allowed===true;audioAllowed=state.audioAllowed===true;thuTieng=state.thuTieng===true;playbackToken=state.playbackToken;
    if(state.profile)profile={...profile,...state.profile};
    queueLength=Number(state.queueLength)||0;
    // Lượt thử (nút "Thử trên OBS"): hiện cho mọi nguồn, không bao giờ báo phát xong lên server.
    active=(allowed||preview||state.thu===true)?state.active||null:null;
    // Màn Idol: khung mẫu theo trò chơi đang chọn ở mục Donate, chạy lặp 10 giây để thấy cả lúc lộ đáp án.
    if(!active&&mau){const now=Date.now();if(!mauBatDau||now-mauBatDau>MAU_MS){mauBatDau=now;currentId=null;}active={...SAMPLE,...MAU_LOAI[mauLoai],id:'mau-'+mauLoai+'-'+mauBatDau,startedAt:mauBatDau,durationMs:MAU_MS-1200};}
    document.body.classList.toggle('playback-paused',!!state.paused);
    tamDungDoc(!!state.paused);
    if(!active) {
      if(currentId)dungDoc();
      currentId=null;byId('effect').hidden=true;byId('effect-shell').hidden=true;byId('idle').hidden=!preview;return;
    }
    byId('queue-label').textContent=active.id==='mau'?'Khung mẫu · kéo để đặt chỗ':state.thu?'Lượt thử · không phải tiền thật':state.paused?'Đang tạm dừng phát':queueLength?`${queueLength} lượt đang chờ`:'Khoảnh khắc dành riêng cho bạn';
    if(active.id===currentId){
      if(!active.tts&&!laChua())dungDoc();
      if(!state.paused)speak(active);
      return;
    }
    dungDoc();
    currentId=active.id;lastReveal=false;
    byId('effect').hidden=false;byId('effect-shell').hidden=false;byId('idle').hidden=true;
    byId('effect').className='effect';
    byId('donor-name').textContent=active.donorName||'Người bạn dễ thương';
    byId('donor-avatar').textContent=String(active.donorName||'H').trim().slice(0,1).toLocaleUpperCase('vi');
    byId('donor-amount').textContent=money(soTienCua(active));
    byId('donor-message').textContent=active.message?`“${active.message}”`:'';
    loiBo();
    byId('result').hidden=true;byId('result').textContent='';
    drawScene(active);fitEffect();speak(active);
    if(!ticking){ticking=true;requestAnimationFrame(frame);}
  }
  function frame() {
    if(!active){ticking=false;return;}
    if(active) {
      const playTime=active.paused&&Number.isFinite(active.pausedAt)?active.pausedAt:Date.now();
      const progress=Math.min(1,Math.max(0,(playTime-Number(active.startedAt))/Math.max(1,Number(active.durationMs)||10000)));
      byId('time-progress').style.transform=`scaleX(${1-progress})`;
      if(wheel) {
        const count=Number(wheel.dataset.count)||8;
        const index=Number.isInteger(active.result?.index)?Math.max(0,Math.min(count-1,active.result.index)):0;
        const finalRotation=1800+360-(index+.5)*360/count;
        wheel.style.transform=`rotate(${reducedMotion?(progress>=.65?finalRotation:0):finalRotation*(1-Math.pow(1-Math.min(1,progress/.72),3))}deg)`;
      }
      if(ducks.length)ducks.forEach(({duck,lane,name,index})=>{
        const winnerIndex=Number.isInteger(active.result?.index)?active.result.index:ducks.findIndex(d=>d.name===active.result?.winner);
        const race=Math.min(1,progress/.68);
        const end=index===winnerIndex?85:72-index*3;
        duck.style.left=`${8+(end-8)*race}%`;
        if(progress>=.65&&index===winnerIndex)lane.classList.add('finished');
      });
      // Đố vui: lộ đáp án 5 giây sau khi đọc xong (lucLo); trò khác như cũ ở 65%.
      const toiLo=active.type==='quiz'?playTime>=lucLo(active):progress>=.65;
      if(toiLo&&!lastReveal&&active.result){lastReveal=true;reveal(active);}
      // Hết giờ khung nhưng giọng còn đọc: giữ khung tới khi đọc xong rồi mới báo (choGiong).
      if(progress>=1&&!active.paused&&allowed&&completedId!==active.id&&!choGiong(active)){completedId=active.id;stream.emit('donate-ended',{eventId:active.id,playbackToken});}
      if(progress>=1&&lastState?.thu&&thuTieng&&!preview&&completedId!==active.id&&!choGiong(active)){completedId=active.id;stream.emit('donate-thu-xong',{id:active.id});}
    }
    requestAnimationFrame(frame);
  }
  const stream=io();
  stream.on('connect',()=>{stream.emit('donate-register',{preview});byId('connection-state').textContent=preview?'● Xem trước đã kết nối':'● Lớp phủ donate đã kết nối';});
  stream.on('donate-playback',receive);
  stream.on('disconnect',()=>{byId('connection-state').textContent='Đang kết nối lại · Không nhận thêm lượt';dungDoc();});
  const heartbeat=setInterval(()=>{if(stream.connected)stream.emit('donate-heartbeat');},4000);
  window.addEventListener('pagehide',()=>{clearInterval(heartbeat);stream.close();dungDoc();});
  window.addEventListener('resize',fitEffect);
})();
