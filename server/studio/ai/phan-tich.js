// Trợ lý AI · bước 1: đọc câu ý tưởng → kịch bản bộ hiệu ứng (JSON có cấu trúc).
//
// Claude CHỈ được chọn trong thư viện có sẵn (chuyển động 2D cho Element, các
// sự kiện, filter "phong-ma") rồi đặt tham số — không tự viết shader. Thư viện
// càng lớn dần thì Claude làm được càng nhiều ý tưởng, mà lúc chạy live vẫn chắc chắn.
//
// Chi phí: ~3–4k token vào + ~2k ra mỗi lần ≈ $0,05 với Opus 5.5 (~1.300đ).
const AnthropicMod = require("@anthropic-ai/sdk");
const Anthropic = AnthropicMod.default || AnthropicMod;
const chiPhi = require("./chi-phi");

const MODEL = () => process.env.FX_CLAUDE_MODEL || "claude-opus-5-5";

const HE_THONG = `Bạn là trợ lý thiết kế hiệu ứng livestream cho app "GumballZ Studio" (chạy trên OBS, idol TikTok Việt Nam).
Người dùng gõ một câu ý tưởng. Bạn biến nó thành KỊCH BẢN một bộ hiệu ứng ngắn (thường 2–6 giây), CHỈ dùng thư viện dưới đây.

HỆ TOẠ ĐỘ: x, y là phần của màn hình (0 = trái/trên, 1 = phải/dưới); màn hình thường dọc 9:16. Ra ngoài màn hình được (vd x = 1.3 là bên phải ngoài khung).
ĐIỂM TRÊN MẶT IDOL: chỉ dùng các điểm có tên, viết dạng chuỗi "@ten", "@ten.x", "@ten.y", có thể cộng/trừ: "@ma.x+0.04". Người dùng sẽ tự khoanh các điểm này trên camera.
  Các tên điểm nên dùng: ma (má), tran (trán), mat (mắt), mieng (miệng), dau (đỉnh đầu), mui (mũi). Chỉ khai báo những điểm thật sự dùng.
x, y luôn là CHUỖI: hoặc số viết dạng chuỗi ("1.3"), hoặc tham chiếu điểm ("@ma.y-0.18").

THƯ VIỆN:
1. Element (overlay): hình PNG nền trong do AI vẽ, bay trên màn hình bằng keyframe {t (giây), x, y, xoay (độ, cộng dồn được để xoáy nhiều vòng), scale (1 = cỡ gốc), opacity (0..1), ease}.
   ease ∈ linear | in (tăng tốc — dùng khi lao tới va chạm) | out (giảm tốc — văng ra) | inOut | back (vượt rồi lùi) | elastic (nảy).
   kichThuoc = bề rộng Element so với bề rộng màn hình (0.1–0.6).
2. Sự kiện (tại thời điểm t):
   am-thanh: am ∈ bop (tiếng đập bốp). Các trường khác để mặc định.
   no-sao: nổ hạt sao tại "tai" (vd "@ma").
   rung: rung source camera idol, giay = thời lượng (0.15–0.8), bienDo = biên độ theo bề rộng màn hình (0.004–0.03).
3. Filter lên camera idol:
   phong-ma: phồng/sưng một vùng tròn quanh "tam" (vd "@ma"); keyframe do_manh 0 (bình thường) → 0.5–1.2 (sưng to); doDo = độ ửng đỏ 0..1.
   Luôn kết thúc filter bằng do_manh = 0 (trả mặt idol về bình thường).

QUY TẮC:
- Khoảnh khắc va chạm: keyframe Element chạm điểm, sự kiện am-thanh + no-sao + rung, và filter bắt đầu tăng — cùng một t.
- Sau va chạm Element nên văng ra và mờ dần (opacity 0) chứ không đứng im.
- Hiệu ứng phải "dừng" sau cùng: mọi thứ về trạng thái gốc.
- promptAnh viết bằng TIẾNG ANH cho mô hình vẽ ảnh: một vật thể duy nhất, sticker/cartoon 2D sinh động, viền rõ, nền trong suốt, không chữ, nhìn toàn bộ vật thể.
- ten, moTa, giaiThich, moTa điểm viết TIẾNG VIỆT.
- Nếu ý tưởng cần thứ ngoài thư viện (vd mặt méo kiểu khác, đổi màu da), làm gần đúng nhất bằng thư viện và nói rõ trong giaiThich phần nào chưa làm được.`;

const so = { type: "number" };
const chuoi = { type: "string" };
const EASE = { type: "string", enum: ["linear", "in", "out", "inOut", "back", "elastic"] };
const obj = (properties) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });

const SCHEMA = obj({
  ten: chuoi,
  moTa: chuoi,
  giaiThich: chuoi,
  diem: { type: "array", items: obj({ id: { type: "string", enum: ["ma", "tran", "mat", "mieng", "dau", "mui"] }, moTa: chuoi }) },
  elements: { type: "array", items: obj({ id: chuoi, ten: chuoi, promptAnh: chuoi, kichThuoc: so }) },
  overlay: {
    type: "array",
    items: obj({ element: chuoi, keyframes: { type: "array", items: obj({ t: so, x: chuoi, y: chuoi, xoay: so, scale: so, opacity: so, ease: EASE }) } }),
  },
  suKien: {
    type: "array",
    items: obj({ t: so, viec: { type: "string", enum: ["am-thanh", "no-sao", "rung"] }, tai: chuoi, giay: so, bienDo: so }),
  },
  filters: {
    type: "array",
    items: obj({ mau: { type: "string", enum: ["phong-ma"] }, tam: chuoi, doDo: so, keyframes: { type: "array", items: obj({ t: so, do_manh: so, ease: EASE }) } }),
  },
});

// "1.3" → 1.3; "@ma.x+0.04" giữ nguyên.
const soHoa = (v) => (typeof v === "string" && v.trim() !== "" && !isNaN(Number(v)) ? Number(v) : v);

// Kịch bản AI → định dạng bo.json mà đồng hồ chủ hiểu.
function sangBo(kb) {
  const tracks = [];
  for (const o of kb.overlay || []) {
    tracks.push({
      loai: "overlay",
      element: o.element,
      keyframes: [...o.keyframes].sort((a, b) => a.t - b.t).map((k, i) => ({ ...k, x: soHoa(k.x), y: soHoa(k.y), ...(i === 0 ? { ease: undefined } : {}) })),
    });
  }
  for (const s of kb.suKien || []) {
    const sk = { loai: "su-kien", t: s.t, viec: s.viec };
    if (s.viec === "am-thanh") sk.am = "bop";
    if (s.viec === "no-sao") sk.tai = s.tai || "@ma";
    if (s.viec === "rung") Object.assign(sk, { nguon: "CAM_IDOL", giay: s.giay || 0.3, bienDo: s.bienDo || 0.012 });
    tracks.push(sk);
  }
  for (const f of kb.filters || []) {
    const kf = [...f.keyframes].sort((a, b) => a.t - b.t);
    if (kf.length && kf[kf.length - 1].do_manh !== 0) kf.push({ t: kf[kf.length - 1].t + 0.6, do_manh: 0, ease: "inOut" });
    tracks.push({ loai: "filter", nguon: "CAM_IDOL", mau: f.mau, tam: f.tam || "@ma", co: { do_do: f.doDo ?? 0.5 }, keyframes: kf });
  }
  return {
    ten: kb.ten,
    moTa: kb.moTa,
    vaiTro: { CAM_IDOL: "Nguồn camera của idol" },
    diem: Object.fromEntries((kb.diem || []).map((d) => [d.id, d.moTa])),
    elements: (kb.elements || []).map((e) => ({ id: e.id, ten: e.ten, promptAnh: e.promptAnh, kichThuoc: Math.min(0.6, Math.max(0.08, e.kichThuoc || 0.3)), anh: null })),
    tracks,
    kichHoat: [{ loai: "nut" }],
  };
}

function coKhoa() {
  return !!process.env.ANTHROPIC_API_KEY;
}

async function phanTich(yTuong, boHienTai) {
  if (!coKhoa()) throw Object.assign(new Error("Chưa có ANTHROPIC_API_KEY trong .env"), { status: 400 });
  const client = new Anthropic();
  const model = MODEL();
  const noiDung = boHienTai
    ? `Ý tưởng / yêu cầu sửa: ${yTuong}\n\nBộ hiệu ứng hiện tại (sửa dựa trên nó, giữ id Element cũ nếu vẫn dùng):\n${JSON.stringify(boHienTai)}`
    : `Ý tưởng: ${yTuong}`;
  const thamSo = {
    model,
    max_tokens: 16000,
    system: HE_THONG,
    output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
    messages: [{ role: "user", content: noiDung }],
  };
  let res;
  try {
    // Bị bộ lọc an toàn từ chối thì máy chủ Anthropic tự chạy lại bằng mô hình dự phòng.
    res = await client.beta.messages.create({ ...thamSo, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
  } catch (err) {
    if (err?.status !== 400) throw err;
    res = await client.messages.create(thamSo); // tài khoản / mô hình không nhận fallbacks → gọi thường
  }
  const tien = chiPhi.ghi("phan-tich", chiPhi.tienClaude(res.model || model, res.usage), { model: res.model || model, vao: res.usage?.input_tokens, ra: res.usage?.output_tokens });
  if (res.stop_reason === "refusal") throw Object.assign(new Error("AI từ chối ý tưởng này — thử diễn đạt khác."), { status: 422 });
  const chu = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  let kb;
  try {
    kb = JSON.parse(chu);
  } catch {
    throw Object.assign(new Error("AI trả kết quả không đọc được" + (res.stop_reason === "max_tokens" ? " (bị cắt ngang)" : "")), { status: 502 });
  }
  return { kichBan: kb, bo: sangBo(kb), tien };
}

module.exports = { phanTich, coKhoa, sangBo, SCHEMA };
