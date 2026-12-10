// Cài plugin OBS và bật WebSocket ngay trong app — người dùng bấm một nút, không phải
// tự lên GitHub tải, giải nén, chép vào đúng thư mục.
//
// Nguyên tắc:
//  - Chỉ tải đúng bản đã thử chạy với app (khoá phiên bản + sha256 trong DANH_SACH). Sai
//    sha256 là bỏ, không cài. Tệp tải về giữ nguyên byte của bản phát hành gốc (GPL: ghi
//    link mã nguồn ở `nguon`). Thứ tự lấy tệp: (1) tệp GÓI SẴN trong bản cài
//    (resources/plugin-obs/<tệp> — tools/tai-plugin-goi-san.mjs tải về trước khi đóng gói),
//    (2) bản sao trên huutichsop.com, (3) GitHub. Nguồn nào cũng phải khớp sha256.
//  - Không cần quyền Admin: Windows cài vào %ProgramData%\obs-studio\plugins (OBS 30+ tự
//    đọc), Mac cài vào ~/Library/Application Support/obs-studio/plugins.
//  - KHÔNG BAO GIỜ tắt OBS khi đang live / đang ghi hình. Tắt thì tắt êm (như bấm nút X),
//    không giết tiến trình.
//  - Không đổi mật khẩu WebSocket đang có: HTSLive và phần mềm khác cũng đang nối bằng nó.
//    Chỉ khi OBS chưa bật WebSocket mới tạo mật khẩu mới.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const zlib = require("node:zlib");
const { execFile, spawn } = require("node:child_process");
const obs = require("./obs");
const caiDat = require("./cai-dat");

const WIN = process.platform === "win32";
const MAC = process.platform === "darwin";

const DANH_SACH = [
  {
    id: "obs-shaderfilter",
    ten: "Biến dạng mặt (obs-shaderfilter)",
    loaiFilter: "shader_filter",
    canCho: "phồng má, móp mặt, xoáy, gợn sóng",
    phienBan: "2.6.1",
    nguon: "https://github.com/exeldro/obs-shaderfilter",
    win: {
      tep: "obs-shaderfilter-2.6.1-windows.zip",
      url: ["https://github.com/exeldro/obs-shaderfilter/releases/download/2.6.1/obs-shaderfilter-2.6.1-windows.zip"],
      sha256: "bdb5af0c8d6afb9b488a0dd4235a26786c221fb01d9082786e51aceb0deae37d",
      dungLuong: 4795506,
      // Zip kiểu cũ (dành cho thư mục cài OBS) → đổi sang bố cục thư mục plugin riêng.
      chep: [
        ["obs-plugins/64bit/", "obs-shaderfilter/bin/64bit/"],
        ["data/obs-plugins/obs-shaderfilter/", "obs-shaderfilter/data/"],
      ],
    },
    mac: {
      tep: "obs-shaderfilter-2.6.1-macos-universal.pkg",
      url: ["https://github.com/exeldro/obs-shaderfilter/releases/download/2.6.1/obs-shaderfilter-2.6.1-macos-universal.pkg"],
      sha256: "bf47067b82b9d1815978485df620bcc150543c5284da119fe6115576619881f8",
      dungLuong: 4374091,
    },
  },
  {
    id: "obs-backgroundremoval",
    ten: "Tách người khỏi nền bằng AI (obs-backgroundremoval)",
    loaiFilter: "background_removal",
    canCho: "tách idol khỏi phông để bay trên bối cảnh",
    phienBan: "1.4.1",
    nguon: "https://github.com/locaal-ai/obs-backgroundremoval",
    win: {
      tep: "obs-backgroundremoval-1.4.1-windows-x64.zip",
      url: ["https://github.com/royshil/obs-backgroundremoval/releases/download/1.4.1/obs-backgroundremoval-1.4.1-windows-x64.zip"],
      sha256: "7f9c0118c348111bf384c71e23fd056fd26e999bce90132d91db3017c6fa1b94",
      dungLuong: 49813325,
      chep: [["obs-backgroundremoval/", "obs-backgroundremoval/"]],
    },
    mac: {
      tep: "obs-backgroundremoval-1.4.1-macos-universal.pkg",
      url: ["https://github.com/royshil/obs-backgroundremoval/releases/download/1.4.1/obs-backgroundremoval-1.4.1-macos-universal.pkg"],
      sha256: "62457287fac42a6fcf4d2f90fa8a52219ef9f7264e3029d663061f690d0776ea",
      dungLuong: 53618329,
    },
  },
];

let io = null;
const dangCai = new Map(); // id → { buoc, phan }
// Cài xong lúc OBS đang mở → OBS chưa nạp tới khi mở lại. Lưu xuống cai-dat (khoá
// `daCaiChoMoLai`: { idPlugin: pid của OBS lúc cài }) để tắt/mở app giữa chừng vẫn nhớ. OBS nối
// lại mà pid đã khác (= OBS vừa được mở lại) thì xoá; pid vẫn y nguyên (chỉ app mở lại) thì giữ.
const daCaiChoMoLai = new Map(Object.entries(caiDat.get("daCaiChoMoLai", {}) || {}));
const luuChoMoLai = () => caiDat.set("daCaiChoMoLai", Object.fromEntries(daCaiChoMoLai));
obs.khiNoiDuoc(async () => {
  if (!daCaiChoMoLai.size) return;
  const pid = await pidObs().catch(() => 0);
  let doi = false;
  for (const [id, pidCu] of daCaiChoMoLai) {
    if (pid && pidCu && pid === pidCu) continue; // vẫn là lần chạy OBS cũ — chưa nạp plugin mới
    daCaiChoMoLai.delete(id);
    doi = true;
  }
  if (doi) luuChoMoLai();
});
// Plugin (kèm phiên bản) mà CHÍNH APP đã cài xong. OBS mở lại rồi mà vẫn không nạp một plugin như vậy
// thì cài lại cũng vô ích (cùng một tệp, đã kiểm sha256) → không xếp vào "cần cài" nữa, màn thiết lập
// báo "OBS không nạp" thay vì quay vòng cài → mở lại OBS → cài… (12-11).
const daTuCai = new Map(Object.entries(caiDat.get("pluginDaTuCai", {}) || {})); // id → phiên bản
const luuDaTuCai = () => caiDat.set("pluginDaTuCai", Object.fromEntries(daTuCai));
// Khoá chống cài trùng: đặt ĐỒNG BỘ ngay sau câu kiểm, trước mọi await (bấm đúp = hai yêu cầu cách vài ms).
let khoaCai = false;
const dangBan = () => khoaCai || tienDoTatCa?.trang === "dang" || dangCai.size > 0;
let khoThuMucObs; // nhớ kết quả dò registry
// "Tôi đã cài OBS, kiểm lại": quên kết quả dò cũ để dò lại từ đầu.
function xoaKhoDoObs() {
  khoThuMucObs = undefined;
}

function datIo(x) {
  io = x;
}
const loi = (thongBao, status = 400) => Object.assign(new Error(thongBao), { status });
const chay = (lenh, thamSo, tuyChon = {}) =>
  new Promise((ok) => execFile(lenh, thamSo, { windowsHide: true, timeout: 120_000, ...tuyChon }, (err, out, errOut) => ok({ err, out: String(out || ""), errOut: String(errOut || "") })));

// ---------------- Đường dẫn ----------------
function thuMucPlugin() {
  if (process.env.HTSFX_OBS_PLUGINS) return process.env.HTSFX_OBS_PLUGINS; // để thử, không đụng OBS thật
  if (WIN) return path.join(process.env.ProgramData || "C:\\ProgramData", "obs-studio", "plugins");
  if (MAC) return path.join(os.homedir(), "Library", "Application Support", "obs-studio", "plugins");
  return path.join(os.homedir(), ".config", "obs-studio", "plugins");
}
function thuMucCauHinhObs() {
  if (process.env.HTSFX_OBS_CONFIG) return process.env.HTSFX_OBS_CONFIG;
  if (WIN) return path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "obs-studio");
  if (MAC) return path.join(os.homedir(), "Library", "Application Support", "obs-studio");
  return path.join(os.homedir(), ".config", "obs-studio");
}
const tepWebSocket = () => path.join(thuMucCauHinhObs(), "plugin_config", "obs-websocket", "config.json");

// Thư mục cài OBS trên Windows (registry, rồi chỗ mặc định).
async function thuMucObsWin() {
  if (khoThuMucObs !== undefined) return khoThuMucObs;
  const r = await chay("reg", ["query", "HKLM\\SOFTWARE\\OBS Studio", "/ve"]);
  const m = /REG_SZ\s+(.+)/.exec(r.out);
  const ung = [m && m[1].trim(), path.join(process.env.ProgramFiles || "C:\\Program Files", "obs-studio")].filter(Boolean);
  khoThuMucObs = ung.find((d) => fs.existsSync(path.join(d, "bin", "64bit", "obs64.exe"))) || null;
  return khoThuMucObs;
}

async function thongTinObs() {
  if (WIN) {
    const dir = await thuMucObsWin();
    let phienBan = null;
    // Trình cài OBS ghi khoá gỡ cài vào nhánh 32-bit (WOW6432Node) — thử cả hai.
    for (const nhanh of ["HKLM\\SOFTWARE\\Microsoft", "HKLM\\SOFTWARE\\WOW6432Node\\Microsoft"]) {
      const r = await chay("reg", ["query", nhanh + "\\Windows\\CurrentVersion\\Uninstall\\OBS Studio", "/v", "DisplayVersion"]);
      const m = /DisplayVersion\s+REG_SZ\s+(\S+)/.exec(r.out);
      if (m) {
        phienBan = m[1];
        break;
      }
    }
    return { daCai: !!dir, thuMuc: dir, phienBan };
  }
  if (MAC) {
    const app = ["/Applications/OBS.app", path.join(os.homedir(), "Applications", "OBS.app")].find((d) => fs.existsSync(d)) || null;
    return { daCai: !!app, thuMuc: app, phienBan: null };
  }
  return { daCai: false, thuMuc: null, phienBan: null };
}

async function obsDangChay() {
  if (WIN) {
    const r = await chay("tasklist", ["/FI", "IMAGENAME eq obs64.exe", "/NH", "/FO", "CSV"]);
    return /obs64\.exe/i.test(r.out);
  }
  if (MAC) return !(await chay("pgrep", ["-x", "OBS"])).err;
  return !(await chay("pgrep", ["-x", "obs"])).err;
}

// Số tiến trình của OBS đang chạy (0 = không chạy / không biết).
async function pidObs() {
  if (WIN) {
    const r = await chay("tasklist", ["/FI", "IMAGENAME eq obs64.exe", "/NH", "/FO", "CSV"]);
    const m = /"obs64\.exe","(\d+)"/i.exec(r.out);
    return m ? Number(m[1]) : 0;
  }
  const r = await chay("pgrep", ["-x", MAC ? "OBS" : "obs"]);
  return r.err ? 0 : Number(r.out.trim().split(/\s+/)[0]) || 0;
}

// Plugin đã có ở đâu chưa (thư mục plugin riêng, thư mục cài OBS, hoặc chung cả máy trên Mac).
async function choDaCai(p) {
  const ds = [];
  if (WIN) {
    ds.push(path.join(thuMucPlugin(), p.id, "bin", "64bit", p.id + ".dll"));
    const dir = await thuMucObsWin();
    if (dir) ds.push(path.join(dir, "obs-plugins", "64bit", p.id + ".dll"));
  } else if (MAC) {
    ds.push(path.join(thuMucPlugin(), p.id + ".plugin"));
    ds.push(path.join("/Library/Application Support/obs-studio/plugins", p.id + ".plugin"));
  }
  return ds.find((x) => fs.existsSync(x)) || null;
}

// ---------------- Trạng thái cho giao diện ----------------
async function trangThai() {
  const [thongTin, pid] = await Promise.all([thongTinObs(), pidObs()]);
  const dangChay = !!pid;
  const noi = obs.daNoi();
  const plugin = [];
  for (const p of DANH_SACH) {
    const goi = WIN ? p.win : MAC ? p.mac : null;
    let trongObs = null; // OBS đang nối: hỏi thẳng OBS đã nạp filter chưa — chắc nhất
    if (noi) trongObs = await obs.coLoaiFilter(p.loaiFilter).catch(() => null);
    const cho = await choDaCai(p);
    // Có tệp chưa chắc chạy: máy chủ có obs-shaderfilter 2.5.1 trong thư mục OBS nhưng OBS 33
    // báo "not loaded". Nên khi OBS đang nối, chỉ tin OBS:
    //   nạp rồi → ok · vừa cài trong lúc OBS mở → chờ mở lại · còn lại → cho cài (bản cũ hỏng).
    let tinhTrang;
    if (trongObs === true) tinhTrang = "ok";
    else if (daCaiChoMoLai.has(p.id) && pid === daCaiChoMoLai.get(p.id)) tinhTrang = "cho-mo-lai"; // vẫn là lần chạy OBS lúc cài
    else if (trongObs === false) tinhTrang = cho ? "khong-nap" : "chua-cai";
    else tinhTrang = cho ? "co-tep" : "chua-cai"; // chưa nối OBS / OBS không trả lời được (null): chỉ biết có tệp hay không
    // Đúng bản này app đã cài rồi, OBS đã mở lại mà vẫn không nạp → cài lại không ích gì.
    const daThuCai = tinhTrang === "khong-nap" && daTuCai.get(p.id) === p.phienBan;
    plugin.push({
      tinhTrang,
      daThuCai,
      id: p.id,
      ten: p.ten,
      canCho: p.canCho,
      phienBan: p.phienBan,
      nguon: p.nguon,
      dungLuong: goi?.dungLuong || 0,
      hoTro: !!goi,
      daCai: !!cho || trongObs === true,
      choCai: cho,
      obsDaNap: trongObs, // true / false / null (chưa nối)
      dangCai: dangCai.get(p.id) || null,
    });
  }
  return { obs: { ...thongTin, dangChay, noi }, webSocket: docWebSocket(), plugin, thuMucPlugin: thuMucPlugin() };
}

function phat(id, buoc, phan = null, them = {}) {
  const t = { id, buoc, phan, ...them };
  if (buoc === "xong" || buoc === "loi") dangCai.delete(id);
  else dangCai.set(id, t);
  io?.emit("plugin-tien-do", t);
}

// ---------------- Tải về ----------------
const thuMucTai = () => path.join(os.tmpdir(), "htsfx-plugin");

async function sha256Tep(tep) {
  const h = crypto.createHash("sha256");
  for await (const k of fs.createReadStream(tep)) h.update(k);
  return h.digest("hex");
}

// Tệp plugin gói sẵn trong bản cài (electron-builder extraResources → resources/plugin-obs/).
// Chạy từ mã nguồn: tools/tai-plugin-goi-san.mjs để ở plugin-obs/<mac|win>/. HTSFX_PLUGIN_GOI_SAN để thử.
function thuMucGoiSan() {
  const goc = path.join(__dirname, "..", "plugin-obs");
  return [
    process.env.HTSFX_PLUGIN_GOI_SAN,
    process.resourcesPath && path.join(process.resourcesPath, "plugin-obs"),
    path.join(goc, WIN ? "win" : "mac"),
  ].filter(Boolean);
}
const BAN_SAO = "https://huutichsop.com/tai-ve/studio/plugin/";
// Thứ tự nguồn tải qua mạng: bản sao của mình trước (GitHub hay chậm / bị chặn ở VN), GitHub dự phòng.
const dsUrl = (goi) => [BAN_SAO + goi.tep, ...goi.url];

// Trả { tep, nguon: "goi-san" | "da-tai" | "ban-sao" | "github" }. `bao(phan, {da, tong})` báo tiến độ tải.
async function taiVe(p, goi, bao = () => {}) {
  for (const thuMuc of thuMucGoiSan()) {
    const san = path.join(thuMuc, goi.tep);
    try {
      if (fs.existsSync(san) && fs.statSync(san).size === goi.dungLuong && (await sha256Tep(san)) === goi.sha256) return { tep: san, nguon: "goi-san" };
    } catch {}
  }
  fs.mkdirSync(thuMucTai(), { recursive: true });
  const dich = path.join(thuMucTai(), goi.tep);
  // Đã tải lần trước và còn nguyên vẹn → khỏi tải lại.
  if (fs.existsSync(dich) && fs.statSync(dich).size === goi.dungLuong && (await sha256Tep(dich)) === goi.sha256) return { tep: dich, nguon: "da-tai" };
  let loiCuoi = null;
  for (const url of dsUrl(goi)) {
    const tam = dich + ".dang-tai";
    let ghi = null;
    try {
      const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15 * 60_000) });
      if (!r.ok || !r.body) throw new Error("máy chủ trả " + r.status);
      // Bản sao chưa có tệp mà trả trang HTML → bỏ luôn, khỏi tải cả trang rồi mới biết sai.
      const daiKhai = Number(r.headers.get("content-length")) || 0;
      if (/^text\//.test(r.headers.get("content-type") || "") || (daiKhai && daiKhai !== goi.dungLuong)) {
        await r.body.cancel().catch(() => {});
        throw new Error("máy chủ không trả đúng tệp plugin");
      }
      const tong = daiKhai || goi.dungLuong;
      const h = crypto.createHash("sha256");
      ghi = fs.createWriteStream(tam);
      // Ổ đầy / thư mục không ghi được: luồng phát 'error'. Không ai nghe thì sập cả tiến trình Electron;
      // còn đang chờ 'drain' thì treo mãi. → biến lỗi thành một Promise hỏng, mọi chỗ chờ đều đua với nó.
      let loiGhi = null;
      const hongGhi = new Promise((_ok, hong) => ghi.on("error", (e) => hong((loiGhi = loiGhi || e))));
      hongGhi.catch(() => {});
      let da = 0;
      let lanBao = 0;
      try {
        for await (const k of r.body) {
          if (loiGhi) throw loiGhi;
          h.update(k);
          da += k.length;
          if (!ghi.write(k)) await Promise.race([new Promise((ok) => ghi.once("drain", ok)), hongGhi]);
          if (Date.now() - lanBao > 250) {
            lanBao = Date.now();
            bao(Math.min(1, da / tong), { da, tong });
          }
        }
        await Promise.race([new Promise((ok) => ghi.end(ok)), hongGhi]);
        if (loiGhi) throw loiGhi;
      } catch (err) {
        await r.body.cancel().catch(() => {}); // thôi tải phần còn lại
        if (err === loiGhi) throw new Error("không ghi được tệp tải về (" + (err.code || err.message) + ") — kiểm tra ổ đĩa còn chỗ không");
        throw err;
      }
      if (da !== goi.dungLuong) throw new Error("tệp tải về thiếu (mạng đứt giữa chừng)");
      if (h.digest("hex") !== goi.sha256) throw new Error("tệp tải về không khớp mã kiểm tra (sha256) — có thể bị hỏng giữa đường");
      fs.renameSync(tam, dich);
      return { tep: dich, nguon: url.startsWith(BAN_SAO) ? "ban-sao" : "github" };
    } catch (err) {
      loiCuoi = err;
    } finally {
      // Dọn tệp tạm (xong thì đã đổi tên, rmSync không thấy gì). Đóng luồng trước — Windows không xoá được tệp đang mở.
      if (ghi && !ghi.destroyed) ghi.destroy();
      try {
        fs.rmSync(tam, { force: true, recursive: true });
      } catch {}
    }
  }
  throw loi("Tải " + p.ten + " không được: " + (loiCuoi?.message || "không rõ lỗi"), 502);
}

// ---------------- Zip (Windows) ----------------
// Đọc mục lục ở cuối tệp, giải từng mục (cất / deflate). Không hỗ trợ zip64 — plugin không to vậy.
function docZip(buf) {
  let cuoi = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      cuoi = i;
      break;
    }
  }
  if (cuoi < 0) throw loi("Tệp zip hỏng (không thấy mục lục)");
  const soMuc = buf.readUInt16LE(cuoi + 10);
  let p = buf.readUInt32LE(cuoi + 16);
  const ds = [];
  for (let i = 0; i < soMuc; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw loi("Mục lục zip hỏng");
    const kieu = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const nen = buf.readUInt32LE(p + 20);
    const goc = buf.readUInt32LE(p + 24);
    const dTen = buf.readUInt16LE(p + 28);
    const dThem = buf.readUInt16LE(p + 30);
    const dGhi = buf.readUInt16LE(p + 32);
    const viTri = buf.readUInt32LE(p + 42);
    const ten = buf.toString("utf8", p + 46, p + 46 + dTen).replace(/\\/g, "/");
    ds.push({ ten, kieu, crc, nen, goc, viTri });
    p += 46 + dTen + dThem + dGhi;
  }
  return ds;
}
function giaiMuc(buf, m) {
  if (buf.readUInt32LE(m.viTri) !== 0x04034b50) throw loi("Zip hỏng ở " + m.ten);
  const batDau = m.viTri + 30 + buf.readUInt16LE(m.viTri + 26) + buf.readUInt16LE(m.viTri + 28);
  const tho = buf.subarray(batDau, batDau + m.nen);
  const du = m.kieu === 0 ? tho : m.kieu === 8 ? zlib.inflateRawSync(tho) : null;
  if (!du) throw loi("Zip dùng kiểu nén lạ ở " + m.ten);
  if (du.length !== m.goc || zlib.crc32(du) !== m.crc) throw loi("Zip hỏng (CRC) ở " + m.ten);
  return du;
}

function caiZip(tepZip, chep, goc) {
  const buf = fs.readFileSync(tepZip);
  const ds = docZip(buf);
  const tam = path.join(goc, ".htsfx-dang-cai-" + crypto.randomBytes(4).toString("hex"));
  const thuMucDau = new Set();
  try {
    for (const m of ds) {
      if (m.ten.endsWith("/") || m.ten.endsWith(".pdb")) continue;
      const luat = chep.find(([tu]) => m.ten.startsWith(tu));
      if (!luat) continue;
      const tuongDoi = luat[1] + m.ten.slice(luat[0].length);
      const dich = path.resolve(tam, tuongDoi);
      if (!dich.startsWith(path.resolve(tam) + path.sep)) throw loi("Zip có đường dẫn lạ: " + m.ten);
      thuMucDau.add(tuongDoi.split("/")[0]);
      fs.mkdirSync(path.dirname(dich), { recursive: true });
      fs.writeFileSync(dich, giaiMuc(buf, m));
    }
    if (!thuMucDau.size) throw loi("Zip không có tệp plugin nào như mong đợi");
    // Xong hết mới đổi chỗ — hỏng giữa chừng thì thư mục plugin cũ vẫn nguyên.
    for (const ten of thuMucDau) {
      const dich = path.join(goc, ten);
      if (fs.existsSync(dich)) fs.rmSync(dich, { recursive: true, force: true });
      fs.renameSync(path.join(tam, ten), dich);
    }
  } finally {
    fs.rmSync(tam, { recursive: true, force: true });
  }
}

// ---------------- Pkg (Mac) ----------------
// Không chạy trình cài .pkg (cần mật khẩu máy, cài cho cả máy). Mở gói bằng pkgutil có sẵn
// của macOS, lấy thư mục .plugin ra rồi chép bằng ditto (giữ chữ ký + symlink trong bundle).
async function caiPkg(tepPkg, id, goc) {
  const tam = path.join(os.tmpdir(), "htsfx-pkg-" + crypto.randomBytes(4).toString("hex"));
  try {
    const r = await chay("pkgutil", ["--expand-full", tepPkg, tam]);
    if (r.err) throw loi("Không mở được gói cài: " + (r.errOut || r.err.message));
    const timBundle = (d, sau = 0) => {
      for (const x of fs.readdirSync(d, { withFileTypes: true })) {
        if (!x.isDirectory() || x.isSymbolicLink()) continue;
        const p = path.join(d, x.name);
        if (x.name === id + ".plugin") return p;
        if (sau < 8 && !x.name.endsWith(".plugin")) {
          const kq = timBundle(p, sau + 1);
          if (kq) return kq;
        }
      }
      return null;
    };
    const bundle = timBundle(tam);
    if (!bundle) throw loi("Gói cài không có " + id + ".plugin");
    fs.mkdirSync(goc, { recursive: true });
    const dich = path.join(goc, id + ".plugin");
    if (fs.existsSync(dich)) fs.rmSync(dich, { recursive: true, force: true });
    const r2 = await chay("ditto", [bundle, dich]);
    if (r2.err) throw loi("Chép plugin không được: " + (r2.errOut || r2.err.message));
    await chay("xattr", ["-dr", "com.apple.quarantine", dich]);
  } finally {
    fs.rmSync(tam, { recursive: true, force: true });
  }
}

// ---------------- Cài ----------------
const goiCua = (p) => (WIN ? p.win : MAC ? p.mac : null);

// Kiểm trước khi cài (ném lỗi tiếng Việt cho người dùng đọc).
async function kiemTruocKhiCai() {
  const thongTin = await thongTinObs();
  // Không dò ra chỗ cài (OBS portable, OBS nằm ngoài /Applications) nhưng OBS đang chạy / đã nối → vẫn là có OBS.
  const coObs = thongTin.daCai || obs.daNoi() || !!(await pidObs().catch(() => 0));
  if (!coObs && !process.env.HTSFX_OBS_PLUGINS) throw loi("Chưa thấy OBS Studio trên máy. Cài OBS trước (obsproject.com) rồi bấm lại.", 409);
  if (WIN && thongTin.phienBan && parseInt(thongTin.phienBan, 10) < 30) throw loi(`OBS ${thongTin.phienBan} cũ quá — cập nhật OBS 30 trở lên rồi bấm lại.`, 409);
}
const loiDeDoc = (err) => (/EPERM|EACCES/.test(err.code || err.message) ? `Không ghi được vào ${thuMucPlugin()} — máy chặn quyền ghi. Chạy app bằng quyền Admin một lần rồi bấm lại.` : err.message);

// Cài MỘT plugin, xong mới trả (Promise) → { canMoLaiObs, nguon }. Lỗi thì ném.
// `bao(buoc, phan)`: buoc "tai" (phan 0..1) | "giai" (phan null).
async function caiMot(p, bao = () => {}) {
  const goi = goiCua(p);
  if (!goi) throw loi("Máy này chưa hỗ trợ cài tự động — tải ở " + p.nguon + "/releases", 400);
  bao("tai", 0);
  const { tep, nguon } = await taiVe(p, goi, (phan, them) => bao("tai", phan, them));
  bao("giai", null);
  const goc = thuMucPlugin();
  fs.mkdirSync(goc, { recursive: true });
  if (WIN) caiZip(tep, goi.chep, goc);
  else await caiPkg(tep, p.id, goc);
  const pid = await pidObs();
  if (pid) {
    daCaiChoMoLai.set(p.id, pid);
    luuChoMoLai();
  }
  daTuCai.set(p.id, p.phienBan);
  luuDaTuCai();
  return { canMoLaiObs: !!pid, nguon };
}

async function cai(id) {
  const p = DANH_SACH.find((x) => x.id === id);
  if (!p) throw loi("Không có plugin này", 404);
  if (!goiCua(p)) throw loi("Máy này chưa hỗ trợ cài tự động — tải ở " + p.nguon + "/releases", 400);
  if (dangBan()) throw loi("Đang cài rồi, chờ chút", 409);
  khoaCai = true; // đồng bộ, trước mọi await
  try {
    await kiemTruocKhiCai();
  } catch (err) {
    khoaCai = false;
    throw err;
  }
  phat(id, "tai", 0);
  // Chạy nền: trả lời ngay, tiến độ đi qua socket.
  (async () => {
    try {
      const { canMoLaiObs } = await caiMot(p, (buoc, phan, them) => phat(id, buoc, phan, them));
      phat(id, "xong", 1, { canMoLaiObs, thongBao: canMoLaiObs ? "Đã cài. Tắt OBS rồi mở lại để OBS nạp plugin." : "Đã cài. Mở OBS là dùng được." });
    } catch (err) {
      console.error("[cai-plugin]", id, err.message);
      phat(id, "loi", null, { thongBao: loiDeDoc(err) });
    } finally {
      khoaCai = false;
    }
  })();
  return { ok: true };
}

// ---------------- "Cài tất cả" (thiết lập lần đầu) ----------------
// Cài lần lượt mọi plugin còn thiếu, MỘT thanh tiến độ gộp theo dung lượng. Tiến độ đi qua socket
// `thiet-lap-tien-do` { buoc: "plugin", trang: "dang"|"xong"|"loi", phan (0..1), thongBao, id?, can?, canMoLaiObs? }
// và giữ lại ở `tienDoTatCa` — đóng cửa sổ rồi mở lại (app nằm khay) vẫn hỏi lại được.
let tienDoTatCa = null;
function phatTatCa(t) {
  tienDoTatCa = { buoc: "plugin", ...t, luc: Date.now() };
  io?.emit("thiet-lap-tien-do", tienDoTatCa);
}
// Plugin nào còn phải cài: chưa có tệp, hoặc có tệp mà OBS (đang nối) không nạp được.
// "khong-nap" mà chính app đã cài đúng bản này rồi (daThuCai) thì KHÔNG cài lại nữa — xem daTuCai ở đầu tệp.
const canCai = (x) => x.hoTro && (x.tinhTrang === "chua-cai" || (x.tinhTrang === "khong-nap" && !x.daThuCai));

async function caiTatCa() {
  if (dangBan()) throw loi("Đang cài rồi, chờ chút", 409);
  khoaCai = true; // đồng bộ, trước mọi await — yêu cầu thứ hai tới sau vài ms sẽ bị câu kiểm trên chặn
  let can;
  try {
    await kiemTruocKhiCai();
    const tt = await trangThai();
    const khongHoTro = tt.plugin.find((x) => !x.hoTro);
    if (khongHoTro) throw loi("Máy này chưa hỗ trợ cài tự động — tải ở " + khongHoTro.nguon + "/releases", 400);
    can = tt.plugin.filter(canCai).map((x) => DANH_SACH.find((p) => p.id === x.id));
    if (!can.length) {
      khoaCai = false;
      phatTatCa({ trang: "xong", phan: 1, can: [], canMoLaiObs: tt.plugin.some((x) => x.tinhTrang === "cho-mo-lai"), thongBao: "Phần phụ trợ đã có đủ." });
      return { ok: true, can: [], daDu: true };
    }
  } catch (err) {
    khoaCai = false;
    throw err;
  }
  const tong = can.reduce((a, p) => a + goiCua(p).dungLuong, 0);
  const ids = can.map((p) => p.id);
  phatTatCa({ trang: "dang", phan: 0, can: ids, id: ids[0], thongBao: "Đang chuẩn bị…" });
  (async () => {
    let xong = 0; // byte của các plugin đã cài xong
    let canMoLaiObs = false;
    let dangLam = null;
    try {
      for (const [i, p] of can.entries()) {
        dangLam = p;
        const nang = goiCua(p).dungLuong;
        const nhan = `(${i + 1}/${can.length}) ${p.ten}`;
        const kq = await caiMot(p, (buoc, phan, them) => {
          phat(p.id, buoc, phan, them); // tab OBS cũ vẫn thấy tiến độ từng plugin
          // Tải = 90% phần của plugin này, giải nén + chép = 10% còn lại.
          const trong = buoc === "tai" ? (phan || 0) * 0.9 : 0.9;
          phatTatCa({ trang: "dang", phan: (xong + trong * nang) / tong, can: ids, id: p.id, thongBao: (buoc === "tai" ? "Đang tải " : "Đang cài ") + nhan });
        });
        xong += nang;
        canMoLaiObs = canMoLaiObs || kq.canMoLaiObs;
        phat(p.id, "xong", 1, { canMoLaiObs: kq.canMoLaiObs, thongBao: "Đã cài." });
        phatTatCa({ trang: "dang", phan: xong / tong, can: ids, id: p.id, thongBao: "Đã cài " + nhan });
      }
      phatTatCa({ trang: "xong", phan: 1, can: ids, canMoLaiObs, thongBao: canMoLaiObs ? "Đã cài xong. OBS đang mở nên cần tắt rồi mở lại để nạp." : "Đã cài xong phần phụ trợ." });
    } catch (err) {
      console.error("[cai-tat-ca]", dangLam?.id, err.message);
      if (dangLam) phat(dangLam.id, "loi", null, { thongBao: loiDeDoc(err) });
      phatTatCa({ trang: "loi", phan: xong / tong, can: ids, id: dangLam?.id, thongBao: loiDeDoc(err) });
    } finally {
      khoaCai = false;
    }
  })();
  return { ok: true, can: ids, tongDungLuong: tong };
}
const tienDoCaiTatCa = () => tienDoTatCa;

// ---------------- WebSocket của OBS ----------------
function docWebSocket() {
  try {
    const c = JSON.parse(fs.readFileSync(tepWebSocket(), "utf8"));
    return { coTep: true, bat: !!c.server_enabled, coMatKhau: !!(c.auth_required && c.server_password), cong: c.server_port || 4455 };
  } catch {
    return { coTep: false, bat: false, coMatKhau: false, cong: 4455 };
  }
}

// Lấy cấu hình WebSocket của OBS cho app. OBS chưa bật WebSocket thì bật (cần OBS đang tắt:
// OBS đang chạy sẽ ghi đè tệp lúc thoát).
async function ketNoiWebSocket() {
  const tep = tepWebSocket();
  let c = null;
  try {
    c = JSON.parse(fs.readFileSync(tep, "utf8"));
  } catch {}
  let daBat = false;
  if (!c || !c.server_enabled) {
    if (await obsDangChay())
      throw loi("OBS đang mở mà chưa bật WebSocket. Tắt OBS rồi bấm lại — app sẽ bật giúp. (Hoặc tự bật ở OBS → Tools → WebSocket Server Settings.)", 409);
    fs.mkdirSync(path.dirname(tep), { recursive: true });
    if (c && !fs.existsSync(tep + ".truoc-fx")) fs.copyFileSync(tep, tep + ".truoc-fx");
    c = {
      alerts_enabled: false,
      first_load: false,
      ...(c || {}),
      server_enabled: true,
      server_port: c?.server_port || 4455,
      auth_required: true,
      server_password: c?.server_password || crypto.randomBytes(12).toString("base64url"),
    };
    const tam = tep + ".tam";
    fs.writeFileSync(tam, JSON.stringify(c, null, 4));
    fs.renameSync(tam, tep);
    daBat = true;
  }
  const matKhau = c.auth_required ? String(c.server_password || "") : "";
  obs.luuCauHinh({ url: `ws://127.0.0.1:${c.server_port || 4455}`, matKhau, bat: true });
  return { ok: true, daBat, coMatKhau: !!matKhau, cong: c.server_port || 4455 };
}

// ---------------- Mở / khởi động lại OBS ----------------
async function moObs() {
  if (await obsDangChay()) return { ok: true, dangMo: true };
  if (WIN) {
    const dir = await thuMucObsWin();
    if (!dir) throw loi("Không thấy OBS Studio trên máy.", 404);
    const bin = path.join(dir, "bin", "64bit");
    // OBS phải chạy với thư mục làm việc là bin\64bit, không thì báo thiếu tệp locale.
    spawn(path.join(bin, "obs64.exe"), [], { cwd: bin, detached: true, stdio: "ignore", windowsHide: false }).unref();
  } else if (MAC) {
    const r = await chay("open", ["-a", "OBS"]);
    if (r.err) throw loi("Không mở được OBS: " + (r.errOut || r.err.message), 500);
  } else throw loi("Máy này chưa hỗ trợ mở OBS tự động", 400);
  return { ok: true };
}

async function khoiDongLaiObs() {
  if (!(await obsDangChay())) return moObs();
  // Đang live / ghi hình → không đụng tới.
  if (obs.daNoi()) {
    const [st, rec] = await Promise.all([obs.guiYeuCau("GetStreamStatus").catch(() => null), obs.guiYeuCau("GetRecordStatus").catch(() => null)]);
    if (st?.outputActive || rec?.outputActive) throw loi("OBS đang phát trực tiếp / ghi hình — app không tắt OBS. Tắt buổi live xong rồi tự mở lại OBS.", 409);
  } else {
    throw loi("App chưa nối được OBS nên không chắc OBS có đang live hay không — tự tắt OBS rồi bấm “Mở OBS”.", 409);
  }
  // Tắt êm như bấm nút X (không /F) — OBS tự lưu cảnh, hỏi lại nếu cần.
  if (WIN) await chay("taskkill", ["/IM", "obs64.exe"]);
  else if (MAC) await chay("osascript", ["-e", 'quit app "OBS"']);
  for (let i = 0; i < 60; i++) {
    await new Promise((ok) => setTimeout(ok, 500));
    if (!(await obsDangChay())) {
      await new Promise((ok) => setTimeout(ok, 1500)); // để OBS ghi xong cấu hình
      return moObs();
    }
  }
  throw loi("OBS chưa tắt (có thể đang hỏi gì đó trên màn hình) — xem cửa sổ OBS.", 409);
}

module.exports = { datIo, trangThai, cai, caiMot, caiTatCa, tienDoCaiTatCa, canCai, xoaKhoDoObs, taiVe, dsUrl, ketNoiWebSocket, moObs, khoiDongLaiObs, DANH_SACH };
