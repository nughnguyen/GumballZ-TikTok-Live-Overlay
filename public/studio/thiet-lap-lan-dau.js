// Thiết lập lần đầu — lớp phủ toàn màn, 3 bước: OBS → Cài phần phụ trợ → Kết nối OBS.
// Che phần sáng tạo tới khi xong (hoặc bấm "Bỏ qua, làm sau").
//
// Không giữ trạng thái riêng: mỗi ~2,5 giây hỏi GET /api/thiet-lap, máy chủ tính lại từ thực tế
// (OBS có chưa, plugin có chưa, đã nối chưa…) rồi trả `buoc` — tệp này chỉ vẽ đúng bước đó.
// Nhờ vậy đóng cửa sổ / tắt app giữa chừng rồi mở lại vẫn đứng đúng chỗ.
(() => {
  const { $, s, api, thoat, thongBao } = FX;
  const goc = $("thiet-lap-lan-dau");
  const BUOC_LON = ["OBS", "Cài phần phụ trợ", "Kết nối OBS"];
  const LINK_OBS = "https://obsproject.com/download";
  const DA_CO = ["ok", "co-tep", "cho-mo-lai"]; // tinhTrang của plugin đã nằm trên máy

  let tt = null; // trạng thái máy chủ trả gần nhất
  let hen = null; // hẹn giờ thăm dò
  let ban = ""; // đang chờ một việc ("cai", "noi", "mo", "mo-lai", "camera", "lop-phu", "kiem") — khoá nút
  let loiBuoc = ""; // lỗi của việc vừa bấm, hiện ngay trong bước
  let buocCuaLoi = "";
  let dangChon = null; // nguồn camera đang được chọn ở bước chọn camera (chưa lưu) // lỗi đó thuộc bước nhỏ nào — sang bước khác thì bỏ
  let tienDo = null; // tin `thiet-lap-tien-do` mới nhất
  let daThuNoi = false; // đã tự gọi tu-ket-noi một lần cho lượt này chưa
  let daBaoXong = false;
  let khiXong = null;
  let veTruoc = "";
  let ngheSocket = false;

  const mb = (b) => (b >= 1048576 ? (b / 1048576).toFixed(b >= 10485760 ? 0 : 1).replace(".", ",") + " MB" : Math.max(1, Math.round(b / 1024)) + " KB");
  const dangMo = () => !goc.hidden;

  // ---------------- vẽ ----------------
  function dauBuoc() {
    const so = tt?.buoc === "xong" ? 4 : tt?.buocSo || 1;
    return `<ol class="tl-buoc">${BUOC_LON.map((ten, i) => {
      const n = i + 1;
      const lop = n < so ? "xong" : n === so ? "dang" : "";
      return `<li class="${lop}"><i>${n < so ? "✓" : n}</i><span>${ten}</span></li>`;
    }).join("")}</ol>`;
  }

  const nut = (viec, chu, phu) => `<button data-viec="${viec}" class="${phu ? "phu" : ""}" ${ban ? "disabled" : ""}>${chu}</button>`;
  const hopLoi = () => (loiBuoc ? `<p class="tl-loi">${thoat(loiBuoc)}</p>` : "");

  // Nhập tay cổng + mật khẩu WebSocket (23-11-2026): OBS bản portable / người dùng tự đặt mật khẩu thì app không
  // đọc được tệp cấu hình → trước đây kẹt mãi ở bước này. Lấy trong OBS: Tools → WebSocket Server Settings → Show Connect Info.
  const oNhapTay = () => `<details class="tl-nhap-tay" ${loiBuoc ? "open" : ""}><summary>Vẫn không nối được? Nhập tay thông tin kết nối</summary>
      <p class="mo nho">Trong OBS: <b>Tools → WebSocket Server Settings</b> → bấm <b>Show Connect Info</b> → chép <b>Server Port</b> và <b>Server Password</b> vào đây.</p>
      <div class="tl-chon"><input id="tl-cong" inputmode="numeric" placeholder="Cổng (4455)" value="${thoat(String(tt?.ketNoi?.webSocket?.cong || 4455))}" style="width:110px">
        <input id="tl-mat-khau" type="password" placeholder="Mật khẩu (để trống nếu OBS không đặt)" autocomplete="off" style="flex:1">
        ${nut("luu-tay", ban === "luu-tay" ? "Đang nối…" : "Nối")}</div></details>`;

  // Kiểu nguồn → nhãn dễ hiểu cho thẻ chọn camera.
  const NHAN_LOAI = (l) =>
    /dshow_input|av_capture_input|v4l2_input/.test(l || "") ? "📷 Camera" : /ndi_source/.test(l || "") ? "📡 NDI" : l === "group" ? "🗂 Nhóm" : l === "scene" ? "🎬 Cảnh lồng" :
    /browser_source/.test(l || "") ? "🌐 Trang web" : /ffmpeg_source|vlc_source/.test(l || "") ? "🎞 Video" : /image_source/.test(l || "") ? "🖼 Ảnh" :
    /window_capture|game_capture|monitor_capture|display_capture|screen_capture/.test(l || "") ? "🖥 Màn hình" : "• " + (l || "nguồn");

  function thanBuoc() {
    if (!tt) return '<p class="mo">Đang kiểm tra máy…</p>';
    const b = tt.buoc;
    if (b === "cai-obs")
      return `<h2>Bước 1 · Cài OBS Studio</h2>
        <p>GumballZ Studio vẽ hiệu ứng lên <b>OBS Studio</b> — phần mềm phát trực tiếp miễn phí. Máy này chưa có OBS.</p>
        <p class="mo">Tải bản mới nhất ở trang chính thức, cài như mọi phần mềm khác rồi quay lại đây.</p>
        <div class="tl-nut">
          <a class="nut-lien-ket" href="${LINK_OBS}" target="_blank" rel="noopener">Mở trang tải OBS</a>
          ${nut("kiem-lai", ban === "kiem" ? "Đang kiểm…" : "Tôi đã cài, kiểm lại", true)}
        </div>${hopLoi()}`;

    if (b === "plugin") {
      const td = tienDo || tt.plugin.tienDo;
      const dang = ban === "cai" || td?.trang === "dang";
      const hong = !dang && td?.trang === "loi";
      const khongHoTro = tt.plugin.ds.filter((x) => !x.hoTro && !DA_CO.includes(x.tinhTrang));
      const ds = tt.plugin.ds.map((x) => {
        const co = DA_CO.includes(x.tinhTrang);
        const dangCai = dang && td?.id === x.id;
        return `<li class="${co ? "xong" : ""}"><i>${co ? "✓" : dangCai ? "…" : "•"}</i><div><b>${thoat(x.canCho || x.ten)}</b>
          <span class="mo">${thoat(x.ten)}${x.phienBan ? " " + thoat(x.phienBan) : ""}${x.dungLuong && !co ? " · " + mb(x.dungLuong) : ""}${co ? " · đã có" : ""}</span></div></li>`;
      }).join("");
      const phan = Math.round((dang || hong ? td?.phan || 0 : 0) * 100);
      return `<h2>Bước 2 · Cài phần phụ trợ</h2>
        <p>OBS cần thêm hai phần phụ trợ miễn phí để làm méo hình và tách người khỏi nền. Bấm một nút, app tự tải và cài cả hai.</p>
        <ul class="tl-plugin">${ds}</ul>
        ${khongHoTro.length ? '<p class="canh-bao">Máy này chưa cài tự động được phần phụ trợ. Bấm “Bỏ qua, làm sau” để vào app; một số hiệu ứng sẽ chưa chạy.</p>' : ""}
        <div class="tl-nut"><button data-viec="cai-tat-ca" ${dang || ban || khongHoTro.length ? "disabled" : ""}>${dang ? "Đang cài…" : hong ? "Thử lại" : "Cài tất cả" + (tt.plugin.tongDungLuong ? " (" + mb(tt.plugin.tongDungLuong) + ")" : "")}</button></div>
        <div class="thanh-tien-do tl-thanh" ${dang || hong ? "" : "hidden"}><i id="tl-thanh-i" style="width:${phan}%"></i></div>
        <p id="tl-tien-do-chu" class="${hong ? "tl-loi" : "mo nho"}">${dang || hong ? thoat(td?.thongBao || "Đang chuẩn bị…") : "Không cần tắt OBS lúc này. Cài xong app sẽ hướng dẫn mở lại OBS."}</p>
        ${hopLoi()}`;
    }

    // ----- Bước 3: nhiều bước nhỏ -----
    const kn = tt.ketNoi;
    const dong = (xong, dangLam, chu) => `<li class="${xong ? "xong" : dangLam ? "dang" : ""}"><i>${xong ? "✓" : dangLam ? "…" : "•"}</i><span>${chu}</span></li>`;
    const thuTu = ["websocket", "mo-obs", "mo-lai-obs", "chon-camera", "chen-lop-phu", "xong"];
    const khongNap = b === "khong-nap"; // OBS đã mở lại mà vẫn không nạp phần phụ trợ (đứng ở chỗ của "mo-lai-obs")
    const vt = thuTu.indexOf(khongNap ? "mo-lai-obs" : b);
    const daNoi = tt.obs.noi;
    // Dòng "đã nạp": ✓ khi OBS xác nhận đủ, hoặc đã qua bước này mà không còn phần nào OBS nói thẳng là thiếu.
    const napXong = daNoi && (kn.daNapPlugin === true || (vt > 2 && !(kn.khongNap || []).length));
    const napChu = khongNap ? "OBS không nạp phần phụ trợ" : kn.boQuaPlugin && (kn.khongNap || []).length ? "Phần phụ trợ: tạm bỏ qua (OBS không nạp)" : "OBS đã nạp hai phần phụ trợ";
    const ds = `<ul class="tl-viec">
      ${dong(kn.webSocket.bat, b === "websocket" && !kn.webSocket.bat, "Bật cổng kết nối của OBS (WebSocket)")}
      ${dong(daNoi, !daNoi && kn.webSocket.bat, "Mở OBS và nối app vào")}
      ${dong(napXong, b === "mo-lai-obs" || khongNap, napChu)}
      ${dong(vt > 3, b === "chon-camera", "Chọn nguồn camera của bạn")}
      ${dong(vt > 4, b === "chen-lop-phu", "Chèn lớp phủ hiệu ứng vào cảnh")}
    </ul>`;
    let viec = "";
    if (b === "websocket") {
      if (tt.obs.dangChay && !kn.webSocket.bat)
        viec = `<p><b>OBS đang mở mà chưa bật cổng kết nối.</b> Hãy <b>tắt OBS</b> rồi bấm “Thử lại” — app sẽ bật giúp, bạn không phải vào cài đặt nào.</p>
          <p class="mo nho">Muốn tự làm: trong OBS mở Tools → WebSocket Server Settings → tích “Enable WebSocket server” → OK, rồi bấm “Thử lại”.</p>
          <div class="tl-nut">${nut("noi", ban === "noi" ? "Đang thử…" : "Thử lại")}</div>${oNhapTay()}`;
      else if (tt.obs.dangChay)
        viec = `<p>OBS đang mở, app đang nối vào…</p>
          ${tt.obs.loi ? `<p class="mo nho">${thoat(tt.obs.loi)}</p>` : ""}
          <div class="tl-nut">${nut("noi", ban === "noi" ? "Đang thử…" : "Thử lại")}</div>${oNhapTay()}`;
      else viec = `<p>App sẽ tự bật cổng kết nối của OBS — bạn không phải làm gì.</p><div class="tl-nut">${nut("noi", ban === "noi" ? "Đang bật…" : "Bật kết nối")}</div>`;
    } else if (b === "mo-obs")
      viec = `<p>Đã bật cổng kết nối. Giờ mở OBS lên để app nối vào.</p>
        <div class="tl-nut">${nut("mo-obs", ban === "mo" ? "Đang mở OBS…" : "Mở OBS")}</div>
        <p class="mo nho">OBS mở xong vài giây là app tự nối, không cần bấm gì thêm.</p>`;
    else if (b === "mo-lai-obs")
      viec = `<p><b>OBS cần mở lại</b> để nạp hai phần phụ trợ vừa cài.</p>
        <div class="tl-nut">${nut("mo-lai-obs", ban === "mo-lai" ? "Đang tắt và mở lại OBS…" : "Tắt và mở lại OBS")}</div>
        <p class="mo nho">App không bao giờ tắt OBS khi bạn đang phát trực tiếp hoặc ghi hình. Bạn cũng có thể tự tắt OBS rồi mở lại.</p>`;
    else if (khongNap) {
      const ten = (kn.khongNap || []).map((x) => "<b>" + thoat(x.ten) + "</b>").join(" và ") || "phần phụ trợ";
      viec = `<div class="canh-bao"><b>OBS không nạp phần phụ trợ.</b> App đã cài ${ten} và OBS đã mở lại, nhưng OBS vẫn báo là chưa có.</div>
        <p>Thường là do <b>OBS quá cũ</b> — phần phụ trợ cần OBS 30 trở lên${tt.obs.phienBan ? " (máy bạn đang là OBS " + thoat(tt.obs.phienBan) + ")" : ""}. Hãy cập nhật OBS (trong OBS: Help → Check For Updates, hoặc tải ở obsproject.com) rồi bấm “Kiểm lại”.</p>
        <div class="tl-nut">${nut("kiem-nap", ban === "kiem-nap" ? "Đang kiểm…" : "Kiểm lại")}${nut("mo-lai-obs", ban === "mo-lai" ? "Đang tắt và mở lại OBS…" : "Tắt và mở lại OBS", true)}${nut("bo-qua-plugin", ban === "bo-qua-plugin" ? "Đang chuyển…" : "Tiếp tục, không cần phần phụ trợ", true)}</div>
        <p class="mo nho">Không có phần phụ trợ thì các hiệu ứng bóp méo camera (phồng má, bẹp dí…) không chạy; hình và tiếng trên OBS vẫn dùng được. Muốn để sau thì bấm “Bỏ qua, làm sau” ở dưới.</p>`;
    } else if (b === "chon-camera") {
      const chon = kn.nguon.some((x) => x.ten === dangChon) ? dangChon : kn.nguon.some((x) => x.ten === kn.camera) ? kn.camera : kn.nguon.find((x) => x.laCamera)?.ten || kn.nguon[0]?.ten;
      dangChon = chon;
      const the = kn.nguon
        .map((x) => `<button type="button" class="tl-cam${x.ten === chon ? " chon" : ""}${x.bat === false ? " tat" : ""}${/browser_source|image_source|ffmpeg_source|vlc_source|text_/.test(x.loai || "") ? " phu-tro" : ""}" data-viec="chon-nguon" data-ten="${thoat(x.ten)}">
            <span class="tl-cam-anh"><img alt="" loading="lazy" src="/api/fx-obs/khung-camera?rong=240&ten=${encodeURIComponent(x.ten)}&t=${Date.now()}"></span>
            <b>${thoat(x.ten)}</b><small>${NHAN_LOAI(x.loai)}${x.bat === false ? " · đang ẩn" : ""}${x.laCamera ? " · gợi ý" : ""}</small><em class="tl-cam-den" hidden>⚠ Nguồn đang đen</em></button>`)
        .join("");
      viec = kn.nguon.length
        ? `<p>Trong cảnh <b>${thoat(kn.canh || "")}</b>, bấm vào <b>hình có mặt bạn</b> (camera quay bạn):</p>
          <div class="tl-cam-luoi">${the}</div>
          <div class="tl-nut">${nut("camera", ban === "camera" ? "Đang lưu…" : "Dùng nguồn này")}${nut("lam-moi-camera", "↻ Tải lại hình", true)}</div>
          <p class="mo nho">Hiệu ứng (phồng má, bẹp dí, bay đi…) tác động lên nguồn này. Nguồn đang đen thường là camera bị app khác giữ (Zoom, TikTok LIVE Studio…) hoặc đang tắt — mở camera lên rồi bấm “Tải lại hình”.</p>`
        : `<p>Cảnh <b>${thoat(kn.canh || "đang phát")}</b> trong OBS chưa có nguồn nào.</p>
          <p class="mo">Trong OBS bấm dấu <b>+</b> ở ô Sources → thêm camera (Video Capture Device), xong app tự thấy.</p>`;
    } else if (b === "chen-lop-phu")
      viec = `<p>Bước cuối: đưa <b>lớp hiệu ứng</b> vào cảnh đang phát của OBS — app tự thêm hai nguồn Browser: “GumballZ FX · Lớp phủ” (trên cùng) và “GumballZ FX · Lớp sau” (ngay dưới camera, vẽ phông khi tách nền — thiếu lớp này hiệu ứng tách nền sẽ ra màn đen).</p>
        <div class="tl-nut">${nut("lop-phu", ban === "lop-phu" ? "Đang đưa vào…" : "Đưa lớp hiệu ứng vào OBS")}</div>`;
    else
      viec = `<p class="ok"><b>Xong cả ba bước.</b> OBS đã sẵn sàng chạy hiệu ứng.</p>
        <div class="tl-nut">${nut("vao", "Vào cửa hàng hiệu ứng")}</div>`;
    return `<h2>Bước 3 · Kết nối OBS</h2>${ds}<div class="tl-viec-dang">${viec}</div>${hopLoi()}`;
  }

  // THIẾT LẬP NHANH (23-11-2026): một nút làm hết — server /api/thiet-lap/tu-dong, tiến độ qua socket.
  let tuDong = null; // { dang, dong: [{buoc, trang, chu}] }
  const TEN_BUOC = { obs: "Nối OBS", plugin: "Phần phụ trợ", camera: "Chọn camera", lop: "Chèn lớp hiệu ứng", "tro-choi": "Cảnh trò chơi Nhốt tù", qua: "Gắn quà cho hiệu ứng miễn phí" };
  function oTuDong() {
    if (tt?.buoc === "xong" && !tuDong) return "";
    const dong = (tuDong?.dong || []).map((d) => `<li class="${d.trang}"><i>${d.trang === "xong" ? "✓" : d.trang === "loi" ? "⚠" : "…"}</i><b>${thoat(TEN_BUOC[d.buoc] || d.buoc)}</b> <span class="mo">${thoat(d.chu)}</span></li>`).join("");
    return `<div class="tl-tu-dong">
      <div><b>⚡ Thiết lập nhanh</b> <span class="mo">— app tự làm hết các bước dưới đây, tự chọn camera và cài sẵn các hiệu ứng miễn phí có gắn quà. Mở OBS (và GumballZ Live) trước cho trọn vẹn.</span></div>
      ${dong ? `<ul class="tl-tu-dong-ds">${dong}</ul>` : ""}
      <button data-viec="tu-dong" ${tuDong?.dang || ban ? "disabled" : ""}>${tuDong?.dang ? "Đang làm…" : tuDong?.dong?.length ? "Làm lại" : "⚡ Làm tự động hết"}</button>
    </div>`;
  }

  function ve() {
    if (!dangMo()) return;
    if (loiBuoc && tt && tt.buoc !== buocCuaLoi) loiBuoc = "";
    const html = `<div class="tl-hop">
      <div class="tl-dau"><div class="logo">GumballZ <b>FX</b> Studio</div><span class="mo">Thiết lập lần đầu — chỉ làm một lần</span></div>
      ${oTuDong()}
      ${dauBuoc()}
      <div class="tl-than">${thanBuoc()}</div>
      <div class="tl-chan">${tt?.buoc === "xong" ? "" : '<button data-viec="bo-qua" class="tl-bo-qua">Bỏ qua, làm sau</button>'}</div>
    </div>`;
    if (html === veTruoc) return;
    // Đang chọn dở trong ô chọn camera thì giữ lựa chọn qua lần vẽ lại.
    const chon = $("tl-nguon")?.value;
    veTruoc = html;
    goc.innerHTML = html;
    if (chon && $("tl-nguon") && [...$("tl-nguon").options].some((o) => o.value === chon)) $("tl-nguon").value = chon;
  }

  // ---------------- hỏi máy chủ ----------------
  async function nap(doLai) {
    try {
      tt = await api("/api/thiet-lap" + (doLai ? "?doLai=1" : ""));
      // Lần cài trước đã kết thúc mà trang vừa mở lại → không giữ tin tiến độ cũ.
      if (tienDo && tt.plugin.tienDo && tt.plugin.tienDo.luc > (tienDo.luc || 0)) tienDo = tt.plugin.tienDo;
      if (tt.buoc !== "plugin") tienDo = null;
      await tuLam();
    } catch (e) {
      if (!tt) loiBuoc = "Không hỏi được trạng thái: " + e.message;
    }
    ve();
  }

  // Việc app tự làm thay người dùng, không cần bấm.
  async function tuLam() {
    if (ban || !tt) return;
    // OBS đang tắt + WebSocket chưa bật → bật giúp (chỉ sửa tệp cấu hình, không mở OBS).
    // OBS đang mở + WebSocket đã bật mà chưa nối → đọc lại cổng / mật khẩu từ cấu hình OBS.
    if (tt.buoc === "websocket" && !daThuNoi && !(tt.obs.dangChay && !tt.ketNoi.webSocket.bat)) {
      daThuNoi = true;
      await lam("noi", () => api("/api/fx-obs/tu-ket-noi", {}), true);
    }
    if (tt.buoc !== "websocket") daThuNoi = false;
    if (tt.buoc === "xong" && !daBaoXong) {
      daBaoXong = true;
      try {
        await api("/api/thiet-lap/xong", {});
        tt.xong = true;
      } catch {
        daBaoXong = false;
      }
    }
  }

  async function lam(ten, fn, imLang) {
    if (ban) return;
    ban = ten;
    loiBuoc = "";
    ve();
    try {
      await fn();
    } catch (e) {
      if (!imLang) {
        loiBuoc = e.message;
        buocCuaLoi = tt?.buoc || "";
      }
    }
    ban = "";
    try {
      tt = await api("/api/thiet-lap");
    } catch {}
    if (loiBuoc) buocCuaLoi = tt?.buoc || buocCuaLoi; // lỗi gắn với bước đang đứng sau khi việc kết thúc
    ve();
  }

  const cho = (ms) => new Promise((ok) => setTimeout(ok, ms));
  // Chờ tới khi máy chủ báo một điều kiện (OBS mở xong, nối xong…) — tối đa `giay`.
  async function choDen(dk, giay) {
    for (let i = 0; i < giay; i++) {
      await cho(1000);
      try {
        tt = await api("/api/thiet-lap");
      } catch {}
      if (dk(tt)) return true;
    }
    return false;
  }

  const VIEC = {
    "kiem-lai": () => lam("kiem", async () => {
      const d = await api("/api/thiet-lap?doLai=1");
      if (!d.obs.daCai) throw new Error("Vẫn chưa thấy OBS trên máy. Cài xong OBS rồi bấm lại nhé.");
    }),
    "cai-tat-ca": async () => {
      tienDo = { trang: "dang", phan: 0, thongBao: "Đang chuẩn bị…", luc: Date.now() };
      loiBuoc = "";
      ve();
      try {
        const d = await api("/api/thiet-lap/cai-tat-ca", {});
        if (d.daDu) tienDo = null;
      } catch (e) {
        tienDo = { trang: "loi", phan: 0, thongBao: e.message, luc: Date.now() };
      }
      nap();
    },
    noi: () => lam("noi", async () => {
      await api("/api/fx-obs/tu-ket-noi", {});
      // Cấu hình đã có → chờ app nối (OBS đang mở thì vài giây là xong).
      if (tt?.obs.dangChay) {
        const duoc = await choDen((x) => x.obs.noi, 8);
        if (!duoc) throw new Error(tt?.obs.loi || "Chưa nối được OBS. Kiểm tra OBS đã bật WebSocket chưa rồi bấm “Thử lại”.");
      }
    }),
    "mo-obs": () => lam("mo", async () => {
      await api("/api/fx-obs/mo", {});
      await choDen((x) => x.obs.noi || x.buoc === "websocket", 40);
    }),
    "mo-lai-obs": () => lam("mo-lai", async () => {
      await api("/api/fx-obs/khoi-dong-lai", {});
      await cho(3000);
      await choDen((x) => x.obs.noi && x.buoc !== "mo-lai-obs", 45);
    }),
    // Bước "khong-nap": hỏi lại OBS (sau khi người dùng cập nhật OBS) · hoặc đi tiếp không cần plugin.
    "kiem-nap": () => lam("kiem-nap", async () => {
      const d = await api("/api/thiet-lap?doLai=1");
      if (d.buoc === "khong-nap") thongBao("OBS vẫn chưa nạp phần phụ trợ.", "loi");
    }),
    "bo-qua-plugin": () => lam("bo-qua-plugin", async () => {
      await api("/api/thiet-lap/xong", { boQuaPlugin: true });
    }),
    camera: () => lam("camera", async () => {
      const nguon = dangChon;
      if (!nguon) throw new Error("Bấm chọn một nguồn trước đã.");
      s.thietLap = await api("/api/thiet-lap", { nguon });
      s.thietLap.diem = s.thietLap.diem || {};
      FX.doi("thiet-lap");
      // Chèn luôn cả lớp phủ (trên) và lớp sau (ngay dưới camera) — người dùng khỏi bấm thêm.
      await api("/api/thiet-lap/chen-lop", {});
    }),
    "lop-phu": () => lam("lop-phu", () => api("/api/thiet-lap/chen-lop", {})),
    "chon-nguon": (el) => {
      dangChon = el?.dataset.ten || dangChon;
      for (const b of document.querySelectorAll(".tl-cam")) b.classList.toggle("chon", b.dataset.ten === dangChon);
    },
    "lam-moi-camera": () => nap(),
    "luu-tay": () => lam("luu-tay", async () => {
      const cong = Math.round(Number($("tl-cong")?.value || 4455));
      if (!(cong > 0 && cong < 65536)) throw new Error("Cổng phải là số, thường là 4455.");
      await api("/api/fx-obs/cau-hinh", { url: `ws://127.0.0.1:${cong}`, matKhau: $("tl-mat-khau")?.value || "", bat: true });
      const duoc = await choDen((x) => x.obs.noi, 8);
      if (!duoc) throw new Error(tt?.obs.loi || "Chưa nối được — kiểm tra lại cổng và mật khẩu trong OBS (Show Connect Info).");
    }),
    "tu-dong": async () => {
      tuDong = { dang: true, dong: [] };
      ve();
      try {
        const d = await api("/api/thiet-lap/tu-dong", {});
        if (d.ketQua) tuDong.dong = d.ketQua;
        if (d.thietLap) tt = d.thietLap;
      } catch (e) {
        tuDong.dong.push({ buoc: "obs", trang: "loi", chu: e.message });
      }
      tuDong.dang = false;
      await nap();
      ve();
    },
    "bo-qua": async () => {
      try {
        tt = await api("/api/thiet-lap/xong", { boQua: true });
      } catch (e) {
        return thongBao("Chưa lưu được: " + thoat(e.message), "loi");
      }
      dong();
    },
    vao: () => dong(),
  };
  goc.onclick = (ev) => {
    const el = ev.target.closest("[data-viec]");
    const v = el?.dataset.viec;
    if (v && VIEC[v] && !ev.target.closest("button:disabled")) VIEC[v](el);
  };
  // Ảnh xem trước nguồn ở bước chọn camera: gần như đen tuyền → gắn cảnh báo (camera bị app khác giữ / đang tắt).
  goc.addEventListener("load", (ev) => {
    const img = ev.target;
    if (!(img instanceof HTMLImageElement) || !img.closest(".tl-cam-anh")) return;
    try {
      const c = document.createElement("canvas");
      c.width = 24;
      c.height = 24;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0, 24, 24);
      const d = g.getImageData(0, 0, 24, 24).data;
      let tong = 0;
      for (let i = 0; i < d.length; i += 4) tong += d[i] + d[i + 1] + d[i + 2];
      const den = tong / (d.length / 4) / 3 < 10;
      // Trang web / ảnh / video thường trong suốt hoặc tối — chỉ cảnh báo với camera, nhóm, quay màn hình.
      if (!img.closest(".tl-cam").classList.contains("phu-tro")) img.closest(".tl-cam").querySelector(".tl-cam-den").hidden = !den;
    } catch {}
  }, true);
  goc.addEventListener("error", (ev) => {
    if (ev.target instanceof HTMLImageElement && ev.target.closest(".tl-cam-anh")) ev.target.closest(".tl-cam-anh").classList.add("khong-hinh");
  }, true);

  // Tiến độ cài: một thanh gộp. Chỉ sửa đúng thanh + dòng chữ để không giật cả khung.
  function nhanTienDo(d) {
    if (d?.buoc !== "plugin") return;
    tienDo = d;
    if (!dangMo()) return;
    if (d.trang !== "dang" || !$("tl-thanh-i") || tt?.buoc !== "plugin") return d.trang === "dang" ? ve() : nap();
    $("tl-thanh-i").style.width = Math.round((d.phan || 0) * 100) + "%";
    $("tl-tien-do-chu").textContent = d.thongBao || "";
    veTruoc = "";
  }

  // ---------------- mở / đóng ----------------
  function mo(trangThai, xongThi) {
    if (typeof xongThi === "function") khiXong = xongThi;
    if (trangThai) tt = trangThai;
    loiBuoc = "";
    veTruoc = "";
    daBaoXong = !!tt?.xong;
    goc.hidden = false;
    document.body.classList.add("dang-thiet-lap");
    if (!ngheSocket && FX.sk) {
      ngheSocket = true;
      FX.sk.on("thiet-lap-tien-do", nhanTienDo);
      FX.sk.on("thiet-lap-tu-dong", (d) => {
        if (!tuDong) return;
        tuDong.dong = [...tuDong.dong.filter((x) => x.buoc !== d.buoc), d];
        ve();
      });
    }
    ve();
    clearInterval(hen);
    hen = setInterval(() => !ban && nap(), 2500);
    nap();
  }
  function dong() {
    clearInterval(hen);
    hen = null;
    goc.hidden = true;
    goc.innerHTML = "";
    veTruoc = "";
    document.body.classList.remove("dang-thiet-lap");
    const fn = khiXong;
    khiXong = null;
    if (fn) fn(tt);
    else FX.trangChu?.mo(tt);
  }

  // Nút "⚡ Thiết lập nhanh" ở trang chủ: mở hộp thiết lập với ô Làm tự động hết (kể cả khi đã thiết lập xong).
  async function moTuDong() {
    tuDong = tuDong || { dang: false, dong: [] };
    FX.trangChu?.dong?.(); // hộp thiết lập nằm dưới trang cửa hàng — đóng hộp thì dong() tự mở lại cửa hàng
    mo(await api("/api/thiet-lap").catch(() => null));
  }
  FX.thietLapLanDau = { mo, dong, dangMo, moTuDong };
})();
