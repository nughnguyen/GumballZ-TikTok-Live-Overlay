const express = require("express");
const fs = require("node:fs/promises");
const path = require("node:path");
const cloud = require("../cloud");
const { DATA_DIR } = require("../paths");
const THU_MUC = path.join(DATA_DIR, "hu-qua-ai");
const hopLe = id => /^[0-9a-f-]{36}$/i.test(id);
function createHuQuaAiRouter() {
  const r = express.Router();
  const xuLy = fn => async (req, res) => {
    try { res.json(await fn(req)); }
    catch (e) { res.status(e.status || 502).json({ error: e.message || "Không kết nối được máy chủ." }); }
  };
  r.get("/", xuLy(() => cloud.huQuaAi()));
  r.post("/", xuLy(req => cloud.huQuaAi("", { method: "POST", body: req.body })));
  r.post("/nap", xuLy(req => cloud.huQuaAi("/nap", { method: "POST", body: req.body })));
  r.post("/:id/yeu-thich", xuLy(req => {
    if (!hopLe(req.params.id)) throw Object.assign(new Error("Mã thiết kế không hợp lệ."), {status:400});
    return cloud.huQuaAi(`/${req.params.id}/yeu-thich`, {method:"POST",body:{}});
  }));
  r.get("/nap/:maDon", xuLy(req => cloud.huQuaAi("/nap/" + encodeURIComponent(req.params.maDon))));
  r.post("/:id/kho", xuLy(req => {
    if(!hopLe(req.params.id)) throw Object.assign(new Error("Hũ mặc định không thể xóa."),{status:400});
    return cloud.huQuaAi(`/${req.params.id}/kho`,{method:"POST",body:{khoiPhuc:req.body?.khoiPhuc===true}});
  }));
  r.get("/:id/anh", async (req,res)=>{
    try {
      if(!hopLe(req.params.id)) return res.sendStatus(404);
      const d=await cloud.huQuaAi(`/${req.params.id}/anh`);
      res.set("Cache-Control","private, max-age=300").type("png").send(Buffer.from(d.png,"base64"));
    } catch(e){res.status(e.status||502).end();}
  });
  r.post("/:id/cai", xuLy(async req => {
    if (!hopLe(req.params.id)) throw Object.assign(new Error("Mã thiết kế không hợp lệ."), { status: 400 });
    const d = await cloud.huQuaAi(`/${req.params.id}/anh`);
    const png = Buffer.from(d.png || "", "base64");
    if (png.length < 24 || png.length > 20_000_000 || png.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") throw new Error("Ảnh tải về không hợp lệ.");
    await fs.mkdir(THU_MUC, { recursive: true });
    const tep = path.join(THU_MUC, `${req.params.id}.png`);
    await fs.writeFile(tep + ".tmp", png);
    await fs.rename(tep + ".tmp", tep);
    return { url: `/hu-qua-ai/anh/${req.params.id}.png`, ten: d.ten, loai: d.loai === "cay" ? "cay" : "hu" };
  }));
  return r;
}
module.exports = { createHuQuaAiRouter, THU_MUC };
