// Điều khiển OBS qua obs-websocket (bản giao thức v5, tức OBS 28 trở lên —
// plugin đã nằm sẵn trong OBS, chỉ cần vào Tools → WebSocket Server Settings mà
// bật lên).
//
// Vì sao tự viết thay vì kéo thư viện obs-websocket-js về: cả giao thức chỉ có
// ba bước bắt tay và hai kiểu gói tin, mà app này đóng gói bằng electron-builder
// nên mỗi dependency mới là thêm một thứ phải theo dõi phiên bản và một thứ có
// thể làm hỏng bản dựng. Node 22 đã có sẵn `WebSocket` toàn cục.
//
// Nguyên tắc quan trọng nhất: KHÔNG BAO GIỜ làm chết buổi live. OBS chưa bật
// WebSocket, sai mật khẩu, hay người dùng tắt OBS giữa chừng — tất cả chỉ là
// "chưa nối được", ghi lại rồi thử lại sau, tuyệt đối không ném lỗi lên đường
// xử lý sự kiện TikTok.
const crypto = require("node:crypto");
const { settings } = require("./models");

const MAC_DINH_URL = "ws://127.0.0.1:4455";

// Nối lại theo bậc thang: 3s, rồi 6s, rồi 12s, trần 30s. OBS thường chưa chạy
// lúc app mở lên, nên lần thử đầu gần như luôn trượt — nhưng thử lại mỗi giây
// thì vừa vô ích vừa làm bẩn nhật ký.
const CHO_NOI_LAI = [3000, 6000, 12000, 30000];

// Để trống (0 giây) thì dùng con số này. Mười giây: đủ để người xem kịp nhận ra
// cảnh vừa đổi, đủ ngắn để buổi live quay lại nhịp cũ mà không ai phải bấm gì.
//
// Trước 24-09-2026 số 0 có nghĩa "ở lại cảnh đó luôn". Đổi theo yêu cầu của
// chủ: một cảnh ở lại vĩnh viễn mà không ai để ý là cách nhanh nhất để cả buổi
// live chạy sai cảnh — còn muốn ở lại lâu thì gõ hẳn một con số lớn.
const GIAY_MAC_DINH = 10;
const HET_GIO_YEU_CAU = 5000;

let io = null;
let ws = null;
let daDinhDanh = false;
let soLanHong = 0;
let henNoiLai = null;
let seq = 0;
const dangCho = new Map(); // requestId -> { resolve, reject, hen }

// Cảnh phải quay về sau khi một luật chuyển cảnh tạm thời, và hẹn giờ của nó.
let canhVe = null;
let henVe = null;
let henVeLuc = 0;

const trangThai = {
  bat: false,
  noi: false,
  loi: null,
  canhHienTai: null,
  danhSach: [],
};

function datIo(x) {
  io = x;
}

// Việc cần làm mỗi lần vào được OBS (bắt tay xong, không phải lúc mở ổ cắm).
// Mỗi lần nối lại cũng gọi — người đăng ký tự lo chuyện chỉ làm khi cần.
const khiNoi = [];
function khiNoiDuoc(fn) {
  khiNoi.push(fn);
}

function phatTrangThai() {
  io?.emit("obs-state", doc());
}

function doc() {
  return { ...trangThai, danhSach: [...trangThai.danhSach] };
}

function docCauHinh() {
  return {
    url: settings.get("obs_url") || MAC_DINH_URL,
    matKhau: settings.get("obs_mat_khau") || "",
    bat: settings.get("obs_bat") === "1",
  };
}

function luuCauHinh({ url, matKhau, bat }) {
  if (url !== undefined) settings.set("obs_url", String(url || "").trim() || MAC_DINH_URL);
  if (matKhau !== undefined) settings.set("obs_mat_khau", String(matKhau || ""));
  if (bat !== undefined) settings.set("obs_bat", bat ? "1" : "0");
  // Đổi cấu hình là nối lại từ đầu: giữ kết nối cũ sau khi người dùng vừa sửa
  // địa chỉ hay mật khẩu chỉ làm họ tưởng cái mới đang chạy.
  ngat();
  khoiDong();
  return docCauHinh();
}

// ---------------------------------------------------------------------------
// Kết nối
// ---------------------------------------------------------------------------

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
  trangThai.canhHienTai = null;
  trangThai.danhSach = [];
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
    // Chưa vội mừng: mở được ổ cắm không có nghĩa là đã vào được OBS. Phải chờ
    // bắt tay xong (op 2) mới tính là nối.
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

  ws.onerror = () => {
    // Chi tiết lỗi của WebSocket trong Node gần như luôn rỗng; thông báo hữu ích
    // được dựng ở onclose theo việc đã bắt tay được hay chưa.
  };

  ws.onclose = () => {
    const daTungVao = daDinhDanh;
    daDinhDanh = false;
    trangThai.noi = false;
    trangThai.canhHienTai = null;
    if (!trangThai.loi) {
      trangThai.loi = daTungVao
        ? "Mất kết nối OBS — đang thử nối lại."
        : "Chưa nối được tới OBS. Kiểm tra OBS đã bật WebSocket Server chưa.";
    }
    phatTrangThai();
    henThuLai();
  };
}

function nhanGoi(goi, ch) {
  // op 0 Hello · 2 Identified · 5 Event · 7 RequestResponse
  if (goi.op === 0) {
    const d = { rpcVersion: 1, eventSubscriptions: 4 /* Scenes */ };
    const xacThuc = goi.d?.authentication;
    if (xacThuc) {
      if (!ch.matKhau) {
        trangThai.loi = "OBS đang bật mật khẩu WebSocket mà ở đây chưa nhập.";
        phatTrangThai();
        try {
          ws.close();
        } catch {}
        return;
      }
      const buoc1 = crypto
        .createHash("sha256")
        .update(ch.matKhau + xacThuc.salt)
        .digest("base64");
      d.authentication = crypto
        .createHash("sha256")
        .update(buoc1 + xacThuc.challenge)
        .digest("base64");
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
    docDanhSachCanh();
    for (const fn of khiNoi) {
      try {
        fn();
      } catch {
        // Việc của người khác hỏng thì không được làm hỏng kết nối OBS.
      }
    }
    return;
  }

  if (goi.op === 5) {
    const ten = goi.d?.eventType;
    if (ten === "CurrentProgramSceneChanged") {
      const cu = trangThai.canhHienTai;
      trangThai.canhHienTai = goi.d?.eventData?.sceneName || null;
      phatTrangThai();
      for (const fn of ngheDoiCanh) {
        try {
          fn(trangThai.canhHienTai, cu);
        } catch {}
      }
    } else if (ten === "SceneListChanged" || ten === "SceneCreated" || ten === "SceneRemoved") {
      docDanhSachCanh();
    }
    return;
  }

  if (goi.op === 7) {
    const cho = dangCho.get(goi.d?.requestId);
    if (!cho) return;
    clearTimeout(cho.hen);
    dangCho.delete(goi.d.requestId);
    if (goi.d?.requestStatus?.result) cho.resolve(goi.d.responseData || {});
    else cho.reject(new Error(goi.d?.requestStatus?.comment || "OBS từ chối yêu cầu"));
  }
}

function guiYeuCau(requestType, requestData = {}) {
  return new Promise((resolve, reject) => {
    if (!daDinhDanh || !ws) return reject(new Error("Chưa kết nối OBS"));
    const requestId = "gumballz-" + ++seq;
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

async function docDanhSachCanh() {
  try {
    const d = await guiYeuCau("GetSceneList");
    // OBS trả danh sách theo thứ tự NGƯỢC với thứ tự hiện trong giao diện.
    trangThai.danhSach = (d.scenes || [])
      .map((c) => c.sceneName)
      .filter(Boolean)
      .reverse();
    trangThai.canhHienTai = d.currentProgramSceneName || null;
    phatTrangThai();
  } catch {
    // Không đọc được thì để danh sách rỗng; giao diện vẫn cho gõ tay tên cảnh.
  }
}

// ---------------------------------------------------------------------------
// Việc mà luật kích hoạt sai bảo
// ---------------------------------------------------------------------------

// Chuyển sang một cảnh, và (nếu có thời lượng) quay về cảnh cũ sau ngần ấy giây.
//
// `canhVe` được ghi ở lần chuyển ĐẦU TIÊN và giữ nguyên cho tới lúc quay về:
// hai món quà liền nhau cùng chuyển cảnh thì cái sau chỉ gia hạn thời gian, chứ
// không biến "cảnh tạm" của cái trước thành cảnh để quay về — nếu không, OBS sẽ
// mắc kẹt ở cảnh tạm sau khi mọi thứ lắng xuống.
//
// Lặp theo combo (08-11-2026): `lan` nhân thời gian giữ cảnh. `noiTiep` (combo
// lên thêm giữa chuỗi, OBS vẫn đang ở đúng cảnh này) thì CỘNG vào giờ quay về
// đang hẹn thay vì đặt lại từ bây giờ — tặng thêm 3 cái là ở lại thêm 3 lượt.
// `tran` chặn tổng thời gian còn lại ở mức tran × số giây một lượt.
async function chuyenCanh(ten, giay = 0, { lan = 1, noiTiep = false, tran = 0, motLan = false } = {}) {
  if (!ten) throw new Error("Chưa chọn cảnh");
  if (!motLan && laCanhMoiFx(ten)) return chuyenCanhFx(ten, giay, lan, tran);
  const truoc = trangThai.canhHienTai;
  const dangOCanh = Boolean(henVe) && truoc === ten;
  if (!(noiTiep && dangOCanh)) {
    await guiYeuCau("SetCurrentProgramScene", { sceneName: ten });
    trangThai.canhHienTai = ten;
    phatTrangThai();
  }

  // Không đặt số nào (0) thì lấy mặc định, chứ không ở lại vĩnh viễn.
  const so = Number(giay);
  const motLuot = Number.isFinite(so) && so > 0 ? so : GIAY_MAC_DINH;
  const soLan = Math.max(1, Number(lan) || 1);
  const bayGio = Date.now();
  let hetLuc = bayGio + motLuot * soLan * 1000;
  if (noiTiep && dangOCanh && henVeLuc > bayGio) hetLuc = henVeLuc + motLuot * soLan * 1000;
  if (tran > 0) hetLuc = Math.min(hetLuc, bayGio + motLuot * tran * 1000);

  if (!henVe && truoc && truoc !== ten) canhVe = truoc;
  clearTimeout(henVe);
  henVeLuc = hetLuc;
  henVe = setTimeout(() => {
    henVe = null;
    henVeLuc = 0;
    const ve = canhVe;
    canhVe = null;
    if (!ve) return;
    // Trong lúc chờ đã có nơi khác chuyển sang cảnh KHÁC (trò chơi đếm giờ giữ cảnh, người dùng tự chuyển…)
    // thì để yên — trước đây giật về cảnh cũ làm trò chơi mất cảnh (24-11-2026). Cảnh FX của Studio tự đổi
    // tên "FX · " ⇄ "FX ⇄ " nên vẫn tính là đang ở cảnh mình chuyển tới.
    const hien = String(trangThai.canhHienTai || "").normalize("NFC");
    if (hien && hien !== String(ten).normalize("NFC") && !/^FX (·|⇄)/.test(hien)) return;
    guiYeuCau("SetCurrentProgramScene", { sceneName: ve }).catch(() => {});
  }, Math.max(0, hetLuc - bayGio));
}

// Cảnh mồi của GumballZ FX Studio ("FX · <bộ>", 09-11-2026): mỗi lần chuyển vào là FX Studio chạy
// bộ hiệu ứng một lượt (FX Studio đổi tên cảnh mồi ⇄ cảnh dự phòng ngay sau đó, nên lần chuyển
// sau vẫn là một lần đổi cảnh thật). Combo ×n thì phải chuyển ĐỦ n lần — giữ cảnh lâu hơn như
// cảnh thường thì FX Studio chỉ thấy một lần. Mọi lần chuyển vào cảnh FX đi qua MỘT hàng, cách
// nhau KHOANG_FX_MS: OBS cần ~70ms (Fade 50ms FX Studio gắn) mới chuyển xong, lệnh chen giữa chừng
// bị OBS bỏ — đo trên OBS 33: nhịp ≥ 0,1s đủ lượt. Giờ quay về cảnh cũ vẫn hẹn (tính từ lần cuối)
// làm lưới an toàn khi FX Studio không chạy.
const TIEN_TO_FX = "FX · ";
const KHOANG_FX_MS = 150;
let hangFx = Promise.resolve();
function laCanhMoiFx(ten) {
  return String(ten || "").normalize("NFC").startsWith(TIEN_TO_FX);
}
// Tự sửa cảnh FX thiếu (27-11-2026): khách quay video "lên quà không chạy" — luật lưu lúc GumballZ Live không dò kịp
// GumballZ Studio (máy đang live quá tải, quá thời gian chờ) nên cảnh "FX · <bộ>" CHƯA BAO GIỜ được tạo trong OBS; lên quà
// thì chuyển tới cảnh không có → OBS báo lỗi, trước đây NUỐT im lặng. Nay lượt đầu hỏng → nhờ Studio tạo cảnh
// (routes/studio-fx.js gắn hàm này) rồi chuyển lại; vẫn hỏng thì báo lên mọi trang (sự kiện "canh-bao-app").
let tuSuaCanhFx = null;
function datTuSuaCanhFx(fn) {
  tuSuaCanhFx = typeof fn === "function" ? fn : null;
}
const daBaoCanhFx = new Map(); // tên cảnh → lúc báo gần nhất (không báo dồn mỗi lượt combo)
function baoCanhFx(ten, chu) {
  const bayGio = Date.now();
  if (bayGio - (daBaoCanhFx.get(ten) || 0) < 60_000) return;
  daBaoCanhFx.set(ten, bayGio);
  console.warn("[obs] cảnh FX:", ten, "—", chu);
  io?.emit("canh-bao-app", { chu, loai: "canh-fx", canh: ten });
}
function chuyenCanhFx(ten, giay, lan, tran) {
  const n = Math.max(1, Math.min(tran > 0 ? tran : 100, Math.round(Number(lan)) || 1));
  const viec = hangFx.then(async () => {
    for (let i = 0; i < n; i++) {
      let hong = null;
      await chuyenCanh(ten, giay, { motLan: true }).catch((e) => (hong = e));
      if (hong && i === 0) {
        let kq = null;
        try {
          kq = tuSuaCanhFx ? await tuSuaCanhFx(ten) : null;
        } catch (e) {
          kq = { ok: false, chu: e?.message || String(e) };
        }
        if (kq?.ok) {
          hong = null;
          await chuyenCanh(ten, giay, { motLan: true }).catch((e) => (hong = e));
        }
        if (hong) {
          baoCanhFx(ten, kq?.chu || `Quà vừa tới nhưng OBS không chuyển được sang cảnh “${ten}” (${hong?.message || "lỗi OBS"}). Mở GumballZ FX Studio, bấm “Thêm vào OBS” cho bộ này.`);
          return; // cảnh không dùng được: khỏi thử n lượt combo
        }
      }
      await new Promise((r) => setTimeout(r, KHOANG_FX_MS));
    }
  });
  hangFx = viec.catch(() => {});
  return viec;
}

// ---------------------------------------------------------------------------
// Chèn nhanh một nguồn Browser vào OBS (04-11-2026, chủ)
// ---------------------------------------------------------------------------
//
// Nút "Chèn vào OBS" cạnh mọi ô URL OBS (public/shared/chen-obs.js): tạo nguồn
// Browser tên "GumballZ <tính năng>" trong cảnh ĐANG PHÁT, 1080×1920, kéo phủ kín
// màn hình và đặt lên trên cùng. Đã có nguồn trùng tên (bấm lần hai, hay đã chèn
// ở cảnh khác) thì cập nhật URL / cỡ và thêm vào cảnh này, không tạo bản thứ hai.
// Chưa bật nối OBS thì bật luôn (địa chỉ mặc định) rồi chờ vài giây.
const CHO_NOI_CHEN_MS = 4000;
function choNoi(ms) {
  return new Promise((resolve) => {
    const het = Date.now() + ms;
    const xem = () => (daDinhDanh || Date.now() > het ? resolve(daDinhDanh) : setTimeout(xem, 150));
    xem();
  });
}
async function chenNguon({ url, ten }) {
  if (!docCauHinh().bat) luuCauHinh({ bat: true });
  else if (!daDinhDanh && !ws) { soLanHong = 0; noi(); }
  if (!(await choNoi(CHO_NOI_CHEN_MS))) {
    throw Object.assign(new Error(trangThai.loi || "Chưa nối được tới OBS."), { status: 409, canCaiDat: true });
  }
  const hien = await guiYeuCau("GetCurrentProgramScene");
  const canh = hien.currentProgramSceneName || hien.sceneName;
  if (!canh) throw Object.assign(new Error("OBS chưa có cảnh nào đang phát."), { status: 409 });
  const vs = await guiYeuCau("GetVideoSettings").catch(() => ({}));
  const W = Number(vs.baseWidth) || 1080;
  const H = Number(vs.baseHeight) || 1920;
  // Màn dọc (TikTok): nguồn 1080×1920 như chủ chốt. Màn ngang: nguồn đúng cỡ màn — kéo 9:16 ra 16:9 là méo hình.
  const [w, h] = H >= W ? [1080, 1920] : [W, H];
  const caiDat = { url, width: w, height: h, shutdown: false, restart_when_active: false, reroute_audio: false };
  const coSan = await guiYeuCau("GetInputSettings", { inputName: ten }).then(() => true, () => false);
  let id;
  if (coSan) {
    await guiYeuCau("SetInputSettings", { inputName: ten, inputSettings: caiDat, overlay: true });
    id = await guiYeuCau("GetSceneItemId", { sceneName: canh, sourceName: ten }).then((d) => d.sceneItemId, () => null);
    if (id == null) id = (await guiYeuCau("CreateSceneItem", { sceneName: canh, sourceName: ten, sceneItemEnabled: true })).sceneItemId;
    await guiYeuCau("PressInputPropertiesButton", { inputName: ten, propertyName: "refreshnocache" }).catch(() => {});
  } else {
    id = (await guiYeuCau("CreateInput", { sceneName: canh, inputName: ten, inputKind: "browser_source", inputSettings: caiDat, sceneItemEnabled: true })).sceneItemId;
  }
  await guiYeuCau("SetSceneItemEnabled", { sceneName: canh, sceneItemId: id, sceneItemEnabled: true }).catch(() => {});
  await guiYeuCau("SetSceneItemTransform", {
    sceneName: canh,
    sceneItemId: id,
    // alignment 5 = trên-trái; bounds kéo đúng khung màn hình.
    sceneItemTransform: { positionX: 0, positionY: 0, rotation: 0, alignment: 5, boundsType: "OBS_BOUNDS_STRETCH", boundsAlignment: 0, boundsWidth: W, boundsHeight: H, cropLeft: 0, cropRight: 0, cropTop: 0, cropBottom: 0 },
  });
  // Lên trên cùng: lớp phủ nằm dưới camera là như không có.
  const ds = await guiYeuCau("GetSceneItemList", { sceneName: canh }).catch(() => null);
  if (ds?.sceneItems?.length) await guiYeuCau("SetSceneItemIndex", { sceneName: canh, sceneItemId: id, sceneItemIndex: ds.sceneItems.length - 1 }).catch(() => {});
  return { canh, ten, rong: w, cao: h, manRong: W, manCao: H, capNhat: coSan };
}

// Nghe cảnh đang phát đổi (24-11-2026, trò chơi đếm giờ giữ lại cảnh sau hiệu ứng FX): fn(moi, cu).
const ngheDoiCanh = [];
function khiDoiCanh(fn) {
  ngheDoiCanh.push(fn);
}

module.exports = {
  datTuSuaCanhFx,
  khiDoiCanh,
  chenNguon,
  datIo,
  khiNoiDuoc,
  khoiDong,
  ngat,
  doc,
  docCauHinh,
  luuCauHinh,
  docDanhSachCanh,
  chuyenCanh,
  guiYeuCau,
};
