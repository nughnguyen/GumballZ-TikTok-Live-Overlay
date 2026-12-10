// Sổ chi phí AI: mỗi lần gọi Claude / tạo ảnh ghi một dòng vào data/chi-phi.jsonl,
// để Studio luôn hiện "hôm nay đã tiêu bao nhiêu" — chủ dặn phải luôn thấy được
// chỗ nào đang làm tốn tiền AI.
const fs = require("node:fs");
const path = require("node:path");
const { THU_MUC } = require("../cai-dat");

const TEP = path.join(THU_MUC, "chi-phi.jsonl");
const TY_GIA = Number(process.env.FX_TY_GIA_USD || 26000); // VNĐ cho 1 USD, chỉ để hiển thị

// USD cho 1 triệu token (vào / ra). Ảnh gpt-image-2 / 2.5: chữ vào 5, ảnh vào 8, ảnh ra 30.
const GIA = {
  "claude-opus-5-5": { vao: 4, ra: 20 },
  "claude-sonnet-5-5": { vao: 2, ra: 10 },
  "claude-haiku-5-5": { vao: 0.1, ra: 0.5 },
  "gpt-image": { chuVao: 5, anhVao: 8, ra: 30 },
};

function ghi(viec, usd, chiTiet = {}) {
  fs.mkdirSync(THU_MUC, { recursive: true });
  fs.appendFileSync(TEP, JSON.stringify({ luc: new Date().toISOString(), viec, usd: Number(usd.toFixed(5)), ...chiTiet }) + "\n");
  return { usd, vnd: Math.round(usd * TY_GIA) };
}

function tienClaude(model, usage) {
  const g = GIA[model] || GIA["claude-opus-5-5"];
  const vao = (usage?.input_tokens || 0) + (usage?.cache_creation_input_tokens || 0) * 1.25 + (usage?.cache_read_input_tokens || 0) * 0.1;
  return (vao * g.vao + (usage?.output_tokens || 0) * g.ra) / 1e6;
}

function tienAnh(usage) {
  const g = GIA["gpt-image"];
  const v = usage?.input_tokens_details || {};
  return ((v.text_tokens || 0) * g.chuVao + (v.image_tokens || 0) * g.anhVao + (usage?.output_tokens || 0) * g.ra) / 1e6;
}

function homNay() {
  let usd = 0, soLan = 0;
  const ngay = new Date().toISOString().slice(0, 10);
  try {
    for (const dong of fs.readFileSync(TEP, "utf8").split("\n")) {
      if (!dong.startsWith('{"luc":"' + ngay)) continue;
      usd += JSON.parse(dong).usd || 0;
      soLan++;
    }
  } catch {}
  return { usd: Number(usd.toFixed(4)), vnd: Math.round(usd * TY_GIA), soLan };
}

module.exports = { ghi, tienClaude, tienAnh, homNay, TY_GIA };
