// Công cụ tạo hình bằng gpt-image của OpenAI — dùng cho:
//   element : một vật thể, nền trong suốt (dép, trứng, găng boxing…)
//   khung   : lớp phủ toàn màn hình, PHẦN GIỮA TRONG SUỐT (viền hoa, mưa, khung lửa…)
//             — nằm trên camera mà vẫn thấy idol
//   nen     : ảnh nền đầy đủ, không trong suốt (che kín camera — dùng cho cảnh chuyển ngắn)
// Có ảnh tham chiếu (ảnh trong bộ) thì gọi /images/edits để vẽ theo phong cách / vật đó.
//
// Theo kinh nghiệm bên web HuuTichSop (Hủ quà AI): dòng gpt-image-2.5 trả PNG trong
// suốt THẬT; gpt-image-2 từ chối "transparent". Tên "gpt-image-2.5" trơn KHÔNG tồn
// tại với khoá của chủ (07-11-2026) — phải dùng "gpt-image-2.5-sunburst".
//
// ⚠ Chỗ tốn tiền nhất của app. Đo thật 07-11: 1 ảnh 1024² mức low = 196 token ra ≈ $0,006 (~160đ).
const fs = require("node:fs");
const path = require("node:path");
const chiPhi = require("./chi-phi");

const MODEL = () => process.env.FX_OPENAI_MODEL_ANH || "gpt-image-2.5-sunburst";
const CHAT_LUONG = new Set(["low", "medium", "high"]);
const CO = { "1:1": "1024x1024", "2:3": "1024x1536", "3:2": "1536x1024" };

const DUOI = {
  element: " Single isolated object, full object visible with small margin, bold clean outline, vivid 2D cartoon sticker style, transparent background, no text, no shadow on ground.",
  khung: " Full-screen decorative OVERLAY for a vertical livestream: decorations only around the edges and corners, the CENTER (at least 60% of the area) must be completely transparent so the streamer's face stays visible. Transparent background, no text.",
  nen: " Full-bleed background scene filling the whole frame, rich detail, no text, no watermark.",
};

function coKhoa() {
  return !!process.env.OPENAI_API_KEY;
}

async function veMot({ prompt, chatLuong, kieu, size, thamChieu }) {
  const model = MODEL();
  const nen = kieu === "nen" ? "opaque" : "transparent";
  const loiNhan = prompt + (DUOI[kieu] || DUOI.element);
  let res;
  if (thamChieu.length) {
    const f = new FormData();
    f.set("model", model);
    f.set("prompt", loiNhan);
    f.set("size", size);
    f.set("quality", chatLuong);
    f.set("n", "1");
    f.set("background", nen);
    f.set("output_format", "png");
    for (const a of thamChieu) f.append("image[]", new Blob([a.du], { type: a.kieu }), a.ten);
    res = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: f,
      signal: AbortSignal.timeout(4 * 60_000),
    });
  } else {
    res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt: loiNhan, size, quality: chatLuong, n: 1, background: nen, output_format: "png" }),
      signal: AbortSignal.timeout(4 * 60_000),
    });
  }
  const text = await res.text();
  if (!res.ok) {
    let thongBao = text.slice(0, 300);
    try {
      thongBao = JSON.parse(text).error?.message || thongBao;
    } catch {}
    throw Object.assign(new Error(`OpenAI (${res.status}): ${thongBao}`), { status: res.status === 400 ? 422 : 502 });
  }
  const kq = JSON.parse(text);
  const tien = chiPhi.ghi("tao-hinh", chiPhi.tienAnh(kq.usage), {
    model, chatLuong, kieu, size, thamChieu: thamChieu.length, ra: kq.usage?.output_tokens, vaoAnh: kq.usage?.input_tokens_details?.image_tokens,
  });
  const b64 = kq.data?.[0]?.b64_json;
  if (!b64) throw Object.assign(new Error("OpenAI không trả ảnh."), { status: 502 });
  return { du: Buffer.from(b64, "base64"), tien };
}

const KIEU_ANH = { ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg" };

// Vẽ `soLuong` phương án song song, lưu vào thư mục bộ: <tienTo>-ai-<mã>.png
async function taoHinh({ thuMucBo, tienTo = "hinh", prompt, soLuong = 1, chatLuong = "low", kieu = "element", tiLe = "1:1", thamChieu = [] }) {
  if (!coKhoa()) throw Object.assign(new Error("Chưa có OPENAI_API_KEY trong .env"), { status: 400 });
  if (!CHAT_LUONG.has(chatLuong)) chatLuong = "low";
  if (!DUOI[kieu]) kieu = "element";
  const size = CO[tiLe] || CO["1:1"];
  soLuong = Math.min(4, Math.max(1, Number(soLuong) || 1));
  // Ảnh tham chiếu: chỉ nhận tệp có sẵn trong thư mục bộ (PNG/WEBP/JPG — SVG/GIF OpenAI không nhận).
  const tc = [];
  for (const ten of thamChieu.slice(0, 4)) {
    const duoi = path.extname(ten).toLowerCase();
    if (!/^[\w.-]+$/.test(ten) || !KIEU_ANH[duoi]) throw Object.assign(new Error(`Ảnh tham chiếu “${ten}” phải là PNG / WEBP / JPG`), { status: 400 });
    tc.push({ ten, kieu: KIEU_ANH[duoi], du: fs.readFileSync(path.join(thuMucBo, ten)) });
  }
  const kq = await Promise.allSettled(Array.from({ length: soLuong }, () => veMot({ prompt, chatLuong, kieu, size, thamChieu: tc })));
  const anh = [];
  let usd = 0;
  const loi = [];
  for (const r of kq) {
    if (r.status === "rejected") {
      loi.push(r.reason.message);
      continue;
    }
    const ten = `${tienTo}-ai-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}.png`;
    fs.writeFileSync(path.join(thuMucBo, ten), r.value.du);
    anh.push(ten);
    usd += r.value.tien.usd;
  }
  if (!anh.length) throw Object.assign(new Error(loi[0] || "Không vẽ được ảnh nào"), { status: 502 });
  return { anh, loi, kieu, tiLe, tien: { usd, vnd: Math.round(usd * chiPhi.TY_GIA) } };
}

module.exports = { taoHinh, coKhoa, MODEL };
