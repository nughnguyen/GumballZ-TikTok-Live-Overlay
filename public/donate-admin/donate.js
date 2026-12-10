(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const money=value=>new Intl.NumberFormat('vi-VN').format(value||0)+'đ';
  const types={thanks:'Lời cảm ơn',voice:'Giọng nói',mystery:'Hộp bí ẩn',duck:'Đua vịt',dice:'Xúc xắc',wheel:'Vòng quay',quiz:'Đố vui Idol',claw:'Gắp thú'};
  const statuses={completed:'Đã phát',skipped:'Đã bỏ qua',expired:'Quá hạn / gián đoạn'};
  let state={};let sepayOpened=false;let currentConfig=null;let loading=false;let configLoading=false;let formDirty=false;let pendingControl=false;let lastConfigAt=0;
  async function api(path='',body){const response=await fetch('/api/donate'+path,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const result=await response.json();if(!response.ok)throw new Error(result.error||'Chưa thực hiện được thao tác Donate.');return result;}
  function notice(message,error=false){$('notice').textContent=message;$('notice').classList.toggle('error',error);$('notice').hidden=!message;}
  // SePay chỉ báo tiền vào tài khoản ảo (VA) với các ngân hàng này (developer.sepay.vn → Ngân hàng nào hỗ trợ webhook).
  const CHI_VA={vcb:'Vietcombank',vietcombank:'Vietcombank',msb:'MSB',ocb:'OCB',klb:'KienlongBank',kienlongbank:'KienlongBank',bidv:'BIDV'};
  function goiYVa(){
    const ma=$('bank-code').value.trim().toLowerCase().replace(/\s/g,'');const ten=CHI_VA[ma];const hop=$('bank-va');hop.hidden=!ten;if(!ten)return;
    hop.innerHTML=ten==='Vietcombank'
      ?'<b>Vietcombank + SePay chỉ nhận tiền vào tài khoản ảo (VA)</b>, và chỉ với tài khoản <b>doanh nghiệp / hộ kinh doanh</b> — tài khoản VCB cá nhân không kết nối được (dùng MB, ACB, TPBank, VietinBank, Sacombank… thay thế). Cách làm: my.sepay.vn → Tài khoản ngân hàng → Vietcombank → <b>tạo VA</b>; nhập <b>số VA</b> vào ô Số tài khoản ở trên (mã QR sẽ chuyển vào VA); khi tạo webhook, tick đúng VA đó.'
      :`<b>${ten} + SePay chỉ báo tiền vào tài khoản ảo (VA)</b>${ten==='BIDV'?' (BIDV cá nhân / hộ kinh doanh; BIDV doanh nghiệp nhận được cả tài khoản chính)':''}. Tạo VA trong my.sepay.vn rồi nhập <b>số VA</b> vào ô Số tài khoản; khi tạo webhook, tick đúng VA đó.`;
  }
  $('bank-code').addEventListener('input',goiYVa);
  function paintConfig(data){
    const profile=data.config||data.profile||{};currentConfig=profile;
    if(!formDirty){$('display-name').value=profile.displayName||'';$('slug').value=profile.slug||'';$('bank-code').value=profile.bank?.bankCode||'';$('account-number').value=profile.bank?.accountNumber||'';$('account-name').value=profile.bank?.accountName||'';goiYVa();$('public-enabled').checked=!!profile.enabled;window.GumballZDonateDesign.set(profile);}
    const url=profile.donateUrl||profile.url||data.setup?.donateUrl||'';
    $('donor-url').value=url;if(url)window.GumballZDonateDesign.setOrigin(url);const link=$('open-donor');try{const target=new URL(url);link.hidden=target.protocol!=='https:';if(!link.hidden)link.href=target.href;}catch{link.hidden=true;}$('webhook-url').value=data.setup?.webhookUrl||'';
    $('setup-issues').replaceChildren();for(const issue of data.setup?.issues||[]){const row=document.createElement('p');row.textContent=issue;$('setup-issues').append(row);}
    sepaySteps(profile,data.setup||{});
    $('cloud-status').textContent=data.setup?.ready?'Đã sẵn sàng':data.setup?.webhookVerifiedAt?'Đã xác minh, cần hoàn tất cấu hình':'Chưa xác minh webhook';
  }
  // Đánh dấu ✓ từng bước của hướng dẫn SePay theo trạng thái máy chủ trả về; chưa xong thì mở sẵn phần hướng dẫn.
  function sepaySteps(profile,setup){
    const bank=profile.bank||{};const hasBank=!!(bank.bankCode&&bank.accountNumber&&bank.accountName);
    $('sepay-bank').textContent=hasBank?`${bank.bankCode} · ${bank.accountNumber} · ${bank.accountName}`:'chưa nhập — điền mục 02 trước';
    const done={account:hasBank&&!!setup.webhookVerifiedAt,key:!!setup.hasWebhookSecret,webhook:!!setup.webhookVerifiedAt,verify:!!setup.webhookVerifiedAt,real:!!setup.ready&&!!(state.history||[]).length};
    for(const item of document.querySelectorAll('[data-sepay]'))item.classList.toggle('xong',!!done[item.dataset.sepay]);
    $('sepay-summary').textContent=setup.webhookVerifiedAt?'Đã kết nối — tiền về là tự lên sóng':'Chưa kết nối · làm một lần, khoảng 5 phút';
    if(!setup.webhookVerifiedAt&&!sepayOpened){sepayOpened=true;$('sepay-setup').open=true;}
  }
  // Dải Top donate — chỉnh trên màn "Idol thấy" (cột phải), chung một khung với khung cảm ơn.
  // x = tâm ngang (%), y = mép trên (%), width (%), scale (0,6–2) — đúng như server/donate.js lưu.
  let ticker={enabled:true,x:50,y:3,width:70,scale:1,style:'keo'};
  // Màu / kiểu của dải đi theo Bộ giao diện (mục 01) — không còn chọn riêng.
  const TICKER_H=52;// chiều cao dải (px của nguồn OBS) khi cỡ 100% (overlay.css)
  function draftToLive(value){try{$('idol-live').contentWindow?.postMessage({type:'gumballz-ticker-draft',ticker:value},location.origin);}catch{}}
  function paintTicker(){
    const scale=Number(ticker.scale)||1;
    $('ticker-enabled').checked=!!ticker.enabled;
    $('ticker-scale').value=Math.round(scale*100);$('ticker-scale-value').textContent=Math.round(scale*100)+'%';
    $('ticker-width').value=Math.round(ticker.width);$('ticker-width-value').textContent=Math.round(ticker.width)+'%';
    const top=state.top||[];
    $('ticker-hint').textContent=(!ticker.enabled?'Dải Top đang tắt. ':top.length?`Đang có ${top.length} người trong Top 30 ngày. `:'Chưa có ai donate: dải chạy dòng “Chưa có ai donate — hãy là người đầu tiên” (trên live cũng vậy). ')+'Kéo khung cảm ơn / dải Top để đặt chỗ; chấm đỏ ở góc đổi cỡ, mép phải của dải đổi độ rộng — tự lưu khi thả tay.';
  }
  async function saveTicker(patch){ticker={...ticker,...patch};paintTicker();draftToLive(ticker);try{paint(await api('/controls',{ticker}));}catch(error){notice(error.message,true);}finally{draftToLive(null);}}
  $('ticker-enabled').addEventListener('change',()=>saveTicker({enabled:$('ticker-enabled').checked}));
  $('ticker-scale').addEventListener('input',()=>{ticker.scale=Number($('ticker-scale').value)/100;paintTicker();draftToLive(ticker);});
  $('ticker-scale').addEventListener('change',()=>saveTicker({}));
  $('ticker-width').addEventListener('input',()=>{ticker.width=Number($('ticker-width').value);paintTicker();draftToLive(ticker);});
  $('ticker-width').addEventListener('change',()=>saveTicker({}));
  // ---- Hai chế độ xem trước (31-10-2026): "Người xem thấy" = trang donate trên điện thoại;
  // "Idol thấy" = CHÍNH nguồn donate.live (iframe ?mau=1: luôn có khung cảm ơn mẫu) thu nhỏ vào khung
  // dọc 9:16 hoặc ngang 16:9. Tay nắm bám theo vị trí thật đọc từ iframe (cùng nguồn), kéo thì gửi bản
  // nháp qua postMessage cho khung đổi ngay, thả tay mới lưu (/controls {card} / {ticker}).
  // Giữ khớp CARD_DEFAULT / TICKER_STYLES trong server/donate.js và .effect-shell.tk-* trong overlay.css.
  const idolLive=$('idol-live');const nho=(k,d)=>{try{return localStorage.getItem(k)||d;}catch{return d;}};const ghiNho=(k,v)=>{try{localStorage.setItem(k,v);}catch{}};
  let idolRatio=nho('gumballz-donate-idol-ratio','doc'),card={x:50,y:50,scale:1,style:'dem'},cardDrag=null,idolTickerDrag=null,idolLoaded=false;
  const idolSize=()=>idolRatio==='doc'?[1080,1920]:[1920,1080];
  function fitIdol(){const [w,h]=idolSize();Object.assign(idolLive.style,{width:w+'px',height:h+'px',transform:`scale(${$('idol-stage').clientWidth/w})`});}
  function setRatio(ratio){idolRatio=ratio==='ngang'?'ngang':'doc';ghiNho('gumballz-donate-idol-ratio',idolRatio);$('idol-stage').classList.toggle('doc',idolRatio==='doc');$('idol-stage').classList.toggle('ngang',idolRatio==='ngang');for(const button of $('idol-ratio').children)button.setAttribute('aria-checked',String(button.dataset.ratio===idolRatio));fitIdol();gopChua?.fit();}
  // 04-11-2026 (chủ): khung "Idol thấy" dùng CHUNG với Trò chơi nâng cấp — trò Chùa đang chạy thì lớp phủ Chùa (bảng
  // công đức, tiến độ, mõ) gộp vào khung này, kéo dời được ở đây (public/shared/khung-gop.js).
  let gopChua=null;
  for(const button of $('idol-ratio').children)button.addEventListener('click',()=>setRatio(button.dataset.ratio));
  new ResizeObserver(fitIdol).observe($('idol-stage'));
  function setView(view){view=view==='idol'?'idol':'viewer';ghiNho('gumballz-donate-view',view);$('view-viewer').hidden=view!=='viewer';$('view-idol').hidden=view!=='idol';for(const button of $('view-switch').children)button.setAttribute('aria-selected',String(button.dataset.view===view));
    if(view==='idol'){if(!idolLoaded){idolLoaded=true;idolLive.src='/donate-overlay/?preview=1&muted=1&mau=1';gopChua=window.GumballZKhungGop?.lopChua({stage:$('idol-stage'),size:idolSize,baoLoi:m=>notice(m,true)})||null;}setRatio(idolRatio);requestAnimationFrame(theoIdol);}}
  for(const button of $('view-switch').children)button.addEventListener('click',()=>setView(button.dataset.view));
  function theoIdol(){
    if($('view-idol').hidden)return;
    const k=$('idol-stage').clientWidth/idolSize()[0];let doc=null;try{doc=idolLive.contentDocument;}catch{}
    const bam=(handle,el)=>{if(!el||el.hidden){handle.hidden=true;return;}const box=el.getBoundingClientRect();handle.hidden=false;Object.assign(handle.style,{left:box.left*k+'px',top:box.top*k+'px',width:box.width*k+'px',height:box.height*k+'px'});};
    bam($('card-handle'),doc?.getElementById('effect')?.hidden?null:doc?.getElementById('effect-shell'));
    bam($('idol-ticker-handle'),doc?.getElementById('ticker'));
    requestAnimationFrame(theoIdol);
  }
  function draftCard(value){try{idolLive.contentWindow?.postMessage({type:'gumballz-card-draft',card:value},location.origin);}catch{}}
  function paintCard(){$('card-scale').value=Math.round(card.scale*100);$('card-scale-value').textContent=Math.round(card.scale*100)+'%';}
  async function saveCard(patch){card={...card,...patch};paintCard();draftCard(card);try{paint(await api('/controls',{card}));}catch(error){notice(error.message,true);}finally{draftCard(null);}}
  $('card-scale').addEventListener('input',()=>{card.scale=Number($('card-scale').value)/100;paintCard();draftCard(card);});
  $('card-scale').addEventListener('change',()=>saveCard({}));
  const kep=(v,min,max)=>Math.min(max,Math.max(min,v));
  $('card-handle').addEventListener('pointerdown',event=>{const stage=$('idol-stage').getBoundingClientRect();cardDrag={stage,mode:event.target.id==='card-scale-handle'?'scale':'move',startX:event.clientX,startY:event.clientY,from:{...card},w:$('card-handle').getBoundingClientRect().width||1};$('card-handle').setPointerCapture(event.pointerId);event.preventDefault();});
  $('card-handle').addEventListener('pointermove',event=>{if(!cardDrag)return;const {stage,from,mode,w}=cardDrag;const dx=event.clientX-cardDrag.startX,dy=event.clientY-cardDrag.startY;
    if(mode==='scale')card.scale=Math.round(kep(from.scale*(w+dx)/w,.4,1.6)*100)/100;
    else{card.x=Math.round(kep(from.x+dx/stage.width*100,0,100)*10)/10;card.y=Math.round(kep(from.y+dy/stage.height*100,0,100)*10)/10;}
    paintCard();draftCard(card);});
  const thaCard=()=>{if(!cardDrag)return;cardDrag=null;saveCard({});};
  $('card-handle').addEventListener('pointerup',thaCard);$('card-handle').addEventListener('pointercancel',thaCard);
  $('card-handle').addEventListener('keydown',event=>{const b=event.shiftKey?5:1;const moves={ArrowLeft:{x:card.x-b},ArrowRight:{x:card.x+b},ArrowUp:{y:card.y-b},ArrowDown:{y:card.y+b}};if(!moves[event.key])return;event.preventDefault();const next={...card,...moves[event.key]};saveCard({x:kep(next.x,0,100),y:kep(next.y,0,100)});});
  // Dải Top trên màn Idol: thân = vị trí, mép phải = độ rộng, chấm góc = cỡ.
  $('idol-ticker-handle').addEventListener('pointerdown',event=>{const mode=event.target.id==='ticker-resize'?'width':event.target.id==='ticker-scale-handle'?'scale':'move';idolTickerDrag={mode,stage:$('idol-stage').getBoundingClientRect(),startX:event.clientX,startY:event.clientY,from:{...ticker}};$('idol-ticker-handle').setPointerCapture(event.pointerId);event.preventDefault();});
  $('idol-ticker-handle').addEventListener('pointermove',event=>{if(!idolTickerDrag)return;const {stage,from,mode}=idolTickerDrag;const dx=event.clientX-idolTickerDrag.startX,dy=event.clientY-idolTickerDrag.startY;const round=v=>Math.round(v*10)/10;
    if(mode==='width'){const center=stage.left+stage.width*from.x/100;ticker.width=round(kep(Math.abs(event.clientX-center)*2/stage.width*100,20,100));}
    else if(mode==='scale'){// chấm góc bám theo chuột: kéo xuống bao nhiêu thì dải cao thêm bấy nhiêu
      const barPx=TICKER_H*from.scale*stage.width/idolSize()[0];ticker.scale=Math.round(kep(from.scale*(barPx+dy)/barPx,.6,2)*100)/100;}
    else{ticker.x=round(kep(from.x+dx/stage.width*100,0,100));ticker.y=round(kep(from.y+dy/stage.height*100,0,95));}
    paintTicker();draftToLive(ticker);});
  const thaTicker=()=>{if(!idolTickerDrag)return;idolTickerDrag=null;saveTicker({});};
  $('idol-ticker-handle').addEventListener('pointerup',thaTicker);$('idol-ticker-handle').addEventListener('pointercancel',thaTicker);
  $('idol-ticker-handle').addEventListener('keydown',event=>{const b=event.shiftKey?5:1;const moves={ArrowLeft:{x:ticker.x-b},ArrowRight:{x:ticker.x+b},ArrowUp:{y:ticker.y-b},ArrowDown:{y:ticker.y+b}};if(!moves[event.key])return;event.preventDefault();const next={...ticker,...moves[event.key]};saveTicker({x:kep(next.x,0,100),y:kep(next.y,0,95)});});
  // Thẻ "Lớp phủ OBS" bên trái chỉ còn URL + thử: mọi chỉnh sửa nằm ở màn Idol thấy.
  $('mo-idol').addEventListener('click',()=>{setView('idol');document.querySelector('.donate-preview-col')?.scrollIntoView({behavior:'smooth',block:'start'});});
  // ---- Bộ giao diện (31-10-2026): một lựa chọn ở mục 01 cho cả trang người xem + OBS ----
  // design.js báo 'gumballz-bo-doi' mỗi lần chọn (kể cả chưa lưu) → màn Idol đổi ngay qua 'gumballz-bo-draft'.
  // Bộ trả phí (Đáng yêu + năm bộ 03-11-2026), mỗi bộ một tính năng 149 KC — khớp BO_TRA_PHI ở server/donate.js.
  const BO_TRA_PHI={dangyeu:'giao-dien-dang-yeu',noel:'giao-dien-noel',hoangkim:'giao-dien-hoang-kim',nganha:'giao-dien-ngan-ha',anhdao:'giao-dien-anh-dao',tet:'giao-dien-tet',chua:'giao-dien-chua'};
  let boChon='gumballz-live',goiBo={};
  const tenBo=bo=>window.GumballZDonateDesign?.ten?.(bo)||bo;
  const daMuaBo=()=>state.giaoDien?.daMuaBo||[];
  function paintBo(){
    const khoa=!!BO_TRA_PHI[boChon]&&!daMuaBo().includes(boChon);
    $('bo-mua').hidden=!khoa;$('idol-khoa').hidden=!khoa;
    if(khoa){
      for(const id of ['bo-mua-ten','idol-khoa-ten'])if($(id))$(id).textContent=tenBo(boChon);
      $('bo-mua-nut').textContent=`💎 Mua bộ ${tenBo(boChon)} · ${goiBo[boChon]?.kc||149} KC`;
      // Bộ Chùa (04-11-2026, lần 4): đi kèm Trò chơi nâng cấp — dùng thử 15 ngày / mua gói ở trang trò chơi.
      if(boChon==='chua'){$('bo-mua-chu').innerHTML='Bộ <b>Chùa</b> đi kèm <b>Trò chơi nâng cấp · Chùa Công Đức</b> — miễn phí 15 ngày, sau đó mua theo ngày / 30 ngày / trọn đời. Chưa mở thì trên live và trang người xem vẫn hiện bộ GumballZ Live.';$('bo-mua-nut').textContent='🎁 Mở Trò chơi nâng cấp →';}
      else $('bo-mua-chu').innerHTML=`Bộ <b id="bo-mua-ten">${tenBo(boChon)}</b> đang xem thử: chưa mua thì trên live và trang người xem vẫn hiện bộ GumballZ Live.`;
    }
    const gia={};for(const [bo,goi] of Object.entries(goiBo))if(goi?.kc)gia[bo]=`${goi.kc} KC`;gia.chua='Thử 15 ngày';
    window.GumballZDonateDesign?.boTraPhi({daMua:daMuaBo(),gia});
  }
  function draftBo(){try{idolLive.contentWindow?.postMessage({type:'gumballz-bo-draft',bo:boChon},location.origin);}catch{}}
  window.addEventListener('gumballz-bo-doi',event=>{boChon=event.detail?.bo||'gumballz-live';draftBo();paintBo();});
  // Cấu hình công đức bộ Chùa đang sửa (design.js báo 'gumballz-congduc-doi') → khung Idol đổi tên mốc ngay, chưa cần lưu.
  let congDucNhap=null;
  function draftCongDuc(){try{idolLive.contentWindow?.postMessage({type:'gumballz-congduc-draft',congDuc:congDucNhap},location.origin);}catch{}}
  window.addEventListener('gumballz-congduc-doi',event=>{congDucNhap=event.detail?.congDuc||null;draftCongDuc();});
  idolLive.addEventListener('load',()=>{draftBo();guiLoaiMau();draftCongDuc();});
  // Xem thử từng trò chơi trên khung Idol (khung mẫu chạy lặp 10 giây) và chạy thử thật lên OBS.
  let loaiMau='thanks';
  function guiLoaiMau(){try{idolLive.contentWindow?.postMessage({type:'gumballz-mau-loai',loai:loaiMau},location.origin);}catch{}}
  for(const button of $('idol-tro-choi').querySelectorAll('button'))button.addEventListener('click',()=>{loaiMau=button.dataset.loai;for(const b of $('idol-tro-choi').querySelectorAll('button'))b.setAttribute('aria-checked',String(b===button));guiLoaiMau();});
  async function layGoiBo(lamMoi=false){try{const r=await fetch('/api/tinh-nang'+(lamMoi?'?lamMoi=1':''),{cache:'no-store'});const d=await r.json();for(const [bo,ma] of Object.entries(BO_TRA_PHI)){const q=(d.tinhNang||[]).find(x=>x.ma===ma);goiBo[bo]=q?.goi?.find(g=>g.kc)||goiBo[bo];}paintBo();}catch{}}
  $('bo-mua-nut').addEventListener('click',async()=>{
    const nut=$('bo-mua-nut'),bo=boChon,ma=BO_TRA_PHI[bo],ten=tenBo(bo);if(!ma)return;
    if(bo==='chua'){location.href='/chua-admin/';return;}
    await layGoiBo(true);const goi=goiBo[bo];
    if(!goi?.kc){notice(`Chưa lấy được giá bộ ${ten}. Kiểm tra mạng rồi thử lại.`,true);return;}
    if(!confirm(`Trả ${goi.kc} KC mua trọn đời bộ giao diện ${ten}?`))return;
    nut.disabled=true;
    try{
      const r=await fetch('/api/tinh-nang/mua-kc',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ma,ngay:goi.ngay,maGiaoDich:crypto.randomUUID?crypto.randomUUID():`gd-${Date.now()}-${Math.random().toString(36).slice(2,10)}`})});
      const d=await r.json().catch(()=>({}));
      if(r.status===402||d.thieuKc){notice(`${d.error||'Ví không đủ KC.'} Nạp thêm KC ở ô ví trên thanh trên cùng rồi bấm mua lại.`,true);window.GumballZKc?.openTopUp?.();return;}
      if(!r.ok)throw new Error(d.error||`Chưa mua được bộ ${ten}.`);
      window.GumballZKc?.refreshWallet?.();notice(`Đã mua trọn đời bộ ${ten} — trên live và trang người xem sẽ hiện bộ này sau khi bấm Lưu thiết lập.`);
      await refresh();
    }catch(error){notice(error.message,true);}finally{nut.disabled=false;}
  });
  layGoiBo();
  setView(nho('gumballz-donate-view','viewer'));
  function paint(next){
    state=next;if(next.ticker&&!idolTickerDrag&&document.activeElement?.type!=='range')ticker=next.ticker;paintTicker();if(next.card&&!cardDrag&&document.activeElement?.id!=='card-scale')card=next.card;paintCard();if(typeof paintBo==='function')paintBo();$('donate-bat').checked=!!next.enabled;$('dn-bat-hop').classList.toggle('tat',!next.enabled);$('donate-bat-chu').textContent=next.enabled?'Donate đang bật':'Donate đang tắt';$('donate-bat-phu').textContent=next.enabled?'Nhận và phát donate lên live từ máy này':'Không nhận lượt mới — tiền vẫn ghi trên web, bật lại để phát';$('dn-canh-obs').hidden=!(next.enabled&&next.loggedIn&&!next.rendererReady);$('pause').textContent=next.paused?'Tiếp tục':'Tạm dừng';$('skip').disabled=!next.active;
    $('login-status').textContent=next.loggedIn?'Đã đăng nhập':'Cần đăng nhập';$('overlay-status').textContent=next.rendererReady?'Đang kết nối':'Chưa mở URL trong OBS';
    if(next.error)$('cloud-status').textContent=next.error;
    const ready=next.enabled&&next.loggedIn&&next.rendererReady&&next.setup?.ready&&!next.error&&!next.paused;
    $('readiness').textContent=ready?'● Sẵn sàng nhận donate':next.paused?'◷ Đang tạm dừng':!next.enabled?'Donate đang tắt':'Cần hoàn tất kết nối';$('readiness').classList.toggle('ready',!!ready);
    $('active-name').textContent=next.active?next.active.donorName+' · '+money(next.active.amount):'Chưa có lượt donate';$('active-type').textContent=next.active?types[next.active.type]||'Donate':'Donate được xác nhận sẽ tự phát theo thứ tự.';
    if(next.profile)paintConfig({profile:next.profile,setup:next.setup});
    if(next.amLuong&&!amKeo){for(const k of ['giong','chuong']){$('am-'+k).value=next.amLuong[k];$('am-'+k+'-so').textContent=next.amLuong[k]+'%';}}
    const body=$('history-body');body.replaceChildren();for(const order of next.history||[]){const row=document.createElement('tr');for(const text of [order.donorName,types[order.type]||order.type,money(order.amount),statuses[order.status]||order.status,new Date(order.at).toLocaleString('vi-VN')]){const cell=document.createElement('td');cell.textContent=text;row.append(cell);}row.insertBefore(oNoiDung(order),row.children[3]);body.append(row);}$('history-empty').hidden=!!next.history?.length;
  }
  // Âm lượng trên OBS (05-11-2026): giọng đọc + mõ/chuông bộ Chùa, % so với mức gốc — lưu /controls {amLuong} khi thả tay.
  let amKeo=false;
  for(const k of ['giong','chuong']){
    $('am-'+k).addEventListener('input',()=>{amKeo=true;$('am-'+k+'-so').textContent=$('am-'+k).value+'%';});
    $('am-'+k).addEventListener('change',async()=>{try{paint(await api('/controls',{amLuong:{[k]:Number($('am-'+k).value)}}));}catch(error){notice(error.message,true);}finally{amKeo=false;}});
  }
  // Cột "Nội dung" của lịch sử (04-11-2026 khuya): lời nhắn + câu đố (đáp án đúng tô đậm). Bản ghi cũ chỉ có lời nhắn.
  function oNoiDung(order){
    const cell=document.createElement('td');cell.className='ls-noi-dung';
    if(order.message){const p=document.createElement('div');p.textContent='“'+order.message+'”';cell.append(p);}
    const h=order.hoi;
    if(h&&h.question){
      const q=document.createElement('div');q.className='ls-hoi';q.textContent='❓ '+h.question;cell.append(q);
      const ds=document.createElement('div');ds.className='ls-dap';
      (h.answers||[]).forEach((a,i)=>{const s=document.createElement(i===h.dung?'b':'span');s.textContent=String.fromCharCode(65+i)+'. '+a+(i===h.dung?' ✓':'');ds.append(s);});
      cell.append(ds);
    }
    if(!cell.childNodes.length)cell.textContent='—';
    return cell;
  }
  async function refresh(){if(loading)return;loading=true;try{paint(await api());}catch(error){notice(error.message,true);}finally{loading=false;}}
  async function refreshConfig({quiet=false,force=false}={}){
    if(configLoading||(!force&&(document.hidden||formDirty||loading||Date.now()-lastConfigAt<25000)))return;
    configLoading=true;
    $('save-config').disabled=true;
    try{const data=await api('/config');lastConfigAt=Date.now();if(!formDirty){paintConfig(data);await refresh();}return true;}
    catch(error){if(!quiet)notice(error.message,true);return false;}
    finally{configLoading=false;$('save-config').disabled=false;}
  }
  // soLanSua: đếm lần gõ — lưu xong mà Idol đã gõ thêm thì KHÔNG vẽ lại form bằng bản máy chủ (đè mất chữ mới).
  let soLanSua=0;
  $('config-form').addEventListener('input',()=>{formDirty=true;soLanSua++;});
  // Lưu thiết lập — dùng chung cho nút "Lưu thiết lập" và TỰ LƯU (02-11-2026, chủ): sửa xong là máy chủ
  // có ngay tài khoản ngân hàng, nên bấm "Gửi thử" bên SePay là khớp, không phải nhớ bấm Lưu.
  let henTuLuu=null,canLuuLai=false;
  function bao(chu,loi=false){$('tu-luu').textContent=chu;$('tu-luu').classList.toggle('loi',loi);}
  async function luuThietLap({tuDong=false}={}){
    if(configLoading){if(tuDong)canLuuLai=true;return;}
    let ban;try{ban=window.GumballZDonateDesign.get();}catch(error){if(tuDong){bao('Chưa tự lưu: '+error.message,true);return;}notice(error.message,true);return;}
    const button=$('save-config');button.disabled=true;configLoading=true;if(tuDong)bao('Đang tự lưu…');const moc=soLanSua;
    try{
      const data=await api('/config',{...ban,displayName:$('display-name').value.trim(),enabled:$('public-enabled').checked,bank:{bankCode:$('bank-code').value.trim(),accountNumber:$('account-number').value.trim(),accountName:$('account-name').value.trim()}});
      lastConfigAt=Date.now();if(soLanSua===moc)formDirty=false;else canLuuLai=true;paintConfig(data);
      bao('✓ Đã tự lưu lúc '+new Date().toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',second:'2-digit'}));
      if(!tuDong)notice('Đã lưu. Trang người xem đã cập nhật theo bản bạn thấy ở khung xem trước.');
      await refresh();
    }catch(error){if(tuDong)bao('Chưa tự lưu: '+error.message,true);else notice(error.message,true);}
    finally{button.disabled=false;configLoading=false;if(canLuuLai){canLuuLai=false;henLuu();}}
  }
  function henLuu(){clearTimeout(henTuLuu);bao('Đang chờ tự lưu…');henTuLuu=setTimeout(()=>luuThietLap({tuDong:true}),1500);}
  $('config-form').addEventListener('input',henLuu);
  $('config-form').addEventListener('change',henLuu);
  // design.js đổi bộ giao diện / màu / trò chơi… cũng bắn 'input' lên form nên đi chung đường này.
  $('config-form').addEventListener('submit',event=>{event.preventDefault();clearTimeout(henTuLuu);luuThietLap();});
  // Nút trượt đầu khung xem trước = cùng công tắc "Nhận donate trên máy này".
  $('donate-bat').addEventListener('change',async()=>{if(pendingControl)return;pendingControl=true;try{paint(await api('/controls',{enabled:$('donate-bat').checked}));}catch(error){notice(error.message,true);$('donate-bat').checked=!!state.enabled;}finally{pendingControl=false;}});
  $('dn-chep-url').addEventListener('click',()=>copy('overlay-url'));
  $('tai-lai-khung').addEventListener('click',()=>{window.GumballZDonateDesign?.taiLai?.();notice('Đã tải lại khung người xem.');});
  $('pause').addEventListener('click',async()=>{try{paint(await api('/controls',{paused:!state.paused}));}catch(error){notice(error.message,true);}});
  $('skip').addEventListener('click',async()=>{try{paint(await api('/skip',{}));}catch(error){notice(error.message,true);}});
  $('sync').addEventListener('click',async()=>{if(configLoading)return;window.GumballZDonateDesign.reload();try{if(!await refreshConfig({force:true}))return;paint(await api('/sync',{}));notice('Đã kiểm tra kết nối Donate.');}catch(error){notice(error.message,true);}});
  $('rotate-secret').addEventListener('click',async()=>{if(configLoading)return;if(state.setup?.hasWebhookSecret&&!confirm('Đổi khóa sẽ làm webhook đang cấu hình hết hiệu lực cho đến khi cập nhật khóa mới. Tiếp tục?'))return;configLoading=true;try{const data=await api('/webhook-secret',{});$('webhook-secret').value=data.secret||'';$('webhook-url').value=data.webhookUrl||'';$('secret-box').hidden=false;lastConfigAt=0;notice('Đã tạo khoá. Chép khoá sang SePay (bước 3) — khoá chỉ hiện lần này.');}catch(error){notice(error.message,true);}finally{configLoading=false;}});
  async function copy(id){const input=$(id);if(!input.value){notice('Chưa có thông tin để sao chép.',true);return;}try{await navigator.clipboard.writeText(input.value);notice('Đã sao chép.');}catch{input.focus();input.select();notice('Thông tin đã được chọn. Nhấn Ctrl+C để sao chép.');}}
  $('copy-donor').addEventListener('click',()=>copy('donor-url'));$('copy-overlay').addEventListener('click',()=>copy('overlay-url'));
  // Lượt thử chỉ sống trong app 12 giây: nói rõ nếu OBS chưa mở nguồn donate, hay dải Top đang tắt.
  const LOAI_THU={thanks:'Lời cảm ơn',quiz:'Đố vui Idol',voice:'Giọng nói'};
  $('thu-obs').addEventListener('click',()=>thuTren());async function thuTren(loai){const b=$('thu-obs');b.disabled=true;try{const r=await api('/thu',loai?{loai}:{});const t=r.thu||{};let msg=`Đã bắn lượt thử “${LOAI_THU[t.type]||'Donate'}” lên OBS trong ${t.giay||12} giây.`;if(!r.rendererReady)msg+=' Chưa thấy nguồn donate.live nào đang mở trong OBS / LIVE Studio — thêm nguồn rồi bấm lại.';if(t.daiBat===false)msg+=' Dải Top đang tắt nên chỉ thấy hiệu ứng.';$('thu-obs-ket-qua').textContent=msg;notice(msg,!r.rendererReady);}catch(error){notice(error.message||'Chưa thử được.',true);}finally{setTimeout(()=>{b.disabled=false;},1500);}}$('thu-obs-idol').addEventListener('click',()=>thuTren(loaiMau));$('copy-secret').addEventListener('click',()=>copy('webhook-secret'));$('copy-webhook-url').addEventListener('click',()=>copy('webhook-url'));
  $('check-webhook').addEventListener('click',async()=>{const button=$('check-webhook');button.disabled=true;try{const data=await api('/config');lastConfigAt=Date.now();if(!formDirty)paintConfig(data);else sepaySteps(data.config||data.profile||{},data.setup||{});const ok=!!data.setup?.webhookVerifiedAt;notice(ok?'SePay đã kết nối. Tiền về là hiệu ứng tự lên sóng.':'Chưa nhận được “Gửi thử” từ SePay. Kiểm tra lại URL, khoá và tài khoản đã chọn rồi gửi thử lần nữa.',!ok);}catch(error){notice(error.message,true);}finally{button.disabled=false;}});
  $('overlay-url').value=new URL('/gumballz/donate.live',location.origin).href;
  refresh();refreshConfig({force:true});const timer=setInterval(()=>{if(!document.hidden)refresh();},3000);const configTimer=setInterval(()=>refreshConfig({quiet:true}),25000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshConfig({quiet:true});});window.addEventListener('pagehide',()=>{clearInterval(timer);clearInterval(configTimer);});
})();
