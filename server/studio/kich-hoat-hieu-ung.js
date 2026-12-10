// Cửa kích hoạt — để PHẦN MỀM KHÁC (TikFinity, Streamer.bot, Stream Deck, GumballZ Live…) chạy
// được bộ hiệu ứng theo đúng thói quen sẵn có của họ:
//
//   1. Chuyển cảnh   — chuyển sang cảnh mồi "FX · <tên bộ>" → chạy hiệu ứng; combo thì mỗi lần
//                      chuyển là một lượt (xem "Combo qua cửa chuyển cảnh" bên dưới), hết combo
//                      tự về cảnh chính. Cảnh mồi lồng cảnh chính nên người xem thấy y hệt.
//   2. Bật nguồn     — bật nguồn ẩn "FX ⚡ <tên bộ>" trong cảnh chính → chạy hiệu ứng, app tự
//                      tắt nguồn lại để lần sau bật tiếp được. Êm hơn chuyển cảnh.
//   3. Gọi link      — GET http://127.0.0.1:<cổng Live>/chay/<id-bộ> (ô "Webhook / HTTP request").
//   4. Nút trong Studio / GumballZ Live gọi POST /api/chay.
//
// Cả bốn cửa đều đi qua hàng đợi + chặn lặp của đồng hồ chủ (dong-thoi-gian.js).
const obs = require("./obs");
const { laCanhTroChoi, canhLongBenTrong } = require("./canh-tro-choi");

const TIEN_TO_CANH = "FX · ";
const TIEN_TO_NGUON = "FX ⚡ ";

let docDsBo = () => []; // [{ id, ten }]
let chayBo = async () => {};
let canhChinh = null; // cảnh "thật" gần nhất (không phải cảnh mồi)
const nhatKy = []; // 30 lần kích hoạt gần nhất, để Studio hiện cho người dùng xem

const chuan = (x) => String(x || "").normalize("NFC").trim().toLowerCase();

// "FX · Dép bay sưng má" → bộ có tên đó (hoặc id đó).
function timBo(tenSauTienTo) {
  const k = chuan(tenSauTienTo);
  return docDsBo().find((b) => chuan(b.ten) === k || chuan(b.id) === k) || null;
}

function ghiNhatKy(cua, ten, ketQua) {
  nhatKy.unshift({ luc: new Date().toISOString(), cua, ten, ketQua });
  nhatKy.length = Math.min(nhatKy.length, 30);
}

async function kichHoat(cua, bo) {
  try {
    const kq = await chayBo(bo.id, "kich-hoat:" + cua);
    ghiNhatKy(cua, bo.ten, kq?.boQua ? "bỏ qua: " + kq.boQua : kq?.xepHang ? `xếp hàng #${kq.xepHang}` : "chạy");
    return kq;
  } catch (err) {
    ghiNhatKy(cua, bo.ten, "lỗi: " + err.message);
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Combo qua cửa chuyển cảnh (09-11-2026)
// ---------------------------------------------------------------------------
// App khác (TikFinity, GumballZ Live…) chỉ biết "chuyển sang cảnh FX · <bộ>", lên combo thì chuyển
// liên tục. Đo trên OBS 33 của chủ:
//   • Fade 1 giây: OBS chỉ báo CurrentProgramSceneChanged khi Fade CHẠY XONG; lần chuyển tới giữa
//     chừng bị nuốt — 5 lần cách 0,3s → 0 lượt, OBS đứng luôn ở cảnh mồi (lần sau = "không đổi").
//   • Gắn kiểu CẮT cho cảnh mồi: bị bắn dồn (< 0,15s/lần) là OBS KẸT, không chuyển cảnh được nữa
//     → TUYỆT ĐỐI không dùng. Fade 50ms: 7/8 lần ở nhịp 0,1s, không kẹt.
//   • Hai cú chuyển chồng nhau (lệnh mới tới trước SceneTransitionEnded) thì cú sau bị nuốt.
// Nên:
//   1. Cảnh của FX gắn chuyển cảnh riêng Fade 50ms → đổi gần như ngay, báo ngay.
//   2. Mỗi bộ có HAI cảnh mồi giống hệt nhau: "FX · <bộ>" và dự phòng "FX ⇄ <bộ>". App chuyển vào
//      "FX · <bộ>" → FX Studio ĐỔI TÊN hai cảnh cho nhau (không chuyển cảnh gì cả). Lần combo kế tiếp
//      app chuyển vào "FX · <bộ>" — giờ là cảnh kia, khác cảnh đang phát → đổi cảnh thật, đếm được.
//      Trong cả chuỗi combo FX Studio không tự chuyển cảnh lần nào nên không chồng lên app.
//   3. Yên VE_SAU_MS mới về cảnh chính (gắn tạm Fade 50ms cho cảnh chính rồi trả lại như cũ, lưu
//      vào cai-dat để app tắt ngang thì lần sau tự trả). Chờ cú chuyển trước xong hẳn mới chuyển.
// Mọi cảnh mồi đều lồng cảnh chính nên người xem thấy y hệt.
const caiDat = require("./cai-dat");
const TIEN_TO_DU_PHONG = "FX ⇄ ";
const TIEN_TO_TAM = "FX ⇄⇄ ";
const VE_SAU_MS = 1200;
const NHANH_MS = 50; // OBS không nhận dưới 50ms
let tenFade = null; // tên chuyển cảnh kiểu Fade trong OBS này (theo ngôn ngữ)
const daGanNhanh = new Set();
let henVe = null;

const laCanhFx = (ten) => {
  const t = String(ten || "").normalize("NFC");
  return t.startsWith(TIEN_TO_CANH) || t.startsWith(TIEN_TO_DU_PHONG) || t === "FX ↩ Chờ";
};

// Đang có cú chuyển cảnh chưa xong hẳn (giữa SceneTransitionStarted và SceneTransitionEnded).
let dangChuyen = false;
let choXong = [];
const ngu = (ms) => new Promise((r) => setTimeout(r, ms));
function choChuyenXong(toiDa = 1500) {
  if (!dangChuyen) return Promise.resolve();
  return new Promise((ok) => {
    const f = () => {
      clearTimeout(h);
      ok();
    };
    const h = setTimeout(() => {
      choXong = choXong.filter((x) => x !== f);
      dangChuyen = false; // không thấy "xong" — coi như xong, đừng chờ mãi
      ok();
    }, toiDa);
    choXong.push(f);
  });
}

async function layTenFade() {
  if (tenFade) return tenFade;
  const ds = (await obs.guiYeuCau("GetSceneTransitionList")).transitions || [];
  tenFade = ds.find((x) => x.transitionKind === "fade_transition")?.transitionName || null;
  return tenFade;
}
async function ganNhanh(canh) {
  if (daGanNhanh.has(canh)) return;
  const f = await layTenFade();
  if (!f) return;
  await obs.guiYeuCau("SetSceneSceneTransitionOverride", { sceneName: canh, transitionName: f, transitionDuration: NHANH_MS });
  daGanNhanh.add(canh);
}
// Cảnh mồi lồng cảnh chính: tạo nếu chưa có.
async function taoCanhMoi(ten, chinh) {
  const ds = await obs.guiYeuCau("GetSceneItemList", { sceneName: ten }).catch(() => null);
  const co = !!ds;
  if (!co) await obs.guiYeuCau("CreateScene", { sceneName: ten });
  // Cảnh mồi có sẵn mà rỗng (OBS treo/tắt ngang giữa lúc tạo — gặp 23-11) → chèn lại cảnh chính, không thì vào cảnh là màn đen.
  if (!co || !(ds.sceneItems || []).some((x) => x.sourceName === chinh)) {
    await obs.guiYeuCau("CreateSceneItem", { sceneName: ten, sourceName: chinh, sceneItemEnabled: true });
  }
  daGanNhanh.delete(ten);
  await ganNhanh(ten);
  return !co;
}
// Lỡ đứng ở cảnh FX mà chưa biết cảnh chính: cảnh mồi chỉ lồng đúng một cảnh — chính nó.
async function doanCanhChinh(canhFx) {
  const ds = await obs.guiYeuCau("GetSceneItemList", { sceneName: canhFx }).catch(() => null);
  const x = (ds?.sceneItems || []).find((y) => !laCanhFx(y.sourceName));
  return x?.sourceName || null;
}

// Đổi tên: cảnh mồi vừa vào ("FX · X") ⇄ cảnh dự phòng ("FX ⇄ X"). Gửi một lô để hai bên gần như
// cùng lúc — app gửi lệnh chuyển đúng khoảnh khắc giữa hai bước thì chỉ báo "không có cảnh" một lần.
// Combo dồn: mỗi bộ đổi tên LẦN LƯỢT (xếp hàng), và chỉ đổi khi cảnh đang phát đúng là "FX · X" —
// đổi tên lúc cảnh đang phát đã là cảnh dự phòng thì lại đưa "FX · X" lên sóng, lần sau mất.
const chuoiDoiTen = new Map();
function doiTenMoi(tenBo) {
  const p = (chuoiDoiTen.get(tenBo) || Promise.resolve()).catch(() => {}).then(() => doiTenMot(tenBo));
  chuoiDoiTen.set(tenBo, p);
  p.finally(() => chuoiDoiTen.get(tenBo) === p && chuoiDoiTen.delete(tenBo)).catch(() => {});
  return p;
}
async function doiTenMot(tenBo) {
  const a = TIEN_TO_CANH + tenBo, b = TIEN_TO_DU_PHONG + tenBo, t = TIEN_TO_TAM + tenBo;
  const hien = String((await obs.guiYeuCau("GetCurrentProgramScene")).currentProgramSceneName || "").normalize("NFC");
  if (hien !== a.normalize("NFC")) return;
  const coB = await obs.guiYeuCau("GetSceneItemList", { sceneName: b }).then(() => true, () => false);
  if (!coB && canhChinh) await taoCanhMoi(b, canhChinh);
  await obs.guiDon([
    { requestType: "SetSceneName", requestData: { sceneName: a, newSceneName: t } },
    { requestType: "SetSceneName", requestData: { sceneName: b, newSceneName: a } },
    { requestType: "SetSceneName", requestData: { sceneName: t, newSceneName: b } },
  ]);
  // Kiểu chuyển riêng gắn theo cảnh nên đổi tên vẫn giữ.
  daGanNhanh.add(a);
  daGanNhanh.add(b);
}

function henVeCanhChinh() {
  clearTimeout(henVe);
  henVe = setTimeout(() => veCanhChinh().catch((e) => console.warn("[kich-hoat] về cảnh chính:", e.message)), VE_SAU_MS);
}
async function traGhiDeCanhChinh() {
  const g = caiDat.get("fx_ghi_de_canh_chinh", null);
  if (!g) return;
  const tra = { sceneName: g.canh, transitionName: g.ten ?? null };
  // Trả cả thời lượng kể cả khi vốn không có kiểu riêng (tên null) — không thì OBS giữ 50ms của mình.
  if (g.giay >= 50) tra.transitionDuration = g.giay;
  await obs.guiYeuCau("SetSceneSceneTransitionOverride", tra).catch((e) => console.warn("[kich-hoat] trả kiểu chuyển cảnh chính:", e.message));
  caiDat.set("fx_ghi_de_canh_chinh", null);
}
async function veCanhChinh() {
  henVe = null;
  await choChuyenXong();
  const hien = (await obs.guiYeuCau("GetCurrentProgramScene")).currentProgramSceneName;
  if (!laCanhFx(hien) || !canhChinh) return; // người dùng / phần mềm khác đã chuyển đi nơi khác
  const f = await layTenFade();
  if (f) {
    const cu = await obs.guiYeuCau("GetSceneSceneTransitionOverride", { sceneName: canhChinh }).catch(() => ({}));
    caiDat.set("fx_ghi_de_canh_chinh", { canh: canhChinh, ten: cu.transitionName ?? null, giay: cu.transitionDuration ?? null });
    await obs.guiYeuCau("SetSceneSceneTransitionOverride", { sceneName: canhChinh, transitionName: f, transitionDuration: NHANH_MS }).catch(() => {});
  }
  await obs.guiYeuCau("SetCurrentProgramScene", { sceneName: canhChinh }).catch(() => {});
  await ngu(150);
  await choChuyenXong();
  await ngu(100);
  if (f) await traGhiDeCanhChinh().catch(() => {});
}

// Cảnh "đang phát" cho hiệu ứng: đang đứng ở cảnh FX thì là cảnh chính lồng bên trong.
// Cảnh trò chơi ("GumballZ Trò · …", canh-tro-choi.js) cũng lồng cảnh chính: hiệu ứng camera tìm nguồn ở cảnh chính.
function canhThat(ten) {
  return (laCanhFx(ten) || laCanhTroChoi(ten)) && canhChinh ? canhChinh : ten;
}

async function khiSuKien(loai, d) {
  if (loai === "SceneTransitionStarted") {
    dangChuyen = true;
    return;
  }
  if (loai === "SceneTransitionEnded") {
    dangChuyen = false;
    const ds = choXong;
    choXong = [];
    for (const f of ds) f();
    return;
  }
  if (loai === "CurrentProgramSceneChanged") {
    const ten = String(d.sceneName || "").normalize("NFC");
    // GumballZ Live vào cảnh trò chơi: KHÔNG coi là cảnh chính mới, KHÔNG tự về (GumballZ Live tự trả khi hết giờ).
    if (laCanhTroChoi(ten)) {
      if (!canhChinh) canhChinh = await canhLongBenTrong(ten);
      return;
    }
    if (!laCanhFx(ten)) {
      canhChinh = d.sceneName;
      clearTimeout(henVe); // tự về rồi (hoặc người dùng chuyển cảnh) — khỏi hẹn
      henVe = null;
      return;
    }
    if (!canhChinh) canhChinh = await doanCanhChinh(ten);
    henVeCanhChinh();
    if (!ten.startsWith(TIEN_TO_CANH)) return; // cảnh dự phòng / cảnh cũ — chỉ hẹn về
    // Đổi tên ngay để lần combo kế tiếp là một lần đổi cảnh thật; hiệu ứng chạy song song.
    doiTenMoi(ten.slice(TIEN_TO_CANH.length)).catch((e) => console.warn("[kich-hoat] đổi tên cảnh mồi:", e.message));
    const bo = timBo(ten.slice(TIEN_TO_CANH.length));
    if (bo) await kichHoat("chuyển cảnh", bo).catch(() => {});
    else ghiNhatKy("chuyển cảnh", ten, "không có bộ nào tên này");
    return;
  }
  if (loai === "SceneItemEnableStateChanged" && d.sceneItemEnabled) {
    let ten;
    try {
      ten = (await obs.guiYeuCau("GetSceneItemSource", { sceneName: d.sceneName, sceneItemId: d.sceneItemId })).sourceName;
    } catch {
      return;
    }
    ten = String(ten || "").normalize("NFC");
    if (!ten.startsWith(TIEN_TO_NGUON)) return;
    // Tắt lại để lần sau phần mềm kia bật tiếp được.
    setTimeout(() => obs.guiYeuCau("SetSceneItemEnabled", { sceneName: d.sceneName, sceneItemId: d.sceneItemId, sceneItemEnabled: false }).catch(() => {}), 250);
    const bo = timBo(ten.slice(TIEN_TO_NGUON.length));
    if (bo) await kichHoat("bật nguồn", bo).catch(() => {});
    else ghiNhatKy("bật nguồn", ten, "không có bộ nào tên này");
  }
}

async function khiNoi() {
  // OBS mới nối (có thể vừa mở lại): quên mọi thứ đã nhớ về OBS cũ.
  tenFade = null;
  daGanNhanh.clear();
  dangChuyen = false;
  try {
    await traGhiDeCanhChinh(); // lần trước app tắt ngang lúc cảnh chính đang gắn tạm Fade nhanh
    const c = (await obs.guiYeuCau("GetCurrentProgramScene")).currentProgramSceneName;
    if (laCanhTroChoi(c)) canhChinh = canhChinh || (await canhLongBenTrong(c));
    else if (!laCanhFx(c)) canhChinh = c;
    else {
      canhChinh = canhChinh || (await doanCanhChinh(c));
      henVeCanhChinh(); // đứng ở cảnh FX từ trước → đưa về
    }
    const ds = (await obs.guiYeuCau("GetSceneList")).scenes.map((x) => String(x.sceneName).normalize("NFC"));
    // Bản thử sáng 09-11 tạo cảnh "FX ↩ Chờ" gắn kiểu CẮT (làm OBS kẹt khi bị bắn dồn) → dọn.
    if (ds.includes("FX ↩ Chờ") && c !== "FX ↩ Chờ") await obs.guiYeuCau("RemoveScene", { sceneName: "FX ↩ Chờ" }).catch(() => {});
    for (const x of ds) {
      if (!x.startsWith(TIEN_TO_CANH) && !x.startsWith(TIEN_TO_DU_PHONG)) continue;
      // Gắn lại Fade nhanh (đè kiểu CẮT của bản thử sáng 09-11 nếu còn).
      await ganNhanh(x).catch((e) => console.warn("[kich-hoat] gắn Fade nhanh", x, e.message));
      // Cảnh mồi cài từ bản cũ chưa có cảnh dự phòng → tạo.
      if (x.startsWith(TIEN_TO_CANH)) {
        const ten = x.slice(TIEN_TO_CANH.length);
        const chinh = (await doanCanhChinh(x)) || canhChinh;
        if (chinh && !ds.includes(TIEN_TO_DU_PHONG + ten)) await taoCanhMoi(TIEN_TO_DU_PHONG + ten, chinh).catch(() => {});
      }
    }
  } catch (e) {
    console.warn("[kich-hoat] khi nối OBS:", e.message);
  }
}

function khoiDong({ dsBo, chay }) {
  docDsBo = dsBo;
  chayBo = chay;
  obs.datDoiCanh(canhThat);
  obs.khiCoSuKien((loai, d) => {
    khiSuKien(loai, d).catch(() => {});
  });
  obs.khiNoiDuoc(khiNoi);
}

// Tạo (hoặc sửa lại) cửa kích hoạt trong OBS cho một bộ.
async function caiCua(bo) {
  const chinh = canhChinh || (await obs.canhDangPhat());
  if (laCanhFx(chinh)) throw Object.assign(new Error("Đang đứng ở cảnh mồi — chuyển về cảnh chính rồi bấm lại."), { status: 409 });
  const tenCanh = TIEN_TO_CANH + bo.ten;
  const tenNguon = TIEN_TO_NGUON + bo.ten;
  const dsCanh = (await obs.guiYeuCau("GetSceneList")).scenes.map((x) => x.sceneName);
  const ketQua = { canhChinh: chinh, canhMoi: tenCanh, nguonMoi: tenNguon, daCo: [] };

  // 1) cảnh mồi + cảnh dự phòng giống hệt, lồng cảnh chính bên trong (xem "Combo qua cửa chuyển cảnh")
  if (dsCanh.some((x) => chuan(x) === chuan(tenCanh))) ketQua.daCo.push("cảnh");
  await taoCanhMoi(tenCanh, chinh);
  await taoCanhMoi(TIEN_TO_DU_PHONG + bo.ten, chinh);

  // 2) nguồn ẩn trong cảnh chính (khối màu trong suốt 2×2 — chỉ để bật / tắt)
  const coNguon = await obs.guiYeuCau("GetInputSettings", { inputName: tenNguon }).then(() => true, () => false);
  if (coNguon) {
    ketQua.daCo.push("nguồn");
    const coTrongCanh = await obs.guiYeuCau("GetSceneItemId", { sceneName: chinh, sourceName: tenNguon }).then(() => true, () => false);
    if (!coTrongCanh) await obs.guiYeuCau("CreateSceneItem", { sceneName: chinh, sourceName: tenNguon, sceneItemEnabled: false });
  } else {
    const caiDat = { color: 0, width: 2, height: 2 };
    const tao = (kind) => obs.guiYeuCau("CreateInput", { sceneName: chinh, inputName: tenNguon, inputKind: kind, inputSettings: caiDat, sceneItemEnabled: false });
    await tao("color_source_v3").catch(() => tao("color_source_v2"));
  }
  return ketQua;
}

// Trạng thái "đã có trong OBS" của NHIỀU bộ một lượt (thẻ cửa hàng, 24-11-2026): một GetSceneList + một GetInputList.
async function trangThaiCuaNhieu(dsBo) {
  if (!obs.daNoi()) return { noi: false, ds: {} };
  const canh = new Set((await obs.guiYeuCau("GetSceneList")).scenes.map((x) => chuan(x.sceneName)));
  const nguon = new Set(((await obs.guiYeuCau("GetInputList").catch(() => ({ inputs: [] }))).inputs || []).map((x) => chuan(x.inputName)));
  const ds = {};
  for (const b of dsBo) {
    const coCanh = canh.has(chuan(TIEN_TO_CANH + b.ten));
    const coNguon = nguon.has(chuan(TIEN_TO_NGUON + b.ten));
    ds[b.id] = { coCanh, coNguon, daThem: coCanh && coNguon };
  }
  return { noi: true, ds };
}
// "Gỡ khỏi OBS": xoá cảnh mồi + cảnh dự phòng + nguồn ⚡ của một bộ (luật quà bên GumballZ Live để nguyên — thêm lại
// vào OBS là chạy tiếp). Cảnh đang phát thì không xoá (OBS không cho, và đang live thì đừng đụng).
async function goCua(bo) {
  const dang = chuan((await obs.guiYeuCau("GetCurrentProgramScene").catch(() => ({}))).currentProgramSceneName);
  const kq = { canh: 0, nguon: 0 };
  for (const t of [TIEN_TO_CANH, TIEN_TO_DU_PHONG, TIEN_TO_TAM]) {
    if (chuan(t + bo.ten) === dang) continue;
    await obs.guiYeuCau("RemoveScene", { sceneName: t + bo.ten }).then(() => kq.canh++, () => {});
    await ngu(300);
  }
  await obs.guiYeuCau("RemoveInput", { inputName: TIEN_TO_NGUON + bo.ten }).then(() => kq.nguon++, () => {});
  daGanNhanh.delete(TIEN_TO_CANH + bo.ten);
  return kq;
}

async function trangThaiCua(bo) {
  if (!obs.daNoi()) return { noi: false };
  const dsCanh = (await obs.guiYeuCau("GetSceneList")).scenes.map((x) => x.sceneName);
  const coCanh = dsCanh.some((x) => chuan(x) === chuan(TIEN_TO_CANH + bo.ten));
  const coNguon = await obs.guiYeuCau("GetInputSettings", { inputName: TIEN_TO_NGUON + bo.ten }).then(() => true, () => false);
  return { noi: true, coCanh, coNguon, tenCanh: TIEN_TO_CANH + bo.ten, tenNguon: TIEN_TO_NGUON + bo.ten, canhChinh };
}

// Cảnh chính đang dùng (cho canh-tro-choi.js): đang đứng ở cảnh FX / cảnh trò chơi thì là cảnh lồng bên trong.
async function canhChinhHienTai() {
  if (canhChinh) return canhChinh;
  const c = (await obs.guiYeuCau("GetCurrentProgramScene")).currentProgramSceneName;
  return laCanhTroChoi(c) ? canhLongBenTrong(c) : laCanhFx(c) ? doanCanhChinh(c) : c;
}

module.exports = { khoiDong, caiCua, goCua, trangThaiCuaNhieu, trangThaiCua, nhatKy, ghiNhatKy, canhChinhHienTai, TIEN_TO_CANH, TIEN_TO_NGUON, TIEN_TO_DU_PHONG, TIEN_TO_TAM };
