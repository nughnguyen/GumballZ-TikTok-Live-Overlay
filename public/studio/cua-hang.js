// Cửa hàng bộ FX trong Studio:
//   - nút "Bán hiệu ứng này" (tab Hiệu ứng): soát → ảnh bìa → danh mục → giá KC → bản thử → gửi lên cửa hàng
//   - mục "Bộ đã đăng": trạng thái duyệt, lượt mua, KC kiếm được, gỡ / nộp lại
//   - tab "Cửa hàng": xem bộ đang bán, mua bằng KC, tải về + nhập thẳng thành bộ
// Mọi việc đi qua máy chủ Studio (/api/cho/…, /api/bo/:id/dang-ban) — xem server/cho-fx.js.
// Không alert/confirm: việc mất tiền / gỡ bộ thì bấm hai lần trên chính cái nút.
(() => {
  const { $, s, api, thongBao, thoat } = FX;
  const so = (n) => Number(n || 0).toLocaleString("vi-VN");
  const mb = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round((n || 0) / 1024)) + " KB");
  const giay = (ms) => (ms ? (ms / 1000).toFixed(1).replace(/\.0$/, "") + " giây" : "");
  const TEN_PLUGIN = { "obs-shaderfilter": "phần phụ trợ biến dạng mặt", "obs-backgroundremoval": "phần phụ trợ tách nền" };
  const TRANG_THAI = {
    CHO_DUYET: ["Đang chờ GumballZ xem", "cho"],
    DA_DUYET: ["Đang bán", "ok"],
    TU_CHOI: ["Bị từ chối", "loi"],
    GO: ["Đã gỡ", "tat"],
    NHAP: ["Nháp", "tat"],
  };
  const maLoi = (err) => err?.duLieu?.ma || err?.ma || "";

  // Hộp thoại + nút bấm hai lần: dùng chung từ chung.js (FX.hop, FX.haiLan).
  const moHop = (html) => FX.hop.mo(html);
  const dongHop = () => FX.hop.dong();
  const haiLan = FX.haiLan;

  // ---------------- ảnh bìa ----------------
  // Thu ảnh về JPEG ≤ ~1,8 MB (cửa hàng nhận tối đa 2 MB).
  function nenAnh(nguon, w, h) {
    const tiLe = Math.min(1, 1280 / Math.max(w, h));
    const cv = document.createElement("canvas");
    cv.width = Math.max(2, Math.round(w * tiLe));
    cv.height = Math.max(2, Math.round(h * tiLe));
    const c = cv.getContext("2d");
    c.fillStyle = "#0b0b0d";
    c.fillRect(0, 0, cv.width, cv.height);
    nguon(c, cv.width, cv.height);
    let url = "";
    for (const q of [0.88, 0.75, 0.6, 0.45]) {
      url = cv.toDataURL("image/jpeg", q);
      if (url.length * 0.75 < 1.8 * 1048576) break;
    }
    return url;
  }
  // Chụp đúng cái đang thấy ở khung xem trước (3 lớp canvas chồng nhau).
  function chupKhung() {
    const lop = ["cv-sau", "cv-nen", "cv-tren"].map($).filter((cv) => cv && cv.width > 2);
    if (!lop.length) throw new Error("Chưa có khung xem trước để chụp.");
    FX.ve?.();
    return nenAnh((c, w, h) => {
      for (const cv of lop) c.drawImage(cv, 0, 0, w, h);
    }, lop[0].width, lop[0].height);
  }
  function docAnhTep(f) {
    return new Promise((xong, hong) => {
      if (!/^image\/(png|jpeg|webp)$/.test(f.type)) return hong(new Error("Chỉ nhận ảnh PNG, JPG hoặc WEBP."));
      const url = URL.createObjectURL(f);
      const anh = new Image();
      anh.onload = () => {
        try {
          xong(nenAnh((c, w, h) => c.drawImage(anh, 0, 0, w, h), anh.naturalWidth, anh.naturalHeight));
        } catch (err) {
          hong(err);
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      anh.onerror = () => {
        URL.revokeObjectURL(url);
        hong(new Error("Không đọc được ảnh này."));
      };
      anh.src = url;
    });
  }

  // ---------------- danh mục + bản thử ----------------
  const DANH_MUC_DU_PHONG = [
    { ma: "troll", ten: "Troll idol" }, { ma: "cam-on", ten: "Cảm ơn quà" }, { ma: "tinh-cam", ten: "Tình cảm" },
    { ma: "chay-no", ten: "Cháy nổ" }, { ma: "vui-nhon", ten: "Vui nhộn" }, { ma: "khac", ten: "Khác" },
  ];
  const dsDanhMuc = (k) => (Array.isArray(k?.danhMuc) && k.danhMuc.length ? k.danhMuc : DANH_MUC_DU_PHONG);
  FX.DANH_MUC = DANH_MUC_DU_PHONG;

  // Thu nhỏ mỗi ảnh của hiệu ứng (cạnh dài ≤ 256 px, không phóng to; SVG vẽ ở 256; GIF lấy khung đầu)
  // → dataURL webp (trình duyệt không làm được webp thì png). Máy chủ ghép thành gói bản thử.
  function thuNhoAnh(url) {
    return new Promise((xong, hong) => {
      const anh = new Image();
      anh.onload = () => {
        try {
          const laSvg = /\.svg(\?|$)/i.test(url);
          let w = anh.naturalWidth || 256, h = anh.naturalHeight || 256;
          const dai = Math.max(w, h);
          const k = laSvg ? 256 / dai : Math.min(1, 256 / dai);
          w = Math.max(1, Math.round(w * k));
          h = Math.max(1, Math.round(h * k));
          const cv = document.createElement("canvas");
          cv.width = w;
          cv.height = h;
          cv.getContext("2d").drawImage(anh, 0, 0, w, h);
          let du = cv.toDataURL("image/webp", 0.8);
          if (!du.startsWith("data:image/webp")) du = cv.toDataURL("image/png");
          xong(du);
        } catch (err) {
          hong(err);
        }
      };
      anh.onerror = () => hong(new Error("không đọc được ảnh"));
      anh.src = url;
    });
  }
  async function lamAnhThu(ds) {
    const anh = {};
    for (const a of ds) {
      if (!a?.ten || !a?.url) continue;
      anh[a.ten] = await thuNhoAnh(a.url);
    }
    return { anh };
  }

  // ---------------- ảnh bìa động (khối #ch-bia-dong trong hộp đăng bán) ----------------
  // Quay bằng FX.quayBia (quay-bia.js), lưu tại máy (POST /api/bo/:id/bia-dong → bia-dong.webm) để lần
  // mở hộp sau / nộp lại còn nguyên. Máy chủ Studio cũ chưa có route lưu → giữ trong bộ nhớ, vẫn gửi được.
  function ganBiaDong(the, idBo, { khiCoPoster } = {}) {
    const q = (x) => the.querySelector(x);
    const khoi = q("#ch-bia-dong");
    const st = { url: null, dataUrl: null, dangQuay: false };
    if (!khoi) return { layDataUrl: async () => null, dangQuay: () => false };
    const oXem = q("#bd-xem"), oTrong = q("#bd-trong"), oTt = q("#bd-trang-thai"), oLyDo = q("#bd-ly-do");
    const ht = FX.quayBia?.hoTro?.() || { duoc: false };

    function ve() {
      const nguonXem = st.dataUrl || st.url;
      if (nguonXem) {
        oXem.muted = true;
        oXem.playsInline = true;
        if (oXem.getAttribute("src") !== nguonXem) oXem.src = nguonXem;
        oXem.hidden = false;
        oTrong.hidden = true;
        oXem.play?.().catch(() => {});
      } else {
        oXem.pause?.();
        oXem.removeAttribute("src");
        oXem.hidden = true;
        oTrong.hidden = false;
      }
      q("#bd-quay").hidden = !ht.duoc || !!nguonXem;
      q("#bd-quay-lai").hidden = !ht.duoc || !nguonXem;
      q("#bd-bo").hidden = !nguonXem;
      q("#bd-nguon").hidden = !ht.duoc;
      q("#bd-khong").hidden = ht.duoc;
      for (const n of ["#bd-quay", "#bd-quay-lai", "#bd-bo"]) q(n).disabled = st.dangQuay;
      for (const r of khoi.querySelectorAll('input[name="bd-nguon"]')) r.disabled = st.dangQuay || (r.value === "camera" && !mac.camDuoc);
    }
    // Nguồn hình mặc định: camera thật nếu được, không thì mặt mẫu kèm lý do.
    const mac = FX.quayBia?.nguonMacDinh?.() || { nguon: "mau", camDuoc: false, lyDo: "" };
    q(mac.nguon === "camera" ? "#bd-nguon-camera" : "#bd-nguon-mau").checked = true;
    oLyDo.textContent = mac.lyDo || "";
    q(".bd-ghi-camera").hidden = !mac.camDuoc;

    function tienDo(chu, phan) {
      oTt.hidden = !chu;
      oTt.querySelector("span").textContent = chu || "";
      oTt.querySelector("b").style.width = Math.round(Math.max(0, Math.min(1, phan || 0)) * 100) + "%";
    }
    const giayChu = (x) => String(Math.round(x));

    async function quay() {
      if (st.dangQuay) return;
      st.dangQuay = true;
      ve();
      tienDo("Đang chuẩn bị…", 0);
      const nguon = khoi.querySelector('input[name="bd-nguon"]:checked')?.value || "mau";
      try {
        const kq = await FX.quayBia.quay({
          nguon,
          khiTienDo: ({ da, tong, lan }) => tienDo(`Đang quay… ${giayChu(Math.min(da + 0.5, tong))}/${giayChu(tong)} giây${lan > 1 ? ` (lần ${lan}, nén nhẹ hơn)` : ""}`, da / tong),
        });
        st.dataUrl = kq.dataUrl;
        tienDo("Đang lưu…", 1);
        try {
          const d = await api(`/api/bo/${encodeURIComponent(idBo)}/bia-dong`, { dataUrl: kq.dataUrl });
          st.url = d.url || null;
          const o = (s.dsBo || []).find((x) => x.id === idBo);
          if (o && d.url) o.biaDong = d.url;
        } catch (err) {
          st.url = null; // máy chủ cũ / lỗi ghi: vẫn giữ trong bộ nhớ để gửi lần này
          if (err.status !== 404) thongBao("Chưa lưu được video bìa trên máy (" + thoat(err.message) + ") — lần gửi này vẫn kèm.", "loi", 7);
        }
        if (kq.poster) khiCoPoster?.(kq.poster);
        tienDo(`✓ Đã quay ${String(kq.giay).replace(".", ",")} giây · ${mb(kq.kich)}${kq.nguon === "mau" && nguon === "camera" ? " · dùng mặt mẫu" : ""}`, 1);
        setTimeout(() => !st.dangQuay && the.isConnected && tienDo("", 0), 4000);
      } catch (err) {
        tienDo("", 0);
        oLyDo.textContent = err.message;
        oLyDo.classList.add("loi");
      } finally {
        st.dangQuay = false;
        if (the.isConnected) ve();
      }
    }
    q("#bd-quay").onclick = () => {
      oLyDo.classList.remove("loi");
      oLyDo.textContent = mac.lyDo || "";
      quay();
    };
    q("#bd-quay-lai").onclick = q("#bd-quay").onclick;
    q("#bd-bo").onclick = async () => {
      try {
        await api(`/api/bo/${encodeURIComponent(idBo)}/bia-dong`, undefined, "DELETE");
      } catch (err) {
        if (err.status !== 404) return thongBao("Chưa bỏ được: " + thoat(err.message), "loi");
      }
      st.url = null;
      st.dataUrl = null;
      const o = (s.dsBo || []).find((x) => x.id === idBo);
      if (o) o.biaDong = null;
      ve();
    };

    // Đã có bia-dong.webm trên máy (GET /api/bo trả `biaDong`) → hiện sẵn.
    st.url = (s.dsBo || []).find((x) => x.id === idBo)?.biaDong || null;
    ve();

    return {
      dangQuay: () => st.dangQuay,
      // dataURL webm để gửi kèm dang-ban (vừa quay → dùng luôn; có tệp trên máy → đọc tệp).
      async layDataUrl() {
        if (st.dataUrl) return st.dataUrl;
        if (!st.url) return null;
        const r = await fetch(st.url, { cache: "no-store" });
        if (!r.ok) throw new Error("Lỗi " + r.status);
        const blob = await r.blob();
        return await new Promise((xong, hong) => {
          const fr = new FileReader();
          fr.onload = () => xong(String(fr.result).replace(/^data:[^;,]*/, "data:video/webm"));
          fr.onerror = () => hong(new Error("không đọc được tệp"));
          fr.readAsDataURL(blob);
        });
      },
    };
  }

  // ---------------- đăng bán ----------------
  async function moDangBan() {
    if (!s.bo) return thongBao("Mở một hiệu ứng trước đã.", "loi");
    if (!FX.taiKhoan?.dangNhap?.()) return FX.moDangNhap(() => moDangBan());
    let k;
    try {
      if (s.chuaLuu && !s.bo.chiXem) await FX.luu();
      k = await api(`/api/bo/${s.bo.id}/kiem-dang-ban`);
    } catch (err) {
      return thongBao("Chưa soát được hiệu ứng: " + thoat(err.message), "loi");
    }
    const gh = k.gioiHan || { giaToiThieu: 20, giaToiDa: 2000, phanTramTacGia: 50 };
    let bia = "";
    if (k.duoc) {
      try {
        bia = chupKhung();
      } catch {}
    }
    const giaCu = k.daDang?.giaKc;
    const the = FX.hop.mo(`
      <h3>🏷 Bán “${thoat(k.ten || s.bo.ten || "")}”</h3>
      <p class="mo nho">${k.daDang ? "Hiệu ứng này đã gửi lên cửa hàng — gửi lần nữa là gửi <b>bản mới</b>, GumballZ xem lại rồi mới thay." : "Hiệu ứng được gửi lên cửa hàng GumballZ, GumballZ xem xong mới hiện cho người khác mua."}</p>
      ${k.thieu.length ? `<div class="canh-bao-hop"><b>Chưa đăng được:</b><ul class="ch-thieu">${k.thieu.map((t) => `<li>${thoat(t)}</li>`).join("")}</ul></div>` : ""}
      <ul class="ch-tom-tat mo nho">
        <li>Nặng <b>${mb(k.dungLuong)}</b> · ${so(k.soTep)} tệp hình / tiếng · dài ${giay(k.thoiLuongMs) || "?"}</li>
        <li>Người mua cần: ${k.canPlugin.length ? k.canPlugin.map((p) => thoat(TEN_PLUGIN[p] || p)).join(", ") : "không cần cài thêm gì"}${k.canDiem.length ? ` · cần chọn vị trí: ${k.canDiem.map((d) => thoat(FX.tenDiem(d))).join(", ")}` : ""}</li>
        <li>Lời tả hình AI của bạn <b>không</b> đi kèm khi bán.</li>
      </ul>
      <form id="ch-form" ${k.duoc ? "" : "hidden"}>
        <label>Ảnh bìa</label>
        <div class="ch-bia">
          <div class="ch-bia-xem" id="ch-bia-xem">${bia ? `<img src="${bia}" alt="">` : '<span class="mo nho">Chưa có ảnh</span>'}</div>
          <div class="ch-bia-nut">
            <button type="button" class="phu nho" id="ch-chup" title="Kéo dòng thời gian tới khoảnh khắc đẹp nhất rồi bấm">📸 Chụp lại khung xem trước</button>
            <label class="nut-tai phu nho">🖼 Chọn ảnh khác<input type="file" id="ch-bia-tep" accept="image/png,image/jpeg,image/webp" hidden></label>
            <p class="mo nho">Mẹo: đóng hộp này, kéo dòng thời gian tới lúc hiệu ứng đẹp nhất rồi bấm Bán lại.</p>
          </div>
        </div>
        <div id="ch-bia-dong" class="ch-bia-dong">
          <label>Ảnh bìa động</label>
          <p class="mo nho">Studio tự quay 4–6 giây hiệu ứng làm bìa chạy trên cửa hàng. Không tốn KC.</p>
          <div class="bd-hang">
            <div class="bd-khung"><video id="bd-xem" muted loop autoplay playsinline hidden></video><span id="bd-trong" class="mo nho">Chưa có</span></div>
            <div class="bd-ben">
              <div id="bd-nguon" class="bd-nguon">
                <label class="ngang" hidden><input type="radio" name="bd-nguon" id="bd-nguon-camera" value="camera"> Camera thật</label>
                <p class="mo nho bd-ghi-camera">Mặt bạn sẽ hiện trên cửa hàng.</p>
                <label class="ngang"><input type="radio" name="bd-nguon" id="bd-nguon-mau" value="mau"> Idol mẫu (không lộ mặt bạn)</label>
                <p id="bd-ly-do" class="mo nho"></p>
              </div>
              <div class="hang bd-nut">
                <button type="button" id="bd-quay">🎬 Quay bìa tự động</button>
                <button type="button" id="bd-quay-lai" class="phu" hidden>Quay lại</button>
                <button type="button" id="bd-bo" class="phu" hidden>Bỏ bìa động</button>
              </div>
              <div id="bd-trang-thai" class="bd-trang-thai" hidden><span></span><i><b></b></i></div>
              <p id="bd-khong" class="mo nho" hidden>Máy này không quay được video bìa — vẫn đăng bán bình thường.</p>
            </div>
          </div>
        </div>
        <label>Giá bán (KC) <input id="ch-gia" type="number" min="0" max="${gh.giaToiDa}" step="1" value="${Number.isInteger(giaCu) ? giaCu : 50}" inputmode="numeric"></label>
        <p class="mo nho" id="ch-gia-chu"></p>
        <label>Danh mục <select id="db-danh-muc">${dsDanhMuc(k).map((d) => `<option value="${thoat(d.ma)}" ${d.ma === (k.daDang?.danhMuc || k.danhMucCu || "khac") ? "selected" : ""}>${thoat(d.ten)}</option>`).join("")}</select></label>
        <label class="ngang db-ban-thu" ${Array.isArray(k.anhThu) ? "" : 'title="Bản Studio này chưa làm được bản thử"'}><input type="checkbox" id="db-ban-thu" ${Array.isArray(k.anhThu) ? "" : "disabled"}> Kèm bản thử để người mua thử trước (khuyên dùng)</label>
        <p class="mo nho" id="db-ban-thu-chu">Bản thử: hình thu nhỏ, có chữ “BẢN THỬ” chạy ngang — người mua xem được hiệu ứng chạy thế nào trên OBS của họ trước khi trả KC.</p>
        <label>Mô tả cho người mua <textarea id="ch-mo-ta" rows="3" maxlength="1000" placeholder="Hiệu ứng làm gì, hợp với quà nào…">${thoat(k.moTa || "")}</textarea></label>
        <p class="loi" id="ch-loi"></p>
        <div class="hang"><button class="rong" id="ch-nop">${k.daDang ? "Gửi bản mới" : "Gửi lên cửa hàng"}</button></div>
      </form>
      ${k.duoc ? "" : '<div class="hang"><button class="phu rong" id="ch-dong">Để tôi sửa lại</button></div>'}
    `, { khiDong: () => FX.quayBia?.dangQuay?.() && FX.quayBia.huy("Đã đóng hộp nên dừng quay.") });
    if (!k.duoc) {
      the.querySelector("#ch-dong").onclick = dongHop;
      return;
    }
    const oGia = the.querySelector("#ch-gia"), oChu = the.querySelector("#ch-gia-chu"), oLoi = the.querySelector("#ch-loi");
    const docGia = () => {
      const g = Number(oGia.value);
      if (!Number.isInteger(g) || g < 0) return null;
      if (g !== 0 && (g < gh.giaToiThieu || g > gh.giaToiDa)) return null;
      return g;
    };
    const veGia = () => {
      const g = docGia();
      if (g === null) oChu.innerHTML = `Giá là <b>0</b> (tặng miễn phí) hoặc từ <b>${gh.giaToiThieu}</b> đến <b>${so(gh.giaToiDa)}</b> KC.`;
      else if (g === 0) oChu.innerHTML = "Tặng miễn phí — ai cũng tải được, bạn không nhận KC.";
      else oChu.innerHTML = `Mỗi lượt mua bạn nhận <b>${so(Math.floor((g * gh.phanTramTacGia) / 100))} KC</b> (${gh.phanTramTacGia}%), phần còn lại là phí cửa hàng.`;
    };
    // Bản thử: mặc định bật với hiệu ứng trả phí (chỉ khi máy chủ Studio trả danh sách ảnh `anhThu`).
    const oThu = the.querySelector("#db-ban-thu");
    let daChamThu = false;
    oThu.onchange = () => (daChamThu = true);
    const datMacDinhThu = () => {
      if (oThu.disabled || daChamThu) return;
      const g = docGia();
      oThu.checked = g !== 0;
    };
    oGia.oninput = () => {
      veGia();
      datMacDinhThu();
    };
    veGia();
    datMacDinhThu();
    let biaTuTep = false; // người bán tự chọn ảnh từ tệp → quay bìa động không thay ảnh tĩnh nữa
    const datBia = (url) => {
      bia = url;
      the.querySelector("#ch-bia-xem").innerHTML = `<img src="${url}" alt="">`;
    };
    const bd = ganBiaDong(the, s.bo.id, { khiCoPoster: (p) => !biaTuTep && datBia(p) });
    the.querySelector("#ch-chup").onclick = () => {
      try {
        datBia(chupKhung());
      } catch (err) {
        oLoi.textContent = err.message;
      }
    };
    the.querySelector("#ch-bia-tep").onchange = async (ev) => {
      const f = ev.target.files[0];
      ev.target.value = "";
      if (!f) return;
      try {
        datBia(await docAnhTep(f));
        biaTuTep = true;
        oLoi.textContent = "";
      } catch (err) {
        oLoi.textContent = err.message;
      }
    };
    the.querySelector("#ch-form").onsubmit = async (ev) => {
      ev.preventDefault();
      oLoi.textContent = "";
      const g = docGia();
      if (g === null) return (oLoi.textContent = `Giá phải là 0 hoặc từ ${gh.giaToiThieu} đến ${gh.giaToiDa} KC.`);
      if (!bia) return (oLoi.textContent = "Cần một ảnh bìa — chụp khung xem trước hoặc chọn ảnh.");
      if (bd.dangQuay()) return (oLoi.textContent = "Chờ quay bìa động xong đã.");
      const nut = the.querySelector("#ch-nop");
      nut.disabled = true;
      nut.textContent = "Đang đóng gói và tải lên…";
      try {
        let banThu = null;
        if (oThu.checked && !oThu.disabled) {
          nut.textContent = "Đang làm bản thử…";
          try {
            banThu = await lamAnhThu(k.anhThu || []);
          } catch (err) {
            banThu = null;
            thongBao("Chưa làm được bản thử (" + thoat(err.message) + ") — vẫn gửi, nhưng không kèm bản thử.", "loi", 8);
          }
          nut.textContent = "Đang đóng gói và tải lên…";
        }
        const danhMuc = the.querySelector("#db-danh-muc").value || "khac";
        let biaDong = null;
        try {
          biaDong = await bd.layDataUrl();
        } catch (err) {
          thongBao("Không đọc được ảnh bìa động (" + thoat(err.message) + ") — vẫn gửi với ảnh tĩnh.", "loi", 8);
        }
        const than = { giaKc: g, moTa: the.querySelector("#ch-mo-ta").value, bia, danhMuc, banThu };
        if (biaDong) than.biaDong = biaDong;
        const d = await api(`/api/bo/${s.bo.id}/dang-ban`, than);
        dongHop();
        thongBao(`🏷 Đã gửi “${thoat(d.bo.ten)}” (${mb(d.dungLuong)}) — đang chờ GumballZ xem. Theo dõi ở mục <b>Hiệu ứng tôi đang bán</b>.`, "ok", 8);
        if (biaDong && d.canhBao) thongBao("<span class=\"chu-vang\">Đã đăng, nhưng cửa hàng chưa nhận ảnh bìa động.</span> " + thoat(d.canhBao), "loi", 10);
        else if (d.canhBao) thongBao(thoat(d.canhBao), "loi", 10);
        if (d.banThu?.canhBao) thongBao("Bản thử: " + thoat(d.banThu.canhBao), "loi", 10);
        else if (d.banThu?.co) thongBao(`✓ Kèm bản thử (${mb(d.banThu.dungLuong || 0)}).`, "ok", 5);
        FX.moTab("bo");
        napCuaToi();
      } catch (err) {
        // can-dang-nhap / thieu-kc: FX.api đã mở hộp tương ứng (nằm trên hộp này).
        const ma = maLoi(err);
        oLoi.textContent = ma === "bia-dong-hong" || ma === "qua-nang"
          ? err.message + " — bấm “Bỏ bìa động” (hoặc quay lại) rồi gửi lại."
          : err.message;
        nut.disabled = false;
        nut.textContent = k.daDang ? "Gửi bản mới" : "Gửi lên cửa hàng";
      }
    };
  }

  // ---------------- bộ đã đăng ----------------
  let cuaToi = null;
  async function napCuaToi() {
    const o = $("ch-cua-toi");
    if (!o) return;
    if (!FX.taiKhoan?.dangNhap?.()) {
      cuaToi = null;
      o.innerHTML = '<p class="mo nho">Đăng nhập tài khoản GumballZ để xem hiệu ứng bạn đang bán và KC kiếm được. <button class="phu nho" data-viec="dang-nhap">Đăng nhập</button></p>';
      return;
    }
    if (!cuaToi) o.innerHTML = '<p class="mo nho">Đang tải…</p>';
    try {
      // gọi fetch thẳng: lỗi ở mục này không nên tự bật hộp đăng nhập khi người dùng chỉ mở tab
      const r = await fetch("/api/cho/cua-toi");
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(d.loi === "can-dang-nhap" ? "Phiên đăng nhập đã hết — đăng nhập lại." : d.loi || "Lỗi " + r.status), { ma: d.loi });
      cuaToi = d;
      if (d.vi) FX.capNhatVi?.(d.vi);
      veCuaToi();
    } catch (err) {
      o.innerHTML = `<p class="loi">${thoat(err.message)}</p><button class="phu nho" data-viec="${err.ma === "can-dang-nhap" ? "dang-nhap" : "nap-lai"}">${err.ma === "can-dang-nhap" ? "Đăng nhập" : "Thử lại"}</button>`;
    }
  }
  function veCuaToi() {
    const o = $("ch-cua-toi"), d = cuaToi;
    if (!o || !d) return;
    const dt = d.doanhThu || { tongKc: 0, soLuot: 0 };
    const dong = (b) => {
      const [chu, kieu] = TRANG_THAI[b.trangThai] || [b.trangThai, "tat"];
      return `<div class="ch-dong" data-id="${thoat(b.id)}">
        ${b.bia || b.biaDong ? `<span class="ch-dong-bia"><img ${b.bia ? `src="${thoat(b.bia)}"` : ""} alt="" loading="lazy" ${b.biaDong ? `data-bia-dong="${thoat(b.biaDong)}"` : ""}></span>` : '<div class="trong"></div>'}
        <div class="ch-chu">
          <b>${thoat(b.ten)}</b>
          <span><i class="ch-tt ${kieu}">${thoat(chu)}</i> ${b.mienPhi ? "Miễn phí" : so(b.giaKc) + " KC"} · ${so(b.luotMua)} lượt mua · kiếm <b>${so(b.kcKiemDuoc)} KC</b></span>
          ${b.trangThai === "TU_CHOI" && b.lyDoTuChoi ? `<span class="ch-ly-do">Lý do: ${thoat(b.lyDoTuChoi)}</span>` : ""}
          ${b.trangThai === "GO" && b.goBoi === "admin" ? '<span class="ch-ly-do">GumballZ đã gỡ hiệu ứng này.</span>' : ""}
          ${b.trangThai === "CHO_DUYET" && b.coBanDaDuyet ? '<span class="mo">Bản cũ vẫn đang bán trong lúc GumballZ xem bản mới.</span>' : ""}
          <div class="hang nho">
            ${b.taiMay ? `<button class="phu" data-viec="mo" data-bo="${thoat(b.taiMay)}">Mở để sửa</button>` : '<button class="phu" data-viec="tai" title="Tải bản đã nộp về máy này">⬇ Tải về máy</button>'}
            ${b.trangThai !== "GO" ? '<button class="phu" data-viec="go">Gỡ khỏi cửa hàng</button>' : ""}
          </div>
        </div></div>`;
    };
    o.innerHTML = `
      <div class="ch-tong"><span>Đã kiếm <b>${so(dt.tongKc)} KC</b> · ${so(dt.soLuot)} lượt mua</span><button class="icon" data-viec="nap-lai" title="Tải lại">↻</button></div>
      ${d.doiTien?.ghiChu ? `<p class="mo nho">${thoat(d.doiTien.ghiChu)}</p>` : ""}
      ${(d.bo || []).length ? d.bo.map(dong).join("") : '<p class="mo nho">Bạn chưa bán hiệu ứng nào. Mở một hiệu ứng rồi bấm <b>🏷 Bán hiệu ứng này</b>.</p>'}
      ${(d.bo || []).some((b) => b.trangThai === "TU_CHOI") ? '<p class="mo nho">Hiệu ứng bị từ chối: bấm “Mở để sửa”, sửa xong bấm <b>🏷 Bán hiệu ứng này</b> để gửi lại.</p>' : ""}`;
  }
  async function taiVe(boId, nut) {
    const chuCu = nut?.textContent;
    if (nut) {
      nut.disabled = true;
      nut.textContent = "Đang tải…";
    }
    try {
      if (s.bo && s.chuaLuu && !s.bo.chiXem) await FX.luu();
      const d = await api("/api/cho/tai-ve", { boId });
      await FX.napDsBo();
      await FX.moBo(d.id);
      thongBao(`📦 Đã tải “${thoat(d.ten)}” về máy (${d.soTep} tệp). Nhớ chọn lại vị trí trên mặt nếu hiệu ứng cần.`, "ok", 7);
      return d;
    } catch (err) {
      if (maLoi(err) === "chua-mua") thongBao("Bạn chưa mua hiệu ứng này.", "loi");
      else if (err.ma !== "can-dang-nhap") thongBao("Tải hiệu ứng lỗi: " + thoat(err.message), "loi");
      return null;
    } finally {
      if (nut) {
        nut.disabled = false;
        nut.textContent = chuCu;
      }
    }
  }
  async function moBoTaiMay(id) {
    if (s.bo?.id === id) return thongBao("Hiệu ứng này đang mở sẵn.", "ok", 2);
    if (s.bo && s.chuaLuu && !s.bo.chiXem) await FX.luu();
    try {
      await FX.moBo(id);
    } catch (err) {
      thongBao("Không mở được hiệu ứng: " + thoat(err.message), "loi");
    }
  }
  function ganCuaToi() {
    const o = $("ch-cua-toi");
    if (!o) return;
    o.onclick = async (ev) => {
      const nut = ev.target.closest("[data-viec]");
      if (!nut) return;
      const viec = nut.dataset.viec, boId = nut.closest(".ch-dong")?.dataset.id;
      if (viec === "dang-nhap") return FX.moDangNhap(() => napCuaToi());
      if (viec === "nap-lai") return napCuaToi();
      if (viec === "mo") return moBoTaiMay(nut.dataset.bo);
      if (viec === "tai") {
        if (await taiVe(boId, nut)) napCuaToi();
        return;
      }
      if (viec === "go") {
        return haiLan(nut, "Bấm lần nữa để gỡ", async () => {
          nut.disabled = true;
          try {
            const d = await api("/api/cho/go", { boId });
            thongBao(thoat(d.note || "Đã gỡ hiệu ứng khỏi cửa hàng. Người đã mua vẫn tải lại được."), "ok", 6);
          } catch (err) {
            if (err.ma !== "can-dang-nhap") thongBao("Gỡ lỗi: " + thoat(err.message), "loi");
          }
          napCuaToi();
        });
      }
    };
  }

  // ---------------- tab Cửa hàng ----------------
  const ch = { ds: [], trang: 1, conNua: false, q: "", dangNap: false, daNap: false, vi: null };
  const khoaMua = {}; // boId → khoá giao dịch đang dùng (giữ qua các lần thử lại để không trừ đôi)
  const taoKhoa = () => (crypto.randomUUID ? crypto.randomUUID() : "k" + Date.now().toString(36) + Math.random().toString(36).slice(2, 14));

  async function napCuaHang(them) {
    const o = $("ch-ds");
    if (!o || ch.dangNap) return;
    if (!FX.taiKhoan?.dangNhap?.()) {
      ch.daNap = false;
      o.innerHTML = '<p class="mo nho">Đăng nhập tài khoản GumballZ để xem và mua hiệu ứng của người khác.</p><button class="rong" data-viec="dang-nhap">Đăng nhập</button>';
      $("ch-them").hidden = true;
      return;
    }
    ch.dangNap = true;
    if (!them) {
      ch.trang = 1;
      o.innerHTML = '<p class="mo nho">Đang tải cửa hàng…</p>';
    }
    try {
      const r = await fetch(`/api/cho/cua-hang?q=${encodeURIComponent(ch.q)}&trang=${them ? ch.trang + 1 : 1}`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(d.loi === "can-dang-nhap" ? "Phiên đăng nhập đã hết — đăng nhập lại." : d.loi || "Lỗi " + r.status), { ma: d.loi });
      ch.ds = them ? [...ch.ds, ...(d.bo || [])] : d.bo || [];
      ch.trang = d.trang || (them ? ch.trang + 1 : 1);
      ch.conNua = !!d.conNua;
      ch.vi = d.vi || ch.vi;
      ch.daNap = true;
      if (d.vi) FX.capNhatVi?.(d.vi);
      veCuaHang();
    } catch (err) {
      o.innerHTML = `<p class="loi">${thoat(err.message)}</p><button class="phu nho" data-viec="${err.ma === "can-dang-nhap" ? "dang-nhap" : "nap-lai"}">${err.ma === "can-dang-nhap" ? "Đăng nhập" : "Thử lại"}</button>`;
      $("ch-them").hidden = true;
    } finally {
      ch.dangNap = false;
    }
  }
  function nutCua(b) {
    if (b.taiMay) return `<button class="phu rong" data-viec="mo" data-bo="${thoat(b.taiMay)}">Mở (đã có trên máy)</button>`;
    if (b.cuaToi) return '<button class="phu rong" data-viec="tai">Hiệu ứng của bạn — ⬇ tải về máy</button>';
    if (b.daMua) return '<button class="rong" data-viec="tai">⬇ Tải về & nhập (đã mua)</button>';
    if (b.mienPhi) return '<button class="rong" data-viec="tai">⬇ Tải về & nhập — miễn phí</button>';
    return `<button class="rong" data-viec="mua">Mua · ${so(b.giaKc)} KC</button>`;
  }
  function veCuaHang() {
    const o = $("ch-ds");
    if (!o) return;
    $("ch-vi").innerHTML = ch.vi ? `Ví của bạn: <b>${so(ch.vi.soDu)} KC</b>` : "";
    $("ch-them").hidden = !ch.conNua;
    if (!ch.ds.length) {
      o.innerHTML = `<p class="mo nho">${ch.q ? "Không tìm thấy hiệu ứng nào khớp “" + thoat(ch.q) + "”." : "Cửa hàng chưa có hiệu ứng nào. Hãy là người đầu tiên — mở hiệu ứng của bạn rồi bấm 🏷 Bán hiệu ứng này ở mục Hiệu ứng."}</p>`;
      return;
    }
    o.innerHTML = ch.ds.map((b) => `<div class="ch-the-bo" data-id="${thoat(b.id)}">
      <div class="ch-anh" ${b.xemTruoc ? 'data-viec="xem" title="Bấm để xem clip thử"' : ""}>${b.bia || b.biaDong ? `<img ${b.bia ? `src="${thoat(b.bia)}"` : ""} alt="" loading="lazy" ${b.biaDong ? `data-bia-dong="${thoat(b.biaDong)}"` : ""}>` : '<div class="trong">FX</div>'}<em>${b.mienPhi ? "Miễn phí" : so(b.giaKc) + " KC"}</em>${b.xemTruoc ? "<u>▶</u>" : ""}</div>
      <div class="ch-chu">
        <b>${thoat(b.ten)}</b>
        <span class="mo">${thoat(b.tacGia?.ten || "Ẩn danh")} · ${so(b.luotMua)} lượt mua${b.thoiLuongMs ? " · " + giay(b.thoiLuongMs) : ""} · ${mb(b.dungLuong)}</span>
        ${b.moTa ? `<span class="ch-mo-ta">${thoat(b.moTa)}</span>` : ""}
        ${(b.canPlugin || []).length || (b.canDiem || []).length ? `<span class="ch-can">Cần: ${[...(b.canPlugin || []).map((p) => TEN_PLUGIN[p] || p), ...((b.canDiem || []).length ? ["cần chọn vị trí: " + b.canDiem.map((d) => FX.tenDiem(d)).join(", ")] : [])].map(thoat).join(" · ")}</span>` : ""}
        ${nutCua(b)}
      </div></div>`).join("");
  }
  async function mua(b, nut) {
    const khoa = (khoaMua[b.id] ||= taoKhoa());
    nut.disabled = true;
    nut.textContent = "Đang mua…";
    try {
      const d = await api("/api/cho/mua", { boId: b.id, khoa, gia: b.giaKc });
      delete khoaMua[b.id];
      b.daMua = true;
      if (typeof d.soDu === "number") ch.vi = { soDu: d.soDu };
      veCuaHang();
      thongBao(d.moi === false ? "Bạn đã mua hiệu ứng này từ trước — đang tải về." : `Đã mua “${thoat(b.ten)}” — trừ ${so(d.giaKc ?? b.giaKc)} KC. Đang tải về…`, "ok", 5);
      const kq = await taiVe(b.id);
      if (kq) {
        b.taiMay = kq.id;
        veCuaHang();
      }
    } catch (err) {
      const ma = maLoi(err);
      if (ma === "gia-doi") {
        delete khoaMua[b.id];
        if (Number.isInteger(err.duLieu?.gia)) b.giaKc = err.duLieu.gia;
        thongBao(`Tác giả vừa đổi giá hiệu ứng này${Number.isInteger(err.duLieu?.gia) ? " thành <b>" + so(err.duLieu.gia) + " KC</b>" : ""} — xem lại rồi bấm mua nếu vẫn muốn.`, "loi");
      } else if (ma === "khoa-da-dung") {
        delete khoaMua[b.id];
        thongBao("Lần mua trước chưa rõ kết quả — bấm ↻ tải lại cửa hàng để kiểm tra rồi thử lại.", "loi");
      } else if (ma !== "can-dang-nhap" && ma !== "thieu-kc") {
        // thieu-kc / can-dang-nhap: FX.api đã mở hộp nạp KC / đăng nhập. Giữ nguyên khoá để bấm lại không trừ đôi.
        thongBao("Mua lỗi: " + thoat(err.message), "loi");
      }
      veCuaHang();
    }
  }
  function ganCuaHang() {
    const o = $("ch-ds");
    if (!o) return;
    $("ch-tim").onsubmit = (ev) => {
      ev.preventDefault();
      ch.q = $("ch-q").value.trim().slice(0, 80);
      napCuaHang();
    };
    $("ch-lam-moi").onclick = () => napCuaHang();
    $("ch-them").onclick = () => napCuaHang(true);
    o.onclick = async (ev) => {
      const nut = ev.target.closest("[data-viec]");
      if (!nut) return;
      const viec = nut.dataset.viec;
      if (viec === "dang-nhap") return FX.moDangNhap(() => napCuaHang());
      if (viec === "nap-lai") return napCuaHang();
      const b = ch.ds.find((x) => x.id === nut.closest(".ch-the-bo")?.dataset.id);
      if (!b) return;
      if (viec === "xem") {
        if (nut.querySelector("video.ch-clip")) return;
        const v = document.createElement("video");
        v.muted = true;
        v.playsInline = true;
        Object.assign(v, { src: b.xemTruoc, autoplay: true, loop: true });
        v.className = "ch-clip";
        nut.appendChild(v);
        return;
      }
      if (viec === "mo") return moBoTaiMay(nut.dataset.bo);
      if (viec === "tai") {
        const kq = await taiVe(b.id, nut);
        if (kq) {
          b.taiMay = kq.id;
          veCuaHang();
        }
        return;
      }
      if (viec === "mua") return haiLan(nut, `Xác nhận mua · ${so(b.giaKc)} KC`, () => mua(b, nut));
    };
  }

  // ---------------- nối vào Studio ----------------
  const nutDang = $("bo-dang-ban");
  if (nutDang) nutDang.onclick = () => moDangBan();
  ganCuaToi();
  ganCuaHang();
  // Mở tab nào thì nạp phần của tab đó (không gọi mạng khi chưa cần).
  const moTabCu = FX.moTab;
  FX.moTab = (ten) => {
    moTabCu(ten);
    if (ten === "bo") napCuaToi();
    if (ten === "cua-hang" && !ch.daNap) napCuaHang();
  };
  FX.nghe((lyDo) => {
    if (lyDo === "bo" || lyDo === "mo-bo") {
      if (nutDang) nutDang.disabled = !s.bo;
    }
  });
  Object.assign(FX, { moDangBan, napCuaToi, napCuaHang, moCuaHang: () => (FX.trangChu ? FX.trangChu.mo() : FX.moTab("cua-hang")) });
})();
