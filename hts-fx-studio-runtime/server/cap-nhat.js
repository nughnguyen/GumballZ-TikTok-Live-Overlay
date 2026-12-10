// TỰ CẬP NHẬT HTS FX Studio (24-11-2026, chủ: "máy partner Studio không lên bản mới").
// Trước đây Studio KHÔNG có đường cập nhật nào: cài bản nào nằm yên bản đó (trang HTSLive cũng chỉ hiện "Mở").
//
//   • Hỏi https://huutichsop.com/tai-ve/studio/latest.json lúc mở (+30 s) rồi 6 giờ/lần — cùng tệp HTSLive dùng
//     cho nút tải. Có bản số lớn hơn → báo trang (socket "cap-nhat") + một thông báo hệ thống.
//   • Bấm "Cập nhật ngay": tải bộ cài vào %TEMP%, so sha256 + số byte với latest.json, chạy NSIS im lặng
//     (`/S --force-run` → cài xong tự mở lại Studio), rồi thoát Studio để bộ cài thay tệp.
//     Bản cài cho mọi người dùng (C:\Program Files) cần quyền quản trị → Start-Process -Verb RunAs (hiện UAC);
//     người dùng bấm Không thì Studio KHÔNG thoát, báo lỗi.
//   • macOS (24-11-2026): tải .dmg, so sha256, MỞ .dmg (Finder hiện cửa sổ kéo vào Applications) rồi thoát Studio
//     để người dùng kéo thay bản cũ — giống cách HTSLive Mac cập nhật. Chạy từ mã nguồn: chỉ báo, không tự cài.
// Server chạy TRONG tiến trình chính của Electron (electron/main.js require server) nên require("electron") được.
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");

const MANIFEST = process.env.HTSFX_MANIFEST || "https://huutichsop.com/tai-ve/studio/latest.json";
const KIEM_DAU_MS = 30_000;
const KIEM_LAI_MS = 6 * 60 * 60 * 1000;

let electron = null;
try {
  electron = require("electron");
  if (!electron?.app) electron = null;
} catch {
  electron = null;
}
const hienTai = (() => {
  try {
    return electron?.app?.getVersion?.() || require("../package.json").version;
  } catch {
    return "0.0.0";
  }
})();

// "0.1.10" > "0.1.9"
function soSanh(a, b) {
  const x = String(a).split(/[.+-]/).map((n) => parseInt(n, 10) || 0);
  const y = String(b).split(/[.+-]/).map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

function taoCapNhat({ io } = {}) {
  const tt = { hienTai, moiNhat: null, ghiChu: "", tuCai: false, dang: "", phanTram: 0, loi: null, kiemLuc: null };
  let ban = null; // { phienBan, ghiChu, url, soByte, sha256 }
  let daBaoHeThong = "";
  const bao = () => io?.emit("cap-nhat", trangThai());
  const trangThai = () => ({ ...tt, coBanMoi: Boolean(tt.moiNhat) });
  const coTheTuCai = () => ["win32", "darwin"].includes(process.platform) && Boolean(electron?.app?.isPackaged);

  async function kiem() {
    try {
      const r = await fetch(MANIFEST, { cache: "no-store", signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const d = await r.json();
      const pb = String(d?.phienBan || "").trim();
      const nen = process.platform === "darwin" ? d?.mac : d?.win;
      tt.kiemLuc = new Date().toISOString();
      if (!pb || !nen?.url || soSanh(pb, hienTai) <= 0) {
        ban = null;
        tt.moiNhat = null;
      } else {
        ban = { phienBan: pb, ghiChu: String(d.ghiChu || "").slice(0, 600), url: new URL(nen.url, MANIFEST).href, soByte: Number(nen.soByte) || 0, sha256: String(nen.sha256 || "").toLowerCase() };
        tt.moiNhat = pb;
        tt.ghiChu = ban.ghiChu;
        tt.tuCai = coTheTuCai() && /^[0-9a-f]{64}$/.test(ban.sha256);
        if (daBaoHeThong !== pb && electron?.Notification?.isSupported?.()) {
          daBaoHeThong = pb;
          try {
            new electron.Notification({ title: "HTS FX Studio có bản mới " + pb, body: "Mở Studio, bấm “Cập nhật ngay” — cài xong tự mở lại." }).show();
          } catch {}
        }
      }
      tt.loi = null;
    } catch (e) {
      tt.loi = "Không kiểm được bản mới: " + e.message;
    }
    bao();
    return trangThai();
  }

  async function taiVe() {
    const thuMuc = path.join(os.tmpdir(), "hts-fx-studio-cap-nhat");
    fs.mkdirSync(thuMuc, { recursive: true });
    const tep = path.join(thuMuc, path.basename(new URL(ban.url).pathname));
    // Đã tải đủ từ lần trước → khỏi tải lại.
    if (fs.existsSync(tep) && (!ban.soByte || fs.statSync(tep).size === ban.soByte)) {
      const h = crypto.createHash("sha256").update(fs.readFileSync(tep)).digest("hex");
      if (h === ban.sha256) return tep;
    }
    const r = await fetch(ban.url, { signal: AbortSignal.timeout(30 * 60 * 1000) });
    if (!r.ok || !r.body) throw new Error("Tải bộ cài lỗi HTTP " + r.status);
    const tong = Number(r.headers.get("content-length")) || ban.soByte || 0;
    const bam = crypto.createHash("sha256");
    const ra = fs.createWriteStream(tep + ".dangtai");
    let da = 0;
    let lanBao = 0;
    for await (const c of r.body) {
      da += c.length;
      bam.update(c);
      if (!ra.write(c)) await new Promise((ok) => ra.once("drain", ok));
      if (tong && Date.now() - lanBao > 400) {
        lanBao = Date.now();
        tt.phanTram = Math.min(99, Math.round((da / tong) * 100));
        bao();
      }
    }
    await new Promise((ok, loi) => ra.end((e) => (e ? loi(e) : ok())));
    if (ban.soByte && da !== ban.soByte) throw new Error(`Bộ cài tải về thiếu (${da}/${ban.soByte} byte) — thử lại.`);
    if (bam.digest("hex") !== ban.sha256) throw new Error("Bộ cài tải về không khớp mã kiểm tra — thử lại.");
    fs.renameSync(tep + ".dangtai", tep);
    return tep;
  }

  // Bản cài cho mọi người dùng (Program Files) → cần quyền quản trị.
  function choMoiNguoi() {
    const thuMucApp = path.dirname(process.execPath).toLowerCase();
    return [process.env.ProgramFiles, process.env.ProgramW6432, process.env["ProgramFiles(x86)"]]
      .filter(Boolean)
      .some((g) => thuMucApp.startsWith(g.toLowerCase() + path.sep));
  }

  function chayBoCai(tep) {
    return new Promise((ok, loi) => {
      if (process.platform === "darwin") {
        const p = spawn("open", [tep], { stdio: "ignore" });
        p.on("error", loi);
        p.on("exit", (ma) => (ma === 0 ? ok() : loi(new Error("Không mở được tệp .dmg vừa tải."))));
        return;
      }
      if (choMoiNguoi()) {
        const lenh = `$p = Start-Process -FilePath '${tep.replace(/'/g, "''")}' -ArgumentList '/S','/allusers','--force-run' -Verb RunAs -PassThru; if (-not $p) { exit 2 }`;
        const ps = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", lenh], { windowsHide: true, stdio: "ignore" });
        ps.on("error", loi);
        ps.on("exit", (ma) => (ma === 0 ? ok() : loi(new Error("Chưa cho phép quyền quản trị (UAC) — bấm Cập nhật lại và chọn Yes."))));
      } else {
        try {
          spawn(tep, ["/S", "--force-run"], { detached: true, stdio: "ignore", windowsHide: true }).unref();
          ok();
        } catch (e) {
          loi(e);
        }
      }
    });
  }

  let dangCai = null;
  async function cai() {
    if (!ban) await kiem();
    if (!ban) throw Object.assign(new Error("Đang dùng bản mới nhất rồi."), { status: 409 });
    if (!coTheTuCai()) throw Object.assign(new Error("Bản này không tự cập nhật được — tải bộ cài mới ở trang HTS Studio trong HTSLive."), { status: 409 });
    if (dangCai) return trangThai();
    dangCai = (async () => {
      try {
        tt.dang = "tai";
        tt.phanTram = 0;
        tt.loi = null;
        bao();
        const tep = await taiVe();
        tt.dang = "cai";
        tt.phanTram = 100;
        bao();
        await chayBoCai(tep);
        tt.dang = process.platform === "darwin" ? "keo-mac" : "thoat";
        bao();
        // Cho bộ cài vài giây khởi động rồi thoát hẳn (bộ cài NSIS cũng tự đóng app đang chạy nếu còn).
        setTimeout(() => {
          try {
            electron.app.exit(0);
          } catch {
            process.exit(0);
          }
        }, process.platform === "darwin" ? 4000 : 1500);
      } catch (e) {
        tt.dang = "";
        tt.loi = e.message;
        bao();
      } finally {
        dangCai = null;
      }
    })();
    return trangThai();
  }

  function gan(app, boc) {
    app.get("/api/cap-nhat", boc(async () => trangThai()));
    app.post("/api/cap-nhat/kiem", boc(async () => kiem()));
    app.post("/api/cap-nhat/cai", boc(async () => cai()));
  }

  function batDau() {
    setTimeout(() => kiem().catch(() => {}), KIEM_DAU_MS).unref?.();
    setInterval(() => kiem().catch(() => {}), KIEM_LAI_MS).unref?.();
  }

  return { gan, batDau, kiem, cai, trangThai, soSanh };
}

module.exports = { taoCapNhat, soSanh, MANIFEST };
