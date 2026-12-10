// Khung Trợ lý AI (tab trái):
//   1. Ý tưởng → Claude phân tích → kịch bản (Element, điểm khoanh, dòng thời gian)
//   2. Xem kịch bản → "Dùng kịch bản này" (tạo bộ mới, hoặc thay bộ đang mở)
//   3. Cổng duyệt 1: mỗi Element vẽ 1–4 phương án bằng gpt-image → bấm chọn = duyệt
//   4. Cổng duyệt 2: chỉnh trên dòng thời gian, chạy thử OBS → "Duyệt bộ hiệu ứng"
// Mọi nút tốn tiền đều ghi giá ước tính ngay trên nút.
(() => {
  const { $, s, api, thoat, thongBao, vnd } = FX;
  // Giá: qua máy chủ thì tính bằng KC theo bảng giá máy chủ trả (FX.giaKc / FX.giaAnhKc trong tai-khoan.js).
  // GIA_ANH chỉ còn dùng cho chế độ tại máy (GUMBALLZ_FX_AI_TAI_MAY=1): VNĐ ước tính mỗi ảnh 1024², đo 07-11-2026.
  const GIA_ANH = { low: 160, medium: 650, high: 2500 };
  const taiMay = () => s.ai.cheDo === "tai-may";
  const chuNutPhanTich = () => "✨ AI nghĩ hiệu ứng " + FX.nhanGia(FX.giaKc("fx-phan-tich"), "~1.300đ", FX.giaGocKc?.("fx-phan-tich"));
  const chuNutChinh = () => "✎ AI sửa hiệu ứng " + FX.nhanGia(FX.giaKc("fx-sua-bo"), "~1.300–2.400đ", FX.giaGocKc?.("fx-sua-bo"));
  const chuChatLuong = (k) => (taiMay() ? `${TEN_CL[k]} ~${vnd(GIA_ANH[k])}/ảnh` : FX.giaKc("fx-anh-" + k) != null ? `${TEN_CL[k]} · ${FX.giaKc("fx-anh-" + k)} KC/ảnh` : TEN_CL[k]);
  const nhanGiaAnh = (cl, n) => FX.nhanGia(FX.giaAnhKc(cl, n, 0), "~" + vnd(n * GIA_ANH[cl]), FX.giaAnhGocKc?.(cl, n, 0));
  function veNhanGia() {
    if (!$("ai-phan-tich").disabled || !$("ai-phan-tich").textContent.startsWith("⏳")) $("ai-phan-tich").innerHTML = chuNutPhanTich();
    if (!$("ai-chinh-nut").disabled || !$("ai-chinh-nut").textContent.startsWith("⏳")) $("ai-chinh-nut").innerHTML = chuNutChinh();
  }
  const TEN_CL = { low: "Nháp", medium: "Vừa", high: "Đẹp" };
  let kichBan = null; // kết quả phân tích đang chờ người dùng quyết

  const GOI_Y = [
    "Một chiếc dép bay tới đập vào má thì má idol sưng lên rồi xẹp lại",
    "Quả trứng bay trúng trán, trán u một cục, nổ sao, rồi xẹp",
    "Cú đấm găng boxing từ trái bay vào má, camera rung mạnh",
    "Bó hoa hồng bay vào nhẹ nhàng, má idol ửng hồng phồng nhẹ",
  ];
  $("goi-y-y-tuong").innerHTML = GOI_Y.map((g) => `<button>${thoat(g.length > 38 ? g.slice(0, 36) + "…" : g)}</button>`).join("");
  $("goi-y-y-tuong").onclick = (ev) => {
    const i = [...$("goi-y-y-tuong").children].indexOf(ev.target);
    if (i >= 0) $("y-tuong").value = GOI_Y[i];
  };

  function capNhatChiPhi(homNay) {
    if (!homNay) return;
    s.ai.homNay = homNay;
    // Qua máy chủ thì tính bằng KC; tại máy (khoá riêng) mới còn ước tính bằng đồng.
    const tien = homNay.kc != null ? `${Number(homNay.kc).toLocaleString("vi-VN")} KC` : taiMay() ? vnd(homNay.vnd) : "0 KC";
    $("chi-phi").textContent = `AI hôm nay: ${tien}${homNay.soLan ? ` · ${homNay.soLan} lần` : ""}`;
  }

  function hienKhoa() {
    const thieu = [];
    if (!s.ai.claude) thieu.push("trợ lý AI");
    if (!s.ai.anh) thieu.push("vẽ hình AI");
    $("ai-chua-khoa").hidden = !thieu.length;
    $("ai-chua-khoa").innerHTML = thieu.length ? `Chưa bật ${thieu.join(" và ")} trên máy này — nút AI tương ứng tạm tắt. Phần tự làm bằng tay vẫn dùng bình thường.` : "";
    $("ai-phan-tich").disabled = !s.ai.claude;
  }

  // ---------------- 1 · phân tích ----------------
  $("ai-phan-tich").onclick = async () => {
    const yTuong = $("y-tuong").value.trim();
    if (yTuong.length < 4) return thongBao("Gõ ý tưởng trước đã", "loi");
    const nut = $("ai-phan-tich");
    nut.disabled = true;
    nut.innerHTML = "⏳ AI đang nghĩ…";
    try {
      const d = await api("/api/ai/phan-tich", { yTuong });
      kichBan = d;
      capNhatChiPhi(d.homNay);
      veKichBan();
      thongBao(`AI nghĩ xong · tốn ${FX.chuTon(d.tien)}`, "ok");
    } catch (err) {
      thongBao("AI chưa nghĩ được: " + thoat(err.message), "loi");
    } finally {
      nut.disabled = !s.ai.claude;
      nut.innerHTML = chuNutPhanTich();
    }
  };

  const giayVn = (t) => String(t ?? 0).replace(".", ",");
  const TEN_VIEC = { "am-thanh": "Âm thanh", "no-sao": "Nổ sao", rung: "Rung camera", chop: "Chớp màn hình", mua: "Mưa", "no-lon": "Nổ lớn", "loe-sao": "Lóe sao", "khoi-bup": "Khói bụp" };
  const tenViec = (e) => TEN_VIEC[e.viec] || e.viec;
  function veKichBan() {
    const kb = kichBan?.kichBan;
    const cg = FX.chuyenGia();
    $("ai-kich-ban").hidden = !kb;
    if (!kb) return;
    const tom = (kb.overlay || []).map((o) => {
      const k = o.keyframes;
      return `${thoat(kb.elements.find((e) => e.id === o.element)?.ten || o.element)}: ${giayVn(k[0]?.t ?? 0)}s → ${giayVn(k[k.length - 1]?.t ?? 0)}s`;
    });
    $("kb-noi-dung").innerHTML = `
      <div class="kb-the"><b>${thoat(kb.ten)}</b><br><span class="mo">${thoat(kb.moTa)}</span></div>
      <div class="kb-the"><b>Món đồ cần vẽ</b><ul>${kb.elements.map((e) => `<li>${thoat(e.ten)}${cg ? ` <span class="mo">(${thoat(e.id)})</span>` : ""}</li>`).join("")}</ul></div>
      <div class="kb-the"><b>Vị trí trên mặt cần chọn</b><ul>${kb.diem.map((d) => `<li>${cg ? "@" + thoat(d.id) : thoat(FX.tenDiem(d.id))} — ${thoat(d.moTa)}</li>`).join("") || "<li>không</li>"}</ul></div>
      <div class="kb-the"><b>Lúc xuất hiện</b><ul>${tom.map((x) => `<li>🖼 ${x}</li>`).join("")}
        ${kb.suKien.map((e) => `<li>${({ "am-thanh": "🔊", "no-sao": "✨", rung: "📳" })[e.viec] || "•"} ${cg ? thoat(e.viec) + " @ " + e.t + "s" : thoat(tenViec(e)) + " ở giây " + giayVn(e.t)}</li>`).join("")}
        ${kb.filters.map((f) => `<li>🎛 ${cg ? `${thoat(f.mau)} tại ${thoat(f.tam)}` : `${thoat(window.MauFilter?.MAU[f.mau]?.ten || f.mau)} ở ${thoat(FX.tenDiem(f.tam))}`}: ${giayVn(f.keyframes[0]?.t)}s → ${giayVn(f.keyframes[f.keyframes.length - 1]?.t)}s</li>`).join("")}</ul></div>
      ${kb.giaiThich ? `<div class="kb-the"><b>AI giải thích</b><br><span class="mo">${thoat(kb.giaiThich)}</span></div>` : ""}`;
  }

  $("kb-bo").onclick = () => {
    kichBan = null;
    veKichBan();
  };

  $("kb-dung").onclick = async () => {
    if (!kichBan) return;
    const moi = kichBan.bo;
    try {
      const b = await api("/api/bo", { bo: moi });
      await FX.napDsBo();
      await FX.moBo(b.id);
      kichBan = null;
      veKichBan();
      s.t = 0;
      FX.phat?.();
      thongBao("Đã dựng lên dòng thời gian — giờ vẽ hình cho từng món đồ ở mục “Vẽ hình & chọn hình”.", "ok", 6);
    } catch (err) {
      thongBao(thoat(err.message), "loi");
    }
  };

  // ---------------- ✎ chỉnh bộ đang mở bằng lời ----------------
  // AI chỉ trả các thao tác sửa / thêm / xoá track → phần không nhắc tới giữ nguyên. Kết quả
  // hiện ra để xem trước; bấm "Áp dụng" mới đổi bộ (một bước hoàn tác, Ctrl+Z là về như cũ).
  const GOI_Y_CHINH = ["Cho vụ nổ to hơn", "Idol bay chậm hơn, lâu hơn 1 giây", "Thêm tiếng boing lúc rơi xuống", "Đổi màu ánh sao sang vàng", "Rung camera mạnh hơn lúc nổ", "Rút gọn cả hiệu ứng còn 3 giây"];
  $("goi-y-chinh").innerHTML = GOI_Y_CHINH.map((g) => `<button>${thoat(g)}</button>`).join("");
  $("goi-y-chinh").onclick = (ev) => {
    const i = [...$("goi-y-chinh").children].indexOf(ev.target);
    if (i >= 0) $("ai-chinh-yeu-cau").value = GOI_Y_CHINH[i];
  };
  let deXuat = null;
  function veDeXuat() {
    const hop = $("ai-chinh-kq");
    hop.hidden = !deXuat;
    if (!deXuat) return (hop.innerHTML = "");
    const elMoi = deXuat.bo.elements.filter((e) => !e.anh && e.chu === undefined && !s.bo.elements.some((x) => x.id === e.id));
    hop.innerHTML = `
      <div class="kb-the doi"><b>AI sẽ đổi ${deXuat.soThaoTac} chỗ</b><ul>${deXuat.tomTat.map((x) => `<li>${thoat(x)}</li>`).join("") || "<li>không đổi gì</li>"}</ul></div>
      ${deXuat.giaiThich ? `<div class="kb-the"><span class="mo">${thoat(deXuat.giaiThich)}</span></div>` : ""}
      ${elMoi.length ? `<div class="kb-the canh-bao">Có ${elMoi.length} món đồ mới cần vẽ hình (mục “Vẽ hình & chọn hình” bên dưới).</div>` : ""}
      <div class="hang"><button id="ai-chinh-ap">✔ Áp dụng</button><button id="ai-chinh-xem" class="phu">▶ Xem thử</button><button id="ai-chinh-bo" class="phu">Bỏ</button></div>`;
    $("ai-chinh-ap").onclick = () => apDung();
    $("ai-chinh-bo").onclick = () => ((deXuat = null), veDeXuat());
    $("ai-chinh-xem").onclick = () => {
      // xem thử = áp dụng + phát từ đầu; không ưng thì Ctrl+Z
      apDung(true);
    };
  }
  function apDung(xemNgay) {
    if (!deXuat || !s.bo || deXuat.bo.id !== s.bo.id) return thongBao("Hiệu ứng đang mở đã đổi — nhờ AI sửa lại nhé", "loi");
    s.bo.elements = deXuat.bo.elements;
    s.bo.tracks = deXuat.bo.tracks;
    s.chon = { track: null, kf: null };
    deXuat = null;
    veDeXuat();
    FX.doi("bo");
    veTaoHinh();
    if (xemNgay) {
      s.t = 0;
      FX.phat?.();
    }
    thongBao("Đã áp dụng thay đổi của AI — không ưng thì bấm ↶ (Ctrl+Z) để về như cũ.", "ok", 6);
  }
  $("ai-chinh-nut").onclick = async () => {
    if (!s.bo) return thongBao("Mở một hiệu ứng trước đã", "loi");
    const yeuCau = $("ai-chinh-yeu-cau").value.trim();
    if (yeuCau.length < 3) return thongBao("Gõ muốn sửa gì trước đã", "loi");
    const nut = $("ai-chinh-nut");
    nut.disabled = true;
    nut.innerHTML = "⏳ AI đang sửa…";
    try {
      const d = await api("/api/ai/sua-bo", { yeuCau, bo: s.bo });
      deXuat = d;
      capNhatChiPhi(d.homNay);
      veDeXuat();
      thongBao(`AI sửa xong · tốn ${FX.chuTon(d.tien)}. Xem lại rồi bấm Áp dụng.`, "ok");
    } catch (err) {
      thongBao("AI chưa sửa được: " + thoat(err.message), "loi");
    } finally {
      nut.disabled = !s.ai.claude;
      nut.innerHTML = chuNutChinh();
    }
  };
  function capNhatKhungChinh() {
    $("ai-chinh").hidden = !s.bo;
    $("ai-chinh-ten").textContent = s.bo ? "· " + (s.bo.ten || s.bo.id) : "";
    $("ai-chinh-nut").disabled = !s.ai.claude;
  }

  // ---------------- 3 · tạo hình & duyệt ----------------
  function veTaoHinh() {
    const hopDs = $("ds-tao-hinh");
    if (!s.bo?.elements?.some((e) => e.chu === undefined)) return (hopDs.innerHTML = '<p class="mo nho">Chưa có món đồ nào cần vẽ.</p>');
    hopDs.innerHTML = "";
    for (const el of s.bo.elements) {
      if (el.chu !== undefined) continue; // chữ nổi không cần vẽ hình
      const the = document.createElement("div");
      the.className = "th-the";
      const daDuyet = !!el.anh;
      const phuongAn = s.duyetHinh[el.id] || [];
      the.innerHTML = `
        <div class="tieu-de">${daDuyet ? `<img src="/bo-hieu-ung/${s.bo.id}/${el.anh}">` : ""}<span>${thoat(el.ten || el.id)}</span>
          <span class="nho ${daDuyet ? "ok" : "canh-bao"}" style="margin-left:auto">${daDuyet ? "✔ đã chọn" : "chưa chọn"}</span></div>
        <textarea rows="3" class="prompt" placeholder="Mô tả hình (tiếng Anh vẽ chuẩn hơn, tiếng Việt cũng được)">${thoat(el.promptAnh || "")}</textarea>
        <div class="hang">
          <select class="cl">${Object.keys(GIA_ANH).map((k) => `<option value="${k}">${chuChatLuong(k)}</option>`).join("")}</select>
          <select class="sl" style="max-width:70px">${[1, 2, 3, 4].map((n) => `<option ${n === 2 ? "selected" : ""}>${n}</option>`).join("")}</select>
        </div>
        <button class="ve rong" ${s.ai.anh ? "" : "disabled"}>🎨 Vẽ thử</button>
        <div class="luoi-anh">${phuongAn.map((u) => `<div class="o ${el.anh && u.endsWith("/" + el.anh) ? "chon" : ""}" data-url="${thoat(u)}"><img src="${thoat(u)}"></div>`).join("")}</div>`;
      const nut = the.querySelector(".ve");
      const capNhatGia = () => {
        const n = Number(the.querySelector(".sl").value), cl = the.querySelector(".cl").value;
        nut.innerHTML = `🎨 Vẽ thử ${n} hình ${nhanGiaAnh(cl, n)}`;
      };
      the.querySelector(".cl").onchange = capNhatGia;
      the.querySelector(".sl").onchange = capNhatGia;
      the.querySelector(".prompt").onchange = (ev) => {
        el.promptAnh = ev.target.value;
        FX.doi("bo");
      };
      capNhatGia();
      nut.onclick = () => veHinh(el, the);
      the.querySelector(".luoi-anh").onclick = (ev) => {
        const o = ev.target.closest(".o");
        if (!o) return;
        el.anh = o.dataset.url.split("/").pop();
        FX.doi("bo");
        FX.luu();
        thongBao(`Đã chọn hình cho “${thoat(el.ten || el.id)}”.`, "ok");
      };
      hopDs.appendChild(the);
    }
  }

  async function veHinh(el, the) {
    const prompt = the.querySelector(".prompt").value.trim();
    if (!prompt) return thongBao("Mô tả hình trước đã", "loi");
    const soLuong = Number(the.querySelector(".sl").value), chatLuong = the.querySelector(".cl").value;
    const nut = the.querySelector(".ve"), luoi = the.querySelector(".luoi-anh");
    nut.disabled = true;
    nut.textContent = "⏳ Đang vẽ… (20–60 giây)";
    luoi.insertAdjacentHTML("afterbegin", Array.from({ length: soLuong }, () => '<div class="dang-ve">đang vẽ…</div>').join(""));
    el.promptAnh = prompt;
    try {
      if (s.chuaLuu) await FX.luu();
      const d = await api("/api/ai/tao-hinh", { bo: s.bo.id, elementId: el.id, prompt, soLuong, chatLuong });
      s.duyetHinh[el.id] = [...d.urls, ...(s.duyetHinh[el.id] || [])];
      capNhatChiPhi(d.homNay);
      thongBao(`Vẽ xong ${d.urls.length} hình · tốn ${FX.chuTon(d.tien)}${d.loi?.length ? ` · ${d.loi.length} hình lỗi` : ""}. Bấm vào hình ưng ý để chọn.`, "ok", 6);
    } catch (err) {
      thongBao("Vẽ lỗi: " + thoat(err.message), "loi");
    }
    veTaoHinh();
  }

  $("nut-duyet").onclick = async () => {
    if (!s.bo) return;
    const thieu = s.bo.elements.filter((e) => !e.anh && e.chu === undefined);
    if (thieu.length) return thongBao(`Còn ${thieu.length} món đồ chưa chọn hình: ${thieu.map((e) => thoat(e.ten || e.id)).join(", ")}`, "loi");
    s.bo.daDuyet = new Date().toISOString();
    await FX.luu();
    thongBao("✔ Xong — hiệu ứng sẵn sàng. Bấm <b>🎁 Gắn vào quà TikTok</b> để nó tự chạy khi được tặng quà.", "ok", 7);
  };
  $("nut-gan-qua-ai").onclick = async () => {
    if (!s.bo) return thongBao("Mở một hiệu ứng trước đã", "loi");
    if (s.chuaLuu && !s.bo.chiXem) await FX.luu();
    FX.ganQua?.mo(s.bo.id);
  };

  let soElTruoc = -1;
  FX.nghe((lyDo) => {
    // Vẽ lại khi mở bộ, hoặc khi số Element đổi (thêm bằng kéo thả / tải lên / xoá).
    const soEl = s.bo?.elements?.length ?? 0;
    if (lyDo === "mo-bo" || lyDo === "ai" || lyDo === "tai-khoan" || (lyDo === "bo" && soEl !== soElTruoc)) veTaoHinh();
    if (lyDo === "ai" || lyDo === "tai-khoan") veNhanGia();
    if (lyDo === "mo-bo" || lyDo === "ai") {
      if (lyDo === "mo-bo") (deXuat = null), veDeXuat();
      capNhatKhungChinh();
    }
    soElTruoc = soEl;
    if (lyDo === "ai") {
      hienKhoa();
      capNhatChiPhi(s.ai.homNay);
    }
  });
  FX.veTaoHinh = veTaoHinh;
  FX.capNhatChiPhi = capNhatChiPhi;
})();
