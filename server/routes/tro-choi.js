// Trò chơi (server/tro-choi/) — cài đặt + điều khiển, nằm sau lớp đăng nhập. Trang OBS
// (/gumballz/trochoi.live?id=…) không gọi được tới đây, nó nhận mọi thứ qua socket "tro-choi*".
//
// Cũng ở đây: lớp gọi sang GumballZ Studio (đã gộp in-process, cùng cổng Live) cho ba ô "bộ FX" của trò chơi —
// GET /api/bo (danh sách bộ), POST /api/chay {bo, catNgang:false} (chạy một lượt; Studio trả {tong} giây hoặc
// {xepHang} / {boQua}), GET /api/trang-thai (dangChay: lượt đang chạy + số lượt chờ). Studio không chạy thì trò
// chơi vẫn chạy, chỉ không có bộ FX.
//
// 27-11-2026 (thư BL-J5RXK, BL-Z6LA9, BL-KLUZG): trước đây gửi {bo} trơn — Studio hiểu catNgang mặc định = true:
// XOÁ SẠCH hàng đợi rồi CẮT lượt đang chạy. Bộ "lặp trong lúc đếm" gửi lại mỗi ~6,4 s nên suốt màn chơi mọi hiệu
// ứng quà của Studio (đi cửa chuyển cảnh "FX · …") bị cắt giữa chừng ("cam bay đi rồi mất") hoặc bị xoá khỏi hàng
// ("bấm tay thì chạy, lên quà không chạy"). Nay luôn catNgang:false (xếp hàng), và bộ lặp hỏi `ban()` trước —
// Studio đang bận hiệu ứng quà thì chờ nó xong, không chen.
const express = require("express");
const config = require("../config");
const { RE_ID } = require("../tro-choi/quan-ly");

// Studio đã gộp in-process vào Live (10-12-2026): cùng cổng Live, không còn cổng 4100 riêng.
const STUDIO = `http://127.0.0.1:${config.PORT}`;

async function goiStudio(duong, { method = "GET", body, han = 1500 } = {}) {
  const r = await fetch(STUDIO + duong, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(han),
  });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(d?.loi || d?.error || `GumballZ Studio trả lỗi ${r.status}`), { status: r.status });
  return d;
}

const studio = {
  async dsBo() {
    const d = await goiStudio("/api/bo");
    return (Array.isArray(d) ? d : [])
      .filter((b) => b && typeof b.id === "string" && /^[a-z0-9-]{1,60}$/.test(b.id))
      .map((b) => ({ id: b.id, ten: String(b.ten || b.id).slice(0, 80) }));
  },
  // loai "het" = bộ FX hết giờ: goc riêng để Studio (≥ vá 0.1.11 số 6) bỏ các lượt lặp còn chờ và cho nó chạy trước.
  chay: (bo, loai) => goiStudio("/api/chay", { method: "POST", body: { bo, goc: loai === "het" ? "gumballz-live:tro-choi-het" : "gumballz-live:tro-choi", catNgang: false }, han: 4000 }),
  // Studio đang chạy / còn lượt chờ? → { t, tong, hangDoi } hay null (rảnh). Lỗi mạng ném ra (Studio tắt).
  ban: async () => (await goiStudio("/api/trang-thai", { han: 2500 }))?.dangChay || null,
  // Cảnh trò chơi do Studio dựng trong OBS (Studio ≥ 0.1.2): "GumballZ Trò · Nhốt tù" = cảnh chính lồng trong + lớp
  // phủ song sắt tự chạy Vào tù → lặp Trong tù khi cảnh lên sóng. Trả { canh, fx: { vao, lap, het } }.
  taoCanh: (mau) => goiStudio(`/api/canh-tro-choi/${encodeURIComponent(mau)}`, { method: "POST", body: {}, han: 10000 }),
};

function createTroChoiRouter(ql) {
  const router = express.Router();
  const boc = (fn) => async (req, res) => {
    try {
      res.json(await fn(req));
    } catch (err) {
      res.status(err.status >= 400 && err.status < 600 ? err.status : 500).json({ error: err.message || "Lỗi không rõ" });
    }
  };
  const id = (req) => {
    const x = String(req.params.id || "");
    if (!RE_ID.test(x)) throw Object.assign(new Error("Mã trò chơi không hợp lệ."), { status: 400 });
    return x;
  };

  router.get("/", boc(async () => ql.ds()));
  // Bấm thử một phím tắt (nút "Thử" cạnh ô phím tắt) — 24-11-2026.
  router.post("/thu-phim", boc(async (req) => {
    const phim = require("../phim-tat").chuan(req.body?.phim);
    if (!phim) throw Object.assign(new Error("Phím tắt không hợp lệ"), { status: 400 });
    await require("../phim-tat").bam(phim);
    return { ok: true, phim };
  }));
  router.post("/", boc(async (req) => ql.tao(req.body || {})));
  // Danh sách bộ FX của GumballZ Studio cho ba ô hiệu ứng. Studio tắt → { chay: false, ds: [] }.
  router.get("/studio-bo", boc(async () => {
    try {
      return { chay: true, ds: await studio.dsBo() };
    } catch {
      return { chay: false, ds: [] };
    }
  }));
  // Nhờ GumballZ Studio dựng cảnh trò chơi trong OBS rồi gắn vào trò này: cảnh giữ suốt lúc đếm = cảnh đó, bộ mở màn
  // + lặp để trống (lớp phủ của cảnh tự lo), bộ hết giờ = Ra tù.
  router.post("/:id/canh-studio", boc(async (req) => {
    const ma = id(req);
    const mau = String(req.body?.mau || "nhot-tu");
    if (!/^[a-z0-9-]{1,40}$/.test(mau)) throw Object.assign(new Error("Mẫu cảnh không hợp lệ."), { status: 400 });
    let kq;
    try {
      kq = await studio.taoCanh(mau);
    } catch (e) {
      if (e.status === 404) throw Object.assign(new Error("GumballZ Studio đang mở là bản cũ — cập nhật GumballZ Studio (0.1.2 trở lên) để tạo cảnh trò chơi."), { status: 409 });
      if (!e.status) throw Object.assign(new Error("Chưa mở GumballZ Studio trên máy này — mở GumballZ Studio rồi bấm lại."), { status: 503 });
      throw e;
    }
    const t = ql.sua(ma, { hieuUng: { canh: kq.canh, fxMoMan: "", fxLap: "", fxHet: kq.fx?.het || "" } });
    return { ...t, canhStudio: kq };
  }));
  router.get("/:id", boc(async (req) => ql.trangThai(id(req))));
  router.put("/:id", boc(async (req) => ql.sua(id(req), req.body || {})));
  router.delete("/:id", boc(async (req) => ql.xoa(id(req))));
  router.post("/:id/dieu-chinh", boc(async (req) => ql.dieuChinh(id(req), req.body?.giay)));
  router.post("/:id/thu", boc(async (req) => ql.thu(id(req), req.body || {})));
  router.post("/:id/tam-dung", boc(async (req) => ql.tamDung(id(req), req.body?.tamDung === true)));
  router.post("/:id/ket-thuc", boc(async (req) => ql.ketThuc(id(req))));
  return router;
}

module.exports = { createTroChoiRouter, studio };
