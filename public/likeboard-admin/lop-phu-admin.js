// Trang cài đặt Lớp phủ màn hình — bố cục, bảng thả tim (phần khối) và các
// danh sách quà.
//
// Phần số liệu bảng thả tim (tone, mục tiêu, danh sách xếp hạng) vẫn nằm ở
// likeboard-admin.js như trước; file này lo:
//   • hai mục — Bảng xếp hạng thả tim / Bảng quà tặng — mở bằng dòng con ở
//     thanh bên (#likeboard, #qua); công tắc hiện / ẩn nằm ngay đầu mỗi mục;
//   • khung xem trước ghim bên phải: chính trang lớp phủ ở chế độ kéo thả
//     (?chinh=1), thu nhỏ vừa chiều cao cửa sổ. Mọi thao tác trên khung (kéo,
//     kéo góc đổi cỡ, bấm đúp sửa chữ, bấm chọn ô, bấm "+") tới đây bằng
//     postMessage, ở đây gọi API lưu, server phát "lop-phu" cho mọi trang —
//     kể cả OBS;
//   • các danh sách quà: mỗi danh sách một lưới cột × dòng cố định, sửa trực
//     quan ngay trên lưới (bấm "+" đặt quà, kéo ô đổi chỗ, bấm ô để sửa chữ).
//
// `socket` là của likeboard-admin.js (nạp trước file này).
(function () {
  // "vongquay": Vòng quay may mắn (04-10-2026) — một khối cố định như hủ.
  // "vaophong": Hiệu ứng vào phòng (08-10-2026) — lớp phủ RIÊNG, không phải
  // khối của lớp phủ chính; khung xem trước chồng nó lên trên (#preview-vp).
  const MUC = ["likeboard", "qua", "hu", "vongquay", "vaophong", "vinhdanh", "livefest"];
  const KHOI_CO_DINH = ["likeboard", "hu", "vongquay", "vinhdanh", "livefest"];
  // Cùng số với server/lop-phu.js.
  const TOI_DA_COT = 12;
  const TOI_DA_HANG = 12;
  const TOI_DA_O = 144;
  const TOI_DA_DS = 6;
  const VI_TRI_LIKEBOARD = { ngang: "phai", doc: "duoi", x: 16 / 1080, y: 16 / 1920 };
  // Cùng số với KHOI_HU trong server/lop-phu.js.
  const VI_TRI_HU = { ngang: "trai", doc: "duoi", x: 0.03, y: 0.2 };
  // Cùng số với KHOI_VQ trong server/lop-phu.js.
  const VI_TRI_VQ = { ngang: "phai", doc: "tren", x: 0.03, y: 0.12 };
  // Cùng số với KHOI_LF / KHOI_VD trong server/lop-phu.js.
  const VI_TRI_LF = { ngang: "trai", doc: "tren", x: 0.01, y: 0.1 };
  const VI_TRI_VD = { ngang: "trai", doc: "tren", x: 0.0, y: 0.06 };
  // Chỗ mặc định của danh sách thứ i — bản sao khoiMacDinhDs() của server.
  const viTriGocDs = (i) => ({
    ngang: i % 2 ? "trai" : "phai",
    doc: "tren",
    x: 0.02,
    y: Math.max(0.06, 0.46 - Math.floor(i / 2) * 0.2),
  });

  let st = null; // { config, tong } — bản mới nhất từ server
  let mucDangMo = "likeboard";
  let dsDangChon = null; // id danh sách đang mở
  let oDangChon = null; // id ô quà đang chọn
  let keoTu = null; // chỗ (index) đang kéo trong lưới

  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  function dinhDang(n) {
    n = Math.max(0, Math.round(Number(n) || 0));
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(".0", "").replace(".", ",") + "M";
    if (n >= 1e5) return Math.round(n / 1e3) + "K";
    return n.toLocaleString("vi-VN");
  }

  // ---------- Lưu ----------

  async function luu(patch) {
    const res = await fetch("/api/lop-phu/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }).catch(() => null);
    if (!res || !res.ok) {
      thongBao("Không lưu được cài đặt lớp phủ", "loi");
      return null;
    }
    const config = await res.json();
    st = { ...(st || {}), config };
    veTatCa();
    return config;
  }

  const dsList = () => st?.config?.danhSach || [];
  const dsHienTai = () => dsList().find((d) => d.id === dsDangChon) || null;
  const luuDs = (list) => luu({ danhSach: list });
  const suaDs = (id, fn) => luuDs(dsList().map((d) => (d.id === id ? fn({ ...d, o: [...d.o] }) : d)));

  // Ô quà theo id: danh sách chứa nó và chỗ của nó.
  function timO(id) {
    for (const ds of dsList()) {
      const i = ds.o.findIndex((o) => o && o.id === id);
      if (i >= 0) return { ds, i, o: ds.o[i] };
    }
    return null;
  }

  function suaO(id, thay) {
    const t = timO(id);
    if (!t) return null;
    return suaDs(t.ds.id, (d) => {
      d.o[t.i] = { ...t.o, ...thay };
      return d;
    });
  }

  // ---------- Khung xem trước ----------

  const trangEl = document.querySelector(".lp-trang");
  const phaiEl = document.querySelector(".lp-phai");
  const vungEl = document.querySelector(".lp-xem-vung");
  const khungEl = document.getElementById("xem-khung");
  const iframe = document.getElementById("preview");
  const ttEl = document.getElementById("xem-tiktok");

  function guiXem(tin) {
    try {
      iframe.contentWindow?.postMessage(tin, location.origin);
    } catch {}
  }

  // Khung vừa khít chiều cao ngăn phải. Khung dọc: rộng theo cao (9:16), nhưng
  // không ăn quá 45% bề ngang trang. Khung ngang: ngăn phải nở ra tới ~55% bề
  // ngang để khung 16:9 đủ to mà nhìn — đó là lúc dùng màn hình ngang.
  function coKhung() {
    const ngang = khungEl.classList.contains("ngang");
    const W = trangEl.clientWidth;
    const PAD = 34; // lề trong của thẻ ngăn phải (16px mỗi bên) + viền
    let rong;
    let cao;
    if (!ngang) {
      cao = Math.max(300, vungEl.clientHeight - 12);
      rong = (cao * 9) / 16;
      const toiDa = Math.max(220, W * 0.45 - PAD);
      if (rong > toiDa) {
        rong = toiDa;
        cao = (rong * 16) / 9;
      }
    } else {
      rong = Math.max(360, Math.min(W * 0.56 - PAD, 1100));
      cao = (rong * 9) / 16;
      const caoToiDa = vungEl.clientHeight - 12;
      if (caoToiDa > 150 && cao > caoToiDa) {
        cao = caoToiDa;
        rong = (cao * 16) / 9;
      }
    }
    rong = Math.round(rong);
    cao = Math.round(cao);
    phaiEl.style.width = `${rong + PAD}px`;
    khungEl.style.width = `${rong}px`;
    khungEl.style.height = `${cao}px`;
    const s = rong / (ngang ? 1920 : 1080);
    iframe.style.transform = `scale(${s})`;
    ttEl.style.transform = `scale(${s})`;
    const vp = document.getElementById("preview-vp");
    if (vp) vp.style.transform = `scale(${s})`;
  }
  new ResizeObserver(coKhung).observe(trangEl);
  new ResizeObserver(coKhung).observe(vungEl);

  // Khối đang được mở ở ngăn trái, để khung viền đúng khối.
  const khoiDangMo = () => (mucDangMo === "qua" ? dsDangChon : mucDangMo);

  iframe.addEventListener("load", () => {
    const k = khoiDangMo();
    if (k) guiXem({ loai: "gumballz-lop-phu-chon", khoi: k });
    if (oDangChon) guiXem({ loai: "gumballz-lop-phu-chon-o", id: oDangChon });
  });
  iframe.src = "/gumballz/lopphu?chinh=1";

  addEventListener("message", (e) => {
    if (e.origin !== location.origin || e.source !== iframe.contentWindow) return;
    const d = e.data || {};
    if (!st?.config) return;
    const coKhoi = (id) => typeof id === "string" && Boolean(st.config.khoi?.[id]);
    if (d.loai === "gumballz-lop-phu-vi-tri" && coKhoi(d.khoi) && d.viTri) {
      luu({ khoi: { [d.khoi]: d.viTri } });
    } else if (d.loai === "gumballz-lop-phu-co" && coKhoi(d.khoi)) {
      // Đổi cỡ từ cạnh/góc phía neo làm khối dời chỗ: lưu cả chỗ đứng cùng lần.
      luu({ khoi: { [d.khoi]: { ...(d.viTri || {}), co: Number(d.co) } } });
    } else if (d.loai === "gumballz-lop-phu-chon" && coKhoi(d.khoi)) {
      // Trạm gắp / đường bay (27-10-2026) là của trò chơi Hủ quà: mở mục Hủ quà.
      if (d.khoi === "tramgap" || d.khoi === "maybay") moMuc("hu", false);
      else if (KHOI_CO_DINH.includes(d.khoi)) moMuc(d.khoi, false);
      else {
        chonDs(d.khoi, false);
        moMuc("qua", false);
        if (d.o) chonO(d.o, false);
      }
    } else if (d.loai === "gumballz-lop-phu-them-o" && dsList().some((x) => x.id === d.ds)) {
      chonDs(d.ds, false);
      moMuc("qua", false);
      moKhoQua({ ds: d.ds, cho: Number(d.cho) });
    } else if (d.loai === "gumballz-lop-phu-sua-chu") {
      if (d.loaiChu === "qua" && d.id) suaO(d.id, { nhan: String(d.chu || "") });
      else if (d.loaiChu === "tieu-de") luu({ likeboard: { tieuDe: String(d.chu || "") } });
      else if (d.loaiChu === "hu-ten") luu({ hu: { tieuDe: String(d.chu || "") } });
    }
  });

  document.querySelectorAll(".btn-khung").forEach((b) =>
    b.addEventListener("click", () => luu({ khung: b.dataset.khung }))
  );

  // Giao diện TikTok giả lập: chỉ để biết chỗ nào trên màn hình người xem bị
  // tên kênh, bình luận, thanh nhập che mất. Không lên sóng. Mang tên, ảnh và
  // fan của GumballZ (28-09-2026, theo yêu cầu chủ).
  ttEl.innerHTML = `
    <div class="lp-tt-tren">
      <div class="lp-tt-host">
        <img class="lp-tt-ava" src="/likeboard-admin/avt-gumballz.png" alt="" draggable="false" />
        <div><div class="lp-tt-ten">GumballZ</div><div class="lp-tt-phu">♥ 12,3K</div></div>
        <div class="lp-tt-follow">+ Follow</div>
      </div>
      <div class="lp-tt-nguoi"><i></i><i></i><i></i><div class="lp-tt-dem">1,2K</div><div class="lp-tt-x">×</div></div>
    </div>
    <div class="lp-tt-chip-hang"><div class="lp-tt-chip">🏆 Xếp hạng giờ</div><div class="lp-tt-chip">Khám phá</div></div>
    <div class="lp-tt-binh-luan">
      <div class="lp-tt-bl"><i></i><span><b>Fan GumballZ</b>hay quá anh ơi 😍</span></div>
      <div class="lp-tt-bl"><i></i><span><b>Only GumballZ</b>đã gửi Hoa hồng 🌹 ×1</span></div>
      <div class="lp-tt-bl"><i></i><span><b>GumballZ mãi đỉnh</b>đã tham gia</span></div>
      <div class="lp-tt-bl"><i></i><span><b>Fan GumballZ</b>x2 đi anh ơi</span></div>
    </div>
    <div class="lp-tt-duoi">
      <div class="lp-tt-go">Thêm bình luận…</div>
      <div class="lp-tt-nut">⋯</div><div class="lp-tt-nut">🎁</div><div class="lp-tt-nut">↗</div>
    </div>`;

  const hienTikTok = document.getElementById("xem-hien-tiktok");
  try {
    hienTikTok.checked = localStorage.getItem("lopPhu.anTikTok") !== "1";
  } catch {}
  const apTikTok = () => ttEl.classList.toggle("an", !hienTikTok.checked);
  hienTikTok.addEventListener("change", () => {
    apTikTok();
    try {
      localStorage.setItem("lopPhu.anTikTok", hienTikTok.checked ? "0" : "1");
    } catch {}
  });
  apTikTok();

  // ---------- Hai mục ----------

  function moMuc(ten, baoXem = true) {
    if (!MUC.includes(ten)) ten = "likeboard";
    mucDangMo = ten;
    for (const k of MUC) document.getElementById(`muc-${k}`).hidden = k !== ten;
    // Mục Vào phòng: hiện viền + nhãn vùng video / khung tên trên lớp Vào phòng,
    // và ô Chạy thử vào phòng dưới khung xem trước.
    baoLopVaoPhong();
    const thu = document.getElementById("vp-thu");
    if (thu) thu.hidden = ten !== "vaophong";
    const baoThu = document.getElementById("vp-thu-bao");
    if (baoThu && ten !== "vaophong") baoThu.hidden = true;
    // 19-10-2026 (chủ): mục Vào phòng chỉ có Chạy thử vào phòng; các mục khác
    // chỉ có Bắn thử quà.
    const banThu = document.getElementById("bt-hang");
    if (banThu) banThu.hidden = ten === "vaophong";
    const baoBan = document.getElementById("bt-bao");
    if (baoBan && ten === "vaophong") baoBan.hidden = true;
    // Địa chỉ mang #muc để thanh bên sáng đúng dòng con và F5 mở lại đúng chỗ.
    // replaceState không bắn "hashchange", nên báo thanh bên bằng tay.
    if (location.hash !== `#${ten}`) history.replaceState(null, "", `#${ten}`);
    dispatchEvent(new Event("gumballz-muc-con"));
    const k = khoiDangMo();
    if (baoXem && k) guiXem({ loai: "gumballz-lop-phu-chon", khoi: k });
  }

  // Bấm dòng con ở thanh bên (#likeboard / #qua).
  addEventListener("hashchange", () => moMuc((location.hash || "").slice(1)));

  // Công tắc hiện / ẩn ở đầu mỗi mục có khối cố định (bảng thả tim, hủ quà).
  document.querySelectorAll(".khoi-hien[data-khoi]").forEach((o) =>
    o.addEventListener("change", (e) => luu({ khoi: { [o.dataset.khoi]: { hien: e.target.checked } } }))
  );

  // Cỡ và chỗ đứng: một cặp nút ở mỗi mục. Mục danh sách quà đổi khối theo
  // danh sách đang mở (data-khoi-dk được cập nhật mỗi lần vẽ).
  document.querySelectorAll("[data-khoi-dk]").forEach((sec) => {
    sec.querySelector(".khoi-co-goc")?.addEventListener("click", () => {
      const ten = sec.dataset.khoiDk;
      if (ten) luu({ khoi: { [ten]: { co: 1 } } });
    });
    sec.querySelector(".khoi-ve-cho")?.addEventListener("click", () => {
      const ten = sec.dataset.khoiDk;
      if (!ten) return;
      const i = dsList().findIndex((d) => d.id === ten);
      const goc =
        ten === "likeboard" ? VI_TRI_LIKEBOARD : ten === "hu" ? VI_TRI_HU : ten === "vongquay" ? VI_TRI_VQ : ten === "livefest" ? VI_TRI_LF : ten === "vinhdanh" ? VI_TRI_VD : viTriGocDs(Math.max(0, i));
      luu({ khoi: { [ten]: goc } });
    });
  });

  const moTaViTri = (k) =>
    `${k.doc === "tren" ? "Trên" : "Dưới"} ${k.ngang === "trai" ? "trái" : "phải"}`;

  function veKhoi() {
    const cfg = st.config;
    document.querySelectorAll(".khoi-hien[data-khoi]").forEach((o) => {
      o.checked = cfg.khoi[o.dataset.khoi]?.hien !== false;
    });
    document.querySelectorAll("[data-khoi-dk]").forEach((sec) => {
      const k = cfg.khoi[sec.dataset.khoiDk];
      if (!k) return;
      const coSo = sec.querySelector(".khoi-co-so"), viTri = sec.querySelector(".khoi-vi-tri");
      if (coSo) coSo.textContent = `${Math.round(k.co * 100)}%`;
      if (viTri) viTri.textContent = moTaViTri(k);
    });
    document.querySelectorAll(".btn-khung").forEach((b) => b.classList.toggle("is-active", cfg.khung === b.dataset.khung));
    const ngang = cfg.khung === "ngang";
    if (khungEl.classList.contains("ngang") !== ngang) {
      khungEl.classList.toggle("ngang", ngang);
      coKhung();
    }
  }

  // Tiêu đề bảng thả tim (cũng sửa được bằng cách bấm đúp trên khung).
  const tieuDe = document.getElementById("lb-tieu-de");
  let henTieuDe;
  tieuDe.addEventListener("input", () => {
    clearTimeout(henTieuDe);
    henTieuDe = setTimeout(() => luu({ likeboard: { tieuDe: tieuDe.value } }), 450);
  });
  const lbMau = document.getElementById("lb-mau");
  lbMau.addEventListener("change", () => luu({ likeboard: { mau: lbMau.checked } }));

  // ---------- Các danh sách: thẻ chọn ----------

  const tabEl = document.getElementById("ds-tab");
  const dsThe = document.getElementById("ds-the");
  const dsTrong = document.getElementById("ds-trong");

  function chonDs(id, baoXem = true) {
    if (!dsList().some((d) => d.id === id)) id = dsList()[0]?.id || null;
    if (dsDangChon !== id) {
      dsDangChon = id;
      if (oDangChon && timO(oDangChon)?.ds.id !== id) oDangChon = null;
      chuKyLuoi = "";
    }
    veDs();
    if (baoXem && id && mucDangMo === "qua") guiXem({ loai: "gumballz-lop-phu-chon", khoi: id });
  }

  function veTab() {
    const list = dsList();
    tabEl.innerHTML = list
      .map((d) => {
        const hien = st.config.khoi[d.id]?.hien !== false;
        const so = d.o.filter(Boolean).length;
        return `<button type="button" role="tab" class="lp-ds-tab-nut${d.id === dsDangChon ? " dang-chon" : ""}${hien ? "" : " dang-tat"}"
          data-id="${esc(d.id)}" aria-selected="${d.id === dsDangChon}" title="${hien ? "" : "Đang ẩn trên lớp phủ"}">
          <span class="lp-ds-tab-kieu">${d.kieu === "thanh" ? "☰" : "▦"}</span>
          <span class="lp-ds-tab-ten">${esc(d.ten)}</span>
          <small>${so}/${d.o.length}</small>
        </button>`;
      })
      .join("");
    document.getElementById("ds-them").disabled = list.length >= TOI_DA_DS;
  }

  tabEl.addEventListener("click", (e) => {
    const nut = e.target.closest(".lp-ds-tab-nut");
    if (nut) chonDs(nut.dataset.id);
  });

  document.getElementById("ds-them").addEventListener("click", async () => {
    const list = dsList();
    if (list.length >= TOI_DA_DS) return thongBao(`Tối đa ${TOI_DA_DS} danh sách`, "loi");
    const cfg = await luuDs([...list, { ten: `Danh sách ${list.length + 1}`, kieu: "luoi", cot: 3, hang: 2, o: [] }]);
    const moi = cfg?.danhSach?.at(-1);
    if (moi) chonDs(moi.id);
  });

  // ---------- Danh sách đang mở ----------

  const dsTen = document.getElementById("ds-ten");
  const dsHien = document.getElementById("ds-hien");
  let henTen;
  dsTen.addEventListener("input", () => {
    clearTimeout(henTen);
    const id = dsDangChon;
    henTen = setTimeout(() => {
      const ten = dsTen.value.trim();
      if (id && ten) suaDs(id, (d) => ({ ...d, ten }));
    }, 450);
  });
  dsTen.addEventListener("blur", () => {
    if (!dsTen.value.trim()) dsTen.value = dsHienTai()?.ten || "";
  });
  dsHien.addEventListener("change", () => {
    if (dsDangChon) luu({ khoi: { [dsDangChon]: { hien: dsHien.checked } } });
  });

  document.getElementById("ds-xoa").addEventListener("click", async () => {
    const d = dsHienTai();
    if (!d) return;
    const so = d.o.filter(Boolean).length;
    const hoi = so ? `Xoá danh sách “${d.ten}” cùng ${so} ô quà trong đó?` : `Xoá danh sách “${d.ten}”?`;
    if (!(await hoiDialog(hoi, "Xoá", true))) return;
    const conLai = dsList().filter((x) => x.id !== d.id);
    dsDangChon = conLai[0]?.id || null;
    oDangChon = null;
    luuDs(conLai);
  });

  // Đổi kiểu: thanh ngang dài gấp mấy lần ô vuông, nên đổi luôn số cột cho
  // vừa khung hình — giữ nguyên số chỗ (tới trần 8 dòng) và thứ tự các ô.
  document.querySelectorAll(".btn-kieu").forEach((b) =>
    b.addEventListener("click", () => {
      const d = dsHienTai();
      if (!d || d.kieu === b.dataset.kieu) return;
      const cho = d.cot * d.hang;
      const soO = d.o.filter(Boolean).length;
      let cot;
      if (b.dataset.kieu === "thanh") cot = Math.max(1, Math.ceil(Math.max(cho, soO) / TOI_DA_HANG));
      else cot = Math.min(TOI_DA_COT, cho >= 3 ? 3 : cho);
      cot = Math.min(TOI_DA_COT, Math.max(1, cot));
      const hang = Math.min(TOI_DA_HANG, Math.max(1, Math.ceil(Math.max(cho, soO) / cot)));
      // Dồn các ô lên đầu theo thứ tự: bố cục đổi hẳn, giữ chỗ trống ở giữa
      // chẳng còn nghĩa gì.
      const o = d.o.filter(Boolean);
      suaDs(d.id, (x) => ({ ...x, kieu: b.dataset.kieu, cot, hang, o }));
    })
  );

  // Thêm / bớt cột mà các ô vẫn đứng đúng hàng, đúng cột của nó. Ô rơi vào cột
  // bị bỏ thì dồn vào chỗ trống gần nhất phía trước — không mất ô nào.
  function doiCot(d, cotMoi) {
    const moi = Array(cotMoi * d.hang).fill(null);
    const thua = [];
    for (let r = 0; r < d.hang; r++) {
      for (let c = 0; c < d.cot; c++) {
        const o = d.o[r * d.cot + c];
        if (!o) continue;
        if (c < cotMoi) moi[r * cotMoi + c] = o;
        else thua.push(o);
      }
    }
    for (let i = 0; i < moi.length && thua.length; i++) if (!moi[i]) moi[i] = thua.shift();
    return { ...d, cot: cotMoi, o: moi };
  }

  const soOCua = (d) => d.o.filter(Boolean).length;
  const cotBot = document.getElementById("cot-bot");
  const cotThem = document.getElementById("cot-them");
  const hangBot = document.getElementById("hang-bot");
  const hangThem = document.getElementById("hang-them");
  cotBot.addEventListener("click", () => {
    const d = dsHienTai();
    if (d && d.cot > 1) suaDs(d.id, (x) => doiCot(x, x.cot - 1));
  });
  cotThem.addEventListener("click", () => {
    const d = dsHienTai();
    if (d && d.cot < TOI_DA_COT) suaDs(d.id, (x) => doiCot(x, x.cot + 1));
  });
  // Bớt dòng: server dồn ô ở dòng cuối lên chỗ trống phía trước.
  hangBot.addEventListener("click", () => {
    const d = dsHienTai();
    if (d && d.hang > 1) suaDs(d.id, (x) => ({ ...x, hang: x.hang - 1 }));
  });
  hangThem.addEventListener("click", () => {
    const d = dsHienTai();
    if (d && d.hang < TOI_DA_HANG) suaDs(d.id, (x) => ({ ...x, hang: x.hang + 1 }));
  });

  // Cuộn trên sóng: ngang thì khung hiện `hien` cột, dọc thì `hien` dòng; lưới
  // dài hơn chừng đó thì tự trượt qua hết rồi quay lại.
  const tongCuon = (d) => (d.cuon === "doc" ? d.hang : d.cot);
  document.querySelectorAll(".btn-cuon").forEach((b) =>
    b.addEventListener("click", () => {
      const d = dsHienTai();
      if (!d || (d.cuon || "tat") === b.dataset.cuon) return;
      suaDs(d.id, (x) => {
        const moi = { ...x, cuon: b.dataset.cuon };
        // Chưa từng đặt (hoặc đang hiện hết lưới): mặc định bớt một để có chỗ chạy.
        if (moi.cuon !== "tat" && !(x.hien < tongCuon(moi))) moi.hien = Math.max(1, tongCuon(moi) - 1);
        return moi;
      });
    })
  );
  document.querySelectorAll(".btn-cuon-kieu").forEach((b) =>
    b.addEventListener("click", () => {
      const d = dsHienTai();
      if (d && (d.cuonKieu || "qua-lai") !== b.dataset.cuonKieu) suaDs(d.id, (x) => ({ ...x, cuonKieu: b.dataset.cuonKieu }));
    })
  );
  const hienBot = document.getElementById("hien-bot");
  const hienThem = document.getElementById("hien-them");
  hienBot.addEventListener("click", () => {
    const d = dsHienTai();
    if (d && (d.hien || 2) > 1) suaDs(d.id, (x) => ({ ...x, hien: Math.min((x.hien || 2) - 1, tongCuon(x)) }));
  });
  hienThem.addEventListener("click", () => {
    const d = dsHienTai();
    if (d && (d.hien || 2) < tongCuon(d)) suaDs(d.id, (x) => ({ ...x, hien: (x.hien || 2) + 1 }));
  });
  document.querySelectorAll(".btn-toc").forEach((b) =>
    b.addEventListener("click", () => {
      const d = dsHienTai();
      if (d) suaDs(d.id, (x) => ({ ...x, tocDo: Number(b.dataset.toc) }));
    })
  );

  function veCuon(d) {
    const cuon = d.cuon || "tat";
    document.querySelectorAll(".btn-cuon").forEach((b) => b.classList.toggle("is-active", cuon === b.dataset.cuon));
    // style.display chứ không phải [hidden]: .lp-dong là flex, đè mất [hidden].
    document.getElementById("cuon-chi-tiet").style.display = cuon === "tat" ? "none" : "";
    document.getElementById("cuon-kieu-dong").style.display = cuon === "tat" ? "none" : "";
    document.querySelectorAll(".btn-cuon-kieu").forEach((b) => b.classList.toggle("is-active", (d.cuonKieu || "qua-lai") === b.dataset.cuonKieu));
    if (cuon === "tat") return;
    const tong = tongCuon(d);
    const hien = Math.min(d.hien || 2, tong);
    const don = cuon === "doc" ? "dòng" : "cột";
    document.getElementById("hien-mo").textContent = cuon === "doc" ? "Dòng" : "Cột";
    document.getElementById("hien-so").textContent = String(hien);
    hienBot.disabled = hien <= 1;
    hienThem.disabled = hien >= tong;
    document.getElementById("cuon-hint").textContent =
      hien >= tong ? ` · lưới chỉ có ${tong} ${don} — thêm ${don} để có chỗ cuộn` : ` · ${hien}/${tong} ${don}, tự chạy qua hết`;
    // Tốc độ lạ (sửa tay) thì sáng nút gần nhất.
    const toc = d.tocDo || 45;
    const gan = [25, 45, 80].reduce((a, b) => (Math.abs(b - toc) < Math.abs(a - toc) ? b : a));
    document.querySelectorAll(".btn-toc").forEach((b) => b.classList.toggle("is-active", Number(b.dataset.toc) === gan));
  }

  function veDs() {
    const d = dsHienTai();
    dsThe.hidden = !d;
    dsTrong.hidden = Boolean(d) || !st;
    veTab();
    if (!d) return;
    dsThe.dataset.khoiDk = d.id;
    if (document.activeElement !== dsTen) dsTen.value = d.ten;
    dsHien.checked = st.config.khoi[d.id]?.hien !== false;
    document.querySelectorAll(".btn-kieu").forEach((b) => b.classList.toggle("is-active", d.kieu === b.dataset.kieu));
    document.getElementById("cot-so").textContent = String(d.cot);
    document.getElementById("hang-so").textContent = String(d.hang);
    const soO = soOCua(d);
    // Không cho thu lưới tới mức phải bỏ ô quà.
    cotBot.disabled = d.cot <= 1 || (d.cot - 1) * d.hang < soO;
    cotThem.disabled = d.cot >= TOI_DA_COT || (d.cot + 1) * d.hang > TOI_DA_O;
    hangBot.disabled = d.hang <= 1 || d.cot * (d.hang - 1) < soO;
    hangThem.disabled = d.hang >= TOI_DA_HANG || d.cot * (d.hang + 1) > TOI_DA_O;
    document.getElementById("luoi-hint").textContent = `${soO} ô quà · ${d.o.length - soO} chỗ trống`;
    veCuon(d);
    veLuoi(d);
    veOSua();
  }

  // ---------- Lưới sửa trực quan ----------

  const luoiEl = document.getElementById("ds-luoi");

  function anhHoacHop(anh, lop) {
    if (!anh) return `<span class="${lop} lp-hop">🎁</span>`;
    return `<img class="${lop}" src="${esc(anh)}" alt="" referrerpolicy="no-referrer" draggable="false"
      onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'${lop} lp-hop',textContent:'🎁'}))" />`;
  }

  const soCuaO = (o) => {
    const t = st.tong?.[o.id];
    return st.config.qua.so === "so-luong" ? t?.soLuong || 0 : t?.giaTri || 0;
  };

  // Dựng lại lưới chỉ khi cấu trúc đổi; quà về giữa buổi chỉ cập nhật con số.
  let chuKyLuoi = "";
  function veLuoi(d) {
    const chuKy = JSON.stringify([d.id, d.kieu, d.cot, d.o.map((o) => o && [o.id, o.anh, o.nhan, o.ten, o.vang])]);
    if (chuKy !== chuKyLuoi) {
      chuKyLuoi = chuKy;
      luoiEl.className = `lp-luoi kieu-${d.kieu}`;
      luoiEl.style.setProperty("--cot", String(d.cot));
      luoiEl.innerHTML = d.o
        .map((o, i) => {
          if (!o) return `<button type="button" class="lp-cho trong" data-cho="${i}" title="Đặt quà vào chỗ này">+</button>`;
          const chu = o.nhan || o.ten || "Quà";
          return `<button type="button" class="lp-cho${o.vang ? " vang" : ""}" data-cho="${i}" data-id="${esc(o.id)}" draggable="true" title="${esc(o.ten)}${o.nhan ? " — " + esc(o.nhan) : ""}">
            ${anhHoacHop(o.anh, "lp-cho-anh")}
            <span class="lp-cho-chu">${esc(chu)}</span>
            <span class="lp-cho-so"></span>
          </button>`;
        })
        .join("");
    }
    for (const nut of luoiEl.querySelectorAll(".lp-cho[data-id]")) {
      const t = timO(nut.dataset.id);
      if (t) nut.querySelector(".lp-cho-so").textContent = dinhDang(soCuaO(t.o));
      nut.classList.toggle("dang-chon", nut.dataset.id === oDangChon);
    }
  }

  luoiEl.addEventListener("click", (e) => {
    const nut = e.target.closest(".lp-cho");
    const d = dsHienTai();
    if (!nut || !d) return;
    if (nut.dataset.id) chonO(nut.dataset.id);
    else moKhoQua({ ds: d.id, cho: Number(nut.dataset.cho) });
  });

  // Kéo một ô sang chỗ khác: chỗ trống thì dời sang, có ô thì đổi chỗ cho nhau.
  luoiEl.addEventListener("dragstart", (e) => {
    const nut = e.target.closest(".lp-cho[data-id]");
    if (!nut) return;
    keoTu = Number(nut.dataset.cho);
    nut.classList.add("dang-keo");
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", nut.dataset.id);
  });
  luoiEl.addEventListener("dragend", () => {
    keoTu = null;
    luoiEl.querySelectorAll(".dang-keo, .keo-toi").forEach((x) => x.classList.remove("dang-keo", "keo-toi"));
  });
  luoiEl.addEventListener("dragover", (e) => {
    const nut = e.target.closest(".lp-cho");
    if (keoTu == null || !nut) return;
    e.preventDefault();
    luoiEl.querySelectorAll(".keo-toi").forEach((x) => x !== nut && x.classList.remove("keo-toi"));
    nut.classList.add("keo-toi");
  });
  luoiEl.addEventListener("drop", (e) => {
    const nut = e.target.closest(".lp-cho");
    const d = dsHienTai();
    const tu = keoTu;
    keoTu = null;
    if (!nut || !d || tu == null) return;
    e.preventDefault();
    const den = Number(nut.dataset.cho);
    if (den === tu) return;
    suaDs(d.id, (x) => {
      [x.o[tu], x.o[den]] = [x.o[den] || null, x.o[tu]];
      return x;
    });
  });

  // ---------- Ô đang chọn ----------

  const oSua = document.getElementById("o-sua");
  const oNhan = document.getElementById("o-nhan");

  function chonO(id, baoXem = true) {
    const t = id ? timO(id) : null;
    oDangChon = t ? id : null;
    if (t && t.ds.id !== dsDangChon) {
      dsDangChon = t.ds.id;
      chuKyLuoi = "";
    }
    veDs();
    if (baoXem && oDangChon) guiXem({ loai: "gumballz-lop-phu-chon-o", id: oDangChon });
  }

  function veOSua() {
    const t = oDangChon ? timO(oDangChon) : null;
    if (!t || t.ds.id !== dsDangChon) {
      oSua.hidden = true;
      return;
    }
    const o = t.o;
    oSua.hidden = false;
    const khoaAnh = o.anh || "";
    const anhEl = document.getElementById("o-sua-anh");
    if (anhEl.dataset.src !== khoaAnh || !anhEl.firstChild) {
      anhEl.dataset.src = khoaAnh;
      anhEl.innerHTML = anhHoacHop(o.anh, "lp-o-sua-hinh");
    }
    document.getElementById("o-sua-ten").textContent = o.ten || "Quà";
    const gia = document.getElementById("o-sua-gia");
    gia.textContent = o.kimCuong != null ? String(o.kimCuong) : "";
    gia.hidden = o.kimCuong == null;
    const tg = st.tong?.[o.id];
    document.getElementById("o-sua-tong").innerHTML =
      st.config.qua.so === "so-luong"
        ? `${dinhDang(tg?.soLuong || 0)}<small>món</small>`
        : `${dinhDang(tg?.giaTri || 0)}<small>💎</small>`;
    if (document.activeElement !== oNhan) {
      oNhan.value = o.nhan || "";
      oNhan.placeholder = o.ten || "Chữ trên ô";
    }
    const vang = oSua.querySelector('[data-hd="vang"]');
    vang.hidden = st.config.qua.noiBat !== "chon";
    vang.classList.toggle("dang-bat", Boolean(o.vang));
  }

  let henNhan;
  oNhan.addEventListener("input", () => {
    clearTimeout(henNhan);
    const id = oDangChon;
    henNhan = setTimeout(() => id && suaO(id, { nhan: oNhan.value }), 450);
  });

  oSua.addEventListener("click", async (e) => {
    const hd = e.target.closest("[data-hd]")?.dataset.hd;
    const id = oDangChon;
    const t = id ? timO(id) : null;
    if (!hd || !t) return;
    if (hd === "thu") {
      guiXem({ loai: "gumballz-lop-phu-thu-o", id });
    } else if (hd === "vang") {
      suaO(id, { vang: !t.o.vang });
    } else if (hd === "doi") {
      moKhoQua({ thay: id });
    } else if (hd === "xoa") {
      if (!(await hoiDialog(`Bỏ “${t.o.nhan || t.o.ten || "Quà"}” khỏi danh sách? Chỗ đó thành chỗ trống.`, "Bỏ", true))) return;
      oDangChon = null;
      suaDs(t.ds.id, (d) => {
        d.o[t.i] = null;
        return d;
      });
    }
  });

  // ---------- Tuỳ chọn chung ----------

  const sangSo = document.getElementById("sang-so");
  const sangBot = document.getElementById("sang-bot");
  const sangThem = document.getElementById("sang-them");
  const buocSang = (v) => (v <= 10 ? 1 : 5);
  sangBot.addEventListener("click", () => {
    const v = st.config.qua.sangGiay;
    luu({ qua: { sangGiay: v - buocSang(v - 1) } });
  });
  sangThem.addEventListener("click", () => {
    const v = st.config.qua.sangGiay;
    luu({ qua: { sangGiay: v + buocSang(v) } });
  });

  document.querySelectorAll(".btn-so").forEach((b) => b.addEventListener("click", () => luu({ qua: { so: b.dataset.so } })));
  document
    .querySelectorAll(".btn-noi-bat")
    .forEach((b) => b.addEventListener("click", () => luu({ qua: { noiBat: b.dataset.noiBat } })));

  const chiLive = document.getElementById("qua-chi-live");
  const hieuUng = document.getElementById("qua-hieu-ung");
  const tuDatLai = document.getElementById("qua-tu-dat-lai");
  chiLive.addEventListener("change", () => luu({ qua: { hienKhi: chiLive.checked ? "live" : "luon" } }));
  hieuUng.addEventListener("change", () => luu({ qua: { hieuUng: hieuUng.checked } }));
  tuDatLai.addEventListener("change", () => luu({ qua: { tuDatLai: tuDatLai.checked } }));

  document.getElementById("qua-dat-lai").addEventListener("click", async () => {
    if (!(await hoiDialog("Đưa mọi con số trên các danh sách quà về 0? Các ô quà vẫn giữ nguyên.", "Về 0", true))) return;
    const res = await fetch("/api/lop-phu/dat-lai", { method: "POST" }).catch(() => null);
    if (!res || !res.ok) thongBao("Không đặt lại được bảng quà", "loi");
  });

  const HINT_NOI_BAT = {
    tat: "Mọi ô cùng nền tối, chỉ vàng lúc vừa nhận quà",
    "dan-dau": "Ô có tổng cao nhất mỗi danh sách luôn nền vàng",
    chon: "Chọn một ô rồi bấm ★ để cho ô đó nền vàng",
  };

  function veTuyChon() {
    const q = st.config.qua;
    sangSo.textContent = String(q.sangGiay);
    sangBot.disabled = q.sangGiay <= 2;
    sangThem.disabled = q.sangGiay >= 60;
    document.querySelectorAll(".btn-so").forEach((b) => b.classList.toggle("is-active", q.so === b.dataset.so));
    document.querySelectorAll(".btn-noi-bat").forEach((b) => b.classList.toggle("is-active", q.noiBat === b.dataset.noiBat));
    document.getElementById("noi-bat-hint").textContent = HINT_NOI_BAT[q.noiBat] || "";
    chiLive.checked = q.hienKhi === "live";
    hieuUng.checked = q.hieuUng;
    tuDatLai.checked = q.tuDatLai;

    let giaTri = 0;
    let soLuong = 0;
    for (const ds of dsList()) {
      for (const o of ds.o) {
        if (!o) continue;
        giaTri += st.tong?.[o.id]?.giaTri || 0;
        soLuong += st.tong?.[o.id]?.soLuong || 0;
      }
    }
    document.getElementById("qua-tong-gia-tri").textContent = giaTri.toLocaleString("vi-VN");
    document.getElementById("qua-tong-so-luong").textContent = soLuong.toLocaleString("vi-VN");

    if (document.activeElement !== tieuDe) tieuDe.value = st.config.likeboard?.tieuDe || "";
    lbMau.checked = st.config.likeboard?.mau !== false;
  }

  // ---------- Kho quà ----------

  const khoEl = document.getElementById("kho-qua");
  const khoLuoi = document.getElementById("kho-qua-luoi");
  const khoTim = document.getElementById("kho-qua-tim");
  let khoQua = null;
  let khoCho = null; // { ds, cho } = đặt vào chỗ trống; { thay } = đổi quà của ô

  const boDau = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/đ/gi, "d")
      .toLowerCase();
  // Món có mang tên (đã bỏ dấu) này không — kể cả tên cũ `ten_khac` (kho trả tên tiếng Việt từ 10-11-2026).
  const tenTrung = (g, khoa) => boDau(g.name) === khoa || (g.ten_khac || []).some((t) => boDau(t) === khoa);

  // TikTok có vài món trùng tên ở nhiều mức giá ("Yêu bạn" 1, 199, 399). Ô quà
  // khớp theo mọi tên của món, nên gộp lại thành một lựa chọn cho khỏi rối.
  function gopTheoTen(list) {
    const theoTen = new Map();
    for (const g of list) {
      const cu = theoTen.get(g.name);
      if (!cu) {
        theoTen.set(g.name, { ...g, min: g.diamond_count, max: g.diamond_count });
        continue;
      }
      if (g.diamond_count != null) {
        cu.min = Math.min(cu.min ?? g.diamond_count, g.diamond_count);
        cu.max = Math.max(cu.max ?? g.diamond_count, g.diamond_count);
      }
      if (!cu.image_url && g.image_url) cu.image_url = g.image_url;
    }
    return [...theoTen.values()];
  }

  function veKho() {
    const tim = GumballZTimQua.doc(khoTim.value); // số = theo giá, chữ = theo tên (public/shared/tim-qua.js)
    const ds = gopTheoTen(tim ? khoQua.filter((g) => GumballZTimQua.khop(g, tim)) : khoQua);
    const coLuatQua = (g) => coLuat.has(boDau(g.name)) || (g.ten_khac || []).some((t) => coLuat.has(boDau(t)));
    const trong = khoQua.length === 0;
    document.getElementById("kho-qua-trong").classList.toggle("hidden", !trong);
    document.getElementById("kho-qua-trong").classList.toggle("flex", trong);
    khoLuoi.classList.toggle("hidden", trong);
    const moMan = khoQua.length > 0 && khoQua.length <= 60;
    document.getElementById("kho-qua-dem").textContent = khoQua.length
      ? `${new Set(khoQua.map((g) => g.name)).size} quà` + (moMan ? " · kho đầy đủ tự về sau buổi live đầu tiên" : "")
      : "";
    // Quà đang có luật hiệu ứng: đánh dấu trên ô để thấy ngay khi lướt kho.
    const coLuat = new Set(
      luatCache.filter((r) => r.event_type === "gift" && r.event_value).map((r) => boDau(r.event_value))
    );
    khoLuoi.innerHTML = ds
      .map((g) => {
        const gia = g.min == null ? "" : g.min === g.max ? `${g.min}` : `${g.min}–${g.max}`;
        return `
        <button type="button" data-id="${esc(g.id)}" class="gift-tile${coLuatQua(g) ? " co-luat" : ""} flex flex-col items-center gap-0.5 rounded-lg border p-1.5 text-center"
                title="${esc(g.name)}${coLuatQua(g) ? " — đang có luật hiệu ứng" : ""}">
          <span class="flex h-9 w-9 items-center justify-center">${
            g.image_url
              ? `<img src="${esc(g.image_url)}" alt="" loading="lazy" class="h-9 w-9 object-contain" referrerpolicy="no-referrer"
                   onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'text-xl',textContent:'🎁'}))" />`
              : `<span class="text-xl">🎁</span>`
          }</span>
          <span class="line-clamp-2 text-[10px] font-semibold leading-tight" style="color: var(--ink)">${esc(g.name)}</span>
          ${gia ? `<span class="gift-coin">${gia}</span>` : ""}
        </button>`;
      })
      .join("");
  }

  // ---------- Luật chơi & event (bên phải kho quà) ----------
  //
  // Đọc thẳng các luật kích hoạt của trang Phát Video Tự Động: quà nào / sự kiện
  // nào đang bắn hiệu ứng gì. Luật quà có ảnh món quà và bấm được để chọn luôn
  // món đó cho ô đang đặt.
  const NHAN_SU_KIEN = {
    gift: "Quà tặng",
    gift_range: "Quà theo giá trị",
    follow: "Follow",
    share: "Chia sẻ",
    like: "Đạt mốc Like",
    subscribe: "Subscribe",
  };
  let luatCache = [];

  function moTaViec(r) {
    if (r.hanh_dong === "obs_canh") return `OBS → ${r.obs_canh || "(chưa chọn cảnh)"}`;
    if (r.hanh_dong === "am_thanh") return `🔊 ${r.sound_display_name || r.sound_original_name || "(chưa chọn file)"}`;
    return (r.video_display_name || "").trim() || r.video_original_name || "(chưa có video)";
  }

  function giaTriLuat(r) {
    if (r.event_type === "gift_range") {
      const m = String(r.event_value ?? "").trim().match(/^(\d+)\s*-\s*(\d*)$/);
      if (!m) return r.event_value || "";
      return m[2] ? `${m[1]} – ${m[2]} kim cương` : `từ ${m[1]} kim cương`;
    }
    if (r.event_type === "like") return r.event_value ? `mốc ${r.event_value}` : "";
    return r.event_value || (r.event_type === "gift" ? "bất kỳ quà nào" : "");
  }

  function quaCuaLuat(r) {
    if (r.event_type !== "gift" || !r.event_value || !khoQua) return null;
    const khoa = boDau(r.event_value);
    return khoQua.find((g) => tenTrung(g, khoa)) || null;
  }

  // Quà của trò chơi Hủ quà (Đạo Chích & Thiên Thần) — 25-10-2026, chủ: cột này trước chỉ có
  // luật của Trò chơi Tự Động, không gợi ý quà "trộm quà / trả quà". Mỗi phe một nhóm; chọn
  // một món là đặt nó vào ô với chữ "Trộm quà" / "Giải cứu" điền sẵn (sửa lại được).
  const PHE_TC = {
    trom: { tieu: "🦹 Trò chơi Hủ quà · Trộm quà", nhan: "Trộm quà", viec: "Cử đạo chích ra trộm quà trong hủ" },
    cuu: { tieu: "😇 Trò chơi Hủ quà · Giải cứu", nhan: "Giải cứu", viec: "Thiên thần trả lại quà bị trộm" },
  };
  function bacTroChoi(phe, kc) {
    const xu = Math.max(1, Number(kc) || 1);
    const cap = xu >= 500 ? 4 : xu >= 100 ? 3 : xu >= 10 ? 2 : 1;
    return `Bậc ${cap}`;
  }
  function veTroChoiHu() {
    const tc = st?.config?.hu?.troChoi;
    if (!tc) return "";
    // Trò chơi đang tắt vẫn gợi ý (chủ muốn thấy đủ quà của mọi tính năng), chỉ ghi chú.
    const tat = tc.bat === false ? ` <small class="kho-luat-tat">· đang tắt</small>` : "";
    return Object.entries(PHE_TC)
      .map(([phe, p]) => {
        const ds = Array.isArray(tc[phe]) ? tc[phe] : [];
        if (!ds.length) return "";
        return `<p class="kho-luat-nhom">${p.tieu}${tat}</p>` + ds
          .map((q, i) => {
            const anh = q.anh ? `<img src="${esc(q.anh)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : `<span class="kho-luat-bieu">🎁</span>`;
            return `<button type="button" class="kho-luat-dong chon-duoc" data-tc-phe="${phe}" data-tc-idx="${i}" title="Bấm để chọn món này cho ô">
          <span class="kho-luat-anh">${anh}</span>
          <span class="kho-luat-chu">
            <b>${esc(q.ten || "Quà")}</b>
            <small>${Number(q.kimCuong || 1).toLocaleString("vi-VN")} xu · ${bacTroChoi(phe, q.kimCuong)}</small>
            <small class="kho-luat-viec">▶ ${esc(p.viec)}</small>
          </span>
        </button>`;
          })
          .join("");
      })
      .join("");
  }

  // Quà kích hoạt Vòng quay may mắn (luật "quà cụ thể" có ảnh, và luật khoảng giá).
  let vqCache = null;
  function veVongQuay() {
    const ds = (vqCache?.config?.kichHoat || []).filter((k) => k && (k.loai === "qua" || k.loai === "gia"));
    if (!ds.length) return "";
    return `<p class="kho-luat-nhom">🎡 Vòng quay may mắn</p>` + ds
      .map((k, i) => {
        const laQua = k.loai === "qua";
        const anh = laQua && k.anh ? `<img src="${esc(k.anh)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : `<span class="kho-luat-bieu">🎡</span>`;
        const moTa = laQua ? `${k.kimCuong != null ? Number(k.kimCuong).toLocaleString("vi-VN") + " xu · " : ""}quay bộ ${k.cauHinh}` : `Quà ${k.tu}${k.den != null ? "–" + k.den : "+"} xu · quay bộ ${k.cauHinh}`;
        return `<button type="button" class="kho-luat-dong${laQua ? " chon-duoc" : ""}${k.bat === false ? " tat" : ""}" ${laQua ? `data-vq-idx="${i}"` : "disabled"} title="${laQua ? "Bấm để chọn món này cho ô" : "Luật theo khoảng giá — chọn một món trong khoảng ở kho quà bên trái"}">
          <span class="kho-luat-anh">${anh}</span>
          <span class="kho-luat-chu">
            <b>${esc(laQua ? k.ten || "Quà" : "Quà theo khoảng giá")}</b>
            <small>${esc(moTa)}</small>
            <small class="kho-luat-viec">▶ Quay vòng quay may mắn</small>
          </span>
        </button>`;
      })
      .join("");
  }

  function veLuat() {
    const el = document.getElementById("kho-luat-ds");
    if (!el) return;
    const troChoi = veTroChoiHu() + veVongQuay();
    if (!luatCache.length) {
      el.innerHTML = troChoi + `<p class="kho-luat-trong">Chưa có luật Trò chơi Tự Động nào. Tạo luật ở trang Phát Video Tự Động.</p>`;
      return;
    }
    // Luật quà lên trước (đó là thứ cần đối chiếu khi đặt ảnh), rồi tới event.
    const thuTu = { gift: 0, gift_range: 1 };
    const ds = [...luatCache].sort((a, b) => (thuTu[a.event_type] ?? 2) - (thuTu[b.event_type] ?? 2));
    el.innerHTML = troChoi + (troChoi ? `<p class="kho-luat-nhom">⚡ Trò chơi Tự Động</p>` : "") + ds
      .map((r) => {
        const g = quaCuaLuat(r);
        const anh = g?.image_url
          ? `<img src="${esc(g.image_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />`
          : `<span class="kho-luat-bieu">${r.event_type === "gift" || r.event_type === "gift_range" ? "🎁" : r.event_type === "like" ? "❤️" : r.event_type === "follow" ? "➕" : r.event_type === "share" ? "🔁" : "⭐"}</span>`;
        return `<button type="button" class="kho-luat-dong${g ? " chon-duoc" : ""}${r.enabled ? "" : " tat"}" ${g ? `data-qua-id="${esc(g.id)}" data-luat-ten="${esc(r.name || "")}"` : "disabled"}
            title="${g ? "Bấm để chọn món này cho ô" : ""}">
          <span class="kho-luat-anh">${anh}</span>
          <span class="kho-luat-chu">
            <b>${esc(r.name || NHAN_SU_KIEN[r.event_type] || r.event_type)}</b>
            <small>${esc(NHAN_SU_KIEN[r.event_type] || r.event_type)}${giaTriLuat(r) ? " · " + esc(giaTriLuat(r)) : ""}</small>
            <small class="kho-luat-viec">▶ ${esc(moTaViec(r))}</small>
          </span>
        </button>`;
      })
      .join("");
  }

  async function moKhoQua(cho) {
    khoCho = cho;
    const [kho, luat] = await Promise.all([
      khoQua ? khoQua : fetch("/api/gifts").then((r) => r.json()).catch(() => []),
      fetch("/api/triggers").then((r) => r.json()).catch(() => []),
      fetch("/api/vong-quay").then((r) => r.json()).then((v) => (vqCache = v)).catch(() => null),
    ]);
    khoQua = kho;
    luatCache = Array.isArray(luat) ? luat : [];
    khoTim.value = "";
    veKho();
    veLuat();
    khoEl.classList.remove("hidden");
    khoEl.classList.add("flex");
    window.chotHoatAnhVao?.(khoEl);
    setTimeout(() => khoTim.focus(), 30);
  }

  function dongKho() {
    khoEl.classList.add("hidden");
    khoEl.classList.remove("flex");
  }

  khoTim.addEventListener("input", veKho);
  document.getElementById("kho-qua-dong").addEventListener("click", dongKho);
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !khoEl.classList.contains("hidden")) dongKho();
  });
  khoEl.addEventListener("click", async (e) => {
    if (e.target === khoEl) return dongKho();
    const nut = e.target.closest(".gift-tile, .kho-luat-dong[data-qua-id], .kho-luat-dong[data-tc-phe], .kho-luat-dong[data-vq-idx]");
    if (!nut) return;
    let mon;
    if (nut.dataset.vqIdx != null) {
      const k = (vqCache?.config?.kichHoat || []).filter((x) => x && (x.loai === "qua" || x.loai === "gia"))[Number(nut.dataset.vqIdx)];
      if (!k || k.loai !== "qua") return;
      const g = khoQua.find((x) => (k.giftId && String(x.id) === String(k.giftId)) || tenTrung(x, boDau(k.ten)));
      mon = g
        ? { giftId: String(g.id), ten: g.name, anh: g.image_url || k.anh || null, kimCuong: g.diamond_count ?? k.kimCuong ?? null }
        : { giftId: k.giftId ? String(k.giftId) : null, ten: k.ten || "Quà", anh: k.anh || null, kimCuong: k.kimCuong ?? null };
      nut.dataset.luatTen = "Quay thưởng";
    } else if (nut.dataset.tcPhe) {
      // Quà trò chơi Hủ quà: lấy thẳng từ cấu hình trò chơi (kho quà có thể chưa học món này).
      const q = st?.config?.hu?.troChoi?.[nut.dataset.tcPhe]?.[Number(nut.dataset.tcIdx)];
      if (!q) return;
      const g = khoQua.find((x) => (q.giftId && String(x.id) === String(q.giftId)) || tenTrung(x, boDau(q.ten)));
      mon = g
        ? { giftId: String(g.id), ten: g.name, anh: g.image_url || q.anh || null, kimCuong: g.diamond_count ?? q.kimCuong ?? null }
        : { giftId: q.giftId ? String(q.giftId) : null, ten: q.ten || "Quà", anh: q.anh || null, kimCuong: q.kimCuong ?? null };
      nut.dataset.luatTen = PHE_TC[nut.dataset.tcPhe]?.nhan || "";
    } else {
      const id = nut.dataset.id ?? nut.dataset.quaId;
      const g = khoQua.find((x) => String(x.id) === id);
      if (!g) return;
      mon = { giftId: String(g.id), ten: g.name, anh: g.image_url || null, kimCuong: g.diamond_count ?? null };
    }
    // Chọn từ cột "Luật chơi & event": tên luật điền sẵn vào chữ trên ô (sửa
    // lại được ngay ở ô chữ) — tên luật là thứ chủ đặt cho món đó ("Hu Tim
    // đội"…), sát với "tặng món này để làm gì" hơn tên tiếng Anh của TikTok.
    // Chọn từ kho quà thì như cũ: chữ trống, ô hiện tên quà.
    const tenLuat = (nut.dataset.luatTen || "").trim().slice(0, 24);
    if (tenLuat) mon.nhan = tenLuat;
    const cho = khoCho;
    dongKho();
    if (!cho) return;
    if (typeof cho.chonQua === "function") {
      cho.chonQua(mon);
      return;
    }
    if (cho.thay) {
      suaO(cho.thay, mon);
      return;
    }
    const d = dsList().find((x) => x.id === cho.ds);
    if (!d || !(cho.cho >= 0 && cho.cho < d.o.length)) return;
    const cfg = await suaDs(d.id, (x) => {
      x.o[cho.cho] = { nhan: "", ...mon, vang: false };
      return x;
    });
    // Ô vừa đặt: chọn luôn để thấy nó sáng trên khung và sửa chữ được ngay.
    const moi = cfg?.danhSach?.find((x) => x.id === d.id)?.o[cho.cho];
    if (moi) chonO(moi.id);
  });

  // ---------- Vẽ tất cả ----------

  function veTatCa() {
    if (!st?.config) return;
    if (!dsList().some((d) => d.id === dsDangChon)) {
      dsDangChon = dsList()[0]?.id || null;
      chuKyLuoi = "";
    }
    if (oDangChon && !timO(oDangChon)) oDangChon = null;
    veKhoi();
    veTuyChon();
    veDs();
    veCongTacThanhBen();
    // Mục Hủ quà (hu-qua-admin.js) vẽ theo cùng bản trạng thái.
    dispatchEvent(new CustomEvent("lop-phu-ve", { detail: st }));
  }

  // ---------- Công tắc nhanh ở dòng con thanh bên ----------
  //
  // Mỗi dòng con (BXH thả tim / Bảng quà tặng / Hủ quà) mang một công tắc nhỏ
  // bên phải: bật / tắt cả mục trên lớp phủ mà không phải mở mục đó ra. "Bảng
  // quà tặng" bật / tắt MỌI danh sách cùng lúc (đang bật khi còn ít nhất một
  // danh sách hiện). Là một <span role="switch"> chứ không phải checkbox trong
  // <label>: nó nằm trong thẻ <a> của dòng con, và chặn thẻ <a> nhảy trang thì
  // cũng chặn luôn việc checkbox tự đổi trạng thái.
  function trangThaiMuc(muc) {
    if (muc === "vaophong") return window.VaoPhongAdmin?.bat?.() !== false;
    const k = st?.config?.khoi || {};
    if (muc === "qua") return dsList().some((d) => k[d.id]?.hien !== false);
    return k[muc]?.hien !== false;
  }

  function batTatMuc(muc, bat) {
    if (muc === "vaophong") return window.VaoPhongAdmin?.luu({ bat });
    if (muc === "qua") {
      const khoi = {};
      for (const d of dsList()) khoi[d.id] = { hien: bat };
      return luu({ khoi });
    }
    return luu({ khoi: { [muc]: { hien: bat } } });
  }

  function veCongTacThanhBen() {
    for (const a of document.querySelectorAll(".nav-con a[data-muc]")) {
      const muc = a.dataset.muc;
      if (!MUC.includes(muc)) continue;
      let ct = a.querySelector(".nav-cong-tac");
      if (!ct) {
        ct = document.createElement("span");
        ct.className = "nav-cong-tac";
        ct.setAttribute("role", "switch");
        ct.tabIndex = 0;
        ct.innerHTML = "<i></i>";
        const doi = (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (muc === "qua" && !dsList().length) return thongBao("Chưa có danh sách quà nào", "loi");
          batTatMuc(muc, ct.getAttribute("aria-checked") !== "true");
        };
        ct.addEventListener("click", doi);
        ct.addEventListener("keydown", (e) => (e.key === " " || e.key === "Enter") && doi(e));
        a.append(ct);
      }
      const bat = trangThaiMuc(muc);
      ct.setAttribute("aria-checked", String(bat));
      ct.title = bat ? "Đang hiện trên lớp phủ — bấm để tắt" : "Đang tắt — bấm để hiện trên lớp phủ";
      a.classList.toggle("muc-tat", !bat);
    }
  }

  // Lớp Vào phòng trong khung xem trước: chỉ viền + ghi nhãn vùng của nó khi
  // đang mở mục Vào phòng (ở mục khác nó chỉ hiện khi có lượt diễn thật).
  const iframeVp = document.getElementById("preview-vp");
  function baoLopVaoPhong() {
    // Đang sửa Vào phòng: chỉ còn lớp Vào phòng trên khung (lớp phủ chính ẩn).
    khungEl.classList.toggle("chi-vao-phong", mucDangMo === "vaophong");
    // Khung vinh danh nay là một khối của lớp phủ chính (28-10-2026): kéo thả
    // ngay trên khung xem trước như BXH / hủ quà, không còn lớp riêng.
    iframeVp?.contentWindow?.postMessage({ loai: "gumballz-vp-gioi", hien: mucDangMo === "vaophong" }, location.origin);
  }
  iframeVp?.addEventListener("load", baoLopVaoPhong);
  // Trạng thái Vào phòng đổi (bật / tắt) -> công tắc ở thanh bên vẽ lại.
  addEventListener("vao-phong-ve", () => veCongTacThanhBen());
  addEventListener("vinh-danh-ve", () => veCongTacThanhBen());

  // Cho hu-qua-admin.js dùng chung đường lưu, mở kho quà và đường nói chuyện với khung.
  window.LopPhuAdmin = { luu, guiXem, moKhoQua, layState: () => st, moMuc };

  socket.on("lop-phu", (state) => {
    st = state;
    veTatCa();
  });

  fetch("/api/lop-phu")
    .then((r) => r.json())
    .then((state) => {
      if (!st) {
        st = state;
        veTatCa();
      }
    })
    .catch(() => {});

  moMuc((location.hash || "").slice(1) || "likeboard", false);
  coKhung();
})();
