// Cửa hàng bộ FX (chợ): đăng bán bộ của mình, xem "bộ đã đăng", mua bộ người khác bằng KC, tải về + nhập.
//
// Mọi thứ đi qua máy chủ GumballZ ({GOC}/api/app/fx/…, xác thực bằng token thiết bị trong tai-khoan.js):
//   tai-len   → xin URL ký sẵn, Studio PUT thẳng gói + ảnh bìa lên kho (R2)
//   nop       → nộp bộ, chờ GumballZ duyệt (nộp lại = kèm boId)
//   cua-toi   → bộ mình đã đăng (trạng thái duyệt, lượt mua, KC kiếm được) + bộ đã mua
//   cua-hang  → bộ đang bán
//   mua       → trừ KC (khoá chống trừ đôi do Studio sinh)
//   quyen-tai → URL tải gói (5 phút) cho tác giả / người đã mua / bộ miễn phí
//   go        → gỡ bộ khỏi cửa hàng
//
// Gói đem bán được đóng bằng dongGoi(…, { deBan: true }): KHÔNG kèm câu lệnh vẽ AI.
// Studio không tự trừ / cộng KC — mọi con số là của máy chủ.
const fs = require("node:fs");
const path = require("node:path");
// Cửa hàng FX chạy qua máy chủ cloud GumballZ — đã gỡ cùng tai-khoan.js khi gộp vào Live.
// Stub giữ đúng interface cũ: mọi gọi cloud trả lỗi rõ ràng (503) thay vì treo;
// phần soát / đóng gói bộ tại máy vẫn chạy bình thường.
const taiKhoan = {
  GOC: "",
  daDangNhap: () => false,
  goi: async () => {
    throw Object.assign(new Error("Cửa hàng hiệu ứng cần tài khoản cloud — chưa khả dụng trong bản gộp GumballZ Live."), { status: 503 });
  },
};
const caiDat = require("./cai-dat");
const goiFx = require("./goi-fx");
const { dongGoiBanThu, anhCanThu } = require("./ban-thu");
const { MAU } = require("../../public/shared/mau-filter");

const KHOA_DA_DANG = "cho_fx_da_dang"; // { [id bộ tại máy]: { boId, lanNop, phienBan, giaKc, luc } }
const GOI_TOI_DA = 60 * 1024 * 1024;
const BIA_TOI_DA = 2 * 1024 * 1024;
// Ảnh bìa động (webm, không tiếng, 4–6 giây) — khớp web GIOI_HAN_TEP.biaDong.
const BIA_DONG_TOI_DA = 4 * 1024 * 1024;
const GIA_TOI_THIEU = 20, GIA_TOI_DA = 2000;
const TAI_VE_TOI_DA = 80 * 1024 * 1024;
const KIEU_BIA = { "image/png": true, "image/jpeg": true, "image/webp": true };
// Danh mục ở Cửa hàng — cùng nội dung web trả trong gioiHan.danhMuc (src/lib/fx-cho/bo.ts DANH_MUC).
const DANH_MUC = [
  { ma: "troll", ten: "Troll idol" },
  { ma: "cam-on", ten: "Cảm ơn quà" },
  { ma: "tinh-cam", ten: "Tình cảm" },
  { ma: "chay-no", ten: "Cháy nổ" },
  { ma: "vui-nhon", ten: "Vui nhộn" },
  { ma: "khac", ten: "Khác" },
];
const MA_DANH_MUC = new Set(DANH_MUC.map((x) => x.ma));

const loi = (thongBao, status = 400, them = {}) => Object.assign(new Error(thongBao), { status, them });

// "data:video/webm;base64,…" → Buffer đã kiểm (đầu EBML 1A 45 DF A3, ≤ 4 MB). Trống: batBuoc → lỗi, không thì null.
function docBiaDong(dataUrl, { batBuoc = false } = {}) {
  if (dataUrl == null || dataUrl === "") {
    if (batBuoc) throw loi("Chưa có video bìa động.", 400, { ma: "bia-dong-hong" });
    return null;
  }
  const m = /^data:video\/webm(?:;codecs=[\w.,]+)?;base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl));
  if (!m) throw loi("Video bìa động hỏng — quay lại hoặc bỏ bìa động rồi đăng.", 400, { ma: "bia-dong-hong" });
  // Ước lượng cỡ trước khi giải mã (chặn sớm chuỗi khổng lồ).
  if (Math.floor((m[1].length * 3) / 4) > BIA_DONG_TOI_DA + 3) throw loi("Video bìa nặng quá 4 MB — quay lại hoặc bỏ bìa động.", 413, { ma: "qua-nang" });
  const du = Buffer.from(m[1], "base64");
  if (du.length > BIA_DONG_TOI_DA) throw loi("Video bìa nặng quá 4 MB — quay lại hoặc bỏ bìa động.", 413, { ma: "qua-nang" });
  if (du.length < 64 || du.readUInt32BE(0) !== 0x1a45dfa3) throw loi("Video bìa động hỏng — quay lại hoặc bỏ bìa động rồi đăng.", 400, { ma: "bia-dong-hong" });
  return du;
}

// Gọi máy chủ GumballZ; đổi câu mời đăng nhập cho đúng ngữ cảnh cửa hàng.
async function goiCho(duong, tuyChon) {
  try {
    return await taiKhoan.goi(duong, tuyChon);
  } catch (err) {
    if (err.message === "can-dang-nhap") err.them = { ...(err.them || {}), thongBao: "Đăng nhập tài khoản GumballZ để dùng Cửa hàng hiệu ứng." };
    throw err;
  }
}

// ---------------- soát bộ trước khi đăng ----------------
function thoiLuongMs(bo) {
  let m = 0;
  for (const tr of bo.tracks || []) {
    if (Array.isArray(tr.keyframes) && tr.keyframes.length) m = Math.max(m, ...tr.keyframes.map((k) => Number(k.t) || 0));
    else m = Math.max(m, (Number(tr.t) || 0) + (Number(tr.giay) || 0.3));
  }
  return Math.min(600000, Math.max(0, Math.round((m + 0.3) * 1000)));
}

// Plugin OBS mà bộ cần (id khớp server/cai-plugin.js) — suy từ track.
function canPlugin(bo) {
  const ds = new Set();
  for (const tr of bo.tracks || []) {
    if (tr.loai === "filter" && MAU[tr.mau]?.loai === "shader_filter") ds.add("obs-shaderfilter");
    if (tr.loai === "tach-nen" && tr.cach !== "phong-xanh") ds.add("obs-backgroundremoval");
  }
  return [...ds];
}

// Điểm trên mặt mà người mua phải khoanh: mọi "@ten" trong track + tâm của filter biến dạng.
function canDiem(bo) {
  const ds = new Set();
  for (const m of JSON.stringify(bo.tracks || []).matchAll(/"@([A-Za-z0-9_]{1,40})/g)) ds.add(m[1]);
  for (const tr of bo.tracks || []) {
    if (tr.loai === "filter" && MAU[tr.mau]?.coTam) ds.add(String(tr.tam || "@ma").replace(/^@/, "").split(".")[0].replace(/[^\w]/g, "").slice(0, 40) || "ma");
  }
  return [...ds].slice(0, 40);
}

function daDang() {
  const d = caiDat.get(KHOA_DA_DANG, {});
  return d && typeof d === "object" ? d : {};
}
function ghiDaDang(id, giaTri) {
  const d = { ...daDang() };
  if (giaTri) d[id] = giaTri;
  else delete d[id];
  caiDat.set(KHOA_DA_DANG, d);
}

function gan(app, { boc, docBo, thuMucBo, chiXem, nhapGoiTuBuffer, dsBo, banThu, boDaNuong = (b) => b, heSoChinh = () => null, duongBiaDong = () => null }) {
  // Soát một bộ: thiếu gì thì chưa đăng được. Trả cả gói đã đóng (để khỏi đóng hai lần).
  // boBan = bộ đã NƯỚNG chỉnh nhanh của tác giả (to/nhanh/mạnh) — gói bán, bản thử, thoiLuongMs đều theo nó.
  // bo.json trên máy tác giả và hệ số của tác giả giữ nguyên → nộp lại không bị nướng hai lần.
  function soat(id) {
    const bo = docBo(id);
    const boBan = boDaNuong(bo);
    const thuMuc = thuMucBo(id);
    const thieu = [];
    if (bo.mau === true || chiXem(bo)) thieu.push("Đây là hiệu ứng có sẵn của GumballZ — bấm “Làm bản của tôi” để có bản riêng rồi mới bán.");
    if (bo.nguonCho && bo.nguonCho.vaiTro !== "tac-gia") thieu.push("Hiệu ứng này bạn mua ở Cửa hàng — không bán lại được.");
    const ten = String(bo.ten || "").trim();
    if (ten.length < 3 || ten.length > 80) thieu.push("Tên hiệu ứng phải dài 3–80 ký tự (sửa ở ô tên phía trên).");
    if (!(bo.tracks || []).length) thieu.push("Hiệu ứng chưa có gì để chạy — thêm món đồ / âm thanh rồi mới bán.");
    const elDung = new Set((bo.tracks || []).filter((t) => t.loai === "overlay" && t.element).map((t) => t.element));
    for (const e of bo.elements || []) if (elDung.has(e.id) && !e.anh && !e.chu) thieu.push(`Món đồ “${e.ten || e.id}” chưa có hình.`);
    const mat = goiFx.tepDangDung(bo).filter((t) => !fs.existsSync(path.join(thuMuc, t)));
    if (mat.length) thieu.push("Thiếu tệp của hiệu ứng: " + mat.slice(0, 5).join(", ") + (mat.length > 5 ? "…" : ""));
    let du = null;
    try {
      du = goiFx.dongGoi(thuMuc, boBan, { deBan: true });
      if (du.length > GOI_TOI_DA) thieu.push(`Hiệu ứng nặng ${(du.length / 1048576).toFixed(1)} MB — Cửa hàng chỉ nhận tối đa ${GOI_TOI_DA / 1048576} MB. Giảm bớt / nén hình và tiếng.`);
    } catch (err) {
      thieu.push("Không đóng gói được: " + err.message);
    }
    return {
      bo, boBan, du,
      kq: {
        duoc: thieu.length === 0,
        thieu,
        ten,
        moTa: String(bo.moTa || "").slice(0, 1000),
        canPlugin: canPlugin(bo),
        canDiem: canDiem(bo),
        thoiLuongMs: thoiLuongMs(boBan),
        chinhNhanh: heSoChinh(id), // null = chưa chỉnh; có thì gói bán đã theo đúng hệ số này
        biaDong: duongBiaDong(id), // video bìa động đã quay lưu tại máy (null nếu chưa có)
        dungLuong: du ? du.length : 0,
        soTep: goiFx.tepDangDung(bo).length,
        daDang: daDang()[id] || null,
        // Ảnh để giao diện thu nhỏ (canvas, cạnh dài ≤ 256 px) làm bản thử — ảnh món đồ + ảnh nền đang dùng.
        anhThu: anhCanThu(bo).filter((t) => fs.existsSync(path.join(thuMuc, t))).map((t) => ({ ten: t, url: `/bo-hieu-ung/${bo.id}/${encodeURIComponent(t)}` })),
        danhMuc: DANH_MUC,
        gioiHan: { giaToiThieu: GIA_TOI_THIEU, giaToiDa: GIA_TOI_DA, phanTramTacGia: 50, goiToiDa: GOI_TOI_DA, biaToiDa: BIA_TOI_DA, biaDongToiDa: BIA_DONG_TOI_DA },
      },
    };
  }

  // Bộ trên máy nào ứng với bộ nào trên cửa hàng (đã tải về / đã đăng) — để giao diện hiện "Mở" thay vì tải lại.
  function banDoTaiMay() {
    const m = new Map();
    const dd = daDang();
    for (const { id } of dsBo()) {
      try {
        const b = docBo(id);
        if (b.nguonCho?.boId) m.set(b.nguonCho.boId, id);
        if (dd[id]?.boId && !m.has(dd[id].boId)) m.set(dd[id].boId, id);
      } catch {}
    }
    return m;
  }
  const ganTaiMay = (ds) => {
    const m = banDoTaiMay();
    return (Array.isArray(ds) ? ds : []).map((b) => ({ ...b, taiMay: m.get(b.id) || null }));
  };

  app.get("/api/bo/:id/kiem-dang-ban", boc(async (req) => soat(String(req.params.id)).kq));

  // Đăng bán: { giaKc, moTa?, bia: "data:image/…;base64,…", biaDong?: "data:video/webm;base64,…" }
  // → đóng gói bản bán, tải lên, nộp duyệt. Bìa động hỏng / quá nặng → 400/413 (giao diện cho bỏ rồi đăng lại);
  // web chưa nhận bìa động hoặc tải lên lỗi → vẫn đăng, kết quả có `canhBao`.
  app.post("/api/bo/:id/dang-ban", boc(async (req) => {
    const id = String(req.params.id);
    if (!taiKhoan.daDangNhap()) throw loi("Cửa hàng hiệu ứng cần tài khoản cloud — chưa khả dụng trong bản gộp GumballZ Live.", 503, { thongBao: "Cửa hàng hiệu ứng cần tài khoản cloud — chưa khả dụng trong bản gộp GumballZ Live." });
    const { boBan, du, kq } = soat(id);
    const bo = boBan;
    if (!kq.duoc) throw loi(kq.thieu[0], 400, { thieu: kq.thieu });
    const giaKc = Number(req.body?.giaKc);
    if (!Number.isInteger(giaKc) || !(giaKc === 0 || (giaKc >= GIA_TOI_THIEU && giaKc <= GIA_TOI_DA))) throw loi(`Giá phải là 0 (tặng miễn phí) hoặc từ ${GIA_TOI_THIEU} đến ${GIA_TOI_DA} KC.`, 400, { ma: "gia-sai" });
    const moTa = String(req.body?.moTa ?? bo.moTa ?? "").trim().slice(0, 1000);
    const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.bia || ""));
    if (!m || !KIEU_BIA[m[1]]) throw loi("Thiếu ảnh bìa (PNG, JPG hoặc WEBP) — chụp từ khung xem trước hoặc chọn một ảnh.", 400, { ma: "thieu-bia" });
    const danhMuc = MA_DANH_MUC.has(req.body?.danhMuc) ? req.body.danhMuc : "khac";
    const bia = Buffer.from(m[2], "base64");
    const dung = m[1] === "image/png" ? bia.readUInt32BE(0) === 0x89504e47 : m[1] === "image/jpeg" ? bia.readUInt16BE(0) === 0xffd8 : bia.subarray(0, 4).toString("latin1") === "RIFF" && bia.subarray(8, 12).toString("latin1") === "WEBP";
    if (bia.length < 100 || !dung) throw loi("Ảnh bìa hỏng — chụp / chọn lại.", 400, { ma: "thieu-bia" });
    if (bia.length > BIA_TOI_DA) throw loi("Ảnh bìa nặng quá 2 MB — chọn ảnh nhỏ hơn.", 413, { ma: "qua-nang" });
    let biaDong = docBiaDong(req.body?.biaDong);
    let canhBao = null;

    // Bản thử (tuỳ chọn): giao diện gửi ảnh thu nhỏ, máy chủ này dựng gói (server/ban-thu.js). Hỏng thì vẫn đăng bán, chỉ báo.
    const banThuKq = { co: false };
    let thu = null;
    if (req.body?.banThu) {
      const r = dongGoiBanThu(thuMucBo(id), bo, req.body.banThu?.anh, kq.thoiLuongMs);
      if (r.du) thu = r.du;
      else banThuKq.canhBao = r.canhBao;
    }

    const tl = await goiCho("/api/app/fx/tai-len", { method: "POST", body: {
      goi: { dungLuong: du.length }, bia: { kieu: m[1], dungLuong: bia.length },
      ...(thu ? { thu: { dungLuong: thu.length } } : {}),
      ...(biaDong ? { biaDong: { kieu: "video/webm", dungLuong: biaDong.length } } : {}),
    } });
    if (!tl?.goi?.url || !tl?.bia?.url) throw loi("Máy chủ không cấp chỗ tải lên — thử lại sau.", 502);
    if (thu && !tl.thu?.url) {
      thu = null; // web cũ chưa biết bản thử
      banThuKq.canhBao = "Máy chủ chưa nhận bản thử.";
    }
    await dua(tl.goi.url, du, tl.goi.kieu || "application/zip");
    await dua(tl.bia.url, bia, tl.bia.kieu || m[1]);
    if (thu) {
      try {
        await dua(tl.thu.url, thu, tl.thu.kieu || "application/zip");
      } catch (err) {
        thu = null;
        banThuKq.canhBao = "Không tải được bản thử lên: " + err.message;
      }
    }
    if (thu) Object.assign(banThuKq, { co: true, dungLuong: thu.length });
    if (biaDong && !tl.biaDong?.url) {
      biaDong = null; // web cũ chưa biết bìa động
      canhBao = "Cửa hàng chưa nhận ảnh bìa động — hiệu ứng vẫn được đăng với ảnh tĩnh.";
    }
    if (biaDong) {
      try {
        await dua(tl.biaDong.url, biaDong, tl.biaDong.kieu || "video/webm");
      } catch {
        biaDong = null;
        canhBao = "Cửa hàng chưa nhận ảnh bìa động (tải lên bị lỗi) — hiệu ứng vẫn được đăng với ảnh tĩnh.";
      }
    }

    const cu = daDang()[id] || null;
    const lanNop = (cu?.lanNop || 0) + 1;
    const than = {
      ten: kq.ten, moTa, giaKc,
      tepKey: tl.goi.key, biaKey: tl.bia.key,
      thoiLuongMs: kq.thoiLuongMs, canPlugin: kq.canPlugin, canDiem: kq.canDiem,
      phienBan: `1.${lanNop - 1}.0`,
      danhMuc,
      ...(thu ? { tepThuKey: tl.thu.key } : {}),
      ...(biaDong && tl.biaDong?.key ? { biaDongKey: tl.biaDong.key } : {}),
    };
    let d;
    try {
      d = await goiCho("/api/app/fx/nop", { method: "POST", body: cu?.boId ? { ...than, boId: cu.boId } : than, hanMs: 60000 });
    } catch (err) {
      // Bộ cũ trên cửa hàng không còn / thuộc tài khoản khác (đổi tài khoản) → nộp như bộ mới.
      if (!(cu?.boId && err.status === 404)) throw err;
      d = await goiCho("/api/app/fx/nop", { method: "POST", body: than, hanMs: 60000 });
    }
    if (!d?.bo?.id) throw loi("Máy chủ không trả mã hiệu ứng sau khi gửi — xem lại ở mục “Hiệu ứng tôi đang bán”.", 502);
    ghiDaDang(id, { boId: d.bo.id, lanNop, phienBan: d.bo.phienBan || than.phienBan, giaKc: d.bo.giaKc ?? giaKc, danhMuc: d.bo.danhMuc || danhMuc, luc: new Date().toISOString() });
    return {
      bo: d.bo, note: d.note || "", nopLai: !!cu?.boId, dungLuong: du.length, danhMuc, banThu: banThuKq,
      biaDong: biaDong ? { co: true, dungLuong: biaDong.length } : { co: false },
      ...(canhBao ? { canhBao } : {}),
    };
  }));

  // Chưa đăng nhập → danh sách rỗng, KHÔNG ném 401 (trang Cửa hàng mở là gọi — đừng tự bật hộp đăng nhập).
  app.get("/api/cho/cua-toi", boc(async () => {
    if (!taiKhoan.daDangNhap()) return { bo: [], daMua: [], canDangNhap: true };
    const d = await goiCho("/api/app/fx/cua-toi");
    return { ...d, bo: ganTaiMay(d.bo), daMua: ganTaiMay(d.daMua) };
  }));

  // ?q=&trang=&danhMuc=&sapXep=moi|ban-chay&mienPhi=1 — giá trị lạ thì bỏ (web cũng tự bỏ qua).
  // Khách (chưa đăng nhập) gọi KHÔNG token → web trả bản khách; web cũ trả 401 → 200 rỗng + canDangNhap.
  app.get("/api/cho/cua-hang", boc(async (req) => {
    const q = String(req.query.q || "").trim().slice(0, 80);
    const trang = Math.max(1, Math.min(500, Number.parseInt(req.query.trang, 10) || 1));
    const ts = [`q=${encodeURIComponent(q)}`, `trang=${trang}`];
    const dm = String(req.query.danhMuc || "");
    if (MA_DANH_MUC.has(dm)) ts.push(`danhMuc=${encodeURIComponent(dm)}`);
    const sx = String(req.query.sapXep || "");
    if (sx === "moi" || sx === "ban-chay") ts.push(`sapXep=${sx}`);
    if (String(req.query.mienPhi || "") === "1") ts.push("mienPhi=1");
    const duong = `/api/app/fx/cua-hang?${ts.join("&")}`;
    const khach = async () => {
      try {
        return await goiCho(duong, { canToken: false });
      } catch (err) {
        if (err.status === 401) return null;
        throw err;
      }
    };
    let d;
    if (taiKhoan.daDangNhap()) {
      try {
        d = await goiCho(duong);
      } catch (err) {
        // Mã đăng nhập vừa hết hiệu lực (tai-khoan.js đã quên nó) → xem như khách thay vì bật hộp đăng nhập.
        if (err.message !== "can-dang-nhap") throw err;
        d = await khach();
      }
    } else d = await khach();
    const dangNhap = taiKhoan.daDangNhap();
    if (!d) return { bo: [], trang: 1, conNua: false, dangNhap: false, canDangNhap: true };
    return { ...d, bo: ganTaiMay(d.bo), dangNhap, ...(dangNhap ? {} : { canDangNhap: true }) };
  }));

  // Mua bằng KC. `khoa` do giao diện sinh MỘT lần cho mỗi lần bấm mua (bấm lại / rớt mạng không trừ đôi).
  app.post("/api/cho/mua", boc(async (req) => {
    const boId = String(req.body?.boId || "");
    const khoa = String(req.body?.khoa || "");
    if (!boId) throw loi("Thiếu mã hiệu ứng");
    if (!/^[A-Za-z0-9-]{8,64}$/.test(khoa)) throw loi("Thiếu khoá giao dịch");
    const than = { boId, khoa };
    if (Number.isInteger(req.body?.gia)) than.gia = req.body.gia;
    const d = await goiCho("/api/app/fx/mua", { method: "POST", body: than, hanMs: 30000 });
    return { ...d, ...(typeof d.soDu === "number" ? { vi: { soDu: d.soDu } } : {}) };
  }));

  // Xin quyền tải → tải gói → nhập thành một bộ trên máy.
  app.post("/api/cho/tai-ve", boc(async (req) => {
    const boId = String(req.body?.boId || "");
    if (!boId) throw loi("Thiếu mã hiệu ứng");
    const q = await goiCho("/api/app/fx/quyen-tai", { method: "POST", body: { boId } });
    if (!/^https?:\/\//i.test(String(q?.url || ""))) throw loi("Máy chủ không trả đường tải — thử lại sau.", 502);
    if (Number(q.dungLuong) > TAI_VE_TOI_DA) throw loi("Hiệu ứng quá nặng, không tải được.", 413);
    let r;
    try {
      r = await fetch(q.url, { signal: AbortSignal.timeout(180000) });
    } catch {
      throw loi("Tải hiệu ứng bị đứt giữa chừng — kiểm tra mạng rồi thử lại.", 502);
    }
    if (!r.ok) throw loi("Kho lưu trữ không trả hiệu ứng (mã " + r.status + ") — thử lại sau.", 502);
    if (Number(r.headers.get("content-length") || 0) > TAI_VE_TOI_DA) throw loi("Hiệu ứng quá nặng, không tải được.", 413);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > TAI_VE_TOI_DA) throw loi("Hiệu ứng quá nặng, không tải được.", 413);
    const vaiTro = q.vaiTro === "tac-gia" ? "tac-gia" : "nguoi-mua";
    const kq = nhapGoiTuBuffer(buf, { nguonCho: { boId, vaiTro, phienBan: q.phienBan || null, luc: new Date().toISOString() } });
    banThu?.donTheoBoId(boId); // đã có bản đầy đủ → bỏ bản thử cùng hiệu ứng
    return { ...kq, boId, vaiTro, phienBan: q.phienBan || null };
  }));

  app.post("/api/cho/go", boc(async (req) => {
    const boId = String(req.body?.boId || "");
    if (!boId) throw loi("Thiếu mã hiệu ứng");
    return goiCho("/api/app/fx/go", { method: "POST", body: { boId } });
  }));
}

// PUT thẳng lên URL ký sẵn (R2 hoặc kho của máy chủ dev). Không gửi token tài khoản tới đây.
async function dua(url, du, kieu) {
  if (!/^https?:\/\//i.test(String(url))) throw loi("Máy chủ trả đường tải lên lạ — thử lại sau.", 502);
  let r;
  try {
    r = await fetch(url, { method: "PUT", headers: { "Content-Type": kieu }, body: du, signal: AbortSignal.timeout(300000) });
  } catch {
    throw loi("Tải lên bị đứt giữa chừng — kiểm tra mạng rồi thử lại.", 502);
  }
  if (!r.ok) throw loi("Kho lưu trữ từ chối tệp tải lên (mã " + r.status + ") — thử lại sau.", 502);
}

module.exports = { gan, canPlugin, canDiem, thoiLuongMs, docBiaDong, DANH_MUC, BIA_DONG_TOI_DA };
