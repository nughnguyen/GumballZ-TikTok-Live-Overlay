// Bảng thuộc tính bên phải: sửa lớp (track) / mốc (keyframe) đang chọn bằng thanh trượt + ô số.
// Không chọn gì thì hiện thông tin hiệu ứng, nút Gắn quà và (chế độ chuyên gia) vị trí trên mặt.
(() => {
  const { $, s, thoat } = FX;
  const hop = $("thuoc-tinh");
  const EASE = [["linear", "Đều"], ["in", "Tăng tốc (lao tới)"], ["out", "Giảm tốc (văng ra)"], ["inOut", "Mượt hai đầu"], ["back", "Vượt rồi lùi"], ["elastic", "Nảy"], ["nhay", "Nhảy cóc (giữ rồi nhảy)"]];

  // Một dòng số: nhãn + thanh trượt + ô gõ.
  function oSo(nhan, gt, { min, max, buoc, khiDoi }) {
    const d = document.createElement("div");
    d.className = "o-so";
    d.innerHTML = `<span>${nhan}</span><input type="range" min="${min}" max="${max}" step="${buoc}"><input type="number" step="${buoc}">`;
    const [tr, so] = d.querySelectorAll("input");
    tr.value = so.value = Number(gt ?? 0).toFixed(3).replace(/\.?0+$/, "") || 0;
    tr.oninput = () => {
      so.value = tr.value;
      khiDoi(Number(tr.value));
    };
    so.onchange = () => {
      tr.value = so.value;
      khiDoi(Number(so.value));
    };
    return d;
  }
  // Ô chữ cho x / y: nhận số hoặc tham chiếu điểm "@ma.x+0.04".
  function oChu(nhan, gt, khiDoi, goiY) {
    const d = document.createElement("div");
    d.className = "o-chu";
    d.innerHTML = `<span>${nhan}</span><input spellcheck="false" ${goiY ? `title="${goiY}"` : ""}>`;
    const o = d.querySelector("input");
    o.value = gt ?? "";
    o.onchange = () => {
      const v = o.value.trim();
      khiDoi(v !== "" && !isNaN(Number(v)) ? Number(v) : v);
    };
    return d;
  }
  function oMau(nhan, gt, khiDoi) {
    const d = document.createElement("div");
    d.className = "o-chu";
    d.innerHTML = `<span>${nhan}</span><input type="color" style="padding:0;height:26px">`;
    const o = d.querySelector("input");
    o.value = gt;
    o.oninput = () => khiDoi(o.value);
    return d;
  }
  function oChon(nhan, gt, luaChon, khiDoi) {
    const d = document.createElement("div");
    d.className = "o-chu";
    d.innerHTML = `<span>${nhan}</span><select>${luaChon.map(([v, t]) => `<option value="${thoat(v)}" ${v === gt ? "selected" : ""}>${thoat(t)}</option>`).join("")}</select>`;
    d.querySelector("select").onchange = (ev) => khiDoi(ev.target.value);
    return d;
  }
  const nhom = (tieuDe) => {
    const d = document.createElement("div");
    d.className = "nhom";
    d.innerHTML = `<div class="nhom-tieu-de">${tieuDe}</div>`;
    return d;
  };
  const sua = (fn, lyDo = "bo") => (v) => {
    fn(v);
    FX.doi(lyDo);
  };
  // Chế độ đơn giản: tên đời thường ("má"); chuyên gia: mã thô "@ma · mô tả".
  const dsDiem = () => FX.diemDangDung().map((id) => ["@" + id, FX.chuyenGia() ? "@" + id + (s.bo.diem?.[id] ? " · " + s.bo.diem[id] : "") : FX.tenDiem(id)]);

  function veKhongChon() {
    hop.innerHTML = `<h2>📦 Hiệu ứng</h2>`;
    const g = nhom("Mô tả");
    const ta = document.createElement("textarea");
    ta.rows = 3;
    ta.value = s.bo.moTa || "";
    ta.onchange = () => {
      s.bo.moTa = ta.value;
      FX.doi("bo");
    };
    g.appendChild(ta);
    hop.appendChild(g);
    // Gắn quà TikTok (qua GumballZ Live) — cả hai chế độ đều có; chế độ đơn giản thay hẳn khối kích hoạt.
    const gq = nhom("Chạy khi được tặng quà");
    gq.insertAdjacentHTML("beforeend", `<p class="mo nho">Chọn quà TikTok nào thì hiệu ứng này tự chạy.</p><button class="rong" id="nut-gan-qua">🎁 Gắn quà</button>`);
    gq.querySelector("#nut-gan-qua").onclick = async () => {
      // Lưu trước: luật GumballZ Live / cảnh mồi nhớ theo TÊN đã lưu trên đĩa.
      if (s.chuaLuu && !s.bo.chiXem) await FX.luu();
      FX.ganQua?.mo(s.bo.id);
    };
    hop.appendChild(gq);
    const gd = nhom("Vị trí trên mặt");
    gd.classList.add("chi-chuyen-gia");
    gd.insertAdjacentHTML("beforeend", `<p class="mo nho">Kéo vòng đỏ trên khung hình để đặt, lăn chuột trên vòng để đổi cỡ. Đã nối OBS thì vị trí được đổi sang toạ độ camera thật.</p>`);
    for (const id of FX.diemDangDung()) {
      const p = FX.diem(id);
      const daKhoanh = !!s.thietLap.diem?.[id];
      gd.insertAdjacentHTML("beforeend", `<div class="o-chu"><span>${thoat(FX.tenDiem(id))} <span class="mo nho">@${thoat(id)}</span></span><span class="${daKhoanh ? "ok" : "canh-bao"}">${daKhoanh ? "✓ đã chọn" : "chưa chọn"} (${p.x.toFixed(2)}, ${p.y.toFixed(2)})</span></div>`);
    }
    hop.appendChild(gd);
    const gk = nhom("Kích hoạt từ phần mềm khác");
    gk.classList.add("chi-chuyen-gia");
    gk.innerHTML += `<p class="mo nho">TikFinity, Streamer.bot, Stream Deck, GumballZ Live… dùng cách chạy nào cũng được. Tín hiệu dồn dập sẽ xếp hàng chạy lần lượt.</p>
      <div class="cua"><b>🔗 Đường link</b> <span class="mo nho">— dán vào ô Webhook / HTTP request của app kia</span>
        <div class="hang"><code id="kh-link" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></code><button class="phu nho" id="kh-chep">Chép</button></div></div>
      <div class="cua"><b>⚡ Bật nguồn ẩn trong OBS</b> <span class="mo nho">— êm nhất, không đổi cảnh</span><div class="nho" id="kh-nguon">…</div></div>
      <div class="cua"><b>🎬 Chuyển cảnh trong OBS</b> <span class="mo nho">— lên combo thì mỗi lần chuyển cảnh là một lượt (nhịp từ 0,1 giây trở lên); hết combo app tự về cảnh chính</span><div class="nho" id="kh-canh">…</div>
        <div class="mo nho">Trong app kia chỉ chọn cảnh <b>FX · …</b>. Cảnh <b>FX ⇄ …</b> là cảnh dự phòng app tự đổi tên qua lại — đừng xoá, đừng chọn.</div></div>
      <button class="rong phu" id="kh-cai">Tạo “bật nguồn” + “chuyển cảnh” trong OBS</button>${/^nhot-tu-/.test(s.bo?.id || "") ? `
      <div class="cua" style="margin-top:10px"><b>🔒 Cảnh trò chơi Nhốt tù</b> <span class="mo nho">— cảnh OBS riêng cho Trò chơi đếm giờ của GumballZ Live: có quà là GumballZ Live chuyển sang cảnh này (song sắt sập xuống, ngồi tù), hết giờ trả cảnh cũ + chạy Ra tù</span>
        <div class="nho" id="kh-canh-tro">…</div></div>
      <button class="rong" id="kh-canh-tro-tao">Tạo cảnh “GumballZ Trò · Nhốt tù” trong OBS</button>` : ""}
      <div class="nhom-tieu-de" style="margin-top:10px">Lần chạy gần đây</div><div id="kh-nhat-ky" class="nho mo">—</div>`;
    hop.appendChild(gk);
    if (FX.chuyenGia()) napKichHoat();
    hop.insertAdjacentHTML("beforeend", `<p class="mo nho" style="margin-top:14px">Bấm một dòng ở dòng thời gian hoặc một món đồ trên khung hình để sửa.</p>`);
  }

  // Trạng thái cửa kích hoạt của bộ đang mở (hỏi máy chủ, vì phải xem OBS).
  async function napKichHoat() {
    if (!s.bo) return;
    const id = s.bo.id;
    let d;
    try {
      d = await FX.api("/api/kich-hoat/" + id);
    } catch {
      return;
    }
    if (!document.getElementById("kh-link") || s.bo?.id !== id) return;
    $("kh-link").textContent = d.link;
    $("kh-chep").onclick = () => navigator.clipboard.writeText(d.link).then(() => FX.thongBao("Đã chép link", "ok", 2));
    const dong = (co, ten, viec) => (!d.noi ? '<span class="canh-bao">Chưa nối OBS</span>' : co ? `<span class="ok">✓</span> ${viec} <code>${thoat(ten)}</code>` : '<span class="canh-bao">chưa tạo</span>');
    $("kh-nguon").innerHTML = dong(d.coNguon, d.tenNguon, "bật nguồn");
    $("kh-canh").innerHTML = dong(d.coCanh, d.tenCanh, "chuyển sang cảnh");
    $("kh-cai").disabled = !d.noi;
    $("kh-cai").onclick = async () => {
      try {
        const kq = await FX.api(`/api/kich-hoat/${id}/cai`, {});
        FX.thongBao(`✓ Đã tạo trong OBS (cảnh chính: “${thoat(kq.canhChinh)}”)${kq.daCo.length ? " · có sẵn: " + thoat(kq.daCo.join(", ")) : ""}`, "ok", 6);
        napKichHoat();
      } catch (err) {
        FX.thongBao(thoat(err.message), "loi");
      }
    };
    if (document.getElementById("kh-canh-tro")) {
      const ve = async () => {
        const c = await FX.api("/api/canh-tro-choi/nhot-tu").catch(() => null);
        if (!document.getElementById("kh-canh-tro")) return;
        $("kh-canh-tro").innerHTML = !c?.noi ? '<span class="canh-bao">Chưa nối OBS</span>' : c.coCanh ? `<span class="ok">✓</span> đã có cảnh <code>${thoat(c.canh)}</code> — trong GumballZ Live chọn cảnh này ở ô “Cảnh OBS”` : '<span class="canh-bao">chưa tạo</span>';
        $("kh-canh-tro-tao").disabled = !c?.noi;
      };
      $("kh-canh-tro-tao").onclick = async () => {
        try {
          const kq = await FX.api("/api/canh-tro-choi/nhot-tu", {});
          FX.thongBao(`✓ Đã ${kq.daCo ? "cập nhật" : "tạo"} cảnh “${thoat(kq.canh)}” (lồng cảnh chính “${thoat(kq.canhChinh)}”)`, "ok", 6);
          ve();
        } catch (err) {
          FX.thongBao(thoat(err.message), "loi");
        }
      };
      ve();
    }
    try {
      const nk = await FX.api("/api/kich-hoat/nhat-ky");
      const el = document.getElementById("kh-nhat-ky");
      if (el) el.innerHTML = nk.slice(0, 6).map((x) => `${new Date(x.luc).toLocaleTimeString("vi-VN")} · ${thoat(x.cua)} · ${thoat(x.ten)} → ${thoat(x.ketQua)}`).join("<br>") || "—";
    } catch {}
  }
  FX.napKichHoat = napKichHoat;

  // Thanh trượt cho keyframe đang chọn, theo loại track.
  function veKeyframe(tr, kf, loai) {
    const g = nhom(`Mốc ${s.chon.kf + 1}/${tr.keyframes.length} · giây ${kf.t.toFixed(2).replace(".", ",")}`);
    g.appendChild(oSo("Thời điểm", kf.t, { min: 0, max: Math.max(5, FX.tong() + 1), buoc: 0.01, khiDoi: sua((v) => (kf.t = Math.max(0, v))) }));
    if (loai === "nen") {
      g.appendChild(oSo("Hiện rõ", kf.opacity ?? 1, { min: 0, max: 1, buoc: 0.01, khiDoi: sua((v) => (kf.opacity = v)) }));
      g.appendChild(oSo("Phóng to", kf.scale ?? 1, { min: 0.5, max: 2, buoc: 0.01, khiDoi: sua((v) => (kf.scale = v)) }));
    } else if (loai === "overlay") {
      const ox = oChu("X", kf.x, sua((v) => (kf.x = v)), "Số 0..1 (ra ngoài màn được) hoặc @ma.x+0.04");
      const oy = oChu("Y", kf.y, sua((v) => (kf.y = v)), "Số 0..1 hoặc @ma.y-0.1");
      ox.classList.add("chi-chuyen-gia");
      oy.classList.add("chi-chuyen-gia");
      g.appendChild(ox);
      g.appendChild(oy);
      g.appendChild(oSo("Xoay (°)", kf.xoay ?? 0, { min: -1440, max: 1440, buoc: 1, khiDoi: sua((v) => (kf.xoay = v)) }));
      g.appendChild(oSo("Cỡ", kf.scale ?? 1, { min: 0, max: 3, buoc: 0.01, khiDoi: sua((v) => (kf.scale = v)) }));
      g.appendChild(oSo("Hiện rõ", kf.opacity ?? 1, { min: 0, max: 1, buoc: 0.01, khiDoi: sua((v) => (kf.opacity = v)) }));
    } else if (loai === "nguon") {
      g.appendChild(oSo("Dời ngang", kf.dx ?? 0, { min: -1, max: 1, buoc: 0.001, khiDoi: sua((v) => (kf.dx = v)) }));
      g.appendChild(oSo("Dời dọc", kf.dy ?? 0, { min: -1, max: 1, buoc: 0.001, khiDoi: sua((v) => (kf.dy = v)) }));
      g.appendChild(oSo("Phóng", kf.scale ?? 1, { min: 0.2, max: 3, buoc: 0.01, khiDoi: sua((v) => (kf.scale = v)) }));
      g.appendChild(oSo("Xoay (°)", kf.xoay ?? 0, { min: -1440, max: 1440, buoc: 1, khiDoi: sua((v) => (kf.xoay = v)) }));
      g.appendChild(oSo("Giãn ngang", kf.sx ?? 1, { min: 0.05, max: 3, buoc: 0.01, khiDoi: sua((v) => (kf.sx = v)) }));
      g.appendChild(oSo("Ép dọc (bẹp)", kf.sy ?? 1, { min: 0.05, max: 3, buoc: 0.01, khiDoi: sua((v) => (kf.sy = v)) }));
    } else {
      const mau = MauFilter.MAU[tr.mau];
      for (const [k, ts] of Object.entries(mau?.thamSo || { do_manh: { ten: "Độ mạnh", min: 0, max: 1.5, buoc: 0.01 } }))
        g.appendChild(oSo(ts.ten, kf[k] ?? mau?.trungTinh?.[k] ?? 0, { min: ts.min, max: ts.max, buoc: ts.buoc, khiDoi: sua((v) => (kf[k] = v)) }));
    }
    if (s.chon.kf > 0) g.appendChild(oChon("Cách đi tới", kf.ease || "linear", EASE, sua((v) => (kf.ease = v))));
    const h = document.createElement("div");
    h.className = "hang";
    h.innerHTML = `<button class="phu nho" data-v="ve">↦ Tua tới đây</button><button class="phu nho" data-v="xoa">🗑 Xoá mốc</button>`;
    h.onclick = (ev) => {
      if (ev.target.dataset.v === "ve") {
        s.t = kf.t;
        FX.doi("t");
        FX.ve();
      }
      if (ev.target.dataset.v === "xoa" && tr.keyframes.length > 1) {
        tr.keyframes.splice(s.chon.kf, 1);
        s.chon.kf = null;
        FX.doi("bo");
      }
    };
    g.appendChild(h);
    return g;
  }

  // Khối mốc chung: danh sách ◆ + thanh trượt của ◆ đang chọn.
  function khoiKeyframe(tr, loai, goiY) {
    const gk = nhom("Mốc");
    gk.appendChild(danhSachKf(tr));
    hop.appendChild(gk);
    const kf = tr.keyframes[s.chon.kf];
    if (kf) hop.appendChild(veKeyframe(tr, kf, loai));
    else if (goiY) hop.insertAdjacentHTML("beforeend", `<p class="mo nho">${goiY}</p>`);
  }

  function danhSachKf(tr) {
    const d = document.createElement("div");
    d.className = "kf-ds";
    tr.keyframes.forEach((k, j) => {
      const b = document.createElement("button");
      b.className = s.chon.kf === j ? "dang" : "";
      b.textContent = `◆ ${k.t.toFixed(2).replace(".", ",")}s`;
      b.onclick = () => {
        s.chon.kf = j;
        s.t = k.t;
        FX.doi("chon");
        FX.doi("t");
      };
      d.appendChild(b);
    });
    return d;
  }

  function ve() {
    if (!s.bo) return (hop.innerHTML = "");
    const tr = s.bo.tracks[s.chon.track];
    if (!tr) return veKhongChon();
    hop.innerHTML = `<h2><span class="cham" style="background:${FX.mauTrack(tr)}"></span>${thoat(FX.tenTrack(tr))}</h2>`;
    const hangNut = document.createElement("div");
    hangNut.className = "hang";
    hangNut.innerHTML = '<button class="phu nho" data-v="nhan">⧉ Nhân đôi</button><button class="phu nho" data-v="xoa">🗑 Xoá lớp</button>';
    hangNut.onclick = (ev) => {
      if (ev.target.dataset.v === "nhan") FX.nhanBanTrack(s.chon.track);
      if (ev.target.dataset.v === "xoa") FX.xoaTrack(s.chon.track);
    };
    hop.appendChild(hangNut);

    if (tr.loai === "overlay") {
      const el = s.bo.elements.find((e) => e.id === tr.element);
      const g = nhom(el?.chu ? "Chữ" : "Món đồ");
      g.appendChild(oChon("Dùng", tr.element, s.bo.elements.map((e) => [e.id, (e.chu ? "🔤 " : "🖼 ") + (e.ten || e.chu || e.id)]), sua((v) => (tr.element = v))));
      if (el) {
        g.appendChild(oChu("Tên", el.ten || el.id, sua((v) => (el.ten = String(v)))));
        if (el.chu !== undefined) {
          g.appendChild(oChu("Nội dung", el.chu, sua((v) => (el.chu = String(v)))));
          g.appendChild(oMau("Màu chữ", el.mau || "#ffe066", sua((v) => (el.mau = v))));
          g.appendChild(oMau("Màu viền", el.vien || "#111111", sua((v) => (el.vien = v))));
        }
        g.appendChild(oSo(el.chu !== undefined ? "Cỡ chữ" : "Bề rộng", el.kichThuoc || 0.3, { min: 0.05, max: 0.9, buoc: 0.01, khiDoi: sua((v) => (el.kichThuoc = v)) }));
      }
      hop.appendChild(g);
      khoiKeyframe(tr, "overlay", "Chọn một ◆, hoặc kéo món đồ trên khung hình (thân = dời, góc = phóng, chấm trên = xoay) — app ghi mốc ở chỗ đang xem.");
    } else if (tr.loai === "nen") {
      const dsAnh = (s.tep || []).filter((x) => /\.(png|webp|gif|svg|jpe?g)$/i.test(x));
      const g = nhom("Nền / khung phủ toàn màn hình");
      g.appendChild(oChon("Hình", tr.anh || "", [["", "— chọn —"], ...dsAnh.map((x) => [x, x])], sua((v) => (tr.anh = v || null))));
      g.appendChild(oChu("Tên", tr.ten || "", sua((v) => (tr.ten = String(v)))));
      g.appendChild(oChon("Nằm ở", tr.lop || "truoc", [["truoc", "Trước camera (phủ lên người)"], ["sau", "Sau camera (bối cảnh — cần tách nền / camera bay)"]], sua((v) => (tr.lop = v === "sau" ? "sau" : undefined))));
      g.appendChild(oChon("Vừa khung", tr.vua || "cover", [["cover", "Phủ kín (cắt bớt mép)"], ["contain", "Vừa trong (giữ đủ hình)"], ["fill", "Kéo giãn"]], sua((v) => (tr.vua = v))));
      g.insertAdjacentHTML("beforeend", '<p class="mo nho">Lớp này nằm TRÊN camera trong OBS: ảnh nền đặc sẽ che người — dùng ngắn (chuyển cảnh) hoặc dùng loại “Khung phủ” có giữa trong suốt.</p>');
      hop.appendChild(g);
      khoiKeyframe(tr, "nen");
    } else if (tr.loai === "tach-nen") {
      const g = nhom("Tách nền sau người");
      g.appendChild(oChon("Cách", tr.cach || "ai", [["ai", FX.chuyenGia() ? "AI tách người (phần phụ trợ tách nền · obs-backgroundremoval)" : "AI tách người (phần phụ trợ tách nền)"], ["phong-xanh", "Phông xanh lá (có sẵn OBS)"]], sua((v) => (tr.cach = v))));
      g.appendChild(oSo("Bắt đầu", tr.t || 0, { min: 0, max: Math.max(5, FX.tong() + 1), buoc: 0.01, khiDoi: sua((v) => (tr.t = Math.max(0, v))) }));
      g.appendChild(oSo("Thời lượng", tr.giay || 3, { min: 0.2, max: 15, buoc: 0.05, khiDoi: sua((v) => (tr.giay = v)) }));
      if (tr.cach === "phong-xanh") g.appendChild(oSo("Độ nhạy", tr.doNhay ?? 420, { min: 100, max: 1000, buoc: 5, khiDoi: sua((v) => (tr.doNhay = v)) }));
      g.insertAdjacentHTML("beforeend", '<p class="mo nho">Trong khoảng này người được tách khỏi phông: thêm lớp <b>🏞 Nền phía sau</b> để đặt bối cảnh phía sau, và lớp <b>🎥 Chuyển động camera</b> để người bay / xoay trên bối cảnh đó.</p>');
      hop.appendChild(g);
    } else if (tr.loai === "nguon") {
      const g = nhom("Chuyển động camera");
      g.appendChild(oChu("Tên", tr.ten || "", sua((v) => (tr.ten = String(v)))));
      g.insertAdjacentHTML("beforeend", '<p class="mo nho">Dời / phóng / xoay CHÍNH camera của bạn trong OBS, quanh tâm hình. Không cần phần phụ trợ. Hết hiệu ứng app tự trả camera về chỗ cũ. Kéo trên khung hình = dời, lăn chuột = phóng, Shift + lăn = xoay.</p>');
      hop.appendChild(g);
      khoiKeyframe(tr, "nguon");
    } else if (tr.loai === "filter") {
      const mau = MauFilter.MAU[tr.mau];
      const g = nhom("Bộ lọc lên camera");
      g.appendChild(oChon("Kiểu", tr.mau, Object.entries(MauFilter.MAU).map(([k, m]) => [k, m.ten + (m.coSan ? " (có sẵn OBS)" : "")]), sua((v) => {
        tr.mau = v;
        // đổi kiểu: đặt lại keyframe về đúng tham số của kiểu mới (giữ thời điểm)
        const m = MauFilter.MAU[v];
        tr.keyframes = tr.keyframes.map((k, i) => {
          const o = { t: k.t, ...(k.ease ? { ease: k.ease } : {}) };
          const giua = i > 0 && i < tr.keyframes.length - 1;
          for (const [ten, ts] of Object.entries(m.thamSo)) o[ten] = giua ? Number((ts.max * 0.6).toFixed(2)) : m.trungTinh[ten];
          return o;
        });
      })));
      if (mau?.coTam) g.appendChild(oChon("Tâm", tr.tam || "@ma", dsDiem(), sua((v) => (tr.tam = v))));
      for (const [k, v] of Object.entries(mau?.co || {}))
        g.appendChild(oSo(v.ten, tr.co?.[k] ?? v.macDinh, { min: v.min, max: v.max, buoc: v.buoc, khiDoi: sua((x) => ((tr.co = tr.co || {})[k] = x)) }));
      if (mau && !mau.coSan) g.insertAdjacentHTML("beforeend", `<p class="mo nho">Cần phần phụ trợ biến dạng mặt trong OBS${FX.chuyenGia() ? " (obs-shaderfilter)" : ""}.</p>`);
      hop.appendChild(g);
      khoiKeyframe(tr, "filter");
      const cuoi = tr.keyframes[tr.keyframes.length - 1];
      if (mau && cuoi && Object.entries(mau.trungTinh).some(([k, v]) => (cuoi[k] ?? v) !== v))
        hop.insertAdjacentHTML("beforeend", `<p class="canh-bao nho">⚠ Mốc cuối nên trả về bình thường để mặt hết hiệu ứng (app vẫn tự dọn khi hiệu ứng chạy xong).</p>`);
    } else {
      const g = nhom("Sự kiện");
      g.appendChild(oChon("Việc", tr.viec, [["am-thanh", "🔊 Âm thanh"], ["no-sao", "✨ Nổ sao"], ["rung", "📳 Rung camera"], ["chop", "⚡ Chớp màn hình"], ["mua", "🌧 Mưa tim / pháo giấy"], ["no-lon", "💥 Nổ lớn"], ["loe-sao", "✦ Lóe sao bay mất"], ["khoi-bup", "💨 Khói bụp"]], sua((v) => {
        tr.viec = v;
        if (v === "rung") Object.assign(tr, { nguon: "CAM_IDOL", giay: tr.giay || 0.35, bienDo: tr.bienDo || 0.012 });
        if (v === "no-sao") tr.tai = tr.tai || "@ma";
        if (v === "am-thanh") tr.am = tr.am || "bop";
        if (v === "chop") Object.assign(tr, { mau: "#ffffff", giay: 0.25, doManh: 0.85 });
        if (v === "mua") Object.assign(tr, { kieu: "tim", giay: 2.5, matDo: 0.5 });
        if (v === "no-lon") Object.assign(tr, { tai: tr.tai || "@ma", co: 0.35 });
        if (v === "loe-sao") Object.assign(tr, { tai: tr.tai || "@dau", co: 0.11, mau: "#9fdcff" });
        if (v === "khoi-bup") Object.assign(tr, { tai: tr.tai || "@ma", co: 0.22, det: 0.35, mau: "#efe9e1" });
      })));
      g.appendChild(oSo("Thời điểm", tr.t, { min: 0, max: Math.max(5, FX.tong() + 1), buoc: 0.01, khiDoi: sua((v) => (tr.t = Math.max(0, v))) }));
      if (tr.viec === "am-thanh") {
        const dsAm = (s.tep || []).filter((x) => /\.(mp3|wav|ogg|webm|m4a|aac)$/i.test(x));
        g.appendChild(oChon("Tiếng", tr.am || "bop", [...Object.entries(AmTongHop.AM_CO_SAN).map(([k, v]) => [k, v + " · có sẵn"]), ...dsAm.map((x) => [x, "📁 " + x])], sua((v) => (tr.am = v))));
        g.appendChild(oSo("Âm lượng", tr.amLuong ?? 1, { min: 0, max: 1, buoc: 0.01, khiDoi: sua((v) => (tr.amLuong = v)) }));
        const h = document.createElement("div");
        h.className = "hang";
        h.innerHTML = '<button class="phu nho">▶ Nghe thử</button>';
        h.querySelector("button").onclick = () => FX.nghe_am(tr);
        g.appendChild(h);
        if (!dsAm.length) g.insertAdjacentHTML("beforeend", '<p class="mo nho">Kéo tệp MP3 / WAV từ máy vào app để có thêm tiếng riêng.</p>');
      }
      if (tr.viec === "no-sao") {
        g.appendChild(oChon("Tại", tr.tai || "@ma", dsDiem(), sua((v) => (tr.tai = v))));
        g.appendChild(oSo("Số hạt", tr.soHat || 26, { min: 6, max: 80, buoc: 1, khiDoi: sua((v) => (tr.soHat = v)) }));
      }
      if (tr.viec === "no-lon") {
        g.appendChild(oChon("Tại", typeof tr.tai === "string" ? tr.tai : "@ma", dsDiem(), sua((v) => (tr.tai = v))));
        g.appendChild(oSo("Cỡ vụ nổ", tr.co ?? 0.35, { min: 0.1, max: 0.9, buoc: 0.01, khiDoi: sua((v) => (tr.co = v)) }));
      }
      if (tr.viec === "loe-sao" || tr.viec === "khoi-bup") {
        if (typeof tr.tai === "string") g.appendChild(oChon("Tại", tr.tai, dsDiem(), sua((v) => (tr.tai = v))));
        else {
          g.appendChild(oSo("Vị trí X", tr.tai?.x ?? 0.5, { min: -0.2, max: 1.2, buoc: 0.01, khiDoi: sua((v) => (tr.tai = { ...tr.tai, x: v })) }));
          g.appendChild(oSo("Vị trí Y", tr.tai?.y ?? 0.1, { min: -0.2, max: 1.2, buoc: 0.01, khiDoi: sua((v) => (tr.tai = { ...tr.tai, y: v })) }));
        }
        if (tr.viec === "khoi-bup") {
          g.appendChild(oSo("Cỡ khói", tr.co ?? 0.22, { min: 0.05, max: 0.6, buoc: 0.01, khiDoi: sua((v) => (tr.co = v)) }));
          g.appendChild(oSo("Độ dẹt", tr.det ?? 0.35, { min: 0.15, max: 1, buoc: 0.01, khiDoi: sua((v) => (tr.det = v)) }));
          g.appendChild(oMau("Màu khói", tr.mau || "#efe9e1", sua((v) => (tr.mau = v))));
        } else {
          g.appendChild(oSo("Cỡ sao", tr.co ?? 0.11, { min: 0.03, max: 0.4, buoc: 0.01, khiDoi: sua((v) => (tr.co = v)) }));
          g.appendChild(oMau("Màu quầng", tr.mau || "#9fdcff", sua((v) => (tr.mau = v))));
        }
      }
      if (tr.viec === "rung") {
        g.appendChild(oSo("Thời lượng", tr.giay || 0.35, { min: 0.05, max: 2, buoc: 0.01, khiDoi: sua((v) => (tr.giay = v)) }));
        g.appendChild(oSo("Biên độ", tr.bienDo || 0.012, { min: 0.001, max: 0.05, buoc: 0.001, khiDoi: sua((v) => (tr.bienDo = v)) }));
      }
      if (tr.viec === "chop") {
        g.appendChild(oMau("Màu", tr.mau || "#ffffff", sua((v) => (tr.mau = v))));
        g.appendChild(oSo("Thời lượng", tr.giay || 0.25, { min: 0.05, max: 1.5, buoc: 0.01, khiDoi: sua((v) => (tr.giay = v)) }));
        g.appendChild(oSo("Độ mạnh", tr.doManh ?? 0.85, { min: 0.1, max: 1, buoc: 0.01, khiDoi: sua((v) => (tr.doManh = v)) }));
      }
      if (tr.viec === "mua") {
        g.appendChild(oChon("Kiểu", tr.kieu || "tim", [["tim", "💖 Tim"], ["giay", "🎊 Pháo giấy"], ["sao", "⭐ Sao"]], sua((v) => (tr.kieu = v))));
        g.appendChild(oSo("Thời lượng", tr.giay || 2.5, { min: 0.5, max: 8, buoc: 0.1, khiDoi: sua((v) => (tr.giay = v)) }));
        g.appendChild(oSo("Mật độ", tr.matDo ?? 0.5, { min: 0, max: 1, buoc: 0.01, khiDoi: sua((v) => (tr.matDo = v)) }));
      }
      hop.appendChild(g);
    }
  }

  FX.nghe((lyDo) => {
    // Đang kéo thanh trượt trong bảng này thì đừng vẽ lại (mất tiêu điểm).
    if (lyDo === "t" || lyDo === "nen") return;
    if (lyDo === "bo" && hop.contains(document.activeElement) && /range|color/.test(document.activeElement.type)) return;
    if (lyDo === "thiet-lap" && s.chon.track != null) return;
    ve();
  });
})();
