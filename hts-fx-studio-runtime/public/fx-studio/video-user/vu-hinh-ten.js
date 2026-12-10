// Thiết kế hiệu ứng video User — TÊN TRÊN KHUNG VINH DANH DO AI VẼ (thay hình tên canvas đợt 3).
// Thiết kế: docs/thiet-ke-video-user-ten-ai.md (mục 2.3, 2.4, 4).
//
//   FX.vuHinhTen.sauVeDuAn(rootEl, da, { taiLai })  sau mỗi lần trang dự án vẽ lại: tìm [data-vu-hinh-ten-khoi]
//                                                    dưới thẻ khung → dòng "Tên trên khung: … · AI vẽ" + nút
//                                                    "✨ Vẽ lại tên bằng AI · 25 KC" (khung chưa có tên: "✨ Vẽ tên…")
//   FX.vuHinhTen.ganSua(el, vs)                      trình sửa → tab Chữ & khung → nhóm "Tên trên khung"
//                                                    (el = [data-vu-hinh-ten], vs = FX.vuSua)
//   FX.vuHinhTen.taiMauChu(ten, { hanMs })           wizard: dựng ẢNH MẪU CHỮ tại máy + tải lên → key tai-len/
//                                                    (null khi bundle cũ / lỗi — máy chủ tự dựng mẫu)
//
// Tên là một phần NGHỆ THUẬT của ảnh khung, do gpt-image vẽ. Để AI chép đúng từng ký tự (emoji, ꧁𝘛𝘪𝘬꧂, dấu
// tiếng Việt), máy dựng một ảnh mẫu chữ (StudioVe.veMauChuTen — bundle, cùng nguồn với web
// mau-chu-may-khach.ts), tải lên /api/video/anh rồi gửi key kèm hành động "ve-ten-khung".
// Sửa tên = AI vẽ lại khung với tên mới: trừ KC theo giá sửa ảnh (da.gia.veTen / khungTen.giaVeTen), AI lỗi
// thì máy chủ tự hoàn. KHÔNG còn tự in tên, không còn "Đổi tên · miễn phí", không chữ phủ chỉnh được.
// Xác nhận bằng hộp hỏi riêng của app (FX.vu.hoi), không confirm().
(() => {
  const vu = FX.vu;
  const thoat = FX.thoat;
  const TEN_TOI_DA = 40;
  const TRANG_THAI_VE = new Set(["CHO_DUYET", "DA_DUNG", "XONG"]);
  const CHO_XEM_MS = 300;

  // Nháp tên trong hộp (giữ khi khách bấm Huỷ ở hộp hỏi / gửi lỗi): khoá "id:luc" → chuỗi.
  const nhapTen = new Map();

  // ---------------- CSS riêng (một lần) ----------------
  function napCss() {
    if (document.getElementById("vu-ten-khung-css")) return;
    const st = document.createElement("style");
    st.id = "vu-ten-khung-css";
    // Hộp vẽ lại nằm trong #ch-hop (ngoài #video-user) → luật của hộp gắn với .vu-tk-hop, không tiền tố #video-user.
    st.textContent = `
#video-user .vu-tk { display: flex; flex-direction: column; gap: 8px; margin: 8px 0 0; }
.vu-tk-dong { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 12px; color: var(--vu-mo); line-height: 1.45; }
.vu-tk-dong b { color: var(--vu-chu); font-weight: 700; word-break: break-word; }
.vu-tk-nhan-ai { color: var(--vu-vang); font-weight: 600; }
.vu-tk-loi { color: var(--vu-do); }
#video-user .vu-tk-tom { display: flex; align-items: center; gap: 10px; }
#video-user .vu-tk-anh { flex: 0 0 auto; width: 56px; height: 56px; border-radius: 8px; overflow: hidden; display: grid; place-items: center; }
#video-user .vu-tk-anh img { width: 100%; height: 100%; object-fit: contain; display: block; }
#video-user .vu-tk button { width: 100%; }
.vu-tk-goi-y { margin: 0; font-size: 11px; line-height: 1.45; color: var(--vu-mo); }
.vu-tk-hop h3 { margin: 0 0 10px; font-size: 17px; padding-right: 26px; }
.vu-tk-hop { display: flex; flex-direction: column; gap: 10px; }
.vu-tk-hop .vu-tk-nhan { font-size: 12px; font-weight: 700; color: var(--vu-mo); }
.vu-tk-hop .vu-tk-o { position: relative; }
.vu-tk-hop .vu-tk-o input { width: 100%; box-sizing: border-box; padding: 9px 64px 9px 10px; font-size: 15px; margin: 0; }
.vu-tk-hop .vu-tk-dem { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); font-size: 11px; color: var(--vu-mo); pointer-events: none; }
.vu-tk-hop .vu-tk-dem.qua { color: var(--vu-do); }
.vu-tk-hop .vu-tk-mau { display: grid; place-items: center; min-height: 64px; padding: 6px; border-radius: 8px; border: 1px solid var(--vu-vien); background: #fff; }
.vu-tk-hop .vu-tk-mau img { display: block; max-width: 100%; max-height: 90px; height: auto; }
.vu-tk-hop .vu-tk-mau .vu-tk-dong { color: #555; justify-content: center; }
.vu-tk-hop .vu-tk-mau.trong { background: #ffffff08; }
.vu-tk-hop .vu-tk-mau.trong .vu-tk-dong { color: var(--vu-mo); }
.vu-tk-hop .vu-tk-nut { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }
.vu-tk-hop .vu-tk-nut button { padding: 8px 16px; }
.vu-tk-hop .vu-lien-ket { background: none; padding: 0; color: var(--vu-lam); font-weight: 600; text-decoration: underline; cursor: pointer; }
.vu-tk-quay { width: 12px; height: 12px; border-radius: 50%; border: 2px solid #ffffff33; border-top-color: var(--vu-vang); animation: vu-tk-quay .8s linear infinite; flex: 0 0 auto; }
@keyframes vu-tk-quay { to { transform: rotate(360deg); } }
`;
    document.head.appendChild(st);
  }

  // ---------------- tiện ích ----------------
  const demKyTu = (s) => (vu.demKyTu ? vu.demKyTu(s) : Array.from(s || "").length);
  const kc = (n) => (vu.kc ? vu.kc(n) : `${Number(n) || 0} KC`);
  // "nhân vật x đội" quá TEN_TOI_DA ký tự (máy chủ chỉ nhận ≤ 40) thì chỉ lấy tên nhân vật.
  const tenMacDinhDa = (da) => {
    const ghep = da.tenDoi ? `${da.tenNhanVat} x ${da.tenDoi}` : da.tenNhanVat || "";
    return demKyTu(ghep) <= TEN_TOI_DA ? ghep : da.tenNhanVat || "";
  };
  // Số dư: ưu tiên ví tài khoản giao diện đang giữ (cập nhật ngay sau mỗi việc AI), thiếu thì số dự phòng.
  const soDuVi = (duPhong) => {
    const v = FX.taiKhoan?.lay?.()?.vi?.soDu;
    if (typeof v === "number") return v;
    return typeof duPhong === "number" ? duPhong : null;
  };
  const loiTen = (ten) => {
    if (!ten) return "Nhập tên để AI vẽ lên khung.";
    if (demKyTu(ten) > TEN_TOI_DA) return `Tên tối đa ${TEN_TOI_DA} ký tự.`;
    return "";
  };

  // ---------------- ẢNH MẪU CHỮ ----------------
  // Bundle cũ (trước bản tên AI) không có veMauChuTen → null: vẫn gửi được, máy chủ tự dựng mẫu.
  async function napVeMau() {
    try {
      const ve = await vu.napVe();
      return typeof ve?.veMauChuTen === "function" ? ve : null;
    } catch {
      return null;
    }
  }
  // → { blob, thieu: string[] } | null
  async function dungMau(ten) {
    const ve = await napVeMau();
    if (!ve) return null;
    const kq = await ve.veMauChuTen(ten);
    return kq?.blob ? { blob: kq.blob, thieu: Array.isArray(kq.thieu) ? kq.thieu : [] } : null;
  }
  // Dựng + tải lên → key "studio/<acc>/tai-len/…" hoặc null (lỗi / bundle cũ / quá giờ). Không bao giờ ném.
  async function taiMauChu(ten, { hanMs = 20_000 } = {}) {
    const t = String(ten || "").trim();
    if (!t) return null;
    const huy = typeof AbortController === "function" ? new AbortController() : null;
    let hen = null;
    const viec = (async () => {
      const m = await dungMau(t);
      if (!m) return null;
      const tep = new File([m.blob], "mau-ten.png", { type: "image/png" });
      const r = await vu.taiTep("/api/video/anh", tep, huy ? { huy: huy.signal } : {});
      return typeof r?.key === "string" && r.key ? r.key : null;
    })();
    const quaGio = new Promise((xong) => {
      hen = setTimeout(() => {
        huy?.abort();
        xong(null);
      }, hanMs);
    });
    try {
      return await Promise.race([viec, quaGio]);
    } catch (e) {
      console.warn("[video-user] ảnh mẫu chữ:", e);
      return null;
    } finally {
      clearTimeout(hen);
    }
  }

  // ---------------- hộp "Vẽ lại tên bằng AI" (#ch-hop) ----------------
  // o = { khoa, tenDau, tenHienTai, chuaCoTen, gia, soDu: () => number|null, khiGui: async (ten) => void }
  // Bấm "Vẽ lại" → đóng hộp, hỏi xác nhận bằng FX.vu.hoi; Huỷ thì mở lại hộp với tên đang gõ. Đồng ý →
  // mở lại hộp ở trạng thái "Đang gửi…" rồi gọi khiGui; lỗi hiện ngay trong hộp, xong thì đóng hộp.
  function moHop(o, { loi = "", dangGui = false } = {}) {
    napCss();
    let ten = nhapTen.has(o.khoa) ? nhapTen.get(o.khoa) : o.tenDau || "";
    const tieuDe = o.chuaCoTen ? "Vẽ tên lên khung bằng AI" : "Vẽ lại tên trên khung bằng AI";
    const the = FX.hop.mo(
      `<div class="vu-tk-hop">
        <h3>${thoat(tieuDe)}</h3>
        <label class="vu-tk-nhan" for="vu-tk-ten">Tên trên khung</label>
        <div class="vu-tk-o"><input type="text" id="vu-tk-ten" data-ht="ten" maxlength="160" value="${thoat(ten)}" placeholder="Tên người được vinh danh" spellcheck="false" autocomplete="off">
          <span class="vu-tk-dem" data-ht-dem></span></div>
        <div class="vu-tk-dong vu-tk-loi" data-ht-loi-ten hidden></div>
        <div class="vu-tk-nhan">Mẫu chữ AI sẽ chép:</div>
        <div class="vu-tk-mau" data-ht-mau><div class="vu-tk-dong"><span class="vu-tk-quay"></span>Đang dựng mẫu chữ…</div></div>
        <div class="vu-tk-dong" data-ht-thieu hidden></div>
        <p class="vu-tk-goi-y">AI vẽ lại chữ tên dưới khung (cùng phong cách khung, cả icon trong tên); phần ngoài vùng tên giữ nguyên. Mất khoảng 1–2 phút. Không ưng thì vẽ lại hoặc chọn lại bản cũ.</p>
        <div class="vu-tk-dong" data-ht-vi hidden></div>
        <div class="vu-tk-dong vu-tk-loi" data-ht-loi hidden></div>
        <div class="vu-tk-nut">
          <button type="button" class="phu" data-ht="huy">Huỷ</button>
          <button type="button" class="vu-nut-vang" data-ht="ve"></button>
        </div>
      </div>`,
      { khiDong: () => donDep() },
    );
    const q = (s) => the.querySelector(s);
    const input = q('[data-ht="ten"]');
    const nutVe = q('[data-ht="ve"]');
    let urlMau = null;
    let henMau = null;
    let lanMau = 0;
    let gui = dangGui;
    const donDep = () => {
      clearTimeout(henMau);
      lanMau++;
      if (urlMau) URL.revokeObjectURL(urlMau);
      urlMau = null;
    };
    const conMo = () => the.isConnected && FX.hop.dangMo() && the.contains(input);
    const hienLoi = (chu) => {
      const l = q("[data-ht-loi]");
      l.hidden = !chu;
      l.textContent = chu || "";
    };

    const capNhat = () => {
      const t = ten.trim();
      const n = demKyTu(t);
      const dem = q("[data-ht-dem]");
      dem.textContent = `${n}/${TEN_TOI_DA} ký tự`;
      dem.classList.toggle("qua", n > TEN_TOI_DA);
      const lt = q("[data-ht-loi-ten]");
      const loiT = t || input.dataset.daGo ? loiTen(t) : "";
      lt.hidden = !loiT;
      lt.textContent = loiT;
      const sd = o.soDu();
      const thieuKc = typeof sd === "number" && sd < o.gia;
      const vi = q("[data-ht-vi]");
      vi.hidden = !thieuKc;
      vi.innerHTML = thieuKc
        ? `<span class="vu-tk-loi">Không đủ KC — cần ${thoat(kc(o.gia))}, ví còn ${thoat(kc(sd))}.</span> <button type="button" class="vu-lien-ket" data-ht="nap">Nạp KC</button>`
        : "";
      const trung = !!o.tenHienTai && t === o.tenHienTai;
      nutVe.disabled = gui || !!loiTen(t) || thieuKc;
      nutVe.textContent = gui ? "Đang gửi…" : `${trung ? "Vẽ lại tên này" : o.chuaCoTen ? "Vẽ tên" : "Vẽ lại"} · ${kc(o.gia)}`;
      nutVe.title = trung ? "Tên giống tên đang có — AI vẽ lại tên này (khi chữ trên khung chưa đúng)." : "";
      input.disabled = gui;
    };

    const xemMau = () => {
      clearTimeout(henMau);
      henMau = setTimeout(async () => {
        const lan = ++lanMau;
        const oMau = q("[data-ht-mau]");
        const oThieu = q("[data-ht-thieu]");
        const t = ten.trim();
        if (loiTen(t)) {
          oMau.classList.add("trong");
          oMau.innerHTML = `<div class="vu-tk-dong">${thoat(t ? `Tên tối đa ${TEN_TOI_DA} ký tự.` : "Nhập tên để xem mẫu chữ.")}</div>`;
          oThieu.hidden = true;
          return;
        }
        try {
          const m = await dungMau(t);
          if (lan !== lanMau || !conMo()) return;
          if (!m) {
            oMau.classList.add("trong");
            oMau.innerHTML = '<div class="vu-tk-dong">Bản app này chưa xem trước được mẫu chữ — máy chủ tự dựng mẫu khi vẽ.</div>';
            oThieu.hidden = true;
            return;
          }
          if (urlMau) URL.revokeObjectURL(urlMau);
          urlMau = URL.createObjectURL(m.blob);
          oMau.classList.remove("trong");
          oMau.innerHTML = `<img alt="Mẫu chữ của tên" src="${thoat(urlMau)}">`;
          oThieu.hidden = !m.thieu.length;
          oThieu.innerHTML = m.thieu.length
            ? `<span class="vu-tk-loi">Máy này thiếu phông cho: ${thoat(m.thieu.join(" "))} — AI vẫn được nhắc đúng ký tự, nhưng có thể vẽ lệch.</span>`
            : "";
        } catch (e) {
          if (lan !== lanMau || !conMo()) return;
          oMau.classList.add("trong");
          oMau.innerHTML = `<div class="vu-tk-dong vu-tk-loi">${thoat(e?.message || "Không dựng được mẫu chữ.")}</div>`;
        }
      }, CHO_XEM_MS);
    };

    const ve = async () => {
      const t = ten.trim();
      if (gui || loiTen(t)) return;
      nhapTen.set(o.khoa, ten);
      FX.hop.dong();
      const ok = await vu.hoi({
        tieuDe: o.chuaCoTen ? "Vẽ tên bằng AI?" : "Vẽ lại tên bằng AI?",
        html: `<p>Tên mới: <b>${thoat(t)}</b></p><p>Trừ ${thoat(kc(o.gia))}. AI lỗi thì tự hoàn KC.</p>`,
        dongY: `${o.chuaCoTen ? "Vẽ tên" : "Vẽ lại"} · ${kc(o.gia)}`,
        huy: "Huỷ",
      });
      if (!ok) return void moHop(o);
      const hop = moHop(o, { dangGui: true });
      try {
        await o.khiGui(t);
        nhapTen.delete(o.khoa);
        if (hop.conMo()) FX.hop.dong();
      } catch (e) {
        // can-dang-nhap / thieu-kc: FX.api đã mở hộp đăng nhập / nạp KC (nằm trên hộp này).
        const chu = e?.message || "Không gửi được yêu cầu.";
        if (hop.conMo()) hop.loi(chu);
        else FX.thongBao?.(thoat(chu), "loi", 5);
      }
    };

    input.addEventListener("input", () => {
      ten = input.value;
      input.dataset.daGo = "1";
      nhapTen.set(o.khoa, ten);
      hienLoi("");
      capNhat();
      xemMau();
    });
    // Phím trong ô tên không lọt ra phím tắt của trình sửa (Space phát / Delete xoá đoạn…); Esc đóng hộp.
    input.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Enter") ve();
      else if (ev.key === "Escape") FX.hop.dong();
    });
    // Gắn vào khối của lần mở này (thẻ #ch-hop dùng lại qua mọi hộp — gắn vào thẻ là chồng sự kiện cũ).
    q(".vu-tk-hop").addEventListener("click", (ev) => {
      const n = ev.target.closest("[data-ht]");
      if (!n || n.disabled || n === input) return;
      const hd = n.dataset.ht;
      if (hd === "huy") FX.hop.dong();
      else if (hd === "ve") ve();
      else if (hd === "nap") FX.moNapKc?.({ can: o.gia, co: o.soDu() ?? undefined }, { khiXong: () => conMo() && capNhat() });
    });

    capNhat();
    if (loi) hienLoi(loi);
    xemMau();
    if (!gui) setTimeout(() => conMo() && input.focus({ preventScroll: true }), 0);
    return {
      conMo,
      loi: (chu) => {
        gui = false;
        capNhat();
        hienLoi(chu);
      },
    };
  }

  // Câu tóm tắt "Tên trên khung: … · AI vẽ" (dùng chung trang dự án + trình sửa).
  function htmlDongTen({ tenAi, chuaCoTen, banCu }) {
    if (tenAi)
      return `<div class="vu-tk-dong">Tên trên khung: <b>${thoat(tenAi)}</b><span class="vu-tk-nhan-ai">· ${banCu ? "bản in cũ" : "AI vẽ"}</span></div>`;
    if (chuaCoTen) return '<div class="vu-tk-dong">Khung này chưa có tên. AI sẽ vẽ tên thành chữ nổi dưới khung, cùng phong cách với khung.</div>';
    return '<div class="vu-tk-dong">Tên trên khung do AI vẽ cùng khung.</div>';
  }
  const chuNut = (chuaCoTen, gia) => `${chuaCoTen ? "✨ Vẽ tên bằng AI" : "✨ Vẽ lại tên bằng AI"} · ${kc(gia)}`;

  // ======================================================================
  // Trang dự án
  // ======================================================================
  function sauVeDuAn(rootEl, da, tuyChon = {}) {
    if (!rootEl || !da) return;
    const el = rootEl.querySelector("[data-vu-hinh-ten-khoi]");
    if (!el) return;
    if (!da.khungAi || !Array.isArray(da.khungs) || !da.khungs.length) return void (el.innerHTML = "");
    const chiSo = Number(el.dataset.chiSo);
    const k = da.khungs[chiSo];
    if (!k) return void (el.innerHTML = "");
    napCss();
    const id = da.id;
    const dangDung = chiSo === da.khungs.length - 1;
    const dangChay = vu.DANG_CHAY?.has?.(da.trangThai) || ["CHO", "DANG_CHAY"].includes(da.job?.trangThai);
    const duocVe = dangDung && TRANG_THAI_VE.has(da.trangThai) && !dangChay;
    const tenAi = k.tenAi ?? null;
    const chuaCoTen = !!k.chuaCoTen;
    const gia = Number(da.gia?.veTen ?? da.gia?.sua) || 0;
    const taiLai = () => (typeof tuyChon.taiLai === "function" ? tuyChon.taiLai() : null);

    el.innerHTML = `<div class="vu-tk">${htmlDongTen({ tenAi, chuaCoTen, banCu: !!k.tenGhep && tenAi === k.tenGhep?.ten })}
      ${duocVe ? `<button type="button" class="vu-nut-vien" data-ht-ve>${thoat(chuNut(chuaCoTen, gia))}</button>` : ""}
      ${!dangDung ? '<p class="vu-tk-goi-y">Bản cũ — dùng lại bản này rồi mới vẽ lại tên được.</p>' : ""}</div>`;
    el.querySelector("[data-ht-ve]")?.addEventListener("click", () =>
      moHop({
        khoa: `${id}:${k.luc}`,
        tenDau: tenAi || tenMacDinhDa(da),
        tenHienTai: tenAi,
        chuaCoTen,
        gia,
        soDu: () => soDuVi(da.vi?.soDu),
        khiGui: async (ten) => {
          const mauKey = await taiMauChu(ten);
          await FX.api(
            `/api/video/du-an/${encodeURIComponent(id)}`,
            { hanhDong: "ve-ten-khung", ten, chiSo, luc: k.luc, ...(mauKey ? { mauKey } : {}) },
            "POST",
            { sauDangNhap: taiLai, sauNapKc: taiLai },
          );
          FX.thongBao?.("Đã gửi cho AI — đang vẽ lại tên trên khung (khoảng 1–2 phút).", "ok", 4);
          await taiLai();
        },
      }),
    );
  }

  // ======================================================================
  // Trình sửa — tab Chữ & khung → nhóm "Tên trên khung"
  // ======================================================================
  const idSua = (vs) => (typeof vs.idDuAn === "function" ? vs.idDuAn() : vs.du?.id);

  function ganSua(el, vs) {
    if (!el || !vs?.du) return;
    const kt = vs.du.khungTen;
    if (!kt) return void (el.innerHTML = "");
    napCss();
    const id = idSua(vs);
    const gia = Number(kt.giaVeTen) || 0;
    const tenAi = kt.tenAi ?? null;
    const chuaCoTen = !!kt.chuaCoTen;
    const ban = typeof vs.dangTaoThem === "function" && vs.dangTaoThem();
    const anh = vs.du.khung;
    el.innerHTML = `<div class="vu-tk" style="margin:0 0 10px">
      <div class="vu-tk-tom">${anh ? `<span class="vu-tk-anh vu-o-co"><img src="${thoat(anh)}" alt="" loading="lazy"></span>` : ""}${htmlDongTen({ tenAi, chuaCoTen, banCu: !!kt.daGhep && tenAi === kt.daGhep?.ten })}</div>
      <button type="button" class="phu nho" data-ht-ve ${ban ? 'disabled title="AI đang tạo thêm — đợi xong đã"' : ""}>${thoat(chuNut(chuaCoTen, gia))}</button>
      <p class="vu-tk-goi-y">Tên là một phần của ảnh khung — muốn đổi tên thì AI vẽ lại khung với tên mới. Chữ tên tuỳ biến (nếu bật) là lớp chữ riêng, không phải tên trên khung.</p></div>`;
    el.querySelector("[data-ht-ve]")?.addEventListener("click", () => {
      if (vs.dangTaoThem?.()) return vs.thongBao?.("AI đang tạo thêm — đợi xong đã.", true);
      moHop({
        khoa: `${id}:${kt.luc}`,
        tenDau: tenAi || kt.tenMacDinh || "",
        tenHienTai: tenAi,
        chuaCoTen,
        gia,
        soDu: () => soDuVi(Number(vs.du?.taoThem?.viKc)),
        khiGui: async (ten) => {
          if (vs.dangTaoThem?.()) throw new Error("AI đang tạo thêm — đợi xong đã.");
          // Bản dựng chưa lưu đi kèm (máy chủ lưu trước như "tao-them").
          const edit = vs.banGui();
          const loi = vs.kiem?.(edit);
          if (loi) throw new Error("Bản sửa đang lỗi, chưa gửi được: " + loi);
          const mauKey = await taiMauChu(ten);
          await FX.api(
            `/api/video/du-an/${encodeURIComponent(id)}`,
            { hanhDong: "ve-ten-khung", ten, chiSo: kt.chiSo, luc: kt.luc, edit, ...(mauKey ? { mauKey } : {}) },
            "POST",
          );
          vs.thongBao?.("Đã gửi cho AI — đang vẽ lại tên trên khung, xong sẽ tự nạp lại");
          await vs.napLai(); // lõi thấy taoThem.dangChay → tự hỏi vòng tới khi xong
        },
      });
    });
  }

  FX.vuHinhTen = { sauVeDuAn, ganSua, taiMauChu };
})();
