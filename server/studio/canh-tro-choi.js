// Cảnh TRÒ CHƠI trong OBS (23-11-2026, chủ): GumballZ Studio dựng hẳn một cảnh riêng cho trò chơi đếm giờ
// của GumballZ Live — vd "GumballZ Trò · Nhốt tù". GumballZ Live chuyển OBS sang cảnh này khi có quà mở màn, cộng/trừ giờ,
// hết giờ trả về cảnh cũ (và chạy bộ "Ra tù" trên lớp phủ chính).
//
// Cảnh gồm:
//   1. cảnh chính lồng bên trong (camera + mọi thứ đang có) — người xem thấy y như cũ;
//   2. một nguồn Browser riêng "GumballZ Trò · Nhốt tù · lớp phủ" = /fx.live?canh=<bộ lặp>&vao=<bộ vào>, luôn
//      nạp sẵn. Studio nghe OBS: cảnh trò chơi lên sóng → báo "fx-canh-vao" → lớp phủ chạy bộ Vào tù một
//      lần rồi lặp bộ Trong tù; rời cảnh → "fx-canh-ra" → xoá (lớp phủ tự vẽ, không qua hàng đợi FX).
//
// Cảnh trò chơi KHÔNG phải cảnh mồi "FX · …": kich-hoat.js không tự về cảnh chính, và coi cảnh chính lồng
// bên trong là cảnh "thật" cho các hiệu ứng camera.
const obs = require("./obs");

const TIEN_TO = "GumballZ Trò · ";
const MAU = {
  "nhot-tu": { ten: "Nhốt tù", vao: "nhot-tu-vao-tu", lap: "nhot-tu-trong-tu", het: "nhot-tu-ra-tu" },
};

const laCanhTroChoi = (ten) => String(ten || "").normalize("NFC").startsWith(TIEN_TO);
const loi = (thongBao, status = 400) => Object.assign(new Error(thongBao), { status });

// Cảnh trò chơi chỉ lồng đúng một cảnh — cảnh chính.
async function canhLongBenTrong(canhTro) {
  const ds = await obs.guiYeuCau("GetSceneItemList", { sceneName: canhTro }).catch(() => null);
  const x = (ds?.sceneItems || []).find((y) => y.sourceType === "OBS_SOURCE_TYPE_SCENE" && !laCanhTroChoi(y.sourceName));
  return x?.sourceName || null;
}

/**
 * Tạo (hoặc sửa lại) cảnh trò chơi theo mẫu. `canhChinh` = cảnh thật đang dùng (kich-hoat biết).
 * Gọi lại nhiều lần vô hại: cảnh / nguồn có rồi thì chỉ cập nhật URL + vị trí.
 */
async function taoCanh(maMau, { port, canhChinh, dsBo }) {
  const m = Object.hasOwn(MAU, maMau) ? MAU[maMau] : null;
  if (!m) throw loi("Không có mẫu cảnh trò chơi này.", 404);
  if (!obs.daNoi()) throw loi("Chưa kết nối OBS — mở OBS rồi bấm lại.", 409);
  const thieu = [m.vao, m.lap, m.het].filter((id) => !dsBo.includes(id));
  if (thieu.length) throw loi(`Thiếu bộ hiệu ứng ${thieu.join(", ")} — cập nhật GumballZ Studio để có bộ mẫu Nhốt tù.`, 409);
  const chinh = canhChinh;
  if (!chinh || laCanhTroChoi(chinh) || /^FX [·⇄]/.test(String(chinh).normalize("NFC")))
    throw loi("Đang đứng ở cảnh trò chơi / cảnh FX — chuyển OBS về cảnh chính rồi bấm lại.", 409);

  const tenCanh = TIEN_TO + m.ten;
  const tenNguon = TIEN_TO + m.ten + " · lớp phủ";
  const dsCanh = (await obs.guiYeuCau("GetSceneList")).scenes.map((x) => String(x.sceneName).normalize("NFC"));
  const coCanh = dsCanh.includes(tenCanh.normalize("NFC"));
  if (!coCanh) await obs.guiYeuCau("CreateScene", { sceneName: tenCanh });

  // 1) cảnh chính lồng bên trong (dưới cùng). Cảnh cũ đã lồng cảnh khác (chủ đổi cảnh chính) → thêm cảnh mới.
  const daLong = await canhLongBenTrong(tenCanh);
  if (daLong !== chinh) {
    const { sceneItemId } = await obs.guiYeuCau("CreateSceneItem", { sceneName: tenCanh, sourceName: chinh, sceneItemEnabled: true });
    await obs.guiYeuCau("SetSceneItemIndex", { sceneName: tenCanh, sceneItemId, sceneItemIndex: 0 }).catch(() => {});
  }

  // 2) lớp phủ riêng của cảnh (trên cùng, phủ kín màn).
  const { baseWidth: W = 1080, baseHeight: H = 1920 } = await obs.guiYeuCau("GetVideoSettings").catch(() => ({}));
  const url = `http://127.0.0.1:${port}/fx.live?canh=${encodeURIComponent(m.lap)}&vao=${encodeURIComponent(m.vao)}`;
  const caiDatNguon = { url, width: W, height: H, shutdown: false, restart_when_active: false, reroute_audio: true };
  const coNguon = await obs.guiYeuCau("GetInputSettings", { inputName: tenNguon }).then(() => true, () => false);
  let id;
  if (coNguon) {
    await obs.guiYeuCau("SetInputSettings", { inputName: tenNguon, inputSettings: caiDatNguon, overlay: true });
    id = await obs.guiYeuCau("GetSceneItemId", { sceneName: tenCanh, sourceName: tenNguon }).then((d) => d.sceneItemId, () => null);
    if (id == null) id = (await obs.guiYeuCau("CreateSceneItem", { sceneName: tenCanh, sourceName: tenNguon, sceneItemEnabled: true })).sceneItemId;
  } else {
    id = (await obs.guiYeuCau("CreateInput", { sceneName: tenCanh, inputName: tenNguon, inputKind: "browser_source", inputSettings: caiDatNguon, sceneItemEnabled: true })).sceneItemId;
  }
  await obs.guiYeuCau("SetSceneItemEnabled", { sceneName: tenCanh, sceneItemId: id, sceneItemEnabled: true }).catch(() => {});
  await obs.guiYeuCau("SetSceneItemTransform", {
    sceneName: tenCanh,
    sceneItemId: id,
    sceneItemTransform: { positionX: 0, positionY: 0, rotation: 0, alignment: 5, boundsType: "OBS_BOUNDS_STRETCH", boundsAlignment: 0, boundsWidth: W, boundsHeight: H },
  }).catch(() => {});
  const ds = await obs.guiYeuCau("GetSceneItemList", { sceneName: tenCanh }).catch(() => null);
  if (ds?.sceneItems?.length) await obs.guiYeuCau("SetSceneItemIndex", { sceneName: tenCanh, sceneItemId: id, sceneItemIndex: ds.sceneItems.length - 1 }).catch(() => {});

  return { canh: tenCanh, nguon: tenNguon, canhChinh: chinh, daCo: coCanh, mau: maMau, fx: { vao: m.vao, lap: m.lap, het: m.het } };
}

async function trangThai(maMau) {
  const m = Object.hasOwn(MAU, maMau) ? MAU[maMau] : null;
  if (!m) throw loi("Không có mẫu cảnh trò chơi này.", 404);
  if (!obs.daNoi()) return { noi: false, canh: TIEN_TO + m.ten };
  const ds = (await obs.guiYeuCau("GetSceneList")).scenes.map((x) => String(x.sceneName).normalize("NFC"));
  return { noi: true, canh: TIEN_TO + m.ten, coCanh: ds.includes((TIEN_TO + m.ten).normalize("NFC")) };
}

module.exports = { TIEN_TO, MAU, laCanhTroChoi, canhLongBenTrong, taoCanh, trangThai };
