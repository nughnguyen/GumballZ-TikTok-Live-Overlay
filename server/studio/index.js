// GumballZ Studio (gộp từ GumballZ Studio) — mount in-process vào GumballZ Live.
//   /studio            màn dựng kiểu CapCut (xem trước, dòng thời gian, trợ lý AI)
//   /fx  (/fx.live)    lớp phủ cho OBS Browser Source — KHÔNG đăng nhập (OBS không đăng nhập được)
//   /api/*             cho Studio
//
// Module này KHÔNG tự tạo http server, KHÔNG tự listen: mountStudio({ app, server, port })
// gắn mọi route + một Socket.IO riêng (path "/fx-socket.io") lên đúng http server của Live,
// chạy cùng cổng Live (mặc định 4000). Tài khoản cloud GumballZ đã gỡ — license chỉ còn key
// Ed25519 local của Live: Studio mở khi Live đã kích hoạt (lớp kích hoạt của Live đứng trước).
const path = require("node:path");
const fs = require("node:fs");

const { PROJECT_ROOT, USER_ROOT, DATA_DIR } = require("../paths");
const GOC = PROJECT_ROOT; // gốc repo Live — dùng cho public/ và .env
const express = require("express");
const { Server } = require("socket.io");
const obs = require("./obs");
const dtg = require("./dong-thoi-gian");
const hh = require("./hinh-hoc");
const caiDat = require("./cai-dat");
const chiPhi = require("./ai/chi-phi");
const phanTich = require("./ai/phan-tich");
const suaBoAi = require("./ai/sua-bo");
const taoHinh = require("./ai/tao-hinh");
const kichHoat = require("./kich-hoat-hieu-ung");
const canhTroChoi = require("./canh-tro-choi");
const goi = require("./goi-fx");
const caiPlugin = require("./cai-plugin");
const choFx = require("./cho-fx");
const banThuMod = require("./ban-thu");
const liveLienKet = require("./live-lien-ket");
const ChinhNhanh = require("../../public/shared/chinh-nhanh");

// Khoá AI nằm ở .env (đã gitignore, KHÔNG bao giờ đóng vào bản cài). Không có cũng chạy được — chỉ tắt
// nút AI. Live đã đọc .env của nó (server/config.js); đọc thêm .env trong thư mục dữ liệu Studio.
for (const tep of [path.join(GOC, ".env"), path.join(caiDat.THU_MUC, ".env")]) {
  try {
    if (tep) process.loadEnvFile(tep);
  } catch {}
}

const PHIEN_BAN = String(require("../../package.json").version || "0.0.0");
// Bộ hiệu ứng ship kèm repo: server/studio/bo-hieu-ung. Bản đóng gói (asar chỉ đọc) thì bộ nằm ở
// thư mục dữ liệu người dùng (data/studio/bo-hieu-ung); lần đầu chép các bộ mẫu đi kèm app sang.
const BO_GOC = path.join(__dirname, "bo-hieu-ung");
const THU_MUC_BO =
  process.env.GUMBALLZ_FX_BO ||
  process.env.GUMBALLZ_FX_BO ||
  (USER_ROOT !== PROJECT_ROOT ? path.join(DATA_DIR, "studio", "bo-hieu-ung") : BO_GOC);
// Chạy từ mã nguồn (bộ nằm ngay trong kho): bộ mẫu chính là bản chủ đang soạn → vẫn sửa được.
// Bản cài đặt: bộ mẫu (cờ `mau: true` trong bo.json) mở ra CHỈ ĐỂ XEM — muốn sửa thì "Dùng làm khuôn".
const CHAY_TU_NGUON = path.resolve(THU_MUC_BO) === path.resolve(BO_GOC);
chepBoMau(BO_GOC, THU_MUC_BO);

// Đường của Studio — dùng để: chỉ áp lớp chặn Host/Origin + bộ đọc JSON 30 MB cho đúng các đường
// này; Live dùng chung (laDuongStudio) để bỏ qua bộ đọc JSON 1 MB của nó trên các đường này.
const DUONG_STUDIO = [
  "/studio", "/fx", "/mat-mau", "/bo-hieu-ung", "/chay",
  "/api/bo", "/api/chinh-nhanh", "/api/trang-thai", "/api/fx-obs", "/api/plugin",
  "/api/thiet-lap", "/api/chen-overlay", "/api/chen-lop-sau", "/api/chen-mat-mau",
  "/api/xep-lop-sau", "/api/chay", "/api/dung", "/api/ai", "/api/tai-khoan",
  "/api/kich-hoat", "/api/kich-hoat-obs", "/api/canh-tro-choi", "/api/live",
  "/api/cho", "/api/thu", "/api/video", "/api/fx-cap-nhat",
];
function laDuongStudio(duong) {
  const p = String(duong || "").split("?")[0];
  return DUONG_STUDIO.some((t) => p === t || p.startsWith(t + "/"));
}
function chepBoMau(nguon, dich) {
  if (path.resolve(nguon) === path.resolve(dich) || !fs.existsSync(nguon)) return;
  fs.mkdirSync(dich, { recursive: true });
  // Nhớ bộ nào đã chép: bộ THƯỜNG đi kèm mà người dùng xoá thì thôi, không chép lại lần sau.
  // Bộ MẪU (mau: true) thì khác: trang chủ luôn cần có để xem → mất là chép lại.
  const tepNho = path.join(dich, ".bo-mau-da-chep.json");
  let daChep = [];
  try {
    daChep = JSON.parse(fs.readFileSync(tepNho, "utf8"));
  } catch {}
  for (const id of fs.readdirSync(nguon)) {
    const tepNguon = path.join(nguon, id, "bo.json");
    if (!fs.existsSync(tepNguon)) continue;
    let laMau = false;
    let trungVoiBoNguoiDung = false; // id này đang là bộ của người dùng → KHÔNG ghi vào sổ "đã chép"
    try {
      laMau = JSON.parse(fs.readFileSync(tepNguon, "utf8")).mau === true;
    } catch {}
    const tepDich = path.join(dich, id, "bo.json");
    if (laMau) {
      if (!fs.existsSync(tepDich)) {
        // Thư mục có sẵn mà không có bo.json (bộ hỏng / đang dở của người dùng) → cũng không đè lên.
        if (!fs.existsSync(path.join(dich, id))) chepThuMuc(path.join(nguon, id), path.join(dich, id));
        else {
          trungVoiBoNguoiDung = true;
          chepMauSangIdRieng(nguon, dich, id);
        }
      } else {
        // Thư mục trùng id đã có. Chỉ là "bản cũ của chính bộ mẫu này, chép trước khi có cờ" khi app TỪNG chép nó
        // (có trong sổ) hoặc nội dung y hệt bộ mẫu → đánh dấu tại chỗ. Còn lại là bộ CỦA NGƯỜI DÙNG tình cờ
        // trùng id (taoId sinh id từ tên): KHÔNG đụng vào (trước đây bị gắn mau:true → khoá chỉ-xem bộ của họ),
        // bộ mẫu chép sang id riêng "<id>-mau".
        try {
          const b = JSON.parse(fs.readFileSync(tepDich, "utf8"));
          if (b.mau === true && khacBanMau(path.join(nguon, id), path.join(dich, id))) {
            // Bộ mẫu là chỉ-xem (sửa = "Làm bản của tôi" sang id khác; hệ số chỉnh nhanh lưu riêng) → gói cài có
            // bản mới thì THAY cả thư mục. Trước 21-11 bước này không có: bản vẽ hoạt hình chép lần đầu (12-11)
            // nằm lì trong userData, bản ảnh thực tế 13-11 trong gói không bao giờ tới máy.
            thayThuMucMau(path.join(nguon, id), path.join(dich, id));
          } else if (b.mau !== true) {
            if (daChep.includes(id) || cungNoiDung(b, JSON.parse(fs.readFileSync(tepNguon, "utf8")))) fs.writeFileSync(tepDich, JSON.stringify({ ...b, mau: true }, null, 2));
            else {
              trungVoiBoNguoiDung = true;
              chepMauSangIdRieng(nguon, dich, id);
            }
          }
        } catch (err) {
          console.error("[bo-mau]", id, err.message);
        }
      }
    } else {
      if (daChep.includes(id)) continue;
      if (!fs.existsSync(path.join(dich, id))) chepThuMuc(path.join(nguon, id), path.join(dich, id));
    }
    if (!daChep.includes(id) && !trungVoiBoNguoiDung) daChep.push(id);
  }
  fs.writeFileSync(tepNho, JSON.stringify(daChep));
}
// (khai báo kiểu function: chepBoMau chạy ngay đầu tệp, trước khi các const phía dưới kịp khởi tạo)
function cungNoiDung(a, b) {
  return a.ten === b.ten && JSON.stringify(a.tracks) === JSON.stringify(b.tracks) && JSON.stringify(a.elements) === JSON.stringify(b.elements);
}
// Bộ mẫu trên máy khác bản trong gói? So bo.json (bỏ cờ mau) + danh sách tệp và kích thước từng tệp.
function khacBanMau(thuMucGoi, thuMucMay) {
  try {
    const docBo = (t) => {
      const { mau, ...con } = JSON.parse(fs.readFileSync(path.join(t, "bo.json"), "utf8"));
      return JSON.stringify(con);
    };
    if (docBo(thuMucGoi) !== docBo(thuMucMay)) return true;
    const dsTep = (t) =>
      fs.readdirSync(t, { withFileTypes: true }).filter((e) => e.isFile() && e.name !== "bo.json")
        .map((e) => e.name + ":" + fs.statSync(path.join(t, e.name)).size).sort().join("|");
    return dsTep(thuMucGoi) !== dsTep(thuMucMay);
  } catch {
    return false;
  }
}
// Thay bộ mẫu: chép bản mới ra thư mục tạm cạnh đó, rồi mới bỏ bản cũ và đổi tên — hỏng giữa chừng thì bản cũ còn.
function thayThuMucMau(thuMucGoi, thuMucMay) {
  const tam = thuMucMay + ".moi-" + Date.now();
  try {
    chepThuMuc(thuMucGoi, tam);
    const tep = path.join(tam, "bo.json");
    fs.writeFileSync(tep, JSON.stringify({ ...JSON.parse(fs.readFileSync(tep, "utf8")), mau: true }, null, 2));
    fs.rmSync(thuMucMay, { recursive: true, force: true });
    fs.renameSync(tam, thuMucMay);
    console.log("[bo-mau] đã cập nhật bản mới:", path.basename(thuMucMay));
  } catch (err) {
    console.error("[bo-mau] không thay được", path.basename(thuMucMay), err.message);
    fs.rmSync(tam, { recursive: true, force: true });
  }
}
// Bộ mẫu trùng id với bộ của người dùng → đặt ở "<id>-mau" (-mau-2… nếu vẫn trùng với bộ không phải mẫu).
function chepMauSangIdRieng(nguon, dich, id) {
  for (let i = 1; i < 20; i++) {
    const idMoi = (id.slice(0, 50) + "-mau" + (i > 1 ? "-" + i : "")).slice(0, 60);
    const tep = path.join(dich, idMoi, "bo.json");
    if (fs.existsSync(path.join(dich, idMoi))) {
      try {
        if (JSON.parse(fs.readFileSync(tep, "utf8")).mau === true) return; // lần trước đã chép rồi
      } catch {}
      continue;
    }
    chepThuMuc(path.join(nguon, id), path.join(dich, idMoi));
    try {
      fs.writeFileSync(tep, JSON.stringify({ ...JSON.parse(fs.readFileSync(tep, "utf8")), id: idMoi, mau: true }, null, 2));
    } catch {}
    return;
  }
}
// Chép tay từng tệp (đọc được từ trong gói asar của Electron, cpSync thì không chắc).
function chepThuMuc(nguon, dich) {
  fs.mkdirSync(dich, { recursive: true });
  for (const x of fs.readdirSync(nguon, { withFileTypes: true })) {
    if (x.isDirectory()) chepThuMuc(path.join(nguon, x.name), path.join(dich, x.name));
    else fs.writeFileSync(path.join(dich, x.name), fs.readFileSync(path.join(nguon, x.name)));
  }
}

// Gắn Studio lên app + http server của Live. Không tự listen, không tự tạo server.
function mountStudio({ app, server, port }) {
  const PORT = Number(port) || 4000;
// ---------------------------------------------------------------------------
// Chống trang web lạ gọi máy chủ cục bộ (12-11). Máy chủ chỉ nghe 127.0.0.1 nhưng TRÌNH DUYỆT của người
// dùng cũng ở 127.0.0.1: một trang web bất kỳ có thể fetch("http://127.0.0.1:<cổng Live>/api/…", {method:"POST"})
// (đăng xuất, tiêu KC, cài plugin, đổi cảnh OBS…), hoặc trỏ tên miền của họ về 127.0.0.1 (DNS rebinding)
// để đọc luôn câu trả lời. Hai lớp chặn:
//   1. Host phải là 127.0.0.1:<cổng Live> / localhost:<cổng Live>  → chặn DNS rebinding (áp cho MỌI yêu cầu Studio).
//   2. Yêu cầu đổi trạng thái (POST/PUT/PATCH/DELETE) và socket.io: nếu có Origin thì phải là chính Studio
//      hoặc máy chủ cục bộ của Live (cổng Live, dev 4010). Không có Origin (Live / Electron gọi từ Node,
//      curl, OBS) thì cho qua — trình duyệt LUÔN gửi Origin với yêu cầu chéo nguồn kiểu này.
// Ngoại lệ: /chay/<id> là cửa webhook mở có chủ ý cho TikFinity, Streamer.bot… (GET cũng chạy được) —
// chỉ kiểm Host, không kiểm Origin.
// ---------------------------------------------------------------------------
const HOST_HOP_LE = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const ORIGIN_HOP_LE = new Set(
  [PORT, 4000, 4010].flatMap((c) => [`http://127.0.0.1:${c}`, `http://localhost:${c}`]),
);
// null = cho qua; chuỗi = lý do chặn.
function lyDoChan(req, { doiTrangThai }) {
  const host = String(req.headers.host || "").toLowerCase();
  if (!HOST_HOP_LE.has(host)) return "Địa chỉ không hợp lệ — GumballZ Studio chỉ nhận yêu cầu gửi tới 127.0.0.1.";
  if (!doiTrangThai) return null;
  const origin = req.headers.origin;
  if (origin !== undefined) {
    if (!ORIGIN_HOP_LE.has(String(origin).toLowerCase())) return "Yêu cầu từ trang web khác bị chặn — chỉ GumballZ Studio và GumballZ Live trên máy này được gọi.";
    return null;
  }
  // Không có Origin: trình duyệt đời mới vẫn gửi Sec-Fetch-Site — "cross-site" là trang lạ (vd form tự gửi).
  if (String(req.headers["sec-fetch-site"] || "").toLowerCase() === "cross-site") return "Yêu cầu từ trang web khác bị chặn.";
  return null;
}
// Socket.IO riêng của Studio, path riêng "/fx-socket.io" để không đụng io mặc định
// "/socket.io" của Live (cùng http server, khác path nên chung sống được).
const io = new Server(server, {
  path: "/fx-socket.io",
  // socket.io: lớp phủ OBS + Studio đều tải từ chính máy chủ này (cùng origin); Live không dùng socket của Studio.
  allowRequest: (req, cb) => {
    const chan = lyDoChan(req, { doiTrangThai: true });
    cb(chan, !chan);
  },
});
app.use((req, res, next) => {
  // Chỉ chặn trên đường của Studio: Live còn phục vụ qua LAN / tên miền, Host ở đó không phải loopback.
  if (!laDuongStudio(req.url.split("?")[0])) return next();
  const duong = req.url.split("?")[0];
  const doiTrangThai = !["GET", "HEAD", "OPTIONS"].includes(req.method) && !/^\/chay\/[^/]+\/?$/.test(duong);
  const chan = lyDoChan(req, { doiTrangThai });
  if (!chan) return next();
  console.warn("[chan]", req.method, duong, "host=" + (req.headers.host || ""), "origin=" + (req.headers.origin || ""));
  res.status(403).json({ loi: chan, ma: "nguon-la" });
});
obs.datIo(io);
dtg.datIo(io);
caiPlugin.datIo(io);

// Đuôi ".live" như GumballZ Live: TikTok LIVE Studio chỉ nhận link có đuôi này.
app.use((req, _res, next) => {
  if (/\.live\/?$/.test(req.url.split("?")[0])) req.url = req.url.replace(/\.live\/?(?=\?|$)/, "");
  next();
});
// Video User (server/video-user.js): /api/video/* chuyển tiếp tới cloud bằng token studio.
// Cloud đã gỡ cùng tai-khoan.js: gan() không còn nhận taiKhoan, mọi gọi cloud trả lỗi rõ ràng
// (xem TAI_KHOAN_CHUA_CO trong video-user.js) thay vì treo. Gắn SAU lớp chặn Host/Origin ở trên
// (mọi POST vẫn qua lyDoChan) và TRƯỚC express.json — route xuất chuyển nguyên luồng multipart,
// thân không được bị đọc trước. Cache tệp nằm ở thư mục dữ liệu ghi được.
const videoUser = require("./video-user");
videoUser.gan(app, { thuMucCache: path.join(caiDat.THU_MUC, "video-cache") });

// Bộ đọc JSON riêng 30 MB của Studio — CHỈ cho đường Studio (tệp dataURL tới 20 MB).
// Live đã đọc JSON 1 MB trước đó; đường Studio được Live bỏ qua ở đó nên tới đây chưa đọc.
app.use((req, res, next) => {
  if (!laDuongStudio(req.path)) return next();
  express.json({ limit: "30mb" })(req, res, next);
});

// Không còn redirect "/" → "/studio/": "/" của Live vẫn về "/admin/" — Studio mở ở "/studio/".
app.use("/studio", express.static(path.join(GOC, "public", "studio")));
// Lớp phủ OBS: trả thẳng trang, KHÔNG chuyển hướng /fx → /fx/ (07-11-2026: express.static chuyển
// /fx.live sang /fx.live/ rồi 404 — OBS hiện lớp phủ trống mà không báo gì).
app.get(["/fx", "/fx/"], (_req, res) => res.sendFile(path.join(GOC, "public", "studio-overlay", "index.html")));
app.use("/fx", express.static(path.join(GOC, "public", "studio-overlay"), { redirect: false }));
// "/shared": dùng chung public/shared của Live (file của Studio đã gộp vào đó) — không mount riêng.
app.get("/mat-mau", (_req, res) => res.sendFile(path.join(GOC, "public", "studio", "mat-mau.html")));
// Ảnh "người thật" để thử tách nền (AI không nhận mặt hoạt hình là người). Nằm ở data/ — không lên GitHub.
app.get("/mat-mau-that.png", (_req, res) => {
  const tep = path.join(caiDat.THU_MUC, "mat-that.png");
  if (!fs.existsSync(tep)) return res.status(404).end();
  res.sendFile(tep);
});
app.use("/bo-hieu-ung", express.static(THU_MUC_BO, { index: false, dotfiles: "deny" }));

const loi = (thongBao, status = 400, them) => Object.assign(new Error(thongBao), { status, ...(them ? { them } : {}) });
const boc = (fn) => async (req, res) => {
  try {
    res.json(await fn(req, res));
  } catch (err) {
    if (!err.status || err.status >= 500) console.error("[api]", req.method, req.path, err.message);
    res.status(err.status || 500).json({ ...(err.them && typeof err.them === "object" ? err.them : {}), loi: err.message || String(err) });
  }
};

// ---------------------------------------------------------------------------
// Bộ hiệu ứng
// ---------------------------------------------------------------------------
const kiemId = (id) => {
  if (!/^[a-z0-9-]{1,60}$/.test(id || "")) throw loi("Tên hiệu ứng không hợp lệ");
  return id;
};
const thuMucBo = (id) => path.join(THU_MUC_BO, kiemId(id));
function docBo(id) {
  try {
    return JSON.parse(fs.readFileSync(path.join(thuMucBo(id), "bo.json"), "utf8"));
  } catch (err) {
    if (err.status) throw err;
    throw loi("Không tìm thấy hiệu ứng " + id, 404);
  }
}
function ghiBo(bo) {
  fs.mkdirSync(thuMucBo(bo.id), { recursive: true });
  const tep = path.join(thuMucBo(bo.id), "bo.json");
  fs.writeFileSync(tep + ".tam", JSON.stringify(bo, null, 2));
  fs.renameSync(tep + ".tam", tep);
  return bo;
}
// "Dép bay sưng má" → "dep-bay-sung-ma"
function taoId(ten) {
  const goc0 = String(ten || "bo-moi").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "bo-moi";
  // "banthu-…" để dành cho bản thử (server/ban-thu.js) — bộ thường không bao giờ mang tiền tố này.
  const goc = /^banthu/.test(goc0) ? ("bo-" + goc0).slice(0, 48) : goc0;
  let id = goc, i = 2;
  while (fs.existsSync(path.join(THU_MUC_BO, id))) id = `${goc}-${i++}`;
  return id;
}
const chiXem = (b) => b?.mau === true && !CHAY_TU_NGUON;
// Tên hiệu ứng là khoá nối với GumballZ Live / OBS ("FX · <tên>") → hai bộ KHÔNG được trùng tên (24-11: khách
// nhân bản nhiều lần ra cả đống "… (bản của tôi)" cùng tên, gắn quà bị chặn). Trùng thì thêm " 2", " 3"…
const chuanTen = (x) => String(x ?? "").normalize("NFC").trim().toLowerCase();
function tenKhongTrung(ten, boQuaId) {
  const goc = String(ten || "").trim().slice(0, 80) || "Hiệu ứng mới";
  const daCo = new Set(dsBoNgan().filter((b) => b.id !== boQuaId).map((b) => chuanTen(b.ten)));
  if (!daCo.has(chuanTen(goc))) return goc;
  const than = goc.replace(/ \d+$/, "");
  for (let i = 2; i < 1000; i++) if (!daCo.has(chuanTen(`${than} ${i}`))) return `${than} ${i}`;
  return `${than} ${Date.now()}`;
}
let lienKetLive = null; // = liveLienKet.gan(...) — đổi tên / xoá kéo theo luật Live + cảnh OBS
const TEN_BIA_DONG = "bia-dong.webm"; // video bìa động (xem mục ẢNH BÌA ĐỘNG)
const DUOI_ANH = /^[\w.-]+\.(png|svg|webp|gif|jpe?g)$/i;
const DUOI_AM = /^[\w.-]+\.(mp3|wav|ogg|webm|m4a|aac)$/i;
// Chặn dữ liệu lạ từ trình duyệt: chỉ giữ những trường đồng hồ chủ hiểu.
function lamSachBo(id, b) {
  if (!b || typeof b !== "object") throw loi("Hiệu ứng trống");
  if (!Array.isArray(b.tracks) || !Array.isArray(b.elements)) throw loi("Hiệu ứng bị hỏng (thiếu món đồ / dòng thời gian)");
  for (const e of b.elements) if (e.anh && !DUOI_ANH.test(e.anh)) throw loi("Tên ảnh không hợp lệ: " + e.anh);
  for (const t of b.tracks) if (t.loai === "nen" && t.anh && !DUOI_ANH.test(t.anh)) throw loi("Tên ảnh nền không hợp lệ: " + t.anh);
  for (const t of b.tracks) if (t.viec === "am-thanh" && t.am && !goi.AM_CO_SAN.has(t.am) && !DUOI_AM.test(t.am)) throw loi("Tên âm thanh không hợp lệ: " + t.am);
  // Dấu bản thử chỉ do server/ban-thu.js đặt — trình duyệt / gói nhập không tự gắn hay gỡ được.
  const { banThu: _bt, laBanThu: _lbt, ...sach } = b;
  return { ...sach, id };
}

// ---------------------------------------------------------------------------
// Bản thử (server/ban-thu.js): bộ tạm "banthu-<8 hex>" chỉ để CHẠY — ẩn khỏi mọi danh sách, không sửa được.
// ---------------------------------------------------------------------------
const banThu = banThuMod.taoQuanLy({
  THU_MUC_BO, io, lamSachBo, ghiBo,
  // Bản thử qua cloud đã gỡ cùng tai-khoan.js — taiVaMo() trả lỗi rõ ràng thay vì gọi cloud.
  goiCho: async () => {
    throw loi("Bản thử qua cloud chưa khả dụng trong bản gộp GumballZ Live.", 503);
  },
  chay: (bo) => dtg.chay(bo, thietLap(), "ban-thu", { catNgang: true }),
  canPlugin: choFx.canPlugin,
});
const LOI_BAN_THU = "Đây là bản thử — mua để dùng đầy đủ.";
// Mọi thao tác trên /api/bo/:id… của bản thử bị chặn, trừ GET /api/bo/:id (Studio mở xem được).
// Phủ PUT, nhan-ban, tep, anh, tai-link, chep-co-san, xuat, kiem-dang-ban, dang-ban, qua… (kể cả GET con).
app.use("/api/bo/:id", (req, res, next) => {
  const id = String(req.params.id || "");
  if (!banThuMod.RE_ID.test(id)) return next();
  const chiDoc = req.method === "GET" && (req.path === "/" || req.path === "");
  if (chiDoc || !banThu.laBanThu(id)) return next();
  res.status(409).json({ loi: LOI_BAN_THU, ma: "ban-thu" });
});
banThu.gan(app, { boc });

app.get("/api/bo", boc(async () =>
  fs.readdirSync(THU_MUC_BO)
    .filter((x) => fs.existsSync(path.join(THU_MUC_BO, x, "bo.json")) && !banThu.laBanThu(x))
    .map((x) => {
      const b = docBo(x);
      const anh = b.elements?.find((e) => e.anh)?.anh;
      // Cho thẻ xem trước ở trang chủ: ảnh nền của bộ + tệp xem-truoc.* (ảnh / clip) nếu chủ bộ có để vào.
      const nen = b.tracks?.find((t) => t.loai === "nen" && t.anh)?.anh;
      const xemTruoc = fs.readdirSync(path.join(THU_MUC_BO, x)).find((t) => /^xem-truoc\.(jpe?g|png|webp|gif|mp4|webm)$/i.test(t));
      const duong = (t) => (t ? `/bo-hieu-ung/${b.id}/${encodeURIComponent(t)}` : null);
      return { id: b.id, ten: b.ten, moTa: b.moTa, anh: anh ? `/bo-hieu-ung/${b.id}/${anh}` : null, mau: b.mau === true, chiXem: chiXem(b), nen: duong(nen), xemTruoc: duong(xemTruoc), biaDong: duongBiaDong(b.id), nhom: b.nhom && typeof b.nhom === "object" ? b.nhom : null };
    })
));
app.get("/api/bo/:id", boc(async (req) => ({
  ...docBo(req.params.id),
  chiXem: chiXem(docBo(req.params.id)),
  // tài nguyên đang có trong thư mục bộ — để Studio hiện lại phương án AI đã vẽ, chọn âm thanh…
  tep: fs.readdirSync(thuMucBo(req.params.id)).filter((x) => x !== TEN_BIA_DONG && (DUOI_ANH.test(x) || DUOI_AM.test(x))),
})));
app.put("/api/bo/:id", boc(async (req) => {
  kiemId(req.params.id);
  const { tep, chiXem: _cx, mau: _mau, ...b } = req.body || {};
  // Id dạng "banthu-…" để dành cho bản thử: không tạo bộ thường mang id này (bản thử thật đã bị chặn ở middleware).
  if (banThuMod.RE_ID.test(req.params.id)) throw loi(LOI_BAN_THU, 409, { ma: "ban-thu" });
  // Cờ `mau` do app giữ (đọc từ đĩa), trình duyệt không đặt / gỡ được.
  let cu = null;
  try {
    cu = docBo(req.params.id);
  } catch {}
  if (cu && chiXem(cu)) throw loi("Đây là hiệu ứng có sẵn, chỉ để xem. Bấm “Làm bản của tôi” để có bản riêng sửa được.", 403);
  if (cu?.mau === true) b.mau = true;
  if (b.ten !== undefined) b.ten = tenKhongTrung(b.ten, req.params.id);
  const bo = ghiBo(lamSachBo(req.params.id, b));
  // Đổi tên ngay trong màn thiết kế (ô tên trên cùng) → luật GumballZ Live + cảnh OBS đi theo.
  if (cu && lienKetLive && chuanTen(cu.ten) !== chuanTen(bo.ten)) await lienKetLive.doiTenLienKet(cu.ten, bo.ten).catch(() => {});
  return bo;
}));
app.post("/api/bo", boc(async (req) => {
  const { chiXem: _cx, mau: _mau, ...b } = req.body?.bo || { ten: req.body?.ten || "Bộ mới", moTa: "", vaiTro: { CAM_IDOL: "Nguồn camera của idol" }, diem: { ma: "Má" }, elements: [], tracks: [], kichHoat: [{ loai: "nut" }] };
  b.ten = tenKhongTrung(b.ten);
  const id = taoId(b.ten);
  return ghiBo(lamSachBo(id, b));
}));
// "Dùng làm khuôn": nhân bản cả thư mục bộ (bo.json + hình + tiếng) thành một bộ MỚI của người dùng.
// Thân: { ten? } — bỏ trống thì "<tên bộ gốc> (bản của tôi)". Trả bo.json của bộ mới (có id mới).
const vuaNhanBan = new Map(); // id gốc → { luc, id } — bấm dồn trong 5 giây trả lại đúng bản vừa tạo
app.post("/api/bo/:id/nhan-ban", boc(async (req) => {
  const truoc = vuaNhanBan.get(req.params.id);
  if (truoc && Date.now() - truoc.luc < 5000 && fs.existsSync(path.join(THU_MUC_BO, truoc.id, "bo.json"))) return docBo(truoc.id);
  const { mau: _mau, daDuyet: _dd, ...goc } = docBo(req.params.id);
  const ten = tenKhongTrung(String(req.body?.ten || "").trim().slice(0, 80) || `${goc.ten || goc.id} (bản của tôi)`);
  const id = taoId(ten);
  vuaNhanBan.set(req.params.id, { luc: Date.now(), id });
  chepThuMuc(thuMucBo(req.params.id), thuMucBo(id));
  // Video bìa động là bìa CỦA BỘ GỐC trên cửa hàng — bản nhân là hiệu ứng mới, tự quay bìa riêng khi đăng bán.
  fs.rmSync(path.join(thuMucBo(id), TEN_BIA_DONG), { force: true });
  // Chỉnh nhanh: bản nhân giữ đúng cái người dùng đang thấy → chép hệ số sang id mới.
  const heSo = heSoChinh(req.params.id);
  if (heSo) ghiHeSoChinh(id, heSo);
  // nhanBanTu ghi XUỐNG bo.json (trước chỉ có trong câu trả lời → mở lại là mất dấu bộ gốc).
  // nguonCho GIỮ NGUYÊN: bản nhân của bộ mua ở chợ vẫn là bộ mua (cho-fx.js không cho đăng bán lại).
  return ghiBo(lamSachBo(id, { ...goc, ten, nhanBanTu: req.params.id }));
}));

// Xoá hiệu ứng của tôi (24-11, khách: "lỡ tay ra cả đống bản sao mà không có chỗ xoá"). Hiệu ứng có sẵn
// (mẫu, chỉ xem) không xoá được. Gỡ luôn luật GumballZ Live + cảnh OBS của nó và hệ số chỉnh nhanh.
app.delete("/api/bo/:id", boc(async (req) => {
  const id = kiemId(req.params.id);
  const b = docBo(id);
  if (chiXem(b) || b.mau === true) throw loi("Hiệu ứng có sẵn không xoá được.", 403);
  fs.rmSync(thuMucBo(id), { recursive: true, force: true });
  ghiHeSoChinh(id, null);
  const lienKet = lienKetLive ? await lienKetLive.xoaLienKet(b.ten).catch((e) => ({ loi: e.message })) : null;
  io.emit("bo-doi", { id, xoa: true });
  return { ok: true, id, lienKet };
}));

// ---------------------------------------------------------------------------
// CHỈNH NHANH (12-11, đợt 2): ba hệ số To / Nhanh / Mạnh cho MỌI bộ trên máy (mẫu, đã mua, tự làm) — trừ
// bản thử. Lưu ở cài đặt máy (khoá "chinh_nhanh" = { [id]: {to,toc,manh} }), KHÔNG ghi vào bo.json: bộ mẫu
// chỉ xem, "Tải lại gói" bộ đã mua đè bo.json, màn thiết kế tự lưu cả bo.json — tách ra thì không đua ghi.
// Áp ở đúng một chỗ: dong-thoi-gian.js chayNgay. Đăng bán / xuất gói: nướng hệ số vào bo.json trong gói.
// ---------------------------------------------------------------------------
const KHOA_CHINH = "chinh_nhanh";
const LOI_CHINH_BAN_THU = "Bản thử không chỉnh được — mua bộ để chỉnh.";
function mapChinh() {
  const m = caiDat.get(KHOA_CHINH, {});
  return m && typeof m === "object" && !Array.isArray(m) ? m : {};
}
// Hệ số đã lưu (đã chuẩn hoá) hoặc null nếu bộ chưa chỉnh.
function heSoChinh(id) {
  const h = mapChinh()[id];
  return h && !ChinhNhanh.laMacDinh(h) ? ChinhNhanh.chuan(h) : null;
}
// Về đúng {1,1,1} (hoặc null) → XOÁ khoá cho cài đặt gọn.
function ghiHeSoChinh(id, h) {
  const m = { ...mapChinh() };
  if (!h || ChinhNhanh.laMacDinh(h)) {
    if (!(id in m)) return;
    delete m[id];
  } else m[id] = ChinhNhanh.chuan(h);
  caiDat.set(KHOA_CHINH, m);
}
const suaDuoc = (b) => !!b && !chiXem(b) && !ChinhNhanh.laBanThu(b);
// Đọc bộ cho các route chỉnh nhanh: bản thử → 409, không có → 404.
function docBoChinh(idTho) {
  const id = String(idTho || "");
  if (banThuMod.RE_ID.test(id)) throw loi(LOI_CHINH_BAN_THU, 409, { ma: "ban-thu" });
  if (!/^[a-z0-9-]{1,60}$/.test(id) || !fs.existsSync(path.join(THU_MUC_BO, id, "bo.json"))) throw loi("Không thấy hiệu ứng này", 404);
  const b = docBo(id);
  if (ChinhNhanh.laBanThu(b)) throw loi(LOI_CHINH_BAN_THU, 409, { ma: "ban-thu" });
  return b;
}
function xemChinh(b) {
  const h = heSoChinh(b.id) || ChinhNhanh.chuan(null);
  const tron1 = (x) => Math.round(x * 100) / 100;
  return {
    id: b.id, ...h,
    macDinh: ChinhNhanh.laMacDinh(h),
    suaDuoc: suaDuoc(b),
    thoiLuong: tron1(ChinhNhanh.thoiLuong(ChinhNhanh.apDung(b, h))),
    thoiLuongGoc: tron1(ChinhNhanh.thoiLuong(b)),
  };
}
// Toàn bộ map (chỉ bộ còn trên máy) — thẻ cửa hàng hiện chấm "đã chỉnh".
app.get("/api/chinh-nhanh", boc(async () => {
  const m = mapChinh();
  const kq = {};
  for (const [id, h] of Object.entries(m)) {
    if (banThuMod.RE_ID.test(id) || !/^[a-z0-9-]{1,60}$/.test(id) || ChinhNhanh.laMacDinh(h)) continue;
    if (fs.existsSync(path.join(THU_MUC_BO, id, "bo.json"))) kq[id] = ChinhNhanh.chuan(h);
  }
  return kq;
}));
app.get("/api/chinh-nhanh/:id", boc(async (req) => xemChinh(docBoChinh(req.params.id))));
app.put("/api/chinh-nhanh/:id", boc(async (req) => {
  const b = docBoChinh(req.params.id);
  const { to, toc, manh } = req.body || {};
  ghiHeSoChinh(b.id, ChinhNhanh.chuan({ to, toc, manh }));
  return xemChinh(b);
}));
app.delete("/api/chinh-nhanh/:id", boc(async (req) => {
  const b = docBoChinh(req.params.id);
  ghiHeSoChinh(b.id, null);
  return xemChinh(b);
}));
// "Áp hẳn vào dòng thời gian": ghi hệ số vào chính các mốc của bo.json rồi xoá hệ số. Chỉ bộ sửa được.
app.post("/api/chinh-nhanh/:id/ap-han", boc(async (req) => {
  const b = docBoChinh(req.params.id);
  if (!suaDuoc(b)) throw loi("Đây là hiệu ứng có sẵn, chỉ để xem. Bấm “Làm bản của tôi” để có bản riêng sửa được.", 403);
  const h = heSoChinh(b.id);
  let bo = b;
  if (h) {
    bo = ghiBo(lamSachBo(b.id, ChinhNhanh.lamTronSo(ChinhNhanh.apDung(b, h), 4)));
    ghiHeSoChinh(b.id, null);
  }
  return { bo, ...xemChinh(bo) };
}));
// Bộ đã nướng hệ số chỉnh nhanh — cho gói bán / gói xuất (bo.json trên máy GIỮ NGUYÊN).
const boDaNuong = (b) => {
  const h = heSoChinh(b.id);
  return h ? ChinhNhanh.lamTronSo(ChinhNhanh.apDung(b, h), 4) : b;
};

// ---------------------------------------------------------------------------
// ẢNH BÌA ĐỘNG (12-11, đợt 2): video webm 4–6 giây Studio tự quay từ khung xem trước khi đăng bán.
// Lưu tại máy ở bo-hieu-ung/<id>/bia-dong.webm (để mở lại hộp đăng bán / nộp lại còn nguyên).
// KHÔNG vào gói .gumballzfx (tepDangDung chỉ lấy tệp được tham chiếu), không hiện trong danh sách tệp của bộ.
// ---------------------------------------------------------------------------
function duongBiaDong(id) {
  try {
    const tt = fs.statSync(path.join(THU_MUC_BO, id, TEN_BIA_DONG));
    return tt.isFile() ? `/bo-hieu-ung/${id}/${TEN_BIA_DONG}?v=${Math.round(tt.mtimeMs)}` : null;
  } catch {
    return null;
  }
}
app.post("/api/bo/:id/bia-dong", boc(async (req) => {
  const b = docBo(req.params.id);
  if (ChinhNhanh.laBanThu(b)) throw loi(LOI_BAN_THU, 409, { ma: "ban-thu" });
  const du = choFx.docBiaDong(req.body?.dataUrl, { batBuoc: true });
  const tep = path.join(thuMucBo(b.id), TEN_BIA_DONG);
  fs.writeFileSync(tep + ".tam", du);
  fs.renameSync(tep + ".tam", tep);
  return { ok: true, url: duongBiaDong(b.id), kich: du.length };
}));
app.delete("/api/bo/:id/bia-dong", boc(async (req) => {
  const b = docBo(req.params.id);
  fs.rmSync(path.join(thuMucBo(b.id), TEN_BIA_DONG), { force: true });
  return { ok: true, url: null };
}));

// ---------------------------------------------------------------------------
// Tài nguyên ngoài: ảnh (Element) và âm thanh (sự kiện âm thanh)
// ---------------------------------------------------------------------------
const KIEU_TEP = {
  "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg", "image/jpeg": "jpg",
  "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/wav": "wav", "audio/x-wav": "wav", "audio/wave": "wav",
  "audio/ogg": "ogg", "audio/webm": "webm", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac",
};
const TOI_DA_TEP = 20 * 1024 * 1024; // 20MB — đủ cho ảnh / tiếng ngắn, chặn lỡ tay kéo cả video vào

function luuTep(boId, du, kieu, ten) {
  const duoi = KIEU_TEP[kieu];
  if (!duoi) throw loi("Chưa hỗ trợ loại tệp này (" + (kieu || "không rõ") + "). Nhận ảnh PNG/WEBP/GIF/SVG/JPG và âm thanh MP3/WAV/OGG/M4A.");
  if (du.length > TOI_DA_TEP) throw loi("Tệp quá lớn (tối đa 20MB).");
  const goc = String(ten || (duoi.match(/png|webp|gif|svg|jpg/) ? "anh" : "am")).replace(/\.[^.]+$/, "").normalize("NFD")
    .replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "tep";
  const tenTep = `${goc}-${Date.now().toString(36)}.${duoi}`;
  fs.mkdirSync(thuMucBo(boId), { recursive: true });
  fs.writeFileSync(path.join(thuMucBo(boId), tenTep), du);
  return { tep: tenTep, anh: tenTep, loai: kieu.startsWith("audio/") ? "am" : "anh", url: `/bo-hieu-ung/${boId}/${tenTep}` };
}

// Tệp từ máy (kéo thả / chọn tệp / dán) — gửi dạng dataURL.
const nhanDataUrl = (req) => {
  const { dataUrl, ten } = req.body || {};
  const m = /^data:([\w/+.-]+);base64,(.+)$/s.exec(dataUrl || "");
  if (!m) throw loi("Tệp không đọc được");
  return luuTep(req.params.id, Buffer.from(m[2], "base64"), m[1].toLowerCase(), ten);
};
app.post("/api/bo/:id/tep", boc(async (req) => nhanDataUrl(req)));
app.post("/api/bo/:id/anh", boc(async (req) => nhanDataUrl(req))); // tên cũ 0.2

// Kéo một tấm hình từ trang web khác vào: trình duyệt chỉ đưa LINK, nên máy chủ tải về giúp.
app.post("/api/bo/:id/tai-link", boc(async (req) => {
  let url;
  try {
    url = new URL(String(req.body?.url || ""));
  } catch {
    throw loi("Link không hợp lệ");
  }
  if (!/^https?:$/.test(url.protocol)) throw loi("Chỉ tải được link http/https");
  if (/^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|\[?::1)/.test(url.hostname)) throw loi("Không tải link trong mạng nội bộ");
  let res;
  try {
    res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(20_000), headers: { "User-Agent": "GumballZ-FX-Studio/0.3" } });
  } catch (err) {
    throw loi("Không tải được: " + err.message, 502);
  }
  if (!res.ok) throw loi(`Trang kia trả lỗi ${res.status}`, 502);
  const kieu = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (Number(res.headers.get("content-length") || 0) > TOI_DA_TEP) throw loi("Tệp quá lớn (tối đa 20MB).");
  const du = Buffer.from(await res.arrayBuffer());
  const ten = decodeURIComponent(url.pathname.split("/").pop() || "") || req.body?.ten;
  return luuTep(req.params.id, du, kieu, ten);
}));

// ---------------------------------------------------------------------------
// OBS + điểm khoanh trên mặt
// ---------------------------------------------------------------------------
function thietLap() {
  const tl = caiDat.get("thiet_lap", { nguon: null });
  return { ...tl, diem: dtg.diemDaKhoanh(tl) };
}

// app + phienBan: để Live (và bất kỳ ai dò cổng Live) biết chắc đây là GumballZ Studio, bản nào.
app.get("/api/trang-thai", boc(async () => ({
  app: "gumballz-studio",
  phienBan: PHIEN_BAN,
  obs: obs.doc(),
  cauHinh: obs.docCauHinhAnToan(),
  thietLap: thietLap(),
  dangChay: dtg.dangChay(),
  live: await liveLienKet.trangThaiNhanh(), // {chay, cong?} — nhớ 30 giây, không bắt chờ quá ~1 giây (Live cùng tiến trình, cùng cổng)
  // AI chỉ chạy tại máy bằng key local trong .env (ANTHROPIC_API_KEY / OPENAI_API_KEY) — không key thì
  // nút AI tắt, route /api/ai/* trả lỗi rõ ràng. Không còn chế độ "may-chu" qua cloud.
  ai: { thuMucEnv: caiDat.THU_MUC, cheDo: "tai-may", claude: aiTaiMay.claude(), anh: aiTaiMay.anh(), claudeTaiMay: aiTaiMay.claude(), anhTaiMay: aiTaiMay.anh(), modelAnh: taoHinh.MODEL(), modelClaude: process.env.FX_CLAUDE_MODEL || "claude-opus-5-5", homNay: chiPhi.homNay() },
})));

app.post("/api/fx-obs/cau-hinh", boc(async (req) => obs.luuCauHinh(req.body || {})));

// Cài plugin OBS + bật WebSocket ngay trong app (server/cai-plugin.js).
app.get("/api/plugin", boc(async () => caiPlugin.trangThai()));
app.post("/api/plugin/:id/cai", boc(async (req) => caiPlugin.cai(String(req.params.id))));
app.post("/api/fx-obs/tu-ket-noi", boc(async () => caiPlugin.ketNoiWebSocket()));
app.post("/api/fx-obs/mo", boc(async () => caiPlugin.moObs()));
app.post("/api/fx-obs/khoi-dong-lai", boc(async () => caiPlugin.khoiDongLaiObs()));

app.get("/api/fx-obs/canh", boc(async () => {
  const canh = await obs.canhDangPhat();
  const [nguon, shader, tachNen, kt] = await Promise.all([obs.danhSachNguonTrongCanh(canh), obs.coShaderFilter(), obs.coLoaiFilter("background_removal"), obs.kichThuocManHinh()]);
  return { canh, nguon, coShader: shader, coTachNen: tachNen, ...kt };
}));

app.get("/api/fx-obs/chup", boc(async () => {
  const canh = await obs.canhDangPhat();
  const { W, H } = await obs.kichThuocManHinh();
  const anh = await obs.chupCanh(canh, H > W ? 540 : 960);
  return { anh, W, H, canh };
}));

// Hình CHỈ của nguồn camera idol (không dính widget / lớp phủ khác trong cảnh), kèm transform để
// Studio ghép lại đúng chỗ trên khung hình. Nguồn là nhóm thì chụp từng nguồn con đang bật (ảnh
// nhóm chỉ to bằng hộp của nhóm — "Cam ngang" là 467×263, mờ) và trả cả transform nhóm.
//
// Khung xem trước gọi liên tục để thấy idol chuyển động (?nhanh=1&rong=…): cấu trúc (cảnh, nhóm,
// transform) nhớ 1,5 giây, mỗi khung chỉ còn GetSourceScreenshot. Mỗi lần chụp OBS phải đọc ảnh từ
// card hình về — chụp dày lúc đang live có thể làm rớt khung buổi live, nên `cho` (ms nên chờ trước
// lần sau) giãn ra khi OBS đang phát / ghi hình. Lúc app đang chạy hiệu ứng trên OBS thì không nhớ
// transform mới (camera đang bị dời đi) và báo `dangChay` để Studio giữ khung cũ.
const NHIP_CAMERA = { thuong: 40, khiLive: 160 }; // khoảng giữa hai khung: ~25 khung/giây lúc soạn, ~6 lúc đang live
let khoCamera = null; // { luc, nguon, canh, W, H, laNhom, t, con: [{ten, t}] }
let khoLive = { luc: 0, live: false };
async function cauTrucCamera(nguon, chapNhanCu) {
  if (khoCamera && khoCamera.nguon === nguon && (chapNhanCu || Date.now() - khoCamera.luc < 1500)) return khoCamera;
  const canh = await obs.canhDangPhat();
  const { W, H } = await obs.kichThuocManHinh();
  const { t } = await obs.layTransform(canh, nguon);
  const ds = await obs.danhSachNguonTrongCanh(canh);
  const laNhom = ds.find((x) => x.ten === nguon)?.loai === "group";
  const con = [];
  if (laNhom) {
    // Thứ tự OBS trả: dưới cùng trước → vẽ theo đúng thứ tự đó.
    for (const x of (await obs.guiYeuCau("GetGroupSceneItemList", { sceneName: nguon })).sceneItems || []) {
      if (!x.sceneItemEnabled || x.isGroup) continue;
      const { sceneItemTransform: ct } = await obs.guiYeuCau("GetSceneItemTransform", { sceneName: nguon, sceneItemId: x.sceneItemId });
      if (ct.sourceWidth && ct.sourceHeight) con.push({ ten: x.sourceName, t: ct });
    }
    if (!con.length) throw loi(`Nhóm “${nguon}” không có nguồn nào đang bật.`, 409);
  } else con.push({ ten: nguon, t });
  khoCamera = { luc: Date.now(), nguon, canh, W, H, laNhom, t, con };
  return khoCamera;
}
async function obsDangLive() {
  if (Date.now() - khoLive.luc > 3000) {
    const [st, rec] = await Promise.all([obs.guiYeuCau("GetStreamStatus").catch(() => null), obs.guiYeuCau("GetRecordStatus").catch(() => null)]);
    khoLive = { luc: Date.now(), live: !!(st?.outputActive || rec?.outputActive) };
  }
  return khoLive.live;
}
app.get("/api/fx-obs/chup-camera", boc(async (req) => {
  const tl = thietLap();
  if (!tl.nguon) throw loi("Chưa chọn nguồn camera idol.", 409);
  const nhanh = req.query.nhanh === "1";
  const dangChay = !!dtg.dangChay();
  const ct = await cauTrucCamera(tl.nguon, dangChay && nhanh);
  // Lần lấy lẻ (chọn nguồn, bấm nút): độ phân giải gốc. Trực tiếp: nhỏ hơn cho nhẹ (Studio tự chọn).
  const rongToiDa = nhanh ? Math.max(160, Math.min(1920, Number(req.query.rong) || 960)) : 1920;
  const lop = await Promise.all(ct.con.map(async (c) => {
    const rong = Math.max(8, Math.min(rongToiDa, Math.round(c.t.sourceWidth)));
    const d = await obs.guiYeuCau("GetSourceScreenshot", { sourceName: c.ten, imageFormat: "jpg", imageWidth: rong, imageCompressionQuality: nhanh ? 70 : 85 });
    return { ten: c.ten, anh: d.imageData, t: c.t };
  }));
  const live = nhanh ? await obsDangLive() : false;
  return { W: ct.W, H: ct.H, canh: ct.canh, nguon: tl.nguon, nhom: ct.laNhom ? ct.t : null, lop, live, dangChay, cho: live ? NHIP_CAMERA.khiLive : NHIP_CAMERA.thuong };
}));

// Hình OBS trực tiếp, bản nhẹ (09-11): tách CẤU TRÚC (transform — Studio hỏi ~1 lần/giây) khỏi ẢNH
// (mỗi khung). Ảnh trả thẳng JPEG nhị phân: khỏi base64 (+33%) bọc trong JSON, Studio giải mã bằng
// createImageBitmap ngoài luồng giao diện.
app.get("/api/fx-obs/cau-truc-camera", boc(async () => {
  const tl = thietLap();
  if (!tl.nguon) throw loi("Chưa chọn nguồn camera idol.", 409);
  const dangChay = !!dtg.dangChay();
  const ct = await cauTrucCamera(tl.nguon, dangChay);
  const live = await obsDangLive();
  return {
    W: ct.W, H: ct.H, canh: ct.canh, nguon: tl.nguon, nhom: ct.laNhom ? ct.t : null,
    lop: ct.con.map((c) => ({ ten: c.ten, t: c.t })),
    live, dangChay, cho: live ? NHIP_CAMERA.khiLive : NHIP_CAMERA.thuong,
  };
}));
app.get("/api/fx-obs/khung-camera", async (req, res) => {
  try {
    const ten = String(req.query.ten || "");
    const rong = Math.max(64, Math.min(1920, Number(req.query.rong) || 640));
    if (!ten) throw loi("Thiếu tên nguồn");
    const d = await obs.guiYeuCau("GetSourceScreenshot", { sourceName: ten, imageFormat: "jpg", imageWidth: rong, imageCompressionQuality: 70 });
    const du = Buffer.from(String(d.imageData).replace(/^data:image\/\w+;base64,/, ""), "base64");
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Dang-Chay", dtg.dangChay() ? "1" : "0");
    res.end(du);
  } catch (err) {
    res.status(err.status || 503).json({ loi: err.message });
  }
});

// Studio gửi: nguồn camera, và/hoặc một điểm { id, x, y (phần màn hình), banKinhManHinh (phần chiều cao) }.
app.post("/api/thiet-lap", boc(async (req) => {
  const { nguon, diem } = req.body || {};
  const tl = thietLap();
  if (nguon !== undefined) tl.nguon = nguon || null;
  if (diem) {
    if (!/^[a-z]{2,10}$/.test(diem.id || "")) throw loi("Tên điểm không hợp lệ");
    const d = { x: diem.x, y: diem.y, banKinhManHinh: diem.banKinhManHinh || 0.06 };
    if (obs.daNoi() && tl.nguon) {
      const canh = await obs.canhDangPhat();
      const { W, H } = await obs.kichThuocManHinh();
      const { t } = await obs.layTransform(canh, tl.nguon);
      const uv = hh.manHinhSangUv(t, diem.x * W, diem.y * H);
      if (!uv) throw loi("Điểm vừa chọn không nằm trên nguồn camera.", 409);
      const hop = hh.hopHienThi(t);
      Object.assign(d, uv, { banKinh: (d.banKinhManHinh * H * hop.ch) / (t.sourceHeight * hop.h) });
    }
    tl.diem = { ...tl.diem, [diem.id]: d };
  }
  delete tl.maUv;
  delete tl.maManHinh;
  delete tl.banKinh;
  delete tl.banKinhManHinh;
  caiDat.set("thiet_lap", tl);
  return tl;
}));

const TEN_LOP_PHU = "GumballZ FX · Lớp phủ";
const TEN_LOP_SAU = "GumballZ FX · Lớp sau";
app.post("/api/chen-overlay", boc(async () => obs.chenNguonBrowser({ url: `http://127.0.0.1:${PORT}/fx.live`, ten: TEN_LOP_PHU })));

// ---------------------------------------------------------------------------
// Thiết lập lần đầu (giao diện: public/studio/thiet-lap-lan-dau.js)
//   Bước 1 OBS · Bước 2 Cài phần phụ trợ (2 plugin, nút "Cài tất cả") · Bước 3 Kết nối OBS
// Trạng thái từng bước TÍNH LẠI TỪ THỰC TẾ mỗi lần hỏi (không tin cờ đã lưu) — đóng cửa sổ, tắt app
// giữa chừng rồi mở lại vẫn đứng đúng bước. Chỉ hai cờ lưu trong cai-dat: `thiet_lap_xong` (đã đi
// hết 3 bước) và `thiet_lap_bo_qua` (bấm "Bỏ qua, làm sau") — có một trong hai là hết chặn.
// ---------------------------------------------------------------------------
async function trangThaiThietLap() {
  const tt = await caiPlugin.trangThai();
  const tl = thietLap();
  const noi = obs.daNoi();
  const tienDo = caiPlugin.tienDoCaiTatCa();
  const dangCaiTatCa = tienDo?.trang === "dang";
  let nguon = [], coCamera = null, coLopPhu = null, coLopSau = null, canh = null;
  if (noi) {
    try {
      canh = await obs.canhDangPhat();
      const tatCa = await obs.danhSachNguonTrongCanh(canh);
      // Bỏ nguồn nội bộ của app (lớp phủ, nút kích hoạt "FX ⚡ …", cảnh trò chơi) — chỉ còn nguồn của người dùng,
      // camera thật xếp lên đầu (23-11-2026: máy mới hay chọn nhầm nguồn → hiệu ứng không ăn / màn đen).
      const noiBo = (t) => /^(GumballZ FX · |GumballZ Trò · |FX ⚡ |FX · |FX ⇄ )/.test(String(t).normalize("NFC"));
      const hang = (l) => (/dshow_input|av_capture_input|v4l2_input|ndi_source/.test(l || "") ? 0 : l === "group" ? 1 : /ffmpeg_source|vlc_source|image_source/.test(l || "") ? 3 : 2);
      nguon = tatCa.filter((x) => !noiBo(x.ten)).map((x) => ({ ...x, laCamera: hang(x.loai) === 0 })).sort((a, b) => hang(a.loai) - hang(b.loai));
      coLopPhu = tatCa.some((x) => x.ten === TEN_LOP_PHU);
      coLopSau = tatCa.some((x) => x.ten === TEN_LOP_SAU);
      coCamera = !!tl.nguon && tatCa.some((x) => x.ten === tl.nguon);
    } catch {}
  }
  const thieu = tt.plugin.filter(caiPlugin.canCai);
  const choMoLai = tt.plugin.filter((x) => x.tinhTrang === "cho-mo-lai");
  const pluginXong = !thieu.length && !dangCaiTatCa && tt.plugin.every((x) => x.hoTro || x.daCai);
  const daNap = noi && tt.plugin.every((x) => x.obsDaNap === true);
  // Không dò ra chỗ cài OBS (bản portable, cài ngoài /Applications, registry lạ) nhưng OBS ĐANG CHẠY hoặc
  // ĐÃ NỐI được WebSocket thì hiển nhiên là có OBS — không được kẹt ở "cai-obs".
  const obsCo = tt.obs.daCai || tt.obs.dangChay || noi;
  // OBS trả lời dứt khoát "không có loại filter này" (false) dù tệp plugin đã nằm đúng chỗ và không còn chờ mở lại.
  // null (OBS không trả lời được câu hỏi) KHÔNG tính là chưa nạp — không chặn, đi tiếp.
  const khongNap = noi ? tt.plugin.filter((x) => x.obsDaNap === false && x.tinhTrang !== "cho-mo-lai") : [];
  const chuaRoNap = noi ? tt.plugin.filter((x) => x.obsDaNap === null) : [];
  const boQuaPlugin = caiDat.get("thiet_lap_bo_qua_plugin", false) === true;
  // Bước nhỏ đang đứng — giao diện dựa vào đây để biết hiện nút gì.
  let buoc;
  if (!obsCo) buoc = "cai-obs";
  else if (!pluginXong) buoc = "plugin";
  else if (!noi && !tt.webSocket.bat) buoc = "websocket"; // OBS chưa bật WebSocket (app bật giúp khi OBS đang tắt)
  else if (!noi && !tt.obs.dangChay) buoc = "mo-obs";
  else if (!noi) buoc = "websocket"; // OBS đang mở, WebSocket đã bật mà chưa nối: app chưa lấy mật khẩu / sai mật khẩu
  else if (choMoLai.length) buoc = "mo-lai-obs"; // đã nối, plugin vừa cài trong lúc OBS mở → phải mở lại MỘT lần
  // Đã cài, OBS đã mở lại mà vẫn không nạp (OBS quá cũ / plugin hỏng): báo rõ, KHÔNG quay lại "mở lại OBS" mãi.
  else if (khongNap.length && !boQuaPlugin) buoc = "khong-nap";
  else if (!coCamera) buoc = "chon-camera";
  else if (!coLopPhu || !coLopSau) buoc = "chen-lop-phu"; // cần CẢ lớp phủ (trên) lẫn lớp sau (ngay dưới camera)
  else buoc = "xong";
  const so = buoc === "cai-obs" ? 1 : buoc === "plugin" ? 2 : 3;
  return {
    xong: caiDat.get("thiet_lap_xong", false) === true,
    boQua: caiDat.get("thiet_lap_bo_qua", false) === true,
    buoc, // "cai-obs" | "plugin" | "websocket" | "mo-obs" | "mo-lai-obs" | "khong-nap" | "chon-camera" | "chen-lop-phu" | "xong"
    buocSo: so, // 1..3 — bước lớn đang đứng (xong hết thì vẫn là 3)
    // daCai = "máy có OBS" (dò ra chỗ cài, HOẶC đang chạy / đã nối); timThay = riêng việc dò ra chỗ cài.
    obs: { daCai: obsCo, timThay: tt.obs.daCai, phienBan: tt.obs.phienBan, dangChay: tt.obs.dangChay, noi, loi: obs.doc().loi || null },
    plugin: {
      xong: pluginXong,
      tongDungLuong: thieu.reduce((a, x) => a + (x.dungLuong || 0), 0), // byte còn phải tải
      ds: tt.plugin.map((x) => ({ id: x.id, ten: x.ten, canCho: x.canCho, phienBan: x.phienBan, nguon: x.nguon, dungLuong: x.dungLuong, hoTro: x.hoTro, tinhTrang: x.tinhTrang, obsDaNap: x.obsDaNap, daThuCai: !!x.daThuCai })),
      tienDo, // lần "Cài tất cả" gần nhất (null nếu chưa bấm): { buoc:"plugin", trang, phan, thongBao, id?, can?, canMoLaiObs?, luc }
    },
    ketNoi: {
      webSocket: tt.webSocket, // { coTep, bat, coMatKhau, cong } — không bao giờ có mật khẩu
      canMoLaiObs: choMoLai.length > 0,
      daNapPlugin: noi ? daNap : null,
      khongNap: khongNap.map((x) => ({ id: x.id, ten: x.ten, phienBan: x.phienBan })), // OBS nói thẳng là không nạp
      chuaRoNap: chuaRoNap.map((x) => x.id), // OBS không trả lời được — không chặn
      boQuaPlugin, // đã bấm "Tiếp tục, không cần phần phụ trợ"
      canh,
      nguon, // [{ id, ten, loai, bat }] trong cảnh đang phát (đã bỏ các nguồn "GumballZ FX · …")
      camera: tl.nguon || null,
      coCamera, // true / false / null (chưa nối OBS nên chưa biết)
      coLopPhu,
      coLopSau,
    },
  };
}
// THIẾT LẬP NHANH (23-11-2026, chủ): một nút làm hết các bước thiết lập + cài sẵn đồ miễn phí:
// nối OBS (tự bật WebSocket / mở OBS) → cài phần phụ trợ (mở lại OBS nếu cần, không bao giờ khi đang live) →
// tự chọn camera (camera thật → nhóm có hình → nguồn đầu) → chèn lớp phủ + lớp sau → cảnh trò chơi Nhốt tù →
// gắn quà mặc định cho các hiệu ứng miễn phí chưa gắn quà nào (qua GumballZ Live). Báo từng bước qua socket.
const QUA_MAC_DINH = {
  "banh-kem-up-mat": "Doughnut",
  "dap-chao-bep-di": "Boxing Gloves",
  "vo-chuoi-truot-te": "Corgi",
  "dua-roi-dong-dinh": "Coral",
  "choi-rom-quet-bay": "Money Gun",
  "bom-no-chien-truong": "Fireworks",
};
let dangTuDong = null;
async function thietLapTuDong() {
  const kq = [];
  const bao = (buoc, trang, chu) => {
    kq.push({ buoc, trang, chu });
    io.emit("thiet-lap-tu-dong", { buoc, trang, chu });
  };
  const ngu = (ms) => new Promise((r) => setTimeout(r, ms));
  const cho = async (dk, giay) => {
    for (let i = 0; i < giay * 2; i++) {
      const tt = await trangThaiThietLap();
      if (dk(tt)) return tt;
      await ngu(500);
    }
    return null;
  };
  // 1) Nối OBS.
  let tt = await trangThaiThietLap();
  if (!tt.obs.daCai) {
    bao("obs", "loi", "Máy chưa có OBS Studio — cài OBS rồi bấm lại.");
    return kq;
  }
  if (!tt.obs.noi) {
    try {
      if (!tt.ketNoi.webSocket.bat && tt.obs.dangChay) throw loi("OBS đang mở mà chưa bật WebSocket — tắt OBS rồi bấm lại (app sẽ tự bật).", 409);
      await caiPlugin.ketNoiWebSocket();
      if (!tt.obs.dangChay) await caiPlugin.moObs();
      tt = await cho((x) => x.obs.noi, 40);
      if (!tt) throw loi("Chưa nối được OBS — kiểm tra OBS đã mở, hoặc nhập tay cổng / mật khẩu ở bước Kết nối OBS.", 409);
      bao("obs", "xong", "Đã nối OBS");
    } catch (e) {
      bao("obs", "loi", e.message);
      return kq;
    }
  } else bao("obs", "xong", "OBS đã nối sẵn");
  // 2) Phần phụ trợ (tách nền, bóp méo).
  try {
    if (!tt.plugin.xong) {
      bao("plugin", "dang", "Đang tải và cài phần phụ trợ…");
      await caiPlugin.caiTatCa();
      for (let i = 0; i < 600 && caiPlugin.tienDoCaiTatCa()?.trang === "dang"; i++) await ngu(1000);
      tt = await trangThaiThietLap();
    }
    if (tt.buoc === "mo-lai-obs") {
      bao("plugin", "dang", "Đang mở lại OBS để nạp phần phụ trợ…");
      await caiPlugin.khoiDongLaiObs();
      tt = (await cho((x) => x.obs.noi && x.buoc !== "mo-lai-obs", 60)) || (await trangThaiThietLap());
    }
    bao("plugin", tt.plugin.xong ? "xong" : "loi", tt.plugin.xong ? "Phần phụ trợ đã sẵn" : "Chưa cài được phần phụ trợ — hiệu ứng bóp méo / tách nền sẽ chưa chạy");
  } catch (e) {
    bao("plugin", "loi", e.message);
  }
  // 3) Camera: giữ lựa chọn cũ nếu còn trong cảnh; không thì tự chọn.
  try {
    tt = await trangThaiThietLap();
    if (!tt.ketNoi.coCamera) {
      const ds = tt.ketNoi.nguon || [];
      const sang = async (ten) => {
        try {
          const d = await obs.guiYeuCau("GetSourceScreenshot", { sourceName: ten, imageFormat: "bmp", imageWidth: 24 });
          return doSangBmp(Buffer.from(String(d.imageData).split(",")[1] || "", "base64"));
        } catch {
          return 0;
        }
      };
      const ung = [...ds.filter((x) => x.laCamera), ...ds.filter((x) => x.loai === "group"), ...ds.filter((x) => !/browser_source|image_source|ffmpeg_source|vlc_source|text_/.test(x.loai || ""))];
      let chon = null;
      for (const x of ung) if ((await sang(x.ten)) > 12) { chon = x.ten; break; }
      chon = chon || ung[0]?.ten || null;
      if (!chon) throw loi("Cảnh OBS chưa có nguồn camera — thêm camera (Video Capture Device) vào OBS rồi bấm lại.", 409);
      const tl = thietLap();
      tl.nguon = chon;
      caiDat.set("thiet_lap", tl);
      bao("camera", "xong", `Đã chọn camera “${chon}” (đổi được ở tab OBS)`);
    } else bao("camera", "xong", `Camera “${tt.ketNoi.camera}”`);
  } catch (e) {
    bao("camera", "loi", e.message);
  }
  // 4) Lớp phủ + lớp sau.
  try {
    const tl = thietLap();
    if (!tl.nguon) throw loi("Chưa có camera", 409);
    await obs.chenNguonBrowser({ url: `http://127.0.0.1:${PORT}/fx.live`, ten: TEN_LOP_PHU });
    await obs.chenNguonBrowser({ url: `http://127.0.0.1:${PORT}/fx.live?lop=sau`, ten: TEN_LOP_SAU, xuongDuoi: true });
    await xepLopSau(tl.nguon);
    daKiemCanh.clear();
    bao("lop", "xong", "Đã chèn lớp hiệu ứng (trên) + lớp phông (dưới camera)");
  } catch (e) {
    bao("lop", "loi", e.message);
  }
  // 5) Cảnh trò chơi Nhốt tù.
  try {
    const k = await canhTroChoi.taoCanh("nhot-tu", { port: PORT, canhChinh: await kichHoat.canhChinhHienTai(), dsBo: dsBoNgan().map((b) => b.id) });
    bao("tro-choi", "xong", `Cảnh “${k.canh}” trong OBS`);
  } catch (e) {
    bao("tro-choi", "loi", e.message);
  }
  // 6) Gắn quà mặc định qua GumballZ Live (bộ đã có quà thì giữ).
  let soGan = 0;
  const loiGan = [];
  for (const [id, tenQua] of Object.entries(QUA_MAC_DINH)) {
    if (!dsBoNgan().some((b) => b.id === id)) continue;
    try {
      const daCo = await fetch(`http://127.0.0.1:${PORT}/api/bo/${id}/qua`).then((r) => r.json());
      if (daCo?.luat?.length) continue;
      const r = await fetch(`http://127.0.0.1:${PORT}/api/bo/${id}/qua`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenQua, soLuong: 1, giay: 5 }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.loi || d.error || `lỗi ${r.status}`);
      soGan++;
    } catch (e) {
      loiGan.push(e.message);
      if (/GumballZ Live/i.test(e.message)) break;
    }
  }
  if (loiGan.length && !soGan) bao("qua", "loi", loiGan[0]);
  else bao("qua", "xong", soGan ? `Đã gắn quà cho ${soGan} hiệu ứng miễn phí` : "Các hiệu ứng đã có quà sẵn");
  // Đánh dấu thiết lập xong nếu đủ bước.
  tt = await trangThaiThietLap();
  if (tt.buoc === "xong") {
    caiDat.set("thiet_lap_xong", true);
    caiDat.set("thiet_lap_bo_qua", false);
  }
  return kq;
}
// Độ sáng trung bình (0–255) của ảnh BMP nhỏ OBS chụp — để không chọn nhầm camera đang đen (không cần thư viện ảnh).
function doSangBmp(buf) {
  if (buf.length < 54 || buf.toString("ascii", 0, 2) !== "BM") return 0;
  const bat = buf.readUInt32LE(10), bpp = buf.readUInt16LE(28), b = bpp / 8;
  if (b < 3) return 0;
  let t = 0, n = 0;
  for (let i = bat; i + 2 < buf.length; i += b) {
    t += (buf[i] + buf[i + 1] + buf[i + 2]) / 3;
    n++;
  }
  return n ? t / n : 0;
}
app.post("/api/thiet-lap/tu-dong", boc(async () => {
  if (dangTuDong) return { dangChay: true };
  dangTuDong = thietLapTuDong().finally(() => (dangTuDong = null));
  return { ketQua: await dangTuDong, thietLap: await trangThaiThietLap() };
}));

// ?doLai=1: quên kết quả dò thư mục OBS (nút "Tôi đã cài, kiểm lại").
app.get("/api/thiet-lap", boc(async (req) => {
  if (req.query.doLai) caiPlugin.xoaKhoDoObs();
  return trangThaiThietLap();
}));
// Cài lần lượt các plugin còn thiếu. Trả ngay { ok, can: [id…], tongDungLuong } (hoặc { ok, can: [], daDu: true });
// tiến độ đi qua socket `thiet-lap-tien-do`.
app.post("/api/thiet-lap/cai-tat-ca", boc(async () => caiPlugin.caiTatCa()));
// Thân: {} = đã đi hết 3 bước (máy chủ kiểm lại, chưa đủ thì 409) · { boQua: true } = "Bỏ qua, làm sau"
// · { lamLai: true } = xoá cả hai cờ (mở lại màn thiết lập từ đầu).
app.post("/api/thiet-lap/xong", boc(async (req) => {
  if (req.body?.lamLai) {
    caiDat.set("thiet_lap_xong", false);
    caiDat.set("thiet_lap_bo_qua", false);
    caiDat.set("thiet_lap_bo_qua_plugin", false);
  } else if (req.body?.boQuaPlugin) caiDat.set("thiet_lap_bo_qua_plugin", true); // OBS không nạp plugin → vẫn đi tiếp chọn camera
  else if (req.body?.boQua) caiDat.set("thiet_lap_bo_qua", true);
  else {
    const tt = await trangThaiThietLap();
    if (tt.buoc !== "xong") throw loi("Thiết lập chưa xong — còn dở bước " + tt.buocSo + ".", 409);
    caiDat.set("thiet_lap_xong", true);
    caiDat.set("thiet_lap_bo_qua", false);
  }
  return trangThaiThietLap();
}));
// Thiết lập lần đầu, bước cuối: chèn CẢ lớp phủ lẫn lớp sau (23-11-2026 — trước chỉ chèn lớp phủ, máy mới chạy
// bộ có tách nền ra màn đen vì không có lớp sau vẽ phông).
app.post("/api/thiet-lap/chen-lop", boc(async () => {
  const tl = thietLap();
  if (!tl.nguon) throw loi("Chọn nguồn camera trước đã.", 409);
  await obs.chenNguonBrowser({ url: `http://127.0.0.1:${PORT}/fx.live`, ten: TEN_LOP_PHU });
  await obs.chenNguonBrowser({ url: `http://127.0.0.1:${PORT}/fx.live?lop=sau`, ten: TEN_LOP_SAU, xuongDuoi: true });
  await xepLopSau(tl.nguon);
  daKiemCanh.clear();
  return { ok: true };
}));

// Lớp NỀN SAU: nguồn trình duyệt thứ hai nằm NGAY DƯỚI camera idol — vẽ bối cảnh (chiến trường,
// sân khấu…) phía sau người khi camera đã tách nền / bay đi. Lớp phủ thường thì nằm trên cùng.
app.post("/api/chen-lop-sau", boc(async () => {
  const tl = thietLap();
  if (!tl.nguon) throw loi("Chọn nguồn camera idol trước (tab OBS).", 409);
  const kq = await obs.chenNguonBrowser({ url: `http://127.0.0.1:${PORT}/fx.live?lop=sau`, ten: "GumballZ FX · Lớp sau" });
  const canh = await obs.canhDangPhat();
  const ds = (await obs.guiYeuCau("GetSceneItemList", { sceneName: canh })).sceneItems;
  const cam = ds.find((x) => x.sourceName === tl.nguon);
  const sau = ds.find((x) => x.sourceName === "GumballZ FX · Lớp sau");
  if (!cam) throw loi(`Không thấy “${tl.nguon}” trong cảnh đang phát.`, 409);
  // Đặt lớp sau vào đúng chỗ của camera → camera bị đẩy lên trên nó một bậc.
  await obs.guiYeuCau("SetSceneItemIndex", { sceneName: canh, sceneItemId: sau.sceneItemId, sceneItemIndex: cam.sceneItemIndex });
  return { ...kq, duoi: tl.nguon };
}));

// Chép một hình có sẵn của app (public/shared/element) vào bộ — để gói .gumballzfx tự đủ.
app.post("/api/bo/:id/chep-co-san", boc(async (req) => {
  const ten = String(req.body?.ten || "");
  if (!/^[\w-]+\.(svg|png|webp)$/.test(ten)) throw loi("Tên hình không hợp lệ");
  const nguon = path.join(GOC, "public", "shared", "element", ten);
  if (!fs.existsSync(nguon)) throw loi("Không có hình " + ten, 404);
  fs.mkdirSync(thuMucBo(req.params.id), { recursive: true });
  fs.copyFileSync(nguon, path.join(thuMucBo(req.params.id), ten));
  return { anh: ten };
}));

// Chưa có camera: chèn khuôn mặt mẫu làm "camera idol" để thử (nằm DƯỚI lớp phủ FX).
app.post("/api/chen-mat-mau", boc(async (req) => {
  const that = req.body?.that && fs.existsSync(path.join(caiDat.THU_MUC, "mat-that.png"));
  const kq = await obs.chenNguonBrowser({ url: `http://127.0.0.1:${PORT}/mat-mau${that ? "?that=1" : ""}`, ten: "GumballZ FX · Mặt mẫu (thử)", xuongDuoi: true });
  const tl = thietLap();
  tl.nguon = kq.ten;
  caiDat.set("thiet_lap", tl);
  await xepLopSau(kq.ten);
  return kq;
}));

// Giữ "GumballZ FX · Lớp sau" nằm NGAY DƯỚI camera (nguồn camera bị dời / chèn lại thì xếp lại).
async function xepLopSau(tenCamera) {
  const canh = await obs.canhDangPhat();
  const ds = (await obs.guiYeuCau("GetSceneItemList", { sceneName: canh })).sceneItems;
  const cam = ds.find((x) => x.sourceName === tenCamera);
  const sau = ds.find((x) => x.sourceName === "GumballZ FX · Lớp sau");
  if (!cam || !sau || sau.sceneItemIndex === cam.sceneItemIndex - 1) return;
  await obs.guiYeuCau("SetSceneItemIndex", { sceneName: canh, sceneItemId: sau.sceneItemId, sceneItemIndex: cam.sceneItemIndex > sau.sceneItemIndex ? cam.sceneItemIndex - 1 : cam.sceneItemIndex });
}

// Tự lo lớp trước mỗi lượt hiệu ứng (23-11-2026). Cảnh đang phát (cảnh thật, không phải cảnh mồi):
//   • thiếu "GumballZ FX · Lớp phủ" → chèn (người dùng đổi sang cảnh khác sau khi thiết lập);
//   • bộ có tách nền / ảnh nền lớp sau mà thiếu "GumballZ FX · Lớp sau" → chèn NGAY DƯỚI camera, có rồi thì xếp lại.
// Nhớ kết quả theo cảnh 20 giây để combo dồn không hỏi OBS mỗi lượt.
const daKiemCanh = new Map();
// Hai lượt sát nhau (Chạy thử cắt ngang chạy song song) cùng kiểm một cảnh → chờ chung một lượt kiểm (soát 28-11:
// hai lượt cùng thấy thiếu rồi cùng thêm = lớp phủ đôi).
const dangKiemCanh = new Map();
async function damBaoLop(bo, tl) {
  if (!obs.daNoi()) return;
  const canLopSau = (bo.tracks || []).some((t) => !t.tat && (t.loai === "tach-nen" || ((t.loai === "nen" || t.loai === "overlay") && t.lop === "sau")));
  const canh = await obs.canhDangPhat();
  const khoa = canh + "|" + (canLopSau ? 1 : 0) + "|" + (tl?.nguon || "");
  if (Date.now() - (daKiemCanh.get(khoa) || 0) < 20000) return;
  if (dangKiemCanh.has(khoa)) return dangKiemCanh.get(khoa);
  const p = kiemLopCanh(canh, canLopSau, tl)
    .then(() => daKiemCanh.set(khoa, Date.now()))
    .finally(() => dangKiemCanh.delete(khoa));
  dangKiemCanh.set(khoa, p);
  return p;
}

async function kiemLopCanh(canh, canLopSau, tl) {
  const gui = obs.guiYeuCau;
  const ds = (await gui("GetSceneItemList", { sceneName: canh })).sceneItems.map((x) => x.sourceName);
  // 26-11-2026 (khách: "bấm tay thì chạy, lên quà không chạy", "quà chỉ thấy cam bay đi rồi mất", "thiết lập
  // OBS tự trở về như ban đầu, mất âm thanh"): chenNguonBrowser với nguồn ĐÃ CÓ sẽ ghi đè thiết lập + bấm
  // "refresh no cache" → lớp phủ NẠP LẠI đúng lúc hiệu ứng bắt đầu (chỉ phần camera chạy). → nguồn đã có thì
  // KHÔNG BAO GIỜ gọi chenNguonBrowser nữa.
  //
  // 28-11-2026 (đợt khảo sát + thư BL-KLUZG "không có nền sau"): bản 26-11 bỏ qua cả khi nguồn có ở CẢNH KHÁC mà
  // KHÔNG có trong cảnh đang phát → idol live ở cảnh thứ hai thì không lớp phủ / lớp sau: chỉ camera bay, mất hình,
  // mất tiếng, nền đen. Nay: cảnh đang phát chưa có (coTrongCanh === false — kể cả cảnh con / nhóm đang hiện) mà OBS
  // đã có nguồn ở nơi khác → THÊM MỤC CẢNH trỏ vào đúng nguồn cũ (không SetInputSettings, không refresh). Chỉ thêm
  // vào cảnh CÓ CAMERA của idol (cảnh Chờ / PK / Quảng cáo không có camera — người dùng có thể cố ý bỏ lớp phủ ở đó),
  // và không bao giờ thêm vào cảnh mồi "FX · …" / "FX ⇄ …" / cảnh trò chơi "GumballZ Trò · …" (chúng lồng cảnh chính).
  // Không chắc (OBS lỗi / lồng quá sâu) thì để yên.
  const ten = String(canh).normalize("NFC");
  const laCanhMoi = /^FX [·⇄⚡]/.test(ten) || canhTroChoi.laCanhTroChoi(ten);
  const coNguon = (t) => gui("GetInputSettings", { inputName: t }).then(() => true, () => false);
  const coCamera = Boolean(tl?.nguon) && (ds.includes(tl.nguon) || (await obs.coTrongCanh(gui, canh, tl.nguon)) === true);
  if (!ds.includes(TEN_LOP_PHU) && (await obs.coTrongCanh(gui, canh, TEN_LOP_PHU)) === false) {
    if (!(await coNguon(TEN_LOP_PHU))) await obs.chenNguonBrowser({ url: `http://127.0.0.1:${PORT}/fx.live`, ten: TEN_LOP_PHU });
    else if (coCamera && !laCanhMoi) await obs.themNguonCoSan(gui, canh, TEN_LOP_PHU, false);
  }
  if (canLopSau && tl?.nguon && ds.includes(tl.nguon)) {
    if (!ds.includes(TEN_LOP_SAU) && (await obs.coTrongCanh(gui, canh, TEN_LOP_SAU)) === false) {
      if (!(await coNguon(TEN_LOP_SAU))) await obs.chenNguonBrowser({ url: `http://127.0.0.1:${PORT}/fx.live?lop=sau`, ten: TEN_LOP_SAU, xuongDuoi: true });
      else if (!laCanhMoi) await obs.themNguonCoSan(gui, canh, TEN_LOP_SAU, true);
    }
    await xepLopSau(tl.nguon);
  }
}
dtg.datKiemTruoc(damBaoLop);

// Studio bấm "Chạy trên OBS": cắt lượt đang chạy để xem ngay.
app.post("/api/xep-lop-sau", boc(async () => (await xepLopSau(thietLap().nguon), { ok: true })));
app.post("/api/chay", boc(async (req) => {
  // Không nói bộ nào → bộ đầu tiên đang có (trước 10-11 mặc định là "dep-bay-sung-ma" — bản cài không kèm bộ đó).
  const id = String(req.body?.bo || dsBoNgan()[0]?.id || "");
  if (!id) throw loi("Chưa có hiệu ứng nào để chạy — tạo một hiệu ứng trước.", 404);
  // chinhNhanh {to,toc,manh} = "▶ Chạy thử trên OBS" lúc đang kéo thanh mà CHƯA Lưu: chạy theo hệ số tạm, không ghi gì.
  const cn = req.body?.chinhNhanh;
  const chinhTam = cn && typeof cn === "object" ? ChinhNhanh.chuan(cn) : null;
  // Lệnh từ GumballZ Live (goc "live:…", vd bộ FX của Trò chơi) KHÔNG BAO GIỜ cắt ngang (27-11-2026, thư BL-J5RXK,
  // BL-Z6LA9, BL-KLUZG): GumballZ Live 1.9.27–1.9.30 gửi {bo} trơn → mặc định cũ catNgang=true xoá hàng đợi + cắt hiệu ứng
  // quà đang chạy mỗi lượt lặp. Chỉ nút "Chạy trên OBS" của chính Studio mới cắt để xem ngay.
  const goc = req.body?.goc || "studio";
  const catNgang = /^live:/.test(goc) ? false : req.body?.catNgang !== false;
  return dtg.chay(docBo(id), thietLap(), goc, { catNgang, chinhTam });
}));
app.post("/api/dung", boc(async () => {
  await dtg.dungLai("người dùng dừng");
  return { ok: true };
}));

// ---------------------------------------------------------------------------
// Trợ lý AI (tốn tiền — mỗi lần gọi ghi vào data/chi-phi.jsonl)
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Tài khoản cloud GumballZ đã gỡ (server/studio/tai-khoan.js đã xoá khi gộp): không còn đăng nhập /
// ví KC / ảnh TikTok qua cloud. AI chạy tại máy CHỈ khi có khoá trong .env (xem aiTaiMay).
// Giữ các đường tối thiểu để giao diện Studio không vỡ: GET trả "chưa đăng nhập", mọi thao
// tác ghi trả 503 với lý do rõ ràng.
const aiTaiMay = { claude: () => phanTich.coKhoa(), anh: () => taoHinh.coKhoa() };

app.get("/api/tai-khoan", boc(async () => ({ dangNhap: false, cheDo: "tai-may", taiKhoan: null, tiktok: null })));
// Đăng nhập bằng Live đang chạy trên cùng máy — không còn: Live không có tài khoản cloud nữa.
app.get("/api/tai-khoan/live", boc(async () => ({ co: false })));
app.get("/api/tai-khoan/anh-tiktok", (_req, res) => res.status(404).end());
const loiCloud = () => loi("Tài khoản cloud đã gỡ khi gộp Studio vào GumballZ Live — tính năng này chưa khả dụng.", 503, { ma: "khong-co-cloud" });
app.post("/api/tai-khoan/dang-nhap", boc(async () => { throw loiCloud(); }));
app.post("/api/tai-khoan/dang-nhap-live", boc(async () => { throw loiCloud(); }));
app.post("/api/tai-khoan/dang-xuat", boc(async () => ({ dangNhap: false, cheDo: "tai-may", taiKhoan: null, tiktok: null })));
app.post("/api/tai-khoan/nap", boc(async () => { throw loiCloud(); }));
app.get("/api/tai-khoan/nap/:maDon", boc(async () => { throw loiCloud(); }));

app.post("/api/ai/phan-tich", boc(async (req) => {
  const yTuong = String(req.body?.yTuong || "").trim().slice(0, 1500);
  if (yTuong.length < 4) throw loi("Gõ ý tưởng dài hơn một chút");
  const boHienTai = req.body?.boHienTai ? docBo(req.body.boHienTai) : null;
  const kq = await phanTich.phanTich(yTuong, boHienTai); // không key local thì ném lỗi rõ ràng, không gọi cloud
  return { ...kq, homNay: chiPhi.homNay() };
}));

app.post("/api/ai/sua-bo", boc(async (req) => {
  const yeuCau = String(req.body?.yeuCau || "").trim().slice(0, 1500);
  if (yeuCau.length < 3) throw loi("Gõ yêu cầu chỉnh trước đã");
  const id = req.body?.bo?.id;
  kiemId(id);
  if (banThu.laBanThu(id)) throw loi(LOI_BAN_THU, 409, { ma: "ban-thu" });
  const { tep: _tep, ...bo } = req.body.bo;
  const tep = fs.readdirSync(thuMucBo(id)).filter((x) => x !== TEN_BIA_DONG && (DUOI_ANH.test(x) || DUOI_AM.test(x)));
  const diem = Object.keys(thietLap().diem);
  const sach = lamSachBo(id, bo);
  const kq = await suaBoAi.suaBo(yeuCau, sach, { tep, diem }); // không key local thì ném lỗi rõ ràng, không gọi cloud
  return { ...kq, bo: lamSachBo(id, kq.bo), homNay: chiPhi.homNay() };
}));

app.post("/api/ai/tao-hinh", boc(async (req) => {
  const { bo, elementId, prompt, soLuong, chatLuong, kieu, tiLe, thamChieu } = req.body || {};
  const tienTo = elementId || kieu || "hinh";
  if (banThu.laBanThu(bo)) throw loi(LOI_BAN_THU, 409, { ma: "ban-thu" });
  if (!/^[\w-]{1,40}$/.test(tienTo)) throw loi("Tên không hợp lệ");
  if (!String(prompt || "").trim()) throw loi("Thiếu mô tả hình");
  const thamSo = { thuMucBo: thuMucBo(bo), tienTo, prompt: String(prompt).trim().slice(0, 2000), soLuong, chatLuong, kieu: kieu || "element", tiLe, thamChieu: Array.isArray(thamChieu) ? thamChieu : [] };
  const kq = await taoHinh.taoHinh(thamSo); // không key local thì ném lỗi rõ ràng, không gọi cloud
  return { ...kq, urls: kq.anh.map((a) => `/bo-hieu-ung/${bo}/${a}`), homNay: chiPhi.homNay() };
}));

// Việc chờ tải qua cloud đã gỡ cùng tai-khoan.js: không còn việc nào — trả rỗng / lỗi rõ ràng
// để giao diện Tạo hình không vỡ (nó vẫn gọi 3 đường này).
app.get("/api/ai/viec-cho-tai", boc(async () => ({ ds: [] })));
app.post("/api/ai/tai-lai", boc(async () => { throw loi("Tải lại kết quả AI qua cloud đã gỡ khi gộp Studio vào GumballZ Live.", 503, { ma: "khong-co-cloud" }); }));
app.post("/api/ai/bo-viec-cho-tai", boc(async () => ({ ok: true, ds: [] })));

obs.khiNoiDuoc(() => dtg.donSotKhiNoi(thietLap().nguon));

// ---------------------------------------------------------------------------
// Cửa kích hoạt cho phần mềm khác (xem server/kich-hoat.js)
// ---------------------------------------------------------------------------
function dsBoNgan() {
  return fs.readdirSync(THU_MUC_BO).filter((x) => fs.existsSync(path.join(THU_MUC_BO, x, "bo.json")) && !banThu.laBanThu(x)).map((x) => {
    try {
      const b = docBo(x);
      return { id: b.id, ten: b.ten };
    } catch {
      return null;
    }
  }).filter(Boolean);
}
kichHoat.khoiDong({ dsBo: dsBoNgan, chay: (id, goc) => dtg.chay(docBo(id), thietLap(), goc) });

// Cửa 3: gọi link — dán vào ô Webhook / HTTP request của TikFinity, Streamer.bot, Stream Deck…
app.all("/chay/:id", async (req, res) => {
  try {
    // Bản thử không chạy qua đường link (chỉ chạy trong Studio, hết hạn là mất).
    if (banThu.laBanThu(req.params.id)) throw loi("Không tìm thấy hiệu ứng " + req.params.id, 404);
    const bo = docBo(req.params.id);
    const kq = await dtg.chay(bo, thietLap(), "kich-hoat:link");
    kichHoat.ghiNhatKy("gọi link", bo.ten, kq?.boQua ? "bỏ qua: " + kq.boQua : kq?.xepHang ? `xếp hàng #${kq.xepHang}` : "chạy");
    res.json({ ok: true, ...kq, id: undefined });
  } catch (err) {
    res.status(err.status || 500).json({ ok: false, loi: err.message });
  }
});
app.get("/api/kich-hoat/nhat-ky", boc(async () => kichHoat.nhatKy));
// Thẻ cửa hàng: bộ nào đã có trong OBS (cảnh "FX · <tên>" + nguồn ⚡) — 24-11-2026.
app.get("/api/kich-hoat-obs", boc(async () => kichHoat.trangThaiCuaNhieu(dsBoNgan())));
app.get("/api/kich-hoat/:id", boc(async (req) => ({
  ...(await kichHoat.trangThaiCua(docBo(req.params.id))),
  link: `http://127.0.0.1:${PORT}/chay/${req.params.id}`,
})));
// Cảnh trò chơi cho GumballZ Live (23-11-2026) — xem server/canh-tro-choi.js. GumballZ Live gọi POST khi tạo trò từ mẫu.
app.get("/api/canh-tro-choi/:mau", boc(async (req) => canhTroChoi.trangThai(String(req.params.mau))));
app.post("/api/canh-tro-choi/:mau", boc(async (req) =>
  canhTroChoi.taoCanh(String(req.params.mau), {
    port: PORT,
    canhChinh: obs.daNoi() ? await kichHoat.canhChinhHienTai() : null,
    dsBo: dsBoNgan().map((b) => b.id),
  })
));
app.post("/api/kich-hoat/:id/cai", boc(async (req) => {
  if (banThu.laBanThu(req.params.id)) throw loi(LOI_BAN_THU, 409, { ma: "ban-thu" });
  if (!obs.daNoi()) throw loi("Chưa kết nối OBS", 409);
  return kichHoat.caiCua(docBo(req.params.id));
}));
app.delete("/api/kich-hoat/:id/cai", boc(async (req) => {
  if (!obs.daNoi()) throw loi("Chưa kết nối OBS", 409);
  return kichHoat.goCua(docBo(req.params.id));
}));

// ---------------------------------------------------------------------------
// Đóng gói / nhập bộ hiệu ứng (.gumballzfx) — để bán, tặng, giao cho người khác
// ---------------------------------------------------------------------------
app.get("/api/bo/:id/xuat", (req, res) => {
  try {
    const bo = docBo(req.params.id);
    // Gói tự chia sẻ: nướng chỉnh nhanh vào bo.json trong gói (người nhận thấy đúng như mình đang thấy).
    const du = goi.dongGoi(thuMucBo(bo.id), boDaNuong(bo));
    const tenTep = (bo.ten || bo.id).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").replace(/[^\w -]+/g, "").trim() || bo.id;
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename="${tenTep}.gumballzfx"; filename*=UTF-8''${encodeURIComponent((bo.ten || bo.id) + ".gumballzfx")}`);
    res.end(du);
  } catch (err) {
    res.status(err.status || 500).json({ loi: err.message });
  }
});
// Nhập một gói (Buffer) thành bộ mới. `them` = trường ghi thêm vào bo.json (vd nguonCho của bộ mua ở cửa hàng).
// `thayBo` (id một bộ đang có): THAY nội dung bộ đó thay vì tạo bộ mới trùng tên — dùng cho "Tải lại gói" của bộ
// mua ở cửa hàng. Chỉ thay khi bộ cũ đúng là bộ ấy (cùng nguonCho.boId) và không phải bộ mẫu; không khớp thì
// lặng lẽ tạo bộ mới như thường (không bao giờ đè lên bộ người dùng tự dựng).
function nhapGoiTuBuffer(buf, them = {}, { thayBo = null } = {}) {
  const { bo, tep } = goi.moGoi(buf);
  if (bo?.laBanThu === true) throw loi("Đây là bản thử — mua ở Cửa hàng để có bản đầy đủ.", 400, { ma: "la-ban-thu" });
  let id = null;
  if (thayBo && /^[a-z0-9-]{1,60}$/.test(thayBo) && them.nguonCho?.boId) {
    try {
      const cu = docBo(thayBo);
      if (cu.nguonCho?.boId === them.nguonCho.boId && cu.mau !== true) id = thayBo;
    } catch {}
  }
  const thay = !!id;
  if (!id) id = taoId(bo.ten || bo.id || "bo-nhap");
  const thuMuc = path.join(THU_MUC_BO, id);
  fs.mkdirSync(thuMuc, { recursive: true });
  for (const [ten, du] of tep) fs.writeFileSync(path.join(thuMuc, ten), du);
  const { mau: _mau, ...boNhap } = bo; // gói xuất từ bộ mẫu: bản nhập là bộ thường, sửa được
  ghiBo(lamSachBo(id, { ...boNhap, daDuyet: bo.daDuyet, ...them }));
  if (thay) {
    // dọn tệp của bản cũ mà bản mới không còn dùng (sau khi bo.json mới đã nằm yên)
    for (const x of fs.readdirSync(thuMuc, { withFileTypes: true })) {
      if (x.isFile() && x.name !== "bo.json" && !tep.has(x.name)) fs.rmSync(path.join(thuMuc, x.name), { force: true });
    }
    io.emit("bo-thay", { id });
  }
  return { id, ten: bo.ten, soTep: tep.size, thay };
}
// Hai header tuỳ chọn (GumballZ Live gửi khi mua / tải lại bộ qua cửa hàng trong GumballZ Live):
//   x-gumballz-nguon-cho: encodeURIComponent(JSON {boId, phienBan})  → gắn nguonCho như khi Studio tự tải qua chợ
//   x-gumballz-thay-bo:   id bộ Studio cũ                         → thay bộ cũ (xem nhapGoiTuBuffer)
function nguonChoTu(tho) {
  if (tho == null || tho === "") return null;
  let d = tho;
  if (typeof tho === "string") {
    try {
      d = JSON.parse(decodeURIComponent(tho));
    } catch {
      throw loi("Header x-gumballz-nguon-cho không đọc được (cần JSON {boId, phienBan} đã encodeURIComponent)");
    }
  }
  const boId = String(d?.boId || "").trim();
  if (!boId || boId.length > 80 || !/^[\w-]+$/.test(boId)) throw loi("x-gumballz-nguon-cho thiếu boId hợp lệ");
  const phienBan = d.phienBan == null || d.phienBan === "" ? null : typeof d.phienBan === "number" ? d.phienBan : String(d.phienBan).slice(0, 40); // giữ nguyên kiểu ("1.0.0" như chợ trả)
  return { boId, vaiTro: d.vaiTro === "tac-gia" ? "tac-gia" : "nguoi-mua", phienBan, luc: new Date().toISOString() };
}
function nhapCoNguon(buf, nguonTho, thayTho) {
  const nguonCho = nguonChoTu(nguonTho);
  const kq = nhapGoiTuBuffer(buf, nguonCho ? { nguonCho } : {}, { thayBo: String(thayTho || "").trim() || null });
  return nguonCho ? { ...kq, boId: nguonCho.boId, phienBan: nguonCho.phienBan } : kq;
}
app.post("/api/bo/nhap", express.raw({ type: () => true, limit: "120mb" }), boc(async (req) => nhapCoNguon(req.body, req.headers["x-gumballz-nguon-cho"], req.headers["x-gumballz-thay-bo"])));
// GumballZ Live (cùng máy) đã tải gói về đĩa → chỉ đưa đường dẫn, Studio tự đọc. Chỉ nhận tệp .gumballzfx (hoặc .htsfx cũ) có thật, ≤ 120 MB.
app.post("/api/bo/nhap-tu-duong-dan", boc(async (req) => {
  const duongDan = String(req.body?.duongDan || "");
  if (!duongDan || !path.isAbsolute(duongDan) || duongDan.includes("\0")) throw loi("Thiếu đường dẫn đầy đủ tới tệp .gumballzfx");
  if (!/\.(gumballzfx|htsfx)$/i.test(duongDan)) throw loi("Chỉ nhận tệp .gumballzfx");
  let tt;
  try {
    tt = fs.statSync(duongDan);
  } catch {
    throw loi("Không thấy tệp .gumballzfx ở đường dẫn này", 404);
  }
  if (!tt.isFile()) throw loi("Đường dẫn không phải một tệp");
  if (tt.size > 120 * 1024 * 1024) throw loi("Tệp hiệu ứng quá nặng (trên 120 MB)", 413);
  // Cùng hai tuỳ chọn như /api/bo/nhap, nằm trong thân JSON: { nguonCho: {boId, phienBan}, thayBo }.
  return nhapCoNguon(fs.readFileSync(duongDan), req.body?.nguonCho || req.headers["x-gumballz-nguon-cho"], req.body?.thayBo || req.headers["x-gumballz-thay-bo"]);
}));

// Cửa hàng bộ FX: đăng bán, bộ đã đăng, mua bằng KC, tải + nhập (server/cho-fx.js).
choFx.gan(app, { boc, docBo, thuMucBo, chiXem, nhapGoiTuBuffer, dsBo: () => dsBoNgan(), banThu, boDaNuong, heSoChinh, duongBiaDong });
// Gắn quà TikTok qua Live cùng tiến trình (server/live-lien-ket.js).
// Tự cập nhật (24-11-2026, server/cap-nhat.js): báo bản mới + tải, kiểm, cài im lặng.
const capNhat = require("./cap-nhat").taoCapNhat({ io });
capNhat.gan(app, boc);
capNhat.batDau();
lienKetLive = liveLienKet.gan(app, {
  boc, docBo, dsBo: () => dsBoNgan(), kichHoat, obs, PORT, tenKhongTrung, suaDuoc,
  ghiTen: (id, ten) => ghiBo({ ...docBo(id), ten }),
});

// Mã phiên của máy chủ: đổi mỗi lần khởi động (cập nhật app) → lớp phủ trong OBS tự nạp lại
// để chạy mã mới, khỏi phải bấm "Refresh" trong OBS (GumballZ Live cũng làm vậy).
const PHIEN = Date.now().toString(36);
// Danh sách hình / tiếng mà các bộ đang dùng — lớp phủ tải sẵn ngay khi kết nối, để lần
// chạy ĐẦU TIÊN (lúc có quà) không bị thiếu hình vì ảnh còn đang tải.
function taiNguyenCanNapSan() {
  const ds = [];
  for (const { id } of dsBoNgan()) {
    try {
      for (const tep of goi.tepDangDung(docBo(id))) ds.push(`/bo-hieu-ung/${id}/${encodeURIComponent(tep)}`);
    } catch {}
  }
  return ds;
}
// Cảnh trò chơi lên / rời sóng → báo nguồn lớp phủ riêng của nó (xem canh-tro-choi.js).
let canhTroTruoc = null;
obs.khiCoSuKien((loai, d) => {
  if (loai !== "CurrentProgramSceneChanged") return;
  const ten = String(d.sceneName || "").normalize("NFC");
  if (canhTroTruoc && canhTroTruoc !== ten) io.emit("fx-canh-ra", { canh: canhTroTruoc });
  canhTroTruoc = canhTroChoi.laCanhTroChoi(ten) ? ten : null;
  if (canhTroTruoc) io.emit("fx-canh-vao", { canh: canhTroTruoc });
});

io.on("connection", (s) => {
  // Nguồn Browser của cảnh trò chơi (/fx.live?canh=…&vao=…) xin gói của nó — vẽ lặp tại chỗ, không qua hàng đợi.
  s.on("fx-canh-xin", (d) => {
    const goi = (id) => {
      try {
        return id && /^[a-z0-9-]{1,60}$/.test(String(id)) && !banThu.laBanThu(String(id)) ? dtg.goiLopPhu(docBo(String(id)), thietLap()) : null;
      } catch {
        return null;
      }
    };
    (async () => {
      // Trang nạp lúc OBS đang đứng ở cảnh trò chơi → chạy luôn (không chờ lần chuyển cảnh kế).
      let canhHien = null;
      if (obs.daNoi()) canhHien = await obs.guiYeuCau("GetCurrentProgramScene").then((x) => x.currentProgramSceneName, () => null);
      s.emit("fx-canh-goi", { vao: goi(d?.vao), lap: goi(d?.lap), dangO: canhTroChoi.laCanhTroChoi(canhHien) ? canhHien : null });
    })();
  });
  s.emit("obs-state", obs.doc());
  s.emit("phien", PHIEN);
  s.emit("fx-nap-san", taiNguyenCanNapSan());
});

  // Đã gộp in-process: không listen riêng — Live mở cổng. Bật nối OBS + dọn bản thử như trước.
  obs.khoiDong();
  banThu.khoiDong(); // xoá bản thử còn sót từ lần trước + dọn bản hết hạn mỗi phút
  return { io, PORT };
}

module.exports = { mountStudio, laDuongStudio };
