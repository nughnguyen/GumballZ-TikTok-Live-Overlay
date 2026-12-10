const {EventEmitter}=require('events');
// Khung tên trả phí, mở theo TỪNG GÓI mua trên web (khoá theo tài khoản, chốt 8 giờ như cũ).
// 25-10-2026: thêm "Bộ 20 khung Dễ thương" 189.000đ, KC −39% (25_…44_, tools/tao-khung-de-thuong.py).
const PREMIUM=['17_bach_kim','18_sapphire','19_ruby','20_ho_phach','21_luc_bao','22_obsidian','23_dong_hong','24_opal'];
const DE_THUONG=['25_meo_hoang_gia','26_tho_may','27_ky_lan_cau_vong','28_gau_dau','29_cun_vuong_mien','30_gau_truc_ngoc','31_cao_anh_dao','32_rong_con_keo','33_lau_dai_keo_bong','34_banh_ngot','35_thien_than_ti_hon','36_vo_so_ngoc_trai','37_chim_canh_cut_bang','38_ga_con_nang','39_meo_mat_trang','40_buom_pha_le','41_ho_con_li_xi','42_heo_con_may_man','43_hamster_kim_cuong','44_cuu_bong_giac_mo'];
const GOI='bo-50-video-user-khung';
const BO=[
 {goi:GOI,ten:'50 Video User + 8 khung cao cấp',gia:189000,khung:PREMIUM,laGoiVideo:true},
 {goi:'bo-20-khung-de-thuong',ten:'Bộ 20 khung Dễ thương',gia:189000,khung:DE_THUONG},
];
const boCua=id=>{const k=String(id||'').toLowerCase();return BO.find(b=>b.khung.includes(k))||null;};
class QuyenKhung extends EventEmitter {
 constructor(){super();this.reset();}
 reset(){this.owner=null;this.daMua={};this.until=0;this.emit('doi');}
 capNhat(products,owner){
  const moi={};
  for(const b of BO){
   const p=(products||[]).find(p=>p.id==='web:'+b.goi&&p.nguon==='web');
   // Gói 50 Video User xưa nay phải là gói zip video-user; bộ khung thuần thì chỉ cần đã mua thật (giá > 0).
   moi[b.goi]=Boolean(owner&&p?.daMua===true&&p.gia>0&&!p.mienPhi&&(!b.laGoiVideo||(p.goi===true&&p.loai==='video-user')));
  }
  const changed=this.owner!==owner||BO.some(b=>Boolean(this.daMua[b.goi])!==moi[b.goi]);
  this.owner=owner;this.daMua=moi;this.until=Date.now()+8*60*60*1000;if(changed)this.emit('doi');
 }
 coGoi(goi,owner){return Boolean(owner&&owner===this.owner&&this.daMua[goi]&&Date.now()<this.until);}
 duocDung(id,owner){const b=boCua(id);return !b||this.coGoi(b.goi,owner);}
 baoCao(owner){
  // goi/gia/khung/daMua giữ nguyên nghĩa cũ (gói 8 khung) cho trang cài bản cũ còn đọc.
  return {goi:'web:'+GOI,gia:189000,khung:PREMIUM,daMua:this.coGoi(GOI,owner),
   bo:BO.map(b=>({goi:'web:'+b.goi,ten:b.ten,gia:b.gia,khung:b.khung,daMua:this.coGoi(b.goi,owner)}))};
 }
}
module.exports=new QuyenKhung();module.exports.QuyenKhung=QuyenKhung;module.exports.PREMIUM=PREMIUM;module.exports.DE_THUONG=DE_THUONG;module.exports.GOI=GOI;module.exports.BO=BO;

module.exports.chanTep = duoc => (req,res,next) => {
 let id;try{id=require('path').basename(decodeURIComponent(req.path).replace(/\\/g,'/')).toLowerCase().replace(/[. ]+$/,'').replace(/\.svga$/i,'');}catch{return res.sendStatus(400);}
 if(!duoc(id))return res.status(402).set('Cache-Control','no-store').json({error:'Khung này thuộc một bộ khung trả phí chưa mua.',chuaMua:true});
 res.set('Cache-Control','no-store');next();
};
