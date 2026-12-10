// Đọc gói .zip của cửa hàng — combo nhiều clip giao trong MỘT file.
//
// Không kéo thêm thư viện: zip chỉ là một mục lục ở cuối file trỏ vào từng
// khối dữ liệu, và mỗi khối hoặc để nguyên (STORE — webm/mp4 vốn đã nén, gói
// của cửa hàng dựng kiểu này) hoặc nén deflate mà zlib có sẵn. Đọc theo vị
// trí, từng mục một, nên gói 500MB cũng không phải nạp cả vào RAM — chỉ giữ
// đúng một clip tại một thời điểm.
//
// Gói đến từ cửa hàng của chính mình, nhưng vẫn là file tải qua mạng: tên mục
// chỉ lấy phần TÊN FILE (bỏ mọi thư mục, kể cả "../"), CRC32 phải khớp, và có
// trần số mục / cỡ giải nén để một file hỏng không đổ đầy ổ đĩa.
const fs = require("fs");
const zlib = require("zlib");

const TOI_DA_MUC = 500;
const TOI_DA_MOT_MUC = 1024 * 1024 * 1024; // 1GB mỗi clip là quá đủ

function loi(chu) {
  const e = new Error(chu);
  e.giaiNen = true;
  return e;
}

function docDu(fd, buf, viTri) {
  let da = 0;
  while (da < buf.length) {
    const n = fs.readSync(fd, buf, da, buf.length - da, viTri + da);
    if (n <= 0) throw loi("Gói zip bị cụt.");
    da += n;
  }
  return buf;
}

// Tên mục: cờ bit 11 = UTF-8. Không có cờ thì vẫn thử UTF-8 trước (Explorer
// của Windows và phần lớn công cụ đời mới ghi vậy), hỏng mới coi là latin1.
function giaiTen(buf, utf8) {
  const s = buf.toString("utf8");
  if (utf8 || !s.includes("�")) return s;
  return buf.toString("latin1");
}

function docMucLuc(fd, co) {
  const doc = Math.min(co, 22 + 0xffff);
  const duoi = docDu(fd, Buffer.alloc(doc), co - doc);
  let i = duoi.length - 22;
  for (; i >= 0; i--) if (duoi.readUInt32LE(i) === 0x06054b50) break;
  if (i < 0) throw loi("File tải về không phải gói zip.");

  const soMuc = duoi.readUInt16LE(i + 10);
  const coMucLuc = duoi.readUInt32LE(i + 12);
  const viTriMucLuc = duoi.readUInt32LE(i + 16);
  if (soMuc === 0xffff || viTriMucLuc === 0xffffffff || coMucLuc === 0xffffffff) {
    throw loi("Gói zip quá lớn (ZIP64), bản app này chưa đọc được.");
  }
  if (soMuc > TOI_DA_MUC) throw loi("Gói zip có quá nhiều file.");
  if (viTriMucLuc + coMucLuc > co) throw loi("Mục lục gói zip hỏng.");

  const ml = docDu(fd, Buffer.alloc(coMucLuc), viTriMucLuc);
  const ds = [];
  let p = 0;
  for (let k = 0; k < soMuc; k++) {
    if (p + 46 > ml.length || ml.readUInt32LE(p) !== 0x02014b50) throw loi("Mục lục gói zip hỏng.");
    const co_ = ml.readUInt16LE(p + 8);
    const dTen = ml.readUInt16LE(p + 28);
    const dPhu = ml.readUInt16LE(p + 30);
    const dChu = ml.readUInt16LE(p + 32);
    ds.push({
      ten: giaiTen(ml.subarray(p + 46, p + 46 + dTen), (co_ & 0x0800) !== 0),
      maHoa: (co_ & 0x0001) !== 0,
      cach: ml.readUInt16LE(p + 10),
      crc: ml.readUInt32LE(p + 16),
      nen: ml.readUInt32LE(p + 20),
      goc: ml.readUInt32LE(p + 24),
      viTri: ml.readUInt32LE(p + 42),
    });
    p += 46 + dTen + dPhu + dChu;
  }
  return ds;
}

function docMuc(fd, co, m) {
  if (m.maHoa) throw loi(`“${m.ten}” trong gói bị đặt mật khẩu.`);
  if (m.goc > TOI_DA_MOT_MUC || m.nen > TOI_DA_MOT_MUC) throw loi(`“${m.ten}” trong gói quá lớn.`);
  const dau = docDu(fd, Buffer.alloc(30), m.viTri);
  if (dau.readUInt32LE(0) !== 0x04034b50) throw loi("Gói zip hỏng.");
  const batDau = m.viTri + 30 + dau.readUInt16LE(26) + dau.readUInt16LE(28);
  if (batDau + m.nen > co) throw loi("Gói zip bị cụt.");
  const nen = docDu(fd, Buffer.alloc(m.nen), batDau);

  let du;
  if (m.cach === 0) du = nen;
  else if (m.cach === 8) {
    try {
      du = zlib.inflateRawSync(nen, { maxOutputLength: Math.max(1, m.goc) });
    } catch {
      throw loi(`“${m.ten}” trong gói bị hỏng.`);
    }
  } else throw loi(`“${m.ten}” nén theo kiểu app chưa đọc được.`);

  if (du.length !== m.goc || (zlib.crc32(du) >>> 0) !== m.crc) {
    throw loi(`“${m.ten}” trong gói bị hỏng (sai mã kiểm tra).`);
  }
  return du;
}

function moVaDoc(duongZip, fn) {
  const fd = fs.openSync(duongZip, "r");
  try {
    return fn(fd, fs.fstatSync(fd).size);
  } finally {
    fs.closeSync(fd);
  }
}

// Danh sách FILE trong gói (bỏ thư mục, bỏ rác của macOS). Mỗi mục là
// { ten, co, docRa() } — ten đã cắt còn tên file trần; docRa() mới thật sự đọc
// và giải nén (tự mở file, đọc xong đóng ngay), nên mục bị bỏ qua không tốn
// một byte nào và gọi lúc nào cũng được.
function cacTep(duongZip) {
  const mucLuc = moVaDoc(duongZip, docMucLuc);
  const ra = [];
  for (const m of mucLuc) {
    const duong = m.ten.replace(/\\/g, "/");
    if (duong.endsWith("/")) continue;
    if (duong.split("/").some((d) => d === "__MACOSX")) continue;
    const ten = duong.split("/").pop();
    if (!ten || ten.startsWith(".")) continue;
    ra.push({ ten, co: m.goc, docRa: () => moVaDoc(duongZip, (fd, co) => docMuc(fd, co, m)) });
  }
  return ra;
}

module.exports = { cacTep };
