module.exports = (router,model,broadcast) => {
 router.post('/swap',(req,res) => {
  const {from,to}=req.body||{};
  if(!Number.isSafeInteger(from)||from<1||!Number.isSafeInteger(to)||to<1)return res.status(400).json({error:'Ô không hợp lệ'});
  if(!model.swap(from,to))return res.status(404).json({error:'Không tìm thấy ô'});
  broadcast();res.json({ok:true});
 });
};
