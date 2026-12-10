// Mục "Chùa Công Đức" (04-11-2026, lần 3) — lần 4: mục con "Trò chơi nâng cấp" của Donate. Khối Công đức cũ của mục Donate dời sang đây.
//  • Tên chùa, tham gia Top 50, 7 mốc tiền + 7 danh hiệu → web, qua /api/donate/config {congDuc: {muc, danhHieu, tenChua, thamGiaBxh}}
//    (tự lưu khi sửa, như mục Donate). Cấp dự án cố định toàn hệ thống — chỉ xem.
//  • Bật trò, vị trí / cỡ bảng công đức và tiến độ chùa trên OBS, nút thử → app (/api/chua).
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const soDep = n => new Intl.NumberFormat('vi-VN').format(n);
  const docSo = text => { const s = String(text || '').replace(/\D/g, ''); return s ? Number(s) : NaN; };
  const KC_VND = 304; // KC_VND bên web (src/lib/kc/gia.ts) — chỉ để hiện "≈ N KC" dưới mốc tiền
  // Trùng mặc định bên web (src/lib/donate/cong-duc.ts). Số phần tử cố định: ảnh, giọng, mõ/chuông đi theo chỉ số.
  const MUC_MD = [[10000, 'Công đức +1'], [20000, 'Phước báu +10'], [50000, 'Tích đức dày dày'], [100000, 'Công đức vô lượng'], [200000, 'Đại thí chủ'], [500000, 'Bồ Tát ghi danh'], [1000000, 'Đắc đạo tại chỗ']];
  const DANH_HIEU_MD = ['Phật tổ', 'Trụ trì', 'Đại sư', 'Sư thầy', 'Sư huynh', 'Chú tiểu', 'Chú tiểu nhí'];
  const DU_AN = [[0, 'Am tranh'], [50000, 'Thiền thất'], [200000, 'Chùa làng'], [500000, 'Tự viện'], [1500000, 'Thiền viện'], [4000000, 'Đại Tòng Lâm'], [10000000, 'Siêu dự án Chùa Đại Bảo Điện']];
  const MUC_MIN = 1000, MUC_MAX = 5000000;
  const ANH = '/donate-overlay/chua/';
  let thamGiaBxh = true, tenMacDinh = 'Chùa', daNap = false, state = {}, henLuu = null, dangLuu = false, canLuuLai = false;
  // Chế độ chơi (06-11-2026): null = chưa chọn (web/app tự suy: bộ Chùa → quà + donate, không thì chỉ quà).
  let cheDoLuu = null;
  // Tên chùa Idol tự đặt (06-11-2026); rỗng = mặc định "Chùa " + tên creator.
  let tenChua = '';

  function notice(msg, loi = false) { $('notice').textContent = msg; $('notice').classList.toggle('error', loi); $('notice').hidden = !msg; }
  function bao(chu, loi = false) { $('tu-luu').textContent = chu; $('tu-luu').classList.toggle('loi', loi); }
  async function api(duong, body) {
    const r = await fetch(duong, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || 'Chưa thực hiện được.'), { status: r.status, data: d });
    return d;
  }

  // ---- Công đức: lần 4 (04-11-2026, chủ) "để mặc định hết" — mốc tiền, danh hiệu Top, tên chùa chỉ để xem ----
  // Web luôn dùng mặc định (src/lib/donate/cong-duc.ts congDucCua); Idol chỉ còn chọn tham gia Top 50 chùa.
  const kcCua = tu => `≈ ${soDep(Math.floor(tu / KC_VND))} KC`;
  function hang(anhSrc, ...con) {
    const h = document.createElement('div'); h.className = 'cd-hang';
    const stt = document.createElement('span'); stt.className = 'cd-stt';
    const img = document.createElement('img'); img.src = anhSrc; img.alt = ''; img.loading = 'lazy'; stt.append(img);
    h.append(stt, ...con); return h;
  }
  const o = (lop, chu) => { const e = document.createElement('span'); e.className = lop; e.textContent = chu; return e; };
  function veCfg() {
    $('cd-muc').replaceChildren(...MUC_MD.map(([tu, ten], i) => { const h = hang(`${ANH}moc-${i}.webp`, o('cd-ten-xem', ten), o('cd-tien', soDep(tu) + 'đ'), o('cd-kc', kcCua(tu))); h.classList.add('cd-hang-muc'); return h; }));
    $('cd-danhHieu').replaceChildren(...DANH_HIEU_MD.map((ten, i) => { const h = hang(`${ANH}top-${i + 1}.webp`, o('cd-top', `Top ${i + 1}`), o('cd-ten-xem', ten)); h.classList.add('cd-hang-ten'); return h; }));
    if (document.activeElement?.id !== 'ten-chua') $('ten-chua').value = tenChua || tenMacDinh;
    $('tham-gia').checked = thamGiaBxh;
  }
  // Tên chùa: tự lưu 800 ms sau khi ngừng gõ; rỗng → về tên mặc định.
  $('ten-chua').addEventListener('input', () => { tenChua = $('ten-chua').value.trim().replace(/\s+/g, ' ').slice(0, 40); clearTimeout(henLuu); bao('Đang chờ tự lưu…'); henLuu = setTimeout(luu, 800); });
  $('ten-chua').addEventListener('blur', () => { if (!$('ten-chua').value.trim()) { tenChua = ''; $('ten-chua').value = tenMacDinh; } });

  // ---- Ảnh Idol trên chùa (06-11-2026): tự động (ảnh Donate → ảnh TikTok) / ảnh riêng (lưu trong app) / không ảnh ----
  function veAnh(s) {
    const xem = $('anh-xem'); xem.replaceChildren();
    if (s.anh) { const img = document.createElement('img'); img.src = s.anh; img.alt = ''; img.referrerPolicy = 'no-referrer'; img.onerror = () => img.remove(); xem.append(img); }
    else { const sp = document.createElement('span'); sp.textContent = '🏯'; xem.append(sp); }
    for (const b of $('anh-nguon').children) b.setAttribute('aria-checked', String(b.dataset.nguon === s.anhNguon));
    $('anh-chu').textContent = s.anhNguon === 'tat' ? 'Không gắn ảnh lên chùa.'
      : s.anhNguon === 'rieng' ? (s.coAnhRieng ? 'Đang dùng ảnh riêng. Bấm "Ảnh riêng" lần nữa để chọn ảnh khác.' : 'Chưa có ảnh riêng — chọn ảnh.')
      : s.anh ? 'Đang dùng ảnh đại diện trang Donate (không có thì ảnh TikTok lúc kết nối live).' : 'Chưa có ảnh: đặt ảnh đại diện ở Trang Donate hoặc kết nối live TikTok một lần — hoặc chọn "Ảnh riêng".';
  }
  for (const b of $('anh-nguon').children) b.addEventListener('click', async () => {
    const nguon = b.dataset.nguon;
    if (nguon === 'rieng' && (state.anhNguon === 'rieng' || !state.coAnhRieng)) { $('anh-tep').click(); return; }
    try { paint(await api('/api/chua/controls', { anhNguon: nguon })); } catch (error) { notice(error.message, true); }
  });
  $('anh-tep').addEventListener('change', async () => {
    const f = $('anh-tep').files?.[0]; $('anh-tep').value = ''; if (!f) return;
    let bmp;
    try {
      bmp = await createImageBitmap(f);
      const c = document.createElement('canvas'); c.width = c.height = 256; const side = Math.min(bmp.width, bmp.height);
      c.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 256, 256);
      const anhRieng = c.toDataURL('image/webp', .85);
      if (anhRieng.length > 240000) throw new Error('Ảnh quá lớn, hãy chọn ảnh khác.');
      paint(await api('/api/chua/controls', { anhRieng, anhNguon: 'rieng' })); notice('Đã gắn ảnh riêng lên chùa.');
    } catch (error) { notice(error.message || 'Không đọc được ảnh.', true); } finally { bmp?.close?.(); }
  });

  $('tham-gia').addEventListener('change', () => { thamGiaBxh = $('tham-gia').checked; clearTimeout(henLuu); bao('Đang chờ tự lưu…'); henLuu = setTimeout(luu, 600); });
  async function luu() {
    if (!daNap) { bao('Chưa tải xong thiết lập từ máy chủ — chưa lưu.', true); return; }
    if (dangLuu) { canLuuLai = true; return; }
    dangLuu = true; bao('Đang tự lưu…');
    try {
      const congDuc = { muc: MUC_MD.map(([tu, ten]) => ({ tu, ten })), danhHieu: [...DANH_HIEU_MD], tenChua: tenChua || tenMacDinh, thamGiaBxh, ...(cheDoLuu ? { cheDo: cheDoLuu } : {}) };
      await api('/api/donate/config', { congDuc });
      paint(await api('/api/chua/controls', { tenChua: congDuc.tenChua }));
      bao('✓ Đã tự lưu lúc ' + new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch (error) { bao('Chưa tự lưu: ' + error.message, true); }
    finally { dangLuu = false; if (canLuuLai) { canLuuLai = false; luu(); } }
  }
  async function napCfg() {
    try {
      const d = await api('/api/donate/config');
      const c = d.config || d.profile || {};
      tenMacDinh = ('Chùa ' + (c.displayName || '').trim()).trim().slice(0, 40) || 'Chùa';
      tenChua = typeof c.congDuc?.tenChua === 'string' ? c.congDuc.tenChua : '';
      thamGiaBxh = c.congDuc?.thamGiaBxh !== false; cheDoLuu = ['qua', 'qua-donate'].includes(c.congDuc?.cheDo) ? c.congDuc.cheDo : null; daNap = true; veCfg();
    } catch (error) { notice(error.message, true); veCfg(); }
  }
  function veDuAn() {
    const tt = state.trangThai, hien = tt?.duAn?.chiSo ?? -1;
    const ds = (Array.isArray(state.duAnCoDinh) && state.duAnCoDinh.length === 7 ? state.duAnCoDinh.map(x => [x.kc, x.ten]) : DU_AN);
    $('cd-du-an').replaceChildren(...ds.map(([kc, ten], i) => {
      const the = document.createElement('div'); the.className = 'cd-du-an-the' + (i === hien ? ' hien' : i < hien ? ' dat' : '');
      const img = document.createElement('img'); img.src = `${ANH}du-an-${i}.webp`; img.alt = ''; img.loading = 'lazy';
      const t = document.createElement('b'); t.textContent = ten;
      const s = document.createElement('small'); s.textContent = i ? `${soDep(kc)} KC` : 'Khởi đầu';
      the.append(img, t, s); if (i === hien) { const n = document.createElement('i'); n.textContent = 'Đang ở đây'; the.append(n); }
      return the;
    }));
    $('mua-chu').textContent = tt?.mua?.ten
      ? `Mùa ${tt.mua.ten}: chùa đang có ${soDep(tt.duAn.kc)} KC${tt.mua.den ? ` · còn ${Math.max(0, Math.ceil((tt.mua.den - Date.now()) / 86400000))} ngày tới Tết (điểm về 0)` : ''}.`
      : 'Điểm công đức tính theo năm âm lịch — Tết là sang mùa mới, mọi chùa về 0.';
  }

  // ---- Gói trò chơi (tính năng "tro-choi-chua"): dùng thử 15 ngày, rồi 1 ngày / 30 ngày / trọn đời bằng KC ----
  const MA = 'tro-choi-chua';
  let quyen = null, dangNhap = true, loiQuyen = null;
  // 04-11-2026 (chủ): dùng thử / mua chỉ mở khi Donate đã kết nối SePay thành công (web chặn thật ở
  // src/lib/donate/can-sepay.ts; đây chỉ khoá nút + chỉ đường). null = chưa biết → không khoá.
  let sepayOk = null;
  const ngayVN = iso => (iso ? new Date(iso).toLocaleDateString('vi-VN') : '');
  async function hoiQuyen(lamMoi = false) {
    const st = await fetch('/api/tinh-nang' + (lamMoi ? '?lamMoi=1' : ''), { cache: 'no-store' }).then(r => r.json()).catch(() => null);
    dangNhap = st ? st.dangNhap !== false : true; loiQuyen = st?.loi || (st ? null : 'Không hỏi được trạng thái.');
    quyen = st?.tinhNang?.find(t => t.ma === MA) || null;
    const dn = await fetch('/api/donate/', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
    sepayOk = dn && dn.setup ? !!dn.setup.webhookVerifiedAt : null;
    veCheDo();
    veQuyen();
    if (lamMoi) refresh();
  }
  function veQuyen() { veQuyenGoc(); veSale(); }
  function veQuyenGoc() {
    const nhan = $('goi-nhan'), chu = $('goi-chu'), ds = $('goi-ds');
    $('goi-dung-thu').hidden = true; ds.replaceChildren(); document.querySelectorAll('.cd-goi-khoa').forEach(el => el.remove());
    nhan.className = 'cd-nhan'; nhan.textContent = '';
    if (!dangNhap) { chu.textContent = 'Kích hoạt key GumballZ Live để dùng Trò chơi Chùa — key vĩnh viễn, không còn dùng thử hay mua gói.'; return; }
    if (!quyen) { chu.textContent = !loiQuyen || /\b404\b/.test(loiQuyen) ? 'Website chưa có gói trò chơi này (chưa cập nhật) — dùng thử và mua sẽ mở khi website cập nhật xong.' : `Chưa hỏi được máy chủ: ${loiQuyen}`; return; }
    const tt = quyen.trangThai;
    nhan.className = 'cd-nhan ' + (quyen.duocDung ? 'ok' : tt === 'chua-dung-thu' ? '' : 'het');
    nhan.textContent = tt === 'chua-dung-thu' ? 'Chưa dùng' : !quyen.duocDung ? 'Hết hạn' : quyen.tronDoi ? 'Trọn đời' : tt === 'da-mua' ? 'Đã mua' : 'Dùng thử';
    if (quyen.tronDoi && quyen.duocDung) { chu.innerHTML = 'Đã mua <b>trọn đời</b> — trò chơi và bộ giao diện Chùa dùng mãi mãi.'; return; }
    if (tt === 'chua-dung-thu') { chu.innerHTML = `<b>Miễn phí ${quyen.dungThuNgay || 15} ngày</b> — bấm dùng thử là chạy ngay, gồm luôn bộ giao diện Donate Chùa. Hết hạn thì mua thêm theo gói.`; $('goi-dung-thu').hidden = false; }
    else if (quyen.duocDung) chu.innerHTML = `${tt === 'da-mua' ? 'Đã mua' : 'Đang dùng thử'} — tới <b>${ngayVN(quyen.hetHan)}</b> (còn ${quyen.conNgay} ngày). Mua thêm thì cộng nối sau hạn này.`;
    else chu.innerHTML = `Hết hạn ngày ${ngayVN(quyen.hetHan)} — trò chơi tạm dừng (quà không ghi công đức, lớp phủ ẩn). Mua gói để chơi tiếp.`;
    // 06-11-2026: không còn khoá theo SePay (chế độ Chỉ quà TikTok không cần) — chỉ nhắc ở chế độ Quà + Donate.
    const khoa = false;
    if (khoa) {
      $('goi-dung-thu').disabled = true;
      const c = document.createElement('p'); c.className = 'cd-goi-khoa';
      c.innerHTML = '🔒 Cần <b>kết nối SePay thành công</b> ở mục Donate (bấm Gửi thử trong SePay) rồi mới dùng thử hoặc mua được — không có SePay thì tiền donate không tự ghi công đức. ';
      const a = document.createElement('a'); a.href = '/donate-admin/#sepay-setup'; a.className = 'btn btn-primary btn-sm'; a.textContent = 'Kết nối SePay →';
      c.append(a); ds.before(c);
    } else $('goi-dung-thu').disabled = false;
    for (const g of (quyen.goi || []).filter(x => x.kc)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'cd-goi-the' + (g.tronDoi ? ' tron-doi' : '');
      b.dataset.ngay = String(g.ngay); b.disabled = khoa;
      const t = document.createElement('span'); t.textContent = g.ten;
      const k = document.createElement('b'); k.textContent = `💎 ${soDep(g.kc)} KC`;
      b.append(t, k);
      if (g.kcGoc && g.kcGoc > g.kc) { const s = document.createElement('s'); s.className = 'cd-goi-gach'; s.textContent = `${soDep(g.kcGoc)} KC`; b.append(s); }
      if (g.tronDoi) { const n = document.createElement('i'); n.textContent = g.uuDaiDen ? `Giảm ${g.kcGiam || ''}%` : 'Lời nhất'; b.append(n); }
      ds.append(b);
    }
  }
  // ---- Banner ưu đãi có hạn (08-11-2026, chủ): đếm ngược tới goi.uuDaiDen do web tính theo từng tài khoản ----
  let saleHen = null;
  const goiSale = () => (quyen && !(quyen.tronDoi && quyen.duocDung)) ? (quyen.goi || []).find(g => g.tronDoi && g.kc && g.uuDaiDen && Date.parse(g.uuDaiDen) > Date.now()) : null;
  function veSale() {
    const g = goiSale(), hop = $('cd-sale');
    clearInterval(saleHen); saleHen = null;
    hop.hidden = !g; if (!g) return;
    $('sale-kc').textContent = soDep(g.kc);
    $('sale-goc').textContent = `${soDep(g.kcGoc || g.kc)} KC`;
    $('sale-giam').textContent = String(g.kcGiam || Math.round((1 - g.kc / (g.kcGoc || g.kc)) * 100));
    const den = Date.parse(g.uuDaiDen), hai = n => String(n).padStart(2, '0');
    const nhip = () => {
      const con = Math.max(0, den - Date.now());
      if (!con) { veQuyen(); return hoiQuyen(); }
      const s = Math.floor(con / 1000);
      $('sale-ngay').textContent = String(Math.floor(s / 86400));
      $('sale-gio').textContent = hai(Math.floor(s / 3600) % 24);
      $('sale-phut').textContent = hai(Math.floor(s / 60) % 60);
      $('sale-giay').textContent = hai(s % 60);
    };
    nhip(); saleHen = setInterval(nhip, 1000);
  }
  $('sale-mua').addEventListener('click', () => {
    const g = goiSale(); if (!g) return;
    $('goi-ds').querySelector(`.cd-goi-the[data-ngay="${g.ngay}"]`)?.click();
  });
  $('goi-lam-moi').addEventListener('click', () => hoiQuyen(true));
  $('goi-dung-thu').addEventListener('click', async () => {
    const b = $('goi-dung-thu'); b.disabled = true;
    try { const d = await api('/api/tinh-nang/dung-thu', { ma: MA }); quyen = d.tinhNang?.find(t => t.ma === MA) || quyen; veQuyen(); refresh(); notice(`Đã mở Trò chơi nâng cấp — miễn phí ${quyen?.dungThuNgay || 15} ngày.${state.boDonate !== 'chua' ? ' Chọn bộ Chùa ở Trang Donate để bắt đầu ghi công đức.' : ''}`); }
    catch (error) { notice(error.message, true); } finally { b.disabled = false; }
  });
  $('goi-ds').addEventListener('click', async event => {
    const b = event.target.closest('.cd-goi-the'); if (!b) return;
    const g = (quyen?.goi || []).find(x => String(x.ngay) === b.dataset.ngay); if (!g?.kc) return;
    if (!confirm(`Trả ${soDep(g.kc)} KC mua gói ${g.ten} Trò chơi nâng cấp?`)) return;
    b.disabled = true;
    try {
      const d = await api('/api/tinh-nang/mua-kc', { ma: MA, ngay: g.ngay, maGiaoDich: crypto.randomUUID ? crypto.randomUUID() : `gd-${Date.now()}-${Math.random().toString(36).slice(2, 10)}` });
      window.GumballZKc?.refreshWallet?.(); quyen = d.trangThai?.tinhNang?.find(t => t.ma === MA) || quyen; veQuyen(); refresh();
      notice(`Đã mua gói ${g.ten} Trò chơi nâng cấp (${soDep(d.kc ?? g.kc)} KC).`);
    } catch (error) {
      if (error.status === 402 || error.data?.thieuKc) { notice(`${error.message} Nạp thêm KC ở ô ví trên thanh bên rồi bấm mua lại.`, true); window.GumballZKc?.openTopUp?.(); }
      else notice(error.message, true);
    } finally { b.disabled = false; }
  });

  // ---- Chế độ chơi (06-11-2026, chủ): Chỉ quà TikTok / Quà + Donate — lưu web (congDuc.cheDo) rồi báo app ----
  const cheDoHien = () => state.cheDo || cheDoLuu || 'qua';
  function veCheDo() {
    const cd = cheDoHien();
    for (const b of $('che-do').children) b.setAttribute('aria-checked', String(b.dataset.cheDo === cd));
    $('che-do-sepay').hidden = cd !== 'qua-donate' || (sepayOk !== false && state.boDonate === 'chua');
  }
  for (const b of $('che-do').children) b.addEventListener('click', async () => {
    const moi = b.dataset.cheDo; if (moi === cheDoHien() && cheDoLuu) return;
    if (!daNap) { notice('Chưa tải xong thiết lập từ máy chủ — thử lại sau giây lát.', true); return; }
    const cu = cheDoLuu; cheDoLuu = moi; veCheDo();
    try {
      await api('/api/donate/config', { congDuc: { muc: MUC_MD.map(([tu, ten]) => ({ tu, ten })), danhHieu: [...DANH_HIEU_MD], tenChua: tenChua || tenMacDinh, thamGiaBxh, cheDo: moi } });
      paint(await api('/api/chua/controls', { cheDo: moi }));
      notice(moi === 'qua' ? 'Đã chọn Chỉ quà TikTok — quà tặng trong live thành công đức, không cần trang donate.' : 'Đã chọn Quà + Donate — nhớ dùng bộ Chùa ở Trang Donate và kết nối SePay.');
    } catch (error) { cheDoLuu = cu; veCheDo(); notice('Chưa đổi được chế độ: ' + error.message, true); }
  });
  for (const [id, k] of [['xin-xam', 'xinXam'], ['den-hoa', 'denHoa']]) $(id).addEventListener('change', async () => { try { paint(await api('/api/chua/controls', { [k]: $(id).checked })); } catch (error) { notice(error.message, true); } });
  // ---- Tạo Nghiệp (06-11-2026; 09-11 nhiều quà + khoảng giá): bộ chọn và icon quà dùng chung với Trò chơi tự động
  // (/shared/kho-qua.js). Khớp theo MÃ quà nên lưới không gộp quà trùng tên.
  let khoQua = null;
  async function napKhoQua() {
    try { khoQua = (await api('/api/gifts')).filter(g => g && g.name); } catch { khoQua = []; }
    veNghiep(state.nghiep);
  }
  const luuNghiep = async (p, bao) => { try { paint(await api('/api/chua/controls', { nghiep: p })); if (bao) notice(bao); } catch (error) { notice(error.message, true); } };
  function veNghiep(n) {
    if (!n) return;
    $('nghiep-bat').checked = !!n.bat; $('nghiep-khoi').classList.toggle('tat', !n.bat);
    const ht = n.hinhThuc || (n.khoang?.bat ? 'ca-hai' : 'qua');
    for (const b of $('nghiep-hinh-thuc').children) { b.setAttribute('aria-checked', String(b.dataset.ht === ht)); b.disabled = !n.bat; }
    $('nghiep-dong-qua').hidden = ht === 'muc'; $('nghiep-dong-muc').hidden = ht === 'qua';
    $('nghiep-giai-thich').textContent = ht === 'qua' ? 'Tặng đúng một món đã chọn (theo mã quà) là quà phá.'
      : ht === 'muc' ? 'Tặng quà có giá MỘT món nằm trong mức là quà phá — quà nào cũng được.'
        : 'Tặng một món đã chọn HOẶC quà có giá một món nằm trong mức là quà phá.';
    for (const id of ['nghiep-chon', 'nghiep-tu', 'nghiep-den']) $(id).disabled = !n.bat;
    const k = n.khoang || {};
    for (const [id, v] of [['nghiep-tu', k.tu], ['nghiep-den', k.den]]) if (document.activeElement?.id !== id) $(id).value = v ?? '';
    const ds = n.qua || [], key = JSON.stringify([khoQua?.length || 0, ds]), hop = $('nghiep-qua-ds');
    if (hop.dataset.key === key) return; hop.dataset.key = key;
    hop.innerHTML = ds.length ? ds.map((q, i) => `<span class="ng-chip">${KhoQua.icon(khoQua, q)}<button type="button" class="ng-bo" data-i="${i}" title="Bỏ ${KhoQua.esc(q.ten)}" aria-label="Bỏ ${KhoQua.esc(q.ten)}">×</button></span>`).join('')
      : '<span class="hint">Chưa chọn quà nào</span>';
  }
  $('nghiep-bat').addEventListener('change', () => luuNghiep({ bat: $('nghiep-bat').checked }));
  $('nghiep-chon').addEventListener('click', async () => {
    if (!khoQua?.length) await napKhoQua();
    const ds = await KhoQua.chon({ kho: khoQua, daChon: state.nghiep?.qua || [], tieuDe: 'Quà Tạo Nghiệp' });
    if (ds) luuNghiep({ qua: ds }, ds.length ? `Quà Tạo Nghiệp: ${ds.map(q => q.ten).join(', ')}.` : 'Đã bỏ hết quà Tạo Nghiệp.');
  });
  $('nghiep-qua-ds').addEventListener('click', e => {
    const b = e.target.closest('.ng-bo'); if (!b) return;
    const ds = [...(state.nghiep?.qua || [])]; ds.splice(Number(b.dataset.i), 1); luuNghiep({ qua: ds });
  });
  const luuKhoang = () => luuNghiep({ khoang: { tu: $('nghiep-tu').value === '' ? 0 : Number($('nghiep-tu').value), den: $('nghiep-den').value === '' ? null : Number($('nghiep-den').value) } });
  $('nghiep-hinh-thuc').addEventListener('click', e => {
    const b = e.target.closest('[data-ht]'); if (!b || b.disabled) return;
    luuNghiep({ hinhThuc: b.dataset.ht }, `Tạo Nghiệp: ${b.textContent.trim()}.`);
  });
  for (const id of ['nghiep-tu', 'nghiep-den']) $(id).addEventListener('change', luuKhoang);
  napKhoQua();
  // ---- Sư phụ trên live (08-11-2026): lời hứa theo mốc công trình, hàng lời hứa chờ làm ----
  const GOI_Y_HUA = ['', 'Cảm ơn từng người trên bảng', 'Hát một bài theo yêu cầu', 'Đọc thơ / kể chuyện vui', 'Nhảy một điệu', 'Hoá trang / đổi trang phục', 'Thực hiện một điều ước của Top 1'];
  let huaKey = '';
  function veHua(s) {
    const moc = s.congTrinhMoc || [], loi = s.loiHua || [];
    const key = JSON.stringify([moc, loi]);
    if (key !== huaKey && !$('hua-ds').contains(document.activeElement)) {
      huaKey = key;
      $('hua-ds').replaceChildren(...moc.slice(1).map((m, k) => {
        const i = k + 1, o = document.createElement('label'); o.className = 'cd-hua-o';
        const t = document.createElement('span'); t.textContent = `${m.ten} · ${soDep(m.xu)} xu`;
        const inp = document.createElement('input'); inp.maxLength = 60; inp.value = loi[i] || ''; inp.placeholder = 'VD: ' + GOI_Y_HUA[i]; inp.dataset.i = i; inp.autocomplete = 'off';
        inp.addEventListener('change', luuHua);
        o.append(t, inp); return o;
      }));
    }
    const cho = s.hua?.cho || [];
    $('hua-cho').hidden = !cho.length;
    const choKey = JSON.stringify(cho);
    if (choKey !== huaChoKey) { huaChoKey = choKey; veHuaCho(cho); }
  }
  let huaChoKey = '';
  function veHuaCho(cho) {
    const dau = document.createElement('div'); dau.className = 'idol-nhom-ten'; dau.textContent = `🔔 Đang nợ ${cho.length} lời hứa — làm xong thì bấm Đã làm để khung trên live tắt`;
    $('hua-cho').replaceChildren(dau, ...cho.map(x => {
      const d = document.createElement('div'); d.className = 'cd-hua-dong';
      const t = document.createElement('span'); t.innerHTML = '<b></b> <small></small>'; t.querySelector('b').textContent = x.loi; t.querySelector('small').textContent = `— ${x.ten}, nhờ ${x.nguoi || 'ẩn danh'}`;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-primary btn-sm'; b.textContent = '✓ Đã làm';
      b.addEventListener('click', async () => { b.disabled = true; try { paint(await api('/api/chua/xong-hua', { id: x.id })); } catch (error) { notice(error.message, true); b.disabled = false; } });
      d.append(t, b); return d;
    }));
  }
  async function luuHua() {
    const loiHua = Array(7).fill('');
    for (const inp of $('hua-ds').querySelectorAll('input')) loiHua[Number(inp.dataset.i)] = inp.value.trim();
    try { paint(await api('/api/chua/controls', { loiHua })); notice('Đã lưu lời hứa.'); } catch (error) { notice(error.message, true); }
  }
  $('buoi-moi').addEventListener('click', async () => {
    if (!confirm('Bắt đầu buổi mới? Công trình buổi live về bãi đất trống (điểm công đức mùa không đổi).')) return;
    try { paint(await api('/api/chua/controls', { buoiMoi: true })); notice('Đã bắt đầu buổi mới — công trình về bãi đất trống.'); } catch (error) { notice(error.message, true); }
  });
  $('nghi-le').addEventListener('change', async () => { try { paint(await api('/api/chua/controls', { nghiLe: $('nghi-le').checked })); } catch (error) { notice(error.message, true); } });
  $('doc-tu').addEventListener('change', async () => { try { paint(await api('/api/chua/controls', { docTu: Number($('doc-tu').value) })); } catch (error) { notice(error.message, true); } });
  $('noi-dung-bang').addEventListener('change', () => { if (!khung) return; khung.bang.noiDung = $('noi-dung-bang').value; luuKhung(); });

  // ---- Trạng thái app (bật trò, hàng đợi, vị trí khung) ----
  const BO_TEN = { 'gumballz-live': 'GumballZ Live', trongsuot: 'Trong suốt', dangyeu: 'Đáng yêu', noel: 'Noel', hoangkim: 'Hoàng Kim', nganha: 'Ngân Hà', anhdao: 'Anh Đào', tet: 'Tết', chua: 'Chùa' };
  const gio = ms => ms ? new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
  let khung = null, keo = null;
  function paint(s) {
    // Thanh Top 50 chùa (08-11): báo lỗi hỏi web / số chùa đang có — chỉ khi thanh đang bật.
    { const t = $('top50-chu'), bat = s.khung && !s.khung.top50?.an;
      t.hidden = !bat; t.textContent = !bat ? '' : s.loiTop50 ? '⚠️ ' + s.loiTop50 : s.top50 === null ? 'Đang hỏi Top 50 chùa của mùa…' : s.top50 ? `Đang có ${s.top50} chùa trên bảng xếp hạng mùa này.` : 'Mùa này chưa có chùa nào trên bảng xếp hạng — khung xem trước hiện dữ liệu mẫu, trên live thanh tự ẩn.'; }
    state = s; veAm(s.amLuong); veCoHu?.(s.coHieuUng); veAnh(s);
    $('bat-tro').checked = !!s.batTro; $('bat-hop').classList.toggle('tat', !s.batTro);
    $('bat-chu').textContent = s.batTro ? 'Trò đang bật' : 'Trò đang tắt';
    $('bat-phu').textContent = s.batTro ? (s.cheDo === 'qua-donate' ? 'Ghi công đức từ quà TikTok + donate và hiện lớp phủ chùa' : 'Ghi công đức từ quà TikTok và hiện lớp phủ chùa') : 'Không ghi quà, lớp phủ chùa ẩn trên live';
    // Gói trò chơi đã có (lần 4): chế độ Quà + Donate còn thiếu bộ Chùa ở Trang Donate — một dải nhắc, nút dẫn sang chọn sẵn.
    $('canh-bo').hidden = !s.daMua || s.boDonate === 'chua' || s.cheDo !== 'qua-donate';
    veCheDo();
    const ct = s.congTrinh;
    if (ct) $('ct-trang-thai').textContent = ct.xu ? `Buổi này: ${soDep(ct.xu)} xu — ${ct.chiSo ? 'đã xong ' + ct.ten : 'chưa xong phần nào'}${ct.tiep ? ` · còn ${soDep(ct.tiep.xu - ct.xu)} xu tới ${ct.tiep.ten}` : ' · chùa đã hoàn thiện'}.` : 'Buổi này: chưa có quà.';
    veNghiep(s.nghiep);
    veHua(s);
    $('nghi-le').checked = s.nghiLe !== false; $('xin-xam').checked = s.xinXam !== false; $('den-hoa').checked = s.denHoa !== false;
    if (document.activeElement?.id !== 'doc-tu') $('doc-tu').value = String(s.docTu ?? 100);
    $('canh-bo-chu').textContent = `⚠ Trang Donate đang dùng bộ ${BO_TEN[s.boDonate] || s.boDonate || '—'} — quà và donate chỉ ghi công đức khi Donate dùng bộ Chùa (đã gồm trong gói trò chơi).`;
    $('st-hang-doi').textContent = s.hangDoi ? `${soDep(s.hangDoi)} món${s.giu409 ? ' (đang giữ — chế độ Quà + Donate mà Trang Donate chưa dùng bộ Chùa, tối đa 6 giờ)' : ''}` : 'Không có';
    // Món bị bỏ, theo lý do — không bỏ âm thầm.
    const ly = s.boLyDo || {}, LY = { hong: 'sai dữ liệu', doc: 'máy chủ lỗi mãi', cu: 'quá 47 giờ', day: 'hàng đầy', trang: 'trang không dùng bộ Chùa quá 6 giờ' };
    const boDs = Object.entries(LY).filter(([k]) => ly[k] > 0).map(([k, t]) => `${soDep(ly[k])} ${t}`);
    $('st-bo-hop').hidden = !s.daBo; $('st-bo').textContent = s.daBo ? `${soDep(s.daBo)} món${boDs.length ? ' — ' + boDs.join(', ') : ''}` : '—';
    const xm = s.xacMinh || {};
    $('st-xac-minh').textContent = xm.loi ? xm.loi
      : xm.ganDay?.length ? '✅ Đã xác minh ' + xm.ganDay.map(x => '@' + x.id).join(', ') + (xm.daXacMinh > xm.ganDay.length ? ` · tổng ${soDep(xm.daXacMinh)}` : '')
      : xm.daXacMinh ? `✅ Đã xác minh ${soDep(xm.daXacMinh)} ID` : xm.cho ? `${soDep(xm.cho)} mã chờ gửi` : xm.daGui ? `Đã gửi ${soDep(xm.daGui)} mã, chưa khớp ai` : 'Chưa có bình luận mã GumballZ…';
    $('st-xac-minh').classList.toggle('loi', !!xm.loi);
    $('st-gui').textContent = s.loiGui ? s.loiGui : s.guiLuc ? `${gio(s.guiLuc)} · đã gửi ${soDep(s.daGui)} món` : 'Chưa gửi lần nào';
    $('st-gui').classList.toggle('loi', !!s.loiGui);
    $('st-hoi').textContent = s.loiHoi ? s.loiHoi : s.hoiLuc ? `Cập nhật ${gio(s.hoiLuc)}` : 'Chưa có số';
    $('st-hoi').classList.toggle('loi', !!s.loiHoi);
    $('st-obs').textContent = s.obs ? 'Đang mở' : 'Chưa mở URL trong OBS';
    const canBo = s.cheDo === 'qua-donate' && s.boDonate !== 'chua';
    const san = s.loggedIn && s.daMua && s.batTro && !canBo && !s.loiGui && !s.loiHoi;
    $('readiness').textContent = !s.loggedIn ? 'Cần đăng nhập' : !s.daMua ? 'Chưa mở gói trò chơi' : !s.batTro ? 'Trò đang tắt' : canBo ? 'Donate chưa dùng bộ Chùa' : san ? (s.cheDo === 'qua-donate' ? '● Đang ghi công đức · quà + donate' : '● Đang ghi công đức · quà TikTok') : 'Cần kiểm tra kết nối';
    $('readiness').classList.toggle('ready', !!san);
    $('xem-truoc-chu').textContent = s.trangThai ? 'Khung xem trước đang dùng số thật của chùa.' : 'Chưa có số từ máy chủ — khung xem trước đang hiện dữ liệu mẫu.';
    if (!keo && s.khung && !['co-bang', 'co-tienDo', 'co-moGo', 'co-ho', 'co-congTrinh', 'co-top50', 'rong-top50'].includes(document.activeElement?.id)) { khung = s.khung; paintKhung(); }
    veDuAn();
  }
  async function refresh() { try { paint(await api('/api/chua')); } catch (error) { notice(error.message, true); } }
  $('bat-tro').addEventListener('change', async () => { try { paint(await api('/api/chua/controls', { batTro: $('bat-tro').checked })); } catch (error) { notice(error.message, true); $('bat-tro').checked = !!state.batTro; } });
  $('dong-bo').addEventListener('click', async () => { const b = $('dong-bo'); b.disabled = true; try { paint(await api('/api/chua/sync', {})); notice('Đã kiểm tra lại.'); } catch (error) { notice(error.message, true); } finally { b.disabled = false; } });
  for (const [id, loai, ten] of [['thu-loi-hua', 'loi-hua', 'xong mốc kèm lời hứa'], ['thu-combo-mo', 'combo-mo', 'combo gõ mõ'], ['thu-tao-nghiep', 'tao-nghiep', 'Tạo Nghiệp (4 bậc, không trừ xu thật)'], ['thu-cong-trinh', 'cong-trinh', 'xong một phần công trình'], ['thu-xin-xam', 'xin-xam', 'xin xăm'], ['thu-den', 'den', 'thả đèn hoa đăng'], ['thu-nghi-le', 'nghi-le', 'dâng quà (4 bậc nghi lễ)'], ['thu-danh-hieu', 'danh-hieu', 'lên danh hiệu'], ['thu-nang-cap', 'nang-cap', 'nâng cấp chùa'], ['thu-go-mo', 'go-mo', 'gõ mõ']]) {
    $(id).addEventListener('click', async () => {
      const b = $(id); b.disabled = true;
      try { const r = await api('/api/chua/thu', { loai }); paint(r); notice(`Đã chạy thử hiệu ứng ${ten}${r.obs ? ' trên khung này và OBS.' : ' trên khung này. Chưa thấy nguồn chua.live trong OBS — thêm nguồn để xem trên live.'}`); }
      catch (error) { notice(error.message, true); } finally { setTimeout(() => { b.disabled = false; }, 1500); }
    });
  }
  $('obs-url').value = new URL('/gumballz/chua.live', location.origin).href;
  $('chep-url').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('obs-url').value); notice('Đã sao chép URL.'); } catch { $('obs-url').select(); notice('URL đã được chọn. Nhấn Ctrl+C để sao chép.'); } });

  // ---- Khung xem trước + kéo đặt chỗ (giống dải Top của mục Donate) ----
  const live = $('chua-live'), nho = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } }, ghiNho = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  let ratio = nho('gumballz-chua-ratio', 'doc');
  const co = () => ratio === 'doc' ? [1080, 1920] : [1920, 1080];
  function fit() { const [w, h] = co(); Object.assign(live.style, { width: w + 'px', height: h + 'px', transform: `scale(${$('idol-stage').clientWidth / w})` }); }
  let gop = null; // lớp donate gộp vào khung này (public/shared/khung-gop.js)
  function setRatio(r) { ratio = r === 'ngang' ? 'ngang' : 'doc'; ghiNho('gumballz-chua-ratio', ratio); $('idol-stage').classList.toggle('doc', ratio === 'doc'); $('idol-stage').classList.toggle('ngang', ratio === 'ngang'); for (const b of $('idol-ratio').children) b.setAttribute('aria-checked', String(b.dataset.ratio === ratio)); fit(); gop?.fit(); }
  for (const b of $('idol-ratio').children) b.addEventListener('click', () => setRatio(b.dataset.ratio));
  new ResizeObserver(fit).observe($('idol-stage'));
  live.src = '/chua-overlay/?preview=1';
  // 10-11-2026 (chủ): trang Chùa CHỈ hiện lớp phủ Chùa — không gộp dải Top / khung cảm ơn của Donate vào đây nữa.
  setRatio(ratio);

  // ---- Hai chế độ xem như Trang Donate (04-11-2026): "Người xem thấy" = trang /donate/xem-truoc của web, vẽ theo
  // cấu hình donate ĐÃ LƯU (lấy từ /api/donate/) nhưng ép bộ Chùa. Sửa cấu hình thì ở Trang Donate.
  let xemReady = false, xemOrigin = '', xemCfg = null, xemTimer = null;
  function guiXem() {
    const f = $('page-preview');
    if (xemReady && xemCfg && f.contentWindow) f.contentWindow.postMessage({ type: 'gumballz-donate-preview', liveReady: true, screen: 'choose', config: xemCfg }, xemOrigin);
  }
  window.addEventListener('message', e => {
    if (e.origin !== xemOrigin || e.source !== $('page-preview').contentWindow || !e.data) return;
    if (e.data.type === 'gumballz-donate-preview-ready') { xemReady = true; clearTimeout(xemTimer); $('preview-offline').hidden = true; guiXem(); }
  });
  async function napXem(ep = false) {
    const d = await fetch('/api/donate/', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
    const p = d?.config || d?.profile || {};
    let origin = ''; try { const u = new URL(p.donateUrl || d?.setup?.donateUrl || ''); if (u.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(u.hostname)) origin = u.origin; } catch {}
    if (!origin) { $('preview-offline').hidden = false; return; }
    const ap = p.appearance && typeof p.appearance === 'object' ? p.appearance : {};
    xemCfg = { displayName: p.displayName || '', appearance: { ...ap, theme: 'chua', accent: '#d98a1f' }, enabledGames: p.enabledGames || [], minimums: p.minimums || {}, ttsEnabled: p.ttsEnabled !== false, bank: p.bank || {}, congDuc: p.congDuc || null };
    if (!ep && origin === xemOrigin && $('page-preview').src) { guiXem(); return; }
    xemOrigin = origin; xemReady = false; clearTimeout(xemTimer);
    $('page-preview').src = origin + '/donate/xem-truoc';
    xemTimer = setTimeout(() => { if (!xemReady) $('preview-offline').hidden = false; }, 12000);
  }
  $('tai-lai-khung').addEventListener('click', () => napXem(true));
  function setView(v) {
    v = v === 'viewer' ? 'viewer' : 'idol'; ghiNho('gumballz-chua-view', v);
    $('view-viewer').hidden = v !== 'viewer'; $('view-idol').hidden = v !== 'idol';
    for (const b of $('view-switch').children) b.setAttribute('aria-selected', String(b.dataset.view === v));
    if (v === 'viewer') napXem(); else { fit(); gop?.fit(); }
  }
  for (const b of $('view-switch').children) b.addEventListener('click', () => setView(b.dataset.view));
  setView(nho('gumballz-chua-view', 'idol'));
  function theo() {
    const k = $('idol-stage').clientWidth / co()[0]; let doc = null; try { doc = live.contentDocument; } catch {}
    for (const [hid, eid] of [['h-bang', 'bang'], ['h-tienDo', 'tien-do'], ['h-moGo', 'mo-go'], ['h-ho', 'ho'], ['h-congTrinh', 'cong-trinh'], ['h-top50', 'top50']]) {
      const el = doc?.getElementById(eid), h = $(hid);
      if (!el || el.hidden) { h.hidden = true; continue; }
      const box = el.getBoundingClientRect(); h.hidden = false;
      Object.assign(h.style, { left: box.left * k + 'px', top: box.top * k + 'px', width: box.width * k + 'px', height: box.height * k + 'px' });
    }
    requestAnimationFrame(theo);
  }
  requestAnimationFrame(theo);
  function draft() { try { live.contentWindow?.postMessage({ type: 'gumballz-chua-khung-draft', khung: keo || document.activeElement?.type === 'range' ? khung : null }, location.origin); } catch {} }
  function paintKhung() {
    if (!khung) return;
    for (const p of ['bang', 'tienDo', 'moGo', 'ho', 'congTrinh', 'top50']) { const v = Math.round((khung[p].scale || 1) * 100); $('co-' + p).value = v; $('co-' + p + '-so').textContent = v + '%'; $('an-' + p).checked = !!khung[p].an; }
    const r = Math.round(khung.top50.rong || 80); $('rong-top50').value = r; $('rong-top50-so').textContent = r + '%'; $('rong-top50').disabled = !!khung.top50.an;
    $('tieng-moGo').checked = khung.moGo.tieng !== false; $('tieng-moGo').disabled = !!khung.moGo.an;
    if (document.activeElement?.id !== 'noi-dung-bang') $('noi-dung-bang').value = khung.bang.noiDung || 'tu-dong';
  }
  async function luuKhung() { try { paint(await api('/api/chua/controls', { khung })); } catch (error) { notice(error.message, true); } finally { try { live.contentWindow?.postMessage({ type: 'gumballz-chua-khung-draft', khung: null }, location.origin); } catch {} } }
  const kep = (v, a, b) => Math.min(b, Math.max(a, v));
  // Bật / tắt riêng tiếng mõ (04-11-2026 tối): mõ vẫn hiện, chỉ im lặng.
  $('tieng-moGo').addEventListener('change', () => { if (!khung) return; khung.moGo.tieng = $('tieng-moGo').checked; luuKhung(); });
  $('rong-top50').addEventListener('input', () => { if (!khung) return; khung.top50.rong = Number($('rong-top50').value); paintKhung(); draft(); });
  $('rong-top50').addEventListener('change', luuKhung);
  for (const p of ['bang', 'tienDo', 'moGo', 'ho', 'congTrinh', 'top50']) {
    $('co-' + p).addEventListener('input', () => { if (!khung) return; khung[p].scale = Number($('co-' + p).value) / 100; paintKhung(); draft(); });
    $('co-' + p).addEventListener('change', luuKhung);
    $('an-' + p).addEventListener('change', () => { if (!khung) return; khung[p].an = $('an-' + p).checked; luuKhung(); });
    const h = $('h-' + p);
    h.addEventListener('pointerdown', event => {
      if (!khung) return;
      keo = { p, mode: event.target.dataset.co ? 'co' : 'doi', stage: $('idol-stage').getBoundingClientRect(), x: event.clientX, y: event.clientY, tu: { ...khung[p] }, w: h.getBoundingClientRect().width || 1 };
      h.setPointerCapture(event.pointerId); event.preventDefault();
    });
    h.addEventListener('pointermove', event => {
      if (!keo || keo.p !== p) return;
      const dx = event.clientX - keo.x, dy = event.clientY - keo.y;
      if (keo.mode === 'co' && p === 'top50') khung[p].rong = Math.round(kep((keo.tu.rong || 80) * (keo.w + 2 * dx) / keo.w, 30, 100)); // thanh đứng giữa: mép phải đi dx thì bề ngang thêm 2·dx
      else if (keo.mode === 'co') khung[p].scale = Math.round(kep(keo.tu.scale * (keo.w + dx) / keo.w, .4, 2) * 100) / 100;
      else { khung[p].x = Math.round(kep(keo.tu.x + dx / keo.stage.width * 100, 0, 100) * 10) / 10; khung[p].y = Math.round(kep(keo.tu.y + dy / keo.stage.height * 100, 0, 98) * 10) / 10; }
      paintKhung(); draft();
    });
    const tha = () => { if (!keo || keo.p !== p) return; keo = null; luuKhung(); };
    h.addEventListener('pointerup', tha); h.addEventListener('pointercancel', tha);
    h.addEventListener('keydown', event => {
      if (!khung) return; const b = event.shiftKey ? 5 : 1;
      const d = { ArrowLeft: ['x', -b], ArrowRight: ['x', b], ArrowUp: ['y', -b], ArrowDown: ['y', b] }[event.key]; if (!d) return;
      event.preventDefault(); khung[p][d[0]] = kep(khung[p][d[0]] + d[1], 0, d[0] === 'y' ? 98 : 100); luuKhung();
    });
  }

  // ---- Chờ xác minh ID TikTok: Idol bấm Gộp (04-11-2026 khuya) ----
  async function napCho() {
    let ds = [];
    try { ds = (await api('/api/chua/cho-xac-minh')).ds || []; } catch { $('cd-cho').hidden = true; return; }
    veCho(ds);
  }
  function veCho(ds) {
    $('cd-cho').hidden = !ds.length;
    $('cho-ds').replaceChildren(...ds.map(d => {
      const row = document.createElement('div'); row.className = 'cd-cho-dong';
      const chu = document.createElement('div');
      const ten = document.createElement('b'); ten.textContent = d.ten;
      const phu = document.createElement('small');
      phu.textContent = `khai @${d.tiktokCho}` + (d.kcQua ? ` · quà xu trên trang bạn: ${soDep(d.kcQua)} KC (tên trên live: ${d.tenTiktok || d.tiktokCho})` : ' · ID này chưa tặng quà trên trang bạn') + (d.tiktokId ? ` · đang gộp theo @${d.tiktokId}` : '');
      chu.append(ten, phu);
      const nut = document.createElement('button'); nut.type = 'button'; nut.className = 'btn btn-primary btn-sm'; nut.textContent = 'Gộp';
      nut.addEventListener('click', async () => {
        if (!confirm(`Gộp ID TikTok @${d.tiktokCho} vào thí chủ "${d.ten}"? Điểm quà xu của ID này sẽ cộng vào tài khoản đó.`)) return;
        nut.disabled = true;
        try { const kq = await api('/api/chua/xac-nhan', { donorId: d.donorId }); veCho(kq.ds || []); refresh(); notice(`Đã gộp @${d.tiktokCho} vào thí chủ ${d.ten}.`); }
        catch (error) { notice(error.message, true); nut.disabled = false; }
      });
      row.append(chu, nut); return row;
    }));
  }
  $('cho-lam-moi').addEventListener('click', napCho);

  // ---- Âm lượng trên OBS (05-11-2026): thăng chức / nâng cấp chùa + gõ mõ, lưu /api/chua/controls {amLuong} ----
  let amKeo = false;
  function veAm(a) { if (!a || amKeo) return; for (const k of ['hieuUng', 'mo', 'giong']) { $('am-' + k).value = a[k]; $('am-' + k + '-so').textContent = a[k] + '%'; } }
  for (const k of ['hieuUng', 'mo', 'giong']) {
    $('am-' + k).addEventListener('input', () => { amKeo = true; $('am-' + k + '-so').textContent = $('am-' + k).value + '%'; });
    $('am-' + k).addEventListener('change', async () => { try { paint(await api('/api/chua/controls', { amLuong: { [k]: Number($('am-' + k).value) } })); } catch (error) { notice(error.message, true); } finally { amKeo = false; } });
  }

  // ---- Cỡ riêng từng hiệu ứng lớn (10-11-2026, chủ): /api/chua/controls {coHieuUng: {loai: %}} ----
  let coKeo = false;
  const thanhCo = [...document.querySelectorAll('input[data-hu]')];
  function veCoHu(c) { if (!c || coKeo) return; for (const el of thanhCo) { const v = c[el.dataset.hu] ?? 100; el.value = v; $(el.id + '-so').textContent = v + '%'; } }
  async function luuCoHu(loai, v) {
    try {
      paint(await api('/api/chua/controls', { coHieuUng: { [loai]: v } }));
      // Thấy ngay cỡ mới: chạy thử hiệu ứng đó chỉ trong khung xem trước (không lên OBS).
      api('/api/chua/thu', { loai, chiXemTruoc: true }).catch(() => {});
    } catch (error) { notice(error.message, true); } finally { coKeo = false; }
  }
  for (const el of thanhCo) {
    el.addEventListener('input', () => { coKeo = true; $(el.id + '-so').textContent = el.value + '%'; });
    el.addEventListener('change', () => luuCoHu(el.dataset.hu, Number(el.value)));
  }
  for (const nut of document.querySelectorAll('[data-hu-md]')) nut.addEventListener('click', () => { const el = $('co-hu-' + nut.dataset.huMd); el.value = 100; $(el.id + '-so').textContent = '100%'; luuCoHu(nut.dataset.huMd, 100); });

  veCfg(); napCfg(); refresh(); hoiQuyen(); napCho();
  const timerCho = setInterval(() => { if (!document.hidden) napCho(); }, 30000);
  window.addEventListener('pagehide', () => clearInterval(timerCho));
  const timer = setInterval(() => { if (!document.hidden) refresh(); }, 3000);
  window.addEventListener('pagehide', () => clearInterval(timer));
})();
