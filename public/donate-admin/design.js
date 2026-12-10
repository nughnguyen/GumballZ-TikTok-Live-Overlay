// Phần "giao diện trang" của mục Donate: ID TikTok, mẫu trang, tuỳ chỉnh, đọc QR ngân hàng,
// và khung điện thoại xem trước. Khung xem trước là CHÍNH trang người xem trên web
// (/donate/xem-truoc) — app gửi bản nháp qua postMessage nên gõ tới đâu thấy tới đó, chưa lưu
// cũng thấy, và luôn giống hệt cái người xem nhận được.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  // Giữ khớp với `themes` trong public/donate/app.js bên web và THEMES trong domain.ts.
  // Ba bộ giao diện (31-10-2026): mỗi bộ áp cùng lúc cho trang người xem, khung cảm ơn, dải Top và
  // trò chơi trên OBS. Khớp BO_GIAO_DIEN bên web (domain.ts) và server/donate.js. Mẫu cũ → GumballZ Live.
  const TEMPLATES = [
    { id: 'gumballz-live', name: 'GumballZ Live', accent: '#fe2c55', bg: '#0f0f12', cover: 'linear-gradient(135deg,#1b1b21,#0f0f12 55%,#3a0f1c)', emoji: '♥' },
    { id: 'trongsuot', name: 'Trong suốt', accent: '#ffffff', bg: '#0b0b10', cover: 'linear-gradient(135deg,#202028,#0b0b10)', emoji: '♡', vien: true },
    { id: 'dangyeu', name: 'Đáng yêu', accent: '#ff5fa8', bg: '#ffe8f3', cover: 'url(/donate-overlay/dang-yeu/hoa-van.webp) 0 0/90px, linear-gradient(135deg,#ffb3d6,#cdb6ff)', anh: '/donate-overlay/dang-yeu/vay-tay.webp', traPhi: true },
    // Năm bộ trả phí thêm 03-11-2026 (149 KC mỗi bộ, mua riêng). Ảnh: donate-overlay/<id>/ (giống web /donate/<id>/).
    { id: 'noel', name: 'Noel', accent: '#e23b4a', bg: '#fff6ef', cover: 'url(/donate-overlay/noel/hoa-van.webp) 0 0/90px, linear-gradient(160deg,#e2414e,#1f7a4d)', anh: '/donate-overlay/noel/vay-tay.webp', traPhi: true },
    { id: 'hoangkim', name: 'Hoàng Kim', accent: '#e8b54a', bg: '#1a0d10', cover: 'url(/donate-overlay/hoangkim/hoa-van.webp) 0 0/90px, linear-gradient(135deg,#7a1530,#b8862f)', anh: '/donate-overlay/hoangkim/vay-tay.webp', traPhi: true },
    { id: 'nganha', name: 'Ngân Hà', accent: '#9b7bff', bg: '#0d0b26', cover: 'url(/donate-overlay/nganha/hoa-van.webp) 0 0/90px, linear-gradient(135deg,#2b1f6b,#c27bff)', anh: '/donate-overlay/nganha/vay-tay.webp', traPhi: true },
    { id: 'anhdao', name: 'Anh Đào', accent: '#ff6f9c', bg: '#fff0f3', cover: 'url(/donate-overlay/anhdao/hoa-van.webp) 0 0/90px, linear-gradient(135deg,#ffc1d3,#f7c6ff)', anh: '/donate-overlay/anhdao/vay-tay.webp', traPhi: true },
    { id: 'tet', name: 'Tết', accent: '#d7261e', bg: '#fff4e2', cover: 'url(/donate-overlay/tet/hoa-van.webp) 0 0/90px, linear-gradient(135deg,#e0301e,#f0a830)', anh: '/donate-overlay/tet/vay-tay.webp', traPhi: true },
    // Bộ Chùa (04-11-2026): chú tiểu + Phật cute, lời đổi sang thuật ngữ nhà chùa vui, số tiền giữa khung thành "công đức".
    { id: 'chua', name: 'Chùa', accent: '#d98a1f', bg: '#fff6e6', cover: 'url(/donate-overlay/chua/hoa-van.webp) 0 0/90px, linear-gradient(160deg,#ffc65a,#c96a24)', anh: '/donate-overlay/chua/vay-tay.webp', traPhi: true },
  ];
  // Chỉ ba hình thức được mở cho người xem (OFFERED bên web, src/lib/donate/domain.ts).
  const GAMES = [
    { id: 'thanks', title: 'Lời cảm ơn', icon: '💌', minimum: 10000 }, { id: 'quiz', title: 'Đố vui Idol', icon: '🧩', minimum: 30000 },
    { id: 'voice', title: 'Giọng nói', icon: '🎙️', minimum: 10000 },
  ];
  const TIKTOK_RE = /^[a-z0-9_.]{2,24}$/;
  // Trùng SLUG_PATTERN bên web (src/lib/donate/domain.ts).
  const SLUG_RE = /^[a-z0-9_][a-z0-9._-]{0,46}[a-z0-9_]$/;
  // Bộ trả phí đã mua + giá KC từng bộ (donate.js báo qua boTraPhi) cho nhãn trên thẻ.
  let daMuaBo = [], giaBo = {};
  // Báo cho donate.js (màn Idol thấy + nút mua) mỗi khi bộ đang chọn đổi, kể cả lúc chưa lưu.
  const baoBo = () => window.dispatchEvent(new CustomEvent('gumballz-bo-doi', { detail: { bo: theme } }));
  let avatar = '', theme = 'gumballz-live', accent = '', minimums = {}, qrBusy = false, avatarBusy = false, decoderPromise = null;
  let triedTiktokAvatar = false, lastIncoming = '', previewOrigin = 'https://TODO-GumballZ-domain', previewReady = false, previewScreen = 'choose', sendTimer = null, savedSignature = '';

  const normalizeSlug = value => String(value || '').trim().replace(/^@+/, '').toLowerCase();
  const templateOf = id => TEMPLATES.find(item => item.id === id) || TEMPLATES[0];
  function dirty() { $('config-form').dispatchEvent(new Event('input', { bubbles: true })); }

  // ---- Mẫu trang ----
  function renderTemplates() {
    const grid = $('template-grid'); grid.replaceChildren();
    for (const item of TEMPLATES) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'template';
      button.setAttribute('role', 'radio'); button.setAttribute('aria-checked', String(item.id === theme)); button.dataset.theme = item.id;
      const swatch = document.createElement('span'); swatch.className = 'swatch'; swatch.style.background = item.cover;
      const dot = document.createElement('i'); dot.style.background = item.accent; dot.style.borderColor = item.bg;
      const emoji = document.createElement(item.anh ? 'img' : 'em'); if (item.anh) { emoji.src = item.anh; emoji.alt = ''; } else emoji.textContent = item.emoji; swatch.append(dot, emoji);
      if (item.vien) swatch.classList.add('vien');
      const name = document.createElement('span'); name.className = 'name'; name.textContent = item.name;
      button.append(swatch, name);
      if (item.traPhi) { const co = daMuaBo.includes(item.id); const nhan = document.createElement('b'); nhan.className = 'bo-gia' + (co ? ' da-mua' : ''); nhan.textContent = co ? 'Đã mua' : giaBo[item.id] || '149 KC'; button.append(nhan); }
      button.addEventListener('click', () => { theme = item.id; accent = ''; syncAccent(); renderTemplates(); hienCongDuc(); dirty(); baoBo(); });
      grid.append(button);
    }
  }
  function syncAccent() { $('page-accent').value = accent || templateOf(theme).accent; }
  $('page-accent').addEventListener('input', () => { accent = $('page-accent').value.toLowerCase(); });
  $('reset-accent').addEventListener('click', () => { accent = ''; syncAccent(); dirty(); });

  // ---- Hình thức ----
  function renderGames(enabled, ttsEnabled) {
    const list = $('game-list'); list.replaceChildren();
    for (const game of GAMES) {
      const label = document.createElement('label');
      const input = document.createElement('input'); input.type = 'checkbox'; input.value = game.id; input.checked = enabled.includes(game.id);
      // Lời cảm ơn luôn bật: đó là hình thức duy nhất người xem gửi được khi creator chưa lên sóng.
      if (game.id === 'thanks') { input.checked = true; input.disabled = true; }
      const title = document.createElement('span'); title.textContent = game.icon + ' ' + game.title;
      const min = document.createElement('small'); min.textContent = 'từ ' + new Intl.NumberFormat('vi-VN').format(Math.max(game.minimum, Number(minimums[game.id]) || 0)) + 'đ';
      label.append(input, title, min); list.append(label);
    }
    $('tts-enabled').checked = ttsEnabled !== false;
  }
  function enabledGames() { return [...$('game-list').querySelectorAll('input:checked')].map(input => input.value); }

  // ---- Công đức bộ Chùa ----
  // Lần 3 (04-11-2026, chủ): mốc công đức, danh hiệu Top, tên chùa… DỜI sang mục riêng "Chùa Công Đức"
  // (public/chua-admin/) — ở đây chỉ còn một dòng dẫn sang. Cấu hình đã lưu vẫn gửi cho khung xem trước người xem
  // (config.congDuc) và màn Idol thấy ('gumballz-congduc-doi') để hai khung vẽ đúng mốc của Idol; mục này KHÔNG lưu congDuc.
  let congDuc = null;
  const congDucGui = () => congDuc || undefined;
  const baoCongDuc = () => window.dispatchEvent(new CustomEvent('gumballz-congduc-doi', { detail: { congDuc } }));
  // Lần 4 (04-11-2026, chủ): dòng dẫn nhỏ thành poster "Trò chơi nâng cấp" (tro-choi.js) — sáng viền khi đang chọn bộ Chùa.
  function hienCongDuc() { $('tc-poster')?.classList.toggle('dang-chon', theme === 'chua'); }

  // ---- ID TikTok ----
  function slugHint() {
    const value = normalizeSlug($('slug').value);
    $('slug-preview').textContent = value || 'id_tiktok';
    const hint = $('slug-hint');
    const bad = value && !SLUG_RE.test(value);
    hint.classList.toggle('warn', !!bad);
    hint.firstChild.textContent = bad ? 'ID chỉ gồm chữ thường không dấu, số, dấu chấm, gạch dưới (2–48 ký tự). Link: ' : 'Link: ' + previewOrigin.replace(/^https?:\/\//, '') + '/u/'; // 05-11-2026: link donate phát ra là /u/<id> (TikTok chặn /donate/ trong bio)
  }
  $('slug').addEventListener('input', slugHint);
  $('slug').addEventListener('blur', () => { const value = normalizeSlug($('slug').value); if (value !== $('slug').value) { $('slug').value = value; slugHint(); dirty(); } });
  let detectedTiktok = '';
  async function detectTiktok() {
    // Kênh đang kết nối là kênh của chính streamer; tài khoản Chrome của app chỉ là phương án sau.
    const read = async path => { try { const response = await fetch(path, { cache: 'no-store' }); return response.ok ? await response.json() : {}; } catch { return {}; } };
    const connection = await read('/api/connection');
    let name = normalizeSlug(connection.username || connection.savedUsername);
    if (!TIKTOK_RE.test(name)) name = normalizeSlug((await read('/api/controls/account')).username);
    detectedTiktok = TIKTOK_RE.test(name) ? name : '';
    const button = $('use-tiktok');
    button.hidden = !detectedTiktok || normalizeSlug($('slug').value) === detectedTiktok;
    button.textContent = 'Dùng kênh đang kết nối: @' + detectedTiktok;
  }
  $('use-tiktok').addEventListener('click', () => { $('slug').value = detectedTiktok; $('use-tiktok').hidden = true; slugHint(); dirty(); });

  // ---- Ảnh ----
  function paintAvatar() {
    const slot = $('avatar-thumb'); slot.replaceChildren();
    if (avatar) { const img = document.createElement('img'); img.src = avatar; img.alt = 'Ảnh đại diện'; slot.append(img); }
    else slot.textContent = ($('display-name').value.trim() || '♥').slice(0, 2).toUpperCase();
  }
  function report(text) { $('qr-status').textContent = text; }
  async function bitmap(file) { if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error('Chọn ảnh PNG, JPG hoặc WebP dưới 10 MB.'); return createImageBitmap(file); }
  function decoder() { if (!decoderPromise) decoderPromise = new Promise((resolve, reject) => { const script = document.createElement('script'); script.src = '/donate-admin/vendor/jsQR.js'; script.onload = () => resolve(window.jsQR); script.onerror = () => { decoderPromise = null; reject(new Error('Chưa tải được bộ đọc QR. Hãy mở lại trang.')); }; document.head.append(script); }); return decoderPromise; }
  // Đa số QR cá nhân (MB, …) KHÔNG mã hoá tên — tên chỉ in trên ảnh. Khi đó đọc chữ trên ảnh bằng
  // Tesseract chạy ngay trên máy (vendor/tesseract, ~6 MB, chỉ tải khi cần) rồi lấy dòng chữ in hoa
  // nằm sát số tài khoản. Có thể đọc sai nên chỉ điền sẵn và nhắc kiểm lại.
  let ocrPromise = null;
  function ocrWorker() {
    if (!ocrPromise) ocrPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script'); script.src = '/donate-admin/vendor/tesseract/tesseract.min.js';
      script.onload = () => {
        const base = new URL('/donate-admin/vendor/tesseract/', location.href).href;
        // workerBlobURL: false để lõi tìm thấy file .wasm cạnh worker.min.js (worker dạng blob: không biết thư mục).
        window.Tesseract.createWorker('eng', 1, { workerPath: base + 'worker.min.js', corePath: base + 'tesseract-core-simd-lstm.js', langPath: base.replace(/\/$/, ''), workerBlobURL: false, cacheMethod: 'none' })
          .then(resolve, error => { ocrPromise = null; reject(error); });
      };
      script.onerror = () => { ocrPromise = null; reject(new Error('Chưa tải được bộ nhận chữ.')); };
      document.head.append(script);
    });
    return ocrPromise;
  }
  const plain = value => value.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'D');
  /** Trả tên chủ tài khoản đọc được trên ảnh (in hoa, không dấu như ngân hàng in), hoặc ''.
   *  box = khung mã QR trên ảnh gốc: chỉ đọc hai dải ngay trên và ngay dưới mã (chỗ ngân hàng in tên + số TK),
   *  phóng to và tăng tương phản — đọc cả ảnh thu nhỏ thì chữ quá bé, ra toàn ký tự rác. */
  async function readNameFromImage(image, accountNumber, box) {
    const size = Math.max(box.right - box.left, box.bottom - box.top);
    const bands = [
      { x: box.left - size * .25, y: box.top - size * .55, w: size * 1.5, h: size * .55 },
      { x: box.left - size * .25, y: box.bottom, w: size * 1.5, h: size * .45 },
    ];
    const worker = await ocrWorker();
    // Lấy cụm 2–6 từ IN HOA dài nhất trong dòng: logo ngân hàng cạnh tên hay bị đọc thành ký tự rác ("wi. NGUYEN HUU TICH").
    const plainName = line => { const runs = plain(line).match(/\b[A-Z]+(?:\s+[A-Z]+){1,5}\b/g) || []; return runs.map(run => run.replace(/\s+/g, ' ')).filter(run => run.length >= 5 && run.length <= 60 && run.split(' ').some(word => word.length >= 3) && !/VIETQR|NAPAS|BANK|SCAN|QUET/.test(run)).sort((a, b) => b.length - a.length)[0] || ''; };
    const digits = accountNumber.replace(/\D/g, '');
    for (const band of bands) {
      const x = Math.max(0, band.x), y = Math.max(0, band.y), w = Math.min(image.width - x, band.w), h = Math.min(image.height - y, band.h);
      if (w < 20 || h < 10) continue;
      const zoom = Math.min(3, Math.max(1, 1600 / w));
      const canvas = document.createElement('canvas'); canvas.width = Math.round(w * zoom); canvas.height = Math.round(h * zoom);
      const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, x, y, w, h, 0, 0, canvas.width, canvas.height);
      // Xám + kéo giãn tương phản: chữ xanh/đen trên nền xanh nhạt thành đen trên trắng.
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height); const d = pixels.data; let lo = 255, hi = 0;
      for (let i = 0; i < d.length; i += 4) { const g = .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]; d[i] = g; if (g < lo) lo = g; if (g > hi) hi = g; }
      const span = Math.max(1, hi - lo);
      for (let i = 0; i < d.length; i += 4) { const g = Math.max(0, Math.min(255, (d[i] - lo) / span * 255)); d[i] = d[i + 1] = d[i + 2] = g; }
      ctx.putImageData(pixels, 0, 0);
      const { data } = await worker.recognize(canvas);
      const lines = String(data.text || '').split('\n').map(line => line.trim()).filter(Boolean);
      const at = lines.findIndex(line => line.replace(/\D/g, '').includes(digits));
      // Tên thường ngay trên hoặc ngay dưới dòng số tài khoản; không thấy số thì lấy dòng giống tên đầu tiên.
      for (const index of at >= 0 ? [at - 1, at + 1, at - 2, at + 2] : lines.map((_, i) => i)) {
        const name = lines[index] && plainName(lines[index]);
        if (name) return name;
      }
    }
    return '';
  }
  $('bank-qr-file').addEventListener('change', async event => {
    const file = event.target.files?.[0]; if (!file || qrBusy) return; qrBusy = true; report('Đang đọc mã QR trên máy…'); let image;
    try {
      image = await bitmap(file); if (image.width * image.height > 40000000) throw new Error('Ảnh quá lớn. Hãy cắt gọn vùng chứa mã QR.');
      const read = await decoder(); let result = null; const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
      let qrScale = 1;
      for (const max of [1400, 2200]) { const scale = Math.min(1, max / Math.max(image.width, image.height)); canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale)); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.width, canvas.height); result = read(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height); if (result) { qrScale = scale; break; } }
      if (!result) throw new Error('Chưa đọc được QR. Hãy chọn ảnh rõ hơn hoặc cắt sát vùng mã QR.');
      const bank = window.GumballZVietQR.parse(result.data);
      // Never leave a previous recipient name attached to a newly imported account.
      $('bank-code').value = bank.bankCode; $('account-number').value = bank.accountNumber; $('account-name').value = bank.accountName; dirty();
      if (bank.accountName) report('Đã điền ngân hàng, số tài khoản và tên từ QR. Kiểm tra lại rồi bấm Lưu thiết lập.');
      else {
        report('Đã điền ngân hàng và số tài khoản. Mã QR không chứa tên — đang đọc tên in trên ảnh…');
        let name = '';
        const corners = Object.values(result.location).filter(p => p && Number.isFinite(p.x)).map(p => ({ x: p.x / qrScale, y: p.y / qrScale }));
        const box = { left: Math.min(...corners.map(p => p.x)), right: Math.max(...corners.map(p => p.x)), top: Math.min(...corners.map(p => p.y)), bottom: Math.max(...corners.map(p => p.y)) };
        try { name = await readNameFromImage(image, bank.accountNumber, box); } catch (error) { console.warn("Đọc tên trên ảnh QR lỗi:", error); name = ""; }
        if (name && !$('account-name').value) { $('account-name').value = name; dirty(); report(`Đã đọc tên in trên ảnh: ${name}. Kiểm tra lại cho đúng tên chủ tài khoản rồi bấm Lưu thiết lập.`); }
        else { report('Đã điền ngân hàng và số tài khoản. Chưa đọc được tên trên ảnh — hãy nhập tên chủ tài khoản rồi lưu.'); $('account-name').focus(); }
      }
    } catch (error) { report(error.message || 'Không đọc được QR.'); } finally { image?.close(); qrBusy = false; event.target.value = ''; }
  });
  // Cắt vuông giữa ảnh, thu về 256×256 WebP: cùng một đường cho ảnh chọn từ máy lẫn ảnh lấy từ TikTok.
  async function nhanAnh(source) {
    if (avatarBusy) return; avatarBusy = true; let image;
    try { image = await bitmap(source); const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 256; const side = Math.min(image.width, image.height), ctx = canvas.getContext('2d'); ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256); const value = canvas.toDataURL('image/webp', .85); if (value.length > 180000) throw new Error('Ảnh đại diện quá lớn, hãy chọn ảnh khác.'); avatar = value; paintAvatar(); dirty(); }
    finally { image?.close(); avatarBusy = false; }
  }
  function avatarStatus(text) { $('avatar-status').textContent = text; }
  $('page-avatar').addEventListener('change', async event => {
    const file = event.target.files?.[0]; if (!file) return;
    try { await nhanAnh(file); avatarStatus(''); } catch (error) { avatarStatus(error.message); } finally { event.target.value = ''; }
  });
  async function layAnhTiktok({ quiet = false } = {}) {
    const id = normalizeSlug($('slug').value);
    if (!TIKTOK_RE.test(id)) { if (!quiet) avatarStatus('Điền ID TikTok trước, rồi bấm lại.'); return false; }
    const button = $('tiktok-avatar'); button.disabled = true; if (!quiet) avatarStatus('Đang lấy ảnh của @' + id + '…');
    try {
      const response = await fetch('/api/donate/tiktok-avatar?id=' + encodeURIComponent(id), { cache: 'no-store' });
      if (!response.ok) { let message = 'Chưa lấy được ảnh TikTok.'; try { message = (await response.json()).error || message; } catch {} throw new Error(message); }
      await nhanAnh(await response.blob());
      avatarStatus('Đã lấy ảnh đại diện của @' + id + '. Bấm Lưu thiết lập để dùng.');
      return true;
    } catch (error) { if (!quiet) avatarStatus(error.message); return false; }
    finally { button.disabled = false; }
  }
  $('tiktok-avatar').addEventListener('click', () => layAnhTiktok());
  $('remove-avatar').addEventListener('click', () => { avatar = ''; paintAvatar(); avatarStatus(''); dirty(); });

  // ---- Khung xem trước ----
  function draft() {
    const slug = normalizeSlug($('slug').value);
    return {
      displayName: $('display-name').value.trim(),
      appearance: { theme, accent: accent || templateOf(theme).accent, headline: $('page-headline').value.trim(), bio: $('page-bio').value.trim(), avatar, tiktok: TIKTOK_RE.test(slug) ? slug : '' },
      enabledGames: enabledGames(), minimums, ttsEnabled: $('tts-enabled').checked,
      bank: { bankCode: $('bank-code').value.trim(), accountNumber: $('account-number').value.trim(), accountName: $('account-name').value.trim() },
      congDuc: congDucGui(),
    };
  }
  function signature() { return JSON.stringify({ ...draft(), slug: normalizeSlug($('slug').value), blockedWords: $('blocked-words').value.trim() }); }
  function send() {
    clearTimeout(sendTimer);
    sendTimer = setTimeout(() => {
      $('draft-badge').hidden = !savedSignature || signature() === savedSignature;
      const frame = $('page-preview');
      if (previewReady && frame.contentWindow) frame.contentWindow.postMessage({ type: 'gumballz-donate-preview', liveReady: true, screen: previewScreen, config: draft() }, previewOrigin);
    }, 80);
  }
  function selectTab(screen) {
    previewScreen = screen;
    for (const tab of $('screen-tabs').querySelectorAll('[data-screen]')) tab.setAttribute('aria-selected', String(tab.dataset.screen === screen));
  }
  $('screen-tabs').addEventListener('click', event => { const tab = event.target.closest('[data-screen]'); if (!tab) return; selectTab(tab.dataset.screen); send(); });
  window.addEventListener('message', event => {
    if (event.origin !== previewOrigin || event.source !== $('page-preview').contentWindow || !event.data) return;
    if (event.data.type === 'gumballz-donate-preview-ready') { previewReady = true; clearTimeout(loadTimer); $('preview-offline').hidden = true; send(); }
    if (event.data.type === 'gumballz-donate-preview-screen' && typeof event.data.screen === 'string') selectTab(event.data.screen);
  });
  let loadTimer = null;
  function loadPreview() {
    previewReady = false; clearTimeout(loadTimer);
    $('page-preview').src = previewOrigin + '/donate/xem-truoc';
    // Web chưa có trang xem trước (bản cũ) hoặc mất mạng: nói rõ thay vì để khung trống.
    loadTimer = setTimeout(() => {
      if (previewReady) return;
      const host = previewOrigin.replace(/^https?:\/\//, '');
      // Hay gặp nhất: app trỏ vào web thật mà bản web có /donate/xem-truoc chưa được đưa lên.
      $('preview-offline').replaceChildren(document.createTextNode(`Chưa tải được khung xem trước từ ${host}.`), document.createElement('br'),
        document.createTextNode(/gumballz\.com$/.test(host) ? 'Bản web Donate mới chưa lên máy chủ — cần triển khai web trước, rồi bấm Kiểm tra lại.' : 'Kiểm tra web đang chạy và mạng, rồi bấm Kiểm tra lại.'));
      $('preview-offline').hidden = false;
    }, 12000);
  }
  $('config-form').addEventListener('input', () => { paintAvatar(); send(); });
  $('config-form').addEventListener('change', send);

  window.GumballZDonateDesign = {
    /** config = cấu hình đã lưu trên máy chủ (slug, displayName, appearance, enabledGames, minimums, ttsEnabled, bank). */
    set(config = {}) {
      // donate.js gọi lại mỗi 3 giây khi chưa sửa gì; chỉ vẽ lại khi cấu hình đã lưu thực sự đổi.
      const incoming = JSON.stringify([config.slug, config.displayName, config.appearance, config.enabledGames, config.minimums, config.ttsEnabled, config.bank, config.blockedWords, config.congDuc]);
      if (incoming === lastIncoming) return;
      lastIncoming = incoming;
      const data = config.appearance && typeof config.appearance === 'object' ? config.appearance : {};
      avatar = data.avatar || '';
      theme = TEMPLATES.some(item => item.id === data.theme) ? data.theme : 'gumballz-live';
      accent = /^#[a-f0-9]{6}$/i.test(data.accent || '') && data.accent.toLowerCase() !== templateOf(theme).accent ? data.accent.toLowerCase() : '';
      $('page-headline').value = data.headline || ''; $('page-bio').value = data.bio || '';
      minimums = config.minimums && typeof config.minimums === 'object' ? config.minimums : {};
      const chosen = Array.isArray(config.enabledGames) ? GAMES.map(game => game.id).filter(id => config.enabledGames.includes(id)) : [];
      const enabled = chosen.length ? chosen : GAMES.map(game => game.id);
      $('blocked-words').value = Array.isArray(config.blockedWords) ? config.blockedWords.join('\n') : '';
      // 04-11-2026: máy chủ trả lại đúng bản vừa tự lưu thì giữ nguyên ô (không dựng lại → không mất con trỏ / chữ
      // đang gõ); khác thật thì điền giá trị vào ô có sẵn, chừa ô đang focus.
      congDuc = config.congDuc && typeof config.congDuc === 'object' ? config.congDuc : null;
      renderTemplates(); syncAccent(); renderGames(enabled, config.ttsEnabled); paintAvatar(); slugHint(); hienCongDuc(); baoCongDuc();
      savedSignature = signature(); send(); baoBo();
      // Từ mục Trò chơi nâng cấp (#chon-bo-chua): chọn sẵn bộ Chùa — chưa mua thì hộp mua hiện ngay dưới lưới bộ.
      if (location.hash === '#chon-bo-chua') {
        history.replaceState(null, '', location.pathname);
        if (theme !== 'chua') document.querySelector('#template-grid [data-theme="chua"]')?.click();
        $('template-grid').scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      // Chưa có ảnh mà link là ID TikTok: lấy sẵn ảnh TikTok một lần (im lặng nếu không được).
      if (!avatar && !triedTiktokAvatar && TIKTOK_RE.test(normalizeSlug($('slug').value))) { triedTiktokAvatar = true; layAnhTiktok({ quiet: true }); }
      if (!detectedTiktok) detectTiktok().then(() => {
        // Trang mới tạo mang slug ngẫu nhiên "gumballz-…": gợi sẵn ID TikTok để streamer chỉ cần bấm Lưu.
        if (detectedTiktok && /^gumballz-[a-z0-9]{6,}$/.test(normalizeSlug($('slug').value))) { $('slug').value = detectedTiktok; $('use-tiktok').hidden = true; slugHint(); dirty(); }
      });
    },
    get() {
      if (avatarBusy || qrBusy) throw new Error('Đang đọc ảnh, vui lòng chờ một chút.');
      const slug = normalizeSlug($('slug').value);
      if (!SLUG_RE.test(slug)) throw new Error('ID TikTok chỉ gồm chữ thường không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang (2–48 ký tự).');
      const { appearance, enabledGames: games, ttsEnabled } = draft();
      const blockedWords = [...new Set($('blocked-words').value.split(/[\n,]/).map(word => word.trim()).filter(Boolean))];
      if (blockedWords.length > 100 || blockedWords.some(word => word.length > 40)) throw new Error('Từ cấm: tối đa 100 từ, mỗi từ tối đa 40 ký tự.');
      // Công đức (mốc, danh hiệu, tên chùa) lưu ở mục Chùa Công Đức — mục này không gửi congDuc.
      return { slug, appearance, enabledGames: games, ttsEnabled, blockedWords };
    },
    saved() { savedSignature = signature(); send(); },
    /** Trang thật và khung xem trước luôn ở cùng web với link donate mà máy chủ trả về. */
    setOrigin(url) {
      let origin; try { const parsed = new URL(url); origin = parsed.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(parsed.hostname) ? parsed.origin : null; } catch { origin = null; }
      if (!origin || origin === previewOrigin && $('page-preview').src) return;
      previewOrigin = origin; slugHint(); loadPreview();
    },
    reload() { if (!previewReady) loadPreview(); },
    /** Nạp lại hẳn khung người xem — trang web vừa lên bản mới (mẫu mới) mà khung còn giữ bản cũ. */
    taiLai() { loadPreview(); },
    /** Bộ trả phí đã mua (từ /api/donate) và giá KC từng bộ {id: '149 KC'} (từ /api/tinh-nang) cho nhãn trên thẻ. */
    boTraPhi({ daMua, gia } = {}) { const truoc = JSON.stringify([daMuaBo, giaBo]); if (Array.isArray(daMua)) daMuaBo = daMua; if (gia) giaBo = { ...giaBo, ...gia }; if (truoc !== JSON.stringify([daMuaBo, giaBo])) renderTemplates(); },
    ten: id => templateOf(id).name,
    bo: () => theme,
  };
  renderTemplates(); syncAccent(); renderGames(GAMES.map(game => game.id), true); paintAvatar(); slugHint(); hienCongDuc();
  loadPreview(); detectTiktok();
})();
