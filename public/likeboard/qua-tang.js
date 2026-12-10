// Các danh sách quà tặng trên Lớp phủ màn hình.
//
// Mỗi danh sách là một lưới cột × dòng CỐ ĐỊNH các món quà mà streamer chọn
// sẵn — kiểu "thực đơn": mỗi ô là ảnh món quà, con số nhỏ (tổng giá trị đã
// nhận trong buổi live) và một dòng chữ (việc streamer sẽ làm khi nhận món
// đó). Một chỗ trong lưới có thể để trống: trong khung kéo thả nó hiện dấu
// "+" để bấm vào mà đặt quà, còn trên sóng nó vẫn giữ chỗ nhưng không hiện gì
// — nên cái người dùng xếp trong app là đúng cái người xem thấy.
//
// Hai kiểu hiển thị (28-09-2026):
//   • "luoi"  — ô vuông, ảnh quà trồi lên khỏi mép trên (bản mẫu đầu tiên);
//   • "thanh" — thanh ngang: ảnh bên trái, chữ bên phải, xếp thành cột.
//
// Dáng chép theo video mẫu chủ gửi:
//   • bình thường: mọi ô cùng nền tối, ảnh quà đứng yên;
//   • có người tặng đúng món của ô: ô chuyển vàng, một vệt sáng chạy vòng
//     quanh viền, ảnh quà chuyển động — kéo dài `sangGiay` giây kể từ món cuối,
//     tặng tiếp thì kéo dài thêm. Kèm cú nảy của ô, số chạy lên và "+N" bay lên.
//
// Chữ dài hơn ô thì cuộn ngang thay vì thu nhỏ.
//
// Trang không gọi API — nó không đăng nhập được trong OBS. Mọi thứ tới qua
// socket "lop-phu" mà lop-phu.js nhận rồi chuyển vào window.BangQua.ve(), kèm
// một hàm trả về phần tử bảng của từng danh sách (lop-phu.js giữ các khối).
window.BangQua = (function () {
  const CHE_DO_CHINH = new URLSearchParams(location.search).has("chinh");
  const CHAY_SO_MS = 700;

  const oEls = new Map(); // id ô -> phần tử và số đang hiện
  const dauBang = new Map(); // id danh sách -> id ô đang dẫn đầu ("dan-dau")
  let cfg = null;
  let tong = {};
  let live = false;
  let lanVeDau = true;
  let layBangCuoi = () => null;
  // Đổi kiểu số (giá trị <-> số lượng) thì con số nhảy sang thang khác — đó
  // không phải là vừa nhận quà, nên đặt thẳng, không chạy số, không "+N".
  let kieuSoCu = null;

  // ---------- Con số ----------

  // Số nhỏ trên viên thuốc phải gọn: tới trăm nghìn thì viết đủ, quá nữa thì
  // rút gọn — viên thuốc không được phình to hơn cái ô.
  function dinhDang(n) {
    n = Math.max(0, Math.round(Number(n) || 0));
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(".0", "").replace(".", ",") + "M";
    if (n >= 1e5) return Math.round(n / 1e3) + "K";
    return n.toLocaleString("vi-VN");
  }

  function chaySo(el, tu, toi) {
    cancelAnimationFrame(el.__raf);
    if (tu === toi) {
      el.textContent = dinhDang(toi);
      return;
    }
    const batDau = performance.now();
    const buoc = (bayGio) => {
      const p = Math.min(1, (bayGio - batDau) / CHAY_SO_MS);
      const e = 1 - Math.pow(1 - p, 3);
      el.textContent = dinhDang(tu + (toi - tu) * e);
      if (p < 1) el.__raf = requestAnimationFrame(buoc);
    };
    el.__raf = requestAnimationFrame(buoc);
  }

  // Tháo class rồi ép dựng lại khung để hoạt ảnh CSS chạy lại từ đầu — gắn lại
  // một class đang có thì trình duyệt không chạy lại gì cả.
  function chayLai(el, lop, ms) {
    el.classList.remove(lop);
    void el.offsetWidth;
    el.classList.add(lop);
    clearTimeout(el["__hen_" + lop]);
    el["__hen_" + lop] = setTimeout(() => el.classList.remove(lop), ms);
  }

  // ---------- Dựng ô ----------

  function taoO() {
    const el = document.createElement("div");
    el.className = "qo";
    el.innerHTML = `
      <div class="qo-the">
        <div class="qo-nen"></div>
        <div class="qo-vang"></div>
        <div class="qo-vien"></div>
      </div>
      <div class="qo-anh-khung"></div>
      <div class="qo-so"><span class="qo-so-nen"></span><span class="qo-so-chu">0</span></div>
      <div class="qo-nhan"><div class="qo-nhan-cuon"></div></div>
      <div class="qo-cong"></div>
      <div class="qo-dem"><i></i></div>`;
    return {
      el,
      anhKhung: el.querySelector(".qo-anh-khung"),
      so: el.querySelector(".qo-so-chu"),
      nhan: el.querySelector(".qo-nhan"),
      cuon: el.querySelector(".qo-nhan-cuon"),
      cong: el.querySelector(".qo-cong"),
      demEl: el.querySelector(".qo-dem"),
      demRay: el.querySelector(".qo-dem i"),
      demHet: 0, // mốc (performance.now) thanh thời gian về 0; 0 = không chạy
      demTong: 0, // tổng ms của lần làm đầy gần nhất
      o: null, // cấu hình ô (giftId, ten) — để khớp "qua-dem"
      anh: null,
      chu: null, // chữ đang hiện trên ô
      kieu: null, // kiểu danh sách lúc vẽ chữ (đổi kiểu thì bề ngang chữ đổi)
      giaTri: null, // con số đang hiện (để chạy số từ đó)
      henTat: null,
      ds: null, // id danh sách đang chứa ô
    };
  }

  // Chỗ trống trong lưới: dấu "+" trong khung kéo thả, vô hình trên sóng.
  function taoCho() {
    const el = document.createElement("div");
    el.className = "qo-trong";
    el.innerHTML = `<span class="qo-trong-cong">+</span>`;
    el.title = "Bấm để đặt quà vào chỗ này";
    return el;
  }

  // Ảnh lỗi (link TikTok hết hạn, máy không có mạng) thì thay bằng hộp quà,
  // đừng để một biểu tượng ảnh vỡ lên sóng.
  function veAnh(p, o) {
    const khoa = o.anh || "";
    if (p.anh && p.anh.dataset.src === khoa) return;
    p.anhKhung.innerHTML = "";
    const hopQua = () => {
      const thay = document.createElement("div");
      thay.className = "qo-anh qo-anh-trong";
      thay.textContent = "🎁";
      thay.dataset.src = khoa;
      return thay;
    };
    if (!o.anh) {
      p.anh = hopQua();
      p.anhKhung.append(p.anh);
      return;
    }
    const img = document.createElement("img");
    img.className = "qo-anh";
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.draggable = false;
    img.dataset.src = khoa;
    img.src = o.anh;
    img.onerror = () => {
      const thay = hopQua();
      img.replaceWith(thay);
      p.anh = thay;
    };
    p.anhKhung.append(img);
    p.anh = img;
  }

  // Chữ trên ô. Vừa ô thì đứng yên; dài hơn thì chạy ngang liên tục (hai bản
  // chữ nối đuôi nhau, trượt đúng một bản rồi lặp — nên không có cú giật khi
  // quay vòng).
  function veChu(p, chu) {
    p.chu = chu;
    // Lưới đỡ: khung cuộn lỡ bị gỡ khỏi ô (sửa chữ trên khung) thì gắn lại.
    if (!p.cuon.isConnected) {
      p.nhan.innerHTML = "";
      p.nhan.append(p.cuon);
    }
    p.cuon.classList.remove("dang-cuon");
    p.nhan.classList.remove("co-cuon");
    p.cuon.style.removeProperty("--cuon-giay");
    p.cuon.innerHTML = "";
    const mot = document.createElement("span");
    mot.className = "qo-nhan-chu";
    mot.textContent = chu;
    p.cuon.append(mot);
    requestAnimationFrame(() => cuonChu(p));
  }

  // Tên riêng "cuonChu" (21-11-2026): từ 31-10 hàm cuộn cả bảng cũng tên datCuon,
  // khai báo sau nên đè lên hàm này — chữ dài trong ô không cuộn và mỗi lần vẽ
  // chữ lại ném TypeError (khungCua(undefined)).
  function cuonChu(p) {
    if (p.nhan.isContentEditable || p.nhan.querySelector("[contenteditable]")) return;
    const mot = p.cuon.firstElementChild;
    if (!mot) return;
    const rong = p.nhan.clientWidth;
    const dai = mot.offsetWidth;
    if (!rong || dai <= rong) return;
    const hai = mot.cloneNode(true);
    hai.setAttribute("aria-hidden", "true");
    p.cuon.append(hai);
    // Tốc độ đều nhau dù chữ dài hay ngắn: ~60px mỗi giây (tính theo khung
    // 1080), đọc kịp mà không lê thê.
    p.cuon.style.setProperty("--cuon-giay", `${Math.max(4, (dai + 40) / 60)}s`);
    p.cuon.classList.add("dang-cuon");
    p.nhan.classList.add("co-cuon");
  }

  const giaTriCua = (o) => {
    const t = tong[o.id];
    if (!t) return 0;
    return cfg.qua.so === "so-luong" ? t.soLuong : t.giaTri;
  };

  // Ô nào nền vàng CỐ ĐỊNH, tính riêng trong từng danh sách. "tat" (mặc định):
  // không ô nào. "dan-dau": ô có tổng cao nhất (hoà thì giữ ô đang dẫn, để ô
  // vàng không nhảy qua lại giữa hai ô bằng điểm). "chon": những ô người dùng
  // đánh dấu. Ánh vàng lúc vừa nhận quà là chuyện riêng — xem kichHoat().
  function tinhVang(ds) {
    const items = ds.o.filter(Boolean);
    const kieu = cfg.qua.noiBat;
    if (kieu === "chon") return new Set(items.filter((o) => o.vang).map((o) => o.id));
    if (kieu !== "dan-dau") return new Set();
    let cao = 0;
    for (const o of items) cao = Math.max(cao, tong[o.id]?.giaTri || 0);
    if (cao <= 0) {
      dauBang.delete(ds.id);
      return new Set();
    }
    const dungDau = items.filter((o) => (tong[o.id]?.giaTri || 0) === cao).map((o) => o.id);
    if (!dungDau.includes(dauBang.get(ds.id))) dauBang.set(ds.id, dungDau[0]);
    return new Set([dauBang.get(ds.id)]);
  }

  // ---------- Vẽ ----------

  function hienDs(ds) {
    if (CHE_DO_CHINH) return true;
    if (!ds.o.some(Boolean)) return false;
    if (cfg.qua.hienKhi === "live" && !live) return false;
    return true;
  }

  function ve(state, layBang) {
    if (!state?.config) return;
    cfg = state.config;
    tong = state.tong || {};
    if (layBang) layBangCuoi = layBang;
    const doiKieuSo = kieuSoCu !== null && kieuSoCu !== cfg.qua.so;
    kieuSoCu = cfg.qua.so;

    const conO = new Set();
    for (const ds of cfg.danhSach || []) {
      const bangEl = layBangCuoi(ds.id);
      if (bangEl) veDs(ds, bangEl, doiKieuSo, conO);
    }
    for (const [id, p] of oEls) {
      if (conO.has(id)) continue;
      clearTimeout(p.henTat);
      clearTimeout(p.henDem);
      p.el.remove();
      oEls.delete(id);
    }
    lanVeDau = false;
  }

  function veDs(ds, bangEl, doiKieuSo, conO) {
    const q = cfg.qua;
    bangEl.className = `qua-bang kieu-${ds.kieu}`;
    anBang(bangEl, !hienDs(ds));
    bangEl.style.setProperty("--cot", String(ds.cot));
    const cho = bangEl.__cho || (bangEl.__cho = []);
    const vang = tinhVang(ds);

    ds.o.forEach((o, i) => {
      let nut;
      if (!o) {
        nut = cho[i] || (cho[i] = taoCho());
      } else {
        let p = oEls.get(o.id);
        if (!p) {
          p = taoO();
          oEls.set(o.id, p);
        }
        conO.add(o.id);
        p.ds = ds.id;
        p.o = o;
        nut = p.el;
        p.el.dataset.id = o.id;

        veAnh(p, o);
        const chu = o.nhan || o.ten || "Quà";
        if (p.chu !== chu || p.kieu !== ds.kieu) {
          p.kieu = ds.kieu;
          veChu(p, chu);
        }

        p.el.classList.toggle("vang", vang.has(o.id));
        if (!q.hieuUng) tatChay(p);

        const moi = giaTriCua(o);
        const cu = p.giaTri;
        p.giaTri = moi;
        if (cu == null || lanVeDau || doiKieuSo) {
          p.so.textContent = dinhDang(moi);
        } else if (moi !== cu) {
          chaySo(p.so, cu, moi);
          if (moi > cu && q.hieuUng) nhanQua(p, moi - cu);
        }
      }
      nut.dataset.cho = String(i);
      nut.style.setProperty("--i", String(i));
      // Gắn lại đúng chỗ. insertBefore một phần tử đang có thì nó chỉ dời chỗ,
      // không dựng lại — hoạt ảnh đang chạy của ô không bị cắt ngang.
      if (bangEl.children[i] !== nut) bangEl.insertBefore(nut, bangEl.children[i] || null);
    });
    // Lưới vừa thu nhỏ: bỏ các chỗ thừa phía sau.
    while (bangEl.children.length > ds.o.length) bangEl.lastElementChild.remove();
    cho.length = Math.min(cho.length, ds.o.length);
    datCuon(ds, bangEl);
  }

  // ---------- Cuộn trên sóng (30-10-2026) ----------
  //
  // Danh sách dài hơn khung: bảng nằm trong một .qua-khung chỉ rộng `hien` cột
  // (ngang) hoặc cao `hien` dòng (dọc). Hai kiểu chạy (`cuonKieu`):
  //   • "qua-lai" — trượt tới cuối, dừng, trượt về, dừng. Không cần bản sao.
  //   • "lap" (31-10-2026) — chạy một chiều mãi, nối đuôi liền mạch: phía sau
  //     bảng thật có một BẢN SAO (.qua-bang-sao), cả hai nằm trong .qua-dai và
  //     .qua-dai trượt đúng một chu kỳ rồi lặp. Bản sao được đồng bộ theo bảng
  //     thật (class ô, con số, "+N", thanh thời gian) nên lúc đi qua mép nó vẫn
  //     sáng vàng / chạy số như ô thật.
  const DUNG_MS = 1600;

  function khungCua(bangEl) {
    let cha = bangEl.parentElement;
    if (cha?.classList.contains("qua-dai")) cha = cha.parentElement;
    return cha?.classList.contains("qua-khung") ? cha : null;
  }

  // Ẩn / hiện bảng thì khung bọc ngoài cũng theo (khung có padding riêng).
  function anBang(bangEl, an) {
    bangEl.hidden = an;
    const khung = khungCua(bangEl);
    if (khung) khung.hidden = an;
  }

  function dungCuon(bangEl) {
    bangEl.__anim?.cancel();
    bangEl.__anim = null;
    bangEl.__khoaCuon = "";
  }

  function datCuon(ds, bangEl) {
    const cuon = ds.cuon === "ngang" || ds.cuon === "doc" ? ds.cuon : "tat";
    const lap = cuon !== "tat" && ds.cuonKieu === "lap";
    let khung = khungCua(bangEl);
    if (cuon === "tat") {
      dungCuon(bangEl);
      boLap(bangEl);
      if (khung) khung.replaceWith(bangEl);
      return;
    }
    if (!khung) {
      khung = document.createElement("div");
      bangEl.replaceWith(khung);
      khung.append(bangEl);
      if (CHE_DO_CHINH) {
        // Trên khung chỉnh: rê chuột vào thì đứng lại cho dễ bấm, kéo ô.
        khung.addEventListener("mouseenter", () => bangEl.__anim?.pause());
        khung.addEventListener("mouseleave", () => bangEl.__anim?.play());
      }
      new ResizeObserver(() => doCuon(bangEl)).observe(bangEl);
    }
    if (lap) ganLap(bangEl);
    else boLap(bangEl);
    khung.className = `qua-khung cuon-${cuon}`;
    khung.hidden = bangEl.hidden;
    bangEl.__cuon = { cuon, lap, hien: ds.hien || 2, tocDo: ds.tocDo || 45, cot: ds.cot, hang: ds.hang };
    requestAnimationFrame(() => doCuon(bangEl));
  }

  // ----- Kiểu "lap": dải chứa bảng thật + bản sao -----

  function ganLap(bangEl) {
    if (bangEl.__dai) return;
    dungCuon(bangEl);
    const dai = document.createElement("div");
    dai.className = "qua-dai";
    const ban = document.createElement("div");
    ban.setAttribute("aria-hidden", "true");
    bangEl.replaceWith(dai);
    dai.append(bangEl, ban);
    bangEl.__dai = dai;
    bangEl.__ban = ban;
    // Gộp các thay đổi dồn dập (số chạy mỗi khung hình) thành một lần chép mỗi
    // 50ms. setTimeout chứ không rAF: nguồn OBS đang ẩn thì rAF đứng hẳn, và một
    // lượt hẹn treo sẽ chặn mọi lần đồng bộ sau đó.
    let cho = 0;
    bangEl.__theoDoi = new MutationObserver(() => {
      if (cho) return;
      cho = setTimeout(() => {
        cho = 0;
        dongBoSao(bangEl, ban);
      }, 50);
    });
    bangEl.__theoDoi.observe(bangEl, { subtree: true, childList: true, attributes: true, characterData: true });
    dongBoSao(bangEl, ban);
  }

  function boLap(bangEl) {
    const dai = bangEl.__dai;
    if (!dai) return;
    dungCuon(bangEl);
    bangEl.__theoDoi?.disconnect();
    dai.replaceWith(bangEl);
    bangEl.__dai = bangEl.__ban = bangEl.__theoDoi = null;
  }

  // Ô đổi hẳn (món khác, ảnh khác, chữ khác) thì sao lại cả ô; còn lại chỉ chép
  // những thứ đổi theo nhịp quà — chép cả ô mỗi lần sẽ chạy lại hoạt ảnh CSS
  // của bản sao từ đầu, nhìn giật.
  const khoaO = (o) =>
    [
      o.classList[0],
      o.dataset.id || "",
      o.querySelector("img")?.getAttribute("src") || "",
      o.querySelector(".qo-nhan-chu")?.textContent || "",
    ].join("|");

  function dongBoSao(bangEl, ban) {
    ban.className = `${bangEl.className} qua-bang-sao`;
    ban.style.setProperty("--cot", bangEl.style.getPropertyValue("--cot"));
    const goc = bangEl.children;
    while (ban.children.length > goc.length) ban.lastElementChild.remove();
    for (let i = 0; i < goc.length; i++) {
      const o = goc[i];
      const m = ban.children[i];
      const khoa = khoaO(o);
      if (!m || m.__khoa !== khoa) {
        const moi = o.cloneNode(true);
        moi.__khoa = khoa;
        if (m) m.replaceWith(moi);
        else ban.append(moi);
        continue;
      }
      if (m.className !== o.className) m.className = o.className;
      for (const chon of [".qo-so-chu", ".qo-cong"]) {
        const a = o.querySelector(chon);
        const b = m.querySelector(chon);
        if (a && b && b.textContent !== a.textContent) b.textContent = a.textContent;
      }
      for (const chon of [".qo-cong", ".qo-dem"]) {
        const a = o.querySelector(chon);
        const b = m.querySelector(chon);
        if (a && b && b.className !== a.className) b.className = a.className;
      }
      const ra = o.querySelector(".qo-dem i");
      const rb = m.querySelector(".qo-dem i");
      if (ra && rb && rb.style.cssText !== ra.style.cssText) rb.style.cssText = ra.style.cssText;
    }
  }

  // Đo bước cột / dòng thật trên trang (ô vuông hay thanh ngang, khoảng cách
  // khác nhau) rồi đặt cỡ khung và quãng trượt. Gọi lại nhiều lần cũng chỉ
  // dựng lại hoạt ảnh khi số đo đổi — quà về mỗi 250ms không làm nó giật về 0.
  function doCuon(bangEl) {
    const c = bangEl.__cuon;
    const khung = khungCua(bangEl);
    const o = bangEl.children;
    if (!c || !khung || !o.length || bangEl.hidden) return;
    const a = o[0];
    const ngang = c.cuon === "ngang";
    let khoang, quang, chuKy;
    if (ngang) {
      const buoc = c.cot > 1 ? o[1].offsetLeft - a.offsetLeft : a.offsetWidth + 10;
      const hien = Math.min(c.hien, c.cot);
      khoang = hien * buoc - (buoc - a.offsetWidth);
      quang = (c.cot - hien) * buoc;
      chuKy = c.cot * buoc;
      khung.style.width = `${khoang}px`;
      khung.style.height = "";
    } else {
      const buoc = c.hang > 1 && o[c.cot] ? o[c.cot].offsetTop - a.offsetTop : a.offsetHeight + 14;
      const hien = Math.min(c.hien, c.hang);
      khoang = hien * buoc - (buoc - a.offsetHeight);
      quang = (c.hang - hien) * buoc;
      chuKy = c.hang * buoc;
      khung.style.height = `${khoang}px`;
      khung.style.width = "";
    }
    const dai = c.lap ? bangEl.__dai : null;
    if (dai) {
      // Bản sao bắt đầu đúng một bước sau ô cuối, để chỗ nối trông như mọi chỗ khác.
      dai.style.flexDirection = ngang ? "row" : "column";
      const ban = bangEl.__ban;
      ban.style.margin = ngang ? `0 0 0 ${chuKy - bangEl.offsetWidth}px` : `${chuKy - bangEl.offsetHeight}px 0 0 0`;
      ban.hidden = quang <= 0;
    }
    const khoa = [c.cuon, c.lap, khoang, quang, chuKy, c.tocDo].join("|");
    if (khoa === bangEl.__khoaCuon) return;
    bangEl.__khoaCuon = khoa;
    bangEl.__anim?.cancel();
    bangEl.__anim = null;
    if (quang <= 0) return;
    const dich = (x) => (ngang ? `translateX(${x}px)` : `translateY(${x}px)`);
    if (dai) {
      bangEl.__anim = dai.animate([{ transform: dich(0) }, { transform: dich(-chuKy) }], {
        duration: (chuKy / c.tocDo) * 1000,
        iterations: Infinity,
      });
    } else {
      const truot = (quang / c.tocDo) * 1000;
      const T = 2 * DUNG_MS + 2 * truot;
      const e = "ease-in-out";
      bangEl.__anim = bangEl.animate(
        [
          { transform: dich(0), offset: 0, easing: e },
          { transform: dich(0), offset: DUNG_MS / T, easing: e },
          { transform: dich(-quang), offset: (DUNG_MS + truot) / T, easing: e },
          { transform: dich(-quang), offset: (2 * DUNG_MS + truot) / T, easing: e },
          { transform: dich(0), offset: 1 },
        ],
        { duration: T, iterations: Infinity }
      );
    }
    if (CHE_DO_CHINH && khung.matches(":hover")) bangEl.__anim.pause();
  }

  // ---------- Nhận quà ----------

  function nhanQua(p, them) {
    chayLai(p.el, "nhan-qua", 800);
    p.cong.textContent = "+" + dinhDang(them);
    chayLai(p.cong, "bay", 1400);
    kichHoat(p);
  }

  // Ô chuyển vàng, viền sáng chạy vòng, ảnh chuyển động — tới khi hết
  // `sangGiay` giây kể từ món quà cuối cùng.
  function kichHoat(p) {
    p.el.classList.add("chay");
    clearTimeout(p.henTat);
    // Món này còn hiệu ứng đang chạy (thanh thời gian dưới ô): giữ vàng tới khi
    // thanh hết, không tắt sớm theo `sangGiay`.
    // Đang có thanh (hiệu ứng chạy hoặc chờ lượt): vàng tắt khi server báo hết,
    // không theo giờ — chờ lượt có thể lâu hơn `sangGiay` nhiều.
    if (p.demHet) return;
    p.henTat = setTimeout(() => tatChay(p), (cfg?.qua?.sangGiay || 8) * 1000);
  }

  function tatChay(p) {
    clearTimeout(p.henTat);
    p.henTat = null;
    p.el.classList.remove("chay");
  }

  // ---------- Thanh thời gian hiệu ứng dưới ô (12-10-2026) ----------
  //
  // Món quà nằm trong "Trò chơi" (có luật bắn hiệu ứng): server báo "qua-dem"
  // { ds: [{ giftId, ten, conMs }] } — thời gian hiệu ứng CÒN LẠI của từng món,
  // cộng trên mọi overlay. Ô của món đó hiện một thanh mỏng ngay dưới ô, dài
  // bằng ô, chạy lùi về 0 đúng trong conMs. Có người tặng tiếp (thời gian còn
  // lại tăng lên) thì thanh ĐẦY LẠI rồi lùi theo tổng mới; còn lại giảm vì sửa
  // ước lượng (vừa biết độ dài clip thật) thì chỉ chỉnh tốc độ, không nhảy đầy.
  // Thay cho thanh "COMBO ×N" to giữa màn hình của overlay hiệu ứng.
  const chuanTen = (t) => String(t || "").trim().toLowerCase();
  function khopDem(o, d) {
    if (!o) return false;
    if (o.giftId && d.giftId && String(o.giftId) === String(d.giftId)) return true;
    return Boolean(o.ten) && Boolean(d.ten) && chuanTen(o.ten) === chuanTen(d.ten);
  }

  // Còn bao nhiêu ms hiệu ứng của ô này TÍNH TỚI LÚC NÀY: chỉ phần "đang chạy"
  // trôi theo đồng hồ, phần chờ lượt thì đứng yên.
  function conHienTai(p) {
    const m = p.demMoc;
    if (!m) return 0;
    return Math.max(0, m.conMs - Math.min(performance.now() - m.luc, m.dangChayMs));
  }

  // Một lần server báo cho ô này: conMs = tổng hiệu ứng còn lại của món, dangChayMs
  // = phần còn lại của clip ĐANG PHÁT của món (0 = chưa tới lượt / đang xen giữa
  // món khác). Thanh lùi đúng trong dangChayMs rồi đứng lại chờ lần báo kế tiếp;
  // chưa tới lượt thì đứng yên và ô "chờ lượt" (12-10-2026, chủ yêu cầu thanh khớp
  // thời gian hiệu ứng THẬT trên sóng).
  function chayDem(p, conMs, dangChayMs, lamDay) {
    if (lamDay || !p.demTong) p.demTong = conMs;
    p.demTong = Math.max(p.demTong, conMs);
    const tong = p.demTong;
    const r = p.demRay;
    r.style.transition = "none";
    r.style.transform = `scaleX(${conMs / tong})`;
    void r.offsetWidth; // chốt vị trí rồi mới cho chạy
    if (dangChayMs > 0) {
      r.style.transition = `transform ${dangChayMs}ms linear`;
      r.style.transform = `scaleX(${Math.max(0, conMs - dangChayMs) / tong})`;
    }
    p.demMoc = { luc: performance.now(), conMs, dangChayMs };
    p.demHet = 1; // đang có thanh
    p.demEl.classList.add("hien");
    p.demEl.classList.toggle("cho", !(dangChayMs > 0));
    p.el.classList.toggle("cho-luot", !(dangChayMs > 0));
    if (lamDay && !(dangChayMs > 0)) chayLai(p.el, "nhan-qua", 800); // vừa nhận, xếp hàng chờ
    // Ô vàng suốt thời gian còn hiệu ứng (đang chạy hay chờ lượt) — tắt khi
    // server báo món này hết (xem "qua-dem" bên dưới).
    p.el.classList.add("chay");
    clearTimeout(p.henTat);
    clearTimeout(p.henDem);
    // Lưới an toàn: mất tin "hết" (mất mạng) thì vẫn tự cất sau khi hết giờ + 15s.
    p.henDem = setTimeout(() => {
      anDem(p);
      tatChay(p);
    }, conMs + 15000);
  }

  function anDem(p) {
    clearTimeout(p.henDem);
    p.demHet = 0;
    p.demTong = 0;
    p.demMoc = null;
    p.demEl.classList.remove("hien", "cho");
    p.el.classList.remove("cho-luot");
  }

  socket.on("qua-dem", ({ ds } = {}) => {
    const hieuUng = cfg?.qua?.hieuUng !== false;
    for (const p of oEls.values()) {
      const d = hieuUng && (ds || []).find((x) => khopDem(p.o, x));
      const con = Math.max(0, Number(d?.conMs) || 0);
      if (!con) {
        if (p.demHet) {
          // Hết hiệu ứng (hoặc bị cắt — Dừng / Xoá): cất thanh, vàng tắt nhẹ sau đó.
          anDem(p);
          clearTimeout(p.henTat);
          p.henTat = setTimeout(() => tatChay(p), 600);
        }
        continue;
      }
      const chay = Math.min(con, Math.max(0, Number(d.dangChayMs) || 0));
      chayDem(p, con, chay, !p.demHet || con > conHienTai(p) + 400);
    }
  });;

  // Khung xem trước bấm "Xem thử hiệu ứng" (chỉ trong trang này, không cộng số).
  function thu(id) {
    const p = oEls.get(id);
    if (!p) return;
    chayLai(p.el, "nhan-qua", 800);
    kichHoat(p);
  }

  // ---------- LIVE ----------

  // Cùng quy ước với bảng thả tim: đang nối lại thì giữ nguyên, chỉ những
  // trạng thái kết thúc hẳn mới tính là "không LIVE".
  const KET_THUC = new Set(["idle", "disconnected", "error"]);
  socket.on("connection-status", (st) => {
    const s = st?.status;
    if (s === "connected") live = true;
    else if (KET_THUC.has(s)) live = false;
    else return;
    for (const ds of cfg?.danhSach || []) {
      const el = layBangCuoi(ds.id);
      if (el) anBang(el, !hienDs(ds));
    }
  });

  return {
    ve,
    thu,
    phan: (id) => oEls.get(id) || null,
    // Danh sách đang chứa ô này.
    dsCua: (id) => oEls.get(id)?.ds || null,
    // Sửa chữ ngay trên khung xong: vẽ lại chữ (mới, hoặc chữ cũ khi huỷ) —
    // lúc sửa, ô chữ đã bị thay bằng một ô nhập tạm.
    veLaiChu: (id, chuMoi) => {
      const p = oEls.get(id);
      if (p) veChu(p, chuMoi ?? p.chu ?? "");
    },
  };
})();
