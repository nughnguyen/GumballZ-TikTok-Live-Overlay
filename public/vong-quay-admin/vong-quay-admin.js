// Mục Vòng quay may mắn trong trang Tính năng nâng cao (04-10-2026; bản đầu là
// một trang riêng /vong-quay-admin, nay chuyển hướng về đây).
//
// Trạng thái đến qua socket "vong-quay" (server/vong-quay.js); mọi thay đổi
// POST /api/vong-quay/config — server phát lại cho mọi trang, nên khung xem
// trước (iframe trang OBS ?chinh=1) và OBS đổi theo ngay.
//
// Thẻ quyền dùng + mua gói chép từ hu-qua-admin.js với mã "vong-quay": bán y
// như Hủ quà (dùng thử 30 ngày, rồi gói 1 ngày / 30 ngày / 1 năm / trọn đời,
// giá do máy chủ gửi).
(function () {
  const MA = "vong-quay";
  const SO_BO = 18;
  const TOI_DA_O = 18;
  const $ = (id) => document.getElementById(id);
  const esc = (x) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const tien = (n) => Number(n || 0).toLocaleString("vi-VN") + "đ";
  const ngay = (iso) => (iso ? new Date(iso).toLocaleDateString("vi-VN") : "");
  const thongBao = (chu, kieu) => window.thongBao?.(chu, kieu);
  const socket = io();

  let st = null; // { config, quyen, lichSu }
  const cfg = () => st?.config;

  async function luu(thay) {
    const res = await fetch("/api/vong-quay/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(thay),
    }).catch(() => null);
    if (!res || !res.ok) thongBao("Không lưu được cài đặt vòng quay", "loi");
  }

  // URL cho OBS: từ 04-10-2026 vòng quay là một khối của Lớp phủ (trang Tính
  // năng nâng cao) — URL lớp phủ ở đầu trang đó, mục này không có ô URL riêng.

  // ---------- Quay tay ----------
  async function quay(nhanh, nut) {
    nut.disabled = true;
    setTimeout(() => (nut.disabled = false), 800);
    const res = await fetch("/api/vong-quay/quay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nhanh }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok) thongBao(d.error || "Không quay được", "loi");
  }
  $("vq-bat-dau").addEventListener("click", (e) => quay(false, e.currentTarget));
  // Tạm dừng / Tiếp tục: lượt đang quay vẫn quay xong và báo kết quả rồi mới
  // dừng; các lượt sau (quà khớp luật) xếp hàng chờ. Kết thúc: dừng ngay, bỏ
  // hàng chờ.
  const post = (url, body) =>
    fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) }).catch(() => null);
  $("vq-tam-dung").addEventListener("click", async () => {
    const res = await post("/api/vong-quay/tam-dung", { tamDung: !st?.tamDung });
    if (!res?.ok) thongBao("Không đổi được trạng thái vòng quay", "loi");
  });
  $("vq-ket-thuc").addEventListener("click", async () => {
    const res = await post("/api/vong-quay/ket-thuc");
    if (!res?.ok) thongBao("Không kết thúc được", "loi");
    else thongBao("Đã kết thúc — bỏ mọi lượt đang chờ", "xong");
  });
  function veDieuKhien() {
    const dung = Boolean(st?.tamDung);
    const nut = $("vq-tam-dung");
    nut.textContent = dung ? "Tiếp tục" : "Tạm dừng";
    nut.classList.toggle("dang-dung", dung);
    const tt = $("vq-trang-thai");
    if (tt) tt.textContent = dung ? "Đang tạm dừng — quà mới xếp hàng chờ, bấm Tiếp tục để quay" : "Quà khớp luật là vòng quay tự hiện và quay";
  }

  // ---------- Kiểu quay (hình thu nhỏ vẽ bằng bộ vẽ thật) ----------
  const kieuEl = $("vq-kieu");
  kieuEl.innerHTML = Object.entries(BanhXe.KIEU)
    .map(
      ([ma, ten], i) =>
        `<button type="button" class="vq-kieu-nut" data-kieu="${ma}"><canvas width="240" height="240"></canvas><span>${esc(ten)}</span></button>`
    )
    .join("");
  function veMauKieu() {
    const o = ["A", "B", "C", "D", "E", "F"];
    kieuEl.querySelectorAll(".vq-kieu-nut").forEach((nut) => {
      const c = nut.querySelector("canvas");
      const g = c.getContext("2d");
      g.clearRect(0, 0, c.width, c.height);
      BanhXe.ve(g, c.width, { kieu: nut.dataset.kieu, kim: cfg()?.kim || "tren", goc: -Math.PI / 2, o, thoiGian: 0 });
    });
  }
  BanhXe.khiKhungSan(() => veMauKieu());
  kieuEl.addEventListener("click", (e) => {
    const nut = e.target.closest(".vq-kieu-nut");
    if (nut) luu({ kieu: nut.dataset.kieu });
  });
  $("vq-kim").addEventListener("click", (e) => {
    const b = e.target.closest("[data-kim]");
    if (b) luu({ kim: b.dataset.kim });
  });

  // ---------- 18 bộ cấu hình ----------
  const boEl = $("vq-bo");
  boEl.innerHTML = Array.from({ length: SO_BO }, (_, i) => `<button type="button" data-bo="${i + 1}">${i + 1}</button>`).join("");
  boEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-bo]");
    if (b) luu({ cauHinhDang: Number(b.dataset.bo) });
  });

  const tieuDe = $("vq-tieu-de");
  const oEl = $("vq-o");
  oEl.innerHTML = Array.from(
    { length: TOI_DA_O },
    (_, i) => `<label><span>${i + 1}</span><input class="input" data-o="${i}" maxlength="40" /></label>`
  ).join("");
  const oInputs = [...oEl.querySelectorAll("input")];

  // Gõ thì lưu sau một nhịp; gửi đúng MỘT bộ đang mở.
  let henLuuBo = null;
  function luuBo() {
    clearTimeout(henLuuBo);
    const bo = cfg()?.cauHinhDang || 1;
    henLuuBo = setTimeout(() => luu({ bo, tieuDe: tieuDe.value, o: oInputs.map((x) => x.value) }), 400);
  }
  tieuDe.addEventListener("input", luuBo);
  oInputs.forEach((x) => x.addEventListener("input", luuBo));

  // ---------- Sửa hàng loạt ----------
  const hl = $("vq-hl");
  const moLop = (el) => {
    el.classList.remove("hidden");
    el.classList.add("flex");
    window.chotHoatAnhVao?.(el);
  };
  const dongLop = (el) => {
    el.classList.add("hidden");
    el.classList.remove("flex");
  };
  $("vq-hang-loat").addEventListener("click", () => {
    $("vq-hl-chu").value = oInputs.map((x) => x.value).filter((v, i, a) => v || a.slice(i).some(Boolean)).join("\n");
    moLop(hl);
    $("vq-hl-chu").focus();
  });
  $("vq-hl-huy").addEventListener("click", () => dongLop(hl));
  hl.addEventListener("click", (e) => e.target === hl && dongLop(hl));
  $("vq-hl-luu").addEventListener("click", () => {
    const dong = $("vq-hl-chu").value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).slice(0, TOI_DA_O);
    if (dong.length > 0 && dong.length < 2) return thongBao("Cần ít nhất 2 dòng", "loi");
    oInputs.forEach((x, i) => (x.value = dong[i] || ""));
    dongLop(hl);
    clearTimeout(henLuuBo);
    luu({ bo: cfg()?.cauHinhDang || 1, tieuDe: tieuDe.value, o: dong });
  });

  // ---------- Luật kích hoạt ----------
  const luatEl = $("vq-luat");
  const luat = () => cfg()?.kichHoat || [];
  const luuLuat = (ds) => luu({ kichHoat: ds });
  const tuyChonBo = (chon) =>
    Array.from({ length: SO_BO }, (_, i) => {
      const bo = cfg()?.cauHinh?.[i];
      const ten = bo?.tieuDe ? ` — ${bo.tieuDe}` : "";
      return `<option value="${i + 1}"${chon === i + 1 ? " selected" : ""}>Cấu hình ${i + 1}${esc(ten)}</option>`;
    }).join("");

  function veLuat() {
    const ds = luat();
    if (document.activeElement && luatEl.contains(document.activeElement)) return;
    if (!ds.length) {
      luatEl.innerHTML = `<p class="vq-trong">Chưa có luật nào — vòng quay chỉ quay khi bấm Bắt đầu / Nhanh.</p>`;
      return;
    }
    luatEl.innerHTML = ds
      .map((k) => {
        const anh = k.loai === "qua" ? (k.anh ? `<img src="${esc(k.anh)}" alt="" referrerpolicy="no-referrer" />` : "🎁") : "💎";
        const ten =
          k.loai === "qua"
            ? `Quà: ${esc(k.ten || k.giftId)}${k.kimCuong != null ? ` <small>(${k.kimCuong} xu)</small>` : ""}`
            : `Giá trị quà: <input type="number" min="0" class="input" data-sua="tu" value="${k.tu ?? 1}" /> → <input type="number" min="0" class="input" data-sua="den" placeholder="không giới hạn" value="${k.den ?? ""}" /> xu`;
        return `<div class="vq-luat-dong${k.bat ? "" : " tat"}" data-id="${esc(k.id)}">
          <span class="vq-luat-anh">${anh}</span>
          <div class="vq-luat-ten"><b>${ten}</b>
            <div class="vq-luat-tuy">
              Quay <select class="input" data-sua="cauHinh">${tuyChonBo(k.cauHinh)}</select>
              <label class="vq-cong-tac"><input type="checkbox" data-sua="moiMon"${k.moiMon ? " checked" : ""} /> Mỗi món một lượt (tối đa 10)</label>
            </div>
          </div>
          <div class="vq-luat-nut">
            <button type="button" class="lp-nut-nho${k.bat ? " dang-bat" : ""}" data-hd="bat" title="${k.bat ? "Đang bật — bấm để tắt" : "Đang tắt — bấm để bật"}">${k.bat ? "Bật" : "Tắt"}</button>
            <button type="button" class="lp-nut-nho nguy" data-hd="xoa" title="Xoá luật" aria-label="Xoá luật"><svg class="gumballz-icon gumballz-icon--xs" aria-hidden="true" focusable="false"><use href="/shared/icons.svg#gumballz-delete"></use></svg></button>
          </div>
        </div>`;
      })
      .join("");
  }

  function suaLuat(id, thay) {
    luuLuat(luat().map((k) => (k.id === id ? { ...k, ...thay } : k)));
  }
  luatEl.addEventListener("change", (e) => {
    const dong = e.target.closest(".vq-luat-dong");
    const truong = e.target.dataset.sua;
    if (!dong || !truong) return;
    const v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    suaLuat(dong.dataset.id, { [truong]: truong === "cauHinh" ? Number(v) : v });
    e.target.blur();
  });
  luatEl.addEventListener("click", async (e) => {
    const nut = e.target.closest("[data-hd]");
    const dong = e.target.closest(".vq-luat-dong");
    if (!nut || !dong) return;
    const k = luat().find((x) => x.id === dong.dataset.id);
    if (!k) return;
    if (nut.dataset.hd === "bat") suaLuat(k.id, { bat: !k.bat });
    if (nut.dataset.hd === "xoa") {
      if (!(await window.hoiDialog?.("Xoá luật kích hoạt này?", "Xoá", true))) return;
      luuLuat(luat().filter((x) => x.id !== k.id));
    }
  });
  $("vq-them-gia").addEventListener("click", () =>
    luuLuat([...luat(), { loai: "gia", tu: 100, den: null, cauHinh: cfg()?.cauHinhDang || 1, moiMon: false, bat: true }])
  );

  // Chọn quà từ kho quà của app.
  const khoEl = $("vq-kho");
  let khoQua = null;
  async function veKho() {
    if (!khoQua) khoQua = await fetch("/api/gifts").then((r) => r.json()).catch(() => []);
    const tim = GumballZTimQua.doc($("vq-kho-tim").value); // số = theo giá, chữ = theo tên (public/shared/tim-qua.js)
    const ds = (khoQua || [])
      .filter((g) => !tim || GumballZTimQua.khop(g, tim))
      .sort((a, b) => (a.diamond_count ?? 0) - (b.diamond_count ?? 0))
      .slice(0, 400);
    $("vq-kho-luoi").innerHTML = ds.length
      ? ds
          .map(
            (g) => `<button type="button" class="vq-kho-o" data-id="${esc(g.id)}" title="${esc(g.name)}">
            ${g.image_url ? `<img src="${esc(g.image_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : "🎁"}
            <span class="ten">${esc(g.name)}</span><span class="gia">${g.diamond_count ?? "?"} xu</span></button>`
          )
          .join("")
      : `<p class="vq-trong">Kho quà trống — kết nối LIVE một lần để app học danh sách quà.</p>`;
  }
  $("vq-them-qua").addEventListener("click", () => {
    moLop(khoEl);
    veKho();
    $("vq-kho-tim").focus();
  });
  $("vq-kho-tim").addEventListener("input", veKho);
  $("vq-kho-dong").addEventListener("click", () => dongLop(khoEl));
  khoEl.addEventListener("click", (e) => {
    if (e.target === khoEl) return dongLop(khoEl);
    const o = e.target.closest(".vq-kho-o");
    if (!o) return;
    const g = khoQua.find((x) => String(x.id) === o.dataset.id);
    if (!g) return;
    dongLop(khoEl);
    luuLuat([
      ...luat(),
      {
        loai: "qua",
        giftId: String(g.id),
        ten: g.name,
        anh: g.image_url || null,
        kimCuong: g.diamond_count ?? null,
        cauHinh: cfg()?.cauHinhDang || 1,
        moiMon: false,
        bat: true,
      },
    ]);
  });
  socket.on("gifts-updated", () => (khoQua = null));

  // ---------- Hiển thị ----------
  $("vq-hien-khi").addEventListener("click", (e) => {
    const b = e.target.closest("[data-hien]");
    if (b) luu({ hienKhi: b.dataset.hien });
  });
  $("vq-giay").addEventListener("change", (e) => luu({ giayKetQua: Number(e.target.value) }));
  $("vq-am").addEventListener("change", (e) => luu({ amThanh: e.target.checked }));

  // ---------- Lịch sử ----------
  function veLichSu(ds) {
    const el = $("vq-lich-su");
    if (!ds?.length) {
      el.innerHTML = `<p class="lp-goi-y">Chưa có lượt quay nào.</p>`;
      return;
    }
    el.innerHTML = ds
      .map(
        (l) => `<div class="vq-ls-dong"><span class="gio">${new Date(l.luc).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</span>
        <span class="ai">${esc(l.nguoi || (l.nguon === "tay" ? "Bấm trong app" : "—"))}${l.qua ? ` · ${esc(l.qua)}` : ""}</span>
        <span class="kq">${esc(l.ketQua)}</span></div>`
      )
      .join("");
  }
  socket.on("vong-quay-lich-su", veLichSu);

  // ---------- Vẽ theo trạng thái ----------
  let kieuCu = null;
  let kimCu = null;
  function veTatCa() {
    const c = cfg();
    if (!c) return;
    kieuEl.querySelectorAll(".vq-kieu-nut").forEach((b) => b.classList.toggle("dang-chon", b.dataset.kieu === c.kieu));
    if (kimCu !== c.kim || kieuCu === null) veMauKieu();
    kieuCu = c.kieu;
    kimCu = c.kim;
    $("vq-kim").querySelectorAll("[data-kim]").forEach((b) => b.classList.toggle("dang-chon", b.dataset.kim === c.kim));
    boEl.querySelectorAll("[data-bo]").forEach((b) => {
      const i = Number(b.dataset.bo);
      b.classList.toggle("dang-chon", i === c.cauHinhDang);
      b.classList.toggle("co", (c.cauHinh[i - 1]?.o || []).some(Boolean));
    });
    const bo = c.cauHinh[c.cauHinhDang - 1] || { tieuDe: "", o: [] };
    // Đang gõ ở đâu thì đừng đè lên ô đó.
    const dangGo = document.activeElement;
    if (dangGo !== tieuDe) tieuDe.value = bo.tieuDe || "";
    oInputs.forEach((x, i) => {
      if (dangGo !== x) x.value = bo.o[i] || "";
    });
    veLuat();
    $("vq-hien-khi").querySelectorAll("[data-hien]").forEach((b) => b.classList.toggle("dang-chon", b.dataset.hien === c.hienKhi));
    if (document.activeElement !== $("vq-giay")) $("vq-giay").value = c.giayKetQua;
    $("vq-am").checked = c.amThanh;
  }

  socket.on("vong-quay", (s) => {
    const boCu = cfg()?.cauHinhDang;
    st = s;
    // Đổi sang bộ khác: bỏ lượt lưu đang chờ của bộ cũ, kẻo chữ bộ cũ ghi đè
    // sang bộ mới.
    if (boCu && boCu !== s?.config?.cauHinhDang) clearTimeout(henLuuBo);
    veTatCa();
    veDieuKhien();
    veLichSu(s?.lichSu);
    window.appReady?.();
  });

  // ---------- Thẻ quyền dùng (chép từ hu-qua-admin.js) ----------
  let quyen = null;
  let loi = null;
  // Hình trên thẻ gói: hình VÒNG QUAY (vẽ sẵn bằng chính bộ vẽ, kiểu Thiên
  // thần — icon-vong-quay.png), thẻ Trọn đời thêm vương miện.
  const HINH_TINH_NANG = "/vong-quay-admin/icon-vong-quay.png";
  function theGoi(g) {
    const ten = g.ten || `${g.ngay} ngày`;
    const hinh = `<img class="lp-goi-anh lp-goi-icon" src="${HINH_TINH_NANG}" alt="" draggable="false" />${g.tronDoi ? '<i class="lp-goi-vuong" aria-hidden="true">👑</i>' : ""}`;
    return `<button type="button" class="lp-goi-nut${g.tronDoi ? " tron-doi" : ""}" data-ngay="${g.ngay}" title="Mua ${esc(ten)} — ${tien(g.gia)}">
      <span class="lp-goi-dau"><b class="lp-goi-ten">${esc(ten)}</b>${g.phu ? `<span class="lp-goi-phu">${esc(g.phu)}</span>` : ""}</span>
      <span class="lp-goi-giam${g.giam ? "" : " trong"}${g.giaPartner ? " partner" : ""}">${g.giam ? `${g.giaPartner ? "Partner " : ""}-${g.giam}%` : ""}</span>
      <span class="lp-goi-hinh">${hinh}</span>
      <span class="lp-goi-gia">${tien(g.gia)}</span>
      <s class="lp-goi-goc${g.giaGoc > g.gia ? "" : " trong"}">${g.giaGoc > g.gia ? tien(g.giaGoc) : ""}</s>
      ${
        g.tronDoi || g.uuDai
          ? `<span class="lp-goi-chan vang"><span aria-hidden="true">👑</span>${esc(g.uuDai || "Dùng mãi mãi")}</span>`
          : `<span class="lp-goi-chan">≈ ${tien(Math.round(g.gia / Math.max(1, g.ngay)))} / ngày</span>`
      }
    </button>`;
  }

  async function hoiQuyen(lamMoi = false) {
    const s = await fetch(`/api/tinh-nang${lamMoi ? "?lamMoi=1" : ""}`)
      .then((r) => r.json())
      .catch(() => null);
    loi = s?.loi || (s ? null : "Không hỏi được trạng thái.");
    quyen = s?.tinhNang?.find((t) => t.ma === MA) || null;
    veQuyen(s);
  }

  function veQuyen(s) {
    const nhan = $("vq-quyen-nhan");
    const chu = $("vq-quyen-chu");
    const nutThu = $("vq-dung-thu");
    const goi = $("vq-goi");
    const loiEl = $("vq-quyen-loi");
    // Máy chủ chưa biết tính năng này (website chưa cập nhật) cũng rơi vào
    // đây: danh sách tính năng về đủ mà không có mục "vong-quay".
    const chuaCoMuc = s && s.dangNhap && Array.isArray(s.tinhNang) && !quyen && !loi;
    const chuaCo = /\b404\b/.test(loi || "") || chuaCoMuc;
    loiEl.hidden = !loi && !chuaCoMuc;
    loiEl.textContent = chuaCo
      ? "Máy chủ TODO-GumballZ-domain chưa có tính năng này (website chưa được cập nhật). Dùng thử và mua gói sẽ mở ngay khi website cập nhật xong — không cần cài lại app."
      : loi
        ? `Chưa hỏi được máy chủ: ${loi}${quyen ? " — đang dùng trạng thái đã lưu." : ""}`
        : "";
    if (s && !s.dangNhap) {
      nhan.className = "lp-nhan-quyen";
      nhan.textContent = "";
      chu.textContent = "Kích hoạt key GumballZ Live để dùng Vòng quay — key vĩnh viễn, không còn dùng thử hay mua gói.";
      nutThu.hidden = true;
      goi.hidden = true;
      return;
    }
    if (!quyen) {
      nhan.textContent = "";
      chu.textContent = loi || chuaCoMuc ? "Chưa biết trạng thái Vòng quay." : "Đang kiểm tra quyền dùng…";
      nutThu.hidden = true;
      goi.hidden = true;
      return;
    }
    const tt = quyen.trangThai;
    nhan.className = `lp-nhan-quyen ${quyen.duocDung ? "ok" : tt === "chua-dung-thu" ? "" : "het"}`;
    nhan.textContent =
      tt === "chua-dung-thu" ? "Chưa dùng" : !quyen.duocDung ? "Hết hạn" : quyen.tronDoi ? "Trọn đời" : tt === "da-mua" ? "Đã mua" : "Dùng thử";
    if (quyen.tronDoi && quyen.duocDung) {
      chu.innerHTML = "Đã mua <b>trọn đời</b> — Vòng quay dùng mãi mãi, kèm mọi tính năng mới của Vòng quay.";
      nutThu.hidden = true;
      goi.hidden = true;
      return;
    }
    if (tt === "chua-dung-thu") {
      chu.innerHTML = `Vòng quay trúng thưởng hiện lên OBS khi người xem tặng đúng quà. <b>Dùng thử miễn phí ${quyen.dungThuNgay || 30} ngày</b>, sau đó mua theo gói.`;
    } else if (quyen.quaHanTrongPhien) {
      chu.innerHTML = `Đã hết hạn ngày ${ngay(quyen.hetHan)} — vòng quay <b>vẫn chạy tới khi tắt app</b> để không cắt ngang buổi live. Gia hạn để dùng tiếp lần sau.`;
    } else if (quyen.duocDung) {
      chu.innerHTML = `${tt === "da-mua" ? "Đã mua" : "Đang dùng thử"} — dùng tới <b>${ngay(quyen.hetHan)}</b> (còn ${quyen.conNgay} ngày). Mua thêm thì số ngày nối tiếp sau hạn hiện tại.`;
    } else {
      chu.innerHTML = `Đã hết hạn ngày ${ngay(quyen.hetHan)}. Vòng quay không hiện trên OBS cho tới khi gia hạn.`;
    }
    nutThu.hidden = tt !== "chua-dung-thu";
    goi.hidden = false;
    goi.innerHTML = (quyen.goi || []).map(theGoi).join("");
  }

  $("vq-quyen-lam-moi").addEventListener("click", () => hoiQuyen(true));
  $("vq-dung-thu").addEventListener("click", async (e) => {
    const nut = e.currentTarget;
    nut.disabled = true;
    const res = await fetch("/api/tinh-nang/dung-thu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ma: MA }),
    }).catch(() => null);
    nut.disabled = false;
    const d = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok) return thongBao(d.error || "Không bắt đầu dùng thử được", "loi");
    thongBao("Đã mở Vòng quay may mắn — dùng thử 30 ngày", "xong");
    quyen = d.tinhNang?.find((t) => t.ma === MA) || quyen;
    loi = null;
    veQuyen(d);
  });

  const muaEl = $("vq-mua");
  let donDang = null;
  let henHoi = null;
  $("vq-goi").addEventListener("click", async (e) => {
    const nut = e.target.closest(".lp-goi-nut");
    if (!nut) return;
    nut.disabled = true;
    const res = await fetch("/api/tinh-nang/mua", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ma: MA, ngay: Number(nut.dataset.ngay) }),
    }).catch(() => null);
    nut.disabled = false;
    const d = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok) return thongBao(d.error || "Không đặt được đơn", "loi");
    donDang = d;
    $("vq-mua-ten").textContent = `Mua ${d.tieuDe || "Vòng quay may mắn"}`;
    $("vq-mua-gia").textContent = tien(d.amount);
    $("vq-mua-qr").src = d.vietQrUrl || "";
    $("vq-mua-nh").textContent = d.bank?.bankCode || "";
    $("vq-mua-stk").textContent = d.bank?.accountNumber || "";
    $("vq-mua-chutk").textContent = d.bank?.accountName || "";
    $("vq-mua-sotien").textContent = tien(d.amount);
    $("vq-mua-noidung").textContent = d.orderCode;
    $("vq-mua-trang-thai").textContent = "Đang chờ tiền về…";
    moLop(muaEl);
    clearInterval(henHoi);
    henHoi = setInterval(hoiDon, 4000);
  });
  function dongMua() {
    clearInterval(henHoi);
    henHoi = null;
    donDang = null;
    dongLop(muaEl);
  }
  async function hoiDon() {
    if (!donDang) return;
    const ma = donDang.orderCode;
    const d = await fetch(`/api/tinh-nang/don/${encodeURIComponent(ma)}`)
      .then((r) => r.json())
      .catch(() => null);
    if (!donDang || donDang.orderCode !== ma || !d?.don) return;
    const s = d.don.status;
    if (s === "PAID") {
      dongMua();
      quyen = d.trangThai?.tinhNang?.find((t) => t.ma === MA) || quyen;
      veQuyen(d.trangThai);
      thongBao(quyen?.tronDoi ? "Đã nhận tiền — Vòng quay trọn đời" : `Đã nhận tiền — Vòng quay dùng tới ${ngay(quyen?.hetHan)}`, "xong");
    } else if (s === "UNDERPAID") {
      $("vq-mua-trang-thai").textContent = "Đã nhận tiền nhưng THIẾU — liên hệ Zalo để được xử lý.";
    } else if (s === "EXPIRED" || s === "CANCELLED") {
      $("vq-mua-trang-thai").textContent = "Đơn đã hết hạn. Đóng lại và bấm mua lần nữa.";
      clearInterval(henHoi);
    }
  }
  $("vq-mua-dong").addEventListener("click", dongMua);
  $("vq-mua-kiem-tra").addEventListener("click", hoiDon);
  muaEl.addEventListener("click", (e) => e.target === muaEl && dongMua());
  document.addEventListener("visibilitychange", () => !document.hidden && donDang && hoiDon());
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    [hl, khoEl].forEach(dongLop);
  });

  hoiQuyen(true);
})();
