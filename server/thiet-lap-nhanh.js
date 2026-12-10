// THIẾT LẬP NHANH (23-11-2026, chủ): một nút cài MỘT LƯỢT mọi thứ miễn phí app có, khách dùng được ngay:
//   1. tải mọi hiệu ứng 0đ trên cửa hàng (bỏ qua cái đã có);
//   2. luật quà theo MỐC XU (gift_range): 1–4 · 5–9 · 10–19 · 20–29 · 30–98 · 99+ xu → mỗi mốc một hiệu ứng;
//   3. âm thanh mẫu cho Stream Deck (public/am-thanh-mau, tự tổng hợp — tools/tao-sfx-mau.mjs);
//   4. Tim đội: tải bộ Video User miễn phí + luật vào phòng "Tim đội" (chạy khi có gói Nâng cao — chủ chọn 23-11).
// Chạy lại nhiều lần vô hại: cái gì đã có (video trùng tên, luật cùng mốc, ô âm thanh cùng tên, luật tim đội) thì giữ.
// Trò chơi đếm giờ (mẫu Nhốt tù) do trang gọi /api/tro-choi {mau} riêng — cần GumballZ Studio.
const fs = require("fs");
const path = require("path");
const { videos, triggerRules, sounds, soundSlots } = require("./models");
const { storageName } = require("./filenames");
const { UPLOADS_DIR, ensureDir } = require("./paths");

// Mốc xu → hiệu ứng (slug cửa hàng, theo thứ tự ưu tiên; thiếu cái đầu thì lấy cái sau).
const MOC = [
  { tu: 1, den: 4, ten: "Quà 1–4 xu", slug: ["hihiobs"] },
  { tu: 5, den: 9, ten: "Quà 5–9 xu", slug: ["giotaylenobs"] },
  { tu: 10, den: 19, ten: "Quà 10–19 xu", slug: ["quaylenobs"] },
  { tu: 20, den: 29, ten: "Quà 20–29 xu", slug: ["petnhacobs"] },
  { tu: 30, den: 98, ten: "Quà 30–98 xu", slug: ["ninobs"] },
  { tu: 99, den: null, ten: "Quà từ 99 xu", slug: ["nodenobs"] },
];

// Âm thanh mẫu: tệp trong public/am-thanh-mau → ô Stream Deck (nhãn, màu).
const AM = [
  ["vo-tay.mp3", "👏 Vỗ tay", "emerald"],
  ["cuoi-roi-rit.mp3", "🤣 Cười rần rần", "amber"],
  ["wow.mp3", "😮 Wow", "sky"],
  ["ba-dum-tss.mp3", "🥁 Ba-dum-tss", "violet"],
  ["ting-ting.mp3", "✅ Ting ting", "teal"],
  ["sai-roi.mp3", "❌ Sai rồi", "rose"],
  ["trong-don.mp3", "🥁 Trống dồn", "slate"],
  ["huyt-sao.mp3", "😗 Huýt sáo", "zinc"],
  ["bum.mp3", "💥 Bùm", "rose"],
  ["de-keu.mp3", "🦗 Dế kêu", "zinc"],
];
const THU_MUC_AM = path.join(__dirname, "..", "public", "am-thanh-mau");

// MÁY ĐÃ CÓ CÀI ĐẶT (27-11-2026, chủ: "từ khi có Thiết lập nhanh mọi thứ bất ổn"). Bản 23-11 thêm vào máy đang dùng:
// 6 luật mốc xu phủ MỌI món quà (chạy chồng lên luật riêng của khách → hàng đợi phình, hiệu ứng lạ), luật "Tim đội
// từ cấp 1" (xếp trên luật Cấp TikTok → người có tim đội mất hiệu ứng cấp đã cài), 10 ô Stream Deck. Nay Thiết lập
// nhanh chỉ dành cho MÁY MỚI: máy đã có thứ nào thì bỏ qua đúng phần đó (hiệu ứng 0đ vẫn tải — chỉ thêm vào thư viện).
function trangThaiMay({ vaoPhong } = {}) {
  // Luật vào phòng có sẵn của máy mới (mẫu "Cấp TikTok từ 20" id mau1, bốn luật Top dbtop1…4, sáu bậc lên cấp) không tính.
  // Luật do chính Thiết lập nhanh tạo ("⚡ Quà …", "Tim đội") không tính — bấm lại vẫn điền được mốc còn thiếu.
  const cuaTln = new Set(MOC.map((m) => `⚡ ${m.ten}`));
  const luat = triggerRules.list().filter((r) => !cuaTln.has(r.name)).length;
  const vaoPhongLuat = (vaoPhong?.config?.quyTac || []).filter((q) => q.loai !== "len-cap" && q.id !== "mau1" && !/^dbtop/.test(q.id) && !(q.loai === "tim-doi" && q.ten === "Tim đội" && q.tu === 1 && q.den == null)).length;
  const oDeck = soundSlots.list().filter((o) => o.sound_id).length;
  return { moi: luat === 0 && vaoPhongLuat === 0, luat, vaoPhongLuat, oDeck };
}

async function chayThietLapNhanh({ cloud, taiVeSanPham, vaoPhong, io }) {
  const kq = { hieuUng: [], luat: [], amThanh: [], timDoi: null, loi: [], may: trangThaiMay({ vaoPhong }) };
  const may = kq.may;
  const bao = (buoc, chu) => io?.emit("thiet-lap-nhanh", { buoc, chu });

  // 1) Hiệu ứng miễn phí trên cửa hàng.
  // Cửa hàng đám mây cũ đã ngừng (app dùng key kích hoạt, không còn tài khoản
  // đám mây) nên listCuaHang ném lỗi "cần đăng nhập" — KHÔNG bắt người dùng
  // đăng nhập nữa. Lỗi ở đây chỉ bỏ qua bước tải: bước 2 vẫn gắn luật từ
  // video đã có sẵn trong thư viện (khớp store_slug), mốc nào chưa có video
  // thì báo rõ ở kq.loi thay vì chặn cả Thiết lập nhanh (10-12-2026).
  bao("hieu-ung", "Đang lấy danh sách hiệu ứng miễn phí…");
  let products = [];
  try {
    ({ products = [] } = await cloud.listCuaHang());
  } catch (e) {
    kq.loi.push("Không lấy được hiệu ứng miễn phí từ cửa hàng cũ (đã ngừng) — chỉ dùng video đã có sẵn trong thư viện.");
    products = [];
  }
  const mienPhi = products.filter((p) => p.mienPhi && !p.tinhNang);
  const daTai = new Map(); // slug → video (hiệu ứng thường)
  const videoUser = []; // video của bộ Video User (kho vào phòng)
  for (const p of mienPhi) {
    bao("hieu-ung", `Đang tải “${p.title}”…`);
    try {
      const r = await taiVeSanPham(p.id);
      if (r.status >= 400) throw new Error(r.body?.error || `lỗi ${r.status}`);
      const vids = r.body.video ? [r.body.video] : [...(r.body.videos || []), ...(r.body.dungLai || [])];
      if (p.loai === "video-user") videoUser.push(...vids);
      else if (vids[0]) daTai.set(p.slug, vids[0]);
      kq.hieuUng.push({ ten: p.title, moi: !r.body.daCoSan });
    } catch (e) {
      kq.loi.push(`Không tải được “${p.title}”: ${e.message}`);
    }
  }

  // 2) Luật quà theo mốc xu — mốc nào đã có luật gift_range cùng khoảng thì giữ nguyên.
  bao("luat", "Đang gắn hiệu ứng theo mốc quà…");
  const luatCo = triggerRules.list();
  for (const m of may.luat > 0 ? [] : MOC) {
    const khoang = `${m.tu}-${m.den ?? ""}`;
    if (luatCo.some((r) => r.event_type === "gift_range" && String(r.event_value).trim() === khoang)) {
      kq.luat.push({ ten: m.ten, daCo: true });
      continue;
    }
    const vd = m.slug.map((s) => daTai.get(s) || videos.list().find((v) => v.store_slug === s || v.store_slug === "web:" + s)).find(Boolean);
    if (!vd) {
      kq.loi.push(`Chưa có video cho mốc ${m.ten}`);
      continue;
    }
    triggerRules.create({ name: `⚡ ${m.ten}`, event_type: "gift_range", event_value: khoang, hanh_dong: "video", video_id: vd.id, volume: 80, repeat_combo: false });
    kq.luat.push({ ten: m.ten, video: vd.original_name, moi: true });
  }
  if (may.luat > 0) kq.luat.push({ ten: `Giữ nguyên ${may.luat} luật quà bạn đã có (không thêm luật mốc xu)`, daCo: true });

  // 3) Âm thanh mẫu → thư viện + ô Stream Deck (Music / SFX).
  bao("am-thanh", "Đang thêm âm thanh vào Stream Deck…");
  const thuMuc = ensureDir(UPLOADS_DIR);
  const oCo = soundSlots.list();
  for (const [tep, nhan, mau] of may.oDeck > 0 ? [] : AM) {
    try {
      const nguon = path.join(THU_MUC_AM, tep);
      if (!fs.existsSync(nguon)) continue;
      let am = sounds.list().find((x) => x.original_name === tep);
      if (!am) {
        const ten = storageName(tep, "audio");
        fs.copyFileSync(nguon, path.join(thuMuc, ten));
        am = sounds.create({ filename: ten, original_name: tep });
      }
      if (oCo.some((o) => o.sound_id === am.id || o.label === nhan)) {
        kq.amThanh.push({ ten: nhan, daCo: true });
        continue;
      }
      const o = soundSlots.create();
      soundSlots.update(o.id, { sound_id: am.id, label: nhan, color: mau, volume: 90 });
      kq.amThanh.push({ ten: nhan, moi: true });
    } catch (e) {
      kq.loi.push(`Âm thanh ${nhan}: ${e.message}`);
    }
  }
  if (may.oDeck > 0) kq.amThanh.push({ ten: `Giữ nguyên Stream Deck (${may.oDeck} ô đã có)`, daCo: true });
  io?.emit("sounds-changed");

  // 4) Tim đội: luật vào phòng "tim-doi" dùng video đầu tiên của bộ Video User miễn phí.
  if (vaoPhong) {
    bao("tim-doi", "Đang cài hiệu ứng Tim đội…");
    const quyTac = vaoPhong.config.quyTac || [];
    if (may.vaoPhongLuat > 0 || quyTac.some((q) => q.loai === "tim-doi")) kq.timDoi = { daCo: true };
    else {
      const vd = videoUser[0] || videos.list().find((v) => v.kho === "vao-phong");
      vaoPhong.setConfig({ bat: true, quyTac: [...quyTac, { ten: "Tim đội", loai: "tim-doi", tu: 1, den: null, hien: vd ? "ca-hai" : "khung", videoId: vd?.id ?? null, bat: true }] });
      kq.timDoi = { moi: true, video: vd?.original_name || null, canGoi: !vaoPhong.nangCao?.() };
    }
  }

  bao("xong", "Xong");
  return kq;
}

module.exports = { chayThietLapNhanh, trangThaiMay, MOC };
