// Gắn quà TikTok cho một hiệu ứng qua GumballZ Live — CÙNG tiến trình, CÙNG cổng sau khi gộp
// (trước đây là app GumballZ Live riêng ở cổng 4000; nay Studio mount in-process nên Live chính là
// máy chủ đang chạy file này).
//
// Studio KHÔNG sửa mã Live — chỉ gọi API sẵn có của nó qua HTTP nội bộ trên máy này:
//   GET  /__gumballz/song   → {app:"gumballz-live"} (dò cổng; đứng trước lớp kích hoạt và lớp mật khẩu)
//   GET  /api/gifts         → danh sách quà (tên tiếng Việt, ten_khac, diamond_count, image_url)
//   GET/POST/DELETE /api/triggers → luật. Luật "Chạy bộ FX" = hanh_dong "obs_canh", obs_canh "FX · <tên bộ>"
//                                    (giống hệt form "Chạy bộ FX" trong Live).
// Gọi từ Node, KHÔNG gửi Origin. Live đặt mật khẩu quản trị → 401 (Studio không đăng nhập hộ);
// chưa kích hoạt → 402 chuaKichHoat. Mọi lỗi Live đổi sang 503 / 409 / 400 kèm `ma` — KHÔNG dùng
// 401/402/403 (giao diện Studio hiểu 401/402 là tài khoản cloud / thiếu KC, 403 là "nguon-la").
// Lưu ý: /api/triggers và /api/gifts của Live nằm SAU requireAuth — máy không đặt mật khẩu quản trị
// (mặc định khi chỉ nghe loopback) thì gọi nội bộ qua được; máy có đặt mật khẩu thì gắn quà báo
// "cần mật khẩu" như trước (gắn trong Live: Luật → Chạy bộ FX).
const TIEN_TO_CANH = "FX · "; // = kichHoat.TIEN_TO_CANH
const NHO_MS = 30_000;
const TEN_TOI_DA = 60;

const loi = (thongBao, status = 400, them = {}) => Object.assign(new Error(thongBao), { status, them });
const NFC = (x) => String(x ?? "").normalize("NFC").trim();
const boDau = (x) => String(x ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d").toLowerCase().trim();

const CAU = {
  "live-tat": "Mở GumballZ Live để gắn quà.",
  "live-chua-kich-hoat": "GumballZ Live chưa kích hoạt — kích hoạt xong mở lại.",
  "live-can-mat-khau": "GumballZ Live đang đặt mật khẩu quản trị, Studio không gắn quà hộ được — gắn trong GumballZ Live (Luật → Chạy bộ FX).",
};
const loiLive = (ma) => loi(CAU[ma], ma === "live-tat" ? 503 : 409, { ma });

// Cổng Live: mountStudio truyền qua gan() (ctx.PORT). Trước đây dò 4000 + 4010–4019 vì Live là
// app riêng; nay Live cùng tiến trình nên chỉ còn đúng một cổng — cổng Live.
let congLive = 4000;
function dsCong() {
  const rieng = Number(process.env.GUMBALLZ_LIVE_PORT);
  if (Number.isInteger(rieng) && rieng > 0 && rieng < 65536) return [rieng];
  return [congLive];
}

let nho = { cong: null, luc: 0 }; // cổng GumballZ Live tìm được
let khongThay = 0; // lúc dò hụt gần nhất — dò hụt thì 3 giây sau mới dò lại (khỏi dồn 11 yêu cầu mỗi lần hỏi)
let dangDo = null;

async function thuCong(c) {
  try {
    const r = await fetch(`http://127.0.0.1:${c}/__gumballz/song`, { signal: AbortSignal.timeout(800) });
    if (!r.ok) return false;
    const d = await r.json().catch(() => null);
    return d?.app === "gumballz-live";
  } catch {
    return false;
  }
}
// Dò song song mọi cổng, lấy cổng có thật theo thứ tự ưu tiên (4000 trước).
async function doCong({ ep = false } = {}) {
  if (!ep && nho.cong && Date.now() - nho.luc < NHO_MS) return nho.cong;
  if (!ep && !nho.cong && Date.now() - khongThay < 3000) return null;
  if (!dangDo) {
    dangDo = (async () => {
      const ds = dsCong();
      const kq = await Promise.all(ds.map(thuCong));
      const cong = ds[kq.indexOf(true)] ?? null;
      nho = { cong, luc: Date.now() };
      if (!cong) khongThay = Date.now();
      return cong;
    })().finally(() => (dangDo = null));
  }
  return dangDo;
}
const quen = () => (nho = { cong: null, luc: 0 });

function laTuChoiKetNoi(err) {
  const ma = err?.cause?.code || err?.code;
  return ma === "ECONNREFUSED";
}

// Gọi một API của GumballZ Live. Kết nối bị từ chối (GumballZ Live vừa tắt / đổi cổng) → quên cổng, dò lại MỘT lần.
async function goiLive(duong, { method = "GET", body } = {}) {
  for (let lan = 0; lan < 2; lan++) {
    const cong = await doCong({ ep: lan > 0 });
    if (!cong) throw loiLive("live-tat");
    let r;
    try {
      r = await fetch(`http://127.0.0.1:${cong}${duong}`, {
        method,
        headers: body !== undefined ? { "Content-Type": "application/json" } : {},
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(5000),
      });
    } catch (err) {
      quen();
      // Chỉ thử lại khi chắc chắn yêu cầu CHƯA tới GumballZ Live (bị từ chối kết nối) — không tạo luật hai lần.
      if (lan === 0 && laTuChoiKetNoi(err)) continue;
      throw loiLive("live-tat");
    }
    const d = await r.json().catch(() => ({}));
    if (r.ok) return { d, cong };
    if (r.status === 402 && d?.chuaKichHoat) throw loiLive("live-chua-kich-hoat");
    if (r.status === 401) throw loiLive("live-can-mat-khau");
    if (r.status === 400) throw loi(String(d?.error || "GumballZ Live từ chối yêu cầu."), 400, { ma: "live-tu-choi" });
    if (r.status === 404) throw loi(String(d?.error || "GumballZ Live không có mục này."), 404, { ma: "live-khong-co" });
    throw loi("GumballZ Live báo lỗi " + r.status + (d?.error ? ": " + d.error : ""), 502, { ma: "live-loi" });
  }
  throw loiLive("live-tat");
}

// ---------------- trạng thái ----------------
let nhoTrangThai = { luc: 0, tt: null };
// {chay:true, cong} hoặc {chay:false, ma, thongBao} (chưa kích hoạt / có mật khẩu: thêm dangMo:true).
// Hỏi thêm /api/triggers để biết GumballZ Live có cho Studio gắn quà không (kích hoạt, mật khẩu).
async function trangThai({ moi = false } = {}) {
  if (!moi && nhoTrangThai.tt && Date.now() - nhoTrangThai.luc < NHO_MS) return nhoTrangThai.tt;
  let tt;
  try {
    const { cong } = await goiLive("/api/triggers");
    tt = { chay: true, cong };
  } catch (err) {
    const ma = err.them?.ma || "live-tat";
    tt = { chay: false, ma, thongBao: CAU[ma] || err.message, ...(ma !== "live-tat" ? { dangMo: true, cong: nho.cong } : {}) };
  }
  nhoTrangThai = { luc: Date.now(), tt };
  return tt;
}
// Cho /api/trang-thai: không bao giờ bắt chờ quá ~1 giây.
async function trangThaiNhanh() {
  const cu = nhoTrangThai.tt;
  const p = trangThai().catch(() => cu || { chay: false, ma: "live-tat", thongBao: CAU["live-tat"] });
  const het = new Promise((ok) => setTimeout(() => ok(cu || { chay: false, ma: "live-tat", thongBao: CAU["live-tat"], dangDo: true }), 900).unref?.());
  const tt = await Promise.race([p, het]);
  return tt.chay ? { chay: true, cong: tt.cong } : { chay: false, ...(tt.cong ? { cong: tt.cong } : {}), ma: tt.ma };
}

// ---------------- quà ----------------
async function layQua() {
  const { d, cong } = await goiLive("/api/gifts");
  const qua = (Array.isArray(d) ? d : []).map((g) => ({
    id: String(g.id ?? ""),
    ten: String(g.name || ""),
    tenKhac: Array.isArray(g.ten_khac) ? g.ten_khac.map(String) : [],
    kc: Number.isFinite(Number(g.diamond_count)) && g.diamond_count !== null ? Number(g.diamond_count) : null,
    anh: g.image_url ? String(g.image_url) : null,
  })).filter((g) => g.ten);
  return { qua, cong };
}
async function dsQua(q) {
  const { qua, cong } = await layQua();
  const k = boDau(q);
  const loc = k ? qua.filter((g) => [g.ten, ...g.tenKhac].some((t) => boDau(t).includes(k))) : qua;
  loc.sort((a, b) => (a.kc ?? Infinity) - (b.kc ?? Infinity) || a.ten.localeCompare(b.ten, "vi"));
  return { qua: loc, cong };
}
function timQua(qua, ten) {
  const k = NFC(ten).toLowerCase();
  return qua.find((g) => [g.ten, ...g.tenKhac].some((t) => NFC(t).toLowerCase() === k)) || null;
}

// ---------------- luật ----------------
const tenCanh = (bo) => TIEN_TO_CANH + bo.ten;
const cuaBo = (bo) => (r) => r?.hanh_dong === "obs_canh" && NFC(r.obs_canh) === NFC(tenCanh(bo));

// Tên luật Studio đặt: "FX <tên bộ> · <tên quà>" (+ " ×N" khi số lượng > 1, + " 2"… khi trùng).
function dongLuat(r, qua) {
  const loai = r.event_type === "gift" ? "qua" : r.event_type === "gift_range" ? "khoang" : "khac";
  const ten = String(r.name || "");
  const kq = { id: r.id, ten, loai, soLuong: 1, combo: !!Number(r.repeat_combo ?? 0), bat: !!Number(r.enabled ?? 1) };
  if (loai === "qua") {
    kq.tenQua = String(r.event_value || "");
    const g = timQua(qua, kq.tenQua);
    kq.anh = g?.anh || null;
    if (g) kq.tenQua = g.ten; // tên tiếng Việt hiện tại của món (luật cũ có thể lưu tên gốc)
  } else if (loai === "khoang") {
    const m = /^\s*(\d+)\s*-/.exec(String(r.event_value || ""));
    kq.kcToiThieu = m ? Number(m[1]) : null;
    const tq = /· (.+?) ×(\d+)(?: \d+)?$/.exec(ten);
    if (tq) {
      kq.tenQua = tq[1];
      kq.soLuong = Number(tq[2]);
      kq.anh = timQua(qua, tq[1])?.anh || null;
    }
  } else {
    kq.suKien = r.event_type; // follow / share / like / subscribe — giao diện hiện bằng chữ
    if (r.event_type === "like") kq.nguong = Number(r.event_value) || null;
  }
  return kq;
}

async function luatCuaBo(bo) {
  const [{ d: luat }, { qua }] = await Promise.all([goiLive("/api/triggers"), layQua().catch(() => ({ qua: [] }))]);
  return (Array.isArray(luat) ? luat : []).filter(cuaBo(bo)).map((r) => dongLuat(r, qua));
}

function datTen(bo, tenQua, soLuong, lan) {
  const duoi = ` · ${tenQua}${soLuong > 1 ? " ×" + soLuong : ""}${lan > 1 ? " " + lan : ""}`;
  const dau = `FX ${bo.ten}`;
  if (dau.length + duoi.length <= TEN_TOI_DA) return dau + duoi;
  const conLai = TEN_TOI_DA - duoi.length;
  if (conLai >= 6) return dau.slice(0, conLai - 1).trimEnd() + "…" + duoi;
  return (dau + duoi).slice(0, TEN_TOI_DA);
}

// ctx: { boc, docBo, dsBo() → [{id, ten}] (KHÔNG có bản thử), kichHoat, obs, PORT }
function gan(app, ctx) {
  const { boc, docBo, kichHoat, obs, PORT } = ctx;
  if (Number.isInteger(Number(PORT)) && Number(PORT) > 0) congLive = Number(PORT); // cổng Live (cùng tiến trình)
  const chuan = (x) => NFC(x).toLowerCase();
  const trungTen = (bo) => ctx.dsBo().some((b) => b.id !== bo.id && chuan(b.ten) === chuan(bo.ten));

  app.get("/api/live", boc(async () => {
    const tt = await trangThai({ moi: true });
    return tt.chay ? { chay: true, cong: tt.cong } : tt;
  }));

  app.get("/api/live/qua", boc(async (req) => dsQua(String(req.query.q || "").slice(0, 80))));

  app.get("/api/bo/:id/qua", boc(async (req) => {
    const bo = docBo(String(req.params.id));
    const link = `http://127.0.0.1:${PORT}/chay/${bo.id}`;
    const cua = await kichHoat.trangThaiCua(bo).catch((err) => ({ noi: obs.daNoi(), loi: err.message }));
    const chung = { canh: tenCanh(bo), cua, link, trungTen: trungTen(bo) };
    try {
      const luat = await luatCuaBo(bo);
      // Đã gắn quà mà OBS thiếu cảnh mồi / nguồn ⚡ (OBS tắt hay treo lúc gắn quà đầu tiên → "1 quà không
      // chạy, gắn quà thứ 2 mới chạy" — khách báo 24-11) → dựng lại ngay.
      if (luat.length && chung.cua?.noi && (!chung.cua.coCanh || !chung.cua.coNguon)) {
        try {
          await kichHoat.caiCua(bo);
          chung.cua = await kichHoat.trangThaiCua(bo);
        } catch {}
      }
      nhoTrangThai = { luc: Date.now(), tt: { chay: true, cong: nho.cong } };
      return { ...chung, luat, live: { chay: true, cong: nho.cong } };
    } catch (err) {
      const ma = err.them?.ma;
      if (!CAU[ma]) throw err;
      return { ...chung, luat: [], live: { chay: false, ma, thongBao: CAU[ma], ...(ma !== "live-tat" ? { dangMo: true } : {}) } };
    }
  }));

  app.post("/api/bo/:id/qua", boc(async (req) => {
    let bo = docBo(String(req.params.id));
    const b = req.body || {};
    const tenQua = NFC(b.tenQua).slice(0, 80);
    if (!tenQua) throw loi("Chọn một món quà trước đã.", 400, { ma: "thieu-qua" });
    const soLuong = b.soLuong === undefined || b.soLuong === null || b.soLuong === "" ? 1 : Number(b.soLuong);
    if (!Number.isInteger(soLuong) || soLuong < 1 || soLuong > 9999) throw loi("Số lượng phải từ 1 đến 9999.", 400, { ma: "so-luong-sai" });
    const giayTho = b.giay === undefined || b.giay === null || b.giay === "" ? 5 : Number(b.giay);
    if (!Number.isFinite(giayTho) || giayTho < 0 || giayTho > 600) throw loi("Thời gian ở lại cảnh phải từ 0 đến 600 giây.", 400, { ma: "giay-sai" });
    const giay = Math.round(giayTho * 10) / 10;
    let kcQua = b.kcQua === undefined || b.kcQua === null || b.kcQua === "" ? null : Number(b.kcQua);
    if (kcQua !== null && (!Number.isFinite(kcQua) || kcQua < 0)) throw loi("Giá quà không hợp lệ.", 400, { ma: "kc-sai" });
    if (soLuong > 1 && !(kcQua > 0)) throw loi("Món quà này chưa rõ giá kim cương — chọn số lượng 1, hoặc chọn món khác.", 400, { ma: "thieu-kc-qua" });
    // Trùng tên với hiệu ứng khác (hay gặp: "… (bản của tôi)" nhân bản nhiều lần) → TỰ đổi tên bộ này
    // ("… 2") rồi gắn tiếp, thay vì bắt khách tự mò đổi tên (khách báo 24-11). Cảnh OBS + luật đi theo tên.
    let doiTenThanh = null;
    if (trungTen(bo)) {
      doiTenThanh = (await doiTen(bo.id, bo.ten)).ten;
      bo = docBo(bo.id);
    }

    const than = {
      event_type: "gift", event_value: tenQua,
      hanh_dong: "obs_canh", obs_canh: tenCanh(bo), obs_giay: giay,
      sound_id: null, am_tu_ms: 0, am_den_ms: null, am_fade_vao_ms: 100, am_fade_ra_ms: 100,
      video_id: 0, channel_id: null, repeat_combo: b.combo === true ? 1 : 0, nguoi_choi: "", volume: 100,
      cooldown_seconds: 0, enabled: 1,
    };
    let canhBao;
    if (soLuong > 1) {
      // GumballZ Live không có ngưỡng "N cái của một món" — dùng khoảng giá trị một lượt tặng.
      const nguong = Math.round(soLuong * kcQua);
      than.event_type = "gift_range";
      than.event_value = `${nguong}-`;
      canhBao = `Với số lượng > 1, hiệu ứng chạy khi MỘT lượt tặng đạt ≥ ${nguong} kim cương — tính cả quà khác có giá trị tương đương.`;
    }
    // Gắn trùng (cùng món, cùng ngưỡng) thì Live sẽ chạy hiệu ứng hai lần mỗi lượt tặng — chặn luôn.
    const daCo = await luatCuaBo(bo);
    const trung = daCo.find((r) =>
      than.event_type === "gift"
        ? r.loai === "qua" && chuan(r.tenQua) === chuan(tenQua)
        : r.loai === "khoang" && r.kcToiThieu === Number.parseInt(than.event_value, 10));
    if (trung) throw loi(`Hiệu ứng này đã gắn với “${trung.tenQua || tenQua}” rồi.`, 409, { ma: "da-gan", luatId: trung.id });
    let tao = null;
    for (let lan = 1; lan <= 6 && !tao; lan++) {
      try {
        tao = (await goiLive("/api/triggers", { method: "POST", body: { name: datTen(bo, tenQua, soLuong, lan), ...than } })).d;
      } catch (err) {
        if (err.them?.ma === "live-tu-choi" && /đã dùng/.test(err.message) && lan < 6) continue;
        throw err;
      }
    }
    const { qua } = await layQua().catch(() => ({ qua: [] }));
    const luat = dongLuat(tao, qua);
    let cua;
    if (!obs.daNoi()) cua = { daCai: false, ly: "Chưa kết nối OBS" };
    else {
      try {
        cua = { daCai: true, ...(await kichHoat.caiCua(docBo(bo.id))) };
      } catch (err) {
        cua = { daCai: false, ly: err.message };
      }
    }
    return { luat, cua, ...(canhBao ? { canhBao } : {}), ...(doiTenThanh ? { doiTenThanh } : {}) };
  }));

  // ---- Đổi tên hiệu ứng (24-11): tên là khoá nối Studio ↔ Live ↔ OBS ("FX · <tên>"), nên đổi tên phải
  // kéo theo luật Live (obs_canh + tên luật) và cảnh / nguồn trong OBS — không thì quà gắn rồi im lặng.
  const tienTo = () => [kichHoat.TIEN_TO_CANH, kichHoat.TIEN_TO_DU_PHONG, kichHoat.TIEN_TO_TAM].filter(Boolean);
  async function doiTenLienKet(cu, moi) {
    const kq = { luat: 0, obs: 0 };
    if (!cu || NFC(cu) === NFC(moi)) return kq;
    try {
      const { d } = await goiLive("/api/triggers");
      for (const r of Array.isArray(d) ? d : []) {
        if (r?.hanh_dong !== "obs_canh" || NFC(r.obs_canh) !== NFC(TIEN_TO_CANH + cu)) continue;
        const dauCu = `FX ${cu}`;
        const ten = String(r.name || "");
        const tenMoi = ten.startsWith(dauCu) ? (`FX ${moi}` + ten.slice(dauCu.length)).slice(0, TEN_TOI_DA) : ten;
        const { id: _id, ...than } = r;
        try {
          await goiLive("/api/triggers/" + encodeURIComponent(r.id), { method: "PUT", body: { ...than, name: tenMoi, obs_canh: TIEN_TO_CANH + moi } });
        } catch {
          await goiLive("/api/triggers/" + encodeURIComponent(r.id), { method: "PUT", body: { ...than, obs_canh: TIEN_TO_CANH + moi } });
        }
        kq.luat++;
      }
    } catch (e) {
      kq.loiLive = e.message;
    }
    if (obs.daNoi()) {
      for (const t of tienTo()) {
        await obs.guiYeuCau("SetSceneName", { sceneName: t + cu, newSceneName: t + moi }).then(() => kq.obs++, () => {});
      }
      await obs.guiYeuCau("SetInputName", { inputName: kichHoat.TIEN_TO_NGUON + cu, newInputName: kichHoat.TIEN_TO_NGUON + moi }).then(() => kq.obs++, () => {});
    }
    return kq;
  }
  async function doiTen(id, tenTho) {
    const bo = docBo(id);
    const moi = ctx.tenKhongTrung(String(tenTho || "").trim().slice(0, 80) || bo.ten, id);
    const cu = bo.ten;
    ctx.ghiTen(id, moi);
    const lienKet = await doiTenLienKet(cu, moi);
    return { id, ten: moi, cu, lienKet };
  }
  // Xoá hiệu ứng: gỡ luật Live + cảnh / nguồn OBS của nó (chỉ khi không còn bộ nào khác cùng tên).
  async function xoaLienKet(ten) {
    const kq = { luat: 0, obs: 0 };
    if (!ten || ctx.dsBo().some((b) => chuan(b.ten) === chuan(ten))) return kq;
    try {
      const { d } = await goiLive("/api/triggers");
      for (const r of Array.isArray(d) ? d : []) {
        if (r?.hanh_dong !== "obs_canh" || NFC(r.obs_canh) !== NFC(TIEN_TO_CANH + ten)) continue;
        await goiLive("/api/triggers/" + encodeURIComponent(r.id), { method: "DELETE" }).then(() => kq.luat++, () => {});
      }
    } catch (e) {
      kq.loiLive = e.message;
    }
    if (obs.daNoi()) {
      const dang = await obs.guiYeuCau("GetCurrentProgramScene").then((x) => x.currentProgramSceneName, () => "");
      for (const t of tienTo()) {
        if (t + ten === dang) continue;
        await obs.guiYeuCau("RemoveScene", { sceneName: t + ten }).then(() => kq.obs++, () => {});
      }
      await obs.guiYeuCau("RemoveInput", { inputName: kichHoat.TIEN_TO_NGUON + ten }).then(() => kq.obs++, () => {});
    }
    return kq;
  }
  // Tự vá: luật Live "Chạy bộ FX" trỏ tới cảnh mồi chưa có / rỗng / thiếu nguồn ⚡ trong OBS → dựng lại
  // (từng bộ, nghỉ giữa các bộ — OBS máy chủ từng treo khi tạo nhiều cảnh dồn dập). Khi OBS vừa nối + mỗi 2 phút.
  let dangVa = false;
  async function suaCuaThieu() {
    if (dangVa || !obs.daNoi()) return [];
    dangVa = true;
    const daVa = [];
    try {
      const { d } = await goiLive("/api/triggers");
      const ten = [...new Set((Array.isArray(d) ? d : [])
        .filter((r) => r?.hanh_dong === "obs_canh" && Number(r.enabled ?? 1) && NFC(r.obs_canh).startsWith(TIEN_TO_CANH))
        .map((r) => NFC(r.obs_canh).slice(TIEN_TO_CANH.length)))];
      if (!ten.length) return daVa;
      const dsCanh = new Set((await obs.guiYeuCau("GetSceneList")).scenes.map((x) => NFC(x.sceneName)));
      for (const t of ten) {
        const bo = ctx.dsBo().find((b) => chuan(b.ten) === chuan(t));
        if (!bo) continue;
        let thieu = !dsCanh.has(NFC(TIEN_TO_CANH + t)) || !dsCanh.has(NFC(kichHoat.TIEN_TO_DU_PHONG + t));
        if (!thieu) {
          const it = await obs.guiYeuCau("GetSceneItemList", { sceneName: TIEN_TO_CANH + t }).catch(() => null);
          thieu = !it?.sceneItems?.length;
        }
        if (!thieu) thieu = !(await obs.guiYeuCau("GetInputSettings", { inputName: kichHoat.TIEN_TO_NGUON + t }).then(() => true, () => false));
        if (!thieu) continue;
        try {
          await kichHoat.caiCua(docBo(bo.id));
          daVa.push(t);
        } catch (e) {
          console.warn("[live] vá cảnh", t, e.message);
        }
        await new Promise((ok) => setTimeout(ok, 1500));
      }
    } catch {
      // Live tắt / OBS rớt — lần sau thử lại
    } finally {
      dangVa = false;
    }
    if (daVa.length) console.log("[live] đã dựng lại cảnh OBS cho:", daVa.join(", "));
    return daVa;
  }
  obs.khiNoiDuoc(() => setTimeout(() => suaCuaThieu().catch(() => {}), 4000));
  setInterval(() => suaCuaThieu().catch(() => {}), 120_000).unref?.();

  app.post("/api/bo/:id/doi-ten", boc(async (req) => {
    const id = String(req.params.id);
    const bo = docBo(id);
    if (!ctx.suaDuoc(bo)) throw loi("Hiệu ứng có sẵn không đổi tên được — bấm “Làm bản của tôi” trước.", 403);
    const ten = String(req.body?.ten || "").trim();
    if (!ten) throw loi("Nhập tên mới đã.", 400);
    return doiTen(id, ten);
  }));
  app.post("/api/live/sua-cua", boc(async () => ({ daVa: await suaCuaThieu() })));

  app.delete("/api/bo/:id/qua/:luatId", boc(async (req) => {
    const bo = docBo(String(req.params.id));
    const luatId = String(req.params.luatId);
    const { d } = await goiLive("/api/triggers");
    const r = (Array.isArray(d) ? d : []).find((x) => String(x.id) === luatId);
    if (!r || !cuaBo(bo)(r)) throw loi("Không thấy quà này trong hiệu ứng — có thể đã gỡ trong GumballZ Live.", 404, { ma: "khong-co-luat" });
    await goiLive("/api/triggers/" + encodeURIComponent(luatId), { method: "DELETE" });
    return { ok: true };
  }));
  return { doiTen, doiTenLienKet, xoaLienKet, suaCuaThieu };
}

module.exports = { gan, trangThai, trangThaiNhanh, dsQua, goiLive, datTen };
