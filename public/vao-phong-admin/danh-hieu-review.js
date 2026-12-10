// Xem mẫu riêng qua postMessage tới iframe không có socket; không bắn lượt lên OBS.
(function(){
 const $=id=>document.getElementById(id),panel=$('vp-danh-hieu-review');if(!panel)return;
 const frame=$('vp-review-frame'),pause=$('vp-review-pause'),status=$('vp-review-status');
 let ready=false,loaded=false,active=false,timer;
 const visible=()=>!panel.hidden&&!$('muc-vaophong').hidden&&!document.hidden;
 const send=data=>{if(ready)frame.contentWindow?.postMessage({loai:'gumballz-vp-review',...data},location.origin);};
 function play(){
  if(!active||!ready)return;
  pause.textContent='Tạm dừng';pause.setAttribute('aria-pressed','false');
  send({action:'play',hoVe:$('vp-review-guardian').checked,superFan:$('vp-review-superfan').checked,capTimDoi:Number($('vp-review-team').value),ten:$('vp-review-name').value});
  const preset=$('vp-review-guardian').checked?($('vp-review-superfan').checked?'ca-hai':'ho-ve'):($('vp-review-superfan').checked?'superfan':'');
  panel.querySelectorAll('[data-dh-mau]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.dhMau===preset)));
 }
 function sync(){
  active=visible();
  if(active&&!loaded){loaded=true;frame.src='/gumballz/vaophong?xem-danh-hieu=1';status.textContent='Đang mở mẫu…';}
  if(active)play();else send({action:'stop'});
 }
 addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==frame.contentWindow)return;
  if(e.data?.loai==='gumballz-vp-review-ready'){ready=true;sync();}
  if(e.data?.loai==='gumballz-vp-review-result')status.textContent=e.data.ok?'Đang xem thử · Không phát lên OBS':'Không mở được mẫu. Bấm Phát lại để thử lại.';
 });
 addEventListener('gumballz-vp-review-tab',sync);addEventListener('hashchange',sync);document.addEventListener('visibilitychange',sync);
 panel.querySelectorAll('[data-dh-mau]').forEach(b=>b.onclick=()=>{$('vp-review-guardian').checked=b.dataset.dhMau!=='superfan';$('vp-review-superfan').checked=b.dataset.dhMau!=='ho-ve';play();});
 for(const id of ['vp-review-guardian','vp-review-superfan','vp-review-team'])$(id).addEventListener('change',play);
 $('vp-review-name').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(play,250);});
 $('vp-review-replay').onclick=play;
 pause.onclick=()=>{if(!active||!ready)return;if(pause.getAttribute('aria-pressed')==='true')return play();send({action:'pause'});pause.textContent='Tiếp tục';pause.setAttribute('aria-pressed','true');status.textContent='Đã tạm dừng · Chỉ xem thử';};
 sync();
})();
