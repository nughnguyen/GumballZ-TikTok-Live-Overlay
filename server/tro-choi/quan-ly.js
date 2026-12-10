// Bộ quản lý TRÒ CHƠI của GumballZ Live (18-11-2026, chủ chốt đặt trong GumballZ Live, không phải GumballZ Studio).
// Giữ nhiều trò cùng lúc (mỗi trò một kiểu + một URL lớp phủ riêng /gumballz/trochoi.live?id=…), nối:
//   • dong-ho.js   đồng hồ đếm ngược dùng chung
//   • kieu/*.js    luật của từng kiểu trò chơi (quà nào làm gì) — thêm trò mới = thêm một kiểu
//   • quà          lấy thẳng từ luồng sự kiện của GumballZ Live (index.js gọi nhanComboBuoc / nhanSuKien):
//                  tin giữa chuỗi combo cộng ngay từng cái, tin chót chỉ bù phần chênh (sổ daTinh)
//   • hiệu ứng     OBS giữ một cảnh suốt màn (obs.js của GumballZ Live) + bộ FX của GumballZ Studio lúc mở màn /
//                  chạy lặp trong lúc đếm / lúc hết giờ (POST 127.0.0.1:<cổng Live>/api/chay — Studio tắt thì bỏ qua)
// Phát cho lớp phủ + trang cài qua socket.io:
//   "tro-choi"      trạng thái một trò          "tro-choi-ds"   danh sách gọn
//   "tro-choi-doi"  một lần cộng / trừ          "tro-choi-het"  hết màn          "tro-choi-xoa"
//
// Nguyên tắc như mọi phần chạy lúc live: lỗi OBS / Studio bị nuốt, đồng hồ trên sóng vẫn chạy, và
// KHÔNG BAO GIỜ ném lỗi lên đường xử lý quà. Cài đặt ở settings "tro_choi"; sổ "tro_choi_tra" nhớ cảnh
// OBS phải trả nếu app tắt giữa màn (đã gặp khi thử 18-11: không có sổ thì OBS kẹt ở cảnh trò chơi mãi).
const DongHo = require("./dong-ho");
const { MAU: MAU_TRO, tomTatMau } = require("./mau");
const kieuDs = require("./kieu");
const PhimTat = require("../phim-tat");

const KHOA = "tro_choi";
const KHOA_TRA = "tro_choi_tra";
const TOI_DA_TRO = 20;
const TRAN_MAC_DINH = 1800;
const TRAN_TOI_DA = 6 * 3600;
const SO_LICH_SU = 12;
const SONG_CHUOI_MS = 120_000;
const RE_ID = /^[a-z0-9-]{1,40}$/;
const RE_BO = /^[a-z0-9-]{1,60}$/;
const VI_TRI = ["tren", "giua", "duoi"];
const MAU = ["lua", "bang", "vang", "hong"];

const chuoi = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const soNguyen = (v, min, max, md) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : md;
};
const anhHopLe = (v) => {
  const s = chuoi(v, 800);
  return /^(https?:\/\/|\/)/i.test(s) ? s : null;
};
const boDau = (x) => String(x ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d").toLowerCase().trim();
const loi = (thongBao, status = 400) => Object.assign(new Error(thongBao), { status });

// Quà khớp luật: theo MÃ trước, rồi theo tên đã bỏ dấu (mọi tên của món: tiếng Việt, tên gốc…).
function khopQua(ds, qua) {
  if (!Array.isArray(ds) || !qua) return null;
  if (qua.maQua) {
    const theoMa = ds.find((x) => x.maQua && String(x.maQua) === qua.maQua);
    if (theoMa) return theoMa;
  }
  const ten = new Set([boDau(qua.ten), ...(qua.tenKhac || []).map(boDau)].filter(Boolean));
  return ds.find((x) => !x.maQua && ten.has(boDau(x.ten))) || ds.find((x) => ten.has(boDau(x.ten))) || null;
}

function cauHinhMoi(kieu, ten) {
  return {
    id: "tc-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    kieu: kieu.id,
    ten: chuoi(ten, 60) || kieu.ten,
    bat: true,
    tieuDe: kieu.id === "cong-tru-gio" ? "Nhốt idol" : kieu.ten,
    tranGiay: TRAN_MAC_DINH,
    hieuUng: { canh: "", fxMoMan: "", fxLap: "", fxHet: "" },
    // Phím tắt (24-11-2026): bấm hộ một tổ hợp phím lúc bắt đầu / hết giờ — vd tắt / bật mic TikTok LIVE Studio.
    phimTat: { moMan: "", het: "" },
    giaoDien: { viTri: "tren", co: 100, mau: "lua", hienTen: true, x: null, y: null },
    rieng: kieu.macDinh(),
  };
}

const toaDo = (v) => (v === null || v === "" || !Number.isFinite(Number(v)) ? null : Math.min(0.97, Math.max(0.03, Math.round(Number(v) * 1000) / 1000)));

function lamSach(p, cu, kieu) {
  const hu = p.hieuUng && typeof p.hieuUng === "object" ? p.hieuUng : {};
  const gd = p.giaoDien && typeof p.giaoDien === "object" ? p.giaoDien : {};
  const bo = (v, md) => (typeof v === "string" ? (v === "" || RE_BO.test(v) ? v : md) : md);
  return {
    id: cu.id,
    kieu: cu.kieu,
    ten: typeof p.ten === "string" ? chuoi(p.ten, 60) || cu.ten : cu.ten,
    bat: typeof p.bat === "boolean" ? p.bat : cu.bat,
    tieuDe: typeof p.tieuDe === "string" ? chuoi(p.tieuDe, 40) : cu.tieuDe,
    tranGiay: p.tranGiay != null ? soNguyen(p.tranGiay, 0, TRAN_TOI_DA, cu.tranGiay) : cu.tranGiay,
    hieuUng: {
      canh: typeof hu.canh === "string" ? chuoi(hu.canh, 200) : cu.hieuUng.canh,
      fxMoMan: bo(hu.fxMoMan, cu.hieuUng.fxMoMan),
      fxLap: bo(hu.fxLap, cu.hieuUng.fxLap),
      fxHet: bo(hu.fxHet, cu.hieuUng.fxHet),
    },
    phimTat: {
      moMan: typeof p.phimTat?.moMan === "string" ? PhimTat.chuan(p.phimTat.moMan) : cu.phimTat?.moMan || "",
      het: typeof p.phimTat?.het === "string" ? PhimTat.chuan(p.phimTat.het) : cu.phimTat?.het || "",
    },
    giaoDien: {
      viTri: VI_TRI.includes(gd.viTri) ? gd.viTri : cu.giaoDien.viTri,
      co: gd.co != null ? soNguyen(gd.co, 50, 200, cu.giaoDien.co) : cu.giaoDien.co,
      mau: MAU.includes(gd.mau) ? gd.mau : cu.giaoDien.mau,
      hienTen: typeof gd.hienTen === "boolean" ? gd.hienTen : cu.giaoDien.hienTen,
      // Vị trí kéo thả (23-11-2026): tâm khối đồng hồ, 0..1. null = theo viTri (trên / giữa / dưới).
      x: "x" in gd ? toaDo(gd.x) : cu.giaoDien.x ?? null,
      y: "y" in gd ? toaDo(gd.y) : cu.giaoDien.y ?? null,
    },
    rieng: p.rieng && typeof p.rieng === "object" ? kieu.lamSach(p.rieng, cu.rieng) : cu.rieng,
  };
}

// deps: {
//   settings      models.settings (chuỗi) — hoặc { get, set } trong RAM khi thử
//   obs           server/obs.js: guiYeuCau, doc(), khiNoiDuoc
//   studio        { dsBo() → Promise<[{id, ten}]>, chay(boId) → Promise<{tong?, xepHang?, boQua?}>, ban?() → Promise<{t, tong, hangDoi} | null> } | null
//   io, dangBat() cầu dao "Hiệu ứng tự động"; anhQua(maQua); tenCuaQua(evt) → Set tên (khớp tên đa ngôn ngữ)
//   gio()         đồng hồ (thử)
// }
function taoQuanLy(deps) {
  const { obs, studio } = deps;
  const bamPhim = deps.bamPhim || PhimTat.bam;
  const treGiuCanh = Number.isFinite(deps.treGiuCanh) ? deps.treGiuCanh : 900;
  const gio = deps.gio || (() => Date.now());
  const dangBat = deps.dangBat || (() => true);
  const anhQua = deps.anhQua || (() => null);
  let io = deps.io || null;
  const docSo = (k, md) => {
    try {
      const v = deps.settings.get(k);
      if (v == null || v === "") return md;
      return typeof v === "string" ? JSON.parse(v) : v;
    } catch {
      return md;
    }
  };
  const ghiSo = (k, v) => deps.settings.set(k, JSON.stringify(v));

  const van = new Map(); // id → { cfg, dongHo, lichSu, duLieu, tongCong, tongTru, canhGiu, canhVe, henLap }
  const daTinh = new Map(); // khoá chuỗi combo → { n, luc }

  // ---------------- lưu / nạp ----------------
  function luu() {
    ghiSo(KHOA, [...van.values()].map((v) => v.cfg));
  }
  function themVan(cfg) {
    const dongHo = new DongHo({ gio });
    const v = { cfg, dongHo, lichSu: [], duLieu: {}, tongCong: 0, tongTru: 0, canhGiu: "", canhVe: "", henLap: null, vuaHet: false };
    dongHo.on("het", () => hetGio(v));
    van.set(cfg.id, v);
    return v;
  }
  function nap() {
    for (const v of van.values()) {
      v.dongHo.dung();
      clearTimeout(v.henLap);
    }
    van.clear();
    for (const c of docSo(KHOA, []) || []) {
      const kieu = kieuDs.lay(c?.kieu);
      if (!kieu || !RE_ID.test(String(c.id || ""))) continue;
      const goc = cauHinhMoi(kieu, c.ten);
      goc.id = c.id;
      themVan(lamSach(c, goc, kieu));
    }
  }
  nap();

  // ---------------- trạng thái ----------------
  const kieuCua = (v) => kieuDs.lay(v.cfg.kieu);
  function trangThai(v) {
    const k = kieuCua(v);
    let hienThi = { luat: [], them: null };
    try {
      hienThi = k.hienThi(v.cfg.rieng, v.duLieu) || hienThi;
    } catch {}
    return {
      id: v.cfg.id,
      cfg: v.cfg,
      kieu: { id: k.id, ten: k.ten, bieuTuong: k.bieuTuong, veLopPhu: k.veLopPhu || null },
      chay: v.dongHo.chay,
      tamDung: v.dongHo.tamDung,
      conLaiMs: v.dongHo.conLai(),
      dinhMs: v.dongHo.dinhMs,
      tongCong: v.tongCong,
      tongTru: v.tongTru,
      lichSu: v.lichSu,
      quaGanDay: v.quaGanDay || [],
      hienThi,
    };
  }
  const tomTat = (v) => ({ id: v.cfg.id, ten: v.cfg.ten, kieu: v.cfg.kieu, bat: v.cfg.bat, chay: v.dongHo.chay, tamDung: v.dongHo.tamDung, conLaiMs: v.dongHo.conLai() });
  const baoDs = () => io?.emit("tro-choi-ds", { ds: [...van.values()].map(tomTat) });
  function bao(v) {
    io?.emit("tro-choi", trangThai(v));
    baoDs();
  }

  // ---------------- hiệu ứng: OBS ----------------
  const obsNoi = () => Boolean(obs?.doc?.()?.noi);
  async function canhDangPhat() {
    const d = await obs.guiYeuCau("GetCurrentProgramScene");
    return d?.currentProgramSceneName || d?.sceneName || null;
  }
  function ghiSoTra(id, giaTri) {
    const s = { ...(docSo(KHOA_TRA, {}) || {}) };
    if (giaTri) s[id] = giaTri;
    else delete s[id];
    ghiSo(KHOA_TRA, s);
  }
  // Cảnh mồi hiệu ứng GumballZ Studio ("FX · …" / "FX ⇄ …"): đang chạy thì NHƯỜNG (24-11-2026, khách báo
  // "gắn 1 quà không chạy"): cùng một quà vừa mở màn trò (vd Rose của mẫu Nhốt tù) vừa chạy hiệu ứng FX →
  // trước đây trò giành cảnh ngay, hiệu ứng mất. Giờ chờ FX xong rồi mới giữ cảnh.
  const laCanhFx = (c) => /^FX (·|⇄)/.test(String(c || "").normalize("NFC"));
  async function giuCanh(v, lan = 0) {
    const canh = v.cfg.hieuUng.canh;
    if (!canh || !v.dongHo.chay || !obsNoi()) return;
    try {
      const hien = await canhDangPhat();
      if (laCanhFx(hien) && hien !== canh) {
        clearTimeout(v.henGiu);
        if (lan < 120) v.henGiu = setTimeout(() => giuCanh(v, lan + 1), 1000);
        return;
      }
      if (!v.canhGiu) {
        v.canhGiu = canh;
        v.canhVe = hien && hien !== canh ? hien : "";
        if (v.canhVe) ghiSoTra(v.cfg.id, { giu: canh, ve: v.canhVe });
      }
      if (hien !== canh && v.dongHo.chay) await obs.guiYeuCau("SetCurrentProgramScene", { sceneName: canh });
    } catch {}
  }
  async function traCanh(v) {
    const giu = v.canhGiu;
    const ve = v.canhVe;
    v.canhGiu = v.canhVe = "";
    if (!giu) return;
    ghiSoTra(v.cfg.id, null);
    if (!ve || !obsNoi()) return;
    try {
      // Người dùng đã tự chuyển sang cảnh khác giữa màn thì để yên.
      if ((await canhDangPhat()) === giu) await obs.guiYeuCau("SetCurrentProgramScene", { sceneName: ve });
    } catch {}
  }
  async function traCanhSot() {
    for (const [id, x] of Object.entries(docSo(KHOA_TRA, {}) || {})) {
      if (van.get(id)?.dongHo.chay) continue;
      try {
        if (x?.giu && x?.ve && (await canhDangPhat()) === x.giu) await obs.guiYeuCau("SetCurrentProgramScene", { sceneName: x.ve });
      } catch {
        return; // OBS chưa trả lời được — giữ sổ cho lần nối sau
      }
      ghiSoTra(id, null);
    }
  }
  obs?.khiNoiDuoc?.(() => {
    for (const v of van.values()) if (v.dongHo.chay) giuCanh(v);
    traCanhSot();
  });
  // Hiệu ứng FX chạy GIỮA màn: Studio / GumballZ Live chạy xong thì trả về cảnh chính, không phải cảnh trò →
  // thấy cảnh vừa rời là cảnh FX mà cảnh mới không phải cảnh trò thì giữ lại cảnh trò. Người dùng TỰ
  // chuyển từ cảnh trò sang cảnh khác (cảnh cũ không phải FX) thì để yên như trước.
  obs?.khiDoiCanh?.((moi, cu) => {
    if (!laCanhFx(cu) || laCanhFx(moi)) return;
    for (const v of van.values()) {
      if (v.dongHo.chay && v.canhGiu && moi !== v.canhGiu) setTimeout(() => giuCanh(v), 300);
    }
  });

  // ---------------- hiệu ứng: bộ FX của GumballZ Studio ----------------
  async function chayFx(boId, loai) {
    if (!boId || !studio) return null;
    try {
      return await studio.chay(boId, loai);
    } catch {
      return null; // Studio tắt / bộ đã xoá: bỏ qua
    }
  }
  // "Chạy lặp trong lúc đếm": chạy xong một lượt (Studio báo `tong` giây) thì chạy lượt kế, tới hết màn.
  // 27-11-2026: bộ lặp NHƯỜNG hiệu ứng quà — Studio đang chạy / còn lượt chờ thì đợi lượt đó xong rồi mới hỏi lại
  // (trước đây lượt lặp cắt ngang + xoá hàng đợi của Studio, xem routes/tro-choi.js). Xếp hàng (đua sát nút) /
  // bỏ qua → thử lại sau 1,5 giây; Studio tắt → 5 giây.
  function henLapFx(v, ms) {
    clearTimeout(v.henLap);
    v.henLap = null;
    if (!v.cfg.hieuUng.fxLap || !v.dongHo.chay) return;
    v.henLap = setTimeout(async () => {
      v.henLap = null;
      if (!v.dongHo.chay || !v.cfg.hieuUng.fxLap) return;
      if (v.dongHo.tamDung) return henLapFx(v, 1000);
      if (studio?.ban) {
        let ban = null;
        try {
          ban = await studio.ban();
        } catch {
          ban = null; // Studio tắt: để chayFx bên dưới tự lùi 5 giây
        }
        if (!v.dongHo.chay || !v.cfg.hieuUng.fxLap) return;
        if (ban) {
          const conLai = Math.max(0, (Number(ban.tong) || 0) - (Number(ban.t) || 0));
          return henLapFx(v, Math.min(15_000, Math.max(300, conLai * 1000 + 250)));
        }
      }
      const kq = await chayFx(v.cfg.hieuUng.fxLap);
      const tong = Number(kq?.tong);
      henLapFx(v, kq == null ? 5000 : Number.isFinite(tong) && tong > 0 ? tong * 1000 + 250 : 1500);
    }, Math.max(0, ms));
    v.henLap.unref?.();
  }

  // ---------------- màn chơi ----------------
  const tranMs = (v) => (v.cfg.tranGiay > 0 ? v.cfg.tranGiay * 1000 : Infinity);
  function ghiLichSu(v, giay, thucMs, info) {
    v.lichSu.unshift({ luc: gio(), giay, thucGiay: Math.round(thucMs / 100) / 10, nguoi: info.nguoi || null, qua: info.qua || null, soMon: info.soMon || 1, nguon: info.nguon || "qua" });
    if (v.lichSu.length > SO_LICH_SU) v.lichSu.length = SO_LICH_SU;
  }
  function phatDoi(v, giay, thucMs, info, batDau = false) {
    io?.emit("tro-choi-doi", {
      id: v.cfg.id,
      giay,
      thucGiay: Math.round(thucMs / 100) / 10,
      batDau,
      nguoi: info.nguoi ? chuoi(String(info.nguoi), 60) : null,
      avatar: anhHopLe(info.avatar),
      qua: info.qua ? chuoi(String(info.qua), 60) : null,
      anh: anhHopLe(info.anh),
      soMon: Math.max(1, Number(info.soMon) || 1),
      conLaiMs: v.dongHo.conLai(),
    });
  }
  function moMan(v, giay, info = {}) {
    const ms = Math.min(tranMs(v), Math.max(0, Number(giay) * 1000 || 0));
    if (ms <= 0) return false;
    v.lichSu = [];
    v.duLieu = {};
    v.tongCong = ms;
    v.tongTru = 0;
    v.dongHo.batDau(ms);
    ghiLichSu(v, giay, ms, info);
    // Chờ một nhịp: cùng món quà có thể vừa gắn hiệu ứng FX (luật chuyển cảnh "FX · …") — chuyển chen ngay
    // sau thì OBS nuốt cú chuyển FX và hiệu ứng không chạy (24-11). giuCanh tự nhường khi đang ở cảnh FX.
    clearTimeout(v.henGiu);
    v.henGiu = setTimeout(() => giuCanh(v), treGiuCanh);
    nhanPhim(v, v.cfg.phimTat?.moMan);
    // Bộ FX mở màn chạy trước; bộ lặp bắt đầu sau đó (Studio xếp hàng nối tiếp).
    chayFx(v.cfg.hieuUng.fxMoMan).then((kq) => {
      const t = Number(kq?.tong);
      henLapFx(v, Number.isFinite(t) && t > 0 ? t * 1000 + 250 : 0);
    });
    phatDoi(v, giay, ms, info, true);
    bao(v);
    return true;
  }
  function doiGio(v, giay, info = {}) {
    if (!v.dongHo.chay) return false;
    const ms = Number(giay) * 1000 || 0;
    const truoc = v.dongHo.conLai();
    // Trừ về 0: báo thẻ "−20s" TRƯỚC rồi mới khép màn (đi thẳng, không qua sự kiện "het" của đồng hồ).
    if (truoc + ms <= 0) {
      v.tongTru += truoc;
      ghiLichSu(v, giay, -truoc, info);
      phatDoi(v, giay, -truoc, info);
      ketThuc(v, "het-gio");
      return true;
    }
    const thuc = v.dongHo.cong(ms, { tran: tranMs(v) });
    if (thuc > 0) v.tongCong += thuc;
    else v.tongTru -= thuc;
    ghiLichSu(v, giay, thuc, info);
    phatDoi(v, giay, thuc, info);
    bao(v);
    return true;
  }
  function ketThuc(v, lyDo = "tay") {
    const daChay = v.dongHo.chay || v.vuaHet; // vuaHet: đồng hồ tự về 0 (đã tự dừng) — xem hetGio
    v.vuaHet = false;
    v.dongHo.dung();
    clearTimeout(v.henLap);
    clearTimeout(v.henGiu);
    v.henLap = null;
    if (!daChay) return false;
    traCanh(v);
    nhanPhim(v, v.cfg.phimTat?.het);
    chayFx(v.cfg.hieuUng.fxHet, "het");
    io?.emit("tro-choi-het", { id: v.cfg.id, lyDo, tongCong: v.tongCong, tongTru: v.tongTru });
    bao(v);
    return true;
  }
  // Bấm phím tắt (không chặn đồng hồ): lỗi (Mac chưa cấp quyền Trợ năng…) báo về trang trò chơi.
  function nhanPhim(v, phim) {
    if (!phim) return;
    bamPhim(phim).catch((e) => {
      console.warn("[tro-choi] phím tắt", phim, e.message);
      io?.emit("tro-choi-loi-phim", { id: v.cfg.id, phim, loi: e.message });
    });
  }
  function hetGio(v) {
    v.vuaHet = true;
    try {
      kieuCua(v).khiHet?.(taoCtx(v));
    } catch {}
    ketThuc(v, "het-gio");
  }
  function taoCtx(v) {
    return {
      cfg: v.cfg.rieng,
      dangChay: () => v.dongHo.chay,
      conLaiMs: () => v.dongHo.conLai(),
      moMan: (giay, info) => moMan(v, giay, info),
      doiGio: (giay, info) => doiGio(v, giay, info),
      ketThuc: (lyDo) => ketThuc(v, lyDo),
      duLieu: v.duLieu,
      khopQua,
      baoDoi: () => bao(v),
    };
  }
  function giaoQua(v, qua) {
    try {
      kieuCua(v).nhanQua(taoCtx(v), qua);
    } catch (err) {
      console.error(`[tro-choi] ${v.cfg.id}:`, err);
    }
  }
  // "Quà vừa nhận" (26-11-2026): partner báo "bấm tay thì chạy, lên quà là không chạy" — quà thật bị bỏ qua
  // IM LẶNG (cầu dao tắt / trò tắt / món không có trong luật). Nay mỗi trò nhớ 8 món gần nhất kèm kết quả,
  // trang cài trò hiện ra để thấy ngay vì sao quà không làm gì.
  function ghiQuaNhan(v, qua, ketQua, ok) {
    v.quaGanDay = [
      { luc: gio(), ten: qua.ten || (qua.maQua ? "#" + qua.maQua : "?"), soMon: qua.soMon || 1, nguoi: qua.nguoi || null, thu: Boolean(qua.thu), ketQua, ok },
      ...(v.quaGanDay || []),
    ].slice(0, 8);
    // Sự kiện riêng cho trang cài trò — KHÔNG phát lại "tro-choi" (lớp phủ OBS vẽ lại mỗi món quà là thừa).
    io?.emit("tro-choi-qua", { id: v.cfg.id, quaGanDay: v.quaGanDay });
  }
  function giaoMoiTro(qua) {
    // cầu dao "Hiệu ứng tự động" tắt: quà thật không chạy trò
    if (!qua.thu && dangBat() === false) {
      for (const v of van.values()) {
        ghiQuaNhan(v, qua, "Bỏ qua — công tắc “Hiệu ứng tự động” đang TẮT", false);
      }
      return;
    }
    for (const v of van.values()) {
      if (!v.cfg.bat) {
        ghiQuaNhan(v, qua, "Bỏ qua — trò đang tắt (ô “Bật trò” chưa tick)", false);
        continue;
      }
      const truoc = v.lichSu.length + "|" + v.dongHo.chay;
      giaoQua(v, qua);
      const doi = v.lichSu.length + "|" + v.dongHo.chay !== truoc;
      ghiQuaNhan(
        v,
        qua,
        doi ? "Đã nhận" : v.dongHo.chay ? "Không làm gì — món này không có trong danh sách quà của trò" : "Không mở màn — món này không có trong danh sách quà, hoặc là quà trừ giờ (chỉ tác dụng khi màn đang chạy)",
        doi
      );
    }
  }

  // ---------------- quà từ GumballZ Live ----------------
  function chuanQua(evt, soMon) {
    const m = evt?.meta || {};
    let tenKhac = [];
    try {
      tenKhac = [...(deps.tenCuaQua?.(evt) || [])];
    } catch {}
    return {
      maQua: m.giftId != null ? String(m.giftId) : null,
      ten: String(evt?.value || ""),
      tenKhac,
      soMon,
      nguoi: evt?.user ? String(evt.user).slice(0, 60) : null,
      avatar: anhHopLe(m.avatar),
      anh: m.giftId != null ? anhHopLe(anhQua(String(m.giftId))) : null,
      kc: Number.isFinite(Number(m.diamonds)) && m.diamonds != null ? Number(m.diamonds) : null,
      thu: Boolean(m.thu),
      khoa: m.chuoi || null,
    };
  }
  // Tin giữa chuỗi combo: repeatCount = số món của CẢ chuỗi tới giờ → cộng phần mới.
  function nhanComboBuoc(evt) {
    if (evt?.type !== "gift" || !van.size) return;
    const khoa = evt.meta?.chuoi;
    if (!khoa) return;
    const bayGio = gio();
    for (const [k, x] of daTinh) if (bayGio - x.luc > SONG_CHUOI_MS) daTinh.delete(k);
    const dem = Math.max(1, Number(evt.meta?.repeatCount) || 1);
    const c = daTinh.get(khoa) || { n: 0, luc: 0 };
    c.luc = bayGio;
    const them = dem - c.n;
    if (them > 0) c.n = dem;
    daTinh.set(khoa, c);
    if (them > 0) giaoMoiTro(chuanQua(evt, them));
  }
  // Tin chót của chuỗi (hoặc quà lẻ): chỉ bù phần chuỗi chưa cộng.
  function nhanSuKien(evt) {
    if (evt?.type !== "gift" || !van.size) return;
    const dem = Math.max(1, Number(evt.meta?.repeatCount) || 1);
    const khoa = evt.meta?.chuoi;
    const c = khoa ? daTinh.get(khoa) : null;
    if (c) daTinh.delete(khoa);
    const them = c ? dem - c.n : dem;
    if (them > 0) giaoMoiTro(chuanQua(evt, them));
  }

  // ---------------- API ----------------
  function layVan(id) {
    const v = van.get(String(id || ""));
    if (!v) throw loi("Không thấy trò chơi này.", 404);
    return v;
  }
  return {
    nhanComboBuoc,
    nhanSuKien,
    datIo(x) {
      io = x;
    },
    // Nhập cấu hình / khôi phục: đọc lại (màn đang chạy dừng — cấu hình có thể đã khác hẳn).
    napLai() {
      for (const v of van.values()) if (v.dongHo.chay) ketThuc(v, "nap-lai");
      nap();
      for (const v of van.values()) bao(v);
      baoDs();
    },
    guiChoSocket(s) {
      for (const v of van.values()) s.emit("tro-choi", trangThai(v));
      s.emit("tro-choi-ds", { ds: [...van.values()].map(tomTat) });
    },
    trangThai: (id) => trangThai(layVan(id)),
    ds: () => ({ ds: [...van.values()].map(trangThai), kieu: kieuDs.tomTat(), mau: tomTatMau() }),
    // mau (23-11-2026): tạo từ mẫu điền sẵn (server/tro-choi/mau.js), vd "nhot-tu".
    tao({ kieu, ten, mau } = {}) {
      const m = mau && Object.hasOwn(MAU_TRO, mau) ? MAU_TRO[mau] : null;
      if (mau && !m) throw loi("Mẫu trò chơi không có.");
      const k = kieuDs.lay(m ? m.kieu : kieu);
      if (!k) throw loi("Kiểu trò chơi không có.");
      if (van.size >= TOI_DA_TRO) throw loi(`Tối đa ${TOI_DA_TRO} trò chơi.`, 409);
      const moi = cauHinhMoi(k, ten || m?.ten);
      const v = themVan(m ? lamSach({ ...m.cfg(), ...(ten ? { ten } : {}) }, moi, k) : moi);
      luu();
      bao(v);
      return trangThai(v);
    },
    sua(id, p = {}) {
      const v = layVan(id);
      const canhCu = v.cfg.hieuUng.canh;
      const lapCu = v.cfg.hieuUng.fxLap;
      v.cfg = lamSach(p, v.cfg, kieuCua(v));
      // Kiểu nào có danh sách quà (rieng.qua) mà món thiếu ảnh: điền ảnh từ kho quà theo mã — dải "quà nào
      // làm gì" trên sóng cần icon.
      if (Array.isArray(v.cfg.rieng?.qua)) {
        for (const q of v.cfg.rieng.qua) if (!q.anh && q.maQua) q.anh = anhHopLe(anhQua(q.maQua));
      }
      luu();
      if (v.dongHo.chay && !v.cfg.bat) ketThuc(v, "tat");
      else if (v.dongHo.chay) {
        if (canhCu !== v.cfg.hieuUng.canh) traCanh(v).then(() => giuCanh(v));
        if (lapCu !== v.cfg.hieuUng.fxLap) henLapFx(v, 0);
      }
      bao(v);
      return trangThai(v);
    },
    xoa(id) {
      const v = layVan(id);
      ketThuc(v, "xoa");
      van.delete(v.cfg.id);
      luu();
      io?.emit("tro-choi-xoa", { id: v.cfg.id });
      baoDs();
      return { ok: true };
    },
    dieuChinh(id, giay) {
      const v = layVan(id);
      const g = Math.round(Number(giay));
      if (!Number.isFinite(g) || g === 0 || Math.abs(g) > TRAN_TOI_DA) throw loi("Số giây không hợp lệ.");
      const info = { nguoi: "Chủ phòng", nguon: "tay" };
      const ok = v.dongHo.chay ? doiGio(v, g, info) : g > 0 && moMan(v, g, info);
      if (!ok) throw loi("Màn chưa chạy — bấm một nút cộng giờ để mở màn.", 409);
      return trangThai(v);
    },
    // Bắn thử một món như người xem vừa tặng — chạy cả khi trò đang tắt (người dùng tự bấm).
    thu(id, { maQua, ten, anh, soMon } = {}) {
      const v = layVan(id);
      const qua = { maQua: maQua ? String(maQua).slice(0, 40) : null, ten: chuoi(String(ten || ""), 80), tenKhac: [], soMon: soNguyen(soMon, 1, 99, 1), nguoi: "Bắn thử", avatar: null, anh: anhHopLe(anh), kc: null, thu: true, khoa: null };
      const truoc = v.lichSu.length + "|" + v.dongHo.chay;
      giaoQua(v, qua);
      if (!v.dongHo.chay && v.lichSu.length + "|" + v.dongHo.chay === truoc) {
        throw loi("Món này không mở được màn (quà trừ giờ chỉ có tác dụng khi màn đang chạy).", 409);
      }
      // Bắn thử luôn chạy, kể cả khi quà THẬT sẽ bị bỏ qua — nói rõ để khỏi tưởng "thử chạy là quà sẽ chạy".
      const canhBao = [];
      if (!v.cfg.bat) canhBao.push("Trò đang TẮT (ô “Bật trò” chưa tick) — quà thật sẽ KHÔNG chạy trò này.");
      if (dangBat() === false) canhBao.push("Công tắc “Hiệu ứng tự động” đang TẮT — quà thật sẽ KHÔNG chạy.");
      return canhBao.length ? { ...trangThai(v), canhBao } : trangThai(v);
    },
    tamDung(id, bat) {
      const v = layVan(id);
      v.dongHo.datTamDung(bat);
      bao(v);
      return trangThai(v);
    },
    ketThuc(id) {
      const v = layVan(id);
      ketThuc(v, "tay");
      return trangThai(v);
    },
    _thu: { van, khopQua, traCanhSot },
  };
}

module.exports = { taoQuanLy, khopQua, KHOA, KHOA_TRA, RE_ID };
