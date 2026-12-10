// CHỈNH NHANH — 3 thanh trượt thay cho kéo mốc: "Nhỏ ↔ To" (cỡ món đồ), "Chậm ↔ Nhanh" (nhịp cả hiệu
// ứng), "Nhẹ ↔ Mạnh" (rung, méo mặt, phóng, chớp… lên camera). Dùng cho MỌI hiệu ứng trên máy (mẫu, đã
// mua kể cả bộ khoá sửa, tự làm) — trừ bản thử. Hệ số lưu ở cài đặt máy (máy chủ: /api/chinh-nhanh/:id),
// KHÔNG ghi vào bo.json; máy chủ nhân hệ số lúc chạy (chayNgay) và lúc đăng bán / xuất (nướng vào gói).
// Công thức nhân nằm ở shared/chinh-nhanh.js (dùng chung với máy chủ) — xem trước khớp OBS.
//
// FX.chinhNhanh = {
//   veKhoi(noiGan, idBo, { tren: "hop" | "cot", khiDoi?(h) }) → { huy(), chuaLuu() }
//   moHop(idBo)   — hộp nổi (FX.hop) có khối chỉnh nhanh
//   map, napMap() — { [id]: {to,toc,manh} } để thẻ hiện chấm "đã chỉnh"
// }
// Ở màn thiết kế: chế độ đơn giản có khối #cot-chinh-nhanh đầu cột phải; chế độ chuyên gia có băng
// #cn-bang-khoa (Áp hẳn / Bỏ chỉnh nhanh) khi bộ đang mở có hệ số khác 100%.
(() => {
  const { $, s, api, thoat, thongBao } = FX;

  // shared/chinh-nhanh.js (người A viết) chưa nạp được thì dùng tạm bản rỗng: thanh vẫn kéo / lưu
  // được, chỉ là khung xem trước chưa đổi theo. KHÔNG ghi đè window.ChinhNhanh thật.
  const STUB = {
    MAC_DINH: { to: 1, toc: 1, manh: 1 },
    KHOANG: { to: [0.5, 2], toc: [0.5, 2], manh: [0, 2] },
    chuan(h) {
      const o = {};
      for (const k of ["to", "toc", "manh"]) {
        const [a, b] = STUB.KHOANG[k];
        const v = Number(h?.[k]);
        o[k] = Number.isFinite(v) ? Math.round(Math.min(b, Math.max(a, v)) * 100) / 100 : 1;
      }
      return o;
    },
    laMacDinh: (h) => {
      const c = STUB.chuan(h);
      return c.to === 1 && c.toc === 1 && c.manh === 1;
    },
    laBanThu: (bo) => !!bo && (bo.banThu === true || /^banthu-[0-9a-f]{8}$/.test(String(bo.id || ""))),
    apDung: (bo) => bo,
    thoiLuong: () => null,
  };
  const CN = () => window.ChinhNhanh || STUB;
  const coThat = () => !!window.ChinhNhanh;
  const laBanThuId = (id) => /^banthu-/.test(String(id || ""));
  const phanTram = (x) => Math.round(x * 100) + "%";
  const giayChu = (g) => (Number.isFinite(g) && g > 0 ? g.toFixed(1).replace(".", ",").replace(/,0$/, "") + " giây" : "");

  const THANH = [
    { k: "to", ten: "Cỡ món đồ", trai: "Nhỏ", phai: "To", min: 0.5, max: 2 },
    { k: "toc", ten: "Tốc độ", trai: "Chậm", phai: "Nhanh", min: 0.5, max: 2 },
    { k: "manh", ten: "Tác động lên camera", trai: "Nhẹ", phai: "Mạnh", min: 0, max: 2, goiY: "rung, méo mặt, phóng to, chớp" },
  ];

  // ---------------- bản đồ hệ số toàn máy (chấm "đã chỉnh" trên thẻ) ----------------
  const ban = { map: {} };
  async function napMap() {
    try {
      const r = await fetch("/api/chinh-nhanh");
      if (r.ok) ban.map = (await r.json()) || {};
    } catch {}
    return ban.map;
  }
  const daChinh = (id) => {
    const h = ban.map?.[id];
    return !!h && !CN().laMacDinh(h);
  };

  // Bộ đầy đủ để tính "Dài … giây" khi kéo (bộ đang mở thì dùng luôn s.bo).
  const khoBo = new Map();
  async function layBo(id) {
    if (s.bo?.id === id) return s.bo;
    if (khoBo.has(id)) return khoBo.get(id);
    try {
      const b = await api("/api/bo/" + encodeURIComponent(id));
      delete b.tep;
      khoBo.set(id, b);
      return b;
    } catch {
      return null;
    }
  }

  // ---------------- một khối chỉnh nhanh ----------------
  let khoiCot = null; // khối ở cột phải màn thiết kế (đang dựng)
  let dangHop = false;

  function veKhoi(noiGan, idBo, { tren = "hop", khiDoi } = {}) {
    if (!noiGan) return { huy() {}, chuaLuu: () => false };
    if (laBanThuId(idBo)) {
      noiGan.innerHTML = '<div class="cn-khoi"><p class="mo">Bản thử không chỉnh được — mua bộ để chỉnh.</p></div>';
      return { huy() {}, chuaLuu: () => false };
    }
    let conSong = true;
    let h = { ...CN().MAC_DINH }; // đang kéo
    let daLuu = { ...CN().MAC_DINH }; // đã lưu trên máy
    let tt = { suaDuoc: false, thoiLuong: null, thoiLuongGoc: null };
    let bo = null;

    noiGan.innerHTML = `<div class="cn-khoi cn-${tren}">
      ${tren === "cot" ? '<h3 class="cn-tieu-de">🎚 Chỉnh nhanh <span class="phu-de">kéo là thấy ngay</span></h3>' : ""}
      ${THANH.map((x) => `<div class="cn-dong">
        <div class="cn-nhan"><b>${x.ten}</b>${x.goiY ? `<span class="phu-de">${x.goiY}</span>` : ""}<output id="cn-${x.k}-so" class="cn-so">100%</output></div>
        <div class="cn-thanh"><span class="cn-dau">${x.trai}</span><input type="range" id="cn-${x.k}" min="${x.min}" max="${x.max}" step="0.05" value="1" aria-label="${x.ten}: ${x.trai} ↔ ${x.phai}"><span class="cn-dau">${x.phai}</span></div>
      </div>`).join("")}
      <p id="cn-thoi-luong" class="mo cn-thoi-luong"></p>
      <div class="cn-nut">
        <button type="button" id="cn-chay">▶ Chạy thử trên OBS</button>
        <button type="button" id="cn-luu" class="phu">Lưu</button>
        <button type="button" id="cn-dat-lai" class="phu">Đặt lại</button>
      </div>
      <button type="button" id="cn-ap-han" class="phu rong" hidden title="Ghi hẳn hệ số vào các mốc trên dòng thời gian rồi đưa thanh về 100%">Áp hẳn vào dòng thời gian</button>
      <p id="cn-bao" class="cn-bao" role="status"></p>
    </div>`;
    const q = (sel) => noiGan.querySelector(sel);
    const o = { to: q("#cn-to"), toc: q("#cn-toc"), manh: q("#cn-manh") };
    const so = { to: q("#cn-to-so"), toc: q("#cn-toc-so"), manh: q("#cn-manh-so") };
    const oBao = q("#cn-bao");
    const bao = (chu, kieu = "") => {
      oBao.innerHTML = chu || "";
      oBao.className = "cn-bao " + kieu;
    };
    const chuaLuu = () => JSON.stringify(CN().chuan(h)) !== JSON.stringify(CN().chuan(daLuu));

    function veThanh() {
      for (const k of ["to", "toc", "manh"]) {
        o[k].value = String(h[k]);
        so[k].textContent = phanTram(h[k]);
        o[k].style.setProperty("--pt", ((h[k] - Number(o[k].min)) / (Number(o[k].max) - Number(o[k].min))) * 100 + "%");
      }
      veTrangThai();
    }
    function veTrangThai() {
      // thời lượng sau chỉnh
      let g = null;
      if (bo && coThat()) {
        try {
          g = CN().thoiLuong(CN().apDung(bo, h));
        } catch {}
      } else if (CN().laMacDinh(h) && tt.thoiLuongGoc) g = tt.thoiLuongGoc;
      else if (tt.thoiLuongGoc) g = tt.thoiLuongGoc / (h.toc || 1);
      const oTl = q("#cn-thoi-luong");
      oTl.textContent = g ? `Dài ${giayChu(g)}${chuaLuu() ? " · chưa lưu" : ""}` : chuaLuu() ? "Chưa lưu" : "";
      q("#cn-luu").disabled = !chuaLuu();
      q("#cn-dat-lai").disabled = CN().laMacDinh(h) && CN().laMacDinh(daLuu);
      q("#cn-ap-han").hidden = !(FX.chuyenGia() && tt.suaDuoc && !CN().laMacDinh(h));
      noiGan.classList.toggle("cn-chua-luu", chuaLuu());
    }
    const baoDoi = () => {
      try {
        khiDoi?.(CN().laMacDinh(h) ? null : { ...h });
      } catch (e) {
        console.warn(e);
      }
    };

    for (const k of ["to", "toc", "manh"])
      o[k].addEventListener("input", () => {
        h = CN().chuan({ ...h, [k]: Number(o[k].value) });
        veThanh();
        baoDoi();
        if (oBao.classList.contains("loi") || oBao.classList.contains("ok")) bao("");
      });

    async function nap() {
      try {
        const d = await api("/api/chinh-nhanh/" + encodeURIComponent(idBo));
        if (!conSong) return;
        tt = { suaDuoc: !!d.suaDuoc, thoiLuong: d.thoiLuong ?? null, thoiLuongGoc: d.thoiLuongGoc ?? null };
        daLuu = CN().chuan(d);
        h = { ...daLuu };
        ban.map[idBo] = { ...daLuu };
        if (CN().laMacDinh(daLuu)) delete ban.map[idBo];
      } catch (e) {
        if (!conSong) return;
        if (e.status === 409) {
          noiGan.innerHTML = `<div class="cn-khoi"><p class="mo">${thoat(e.message || "Bản thử không chỉnh được — mua bộ để chỉnh.")}</p></div>`;
          conSong = false;
          return;
        }
        bao(e.status === 404 && !/hiệu ứng/i.test(e.message) ? "Bản Studio này chưa có phần chỉnh nhanh trên máy chủ — kéo thử vẫn được, nhưng chưa lưu được." : thoat(e.message), "loi");
      }
      veThanh();
      baoDoi();
    }

    q("#cn-chay").onclick = async (ev) => {
      const nut = ev.currentTarget;
      nut.disabled = true;
      bao("Đang chạy trên OBS…");
      try {
        const d = await api("/api/chay", { bo: idBo, catNgang: true, chinhNhanh: CN().chuan(h) });
        if (d.coObs === false) bao("Chưa nối OBS — mở OBS rồi bấm lại. Khung xem trước vẫn dùng được.", "loi");
        else if (d.loiObs) bao("Đã chạy, nhưng OBS báo: " + thoat(d.loiObs), "loi");
        else bao(chuaLuu() ? "▶ Đang chạy trên OBS (theo thanh đang kéo — chưa lưu)." : "▶ Đang chạy trên OBS — nhìn sang cửa sổ OBS.", "ok");
        if (tren === "cot" && s.bo?.id === idBo) {
          s.t = 0;
          FX.phat?.();
        }
      } catch (e) {
        bao(/obs/i.test(e.message || "") ? "Chưa nối OBS — mở OBS rồi bấm lại. " + thoat(e.message) : thoat(e.message), "loi");
      } finally {
        if (nut.isConnected) nut.disabled = false;
      }
    };

    async function luu() {
      const nut = q("#cn-luu");
      nut.disabled = true;
      try {
        const d = await api("/api/chinh-nhanh/" + encodeURIComponent(idBo), CN().chuan(h), "PUT");
        daLuu = CN().chuan(d && typeof d.to === "number" ? d : h);
        h = { ...daLuu };
        tt.suaDuoc = d?.suaDuoc ?? tt.suaDuoc;
        if (d?.thoiLuongGoc) tt.thoiLuongGoc = d.thoiLuongGoc;
        if (CN().laMacDinh(daLuu)) delete ban.map[idBo];
        else ban.map[idBo] = { ...daLuu };
        dongBoMo(idBo, daLuu);
        bao("✓ Đã lưu — từ giờ hiệu ứng chạy theo mức này (cả khi người xem tặng quà).", "ok");
        veThanh();
        baoDoi();
        FX.trangChu?.veChamChinh?.();
        return true;
      } catch (e) {
        bao("Chưa lưu được: " + thoat(e.message), "loi");
        veTrangThai();
        return false;
      }
    }
    q("#cn-luu").onclick = luu;

    q("#cn-dat-lai").onclick = async () => {
      try {
        await api("/api/chinh-nhanh/" + encodeURIComponent(idBo), undefined, "DELETE");
        daLuu = { ...CN().MAC_DINH };
        h = { ...daLuu };
        delete ban.map[idBo];
        dongBoMo(idBo, null);
        bao("Đã về như gốc (100%).", "ok");
        veThanh();
        baoDoi();
        FX.trangChu?.veChamChinh?.();
      } catch (e) {
        bao("Chưa đặt lại được: " + thoat(e.message), "loi");
      }
    };

    q("#cn-ap-han").onclick = async (ev) => {
      const nut = ev.currentTarget;
      FX.haiLan(nut, "Bấm lần nữa để ghi hẳn vào dòng thời gian", async () => {
        nut.disabled = true;
        try {
          if (chuaLuu() && !(await luu())) return;
          await apHan(idBo);
          daLuu = { ...CN().MAC_DINH };
          h = { ...daLuu };
          khoBo.delete(idBo);
          bo = await layBo(idBo);
          bao("✓ Đã ghi vào các mốc — thanh về 100%, hiệu ứng vẫn y như vừa chỉnh.", "ok");
          veThanh();
          baoDoi();
        } catch (e) {
          bao("Chưa áp được: " + thoat(e.message), "loi");
        } finally {
          if (nut.isConnected) nut.disabled = false;
        }
      });
    };

    const nghe = (lyDo) => {
      if (lyDo === "che-do" && conSong) veTrangThai();
    };
    FX.nghe(nghe);

    veThanh();
    nap();
    layBo(idBo).then((b) => {
      if (!conSong) return;
      bo = b;
      veTrangThai();
    });

    return {
      huy() {
        conSong = false;
        noiGan.innerHTML = "";
      },
      chuaLuu,
      luu,
      boLuu() {
        h = { ...daLuu };
        veThanh();
        baoDoi();
      },
      dat(x) {
        // từ băng / chỗ khác báo hệ số đã đổi trên máy chủ
        daLuu = CN().chuan(x);
        h = { ...daLuu };
        if (conSong) veThanh();
      },
    };
  }

  // Bộ đang mở ở màn thiết kế đổi hệ số đã lưu (từ hộp hay từ cột) → cập nhật xem trước.
  function dongBoMo(id, h) {
    if (s.bo?.id !== id) return;
    s.chinh = h && !CN().laMacDinh(h) ? CN().chuan(h) : null;
    FX.doi("chinh-nhanh");
  }

  // POST …/ap-han rồi nạp lại bộ đang mở (nếu đúng bộ đó).
  async function apHan(id) {
    if (s.bo?.id === id && s.chuaLuu && !s.bo.chiXem) await FX.luu();
    const d = await api(`/api/chinh-nhanh/${encodeURIComponent(id)}/ap-han`, {});
    delete ban.map[id];
    if (s.bo?.id === id) {
      s.chinh = null;
      await FX.moBo(id);
    }
    FX.trangChu?.veChamChinh?.();
    return d;
  }

  // ---------------- hộp nổi (trang Cửa hàng / Hiệu ứng của tôi) ----------------
  let giuDong = null; // chặn đóng khi chưa lưu
  function moHop(idBo) {
    if (laBanThuId(idBo)) return thongBao("Bản thử không chỉnh được — mua bộ để chỉnh.", "loi");
    const tt = (s.dsBo || []).find((b) => b.id === idBo);
    // Khối ở cột phải màn thiết kế dùng cùng id DOM → gỡ tạm, đóng hộp thì dựng lại.
    if (khoiCot) {
      khoiCot.huy();
      khoiCot = null;
    }
    dangHop = true;
    let khoi = null;
    const the = FX.hop.mo(`
      <h3>🎚 Chỉnh nhanh “${thoat(tt?.ten || idBo)}”</h3>
      <p class="mo nho">Kéo thanh rồi bấm <b>▶ Chạy thử trên OBS</b> để xem. Ưng thì bấm <b>Lưu</b> — tặng quà nào cũng chạy theo mức đã lưu.</p>
      <div class="cn-hop-than">
        ${tt?.anh || tt?.nen || tt?.biaDong ? `<div class="cn-hop-hinh">${tt.biaDong ? `<video src="${thoat(tt.biaDong)}" muted autoplay loop playsinline></video>` : `<img src="${thoat(tt.nen || tt.anh)}" alt="">`}</div>` : ""}
        <div id="cn-hop-khoi"></div>
      </div>
      <div id="cn-hoi-dong" class="cn-hoi-dong" hidden>
        <span>Chưa lưu — giữ mức vừa kéo?</span>
        <button type="button" id="cn-hoi-luu">Lưu</button>
        <button type="button" id="cn-hoi-bo" class="phu">Bỏ</button>
      </div>`, {
      khiDong: () => {
        dangHop = false;
        the?.classList.remove("cn-the"); // khung #ch-hop dùng chung — hộp mở sau không mang cỡ của hộp này
        khoi?.huy();
        boGiuDong();
        veCot();
      },
    });
    the.classList.add("cn-the");
    khoi = veKhoi(the.querySelector("#cn-hop-khoi"), idBo, { tren: "hop" });
    const hoi = the.querySelector("#cn-hoi-dong");
    const xinDong = () => {
      if (khoi.chuaLuu()) {
        hoi.hidden = false;
        hoi.querySelector("#cn-hoi-luu").focus();
        return false;
      }
      FX.hop.dong();
      return true;
    };
    the.querySelector(".tk-dong").onclick = xinDong;
    the.querySelector("#cn-hoi-luu").onclick = async () => {
      if (await khoi.luu()) FX.hop.dong();
    };
    the.querySelector("#cn-hoi-bo").onclick = () => {
      khoi.boLuu();
      FX.hop.dong();
    };
    // Bấm ra ngoài / Esc lúc chưa lưu: hỏi trong hộp thay vì đóng luôn (bắt ở pha capture, trước FX.hop).
    boGiuDong();
    const hopNen = $("ch-hop");
    const chuot = (ev) => {
      if (ev.target === hopNen && khoi.chuaLuu()) {
        ev.stopPropagation();
        xinDong();
      }
    };
    const phim = (ev) => {
      if (ev.key === "Escape" && !hopNen.hidden && ($("tk-hop")?.hidden ?? true) && khoi.chuaLuu()) {
        ev.stopPropagation();
        xinDong();
      }
    };
    window.addEventListener("mousedown", chuot, true);
    window.addEventListener("keydown", phim, true);
    giuDong = () => {
      window.removeEventListener("mousedown", chuot, true);
      window.removeEventListener("keydown", phim, true);
    };
  }
  function boGiuDong() {
    giuDong?.();
    giuDong = null;
  }

  // ---------------- màn thiết kế: cột phải (đơn giản) + băng khoá (chuyên gia) ----------------
  function veCot() {
    const cot = $("cot-chinh-nhanh");
    if (!cot || dangHop) return;
    khoiCot?.huy();
    khoiCot = null;
    if (!s.bo) return void (cot.innerHTML = "");
    khoiCot = veKhoi(cot, s.bo.id, {
      tren: "cot",
      khiDoi: (h) => {
        s.chinh = h;
        FX.doi("chinh-nhanh"); // khung vẽ lại ngay; đang phát thì phát tiếp với nhịp mới
      },
    });
  }

  function veBang() {
    const o = $("cn-bang-khoa");
    if (!o) return;
    const c = s.chinh && !CN().laMacDinh(s.chinh) ? CN().chuan(s.chinh) : null;
    o.hidden = !c;
    if (!c) return void (o.innerHTML = "");
    const suaDuoc = o.dataset.suaDuoc === "1";
    o.innerHTML = `<span>🎚 Đang chỉnh nhanh (To ${phanTram(c.to)} · Nhanh ${phanTram(c.toc)} · Mạnh ${phanTram(c.manh)}) — dòng thời gian bên dưới là mốc gốc, khung xem trước đã theo mức chỉnh.</span>
      ${suaDuoc ? '<button type="button" class="nho" data-cn="ap-han">Áp hẳn vào dòng thời gian</button>' : ""}
      <button type="button" class="phu nho" data-cn="bo">Bỏ chỉnh nhanh</button>`;
  }
  $("cn-bang-khoa")?.addEventListener("click", async (ev) => {
    const nut = ev.target.closest("[data-cn]");
    if (!nut || !s.bo) return;
    const id = s.bo.id;
    if (nut.dataset.cn === "bo") {
      try {
        await api("/api/chinh-nhanh/" + encodeURIComponent(id), undefined, "DELETE");
        delete ban.map[id];
        dongBoMo(id, null);
        khoiCot?.dat(null);
        thongBao("Đã bỏ chỉnh nhanh — hiệu ứng về như gốc.", "ok", 3);
      } catch (e) {
        thongBao("Chưa bỏ được: " + thoat(e.message), "loi");
      }
    } else if (nut.dataset.cn === "ap-han") {
      FX.haiLan(nut, "Bấm lần nữa để ghi hẳn", async () => {
        nut.disabled = true;
        try {
          await apHan(id);
          thongBao("✓ Đã ghi mức chỉnh vào các mốc — giờ kéo mốc được rồi.", "ok", 5);
        } catch (e) {
          thongBao("Chưa áp được: " + thoat(e.message), "loi");
          if (nut.isConnected) nut.disabled = false;
        }
      });
    }
  });

  // Mở bộ → nạp hệ số đã lưu vào s.chinh (xem trước theo đúng mức OBS sẽ chạy).
  let sinhMo = 0;
  async function napChoBoMo() {
    const id = s.bo?.id;
    const sinh = ++sinhMo;
    s.chinh = null;
    const bang = $("cn-bang-khoa");
    if (bang) bang.dataset.suaDuoc = "0";
    if (!id || laBanThuId(id)) {
      veBang();
      return;
    }
    try {
      const d = await api("/api/chinh-nhanh/" + encodeURIComponent(id));
      if (sinh !== sinhMo || s.bo?.id !== id) return;
      if (bang) bang.dataset.suaDuoc = d.suaDuoc ? "1" : "0";
      const h = CN().chuan(d);
      s.chinh = CN().laMacDinh(h) ? null : h;
      if (s.chinh) ban.map[id] = h;
      FX.doi("chinh-nhanh");
    } catch {
      veBang();
    }
  }

  FX.nghe((lyDo) => {
    if (lyDo === "mo-bo") {
      napChoBoMo();
      veCot();
    }
    if (lyDo === "chinh-nhanh" || lyDo === "mo-bo" || lyDo === "che-do") veBang();
  });

  FX.chinhNhanh = { veKhoi, moHop, napMap, daChinh, get map() { return ban.map; } };
  napMap();
})();
