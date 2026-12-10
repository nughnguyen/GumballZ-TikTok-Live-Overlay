// Hộp Mua 3 bước: Thử → Mua → Chọn quà. FX.mua3Buoc.mo(bo, { buoc, chayNgay, khiDoi })
//   bo     = một hiệu ứng của cửa hàng (dòng của GET /api/cho/cua-hang): id = boId, taiMay, daMua, coBanThu…
//   buoc   = 1 (Thử) | 2 (Mua) | 3 (Chọn quà — chỉ khi đã có trên máy)
//   chayNgay = true: vào bước 1 là chạy bản thử luôn (nút "▶ Thử" trên thẻ)
//   khiDoi = gọi khi hộp đóng (trang Cửa hàng vẽ lại thẻ: đã mua, đã có…)
// Mua dùng MỘT khoá giao dịch cho mỗi lần mở hộp: bấm lại / nạp KC xong bấm tiếp không trừ đôi.
// Không alert/confirm: mất KC thì bấm hai lần trên chính cái nút (FX.haiLan).
(() => {
  const { s, api, thoat, thongBao } = FX;
  const so = (n) => Number(n || 0).toLocaleString("vi-VN");
  const giay = (ms) => (ms ? (ms / 1000).toFixed(1).replace(/\.0$/, "").replace(".", ",") + " giây" : "");
  const TEN_PLUGIN = { "obs-shaderfilter": "phần phụ trợ biến dạng mặt", "obs-backgroundremoval": "phần phụ trợ tách nền" };
  const BUOC = ["Thử", "Mua", "Chọn quà"];
  const taoKhoa = () => (crypto.randomUUID ? crypto.randomUUID() : "k" + Date.now().toString(36) + Math.random().toString(36).slice(2, 14));
  const maLoi = (err) => err?.duLieu?.ma || err?.ma || "";

  let st = null; // { bo, buoc, khoa, thu, idMay, khiDoi, the, sinh, dong, kq }
  let sinhMo = 0;

  // Chỉ báo bước — gan-qua.js cũng dùng (hộp "Chọn quà" mở riêng: Thử / Mua coi như xong).
  function chiBao(buoc, daQua = false) {
    return `<ol id="hm-buoc" class="hm-buoc">${BUOC.map((ten, i) => {
      const n = i + 1;
      const lop = n < buoc || (daQua && n < 3) ? "xong" : n === buoc ? "dang" : "";
      return `<li class="${lop}" data-buoc="${n}"><i>${lop === "xong" ? "✓" : n}</i>${ten}</li>`;
    }).join("")}</ol>`;
  }

  const mienPhi = (b) => b.mienPhi || b.giaKc === 0;
  const daMua = (b) => !!(b.daMua || b.cuaToi);
  const conMo = (x) => st && st === x && !st.dong;

  function mo(bo, { buoc = 1, chayNgay = false, khiDoi } = {}) {
    if (!bo) return;
    if (bo.taiMay) buoc = 3;
    else if (buoc === 3) buoc = 2;
    if (buoc !== 1 && buoc !== 2 && buoc !== 3) buoc = 1;
    const x = { bo, buoc, khoa: taoKhoa(), thu: null, idMay: bo.taiMay || null, khiDoi, sinh: ++sinhMo, dong: false, kq: { thu: "", mua: "" }, taiHong: false, ngungBan: false };
    st = x;
    x.the = FX.hop.mo(
      `<div class="hm"><h3 class="hm-ten">${thoat(bo.ten)}</h3><div id="hm-buoc-o"></div><div id="hm-than"></div></div>`,
      {
        rong: true,
        khiDong: () => {
          x.dong = true;
          try {
            x.khiDoi?.();
          } catch {}
        },
      }
    );
    x.the.querySelector("#hm-buoc-o").onclick = (ev) => {
      const li = ev.target.closest("[data-buoc]");
      if (!li || !conMo(x)) return;
      const n = Number(li.dataset.buoc);
      // Lùi về bước Thử được khi chưa mua; đã có trên máy thì chỉ còn bước Chọn quà.
      if (n === 1 && x.buoc === 2) sangBuoc(x, 1);
      else if (n === 2 && x.buoc === 1 && !x.idMay) sangBuoc(x, 2);
    };
    ve(x);
    if (chayNgay && x.buoc === 1 && bo.coBanThu) chayThu(x);
  }

  function sangBuoc(x, n) {
    x.buoc = n;
    ve(x);
  }

  function ve(x) {
    if (!conMo(x)) return;
    const o = x.the.querySelector("#hm-buoc-o");
    o.innerHTML = chiBao(x.buoc, !!x.idMay);
    // Hiệu ứng miễn phí: bước Thử coi như đã qua (không có gì để trả).
    if (mienPhi(x.bo) && !x.bo.coBanThu && x.buoc >= 2) o.querySelector('[data-buoc="1"]').className = "xong qua";
    const than = x.the.querySelector("#hm-than");
    if (x.buoc === 1) veThu(x, than);
    else if (x.buoc === 2) veMua(x, than);
    else veQua(x, than);
  }

  // ---------------- hình / clip ----------------
  // Ưu tiên: clip xem trước → ảnh bìa động (chung.js gắn video khi vào tầm nhìn) → ảnh bìa tĩnh.
  function hinh(b, { clip = true } = {}) {
    if (clip && b.xemTruoc) return `<video src="${thoat(b.xemTruoc)}" ${b.bia ? `poster="${thoat(b.bia)}"` : ""} muted autoplay loop playsinline></video>`;
    const dong = b.biaDong ? ` data-bia-dong="${thoat(b.biaDong)}"` : "";
    if (b.bia) return `<img src="${thoat(b.bia)}" alt=""${dong}>`;
    return b.biaDong ? `<img alt=""${dong} style="visibility:hidden">` : '<span class="trong">FX</span>';
  }
  const dongTom = (b) => [b.tacGia?.ten || "Ẩn danh", `${so(b.luotMua)} lượt dùng`, giay(b.thoiLuongMs)].filter(Boolean).map(thoat).join(" · ");

  // ---------------- bước 1 · Thử ----------------
  function veThu(x, than) {
    const b = x.bo;
    than.innerHTML = `<div id="hm-thu" class="hm-hai-cot">
      <div class="hm-xem">${hinh(b)}</div>
      <div class="hm-ben">
        ${b.moTa ? `<p class="hm-mo-ta">${thoat(b.moTa)}</p>` : ""}
        <p class="mo nho">${dongTom(b)}</p>
        ${b.coBanThu
          ? `<button id="hm-chay-thu" class="to">▶ Thử trên OBS</button>
             <p class="mo nho">Chạy bản thử miễn phí ngay trên OBS của bạn — hình nhỏ hơn và có chữ “BẢN THỬ”.</p>`
          : `<p class="mo nho">Hiệu ứng này chưa có bản thử — xem ${b.xemTruoc ? "clip" : "hình"} bên cạnh để biết nó trông thế nào.</p>`}
        <div id="hm-thu-kq" class="hm-kq">${x.kq.thu}</div>
        <button id="hm-sang-mua" class="${b.coBanThu ? "phu" : ""}">${mienPhi(b) ? "Ưng rồi, lấy miễn phí →" : daMua(b) ? "Đã mua — tải về →" : `Ưng rồi, mua · ${so(b.giaKc)} KC →`}</button>
      </div>
    </div>`;
    than.querySelector("#hm-sang-mua").onclick = () => sangBuoc(x, 2);
    const nut = than.querySelector("#hm-chay-thu");
    if (nut) nut.onclick = () => chayThu(x);
    ganNutKq(x, than);
  }
  function datKqThu(x, html) {
    x.kq.thu = html;
    const o = conMo(x) && x.buoc === 1 ? x.the.querySelector("#hm-thu-kq") : null;
    if (o) {
      o.innerHTML = html;
      ganNutKq(x, x.the);
    }
  }
  // Nút trong ô kết quả (vẽ lại bằng innerHTML) — gắn một lần theo data-hm.
  function ganNutKq(x, goc) {
    for (const n of goc.querySelectorAll("[data-hm]")) {
      n.onclick = () => {
        const v = n.dataset.hm;
        if (v === "chay-lai") chayThu(x, true);
        else if (v === "ket-noi-obs" || v === "cai-phu-tro") moThietLap(x);
        else if (v === "tai-lai") taiVe(x);
        else if (v === "ve-thu") sangBuoc(x, 1);
      };
    }
  }
  function moThietLap(x) {
    // Màn thiết lập nằm dưới hộp này → đóng hộp, thiết lập xong mở lại đúng bước đang dở.
    const { bo, buoc, khiDoi } = x;
    FX.hop.dong();
    FX.thietLapLanDau.mo(null, (tt) => {
      FX.trangChu?.mo(tt);
      mo(bo, { buoc, khiDoi });
    });
  }

  async function chayThu(x, lai) {
    if (!conMo(x)) return;
    const nut = x.the.querySelector("#hm-chay-thu");
    if (nut) {
      nut.disabled = true;
      nut.textContent = "Đang chuẩn bị bản thử…";
    }
    datKqThu(x, '<p class="mo">Đang tải bản thử và chạy trên OBS…</p>');
    let d;
    try {
      if (lai && x.thu?.id) {
        try {
          d = await api(`/api/thu/${encodeURIComponent(x.thu.id)}/chay`, {});
        } catch (err) {
          if (maLoi(err) !== "het-han-thu") throw err;
          x.thu = null; // hết 15 phút → xin bản thử mới
        }
      }
      if (!d) d = await api("/api/thu", { boId: x.bo.id }, undefined, { sauDangNhap: () => conMo(x) && chayThu(x) });
      if (!conMo(x)) return;
      x.thu = { id: d.id, het: d.het };
      if (d.coObs === false)
        datKqThu(x, `<div class="canh-bao-hop">Chưa nối OBS — xem ${x.bo.xemTruoc ? "clip" : "hình"} bên cạnh, hoặc kết nối OBS để thấy hiệu ứng chạy thật.</div>
          <div class="hang"><button class="phu nho" data-hm="ket-noi-obs">Kết nối OBS</button><button class="phu nho" data-hm="chay-lai">Chạy lại</button></div>`);
      else if (d.loiObs)
        datKqThu(x, `<div class="canh-bao-hop">Hình đã chạy, nhưng phần camera chưa chạy được: ${thoat(d.loiObs)}</div>
          <div class="hang"><button class="phu nho" data-hm="cai-phu-tro">Cài phần phụ trợ</button><button class="phu nho" data-hm="chay-lai">Chạy lại</button></div>`);
      else
        datKqThu(x, `<p class="ok">▶ Đang chạy bản thử trên OBS (hình nhỏ, có chữ BẢN THỬ). Bản thử tự xoá sau 15 phút.</p>
          ${d.xepHang ? `<p class="mo nho">Đang có hiệu ứng khác chạy — xếp hàng thứ ${so(d.xepHang)}.</p>` : ""}
          <div class="hang"><button class="phu nho" data-hm="chay-lai">↻ Chạy lại</button></div>`);
    } catch (err) {
      if (!conMo(x)) return;
      const ma = maLoi(err);
      if (ma === "khong-co-ban-thu") {
        x.bo.coBanThu = false;
        x.kq.thu = '<p class="mo nho">Hiệu ứng này hiện không có bản thử.</p>';
        return ve(x);
      }
      if (ma === "can-dang-nhap") datKqThu(x, '<p class="mo nho">Đăng nhập xong là bản thử tự chạy.</p>');
      else datKqThu(x, `<p class="loi">Chưa chạy được bản thử: ${thoat(err.message)}</p>`);
    } finally {
      const n = conMo(x) ? x.the.querySelector("#hm-chay-thu") : null;
      if (n) {
        n.disabled = false;
        n.textContent = x.thu ? "▶ Thử lại trên OBS" : "▶ Thử trên OBS";
      }
    }
  }

  // ---------------- bước 2 · Mua ----------------
  function chuNutMua(x) {
    const b = x.bo;
    if (x.ngungBan) return "Đã ngừng bán";
    if (x.taiHong || daMua(b)) return "⬇ Tải về máy";
    if (mienPhi(b)) return "Lấy miễn phí";
    return `Mua · ${so(b.giaKc)} KC`;
  }
  function veMua(x, than) {
    const b = x.bo;
    const t = FX.taiKhoan?.lay?.();
    const dn = !!FX.taiKhoan?.dangNhap?.();
    const soDu = t?.vi?.soDu;
    const thieu = dn && typeof soDu === "number" && !mienPhi(b) && !daMua(b) ? b.giaKc - soDu : 0;
    const can = (b.canPlugin || []).map((p) => TEN_PLUGIN[p] || p);
    const diem = (b.canDiem || []).map((d) => FX.tenDiem(d));
    than.innerHTML = `<div id="hm-mua" class="hm-hai-cot">
      <div class="hm-xem nho">${hinh(b, { clip: false })}</div>
      <div class="hm-ben">
        <div class="hm-gia">${mienPhi(b) ? "Miễn phí" : daMua(b) ? "Đã mua" : `${so(b.giaKc)} <small>KC</small>`}</div>
        <ul class="hm-tom">
          <li><span>Tác giả</span><b>${thoat(b.tacGia?.ten || "Ẩn danh")}</b></li>
          <li><span>Ví của bạn</span><b>${dn ? (typeof soDu === "number" ? so(soDu) + " KC" : "—") : "Chưa đăng nhập"}</b></li>
          <li><span>Cần cài thêm</span><b>${can.length ? thoat(can.join(", ")) : "Không cần cài thêm gì"}</b></li>
          ${diem.length ? `<li><span>Cần chọn vị trí</span><b>${thoat(diem.join(", "))}</b></li>` : ""}
        </ul>
        ${thieu > 0 ? `<p class="canh-bao nho">Ví còn thiếu ${so(thieu)} KC — bấm mua là mở chỗ nạp, nạp xong mua tiếp luôn.</p>` : ""}
        <p class="mo nho">${mienPhi(b) ? "Tải về là dùng được ngay." : "Trả một lần, dùng mãi — tải lại bao nhiêu lần cũng không mất thêm."}</p>
        <div id="hm-mua-kq" class="hm-kq">${x.kq.mua}</div>
        <button id="hm-nut-mua" class="to" ${x.ngungBan ? "disabled" : ""}>${chuNutMua(x)}</button>
        ${b.coBanThu && !daMua(b) ? '<button class="tc-lien-ket" data-hm="ve-thu">← Thử trước đã</button>' : ""}
      </div>
    </div>`;
    const nut = than.querySelector("#hm-nut-mua");
    nut.onclick = () => {
      if (x.taiHong || daMua(b) || mienPhi(b)) return taiVe(x);
      FX.haiLan(nut, `Xác nhận mua · ${so(b.giaKc)} KC`, () => lamMua(x));
    };
    ganNutKq(x, than);
  }
  function datKqMua(x, html) {
    x.kq.mua = html;
    const o = conMo(x) && x.buoc === 2 ? x.the.querySelector("#hm-mua-kq") : null;
    if (o) {
      o.innerHTML = html;
      ganNutKq(x, o);
    }
  }
  function khoaNut(x, chu) {
    const n = conMo(x) && x.buoc === 2 ? x.the.querySelector("#hm-nut-mua") : null;
    if (!n) return;
    n.disabled = !!chu || x.ngungBan;
    n.textContent = chu || chuNutMua(x);
  }

  async function lamMua(x) {
    if (!conMo(x)) return;
    const b = x.bo;
    khoaNut(x, "Đang mua…");
    datKqMua(x, "");
    const tiep = () => conMo(x) && x.buoc === 2 && lamMua(x); // CÙNG khoá → không trừ đôi
    try {
      const d = await api("/api/cho/mua", { boId: b.id, khoa: x.khoa, gia: b.giaKc }, undefined, { sauDangNhap: tiep, sauNapKc: tiep });
      b.daMua = true;
      if (typeof d.soDu === "number") FX.capNhatVi?.({ soDu: d.soDu });
      thongBao(d.moi === false ? "Bạn đã mua hiệu ứng này từ trước — đang tải về." : `Đã mua “${thoat(b.ten)}” — trừ ${so(d.giaKc ?? b.giaKc)} KC.`, "ok", 5);
      if (!conMo(x)) return;
      await taiVe(x);
    } catch (err) {
      if (!conMo(x)) return;
      const ma = maLoi(err);
      if (ma === "gia-doi") {
        if (Number.isInteger(err.duLieu?.gia)) b.giaKc = err.duLieu.gia;
        x.khoa = taoKhoa();
        x.kq.mua = `<div class="canh-bao-hop">Giá vừa đổi thành <b>${so(b.giaKc)} KC</b> — bấm lại để mua.</div>`;
        return ve(x);
      }
      if (ma === "khoa-da-dung") {
        x.khoa = taoKhoa();
        datKqMua(x, '<div class="canh-bao-hop">Lần mua trước chưa rõ kết quả — bấm lại để mua (đã mua rồi thì không bị trừ lần nữa).</div>');
      } else if (ma === "khong-con-ban" || err.status === 404) {
        x.ngungBan = true;
        datKqMua(x, '<div class="canh-bao-hop">Hiệu ứng này đã ngừng bán.</div>');
        FX.trangChu?.lamMoi?.();
      } else if (ma === "can-dang-nhap") datKqMua(x, '<p class="mo nho">Đăng nhập xong là mua tiếp.</p>');
      else if (ma === "thieu-kc") datKqMua(x, '<p class="mo nho">Nạp KC xong là mua tiếp — không cần bấm lại.</p>');
      else datKqMua(x, `<p class="loi">Mua chưa được: ${thoat(err.message)}</p>`);
      khoaNut(x);
    }
  }

  async function taiVe(x) {
    if (!conMo(x)) return;
    const b = x.bo;
    if (x.buoc !== 2) sangBuoc(x, 2);
    khoaNut(x, "Đang tải về máy…");
    datKqMua(x, '<p class="mo">Đang tải hiệu ứng về máy…</p>');
    try {
      const d = await api("/api/cho/tai-ve", { boId: b.id }, undefined, { sauDangNhap: () => conMo(x) && taiVe(x) });
      b.taiMay = d.id;
      x.idMay = d.id;
      x.taiHong = false;
      x.kq.mua = "";
      try {
        await FX.napDsBo();
      } catch {}
      if (!conMo(x)) return thongBao(`📦 Đã tải “${thoat(d.ten)}” về máy.`, "ok", 4);
      sangBuoc(x, 3);
    } catch (err) {
      if (!conMo(x)) return;
      const ma = maLoi(err);
      if (ma === "can-dang-nhap") {
        datKqMua(x, '<p class="mo nho">Đăng nhập xong là tải tiếp.</p>');
      } else if (ma === "chua-mua") {
        datKqMua(x, '<p class="loi">Bạn chưa mua hiệu ứng này.</p>');
      } else if (daMua(b)) {
        x.taiHong = true;
        datKqMua(x, `<div class="canh-bao-hop">Đã mua — tải về chưa được: ${thoat(err.message)}<br><span class="mo nho">Bấm “Tải lại”, không bị trừ KC lần nữa.</span></div>
          <div class="hang"><button class="phu nho" data-hm="tai-lai">↻ Tải lại</button></div>`);
      } else datKqMua(x, `<p class="loi">Tải về chưa được: ${thoat(err.message)}</p>`);
      khoaNut(x);
    }
  }

  // ---------------- bước 3 · Chọn quà ----------------
  function veQua(x, than) {
    than.innerHTML = '<div id="hm-qua"></div>';
    if (!FX.ganQua) return void (than.innerHTML = '<p class="loi">Chưa nạp được phần gắn quà — tải lại app.</p>');
    FX.ganQua.ve(than.querySelector("#hm-qua"), x.idMay, { khiXong: () => FX.hop.dong(), loiChao: `✓ “${thoat(x.bo.ten)}” đã có trên máy. Giờ chọn quà TikTok để hiệu ứng tự chạy khi được tặng.` });
  }

  FX.mua3Buoc = { mo, chiBao, dangMo: () => !!st && !st.dong };
})();
