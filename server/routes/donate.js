const express = require('express');
module.exports = function createDonateRouter(donate, layAnhTiktok = null) {
  const router=express.Router();
  router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  // Cookie quản trị không được biến một form ở website khác thành lệnh điều
  // khiển app hoặc đổi khóa webhook. OBS chỉ đọc socket, không dùng POST này.
  router.use((req,res,next)=>{
    if(!['POST','PUT','PATCH','DELETE'].includes(req.method))return next();
    if(!req.is('application/json'))return res.status(415).json({error:'Vui lòng gửi dữ liệu JSON.'});
    const origin=req.get('origin');
    if(origin&&origin!==`${req.protocol}://${req.get('host')}`)return res.status(403).json({error:'Yêu cầu phải được gửi từ chính ứng dụng GumballZ.'});
    next();
  });
  const action=fn=>async(req,res)=>{try{res.json(await fn(req));}catch(error){res.status(error.status>=400&&error.status<600?error.status:400).json({error:error.message||'Không thực hiện được thao tác Donate.'});}};
  router.get('/',(_req,res)=>res.json(donate.state()));
  router.get('/config',action(()=>donate.config()));
  // Ảnh đại diện TikTok cho trang Donate: trả nguyên ảnh (cùng nguồn) để giao diện cắt vuông rồi lưu như ảnh tự chọn.
  router.get('/tiktok-avatar',async(req,res)=>{
    if(!layAnhTiktok)return res.status(404).json({error:'Bản này chưa hỗ trợ lấy ảnh TikTok.'});
    try{const {type,body}=await layAnhTiktok(String(req.query.id||''));res.type(type).send(body);}
    catch(error){res.status(error.status>=400&&error.status<600?error.status:502).json({error:error.message||'Chưa lấy được ảnh TikTok.'});}
  });
  // mp3 tiếng đọc tiếng Việt của lượt đang phát — lớp phủ OBS phát (giọng do web tạo, xem donate.tiengDoc).
  router.get('/tieng/:id',async(req,res)=>{
    try{const mp3=await donate.tiengDoc(String(req.params.id));res.type('audio/mpeg').send(mp3);}
    catch(error){res.status(error.status>=400&&error.status<600?error.status:502).json({error:error.message||'Chưa có giọng đọc.'});}
  });
  router.post('/config',action(req=>donate.saveConfig(req.body||{})));
  router.post('/webhook-secret',action(()=>donate.webhookSecret()));
  router.post('/controls',action(req=>donate.controls(req.body||{})));
  router.post('/skip',action(()=>donate.skip()));
  router.post('/thu',action(req=>donate.thu(String(req.body?.loai||''))));
  router.post('/sync',action(async()=>{await donate.cycle();return donate.state();}));
  return router;
};
