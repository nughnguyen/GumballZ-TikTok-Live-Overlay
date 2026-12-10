/* GumballZ Live dragon leaderboard. Layered bitmap art + editable data. No dependencies. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GumballZDragonLeaderboard=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';const W=1024,H=1536,FPS=30,FRAMES=180,TAU=Math.PI*2;
 const parts=['panel','dragon','flag','podium-1','podium-2','podium-3','nameplate','row','track','heart','star','gem','glint'];
 const slots={1:{x:362,y:496,w:300,h:297.12,cx:511.3,cy:662.2,r:89.9,medalX:511.3,medalY:548,name:{x:365,y:790,w:293,h:90}},2:{x:140,y:538,w:250,h:270.55,cx:264.66,cy:693.1,r:88,medalX:264.66,medalY:587,name:{x:139,y:797,w:252,h:78}},3:{x:634,y:542,w:250,h:262.63,cx:759,cy:691.27,r:84,medalX:759,medalY:585,name:{x:633,y:797,w:252,h:78}}};
 const layout={width:W,height:H,title:{x:512,y:402,width:684},slots,row:{x:153,y:896,w:718,h:61,step:65,count:5},progress:{x:188,y:1278,w:457,h:25},total:{x:778,y:1284,width:208},goal:{x:538,y:1357,width:484}};
 const scenes={background:{width:W,height:H},foreground:{width:W,height:H},header:{width:W,height:420},'top-1':{width:400,height:400},'top-2':{width:400,height:400},'top-3':{width:400,height:400},heart:{width:256,height:256}};
 function transform(x,y,w,h,iw,ih,angle=0){const c=Math.cos(angle),s=Math.sin(angle);return{a:c*w/iw,b:s*w/iw,c:-s*h/ih,d:c*h/ih,tx:x+w/2-c*w/2+s*h/2,ty:y+h/2-s*w/2-c*h/2};}
 function timeline(frame,sizes,scene='background',motion=true){
  if(!scenes[scene])throw Error('Unknown scene '+scene);const f=motion?((frame%FRAMES)+FRAMES)%FRAMES:0,p=f/FRAMES,breath=Math.sin(TAU*p),list=[];
  const add=(id,key,x,y,w,h,angle=0,alpha=1)=>{const size=sizes[key];if(!size)throw Error('Missing layer '+key);list.push({id,key,alpha:Math.max(0,Math.min(1,alpha)),layout:{x:0,y:0,width:size[0],height:size[1]},transform:transform(x,y,w,h,size[0],size[1],angle)});};
  function header(){add('flag','flag',450+2*breath,72+3*Math.sin(TAU*p+.3),554,230,.009*breath);add('dragon','dragon',38,49-2*breath,645,331,.003*breath);}
  function pulseHeart(id,x,y,w){const s=1+.025*Math.sin(TAU*p*2),h=w*229/264;add(id,'heart',x-(s-1)*w/2,y-(s-1)*h/2,w*s,h*s);}
  function glint(id,x,y,size,phase=0){const wave=Math.pow(Math.max(0,Math.sin(TAU*(p+phase))),7);add(id,'glint',x-size/2,y-size/2,size,size,.12, .6*wave);}
  if(scene==='background'){header();add('panel','panel',17,190,990,1310);for(const rank of [2,1,3]){const b=slots[rank].name;add('name-'+rank,'nameplate',b.x,b.y,b.w,b.h);}for(let i=0;i<5;i++)add('row-'+i,'row',layout.row.x,layout.row.y+i*layout.row.step,layout.row.w,layout.row.h);add('track','track',165,1265,505,54);}
  if(scene==='foreground'){
   for(const rank of [2,1,3]){const s=slots[rank];add('podium-'+rank,'podium-'+rank,s.x,s.y,s.w,s.h);pulseHeart('heart-'+rank,s.cx+s.r*.56,s.cy+s.r*.59,58);glint('medal-glint-'+rank,s.medalX-20,s.medalY-25,47,rank*.21);}
   pulseHeart('goal-heart',249,1333,52);glint('corner-left',130,810+100*breath,65,0);glint('corner-right',902,970-100*breath,60,.5);glint('title-light',354+250*(1+Math.sin(TAU*p)),333,58,.2);glint('bottom-light',445,1433,54,.7);
  }
  if(scene==='header')header();
  if(scene.startsWith('top-')){const rank=Number(scene.slice(-1)),key='podium-'+rank,[iw,ih]=sizes[key],w=338,h=w*ih/iw;add('ring',key,(400-w)/2,(400-h)/2,w,h);pulseHeart('heart',278,287,75);glint('sparkle',99,134,65,rank*.15);}
  if(scene==='heart')pulseHeart('heart',36,48,184);
  return list;
 }
 function sizesOf(images){return Object.fromEntries(Object.entries(images).map(([k,i])=>[k,[i.naturalWidth||i.width,i.naturalHeight||i.height]]));}
 function drawLayer(ctx,images,frame,scene='background',motion=true){for(const s of timeline(frame,sizesOf(images),scene,motion)){if(s.alpha<.05)continue;ctx.save();ctx.globalAlpha*=s.alpha;const t=s.transform;ctx.transform(t.a,t.b,t.c,t.d,t.tx,t.ty);ctx.drawImage(images[s.key],0,0);ctx.restore();}}
 function clean(data={}){const top=Array.isArray(data.top)?data.top.map((v,i)=>({id:String(v.id??i),rank:Number(v.rank)||i+1,name:String(v.name??''),likes:Math.max(0,Number(v.likes)||0),avatar:v.avatar||null})).sort((a,b)=>a.rank-b.rank):[];return{title:String(data.title??'BXH TẬP TẬP'),top,totalLikes:Math.max(0,Number(data.totalLikes)||0),goal:Math.max(0,Number(data.goal)||0),rowOffset:Math.max(0,Math.floor(Number(data.rowOffset)||0))};}
 function text(g,value,x,y,size,width,color='#fff3d4',align='center',gold=false){
  g.save();g.textAlign=align;g.textBaseline='middle';g.font=`700 ${size}px "Segoe UI", Arial, sans-serif`;while(g.measureText(value).width>width&&size>12){size--;g.font=`700 ${size}px "Segoe UI", Arial, sans-serif`;}
  g.lineJoin='round';if(gold){g.strokeStyle='#722306';g.lineWidth=Math.max(1,size*.045);g.fillStyle='#803900';for(let d=4;d>0;d--)g.fillText(value,x+d*.45,y+d);const grad=g.createLinearGradient(0,y-size*.48,0,y+size*.48);grad.addColorStop(0,'#fffdea');grad.addColorStop(.4,'#ffe790');grad.addColorStop(.54,'#e4a142');grad.addColorStop(.78,'#fff1bb');grad.addColorStop(1,'#bc6d18');g.fillStyle=grad;g.strokeText(value,x,y);g.fillText(value,x,y);}else{g.fillStyle=color;g.shadowColor='#330000';g.shadowBlur=3;g.shadowOffsetY=1;g.fillText(value,x,y);}g.restore();
 }
 function avatar(g,viewer,x,y,r,avatars,rank){g.save();g.beginPath();g.arc(x,y,r,0,TAU);g.clip();const image=viewer&&avatars[viewer.id];if(image){const iw=image.naturalWidth||image.width,ih=image.naturalHeight||image.height,s=Math.min(iw,ih);g.drawImage(image,(iw-s)/2,(ih-s)/2,s,s,x-r,y-r,r*2,r*2);}else{const bg=g.createLinearGradient(x-r,y-r,x+r,y+r);bg.addColorStop(0,rank===1?'#6e3447':rank===2?'#254b78':'#653c31');bg.addColorStop(1,'#1f1425');g.fillStyle=bg;g.fillRect(x-r,y-r,r*2,r*2);if(viewer){const initials=viewer.name.trim().split(/\s+/).slice(-2).map(v=>Array.from(v)[0]||'').join('').toUpperCase();text(g,initials,x,y,r*.56,r*1.6,'#fff6e8');}}g.restore();}
 const fmt=n=>Math.round(n).toLocaleString('vi-VN');
 function drawData(g,data,avatars={}){data=clean(data);for(const rank of [2,1,3]){const viewer=data.top.find(v=>v.rank===rank),s=slots[rank];avatar(g,viewer,s.cx,s.cy,s.r,avatars,rank);const b=s.name;text(g,viewer?.name||'Chờ người tham gia',b.x+b.w/2,b.y+b.h*.37,26,b.w*.82,'#fff9f1');text(g,fmt(viewer?.likes||0),b.x+b.w/2,b.y+b.h*.71,29,b.w*.82,'#fff1b1');}
  const remaining=data.top.filter(v=>v.rank>3),offset=remaining.length>5?data.rowOffset%remaining.length:0,rows=remaining.length>5?Array.from({length:5},(_,i)=>remaining[(offset+i)%remaining.length]):remaining;
  for(let i=0;i<5;i++){const v=rows[i];if(!v)continue;const cy=layout.row.y+i*layout.row.step+layout.row.h/2;text(g,String(v.rank),222,cy,26,58);avatar(g,v,294,cy,23,avatars,v.rank);g.save();g.strokeStyle='#ffd57c';g.lineWidth=2;g.beginPath();g.arc(294,cy,24,0,TAU);g.stroke();g.restore();text(g,v.name,344,cy,26,332,'#fff7ef','left');text(g,fmt(v.likes),815,cy,29,140,'#fff0b0','right');}
  const b=layout.progress,fraction=data.goal>0?Math.min(1,data.totalLikes/data.goal):0;if(fraction>0){g.save();g.beginPath();g.roundRect(b.x,b.y,b.w,b.h,b.h/2);g.clip();const grad=g.createLinearGradient(0,b.y,0,b.y+b.h);grad.addColorStop(0,'#fff8ff');grad.addColorStop(.35,'#ff72c7');grad.addColorStop(1,'#e50968');g.fillStyle=grad;g.fillRect(b.x,b.y,b.w*fraction,b.h);g.restore();}
  text(g,data.title,layout.title.x,layout.title.y,72,layout.title.width,'#fff0b0','center',true);text(g,fmt(data.totalLikes),layout.total.x,layout.total.y,48,layout.total.width,'#fff0b0','center',true);text(g,'Mục tiêu: '+fmt(data.goal)+' tim',layout.goal.x,layout.goal.y,30,layout.goal.width,'#fff9ee');
 }
 function drawRanks(g){for(const rank of [2,1,3]){const s=slots[rank];text(g,String(rank),s.medalX,s.medalY,rank===1?38:32,58,'#fff9d6','center',true);}}
 function draw(g,images,frame,data,avatars={},motion=true){g.clearRect(0,0,W,H);drawLayer(g,images,frame,'background',motion);drawData(g,data,avatars);drawLayer(g,images,frame,'foreground',motion);drawRanks(g);}
 async function load(base='.',loader){loader=loader||((url)=>new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('Cannot load '+url));image.src=url;}));return Object.fromEntries(await Promise.all(parts.map(async key=>[key,await loader(base+'/layers/'+key+'.png')])));}
 function create(canvas,{base='.',data={},motion=true}={}){let model=clean(data),images=null,disposed=false,raf=0,start=null,paused=false,heldFrame=0,drawnFrame=-1;const avatars={},requests=new Map();canvas.width=W;canvas.height=H;const g=canvas.getContext('2d');
  function loadAvatars(){for(const v of model.top){if(!v.avatar){requests.delete(v.id);delete avatars[v.id];continue;}if(requests.get(v.id)===v.avatar)continue;requests.set(v.id,v.avatar);delete avatars[v.id];const img=new Image();img.referrerPolicy='no-referrer';img.onload=()=>{if(!disposed&&requests.get(v.id)===v.avatar){avatars[v.id]=img;paint();}};img.onerror=()=>{if(requests.get(v.id)===v.avatar)delete avatars[v.id];};img.src=v.avatar;}const ids=new Set(model.top.map(v=>v.id));for(const id of requests.keys())if(!ids.has(id)){requests.delete(id);delete avatars[id];}}
  function paint(){if(images&&!disposed){draw(g,images,heldFrame,model,avatars,motion);drawnFrame=heldFrame;}}
  function tick(t){if(disposed)return;if(start===null)start=t;if(!paused)heldFrame=motion?Math.floor((t-start)*.03)%FRAMES:0;if(!document.hidden&&heldFrame!==drawnFrame)paint();raf=requestAnimationFrame(tick);}
  const ready=load(base).then(x=>{if(disposed)return;images=x;loadAvatars();paint();raf=requestAnimationFrame(tick);});
  return{ready,setData(next){model=clean({...model,...next});loadAvatars();paint();},setMotion(value){motion=Boolean(value);paint();},seek(frame){paused=true;heldFrame=Math.max(0,Math.min(FRAMES-1,Math.floor(frame)));paint();},play(){start=performance.now()-heldFrame/FPS*1000;paused=false;},pause(){paused=true;},destroy(){disposed=true;cancelAnimationFrame(raf);requests.clear();for(const k of Object.keys(avatars))delete avatars[k];}};
 }
 return Object.freeze({W,H,FPS,FRAMES,parts,layout,scenes,timeline,drawLayer,drawData,drawRanks,draw,load,create,clean});
});
