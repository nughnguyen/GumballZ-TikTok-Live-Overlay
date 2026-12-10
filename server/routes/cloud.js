// Cầu nối giữa giao diện quản trị và GumballZ Cloud.
//
// Trình duyệt KHÔNG gọi thẳng ra máy chủ đám mây, mà đi qua đây. Ba lý do:
// token thiết bị không cần lộ ra trang web, trang overlay/deck không dính dáng
// gì tới đám mây, và bản cấu hình gửi lên phải dựng từ database ở tiến trình
// này chứ không phải từ những gì trình duyệt đang hiển thị.
const express = require("express");
const fs = require("fs");
const os = require("os");
const path = require("path");
const cloud = require("../cloud");
const { videos, settings } = require("../models");
const { normalizeFilename, storageName, ALLOWED_VIDEO_EXTENSIONS } = require("../filenames");
const { cacTep } = require("../giai-nen");
const { timVideoTrung } = require("../video-trung");
const { UPLOADS_DIR, ensureDir } = require("../paths");
const {
  buildExport,
  previewImport,
  applyImport,
  validate,
  EXPORT_PARTS,
} = require("./settings-io");

// Lỗi từ cloud.js đã mang sẵn câu tiếng Việt. `needLogin` đi kèm để giao diện
// biết mở lại ô đăng nhập; nó cũng là thứ phân biệt 401 của đám mây với 401 của
// chính app này.
function sendCloudError(res, error) {
  const status = error?.needLogin ? 401 : 502;
  res.status(status).json({ error: error?.message || "Lỗi đám mây.", needLogin: Boolean(error?.needLogin) });
}

// Hàng danh mục "video-user": video cho hiệu ứng Vào phòng. Tải về vào KHO
// RIÊNG của mục đó (cột kho="vao-phong", không hiện ở Phát Video / Stream Deck)
// và ghi luôn vào danh sách kho của cấu hình Vào phòng.
const laVideoUser = (p) => p?.loai === "video-user";

module.exports = function createCloudRouter(io, { vaoPhong = null } = {}) {
  const router = express.Router();

  // Thêm id vào kho Vào phòng (giữ thứ tự, không trùng).
  function themVaoKhoVaoPhong(ids) {
    if (!vaoPhong || !ids.length) return;
    const cu = vaoPhong.config.kho || [];
    vaoPhong.setConfig({ kho: [...cu, ...ids.filter((id) => !cu.includes(id))] });
  }

  // ---- Ảnh đại diện TikTok của chủ phòng (26-11-2026, chủ xin hiện ảnh ở ô tài khoản) ----
  // settings "chu_phong" = {id, ten, avatar, luc} do vao-phong.js ghi mỗi lần kết nối live. Link CDN TikTok chỉ
  // sống ~2 ngày → lưu một bản tại DATA_DIR/anh-tiktok.bin; hết hạn thì lấy lại qua Chrome của app
  // (tiktok-avatar.js, cùng đường trang Donate) — tối đa 1 lần / 6 giờ. Đặt Ở ĐÂY (không tệp mới) để vá ngầm được.
  const { DATA_DIR } = require("../paths");
  const crypto = require("crypto");
  const TEP_ANH = path.join(DATA_DIR, "anh-tiktok.bin");
  const TEP_ANH_META = path.join(DATA_DIR, "anh-tiktok.json");
  const CDN_TIKTOK = /(^|\.)(tiktokcdn(-[a-z]+)?\.com|ibyteimg\.com|byteimg\.com)$/i;
  const { chuPhong, tiktokChoGiaoDien } = require("../tiktok-chu-phong");
  let dangLayAnh = null;
  async function anhTikTok() {
    const t = chuPhong();
    if (!t) return null;
    let meta = null;
    try {
      meta = JSON.parse(fs.readFileSync(TEP_ANH_META, "utf8"));
    } catch {}
    const coBan = fs.existsSync(TEP_ANH) && meta?.id === t.id;
    const banCu = () => (coBan ? { du: fs.readFileSync(TEP_ANH), kieu: meta.kieu || "image/jpeg" } : null);
    if (coBan && meta.url === t.avatar) return banCu();
    const luu = (du, kieu, them = {}) => {
      fs.writeFileSync(TEP_ANH, du);
      fs.writeFileSync(TEP_ANH_META, JSON.stringify({ id: t.id, url: t.avatar, kieu, luc: new Date().toISOString(), ...them }));
      return { du, kieu };
    };
    let u = null;
    try {
      u = new URL(t.avatar);
    } catch {}
    if (u && u.protocol === "https:" && CDN_TIKTOK.test(u.hostname)) {
      try {
        const r = await fetch(u, { signal: AbortSignal.timeout(10000), redirect: "error" });
        const kieu = String(r.headers.get("content-type") || "").split(";")[0];
        if (r.ok && /^image\/(jpeg|png|webp|gif|avif)$/.test(kieu)) {
          const du = Buffer.from(await r.arrayBuffer());
          if (du.length > 0 && du.length <= 3 * 1024 * 1024) return luu(du, kieu);
        }
      } catch {}
    }
    if (coBan && meta?.quaChromeLuc && Date.now() - Date.parse(meta.quaChromeLuc) < 6 * 3600_000) return banCu();
    try {
      const { type, body } = await require("../tiktok-avatar").layAnhTiktok(t.id);
      if (/^image\//.test(type || "") && body?.length && body.length <= 3 * 1024 * 1024) return luu(Buffer.from(body), type, { quaChromeLuc: new Date().toISOString() });
    } catch {}
    return banCu();
  }
  router.get("/anh-tiktok", async (_req, res) => {
    try {
      dangLayAnh ||= anhTikTok().finally(() => (dangLayAnh = null));
      const a = await dangLayAnh;
      if (!a) return res.status(404).end();
      res.set("Cache-Control", "private, max-age=3600").type(a.kieu).send(a.du);
    } catch {
      res.status(404).end();
    }
  });

  router.post("/backup", async (req, res) => {
    const asked = Array.isArray(req.body?.parts)
      ? req.body.parts.filter((p) => EXPORT_PARTS.includes(p))
      : [];
    const parts = asked.length ? asked : EXPORT_PARTS;

    try {
      const data = await cloud.pushBackup(buildExport(parts), req.body?.note);
      res.json(data);
    } catch (error) {
      sendCloudError(res, error);
    }
  });

  router.get("/backups", async (_req, res) => {
    try {
      res.json(await cloud.listBackups());
    } catch (error) {
      sendCloudError(res, error);
    }
  });

  // Xem trước MỘT bản trên đám mây, đối chiếu với kho video của máy này. Không
  // đụng vào database — người dùng phải biết mình sắp đổi lấy cái gì trước khi
  // luật và ô Deck đang có bị thay sạch.
  router.get("/backups/:id", async (req, res) => {
    try {
      const { snapshot, config } = await cloud.fetchBackup(req.params.id);
      const loi = validate(config);
      if (loi) return res.status(400).json({ error: loi });
      res.json({ snapshot, preview: previewImport(config) });
    } catch (error) {
      sendCloudError(res, error);
    }
  });

  router.post("/backups/:id/restore", async (req, res) => {
    let config;
    try {
      ({ config } = await cloud.fetchBackup(req.params.id));
    } catch (error) {
      return sendCloudError(res, error);
    }

    const loi = validate(config);
    if (loi) return res.status(400).json({ error: loi });

    try {
      // Cùng một hàm mà nút "Nhập từ file" dùng — xem ghi chú ở settings-io.js.
      res.json(applyImport(config, io));
    } catch (error) {
      res.status(500).json({ error: "Khôi phục thất bại: " + (error?.message || String(error)) });
    }
  });

  // --- Kho hiệu ứng ---------------------------------------------------------
  //
  // Một cửa hàng, hai nguồn hàng: hiệu ứng miễn phí do GumballZ phát hành trên
  // dịch vụ tài khoản, và hàng có giá bán trên TODO-GumballZ-domain. Máy chủ tài khoản
  // gộp sẵn hai thứ đó rồi mới trả xuống, nên phía này không bao giờ phải biết
  // website tồn tại — và cũng không bao giờ cầm khoá của nó.

  // Lỗi của cửa hàng khác lỗi hạ tầng: "chưa mua" (402) hay "hàng này miễn phí,
  // tải thẳng đi" (409) là những câu trả lời ĐÚNG, và giao diện dựa vào chính mã
  // trạng thái để biết nên hiện nút Mua hay nút Tải. Gộp hết thành 502 là ném đi
  // đúng phần thông tin cần dùng.
  function sendShopError(res, error) {
    if (error?.needLogin) {
      return res.status(401).json({ error: error.message, needLogin: true });
    }
    const status = error?.status >= 400 && error?.status < 500 ? error.status : 502;
    res.status(status).json({ ...(error?.data || {}), error: error?.message || "Lỗi cửa hàng." });
  }

  // Ghép "đã có trên máy này" theo TÊN GỐC — đúng cách settings-io.js ghép video
  // khi khôi phục cấu hình. Nhờ vậy một cấu hình mang từ máy khác sang sẽ tự nối
  // vào đúng hiệu ứng vừa tải.
  //
  // Gói combo không có một "tên gốc" để ghép: nó là N clip. App nhớ lại những
  // video nào đến từ gói đó (docGoiDaTai), và gói chỉ tính là "đã có" khi CẢ N
  // cái vẫn còn trong thư viện — xoá bớt một cái thì nút Tải về hiện lại để lấy
  // bù đúng cái thiếu.
  function danhDauDaCo(danhSach) {
    const ds = videos.list();
    const daCo = new Set(ds.map((v) => v.original_name));
    const conId = new Set(ds.map((v) => v.id));
    const goi = docGoiDaTai();
    return danhSach.map((p) => {
      if (p.goi) {
        const ids = goi[p.slug || p.id];
        return { ...p, daCo: Array.isArray(ids) && ids.length > 0 && ids.every((id) => conId.has(id)) };
      }
      return { ...p, daCo: daCo.has(p.originalName) };
    });
  }

  // settings "cua_hang_goi": { <slug>: [id video, …] } — clip nào của thư viện
  // đến từ gói nào (kể cả clip đã có sẵn từ trước, được gói dùng lại).
  function docGoiDaTai() {
    try {
      const o = JSON.parse(settings.get("cua_hang_goi") || "{}");
      return o && typeof o === "object" ? o : {};
    } catch {
      return {};
    }
  }
  function ghiGoiDaTai(slug, ids) {
    const o = docGoiDaTai();
    o[slug] = [...new Set(ids)];
    settings.set("cua_hang_goi", JSON.stringify(o));
  }

  // Tải một gói combo: zip về thư mục tạm, giải từng clip vào thư viện. Clip
  // đã có (trùng tên gốc, hoặc trùng từng byte với một video đang có) thì dùng
  // lại dòng cũ chứ không lưu thêm bản sao.
  async function taiGoi(product, id, bao, kho = null) {
    const tam = path.join(os.tmpdir(), `gumballz-goi-${Date.now()}-${process.pid}.zip`);
    try {
      // Gói to (vài trăm MB): kết nối đứt / đứng im thì xin link MỚI (link cũ
      // chỉ sống 5 phút) và tải lại, tối đa 3 lần, trước khi báo lỗi.
      for (let lan = 1; ; lan++) {
        try {
          const { url } = await cloud.xinQuyenTai(id);
          await cloud.downloadFromUrl(url, tam, bao);
          break;
        } catch (error) {
          if (!error?.dungIm || lan >= 3) throw error;
          console.warn(`[cua-hang] Tải gói ${id} đứt lần ${lan}, thử lại…`);
        }
      }

      const moi = [];
      const dungLai = [];
      for (const tep of cacTep(tam)) {
        const ten = normalizeFilename(tep.ten);
        if (!ALLOWED_VIDEO_EXTENSIONS.has(path.extname(ten).toLowerCase())) continue;

        const cungTen = videos.list().find((v) => v.original_name === ten);
        if (cungTen) {
          dungLai.push(cungTen);
          continue;
        }

        const filename = storageName(ten);
        const dich = path.join(ensureDir(UPLOADS_DIR), filename);
        try {
          fs.writeFileSync(`${dich}.dangtai`, tep.docRa());
          fs.renameSync(`${dich}.dangtai`, dich);
        } catch (error) {
          fs.rmSync(`${dich}.dangtai`, { force: true });
          throw error;
        }

        const trung = await timVideoTrung(dich, { boQua: filename });
        if (trung) {
          fs.rmSync(dich, { force: true });
          dungLai.push(trung);
          continue;
        }
        moi.push(
          videos.create({
            filename,
            original_name: ten,
            store_slug: product.slug || product.id || null,
            store_gia: product.mienPhi ? 0 : Number(product.gia) || 0,
            kho,
          })
        );
      }
      if (!moi.length && !dungLai.length) {
        throw Object.assign(new Error("Gói tải về không có video nào."), { giaiNen: true });
      }
      ghiGoiDaTai(product.slug || product.id, [...moi, ...dungLai].map((v) => v.id));
      return { videos: moi, dungLai, goi: true, daCoSan: moi.length === 0 };
    } finally {
      fs.rmSync(tam, { force: true });
      fs.rmSync(`${tam}.dangtai`, { force: true });
    }
  }

  // ?kho=vao-phong → chỉ "Bộ video User"; mặc định (Phát Video) thì bỏ chúng ra.
  router.get("/cua-hang", async (req, res) => {
    try {
      const kq = await cloud.listCuaHang();
      const vaoPhongKho = req.query.kho === "vao-phong";
      const ds = (kq.products || []).filter((p) => laVideoUser(p) === vaoPhongKho);
      res.json({ ...kq, quyenKhung: cloud.quyenKhung(), products: danhDauDaCo(ds) });
    } catch (error) {
      sendCloudError(res, error);
    }
  });

  // Đặt đơn cho một hiệu ứng có giá. Máy chủ trả lại mã đơn + ảnh QR VietQR;
  // tiền vào tài khoản thì SePay báo cho website, và app chỉ việc hỏi lại đơn.
  router.post("/cua-hang/dat-don", async (req, res) => {
    try {
      res.json(await cloud.datDon(String(req.body?.id || "")));
    } catch (error) {
      sendShopError(res, error);
    }
  });

  router.get("/cua-hang/don/:ma", async (req, res) => {
    try {
      const don = await cloud.traDon(req.params.ma);
      if (don.status === "PAID") await cloud.listCuaHang();
      res.json(don);
    } catch (error) {
      sendShopError(res, error);
    }
  });

  // Tải một hàng cửa hàng về thư viện (dùng chung cho nút Tải và Thiết lập nhanh — 23-11-2026).
  // Trả { status, body } như route cũ; lỗi đám mây / cửa hàng ném kèm `loaiLoi` để route chọn cách báo.
  async function taiVeSanPham(id) {
    let danhSach;
    try {
      ({ products: danhSach } = await cloud.listCuaHang());
    } catch (error) {
      throw Object.assign(error, { loaiLoi: "cloud" });
    }

    const product = danhSach.find((p) => p.id === id);
    if (!product) return { status: 404, body: { error: "Hiệu ứng này không còn trong kho." } };

    // Combo: một gói zip nhiều clip — đi đường riêng, giải nén vào thư viện.
    const kho = laVideoUser(product) ? "vao-phong" : null;
    if (product.goi) {
      const bao = (bytes, total) => io?.emit("cua-hang-tai", { id, bytes, total });
      try {
        const kq = await taiGoi(product, id, bao, kho);
        if (kho) themVaoKhoVaoPhong([...kq.videos, ...kq.dungLai].map((v) => v.id));
        io?.emit("cua-hang-tai", { id, done: true });
        return { status: kq.daCoSan ? 200 : 201, body: kq };
      } catch (error) {
        io?.emit("cua-hang-tai", { id, done: true });
        if (error?.giaiNen) return { status: 502, body: { error: error.message } };
        throw Object.assign(error, { loaiLoi: "shop" });
      }
    }

    // Đã có video trùng tên thì thôi. Tải lần nữa chỉ tạo ra hai dòng cùng tên
    // trong thư viện, và người dùng sẽ không phân biệt được cái nào là cái nào.
    const sanCo = videos.list().find((v) => v.original_name === product.originalName);
    if (sanCo) {
      if (kho) themVaoKhoVaoPhong([sanCo.id]);
      return { status: 200, body: { video: sanCo, daCoSan: true } };
    }

    const filename = storageName(product.originalName);
    // Phát cho MỌI cửa sổ đang mở, không riêng cái vừa bấm.
    const bao = (bytes, total) => io?.emit("cua-hang-tai", { id, bytes, total });

    try {
      if (product.nguon === "web") {
        // Xin quyền ngay trước khi tải, không phải lúc vẽ danh sách: URL chỉ sống 5 phút.
        const { url } = await cloud.xinQuyenTai(id);
        await cloud.downloadFromUrl(url, path.join(ensureDir(UPLOADS_DIR), filename), bao);
      } else {
        await cloud.downloadProduct(cloud.soCuaFx(id), path.join(ensureDir(UPLOADS_DIR), filename), bao);
      }
    } catch (error) {
      io?.emit("cua-hang-tai", { id, done: true });
      throw Object.assign(error, { loaiLoi: "shop" });
    }
    io?.emit("cua-hang-tai", { id, done: true });

    const video = videos.create({
      filename,
      original_name: normalizeFilename(product.originalName),
      // Nhớ nó đến từ đâu và giá bao nhiêu, để thư viện gắn được nhãn "Đã mua".
      // Hàng miễn phí ghi 0 chứ không để trống: trống là "tự tải lên".
      store_slug: product.slug || product.id || null,
      store_gia: product.mienPhi ? 0 : Number(product.gia) || 0,
      kho,
    });
    if (kho) themVaoKhoVaoPhong([video.id]);
    return { status: 201, body: { video, daCoSan: false } };
  }

  router.post("/cua-hang/tai-ve", async (req, res) => {
    try {
      const kq = await taiVeSanPham(String(req.body?.id || ""));
      res.status(kq.status).json(kq.body);
    } catch (error) {
      if (error?.loaiLoi === "cloud") return sendCloudError(res, error);
      sendShopError(res, error);
    }
  });

  // Thiết lập nhanh (23-11-2026): cài MỘT LƯỢT mọi thứ miễn phí — xem server/thiet-lap-nhanh.js.
  // 27-11: { moi } — máy mới cài (chưa có luật quà / luật vào phòng) thì thanh bên mới hiện mục lớn.
  router.get("/thiet-lap-nhanh/trang-thai", (_req, res) => {
    try {
      res.json(require("../thiet-lap-nhanh").trangThaiMay({ vaoPhong }));
    } catch (error) {
      res.status(500).json({ error: error?.message || "Lỗi" });
    }
  });
  router.post("/thiet-lap-nhanh", async (_req, res) => {
    try {
      const { chayThietLapNhanh } = require("../thiet-lap-nhanh");
      res.json(await chayThietLapNhanh({ cloud, taiVeSanPham, vaoPhong, io }));
    } catch (error) {
      if (error?.loaiLoi === "cloud" || error?.needLogin) return sendCloudError(res, error);
      res.status(500).json({ error: error?.message || "Thiết lập nhanh lỗi." });
    }
  });

  router.delete("/backups/:id", async (req, res) => {
    try {
      res.json(await cloud.deleteBackup(req.params.id));
    } catch (error) {
      sendCloudError(res, error);
    }
  });

  return router;
};
