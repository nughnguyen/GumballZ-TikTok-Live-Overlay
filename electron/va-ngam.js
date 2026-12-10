// Kênh vá ngầm (08-11-2026).
//
// Sửa một lỗi nhỏ mà không phải dựng cả bản cài 100MB, không hỏi người dùng.
// App tải MỘT file JSON đã ký từ <gốc kênh vá>/tai-ve/va-ngam/<phiên bản>.json,
// kiểm chữ ký, cất vào hàng chờ, và ÁP Ở LẦN MỞ APP SAU — không bao giờ đụng vào
// app đang chạy (đang live mà đổi mã dưới chân là tự bắn vào chân mình).
//
// Vá được gì:
//   • server/*.js|json  — mã máy chủ nội bộ. Nạp bằng cách thay NỘI DUNG lúc
//     Node biên dịch module (Module._extensions['.js']) nhưng giữ NGUYÊN tên file
//     gốc trong app.asar, nên __dirname, require("./db"), require("express")…
//     chạy y như bản gốc.
//   • public/**         — trang overlay / quản trị (html, js, css, json, svg).
//     express.static và res.sendFile tìm ở thư mục vá trước, không có thì về bản gốc.
// KHÔNG vá được: electron/*, và vài module server đã nạp trước khi kênh này kịp
// chạy (xem KHONG_VA). Muốn đổi những chỗ đó thì vẫn phải ra bản chính thức.
//
// Ba lớp an toàn — bỏ lớp nào cũng là mở cửa cho người khác chạy mã trên máy khách:
//   1. Chữ ký ed25519. Khoá riêng chỉ nằm trên PC chủ (E:\Claude\App GumballZ Live\
//      khoa-va-ngam, ngoài kho git). Ai chiếm được website cũng không ký được.
//   2. Mỗi file vá mang sha256 của file GỐC nó thay. App chỉ áp khi bản gốc trên
//      máy khớp đúng — gói làm cho 1.9.24 chính thức không lọt vào một bản sớm
//      Partner trùng số mà khác mã. (Băm sau khi bỏ \r: bản Windows dựng trên PC,
//      bản Mac dựng trên GitHub, xuống dòng có thể khác nhau.)
//   3. Chống đơ: áp gói rồi mà app chết hai lần liền trước khi chạy ổn 2 phút
//      thì gói bị chặn vĩnh viễn trên máy đó, app tự về bản gốc.
//
// Gỡ một gói đã phát: đăng gói số lớn hơn với danh sách file rỗng (công cụ
// tools/va-ngam.mjs tao --go). Bản chính thức mới (đổi số phiên bản) tự xoá gói cũ.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const KHOA_CONG_KHAI = [
  "-----BEGIN PUBLIC KEY-----",
  "MCowBQYDK2VwAyEAw1PNepgo5Id8E0RJ2Yqc1EZG+7XleQ0In1Vmn1bsRLs=",
  "-----END PUBLIC KEY-----",
].join("\n");

// TODO (GumballZ rebrand): kênh vá ngầm trỏ về hạ tầng GumballZ (chưa có).
// KHOA_CONG_KHAI bên trên vẫn là khoá của kênh vá cũ — cần cặp khoá ed25519 mới khi dựng kênh vá GumballZ.
// Gốc mặc định là placeholder trung tính (.example không bao giờ phân giải) — đặt URL thật vào
// env GUMBALLZ_VA_NGAM_GOC khi hạ tầng GumballZ sẵn sàng.
const GOC_MAC_DINH = process.env.GUMBALLZ_VA_NGAM_GOC || "https://gumballz.example/tai-ve/va-ngam/";
const DINH_DANG = 1;
const CHO_ON_MS = 2 * 60 * 1000;
const LAN_KIEM_DAU_MS = 60 * 1000;
const KIEM_LAI_MS = 6 * 60 * 60 * 1000;
const SO_LAN_CHET_THI_CHAN = 2;

// Nạp trước khi kênh vá kịp chạy (main.js require ở đầu file) — vá vào đây
// không có tác dụng, nên từ chối ngay từ lúc đóng gói lẫn lúc áp.
const KHONG_VA = new Set(["server/cap-nhat.js", "server/cua-so.js", "server/phat-hanh.js", "server/giu-cho.js"]);
const DUOI_SERVER = new Set([".js", ".json"]);
const DUOI_PUBLIC = new Set([".js", ".mjs", ".html", ".css", ".json", ".svg", ".txt"]);

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
// Băm "mã" không phụ thuộc kiểu xuống dòng.
const bamGoc = (buf) => sha256(Buffer.from(buf.toString("utf8").replace(/\r\n/g, "\n"), "utf8"));

function duongHopLe(duong) {
  if (typeof duong !== "string" || duong.length > 200) return false;
  if (!/^(server|public)\/[A-Za-z0-9._\-/]+$/.test(duong)) return false;
  if (duong.split("/").some((p) => p === "" || p === "." || p === "..")) return false;
  if (KHONG_VA.has(duong)) return false;
  const duoi = path.extname(duong).toLowerCase();
  return duong.startsWith("server/") ? DUOI_SERVER.has(duoi) : DUOI_PUBLIC.has(duoi);
}

// Đọc + kiểm một gói đã ký. Ném lỗi (tiếng Việt) nếu có bất cứ gì sai.
//   tho        — Buffer/chuỗi nội dung file <phiên bản>.json
//   phienBan   — số phiên bản app đang chạy
//   docGoc(d)  — trả Buffer file gốc ở đường d, hoặc null nếu bản gốc không có
function kiemGoi(tho, { phienBan, docGoc, khoaCongKhai = KHOA_CONG_KHAI }) {
  let ngoai;
  try {
    ngoai = JSON.parse(Buffer.isBuffer(tho) ? tho.toString("utf8") : tho);
  } catch {
    throw new Error("gói vá không phải JSON");
  }
  if (typeof ngoai?.goi !== "string" || typeof ngoai?.chuKy !== "string") throw new Error("gói vá thiếu goi/chuKy");
  const trong = Buffer.from(ngoai.goi, "base64");
  const chuKy = Buffer.from(ngoai.chuKy, "base64");
  let dung = false;
  try {
    dung = crypto.verify(null, trong, crypto.createPublicKey(khoaCongKhai), chuKy);
  } catch {
    dung = false;
  }
  if (!dung) throw new Error("chữ ký gói vá SAI");

  const goi = JSON.parse(trong.toString("utf8"));
  if (goi.dinhDang !== DINH_DANG) throw new Error("định dạng gói vá lạ: " + goi.dinhDang);
  if (goi.phienBan !== phienBan) throw new Error(`gói vá cho ${goi.phienBan}, app đang là ${phienBan}`);
  if (!Number.isInteger(goi.soVa) || goi.soVa < 1) throw new Error("số vá hỏng");
  if (!Array.isArray(goi.tep)) throw new Error("gói vá thiếu danh sách tệp");

  const daGap = new Set();
  const tep = goi.tep.map((t) => {
    if (!duongHopLe(t?.duong)) throw new Error("đường tệp không được phép: " + t?.duong);
    if (daGap.has(t.duong)) throw new Error("tệp lặp: " + t.duong);
    daGap.add(t.duong);
    const noiDung = Buffer.from(String(t.noiDung || ""), "base64");
    if (sha256(noiDung) !== t.sha256) throw new Error("sha256 không khớp: " + t.duong);
    const goc = docGoc(t.duong);
    if (t.goc == null) {
      if (goc) throw new Error("gói tưởng tệp mới nhưng bản gốc đã có: " + t.duong);
    } else if (!goc || bamGoc(goc) !== t.goc) {
      throw new Error("bản gốc trên máy không khớp gói (khác bản dựng): " + t.duong);
    }
    return { duong: t.duong, noiDung };
  });
  return { phienBan: goi.phienBan, soVa: goi.soVa, ghiChu: String(goi.ghiChu || ""), taoLuc: goi.taoLuc, tep };
}

// ---------------------------------------------------------------------------
// Trạng thái trên đĩa: <userData>/va-ngam/
//   cho.json            gói đã tải + đã kiểm, chờ lần mở sau
//   dang-dung/          tệp đang áp + goi.json (bản đã ký, để kiểm lại)
//   trang-thai.json     { dangThu: {phienBan, soVa, on, lanChet}, biChan: {"1.9.24": [3]} }
function taoKenh({ projectRoot, thuMuc, phienBan, khoaCongKhai = KHOA_CONG_KHAI, gocUrl = GOC_MAC_DINH, ghiLog = console.log }) {
  const DANG_DUNG = path.join(thuMuc, "dang-dung");
  const CHO = path.join(thuMuc, "cho.json");
  const TRANG_THAI = path.join(thuMuc, "trang-thai.json");
  const log = (...a) => ghiLog("[va-ngam]", ...a);

  let dangDung = null; // { soVa, tep: Set<duong> }

  const docGoc = (duong) => {
    try {
      return fs.readFileSync(path.join(projectRoot, ...duong.split("/")));
    } catch {
      return null;
    }
  };
  const docTrangThai = () => {
    try {
      return JSON.parse(fs.readFileSync(TRANG_THAI, "utf8"));
    } catch {
      return {};
    }
  };
  const ghiTrangThai = (tt) => {
    fs.mkdirSync(thuMuc, { recursive: true });
    fs.writeFileSync(TRANG_THAI + ".tam", JSON.stringify(tt, null, 1));
    fs.renameSync(TRANG_THAI + ".tam", TRANG_THAI);
  };
  const biChan = (tt, soVa) => (tt.biChan?.[phienBan] || []).includes(soVa);
  const xoa = (p) => fs.rmSync(p, { recursive: true, force: true });

  function soVaDangCo() {
    try {
      const g = JSON.parse(fs.readFileSync(path.join(DANG_DUNG, "goi.json"), "utf8"));
      return kiemGoi(JSON.stringify(g), { phienBan, docGoc, khoaCongKhai }).soVa;
    } catch {
      return 0;
    }
  }

  function caiGoi(tho) {
    const goi = kiemGoi(tho, { phienBan, docGoc, khoaCongKhai });
    const moi = path.join(thuMuc, "moi-" + crypto.randomBytes(3).toString("hex"));
    xoa(moi);
    for (const t of goi.tep) {
      const dich = path.join(moi, ...t.duong.split("/"));
      fs.mkdirSync(path.dirname(dich), { recursive: true });
      fs.writeFileSync(dich, t.noiDung);
    }
    fs.mkdirSync(moi, { recursive: true });
    fs.writeFileSync(path.join(moi, "goi.json"), tho);
    xoa(DANG_DUNG);
    fs.renameSync(moi, DANG_DUNG);
    return goi;
  }

  // Gọi MỘT lần lúc khởi động, sau khoá một-phiên-bản, TRƯỚC require server.
  // Không bao giờ ném lỗi: kênh vá hỏng thì app chạy bản gốc.
  function kichHoat() {
    try {
      fs.mkdirSync(thuMuc, { recursive: true });
      const tt = docTrangThai();

      // 1. Gói chờ → đang dùng.
      if (fs.existsSync(CHO)) {
        try {
          const tho = fs.readFileSync(CHO);
          const g = kiemGoi(tho, { phienBan, docGoc, khoaCongKhai });
          if (g.soVa > soVaDangCo() && !biChan(tt, g.soVa)) {
            caiGoi(tho);
            log(`đã áp gói vá số ${g.soVa} (${g.tep.length} tệp)${g.ghiChu ? " — " + g.ghiChu : ""}`);
          }
        } catch (e) {
          log("bỏ gói chờ:", e.message);
        }
        xoa(CHO);
      }

      // 2. Gói đang dùng còn hợp lệ với bản app này không (bản chính thức mới → xoá).
      let goi = null;
      if (fs.existsSync(DANG_DUNG)) {
        try {
          goi = kiemGoi(fs.readFileSync(path.join(DANG_DUNG, "goi.json")), { phienBan, docGoc, khoaCongKhai });
        } catch (e) {
          log("gỡ gói cũ:", e.message);
          xoa(DANG_DUNG);
        }
      }
      if (!goi) {
        if (tt.dangThu) ghiTrangThai({ ...tt, dangThu: null });
        return null;
      }

      // 2b. Gói đã bị chặn mà dang-dung còn (lần trước xoá không được — diệt virus khoá tệp) → bỏ, chạy bản gốc.
      if (biChan(tt, goi.soVa)) {
        try {
          xoa(DANG_DUNG);
        } catch {}
        if (tt.dangThu) ghiTrangThai({ ...tt, dangThu: null });
        log(`gói vá số ${goi.soVa} đã bị chặn — chạy bản gốc`);
        return null;
      }
      // 2c. Lần trước khởi động hỏng mà lỗi không chỉ vào tệp vá → mở MỘT lần bằng bản gốc (giữ gói cho lần sau).
      if (tt.tamTat === goi.soVa) {
        ghiTrangThai({ ...tt, tamTat: null });
        log(`tạm không dùng gói vá số ${goi.soVa} lần này (lần trước khởi động hỏng)`);
        return null;
      }

      // 3. Chống đơ: lần trước mở với chính gói này mà chưa kịp "ổn" là đã chết.
      const truoc = tt.dangThu;
      let lanChet = 0;
      if (truoc && truoc.phienBan === phienBan && truoc.soVa === goi.soVa && !truoc.on) lanChet = (truoc.lanChet || 0) + 1;
      if (lanChet >= SO_LAN_CHET_THI_CHAN) {
        const ds = new Set(tt.biChan?.[phienBan] || []);
        ds.add(goi.soVa);
        ghiTrangThai({ ...tt, dangThu: null, biChan: { ...(tt.biChan || {}), [phienBan]: [...ds] } });
        xoa(DANG_DUNG);
        log(`gói vá số ${goi.soVa} làm app chết ${lanChet} lần liền — CHẶN, chạy bản gốc`);
        return null;
      }
      ghiTrangThai({ ...tt, dangThu: { phienBan, soVa: goi.soVa, on: false, lanChet } });

      // Gói rỗng = lệnh gỡ: không có gì để áp, nhưng vẫn giữ số để gói cũ không quay lại.
      dangDung = { soVa: goi.soVa, tep: new Set(goi.tep.map((t) => t.duong)) };
      if (dangDung.tep.size) caiMoc();
      log(`đang dùng gói vá số ${goi.soVa}: ${[...dangDung.tep].join(", ") || "(gói gỡ — bản gốc)"}`);
      return { soVa: goi.soVa, tep: [...dangDung.tep] };
    } catch (e) {
      log("kênh vá hỏng, chạy bản gốc:", e.message);
      dangDung = null;
      return null;
    }
  }

  // Tìm tệp vá cho một đường tuyệt đối nằm trong projectRoot.
  function timVa(tuyetDoi) {
    if (!dangDung || typeof tuyetDoi !== "string") return null;
    const rel = path.relative(projectRoot, tuyetDoi).split(path.sep).join("/");
    if (!dangDung.tep.has(rel)) return null;
    return path.join(DANG_DUNG, ...rel.split("/"));
  }

  let daCaiMoc = false;
  function caiMoc() {
    if (daCaiMoc) return;
    daCaiMoc = true;

    // server/*.js: thay nội dung, giữ tên file gốc.
    const Module = require("module");
    const gocJs = Module._extensions[".js"];
    Module._extensions[".js"] = function (module, filename) {
      const va = timVa(filename);
      if (va) return module._compile(fs.readFileSync(va, "utf8").replace(/^\uFEFF/, ""), filename);
      return gocJs.call(this, module, filename);
    };
    const gocJson = Module._extensions[".json"];
    Module._extensions[".json"] = function (module, filename) {
      const va = timVa(filename);
      if (va) {
        module.exports = JSON.parse(fs.readFileSync(va, "utf8").replace(/^\uFEFF/, ""));
        return;
      }
      return gocJson.call(this, module, filename);
    };

    // public/**: express.static xếp thư mục vá trước bản gốc; sendFile đổi đường.
    const express = require("express");
    const gocStatic = express.static;
    express.static = function (root, opts) {
      const mwGoc = gocStatic(root, opts);
      const rel = path.relative(projectRoot, path.resolve(root)).split(path.sep).join("/");
      const coVa = [...dangDung.tep].some((d) => d.startsWith(rel + "/"));
      if (!coVa || rel.startsWith("..")) return mwGoc;
      const mwVa = gocStatic(path.join(DANG_DUNG, ...rel.split("/")), { ...(opts || {}), fallthrough: true });
      return function vaNgamStatic(req, res, next) {
        mwVa(req, res, (err) => (err ? next(err) : mwGoc(req, res, next)));
      };
    };
    const gocSendFile = express.response.sendFile;
    express.response.sendFile = function (p, ...rest) {
      const coRoot = rest[0] && typeof rest[0] === "object" && rest[0].root;
      const va = !coRoot && typeof p === "string" && path.isAbsolute(p) ? timVa(p) : null;
      return gocSendFile.call(this, va || p, ...rest);
    };
  }

  // App đã chạy ổn với gói đang dùng (2 phút sau khi server lên, hoặc thoát êm).
  function danhDauOn() {
    try {
      const tt = docTrangThai();
      if (tt.dangThu && !tt.dangThu.on) ghiTrangThai({ ...tt, dangThu: { ...tt.dangThu, on: true, lanChet: 0 }, hongVoi: null });
      else if (tt.hongVoi && tt.dangThu?.on) ghiTrangThai({ ...tt, hongVoi: null }); // gói chạy ổn → quên lần hỏng cũ
    } catch {
      /* không ghi được thì thôi */
    }
  }

  // Hỏi website có gói mới không; có thì kiểm rồi cất vào hàng chờ.
  async function kiemTra() {
    const url = gocUrl + encodeURIComponent(phienBan) + ".json";
    let tho;
    try {
      const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20000) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error("HTTP " + r.status);
      tho = Buffer.from(await r.arrayBuffer());
    } catch (e) {
      log("không hỏi được gói vá:", e.message);
      return null;
    }
    try {
      const g = kiemGoi(tho, { phienBan, docGoc, khoaCongKhai });
      const tt = docTrangThai();
      let soCho = 0;
      try {
        soCho = kiemGoi(fs.readFileSync(CHO), { phienBan, docGoc, khoaCongKhai }).soVa;
      } catch {
        soCho = 0;
      }
      const hienTai = Math.max(dangDung?.soVa || 0, soVaDangCo(), soCho);
      if (g.soVa <= hienTai || biChan(tt, g.soVa)) return null;
      fs.mkdirSync(thuMuc, { recursive: true });
      fs.writeFileSync(CHO + ".tam", tho);
      fs.renameSync(CHO + ".tam", CHO);
      log(`đã tải gói vá số ${g.soVa}, áp ở lần mở app sau`);
      return g.soVa;
    } catch (e) {
      log("bỏ gói vá tải về:", e.message);
      return null;
    }
  }

  let henOn = null;
  function batDau() {
    henOn = setTimeout(danhDauOn, CHO_ON_MS);
    henOn.unref?.();
    const lap = () => {
      kiemTra().finally(() => setTimeout(lap, KIEM_LAI_MS).unref?.());
    };
    setTimeout(lap, LAN_KIEM_DAU_MS).unref?.();
  }

  // 28-11-2026 (đợt khảo sát): server KHÔNG NẠP ĐƯỢC lúc đang dùng một gói vá → chặn ngay gói đó (không chờ đủ 2 lần
  // chết) và gỡ khỏi dang-dung, để lần mở sau chạy bản gốc + tải được gói sửa. Trước đây failToStart → app.quit →
  // before-quit gọi danhDauOn → gói hỏng bị đánh dấu "ổn", bộ đếm chết không bao giờ tăng: mọi máy cùng bản không mở
  // được app cho tới khi khách tự xoá thư mục va-ngam. Trả true nếu đã chặn một gói.
  // Soát 28-11: chỉ chặn VĨNH VIỄN khi dấu vết lỗi (stack) chỉ vào một tệp của gói — mã vá chạy dưới tên tệp gốc nên
  // so được. Không chỉ vào tệp vá (.env sai, DB khoá…) thì tính một lần chết (lanChet + 1, đủ 2 lần mới chặn) và mở lại
  // MỘT lần bằng bản gốc (tamTat) để xem bản gốc có chạy không. Xoá dang-dung TRƯỚC rồi mới ghi trạng thái.
  function chanVaDangThu(err) {
    try {
      clearTimeout(henOn);
      if (!dangDung || !dangDung.tep.size) return false;
      const stack = String(err?.stack || err?.message || "").replace(/\\/g, "/");
      const doGoi = [...dangDung.tep].some((t) => stack.includes(t));
      const tt = docTrangThai();
      // Đếm RIÊNG số lần hỏng với gói này (lần mở bằng bản gốc ở giữa không tính là "chết").
      const lanHong = (tt.hongVoi?.soVa === dangDung.soVa ? tt.hongVoi.lan || 0 : 0) + 1;
      const chanHan = doGoi || lanHong >= SO_LAN_CHET_THI_CHAN;
      if (chanHan) {
        xoa(DANG_DUNG);
        const ds = new Set(tt.biChan?.[phienBan] || []);
        ds.add(dangDung.soVa);
        ghiTrangThai({ ...tt, dangThu: null, tamTat: null, hongVoi: null, biChan: { ...(tt.biChan || {}), [phienBan]: [...ds] } });
        log(`server không nạp được với gói vá số ${dangDung.soVa}${doGoi ? " (lỗi trong tệp vá)" : ""} — CHẶN gói, lần mở sau chạy bản gốc`);
      } else {
        ghiTrangThai({ ...tt, dangThu: null, tamTat: dangDung.soVa, hongVoi: { soVa: dangDung.soVa, lan: lanHong } });
        log(`server không nạp được với gói vá số ${dangDung.soVa} (lỗi không nằm trong tệp vá) — lần mở sau thử bản gốc một lần`);
      }
      dangDung = null;
      return true;
    } catch (e) {
      log("không chặn được gói vá:", e?.message);
      return false;
    }
  }

  return { kichHoat, batDau, danhDauOn, kiemTra, timVa, chanVaDangThu, dangDung: () => dangDung };
}

module.exports = { taoKenh, kiemGoi, duongHopLe, bamGoc, sha256, KHONG_VA, KHOA_CONG_KHAI, GOC_MAC_DINH, DINH_DANG };
