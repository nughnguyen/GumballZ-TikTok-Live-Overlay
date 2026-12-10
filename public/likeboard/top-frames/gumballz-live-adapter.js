/* Include after top-frames.js. Explicit attach(), no automatic DOM mutation. */
(function(){'use strict';const base=new URL('.',document.currentScript.src).href.replace(/\/$/,'');
 window.GumballZTopFrames={attach({root=document,assetBase=base,effects=true}={}){
  const rows=[...root.querySelectorAll('.hu-top-o[data-hang]')],entries=[],containers=new Set();let disposed=false,raf=0,start=null;
  const ready=Promise.all(rows.map(async row=>{
   const rank=Number(row.dataset.hang),host=row.querySelector('.hu-top-khung');if(!host||![1,2,3].includes(rank))return;
   if(host.querySelector('.gumballz-rank-canvas'))throw Error('Khung Top đã được gắn vào phần tử này.');
   const images=await GumballZTopFrames.load(rank,assetBase);if(disposed)return;
   const canvas=document.createElement('canvas');canvas.width=canvas.height=512;canvas.className='gumballz-rank-canvas';canvas.setAttribute('aria-hidden','true');host.append(canvas);host.classList.add('gumballz-rank-ready');
   const parent=row.closest('.hu-top');if(parent){parent.classList.add('gumballz-ranks-ready');containers.add(parent);}
   entries.push({host,row,canvas,images,ctx:canvas.getContext('2d')});
  })).then(()=>{if(disposed)return;let last=-1;const tick=t=>{if(disposed)return;if(start===null)start=t;const frame=Math.floor((t-start)*.03)%120;if(frame===last){raf=requestAnimationFrame(tick);return;}last=frame;for(const e of entries){if(document.hidden||!e.row.getClientRects().length)continue;e.ctx.clearRect(0,0,512,512);GumballZTopFrames.draw(e.ctx,e.images,frame,{effects});}raf=requestAnimationFrame(tick);};raf=requestAnimationFrame(tick);});
  function destroy(){disposed=true;cancelAnimationFrame(raf);for(const e of entries){e.canvas.remove();e.host.classList.remove('gumballz-rank-ready');}for(const c of containers)c.classList.remove('gumballz-ranks-ready');}
  ready.catch(destroy);return{ready,destroy};
 }};
})();
