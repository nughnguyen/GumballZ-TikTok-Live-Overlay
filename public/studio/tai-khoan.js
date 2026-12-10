// Tài khoản GumballZ + ví KC trong Studio:
//   · nút ví ở thanh trên (chưa đăng nhập → "Đăng nhập"; rồi → số KC, bấm ra hộp tài khoản)
//   · hộp đăng nhập (số điện thoại + mật khẩu — cùng tài khoản với GumballZ Live)
//   · hộp nạp KC: chọn gói → mã QR → tự hỏi vòng tới khi tiền vào
//   · bảng giá KC lấy từ máy chủ (FX.giaKc, FX.giaAnhKc, FX.nhanGia) — không viết cứng ở đây
// Máy chủ cục bộ trả { loi: "can-dang-nhap" } / { loi: "thieu-kc", can, co } → chung.js gọi
// FX.moDangNhap() / FX.moNapKc() ở đây. Chế độ tại máy (GUMBALLZ_FX_AI_TAI_MAY=1) thì ẩn ví, giữ nhãn đồng.
(() => {
  const { $, s, thoat, thongBao } = FX;
  const so = (n) => Number(n || 0).toLocaleString("vi-VN");
  let tk = null; // kết quả GET /api/tai-khoan gần nhất
  let henDon = null; // hẹn giờ hỏi vòng đơn nạp
  let sauDangNhap = null; // việc cần làm tiếp sau khi đăng nhập xong (vd mở hộp nạp)

  const taiMay = () => (tk?.cheDo || s.ai?.cheDo) === "tai-may";
  const dangNhap = () => !!tk?.dangNhap;

  // api riêng: không qua FX.api để lỗi "can-dang-nhap" ở đây không tự mở hộp chồng lên nhau
  async function goi(url, body) {
    const r = await fetch(url, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.loi === "can-dang-nhap" ? "Phiên đăng nhập đã hết — đăng nhập lại nhé." : d.thongBao || d.loi || "Lỗi " + r.status), { ma: d.loi, duLieu: d });
    return d;
  }

  // ---------------- bảng giá ----------------
  const giaKc = (ma) => (tk?.gia && typeof tk.gia[ma] === "number" ? tk.gia[ma] : null);
  // Vẽ ảnh: đơn giá × số ảnh + phụ thu tham chiếu MỘT lần mỗi lệnh (đúng cách máy chủ tính).
  function giaAnhKc(chatLuong, soLuong = 1, soThamChieu = 0) {
    const don = giaKc("fx-anh-" + chatLuong);
    if (don == null) return null;
    return don * soLuong + (soThamChieu > 0 ? giaKc("fx-anh-tham-chieu") || 0 : 0);
  }
  // Giá thường (trước giá trải nghiệm). Web cũ không gửi giaGoc → bằng giá đang áp.
  const giaGocKc = (ma) => (tk?.giaGoc && typeof tk.giaGoc[ma] === "number" ? tk.giaGoc[ma] : giaKc(ma));
  function giaAnhGocKc(chatLuong, soLuong = 1, soThamChieu = 0) {
    const don = giaGocKc("fx-anh-" + chatLuong);
    if (don == null) return null;
    return don * soLuong + (soThamChieu > 0 ? giaGocKc("fx-anh-tham-chieu") || 0 : 0);
  }
  // "-75%" — làm tròn xuống như máy chủ (không nói quá).
  const phanTramGiam = (goc, kc) => (goc > 0 && kc < goc ? Math.floor(((goc - kc) / goc) * 100) : 0);
  // Giá đang giảm: "<s>30</s> 6 KC -80%". Dùng chung cho NPC + Video User.
  function htmlKc(kc, goc) {
    const giam = goc != null ? phanTramGiam(goc, kc) : 0;
    const tien = htmlVnd(kc);
    return giam ? `<s class="gia-goc">${so(goc)}</s> ${so(kc)} KC${tien} <em class="gia-giam">-${giam}%</em>` : `${so(kc)} KC${tien}`;
  }
  // 26-11 (chủ): cạnh KC có dòng nhỏ "≈ 1.800đ". Tỉ giá lấy từ gói nạp nhỏ nhất (30 KC = 9.200đ → ~307đ/KC);
  // chưa đọc được gói thì 304đ/KC. Làm tròn tới 100đ — chỉ để khách hình dung, không phải giá bán.
  const tiGia = () => {
    const g = (tk?.goiNap || []).filter((x) => x?.kc > 0 && x?.vnd > 0).sort((a, b) => a.kc - b.kc)[0];
    return g ? g.vnd / g.kc : 304;
  };
  const vndKc = (kc) => Math.max(100, Math.round((Number(kc) * tiGia()) / 100) * 100);
  const htmlVnd = (kc) => (kc > 0 && !taiMay() ? ` <small class="kc-vnd">≈ ${so(vndKc(kc))}đ</small>` : "");
  // Nhãn giá trên nút. Tại máy: giữ chữ đồng cũ. Qua máy chủ: "30 KC" (kèm giá gốc gạch ngang khi đang
  // giá trải nghiệm); chưa biết giá thì để trống.
  function nhanGia(kc, chuTaiMay = "", goc = null) {
    if (taiMay()) return chuTaiMay ? `<span class="gia">${chuTaiMay}</span>` : "";
    return kc == null ? "" : `<span class="gia">${htmlKc(kc, goc)}</span>`;
  }

  // ---------------- giá trải nghiệm (30 ngày từ 21-11 tối; số ngày lấy từ máy chủ) ----------------
  // 22-11 (chủ): đưa lên chỗ dễ thấy — NÚT 🎁 cạnh ví KC ở mọi thanh trên (màn chọn tính năng, Cửa hàng NPC,
  // Video User, màn thiết kế; chỗ chứa [data-tn-cho]). Bấm nút → hộp nhỏ: mức giảm, hạn, lưu ý, nút Kích hoạt.
  // tn = { trangThai: "chua"|"dang"|"het", den, soNgay }.
  const LUU_Y = "⚠ Tính năng đang trong giai đoạn hoàn thiện — kết quả AI có thể chưa như ý, mọi người cân nhắc trước khi dùng.";
  const conLai = (tn) => {
    const ms = new Date(tn.den).getTime() - Date.now();
    return ms > 86_400_000 ? `còn ${Math.ceil(ms / 86_400_000)} ngày` : `còn ${Math.max(1, Math.ceil(ms / 3_600_000))} giờ`;
  };
  function htmlTraiNghiem(tn) {
    if (!tn || taiMay()) return "";
    const luuY = `<small class="trai-nghiem-luu-y">${LUU_Y}</small>`;
    if (tn.trangThai === "chua")
      return `<div class="trai-nghiem"><span>🎁 <b>Giá trải nghiệm ${tn.soNgay || 30} ngày</b> — AI của Video User và NPC giảm tới 80%. Mỗi tài khoản được kích hoạt một lần.${luuY}</span><button type="button" class="nho" data-kich-hoat-tn>Kích hoạt</button></div>`;
    if (tn.trangThai === "dang")
      return `<div class="trai-nghiem dang"><span>🎁 <b>Đang giá trải nghiệm</b> · ${conLai(tn)} (tới ${new Date(tn.den).toLocaleDateString("vi-VN")}). Giá AI đang giảm tới 80% — giá cũ hiện gạch ngang.${luuY}</span></div>`;
    return "";
  }
  // ---------------- nút tài khoản (26-11-2026, chủ): ảnh đại diện TikTok + tên ở MỌI thanh trên ----------------
  // Ảnh + tên TikTok lấy từ GumballZ Live trên máy (chủ phòng lần live gần nhất — máy chủ Studio đọc, lưu ảnh tại máy).
  // Chưa có GumballZ Live / chưa live lần nào → chữ cái đầu. Chưa đăng nhập → "Đăng nhập".
  function htmlAnhDaiDien(lon = false) {
    const t = tk?.tiktok;
    const chu = (t?.ten || t?.id || tk?.taiKhoan?.displayName || tk?.taiKhoan?.username || "?").trim().charAt(0).toUpperCase() || "?";
    const anh = t?.anh ? `<img src="/api/tai-khoan/anh-tiktok?v=${encodeURIComponent(t.anh)}" alt="" loading="lazy">` : "";
    return `<span class="tk-avt${lon ? " lon" : ""}"><i>${thoat(chu)}</i>${anh}</span>`;
  }
  function htmlNutTaiKhoan() {
    if (!tk || taiMay()) return "";
    if (!dangNhap()) return `<button type="button" class="tk-chip" data-mo-tk title="Đăng nhập tài khoản GumballZ (cùng tài khoản GumballZ Live)">${htmlAnhDaiDien()}<span>Đăng nhập</span></button>`;
    const t = tk.tiktok;
    const ten = t?.ten || (t?.id ? "@" + t.id : "") || tk.taiKhoan?.displayName || tk.taiKhoan?.username || "Tài khoản";
    return `<button type="button" class="tk-chip co" data-mo-tk title="Tài khoản ${thoat(tk.taiKhoan?.username || "")} — bấm để xem ví, nạp KC, đăng xuất">${htmlAnhDaiDien()}<span>${thoat(ten)}</span></button>`;
  }
  // Ảnh lỗi (link hết hạn, chưa tải được) → bỏ ảnh, để lại chữ cái đầu.
  document.addEventListener("error", (ev) => ev.target?.matches?.(".tk-avt img") && ev.target.remove(), true);

  // Nút trên thanh: chưa kích hoạt → mời; đang dùng → đếm ngày; hết hạn / chưa đăng nhập / tại máy → ẩn.
  function veNutTraiNghiem() {
    const tn = tk?.traiNghiem;
    const hien = dangNhap() && !taiMay() && tn && (tn.trangThai === "chua" || tn.trangThai === "dang");
    const html = !hien
      ? ""
      : tn.trangThai === "chua"
        ? `<button type="button" class="tn-nut" data-mo-tn title="Bấm để xem và kích hoạt">🎁 Giá trải nghiệm ${tn.soNgay || 30} ngày</button>`
        : `<button type="button" class="tn-nut dang" data-mo-tn title="Giá AI đang giảm tới 80%">🎁 Giá trải nghiệm · ${conLai(tn)}</button>`;
    // 22-11 (chủ): nút 🛟 Báo lỗi luôn hiện cạnh ví — mở Zalo Admin bằng trình duyệt của máy
    // (link target=_blank → setWindowOpenHandler trong electron/main.js mở ra ngoài).
    const baoLoi = `<a class="tn-nut bl-nut" href="https://zalo.me/0388205003" target="_blank" rel="noopener" title="Gặp lỗi? Nhắn thẳng cho shop qua Zalo, kèm ảnh chụp">🛟 Báo lỗi</a>`;
    const tron = htmlNutTaiKhoan() + html + baoLoi;
    for (const o of document.querySelectorAll("[data-tn-cho]")) if (o.innerHTML !== tron) o.innerHTML = tron;
    if (!hien) dongHopTn();
  }
  let hopTn = null;
  function dongHopTn() {
    hopTn?.remove();
    hopTn = null;
  }
  function moHopTn(nut) {
    dongHopTn();
    const html = htmlTraiNghiem(tk?.traiNghiem);
    if (!html) return;
    hopTn = document.createElement("div");
    hopTn.className = "tn-hop";
    hopTn.innerHTML = html;
    document.body.appendChild(hopTn);
    const r = nut.getBoundingClientRect();
    hopTn.style.top = `${Math.round(r.bottom + 8)}px`;
    hopTn.style.right = `${Math.max(8, Math.round(window.innerWidth - r.right))}px`;
  }
  // Pha CAPTURE: các thanh trên có bộ nghe click riêng (chặn lan) — bắt trước chúng.
  document.addEventListener(
    "click",
    (ev) => {
      // 26-11: nút tài khoản (ảnh TikTok + tên) ở mọi thanh trên.
      if (ev.target.closest?.("[data-mo-tk]")) {
        ev.stopPropagation();
        dongHopTn();
        return dangNhap() ? moTaiKhoan() : moDangNhap();
      }
      const nut = ev.target.closest?.("[data-mo-tn]");
      if (nut) {
        ev.stopPropagation();
        // Chưa kích hoạt → mở hộp mời lớn (có bảng giảm giá); đang dùng → hộp nhỏ đếm ngày.
        if (tk?.traiNghiem?.trangThai === "chua") return dongHopTn(), moUuDai();
        return hopTn ? dongHopTn() : moHopTn(nut);
      }
      if (hopTn && !ev.target.closest?.(".tn-hop")) dongHopTn();
    },
    true,
  );
  document.addEventListener("keydown", (ev) => ev.key === "Escape" && dongHopTn());
  async function kichHoatTraiNghiem() {
    if (!dangNhap()) return moDangNhap();
    try {
      const r = await FX.api("/api/video/trai-nghiem", {});
      FX.thongBao?.(`Đã kích hoạt giá trải nghiệm ${r?.traiNghiem?.soNgay || 30} ngày 🎁`, "", 5);
    } catch (err) {
      FX.thongBao?.(err.message || "Không kích hoạt được.", "loi", 6);
    }
    dongHopTn();
    await nap();
    ve();
    // Màn Video User nạp lại giá của nó.
    window.dispatchEvent(new CustomEvent("fx-trai-nghiem"));
  }
  // Một bộ nghe cho mọi nút "Kích hoạt" (thẻ có thể vẽ lại bất cứ lúc nào).
  document.addEventListener(
    "click",
    (ev) => {
      const b = ev.target.closest?.("[data-kich-hoat-tn]");
      if (!b || b.disabled) return;
      ev.stopPropagation();
      b.disabled = true;
      kichHoatTraiNghiem().finally(() => (b.disabled = false));
    },
    true, // capture — như nút 🎁 (thanh trên chặn lan)
  );
  // ---------------- hộp MỜI ưu đãi lúc mở app (26-11, chủ) ----------------
  // Mỗi lần mở app hiện một lần (sessionStorage — tải lại trang trong cùng lần mở không hiện lại) cho người CHƯA
  // kích hoạt (trangThai "chua") hoặc chưa đăng nhập (mời đăng nhập rồi kích hoạt luôn). Bảng giá từ web
  // (tk.uuDai: giá gốc → giá trải nghiệm từng mục + ví dụ video 20 s); chưa đăng nhập thì dùng bảng nhớ lần trước.
  const KHOA_DA_HIEN = "ud-da-hien", KHOA_BANG = "ud-bang";
  const nhoDoc = (kho, k) => { try { return kho.getItem(k); } catch { return null; } };
  const nhoGhi = (kho, k, v) => { try { kho.setItem(k, v); } catch {} };
  function bangUuDai() {
    if (tk?.uuDai?.muc?.length) {
      nhoGhi(localStorage, KHOA_BANG, JSON.stringify(tk.uuDai));
      return tk.uuDai;
    }
    try { return JSON.parse(nhoDoc(localStorage, KHOA_BANG) || "null"); } catch { return null; }
  }
  let hopUd = null;
  function dongUuDai() {
    if (!hopUd) return;
    const h = hopUd;
    hopUd = null;
    h.classList.add("ra");
    setTimeout(() => h.remove(), 220);
  }
  function moUuDai() {
    if (taiMay() || hopUd) return;
    const tn = tk?.traiNghiem;
    if (dangNhap() && tn?.trangThai !== "chua") return;
    const b = bangUuDai();
    const soNgay = tn?.soNgay || b?.soNgay || 30;
    const giam = b?.giamToiDa || 80;
    const dong_ = (m) => `<li>
        <span class="ud-ten">${thoat(m.ten)}<i>${thoat(m.don || "")}</i></span>
        <span class="ud-gia"><s>${so(m.goc)} KC</s><b>${so(m.tn)} KC</b><small>≈ ${so(vndKc(m.tn))}đ</small></span>
        <em>-${m.giam}%</em></li>`;
    const vd = b?.vd20s;
    const vdHtml = vd ? `<div class="ud-vd"><span>🎬 Ví dụ: một <b>video Tri Ân AI 20 giây</b></span>
        <span class="ud-vd-gia"><s>${so(vd.goc)} KC ≈ ${so(vndKc(vd.goc))}đ</s> <b>${so(vd.tn)} KC</b> <small>≈ ${so(vndKc(vd.tn))}đ</small> <em>tiết kiệm ${vd.giam}%</em></span></div>` : "";
    const ds = b?.muc?.length
      ? `<ul class="ud-ds">${b.muc.map(dong_).join("")}</ul>`
      : `<ul class="ud-ds ud-ds-tron"><li>🎬 Video Tri Ân AI cho người tặng quà</li><li>✨ Trợ lý AI tạo hiệu ứng NPC</li><li>🎨 AI vẽ hình, sửa hiệu ứng theo lời</li></ul>`;
    const cta = dangNhap() ? "⚡ Kích hoạt ngay — miễn phí" : "⚡ Đăng nhập & kích hoạt";
    hopUd = document.createElement("div");
    hopUd.id = "ud-hop";
    hopUd.innerHTML = `<div class="ud-the" role="dialog" aria-modal="true" aria-label="Ưu đãi giá trải nghiệm ${soNgay} ngày">
      <i class="ud-sao s1">✦</i><i class="ud-sao s2">✧</i><i class="ud-sao s3">✦</i><i class="ud-sao s4">✧</i>
      <button type="button" class="ud-dong" data-ud="dong" title="Đóng">✕</button>
      <div class="ud-dau">
        <div class="ud-huy"><span>GIẢM TỚI</span><b>${giam}%</b></div>
        <div class="ud-tieu">
          <span class="ud-nhan">🎁 ƯU ĐÃI TRẢI NGHIỆM · ${soNgay} NGÀY</span>
          <h2>Dùng AI của Studio<br>với giá <mark>siêu rẻ</mark></h2>
          <p>Video Tri Ân AI và hiệu ứng NPC giảm tới <b>${giam}%</b> suốt ${soNgay} ngày. Bấm một lần là áp ngay — không cần nạp thêm.</p>
        </div>
      </div>
      ${vdHtml}
      ${ds}
      <div class="ud-nut">
        <button type="button" class="ud-cta" data-ud="kich-hoat">${cta}</button>
        <button type="button" class="ud-sau" data-ud="dong">Để sau</button>
      </div>
      <p class="ud-chu">Mỗi tài khoản kích hoạt một lần · tính ${soNgay} ngày từ lúc bấm · hết hạn tự về giá thường · ≈ tiền tính theo gói nạp</p>
      <small class="ud-luu-y">${LUU_Y}</small>
    </div>`;
    document.body.appendChild(hopUd);
    nhoGhi(sessionStorage, KHOA_DA_HIEN, "1");
    hopUd.addEventListener("mousedown", (ev) => ev.target === hopUd && dongUuDai());
    hopUd.addEventListener("click", async (ev) => {
      const v = ev.target.closest?.("[data-ud]")?.dataset.ud;
      if (v === "dong") return dongUuDai();
      if (v !== "kich-hoat") return;
      const nutCta = ev.target.closest("button");
      if (!dangNhap()) {
        dongUuDai();
        return moDangNhap(async () => {
          await nap();
          if (tk?.traiNghiem?.trangThai === "chua") kichHoatTraiNghiem();
          else if (tk?.traiNghiem?.trangThai === "dang") thongBao("Tài khoản này đang dùng giá trải nghiệm rồi 🎁", "ok", 5);
          else thongBao("Tài khoản này đã dùng ưu đãi trải nghiệm trước đây.", "", 6);
        });
      }
      nutCta.disabled = true;
      nutCta.textContent = "Đang kích hoạt…";
      await kichHoatTraiNghiem();
      dongUuDai();
    });
    setTimeout(() => hopUd?.querySelector(".ud-cta")?.focus(), 60);
  }
  document.addEventListener("keydown", (ev) => ev.key === "Escape" && dongUuDai());
  // Lần nạp đầu của lần mở app: chờ màn thiết lập lần đầu đóng (nếu có) rồi mới mời.
  let daHenMoi = false;
  function henMoiUuDai() {
    if (daHenMoi || !tk || taiMay() || nhoDoc(sessionStorage, KHOA_DA_HIEN)) return;
    daHenMoi = true;
    let lan = 0;
    const thu = () => {
      const tl = $("thiet-lap-lan-dau");
      const banBan = (tl && !tl.hidden) || ($("tk-hop") && !$("tk-hop").hidden);
      if (banBan) return void (++lan < 200 && setTimeout(thu, 3000));
      moUuDai();
    };
    setTimeout(thu, 1200);
  }
  // "tốn 3 KC" / "tốn 1.300đ" cho thông báo sau mỗi lần gọi AI.
  const chuTon = (tien) => (tien?.kc != null ? `${so(tien.kc)} KC` : FX.vnd(tien?.vnd));

  // ---------------- nạp trạng thái + vẽ ----------------
  async function nap() {
    try {
      tk = await goi("/api/tai-khoan");
    } catch {
      tk = tk || null;
    }
    ve();
    henMoiUuDai();
    return tk;
  }
  function capNhatVi(vi) {
    if (!vi || !tk) return;
    tk.vi = vi;
    tk.soDu = vi.soDu;
    ve(true);
  }
  function ve(chiVi) {
    const nut = $("tk-nut");
    if (nut) {
      nut.hidden = !tk || taiMay();
      $("chi-phi").hidden = !!tk && !taiMay();
      if (tk && !taiMay()) {
        nut.classList.toggle("co", dangNhap());
        nut.innerHTML = dangNhap() ? (tk.vi ? `<b>${so(tk.vi.soDu)}</b> KC${htmlVnd(tk.vi.soDu)}` : "Ví KC") : "Đăng nhập";
        nut.title = dangNhap() ? `${tk.taiKhoan?.displayName || tk.taiKhoan?.username || "Tài khoản GumballZ"} — bấm để nạp KC / đăng xuất` : "Đăng nhập tài khoản GumballZ (cùng tài khoản GumballZ Live) để mua hiệu ứng và dùng AI";
      }
    }
    const o = $("tc-tai-khoan");
    if (o) {
      o.hidden = false;
      veTaiKhoan(o, tk);
    }
    veNutTraiNghiem(); // nút 🎁 cạnh ví ở mọi thanh trên
    FX.trangChu?.veVi?.(); // ô ví KC trên trang Cửa hàng
    if (!chiVi) FX.doi("tai-khoan"); // nhãn giá ở Trợ lý AI / Tạo hình vẽ lại
  }

  // Ô tài khoản trên trang chủ (trang-chu.js gọi nếu có hàm này).
  function veTaiKhoan(o, _duLieu) {
    if (!tk) return void (o.hidden = true);
    o.hidden = false;
    if (taiMay()) return void (o.innerHTML = '<b>AI chạy tại máy</b><span class="mo">dùng khoá riêng trong cài đặt máy</span>');
    if (!dangNhap()) {
      o.innerHTML = '<span class="mo">Dùng AI cần tài khoản GumballZ</span><button data-tk="dang-nhap" class="nho">Đăng nhập</button>';
    } else {
      o.innerHTML = `<b>${thoat(tk.taiKhoan?.displayName || tk.taiKhoan?.username || "Tài khoản GumballZ")}</b>
        <span>${tk.vi ? `${so(tk.vi.soDu)} KC${htmlVnd(tk.vi.soDu)}` : thoat(tk.loiMang ? "Chưa đọc được ví" : "…")}</span>
        <div class="tk-hang"><button data-tk="nap" class="nho">Nạp KC</button><button data-tk="tai-khoan" class="nho phu">Tài khoản</button></div>`;
    }
    o.onclick = (ev) => {
      const v = ev.target.dataset?.tk;
      if (v === "dang-nhap") moDangNhap();
      else if (v === "nap") moNapKc();
      else if (v === "tai-khoan") moTaiKhoan();
    };
  }

  // ---------------- khung hộp chung ----------------
  function hop() {
    let h = $("tk-hop");
    if (!h) {
      h = document.createElement("div");
      h.id = "tk-hop";
      h.hidden = true;
      h.innerHTML = '<div class="tk-the" role="dialog" aria-modal="true"></div>';
      document.body.appendChild(h);
      h.addEventListener("mousedown", (ev) => {
        if (ev.target === h) dong();
      });
      document.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape" && !h.hidden) dong();
      });
    }
    return h;
  }
  function mo(html) {
    clearTimeout(henDon);
    const h = hop();
    h.firstElementChild.innerHTML = `<button class="icon tk-dong" title="Đóng">✕</button>${html}`;
    h.hidden = false;
    h.querySelector(".tk-dong").onclick = dong;
    return h.firstElementChild;
  }
  function dong() {
    clearTimeout(henDon);
    henDon = null;
    const h = $("tk-hop");
    if (h) h.hidden = true;
  }

  // ---------------- đăng nhập ----------------
  function moDangNhap(tiep) {
    if (taiMay()) return;
    sauDangNhap = typeof tiep === "function" ? tiep : null;
    const the = mo(`
      <h3>Đăng nhập tài khoản GumballZ</h3>
      <p class="mo nho">Dùng chung tài khoản với GumballZ Live. Mua hiệu ứng và dùng AI đều trả bằng KC trong ví của tài khoản này.</p>
      <div id="tk-live" hidden>
        <button id="tk-live-vao" class="rong" type="button">Đăng nhập bằng GumballZ Live trên máy này</button>
        <p class="mo nho" id="tk-live-ten"></p>
        <div id="tk-live-loi" class="canh-bao-hop" hidden></div>
        <p class="mo nho" style="text-align:center">— hoặc nhập số điện thoại + mật khẩu —</p>
      </div>
      <form id="tk-form" autocomplete="on">
        <label>Số điện thoại<input id="tk-ten" name="username" inputmode="tel" autocomplete="username" spellcheck="false"></label>
        <label>Mật khẩu<input id="tk-mk" name="password" type="password" autocomplete="current-password"></label>
        <div id="tk-loi" class="canh-bao-hop" hidden></div>
        <button id="tk-vao" class="rong">Đăng nhập</button>
      </form>
      <p class="mo nho">Chưa có tài khoản hoặc quên mật khẩu? Nhắn <a href="https://zalo.me/0388205003" target="_blank" rel="noopener">Zalo Admin</a> để được hỗ trợ.</p>`);
    const oTen = the.querySelector("#tk-ten");
    if (tk?.taiKhoan?.username) oTen.value = tk.taiKhoan.username;
    setTimeout(() => (oTen.value ? the.querySelector("#tk-mk") : oTen).focus(), 30);
    const xongDangNhap = (kq) => {
      tk = kq;
      dong();
      ve();
      FX.trangChu?.napTaiKhoan?.();
      thongBao(`Đã đăng nhập${tk.vi ? ` · ví có ${so(tk.vi.soDu)} KC` : ""}.`, "ok");
      const viec = sauDangNhap;
      sauDangNhap = null;
      viec?.();
    };
    // 25-11: GumballZ Live trên máy đã đăng nhập → một nút, không cần mật khẩu (khách partner hay không biết mật khẩu).
    goi("/api/tai-khoan/live")
      .then((h) => {
        if (!h?.co || !the.isConnected) return;
        the.querySelector("#tk-live").hidden = false;
        if (h.username) the.querySelector("#tk-live-ten").textContent = "Tài khoản GumballZ Live đang dùng: " + h.username;
        const nut = the.querySelector("#tk-live-vao"), oLoi = the.querySelector("#tk-live-loi");
        nut.onclick = async () => {
          oLoi.hidden = true;
          nut.disabled = true;
          nut.textContent = "Đang đăng nhập…";
          try {
            xongDangNhap(await goi("/api/tai-khoan/dang-nhap-live", {}));
          } catch (err) {
            oLoi.textContent = err.message;
            oLoi.hidden = false;
            nut.disabled = false;
            nut.textContent = "Đăng nhập bằng GumballZ Live trên máy này";
          }
        };
      })
      .catch(() => {});
    the.querySelector("#tk-form").onsubmit = async (ev) => {
      ev.preventDefault();
      const nut = the.querySelector("#tk-vao"), oLoi = the.querySelector("#tk-loi");
      oLoi.hidden = true;
      nut.disabled = true;
      nut.textContent = "Đang đăng nhập…";
      try {
        xongDangNhap(await goi("/api/tai-khoan/dang-nhap", { username: oTen.value.trim(), password: the.querySelector("#tk-mk").value }));
      } catch (err) {
        oLoi.textContent = err.message;
        oLoi.hidden = false;
        nut.disabled = false;
        nut.textContent = "Đăng nhập";
      }
    };
  }

  // ---------------- hộp tài khoản ----------------
  function moTaiKhoan() {
    if (!dangNhap()) return moDangNhap();
    const g = tk.gia || {};
    const dong_ = (ten, ma, duoi = "") => (typeof g[ma] === "number" ? `<li><span>${ten}</span><b>${so(g[ma])} KC${duoi}${htmlVnd(g[ma])}</b></li>` : "");
    const tt = tk.tiktok;
    const the = mo(`
      <div class="tk-dau">${htmlAnhDaiDien(true)}<div>
        <h3>${thoat(tt?.ten || tk.taiKhoan?.displayName || "Tài khoản GumballZ")}</h3>
        ${tt?.id ? `<p class="mo nho">TikTok @${thoat(tt.id)}</p>` : ""}
        <p class="mo nho">Tài khoản GumballZ: ${thoat(tk.taiKhoan?.username || "")}</p>
      </div></div>
      ${tt ? "" : '<p class="mo nho">Ảnh đại diện lấy từ TikTok của bạn sau lần live đầu tiên bằng GumballZ Live trên máy này.</p>'}
      <div class="tk-vi"><span>Ví KC</span><b>${tk.vi ? so(tk.vi.soDu) : "—"}</b>${tk.vi ? htmlVnd(tk.vi.soDu) : ""}${tk.vi?.dangGiu ? `<em>đang giữ ${so(tk.vi.dangGiu)} KC cho việc AI đang chạy</em>` : ""}</div>
      ${tk.loiMang ? `<div class="canh-bao-hop">${thoat(tk.loiMang)}</div>` : ""}
      <ul class="tk-gia">
        ${dong_("AI nghĩ hiệu ứng từ ý tưởng", "fx-phan-tich", "/lần")}${dong_("AI sửa hiệu ứng", "fx-sua-bo", "/lần")}
        ${dong_("Vẽ hình · Nháp", "fx-anh-low", "/ảnh")}${dong_("Vẽ hình · Vừa", "fx-anh-medium", "/ảnh")}${dong_("Vẽ hình · Đẹp", "fx-anh-high", "/ảnh")}
        ${dong_("Có ảnh tham chiếu", "fx-anh-tham-chieu", " thêm mỗi lệnh")}
      </ul>
      ${tk.cheDoGia ? '<p class="mo nho">Máy chủ đang ở chế độ thử: kết quả AI là giả.</p>' : ""}
      <div class="hang"><button id="tk-nap">Nạp KC</button><button id="tk-ra" class="phu">Đăng xuất</button></div>`);
    the.querySelector("#tk-nap").onclick = () => moNapKc();
    the.querySelector("#tk-ra").onclick = async () => {
      try {
        tk = await goi("/api/tai-khoan/dang-xuat", {});
      } catch {}
      dong();
      ve();
      FX.trangChu?.napTaiKhoan?.();
      thongBao("Đã đăng xuất khỏi tài khoản GumballZ.", "ok");
    };
    nap().then(() => {
      // số dư có thể vừa đổi — vẽ lại nếu hộp còn mở đúng ở màn này
      const b = $("tk-hop")?.querySelector(".tk-vi b");
      if (b && tk?.vi && !$("tk-hop").hidden) b.textContent = so(tk.vi.soDu);
    });
  }

  // ---------------- nạp KC ----------------
  // thieu = { can, co } khi được mở vì một việc thiếu KC.
  // tuyChon.khiXong(): chạy sau khi đơn nạp đã vào ví (vd hộp mua bấm lại "Mua" với cùng khoá).
  function moNapKc(thieu, tuyChon = {}) {
    if (taiMay()) return;
    if (!dangNhap()) return moDangNhap(() => moNapKc(thieu, tuyChon));
    const khiXong = typeof tuyChon?.khiXong === "function" ? tuyChon.khiXong : null;
    const goiNap = tk.goiNap || [];
    const canThem = thieu?.can != null ? Math.max(0, thieu.can - (thieu.co ?? tk.vi?.soDu ?? 0)) : 0;
    const the = mo(`
      <h3>Nạp KC</h3>
      ${thieu?.can != null ? `<div class="canh-bao-hop">Việc này cần <b>${so(thieu.can)} KC</b>, ví đang có <b>${so(thieu.co ?? tk.vi?.soDu)} KC</b> — nạp thêm ít nhất ${so(canThem)} KC.</div>` : `<p class="mo nho">Ví đang có <b>${tk.vi ? so(tk.vi.soDu) : "—"} KC</b>. KC dùng chung cho AI của Studio và GumballZ Live.</p>`}
      <div class="tk-goi">${goiNap.map((g) => `<button class="phu ${canThem && g.kc >= canThem ? "du" : ""}" data-goi="${thoat(g.ma)}"><b>${thoat(g.ten || so(g.kc) + " KC")}</b><span>${so(g.vnd)}đ</span></button>`).join("") || '<p class="mo">Chưa đọc được các gói nạp — kiểm tra mạng rồi mở lại.</p>'}</div>
      <div id="tk-don"></div>`);
    the.querySelector(".tk-goi").onclick = async (ev) => {
      const b = ev.target.closest("button[data-goi]");
      if (!b) return;
      for (const x of the.querySelectorAll(".tk-goi button")) x.disabled = true;
      const oDon = the.querySelector("#tk-don");
      oDon.innerHTML = '<p class="mo">Đang tạo mã QR…</p>';
      try {
        veDon(await goi("/api/tai-khoan/nap", { goi: b.dataset.goi }), the, () => moNapKc(thieu, tuyChon), khiXong);
      } catch (err) {
        if (err.ma === "can-dang-nhap") return moDangNhap(() => moNapKc(thieu, tuyChon));
        oDon.innerHTML = `<div class="canh-bao-hop">${thoat(err.message)}</div>`;
        for (const x of the.querySelectorAll(".tk-goi button")) x.disabled = false;
      }
    };
  }

  function veDon(don, the, moLai, khiXong) {
    the.querySelector(".tk-goi").hidden = true;
    const oDon = the.querySelector("#tk-don");
    oDon.innerHTML = `
      <div class="tk-qr">
        ${don.qr ? `<img src="${thoat(don.qr)}" alt="Mã QR chuyển khoản" referrerpolicy="no-referrer">` : ""}
        <ul>
          <li><span>Nạp</span><b>${so(don.soKc)} KC</b></li>
          <li><span>Số tiền</span><b>${so(don.soTien)}đ</b></li>
          ${don.bank ? `<li><span>Ngân hàng</span><b>${thoat(don.bank.bankCode)}</b></li><li><span>Số tài khoản</span><b>${thoat(don.bank.accountNumber)}</b></li><li><span>Chủ tài khoản</span><b>${thoat(don.bank.accountName)}</b></li>` : ""}
          <li><span>Nội dung</span><b class="tk-ma">${thoat(don.maDon)}</b></li>
        </ul>
      </div>
      <p class="mo nho">Quét mã bằng app ngân hàng, giữ đúng số tiền và nội dung. Tiền vào là KC tự cộng — cứ để hộp này mở.</p>
      <p id="tk-don-tt" class="tk-cho">Đang chờ chuyển khoản…</p>
      <div class="hang"><button id="tk-goi-khac" class="phu">Chọn gói khác</button></div>`;
    oDon.querySelector("#tk-goi-khac").onclick = () => (moLai ? moLai() : moNapKc());
    hoiDon(don.maDon, 0, khiXong);
  }

  // Hỏi vòng đơn nạp: 4 giây một lần, tối đa ~30 phút (đơn hết hạn thì máy chủ tự báo HET_HAN).
  function hoiDon(maDon, lan, khiXong) {
    clearTimeout(henDon);
    henDon = setTimeout(async () => {
      const oTt = $("tk-don-tt");
      if (!oTt || $("tk-hop").hidden) return;
      let d;
      try {
        d = await goi("/api/tai-khoan/nap/" + encodeURIComponent(maDon));
      } catch (err) {
        if (err.ma === "can-dang-nhap") return moDangNhap();
        if (lan < 450) hoiDon(maDon, lan + 1, khiXong); // mất mạng chốc lát: hỏi tiếp
        return;
      }
      if (!$("tk-don-tt") || $("tk-hop").hidden) return;
      if (d.trangThai === "DA_NAP") {
        if (d.vi) capNhatVi(d.vi);
        await nap();
        FX.trangChu?.napTaiKhoan?.();
        dong();
        thongBao(`Đã nạp ${so(d.soKc)} KC · ví có ${so(tk?.vi?.soDu)} KC.`, "ok", 6);
        try {
          khiXong?.();
        } catch {}
        return;
      }
      if (d.trangThai === "HET_HAN") {
        oTt.className = "canh-bao-hop";
        oTt.textContent = "Đơn này đã hết hạn — bấm “Chọn gói khác” để tạo mã mới. Nếu anh đã chuyển tiền, KC vẫn sẽ được cộng sau khi đối soát.";
        return;
      }
      if (d.trangThai === "THIEU") {
        oTt.className = "canh-bao-hop";
        oTt.textContent = "Số tiền chuyển chưa đủ so với đơn — chuyển thêm phần còn thiếu với đúng nội dung trên.";
      }
      if (lan < 450) hoiDon(maDon, lan + 1, khiXong);
    }, 4000);
  }

  // ---------------- nối ----------------
  const nut = $("tk-nut");
  if (nut) nut.onclick = () => (dangNhap() ? moTaiKhoan() : moDangNhap());
  FX.nghe((lyDo) => {
    if (lyDo === "ai") ve(true); // biết chế độ tại máy / máy chủ từ /api/trang-thai
  });

  Object.assign(FX, {
    taiKhoan: { nap, lay: () => tk, taiMay, dangNhap },
    veTaiKhoan, moDangNhap, moNapKc, moTaiKhoan, capNhatVi, giaKc, giaAnhKc, nhanGia, chuTon,
    giaGocKc, giaAnhGocKc, htmlKc, htmlTraiNghiem, kichHoatTraiNghiem, veNutTraiNghiem, moUuDai, vndKc,
  });
  nap();
})();
