(function(){
'use strict';
const $=id=>document.getElementById(id),root=$('hu-ai');if(!root)return;
let state,busy=false,sending=false,applying=false,requestId=null,order=null,menuId=null,undoId=null,signature='',packageSignature='',topupSending=false;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const notify=x=>{$('hu-ai-bao').textContent=x;},pending=j=>['GIU','CHO','DANG_CHAY'].includes(j.trangThai);
const imageUrl=id=>`/api/hu-qua-ai/${encodeURIComponent(id)}/anh`;
const config=()=>window.LopPhuAdmin?.layState?.()?.config?.hu;
// Cây thông Noel riêng (02-12-2026): cùng form, yeuCau.loai="cay", giá + ưu đãi riêng (state.cay), áp dụng vào skin "noel-rieng".
const loai=()=>root.dataset.loai==='cay'?'cay':'hu',laCayJ=j=>j?.yeuCau?.loai==='cay';
const bao=()=>loai()==='cay'?(state?.cay||{}):(state||{});
const dangDung=j=>{const c=config();return Boolean(c?.anhRieng?.includes(j.id)&&(laCayJ(j)?c.skin==='noel-rieng':c.skin==='custom'));};
async function api(p='',body){const r=await fetch('/api/hu-qua-ai'+p,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw new Error(d.error||'Không thực hiện được yêu cầu.');return d;}
const guides={'hu-ai-ten':'1 · Chữ được vẽ liền trên bảng tên hoặc thân hũ. Nhập đúng tên và dấu tiếng Việt.','hu-ai-anh':'2 · Ảnh dùng tạo nhân vật chibi nhỏ cạnh hũ. Không bắt buộc, không cần đổi tên tệp.','hu-ai-phong-cach':'3 · Viết hình dáng, màu và chất liệu cùng nhau: bát hương thấp, tách trà có quai, vạc ba chân…'};
const guidesCay={'hu-ai-ten':'1 · Tên vẽ liền trên băng rôn chậu cây, kiểu chữ theo phong cách nhân vật. Nhập đúng dấu tiếng Việt.','hu-ai-anh':'2 · Ảnh dùng tạo chibi ngồi góc dưới cây, cầm hộp quà. Không bắt buộc.','hu-ai-phong-cach':'3 · Viết kiểu trang trí và màu: kẹo hồng pastel, đỏ vàng đèn lồng, băng tuyết xanh bạc… Dáng cây giữ nguyên để quà treo đúng cành.'};
function guide(id){const cay=root.dataset.loai==='cay',g=cay?guidesCay:guides;$('hu-ai-guide').textContent=g[id]||(cay?'Rê chuột vào phần 1, 2 hoặc 3 để xem vùng tương ứng trên cây mẫu.':'Rê chuột vào phần 1, 2 hoặc 3 để xem vùng tương ứng trên hũ mẫu.');$('hu-ai-demo-stage').dataset.highlight=id||'';root.querySelectorAll('[data-guide]').forEach(b=>b.classList.toggle('is-active',b.dataset.guide===id));}
let hoverGuide=null;
const focusedGuide=()=>document.activeElement?.closest('[data-demo-guide],[data-guide]')?.dataset;
const syncGuide=()=>{const f=focusedGuide();guide(hoverGuide||f?.demoGuide||f?.guide);};
root.querySelectorAll('[data-guide],[data-demo-guide]').forEach(el=>{el.addEventListener('mouseenter',()=>{hoverGuide=el.dataset.guide||el.dataset.demoGuide;syncGuide();});el.addEventListener('mouseleave',()=>{hoverGuide=null;syncGuide();});el.addEventListener('focusin',syncGuide);el.addEventListener('focusout',()=>queueMicrotask(syncGuide));});
root.querySelectorAll('[data-guide]').forEach(b=>b.onclick=()=>{guide(b.dataset.guide);$(b.dataset.guide).focus();});
Object.keys(guides).forEach(id=>$(id).addEventListener('focus',()=>guide(id)));
root.querySelectorAll('[data-shape]').forEach(b=>b.onclick=()=>{$('hu-ai-phong-cach').value=b.dataset.shape;requestId=null;guide('hu-ai-phong-cach');});
const stock=$('hu-skin');if(stock){const old=stock.closest('.lp-dong-skin');$('hu-ai-defaults').append(stock);if(old)old.hidden=true;stock.addEventListener('contextmenu',e=>{e.preventDefault();notify('Hũ mặc định không thể xóa.');});}
function library(force=false){
 const jobs=state?.thietKe||[],sig=JSON.stringify(jobs.map(j=>[j.id,j.trangThai,j.loi]))+config()?.skin+config()?.anhRieng;
 if(!force&&sig===signature)return;signature=sig;
 $('hu-ai-so-luong').textContent=jobs.filter(j=>j.trangThai==='XONG').length+(stock?.querySelectorAll('[data-skin]').length||0);
 $('hu-ai-kho').innerHTML=jobs.map(j=>{const done=j.trangThai==='XONG',wait=pending(j),active=done&&dangDung(j);return `<article class="hu-ai-card ${wait?'is-pending':''} ${active?'is-active':''}" data-jar-id="${esc(j.id)}" title="${esc(j.yeuCau.ten)}${done?' · Chuột phải để xóa':''}">${laCayJ(j)?'<span class="hu-ai-card-loai">🎄 Cây</span>':''}<button type="button" class="hu-jar-thumb" ${done?`data-ap="${esc(j.id)}"`:'disabled'}>${done?`<img src="${imageUrl(j.id)}" alt="${esc(j.yeuCau.ten)}" loading="lazy" />`:`<span class="hu-jar-placeholder">${wait?'<span class="gumballz-brand-loader gumballz-brand-loader--tile" aria-hidden="true"></span>':'!'}</span>`}<span class="hu-jar-badge">${active?'Đang dùng':done?(laCayJ(j)?'Cây riêng':'Hũ riêng'):wait?'Đang tạo':'Lỗi · hoàn KC'}</span></button><b>${esc(j.yeuCau.ten)}</b>${!done?`<small>${esc(j.loi||'Đang thiết kế…')}</small>`:''}</article>`;}).join('');
 root.querySelectorAll('[data-ap], [data-skin]').forEach(b=>b.disabled=applying);
}
function render(){
 $('hu-ai-vi').textContent=`${Number(state.vi?.soDu||0).toLocaleString('vi-VN')} KC`;
 const g=bao(),cay=loai()==='cay',don=cay?'cây':'hũ',price=g.gia,wait=state.thietKe?.find(pending);
 $('hu-ai-tao').textContent=sending?'Đang gửi…':wait?'Đang thiết kế…':price?`Tạo ${cay?'cây thông':'hũ'} · ${price} KC`:'Chưa mở thiết kế';
 $('hu-ai-tao').disabled=sending||Boolean(wait)||!state.sanSang||!price||state.vi.soDu<price;
 const o=g.uuDai,discount=o?.conLai>0&&Number(g.giaGoc)>Number(price);
 $('hu-ai-gia').innerHTML=price?`<strong>${esc(price)} KC</strong>${discount?`<del aria-label="Giá thường ${esc(g.giaGoc)} KC">${esc(g.giaGoc)} KC</del>`:''}<span>/ ${don}${discount?` · ${o.tongLuot>1?esc(o.tongLuot)+' lần đầu':'lần đầu'}`:''}</span><small>PNG trong suốt</small>`:(cay&&state.cay&&!state.cay.gia?'Cây thông riêng chưa mở bán.':'Đang cập nhật giá…');
 const offer=$('hu-ai-uu-dai');if(offer){offer.hidden=!o;offer.textContent=!o?'':discount?`Còn ${o.conLai}/${o.tongLuot} lượt ưu đãi · Sau đó ${g.giaGoc} KC/${don}.`:`Đã dùng hết ${o.tongLuot} lượt ưu đãi · Giá hiện tại ${g.giaGoc} KC/${don}.`;}
 if(wait)notify('Xong sẽ tự hiện trong kho bên dưới.');else if(!state.sanSang)notify('Dịch vụ thiết kế đang tạm nghỉ.');else if(price&&state.vi.soDu<price)notify(`Cần ${price} KC. Nạp thêm để tạo ${don}.`);
 $('hu-ai-demo-stage').classList.toggle('is-creating',sending||Boolean(wait));$('hu-ai-process-title').textContent=sending?'Đang gửi ý tưởng…':wait?.trangThai==='DANG_CHAY'?(laCayJ(wait)?'Đang tạo cây thông của bạn…':'Đang tạo hũ của bạn…'):'Ý tưởng đang chờ dựng…';
 $('hu-ai-phong-cach-goi-y').innerHTML=(state.goiYPhongCach?.muc||[]).slice(0,4).map(p=>`<button type="button" data-phong-cach="${esc(p.ma)}">${esc(p.ten)}</button>`).join('');
 renderPackages();showPackage();library();
}
function selectedPackage(){const value=$('hu-ai-goi').querySelector('input:checked')?.value;return state?.goiNap?.find(g=>g.ma===value);}
function renderPackages(){
 const packages=state?.goiNap||[],next=JSON.stringify(packages),container=$('hu-ai-goi');
 if(next!==packageSignature){
  const selected=selectedPackage()?.ma||packages[0]?.ma;packageSignature=next;
  container.innerHTML=packages.length?packages.map(g=>`<label class="hu-topup-option"><input type="radio" name="hu-ai-goi" value="${esc(g.ma)}" ${g.ma===selected?'checked':''}/><span class="hu-topup-card"><i class="hu-topup-check" aria-hidden="true">✓</i><strong>${esc(g.kc==null?g.ten:Number(g.kc).toLocaleString('vi-VN')+' KC')}</strong><span class="hu-topup-price">${Number(g.vnd).toLocaleString('vi-VN')}đ</span></span></label>`).join(''):'<p class="hu-topup-empty" role="status">Chưa tải được gói nạp. Vui lòng thử lại.</p>';
 }
 container.querySelectorAll('input').forEach(input=>{input.disabled=topupSending;});
 $('hu-ai-nap').disabled=topupSending||!selectedPackage();
}
function showPackage(){const g=selectedPackage(),summary=$('hu-ai-goi-summary');if(summary)summary.textContent=g?`Đã chọn ${g.kc==null?g.ten:Number(g.kc).toLocaleString('vi-VN')+' KC'} · ${Number(g.vnd).toLocaleString('vi-VN')}đ`:'';}
$('hu-ai-goi').addEventListener('change',showPackage);
async function refresh(){if(busy)return;busy=true;try{const walletAccount=window.GumballZKc?.account;state=await api();window.GumballZKc?.updateWallet(state.vi,walletAccount);render();}catch(e){notify(e.message);if(!state)$('hu-ai-goi').innerHTML='<p class="hu-topup-empty" role="status">Chưa tải được gói nạp. Vui lòng thử lại sau.</p>';}finally{busy=false;}}
const readFile=f=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('Không đọc được ảnh.'));r.readAsDataURL(f);});
function clearPhoto(){$('hu-ai-anh').value='';$('hu-ai-tham-chieu').hidden=true;$('hu-ai-tham-chieu').removeAttribute('src');$('hu-ai-bo-anh').hidden=true;$('hu-ai-anh-nhan').textContent='＋ Chọn ảnh nhân vật';requestId=null;}
$('hu-ai-anh').addEventListener('change',async()=>{const f=$('hu-ai-anh').files[0];requestId=null;if(!f)return clearPhoto();if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>6*1024*1024){clearPhoto();return notify('Chọn PNG, JPG hoặc WebP tối đa 6 MB.');}try{const src=await readFile(f);if($('hu-ai-anh').files[0]!==f)return;$('hu-ai-tham-chieu').src=src;$('hu-ai-tham-chieu').hidden=false;$('hu-ai-bo-anh').hidden=false;$('hu-ai-anh-nhan').textContent='Đã chọn ảnh · Bấm để đổi';}catch(e){clearPhoto();notify(e.message);}});
$('hu-ai-bo-anh').onclick=clearPhoto;
$('hu-ai-phong-cach-goi-y').onclick=e=>{const b=e.target.closest('[data-phong-cach]'),p=state?.goiYPhongCach?.muc?.find(p=>p.ma===b?.dataset.phongCach);if(p){$('hu-ai-phong-cach').value=p.moTa;requestId=null;guide('hu-ai-phong-cach');}};
$('hu-ai-form').addEventListener('input',()=>{requestId=null;});
$('hu-ai-form').addEventListener('submit',async e=>{e.preventDefault();if(sending||!state||$('hu-ai-tao').disabled)return;sending=true;render();notify('Đang gửi ý tưởng…');try{requestId||=crypto.randomUUID();const f=$('hu-ai-anh').files[0];await api('',{id:requestId,loai:loai(),gia:bao().gia,ten:$('hu-ai-ten').value.trim(),phongCach:$('hu-ai-phong-cach').value.trim(),nhanVat:Boolean(f),anh:f?await readFile(f):undefined});requestId=null;notify(loai()==='cay'?'Đã gửi. Cây thông xong sẽ tự vào kho.':'Đã gửi. Hũ xong sẽ tự vào kho.');}catch(e){notify(e.message);}finally{sending=false;await refresh();if(state)render();}});
async function openJar(id,download=false){try{const d=await api(`/${id}/cai`,{});if(download){const a=document.createElement('a');a.href=d.url;a.download=`${d.loai==='cay'?'cay-thong':'hu'}-${id}.png`;a.click();return;}$('hu-ai-ket-qua').src=d.url;$('hu-ai-xem').showModal();}catch(e){notify(e.message);}}
async function applyJar(id){
 if(applying)return;applying=true;notify('Đang áp dụng hũ…');
 const buttons=root.querySelectorAll('[data-ap], [data-skin]');buttons.forEach(b=>b.disabled=true);
 try{const d=await api(`/${id}/cai`,{});const cay=d.loai==='cay'||laCayJ(state?.thietKe?.find(j=>j.id===id));const c=await window.LopPhuAdmin.luu({hu:{skin:cay?'noel-rieng':'custom',anhRieng:d.url,tieuDe:d.ten}});if(!c)throw new Error('Không lưu được hũ.');notify(cay?'Đã áp dụng cây thông.':'Đã áp dụng hũ.');void api(`/${id}/yeu-thich`,{}).catch(()=>{});}
 catch(e){notify(e.message);}finally{applying=false;buttons.forEach(b=>b.disabled=false);library(true);}
}
$('hu-ai-kho').onclick=e=>{const b=e.target.closest('[data-ap]');if(b&&!b.disabled)void applyJar(b.dataset.ap);};
const menu=$('hu-ai-context');const closeMenu=()=>{menu.hidden=true;};
$('hu-ai-kho').addEventListener('contextmenu',e=>{const card=e.target.closest('[data-jar-id]');if(!card)return;e.preventDefault();const j=state.thietKe.find(j=>j.id===card.dataset.jarId);if(!j||pending(j))return;menuId=j.id;$('hu-ai-context-open').hidden=j.trangThai!=='XONG';$('hu-ai-context-download').hidden=j.trangThai!=='XONG';menu.hidden=false;menu.style.left=Math.max(8,Math.min(e.clientX,innerWidth-190))+'px';menu.style.top=Math.max(8,Math.min(e.clientY,innerHeight-145))+'px';$('hu-ai-context-delete').focus();});
$('hu-ai-context-open').onclick=()=>{closeMenu();void openJar(menuId);};$('hu-ai-context-download').onclick=()=>{closeMenu();void openJar(menuId,true);};
$('hu-ai-context-delete').onclick=async()=>{closeMenu();const id=menuId;if(!id||!state.thietKe.some(j=>j.id===id&&!pending(j)))return;try{const jx=state.thietKe.find(j=>j.id===id);if(jx&&dangDung(jx)){if(!await window.LopPhuAdmin.luu({hu:{skin:laCayJ(jx)?'noel':'cute'}}))throw new Error('Không đổi được hũ đang dùng, chưa xóa.');}await api(`/${id}/kho`,{});undoId=id;$('hu-ai-undo').hidden=false;await refresh();}catch(e){notify(e.message);}};
$('hu-ai-hoan-tac').onclick=async()=>{if(!undoId)return;try{await api(`/${undoId}/kho`,{khoiPhuc:true});undoId=null;$('hu-ai-undo').hidden=true;await refresh();}catch(e){notify(e.message);}};
document.addEventListener('click',e=>{if(!menu.contains(e.target))closeMenu();});document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu();});window.addEventListener('resize',closeMenu);document.addEventListener('scroll',closeMenu,true);
$('hu-ai-nap').onclick=async()=>{const goi=selectedPackage();if(!goi||topupSending)return;topupSending=true;renderPackages();try{const d=await api('/nap',{goi:goi.ma});order=d.maDon;$('hu-ai-qr').src=d.qr;$('hu-ai-don-chu').textContent=`${Number(d.soTien).toLocaleString('vi-VN')}đ → ${d.soKc} KC\nNội dung: ${d.maDon}\n${d.bank.bankCode} · ${d.bank.accountNumber}\n${d.bank.accountName}`;$('hu-ai-don-trang-thai').textContent='Đang chờ thanh toán. KC tự vào ví khi tiền về.';$('hu-ai-nap-goi').close();$('hu-ai-don').showModal();}catch(e){notify(e.message);}finally{topupSending=false;renderPackages();}};
$('hu-ai-lam-moi').onclick=refresh;$('hu-ai-mo-nap').onclick=()=>$('hu-ai-nap-goi').showModal();root.querySelectorAll('[data-dong]').forEach(b=>b.onclick=()=>$(b.dataset.dong).close());
window.addEventListener('lop-phu-ve',()=>{if(state)library();});
setInterval(async()=>{if(document.hidden)return;if(order&&$('hu-ai-don').open){try{const d=await api('/nap/'+encodeURIComponent(order));if(d.trangThai==='DA_NAP'){order=null;$('hu-ai-don-trang-thai').textContent='Đã nạp KC vào ví.';await refresh();}else if(new Date(d.hetHan).getTime()<Date.now()){order=null;$('hu-ai-don-trang-thai').textContent='Đơn đã hết hạn. Tạo đơn mới nếu chưa chuyển khoản.';}}catch(e){$('hu-ai-don-trang-thai').textContent=e.message;}}if(!state?.sanSang||state?.thietKe?.some(pending))await refresh();},5000);
function chonLoai(l){root.dataset.loai=l;requestId=null;const cay=l==='cay';
 root.querySelectorAll('.hu-ai-loai [data-loai]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.loai===l)));
 root.querySelectorAll('[data-chu-hu]').forEach(e=>e.hidden=cay);root.querySelectorAll('[data-chu-cay]').forEach(e=>e.hidden=!cay);
 root.querySelector('.hu-jar-examples').hidden=cay;root.querySelector('.hu-tree-examples').hidden=!cay;$('hu-ai-phong-cach-goi-y').hidden=cay;
 $('hu-ai-tieu-de').textContent=cay?'Thiết kế cây thông Noel riêng':'Thiết kế hũ riêng';
 $('hu-ai-demo-caption').textContent=cay?'GumballZ · Cây thông mẫu':'GumballZ · Sản phẩm mẫu';
 $('hu-ai-phong-cach').placeholder=cay?'Ví dụ: cây thông đỏ – vàng kim, đèn lồng đỏ, quả châu vàng, rồng nhỏ dễ thương quấn quanh':'Ví dụ: bát hương tròn thấp, miệng rộng, men xanh ngọc, hoa sen vàng, phong cách 3D dễ thương';
 syncGuide();if(state)render();}
// Ảnh cây thông qua gói vá ngầm chỉ có bản .svg bọc ảnh (gói không mang png/webp): hỏng thì đổi sang .svg.
document.querySelectorAll('img[data-du-phong-svg]').forEach(im=>{const doi=()=>{if(im.dataset.daDoi)return;im.dataset.daDoi='1';im.src=im.src.replace(/\.(png|webp)(\?|$)/i,'.svg$2');};im.addEventListener('error',doi);if(im.complete&&im.currentSrc&&!im.naturalWidth)doi();});
root.dataset.loai='hu';root.querySelectorAll('.hu-ai-loai [data-loai]').forEach(b=>b.onclick=()=>chonLoai(b.dataset.loai));
refresh().then(()=>{const url=new URL(location.href);if(url.searchParams.get('napKc')==='1'){url.searchParams.delete('napKc');history.replaceState(null,'',url.pathname+url.search+url.hash);$('hu-ai-nap-goi').showModal();}});
})();
