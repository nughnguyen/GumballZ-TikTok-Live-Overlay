// Route tích hợp GumballZ Studio: Studio chạy in-process trong server Live
// (cùng cổng 4000), router này giữ cửa hàng FX, tải/xuất/nhập gói và trạng thái.
const express = require("express");
const fs = require("fs");
const path = require("path");
const cloud = require("../cloud");
const config = require("../config");
const { DATA_DIR, ensureDir } = require("../paths");
const { laMayNay } = require("../mo-thu-muc");

// Studio đã gộp in-process vào Live (10-12-2026): cùng cổng Live, không còn cổng 4100 riêng,
// không còn env GUMBALLZ_STUDIO_PORT.
const STUDIO = `http://127.0.0.1:${config.PORT}`;
const TIEN_TO_CANH = "FX · "; // phải khớp TIEN_TO_FX (server/obs.js) và TIEN_TO_CANH (Studio: server/studio/kich-hoat-hieu-ung.js)
const THU_MUC = path.join(DATA_DIR, "fx-goi");
const SO_GOI = path.join(THU_MUC, "da-tai.json");
const GOI_TOI_DA = 120 * 1024 * 1024; // KHỚP trần nhập của Studio (POST /api/bo/nhap: 120 MB); chợ web giới hạn 60 MB

const loi = (chu, status = 400, them = {}) => Object.assign(new Error(chu), { status, ...them });
// Hai loại mã, hai cửa kiểm — phải khớp TỪNG CHỮ với bên nhận, đừng nới:
//   - bộ trên chợ web: uuid 36 ký tự (web /api/app/fx/mua + /quyen-tai: ^[0-9a-f-]{36}$, sai là 404);
//   - bộ trong Studio: ^[a-z0-9-]{1,60}$ (server/studio/index.js).
const idWebHopLe = (id) => /^[0-9a-f-]{36}$/.test(String(id || ""));
const idStudioHopLe = (id) => /^[a-z0-9-]{1,60}$/.test(String(id || ""));
// Khoá chống trừ hai lần: web chỉ nhận chữ-số-gạch ngang, 8..64 ký tự (cùng luật với Studio: server/cho-fx.js).
const khoaHopLe = (k) => /^[A-Za-z0-9-]{8,64}$/.test(String(k || ""));

// Đường tải gói: production là link R2 ký sẵn (https). Máy dev không có R2 thì web trả
// http://localhost:3000/api/app/fx/tep?… — nhận http CHỈ khi nó trỏ về chính máy này hoặc đúng máy chủ
// đang đặt ở cloud_base_url. Không bao giờ nhận http tới nơi khác.
function urlTaiHopLe(tho) {
  let u;
  try {
    u = new URL(String(tho || ""));
  } catch {
    return false;
  }
  if (u.protocol === "https:") return true;
  if (u.protocol !== "http:") return false;
  if (["localhost", "127.0.0.1", "[::1]"].includes(u.hostname)) return true;
  try {
    return u.origin === new URL(cloud.baseUrl()).origin;
  } catch {
    return false;
  }
}

// --- Studio trên máy này ----------------------------------------------------

// 27-11-2026: 1,5 s → 6 s. Máy khách đang live (OBS + Chrome TikTok + Studio) trả lời chậm hơn 1,5 s là thường →
// GumballZ Live tưởng "Studio chưa mở", lưu luật "Chạy bộ FX" mà KHÔNG tạo cảnh trong OBS → lên quà không chạy (video khách).
async function goiStudio(duong, { method = "GET", body, raw, han = 6000, them } = {}) {
  const headers = { ...(them || {}) };
  let than;
  if (raw) {
    headers["Content-Type"] = "application/octet-stream";
    than = raw;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    than = JSON.stringify(body);
  }
  let r;
  try {
    r = await fetch(STUDIO + duong, { method, headers, body: than, signal: AbortSignal.timeout(han) });
  } catch {
    throw loi("GumballZ Studio chưa chạy trên máy này.", 503, { studioTat: true });
  }
  const d = await r.json().catch(() => null);
  // 409 (chưa nối OBS, thiết lập dở) và 404 (bộ đã bị xoá bên Studio) giữ nguyên mã để bên gọi phân biệt
  // được với "Studio hỏng" (502).
  if (!r.ok) {
    const ma = r.status === 409 || r.status === 404 ? r.status : 502;
    throw loi(d?.error || d?.loi || `GumballZ Studio trả lỗi ${r.status}.`, ma, ma === 404 ? { studioKhongCo: true } : {});
  }
  return d;
}

// Chỉ tin khi câu trả lời có dáng của Studio (cùng cổng Live nên không còn chuyện cổng bị chiếm).
async function doStudio() {
  try {
    const d = await goiStudio("/api/trang-thai", { han: 4000 });
    const dung = d && typeof d === "object" && (d.app === "gumballz-studio" || ("thietLap" in d && "obs" in d));
    if (!dung) return { dangChay: false };
    return { dangChay: true, phienBan: typeof d.phienBan === "string" ? d.phienBan : null, obsNoi: d.obs?.noi === true || d.obs?.daNoi === true };
  } catch {
    return { dangChay: false };
  }
}

function shellElectron() {
  try {
    const el = require("electron");
    return el && typeof el === "object" && el.shell ? el.shell : null;
  } catch {
    return null;
  }
}

// Studio cập nhật cùng GumballZ Live (xem mục Cập nhật của Live) nên không
// còn manifest tải bản Studio riêng nữa; /trang-thai trả banTai: null.

// --- Gói .gumballzfx đã tải ------------------------------------------------------

function docSo() {
  try {
    const d = JSON.parse(fs.readFileSync(SO_GOI, "utf8"));
    return d && typeof d === "object" && !Array.isArray(d) ? d : {};
  } catch {
    return {};
  }
}
function ghiSo(so) {
  ensureDir(THU_MUC);
  fs.writeFileSync(SO_GOI + ".tmp", JSON.stringify(so, null, 2));
  fs.renameSync(SO_GOI + ".tmp", SO_GOI);
}
const tepGoi = (boId) => path.join(THU_MUC, `${boId}.gumballzfx`);
const coGoi = (boId) => { try { return fs.statSync(tepGoi(boId)).size > 0; } catch { return false; } };

// Chợ FX của web. Tên trường chấp nhận vài biến thể: web và app phát hành lệch nhau, thiếu một trường phụ
// không được làm trắng cả cửa hàng.
function chuanBo(x, so) {
  const id = String(x?.id ?? "");
  const ghi = so[id];
  return {
    id,
    ten: String(x.ten || x.title || "Bộ hiệu ứng"),
    moTa: String(x.moTa || x.description || ""),
    giaKc: Math.max(0, Math.round(Number(x.giaKc ?? x.kc ?? 0)) || 0),
    // Link ảnh/clip/video bìa: cùng cửa kiểm với đường tải gói (https; http chỉ máy này hoặc đúng cloud_base_url)
    // — trang cửa hàng gán thẳng vào <img>/<video>, không để web lạ chỉ app đi tải từ nơi khác.
    bia: [x.biaUrl, x.bia, x.anhBia].find((u) => typeof u === "string" && urlTaiHopLe(u)) || null,
    xemTruoc: [x.xemTruocUrl, x.xemTruoc].find((u) => typeof u === "string" && urlTaiHopLe(u)) || null,
    // Ảnh bìa động (đợt 2, 12-11): webm 3:4 không tiếng, tự lặp; link ký tạm 1 giờ. Web cũ không có → null.
    biaDong: [x.biaDongUrl, x.biaDong].find((u) => typeof u === "string" && urlTaiHopLe(u)) || null,
    dungLuong: Number(x.dungLuong) || 0,
    thoiLuongMs: Number(x.thoiLuongMs) || 0,
    canPlugin: Array.isArray(x.canPlugin) ? x.canPlugin.map(String).slice(0, 8) : [],
    canDiem: Array.isArray(x.canDiem) ? x.canDiem.map(String).slice(0, 8) : [],
    phienBan: x.phienBan ?? null,
    luotMua: Number(x.luotMua) || 0,
    tacGia: String((x.tacGia && typeof x.tacGia === "object" ? x.tacGia.username || x.tacGia.ten : x.tacGia) || x.tenTacGia || ""),
    cuaToi: x.cuaToi === true || x.laTacGia === true,
    daMua: x.daMua === true || x.cuaToi === true || x.laTacGia === true,
    daTai: coGoi(id),
    studioId: ghi?.studioId || null,
    // Chỉ có ở danh sách "Đã mua" (/cua-toi): conBan=false là tác giả đã gỡ khỏi cửa hàng — vẫn tải lại được.
    conBan: x.conBan !== false,
    muaLuc: typeof x.muaLuc === "string" ? x.muaLuc : null,
  };
}
const dsTuWeb = (kq) => (Array.isArray(kq) ? kq : kq?.bo || kq?.ds || kq?.danhSach || kq?.items || kq?.products || []);

// Đẩy gói đã tải sang Studio. Đẩy rồi mà bộ vẫn còn bên đó thì thôi (nhập lần nữa chỉ sinh ra bộ trùng tên),
// trừ khi người dùng bấm "Nhập lại".
//
// Hai tiêu đề gửi kèm (12-11) — Studio bản cũ không biết thì bỏ qua, vẫn nhập như trước:
//   x-gumballz-nguon-cho = encodeURIComponent(JSON {boId, phienBan})  -> Studio ghi nguonCho: biết đây là hàng MUA ở chợ
//                     (chặn đăng bán lại, đánh dấu "đã tải" trong chợ của chính nó).
//   x-gumballz-thay-bo   = studioId cũ  -> Studio THAY bộ cũ thay vì sinh bộ thứ hai cùng tên (luật "Chạy bộ FX" định
//                     danh bằng tên nên hai bộ trùng tên là bản mới không bao giờ được dùng).
// ghi.thayBo = studioId của bản trước, do /tai (tải lại gói) để lại khi nó xoá dấu "đã đẩy".
function tieuDeNhap(boId, ghi, thayBo) {
  const pb = ghi?.phienBan;
  const h = { "x-gumballz-nguon-cho": encodeURIComponent(JSON.stringify({ boId, phienBan: typeof pb === "number" || typeof pb === "string" ? pb : null })) };
  if (thayBo && idStudioHopLe(thayBo)) h["x-gumballz-thay-bo"] = thayBo;
  return h;
}
async function daySangStudio(boId, { lai = false } = {}) {
  const so = docSo();
  const ghi = so[boId] || {};
  if (!coGoi(boId)) throw loi("Chưa tải gói này về máy.", 404);
  const cu = ghi.studioId || ghi.thayBo || null;
  let thayBo = null;
  if (cu) {
    const ds = await goiStudio("/api/bo");
    const conDo = Array.isArray(ds) && ds.some((b) => b && b.id === cu);
    if (conDo && ghi.studioId && !lai) return { id: ghi.studioId, ten: ghi.ten, daCo: true };
    // Bộ cũ đã bị xoá bên Studio thì không có gì để thay — nhập như bộ mới.
    if (conDo) thayBo = cu;
  }
  const du = fs.readFileSync(tepGoi(boId));
  const kq = await goiStudio("/api/bo/nhap", { method: "POST", raw: du, han: 60000, them: tieuDeNhap(boId, ghi, thayBo) });
  if (!kq?.id) throw loi("GumballZ Studio không nhận được gói này.", 502);
  const moi = { ...ghi, studioId: String(kq.id), tenStudio: kq.ten || ghi.ten || null, dayLuc: new Date().toISOString() };
  delete moi.thayBo;
  so[boId] = moi;
  ghiSo(so);
  return { id: String(kq.id), ten: kq.ten || ghi.ten || "", daCo: false,
    // Chỉ nói "đã thay" khi Studio xác nhận (trả cờ, hoặc giữ nguyên id cũ). Studio bản cũ bỏ qua tiêu đề và nhập
    // thành bộ mới — khi đó không được báo là đã thay.
    thay: Boolean(thayBo) && (kq.thay === true || kq.daThay === true || String(kq.id) === thayBo),
  };
}

// Trần cỡ gói, áp TRƯỚC khi tải (web báo dungLuong; máy chủ báo content-length) và TRONG khi tải (đếm byte).
const loiQuaCo = () => loi(`Gói này lớn hơn ${Math.round(GOI_TOI_DA / 1048576)} MB — GumballZ Studio không nhận gói cỡ đó.`, 413, { quaCo: true });
async function taiGoi(url, dich, onProgress) {
  // HEAD không dùng được với link ký sẵn của R2 (chữ ký gắn với GET) — cloud.downloadFromUrl tự xem content-length
  // của chính lượt GET (từ chối trước khi ghi byte nào) và đếm byte lúc ghi (cắt kết nối khi vượt trần).
  try {
    return await cloud.downloadFromUrl(url, dich, onProgress, { toiDa: GOI_TOI_DA });
  } catch (e) {
    if (e?.quaCo) throw loiQuaCo();
    throw e;
  }
}

function guiLoi(res, e) {
  if (e?.studioTat) return res.status(503).json({ error: e.message, studioTat: true });
  if (e?.needLogin) return res.status(401).json({ error: "Chưa đăng nhập tài khoản GumballZ trên máy này.", needLogin: true });
  if (e?.studioKhongCo) return res.status(404).json({ error: e.message, studioKhongCo: true });
  // Web dùng 402 cho HAI nghĩa — tách theo `ma`, đừng coi 402 trần là thiếu KC:
  //   /quyen-tai -> { ma: "chua-mua", chuaMua: true, giaKc }   bộ trả phí chưa mua (ví có thể vẫn đủ tiền)
  //   /mua       -> { ma: "thieu-kc", thieuKc: true, can, co } ví không đủ
  if (e?.data?.ma === "chua-mua" || e?.data?.chuaMua) {
    return res.status(402).json({ error: e.message || "Bạn chưa mua bộ này.", chuaMua: true, giaKc: e.data.giaKc ?? null });
  }
  if (e?.data?.ma === "thieu-kc" || e?.data?.thieuKc) {
    return res.status(402).json({ error: e.message || "Ví không đủ KC.", thieuKc: true, can: e.data.can ?? null, co: e.data.co ?? null });
  }
  if (e?.quaCo) return res.status(413).json({ error: e.message, quaCo: true });
  // Giá đổi sau khi người dùng xác nhận: trả giá MỚI để giao diện hỏi lại (web: 409 { ma: "gia-doi", gia }).
  if (e?.data?.ma === "gia-doi") {
    const gia = Number(e.data.gia);
    return res.status(409).json({ error: e.message || "Giá bộ này vừa đổi.", ma: "gia-doi", giaDoi: true, gia: Number.isInteger(gia) && gia >= 0 ? gia : null });
  }
  // Mã phụ của web (tu-mua, khoa-da-dung, bi-go) chuyển nguyên cho giao diện.
  const maWeb = typeof e?.data?.ma === "string" ? { ma: e.data.ma } : {};
  // 404 từ web = chợ FX chưa triển khai (hoặc bộ không còn) — nói rõ thay vì "lỗi 404".
  if (e?.status === 404 && e?.data !== undefined) return res.status(404).json({ error: e.data?.error || "Cửa hàng hiệu ứng FX chưa mở, hoặc bộ này không còn bán.", chuaMo: true, ...maWeb });
  const ma = Number(e?.status);
  res.status(ma >= 400 && ma < 600 ? ma : 502).json({ error: e?.message || "Không kết nối được máy chủ.", ...maWeb });
}

function createStudioFxRouter(io) {
  const r = express.Router();
  // Lên quà mà cảnh "FX · <bộ>" chưa có trong OBS (obs.js chuyenCanhFx) → nhờ Studio tạo rồi chuyển lại (27-11-2026).
  require("../obs").datTuSuaCanhFx(async (tenCanh) => {
    const ten = String(tenCanh || "").normalize("NFC").replace(/^FX · /, "");
    let ds;
    try {
      ds = await goiStudio("/api/bo", { han: 8000 });
    } catch (e) {
      return { ok: false, chu: e.studioTat ? `Quà vừa tới nhưng GumballZ FX Studio chưa mở trên máy này — mở GumballZ FX Studio để bộ “${ten}” chạy.` : `GumballZ FX Studio không trả lời: ${e.message}` };
    }
    const bo = (Array.isArray(ds) ? ds : []).find((b) => b && String(b.ten || "").normalize("NFC") === ten);
    if (!bo || !idStudioHopLe(bo.id)) return { ok: false, chu: `Luật quà trỏ tới bộ “${ten}” nhưng GumballZ FX Studio không có bộ này (đã xoá / đổi tên?). Sửa lại luật trong Phát Video Tự Động.` };
    try {
      await goiStudio(`/api/kich-hoat/${encodeURIComponent(bo.id)}/cai`, { method: "POST", body: {}, han: 8000 });
      console.log("[studio-fx] tự tạo cảnh OBS còn thiếu:", tenCanh);
      return { ok: true };
    } catch (e) {
      return { ok: false, chu: `Cảnh “${tenCanh}” chưa có trong OBS và GumballZ FX Studio chưa tạo được: ${e.message}` };
    }
  });
  r.use((req, res, next) => {
    if (!laMayNay(req)) return res.status(403).json({ error: "Phần GumballZ Studio chỉ dùng được trên chính máy đang chạy GumballZ Live.", khacMay: true });
    res.set("Cache-Control", "no-store");
    next();
  });
  const boc = (fn) => async (req, res) => {
    try {
      res.json(await fn(req));
    } catch (e) {
      guiLoi(res, e);
    }
  };

  // Trạng thái của "cửa": Studio đang chạy? đã cài? có bản để tải?
  r.get("/trang-thai", boc(async () => {
    const studio = await doStudio();
    return {
      // Studio chạy in-process nên luôn "đã cài"; số bản là số bản đang chạy.
      studio: { ...studio, daCai: true, phienBanCai: studio.phienBan },
      banTai: null,
      nenTang: process.platform === "darwin" ? "mac" : process.platform === "win32" ? "win" : "khac",
      // App không còn tài khoản đám mây nữa (bản quyền là key local) nên không
      // bao giờ "đang đăng nhập". Cửa sổ Studio mở bằng cửa sổ riêng của app.
      dangNhap: false,
    };
  }));

  // Bộ đang có trong Studio — cho form luật ("Chạy bộ FX") và trang cửa.
  // canh = tên cảnh mồi mà luật obs_canh sẽ chuyển tới.
  r.get("/bo", boc(async () => {
    let ds;
    try {
      ds = await goiStudio("/api/bo");
    } catch (e) {
      if (e.studioTat) return { dangChay: false, bo: [] };
      throw e;
    }
    return {
      dangChay: true,
      bo: (Array.isArray(ds) ? ds : []).filter((b) => b && b.id && b.ten).map((b) => ({
        id: String(b.id),
        ten: String(b.ten),
        moTa: String(b.moTa || ""),
        mau: b.mau === true,
        canh: TIEN_TO_CANH + String(b.ten),
      })),
    };
  }));

  // Nhờ Studio tạo cảnh mồi "FX · <tên>" trong OBS cho một bộ (Studio phải đang nối OBS).
  r.post("/bo/:id/cai-canh", boc(async (req) => {
    const id = String(req.params.id || "");
    if (!idStudioHopLe(id)) throw loi("Mã bộ không hợp lệ.");
    let kq;
    try {
      kq = await goiStudio(`/api/kich-hoat/${encodeURIComponent(id)}/cai`, { method: "POST", body: {}, han: 8000 });
    } catch (e) {
      // Bộ đã bị xoá bên Studio: bỏ dấu "đã đẩy" trong sổ để cửa hàng mời đưa gói sang lại.
      if (e.studioKhongCo) {
        const so = docSo();
        let doi = false;
        for (const ghi of Object.values(so)) {
          if (ghi && ghi.studioId === id) {
            delete ghi.studioId;
            delete ghi.tenStudio;
            delete ghi.dayLuc;
            doi = true;
          }
        }
        if (doi) ghiSo(so);
      }
      throw e;
    }
    return { ok: true, canh: kq?.canhMoi || null };
  }));

  // Mở Studio in-process: Studio đang chạy thì mở cửa sổ Studio của app.
  r.post("/mo", boc(async () => {
    const { dangChay } = await doStudio();
    if (!dangChay) throw loi("GumballZ Studio chưa sẵn sàng trong GumballZ Live.", 503);
    return { ok: true, cach: "nhung", url: STUDIO + "/studio/" };
  }));

  // Cửa hàng hiệu ứng FX (web /api/app/fx/cua-hang — chỉ bộ DA_DUYET, có daMua).
  // Web phân trang (60 bộ/trang): chuyển tiếp ?q=&trang= và trả lại trang/conNua cho nút "Xem thêm".
  r.get("/cua-hang", boc(async (req) => {
    const q = String(req.query?.q || "").trim().slice(0, 80);
    const trang = Math.min(500, Math.max(1, Math.floor(Number(req.query?.trang)) || 1));
    const ts = new URLSearchParams();
    if (q) ts.set("q", q);
    if (trang > 1) ts.set("trang", String(trang));
    const kq = await cloud.fx("/cua-hang" + (ts.toString() ? "?" + ts : ""));
    const so = docSo();
    const bo = dsTuWeb(kq).filter((x) => x && x.id != null && idWebHopLe(x.id)).map((x) => chuanBo(x, so));
    return { bo, trang: Number(kq?.trang) || trang, conNua: kq?.conNua === true, soDu: typeof kq?.vi?.soDu === "number" ? kq.vi.soDu : null };
  }));

  // Bộ ĐÃ MUA (web /api/app/fx/cua-toi -> daMua[]: như một bộ ở cửa hàng + conBan, muaLuc, daTraKc). Bộ mà tác
  // giả đã gỡ bán không còn ở /cua-hang nhưng vẫn nằm đây (conBan:false) và /quyen-tai vẫn cấp link —
  // đây là chỗ duy nhất để tải lại nó sau khi đổi máy.
  r.get("/da-mua", boc(async () => {
    const kq = await cloud.fx("/cua-toi");
    const so = docSo();
    const ds = Array.isArray(kq?.daMua) ? kq.daMua : [];
    const bo = ds.filter((x) => x && idWebHopLe(x.id)).map((x) => ({ ...chuanBo(x, so), daMua: true }));
    return { bo, soDu: typeof kq?.vi?.soDu === "number" ? kq.vi.soDu : null };
  }));

  // Mua bằng KC. `khoa` chống trừ hai lần khi gửi lại (web: FxMua.khoa @unique).
  r.post("/mua", boc(async (req) => {
    const boId = String(req.body?.boId || "");
    const khoa = String(req.body?.khoa || "");
    if (!idWebHopLe(boId)) throw loi("Mã bộ không hợp lệ.");
    if (!khoaHopLe(khoa)) throw loi("Thiếu khoá giao dịch.");
    // `gia` = giá người dùng vừa thấy và đồng ý. Web so với giá thật, lệch thì 409 gia-doi chứ không trừ tiền.
    // Giao diện cũ không gửi thì thôi (web bỏ qua bước so).
    const than = { boId, khoa };
    if (req.body?.gia != null) {
      const gia = Number(req.body.gia);
      if (!Number.isInteger(gia) || gia < 0) throw loi("Giá gửi lên không hợp lệ.");
      than.gia = gia;
    }
    const kq = await cloud.fx("/mua", { method: "POST", body: than });
    return { ok: true, daMua: kq?.daMua === true, giaKc: kq?.giaKc ?? kq?.kc ?? null, soDu: typeof kq?.soDu === "number" ? kq.soDu : typeof kq?.vi?.soDu === "number" ? kq.vi.soDu : null };
  }));

  // Tải gói về <data>/fx-goi/<boId>.gumballzfx (web cấp URL ký sẵn 300 giây) rồi đẩy sang Studio nếu nó đang chạy.
  const dangTai = new Set();
  r.post("/tai", boc(async (req) => {
    const boId = String(req.body?.boId || "");
    if (!idWebHopLe(boId)) throw loi("Mã bộ không hợp lệ.");
    if (dangTai.has(boId)) throw loi("Gói này đang tải dở, chờ một chút.", 409);
    dangTai.add(boId);
    const bao = (them) => io?.emit("studio-fx-tai", { boId, ...them });
    try {
      if (!coGoi(boId) || req.body?.lai === true) {
        const q = await cloud.fx("/quyen-tai", { method: "POST", body: { boId } });
        if (!urlTaiHopLe(q?.url)) throw loi("Máy chủ trả đường tải không hợp lệ.", 502);
        if (Number(q.dungLuong) > GOI_TOI_DA) throw loiQuaCo();
        ensureDir(THU_MUC);
        const tam = tepGoi(boId) + ".moi";
        try {
          const { bytes } = await taiGoi(q.url, tam, (b, t) => bao({ bytes: b, total: t }));
          // .gumballzfx là zip: phải mở đầu bằng "PK". Một trang lỗi HTML lọt qua thì Studio sẽ báo câu khó hiểu.
          const fd = fs.openSync(tam, "r");
          const dau = Buffer.alloc(4);
          fs.readSync(fd, dau, 0, 4, 0);
          fs.closeSync(fd);
          if (bytes > GOI_TOI_DA || dau[0] !== 0x50 || dau[1] !== 0x4b) throw loi("Gói tải về không phải gói hiệu ứng hợp lệ.", 502);
          fs.renameSync(tam, tepGoi(boId));
        } finally {
          fs.rmSync(tam, { force: true });
          fs.rmSync(tam + ".dangtai", { force: true });
        }
        const so = docSo();
        // Gói mới thì bỏ dấu "đã đẩy": lần đẩy sau phải nhập bản mới này — nhưng NHỚ id bộ cũ bên Studio (thayBo)
        // để lần đẩy đó thay bộ cũ chứ không sinh bộ thứ hai cùng tên.
        const boCu = so[boId]?.studioId || so[boId]?.thayBo || null;
        // Web không trả `ten` ở /quyen-tai, chỉ có `tenTep` ("<tên bộ>.gumballzfx") — dùng nó khi giao diện không gửi tên.
        const tenTuTep = typeof q.tenTep === "string" ? q.tenTep.replace(/\.gumballzfx$/i, "").trim() : "";
        so[boId] = { ten: String(req.body?.ten || so[boId]?.ten || tenTuTep || "").slice(0, 120), taiLuc: new Date().toISOString(), phienBan: q.phienBan ?? null };
        if (boCu) so[boId].thayBo = boCu;
        ghiSo(so);
      }
      let studio = null;
      let studioLoi = null;
      try {
        studio = await daySangStudio(boId);
      } catch (e) {
        studioLoi = e.studioTat ? "tat" : e.message;
      }
      return { ok: true, daTai: true, studio, studioTat: studioLoi === "tat", studioLoi: studioLoi && studioLoi !== "tat" ? studioLoi : null };
    } finally {
      dangTai.delete(boId);
      bao({ done: true });
    }
  }));

  // Đẩy gói đã có trên máy sang Studio (Studio mở sau khi tải; hoặc "Nhập lại").
  r.post("/day", boc(async (req) => {
    const boId = String(req.body?.boId || "");
    if (!idWebHopLe(boId)) throw loi("Mã bộ không hợp lệ.");
    return { ok: true, studio: await daySangStudio(boId, { lai: req.body?.lai === true }) };
  }));

  return r;
}

module.exports = { createStudioFxRouter, TIEN_TO_CANH, _thu: { guiLoi, urlTaiHopLe, chuanBo, idWebHopLe, idStudioHopLe, khoaHopLe, tieuDeNhap, GOI_TOI_DA } };
