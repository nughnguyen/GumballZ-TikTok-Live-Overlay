(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const root = $('hu-ai');
  if (!root) return;
  let state, dangTao = false, idGui = null, donNap = null, busy = false;
  const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const bao = x => { $('hu-ai-bao').textContent = x; };
  const mauTuAnh = () => root.querySelector('[name="hu-ai-nguon-mau"]:checked')?.value === 'anh';
  function capNhatAnh() {
    const coAnh = Boolean($('hu-ai-anh').files[0]);
    const coMau = Boolean($('hu-ai-anh-mau').files[0]);
    const theoAnh = mauTuAnh();
    $('hu-ai-tong-mau').required = !theoAnh;
    $('hu-ai-tong-mau').placeholder = theoAnh ? 'Điều chỉnh thêm (tùy chọn)…' : 'Hồng pastel, trắng ngọc trai…';
    $('hu-ai-anh-mau').required = theoAnh;
    $('hu-ai-mau-upload').hidden = !theoAnh;
    $('hu-ai-mau-goi-y').textContent = theoAnh ? (coMau ? 'Chỉ lấy tông màu từ ảnh này; có thể ghi thêm điều chỉnh.' : 'Thêm ảnh màu riêng, độc lập với ảnh nhân vật.') : 'Nhập các màu bạn muốn phối trên hũ.';
    $('hu-ai-bo-anh').hidden = !coAnh;
    $('hu-ai-anh-nhan').textContent = coAnh ? $('hu-ai-anh').files[0].name : '＋ Thêm ảnh nhân vật';
    $('hu-ai-bo-mau').hidden = !coMau;
    $('hu-ai-mau-nhan').textContent = coMau ? $('hu-ai-anh-mau').files[0].name : '＋ Thêm ảnh tông màu';
  }
  root.querySelectorAll('[name="hu-ai-nguon-mau"]').forEach(r => r.addEventListener('change', capNhatAnh));
  async function api(p = '', body) {
    const r = await fetch('/api/hu-qua-ai' + p, body === undefined ? {} : { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) });
    const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Không thực hiện được yêu cầu.'); return d;
  }
  function ve() {
    $('hu-ai-vi').textContent = `${Number(state.vi?.soDu || 0).toLocaleString('vi-VN')} KC`;
    const g = state.gia;
    $('hu-ai-tao').textContent = g ? `Thiết kế · ${g} KC` : 'Chưa mở thiết kế';
    const jobs = state.thietKe || [];
    $('hu-ai-so-luong').textContent = jobs.length;
    const goiY = state.goiYPhongCach;
    $('hu-ai-phong-cach-goi-y').innerHTML = goiY?.muc?.length ? `<small>${goiY.phoBien ? 'Được ưa thích' : 'Gợi ý'}:</small>` + goiY.muc.slice(0,4).map(p => `<button type="button" data-phong-cach="${esc(p.ma)}">${esc(p.ten)}</button>`).join('') : '';
    const cho = jobs.some(j => ['GIU','CHO','DANG_CHAY'].includes(j.trangThai));
    $('hu-ai-tao').disabled = dangTao || cho || !state.sanSang || !g || state.vi.soDu < g;
    $('hu-ai-gia').textContent = !state.sanSang ? 'Máy chủ chưa mở dịch vụ thiết kế riêng.' : cho ? 'Hũ đang được thiết kế. Bạn có thể rời trang và quay lại xem kết quả.' : state.vi.soDu < g ? `Cần ${g} KC để thiết kế. Hãy nạp KC vào ví.` : `Mỗi lần tạo ${g} KC. Tạo lại là một lượt mới; lỗi tạo ảnh được hoàn KC.`;
    const nap = $('hu-ai-goi');
    const selected = nap.value;
    nap.innerHTML = (state.goiNap || []).map(g => `<option value="${esc(g.ma)}">${esc(g.ten)} · ${Number(g.vnd).toLocaleString('vi-VN')}đ</option>`).join('');
    if ([...nap.options].some(o => o.value === selected)) nap.value = selected;
    $('hu-ai-nap').disabled = !nap.options.length;
    $('hu-ai-kho').innerHTML = jobs.map(j => `<article class="hu-ai-card"><b>${esc(j.yeuCau.ten)}</b><small>${esc(j.yeuCau.phongCach)} · ${j.gia} KC</small><p>${esc(({GIU:'Đang giữ KC…',CHO:'Đang chờ thiết kế…',DANG_CHAY:'AI đang thiết kế…',XONG:'Thiết kế đã sẵn sàng',LOI:j.loi || 'Thiết kế lỗi, KC được hoàn'})[j.trangThai] || j.trangThai)}</p>${j.trangThai === 'XONG' ? `<div class="hu-ai-actions"><button type="button" class="btn" data-ap="${esc(j.id)}">Xem & áp dụng</button><button type="button" class="btn" data-tai="${esc(j.id)}">Tải PNG</button></div>` : ''}</article>`).join('') || '<p class="lp-goi-y">Những hũ bạn thiết kế sẽ được lưu ở đây.</p>';
  }
  async function lamMoi() {
    if (busy) return;
    busy = true;
    try { state = await api(); ve(); } catch(e) { bao(e.message); } finally { busy = false; }
  }
  const docAnh = file => new Promise((resolve,reject) => { const r = new FileReader(); r.onload=()=>resolve(r.result); r.onerror=()=>reject(new Error('Không đọc được ảnh.')); r.readAsDataURL(file); });
  function noiAnh(inputId, previewId, clearId) {
    $(inputId).addEventListener('change', async () => {
    const f = $(inputId).files[0]; $(previewId).hidden = true; idGui=null;
    if (!f) { capNhatAnh(); return; }
    if (!['image/png','image/jpeg','image/webp'].includes(f.type) || f.size > 6*1024*1024) { $(inputId).value=''; capNhatAnh(); bao('Chọn PNG, JPG hoặc WebP tối đa 6 MB.'); return; }
    try { const src = await docAnh(f); if ($(inputId).files[0] !== f) return; $(previewId).src = src; $(previewId).hidden = false; capNhatAnh(); }
    catch(e) { $(inputId).value=''; capNhatAnh(); bao(e.message); }
  });
    $(clearId).addEventListener('click', () => { $(inputId).value=''; $(previewId).hidden=true; $(previewId).removeAttribute('src'); idGui=null; capNhatAnh(); });
  }
  noiAnh('hu-ai-anh','hu-ai-tham-chieu','hu-ai-bo-anh');
  noiAnh('hu-ai-anh-mau','hu-ai-mau-preview','hu-ai-bo-mau');
  $('hu-ai-phong-cach-goi-y').addEventListener('click', e => {
    const b=e.target.closest('[data-phong-cach]');
    const p=state?.goiYPhongCach?.muc?.find(p=>p.ma===b?.dataset.phongCach);
    if(p){$('hu-ai-phong-cach').value=p.moTa;idGui=null;}
  });
  $('hu-ai-form').addEventListener('input', () => { idGui = null; });
  $('hu-ai-form').addEventListener('submit', async e => {
    e.preventDefault(); if (dangTao || !state || $('hu-ai-tao').disabled) return;
    dangTao = true; ve(); bao('Đang gửi yêu cầu…');
    try {
      idGui ||= crypto.randomUUID();
      const f = $('hu-ai-anh').files[0];
      const fMau=$('hu-ai-anh-mau').files[0];
      if (mauTuAnh() && !fMau) throw new Error('Thêm ảnh tông màu riêng.');
      const mau = $('hu-ai-tong-mau').value.trim();
      await api('', {id:idGui, gia:state.gia, ten:$('hu-ai-ten').value.trim(), phongCach:$('hu-ai-phong-cach').value.trim(), tongMau:mau, nguonMau:mauTuAnh()?'anh':'chu', nhanVat:Boolean(f), anh:f ? await docAnh(f) : undefined, anhMau:mauTuAnh() && fMau ? await docAnh(fMau) : undefined});
      idGui = null; bao('Đã gửi thiết kế. KC đang được giữ đến khi có kết quả.');
    } catch(e) { bao(e.message); } finally { dangTao = false; await lamMoi(); }
  });
  $('hu-ai-kho').addEventListener('click', async e => {
    const b = e.target.closest('[data-ap],[data-tai]'); if (!b) return;
    const id = b.dataset.ap || b.dataset.tai; b.disabled = true;
    try {
      const d = await api(`/${id}/cai`, {});
      if (b.dataset.tai) { const a=document.createElement('a'); a.href=d.url; a.download=`hu-${id}.png`; a.click(); }
      else {
        $('hu-ai-ket-qua').src=d.url;
        $('hu-ai-xem').showModal();
        $('hu-ai-ap-dung').onclick = async () => {
          $('hu-ai-ap-dung').disabled = true;
          try { const cfg=await window.LopPhuAdmin.luu({hu:{skin:'custom',anhRieng:d.url,tieuDe:d.ten}}); if(!cfg) throw new Error('Không lưu được cài đặt hũ.'); $('hu-ai-xem').close(); bao('Đã áp dụng hũ thiết kế riêng.'); void api(`/${id}/yeu-thich`,{}).catch(()=>{}); }
          catch(e) { bao(e.message); } finally { $('hu-ai-ap-dung').disabled = false; }
        };
      }
    } catch(e) { bao(e.message); } finally { b.disabled = false; }
  });
  $('hu-ai-nap').addEventListener('click', async () => {
    $('hu-ai-nap').disabled=true;
    try {
      const d=await api('/nap',{goi:$('hu-ai-goi').value}); donNap=d.maDon;
      $('hu-ai-qr').src=d.qr;
      $('hu-ai-don-chu').textContent=`${Number(d.soTien).toLocaleString('vi-VN')}đ → ${d.soKc} KC · Nội dung: ${d.maDon}. ${d.bank.bankCode} · ${d.bank.accountNumber} · ${d.bank.accountName}`;
      $('hu-ai-don-trang-thai').textContent='Đang chờ thanh toán. KC tự vào ví khi tiền về.';
      $('hu-ai-nap-goi').close(); $('hu-ai-don').showModal();
    } catch(e) { bao(e.message); } finally { $('hu-ai-nap').disabled=false; }
  });
  $('hu-ai-lam-moi').addEventListener('click', lamMoi);
  $('hu-ai-mo-nap').addEventListener('click', () => $('hu-ai-nap-goi').showModal());
  root.querySelectorAll('[data-dong]').forEach(b=>b.onclick=()=>$(b.dataset.dong).close());
  setInterval(async () => {
    if (document.hidden) return;
    if (donNap && $('hu-ai-don').open) {
      try {
        const d=await api('/nap/'+encodeURIComponent(donNap));
        if (d.trangThai==='DA_NAP') { donNap=null; $('hu-ai-don-trang-thai').textContent='Đã nạp KC vào ví.'; await lamMoi(); }
        else if (new Date(d.hetHan).getTime()<Date.now()) { donNap=null; $('hu-ai-don-trang-thai').textContent='Đơn đã hết hạn. Đóng hộp này và tạo đơn mới nếu chưa chuyển khoản.'; }
        else if (d.trangThai==='THIEU') $('hu-ai-don-trang-thai').textContent='Tiền nhận chưa đủ. Vui lòng kiểm tra số tiền và nội dung chuyển khoản.';
      } catch(e) { $('hu-ai-don-trang-thai').textContent=e.message; }
    }
    if (state?.thietKe?.some(j=>['GIU','CHO','DANG_CHAY'].includes(j.trangThai))) await lamMoi();
  }, 5000);
  capNhatAnh(); lamMoi();
})();
