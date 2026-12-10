// Tab 🎨 Tạo hình — công cụ vẽ ảnh AI dùng chung cho cả bộ:
//   🧩 Element   — vật thể nền trong (bay trên màn hình)
//   🖼 Khung phủ — phủ toàn màn hình, giữa trong suốt (vẫn thấy idol)
//   🌄 Ảnh nền   — ảnh đặc toàn màn hình (che camera — dùng cho cảnh chuyển ngắn)
// Có thể chọn ảnh trong bộ làm tham chiếu (vẽ theo vật / phong cách đó).
// Mọi hình đã vẽ nằm trong "Kho hình" → rê chuột để đưa vào Element / Nền / Khung.
(() => {
  const { $, s, api, thoat, thongBao, vnd } = FX;
  // Giá: qua máy chủ thì tính bằng KC theo bảng giá máy chủ trả (FX.giaKc / FX.giaAnhKc trong tai-khoan.js).
  // GIA / GIA_THAM_CHIEU chỉ còn dùng cho chế độ tại máy (GUMBALLZ_FX_AI_TAI_MAY=1) — VNĐ ước tính, đo 07-11-2026.
  const GIA = { low: 160, medium: 650, high: 2500 };
  const taiMay = () => s.ai.cheDo === "tai-may";
  const TEN_CL = { low: "Nháp", medium: "Vừa", high: "Đẹp" };
  const GIA_THAM_CHIEU = 200; // mỗi ảnh tham chiếu thêm token ảnh vào
  const GOI_Y = {
    element: ["Chiếc dép tổ ong màu xanh", "Quả cà chua chín mọng", "Găng tay boxing đỏ", "Bó hoa hồng thắt nơ"],
    khung: ["Viền hoa anh đào rơi quanh mép màn hình", "Khung lửa cháy ở bốn góc", "Mưa tim hồng rơi ở hai bên mép", "Viền băng tuyết lấp lánh"],
    nen: ["Bầu trời đêm đầy pháo hoa, phong cách hoạt hình", "Sân khấu ánh đèn neon tím xanh", "Bãi biển hoàng hôn kiểu anime"],
  };
  let loai = "element", tiLe = "1:1", khoaCu = "";
  const thamChieu = new Set();

  function chonNhom(id, v) {
    for (const b of $(id).children) b.classList.toggle("dang", b.dataset.v === v);
  }
  $("th-loai").onclick = (ev) => {
    const v = ev.target.dataset.v;
    if (!v) return;
    loai = v;
    chonNhom("th-loai", v);
    tiLe = v === "element" ? "1:1" : FX.s.man.W > FX.s.man.H ? "3:2" : "2:3";
    chonNhom("th-ti-le", tiLe);
    veGoiY();
    capNhatGia();
  };
  $("th-ti-le").onclick = (ev) => {
    if (!ev.target.dataset.v) return;
    tiLe = ev.target.dataset.v;
    chonNhom("th-ti-le", tiLe);
    capNhatGia();
  };
  function veGoiY() {
    $("th-goi-y").innerHTML = GOI_Y[loai].map((g) => `<button>${thoat(g)}</button>`).join("");
  }
  $("th-goi-y").onclick = (ev) => {
    if (ev.target.tagName === "BUTTON") $("th-mo-ta").value = ev.target.textContent;
  };
  function veChatLuong() {
    const o = $("th-chat-luong"), dang = o.value;
    o.innerHTML = Object.keys(GIA).map((k) => `<option value="${k}">${taiMay() ? `${TEN_CL[k]} ~${vnd(GIA[k])}/ảnh vuông` : FX.giaKc("fx-anh-" + k) != null ? `${TEN_CL[k]} · ${FX.giaKc("fx-anh-" + k)} KC/ảnh` : TEN_CL[k]}</option>`).join("");
    if (dang) o.value = dang;
  }
  veChatLuong();
  $("th-chat-luong").onchange = capNhatGia;
  $("th-so-luong").onchange = capNhatGia;

  function giaUocTinh() {
    const mot = GIA[$("th-chat-luong").value] * (tiLe === "1:1" ? 1 : 1.5) + thamChieu.size * GIA_THAM_CHIEU;
    return Number($("th-so-luong").value) * mot;
  }
  function capNhatGia() {
    const n = Number($("th-so-luong").value);
    if ($("th-ve").textContent.startsWith("⏳")) return; // đang vẽ — đừng đè chữ chờ
    $("th-ve").innerHTML = `🎨 Vẽ ${n} hình ${FX.nhanGia(FX.giaAnhKc($("th-chat-luong").value, n, thamChieu.size), "~" + vnd(giaUocTinh()), FX.giaAnhGocKc?.($("th-chat-luong").value, n, thamChieu.size))}`;
  }

  // Ảnh trong bộ có thể làm tham chiếu (OpenAI nhận PNG / WEBP / JPG).
  function veThamChieu() {
    const ds = (s.tep || []).filter((x) => /\.(png|webp|jpe?g)$/i.test(x));
    for (const x of [...thamChieu]) if (!ds.includes(x)) thamChieu.delete(x);
    $("th-tham-chieu").innerHTML = ds.map((x) => `<div class="o ${thamChieu.has(x) ? "chon" : ""}" data-tep="${thoat(x)}" title="${thoat(x)}"><img src="/bo-hieu-ung/${s.bo.id}/${encodeURIComponent(x)}"></div>`).join("")
      || '<p class="mo nho" style="grid-column:1/-1">Kéo ảnh của anh vào app (hoặc vẽ trước một hình) là chọn được ở đây.</p>';
  }
  $("th-tham-chieu").onclick = (ev) => {
    const o = ev.target.closest(".o");
    if (!o) return;
    const t = o.dataset.tep;
    if (thamChieu.has(t)) thamChieu.delete(t);
    else if (thamChieu.size >= 4) return thongBao("Tối đa 4 ảnh tham chiếu", "loi");
    else thamChieu.add(t);
    veThamChieu();
    capNhatGia();
  };

  // Kho: hình AI đã vẽ (có ghi loại / tỉ lệ trong bo.hinhAi), cộng các tệp *-ai-* cũ.
  function dsKho() {
    const daGhi = new Map((s.bo.hinhAi || []).map((h) => [h.tep, h]));
    for (const x of s.tep || []) if (/-ai-/.test(x) && !daGhi.has(x)) daGhi.set(x, { tep: x, kieu: "element", tiLe: "1:1" });
    return [...daGhi.values()].filter((h) => (s.tep || []).includes(h.tep)).reverse();
  }
  function veKho() {
    const ds = dsKho();
    $("th-kho").innerHTML = ds.map((h) => `<div class="o ${h.tiLe === "2:3" ? "doc" : h.tiLe === "3:2" ? "ngang" : ""}" data-tep="${thoat(h.tep)}" title="${thoat(h.prompt || h.tep)}">
      <img src="/bo-hieu-ung/${s.bo.id}/${encodeURIComponent(h.tep)}" loading="lazy">
      <div class="viec"><button data-v="element">+ Món đồ</button><button data-v="khung" class="phu">+ Khung</button><button data-v="nen" class="phu">+ Nền</button><button data-v="sau" class="phu" title="Bối cảnh phía SAU người">+ Nền phía sau</button><button data-v="tc" class="phu" title="Dùng làm ảnh tham chiếu">↺ Tham chiếu</button></div></div>`).join("")
      || '<p class="mo nho" style="grid-column:1/-1">Chưa có hình nào.</p>';
  }
  $("th-kho").onclick = (ev) => {
    const v = ev.target.dataset.v, tep = ev.target.closest(".o")?.dataset.tep;
    if (!v || !tep) return;
    const h = dsKho().find((x) => x.tep === tep) || {};
    if (v === "tc") {
      thamChieu.add(tep);
      veThamChieu();
      capNhatGia();
      return thongBao("Đã chọn làm ảnh tham chiếu", "ok", 2);
    }
    if (v === "element") {
      const ten = h.prompt ? h.prompt.slice(0, 24) : "Hình AI";
      s.bo.elements.push({ id: FX.idElementMoi(ten), ten, kichThuoc: 0.3, anh: tep, promptAnh: h.prompt || "" });
      FX.doi("bo");
      return thongBao(FX.chuyenGia() ? "🧩 Đã thêm vào kho món đồ — kéo thẻ vào khung hình để dùng." : "🧩 Đã thêm món đồ — bấm “+ Món đồ” dưới dòng thời gian để cho nó bay vào.", "ok", 5);
    }
    // "+ Nền sau": gắn vào track nền sau đang thiếu hình (vd từ mẫu Bom nổ), không có thì tạo mới.
    if (v === "sau") {
      const cho = s.bo.tracks.find((x) => x.loai === "nen" && x.lop === "sau" && !x.anh);
      if (cho) {
        cho.anh = tep;
        cho.ten = (h.prompt || cho.ten || "").slice(0, 24);
        FX.doi("bo");
        return thongBao("🏞 Đã gắn hình vào lớp nền phía sau có sẵn.", "ok");
      }
      return themNen(tep, "cover", h.prompt, "sau");
    }
    themNen(tep, v === "khung" ? "contain" : "cover", h.prompt);
  };

  // Track nền / khung: hiện mờ dần vào lúc đầu phát, giữ 2 giây, mờ dần ra.
  function themNen(tep, vua, prompt, lop) {
    const t = Number(s.t.toFixed(2));
    s.bo.tracks.unshift({ loai: "nen", anh: tep, vua, ...(lop ? { lop } : {}), ten: (prompt || "").slice(0, 24), keyframes: [
      { t, opacity: 0, scale: 1 },
      { t: +(t + 0.3).toFixed(2), opacity: 1, scale: 1, ease: "out" },
      { t: +(t + 2.3).toFixed(2), opacity: 1, scale: 1 },
      { t: +(t + 2.8).toFixed(2), opacity: 0, scale: 1, ease: "inOut" },
    ] });
    s.chon = { track: 0, kf: null };
    FX.doi("bo");
    thongBao(vua === "contain" ? "🖼 Đã thêm khung phủ lên dòng thời gian." : "🌄 Đã thêm ảnh nền lên dòng thời gian — nhớ: nền đặc sẽ che camera trong OBS.", "ok");
  }
  FX.themNen = themNen;

  // ----- Việc vẽ đã trừ KC mà hình chưa về máy (mạng rớt lúc tải) → nút "Tải lại kết quả", không mất thêm KC -----
  const oChoTai = document.createElement("div");
  oChoTai.id = "th-cho-tai";
  $("th-ve").insertAdjacentElement("afterend", oChoTai);
  let choTai = [], dangTaiLai = "";
  function veChoTai() {
    oChoTai.innerHTML = choTai.map((v) => `<div class="canh-bao nho" style="margin-top:8px">
        <b>${v.thieu} hình AI đã vẽ (đã trừ KC) chưa tải được về máy.</b>${v.prompt ? `<br><span class="mo">“${thoat(v.prompt.slice(0, 80))}${v.prompt.length > 80 ? "…" : ""}”</span>` : ""}
        <div class="hang" style="margin-top:6px"><button class="nho" data-tai-lai="${thoat(v.id)}" ${dangTaiLai ? "disabled" : ""}>${dangTaiLai === v.id ? "⏳ Đang tải lại…" : "Tải lại kết quả (không mất thêm KC)"}</button><button class="nho phu" data-bo-cho-tai="${thoat(v.id)}" ${dangTaiLai ? "disabled" : ""} title="Không cần những hình này nữa">Bỏ</button></div>
      </div>`).join("");
  }
  async function napChoTai() {
    if (!s.bo) return;
    const bo = s.bo.id;
    try {
      const d = await api("/api/ai/viec-cho-tai?bo=" + encodeURIComponent(bo));
      if (s.bo?.id !== bo) return;
      choTai = d.ds || [];
    } catch {
      choTai = [];
    }
    veChoTai();
  }
  oChoTai.onclick = async (ev) => {
    const boId = ev.target.closest("[data-bo-cho-tai]")?.dataset.boChoTai;
    if (boId) {
      await api("/api/ai/bo-viec-cho-tai", { id: boId }).catch(() => {});
      return napChoTai();
    }
    const id = ev.target.closest("[data-tai-lai]")?.dataset.taiLai;
    if (!id || dangTaiLai || !s.bo) return;
    dangTaiLai = id;
    veChoTai();
    const bo = s.bo.id;
    try {
      const d = await api("/api/ai/tai-lai", { id });
      if (s.bo?.id === bo && d.bo === bo) {
        s.tep = [...(s.tep || []), ...d.anh];
        s.bo.hinhAi = [...(s.bo.hinhAi || []), ...d.anh.map((tep) => ({ tep, kieu: d.kieu, tiLe: d.tiLe, prompt: d.prompt, luc: new Date().toISOString() }))];
        FX.doi("bo");
      }
      thongBao(`Đã tải về ${d.anh.length} hình — không mất thêm KC.${d.conThieu ? ` Còn ${d.conThieu} hình chưa về, bấm lại lần nữa.` : ""}`, "ok", 6);
    } catch (err) {
      thongBao("Tải lại chưa được: " + thoat(err.message), "loi", 7);
    } finally {
      dangTaiLai = "";
      await napChoTai();
      veKho();
    }
  };

  $("th-ve").onclick = async () => {
    const prompt = $("th-mo-ta").value.trim();
    if (!prompt) return thongBao("Tả hình muốn vẽ trước đã", "loi");
    if (!s.bo) return;
    const nut = $("th-ve");
    nut.disabled = true;
    nut.textContent = "⏳ Đang vẽ… (20–90 giây)";
    const n = Number($("th-so-luong").value);
    $("th-kho").insertAdjacentHTML("afterbegin", Array.from({ length: n }, () => '<div class="dang-ve">đang vẽ…</div>').join(""));
    try {
      if (s.chuaLuu) await FX.luu();
      const d = await api("/api/ai/tao-hinh", { bo: s.bo.id, prompt, soLuong: n, chatLuong: $("th-chat-luong").value, kieu: loai, tiLe, thamChieu: [...thamChieu] });
      s.tep = [...(s.tep || []), ...d.anh];
      s.bo.hinhAi = [...(s.bo.hinhAi || []), ...d.anh.map((tep) => ({ tep, kieu: loai, tiLe, prompt, luc: new Date().toISOString() }))];
      FX.doi("bo");
      FX.capNhatChiPhi?.(d.homNay);
      thongBao(`Vẽ xong ${d.anh.length} hình · tốn ${FX.chuTon(d.tien)}${d.choTai ? ` · ${d.choTai.thieu} hình chưa tải được về — bấm “Tải lại kết quả” bên dưới (không mất thêm KC)` : d.loi?.length ? ` · ${d.loi.length} hình lỗi: ${thoat(d.loi[0])}` : ""}`, "ok", d.choTai ? 9 : 6);
    } catch (err) {
      // AI đã vẽ + đã trừ KC, chỉ hỏng khâu tải về: lời báo của máy chủ đã chỉ sang nút "Tải lại kết quả".
      if (err.duLieu?.ma === "tai-ket-qua-hong") {
        if (err.duLieu.vi && typeof err.duLieu.vi.soDu === "number") FX.capNhatVi?.(err.duLieu.vi);
        thongBao(thoat(err.message), "loi", 10);
      } else thongBao("Vẽ lỗi: " + thoat(err.message), "loi");
    } finally {
      napChoTai();
      nut.disabled = !s.ai.anh;
      nut.textContent = "";
      veKho();
      capNhatGia();
    }
  };

  FX.nghe((lyDo) => {
    if (lyDo === "ai") {
      $("th-chua-khoa").hidden = !!s.ai.anh;
      $("th-ve").disabled = !s.ai.anh;
    }
    if (lyDo === "ai" || lyDo === "tai-khoan") {
      veChatLuong();
      capNhatGia();
    }
    if (lyDo === "mo-bo") napChoTai();
    if (lyDo === "mo-bo" || lyDo === "bo") {
      if (!s.bo) return;
      // Chỉ vẽ lại khi danh sách tệp đổi — "bo" bắn 60 lần/giây lúc kéo keyframe.
      const khoa = s.bo.id + "|" + (s.tep || []).join(",") + "|" + (s.bo.hinhAi || []).length;
      if (khoa === khoaCu) return;
      khoaCu = khoa;
      veThamChieu();
      veKho();
    }
  });
  veGoiY();
  capNhatGia();
})();
