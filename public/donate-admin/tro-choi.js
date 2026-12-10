// Poster "Trò chơi nâng cấp" trên Trang Donate (04-11-2026, lần 4 — chủ): ba con số của Chùa Công Đức từ app
// (/api/chua) và nút dẫn vào. Lỗi thì poster vẫn là một link, chỉ không có số.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const so = n => new Intl.NumberFormat('vi-VN').format(n);
  function chip(nhan, giaTri, lop = '') { const c = document.createElement('span'); c.className = 'tc-chip ' + lop; const b = document.createElement('b'); b.textContent = giaTri; c.append(nhan + ' ', b); return c; }
  async function nap() {
    let s; try { const r = await fetch('/api/chua', { cache: 'no-store' }); if (!r.ok) return; s = await r.json(); } catch { return; }
    const tt = s.trangThai, ds = [];
    if (tt?.duAn) ds.push(chip('🏯', tt.duAn.ten || '—'), chip('💎', `${so(tt.duAn.kc || 0)} KC mùa này`));
    ds.push(!s.daMua ? chip('🔒', 'Chưa mua bộ Chùa', 'canh') : s.boDonate !== 'chua' ? chip('⚠', 'Donate chưa dùng bộ Chùa', 'canh') : !s.batTro ? chip('⏸', 'Trò đang tắt', 'canh') : chip('●', 'Đang ghi công đức', 'bat'));
    $('tc-so').replaceChildren(...ds);
    $('tc-nut').textContent = s.daMua ? 'Vào trò chơi →' : 'Xem & dùng thử →';
  }
  nap();
  const hen = setInterval(() => { if (!document.hidden) nap(); }, 15000);
  window.addEventListener('pagehide', () => clearInterval(hen));
})();
