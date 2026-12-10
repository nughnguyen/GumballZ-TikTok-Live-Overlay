// Tệp bộ hiệu ứng .gumballzfx = một tệp zip gồm:
//   gumballzfx.json — nhãn gói (phiên bản định dạng, tên app).
// Gói cũ (.htsfx / htsfx.json) vẫn mở được để bộ người dùng đã mua/tải trước
// đây không hỏng; gói mới ghi ra luôn dùng định dạng mới.
//   bo.json     — dòng thời gian, Element, điểm khoanh…
//   <tài nguyên> — CHỈ những ảnh / tiếng mà bộ đang dùng (bỏ các phương án AI nháp chưa duyệt)
//
// Tự viết zip để khỏi kéo thêm thư viện. Gói có thể
// đến từ người lạ (mua / tặng), nên khi mở: chỉ lấy TÊN TỆP (bỏ mọi thư mục, kể cả "../"),
// chỉ nhận đuôi ảnh / tiếng, CRC32 phải khớp, có trần số mục và dung lượng.
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const DINH_DANG = 1;
const TOI_DA_MUC = 200;
const TOI_DA_MOT_MUC = 50 * 1024 * 1024;
const TOI_DA_TONG = 150 * 1024 * 1024;
const DUOI_HOP_LE = /^[\w.-]+\.(png|webp|gif|svg|jpe?g|mp3|wav|ogg|webm|m4a|aac)$/i;
const DA_NEN = /\.(png|webp|gif|jpe?g|mp3|ogg|webm|m4a|aac)$/i; // vốn đã nén → để nguyên (STORE)

const loi = (chu) => Object.assign(new Error(chu), { status: 400 });
// Tiếng có sẵn (tổng hợp bằng WebAudio, public/shared/am-tong-hop.js) — không phải tệp.
const AM_CO_SAN = new Set(["bop", "vut", "ting", "boing", "re", "bum", "kieng", "chao"]);

// Những tệp mà bộ thật sự dùng.
function tepDangDung(bo) {
  const ds = new Set();
  for (const e of bo.elements || []) if (e.anh) ds.add(e.anh);
  for (const t of bo.tracks || []) {
    if (t.loai === "nen" && t.anh) ds.add(t.anh);
    if (t.viec === "am-thanh" && t.am && !AM_CO_SAN.has(t.am)) ds.add(t.am);
  }
  return [...ds];
}

// Bản để BÁN trên cửa hàng: bỏ mọi câu lệnh vẽ AI (hinhAi, promptAnh của Element — công sức của người làm bộ),
// bỏ dấu bộ mẫu / dấu duyệt / dấu nguồn mua. Hình và tiếng đang dùng vẫn đi kèm đầy đủ.
function boDeBan(bo) {
  const { hinhAi: _h, mau: _m, daDuyet: _d, nguonCho: _n, chiXem: _c, tep: _t, ...con } = bo;
  return { ...con, elements: (bo.elements || []).map(({ promptAnh: _p, ...e }) => e) };
}

function dongGoi(thuMuc, bo, { deBan = false } = {}) {
  const dung = tepDangDung(bo).filter((t) => fs.existsSync(path.join(thuMuc, t)));
  const boGon = deBan ? boDeBan(bo) : { ...bo, hinhAi: (bo.hinhAi || []).filter((h) => dung.includes(h.tep)) };
  const muc = [
    ["gumballzfx.json", Buffer.from(JSON.stringify({ dinhDang: DINH_DANG, app: "GumballZ Studio", luc: new Date().toISOString(), ten: bo.ten }, null, 2))],
    ["bo.json", Buffer.from(JSON.stringify(boGon, null, 2))],
    ...dung.map((t) => [t, fs.readFileSync(path.join(thuMuc, t))]),
  ];
  const phan = [], mucLuc = [];
  let viTri = 0;
  for (const [ten, goc] of muc) {
    const tenBuf = Buffer.from(ten, "utf8");
    const nen = !DA_NEN.test(ten);
    const du = nen ? zlib.deflateRawSync(goc, { level: 9 }) : goc;
    const crc = zlib.crc32(goc) >>> 0;
    const dau = Buffer.alloc(30);
    dau.writeUInt32LE(0x04034b50, 0);
    dau.writeUInt16LE(20, 4);
    dau.writeUInt16LE(0x0800, 6); // tên tệp UTF-8
    dau.writeUInt16LE(nen ? 8 : 0, 8);
    dau.writeUInt32LE(crc, 14);
    dau.writeUInt32LE(du.length, 18);
    dau.writeUInt32LE(goc.length, 22);
    dau.writeUInt16LE(tenBuf.length, 26);
    phan.push(dau, tenBuf, du);
    const ml = Buffer.alloc(46);
    ml.writeUInt32LE(0x02014b50, 0);
    ml.writeUInt16LE(20, 4);
    ml.writeUInt16LE(20, 6);
    ml.writeUInt16LE(0x0800, 8);
    ml.writeUInt16LE(nen ? 8 : 0, 10);
    ml.writeUInt32LE(crc, 16);
    ml.writeUInt32LE(du.length, 20);
    ml.writeUInt32LE(goc.length, 24);
    ml.writeUInt16LE(tenBuf.length, 28);
    ml.writeUInt32LE(viTri, 42);
    mucLuc.push(ml, tenBuf);
    viTri += 30 + tenBuf.length + du.length;
  }
  const ml = Buffer.concat(mucLuc);
  const cuoi = Buffer.alloc(22);
  cuoi.writeUInt32LE(0x06054b50, 0);
  cuoi.writeUInt16LE(muc.length, 8);
  cuoi.writeUInt16LE(muc.length, 10);
  cuoi.writeUInt32LE(ml.length, 12);
  cuoi.writeUInt32LE(viTri, 16);
  return Buffer.concat([...phan, ml, cuoi]);
}

// Mở gói → { bo, tep: Map<tên, Buffer> }. Ném lỗi nếu gói hỏng / lạ.
function moGoi(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) throw loi("Tệp trống hoặc không phải gói .gumballzfx");
  let e = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      e = i;
      break;
    }
  }
  if (e < 0) throw loi("Không phải gói .gumballzfx (thiếu mục lục zip)");
  const so = buf.readUInt16LE(e + 10);
  if (so > TOI_DA_MUC) throw loi("Gói có quá nhiều tệp");
  let p = buf.readUInt32LE(e + 16);
  const tep = new Map();
  let tong = 0, bo = null, nhan = null;
  for (let i = 0; i < so; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw loi("Mục lục gói bị hỏng");
    const kieu = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const coNen = buf.readUInt32LE(p + 20);
    const coGoc = buf.readUInt32LE(p + 24);
    const dTen = buf.readUInt16LE(p + 28), dPhu = buf.readUInt16LE(p + 30), dChu = buf.readUInt16LE(p + 32);
    const viTri = buf.readUInt32LE(p + 42);
    const tenDay = buf.subarray(p + 46, p + 46 + dTen).toString("utf8");
    p += 46 + dTen + dPhu + dChu;
    if (tenDay.endsWith("/")) continue; // thư mục
    const ten = path.posix.basename(tenDay.replace(/\\/g, "/"));
    if (coGoc > TOI_DA_MOT_MUC || (tong += coGoc) > TOI_DA_TONG) throw loi("Gói quá lớn");
    if (buf.readUInt32LE(viTri) !== 0x04034b50) throw loi("Gói bị hỏng");
    const batDau = viTri + 30 + buf.readUInt16LE(viTri + 26) + buf.readUInt16LE(viTri + 28);
    const tho = buf.subarray(batDau, batDau + coNen);
    let du;
    if (kieu === 0) du = Buffer.from(tho);
    else if (kieu === 8) du = zlib.inflateRawSync(tho, { maxOutputLength: TOI_DA_MOT_MUC });
    else throw loi("Gói dùng kiểu nén lạ");
    if (du.length !== coGoc || (zlib.crc32(du) >>> 0) !== crc) throw loi(`Tệp “${ten}” trong gói bị hỏng (sai CRC)`);
    if (ten === "bo.json") bo = JSON.parse(du.toString("utf8"));
    else if (ten === "gumballzfx.json" || ten === "htsfx.json") nhan = JSON.parse(du.toString("utf8")); // htsfx.json: gói cũ, vẫn mở được
    else if (DUOI_HOP_LE.test(ten)) tep.set(ten, du);
    // tệp lạ (exe, js…) bỏ qua, không ghi ra đĩa
  }
  if (!nhan || !bo) throw loi("Gói thiếu gumballzfx.json / bo.json");
  if (nhan.dinhDang > DINH_DANG) throw loi("Gói làm bằng bản GumballZ Studio mới hơn — cập nhật app rồi nhập lại");
  // Bỏ tham chiếu tới tệp không có trong gói, để bộ không vỡ.
  for (const el of bo.elements || []) if (el.anh && !tep.has(el.anh)) el.anh = null;
  bo.tracks = (bo.tracks || []).filter((t) => !(t.loai === "nen" && t.anh && !tep.has(t.anh)));
  for (const t of bo.tracks) if (t.viec === "am-thanh" && t.am && !AM_CO_SAN.has(t.am) && !tep.has(t.am)) t.am = "bop";
  return { bo, tep, nhan };
}

module.exports = { dongGoi, moGoi, tepDangDung, boDeBan, AM_CO_SAN };
