// Thiết kế hiệu ứng video User — màn "VIDEO CỦA TÔI" (tên màn "danh-sach", mục 5.2 bản thiết kế).
//
//   · GET /api/video          (route A, qua FX.vu.khoiTao — nhớ 60 giây): giá, giới hạn, ví, mẫu, chế độ thử
//   · GET /api/video/du-an    (route E): 30 dự án mới nhất
//   · Chưa đăng nhập → khối "Đăng nhập tài khoản HTS để tạo video" (FX.moDangNhap(() => lamMoi())).
//   · Thẻ ví (số dư, đang tạm giữ) + "＋ Tạo video" + "Nạp KC".
//   · Lưới thẻ 3:4: bìa (thiếu thì ✨), chip trạng thái, tên, "Tri Ân · {giayTong}s · Hình ảnh cao" (nhãn chất
//     lượng rút gọn, title thẻ dòng có nhãn đầy đủ — không hiện chữ 480p / 720p).
//     Bấm thẻ → di("du-an", {id}). Dự án NUA_MAN (Level 50 / badge — làm trên web): thẻ mờ "Mở trên web".
//   · Có dự án đang chạy → tự làm mới mỗi 5 giây (chỉ route E), dừng khi rời màn / cửa sổ ẩn.
//   · <details> "Bảng giá" từ gia + gioiHan, kèm dòng "Trình sửa, xuất file — Miễn phí".
//
// Chữ từ máy chủ (tên nhân vật, câu lỗi) vào DOM bằng textContent hoặc qua FX.thoat().
(() => {
  if (!window.FX?.videoUser || !FX.vu) {
    console.warn("[video-user] vu-danh-sach.js: thiếu FX.videoUser — vu-chung.js chưa nạp");
    return;
  }
  const { thoat } = FX;
  const vu = FX.vu;
  const CHU_KY_HOI = 5000; // ms — tự làm mới khi có dự án đang chạy
  const CHU_DANG_TAI = '<div class="vu-dang-tai"><span class="vu-quay to" aria-hidden="true"></span>Đang tải video của bạn…</div>';

  // ---------------- trạng thái màn (một bản duy nhất: mỗi lần mo() là một phiên mới) ----------------
  let el = null; // khung của màn (div.vu-man) — null khi màn đã đóng
  let phien = 0; // tăng mỗi lần mo() / dong() / đổi tài khoản: bỏ kết quả về muộn của phiên cũ
  let hen = null; // hẹn giờ hỏi vòng
  let dangTai = false;
  let khoiTaoD = null; // dữ liệu route A gần nhất
  let dsDuAn = []; // route E gần nhất
  const theNho = new Map(); // id → { el, khoa } — giữ nguyên thẻ không đổi để ảnh bìa không nháy khi làm mới
  let oTaoMoi = null; // ô "＋ Tạo video mới" đầu lưới

  const conMo = (p) => p === phien && !!el && el.isConnected;

  // GET "lặng": KHÔNG tự mở hộp đăng nhập / nạp KC (FX.api thì có) — để màn tự vẽ khối đăng nhập.
  async function layLang(url) {
    let r;
    try {
      r = await fetch(url, { cache: "no-store" });
    } catch {
      throw Object.assign(new Error("Không nối được máy chủ app."), { ma: "mang", status: 0 });
    }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.loi || d.thongBao || "Lỗi " + r.status), { ma: d.loi === "can-dang-nhap" ? d.loi : d.ma, duLieu: d, status: r.status });
    return d;
  }

  // Chưa đăng nhập theo trạng thái tài khoản giao diện đang biết (null = chưa biết → cứ hỏi máy chủ).
  function chacChuaDangNhap() {
    const t = FX.taiKhoan?.lay?.();
    return !!t && !t.dangNhap;
  }
  const laLoiDangNhap = (e) => e?.ma === "can-dang-nhap" || e?.duLieu?.loi === "can-dang-nhap" || e?.status === 401;
  const laLoiMang = (e) => e?.ma === "mang" || !!e?.duLieu?.mang || e?.status === 502 || e?.status === 504;

  // ---------------- tiện ích hiển thị ----------------
  function luc(iso) {
    const t = new Date(iso).getTime();
    if (!Number.isFinite(t)) return "";
    const giay = Math.max(0, (Date.now() - t) / 1000);
    if (giay < 60) return "vừa xong";
    if (giay < 3600) return `${Math.floor(giay / 60)} phút trước`;
    if (giay < 86400) return `${Math.floor(giay / 3600)} giờ trước`;
    if (giay < 7 * 86400) return `${Math.floor(giay / 86400)} ngày trước`;
    const d = new Date(t);
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  }
  const soNguyen = (n) => (n !== null && n !== "" && Number.isFinite(Number(n)) ? Number(n) : null);

  // Ví: ưu tiên bản tài khoản giao diện đang giữ (cập nhật ngay sau mỗi việc AI), thiếu thì route A.
  function viHienTai() {
    const tk = FX.taiKhoan?.lay?.()?.vi;
    const a = khoiTaoD?.vi;
    if (tk && typeof tk.soDu === "number") return { soDu: tk.soDu, dangGiu: typeof tk.dangGiu === "number" ? tk.dangGiu : a?.dangGiu || 0 };
    if (a && typeof a.soDu === "number") return { soDu: a.soDu, dangGiu: a.dangGiu || 0 };
    return null;
  }
  const coMau = () => Array.isArray(khoiTaoD?.mau) && khoiTaoD.mau.length > 0;
  const chuaCoMau = () => !!khoiTaoD && !coMau();

  // ---------------- khung màn ----------------
  function dungKhung() {
    el.innerHTML = `<div class="vu-trang vu-ds">
      <div class="vu-ds-dau">
        <div class="vu-ds-tieu">
          <h1>Video của tôi</h1>
          <p class="mo">Video vinh danh Tri Ân bằng AI — xuất <b>.webm trong suốt</b> cho OBS và <b>.mp4</b> để đăng.</p>
        </div>
        <div class="vu-ds-dau-phai">
          <span class="vu-ds-thu" hidden title="Máy chủ đang ở chế độ thử: ảnh và clip là bản máy vẽ, không gọi AI thật">Chế độ thử</span>
          <button type="button" class="phu nho" data-ds="lam-moi" title="Tải lại danh sách">↻ Làm mới</button>
        </div>
      </div>
      <div class="vu-ds-vi-o"></div>
      <div class="vu-ds-noi-dung" aria-live="polite">${CHU_DANG_TAI}</div>
      <div class="vu-ds-gia-o"></div>
    </div>`;
    const trang = el.querySelector(".vu-ds");
    trang.addEventListener("click", baoBam);
    // Thẻ dự án là div role=button: Enter / Space mở như bấm chuột.
    trang.addEventListener("keydown", (ev) => {
      if (ev.key !== "Enter" && ev.key !== " ") return;
      const the = ev.target.closest?.("[data-du-an]");
      if (!the || the !== ev.target || the.classList.contains("vu-ds-the-web")) return;
      ev.preventDefault();
      FX.videoUser.di("du-an", { id: the.dataset.duAn });
    });
    theNho.clear();
  }

  function baoBam(ev) {
    const n = ev.target.closest("[data-ds]");
    if (n) {
      if (n.disabled) return;
      const viec = n.dataset.ds;
      if (viec === "lam-moi") return void lamMoi({ moi: true });
      if (viec === "tao") return void FX.videoUser.di("tao-moi", {}, { goc: true });
      if (viec === "nap") return void FX.moNapKc?.(null, { khiXong: () => lamMoi({ moi: true }) });
      if (viec === "dang-nhap") return void FX.moDangNhap?.(() => lamMoi({ moi: true }));
      return;
    }
    const the = ev.target.closest("[data-du-an]");
    if (the && !the.classList.contains("vu-ds-the-web")) FX.videoUser.di("du-an", { id: the.dataset.duAn });
  }

  // ---------------- tải dữ liệu ----------------
  // moi: đọc lại route A (bỏ bản nhớ 60 giây). chiDuAn: lượt hỏi vòng — chỉ route E, giữ route A cũ.
  async function lamMoi({ moi = false, chiDuAn = false } = {}) {
    if (!el || dangTai) return;
    const p = phien;
    dungHoi();
    if (chacChuaDangNhap()) return veChuaDangNhap();
    const nutMoi = el.querySelector('[data-ds="lam-moi"]');
    dangTai = true;
    if (nutMoi) nutMoi.disabled = true;
    try {
      const [a, e] = await Promise.allSettled([
        chiDuAn && khoiTaoD ? Promise.resolve(khoiTaoD) : vu.khoiTao({ moi }),
        layLang("/api/video/du-an"),
      ]);
      if (!conMo(p)) return;
      // Lỗi route A được ưu tiên (404 "chua-mo", 401 đăng nhập, mạng) — nói đúng nguyên nhân gốc.
      const loi = a.status === "rejected" ? a.reason : e.status === "rejected" ? e.reason : null;
      if (loi) {
        if (laLoiDangNhap(loi)) return veChuaDangNhap();
        // Lượt hỏi vòng gặp mạng rớt mà đã có danh sách: giữ nguyên màn, hỏi lại lượt sau.
        if (chiDuAn && dsDuAn.length && laLoiMang(loi)) return void henHoi();
        dsDuAn = [];
        theNho.clear();
        el.querySelector(".vu-ds-vi-o").innerHTML = "";
        vu.veLoi(el.querySelector(".vu-ds-noi-dung"), loi, { thuLai: () => lamMoi({ moi: true }) });
        // Mất mạng: proxy gửi kèm bảng giá lần trước (nho) — vẫn cho xem giá.
        veBangGia(loi.duLieu?.nho || khoiTaoD);
        return;
      }
      khoiTaoD = a.value || khoiTaoD;
      const cu = dsDuAn;
      dsDuAn = Array.isArray(e.value?.duAn) ? e.value.duAn : [];
      // Một việc AI vừa hết chạy → KC giữ đã trừ / hoàn: đọc lại route A để ví có số mới.
      const vuaXong = chiDuAn && cu.some((x) => x.dangChay && dsDuAn.some((y) => y.id === x.id && !y.dangChay));
      ve();
      if (vuaXong) {
        vu.khoiTao({ moi: true })
          .then((d) => {
            if (!conMo(p)) return;
            khoiTaoD = d || khoiTaoD;
            veVi();
          })
          .catch(() => {});
      }
      henHoi();
    } finally {
      if (p === phien) {
        dangTai = false;
        if (nutMoi && conMo(p)) nutMoi.disabled = false;
      }
    }
  }

  function henHoi() {
    dungHoi();
    if (!el || !dsDuAn.some((d) => d.dangChay)) return;
    const p = phien;
    hen = setTimeout(() => {
      hen = null;
      if (!conMo(p)) return;
      if (document.hidden) return henHoi(); // cửa sổ ẩn: chờ, không hỏi máy chủ
      lamMoi({ chiDuAn: true });
    }, CHU_KY_HOI);
  }
  function dungHoi() {
    if (hen) clearTimeout(hen);
    hen = null;
  }
  function khiHien() {
    // Quay lại cửa sổ: hỏi ngay một lần nếu đang có dự án chạy.
    if (!document.hidden && el && !dangTai && dsDuAn.some((d) => d.dangChay)) lamMoi({ chiDuAn: true });
  }

  // ---------------- vẽ ----------------
  function ve() {
    if (!el) return;
    el.querySelector(".vu-ds-thu").hidden = !khoiTaoD?.cheDoGia;
    veVi();
    veLuoi();
    veBangGia(khoiTaoD);
  }

  function veChuaDangNhap() {
    if (!el) return;
    dsDuAn = [];
    theNho.clear();
    el.querySelector(".vu-ds-vi-o").innerHTML = "";
    el.querySelector(".vu-ds-thu").hidden = true;
    el.querySelector(".vu-ds-noi-dung").innerHTML = `<div class="vu-trong vu-ds-dang-nhap">
      <div class="vu-trong-hinh vu-ds-minh-hoa" aria-hidden="true"><img src="video-user/minh-hoa/dang-nhap.webp" alt="" loading="lazy" decoding="async" width="880" height="495"></div>
      <h3>Đăng nhập tài khoản HTS để tạo video</h3>
      <p class="mo">Dùng cùng tài khoản với HTSLive. Ví KC dùng chung với Cửa hàng hiệu ứng — video đã tạo nằm trong tài khoản, mở lại được trên máy khác.</p>
      <div class="vu-trong-nut"><button type="button" class="vu-nut-vang vu-nut-to" data-ds="dang-nhap">Đăng nhập</button></div>
    </div>`;
    veBangGia(khoiTaoD);
  }

  function veVi() {
    const o = el?.querySelector(".vu-ds-vi-o");
    if (!o) return;
    const vi = viHienTai();
    const giaDau = soNguyen(khoiTaoD?.gia?.kichBan);
    const thieu = !!vi && giaDau != null && vi.soDu < giaDau;
    const khongMau = chuaCoMau();
    o.innerHTML = `<section class="vu-the vu-the-sang vu-ds-vi" aria-label="Ví KC">
      <div class="vu-ds-vi-so">
        <span class="vu-ds-vi-nhan">Ví KC</span>
        <span class="vu-ds-vi-du">💎 <b>${vi ? vu.so(vi.soDu) : "—"}</b> KC</span>
        ${vi && vi.dangGiu > 0 ? `<span class="vu-ds-vi-giu" title="KC đang giữ cho việc AI đang chạy — lỗi thì tự hoàn về ví">Đang tạm giữ ${vu.kc(vi.dangGiu)}</span>` : ""}
        ${thieu && !khongMau ? `<span class="vu-ds-vi-thieu">Cần ít nhất ${vu.kc(giaDau)} để bắt đầu một video.</span>` : ""}
        ${khongMau ? '<span class="vu-ds-vi-thieu">Máy chủ chưa có mẫu Tri Ân — chưa tạo video được.</span>' : ""}
      </div>
      <div class="vu-hang-nut">
        <button type="button" class="vu-nut-vang vu-nut-to" data-ds="tao"${khongMau ? " disabled" : ""}>＋ Tạo video</button>
        <button type="button" class="vu-nut-vien vu-nut-to" data-ds="nap">Nạp KC</button>
      </div>
    </section>`;
  }

  function veLuoi() {
    const o = el.querySelector(".vu-ds-noi-dung");
    if (!dsDuAn.length) {
      theNho.clear();
      o.innerHTML = `<div class="vu-trong vu-ds-trong">
        <div class="vu-trong-hinh vu-ds-minh-hoa" aria-hidden="true"><img src="video-user/minh-hoa/trong-video.webp" alt="" loading="lazy" decoding="async" width="880" height="495"></div>
        <h3>Chưa có video nào</h3>
        <p class="mo">Gửi vài tấm ảnh và một đoạn câu chuyện — AI vẽ nhân vật, storyboard rồi dựng thành video vinh danh. Bạn duyệt từng bước rồi mới trả KC cho bước sau.</p>
        <ol class="vu-ds-buoc">
          <li><b>1</b><span>Chọn phong cách, độ dài, ảnh và câu chuyện</span></li>
          <li><b>2</b><span>Duyệt nhân vật, storyboard, poster</span></li>
          <li><b>3</b><span>AI dựng video — bạn chỉnh rồi xuất file</span></li>
        </ol>
        <div class="vu-trong-nut"><button type="button" class="vu-nut-vang vu-nut-to" data-ds="tao"${chuaCoMau() ? " disabled" : ""}>Tạo video đầu tiên</button></div>
      </div>`;
      return;
    }
    let luoi = o.querySelector(".vu-ds-luoi");
    if (!luoi) {
      o.innerHTML = '<div class="vu-ds-luoi" aria-label="Các video của bạn"></div>';
      luoi = o.firstElementChild;
      theNho.clear();
    }
    const conLai = new Set();
    const thuTu = [theTaoMoi()];
    for (const d of dsDuAn) {
      if (!d || !d.id) continue;
      const id = String(d.id);
      if (conLai.has(id)) continue;
      conLai.add(id);
      const khoa = JSON.stringify([d.trangThai, d.loi, d.tenNhanVat, d.mau, d.giayTong, d.chatLuong, d.boCuc, d.dangChay, d.bia]);
      let m = theNho.get(id);
      if (!m || m.khoa !== khoa) {
        m = { el: dungThe(d), khoa };
        theNho.set(id, m);
      } else {
        // Thẻ không đổi: chỉ làm mới dòng "… trước" — không dựng lại (ảnh bìa không nháy).
        const t = m.el.querySelector(".vu-ds-luc");
        if (t) t.textContent = luc(d.capNhat);
      }
      thuTu.push(m.el);
    }
    for (const id of [...theNho.keys()]) if (!conLai.has(id)) theNho.delete(id);
    luoi.replaceChildren(...thuTu);
  }

  function theTaoMoi() {
    if (!oTaoMoi) {
      oTaoMoi = document.createElement("button");
      oTaoMoi.type = "button";
      oTaoMoi.className = "vu-ds-the vu-ds-the-tao";
      oTaoMoi.dataset.ds = "tao";
      oTaoMoi.innerHTML = '<span class="vu-ds-tao-cong" aria-hidden="true">＋</span><span class="vu-ds-tao-chu">Tạo video mới</span><span class="vu-ds-tao-phu">Mẫu Tri Ân · 15–30 giây</span>';
    }
    oTaoMoi.disabled = chuaCoMau();
    return oTaoMoi;
  }

  function dungThe(d) {
    const web = d.boCuc === "NUA_MAN";
    const loiKhongChay = !!d.loi && !d.dangChay;
    // div (không phải <button>): anhHoac có thể chèn nút "Đăng nhập lại" vào bìa — nút lồng trong nút là sai HTML.
    const the = document.createElement("div");
    if (!web) {
      the.tabIndex = 0;
      the.setAttribute("role", "button");
    }
    the.className = ["vu-ds-the", web ? "vu-ds-the-web" : "", d.dangChay ? "vu-ds-the-chay" : "", loiKhongChay ? "vu-ds-the-loi" : "", d.trangThai === "XONG" ? "vu-ds-the-xong" : ""].filter(Boolean).join(" ");
    the.dataset.duAn = String(d.id);
    if (web) the.setAttribute("aria-disabled", "true");
    const ten = String(d.tenNhanVat || "Chưa đặt tên");
    const giay = soNguyen(d.giayTong);
    const dong = [d.mau || "Tri Ân", giay != null ? `${giay}s` : "", vu.nhanChatLuong(d.chatLuong, true)].filter(Boolean).join(" · ");
    const dongDu = [d.mau || "Tri Ân", giay != null ? `${giay}s` : "", vu.nhanChatLuong(d.chatLuong)].filter(Boolean).join(" · ");
    // title là thuộc tính chữ thô (không phải HTML) — gán thẳng an toàn.
    the.title = web ? `${ten} — dự án này làm trên web (huutichsop.com/studio)` : loiKhongChay ? `${ten} — ${String(d.loi)}` : `Mở ${ten}`;
    the.innerHTML = `<div class="vu-ds-bia"></div>
      <div class="vu-ds-phu" aria-hidden="true"></div>
      <div class="vu-ds-chip">${vu.chip(d.trangThai, { dangChay: !!d.dangChay, loi: d.loi })}</div>
      ${web ? '<div class="vu-ds-web">Mở trên web</div>' : ""}
      <div class="vu-ds-chu">
        <div class="vu-ds-ten"></div>
        <div class="vu-ds-dong"></div>
        <div class="vu-ds-luc"></div>
      </div>`;
    the.querySelector(".vu-ds-ten").textContent = ten;
    the.querySelector(".vu-ds-dong").textContent = dong;
    the.querySelector(".vu-ds-dong").title = dongDu;
    the.querySelector(".vu-ds-luc").textContent = luc(d.capNhat);
    const bia = the.querySelector(".vu-ds-bia");
    if (d.bia) vu.anhHoac(bia, String(d.bia), "");
    else bia.innerHTML = '<div class="vu-ds-bia-trong" aria-hidden="true"><span>✨</span></div>';
    return the;
  }

  // Bảng giá. g = dữ liệu route A (hoặc bản "nhớ" { gia, gioiHan } khi mất mạng). Không có giá thì ẩn.
  function veBangGia(g) {
    const o = el?.querySelector(".vu-ds-gia-o");
    if (!o) return;
    const gia = g?.gia;
    if (!gia || typeof gia !== "object" || soNguyen(gia.kichBan) == null) {
      o.innerHTML = "";
      return;
    }
    const gh = g.gioiHan || {};
    const giayKet = soNguyen(gh.giayKet) ?? 8;
    const giayLoop = soNguyen(gh.giayLoop) ?? 5;
    const n = (v) => soNguyen(v) ?? 0;
    // Ví dụ 20 giây = bước đầu + (20 − giây kết) × giá/giây + giây lặp × giá lặp/giây (tinhGiaDung của web).
    const vd = 20;
    const dung = (q) => Math.max(0, vd - giayKet) * n(gia["giay" + q]) + giayLoop * n(gia["loop" + q]);
    const dangMo = !!o.querySelector("details")?.open;
    o.innerHTML = `<details class="vu-the vu-ds-gia"${dangMo ? " open" : ""}>
      <summary><b>Bảng giá</b><span class="mo">KC trừ theo từng bước — duyệt xong bước này mới sang bước sau</span></summary>
      <table>
        <tbody>
          <tr><td>Bước đầu: bảng nhân vật + storyboard + poster + khung</td><td>${vu.kc(gia.kichBan)}</td></tr>
          <tr><td>Mỗi lần yêu cầu AI sửa một ảnh</td><td>${vu.kc(gia.sua)}</td></tr>
          <tr><td>AI dựng video chất lượng hình ảnh cao</td><td>${vu.kc(gia.giay720)}/giây · đoạn lặp ${vu.kc(gia.loop720)}/giây</td></tr>
          <tr><td>AI dựng video chất lượng trung bình</td><td>${vu.kc(gia.giay480)}/giây · đoạn lặp ${vu.kc(gia.loop480)}/giây</td></tr>
          <tr class="vu-ds-gia-mien"><td>Trình sửa, xuất file</td><td>Miễn phí</td></tr>
        </tbody>
      </table>
      <p class="mo nho">${thoat(`Ví dụ video ${vd} giây (gồm ${giayKet} giây kết vinh danh, AI dựng ${vd - giayKet + giayLoop} giây): chất lượng hình ảnh cao ≈ ${vu.kc(n(gia.kichBan) + dung("720"))}, chất lượng trung bình ≈ ${vu.kc(n(gia.kichBan) + dung("480"))}. Việc AI lỗi thì KC tạm giữ tự hoàn về ví.`)}</p>
    </details>`;
  }

  // ---------------- đăng ký màn ----------------
  FX.videoUser.dangKy("danh-sach", {
    nut: "danh-sach",
    mo(khung) {
      phien++;
      dungHoi();
      el = khung;
      dangTai = false;
      dsDuAn = [];
      oTaoMoi = null;
      dungKhung();
      document.addEventListener("visibilitychange", khiHien);
      return lamMoi();
    },
    dong() {
      phien++;
      dungHoi();
      document.removeEventListener("visibilitychange", khiHien);
      el = null;
      dangTai = false;
      theNho.clear();
      oTaoMoi = null;
    },
    khiTaiKhoan() {
      // Đăng nhập / đăng xuất / đổi tài khoản trong lúc đang mở: vẽ lại từ đầu cho tài khoản mới.
      if (!el) return;
      phien++;
      dungHoi();
      khoiTaoD = null;
      dsDuAn = [];
      theNho.clear();
      dangTai = false;
      const nutMoi = el.querySelector('[data-ds="lam-moi"]');
      if (nutMoi) nutMoi.disabled = false; // lượt tải cũ (phiên trước) không còn tự bật lại nút
      el.querySelector(".vu-ds-vi-o").innerHTML = "";
      el.querySelector(".vu-ds-noi-dung").innerHTML = CHU_DANG_TAI;
      lamMoi({ moi: true });
    },
  });
})();
