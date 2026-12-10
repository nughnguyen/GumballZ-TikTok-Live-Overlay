/* GumballZ Live artwork: real RGBA PNG, editable text, plain JavaScript. */
(function(){
  'use strict';
  const root=new URL('assets/',document.currentScript.src).href;
  const skins={
    noel:{name:'Cây thông Noel',x:.50,y:.829,w:.34,h:.058,H:660,color:'#d81e2c',stroke:'#7a0f18'},
    halloween:{name:'Vạc Halloween',x:.50,y:.271,w:.40,h:.078,color:'#ffd18b',stroke:'#693687'},
    cute:{name:'Dễ thương',x:.50,y:.224,w:.55,h:.126,color:'#cfedff',stroke:'#a25ed1'},
    luxury:{name:'Luxury',x:.492,y:.245,w:.57,h:.132,color:'#ffe0a0',stroke:'#704011'},
    mystical:{name:'Huyền bí',x:.506,y:.222,w:.55,h:.128,color:'#c6eeff',stroke:'#3176bd'},
    minimal:{name:'Đơn giản',x:.517,y:.233,w:.55,h:.124,color:'#fff3d6',stroke:'#a87924'}
  };
  const images=new Map();
  const nodes=new WeakMap();
  function known(skin){return Object.prototype.hasOwnProperty.call(skins,skin);}
  function ready(skin){return Boolean(images.get(skin)?.ok);}
  function measureInterior(image){
    const c=document.createElement('canvas');c.width=c.height=100;const ctx=c.getContext('2d');ctx.drawImage(image,0,0,100,100);
    const a=ctx.getImageData(0,0,100,100).data,rows=[];
    for(let y=15;y<92;y++){
      let best=null;
      for(let mid=35;mid<=60;mid+=5){
        const alpha=x=>a[(y*100+x)*4+3];if(alpha(mid)>=100)continue;
        let l=mid,r=mid;while(l>5&&alpha(l)<100)l--;while(r<95&&alpha(r)<100)r++;
        if(l>5&&r<95&&r-l>=15&&(!best||Math.abs(mid-48)<best.distance))best={y,l,r,distance:Math.abs(mid-48)};
      }
      rows.push(best);
    }
    let run=[],longest=[];
    // Miệng hũ trong suốt (hũ AI từ 20-10) chỉ cách lòng hũ một dải viền trước mỏng: khe ≤3 hàng
    // (~13px) vẫn tính là một khoảng liền để quà xếp được lên tới miệng.
    let gap=0;
    for(let i=0;i<=rows.length;i++){const row=rows[i];if(row){run.push(row);gap=0;continue;}if(i<rows.length&&run.length&&gap<3){gap++;continue;}if(run.length>longest.length)longest=run;run=[];gap=0;}
    if(longest.length<8)return null;
    const unit=4.4,first=longest[0],last=longest[longest.length-1];
    const sampled=longest.filter((_,i)=>i%2===0);if(sampled[sampled.length-1]!==last)sampled.push(last);
    const left=sampled.map(p=>[(p.l-2)*unit,p.y*unit]),right=sampled.slice().reverse().map(p=>[(p.r+2)*unit,p.y*unit]);
    const floor=(last.y+2)*unit;
    // Tâm cho hàng Top 3: hàng đầu của lỗ hay bị vật trang trí giữa miệng (tim, đầu sói…) cắt
    // thành mảnh lệch một bên, nên lấy tâm từ viền ngoài của hũ ở mấy hàng đầu lỗ; bề rộng lòng
    // đo từ mép trái (nhân vật chibi thường ngồi che mép phải).
    const cs=[];for(let y=first.y;y<Math.min(100,first.y+9);y++){let l=0,r=99;while(l<99&&a[(y*100+l)*4+3]<100)l++;while(r>0&&a[(y*100+r)*4+3]<100)r--;if(r>l)cs.push((l+r)/2);}
    const giuaO=cs.length?cs.sort((p,q)=>p-q)[cs.length>>1]:(first.l+first.r)/2,halves=[];
    for(const row of longest){const x=Math.round(giuaO);if(a[(row.y*100+x)*4+3]>=100)continue;let l=x;while(l>5&&a[(row.y*100+l)*4+3]<100)l--;halves.push(giuaO-l);}
    const nua=halves.length?halves.sort((p,q)=>p-q)[halves.length>>1]:(first.r-first.l)/2;
    return {giuaTop:(giuaO+.5)*unit,longTop:2*nua*unit,w:440,h:440,giua:(first.l+first.r)*unit/2,nuaMieng:Math.max(15,(first.r-first.l)*unit/2-7),yMieng:first.y*unit+4,yCo:first.y*unit+12,coVien:Math.max(.45,Math.min(1.1,(first.r-first.l)/65)),thanh:[...left,[(last.l-2)*unit,floor],[(last.r+2)*unit,floor],...right]};
  }
  function setCustom(url){
    if(!/^\/hu-qua-ai\/anh\/[0-9a-f-]{36}\.png$/i.test(url||''))return;
    if(images.get('custom')?.url===url)return;
    const image=new Image(),entry={image,ok:false,url};images.set('custom',entry);
    image.onload=()=>{if(images.get('custom')!==entry)return;try{entry.geometry=measureInterior(image);}catch(e){console.warn('Không đo được lòng hũ:',e);}entry.ok=true;window.dispatchEvent(new CustomEvent('gumballz-jar-3d-ready',{detail:{skin:'custom'}}));};
    image.src=url;
  }
  for(const skin of Object.keys(skins)){
    const image=new Image(),entry={image,ok:false};images.set(skin,entry);
    image.onload=()=>{entry.ok=true;window.dispatchEvent(new CustomEvent('gumballz-jar-3d-ready',{detail:{skin}}));};
    image.onerror=()=>{entry.ok=false;console.warn('Jar PNG unavailable:',skin);};
    image.src=root+`jar-${skin}.png`;
  }
  function draw(ctx,k,skin){
    if(!ready(skin))return false;
    ctx.save();ctx.drawImage(images.get(skin).image,k.ox,k.oy,440*k.s,440*k.s);ctx.restore();return true;
  }
  function styleTitle(el,{skin='cute',label='',fontSize=54,color='',depth=1,gloss=.8,font='auto'}={},width=440){
    const theme=skins[skin]||skins.cute;
    el.style.left=((theme.x-theme.w/2)*100)+'%';el.style.top=((theme.y-theme.h/2)*100)+'%';
    el.style.width=(theme.w*100)+'%';el.style.height=(theme.h*100)+'%';
    el.style.fontSize=((Number(fontSize)||54)*width/440)+'px';
    el.style.setProperty('--jar-text-color',/^#[0-9a-f]{6}$/i.test(color)?color:theme.color);
    el.dataset.customColor=/^#[0-9a-f]{6}$/i.test(color)?'true':'false';
    el.dataset.skin=known(skin)?skin:'cute';
    if(window.GumballZJarText3D){
      window.GumballZJarText3D.render(el,{skin:el.dataset.skin,label:String(label??''),fontSize,color,depth,gloss,font,boxWidth:theme.w*440,boxHeight:theme.h*(theme.H||440)});
    }else{el.textContent=String(label??'');}
  }
  function update(el,options={}){
    let state=nodes.get(el);
    if(!state){
      el.classList.add('jar-3d');
      const content=document.createElement('div');content.className='jar-3d__content';
      while(el.firstChild)content.append(el.firstChild);
      const image=document.createElement('img');image.className='jar-3d__image';image.alt='';image.draggable=false;
      const title=document.createElement('span');title.className='jar-3d__title';
      el.append(content,image,title);
      state={content,image,title,options:{skin:'cute',label:'Muối ĐZ',fontSize:54,color:'',depth:1,gloss:.8,font:'auto'}};nodes.set(el,state);
      state.observer=new ResizeObserver(()=>styleTitle(title,state.options,el.clientWidth));state.observer.observe(el);
    }
    state.options={...state.options,...options};
    if(!known(state.options.skin))state.options.skin='cute';
    state.image.src=root+`jar-${state.options.skin}.png`;
    styleTitle(state.title,state.options,el.clientWidth);
    return state;
  }
  function destroy(el){const state=nodes.get(el);if(!state)return;state.observer.disconnect();el.replaceChildren(...state.content.childNodes);el.classList.remove('jar-3d');nodes.delete(el);}
  window.GumballZJar3D=Object.freeze({skins,ready,draw,styleTitle,update,destroy,setCustom,customGeometry:()=>images.get('custom')?.geometry||null,width:440,height:440});
})();
