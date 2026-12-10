(function(root){
  'use strict';
  // Bán kính viên quà theo giá trị (kim cương), trong hệ toạ độ hũ 440px.
  //   scale  = "Kích thước quà" (0.6–3.0). Tới 1.6 là đường cong cũ (cỡ viên
  //            nhỏ + độ cong); trên 1.6 (21-10-2026) phóng đều mọi viên thêm
  //            scale/1.6 — 300% là to gần gấp đôi 160%.
  //   chenh  = "Độ chênh to nhỏ" (0.5–2.0, 1 = như cũ). Lớn hơn 1 thì quà rẻ
  //            nhỏ đi, quà đắt to ra quanh một mốc giữa; nhỏ hơn 1 thì các
  //            viên đều cỡ nhau hơn.
  function radius(value,scale=1,geometry={coVien:1,nuaMieng:146},chenh=1){
    const coins=Number.isFinite(Number(value))?Math.max(0,Number(value)):0;
    const t=Math.min(1,Math.log10(1+coins)/Math.log10(30001));
    const s=Math.min(1.6,scale),phong=Math.max(1,scale/1.6);
    // One value-to-size curve in the common 440px jar coordinate system.
    // Neither transparent margins nor each artwork's mouth changes that curve.
    const ceiling=60,small=4*s;
    let wanted=small+(ceiling-small)*Math.pow(t,1.65/s);
    const c=Number(chenh);
    if(Number.isFinite(c)&&c>0&&c!==1){
      // Mốc giữa = cỡ của món ~100 xu: dưới mốc co lại, trên mốc nở ra.
      const tm=Math.log10(101)/Math.log10(30001);
      const giua=small+(ceiling-small)*Math.pow(tm,1.65/s);
      wanted=giua*Math.pow(wanted/giua,c);
    }
    wanted=Math.max(2,wanted*phong);
    // Exception for an unusually narrow custom opening: clamp only oversized
    // gifts, without shrinking every other gift in that jar as well.
    const opening=Number(geometry.nuaMieng);
    return Math.min(wanted,Number.isFinite(opening)&&opening>0?opening*.95:ceiling*phong*Math.max(1,c||1));
  }
  const api=Object.freeze({radius});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.GumballZGiftSize=api;
})(typeof window==='object'?window:globalThis);
