// Điều khiển OBS qua obs-websocket v5 (OBS 28+ có sẵn; Tools → WebSocket Server
// Settings → bật lên).
//
// Khung kết nối chép từ GumballZ Live (server/obs.js): tự viết thay vì kéo thư viện,
// bắt tay 3 bước, nối lại theo bậc thang, và nguyên tắc KHÔNG BAO GIỜ làm chết
// buổi live — OBS tắt, sai mật khẩu… chỉ là "chưa nối được", thử lại sau.
//
// Phần thêm cho FX Studio: transform của scene item, tạo/sửa/bật/tắt filter,
// chụp ảnh nguồn/cảnh, và gửi lệnh dồn (RequestBatch) đồng bộ theo khung hình.
const crypto = require("node:crypto");
const caiDat = require("./cai-dat");

const MAC_DINH_URL = "ws://127.0.0.1:4455";
const CHO_NOI_LAI = [3000, 6000, 12000, 30000];
const HET_GIO_YEU_CAU = 5000;

let io = null;
let ws = null;
let daDinhDanh = false;
let soLanHong = 0;
let henNoiLai = null;
let seq = 0;
const dangCho = new Map();
const khiNoi = [];
const ngheSuKien = [];
const lanBaoLoi = new Map();

const trangThai = { bat: false, noi: false, loi: null, phienBan: null };

function datIo(x) {
  io = x;
}
function khiNoiDuoc(fn) {
  khiNoi.push(fn);
}
function khiCoSuKien(fn) {
  ngheSuKien.push(fn);
}
function phatTrangThai() {
  io?.emit("obs-state", doc());
}
function doc() {
  return { ...trangThai };
}
function daNoi() {
  return daDinhDanh;
}

function docCauHinh() {
  return {
    url: caiDat.get("obs_url", MAC_DINH_URL),
    matKhau: caiDat.get("obs_mat_khau", ""),
    bat: caiDat.get("obs_bat", true),
  };
}

// Trả cấu hình ra giao diện: KHÔNG bao giờ trả mật khẩu, chỉ báo có hay không.
function docCauHinhAnToan() {
  const ch = docCauHinh();
  return { url: ch.url, bat: ch.bat, coMatKhau: !!ch.matKhau };
}

function luuCauHinh({ url, matKhau, bat }) {
  if (url !== undefined) caiDat.set("obs_url", String(url || "").trim() || MAC_DINH_URL);
  if (matKhau !== undefined && matKhau !== null) caiDat.set("obs_mat_khau", String(matKhau));
  if (bat !== undefined) caiDat.set("obs_bat", !!bat);
  ngat();
  khoiDong();
  return docCauHinhAnToan();
}

function ngat() {
  clearTimeout(henNoiLai);
  henNoiLai = null;
  daDinhDanh = false;
  for (const [id, cho] of dangCho) {
    clearTimeout(cho.hen);
    cho.reject(new Error("Mất kết nối OBS"));
    dangCho.delete(id);
  }
  if (ws) {
    try {
      ws.onclose = null;
      ws.onerror = null;
      ws.close();
    } catch {}
    ws = null;
  }
  trangThai.noi = false;
}

function henThuLai() {
  if (!trangThai.bat) return;
  clearTimeout(henNoiLai);
  const cho = CHO_NOI_LAI[Math.min(soLanHong, CHO_NOI_LAI.length - 1)];
  soLanHong += 1;
  henNoiLai = setTimeout(noi, cho);
}

function khoiDong() {
  const ch = docCauHinh();
  trangThai.bat = ch.bat;
  if (!ch.bat) {
    trangThai.loi = null;
    phatTrangThai();
    return;
  }
  soLanHong = 0;
  noi();
}

function noi() {
  const ch = docCauHinh();
  trangThai.bat = ch.bat;
  if (!ch.bat) return;
  if (typeof WebSocket !== "function") {
    trangThai.loi = "Bản Node này không có WebSocket.";
    phatTrangThai();
    return;
  }
  try {
    ws = new WebSocket(ch.url);
  } catch (err) {
    trangThai.loi = String(err?.message || err);
    phatTrangThai();
    henThuLai();
    return;
  }
  ws.onopen = () => {
    trangThai.loi = null;
  };
  ws.onmessage = (sk) => {
    let goi;
    try {
      goi = JSON.parse(typeof sk.data === "string" ? sk.data : String(sk.data));
    } catch {
      return;
    }
    nhanGoi(goi, ch);
  };
  ws.onerror = () => {};
  ws.onclose = () => {
    const daTungVao = daDinhDanh;
    daDinhDanh = false;
    trangThai.noi = false;
    if (!trangThai.loi) {
      trangThai.loi = daTungVao
        ? "Mất kết nối OBS — đang thử nối lại."
        : "Chưa nối được tới OBS. Mở OBS → Tools → WebSocket Server Settings → bật Enable WebSocket server.";
    }
    phatTrangThai();
    henThuLai();
  };
}

function nhanGoi(goi, ch) {
  // op 0 Hello · 2 Identified · 5 Event · 7 RequestResponse · 9 RequestBatchResponse
  if (goi.op === 0) {
    trangThai.phienBan = goi.d?.obsWebSocketVersion || null;
    // Nghe sự kiện Cảnh (4) + Chuyển cảnh (16) + Mục trong cảnh (128): để phần mềm khác kích hoạt bằng
    // chuyển cảnh / bật nguồn. Chuyển cảnh: biết lúc nào cú chuyển XONG HẲN (kich-hoat.js — chen lệnh
    // chuyển cảnh mới vào giữa lúc đang chuyển thì OBS nuốt mất).
    const d = { rpcVersion: 1, eventSubscriptions: 4 | 16 | 128 };
    const xacThuc = goi.d?.authentication;
    if (xacThuc) {
      if (!ch.matKhau) {
        trangThai.loi = "OBS đang bật mật khẩu WebSocket mà ở đây chưa nhập (OBS → Tools → WebSocket Server Settings → Show Connect Info).";
        phatTrangThai();
        try {
          ws.close();
        } catch {}
        return;
      }
      const b1 = crypto.createHash("sha256").update(ch.matKhau + xacThuc.salt).digest("base64");
      d.authentication = crypto.createHash("sha256").update(b1 + xacThuc.challenge).digest("base64");
    }
    ws.send(JSON.stringify({ op: 1, d }));
    return;
  }
  if (goi.op === 2) {
    daDinhDanh = true;
    soLanHong = 0;
    trangThai.noi = true;
    trangThai.loi = null;
    phatTrangThai();
    for (const fn of khiNoi) {
      try {
        fn();
      } catch {}
    }
    return;
  }
  if (goi.op === 5) {
    for (const fn of ngheSuKien) {
      try {
        fn(goi.d?.eventType, goi.d?.eventData || {});
      } catch {}
    }
    return;
  }
  if (goi.op === 7 || goi.op === 9) {
    const cho = dangCho.get(goi.d?.requestId);
    if (!cho) {
      // Lệnh "bắn rồi quên" bị OBS từ chối: ghi lại (mỗi loại tối đa 1 lần / 10 giây) để còn biết đường sửa.
      if (goi.op === 7 && !goi.d?.requestStatus?.result) {
        const loai = goi.d?.requestType;
        if (Date.now() - (lanBaoLoi.get(loai) || 0) > 10_000) {
          lanBaoLoi.set(loai, Date.now());
          console.warn(`[obs] OBS từ chối ${loai}: ${goi.d?.requestStatus?.comment || goi.d?.requestStatus?.code}`);
        }
      }
      return;
    }
    clearTimeout(cho.hen);
    dangCho.delete(goi.d.requestId);
    if (goi.op === 9) return cho.resolve(goi.d.results || []);
    if (goi.d?.requestStatus?.result) cho.resolve(goi.d.responseData || {});
    else {
      const loi = new Error(goi.d?.requestStatus?.comment || "OBS từ chối yêu cầu");
      loi.ma = goi.d?.requestStatus?.code;
      cho.reject(loi);
    }
  }
}

function guiYeuCau(requestType, requestData = {}) {
  return new Promise((resolve, reject) => {
    if (!daDinhDanh || !ws) return reject(new Error("Chưa kết nối OBS"));
    const requestId = "fx-" + ++seq;
    const hen = setTimeout(() => {
      dangCho.delete(requestId);
      reject(new Error("OBS không trả lời"));
    }, HET_GIO_YEU_CAU);
    dangCho.set(requestId, { resolve, reject, hen });
    try {
      ws.send(JSON.stringify({ op: 6, d: { requestType, requestId, requestData } }));
    } catch (err) {
      clearTimeout(hen);
      dangCho.delete(requestId);
      reject(err);
    }
  });
}

// Gửi "bắn rồi quên" cho các lệnh đẩy 60 lần/giây (tham số filter, rung camera):
// chờ trả lời từng gói chỉ làm đầy bảng dangCho mà không ai đọc kết quả.
function guiNhanh(requestType, requestData = {}) {
  if (!daDinhDanh || !ws) return false;
  try {
    ws.send(JSON.stringify({ op: 6, d: { requestType, requestId: "nhanh-" + ++seq, requestData } }));
    return true;
  } catch {
    return false;
  }
}

// RequestBatch: executionType 1 = SerialFrame — mỗi lệnh chạy ở một khung hình,
// lệnh Sleep {sleepFrames} chờ đúng số khung. 0 = SerialRealtime (Sleep theo ms).
function guiDon(requests, executionType = 0) {
  return new Promise((resolve, reject) => {
    if (!daDinhDanh || !ws) return reject(new Error("Chưa kết nối OBS"));
    const requestId = "don-" + ++seq;
    const hen = setTimeout(() => {
      dangCho.delete(requestId);
      reject(new Error("OBS không trả lời"));
    }, HET_GIO_YEU_CAU * 2);
    dangCho.set(requestId, { resolve, reject, hen });
    ws.send(JSON.stringify({ op: 8, d: { requestId, haltOnFailure: false, executionType, requests } }));
  });
}

// ---------------------------------------------------------------------------
// Việc của FX Studio
// ---------------------------------------------------------------------------

// Cảnh đang phát. OBS đang đứng ở cảnh của FX (cảnh mồi / cảnh chờ — lồng cảnh chính bên trong)
// thì trả cảnh chính: hiệu ứng, chèn nguồn, tìm camera đều phải làm trên cảnh chính (kich-hoat.js).
let doiCanh = (ten) => ten;
function datDoiCanh(fn) {
  doiCanh = fn;
}
async function canhDangPhat() {
  const d = await guiYeuCau("GetCurrentProgramScene");
  return doiCanh(d.currentProgramSceneName || d.sceneName);
}

async function danhSachNguonTrongCanh(canh) {
  const d = await guiYeuCau("GetSceneItemList", { sceneName: canh });
  return (d.sceneItems || [])
    .map((x) => ({ id: x.sceneItemId, ten: x.sourceName, loai: x.inputKind || (x.isGroup ? "group" : "scene"), bat: x.sceneItemEnabled }))
    .reverse(); // OBS trả ngược thứ tự hiện trong giao diện
}

// Danh sách loại filter OBS đang có (nhớ tạm 30 giây — gọi mỗi lượt chạy cho rẻ).
let khoLoai = { luc: 0, ds: null };
khiNoi.push(() => (khoLoai = { luc: 0, ds: null })); // OBS vừa mở lại (có thể có plugin mới) → hỏi lại
async function coLoaiFilter(loai) {
  if (!khoLoai.ds || Date.now() - khoLoai.luc > 30_000) {
    try {
      khoLoai = { luc: Date.now(), ds: (await guiYeuCau("GetSourceFilterKindList")).sourceFilterKinds || [] };
    } catch {
      // Không hỏi được (OBS cũ không có lệnh này / vừa rớt kết nối): KHÔNG kết luận — trả null.
      // (Trước 10-11 trả true → màn cài plugin báo "đã nạp" trong khi chưa biết gì.)
      return null;
    }
  }
  return khoLoai.ds.includes(loai);
}

async function coShaderFilter() {
  try {
    const d = await guiYeuCau("GetSourceFilterKindList");
    return (d.sourceFilterKinds || []).includes("shader_filter");
  } catch {
    return null; // OBS cũ không có lệnh này — không kết luận được
  }
}

async function chupCanh(canh, rong = 540) {
  const d = await guiYeuCau("GetSourceScreenshot", { sourceName: canh, imageFormat: "jpg", imageWidth: rong, imageCompressionQuality: 70 });
  return d.imageData;
}

async function layTransform(canh, ten) {
  const { sceneItemId } = await guiYeuCau("GetSceneItemId", { sceneName: canh, sourceName: ten });
  const { sceneItemTransform } = await guiYeuCau("GetSceneItemTransform", { sceneName: canh, sceneItemId });
  return { id: sceneItemId, t: sceneItemTransform };
}

async function kichThuocManHinh() {
  const vs = await guiYeuCau("GetVideoSettings");
  return { W: Number(vs.baseWidth) || 1080, H: Number(vs.baseHeight) || 1920, fps: (vs.fpsNumerator || 30) / (vs.fpsDenominator || 1) };
}

// Có filter tên này trên nguồn chưa — chưa thì tạo (tắt sẵn), có rồi thì cập nhật cài đặt.
async function damBaoFilter(nguon, ten, loai, caiDatFilter) {
  try {
    await guiYeuCau("GetSourceFilter", { sourceName: nguon, filterName: ten });
    await guiYeuCau("SetSourceFilterSettings", { sourceName: nguon, filterName: ten, filterSettings: caiDatFilter, overlay: true });
  } catch (err) {
    if (err.ma !== 600) throw err; // 600 = ResourceNotFound → chưa có, tạo mới
    await guiYeuCau("CreateSourceFilter", { sourceName: nguon, filterName: ten, filterKind: loai, filterSettings: caiDatFilter });
    await guiYeuCau("SetSourceFilterEnabled", { sourceName: nguon, filterName: ten, filterEnabled: false });
  }
}

// Chèn lớp phủ FX vào cảnh đang phát (giống nút "Chèn vào OBS" của GumballZ Live).
async function chenNguonBrowser({ url, ten, xuongDuoi = false }) {
  const canh = await canhDangPhat();
  const { W, H } = await kichThuocManHinh();
  const caiDatNguon = { url, width: W, height: H, shutdown: false, restart_when_active: false, reroute_audio: true };
  const coSan = await guiYeuCau("GetInputSettings", { inputName: ten }).then(() => true, () => false);
  let id;
  if (coSan) {
    await guiYeuCau("SetInputSettings", { inputName: ten, inputSettings: caiDatNguon, overlay: true });
    id = await guiYeuCau("GetSceneItemId", { sceneName: canh, sourceName: ten }).then((d) => d.sceneItemId, () => null);
    if (id == null) id = (await guiYeuCau("CreateSceneItem", { sceneName: canh, sourceName: ten, sceneItemEnabled: true })).sceneItemId;
    await guiYeuCau("PressInputPropertiesButton", { inputName: ten, propertyName: "refreshnocache" }).catch(() => {});
  } else {
    id = (await guiYeuCau("CreateInput", { sceneName: canh, inputName: ten, inputKind: "browser_source", inputSettings: caiDatNguon, sceneItemEnabled: true })).sceneItemId;
  }
  await guiYeuCau("SetSceneItemEnabled", { sceneName: canh, sceneItemId: id, sceneItemEnabled: true }).catch(() => {});
  await guiYeuCau("SetSceneItemTransform", {
    sceneName: canh,
    sceneItemId: id,
    sceneItemTransform: { positionX: 0, positionY: 0, rotation: 0, alignment: 5, boundsType: "OBS_BOUNDS_STRETCH", boundsAlignment: 0, boundsWidth: W, boundsHeight: H },
  });
  const ds = await guiYeuCau("GetSceneItemList", { sceneName: canh }).catch(() => null);
  // Lớp phủ lên trên cùng; nguồn "camera" thử thì xuống dưới cùng.
  if (ds?.sceneItems?.length) await guiYeuCau("SetSceneItemIndex", { sceneName: canh, sceneItemId: id, sceneItemIndex: xuongDuoi ? 0 : ds.sceneItems.length - 1 }).catch(() => {});
  return { canh, ten, W, H, capNhat: coSan };
}

// Nguồn `ten` có HIỆN trong cảnh `canh` không — kể cả nằm trong cảnh con hay nhóm. BA trạng thái (soát 28-11):
//   true  = có (tầng trên cùng: có là đủ, kể cả người dùng tự tắt mắt — tôn trọng ý họ; tầng con: phải đang hiện);
//   false = chắc chắn không có;
//   null  = KHÔNG CHẮC (OBS lỗi / quá giờ, lồng quá 3 tầng) → bên gọi KHÔNG thêm gì (thêm nhầm = lớp phủ đôi).
// Mục cảnh con / nhóm đang tắt thì bỏ qua cả nhánh (những gì bên trong không lên hình). Chống vòng: theo nhánh đang đi.
async function coTrongCanh(gui, canh, ten, tang = 0, dangDi = new Set()) {
  if (tang > 3) return null;
  if (dangDi.has(canh)) return false;
  dangDi.add(canh);
  try {
    let ds;
    try {
      ds = (await gui("GetSceneItemList", { sceneName: canh }))?.sceneItems || [];
    } catch {
      return null;
    }
    if (ds.some((x) => x.sourceName === ten && (tang === 0 || x.sceneItemEnabled !== false))) return true;
    let khongChac = false;
    const xetCanhCon = async (ten2, tang2) => {
      const r = await coTrongCanh(gui, ten2, ten, tang2, dangDi);
      if (r === null) khongChac = true;
      return r === true;
    };
    for (const x of ds) {
      if (x.sceneItemEnabled === false) continue;
      if (x.isGroup) {
        let g;
        try {
          g = (await gui("GetGroupSceneItemList", { sceneName: x.sourceName }))?.sceneItems || [];
        } catch {
          khongChac = true;
          continue;
        }
        if (g.some((y) => y.sourceName === ten && y.sceneItemEnabled !== false)) return true;
        for (const y of g) {
          if (y.sceneItemEnabled === false || y.isGroup || y.sourceType !== "OBS_SOURCE_TYPE_SCENE") continue;
          if (await xetCanhCon(y.sourceName, tang + 2)) return true;
        }
      } else if (x.sourceType === "OBS_SOURCE_TYPE_SCENE") {
        if (await xetCanhCon(x.sourceName, tang + 1)) return true;
      }
    }
    return khongChac ? null : false;
  } finally {
    dangDi.delete(canh);
  }
}

// (28-11-2026, gọi từ damBaoLop ở index.js; `gui` = guiYeuCau — truyền vào để tools/ thử được với OBS giả.)
// Đưa một nguồn ĐÃ CÓ trong OBS vào cảnh `canh` (phủ kín khung hình; lớp phủ lên trên cùng, lớp sau xuống dưới cùng —
// xepLopSau xếp lại ngay dưới camera). Không đụng thiết lập nguồn → không nạp lại trang lớp phủ.
// Kiểm lại NGAY trước khi tạo: lượt khác (Chạy thử cắt ngang chạy song song) vừa thêm rồi thì thôi — khỏi lớp phủ đôi.
// Trả true nếu đã thêm.
async function themNguonCoSan(gui, canh, ten, xuongDuoi) {
  const daCo = await gui("GetSceneItemId", { sceneName: canh, sourceName: ten }).then((d) => d?.sceneItemId != null, () => false);
  if (daCo) return false;
  const v = await gui("GetVideoSettings");
  const W = v.baseWidth || 1920;
  const H = v.baseHeight || 1080;
  const id = (await gui("CreateSceneItem", { sceneName: canh, sourceName: ten, sceneItemEnabled: true })).sceneItemId;
  await gui("SetSceneItemTransform", {
    sceneName: canh,
    sceneItemId: id,
    sceneItemTransform: { positionX: 0, positionY: 0, rotation: 0, alignment: 5, boundsType: "OBS_BOUNDS_STRETCH", boundsAlignment: 0, boundsWidth: W, boundsHeight: H },
  }).catch(() => {});
  const ds = (await gui("GetSceneItemList", { sceneName: canh }).catch(() => null))?.sceneItems || [];
  if (ds.length) await gui("SetSceneItemIndex", { sceneName: canh, sceneItemId: id, sceneItemIndex: xuongDuoi ? 0 : ds.length - 1 }).catch(() => {});
  console.log(`[lop] đã thêm "${ten}" (nguồn có sẵn) vào cảnh "${canh}"`);
  return true;
}

module.exports = {
  coTrongCanh,
  themNguonCoSan,
  datIo,
  khiNoiDuoc,
  khiCoSuKien,
  khoiDong,
  ngat,
  doc,
  daNoi,
  docCauHinhAnToan,
  luuCauHinh,
  guiYeuCau,
  guiNhanh,
  guiDon,
  canhDangPhat,
  datDoiCanh,
  danhSachNguonTrongCanh,
  coShaderFilter,
  coLoaiFilter,
  chupCanh,
  layTransform,
  kichThuocManHinh,
  damBaoFilter,
  chenNguonBrowser,
};
