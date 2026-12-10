// Mục "Vào phòng" trong trang Tính năng nâng cao (08-10-2026; bản đầu là trang
// riêng /vao-phong-admin, nay chuyển hướng về đây).
//
// Trạng thái đến qua socket "vao-phong" (server/vao-phong.js); mọi thay đổi
// POST /api/vao-phong/config — server phát lại cho mọi trang, nên khung xem
// trước (trang OBS ?chinh=1) và OBS đổi theo ngay. Nút "Thử" của một luật
// diễn lượt đó trên lớp phủ với người mẫu.
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (x) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const thongBao = (chu, kieu) => window.thongBao?.(chu, kieu);
  const socket = io();

  // Tên hiển thị của 15 khung (theo DANH_SACH.md của bộ khung chủ gửi).
  const TEN_KHUNG = {
    "01_ken_vang": "Kèn vàng",
    "02_canh_tim": "Cánh tím",
    "03_canh_ngoc": "Cánh ngọc",
    "04_tien_ca": "Tiên cá",
    "05_vo_cuc_sao": "Vô cực và sao",
    "06_moto_lua": "Mô tô lửa",
    "07_nhan_trai_tim": "Nhẫn trái tim",
    "09_thien_ma_trang_may": "Thiên mã – trăng mây",
    "10_hoa_hong": "Hoa hồng",
    "11_kiem_si_hoa_rong": "Kiếm sĩ hoá rồng",
    "12_rong_vang": "Rồng vàng",
    "13_thien_than": "Thiên thần",
    "14_tinh_tu": "Tinh tú",
    "15_canh_hong": "Cánh hồng",
    "16_tai_nghe_meo": "Tai nghe mèo",
    "17_bach_kim": "Thiên thần Bạch kim",
    "18_sapphire": "Thuỷ long Sapphire",
    "19_ruby": "Phượng hoàng Ruby",
    "20_ho_phach": "Sư tử Hổ phách",
    "21_luc_bao": "Ngọc long Lục bảo",
    "22_obsidian": "Hắc long Obsidian",
    "23_dong_hong": "Hoàng hậu Đồng hồng",
    "24_opal": "Tiên nguyệt Opal",
    "25_meo_hoang_gia": "Mèo Hoàng Gia",
    "26_tho_may": "Thỏ Mây",
    "27_ky_lan_cau_vong": "Kỳ Lân Cầu Vồng",
    "28_gau_dau": "Gấu Dâu",
    "29_cun_vuong_mien": "Cún Vương Miện",
    "30_gau_truc_ngoc": "Gấu Trúc Ngọc",
    "31_cao_anh_dao": "Cáo Anh Đào",
    "32_rong_con_keo": "Rồng Con Kẹo Ngọt",
    "33_lau_dai_keo_bong": "Lâu Đài Kẹo Bông",
    "34_banh_ngot": "Tiệc Bánh Ngọt",
    "35_thien_than_ti_hon": "Thiên Thần Tí Hon",
    "36_vo_so_ngoc_trai": "Vỏ Sò Ngọc Trai",
    "37_chim_canh_cut_bang": "Cánh Cụt Băng",
    "38_ga_con_nang": "Gà Con Nắng Vàng",
    "39_meo_mat_trang": "Mèo Mặt Trăng",
    "40_buom_pha_le": "Bướm Pha Lê",
    "41_ho_con_li_xi": "Hổ Con Lì Xì",
    "42_heo_con_may_man": "Heo Con May Mắn",
    "43_hamster_kim_cuong": "Hamster Kim Cương",
    "44_cuu_bong_giac_mo": "Cừu Bông Giấc Mơ",
  };
  const tenKhung = (id) => TEN_KHUNG[id] || id;
  const LOAI = [
    ["user", "Dành riêng @ID"],
    ["cap", "Cấp TikTok"],
    ["tim-doi", "Cấp tim đội"],
    ["tat-ca", "Mọi người"],
  ];
  // Mục "Tính năng nâng cao" (19-10-2026, chủ; tên cũ "Tính năng TikTok"): sáu luật đặc biệt, KHUNG CÓ SẴN,
  // thứ tự cố định; chỉ chọn cách hiện + video. Không nằm trong "Áp dụng cho".
  // 20-10-2026: Hộ vệ / Super Fan thành hai công tắc bảng phụ (#vp-ho-ve, #vp-super-fan).
  const LOAI_DAC_BIET = ["top-1", "top-2", "top-3", "top-4"];
  const TEN_DAC_BIET = { "top-1": "Top 1", "top-2": "Top 2", "top-3": "Top 3", "top-4": "Top 4", "ho-ve": "Hộ vệ", "super-fan": "Super Fan" };
  const TU_LINH = { 1: "Thần Long", 2: "Phượng Hoàng", 3: "Ngọc Kỳ Lân", 4: "Linh Quy" };
  // Bộ Rồng Con Dễ thương (25-10-2026): Top 1 lộng lẫy nhất, giảm dần.
  const RONG_CON = { 1: "Rồng Con Hoàng Kim", 2: "Rồng Con Bạch Lam", 3: "Rồng Con Hồng Ngọc", 4: "Rồng Con Ngọc Lục" };
  const khungCoSan = (loai, kieu) =>
    /^top-\d$/.test(loai)
      ? kieu === "rong-con"
        ? `Khung Rồng Con — ${RONG_CON[loai.slice(4)]} (tên + số xu người xem viết lên dải tên)`
        : `Khung Tứ Linh — ${TU_LINH[loai.slice(4)]} (tên + số xu người xem viết lên dải tên)`
      : loai === "ho-ve"
        ? "Khung Cánh hồng + bảng HỘ VỆ (biểu tượng hươu, tông xanh) cạnh bảng tim đội"
        : "Khung Cánh hồng + bảng SuperFan (trái tim cam) cạnh bảng tim đội";
  // Dấu nhỏ ở góc thẻ luật đặc biệt: nhãn + lớp màu.
  const DAU_DAC_BIET = {
    "top-1": ["TOP 1", "top"],
    "top-2": ["TOP 2", "top"],
    "top-3": ["TOP 3", "top"],
    "top-4": ["TOP 4", "top"],
    "ho-ve": ["HỘ VỆ", "ho-ve"],
    "super-fan": ["SUPER FAN", "super-fan"],
    // Sáu bậc Chúc mừng lên cấp tim đội (24-10-2026) — thẻ trong "Tính năng Tim đội".
    "len-cap": ["LÊN CẤP", "len-cap"],
  };
  // Ảnh của ô bậc: bậc 0 (Gia nhập) là trái tim Heart Me.
  const anhBac = (b) => (Number(b) === 0 ? "/vao-phong/tim-doi/heart-me.webp" : `/vao-phong/tim-doi/tim-bac-${b}.png?v=20261024`);
  const BAC_LV = { 0: "Gia nhập (Lv. 0 ➔ 1)", 1: "Lv. 1–9", 2: "Lv. 10–19", 3: "Lv. 20–29", 4: "Lv. 30–39", 5: "Lv. 40–49", 6: "Lv. 50+" };
  // Băng rôn luôn hiện — video chỉ là phần chạy thêm.
  const HIEN_LEN_CAP = [
    ["khung", "Khung"],
    ["ca-hai", "Khung + Video"],
  ];
  const laDacBiet = (loai) => Boolean(DAU_DAC_BIET[loai]);
  const soXu = (n) => new Intl.NumberFormat("vi-VN").format(Number(n) || 0);
  const HIEN = [
    ["khung", "Khung"],
    ["video", "Video"],
    ["ca-hai", "Khung + Video"],
  ];

  let st = null; // { config, khung: [...] }
  let thuVien = []; // video trong thư viện app
  const cfg = () => st?.config;

  async function luu(thay) {
    const res = await fetch("/api/vao-phong/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(thay),
    }).catch(() => null);
    if (!res || !res.ok) thongBao("Không lưu được cài đặt", "loi");
  }
  const luuLuat = (ds) => luu({ quyTac: ds });
  const dsLuat = () => cfg()?.quyTac || [];
  const suaLuat = (id, thay) => luuLuat(dsLuat().map((q) => (q.id === id ? { ...q, ...thay } : q)));

  // ---------- Bốn nhóm (24-10-2026) ----------
  // Hiệu ứng User (miễn phí) · BXH và User · Tim đội (Gói Nâng cao) · Kho &
  // Cửa hàng. Mỗi thẻ mang data-vp-nhom (có thể nhiều nhóm, cách nhau dấu cách);
  // chỉ nhóm đang chọn hiện. Đổi nhóm thì đóng thẻ đang sửa để khung xem trước
  // không bày thứ của nhóm khác. Nhớ nhóm cuối bằng localStorage (lỗi thì thôi).
  const nhomEl = $("vp-nhom");
  let nhomHienTai = "user";
  window.GumballZVaoPhongNhomHienTai = () => nhomHienTai;
  function chonNhom(ten) {
    if (!nhomEl) return;
    nhomEl.querySelectorAll("[data-vp-nhom-chon]").forEach((b) => b.classList.toggle("dang-chon", b.dataset.vpNhomChon === ten));
    document.querySelectorAll("#muc-vaophong [data-vp-nhom]").forEach((el) => el.classList.toggle("vp-nhom-an", !el.dataset.vpNhom.split(" ").includes(ten)));
    try {
      localStorage.setItem("vp-nhom", ten);
    } catch {}
    nhomHienTai = ten;
    dispatchEvent(new CustomEvent("vp-nhom-doi", { detail: ten }));
  }
  nhomEl?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-vp-nhom-chon]");
    if (!b) return;
    chonNhom(b.dataset.vpNhomChon);
    if (moRong) {
      moRong = null;
      baoMau();
      veLuat();
    }
  });
  // Bấm nhãn "Gói Nâng cao" ở đầu thẻ tính năng = tới chỗ mua.
  document.getElementById("muc-vaophong")?.addEventListener("click", (e) => {
    if (e.target.closest("[data-goi-dau]")) window.GumballZNangCao?.moMua();
  });
  window.GumballZVaoPhongNhom = chonNhom;
  {
    let dau = "user";
    try {
      dau = localStorage.getItem("vp-nhom") || "user";
    } catch {}
    chonNhom(nhomEl?.querySelector(`[data-vp-nhom-chon="${dau}"]`) ? dau : "user");
  }

  // ---------- URL ----------
  const url = `${location.origin}/gumballz/vaophong.live`;
  $("vp-url").value = url;
  $("vp-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(url);
      thongBao("Đã chép URL lớp phủ vào phòng", "xong");
    } catch {
      $("vp-url").select();
      document.execCommand("copy");
    }
  });

  // ---------- Tuỳ chọn chung ----------
  $("vp-bat").addEventListener("change", (e) => luu({ bat: e.target.checked }));
  $("vp-cho-lai").addEventListener("change", (e) => luu({ choLaiPhut: Number(e.target.value) }));
  $("vp-tim-doi").addEventListener("change", (e) => luu({ hienTimDoi: e.target.checked }));
  $("vp-du-phong").addEventListener("change", (e) => luu({ chaoDuPhong: e.target.checked }));
  $("vp-doc-studio")?.addEventListener("change", (e) => luu({ docStudio: e.target.checked }));
  // Cách đọc LIVE Studio (01-12-2026): gói mạng / chụp màn hình.
  $("vp-cach-studio")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cach]");
    if (b) luu({ cachDocStudio: b.dataset.cach });
  });
  $("vp-ho-ve")?.addEventListener("change", (e) => luu({ hienHoVe: e.target.checked }));
  $("vp-super-fan")?.addEventListener("change", (e) => luu({ hienSuperFan: e.target.checked }));
  $("vp-che-do").addEventListener("click", (e) => {
    const b = e.target.closest("[data-che-do]");
    if (b) luu({ cheDoVideo: b.dataset.cheDo });
  });
  // Thanh trượt: hiện số ngay khi kéo, lưu lúc thả.
  for (const [id, khoa, donVi, chia] of [
    ["vp-mo", "vienMo", "%", 1],
  ]) {
    const o = $(id);
    o.addEventListener("input", () => ($(`${id}-so`).textContent = `${o.value}${donVi}`));
    o.addEventListener("change", () => luu({ [khoa]: Number(o.value) / chia }));
  }

  // ---------- Luật ----------
  const luatEl = $("vp-luat");
  const tiktokEl = $("vp-tiktok");
  const lenCapEl = $("vp-len-cap");
  // Thay đổi / gõ / bấm trong thẻ luật: nghe ở cả ba danh sách.
  const ngheThe = (loai, fn) => [luatEl, tiktokEl, lenCapEl].filter(Boolean).forEach((el) => el.addEventListener(loai, fn));
  let moRong = null; // id luật đang mở chi tiết

  function tomTat(q) {
    if (q.loai === "user") return q.users.length ? q.users.map((u) => "@" + u).join(", ") : "Chưa có @ID nào";
    if (q.loai === "tat-ca") return "Mọi người vào phòng";
    if (q.loai === "len-cap") return q.tu === 0 ? "Thả tim đội lần đầu (Lv. 0 ➔ 1)" : `Lên tới ${BAC_LV[q.tu] || ""}`;
    if (q.loai === "ho-ve") return "Hộ vệ của phòng · hiện số xu đã thả";
    if (q.loai === "super-fan") return "Super Fan của phòng · hiện số xu đã thả";
    if (/^top-\d$/.test(q.loai)) return `Hạng ${q.loai.slice(4)} theo xu ${cfg()?.kyTop === "thang" ? "tháng" : "tuần"} này${q.hienXu === false ? " · ẩn số xu" : ""}`;
    const ten = q.loai === "cap" ? "Cấp TikTok" : "Cấp tim đội";
    return q.den == null ? `${ten} từ ${q.tu} trở lên` : `${ten} ${q.tu}–${q.den}`;
  }
  // Video của luật lấy từ KHO RIÊNG của Vào phòng (st.khoVideo).
  const khoVideo = () => st?.khoVideo || [];
  const videoKho = (id) => khoVideo().find((x) => x.id === id) || null;
  const tenVideo = (id) => videoKho(id)?.ten || (id ? "(video không còn trong kho)" : "Chưa chọn video");
  // Ảnh thu nhỏ (Thumbs của shared/thumbs.js: chụp một lần, cất IndexedDB).
  function ganAnh(root) {
    root.querySelectorAll("img[data-anh-file]").forEach((img) => {
      const f = img.dataset.anhFile;
      const p = Number(img.dataset.anhPt || 40);
      window.Thumbs?.get(f, p).then((u) => u && (img.src = u)).catch(() => {});
    });
  }
  const anhVideo = (file, pt = 40, lop = "") => `<img class="${lop}" data-anh-file="${esc(file)}" data-anh-pt="${pt}" alt="" />`;

  function veLuat() {
    const dangGo = document.activeElement?.matches?.("input, textarea, select") && [luatEl, tiktokEl, lenCapEl].some((el) => el?.contains(document.activeElement));
    if (dangGo) return;
    const thuong = dsLuat().filter((q) => !laDacBiet(q.loai));
    luatEl.innerHTML = thuong.length ? veTheLuat(thuong, false) : `<p class="vp-trong">Chưa có luật nào — bấm “Thêm luật”.</p>`;
    if (tiktokEl) {
      const dacBiet = LOAI_DAC_BIET.map((l) => dsLuat().find((q) => q.loai === l)).filter(Boolean);
      tiktokEl.innerHTML = dacBiet.length ? veTheLuat(dacBiet, true) : `<p class="vp-trong">Chưa có mục nào.</p>`;
      ganAnh(tiktokEl);
      tiktokEl.querySelectorAll(".vp-cat").forEach((el) => ganCat(el, el.closest(".vp-the-luat").dataset.id));
    }
    if (lenCapEl) {
      // 24-10-2026 (chủ): bật/tắt, thử, sửa nằm NGAY trong 6 ô bậc phía trên;
      // dưới lưới chỉ còn phần sửa của bậc đang mở (một thẻ, mở sẵn).
      const bac = dsLuat().filter((q) => q.loai === "len-cap").sort((a, b) => a.tu - b.tu);
      const mo = bac.find((q) => q.id === moRong);
      lenCapEl.innerHTML = mo ? veTheLuat([mo], true) : "";
      lenCapEl.hidden = !mo;
      ganAnh(lenCapEl);
      lenCapEl.querySelectorAll(".vp-cat").forEach((el) => ganCat(el, el.closest(".vp-the-luat").dataset.id));
      for (const q of bac) {
        const o = document.querySelector(`#tc-tim-doi-the .tc-admin-o.bac-${q.tu}`);
        if (!o) continue;
        o.dataset.id = q.id;
        o.classList.toggle("tat", !q.bat);
        o.classList.toggle("dang-sua", q.id === moRong);
        // 24-10-2026 (chủ): ▶ thử · ✎ sửa · công tắc — nhỏ, ở góc phải đầu ô.
        const dau = o.querySelector(".tc-admin-o-dau");
        let nut = dau.querySelector(".tc-admin-o-nut");
        if (!nut) {
          nut = document.createElement("span");
          nut.className = "tc-admin-o-nut";
          dau.append(nut);
        }
        const dangMo = q.id === moRong;
        nut.innerHTML = `<button type="button" class="tc-admin-o-icon" data-lc-thu="${esc(q.id)}" title="Phát thử" aria-label="Phát thử"><svg class="gumballz-icon" aria-hidden="true"><use href="/shared/icons.svg#gumballz-play"></use></svg></button>
          <button type="button" class="tc-admin-o-icon${dangMo ? " dang" : ""}" data-lc-sua="${esc(q.id)}" title="${dangMo ? "Thu gọn" : "Sửa bậc này"}" aria-label="Sửa bậc này" aria-expanded="${dangMo}"><svg class="gumballz-icon" aria-hidden="true"><use href="/shared/icons.svg#gumballz-${dangMo ? "minus" : "edit"}"></use></svg></button>
          <label class="lp-cong-tac tc-admin-o-cong-tac" title="${q.bat ? "Đang bật" : "Đang tắt"}"><input type="checkbox" data-lc-bat="${esc(q.id)}" ${q.bat ? "checked" : ""} /><i></i></label>`;
        let cum = o.querySelector(".tc-admin-o-cum");
        if (!cum) {
          cum = document.createElement("div");
          cum.className = "tc-admin-o-cum";
          o.append(cum);
        }
        const coVideo = q.hien === "ca-hai";
        cum.innerHTML = `<span class="tc-admin-o-hien${coVideo ? " video" : ""}">${coVideo ? (videoKho(q.videoId) ? "Khung + Video" : "Khung + Video · chưa chọn video") : "Khung"}</span>`;
      }
    }
    ganAnh(luatEl);
    luatEl.querySelectorAll(".vp-cat").forEach((el) => ganCat(el, el.closest(".vp-the-luat").dataset.id));
  }

  // Thẻ luật. dacBiet: thẻ trong "Tính năng nâng cao" — không kéo thả, không
  // "Áp dụng cho", khung có sẵn (chỉ hiện tên khung), không xoá.
  function veTheLuat(ds, dacBiet) {
    return ds
      .map((q, i) => {
        const mo = moRong === q.id;
        const coKhung = q.hien !== "video";
        const coVideo = q.hien !== "khung";
        const dieuKien =
          q.loai === "user"
            ? `<label class="vp-cot ca-hang">@ID TikTok (cách nhau bằng dấu phẩy hoặc xuống dòng)<textarea class="input" data-sua="users" rows="2" placeholder="gumballz, fan_cung_01">${esc(q.users.join(", "))}</textarea></label>`
            : q.loai === "tat-ca" || laDacBiet(q.loai)
              ? ""
              : `<div class="vp-cot">Khoảng cấp<div class="vp-hang">Từ <input type="number" min="0" max="100" class="input vp-so-nho" data-sua="tu" value="${q.tu ?? 1}" /> đến <input type="number" min="0" max="100" class="input vp-so-nho" data-sua="den" placeholder="∞" title="Để trống = không giới hạn" value="${q.den ?? ""}" /></div></div>`;
        const dau = dacBiet ? DAU_DAC_BIET[q.loai] : null;
        const top = /^top-\d$/.test(q.loai) ? q.loai.slice(4) : null;
        const lenCap = q.loai === "len-cap";
        const dsHien = lenCap ? HIEN_LEN_CAP : HIEN;
        const anhDau = lenCap
          ? `<img class="vp-luat-anh vp-luat-anh-tl" src="${anhBac(q.tu)}" alt="" />`
          : dacBiet
          ? top
            ? `<img class="vp-luat-anh vp-luat-anh-tl" src="/vao-phong/tu-linh/top-${top}.png?v=20261019" alt="" />`
            : `<span class="vp-luat-anh vp-luat-anh-dh vp-dau-${dau[1]}">${dau[0]}</span>`
          : coKhung
            ? `<img class="vp-luat-anh" src="/vao-phong/anh-khung/${esc(q.khung)}.jpg?v=20261025-de-thuong2" alt="" />`
            : `<span class="vp-luat-anh vp-luat-anh-video">▶</span>`;
        const tenThe = lenCap ? q.ten : dacBiet ? TEN_DAC_BIET[q.loai] + (top ? ` — ${TU_LINH[top]}` : "") : q.ten || `Luật ${i + 1}`;
        const moTa = dacBiet ? `${tomTat(q)} · ${dsHien.find((h) => h[0] === q.hien)?.[1] || ""}${coVideo && videoKho(q.videoId) ? " · " + videoKho(q.videoId).ten : ""}` : `${LOAI.find((l) => l[0] === q.loai)?.[1] || ""} · ${tomTat(q)} · ${HIEN.find((h) => h[0] === q.hien)?.[1] || ""}`;
        return `<div class="vp-the-luat${q.bat ? "" : " tat"}${mo ? " mo" : ""}${dau ? ` dac-biet dac-biet-${dau[1]}` : ""}" data-id="${esc(q.id)}">
          <div class="vp-luat-dau">
            ${dacBiet ? `<span class="vp-keo vp-keo-trong" aria-hidden="true"></span>` : `<span class="vp-keo" draggable="true" title="Kéo để đổi thứ tự" aria-label="Kéo để đổi thứ tự">⋮⋮</span>`}
            ${anhDau}
            <div class="vp-luat-chu">
              <b>${esc(tenThe)}</b>
              <small>${esc(moTa)}</small>
            </div>
            <div class="vp-luat-nut">
              <button type="button" class="lp-nut-nho" data-hd="thu" title="Diễn thử trên lớp phủ" aria-label="Diễn thử"><svg class="gumballz-icon" aria-hidden="true"><use href="/shared/icons.svg#gumballz-play"></use></svg></button>
              <label class="lp-cong-tac" title="${q.bat ? "Đang bật" : "Đang tắt"}"><input type="checkbox" data-sua="bat" ${q.bat ? "checked" : ""} /><i></i></label>
              <button type="button" class="lp-nut-nho" data-hd="mo" title="${mo ? "Thu gọn" : "Sửa luật"}" aria-label="${mo ? "Thu gọn" : "Sửa luật"}" aria-expanded="${mo}"><svg class="gumballz-icon" aria-hidden="true"><use href="/shared/icons.svg#gumballz-${mo ? "minus" : "edit"}"></use></svg></button>
            </div>
          </div>
          ${
            mo
              ? `<div class="vp-luat-than">
            ${dacBiet ? "" : `<label class="vp-cot">Tên luật<input class="input" data-sua="ten" maxlength="40" value="${esc(q.ten)}" placeholder="Ví dụ: Đại gia cấp 30+" /></label>
            <div class="vp-cot">Áp dụng cho<div class="vp-chon">${LOAI.map(([k, t]) => `<button type="button" data-chon="loai" data-gt="${k}" class="${q.loai === k ? "dang-chon" : ""}">${t}</button>`).join("")}</div></div>`}
            ${dieuKien}
            <div class="vp-cot">Hiển thị<div class="vp-chon">${dsHien.map(([k, t]) => `<button type="button" data-chon="hien" data-gt="${k}" class="${q.hien === k ? "dang-chon" : ""}">${t}</button>`).join("")}</div></div>
            ${
              lenCap
                ? `<div class="vp-cot">Khung (có sẵn)<div class="vp-hang"><img class="vp-khung-chon vp-khung-tl" src="${anhBac(q.tu)}" alt="" /><span>${q.tu === 0 ? "Hai avatar người gửi + chủ phòng hợp nhất thành trái tim đội, rồi khung “Đã trở thành thành viên đội của …”" : `Băng rôn chúc mừng Bậc ${q.tu} — tên, ảnh đại diện, cấp cũ ➔ cấp mới viết lên băng rôn`}</span></div></div>`
                : coKhung && dacBiet
                ? `<div class="vp-cot">Khung (có sẵn)${top ? `<div class="vp-hang vp-kieu-top"><span class="lp-seg">${[["tu-linh", "Tứ Linh"], ["rong-con", "Rồng Con ✨ mới"]].map(([v, t]) => `<button type="button" class="seg-btn${(q.kieuTop || "tu-linh") === v ? " dang-chon" : ""}" data-kieu-top="${v}">${t}</button>`).join("")}</span></div>` : ""}<div class="vp-hang">${top ? `<img class="vp-khung-chon vp-khung-tl" src="${q.kieuTop === "rong-con" ? `/vao-phong/top-de-thuong/top-${top}.png?v=20261025` : `/vao-phong/tu-linh/top-${top}.png?v=20261019`}" alt="" />` : ""}<span>${esc(khungCoSan(q.loai, q.kieuTop))}</span></div></div>
            <label class="vp-cot">Lời chào dưới tên<input class="input" data-sua="loiChao" maxlength="40" value="${esc(q.loiChao)}" placeholder="${q.hienXu === false ? "Để trống: “Vừa vào phòng”" : "Để trống: “Đã thả … xu”"}" /></label>
            <div class="vp-cot">Số xu dưới tên<div class="vp-hang vp-hien-xu"><span class="lp-seg">${[[true, "Hiện"], [false, "Ẩn"]].map(([v, t]) => `<button type="button" class="seg-btn${(q.hienXu !== false) === v ? " dang-chon" : ""}" data-hien-xu="${v ? "1" : "0"}">${t}</button>`).join("")}</span><span class="vp-goi-y">${q.hienXu === false ? "Dưới tên chỉ còn lời chào" : "“Đã thả 12.450 xu tháng 11” dưới tên"}</span></div></div>`
                : coKhung
                ? `<div class="vp-cot">Khung tên<div class="vp-hang"><img class="vp-khung-chon" src="/vao-phong/anh-khung/${esc(q.khung)}.jpg?v=20261025-de-thuong2" alt="" /><span>${esc(tenKhung(q.khung))}</span><button type="button" class="btn btn-ghost btn-sm" data-hd="chon-khung">Đổi khung</button></div></div>
            <label class="vp-cot">Lời chào dưới tên<input class="input" data-sua="loiChao" maxlength="40" value="${esc(q.loiChao)}" placeholder="Vừa vào phòng" /></label>`
                : ""
            }
            ${
              coVideo
                ? `<div class="vp-cot">Video<div class="vp-hang">${videoKho(q.videoId) ? anhVideo(videoKho(q.videoId).filename, 40, "vp-anh-video") : '<span class="vp-anh-video vp-anh-trong">▶</span>'}<span class="vp-ten-video">${esc(tenVideo(q.videoId))}</span><button type="button" class="btn btn-ghost btn-sm" data-hd="chon-video">${q.videoId ? "Đổi video" : "Chọn video"}</button></div></div>
            ${
              videoKho(q.videoId)
                ? `<label class="vp-cot">Âm lượng video<div class="vp-hang vp-am-luong"><span class="vp-am-icon" aria-hidden="true">${(q.videoAmLuong ?? 50) === 0 ? "🔇" : "🔊"}</span><input type="range" min="0" max="100" step="5" data-sua="videoAmLuong" value="${q.videoAmLuong ?? 50}" aria-label="Âm lượng video" /><b class="vp-am-so">${q.videoAmLuong ?? 50}%</b></div></label>`
                : ""
            }
            ${
              videoKho(q.videoId)
                ? `<div class="vp-cot ca-hang">Cắt đoạn phát<small class="vp-cot-phu">Kéo khung đỏ trên dải hình để chọn đoạn · kéo mép phải để đổi độ dài (5–10 giây)</small>
              <div class="vp-cat" data-file="${esc(videoKho(q.videoId).filename)}" data-tu="${q.videoTu}" data-dai="${q.videoDai}" data-y="${q.videoY ?? 100}">
                <div class="vp-cat-xem"><video muted playsinline preload="auto" src="/uploads/${esc(videoKho(q.videoId).filename)}"></video><div class="vp-cua" title="Phần hiển thị — kéo lên / xuống"></div><button type="button" class="vp-cat-phat" title="Xem đoạn đã chọn">▶</button></div>
                <div class="vp-cat-phai">
                  <div class="vp-cat-truc">
                    <div class="vp-cat-dai">${[5, 15, 25, 35, 45, 55, 65, 75, 85, 95].map((p) => anhVideo(videoKho(q.videoId).filename, p)).join("")}</div>
                    <div class="vp-cat-chon"><i class="vp-cat-mep" title="Kéo để đổi độ dài"></i></div>
                    <div class="vp-cat-kim"></div>
                  </div>
                  <div class="vp-cat-chu"></div>
                  <div class="vp-vitri"${cfg()?.cheDoVideo === "gon" ? " hidden" : ""}>
                    <span>Phần hiển thị</span>
                    <div class="vp-vitri-nut">${[["tren", 0, "Trên"], ["giua", 50, "Giữa"], ["duoi", 100, "Dưới"]]
                      .map(([k, y, ten]) => `<button type="button" data-y="${y}" class="vp-vitri-${k}"><i><b></b></i>${ten}</button>`)
                      .join("")}</div>
                    <em class="vp-vitri-so"></em>
                  </div>
                </div>
              </div></div>`
                : ""
            }`
                : ""
            }
            ${dacBiet ? "" : `<div class="vp-hang vp-hang-cuoi"><button type="button" class="btn btn-danger btn-sm" data-hd="xoa">Xoá luật</button></div>`}
          </div>`
              : ""
          }
        </div>`;
      })
      .join("");
  }

  // ---------- Trình cắt đoạn (kiểu trình chỉnh video) ----------
  //
  // Dải 10 ảnh trải đều cả clip; khung đỏ là đoạn sẽ phát. Kéo khung để đổi
  // điểm bắt đầu, kéo mép phải để đổi độ dài (5–10 giây). Ô bên trái hiện đúng
  // khung hình ở điểm bắt đầu; nút ▶ phát thử đúng đoạn đó. Thả chuột mới lưu.
  const giay = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  function ganCat(el, id) {
    const v = el.querySelector("video");
    const truc = el.querySelector(".vp-cat-truc");
    const chon = el.querySelector(".vp-cat-chon");
    const kim = el.querySelector(".vp-cat-kim");
    const chu = el.querySelector(".vp-cat-chu");
    let tu = Number(el.dataset.tu) || 0;
    let dai = Number(el.dataset.dai) || 6;
    let tong = 0;
    const ve = () => {
      if (!tong) {
        chu.textContent = "Đang đọc độ dài video…";
        return;
      }
      dai = Math.min(dai, Math.max(1, Math.floor(tong)));
      tu = Math.max(0, Math.min(tu, tong - dai));
      chon.style.left = `${(tu / tong) * 100}%`;
      chon.style.width = `${(dai / tong) * 100}%`;
      chu.innerHTML = `<b>${giay(tu)} → ${giay(tu + dai)}</b> · ${dai} giây <span>/ cả clip ${giay(tong)}</span>`;
    };
    const toiKhung = () => {
      try {
        v.currentTime = tu + 0.05;
      } catch {}
    };
    v.addEventListener("loadedmetadata", () => {
      tong = v.duration || 0;
      ve();
      toiKhung();
    });
    if (v.readyState >= 1) {
      tong = v.duration || 0;
      ve();
      toiKhung();
    }
    // Phát thử đoạn: từ tu tới tu + dai rồi dừng, kim chạy theo.
    let henPhat = null;
    el.querySelector(".vp-cat-phat").addEventListener("click", () => {
      if (!v.paused) {
        v.pause();
        return;
      }
      toiKhung();
      // Phát CÓ TIẾNG theo thanh "Âm lượng video" của luật (12-10-2026) — kéo
      // thanh trong lúc phát là nghe to / nhỏ ngay.
      const am = Number(el.closest(".vp-the-luat")?.querySelector('[data-sua="videoAmLuong"]')?.value ?? 50) / 100;
      v.volume = am;
      v.muted = am === 0;
      v.play().catch(() => {
        v.muted = true;
        v.play().catch(() => {});
      });
    });
    v.addEventListener("timeupdate", () => {
      if (!tong) return;
      kim.style.left = `${(v.currentTime / tong) * 100}%`;
      if (!v.paused && v.currentTime >= tu + dai) {
        v.pause();
        toiKhung();
      }
    });
    v.addEventListener("play", () => el.classList.add("dang-phat"));
    v.addEventListener("pause", () => el.classList.remove("dang-phat"));
    const luu = () => suaLuat(id, { videoTu: Math.round(tu), videoDai: Math.round(dai) });
    // Kéo khung (đổi điểm bắt đầu) hoặc mép phải (đổi độ dài).
    const keo = (laMep) => (e) => {
      if (!tong || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      v.pause();
      const r = truc.getBoundingClientRect();
      const x0 = e.clientX;
      const tu0 = tu;
      const dai0 = dai;
      const move = (ev) => {
        const dt = ((ev.clientX - x0) / r.width) * tong;
        if (laMep) dai = Math.max(5, Math.min(10, Math.round(dai0 + dt), Math.floor(tong - tu)));
        else tu = Math.max(0, Math.min(tong - dai, Math.round((tu0 + dt) * 10) / 10));
        ve();
        toiKhung();
      };
      const up = () => {
        removeEventListener("pointermove", move);
        removeEventListener("pointerup", up);
        luu();
      };
      addEventListener("pointermove", move);
      addEventListener("pointerup", up);
    };
    // Phần hiển thị: khung sáng trên ảnh dọc = phần video lộ ra trong vùng đáy
    // (cao bằng tỉ lệ vùng / video). Kéo lên xuống, hoặc bấm Trên / Giữa / Dưới.
    const cua = el.querySelector(".vp-cua");
    const xem = el.querySelector(".vp-cat-xem");
    const vt = el.querySelector(".vp-vitri");
    let y = Number(el.dataset.y);
    if (!Number.isFinite(y)) y = 100;
    const phanCao = () => {
      const vw = v.videoWidth || 9;
      const vh = v.videoHeight || 16;
      // Khung hình dọc 1080×1920; video phủ ngang → cao 1080·vh/vw.
      return Math.min(1, ((cfg()?.vungVideo || 35) / 100) * 1920 / (1080 * (vh / vw)));
    };
    const veY = () => {
      const p = phanCao();
      cua.style.height = `${p * 100}%`;
      cua.style.top = `${(y / 100) * (1 - p) * 100}%`;
      cua.hidden = cfg()?.cheDoVideo === "gon";
      vt?.querySelectorAll("[data-y]").forEach((b) => b.classList.toggle("dang-chon", Number(b.dataset.y) === Math.round(y)));
      const so = vt?.querySelector(".vp-vitri-so");
      if (so) so.textContent = [0, 50, 100].includes(Math.round(y)) ? "" : `${Math.round(y)}%`;
      vt?.querySelectorAll("[data-y] b").forEach((b) => {
        const by = Number(b.closest("[data-y]").dataset.y);
        b.style.height = `${p * 100}%`;
        b.style.top = `${(by / 100) * (1 - p) * 100}%`;
      });
    };
    const luuY = () => suaLuat(id, { videoY: Math.round(y) });
    v.addEventListener("loadedmetadata", veY);
    cua.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const r = xem.getBoundingClientRect();
      const y0 = e.clientY;
      const g = y;
      const move = (ev) => {
        const p = phanCao();
        const khoang = r.height * (1 - p);
        y = khoang > 0 ? Math.max(0, Math.min(100, g + ((ev.clientY - y0) / khoang) * 100)) : 100;
        for (const m of [0, 50, 100]) if (Math.abs(y - m) < 4) y = m;
        veY();
      };
      const up = () => {
        removeEventListener("pointermove", move);
        removeEventListener("pointerup", up);
        luuY();
      };
      addEventListener("pointermove", move);
      addEventListener("pointerup", up);
    });
    vt?.addEventListener("click", (e) => {
      const b = e.target.closest("[data-y]");
      if (!b) return;
      y = Number(b.dataset.y);
      veY();
      luuY();
    });
    veY();

    chon.addEventListener("pointerdown", keo(false));
    el.querySelector(".vp-cat-mep").addEventListener("pointerdown", keo(true));
    // Bấm vào dải (ngoài khung): khung nhảy tới đó.
    truc.addEventListener("pointerdown", (e) => {
      if (!tong || e.target.closest(".vp-cat-chon")) return;
      const r = truc.getBoundingClientRect();
      tu = Math.max(0, Math.min(tong - dai, ((e.clientX - r.left) / r.width) * tong - dai / 2));
      ve();
      toiKhung();
      luu();
    });
    ve();
  }

  // Công tắc "Số xu dưới tên" của luật đặc biệt (21-11-2026).
  ngheThe("click", (e) => {
    const nut = e.target.closest("[data-hien-xu]");
    const the = nut?.closest(".vp-the-luat");
    if (!nut || !the) return;
    e.stopPropagation();
    suaLuat(the.dataset.id, { hienXu: nut.dataset.hienXu === "1" });
  });
  // Kiểu khung Top (Tứ Linh / Rồng Con) — nút trong thẻ luật Top.
  ngheThe("click", (e) => {
    const nut = e.target.closest("[data-kieu-top]");
    const the = nut?.closest(".vp-the-luat");
    if (!nut || !the) return;
    e.stopPropagation();
    suaLuat(the.dataset.id, { kieuTop: nut.dataset.kieuTop });
  });
  let keoAm = false;
  let henAm = null;
  ngheThe("change", (e) => {
    const the = e.target.closest(".vp-the-luat");
    const truong = e.target.dataset.sua;
    if (!the || !truong) return;
    if (truong === "videoAmLuong") {
      keoAm = false;
      clearTimeout(henAm);
    }
    const v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    e.target.blur();
    suaLuat(the.dataset.id, { [truong]: ["videoTu", "videoDai", "tu", "videoAmLuong"].includes(truong) ? Number(v) : v });
  });
  ngheThe("input", (e) => {
    if (e.target.dataset.sua === "videoDai") e.target.nextElementSibling.textContent = `${e.target.value} giây`;
    // Âm lượng: số % và biểu tượng loa đổi ngay khi kéo, lưu lúc thả tay ('change').
    if (e.target.dataset.sua === "videoAmLuong") {
      const hang = e.target.closest(".vp-am-luong");
      const gt = Number(e.target.value);
      hang.querySelector(".vp-am-so").textContent = `${gt}%`;
      hang.querySelector(".vp-am-icon").textContent = gt === 0 ? "🔇" : "🔊";
      // Realtime (12-10-2026): đoạn xem thử trong thẻ đổi âm lượng ngay, và lưu
      // liên tục (giãn 120ms) để video đang diễn trên OBS cũng to / nhỏ theo.
      // Trong lúc kéo KHÔNG vẽ lại danh sách luật (keoAm) — vẽ lại là mất tay kéo.
      const the = e.target.closest(".vp-the-luat");
      const xem = the?.querySelector(".vp-cat-xem video");
      if (xem) {
        xem.volume = gt / 100;
        xem.muted = gt === 0 || xem.muted && xem.paused;
      }
      keoAm = true;
      clearTimeout(henAm);
      henAm = setTimeout(() => suaLuat(the.dataset.id, { videoAmLuong: gt }), 120);
    }
  });
  // Kéo thả đổi thứ tự luật (12-10-2026, thay hai nút ↑↓) — nắm tay ⋮⋮ ở đầu
  // thẻ, thả lên nửa trên / nửa dưới của thẻ khác để chèn trước / sau nó.
  let keoId = null;
  const boDauKeo = () => luatEl.querySelectorAll(".keo-tren, .keo-duoi, .dang-keo").forEach((x) => x.classList.remove("keo-tren", "keo-duoi", "dang-keo"));
  luatEl.addEventListener("dragstart", (e) => {
    const tay = e.target.closest?.(".vp-keo");
    if (!tay) return;
    const the = tay.closest(".vp-the-luat");
    keoId = the.dataset.id;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", keoId);
    e.dataTransfer.setDragImage(the, 24, 24);
    requestAnimationFrame(() => the.classList.add("dang-keo"));
  });
  luatEl.addEventListener("dragover", (e) => {
    if (!keoId) return;
    const the = e.target.closest(".vp-the-luat");
    if (!the) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const r = the.getBoundingClientRect();
    luatEl.querySelectorAll(".keo-tren, .keo-duoi").forEach((x) => x.classList.remove("keo-tren", "keo-duoi"));
    if (the.dataset.id !== keoId) the.classList.add(e.clientY > r.top + r.height / 2 ? "keo-duoi" : "keo-tren");
  });
  luatEl.addEventListener("drop", (e) => {
    if (!keoId) return;
    e.preventDefault();
    const the = e.target.closest(".vp-the-luat");
    const duoi = the?.classList.contains("keo-duoi");
    const dich = the?.dataset.id;
    const id = keoId;
    keoId = null;
    boDauKeo();
    if (!dich || dich === id) return;
    const ds = dsLuat().slice();
    const q = ds.find((x) => x.id === id);
    const con = ds.filter((x) => x.id !== id);
    const viTri = con.findIndex((x) => x.id === dich) + (duoi ? 1 : 0);
    con.splice(viTri, 0, q);
    if (con.map((x) => x.id).join() !== ds.map((x) => x.id).join()) luuLuat(con);
  });
  luatEl.addEventListener("dragend", () => {
    keoId = null;
    boDauKeo();
  });

  // Diễn thử một luật trên lớp phủ — cắt ngang lượt thử đang diễn (server gắn
  // cờ "thu", trang OBS cho nó chen lên ngay).
  async function thuLuat(id) {
    const res = await fetch("/api/vao-phong/thu", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) thongBao(d.error || "Không thử được", "loi");
  }

  ngheThe("click", async (e) => {
    const the = e.target.closest(".vp-the-luat");
    if (!the) return;
    const id = the.dataset.id;
    const ds = dsLuat();
    const i = ds.findIndex((q) => q.id === id);
    const q = ds[i];
    const chonNut = e.target.closest("[data-chon]");
    if (chonNut) return suaLuat(id, { [chonNut.dataset.chon]: chonNut.dataset.gt });
    const bamDau = e.target.closest(".vp-luat-dau") && !e.target.closest("button, input, label, .vp-keo, a, textarea, select");
    if (bamDau && q) {
      if (moRong !== id) {
        moRong = id;
        baoMau();
        veLuat();
      }
      return thuLuat(id);
    }
    const hd = e.target.closest("[data-hd]")?.dataset.hd;
    if (!hd || !q) return;
    if (hd === "mo") {
      moRong = moRong === id ? null : id;
      baoMau();
      veLuat();
    } else if (hd === "thu") {
      thuLuat(id);
    } else if (hd === "xoa") {
      if (!(await window.hoiDialog?.(`Xoá luật “${q.ten || "không tên"}”?`, "Xoá", true))) return;
      luuLuat(ds.filter((x) => x.id !== id));
    } else if (hd === "chon-khung") moChonKhung(id);
    else if (hd === "chon-video") moChonVideo(id);
  });

  $("vp-them").addEventListener("click", () => {
    const moi = {
      ten: "",
      bat: true,
      loai: "cap",
      tu: 10,
      den: null,
      hien: "khung",
      khung: (st?.khung || []).includes("15_canh_hong") ? "15_canh_hong" : st?.khung?.[0] || "15_canh_hong",
      videoId: null,
      videoTu: 0,
      videoDai: 6,
      videoAmLuong: 50,
      loiChao: "",
    };
    // Mở luật vừa thêm (luật cuối) khi server phát lại.
    moRong = "__cuoi";
    luuLuat([...dsLuat(), moi]);
  });

  // ---------- Hộp chọn khung / video ----------
  const moLop = (el) => {
    el.classList.remove("hidden");
    el.classList.add("flex");
    window.chotHoatAnhVao?.(el);
  };
  const dongLop = (el) => {
    el.classList.add("hidden");
    el.classList.remove("flex");
  };
  // Bộ khung trả phí (máy chủ gửi trong quyenKhung.bo; máy chủ cũ chỉ có gói 8 khung).
  const BO_MAC_DINH = [{ goi: "web:bo-50-video-user-khung", ten: "50 Video User + 8 khung cao cấp", gia: 189000, khung: ["17_bach_kim","18_sapphire","19_ruby","20_ho_phach","21_luc_bao","22_obsidian","23_dong_hong","24_opal"] }];
  const dsBo = () => st?.quyenKhung?.bo || BO_MAC_DINH.map(b => ({ ...b, daMua: Boolean(st?.quyenKhung?.daMua) }));
  const boCua = k => dsBo().find(b => b.khung.includes(k)) || null;
  const khoaKhung = k => { const b = boCua(k); return Boolean(b && !b.daMua); };
  const goiMoKhoa = k => (boCua(k)?.goi === "web:bo-20-khung-de-thuong" ? "Mua Bộ 20 khung Dễ thương để mở khóa" : "Mua gói 50 Video User để mở khóa");
  let goiVideoUser = null;
  let chonCho = null;
  function moChonKhung(id) {
    chonCho = id;
    const q = dsLuat().find((x) => x.id === id);
    $("vp-luoi-khung").innerHTML = (st?.khung || [])
      .map(
        (k) => `<button type="button" class="vp-o-khung${q?.khung === k ? " dang-chon" : ""}" data-khung="${esc(k)}"${khoaKhung(k) ? ` disabled title="${goiMoKhoa(k)}"` : ""}>
        <img src="/vao-phong/anh-khung/${esc(k)}.jpg?v=20261025-de-thuong2" alt="" /><span>${esc(tenKhung(k))}${khoaKhung(k) ? " · 🔒" : ""}</span></button>`
      )
      .join("");
    moLop($("vp-hop-khung"));
  }
  $("vp-luoi-khung").addEventListener("click", (e) => {
    const b = e.target.closest("[data-khung]");
    if (!b || !chonCho || khoaKhung(b.dataset.khung)) return;
    suaLuat(chonCho, { khung: b.dataset.khung });
    dongLop($("vp-hop-khung"));
  });
  $("vp-hop-khung-dong").addEventListener("click", () => dongLop($("vp-hop-khung")));

  async function napThuVien() {
    thuVien = await fetch("/api/videos")
      .then((r) => r.json())
      .catch(() => []);
    if (!Array.isArray(thuVien)) thuVien = [];
  }
  let cheDoHop = "chon"; // "chon": chọn video cho luật (từ kho) · "them": thêm từ thư viện chính vào kho
  function veChonVideo() {
    const tim = $("vp-tim-video").value.trim().toLowerCase();
    const kho = cfg()?.kho || [];
    const q = dsLuat().find((x) => x.id === chonCho);
    const nguon =
      cheDoHop === "them"
        ? thuVien.map((v) => ({ id: v.id, filename: v.filename, ten: v.display_name || v.original_name }))
        : khoVideo();
    const ds = nguon.filter((v) => !tim || String(v.ten).toLowerCase().includes(tim));
    const dangChon = (v) => (cheDoHop === "them" ? kho.includes(v.id) : q?.videoId === v.id);
    $("vp-luoi-video").innerHTML = ds.length
      ? ds
          .map(
            (v) => `<button type="button" class="vp-o-video${dangChon(v) ? " dang-chon" : ""}" data-video="${v.id}" title="${esc(v.ten)}">
          ${anhVideo(v.filename, 40)}<b>${v.khoa ? "🔒 " : ""}${esc(v.ten)}</b>${v.khoa ? '<i class="vp-o-dau khoa">Tính năng nâng cao</i>' : ""}${cheDoHop === "them" && dangChon(v) ? '<i class="vp-o-dau">✓ Trong kho</i>' : ""}</button>`
          )
          .join("")
      : cheDoHop === "them"
        ? `<p class="vp-trong">Thư viện chính chưa có video nào khớp.</p>`
        : `<p class="vp-trong">Kho Vào phòng chưa có video — thêm ở thẻ “Kho video Vào phòng”.</p>`;
    ganAnh($("vp-luoi-video"));
  }
  async function moChonVideo(id) {
    chonCho = id;
    cheDoHop = "chon";
    $("vp-hop-video-tieu-de").textContent = "Chọn video trong kho Vào phòng";
    $("vp-tim-video").value = "";
    veChonVideo();
    moLop($("vp-hop-video"));
  }
  async function moThemTuThuVien() {
    cheDoHop = "them";
    $("vp-hop-video-tieu-de").textContent = "Thêm video từ thư viện chính vào kho Vào phòng";
    await napThuVien();
    $("vp-tim-video").value = "";
    veChonVideo();
    moLop($("vp-hop-video"));
  }
  $("vp-tim-video").addEventListener("input", veChonVideo);
  $("vp-luoi-video").addEventListener("click", (e) => {
    const b = e.target.closest("[data-video]");
    if (!b) return;
    const vid = Number(b.dataset.video);
    if (cheDoHop === "them") {
      // Bấm để thêm / bỏ khỏi kho (chỉ ghi id — video vẫn ở thư viện chính).
      const kho = cfg()?.kho || [];
      luu({ kho: kho.includes(vid) ? kho.filter((x) => x !== vid) : [...kho, vid] });
      return;
    }
    if (!chonCho) return;
    suaLuat(chonCho, { videoId: vid, videoTu: 0 });
    dongLop($("vp-hop-video"));
  });

  // ---------- Kho video Vào phòng ----------
  function veKho() {
    const el = $("vp-kho");
    if (!el) return;
    const ds = khoVideo();
    demSo("vp-so-kho", ds.length);
    el.innerHTML = ds.length
      ? ds
          .map(
            (v) => `<div class="vp-kho-o" title="${esc(v.ten)}">${anhVideo(v.filename, 40)}<span>${esc(v.ten)}</span>
          ${v.rieng ? "" : '<em title="Thêm từ thư viện chính">thư viện chính</em>'}<button type="button" data-bo="${v.id}" title="Bỏ khỏi kho">×</button></div>`
          )
          .join("")
      : `<p class="vp-trong">Kho trống — thêm từ thư viện chính hoặc tải video từ máy.</p>`;
    ganAnh(el);
  }
  $("vp-kho")?.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-bo]");
    if (!b) return;
    const vid = Number(b.dataset.bo);
    const dung = dsLuat().filter((q) => q.videoId === vid);
    if (dung.length && !(await window.hoiDialog?.(`Video này đang dùng ở ${dung.length} luật. Bỏ khỏi kho thì các luật đó không còn video. Bỏ?`, "Bỏ", true))) return;
    luu({ kho: (cfg()?.kho || []).filter((x) => x !== vid) });
  });
  $("vp-kho-them")?.addEventListener("click", moThemTuThuVien);
  $("vp-kho-tai")?.addEventListener("click", () => $("vp-kho-file").click());
  // Tải từ máy: lần lượt từng file, video mang kho="vao-phong" (không vào thư
  // viện chính). Trùng một clip đã có thì server trả lại dòng cũ — vẫn thêm vào kho.
  $("vp-kho-file")?.addEventListener("change", async (e) => {
    const ds = [...e.target.files];
    e.target.value = "";
    const bao = $("vp-kho-bao");
    const moi = [];
    for (let i = 0; i < ds.length; i++) {
      const f = ds[i];
      bao.hidden = false;
      bao.textContent = `Đang tải ${i + 1}/${ds.length}: ${f.name}…`;
      const fd = new FormData();
      fd.append("kho", "vao-phong"); // trước file: multer đọc trường theo thứ tự
      fd.append("video", f);
      const v = await fetch("/api/videos", { method: "POST", body: fd })
        .then((r) => r.json())
        .catch(() => null);
      if (v?.id) moi.push(v.id);
    }
    bao.textContent = `Đã thêm ${moi.length}/${ds.length} video vào kho.`;
    setTimeout(() => (bao.hidden = true), 4000);
    if (moi.length) luu({ kho: [...new Set([...(cfg()?.kho || []), ...moi])] });
  });

  // ---------- Cửa hàng video User (09-10-2026) ----------
  //
  // Cùng cửa hàng với trang Phát Video, chỉ lấy hàng danh mục "video-user"
  // (?kho=vao-phong). Tải về: server giải gói vào kho riêng của mục này và tự
  // thêm vào danh sách kho — không đụng thư viện chính. Ô vẽ y hệt ô của cửa
  // hàng hiệu ứng (ảnh vuông, nhãn trạng thái, HOT, combo 2×2, rê chuột xem).
  function doTabKho(ten) {
    document.querySelectorAll("#vp-tab-kho [data-vp-kho]").forEach((b) => b.classList.toggle("dang-chon", b.dataset.vpKho === ten));
    document.querySelectorAll("[data-vp-kho-noi-dung]").forEach((o) => (o.hidden = o.dataset.vpKhoNoiDung !== ten));
    document.querySelectorAll("[data-vp-cong-cu]").forEach((o) => (o.hidden = o.dataset.vpCongCu !== ten));
    dispatchEvent(new CustomEvent("gumballz-vp-review-tab", { detail: { active: ten === "danh-hieu" } }));
  }
  document.querySelectorAll("#vp-tab-kho [data-vp-kho]").forEach((b) => b.addEventListener("click", () => doTabKho(b.dataset.vpKho)));
  const demSo = (id, n) => {
    const o = $(id);
    if (!o) return;
    o.textContent = n;
    o.hidden = !n;
  };
  const doTien = (d) => new Intl.NumberFormat("vi-VN").format(d) + "₫";
  const chEl = $("vp-ch");
  const nutTai = new Map();
  const chuCh = (chu) => {
    chEl.innerHTML = `<p class="lp-goi-y">${esc(chu)}</p>`;
    demSo("vp-so-cua-hang", 0);
  };
  // Tab "Khung": mỗi bộ một khối — lưới khung + nút mua QR, và nút trả KC nếu web bán bộ đó bằng KC.
  let spBo = {};
  let viKcVp = null;
  addEventListener("gumballz-wallet-change", (e) => { if (e.detail?.vi) viKcVp = e.detail.vi; });
  const soVn = (n) => new Intl.NumberFormat("vi-VN").format(n);
  // Bộ chỉ bán bằng KC (25-10-2026, chủ): tiết kiệm bao nhiêu tiền so với giá tiền mặt.
  const tietKiem = (p) => (p?.kc && p.kcGoc ? Math.round((p.gia - (p.gia * p.kc) / p.kcGoc) / 1000) * 1000 : 0);
  const chiKc = (p) => Boolean(p?.kc) && p.id === "web:bo-20-khung-de-thuong";
  function veCuaHangKhung() {
    const el = $("vp-ch-khung"); if (!el) return;
    el.innerHTML = dsBo().map((b, i) => {
      const p = spBo[b.goi], gia = p?.gia ?? b.gia, kcOnly = chiKc(p);
      const nutKc = !b.daMua && p?.kc ? `<button type="button" class="btn ${kcOnly ? "btn-primary" : "btn-ghost"} vp-mua-bo-kc" data-bo="${i}">Trả ${soVn(p.kc)} KC <span class="vp-kc-giam">−${p.kcGiam}%</span></button>` : "";
      const nutQr = kcOnly && !b.daMua ? "" : `<button type="button" class="btn btn-primary vp-mua-bo" data-bo="${i}"${b.daMua ? " disabled" : ""}>${b.daMua ? "Đã sở hữu bộ khung" : `Mua ${esc(b.ten)} · ${doTien(gia)}`}</button>`;
      return `<div class="vp-bo-khung">
      <h4 class="vp-bo-ten">${esc(b.ten)} · ${kcOnly ? `${soVn(p.kc)} KC <s class="vp-kc-goc">${soVn(p.kcGoc)} KC</s> <span class="vp-tiet-kiem">Tiết kiệm ${doTien(tietKiem(p))}</span>` : doTien(gia)}</h4>
      <div class="vp-shop-khung">${b.khung.map(k => `<div class="vp-frame-card"><img src="/vao-phong/anh-khung/${esc(k)}.jpg?v=20261025-de-thuong2" alt="" loading="lazy"/><strong>${esc(tenKhung(k))}</strong><span>${b.daMua ? "Đã mở khóa" : "🔒 " + (b.goi === "web:bo-50-video-user-khung" ? "Tặng kèm gói 50 Video User" : "Trong " + esc(b.ten))}</span></div>`).join("")}</div>
      <div class="vp-bo-nut">${nutQr}${nutKc}</div></div>`;
    }).join("");
    el.querySelectorAll(".vp-mua-bo").forEach(nut => nut.onclick = e => {
      const b = dsBo()[Number(nut.dataset.bo)], p = spBo[b.goi];
      p ? muaGoi(p, e.currentTarget) : (doTabKho("cua-hang"), napCuaHang());
    });
    el.querySelectorAll(".vp-mua-bo-kc").forEach(nut => nut.onclick = () => traKcBo(spBo[dsBo()[Number(nut.dataset.bo)].goi], nut));
  }
  async function moNapKcVp(chu) {
    if (await window.hoiDialog?.(chu, "Nạp KC")) window.GumballZKc?.openTopUp();
  }
  async function traKcBo(p, nut) {
    if (!p?.kc) return;
    // Cửa hàng hiệu ứng hiện chưa khả dụng (app không còn tài khoản đám mây
    // để mua/trả KC) — báo rõ thay vì gọi đường API đã gỡ.
    return thongBao("Cửa hàng hiệu ứng hiện chưa khả dụng — cần tài khoản GumballZ (sẽ trở lại sau).", "loi");
    if (viKcVp && viKcVp.soDu < p.kc) return moNapKcVp(`Ví còn ${soVn(viKcVp.soDu)} KC, ${p.title} cần ${soVn(p.kc)} KC. Nạp thêm KC?`);
    const dongY = await window.hoiDialog?.(`Trả ${soVn(p.kc)} KC cho ${p.title}?${viKcVp ? ` Ví còn ${soVn(viKcVp.soDu)} KC.` : ""}`, "Trả KC");
    if (!dongY) return;
    nut.disabled = true;
    const maGiaoDich = crypto.randomUUID ? crypto.randomUUID() : `gd-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const r = await fetch("/api/cloud/cua-hang/mua-kc", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: p.id, maGiaoDich }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    nut.disabled = false;
    if (r?.status === 402 || d.thieuKc) return moNapKcVp(`${d.error || "Ví không đủ KC."} Nạp thêm KC?`);
    if (!r?.ok) return thongBao(d.error || "Không trả được bằng KC.", "loi");
    if (typeof d.soDu === "number" && window.GumballZKc?.account) window.GumballZKc.updateWallet({ soDu: d.soDu }, window.GumballZKc.account);
    else window.GumballZKc?.refreshWallet?.();
    await napCuaHang();
    thongBao(d.daMua ? "Tài khoản đã có bộ khung này." : `Đã mở ${p.title} (trả ${soVn(d.kc ?? p.kc)} KC).`);
  }
  async function napCuaHang() {
    if (!chEl) return;
    nutTai.clear();
    // Cửa hàng video User cần tài khoản đám mây để xem/mua — app không còn
    // tài khoản đám mây nữa nên cửa hàng hiện chưa khả dụng.
    return chuCh("Cửa hàng video User hiện chưa khả dụng — cần tài khoản GumballZ (sẽ trở lại sau).");
  }
  // Bộ khung thuần (không có video — mua là mở khoá khung, không cần tải).
  const BO_KHUNG_MOI = "web:bo-20-khung-de-thuong";
  function veThe(p) {
    if (p.id === BO_KHUNG_MOI) return veTheBoKhung(p);
    const laCombo = p.goi || p.loai === "combo";
    const the = document.createElement("div");
    the.className = `video-card group relative overflow-hidden rounded-lg border${laCombo ? " col-span-2 row-span-2 the-combo" : ""}`;
    the.style.borderColor = laCombo ? "var(--line-accent)" : "var(--line)";
    const khung = document.createElement("div");
    khung.className = "store-thumb relative";
    const viTri = { tren: "top", giua: "center", duoi: "bottom" }[p.viTriCat] || "center";
    if (p.anh) {
      const anh = Object.assign(document.createElement("img"), { src: p.anh, alt: "", loading: "lazy", draggable: false });
      anh.className = "h-full w-full object-cover";
      anh.style.objectPosition = `center ${viTri}`;
      anh.onerror = () => anh.remove();
      khung.append(anh);
    }
    if (p.videoXemTruoc) {
      const v = Object.assign(document.createElement("video"), { muted: true, loop: true, playsInline: true, preload: "none" });
      v.className = "absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity";
      v.style.objectPosition = `center ${viTri}`;
      khung.append(v);
      // Chỉ tải clip khi trỏ vào — kho mở trong lúc đang live.
      the.addEventListener("mouseenter", () => {
        if (!v.src) v.src = p.videoXemTruoc;
        v.play().then(() => (v.style.opacity = "1")).catch(() => {});
      });
      the.addEventListener("mouseleave", () => {
        v.pause();
        v.style.opacity = "0";
      });
    }
    const gocTrai = document.createElement("div");
    gocTrai.className = "pointer-events-none absolute left-1 top-1 flex flex-col items-start gap-1";
    gocTrai.style.zIndex = "4";
    const trangThai = (p.daCo && "Đã có") || (p.daMua && !p.mienPhi && "Đã mua") || (p.mienPhi && "Miễn phí") || null;
    if (trangThai) {
      const n = document.createElement("span");
      n.className = "rounded px-1 py-0.5 text-[10px] font-semibold leading-none";
      n.textContent = trangThai;
      const xanh = trangThai !== "Miễn phí";
      n.style.background = xanh ? "rgba(22, 163, 74, .92)" : "rgba(15, 23, 42, .78)";
      n.style.color = xanh ? "#fff" : "#e2e8f0";
      gocTrai.append(n);
    }
    if (p.nhan && !p.daCo) {
      const dan = document.createElement("span");
      dan.className = "nhan-dan";
      dan.innerHTML = `<span aria-hidden="true">🔥</span>`;
      dan.append(document.createTextNode(String(p.nhan)));
      gocTrai.append(dan);
    }
    khung.append(gocTrai);
    const ten = document.createElement("p");
    ten.className = `truncate px-1.5 pt-1 ${laCombo ? "text-[13px] font-bold" : "text-[11px] font-medium"}`;
    ten.style.color = "var(--ink)";
    ten.textContent = p.title;
    if (p.id === "web:bo-50-video-user-khung") ten.textContent = "50 Video User + 8 khung cao cấp";
    // Bộ đi theo gói Tính năng nâng cao (19-10-2026): không bán lẻ.
    if (p.tinhNang) {
      the.append(khung, ten);
      const dong = document.createElement("p");
      dong.className = `truncate px-1.5 pb-1 leading-tight ${laCombo ? "text-[13px]" : "text-[11px]"}`;
      dong.innerHTML = `<span class="font-bold" style="color: var(--accent)">${p.daMua ? "Đã mở trong gói" : "Trong gói Tính năng nâng cao"}</span>`;
      the.append(dong);
      if (p.daCo) return the;
      const nutG = document.createElement("button");
      nutG.type = "button";
      nutG.className = "absolute inset-x-1 bottom-1 rounded px-1 py-1 text-[10px] font-semibold leading-none opacity-0 transition-opacity group-hover:opacity-100";
      nutG.style.cssText = "background: var(--accent); color: #fff; z-index: 4";
      nutG.textContent = p.daMua ? "Tải cả bộ" : "Dùng thử / Mua gói";
      nutG.addEventListener("click", (e) => {
        e.stopPropagation();
        if (p.daMua) taiVe(p, nutG);
        else window.GumballZNangCao?.moMua();
      });
      if (p.daMua) nutTai.set(p.id, nutG);
      khung.append(nutG);
      return the;
    }
    ten.title = p.description ? `${p.title} — ${p.description}` : p.title;
    const gia = document.createElement("p");
    gia.className = `flex items-baseline gap-1 truncate px-1.5 pb-1 leading-tight ${laCombo ? "text-[13px]" : "text-[11px]"}`;
    gia.innerHTML = p.mienPhi
      ? `<span class="font-bold" style="color: var(--ok)">Miễn phí</span>`
      : `<span class="font-bold" style="color: var(--accent)">${doTien(p.gia)}</span>${p.giaGoc > p.gia ? `<span class="line-through" style="color: var(--ink-muted)">${doTien(p.giaGoc)}</span>` : ""}`;
    the.append(khung, ten, gia);
    if (p.daCo) return the;
    const nut = document.createElement("button");
    nut.type = "button";
    nut.className = "absolute inset-x-1 bottom-1 rounded px-1 py-1 text-[10px] font-semibold leading-none opacity-0 transition-opacity group-hover:opacity-100";
    nut.style.cssText = "background: var(--accent); color: #fff; z-index: 4";
    if (p.mienPhi || p.daMua) {
      nut.textContent = laCombo ? "Tải cả bộ" : "Tải về";
      nut.addEventListener("click", (e) => {
        e.stopPropagation();
        taiVe(p, nut);
      });
      nutTai.set(p.id, nut);
    } else {
      nut.textContent = "Mua";
      nut.addEventListener("click", e => {e.stopPropagation();muaGoi(p,nut);});
    }
    khung.append(nut);
    return the;
  }
  // Thẻ Bộ 20 khung Dễ thương: to như gói 8 khung, viền sáng + nhãn NEW, chỉ bán bằng KC
  // (giá KC + dòng tiết kiệm). Rê chuột: lưới 10 khung một lúc, tự lướt sang 10 khung tiếp.
  const KHUNG_DE_THUONG = Object.keys(TEN_KHUNG).filter((k) => /^(2[5-9]|3\d|4[0-4])_/.test(k));
  function veTheBoKhung(p) {
    const the = document.createElement("div");
    the.className = "video-card the-combo the-moi group relative col-span-2 row-span-2 overflow-hidden rounded-lg border";
    const khung = document.createElement("div");
    khung.className = "store-thumb relative";
    if (p.anh) {
      const anh = Object.assign(document.createElement("img"), { src: p.anh, alt: "", loading: "lazy", draggable: false });
      anh.className = "h-full w-full object-cover";
      anh.onerror = () => anh.remove();
      khung.append(anh);
    }
    // Lưới xem trước: các trang 10 khung (2 cột × 5 dòng) xếp ngang, trượt sang trái.
    const ds = (dsBo().find((b) => b.goi === p.id)?.khung || KHUNG_DE_THUONG).slice(0, 40);
    const trang = [];
    for (let i = 0; i < ds.length; i += 10) trang.push(ds.slice(i, i + 10));
    const xem = document.createElement("div");
    xem.className = "vp-xem-bo";
    xem.innerHTML = `<div class="vp-xem-bo-ray">${trang
      .map((t) => `<div class="vp-xem-bo-trang">${t.map((k) => `<img src="/vao-phong/anh-khung/${esc(k)}.jpg?v=20261025-de-thuong2" alt="" draggable="false" title="${esc(tenKhung(k))}"/>`).join("")}</div>`)
      .join("")}</div><div class="vp-xem-bo-cham">${trang.map((_, i) => `<i${i ? "" : ' class="on"'}></i>`).join("")}</div>`;
    khung.append(xem);
    const ray = xem.firstElementChild, cham = [...xem.lastElementChild.children];
    let so = 0, hen = null;
    const toi = (n) => {
      so = n % trang.length;
      ray.style.transform = `translateX(-${so * 100}%)`;
      cham.forEach((c, i) => c.classList.toggle("on", i === so));
    };
    the.addEventListener("mouseenter", () => {
      xem.classList.add("hien");
      clearInterval(hen);
      if (trang.length > 1) hen = setInterval(() => toi(so + 1), 2600);
    });
    the.addEventListener("mouseleave", () => {
      xem.classList.remove("hien");
      clearInterval(hen);
      toi(0);
    });
    const goc = document.createElement("div");
    goc.className = "pointer-events-none absolute left-1 top-1 flex flex-col items-start gap-1";
    goc.style.zIndex = "6";
    goc.innerHTML = p.daMua
      ? `<span class="rounded px-1 py-0.5 text-[10px] font-semibold leading-none" style="background:rgba(22,163,74,.92);color:#fff">Đã mua</span>`
      : `<span class="nhan-moi">NEW</span>`;
    khung.append(goc);
    const ten = document.createElement("p");
    ten.className = "truncate px-1.5 pt-1 text-[13px] font-bold";
    ten.style.color = "var(--ink)";
    ten.textContent = "Bộ 20 khung Dễ thương";
    ten.title = p.description || p.title;
    const gia = document.createElement("div");
    gia.className = "px-1.5 leading-tight";
    gia.innerHTML = p.kc
      ? `<p class="flex flex-wrap items-baseline gap-x-1.5 text-[13px]"><span class="vp-the-kc-gia">${soVn(p.kc)} KC</span><s style="color: var(--ink-muted)">${soVn(p.kcGoc)} KC</s><span class="vp-kc-giam">−${p.kcGiam}%</span></p>
         <p class="vp-tiet-kiem">Tiết kiệm ${doTien(tietKiem(p))} so với giá ${doTien(p.gia)}</p>`
      : `<p class="text-[13px] font-bold" style="color: var(--accent)">${doTien(p.gia)}</p>`;
    const hang = document.createElement("div");
    hang.className = "vp-the-nut";
    if (p.daMua) {
      hang.innerHTML = `<button type="button" class="btn btn-ghost btn-sm">Đã mở khoá · xem 20 khung</button>`;
      hang.firstElementChild.onclick = () => doTabKho("khung");
    } else if (p.kc) {
      const kc = Object.assign(document.createElement("button"), { type: "button", className: "btn btn-primary btn-sm vp-mua-bo-kc" });
      kc.innerHTML = `Mua bằng ${soVn(p.kc)} KC`;
      kc.onclick = (e) => { e.stopPropagation(); traKcBo(p, kc); };
      hang.append(kc);
    } else {
      const qr = Object.assign(document.createElement("button"), { type: "button", className: "btn btn-primary btn-sm", textContent: "Mua" });
      qr.onclick = (e) => { e.stopPropagation(); muaGoi(p, qr); };
      hang.append(qr);
    }
    the.append(khung, ten, gia, hang);
    return the;
  }
  let phienMuaVp = null;
  const hopMuaVp = document.createElement("dialog");hopMuaVp.className = "vp-shop-mua";
  hopMuaVp.innerHTML = `<button type="button" class="btn btn-ghost" data-dong>Đóng</button><h3></h3><p data-gia></p><img data-qr alt="QR thanh toán"/><p data-ngan-hang></p><p>Nội dung chuyển khoản: <strong data-ma></strong></p><p data-bao></p><button type="button" class="btn btn-primary" data-kiem-tra>Kiểm tra thanh toán</button>`;
  document.body.append(hopMuaVp);
  const dongMuaVp = () => {if(phienMuaVp)clearInterval(phienMuaVp.nhip);phienMuaVp=null;hopMuaVp.close();};
  hopMuaVp.querySelector("[data-dong]").onclick=dongMuaVp;
  hopMuaVp.addEventListener("cancel",dongMuaVp);
  async function kiemTraMuaVp() {
    const phien=phienMuaVp;if(!phien||phien.dangHoi)return;
    if(phien.hetHan && Date.now()>phien.hetHan){clearInterval(phien.nhip);hopMuaVp.querySelector("[data-bao]").textContent="Đơn đã hết hạn. Đóng và bấm Mua lại.";return;}
    phien.dangHoi=true;
    try {
      const r=await fetch(`/api/cloud/cua-hang/don/${encodeURIComponent(phien.don.orderCode)}`),don=await r.json();
      if(phien!==phienMuaVp)return;
      if(!r.ok)throw Error(don.error||"Không kiểm tra được thanh toán.");
      if(don.status==="PAID"){
        const p=phien.p;dongMuaVp();await napCuaHang();
        thongBao("Đã nhận thanh toán. Bộ khung đã mở khóa; đang tải video.");
        const nut=nutTai.get(p.id);if(nut)await taiVe(p,nut);
      } else if(don.status!=="PENDING") {clearInterval(phien.nhip);hopMuaVp.querySelector("[data-bao]").textContent=`Trạng thái đơn: ${don.status}.`;}
    } catch(e){if(phien===phienMuaVp)hopMuaVp.querySelector("[data-bao]").textContent=e.message;}
    finally{phien.dangHoi=false;}
  }
  hopMuaVp.querySelector("[data-kiem-tra]").onclick=kiemTraMuaVp;
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)kiemTraMuaVp();});
  async function muaGoi(p,nut) {
    // Cửa hàng hiệu ứng hiện chưa khả dụng (app không còn tài khoản đám mây
    // để tạo đơn/mua) — báo rõ thay vì gọi đường API đã gỡ.
    nut.disabled=false;
    return thongBao("Cửa hàng hiệu ứng hiện chưa khả dụng — cần tài khoản GumballZ (sẽ trở lại sau).", "loi");
  }
  async function taiVe(p, nut) {
    nut.disabled = true;
    nut.textContent = "Đang tải…";
    const r = await fetch("/api/cloud/cua-hang/tai-ve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: p.id }),
    }).catch(() => null);
    const kq = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) {
      nut.disabled = false;
      nut.textContent = "Tải về";
      return thongBao(kq.error || "Tải không được, thử lại sau.", "loi");
    }
    const moi = kq.goi ? kq.videos?.length || 0 : kq.daCoSan ? 0 : 1;
    const lai = kq.goi ? kq.dungLai?.length || 0 : kq.daCoSan ? 1 : 0;
    thongBao(moi ? `Đã thêm ${moi} video của “${p.title}” vào Kho của tôi.` : `Kho đã có đủ ${lai} video của “${p.title}”.`);
    await napCuaHang();
    doTabKho("may");
  }
  if (typeof io === "function") {
    socket.on("cua-hang-tai", ({ id, bytes, total, done }) => {
      const nut = nutTai.get(id);
      if (!nut || done) return;
      nut.textContent = total ? `Đang tải ${Math.floor((bytes / total) * 100)}%` : `Đang tải ${(bytes / 1048576).toFixed(1)}MB`;
    });
  }
  $("vp-ch-tai-lai")?.addEventListener("click", napCuaHang);
  napCuaHang();

  // Khung xem trước: luật đang mở là mẫu tĩnh; kéo thả trên khung -> lưu.
  const iframeVp = () => document.getElementById("preview-vp");
  // Mở thẻ nào (luật user, Top, bậc lên cấp) là khung xem trước bày ngay thẻ
  // đó; bậc lên cấp kèm lượt mẫu (tên, cấp, ảnh chủ phòng) lấy từ bàn thử.
  let luotMauTc = () => null;
  function baoMau() {
    iframeVp()?.contentWindow?.postMessage({ loai: "gumballz-vp-mau", id: moRong, mau: luotMauTc() }, location.origin);
  }
  iframeVp()?.addEventListener("load", baoMau);
  addEventListener("message", (e) => {
    if (e.origin !== location.origin || e.source !== iframeVp()?.contentWindow) return;
    if (e.data?.loai === "gumballz-vp-sua" && e.data.thay && typeof e.data.thay === "object") luu(e.data.thay);
  });
  $("vp-hop-video-dong").addEventListener("click", () => dongLop($("vp-hop-video")));
  for (const el of [$("vp-hop-khung"), $("vp-hop-video")]) el.addEventListener("click", (e) => e.target === el && dongLop(el));
  addEventListener("keydown", (e) => e.key === "Escape" && [$("vp-hop-khung"), $("vp-hop-video")].forEach(dongLop));

  // ---------- Vẽ ----------
  function veTatCa() {
    const c = cfg();
    if (!c) return;
    $("vp-bat").checked = c.bat;
    if (document.activeElement !== $("vp-cho-lai")) $("vp-cho-lai").value = c.choLaiPhut;
    $("vp-tim-doi").checked = c.hienTimDoi !== false;
    $("vp-du-phong").checked = c.chaoDuPhong !== false;
    if ($("vp-doc-studio")) $("vp-doc-studio").checked = c.docStudio !== false;
    $("vp-cach-studio")?.querySelectorAll("[data-cach]").forEach((b) => b.classList.toggle("dang-chon", b.dataset.cach === (c.cachDocStudio || "ocr")));
    if ($("vp-ho-ve")) $("vp-ho-ve").checked = c.hienHoVe !== false;
    if ($("vp-super-fan")) $("vp-super-fan").checked = c.hienSuperFan !== false;
    $("vp-che-do").querySelectorAll("[data-che-do]").forEach((b) => b.classList.toggle("dang-chon", b.dataset.cheDo === c.cheDoVideo));
    for (const [id, gt, donVi] of [
      ["vp-mo", c.vienMo, "%"],
    ]) {
      if (document.activeElement !== $(id)) $(id).value = gt;
      $(`${id}-so`).textContent = `${gt}${donVi}`;
    }
    if (moRong === "__cuoi") {
      moRong = c.quyTac.at(-1)?.id || null;
      baoMau();
    }
    const tc = c.thangCap || {};
    if ($("tc-bat")) $("tc-bat").checked = tc.bat !== false;
    if ($("tc-uu-tien")) $("tc-uu-tien").checked = tc.uuTien !== false;
    if ($("tc-am")) $("tc-am").checked = tc.amThanh !== false;
    if ($("tc-ten-doi") && document.activeElement !== $("tc-ten-doi")) $("tc-ten-doi").value = tc.tenDoi || "";
    if ($("tc-chu-phong")) $("tc-chu-phong").checked = tc.hienChuPhong !== false;
    $("tc-tim-doi-the")?.classList.toggle("tat", tc.bat === false);
    veKho();
    if (!keoAm) veLuat();
    veCuaHangKhung();
  }

  // ---------- Kỳ tính Top 1–4 + bảng Top 4 hiện tại (18-10-2026) ----------
  function veTopXu(t) {
    const el = $("vp-top-ky");
    if (!el || !t) return;
    el.querySelectorAll("[data-ky]").forEach((b) => b.classList.toggle("dang-chon", b.dataset.ky === (cfg()?.kyTop || "tuan")));
    $("vp-top-nhan").textContent = t.nhan ? `Đang tính: ${t.nhan}` : "";
    const ds = Array.isArray(t.ds) ? t.ds : [];
    $("vp-top-ds").innerHTML = ds.length
      ? ds.map((n, i) => `<li><span class="vp-top-hang">TOP ${i + 1}</span><b>${esc(n.ten || (n.id ? "@" + n.id : "Ai đó"))}</b><span class="vp-top-xu">${soXu(n.xu)} xu</span></li>`).join("")
      : `<li class="vp-top-trong">Chưa ai thả quà trong kỳ này.</li>`;
  }
  $("vp-top-ky")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ky]");
    if (b) luu({ kyTop: b.dataset.ky });
  });
  socket.on("vao-phong-top-xu", veTopXu);

  window.GumballZVaoPhongState = () => st;
  socket.on("vao-phong", (s) => {
    st = s;
    veTopXu(s?.topXu);
    veTatCa();
    veGanDay(s?.ganDay);
    dispatchEvent(new Event("vao-phong-ve"));
    window.appReady?.();
  });
  // ---------- Chạy thử vào phòng (ô dưới khung xem trước) ----------
  const baoThu = (chu, loi = false) => {
    const el = $("vp-thu-bao");
    if (!el) return;
    el.textContent = chu;
    el.classList.toggle("loi", loi);
    el.hidden = false;
    clearTimeout(baoThu.hen);
    baoThu.hen = setTimeout(() => (el.hidden = true), 4500);
  };
  $("vp-thu-chay")?.addEventListener("click", async () => {
    const body = {
      ten: $("vp-thu-ten").value,
      id: $("vp-thu-id").value,
      capTang: Number($("vp-thu-cap").value) || 0,
      capTimDoi: Number($("vp-thu-tim").value) || 0,
      hoVe: Boolean($("vp-thu-ho-ve")?.checked),
      superFan: Boolean($("vp-thu-super-fan")?.checked),
      hangTop: Number($("vp-thu-top")?.value) || 0,
      xu: Number($("vp-thu-xu")?.value) || 0,
    };
    const res = await fetch("/api/vao-phong/gia-lap", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = res ? await res.json().catch(() => null) : null;
    if (!d) return baoThu("Không chạy thử được — mất kết nối tới app.", true);
    if (!cfg()?.bat) return baoThu("Hiệu ứng vào phòng đang TẮT — bật ở đầu mục để thấy trên OBS.", true);
    if (!d.luat) return baoThu(`Không luật nào khớp: cấp ${body.capTang}, tim đội ${body.capTimDoi}${body.id ? `, @${body.id}` : ""}.`, true);
    baoThu(d.luot ? `Khớp luật “${d.luat}” — đang diễn trên lớp phủ Vào phòng.` : `Khớp luật “${d.luat}” nhưng KHÔNG hiện được: ${d.khongHien || "luật chưa có khung / video"}.`, !d.luot);
  });
  $("vp-thu")?.addEventListener("keydown", (e) => e.key === "Enter" && $("vp-thu-chay").click());

  // Cho trang Tính năng nâng cao (công tắc dòng con ở thanh bên).
  window.VaoPhongAdmin = { bat: () => cfg()?.bat, luu };

  // ---------- Người vừa vào phòng ----------
  function veGanDay(ds) {
    const el = $("vp-gan-day");
    if (!Array.isArray(ds) || !ds.length) return;
    el.innerHTML = ds
      .map(
        (n) => `<button type="button" class="vp-gd-dong" data-id="${esc(n.id)}" title="Bấm để chép @${esc(n.id)}">
        <span class="gio">${new Date(n.luc).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
        <span class="ai"><b>${esc(n.ten)}</b> <small>@${esc(n.id)}</small></span>
        <span class="cap">${n.lenCap ? `🎉 Lên cấp tim đội ${esc(n.lenCap)} · ` : ""}Cấp ${n.capTang || "?"} · Tim đội ${n.capTimDoi || "—"}${n.diemTimDoi ? ` · ${new Intl.NumberFormat("vi-VN").format(n.diemTimDoi)} điểm` : ""}${n.hoVe ? " · Hộ vệ" : ""}${n.superFan ? " · Super Fan" : ""}${n.anDanh ? " · 🕶 ẩn danh (TikTok giấu @ID và cấp)" : ""}${n.hangTop ? ` · Top ${n.hangTop}` : ""}${n.xu ? ` · ${soXu(n.xu)} xu` : ""}</span>
        <span class="luat${n.luat ? (n.khongHien ? " loi" : " co") : ""}">${n.luat ? esc(n.luat) + (n.khongHien ? ` — KHÔNG HIỆN: ${esc(n.khongHien)}` : "") : "không luật nào"}${n.nguon === "studio" ? ` <i title="TikTok chỉ báo người này cho LIVE Studio — app đọc dòng joined trên màn hình Studio">· đọc từ LIVE Studio</i>` : n.nguon === "danh-sach" ? ` <i title="TikTok không gửi tin vào phòng cho người này — app thấy tên họ mới hiện trong danh sách người xem">· thấy trong danh sách người xem</i>` : n.nguon ? ` <i title="TikTok không gửi tin vào phòng cho người này — app tự đoán">· ${n.nguon === "online" ? "đoán: vào lại (danh sách online)" : "đoán: lần tương tác đầu"}</i>` : ""}${n.daChaoDoan ? ` <i class="trung" title="TikTok gửi tin vào phòng ngay sau lượt app đoán — không chào lần hai">· đã chào lúc đoán</i>` : ""}</span></button>`
      )
      .join("");
  }
  $("vp-gan-day").addEventListener("click", async (e) => {
    const d = e.target.closest(".vp-gd-dong");
    if (!d?.dataset.id) return;
    try {
      await navigator.clipboard.writeText(d.dataset.id);
      thongBao(`Đã chép @${d.dataset.id}`, "xong");
    } catch {}
  });
  socket.on("vao-phong-gan-day", veGanDay);
  // Đọc màn hình TikTok LIVE Studio (30-11-2026) — trạng thái dưới công tắc.
  socket.on("vao-phong-studio", (tt) => {
    const el = $("vp-studio-trang-thai");
    if (!el) return;
    const chu = {
      "dang-doc": "✅ Đang đọc ô LIVE chat của TikTok LIVE Studio.",
      "khong-thay-studio": "⚠ Không thấy cửa sổ TikTok LIVE Studio (chưa mở / đang thu nhỏ).",
      "khong-co-ocr": "⚠ Windows trên máy này không có bộ đọc chữ (OCR) — không đọc được LIVE Studio.",
    }[tt];
    el.hidden = !chu;
    el.textContent = chu || "";
    el.classList.toggle("loi", tt !== "dang-doc");
  });
  // Đọc gói mạng LIVE Studio (01-12-2026) — trạng thái dưới "Cách đọc TikTok LIVE Studio".
  socket.on("vao-phong-studio-goi", (tt) => {
    const el = $("vp-studio-goi-trang-thai");
    if (!el) return;
    const chu = {
      "dang-doc": "✅ Đang đọc gói mạng của TikTok LIVE Studio.",
      "da-noi": "✅ Đã nối TikTok LIVE Studio — chờ tin của phòng đang live. Nên mở app + bấm Kết nối TRƯỚC khi bấm Phát trên Studio (kênh tin đã mở trước lúc app nối thì phải đợi Studio tự nối lại).",
      "cho-studio": "⚠ Chưa nối được LIVE Studio. Tắt hẳn LIVE Studio (cả dưới khay) rồi mở lại.",
    }[tt];
    el.hidden = !chu;
    el.textContent = chu || "";
    el.classList.toggle("loi", tt === "cho-studio");
  });
  // Danh sách người xem đầy đủ (30-11-2026): có thì người TikTok không báo vào phòng vẫn được chào ngay.
  socket.on("vao-phong-danh-sach", (tt) => {
    const el = $("vp-ds-trang-thai");
    if (!el) return;
    const chu = {
      "dang-dung": "✅ Đang đọc danh sách người xem đầy đủ — ai TikTok không báo vào phòng vẫn được chào sau vài giây.",
      "chua-dang-nhap": "⚠ Chrome đọc tin chưa đăng nhập TikTok nên không đọc được danh sách người xem — app chỉ đoán được người TikTok không báo vào phòng (có thể chậm). Đăng nhập ở trang Kết nối.",
    }[tt];
    el.hidden = !chu;
    el.textContent = chu || "";
    el.classList.toggle("loi", tt === "chua-dang-nhap");
  });

  // ---------- Tính năng Tim đội: Chúc mừng lên cấp (24-10-2026) ----------
  // Tuỳ chọn chung lưu ở config.thangCap. Sáu thẻ bậc là luật lc1…lc6 — vẽ ở
  // veLuat() vào #vp-len-cap, dùng chung mọi nút của thẻ luật. Bàn thử và nút
  // "Thử Lv.x ➔ y" đi qua server (POST /api/vao-phong/len-cap/gia-lap) nên chạy
  // đúng hàng đợi + ưu tiên của lớp phủ, kèm video của bậc — như trên OBS.
  const theThangCap = $("tc-tim-doi-the");
  if (theThangCap) {
    const luuTc = (thay) => luu({ thangCap: { ...(cfg()?.thangCap || {}), ...thay } });
    $("tc-bat")?.addEventListener("change", (e) => luuTc({ bat: e.target.checked }));
    $("tc-uu-tien")?.addEventListener("change", (e) => luuTc({ uuTien: e.target.checked }));
    $("tc-am")?.addEventListener("change", (e) => luuTc({ amThanh: e.target.checked }));
    $("tc-ten-doi")?.addEventListener("change", (e) => luuTc({ tenDoi: e.target.value }));
    $("tc-chu-phong")?.addEventListener("change", (e) => luuTc({ hienChuPhong: e.target.checked }));

    // Bàn thử chỉ nhập CẤP HIỆN TẠI (24-10-2026): cấp mới luôn là cấp liền kề.
    // Cấp hiện tại = 0: thả tim đội đầu tiên ➔ màn "Gia nhập" kết hợp 2 avatar.
    const capThu = () => {
      const gt = $("tc-thu-cu").value;
      const so = gt === "" ? NaN : Math.floor(Number(gt));
      const cu = Math.max(0, Math.min(99, Number.isFinite(so) ? so : 19));
      return { capCu: cu, capMoi: cu + 1 };
    };
    const veCapThu = () => ($("tc-thu-len").textContent = capThu().capCu === 0 ? "➔ Gia nhập · Cấp 1" : `➔ Cấp ${capThu().capMoi}`);
    $("tc-thu-cu")?.addEventListener("input", () => {
      veCapThu();
      if (dangChinh) guiChinh();
      else if (/^lc\d$/.test(moRong || "")) baoMau();
    });

    // Lượt mẫu cho băng rôn đứng yên khi chỉnh chỗ & cỡ: lấy từ bàn thử.
    luotMauTc = () => (/^lc\d$/.test(moRong || "") ? luotMau() : null);
    const luotMau = () => ({
      ten: $("tc-thu-ten").value || "Tên người xem",
      tenDoi: $("tc-thu-doi").value || cfg()?.thangCap?.tenDoi || "Tim Đội",
      ...capThu(),
      chuPhong: cfg()?.thangCap?.hienChuPhong !== false ? st?.chuPhong?.avatar || "/vao-phong/avt-mau.png" : null,
    });
    // Chỉnh chỗ & cỡ băng rôn (24-10-2026, chủ: bỏ nút "Chỉnh trên khung xem
    // trước"): đang ở nhóm Tim đội là khung xem trước (?chinh=1) bày sẵn băng rôn
    // tĩnh + khung kéo 8 tay nắm — bấm vào kéo thẳng; thả chuột là nó báo
    // "gumballz-vp-sua" → luu() như khung tên. Rời nhóm thì cất.
    let dangChinh = false;
    const guiChinh = () => iframeVp()?.contentWindow?.postMessage({ loai: "gumballz-tc-sua", bat: dangChinh, mau: luotMau() }, location.origin);
    const datChinh = (bat) => {
      dangChinh = bat;
      guiChinh();
    };
    const theoNhom = () => datChinh(window.GumballZVaoPhongNhomHienTai?.() === "tim-doi");
    addEventListener("vp-nhom-doi", theoNhom);
    $("tc-vi-tri-goc")?.addEventListener("click", () => luuTc({ x: null, cach: null, co: null }));
    // Khung xem trước nạp lại: gửi lại trạng thái (trang mới chưa biết gì).
    iframeVp()?.addEventListener("load", () => setTimeout(theoNhom, 300));
    theoNhom();

    const baoTc = (chu, loi = false) => {
      const el = $("tc-thu-bao");
      if (!el) return;
      el.textContent = chu;
      el.classList.toggle("loi", loi);
    };
    const phatThuThangCap = async (capCuGoiY) => {
      if (capCuGoiY != null) $("tc-thu-cu").value = String(capCuGoiY);
      veCapThu();
      const { capCu, capMoi } = capThu();
      // Ô đang thử sáng lên: cấp 0 ➔ ô Gia nhập (bac-0), còn lại theo bậc của cấp mới.
      const bacThu = capCu === 0 ? 0 : Math.min(6, Math.floor(capMoi / 10) + 1);
      theThangCap.querySelectorAll(".tc-admin-o").forEach((o) => o.classList.toggle("dang-chon", bacThu === Number(o.className.match(/bac-(\d)/)?.[1])));
      const body = {
        ten: $("tc-thu-ten").value,
        tenDoi: $("tc-thu-doi").value,
        capCu,
        capMoi,
        diem: Math.max(0, Number($("tc-thu-diem").value) || 0),
        // Màn gia nhập: tên chủ phòng trên khung vinh danh (trống = tên tim đội / mặc định).
        tenChuPhong: $("tc-thu-chu")?.value || "",
      };
      const res = await fetch("/api/vao-phong/len-cap/gia-lap", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
      const d = res?.ok ? await res.json().catch(() => null) : null;
      if (!d?.luot) return baoTc(d?.loi || "Không chạy thử được — mất kết nối tới app.", true);
      baoTc(
        d.khoa
          ? `Đang diễn thử “${d.luat}” — gói chưa mở nên live thật chưa hiện.`
          : d.tat
            ? `Đang diễn thử “${d.luat}” — ${cfg()?.thangCap?.bat === false ? "tính năng" : "bậc này"} đang TẮT nên live thật không hiện.`
            : capCu === 0
              ? "💖 Đang diễn màn Gia nhập Tim Đội (Lv.0 ➔ Lv.1) — 2 avatar kết hợp thành Trái Tim Đội."
              : `Đang diễn “${d.luat}”${d.luot.video ? " + video" : ""}.`,
        Boolean(d.tat || d.khoa)
      );
    };

    // Ô bậc: nút ▶ = diễn thử; công tắc = bật / tắt bậc; ✎ hay bấm vào ô = mở
    // phần sửa của bậc đó ngay dưới lưới + khung xem trước bày bậc đó.
    theThangCap.addEventListener("click", (e) => {
      if (e.target.closest("label, input")) return;
      const o = e.target.closest(".tc-admin-o");
      if (!o?.dataset.id) return;
      const id = o.dataset.id;
      const q = dsLuat().find((x) => x.id === id);
      const capGoc = () => (q.tu === 0 ? 0 : q.tu === 1 ? 4 : (q.tu - 1) * 10 - 1); // ngay trước mốc đột phá; ô Gia nhập = 0
      if (e.target.closest("[data-lc-sua]")) {
        moRong = moRong === id ? null : id;
        if (moRong && q) {
          $("tc-thu-cu").value = String(capGoc());
          veCapThu();
        }
        baoMau();
        veLuat();
        if (dangChinh) guiChinh();
        if (moRong) lenCapEl?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        return;
      }
      if (e.target.closest("[data-lc-thu]")) return q && phatThuThangCap(capGoc());
      // Bấm vào ô (24-10-2026, chủ): mở phần sửa của bậc đó VÀ phát ngay —
      // cắt ngang lượt thử đang diễn, không chờ hết.
      if (!q) return;
      if (moRong !== id) {
        moRong = id;
        baoMau();
        veLuat();
      }
      phatThuThangCap(capGoc());
      if (dangChinh) guiChinh();
    });
    theThangCap.addEventListener("change", (e) => {
      const id = e.target.dataset?.lcBat;
      if (id) suaLuat(id, { bat: e.target.checked });
    });
    $("tc-thu-phat")?.addEventListener("click", () => phatThuThangCap());
    // Dừng: cắt băng rôn đang diễn trên khung xem trước (hàng đợi đi tiếp).
    $("tc-thu-dung")?.addEventListener("click", () => iframeVp()?.contentWindow?.postMessage({ loai: "gumballz-tc-tim-doi", hanhDong: "dung" }, location.origin));

    // Trạng thái từ server: ảnh chủ phòng + chữ chỗ / cỡ.
    addEventListener("vao-phong-ve", () => {
      const cp = st?.chuPhong;
      const anh = $("tc-chu-phong-anh");
      anh.hidden = !cp?.avatar;
      if (cp?.avatar) anh.src = `/anh-ngoai?u=${encodeURIComponent(cp.avatar)}`;
      $("tc-chu-phong-chu").textContent = cp?.avatar
        ? `@${cp.id}`
        : cp?.id
          ? `@${cp.id} — chưa có ảnh, kết nối LIVE một lần để lấy`
          : "Chưa có @ID ở trang Kết nối";
      const tc = cfg()?.thangCap || {};
      $("tc-vi-tri-chu").textContent = tc.x == null && tc.cach == null && tc.co == null ? "Theo khung tên" : `Riêng · cỡ ${Math.round((tc.co ?? cfg()?.khungCo ?? 1) * 100)}%`;
      if (dangChinh) guiChinh();
    });
    veCapThu();
  }

  napThuVien().then(() => st && veLuat());
  fetch("/api/vao-phong")
    .then((r) => r.json())
    .then((s) => {
      if (!st) {
        st = s;
        veTatCa();
      }
    })
    .catch(() => {});
})();
