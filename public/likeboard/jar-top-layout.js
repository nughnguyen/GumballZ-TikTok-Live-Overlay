/* Position the donor row inside the transparent jar interior, below its name. */
(function(root){
 'use strict';
 function plan(geometry,skin,rowHeight=176,artworkUrl=''){
  // Bố cục miệng hũ GumballZ đã được duyệt bằng ảnh; hũ khác vẫn tự dò.
  if(skin==='custom'&&['/hu-qua-ai/anh/0fd21cbc-99f0-4f0a-aaf0-c5f6819d3312.png','/hu-qua-ai/anh/7f96edf8-7096-4896-b2fb-44df6f9e2dcc.png'].includes(artworkUrl))
   return {top:0,scale:1,left:50,profile:'gumballz-rim'};
  const points=geometry.thanh||[],ys=points.map(p=>p[1]),xs=points.map(p=>p[0]);
  const floor=Math.min(420,ys.length?Math.max(...ys):370);
  const start=skin==='custom'?Math.max(100,geometry.yCo+8):Math.max(145,geometry.yCo+12);
  const bottom=Math.max(start+50,floor-14),crown=36;
  const interior=geometry.longTop?geometry.longTop-28:xs.length?Math.max(...xs)-Math.min(...xs)-28:300;
  const scale=Math.max(.24,Math.min(.72,interior/400,(bottom-start)/(rowHeight+crown+8)));
  return {top:start+crown*scale+2,scale,left:(geometry.giuaTop??geometry.giua)/geometry.w*100,bottom,clearTop:start};
 }
 root.GumballZJarTopLayout={plan};
 if(typeof module==='object'&&module.exports)module.exports={plan};
})(typeof window==='object'?window:globalThis);
