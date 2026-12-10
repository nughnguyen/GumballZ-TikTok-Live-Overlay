// Trợ lý AI · chỉnh bộ ĐÃ THIẾT KẾ XONG bằng lời ("cho nổ to hơn", "idol bay chậm lại",
// "thêm tiếng cười lúc rơi xuống"…).
//
// Khác phan-tich.js (dựng kịch bản mới từ thư viện hẹp): ở đây Claude đọc TOÀN BỘ bộ hiệu ứng
// (mọi loại track: nền sau, tách nền, camera bay, filter, nổ lớn, lóe sao…) và chỉ trả về
// DANH SÁCH THAO TÁC (sửa / thêm / xoá track, sửa / thêm Element). Không viết lại cả bộ →
// tốn ít token ra hơn, và phần không được nhắc tới giữ nguyên tuyệt đối.
//
// Chi phí: ~5–8k token vào + ~1–3k ra mỗi lần với Opus 5.5 ≈ $0,05–0,09 (~1.300–2.400đ).
const AnthropicMod = require("@anthropic-ai/sdk");
const Anthropic = AnthropicMod.default || AnthropicMod;
const chiPhi = require("./chi-phi");
const { MAU } = require("../../../public/shared/mau-filter");

const MODEL = () => process.env.FX_CLAUDE_MODEL || "claude-opus-5-5";
const AM_CO_SAN = ["bop", "vut", "ting", "boing", "re", "bum", "kieng", "chao"];

const dsFilter = Object.entries(MAU)
  .map(([k, m]) => `   - "${k}" (${m.ten}${m.coTam ? ", có tâm" : ""}): keyframe ${Object.keys(m.thamSo).map((x) => `${x} [${m.thamSo[x].min}..${m.thamSo[x].max}]`).join(", ")}; bình thường = ${JSON.stringify(m.trungTinh)}${m.co ? `; co: ${Object.keys(m.co).join(", ")}` : ""}`)
  .join("\n");

const HE_THONG = `Bạn là trợ lý chỉnh sửa hiệu ứng livestream trong app "GumballZ Studio" (chạy trên OBS, idol TikTok Việt Nam).
Người dùng ĐÃ thiết kế xong một bộ hiệu ứng và nhờ bạn chỉnh. Bạn nhận bộ hiệu ứng dạng JSON (mỗi track có "chiSo") và yêu cầu.
Trả về DANH SÁCH THAO TÁC tối thiểu để đạt yêu cầu. Thứ gì người dùng không nhắc tới thì GIỮ NGUYÊN — đừng "tiện tay" sửa.

ĐỊNH DẠNG BỘ:
- Thời gian t tính bằng giây từ lúc bắt đầu. Toạ độ x, y là phần của màn hình dọc 9:16 (0 = trái/trên, 1 = phải/dưới), ra ngoài khung được.
- Điểm trên mặt idol: chuỗi "@ten", "@ten.x", "@ten.y", cộng trừ được: "@ma.x+0.04". Tên: ma, tran, mat, mieng, dau, mui.
- ease của keyframe ĐÍCH: linear | in (tăng tốc, lao tới) | out (giảm tốc, văng ra) | inOut | back (vượt rồi lùi) | elastic (nảy) | nhay (đứng yên rồi nhảy thẳng tới — dùng khi dời chỗ lúc đang ẩn).
- Element: { id, ten, anh (tên tệp ảnh đã có, hoặc null nếu cần AI vẽ), kichThuoc (bề rộng so với màn hình 0.05–0.8), promptAnh (tiếng Anh, để vẽ) } hoặc chữ nổi { id, ten, chu, mau, vien, kichThuoc }.

LOẠI TRACK:
1. { loai:"overlay", element:<id>, lop?:"sau", keyframes:[{t,x,y,xoay(độ, cộng dồn),scale,opacity,ease}] } — Element bay trên màn hình.
2. { loai:"nen", lop:"sau"|"truoc", anh, vua:"cover"|"contain"|"fill", ten, keyframes:[{t,opacity,scale,ease}] } — ảnh nền / bối cảnh. lop "sau" = nằm SAU người idol (cần tách nền để thấy).
3. { loai:"tach-nen", nguon:"CAM_IDOL", cach:"ai"|"phong-xanh", t, giay, nguong? } — cắt người idol khỏi phông trong khoảng [t, t+giay].
4. { loai:"nguon", nguon:"CAM_IDOL", ten, keyframes:[{t,dx,dy,scale,xoay,sx,sy,ease}] } — di chuyển cả khung camera idol: dx, dy dời theo phần màn hình, scale (1 = gốc, 0.001 = biến mất), xoay độ (cộng dồn), sx / sy giãn riêng chiều ngang / dọc (sy 0.15 = bẹp dí; muốn bẹp sát đất thì dy = (1 - sy) / 2). Keyframe cuối phải về dx 0, dy 0, scale 1, sx 1, sy 1, xoay bội số của 360.
5. { loai:"filter", nguon:"CAM_IDOL", mau, tam?:"@ma", co?:{...}, keyframes:[{t,<tham số>,ease}] } — filter lên camera. Keyframe cuối phải trả về giá trị bình thường. Các mẫu:
${dsFilter}
6. { loai:"su-kien", t, viec, ... } — sự kiện tức thời:
   - "am-thanh": am ∈ ${AM_CO_SAN.join(" | ")} hoặc tên tệp âm thanh đã có; amLuong 0..1.
   - "no-sao": tai (điểm hoặc {x,y}), soHat 6–80 — nổ hạt sao nhỏ.
   - "no-lon": tai, co (bán kính cầu lửa theo chiều cao màn hình, 0.1–0.9) — vụ nổ thật: lửa cuộn, khói, mảnh vỡ, tia lửa (~3 giây).
   - "loe-sao": tai ({x,y} hoặc điểm), co 0.03–0.4, mau "#rrggbb" — ngôi sao lóe lên rồi tắt, kiểu nhân vật bị văng mất hút (~0.75 giây).
   - "khoi-bup": tai ({x,y} hoặc điểm), co 0.05–0.6, det 0.15–1 (độ dẹt, nhỏ = tỏa ngang sát đất), mau "#rrggbb" — cụm khói bụi hoạt hình phụt ra rồi tan (~1.1 giây), hợp với cú đập / rơi chạm đất.
   - "chop": mau "#rrggbb", giay, doManh 0..1 — chớp màn hình.
   - "rung": nguon "CAM_IDOL", giay 0.05–2, bienDo 0.001–0.05 — rung camera.
   - "mua": kieu tim|giay|sao, giay, matDo 0..1 — mưa tim / pháo giấy / sao.

THAO TÁC (mảng "thaoTac", áp theo thứ tự đã cho; chiSo luôn là chỉ số track trong bộ GỐC):
- "sua_track": chiSo + json = track MỚI đầy đủ (thay hẳn track cũ, nhớ giữ các trường không đổi).
- "xoa_track": chiSo; json = "".
- "them_track": chiSo = -1; json = track mới.
- "sua_element" / "them_element": chiSo = -1; json = Element đầy đủ (sửa thì giữ id). Element mới cần hình thì anh = null và viết promptAnh.
"json" là CHUỖI JSON hợp lệ của đúng một đối tượng.

QUY TẮC:
- Nếu đổi thời điểm một khoảnh khắc (vd lúc nổ), dời CÙNG LÚC mọi thứ gắn với nó (tiếng, chớp, rung, camera, nền, tách nền) để vẫn khớp.
- Bộ phải "dừng" sạch: camera, filter về bình thường ở cuối; tách nền và nền sau phủ hết đoạn idol bị di chuyển.
- "tomTat": mỗi thao tác một dòng TIẾNG VIỆT ngắn gọn. "giaiThich": tiếng Việt, nói rõ phần nào không làm được với thư viện hiện có.
- Không chế tên tệp ảnh / âm thanh không có trong danh sách tệp được cung cấp.`;

const chuoi = { type: "string" };
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["giaiThich", "tomTat", "thaoTac"],
  properties: {
    giaiThich: chuoi,
    tomTat: { type: "array", items: chuoi },
    thaoTac: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["lam", "chiSo", "json"],
        properties: {
          lam: { type: "string", enum: ["sua_track", "xoa_track", "them_track", "sua_element", "them_element"] },
          chiSo: { type: "integer" },
          json: chuoi,
        },
      },
    },
  },
};

const LOAI_TRACK = new Set(["overlay", "nen", "tach-nen", "nguon", "filter", "su-kien"]);
const loi = (chu, status = 422) => Object.assign(new Error(chu), { status });

// Áp danh sách thao tác lên bản sao của bộ. Ném lỗi nếu AI trả thứ không dùng được.
function apThaoTac(bo, thaoTac) {
  const goc = bo.tracks || [];
  const thay = new Map(), xoa = new Set(), them = [];
  const elements = (bo.elements || []).map((e) => ({ ...e }));
  for (const tt of thaoTac || []) {
    let obj = null;
    if (tt.lam !== "xoa_track") {
      try {
        obj = JSON.parse(tt.json);
      } catch {
        throw loi("AI trả một thao tác hỏng (JSON sai) — thử lại.");
      }
      if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw loi("AI trả một thao tác không hợp lệ.");
    }
    if (tt.lam === "sua_track" || tt.lam === "xoa_track") {
      if (!Number.isInteger(tt.chiSo) || tt.chiSo < 0 || tt.chiSo >= goc.length) throw loi(`AI nhắc tới track #${tt.chiSo} không có.`);
    }
    if (tt.lam.endsWith("_track") && obj && !LOAI_TRACK.has(obj.loai)) throw loi(`AI tạo track loại lạ “${obj.loai}”.`);
    if (tt.lam === "sua_track") thay.set(tt.chiSo, obj);
    else if (tt.lam === "xoa_track") xoa.add(tt.chiSo);
    else if (tt.lam === "them_track") them.push(obj);
    else {
      if (!obj.id || typeof obj.id !== "string") throw loi("AI tạo Element thiếu id.");
      const i = elements.findIndex((e) => e.id === obj.id);
      if (i >= 0) elements[i] = { ...elements[i], ...obj };
      else elements.push({ anh: null, kichThuoc: 0.3, ...obj });
    }
  }
  const tracks = [];
  goc.forEach((tr, i) => {
    if (!xoa.has(i)) tracks.push(thay.has(i) ? thay.get(i) : tr);
  });
  tracks.push(...them);
  for (const tr of tracks) {
    if (tr.loai === "overlay" && !elements.some((e) => e.id === tr.element)) throw loi(`Track Element trỏ tới “${tr.element}” không có.`);
    if (tr.keyframes) tr.keyframes = [...tr.keyframes].filter((k) => typeof k?.t === "number").sort((a, b) => a.t - b.t);
  }
  return { ...bo, elements, tracks };
}

async function suaBo(yeuCau, bo, { tep = [], diem = [] } = {}) {
  if (!process.env.ANTHROPIC_API_KEY) throw loi("Chưa có ANTHROPIC_API_KEY trong .env", 400);
  const client = new Anthropic();
  const model = MODEL();
  const gon = {
    ten: bo.ten,
    elements: bo.elements,
    tracks: (bo.tracks || []).map((tr, chiSo) => ({ chiSo, ...tr })),
  };
  const noiDung = `Yêu cầu chỉnh: ${yeuCau}

Tệp ảnh / âm thanh đang có trong bộ: ${tep.length ? tep.join(", ") : "(không có)"}
Điểm đã khoanh trên mặt: ${diem.length ? diem.join(", ") : "(chưa khoanh — vẫn dùng được tên điểm, app có vị trí mặc định)"}

Bộ hiệu ứng hiện tại:
${JSON.stringify(gon)}`;
  const thamSo = {
    model,
    max_tokens: 16000,
    system: HE_THONG,
    output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
    messages: [{ role: "user", content: noiDung }],
  };
  let res;
  try {
    res = await client.beta.messages.create({ ...thamSo, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
  } catch (err) {
    if (err?.status !== 400) throw err;
    res = await client.messages.create(thamSo);
  }
  const tien = chiPhi.ghi("sua-bo", chiPhi.tienClaude(res.model || model, res.usage), { model: res.model || model, vao: res.usage?.input_tokens, ra: res.usage?.output_tokens });
  if (res.stop_reason === "refusal") throw loi("AI từ chối yêu cầu này — thử diễn đạt khác.");
  const chu = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  let kq;
  try {
    kq = JSON.parse(chu);
  } catch {
    throw loi("AI trả kết quả không đọc được" + (res.stop_reason === "max_tokens" ? " (bị cắt ngang)" : ""), 502);
  }
  return { giaiThich: kq.giaiThich, tomTat: kq.tomTat || [], bo: apThaoTac(bo, kq.thaoTac), soThaoTac: kq.thaoTac?.length || 0, tien };
}

module.exports = { suaBo, apThaoTac };
