// Đếm ngược ưu đãi trọn đời của Trò chơi nâng cấp · Chùa Công Đức trên poster ở Trang Donate (10-11-2026, chủ) —
// cùng cách tính với banner của trang Chùa (public/chua-admin/chua.js veSale): gói trọn đời có kc + uuDaiDen web tính.
(() => {
  const $ = id => document.getElementById(id);
  const hop = $('cd-sale'); if (!hop) return;
  const soDep = n => Number(n || 0).toLocaleString('vi-VN'), hai = n => String(n).padStart(2, '0');
  let hen = null;
  async function hoi() {
    try {
      const d = await fetch('/api/tinh-nang', { cache: 'no-store' }).then(r => r.json());
      const q = (d.tinhNang || []).find(x => x.ma === 'tro-choi-chua');
      const g = q && !(q.tronDoi && q.duocDung) ? (q.goi || []).find(x => x.tronDoi && x.kc && x.uuDaiDen && Date.parse(x.uuDaiDen) > Date.now()) : null;
      ve(g);
    } catch { ve(null); }
  }
  function ve(g) {
    clearInterval(hen); hen = null;
    hop.hidden = !g; if (!g) return;
    $('sale-kc').textContent = soDep(g.kc);
    $('sale-goc').textContent = `${soDep(g.kcGoc || g.kc)} KC`;
    $('sale-giam').textContent = String(g.kcGiam || Math.round((1 - g.kc / (g.kcGoc || g.kc)) * 100));
    const den = Date.parse(g.uuDaiDen);
    const nhip = () => {
      const con = Math.max(0, den - Date.now());
      if (!con) { ve(null); return; }
      const s = Math.floor(con / 1000);
      $('sale-ngay').textContent = String(Math.floor(s / 86400));
      $('sale-gio').textContent = hai(Math.floor(s / 3600) % 24);
      $('sale-phut').textContent = hai(Math.floor(s / 60) % 60);
      $('sale-giay').textContent = hai(s % 60);
    };
    nhip(); hen = setInterval(nhip, 1000);
  }
  hoi();
})();
