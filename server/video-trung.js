// Tìm video TRÙNG NỘI DUNG trong thư viện — giống từng byte với một file vừa
// nhận vào (tải lên từ máy, giải nén từ gói combo của cửa hàng).
//
// Vì sao cần: một clip hiệu ứng nặng 5–60MB, và người dùng rất hay tải lại đúng
// cái clip đã có — kéo từ thư mục Tải về lần nữa, hay chọn "Tải mới từ máy"
// trong ô Stream Deck thay vì chọn trong thư viện. Mỗi lần như vậy là thêm một
// bản sao trên đĩa và thêm một dòng cùng hình trong thư viện, mà không ai phân
// biệt được dòng nào đang được luật hay ô nào dùng.
//
// So TÊN là không đủ (cùng clip, đổi tên file) mà cũng là quá tay (hai clip
// khác nhau cùng tên "video.mp4"), nên so NỘI DUNG. Để khỏi băm lại cả thư viện
// mỗi lần, chỉ băm những file CÙNG CỠ với file mới — hai clip khác nhau hầu như
// không bao giờ trùng tới từng byte độ dài — và nhớ lại kết quả băm theo
// (tên file, cỡ, giờ sửa).
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { videos } = require("./models");
const { UPLOADS_DIR } = require("./paths");

const daBam = new Map(); // "filename|size|mtimeMs" -> sha256

function bamFile(duong) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    fs.createReadStream(duong)
      .on("data", (chunk) => hash.update(chunk))
      .on("error", reject)
      .on("end", () => resolve(hash.digest("hex")));
  });
}

// Trả về dòng video đã có trong thư viện nếu nó giống hệt file ở `duongMoi`,
// không thì null. `boQua` là tên file (trong uploads) của chính file mới, nếu
// nó đã nằm sẵn trong thư mục — để khỏi tự so với chính mình.
async function timVideoTrung(duongMoi, { boQua = null } = {}) {
  let coMoi;
  try {
    coMoi = fs.statSync(duongMoi).size;
  } catch {
    return null;
  }

  const ungVien = [];
  for (const v of videos.list()) {
    if (v.filename === boQua) continue;
    const duong = path.join(UPLOADS_DIR, v.filename);
    let st;
    try {
      st = fs.statSync(duong);
    } catch {
      continue; // dòng mồ côi, file đã mất — không đem ra so
    }
    if (st.size === coMoi) ungVien.push({ v, duong, st });
  }
  if (!ungVien.length) return null;

  const bamMoi = await bamFile(duongMoi);
  for (const { v, duong, st } of ungVien) {
    const khoa = `${v.filename}|${st.size}|${st.mtimeMs}`;
    let bam = daBam.get(khoa);
    if (!bam) {
      bam = await bamFile(duong).catch(() => null);
      if (!bam) continue;
      daBam.set(khoa, bam);
    }
    if (bam === bamMoi) return v;
  }
  return null;
}

module.exports = { timVideoTrung, bamFile };
