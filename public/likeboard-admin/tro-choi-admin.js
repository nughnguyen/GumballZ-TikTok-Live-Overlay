// Trò chơi Trộm & Trả quà trên Hủ quà — quyền dùng + chế độ kích hoạt (28-10-2026).
//
//   • Quyền: tính năng trả phí "tro-choi-hu" (dùng thử 30 ngày một lần mỗi tài
//     khoản, rồi mua TRỌN ĐỜI bằng KC — giá do website tính, 2 tháng đầu giảm).
//     Chưa mở thì mọi quà rơi vào hủ như thường, nút Thử trả lời 403.
//   • Chế độ (config.hu.troChoi.cheDo): "chuyen-nghiep" (mặc định) — mỗi phe
//     một quà gọi (kichTrom / kichCuu), món tặng tiếp trong 5 giây quyết định
//     bậc; "thu-cong" — danh sách quà như cũ (.hu-tc-hai-phe). Logic chạy ở
//     server/lop-phu.js (xetTroChoi / nhanComboBuoc).
(function () {
  const MA = "tro-choi-hu";
  const $ = (id) => document.getElementById(id);
  const A = () => window.LopPhuAdmin;
  const esc = (x) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const so = (n) => Number(n || 0).toLocaleString("vi-VN");
  const ngay = (iso) => (iso ? new Date(iso).toLocaleDateString("vi-VN") : "");
  const thongBao = (chu, kieu) => window.thongBao?.(chu, kieu);
  const theTc = $("hu-tro-choi");
  if (!theTc || !$("tc-goi")) return;

  // ---------- Quyền dùng ----------
  let quyen = null;
  let loi = null;
  let dangNhap = true;

  async function hoi(lamMoi = false) {
    const st = await fetch(`/api/tinh-nang${lamMoi ? "?lamMoi=1" : ""}`).then((r) => r.json()).catch(() => null);
    dangNhap = st ? st.dangNhap !== false : true;
    loi = st?.loi || (st ? null : "Không hỏi được trạng thái.");
    quyen = st?.tinhNang?.find((t) => t.ma === MA) || null;
    veQuyen();
  }

  function veQuyen() {
    const nhan = $("tc-goi-nhan");
    const chu = $("tc-goi-chu");
    const nutThu = $("tc-goi-dung-thu");
    const nutKc = $("tc-goi-kc");
    nutThu.hidden = true;
    nutKc.hidden = true;
    theTc.classList.toggle("tc-khoa", !quyen?.duocDung);
    if (!dangNhap) {
      nhan.className = "lp-nhan-quyen";
      nhan.textContent = "";
      chu.textContent = "Kích hoạt key GumballZ Live để dùng Trò chơi — key vĩnh viễn, không còn dùng thử hay mua gói.";
      return;
    }
    if (!quyen) {
      nhan.className = "lp-nhan-quyen";
      nhan.textContent = "";
      chu.textContent = /\b404\b/.test(loi || "") || !loi
        ? "Website chưa có tính năng này (chưa cập nhật) — dùng thử và mua sẽ mở ngay khi website cập nhật xong."
        : `Chưa hỏi được máy chủ: ${loi}`;
      return;
    }
    const tt = quyen.trangThai;
    nhan.className = `lp-nhan-quyen ${quyen.duocDung ? "ok" : tt === "chua-dung-thu" ? "" : "het"}`;
    nhan.textContent = tt === "chua-dung-thu" ? "Chưa dùng" : !quyen.duocDung ? "Hết hạn" : quyen.tronDoi ? "Trọn đời" : tt === "da-mua" ? "Đã mua" : "Dùng thử";
    const g = (quyen.goi || []).find((x) => x.tronDoi && x.kc) || (quyen.goi || []).find((x) => x.kc);
    if (quyen.tronDoi && quyen.duocDung) {
      chu.innerHTML = "Đã mua <b>trọn đời</b> — trò chơi Trộm &amp; Trả quà dùng mãi mãi.";
      return;
    }
    if (tt === "chua-dung-thu") {
      chu.innerHTML = `Trò chơi là tính năng riêng: <b>dùng thử miễn phí ${quyen.dungThuNgay || 30} ngày</b>, sau đó mua trọn đời bằng KC.`;
      nutThu.hidden = false;
    } else if (quyen.duocDung) {
      chu.innerHTML = `${tt === "da-mua" ? "Đã mua" : "Đang dùng thử"} — tới <b>${ngay(quyen.hetHan)}</b> (còn ${quyen.conNgay} ngày).`;
    } else {
      chu.innerHTML = `Hết hạn ngày ${ngay(quyen.hetHan)} — quà trộm / trả đang rơi vào hủ như quà thường. Mua trọn đời để chơi tiếp.`;
    }
    if (g) {
      nutKc.hidden = false;
      nutKc.dataset.ngay = String(g.ngay);
      nutKc.innerHTML = `💎 Mua trọn đời <b>${so(g.kc)} KC</b>${g.kcGoc > g.kc ? ` <s>${so(g.kcGoc)} KC</s>` : ""}`;
      if (g.kcUuDai) chu.innerHTML += ` <span class="tc-uu-dai">${esc(g.kcUuDai)}</span>`;
    }
  }

  let viKc = null;
  addEventListener("gumballz-wallet-change", (e) => {
    if (e.detail?.vi) viKc = e.detail.vi;
  });
  const maGiaoDich = () => (crypto.randomUUID ? crypto.randomUUID() : `gd-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
  async function moNap(chu) {
    if (await window.hoiDialog?.(chu, "Nạp KC")) window.GumballZKc?.openTopUp();
  }

  $("tc-goi-lam-moi").addEventListener("click", () => hoi(true));
  $("tc-goi-dung-thu").addEventListener("click", async (e) => {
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
    quyen = d.tinhNang?.find((t) => t.ma === MA) || quyen;
    loi = null;
    veQuyen();
    thongBao("Đã mở trò chơi Trộm & Trả quà — dùng thử 30 ngày", "xong");
  });
  $("tc-goi-kc").addEventListener("click", async (e) => {
    const nut = e.currentTarget;
    const g = (quyen?.goi || []).find((x) => String(x.ngay) === nut.dataset.ngay);
    if (!g?.kc) return;
    if (viKc && viKc.soDu < g.kc) return moNap(`Ví còn ${so(viKc.soDu)} KC, trò chơi cần ${so(g.kc)} KC. Nạp thêm KC?`);
    if (!(await window.hoiDialog?.(`Trả ${so(g.kc)} KC mua trọn đời trò chơi Trộm & Trả quà?${viKc ? ` Ví còn ${so(viKc.soDu)} KC.` : ""}`, "Trả KC"))) return;
    nut.disabled = true;
    const res = await fetch("/api/tinh-nang/mua-kc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ma: MA, ngay: g.ngay, maGiaoDich: maGiaoDich() }),
    }).catch(() => null);
    nut.disabled = false;
    const d = res ? await res.json().catch(() => ({})) : {};
    if (res?.status === 402 || d.thieuKc) return moNap(`${d.error || "Ví không đủ KC."} Nạp thêm KC?`);
    if (!res || !res.ok) return thongBao(d.error || "Không trả được bằng KC", "loi");
    if (typeof d.soDu === "number" && window.GumballZKc?.account) window.GumballZKc.updateWallet({ soDu: d.soDu }, window.GumballZKc.account);
    else window.GumballZKc?.refreshWallet?.();
    quyen = d.trangThai?.tinhNang?.find((t) => t.ma === MA) || quyen;
    veQuyen();
    thongBao(`Đã mua trọn đời trò chơi Trộm & Trả quà (${so(d.kc ?? g.kc)} KC)`, "xong");
  });

  // ---------- Chế độ + quà gọi ----------
  const tcCfg = () => A()?.layState()?.config?.hu?.troChoi || {};
  const luuTc = (thay) => A()?.luu({ hu: { troChoi: { ...tcCfg(), ...thay } } });

  function oQua(q) {
    if (!q) return '<span class="tc-kich-trong">Chưa chọn</span>';
    const anh = q.anh ? `<img src="${esc(q.anh)}" alt="" referrerpolicy="no-referrer" />` : "🎁";
    return `<span class="tc-kich-anh">${anh}</span><b>${esc(q.ten || "Quà")}</b><small>${so(q.kimCuong || 1)} xu</small>`;
  }

  function veCheDo() {
    const tc = tcCfg();
    const cheDo = tc.cheDo === "thu-cong" ? "thu-cong" : "chuyen-nghiep";
    theTc.dataset.cheDo = cheDo;
    for (const b of theTc.querySelectorAll(".tc-che-do-nut")) {
      const chon = b.dataset.cheDo === cheDo;
      b.classList.toggle("is-active", chon);
      b.setAttribute("aria-checked", String(chon));
    }
    $("tc-kich-trom").innerHTML = oQua(tc.kichTrom);
    $("tc-kich-cuu").innerHTML = oQua(tc.kichCuu);
  }

  theTc.addEventListener("click", (e) => {
    const nut = e.target.closest(".tc-che-do-nut");
    if (nut) return luuTc({ cheDo: nut.dataset.cheDo });
    const doi = e.target.closest("[data-doi-kich]");
    if (doi) {
      const phe = doi.dataset.doiKich === "cuu" ? "cuu" : "trom";
      A()?.moKhoQua({
        chonQua: (mon) => {
          const khac = phe === "trom" ? tcCfg().kichCuu : tcCfg().kichTrom;
          if (khac && ((khac.giftId && mon.giftId && khac.giftId === mon.giftId) || khac.ten === mon.ten)) {
            return thongBao("Hai phe phải dùng hai quà gọi khác nhau", "loi");
          }
          luuTc({
            [phe === "trom" ? "kichTrom" : "kichCuu"]: {
              giftId: mon.giftId || null,
              ten: mon.ten || "Quà",
              anh: mon.anh || null,
              kimCuong: Math.max(1, Number(mon.kimCuong) || 1),
            },
          });
        },
      });
    }
  });

  addEventListener("lop-phu-ve", veCheDo);
  veCheDo();
  hoi(false);
})();
