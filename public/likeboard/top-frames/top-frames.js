/* GumballZ Live layered frame player. UMD, no framework and no network dependencies. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GumballZTopFrames=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const FPS=30,FRAMES=120,SIZE=512,TAU=Math.PI*2;
 const parts=['laurel-left','laurel-right','crest','ring','crown','rank-label','glint'];
 const names=['Vàng • Ruby','Bạc • Sapphire','Đồng • Amber'];
 function matrix(x,y,w,h,iw,ih,angle=0,px=.5,py=.5){
  const c=Math.cos(angle),s=Math.sin(angle),sx=w/iw,sy=h/ih;
  return{a:c*sx,b:s*sx,c:-s*sy,d:c*sy,tx:x+w*px-c*w*px+s*h*py,ty:y+h*py-s*w*px-c*h*py};
 }
 function timeline(frame,sizes,{effects=true,label=true}={}){
  const f=((frame%FRAMES)+FRAMES)%FRAMES,p=f/FRAMES,swing=Math.sin(TAU*p),list=[];
  const add=(key,x,y,w,h,angle=0,alpha=1,px=.5,py=.5)=>{
   if(!sizes[key])throw Error('Missing image: '+key);const [iw,ih]=sizes[key];
   list.push({id:key,key,alpha:Math.max(0,Math.min(1,alpha)),layout:{x:0,y:0,width:iw,height:ih},transform:matrix(x,y,w,h,iw,ih,angle,px,py)});
  };
  add('laurel-left',30,86,151,342,-.016-.024*swing,1,.89,.92);
  add('laurel-right',331,86,151,342,.016+.024*swing,1,.11,.92);
  add('ring',76,86,360,360);
  add('crest',87,348,338,157);
  add('crown',128,25-1.8*Math.sin(TAU*p),256,109);
  if(label)add('rank-label',191,445,130,43);
  if(effects){
   const phase=f%60;
   const sweep=(phase-13)/30;
   if(sweep>=0&&sweep<=1){
    const a=Math.PI/2-sweep*Math.PI,alpha=Math.pow(Math.sin(Math.PI*sweep),.65);
    for(const side of [-1,1]){const x=256+side*180*Math.cos(a),y=266+180*Math.sin(a);add('glint',x-44,y-44,88,88,a,alpha);list[list.length-1].id=side<0?'glint-left':'glint-right';}
   }
   const crownFlash=Math.pow(Math.max(0,Math.sin(TAU*(p*2-.58))),16);
   add('glint',234,28,44,44,.25,crownFlash*.85);
   list[list.length-1].id='glint-crown';
  }
  return list;
 }
 function draw(ctx,images,frame,options={}){
  const sizes={};for(const [k,img]of Object.entries(images))sizes[k]=[img.naturalWidth||img.width,img.naturalHeight||img.height];
  for(const s of timeline(frame,sizes,options)){if(s.alpha<.001)continue;ctx.save();ctx.globalAlpha*=s.alpha;const t=s.transform;ctx.transform(t.a,t.b,t.c,t.d,t.tx,t.ty);ctx.drawImage(images[s.key],0,0);ctx.restore();}
 }
 async function load(rank,base='.',loader){
  if(![1,2,3].includes(Number(rank)))throw Error('rank must be 1, 2 or 3');
  loader=loader||((url)=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Cannot load '+url));img.src=url;}));
  const keys=parts;
  const result=await Promise.all(keys.map(async key=>[key,await loader(`${base}/layers/top-${rank}/${key}.png`)]));return Object.fromEntries(result);
 }
 function mount(canvas,{rank=1,base='.',effects=true,label=true,speed=1}={}){
  let disposed=false,raf=0,start=null,images=null,paused=false,stoppedAt=0;
  canvas.width=canvas.height=SIZE;const ctx=canvas.getContext('2d');
  function paint(t){if(disposed)return;if(start===null)start=t;const frame=Math.floor((t-start)*.001*FPS*speed);ctx.clearRect(0,0,SIZE,SIZE);draw(ctx,images,frame,{effects,label});if(!paused)raf=requestAnimationFrame(paint);}
  const ready=load(rank,base).then(loaded=>{if(disposed)return;images=loaded;raf=requestAnimationFrame(paint);});
  return{ready,destroy(){disposed=true;cancelAnimationFrame(raf);},pause(){if(paused)return;paused=true;stoppedAt=performance.now();cancelAnimationFrame(raf);},play(){if(!paused||disposed)return;paused=false;if(start!==null)start+=performance.now()-stoppedAt;if(images)raf=requestAnimationFrame(paint);}};
 }
 return Object.freeze({SIZE,FPS,FRAMES,names,parts,timeline,draw,load,mount,avatar:{cx:256,cy:266,radius:145}});
});
