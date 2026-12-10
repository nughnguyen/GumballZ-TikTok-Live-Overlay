// Khung "Idol thấy" GỘP (04-11-2026, chủ): Trang Donate và Trò chơi nâng cấp · Chùa Công Đức xem chung MỘT khung —
// lớp phủ donate (dải Top + khung cảm ơn) và lớp phủ Chùa (bảng công đức, tiến độ chùa, mõ) chồng lên nhau đúng như
// trên OBS, kéo dời được mọi thứ ở cả hai trang. Mỗi trang tự lo lớp của mình (thanh trượt, lưu); file này gắn lớp
// CÒN LẠI vào khung của trang đó: iframe xem trước + tay nắm bám theo vị trí thật (đọc từ iframe cùng nguồn), kéo thì
// gửi bản nháp qua postMessage, thả tay mới lưu (/api/chua/controls {khung} | /api/donate/controls {card}/{ticker}).
// Giữ khớp tay nắm trong public/donate-admin/donate.js và public/chua-admin/chua.js.
(() => {
  const kep = (v, a, b) => Math.min(b, Math.max(a, v));
  const tron = (v, n = 10) => Math.round(v * n) / n;
  async function goi(duong, body) {
    const r = await fetch(duong, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Chưa lưu được vị trí.');
    return d;
  }
  function tayNam(tip, nut = []) {
    const h = document.createElement('div'); h.className = 'idol-handle khung-gop'; h.tabIndex = 0; h.hidden = true;
    h.setAttribute('aria-label', tip + ' — kéo để di chuyển');
    const t = document.createElement('span'); t.className = 'idol-tip'; t.textContent = tip + ' · kéo để dời'; h.append(t);
    for (const [lop, kieu, ten] of nut) { const i = document.createElement('i'); i.className = lop; i.dataset.kieu = kieu; i.title = ten; h.append(i); }
    return h;
  }
  // Lớp chung: iframe + vòng bám tay nắm + làm mới trạng thái định kỳ.
  function lop({ stage, size, src, duoi, baoLoi, docTrangThai, tay }) {
    const clip = stage.querySelector('.idol-clip');
    const khung = document.createElement('iframe'); khung.tabIndex = -1; khung.title = 'Lớp phủ (xem trước, không nhận lượt phát)';
    khung.src = src;
    if (duoi) clip.prepend(khung); else clip.append(khung);
    const fit = () => { const [w, h] = size(); Object.assign(khung.style, { width: w + 'px', height: h + 'px', transform: `scale(${stage.clientWidth / w})` }); };
    new ResizeObserver(fit).observe(stage); fit();
    for (const t of tay) stage.append(t.h);
    let hien = false; // chưa đọc trạng thái thì chưa hiện (tránh lớp Chùa hiện nhầm khi trò chưa chạy)
    khung.style.visibility = 'hidden';
    const bam = () => {
      if (stage.offsetParent !== null) {
        const k = stage.clientWidth / size()[0]; let doc = null; try { doc = khung.contentDocument; } catch {}
        for (const t of tay) {
          const el = hien ? t.el(doc) : null;
          if (!el || el.hidden) { t.h.hidden = true; continue; }
          const box = el.getBoundingClientRect(); t.h.hidden = false;
          Object.assign(t.h.style, { left: box.left * k + 'px', top: box.top * k + 'px', width: box.width * k + 'px', height: box.height * k + 'px' });
        }
      }
      requestAnimationFrame(bam);
    };
    requestAnimationFrame(bam);
    const gui = msg => { try { khung.contentWindow?.postMessage(msg, location.origin); } catch {} };
    let keo = false, daDoc = false;
    const lamMoi = async () => { if (keo || (daDoc && document.hidden)) return; daDoc = true; try { const v = await docTrangThai(); hien = v !== false; khung.style.visibility = hien ? '' : 'hidden'; } catch {} };
    lamMoi(); setInterval(lamMoi, 3000);
    // Kéo chung: mode từ data-kieu của nút con (co / rong), không có thì dời.
    for (const t of tay) {
      let d = null;
      t.h.addEventListener('pointerdown', e => {
        if (!t.batDau()) return;
        d = { kieu: e.target.dataset.kieu || 'doi', stage: stage.getBoundingClientRect(), x: e.clientX, y: e.clientY, w: t.h.getBoundingClientRect().width || 1, h: t.h.getBoundingClientRect().height || 1 };
        keo = true; t.h.setPointerCapture(e.pointerId); e.preventDefault();
      });
      t.h.addEventListener('pointermove', e => { if (!d) return; t.keo(d, e.clientX - d.x, e.clientY - d.y, e); gui(t.nhap(true)); });
      const tha = async () => { if (!d) return; d = null; try { await t.luu(); } catch (error) { baoLoi?.(error.message); } finally { keo = false; gui(t.nhap(false)); } };
      t.h.addEventListener('pointerup', tha); t.h.addEventListener('pointercancel', tha);
      t.h.addEventListener('keydown', async e => {
        const b = e.shiftKey ? 5 : 1; const m = { ArrowLeft: [-b, 0], ArrowRight: [b, 0], ArrowUp: [0, -b], ArrowDown: [0, b] }[e.key];
        if (!m || !t.batDau()) return; e.preventDefault(); t.dich(m[0], m[1]);
        try { await t.luu(); } catch (error) { baoLoi?.(error.message); }
      });
    }
    return { fit, lamMoi };
  }

  // Lớp CHÙA gắn vào khung của Trang Donate. Chỉ hiện khi trò Chùa đang chạy (đã mua / dùng thử, bật trò, bộ Chùa).
  function lopChua({ stage, size, baoLoi }) {
    let k = null;
    const P = [['bang', 'bang', 'Bảng công đức'], ['tienDo', 'tien-do', 'Tiến độ chùa'], ['moGo', 'mo-go', 'Mõ thả tim']];
    const tay = P.map(([p, eid, ten]) => {
      let tu = null;
      return {
        h: tayNam(ten, [['card-scale', 'co', 'Kéo để đổi cỡ']]),
        el: doc => doc?.getElementById(eid),
        batDau: () => { if (!k) return false; tu = { ...k[p] }; return true; },
        keo: (d, dx, dy) => {
          if (d.kieu === 'co') k[p].scale = tron(kep(tu.scale * (d.w + dx) / d.w, .4, 2), 100);
          else { k[p].x = tron(kep(tu.x + dx / d.stage.width * 100, 0, 100)); k[p].y = tron(kep(tu.y + dy / d.stage.height * 100, 0, 98)); }
        },
        dich: (dx, dy) => { k[p].x = kep(k[p].x + dx, 0, 100); k[p].y = kep(k[p].y + dy, 0, 98); },
        nhap: con => ({ type: 'gumballz-chua-khung-draft', khung: con ? k : null }),
        luu: async () => { const s = await goi('/api/chua/controls', { khung: k }); k = s.khung || k; },
      };
    });
    return lop({
      stage, size, baoLoi, tay, src: '/chua-overlay/?preview=1',
      docTrangThai: async () => { const s = await goi('/api/chua/'); k = s.khung || null; return !!s.dangChay && !!k; },
    });
  }

  // Lớp DONATE gắn vào khung của trang Chùa: dải Top (dời / độ rộng / cỡ) + khung cảm ơn mẫu (dời / cỡ).
  function lopDonate({ stage, size, baoLoi }) {
    let card = null, ticker = null, tuC = null, tuT = null;
    const TICKER_H = 52; // chiều cao dải ở cỡ 100% (overlay.css), như donate.js
    const tay = [{
      h: tayNam('Khung cảm ơn', [['card-scale', 'co', 'Kéo để đổi cỡ']]),
      el: doc => doc?.getElementById('effect')?.hidden ? null : doc?.getElementById('effect-shell'),
      batDau: () => { if (!card) return false; tuC = { ...card }; return true; },
      keo: (d, dx, dy) => {
        if (d.kieu === 'co') card.scale = tron(kep(tuC.scale * (d.w + dx) / d.w, .4, 1.6), 100);
        else { card.x = tron(kep(tuC.x + dx / d.stage.width * 100, 0, 100)); card.y = tron(kep(tuC.y + dy / d.stage.height * 100, 0, 100)); }
      },
      dich: (dx, dy) => { card.x = kep(card.x + dx, 0, 100); card.y = kep(card.y + dy, 0, 100); },
      nhap: con => ({ type: 'gumballz-card-draft', card: con ? card : null }),
      luu: async () => { const s = await goi('/api/donate/controls', { card }); card = s.card || card; },
    }, {
      h: tayNam('Dải Top', [['ticker-resize', 'rong', 'Kéo để đổi độ rộng'], ['card-scale', 'co', 'Kéo để đổi cỡ']]),
      el: doc => doc?.getElementById('ticker'),
      batDau: () => { if (!ticker) return false; tuT = { ...ticker }; return true; },
      keo: (d, dx, dy, e) => {
        if (d.kieu === 'rong') { const tam = d.stage.left + d.stage.width * tuT.x / 100; ticker.width = tron(kep(Math.abs(e.clientX - tam) * 2 / d.stage.width * 100, 20, 100)); }
        else if (d.kieu === 'co') { const cao = TICKER_H * tuT.scale * d.stage.width / size()[0]; ticker.scale = tron(kep(tuT.scale * (cao + dy) / cao, .6, 2), 100); }
        else { ticker.x = tron(kep(tuT.x + dx / d.stage.width * 100, 0, 100)); ticker.y = tron(kep(tuT.y + dy / d.stage.height * 100, 0, 95)); }
      },
      dich: (dx, dy) => { ticker.x = kep(ticker.x + dx, 0, 100); ticker.y = kep(ticker.y + dy, 0, 95); },
      nhap: con => ({ type: 'gumballz-ticker-draft', ticker: con ? ticker : null }),
      luu: async () => { const s = await goi('/api/donate/controls', { ticker }); ticker = s.ticker || ticker; },
    }];
    return lop({
      stage, size, baoLoi, tay, duoi: true, src: '/donate-overlay/?preview=1&muted=1&mau=1',
      docTrangThai: async () => { const s = await goi('/api/donate/'); card = s.card || null; ticker = s.ticker || null; return true; },
    });
  }

  window.GumballZKhungGop = { lopChua, lopDonate };
})();
