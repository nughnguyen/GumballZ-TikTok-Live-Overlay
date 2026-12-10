// Lớp phủ Chùa Công Đức (04-11-2026, lần 3) — /gumballz/chua.live. Nhận mọi thứ qua socket từ server/chua.js:
//   "chua-trang-thai" {batTro, daMua, dangChay, trangThai, khung}   "chua-hieu-ung" {loai: 'danh-hieu'|'nang-cap', …, amThanh}
// ?preview=1 (khung xem trước trong mục Chùa Công Đức): chưa có số thật thì vẽ DỮ LIỆU MẪU, không phát âm thanh.
(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  const preview = params.get('preview') === '1';
  const tatTieng = preview || params.get('muted') === '1';
  if (preview) document.body.classList.add('xem-truoc');
  const $ = id => document.getElementById(id);
  const so = n => new Intl.NumberFormat('vi-VN').format(Math.max(0, Math.floor(Number(n) || 0)));
  const node = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = String(text); return el; };
  const anh = (src, cls) => { const el = node('img', cls); el.src = src; el.alt = ''; el.decoding = 'async'; return el; };
  const ANH = '/donate-overlay/chua/';
  // Ảnh Idol gắn trên chùa (06-11-2026, cá nhân hoá): goi.anh = /chua-overlay/anh?v=… hoặc URL ảnh TikTok. Khung tròn viền vàng.
  function huyHieu(cls) {
    if (!goi.anh) return null;
    const v = node('span', 'idol-huy ' + (cls || '')), img = anh(goi.anh, '');
    img.referrerPolicy = 'no-referrer'; img.onerror = () => v.remove(); v.append(img); return v;
  }
  const DU_AN = [[0,'Am tranh'],[50000,'Thiền thất'],[200000,'Chùa làng'],[500000,'Tự viện'],[1500000,'Thiền viện'],[4000000,'Đại Tòng Lâm'],[10000000,'Siêu dự án Chùa Đại Bảo Điện']].map(([kc, ten]) => ({ kc, ten }));
  const DANH_HIEU = ['Phật tổ','Trụ trì','Đại sư','Sư thầy','Sư huynh','Chú tiểu','Chú tiểu nhí'];
  // Dữ liệu mẫu cho khung xem trước khi web chưa trả số (hoặc chưa triển khai).
  const MAU = {
    tenChua: 'Chùa của bạn', mua: { ma: '2026', ten: 'Bính Ngọ', den: Date.UTC(2027, 1, 5, 17) },
    duAn: { kc: 812000, chiSo: 3, ten: 'Tự viện', tiep: { ten: 'Thiền viện', kc: 1500000 }, phanTram: 31 },
    bxh: [['Minh Anh',186000,'thi-chu'],['bé.mây.123',152400,'tiktok'],['Hoàng Long',98000,'thi-chu'],['kem.dau',61500,'tiktok'],['Thu Hà',40200,'thi-chu'],['tuan.anh99',22000,'tiktok'],['Lan Chi',15800,'thi-chu'],['Quốc Bảo',9900,'thi-chu'],['nhi.nho',5200,'tiktok'],['Gia Huy',3300,'thi-chu']]
      .map(([ten, kc, loai], i) => ({ ten, kc, loai, hang: i + 1, chucVu: DANH_HIEU[i] || 'Thí chủ' })),
    cauHinh: { duAn: DU_AN, danhHieu: DANH_HIEU },
  };
  let goi = { batTro: true, daMua: false, trangThai: null, khung: null }, draftKhung = null;
  const KHUNG_MD = { bang: { x: 82, y: 14, scale: 0.9, an: false }, tienDo: { x: 24, y: 3, scale: 0.9, an: false }, moGo: { x: 16, y: 70, scale: 1, an: false, tieng: true }, ho: { x: 50, y: 74, scale: 1, an: false }, congTrinh: { x: 18, y: 34, scale: 1, an: false }, top50: { x: 50, y: 88, scale: 1, an: true, rong: 80 } };
  const khung = () => draftKhung || goi.khung || KHUNG_MD;
  // Âm lượng do Idol chỉnh trong mục Chùa (05-11-2026): % so với mức gốc.
  // Cỡ riêng từng hiệu ứng lớn (10-11-2026): % do Idol kéo ở trang Chùa, áp bằng CSS zoom lên thẻ hiệu ứng — zoom
  // (khác transform) giữ các lớp position:fixed như màn tối / mưa vàng vẫn phủ kín cả màn hình.
  const coHu = loai => { const k = loai === 'xong-hua' ? 'cong-trinh' : loai; const v = Number(goi.coHieuUng?.[k] ?? 100); return Math.max(.4, Math.min(1.6, (Number.isFinite(v) ? v : 100) / 100)); };
  const am = k => Math.max(0, Math.min(2, (Number(goi.amLuong?.[k] ?? 100) || 0) / 100));
  const duLieu = () => goi.trangThai || (preview ? MAU : null);
  // Web báo chùa không chạy (chế độ Quà + Donate mà trang bỏ bộ Chùa: trangThai.chay false) → ẩn trên live.
  const hien = () => preview || (goi.batTro && goi.daMua && goi.trangThai?.chay !== false);

  // ---- (a) Bảng công đức ----
  let bangKey = '';
  // 04-11-2026 tối (chủ): bảng vuông = Top THẢ TIM của buổi live (goi.tim, 1 tim = 1 công đức) — Top KC (quà + donate)
  // của chùa vẫn ở dải Top donate. Xem trước chưa có ai thả tim thì vẽ dữ liệu mẫu.
  const MAU_TIM = [['Minh Anh',1860],['bé.mây.123',1524],['Hoàng Long',980],['kem.dau',615],['Thu Hà',402],['tuan.anh99',220],['Lan Chi',158],['Quốc Bảo',99],['nhi.nho',52],['Gia Huy',33]].map(([ten, tim]) => ({ ten, tim, avatar: null }));
  // 06-11-2026 (chủ — chế độ chỉ quà): bảng hiện Top CÔNG ĐỨC (KC quà, mùa này) hoặc Top thả tim theo khung().bang.noiDung:
  // 'tu-dong' = chỉ quà → công đức (không có dải Top donate), quà + donate → thả tim; 'xen' = đổi qua lại mỗi 12 giây.
  const XEN_MS = 12000;
  // Bảng THẢ TIM có hệ danh hiệu RIÊNG (07-11-2026, chủ: "đánh giá cao sự chăm chỉ, siêng năng" — không dùng chung bậc
  // Phật tổ / Trụ trì của bảng quà): biểu tượng mõ gỗ thay nhân vật, nhãn tông xanh ngọc.
  const DANH_HIEU_TIM = ['Thánh Gõ Mõ', 'Cao Thủ Tụng Kinh', 'Chuyên Cần Bậc Thầy', 'Siêng Quét Chùa', 'Chăm Tưới Sen', 'Chăm Thắp Nhang', 'Tập Sự Chăm Chỉ'];
  const NGOAI_TOP_TIM = 'Phật Tử Chăm';
  function loaiBang() {
    const nd = khung().bang?.noiDung || 'tim';
    if (nd === 'cong-duc' || nd === 'tim') return nd;
    if (nd === 'xen') return Math.floor(Date.now() / XEN_MS) % 2 ? 'tim' : 'cong-duc';
    return goi.cheDo === 'qua-donate' ? 'tim' : 'cong-duc';
  }
  function veBang(tt) {
    const el = $('bang'), k = khung().bang;
    const loai = loaiBang();
    // Bảng TOP GÕ MÕ chỉ cần số tim của buổi (máy này đếm) — không đợi trạng thái chùa từ web. Trước 10-11 bảng ẩn
    // luôn khi chưa có trạng thái (vừa mở lại app, mạng chậm): chủ báo "tắt mở thì nó biến mất".
    el.hidden = (!tt && loai !== 'tim') || !hien() || k.an;
    if (el.hidden) return;
    Object.assign(el.style, { left: k.x + '%', top: k.y + '%' }); el.style.setProperty('--s', k.scale);
    // Bảng THẢ TIM vẽ theo cấu trúc BXH thả tim (bục Top 3 · danh sách tự cuộn · mục tiêu) — xem veBangTim.
    if (loai === 'tim') { veBangTim(); return; }
    if (el.classList.contains('bang-tim')) { el.classList.remove('bang-tim'); bt = null; bangKey = ''; clearInterval(dungBangTim.hen); }
    const tim = Array.isArray(goi.tim) && goi.tim.length ? goi.tim : preview ? MAU_TIM : [];
    const kc = loai === 'cong-duc' ? (tt.bxh || []) : null;
    const key = JSON.stringify([loai, kc || tim, tt.tenChua, tt.mua?.ten]); if (key === bangKey) return; bangKey = key;
    const dau = node('header', 'bang-dau');
    dau.append(anh('/donate-overlay/chua/sen.svg', 'sen-to'), node('div', 'bang-ten', loai === 'tim' ? 'TOP THẢ TIM' : 'BẢNG CÔNG ĐỨC'), anh('/donate-overlay/chua/sen.svg', 'sen-to lat'));
    const mua = node('div', 'bang-mua', loai === 'tim' ? 'Thả tim · 1 tim = 1 công đức' : `Tặng quà · 1 xu = 1 công đức${tt.mua?.ten ? ' · Mùa ' + tt.mua.ten : ''}`);
    const ds = node('ol', 'bang-ds');
    const rows = (kc || tim).slice(0, 10);
    if (!rows.length) ds.append(node('li', 'bang-trong', kc ? 'Tặng quà để ghi danh công đức — người đầu tiên được phước gấp đôi 🙏' : 'Thả tim để gõ mõ tích công đức — người đầu tiên được phước gấp đôi 🙏'));
    rows.forEach((r, i) => {
      const hang = kc ? (r.hang || i + 1) : i + 1, top = hang <= 7;
      const li = node('li', `dong h${Math.min(hang, 8)}${top ? ' top' : ''}${kc ? '' : ' dong-tim'}`);
      const huy = node('span', 'dong-hang');
      // Top 1–3 thả tim: mõ xịn (vàng thếp son / bạc / đồng — mo-vang|bac|dong.webp), hạng sau mõ gỗ thường.
      // Bảng thả tim (07-11): ẢNH người xem trong vòng tròn như BXH thả tim, mõ (xịn cho Top 1–3) làm huy hiệu nhỏ ở góc.
      if (!kc) {
        const vong = node('span', 'dong-ava', Array.from(String(r.ten || '?').trim())[0] || '♥');
        if (r.avatar) { const img = anh(r.avatar, ''); img.referrerPolicy = 'no-referrer'; img.onerror = () => img.remove(); vong.append(img); }
        huy.append(vong, anh(`${ANH}${top ? ['mo-vang', 'mo-bac', 'mo-dong'][hang - 1] || 'mo' : 'mo'}.webp`, 'dong-mo-nho'), node('b', 'dong-so', hang));
      }
      else if (top) { huy.append(anh(`${ANH}top-${hang}.webp`, 'dong-anh')); huy.append(node('b', 'dong-so', hang)); }
      else if (kc) { huy.append(anh('/donate-overlay/chua/sen.svg', 'dong-sen')); huy.append(node('b', 'dong-so nho', hang)); }
      const giua = node('span', 'dong-giua');
      const ten = node('span', 'dong-ten', r.ten);
      const nhan = node('span', 'dong-nhan');
      nhan.append(node('i', 'dong-dh', kc ? (r.chucVu || (top ? (tt.cauHinh?.danhHieu || DANH_HIEU)[hang - 1] : 'Thí chủ')) : top ? DANH_HIEU_TIM[hang - 1] : NGOAI_TOP_TIM));
      giua.append(ten, nhan);
      const diem = node('span', 'dong-kc');
      if (kc) diem.append(node('b', '', so(r.kc)), anh('/donate-overlay/chua/kc.svg', 'kc'));
      else diem.append(node('b', '', so(r.tim)), node('span', 'tim', '❤'));
      li.append(huy, giua, diem); ds.append(li);
    });
    el.replaceChildren(dau, mua, ds, node('i', 'goc g1'), node('i', 'goc g2'), node('i', 'goc g3'), node('i', 'goc g4'));
  }

  // ---- (a') Bảng THẢ TIM kiểu BXH thả tim, giao diện chùa (07-11-2026, chủ: "phân tích BXH thả tim rồi làm lại với giao
  // diện chùa"). Cùng cấu trúc likeboard.js: BỤC Top 3 (2–1–3, ảnh tròn, mõ vàng/bạc/đồng, đài sen cao thấp theo hạng, nháy
  // khi leo hạng) · DANH SÁCH hạng 4–20 hiện 5 dòng, tự cuộn mỗi 3 giây, dòng nhảy ≥ 2 bậc thì nháy · SỐ CHẠY DẦN · THANH
  // MỤC TIÊU (tổng tim / mục tiêu tự nâng của BXH, đạt thì ăn mừng). Dựng khung MỘT lần rồi chỉ cập nhật — không nháy cả bảng.
  const BT_DONG = 5, BT_CAO = 54, BT_CUON_MS = 3000; // 07-11: dòng cao 54px cho chữ / ảnh to dễ nhìn
  const MAU_BANG_TIM = { tong: 6420, mucTieu: 10000, tienDo: .64, top: MAU_TIM.concat([['Bảo Ngọc', 21], ['Hoà An', 12]].map(([ten, tim]) => ({ ten, tim, avatar: null })))
    .map((r, i) => ({ ...r, id: 'mau' + i, hang: i + 1 })) };
  let bt = null;
  function chayTim(el, gt, ngay) {
    const tu = Number(el.__v || 0); el.__v = gt; cancelAnimationFrame(el.__raf);
    if (ngay || tu === gt) { el.textContent = so(gt); return; }
    const t0 = performance.now();
    const buoc = t => { const p = Math.min(1, (t - t0) / 600), e = 1 - Math.pow(1 - p, 3); el.textContent = so(Math.round(tu + (gt - tu) * e)); if (p < 1) el.__raf = requestAnimationFrame(buoc); };
    el.__raf = requestAnimationFrame(buoc);
  }
  function nhay(el, lop, ms) { el.classList.remove(lop); void el.offsetWidth; el.classList.add(lop); clearTimeout(el.__nh); el.__nh = setTimeout(() => el.classList.remove(lop), ms); }
  function vongAnh(r, lop) {
    const v = node('span', lop, Array.from(String(r?.ten || '?').trim())[0] || '♥');
    if (r?.avatar) { const img = anh(r.avatar, ''); img.referrerPolicy = 'no-referrer'; img.onerror = () => img.remove(); v.append(img); }
    return v;
  }
  function dungBangTim(el) {
    el.classList.add('bang-tim');
    const dau = node('header', 'bang-dau');
    dau.append(anh('/donate-overlay/chua/sen.svg', 'sen-to'), node('div', 'bang-ten', 'TOP GÕ MÕ'), anh('/donate-overlay/chua/sen.svg', 'sen-to lat'));
    const phu = node('div', 'bang-mua', 'Thả tim · 1 tim = 1 tiếng mõ công đức');
    const buc = node('div', 'bt-buc');
    const o = {};
    for (const h of [2, 1, 3]) {
      const slot = node('div', `bt-o r${h} trong`);
      const anhO = node('div', 'bt-anh'); const ava = node('span', 'bt-ava', ''); const mo = anh(`${ANH}${['mo-vang', 'mo-bac', 'mo-dong'][h - 1]}.webp`, 'bt-mo');
      anhO.append(ava, mo, node('b', 'bt-hang', h));
      const ten = node('div', 'bt-ten', '—'), dh = node('div', 'bt-dh', DANH_HIEU_TIM[h - 1]), soEl = node('div', 'bt-so', '0');
      const be = node('div', 'bt-be'); be.append(anh('/donate-overlay/chua/sen.svg', 'bt-sen'));
      slot.append(anhO, ten, dh, soEl, be); buc.append(slot);
      o[h] = { slot, ava, ten, so: soEl, id: null };
    }
    const dsKhung = node('div', 'bt-ds-khung'); const ds = node('div', 'bt-ds'); dsKhung.append(ds);
    const trong = node('div', 'bt-trong', 'Thả tim để gõ mõ tích công đức — người đầu tiên được phước gấp đôi 🙏');
    const muc = node('div', 'bt-muc');
    const thanh = node('div', 'bt-thanh'); const chay = node('i'); thanh.append(chay);
    const tong = node('b', 'bt-tong', '0'); const chu = node('div', 'bt-muc-chu', 'Mục tiêu: — tiếng mõ');
    // 07-11 (gọn chỗ): chữ "Mục tiêu" nằm TRONG thanh tiến độ, không tách dòng riêng.
    thanh.append(chu);
    const dongMuc = node('div', 'bt-muc-dong'); dongMuc.append(thanh, tong);
    muc.append(dongMuc);
    el.replaceChildren(dau, phu, buc, trong, dsKhung, muc, node('i', 'goc g1'), node('i', 'goc g2'), node('i', 'goc g3'), node('i', 'goc g4'));
    bt = { o, ds, dsKhung, trong, chay, tong, chu, dong: new Map(), hangCu: new Map(), dau: true, cuon: 0, mucCu: 0, mungDen: 0 };
    clearInterval(dungBangTim.hen);
    dungBangTim.hen = setInterval(() => {
      if (!bt) return; const n = bt.ds.childElementCount;
      if (n <= BT_DONG) { bt.cuon = 0; bt.ds.style.transform = ''; return; }
      bt.cuon = bt.cuon + 1 > n - BT_DONG ? 0 : bt.cuon + 1;
      bt.ds.style.transform = `translateY(${-bt.cuon * BT_CAO}px)`;
    }, BT_CUON_MS);
  }
  function veBangTim() {
    const el = $('bang');
    if (!el.classList.contains('bang-tim') || !bt) dungBangTim(el);
    const d = goi.bangTim && goi.bangTim.top?.length ? goi.bangTim : preview ? MAU_BANG_TIM : (goi.bangTim || { top: [], tong: 0, mucTieu: 0, tienDo: 0 });
    const top = d.top || [];
    // Bục Top 3
    for (const h of [1, 2, 3]) {
      const r = top[h - 1], o = bt.o[h];
      if (!r) { o.slot.classList.add('trong'); o.id = null; o.ten.textContent = '—'; chayTim(o.so, 0, true); o.ava.replaceChildren(); continue; }
      o.slot.classList.remove('trong');
      const doi = o.id !== r.id, cu = bt.hangCu.get(r.id);
      if (doi) { o.ava.replaceWith(o.ava = vongAnh(r, 'bt-ava')); o.ten.textContent = r.ten; }
      chayTim(o.so, r.tim, doi);
      if (!bt.dau && (cu === undefined || h < cu)) nhay(o.slot, 'len-hang', 900);
      o.id = r.id;
    }
    // Danh sách hạng 4–20
    const thay = new Set();
    top.slice(3).forEach((r, i) => {
      let dg = bt.dong.get(r.id);
      if (!dg) {
        const elD = node('div', 'bt-dong');
        const hang = node('b', 'bt-dong-hang'), ten = node('span', 'bt-dong-ten'), dh = node('i', 'bt-dong-dh'), soEl = node('span', 'bt-dong-so', '0');
        const giua = node('span', 'bt-dong-giua'); giua.append(ten, dh);
        const tim = node('span', 'bt-dong-tim'); tim.append(soEl, node('span', 'tim', '❤'));
        elD.append(hang, vongAnh(r, 'bt-dong-ava'), giua, tim); bt.ds.append(elD);
        dg = { el: elD, hang, ten, dh, so: soEl, h: null }; bt.dong.set(r.id, dg);
        if (!bt.dau) nhay(elD, 'vao', 500);
      }
      thay.add(r.id);
      dg.el.style.order = i;
      dg.hang.textContent = r.hang; dg.ten.textContent = r.ten;
      dg.dh.textContent = r.hang <= 7 ? DANH_HIEU_TIM[r.hang - 1] : NGOAI_TOP_TIM;
      chayTim(dg.so, r.tim, dg.h === null);
      if (dg.h !== null && dg.h - r.hang >= 2 && !bt.dau) nhay(dg.el, 'nhay-hang', 900);
      dg.h = r.hang;
    });
    for (const [id, dg] of bt.dong) if (!thay.has(id)) { dg.el.remove(); bt.dong.delete(id); }
    bt.trong.hidden = top.length > 0; bt.dsKhung.hidden = top.length <= 3;
    // Mục tiêu: đạt mốc (mục tiêu mới > cũ) → thanh đầy + "Đạt mục tiêu" 1,7 giây rồi mới sang mốc mới.
    if (bt.mucCu && d.mucTieu > bt.mucCu && !bt.dau) {
      bt.mungDen = Date.now() + 1700; bt.chay.style.width = '100%'; bt.chu.textContent = `🎉 Đạt mục tiêu ${so(bt.mucCu)} tiếng mõ!`;
      nhay($('bang'), 'dat-muc', 1700); setTimeout(() => { bt && veBangTim(); }, 1750);
    } else if (Date.now() > bt.mungDen) {
      bt.chay.style.width = Math.round((d.tienDo || 0) * 100) + '%';
      bt.chu.textContent = d.mucTieu ? `Mục tiêu: ${so(d.mucTieu)} tiếng mõ` : 'Thả tim để gõ mõ';
    }
    bt.mucCu = d.mucTieu || bt.mucCu;
    chayTim(bt.tong, d.tong || 0, bt.dau);
    bt.hangCu = new Map(top.map(r => [r.id, r.hang]));
    bt.dau = false;
  }

  // ---- (b) Tiến độ chùa ----
  let tienKey = '';
  function veTienDo(tt) {
    const el = $('tien-do'), k = khung().tienDo;
    el.hidden = !tt || !hien() || k.an;
    if (el.hidden) return;
    Object.assign(el.style, { left: k.x + '%', top: k.y + '%' }); el.style.setProperty('--s', k.scale);
    const conNgay = tt.mua?.den ? Math.max(0, Math.ceil((tt.mua.den - Date.now()) / 86400000)) : null;
    const key = JSON.stringify([tt.duAn, tt.tenChua, tt.mua, conNgay, goi.anh]); if (key === tienKey) return; tienKey = key;
    const d = tt.duAn, ds = tt.cauHinh?.duAn || DU_AN, tiep = d.tiep || (ds[d.chiSo + 1] ? { ten: ds[d.chiSo + 1].ten, kc: ds[d.chiSo + 1].kc } : null);
    const pt = tiep ? Math.min(100, Math.max(0, Number.isFinite(d.phanTram) && d.phanTram > 0 ? d.phanTram : (d.kc - ds[d.chiSo].kc) / Math.max(1, tiep.kc - ds[d.chiSo].kc) * 100)) : 100;
    const hinh = node('div', 'td-hinh'); hinh.append(node('i', 'td-hao'), anh(`${ANH}du-an-${d.chiSo}.webp`, 'td-anh'));
    const huy = huyHieu('td-huy'); if (huy) hinh.append(huy);
    const than = node('div', 'td-than');
    than.append(node('div', 'td-ten', tt.tenChua));
    than.append(node('div', 'td-cap', `🏯 ${d.ten}${conNgay != null && tt.mua?.ten ? ` · Mùa ${tt.mua.ten} · còn ${conNgay} ngày tới Tết` : ''}`));
    const thanh = node('div', 'td-thanh'); const chay = node('i'); chay.style.width = pt.toFixed(1) + '%'; thanh.append(chay);
    const chu = node('div', 'td-so');
    const kc = node('span'); kc.append(node('b', '', so(d.kc)), anh('/donate-overlay/chua/kc.svg', 'kc'));
    chu.append(kc, node('span', 'td-tiep', tiep ? `→ ${tiep.ten} ${so(tiep.kc)} KC` : '✨ Đã đạt cấp cao nhất'));
    than.append(thanh, chu);
    el.replaceChildren(hinh, than);
  }
  // Kéo sát mép (hoặc khung OBS hẹp hơn lúc đặt chỗ): đẩy vào trong cho khỏi bị cắt mất chữ.
  // Khung OBS nhỏ hơn bảng (vd nguồn 9:16 đặt rộng 540px) thì thu cỡ cho vừa 96% bề ngang, rồi mới đẩy vào trong.
  function giuTrongKhung(el) {
    if (el.hidden) return;
    el.style.translate = '';
    let r = el.getBoundingClientRect();
    const s = Number(el.style.getPropertyValue('--s')) || 1;
    if (r.width > innerWidth * .96) { el.style.setProperty('--s', (s * innerWidth * .96 / r.width).toFixed(3)); r = el.getBoundingClientRect(); }
    let dx = 0, dy = 0;
    if (r.width < innerWidth) dx = r.left < 0 ? -r.left : r.right > innerWidth ? innerWidth - r.right : 0;
    if (r.height < innerHeight && r.bottom > innerHeight) dy = innerHeight - r.bottom;
    // Mái ngói (::before, 06-11) nhô lên trên khung ~80% chiều cao của nó: sát mép trên thì đẩy khung xuống cho lộ đủ mái.
    const mai = (parseFloat(getComputedStyle(el, '::before').height) || 0) * .8 * (Number(el.style.getPropertyValue('--s')) || 1);
    if (!dy && r.top < mai) dy = mai - r.top;
    if (dx || dy) el.style.translate = `${dx}px ${dy}px`;
  }
  // ---- Thanh Top 50 chùa (08-11-2026, chủ): "thanh chạy top 50 chùa, di chuyển được, đổi kích thước, khung kiểu chùa,
  // top 1 2 3 đẹp kèm số KC rõ dễ thấy, kèm hình avt tiktok (hoặc hình trang donate)". Bảng xếp hạng CÁC CHÙA của mùa
  // (goi.top50 từ server/chua.js, cùng số dải Top 50 trên trang donate). Bên trái: biển "TOP 50 CHÙA" đội mái ngói +
  // Top 1–3 đứng yên (khung vàng / bạc / đồng, hào quang quay cho hạng 1); bên phải: hạng 4–50 chạy ngang liên tục.
  // Vị trí khung().top50 = {x (tâm), y (mép trên), scale (cỡ chữ), rong (% bề ngang màn), an}.
  const MAU_TOP50 = [['Chùa Bé Mây', 1286000], ['Thiền Viện Kem Dâu', 952400], ['Chùa Gió Ngàn', 698000], ['Am Trăng Rằm', 461500], ['Chùa Hoa Sen', 340200],
    ['Tự Viện Bình An', 222000], ['Chùa Mây Tím', 158000], ['Am Suối Ngọc', 99000], ['Chùa Nắng Mai', 52000], ['Thiền Thất Tâm An', 33000], ['Chùa Lá Bồ Đề', 21000], ['Am Tre Xanh', 9900]]
    .map(([ten, kc], i) => ({ hang: i + 1, slug: 'mau-' + i, ten, kc, cap: null, anh: null, cuaToi: i === 5 }));   // mẫu: hạng 6 là "chùa của bạn"
  let top50Key = '', top50Hep = false, top50Pha = null;
  function anhChua(c, cls) {
    const v = node('span', 't5-anh ' + (cls || ''));
    const chuDau = node('i', 't5-chu', (String(c.ten || 'C').replace(/^(chùa|am|tự viện|thiền viện|thiền thất)\s+/i, '').trim()[0] || 'C').toUpperCase());
    v.append(chuDau);
    if (c.anh) { const img = anh(c.anh, ''); img.referrerPolicy = 'no-referrer'; img.loading = 'lazy'; img.onerror = () => img.remove(); v.append(img); }
    return v;
  }
  function theTop(c) {
    const the = node('div', 't5-top t5-h' + c.hang);
    const khung = node('div', 't5-top-khung');
    if (c.hang === 1) khung.append(node('i', 't5-hao'));
    khung.append(anhChua(c, 'to'), node('b', 't5-so-hang', c.hang));
    const chu = node('div', 't5-top-chu');
    chu.append(node('span', 't5-top-ten', c.ten));
    const kc = node('span', 't5-top-kc'); kc.append(node('b', '', so(c.kc)), anh(ANH + 'kc.svg', 'kc'));
    chu.append(kc);
    the.append(khung, chu);
    return the;
  }
  function oChay(c) {
    const o = node('div', 't5-o' + (c.hang <= 3 ? ' t5-oh t5-oh' + c.hang : '') + (c.cuaToi ? ' t5-toi' : ''));
    if (c.cuaToi) o.append(node('i', 't5-toi-nhan', 'CHÙA CỦA BẠN'));
    o.append(node('b', 't5-o-hang', c.hang), anhChua(c, 'nho'));
    const chu = node('span', 't5-o-chu'); chu.append(node('span', 't5-o-ten', c.ten));
    const kc = node('span', 't5-o-kc'); kc.append(document.createTextNode(so(c.kc)), anh(ANH + 'kc.svg', 'kc'));
    chu.append(kc); o.append(chu);
    return o;
  }
  function veTop50() {
    const el = $('top50'), k = khung().top50 || KHUNG_MD.top50;
    const top = goi.top50?.ds?.length ? goi.top50 : (preview ? { mua: { ten: 'Bính Ngọ' }, ds: MAU_TOP50 } : null);
    el.hidden = !hien() || k.an || !top;
    if (el.hidden) return;
    const s = Number(k.scale) || 1, rong = Math.max(30, Math.min(100, Number(k.rong) || 80));
    el.style.setProperty('--s', s);
    el.style.width = Math.round(innerWidth * rong / 100 / s) + 'px';
    el.style.left = Math.max(0, Math.min(100, Number(k.x))) + '%';
    el.style.top = Math.max(0, Math.min(innerHeight - el.offsetHeight * s, innerHeight * Number(k.y) / 100)) + 'px';
    // Thanh hẹp (08-11, chủ: "không scroll, không chỉnh độ rộng"): biển + 3 thẻ Top đứng yên chiếm hết chỗ, phần chạy
    // còn 0px. Đo sau khi vẽ: chỗ chạy < 200px thì chuyển kiểu GỌN — bỏ 3 thẻ đứng yên, cả 50 chùa cùng chạy (Top 1–3
    // vẫn viền vàng / bạc / đồng trong dãy). Rộng lại đủ chỗ thì về kiểu đầy đủ.
    const veLai = hep => {
      const key = JSON.stringify([hep, top.mua?.ten, top.ds.map(c => [c.slug, c.ten, c.kc, c.anh])]);
      if (key === top50Key) return;
      top50Key = key; top50Hep = hep;
      el.classList.toggle('hep', hep);
      const bien = node('div', 't5-bien');
      bien.append(node('b', 't5-bien-chu', 'TOP 50'), node('span', 't5-bien-phu', 'CHÙA'), node('span', 't5-bien-mua', top.mua?.ten ? 'Mùa ' + top.mua.ten : 'Mùa này'));
      const ba = node('div', 't5-ba'); if (!hep) for (const c of top.ds.slice(0, 3)) ba.append(theTop(c));
      const chay = node('div', 't5-chay'), ray = node('div', 't5-ray');
      const con = hep ? top.ds : top.ds.slice(3);
      if (con.length) { const mot = node('div', 't5-mot'); for (const c of con) mot.append(oChay(c)); ray.append(mot, mot.cloneNode(true)); ray.lastChild.setAttribute('aria-hidden', 'true'); }
      else ray.append(node('div', 't5-trong', 'Các chùa khác đang xây dựng công đức…'));
      chay.append(ray);
      // 11-11-2026 (partner báo "bảng top đứng im"): số KC đổi là dựng lại dãy → hoạt ảnh chạy lại từ đầu. Web gửi
      // bảng mới mỗi phút, mà một vòng 50 chùa dài ~4 phút, nên người xem chỉ thấy ~15 chùa đầu rồi bị kéo về chỗ cũ
      // (trông như đứng im). Giữ nguyên chỗ đang chạy (tỉ lệ trong vòng) qua lần dựng lại.
      const pha = phaRay(el.querySelector('.t5-ray'));
      el.replaceChildren(bien, ba, chay);
      top50Pha = pha;
    };
    // 10-11-2026 (chủ): TẤT CẢ 50 chùa cùng chạy, không còn 3 thẻ Top đứng yên — Top 1–3 viền vàng / bạc / đồng
    // ngay trong dãy, chùa của chính Idol tô sáng (t5-toi).
    veLai(true);
    chinhToc();
  }
  // Tốc độ chạy cố định ~55 px/giây (theo cỡ thật) dù danh sách dài hay ngắn: thời gian = bề dài một vòng / tốc độ.
  // Đổi animation-duration giữa chừng thì trình duyệt giữ số mili-giây đã chạy chứ không giữ tỉ lệ → dãy nhảy chỗ;
  // nên chỉ đổi khi khác, và đặt lại đúng tỉ lệ cũ (top50Pha: tỉ lệ còn giữ từ lần dựng lại dãy).
  function phaRay(ray) {
    const a = ray?.getAnimations?.()[0]; if (!a || a.currentTime == null) return null;
    const d = Number(a.effect?.getComputedTiming().duration) || 0;
    return d > 0 ? (a.currentTime % d) / d : null;
  }
  function chinhToc() {
    const ray = $('top50').querySelector('.t5-ray'), mot = ray?.querySelector('.t5-mot'); if (!mot) return;
    const giay = Math.max(12, mot.scrollWidth / 55).toFixed(1) + 's';
    let pha = top50Pha; top50Pha = null;
    if (ray.style.animationDuration !== giay) { if (pha == null) pha = phaRay(ray); ray.style.animationDuration = giay; }
    if (pha == null) return;
    const a = ray.getAnimations?.()[0], d = Number(a?.effect?.getComputedTiming().duration) || 0;
    if (a && d > 0) a.currentTime = pha * d;
  }
  function ve() { const tt = duLieu(); veTop50(); veBang(tt); veTienDo(tt); giuTrongKhung($('bang')); giuTrongKhung($('tien-do')); datMoGo(); giuTrongKhung($('mo-go')); datHo(); veCongTrinh(); giuTrongKhung($('cong-trinh')); }
  addEventListener('resize', () => ve());

  // ---- (c) Hiệu ứng: lên danh hiệu / nâng cấp chùa — từng cái một, mỗi cái ~6,5 giây ----
  const hang = []; let dangChay = false;
  const HIEU_MS = 6500;
  function nhanHieuUng(su) {
    if (!su || !hien()) return;
    if (hang.length > 6) hang.shift(); // dồn quá thì bỏ cái cũ nhất, đừng để trễ cả phút
    hang.push(su); if (!dangChay) chayTiep();
  }
  // Lên cấp Tim đội đang diễn (04-11-2026, lần 4 — chủ): không chạy chồng. Máy chủ gửi cờ goi.timDoi (trang OBS vào
  // phòng báo lúc bắt đầu / xong); trong lúc đó hàng hiệu ứng đứng chờ, cái đang diễn dở bị cất lại để diễn lại từ đầu,
  // mõ ẩn đi. Trần 60 giây ở đây nữa: mất cờ "xong" (rớt mạng) thì tự chạy tiếp.
  let timDoiDen = 0, henCho = 0, dangDien = null;
  const dangTimDoi = () => !!goi?.timDoi && Date.now() < timDoiDen;
  function nhanTimDoi(dang) {
    const truoc = timDoiDen > Date.now();
    timDoiDen = dang ? Date.now() + 60000 : 0;
    if (!dang || truoc) return;
    $('mo-go').classList.remove('hien');
    if (dangDien) { clearTimeout(dangDien.hen); dangDien.the.remove(); hang.unshift(dangDien.su); dangDien = null; chayTiep(); }
  }
  // 10-11-2026 (chủ): giọng cảm ơn quà đang đọc thì hiệu ứng lớn kế tiếp CHỜ đọc xong — không chạy chồng lên tiếng
  // đọc. Trần CHO_DOC_MS cho mỗi hiệu ứng: hàng đọc dài (phòng đông) cũng không giữ hiệu ứng quá lâu.
  const CHO_DOC_MS = 30000; let choDocTu = 0;
  function chayTiep() {
    clearTimeout(henCho);
    if (hang.length && dangTimDoi()) { dangChay = true; henCho = setTimeout(chayTiep, 400); return; }
    if (hang.length && dangDoc) {
      choDocTu ||= Date.now();
      if (Date.now() - choDocTu < CHO_DOC_MS) { dangChay = true; henCho = setTimeout(chayTiep, 300); return; }
    }
    choDocTu = 0;
    const su = hang.shift(); if (!su) { dangChay = false; return; }
    dangChay = true;
    const san = $('san-khau'), the = su.loai === 'xong-hua' ? veXongHua(su) : su.loai === 'nang-cap' ? veNangCap(su) : su.loai === 'nghi-le' ? veDaiLe(su) : su.loai === 'xin-xam' ? veXinXam(su) : su.loai === 'cong-trinh' ? veXongPhan(su) : su.loai === 'tao-nghiep' ? vePhaLon(su) : veDanhHieu(su);
    the.style.zoom = coHu(su.loai);
    san.replaceChildren(the);
    if (su.amThanh && !tatTieng) (su.loai === 'tao-nghiep' ? phatNo(su.bac).catch(() => {}) : phatAm(su).catch(() => {}));
    if (su.loai === 'nghi-le') docQua(su);
    const d = dangDien = { su, the, hen: 0 };
    henXong(d, su.loai === 'nghi-le' ? (su.bac >= 3 ? HIEU_MS : 4200) : su.loai === 'tao-nghiep' ? (su.bac >= 2 || su.sap ? 5600 : 3400) : su.loai === 'xong-hua' ? 4200 : su.loai === 'cong-trinh' && su.loiHua ? 8000 : HIEU_MS);
  }
  function henXong(d, ms) {
    clearTimeout(d.hen);
    d.hen = setTimeout(() => {
      // Hiệu ứng có giọng đọc (đại lễ): giữ thẻ trên màn tới khi đọc xong (tối đa thêm CHO_DOC_MS).
      if (dangDoc && d.su.loai === 'nghi-le') { d.giuDen ||= Date.now() + CHO_DOC_MS; if (Date.now() < d.giuDen) { henXong(d, 300); return; } }
      d.the.classList.add('di'); d.hen = setTimeout(() => { if (dangDien === d) dangDien = null; d.the.remove(); chayTiep(); }, 650); }, ms);
  }
  function canh(the, soCanh, lop) {
    const no = node('div', 'no');
    for (let i = 0; i < soCanh; i++) {
      const c = anh(`${ANH}hat.webp`, lop);
      const goc = (360 / soCanh) * i + Math.random() * 14, xa = 220 + Math.random() * 180;
      c.style.cssText = `--g:${goc.toFixed(0)}deg;--xa:${xa.toFixed(0)}px;--t:${(Math.random() * .25).toFixed(2)}s;--r:${Math.round(Math.random() * 360)}deg`;
      no.append(c);
    }
    the.append(no);
  }
  // Thăng chức (06-11-2026, chủ: "nâng cấp cho đẹp hơn"): nền tối đỏ son, cột Phật quang rọi xuống, hào quang xoay sau
  // nhân vật, cánh sen bung, mây vàng nâng đỡ; dưới là CUỘN SẮC PHONG (hai trục gỗ đầu vàng, lụa đỏ viền vàng) mở ngang
  // ghi "Thí chủ X — thăng TRỤ TRÌ". Top 1 (Phật tổ) thêm mưa vàng. Tổng ~6,5 giây như cũ.
  function veDanhHieu(su) {
    const h = Math.min(7, Math.max(1, Number(su.hang) || 7));
    const the = node('div', `hu hu-danh-hieu h${h}`);
    the.append(node('div', 'dh-man'), node('div', 'dh-cot'), node('div', 'hu-tia' + (h <= 3 ? ' vang' : '')), node('div', 'dh-luan'));
    canh(the, h === 1 ? 22 : 16, 'canh-sen');
    if (h === 1) { const mua = node('div', 'dh-mua'); for (let k = 0; k < 26; k++) { const v = node('i', '', k % 4 ? '✦' : '🪙'); v.style.cssText = `--x:${(Math.random() * 100).toFixed(0)}%;--t:${(Math.random() * 2.4).toFixed(2)}s;--d:${(1.8 + Math.random() * 1.4).toFixed(2)}s`; mua.append(v); } the.append(mua); }
    const may = anh(`${ANH}may-vang.webp`, 'dh-may');
    const hinh = node('div', 'hu-hinh dh-hinh'); hinh.append(anh(`${ANH}top-${h}.webp`, 'hu-anh'));
    const cuon = node('div', 'dh-cuon');
    const lua = node('div', 'dh-lua');
    lua.append(node('div', 'dh-sac', '✦ SẮC PHONG ✦'));
    const ai = node('div', 'dh-ai'); ai.append(document.createTextNode('Thí chủ '), node('b', '', su.ten || 'ẩn danh')); lua.append(ai);
    const thang = node('div', 'dh-thang'); thang.append(node('span', 'dh-nho', 'thăng'), node('em', '', su.danhHieu || DANH_HIEU[h - 1])); lua.append(thang);
    const phu = node('div', 'dh-phu'); phu.append(document.createTextNode(`Top ${h} bảng công đức`));
    if (Number(su.kc) > 0) { phu.append(document.createTextNode(' · ' + so(su.kc))); phu.append(anh('/donate-overlay/chua/kc.svg', 'kc')); }
    if (su.nguoi === 'tiktok') phu.append(node('i', 'dong-tiktok', 'TikTok'));
    lua.append(phu);
    cuon.append(node('i', 'dh-truc trai'), lua, node('i', 'dh-truc phai'));
    the.append(may, hinh, cuon);
    return the;
  }
  function veNangCap(su) {
    const i = Math.min(6, Math.max(0, Number(su.chiSo) || 0));
    const the = node('div', 'hu hu-nang-cap');
    the.append(node('div', 'hu-tia vang'), node('div', 'hu-hao vang'));
    const sao = node('div', 'sao');
    for (let k = 0; k < 18; k++) { const s = node('i', '', k % 3 ? '✦' : '✧'); s.style.cssText = `--x:${(Math.random() * 100).toFixed(0)}%;--y:${(Math.random() * 100).toFixed(0)}%;--t:${(Math.random() * 1.6).toFixed(2)}s;--c:${(14 + Math.random() * 22).toFixed(0)}px`; sao.append(s); }
    the.append(sao);
    canh(the, 10, 'canh-sen nho');
    const hinh = node('div', 'hu-hinh chua'); hinh.append(anh(`${ANH}du-an-${i}.webp`, 'hu-anh'));
    const huyNc = huyHieu('hu-huy'); if (huyNc) hinh.append(huyNc);
    const bang = node('div', 'hu-bang vang');
    const dong1 = node('div', 'hu-dong1'); dong1.append(document.createTextNode('🏯 '), node('b', '', su.tenChua || 'Chùa'), document.createTextNode(' nâng cấp lên '), node('em', '', su.ten || DU_AN[i].ten), document.createTextNode('!'));
    const dong2 = node('div', 'hu-dong2'); dong2.append(document.createTextNode('Công đức mùa này đạt ' + so(su.kc || DU_AN[i].kc)), anh('/donate-overlay/chua/kc.svg', 'kc'));
    bang.append(dong1, dong2);
    the.append(hinh, bang);
    return the;
  }

  // ---- Âm thanh: mõ + chuông / đại hồng chung (file thu sẵn của bộ Chùa) ----
  let ctx = null; const dem = new Map();
  const amFile = ten => {
    if (!dem.has(ten)) { const p = fetch(`/donate-overlay/chua/am/${ten}.mp3`).then(r => { if (!r.ok) throw new Error('khong-co-am'); return r.arrayBuffer(); }).then(b => ctx.decodeAudioData(b)); dem.set(ten, p); p.catch(() => dem.delete(ten)); }
    return dem.get(ten);
  };
  // Lên danh hiệu: Top 1 đại hồng chung, Top 2–3 chuông đồng, Top 4–7 chuông nhỏ (sau một tiếng mõ). Nâng cấp: mõ + hai hồi đại hồng chung.
  const AM = { 'xong-hua': () => [['mo', 0], ['chuong-dong', .3]], 'cong-trinh': c => c >= 6 ? [['mo', 0], ['mo', .3], ['dai-hong-chung', .7], ['dai-hong-chung', 3]] : [['mo', 0], ['mo', .3], ['chuong-dong', .6]], 'xin-xam': () => [['mo', 0], ['mo', .25], ['mo', .5], ['chuong-nho', 1.3]], 'nghi-le': b => b >= 3 ? [['mo', 0], ['dai-hong-chung', .4]] : b >= 2 ? [['mo', 0], ['chuong-dong', .3]] : [['mo-nhe', 0]], 'danh-hieu': h => [['mo', 0], [h <= 1 ? 'dai-hong-chung' : h <= 3 ? 'chuong-dong' : 'chuong-nho', .35]], 'nang-cap': () => [['mo', 0], ['mo', .3], ['dai-hong-chung', .7], ['dai-hong-chung', 3]] };
  async function phatAm(su) {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    const ds = (AM[su.loai] || AM['danh-hieu'])(su.loai === 'nghi-le' ? Number(su.bac) || 0 : su.loai === 'cong-trinh' ? Number(su.chiSo) || 1 : Number(su.hang) || 7);
    const bufs = await Promise.all(ds.map(([ten]) => amFile(ten).catch(() => null)));
    const t0 = ctx.currentTime + .05;
    ds.forEach(([ten, luc], k) => { if (!bufs[k]) return; const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = bufs[k]; g.gain.value = (ten.startsWith('mo') ? .75 : .85) * am('hieuUng'); src.connect(g).connect(ctx.destination); src.start(t0 + luc); });
  }

  // ---- Nghi lễ theo quà TikTok (06-11-2026, chủ — chế độ chỉ quà) ----
  // Bậc theo xu một lần tặng (server/chua.js bacNghiLe): 0 thắp nhang, 1 dâng hoa sen — thẻ nhỏ bay lên cạnh mõ (nhiều,
  // nhanh, không xếp hàng); 2 khắc bia công đức, 3 đại lễ — vào hàng hiệu ứng lớn (chờ Tim đội như danh hiệu).
  const LE = [
    { anh: 'moc-2', viec: 'thắp nhang' }, { anh: 'moc-1', viec: 'dâng hoa sen' },
    { anh: 'moc-4', viec: 'được khắc tên lên bia công đức', ten: 'KHẮC BIA CÔNG ĐỨC' }, { anh: 'moc-6', viec: 'mở đại lễ cúng dường', ten: 'ĐẠI LỄ CÚNG DƯỜNG' },
  ];
  const LE_TOI_DA = 6;
  const monQua = su => su.qua ? `${su.so > 1 ? su.so + ' × ' : ''}${su.qua}` : `${so(su.xu)} xu`;
  function nhanNghiLe(su) {
    if (!su || !hien()) return;
    const bac = Math.min(3, Math.max(0, Number(su.bac) || 0));
    if (bac >= 2) return nhanHieuUng({ ...su, bac });
    if (dangTimDoi()) return;
    const k = khung().moGo || KHUNG_MD.moGo, lan = $('le-bay');
    Object.assign(lan.style, { left: k.x + '%', top: k.y + '%' }); lan.style.setProperty('--s', k.scale);
    while (lan.childElementCount >= LE_TOI_DA) lan.firstElementChild.remove();
    const le = LE[bac], the = node('div', 'le-the b' + bac);
    the.append(anh(`${ANH}${le.anh}.webp`, 'le-anh'));
    const chu = node('div', 'le-chu');
    chu.append(node('b', '', su.ten || 'Thí chủ'), document.createTextNode(' ' + le.viec));
    const phu = node('div', 'le-phu');
    if (su.anh) { const q = anh(su.anh, 'le-qua'); q.referrerPolicy = 'no-referrer'; q.onerror = () => q.remove(); phu.append(q); }
    phu.append(document.createTextNode(`${monQua(su)} · +${so(su.xu)}`), anh('/donate-overlay/chua/kc.svg', 'kc'));
    chu.append(phu); the.append(chu);
    the.style.setProperty('--dx', Math.round(Math.random() * 60 - 30) + 'px');
    lan.append(the); setTimeout(() => the.remove(), 3600);
    if (su.amThanh && !tatTieng && Date.now() - amMoLuc > 350) { amMoLuc = Date.now(); phatMo().catch(() => {}); }
    docQua(su);
  }
  function veDaiLe(su) {
    const le = LE[su.bac >= 3 ? 3 : 2], lon = su.bac >= 3;
    const the = node('div', `hu hu-nghi-le${lon ? ' lon' : ''}`);
    the.append(node('div', 'hu-tia' + (lon ? ' vang' : '')), node('div', 'hu-hao' + (lon ? ' vang' : '')));
    canh(the, lon ? 18 : 10, 'canh-sen' + (lon ? '' : ' nho'));
    const hinh = node('div', 'hu-hinh'); hinh.append(anh(`${ANH}${le.anh}.webp`, 'hu-anh'));
    const bang = node('div', 'hu-bang' + (lon ? ' vang' : ''));
    const nhan = node('div', 'hu-nhan', le.ten);
    const dong1 = node('div', 'hu-dong1'); dong1.append(document.createTextNode('🙏 Thí chủ '), node('b', '', su.ten || 'ẩn danh'), document.createTextNode(' ' + le.viec + '!'));
    const dong2 = node('div', 'hu-dong2');
    if (su.anh) { const q = anh(su.anh, 'le-qua'); q.referrerPolicy = 'no-referrer'; q.onerror = () => q.remove(); dong2.append(q); }
    dong2.append(document.createTextNode(`${monQua(su)} · +${so(su.xu)}`), anh('/donate-overlay/chua/kc.svg', 'kc'));
    bang.append(nhan, dong1, dong2);
    the.append(hinh, bang);
    return the;
  }
  // ---- Công trình buổi live (06-11, giai đoạn 2): khung nhỏ "đang xây" + hiệu ứng lớn khi xong một phần ----
  const CT_MAU = { xu: 2300, chiSo: 3, ten: 'Chính điện', tiep: { ten: 'Tháp chuông', xu: 4000 }, tu: 1500 };
  const HUA_MAU = { tiep: { chiSo: 4, ten: 'Tháp chuông', xu: 4000, con: 1700, loi: 'Hát một bài theo yêu cầu' }, cho: [] };
  let ctKey = '';
  function veCongTrinh() {
    const el = $('cong-trinh'), k = khung().congTrinh || KHUNG_MD.congTrinh;
    const ct = goi.congTrinh && (goi.congTrinh.xu > 0 || !preview) ? goi.congTrinh : preview ? CT_MAU : null;
    el.hidden = !ct || !hien() || k.an;
    if (el.hidden) return;
    Object.assign(el.style, { left: k.x + '%', top: k.y + '%' }); el.style.setProperty('--s', k.scale);
    const tenChua = duLieu()?.tenChua || '';
    const hua = goi.loiHua && (goi.loiHua.tiep || goi.loiHua.cho?.length || !preview) ? goi.loiHua : preview ? HUA_MAU : null;
    const key = JSON.stringify([ct, goi.anh, tenChua, hua]); if (key === ctKey) return; ctKey = key;
    const i = Math.min(6, Math.max(0, Number(ct.chiSo) || 0));
    const pt = ptCt(ct);
    // 07-11 (chủ): mỗi lần tiến độ đổi thì thanh chạy từ mức cũ sang mức mới, khung loé (vàng khi tăng, đỏ khi
    // giảm), số xu đếm dần và "+N / −N" bay lên cạnh thanh. Lần vẽ đầu / chỉ đổi ảnh-tên thì không diễn.
    const cu = ctCu; ctCu = { xu: ct.xu, chiSo: i, pt };
    const doi = cu && !preview && ct.xu !== cu.xu ? ct.xu - cu.xu : 0;
    const dau = node('div', 'ct-dau', '🏗️ CÔNG TRÌNH BUỔI LIVE');
    const hinh = node('div', 'ct-hinh'); hinh.append(anh(`${ANH}cong-trinh-${i}.webp`, 'ct-anh'));
    // Biển chùa: ảnh Idol tròn + tên chùa treo trên công trình.
    const bien = node('div', 'ct-bien'); const huy = huyHieu('ct-huy'); if (huy) bien.append(huy);
    if (tenChua) bien.append(node('b', 'ct-ten-chua', tenChua));
    if (bien.childElementCount) hinh.append(bien);
    const ten = node('div', 'ct-ten', i ? `Đã xong: ${ct.ten}` : 'Chuẩn bị khởi công');
    const thanh = node('div', 'ct-thanh'); const chay = node('i'); thanh.append(chay);
    const chuSo = x => ct.tiep ? `${soXu(x)} / ${soXu(ct.tiep.xu)} xu → ${ct.tiep.ten}` : `✨ ${soXu(x)} xu — chùa đã hoàn thiện!`;
    const so = node('div', 'ct-so', chuSo(ct.xu));
    // Giữ lại các vệt đang diễn dở (mèo cào, "+N") — thanh giờ vẽ lại sau ~0,15 giây.
    const giu = [...el.children].filter(c => c.classList.contains('pha-nho') || c.classList.contains('ct-bay'));
    // Idol ↔ người xem (08-11): lời hứa kế tiếp ("còn N xu → sư phụ sẽ …") và lời hứa đã tới hạn — khung đỏ vàng nhấp
    // nháy GIỮ trên màn tới khi Idol bấm Đã làm (trang Chùa / bảng điều khiển nổi).
    const them = [];
    const cho = hua?.cho || [];
    if (cho.length) {
      const n = cho[0], no = node('div', 'ct-no');
      no.append(node('div', 'ct-no-nhan', '🔔 SƯ PHỤ ĐANG NỢ LỜI HỨA'), node('div', 'ct-no-loi', n.loi));
      const ai = node('div', 'ct-no-ai'); ai.append(document.createTextNode('Nhờ thí chủ '), node('b', '', n.nguoi || 'ẩn danh'), document.createTextNode(' xây xong ' + (n.ten || '')));
      no.append(ai);
      if (cho.length > 1) no.append(node('div', 'ct-no-them', `+${cho.length - 1} lời hứa nữa đang chờ`));
      them.push(no);
    }
    if (hua?.tiep) {
      const h = node('div', 'ct-hua');
      h.append(node('span', 'ct-hua-con', `Còn ${soXu(hua.tiep.con)} xu`), document.createTextNode(' → sư phụ sẽ '), node('b', '', hua.tiep.loi));
      them.push(h);
    }
    el.replaceChildren(dau, hinh, ten, thanh, so, ...them, ...giu);
    if (!doi) { chay.style.width = pt.toFixed(1) + '%'; return; }
    chayThanh(chay, i === cu.chiSo ? cu.pt : i > cu.chiSo ? 0 : 100, pt);
    demSo(so, cu.xu, ct.xu, chuSo);
    el.classList.remove('loe-tang', 'loe-giam'); void el.offsetWidth; el.classList.add(doi > 0 ? 'loe-tang' : 'loe-giam');
    thanh.classList.add(doi > 0 ? 'tang' : 'giam');
    const bay = node('div', 'ct-bay ' + (doi > 0 ? 'tang' : 'giam'), (doi > 0 ? '+' : '−') + soXu(Math.abs(doi)) + ' xu');
    while (el.querySelectorAll('.ct-bay').length >= 3) el.querySelector('.ct-bay').remove();
    el.append(bay); setTimeout(() => bay.remove(), 1700);
  }
  const soXu = n => so(n);
  let ctCu = null;
  const ptCt = ct => !ct ? 0 : ct.tiep ? Math.min(100, Math.max(0, (ct.xu - ct.tu) / Math.max(1, ct.tiep.xu - ct.tu) * 100)) : 100;
  // Thanh chạy từ `tu`% sang `den`% (transition CSS); phải vẽ mức cũ một khung hình trước rồi mới đổi.
  function chayThanh(chay, tu, den, cho = 0) {
    chay.style.transition = 'none'; chay.style.width = tu.toFixed(1) + '%'; void chay.offsetWidth; chay.style.transition = '';
    setTimeout(() => requestAnimationFrame(() => { chay.style.width = den.toFixed(1) + '%'; }), cho);
  }
  // Số xu đếm dần từ a sang b trong ~0,9 giây.
  function demSo(el, a, b, chu, ms = 900) {
    const t0 = performance.now(); clearInterval(el._dem);
    const buoc = () => { const k = Math.min(1, (performance.now() - t0) / ms); el.textContent = chu(Math.round(a + (b - a) * (1 - Math.pow(1 - k, 3)))); if (k >= 1) clearInterval(el._dem); };
    el._dem = setInterval(buoc, 40); buoc();
  }
  function veXongPhan(su) {
    const i = Math.min(6, Math.max(1, Number(su.chiSo) || 1)), xong = i >= 6;
    const the = node('div', 'hu hu-cong-trinh' + (xong ? ' xong' : ''));
    the.append(node('div', 'hu-tia' + (xong ? ' vang' : '')), node('div', 'hu-hao' + (xong ? ' vang' : '')));
    canh(the, xong ? 18 : 12, 'canh-sen' + (xong ? '' : ' nho'));
    const hinh = node('div', 'hu-hinh chua'); hinh.append(anh(`${ANH}cong-trinh-${i}.webp`, 'hu-anh'));
    const huyCt = huyHieu('hu-huy'); if (huyCt) hinh.append(huyCt);
    const bang = node('div', 'hu-bang' + (xong ? ' vang' : ''));
    const nhan = node('div', 'hu-nhan', xong ? 'CHÙA HOÀN THIỆN' : `CÔNG TRÌNH ${i}/6`);
    const tenChua = duLieu()?.tenChua || 'Chùa';
    const dong1 = node('div', 'hu-dong1'); dong1.append(document.createTextNode(xong ? '🏯 ' : '🏗️ '), node('b', '', tenChua), document.createTextNode(xong ? ' đã ' : ' hoàn thành '), node('em', '', xong ? 'xây xong' : su.ten || ''), document.createTextNode('!'));
    const dong2 = node('div', 'hu-dong2'); dong2.append(document.createTextNode('Nhờ thí chủ '), node('b', '', su.nguoi || 'ẩn danh'), document.createTextNode(` · cả phòng ${so(su.xu)} xu`));
    bang.append(nhan, dong1, dong2);
    if (su.loiHua) { const h = node('div', 'hu-hua'); h.append(node('span', '', '🙏 Mời sư phụ thực hiện lời hứa'), node('b', '', su.loiHua)); bang.append(h); }
    the.append(hinh, bang);
    return the;
  }

  function veXongHua(su) {
    const the = node('div', 'hu hu-xong-hua');
    const bang = node('div', 'hu-bang vang');
    bang.append(node('div', 'hu-nhan', '🙏 SƯ PHỤ ĐÃ GIỮ LỜI'), node('div', 'hu-dong1', su.loi || ''));
    if (su.nguoi) { const d = node('div', 'hu-dong2'); d.append(document.createTextNode('Đa tạ thí chủ '), node('b', '', su.nguoi), document.createTextNode(' và cả phòng!')); bang.append(d); }
    the.append(bang);
    return the;
  }

  // ---- Tạo Nghiệp (06-11, chủ): quà phá công trình buổi live. Từng lần phá diễn riêng; bậc theo tổng xu combo:
  // 0 mèo cào (<10) · 1 gió lốc (10–99) — diễn ngay trên khung công trình (rung, ngói rơi, "−N"); 2 sét (100–999) ·
  // 3 thiên thạch (≥1000) — và mọi lần làm SẬP một phần — vào hàng hiệu ứng lớn (chờ Tim đội). Âm thanh tự tổng hợp
  // (tiếng nổ trầm từ nhiễu trắng) — không cần file.
  const NGHIEP = [
    { anh: 'meo-nghiep', viec: 'cào ngói', icon: '😼' }, { anh: 'meo-nghiep', viec: 'thổi gió lốc', icon: '🌪️' },
    { anh: 'may-set', viec: 'gọi sét đánh', icon: '⚡' }, { anh: 'thien-thach', viec: 'triệu thiên thạch', icon: '☄️' },
  ];
  // 07-11 (chủ): MỌI quà nghiệp hiện NGAY hiệu ứng giữa màn hình (chen lên đầu hàng, cắt ngang hiệu ứng khác đang
  // diễn — cái bị cắt diễn lại ngay sau) kèm thanh tiến độ công trình tụt xuống; khung công trình cũng rung + "−N".
  // Cùng một người thả quà nhỏ liên tục (bậc 0–1) thì GỘP vào thẻ đang hiện: cộng dồn xu, thanh tụt tiếp, kéo dài
  // thời gian — không để spam GG đẻ ra cả chục thẻ. Tim đội đang diễn thì vẫn chờ như mọi hiệu ứng.
  let phaNhoLuc = 0;
  function nhanNghiep(su) {
    if (!su || !hien()) return;
    const bac = Math.min(3, Math.max(0, Number(su.bac) || 0));
    su = { ...su, bac };
    if (!dangTimDoi()) phaKhung(su);
    if (gopNghiep(su)) {
      if (su.amThanh && !tatTieng && Date.now() - phaNhoLuc > 300) { phaNhoLuc = Date.now(); phatNo(bac).catch(() => {}); }
      return;
    }
    let i = 0; while (i < hang.length && hang[i].loai === 'tao-nghiep') i++;
    hang.splice(i, 0, su);
    if (hang.length > 8) hang.pop();
    if (dangTimDoi()) { if (!dangChay) chayTiep(); return; }
    if (dangDien && dangDien.su.loai !== 'tao-nghiep') {
      const d = dangDien; clearTimeout(d.hen); d.the.remove(); dangDien = null;
      hang.splice(i + 1, 0, d.su);
      return chayTiep();
    }
    if (!dangChay) chayTiep();
  }
  function gopNghiep(su) {
    if (su.sap || su.bac >= 2) return false;
    const cung = x => x && x.loai === 'tao-nghiep' && !x.sap && x.ten === su.ten;
    const cho = hang.find(cung);
    if (cho) { congNghiep(cho, su); return true; }
    const d = dangDien;
    if (!d || !cung(d.su) || d.the.classList.contains('di')) return false;
    congNghiep(d.su, su);
    d.the._capNhat?.(d.su);
    henXong(d, 2800);
    return true;
  }
  function congNghiep(a, su) {
    Object.assign(a, { xu: (a.xu || 0) + (su.xu || 0), conLai: su.conLai, chiSo: su.chiSo, sau: su.sau || a.sau, amThanh: a.amThanh || su.amThanh });
  }
  // Hiệu ứng nhỏ ngay trên khung công trình (nếu khung đang hiện).
  function phaKhung(su) {
    const ct = $('cong-trinh'), bac = su.bac;
    if (ct.hidden) return;
    ct.classList.remove('rung', 'rung-manh'); void ct.offsetWidth; ct.classList.add(bac ? 'rung-manh' : 'rung');
    const vet = node('div', 'pha-nho b' + bac);
    vet.append(anh(`${ANH}${NGHIEP[bac].anh}.webp`, 'pha-meo'), node('b', 'pha-tru', '−' + so(su.xu)));
    for (let k = 0; k < (bac ? 7 : 3); k++) { const v = node('i', 'pha-ngoi', bac ? '🍃' : '🧱'); v.style.setProperty('--dx', Math.round(Math.random() * 160 - 80) + 'px'); v.style.setProperty('--t', (Math.random() * .3).toFixed(2) + 's'); vet.append(v); }
    while (ct.querySelectorAll('.pha-nho').length >= 4) ct.querySelector('.pha-nho').remove();
    ct.append(vet); setTimeout(() => vet.remove(), 2600);
  }
  function vePhaLon(su) {
    const bac = Math.min(3, Math.max(0, Number(su.bac) || 0)), i = Math.min(6, Math.max(0, Number(su.chiSo) || 0));
    const the = node('div', `hu hu-nghiep b${bac}${su.sap ? ' sap' : ''}`);
    the.append(node('div', 'ng-chop'));
    const hinh = node('div', 'hu-hinh chua ng-chua'); hinh.append(anh(`${ANH}cong-trinh-${su.sap ? su.sap.tu : i}.webp`, 'hu-anh ng-truoc'));
    if (su.sap) hinh.append(anh(`${ANH}cong-trinh-${su.sap.ve}.webp`, 'hu-anh ng-sau'));
    for (let k = 0; k < 14; k++) { const v = node('i', 'ng-vun', ['🧱', '🪵', '🍂', '✨'][k % 4]); v.style.cssText = `--g:${Math.round(Math.random() * 360)}deg;--xa:${(160 + Math.random() * 200).toFixed(0)}px;--t:${(1 + Math.random() * .3).toFixed(2)}s`; hinh.append(v); }
    const tac = anh(`${ANH}${NGHIEP[bac].anh}.webp`, 'ng-tac');
    const bang = node('div', 'hu-bang ng-bang');
    bang.append(node('div', 'hu-nhan ng-nhan', '✦ TẠO NGHIỆP ✦'));
    const d1 = node('div', 'hu-dong1'); d1.append(document.createTextNode(NGHIEP[bac].icon + ' Thí chủ '), node('b', '', su.ten || 'ẩn danh'), document.createTextNode(' ' + NGHIEP[bac].viec + '!')); bang.append(d1);
    const d2 = node('div', 'hu-dong2'); const chuD2 = x => `−${so(x.xu)} xu · công trình còn ${so(x.conLai)} xu`; d2.textContent = chuD2(su); bang.append(d2);
    if (su.sap) { const n = su.sap.tu - su.sap.ve; bang.append(node('div', 'ng-sap', n > 1 ? `💥 Sập luôn ${n} phần, tới ${su.sap.ten}! Mau xây lại nha 🙏` : `💥 ${su.sap.ten} sập rồi! Mau xây lại nha 🙏`)); }
    // Thanh tiến độ công trình tụt từ mức trước xuống mức sau, đúng lúc đòn phá trúng chùa. Sập phần: tụt về 0
    // rồi nhảy sang phần thấp hơn (đầy) và tụt tiếp tới mức mới.
    if (su.truoc && su.sau) {
      const td = node('div', 'ng-td'), nhan = node('div', 'ng-td-ten'), thanh = node('div', 'ct-thanh giam'), chay = node('i'), soEl = node('div', 'ng-td-so');
      thanh.append(chay); td.append(nhan, thanh, soEl); bang.append(td);
      const tenPhan = ct => ct.tiep ? `🏗️ ${ct.ten} → ${ct.tiep.ten}` : `🏯 ${ct.ten}`;
      const chuSo = ct => x => ct.tiep ? `${so(x)} / ${so(ct.tiep.xu)} xu` : `${so(x)} xu`;
      const vao = su.bac >= 3 ? 950 : su.bac === 2 ? 700 : 500;
      nhan.textContent = tenPhan(su.truoc); soEl.textContent = chuSo(su.truoc)(su.truoc.xu);
      if (su.sau.chiSo === su.truoc.chiSo) {
        chayThanh(chay, ptCt(su.truoc), ptCt(su.sau), vao);
        setTimeout(() => demSo(soEl, su.truoc.xu, su.sau.xu, chuSo(su.sau)), vao);
      } else {
        chayThanh(chay, ptCt(su.truoc), 0, vao);
        setTimeout(() => demSo(soEl, su.truoc.xu, su.truoc.tu, chuSo(su.truoc), 700), vao);
        setTimeout(() => { nhan.textContent = tenPhan(su.sau); chayThanh(chay, 100, ptCt(su.sau)); demSo(soEl, su.sau.tiep ? su.sau.tiep.xu : su.sau.xu, su.sau.xu, chuSo(su.sau), 700); }, vao + 900);
      }
      let xuDang = su.sau.xu;
      // Gộp quà nhỏ cùng người: tụt tiếp từ mức đang hiện.
      the._capNhat = x => {
        d2.textContent = chuD2(x);
        if (!x.sau || x.sau.chiSo !== su.sau.chiSo) return;
        chay.style.width = ptCt(x.sau).toFixed(1) + '%';
        demSo(soEl, xuDang, x.sau.xu, chuSo(x.sau), 500); xuDang = x.sau.xu;
        td.classList.remove('nay'); void td.offsetWidth; td.classList.add('nay');
      };
    }
    the.append(hinh, tac, bang);
    return the;
  }
  // Tiếng nổ / rung tự tổng hợp: nhiễu trắng qua lọc thấp, bậc càng cao càng trầm và dài.
  async function phatNo(bac = 0) {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    const dai = [0.25, 0.5, 0.9, 1.6][bac] || 0.3, n = Math.floor(ctx.sampleRate * dai), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let k = 0; k < n; k++) d[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / n, bac >= 2 ? 1.5 : 3);
    const src = ctx.createBufferSource(), loc = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; loc.type = 'lowpass'; loc.frequency.value = [1800, 900, 600, 260][bac] || 1200; g.gain.value = [.35, .5, .8, 1][bac] * am('hieuUng');
    src.connect(loc).connect(g).connect(ctx.destination); src.start();
  }

  // ---- Xin xăm (06-11, giai đoạn 2): ống xăm lắc, một que bật ra, mở thẻ quẻ. Vẽ bằng CSS — không cần ảnh mới. ----
  function veXinXam(su) {
    const the = node('div', 'hu hu-xam');
    the.append(node('div', 'hu-hao'));
    const ong = node('div', 'xam-ong');
    for (let i = 0; i < 9; i++) { const q = node('i', 'xam-que'); q.style.setProperty('--i', i); ong.append(q); }
    ong.append(node('b', 'xam-than', 'XĂM'), node('i', 'xam-que bay'));
    const tieu = anh(`${ANH}linh-vat.webp`, 'xam-tieu');
    const theQue = node('div', 'xam-the');
    theQue.append(node('div', 'xam-so', `Quẻ số ${su.so || 1} · ${su.hangQue || 'Thượng cát'}`), node('div', 'xam-cau', `“${su.cau || ''}”`));
    const ai = node('div', 'xam-ai'); ai.append(document.createTextNode('🎋 Thí chủ '), node('b', '', su.ten || 'ẩn danh'), document.createTextNode(' xin xăm'));
    theQue.append(ai);
    the.append(ong, tieu, theQue);
    return the;
  }

  // ---- Thả đèn hoa đăng (06-11, giai đoạn 2): follow / chia sẻ / bình luận "cầu an …" → đèn sen trôi trên hồ. ----
  // Hồ = dải ngang theo khung().ho (y = mép trên, cỡ); đèn trôi trái → phải ~22 giây trên 3 làn (lần lượt), thả cách
  // nhau 2,5 giây — cùng làn cách ~7,5 giây nên chữ không chồng. Tối đa 8 đèn cùng lúc, thừa thì chờ (≤ 20).
  const DEN_TOI_DA = 8, DEN_CHO_TOI_DA = 20, DEN_MS = 22000, DEN_CACH_MS = 2500, LAN = 3;
  const choDen = []; let denHen = 0, lanDen = 0, thaLuc = 0;
  const NGUON_DEN = { follow: 'vừa theo dõi', share: 'vừa chia sẻ live', 'cau-an': 'cầu an' };
  function datHo() {
    const el = $('ho'), k = khung().ho || KHUNG_MD.ho;
    el.hidden = !hien() || k.an;
    if (el.hidden) return;
    // Hồ cao 190px × cỡ: kéo sát đáy thì đẩy lên cho làn dưới cùng không rơi khỏi khung.
    el.style.setProperty('--s', k.scale); el.style.setProperty('--x', k.x);
    el.style.top = Math.max(0, Math.min(innerHeight * k.y / 100, innerHeight - 190 * k.scale)) + 'px';
    el.classList.toggle('dung', preview);
    if (preview && !el.querySelector('.den.mau')) el.append(veDen({ ten: 'Thí chủ', nguon: 'cau-an', loi: 'Đèn hoa đăng trôi ở đây' }, true));
  }
  function veDen(su, mau = false) {
    const den = node('div', 'den' + (mau ? ' mau' : ''));
    den.append(node('i', 'den-sang'), anh('/donate-overlay/chua/sen.svg', 'den-sen'), node('i', 'den-nen'));
    const chu = node('div', 'den-chu');
    chu.append(node('b', '', su.ten || 'Thí chủ'), node('span', 'den-viec', NGUON_DEN[su.nguon] || 'thả đèn'));
    if (su.loi) chu.append(node('span', 'den-uoc', su.loi));
    den.append(chu);
    den.style.setProperty('--y', (mau ? 40 : (lanDen++ % LAN) * 48 + Math.round(Math.random() * 8)) + 'px');
    den.style.setProperty('--bob', (2.4 + Math.random() * 1.4).toFixed(2) + 's');
    return den;
  }
  function nhanDen(su) {
    if (!su || !hien() || (khung().ho || KHUNG_MD.ho).an) return;
    if (choDen.length >= DEN_CHO_TOI_DA) choDen.shift();
    choDen.push(su); thaTiep();
  }
  function thaTiep() {
    clearTimeout(denHen);
    const ho = $('ho');
    if (!choDen.length) return;
    const cho = DEN_CACH_MS - (Date.now() - thaLuc);
    if (cho > 0 || ho.querySelectorAll('.den:not(.mau)').length >= DEN_TOI_DA) { denHen = setTimeout(thaTiep, Math.max(cho, 500)); return; }
    datHo(); thaLuc = Date.now();
    const den = veDen(choDen.shift()); den.classList.add('troi'); ho.append(den);
    setTimeout(() => den.remove(), DEN_MS + 500);
    if (choDen.length) denHen = setTimeout(thaTiep, DEN_CACH_MS);
  }

  // Giọng chùa đọc cảm ơn (web tạo mp3 theo xu: chú tiểu nhí → Phật tổ). Chỉ nguồn OBS chính (amThanh) và quà có cờ doc;
  // đọc lần lượt, không chồng tiếng; hàng chờ tối đa 5 câu (dồn quá thì bỏ câu cũ).
  const hangDoc = []; let dangDoc = false;
  function docQua(su) {
    if (!su.doc || !su.amThanh || tatTieng) return;
    const p = new URLSearchParams({ ten: su.ten || '', xu: String(su.xu || 0), qua: su.qua || '', so: String(su.so || 1) });
    if (su.thu) p.set('thu', '1');
    const tai = fetch('/chua-overlay/tieng-qua?' + p, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('khong-co-tieng'); return r.arrayBuffer(); });
    tai.catch(() => {});
    if (hangDoc.length >= 5) hangDoc.shift();
    hangDoc.push({ tai, cho: su.bac >= 2 ? 1200 : 300 });
    if (!dangDoc) docTiep();
  }
  async function docTiep() {
    const viec = hangDoc.shift(); if (!viec) { dangDoc = false; return; }
    dangDoc = true;
    try {
      ctx ||= new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
      const buf = await ctx.decodeAudioData(await viec.tai);
      await new Promise(r => setTimeout(r, viec.cho));
      while (dangTimDoi()) await new Promise(r => setTimeout(r, 400));
      const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf; g.gain.value = am('giong');
      src.connect(g).connect(ctx.destination);
      await new Promise(r => { src.onended = r; src.start(); });
    } catch {}
    docTiep();
  }

  // ---- Gõ mõ theo thả tim (04-11): mõ hiện lên gõ "cốc", bong bóng "+N công đức" trắng kèm avatar nhỏ bay lên.
  // Ngừng thả tim ~3 giây thì mõ lặn. Xem trước luôn hiện mõ để kéo đặt chỗ. Chỉ là hình vui — không cộng KC.
  const BT_TOI_DA = 14, MO_LAN_MS = 3200;
  let moHen = null, amMoLuc = 0;
  function datMoGo() {
    const el = $('mo-go'), k = khung().moGo || KHUNG_MD.moGo;
    el.hidden = !hien() || k.an;
    if (el.hidden) return;
    Object.assign(el.style, { left: k.x + '%', top: k.y + '%' }); el.style.setProperty('--s', k.scale);
    el.classList.toggle('dung', preview);
  }
  // 07-11-2026 (chủ: "thả bao nhiêu thì hiện gõ bấy nhiêu cái"): mỗi tim một NHÁT gõ, mỗi nhát bay một "+1". Nhát xếp
  // hàng chung cả phòng, gõ đều tay ~9 nhát/giây; hàng dài thì gõ nhanh dần (tới ~20 nhát/giây). Một lượt của một người tối
  // đa 40 nhát, cả hàng tối đa 160 — vượt thì nhát cuối của người đó gộp "+N" (không để phòng đông gõ mãi không dứt).
  const NHAT_MOI_LUOT = 40, HANG_GO_TOI_DA = 160;
  const hangGo = []; let goHen = 0;
  function nhanGoMo(t) {
    if (!t || !hien() || (khung().moGo || KHUNG_MD.moGo).an || dangTimDoi()) return;
    const so = Math.max(1, Math.floor(Number(t.so) || 1)), cho = HANG_GO_TOI_DA - hangGo.length;
    if (cho <= 0) { const cuoi = hangGo[hangGo.length - 1]; if (cuoi) cuoi.so += so; return; }
    const nhat = Math.min(so, NHAT_MOI_LUOT, cho);
    for (let k = 0; k < nhat; k++) hangGo.push({ ten: t.ten, avatar: t.avatar, amThanh: t.amThanh, so: k === nhat - 1 ? so - nhat + 1 : 1 });
    if (!goHen) goTiep();
  }
  function goTiep() {
    goHen = 0;
    const n = hangGo.shift(); if (!n) return;
    if (dangTimDoi()) { hangGo.length = 0; return; }
    const nhip = hangGo.length > 60 ? 50 : hangGo.length > 20 ? 75 : 110;
    $('mg-mo').style.setProperty('--nhip', Math.round(Math.min(340, nhip * 2.6)) + 'ms'); // dùi đập trọn nhát kịp trước nhát sau
    goMotNhat(n);
    goHen = setTimeout(goTiep, nhip);
  }
  function goMotNhat(t) {
    const el = $('mo-go'); datMoGo(); giuTrongKhung(el); el.classList.add('hien');
    clearTimeout(moHen); moHen = setTimeout(() => el.classList.remove('hien'), MO_LAN_MS);
    const mo = $('mg-mo'); mo.classList.remove('go'); void mo.offsetWidth; mo.classList.add('go');
    const bay = $('mg-bay');
    while (bay.childElementCount >= BT_TOI_DA) bay.firstElementChild.remove();
    const bt = node('div', 'mg-bt');
    const ava = node('span', 'mg-ava', Array.from(String(t.ten || '?').trim())[0] || '♥');
    if (t.avatar) { const img = anh(t.avatar, ''); img.referrerPolicy = 'no-referrer'; img.onerror = () => img.remove(); ava.append(img); }
    const chu = node('span', 'mg-chu'); chu.append(node('b', '', '+' + so(t.so || 1)), document.createTextNode(' công đức'));
    bt.append(ava, chu);
    bt.style.setProperty('--dx', Math.round(Math.random() * 90 - 45) + 'px');
    bt.style.setProperty('--lac', (Math.random() < .5 ? -1 : 1) * Math.round(6 + Math.random() * 8) + 'deg');
    bay.append(bt); setTimeout(() => bt.remove(), 2300);
    if (Math.random() < .5) { const h = node('i', 'mg-hat', Math.random() < .5 ? '✨' : '🪷'); h.style.setProperty('--dx', Math.round(Math.random() * 120 - 60) + 'px'); bay.append(h); setTimeout(() => h.remove(), 1300); }
    if (t.amThanh && !tatTieng && Date.now() - amMoLuc > 70) { amMoLuc = Date.now(); phatMo().catch(() => {}); }
  }
  // ---- Combo gõ mõ (07-11-2026, chủ): ai thả tim liên tục thành chuỗi → thẻ kiểu chùa hiện TRƯỚC khung mõ: ảnh, tên,
  // "gõ liên tục N cái", ×bội. Một thẻ mỗi lần, thẻ tới khi đang hiện thì chờ (giữ 1 thẻ mới nhất). Máy chủ đã giãn nhịp.
  // 08-11-2026 (chủ: "muốn hiện trong quá trình tap"): máy chủ gửi combo TRỰC TIẾP (live) từ tim thứ 5 của chuỗi, mỗi lô tim
  // một lần — thẻ hiện ngay, số "×N" nhảy theo từng lô, đổi người thì đổi thẻ, ngưng tap (~ngatMs) thì thẻ lặn.
  let comboKhoa = null, comboTat = 0, comboAmLuc = 0;
  function tatCombo() {
    const el = $('mo-combo'), the = el.firstElementChild; comboKhoa = null;
    if (!the) { el.hidden = true; return; }
    the.classList.add('di'); setTimeout(() => { if (!comboKhoa) { el.hidden = true; el.replaceChildren(); } }, 400);
  }
  function nhanComboMo(su) {
    if (!su || !hien() || (khung().moGo || KHUNG_MD.moGo).an || dangTimDoi()) return;
    const el = $('mo-combo'), k = khung().moGo || KHUNG_MD.moGo;
    clearTimeout(comboTat); comboTat = setTimeout(tatCombo, Math.max(1500, Math.min(8000, Number(su.ngatMs) || 4000)));
    const khoa = su.khoa || su.ten;
    if (comboKhoa === khoa && el.firstElementChild && !el.firstElementChild.classList.contains('di')) {
      // Cùng người đang tap: chỉ đổi số, nảy nhẹ.
      el.querySelector('.cb-dong b').textContent = so(su.chuoi) + ' cái';
      const boi = el.querySelector('.cb-boi'); boi.textContent = '×' + so(su.chuoi);
      boi.classList.remove('nay'); void boi.offsetWidth; boi.classList.add('nay');
      if (su.tong) { let t = el.querySelector('.cb-tong'); if (!t) { t = node('div', 'cb-tong'); el.querySelector('.cb-than').append(t); } t.textContent = `tổng ${so(su.tong)} tim buổi này`; }
      datViTriCombo(el, k);
      return;
    }
    comboKhoa = khoa;
    const the = node('div', 'cb-the');
    the.style.zoom = coHu('combo-mo');
    const vong = node('span', 'cb-ava', Array.from(String(su.ten || '?').trim())[0] || '♥');
    if (su.avatar) { const img = anh(su.avatar, ''); img.referrerPolicy = 'no-referrer'; img.onerror = () => img.remove(); vong.append(img); }
    const than = node('div', 'cb-than');
    than.append(node('div', 'cb-nhan', '🪵 COMBO GÕ MÕ'));
    than.append(node('div', 'cb-ten', su.ten || 'Thí chủ'));
    const dong = node('div', 'cb-dong'); dong.append(document.createTextNode('đang gõ liên tục '), node('b', '', so(su.chuoi) + ' cái'));
    than.append(dong);
    if (su.tong) than.append(node('div', 'cb-tong', `tổng ${so(su.tong)} tim buổi này`));
    the.append(vong, than, node('b', 'cb-boi', '×' + so(su.chuoi || su.boi || 1)));
    el.replaceChildren(the); el.hidden = false;
    datViTriCombo(el, k);
    if (su.amThanh && !tatTieng && Date.now() - comboAmLuc > 3000) { comboAmLuc = Date.now(); phatMo().catch(() => {}); }
  }
  // 10-11-2026 (chủ): thẻ combo nằm TRONG bảng tap tay (TOP GÕ MÕ / bảng công đức) như thẻ Vua Tap Tap của bảng thả
  // tim thường — giữa bảng, phần dưới danh sách, thu nhỏ vừa bề ngang bảng. Bảng đang tắt / ẩn thì hiện cạnh mõ như cũ.
  function datViTriCombo(el, k) {
    const bang = $('bang');
    const rb = !bang.hidden && !(khung().bang || KHUNG_MD.bang).an ? bang.getBoundingClientRect() : null;
    el.style.marginLeft = '0px'; el.style.marginTop = '0px';
    if (rb && rb.width > 40 && rb.height > 40) {
      el.classList.add('trong-bang');
      el.style.setProperty('--s', 1);
      const rong = el.offsetWidth; // bề ngang bố cục (đã gồm zoom), không dính hoạt ảnh scale lúc thẻ hiện
      const s = rong > 0 ? Math.min(1, (rb.width - 28) / rong) : 1;
      Object.assign(el.style, { left: (rb.left + rb.width / 2) + 'px', top: (rb.top + rb.height * 0.62) + 'px' });
      el.style.setProperty('--s', Math.max(0.3, s).toFixed(3));
      return;
    }
    el.classList.remove('trong-bang');
    Object.assign(el.style, { left: k.x + '%', top: k.y + '%' }); el.style.setProperty('--s', k.scale);
    // Mõ đặt sát mép thì thẻ (rộng hơn mõ) lấn ra ngoài: đẩy vào trong cách mép 8px.
    const r = el.getBoundingClientRect();
    if (r.left < 8) el.style.marginLeft = (8 - r.left) + 'px'; else if (r.right > innerWidth - 8) el.style.marginLeft = (innerWidth - 8 - r.right) + 'px';
    if (r.top < 8) el.style.marginTop = (8 - r.top) + 'px';
  }
  async function phatMo() {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    const buf = await amFile('mo-nhe'); const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; g.gain.value = .4 * am('mo'); src.connect(g).connect(ctx.destination); src.start();
  }

  // ---- Bản nháp vị trí từ mục Chùa Công Đức (kéo trong khung xem trước) ----
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || !event.data) return;
    if (event.data.type === 'gumballz-chua-khung-draft') { draftKhung = event.data.khung || null; ve(); }
  });
  setInterval(ve, 60000); // "còn N ngày tới Tết" tự đổi qua nửa đêm
  setInterval(() => { if ((khung().bang?.noiDung) === 'xen') ve(); }, 1000); // bảng luân phiên công đức / thả tim

  const stream = io();
  stream.on('connect', () => stream.emit('chua-register', { preview }));
  stream.on('chua-trang-thai', g => { if (g && typeof g === 'object') { goi = g; nhanTimDoi(!!g.timDoi); ve(); } });
  stream.on('chua-hieu-ung', su => (su?.loai === 'nghi-le' ? nhanNghiLe(su) : su?.loai === 'den' ? nhanDen(su) : su?.loai === 'tao-nghiep' ? nhanNghiep(su) : su?.loai === 'combo-mo' ? nhanComboMo(su) : nhanHieuUng(su)));
  stream.on('chua-go-mo', nhanGoMo);
  const nhip = setInterval(() => { if (stream.connected) stream.emit('chua-heartbeat'); }, 4000);
  window.addEventListener('pagehide', () => { clearInterval(nhip); stream.close(); });
  ve();
})();
