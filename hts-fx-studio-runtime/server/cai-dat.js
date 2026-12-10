// Cài đặt của máy này (địa chỉ + mật khẩu OBS, nguồn camera, vị trí má…).
// Lưu thành một tệp JSON trong data/ — thư mục này nằm trong .gitignore, vì
// mật khẩu WebSocket của OBS không được lên GitHub.
const fs = require("node:fs");
const path = require("node:path");

const THU_MUC = process.env.HTSFX_DATA || path.join(__dirname, "..", "data");
const TEP = path.join(THU_MUC, "cai-dat.json");

let bo = null;

function nap() {
  if (bo) return bo;
  try {
    bo = JSON.parse(fs.readFileSync(TEP, "utf8"));
  } catch {
    bo = {};
  }
  return bo;
}

function get(khoa, macDinh) {
  const v = nap()[khoa];
  return v === undefined ? macDinh : v;
}

function set(khoa, giaTri) {
  nap()[khoa] = giaTri;
  fs.mkdirSync(THU_MUC, { recursive: true });
  // Ghi ra tệp tạm rồi đổi tên: tắt máy giữa chừng không để lại JSON hỏng.
  const tam = TEP + ".tam";
  fs.writeFileSync(tam, JSON.stringify(bo, null, 2));
  fs.renameSync(tam, TEP);
}

module.exports = { get, set, THU_MUC };
