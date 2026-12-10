// Trung tâm Partner (10-10-2026). Số liệu do website tính (/api/cloud/partner →
// /api/app/partner/tong-quan); trang này chỉ vẽ.
(function () {
  const $ = (id) => document.getElementById(id);
  const tien = (d) => new Intl.NumberFormat("vi-VN").format(d || 0) + "₫";
  const ngay = (s) => (s ? new Date(s).toLocaleDateString("vi-VN") : "—");
  const chu = (el, s) => {
    el.textContent = s;
    return el;
  };
  const o = (tag, s, lop) => {
    const e = document.createElement(tag);
    if (lop) e.className = lop;
    if (s != null) e.textContent = s;
    return e;
  };

  function bao(s) {
    chu($("pt-bao"), s).hidden = false;
  }

  function hangTrong(tbody, cot, s) {
    const tr = document.createElement("tr");
    const td = o("td", s, "trong");
    td.colSpan = cot;
    tr.append(td);
    tbody.replaceChildren(tr);
  }

  // ---------- Tài khoản chủ: bảng quản lý partner ----------
  function baoChu(s, loi) {
    const o = $("chu-bao");
    o.textContent = s;
    o.classList.toggle("loi", Boolean(loi));
    o.hidden = false;
  }
  async function goi(duong, than) {
    const r = await fetch(duong, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(than) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Không thực hiện được.");
    return j;
  }
  async function napChu() {
    let d;
    try {
      d = await fetch("/api/cloud/chu-partner").then((r) => r.json());
    } catch {
      return baoChu("Không tải được danh sách partner.", true);
    }
    if (d.khongPhaiChu || !d.partners) return;
    chu($("chu-so-p"), String(d.tong.soPartner));
    chu($("chu-so-k"), String(d.tong.soKhach));
    chu($("chu-so-dt"), tien(d.tong.doanhThuThang));
    chu($("chu-so-cho"), tien(d.tong.choTra));
    const tb = $("chu-ds");
    if (!d.partners.length) return hangTrong(tb, 7, "Chưa có partner nào. Thêm partner bằng ô phía trên.");
    tb.replaceChildren(
      ...d.partners.map((p) => {
        const tr = document.createElement("tr");
        const ten = o("td");
        ten.append(o("b", p.ten || "—"), o("div", [p.so, p.khoa ? "đã khoá" : ""].filter(Boolean).join(" · "), "pt-chu-ta"));
        // Thông tin nhận tiền (15-10-2026).
        const nt = p.nhanTien;
        ten.append(o("div", nt ? `${nt.chuTaiKhoan} · ${nt.nganHang} · ${nt.soTaiKhoan}` : "Chưa có thông tin nhận tiền", "pt-chu-ta" + (nt ? "" : " pt-chu-thieu")));
        const hd = o("td");
        const nhom = o("div", null, "pt-hd");
        if (nt) {
          const qr = o("button", "Xem QR", "pt-nut-nho");
          qr.type = "button";
          qr.onclick = () => moQrChu(p);
          nhom.append(qr);
        }
        if (p.choTra > 0) {
          const tra = o("button", `Đã chuyển ${tien(p.choTra)}`, "pt-nut-nho vang");
          tra.type = "button";
          tra.onclick = async () => {
            // Electron không có prompt() — dùng hộp thoại của app (hop-thoai.js).
            if (!(await window.hoiDialog(`Ghi nhận đã chuyển khoản ${tien(p.choTra)} hoa hồng cho ${p.ten}?`, "Đã chuyển khoản"))) return;
            const ghiChu = "Ghi nhận trong app " + new Date().toLocaleDateString("vi-VN");
            try {
              baoChu((await goi("/api/cloud/chu-partner/chi-tra", { partnerId: p.id, ghiChu })).note || "Đã ghi.");
              napChu();
            } catch (e) {
              baoChu(e.message, true);
            }
          };
          nhom.append(tra);
        }
        const go = o("button", "Gỡ partner", "pt-nut-nho");
        go.type = "button";
        go.onclick = async () => {
          if (!(await window.hoiDialog(`Gỡ vai trò Partner của ${p.ten}? Khách và sổ hoa hồng cũ vẫn giữ nguyên.`, "Gỡ partner", true))) return;
          try {
            baoChu((await goi("/api/cloud/chu-partner/vai-tro", { so: p.so || p.email, lam: false })).note || "Đã gỡ.");
            napChu();
          } catch (e) {
            baoChu(e.message, true);
          }
        };
        nhom.append(go);
        hd.append(nhom);
        tr.append(ten, o("td", p.maPartner || "—"), o("td", String(p.soKhach), "so"), o("td", tien(p.doanhThuThang), "so"), o("td", tien(p.choTra), "so"), o("td", tien(p.daNhan), "so"), hd);
        return tr;
      })
    );
  }
  // Hộp xem mã QR nhận tiền của một partner (chủ chuyển khoản ngày 15).
  async function moQrChu(p) {
    let d;
    try {
      d = await fetch("/api/cloud/chu-partner/nhan-tien/" + encodeURIComponent(p.id)).then((r) => r.json());
    } catch {
      return baoChu("Không tải được mã QR.", true);
    }
    const nt = d?.nhanTien;
    if (!nt) return baoChu(d?.error || "Partner này chưa có thông tin nhận tiền.", true);
    const nen = o("div", null, "pt-qr-nen");
    const hop = o("div", null, "pt-qr-hop");
    const anh = document.createElement("img");
    anh.src = nt.anhQr || "";
    anh.alt = "Mã QR ngân hàng";
    const dong = o("button", "Đóng", "btn btn-secondary");
    dong.type = "button";
    dong.onclick = () => nen.remove();
    nen.onclick = (e) => e.target === nen && nen.remove();
    hop.append(o("b", nt.chuTaiKhoan), o("div", `${nt.nganHang} · ${nt.soTaiKhoan}`, "pt-chu-ta"), anh, o("div", `Hoa hồng chờ trả: ${tien(p.choTra)}`, "pt-chu-ta"), dong);
    nen.append(hop);
    document.body.append(nen);
  }

  $("chu-them").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const kq = await goi("/api/cloud/chu-partner/vai-tro", { so: $("chu-so").value.trim(), lam: true, ten: $("chu-ten").value.trim() });
      baoChu(kq.note || "Đã thêm partner.");
      $("chu-so").value = "";
      $("chu-ten").value = "";
      napChu();
    } catch (err) {
      baoChu(err.message, true);
    }
  });

  async function nap() {
    let d;
    try {
      const r = await fetch("/api/cloud/partner");
      d = await r.json();
      if (!r.ok) throw new Error(d.error || "Không tải được.");
    } catch (e) {
      bao("Không tải được số liệu Partner: " + e.message);
      window.appReady?.();
      return;
    }
    // Chỉ PARTNER và tài khoản CHỦ (chủ: bảng quản lý + xem trước giao diện
    // partner). Khách thường không vào được.
    const laChu = d.vaiTro === "owner";
    if (d.khongPhaiPartner || (d.vaiTro !== "partner" && !laChu)) {
      bao("Trang này dành riêng cho Partner của HTSLive. Liên hệ HuuTichSop nếu bạn muốn trở thành đối tác.");
      window.appReady?.();
      return;
    }
    if (laChu) {
      document.querySelector(".trang-ten").textContent = "Quản lý Partner";
      document.querySelector(".trang-ta").textContent = "Quản lý đối tác của HTSLive và xem trước giao diện partner nhìn thấy.";
      $("pt-chu").hidden = false;
      $("pt-xem-truoc").hidden = false;
      napChu();
    }

    chu($("pt-ten"), laChu ? "Partner của bạn" : d.ten || "bạn");
    chu($("pt-ma"), laChu ? "P•••••" : d.maPartner || "—");
    chu($("pt-giam"), `${d.quyenLoi?.giamGia ?? 60}%`);
    chu($("pt-hh"), `${d.quyenLoi?.hoaHong ?? 50}%`);
    if (d.banSom) chu($("pt-ban-som"), `Trải nghiệm phiên bản mới trước khi phát hành chính thức — bản sớm hiện có: HTSLive ${d.banSom.phienBan}.`);
    $("pt-dau").hidden = false;
    $("pt-chep-ma").onclick = async () => {
      try {
        await navigator.clipboard.writeText(d.maPartner || "");
        chu($("pt-chep-ma"), "Đã chép");
      } catch {}
    };

    $("pt-tai-cong-cu").href = d.congCuCaiNhanh || "https://huutichsop.com/cai-nhanh-partner";
    const buoc3 = $("pt-cai").querySelector("li:last-child");
    buoc3.innerHTML = buoc3.innerHTML.replace("{hh}", `${d.quyenLoi?.hoaHong ?? 50}%`);
    $("pt-cai").hidden = false;
    napLenhMac();

    if (d.chiTra?.keTiep) chu($("pt-ky-ke"), " — kỳ kế tiếp " + d.chiTra.keTiep.split("-").reverse().join("/"));
    if (d.canNhanTien) napNhanTien(d);

    const t = d.tongQuan;
    if (!t) {
      window.appReady?.();
      return;
    }
    chu($("pt-so-khach"), String(t.soKhach));
    chu($("pt-so-dt"), tien(t.doanhThuThang));
    chu($("pt-so-cho"), tien(t.choTra));
    chu($("pt-so-nhan"), tien(t.daNhan));
    $("pt-so").hidden = false;

    const tbK = $("pt-khach");
    if (!t.khach.length) hangTrong(tbK, 4, "Chưa có khách nào. Dùng công cụ cài nhanh để cài HTSLive cho khách.");
    else
      tbK.replaceChildren(
        ...t.khach.map((k) => {
          const tr = document.createElement("tr");
          tr.append(o("td", k.so), o("td", ngay(k.ganLuc)), o("td", tien(k.tongChi), "so"), o("td", tien(k.hoaHong), "so"));
          return tr;
        })
      );
    $("pt-khach-the").hidden = false;

    // Nạp KC (28-10-2026, chủ: tách riêng): dòng hoa hồng 20% từ đơn nạp ví KC.
    // Website gắn loai "nap-kc" (orderId "kc:…"); bản web cũ thì nhận theo mã
    // đơn + tỉ lệ: mã nạp KC là "HTS9…" VÀ hoa hồng 20% (đơn cửa hàng cũ cũng
    // có mã bắt đầu bằng 9, nhưng hoa hồng của chúng là 50%).
    const laNapKc = (h) =>
      h.loai ? h.loai === "nap-kc" : /^HTS9\d{5}$/.test(String(h.orderCode || "")) && h.soTienDon > 0 && Math.round((h.soTien * 100) / h.soTienDon) === 20;
    const dsMua = t.hoaHong.filter((h) => !laNapKc(h));
    const dsKc = t.hoaHong.filter(laNapKc);
    const dongHh = (h) => {
      const tr = document.createElement("tr");
      const tt = o("td");
      tt.append(o("span", h.daTra ? "Đã nhận" : "Chờ nhận", "pt-tt " + (h.daTra ? "da" : "cho")));
      tr.append(o("td", ngay(h.luc)), o("td", h.orderCode), o("td", h.khach), o("td", tien(h.soTienDon), "so"), o("td", tien(h.soTien), "so"), tt);
      return tr;
    };
    const tbKc = $("pt-hoa-hong-kc");
    if (tbKc) {
      if (!dsKc.length) hangTrong(tbKc, 6, "Chưa có khách nào nạp KC.");
      else tbKc.replaceChildren(...dsKc.map(dongHh));
      chu($("pt-kc-cho"), tien(dsKc.filter((h) => !h.daTra).reduce((a, h) => a + h.soTien, 0)));
      chu($("pt-kc-nhan"), tien(dsKc.filter((h) => h.daTra).reduce((a, h) => a + h.soTien, 0)));
    }
    const tbH = $("pt-hoa-hong");
    if (!dsMua.length) hangTrong(tbH, 6, "Chưa có đơn nào của khách.");
    else
      tbH.replaceChildren(
        ...dsMua.map((h) => {
          const tr = document.createElement("tr");
          const tt = o("td");
          tt.append(o("span", h.daTra ? "Đã nhận" : "Chờ nhận", "pt-tt " + (h.daTra ? "da" : "cho")));
          tr.append(o("td", ngay(h.luc)), o("td", h.orderCode), o("td", h.khach), o("td", tien(h.soTienDon), "so"), o("td", tien(h.soTien), "so"), tt);
          return tr;
        })
      );
    const ul = $("pt-chi-tra");
    ul.replaceChildren(
      ...(t.chiTra.length
        ? t.chiTra.map((c) => {
            const li = o("li");
            li.append(document.createTextNode(ngay(c.luc) + " · "), o("b", tien(c.soTien)), document.createTextNode(c.ghiChu ? " · " + c.ghiChu : ""));
            return li;
          })
        : [o("li", "Chưa có lần chi trả nào.")])
    );
    $("pt-so-the").hidden = false;
    window.appReady?.();
    // Đến từ hộp nhắc (#nhan-tien): cuộn tới khung cần điền khi trang đã dựng xong.
    if (location.hash === "#nhan-tien" && !$("nhan-tien").hidden) setTimeout(() => $("nhan-tien").scrollIntoView({ block: "start" }), 400);
  }

  // ---------- Thông tin nhận hoa hồng (15-10-2026) ----------
  let qrMoi = null; // data URL ảnh vừa chọn (chưa lưu)
  function baoNt(s, loi) {
    const e = $("pt-nt-bao");
    e.textContent = s;
    e.classList.toggle("loi", Boolean(loi));
    e.hidden = !s;
  }
  function veQr(src) {
    $("pt-nt-anh").hidden = !src;
    $("pt-nt-qr-chu").hidden = Boolean(src);
    if (src) $("pt-nt-anh").src = src;
  }
  function veTrangThai(nt) {
    const tt = $("pt-nt-tt");
    tt.textContent = nt ? "Đã cập nhật " + ngay(nt.capNhatLuc) : "Chưa cập nhật";
    tt.className = "pt-tt " + (nt ? "da" : "cho");
    $("nhan-tien").classList.toggle("can-cap-nhat", !nt);
  }
  async function napNhanTien(d) {
    const the = $("nhan-tien");
    the.hidden = false;
    if (d.chiTra?.keTiep) $("pt-nt-lich").innerHTML = `Hoa hồng được thanh toán vào <b>ngày ${d.chiTra.ngay || 15} hằng tháng</b> — kỳ kế tiếp <b>${d.chiTra.keTiep.split("-").reverse().join("/")}</b>. Kiểm tra kỹ tên và mã QR để nhận tiền đúng hạn.`;
    veTrangThai(d.nhanTien);
    if (d.nhanTien) {
      $("pt-nt-ten").value = d.nhanTien.chuTaiKhoan;
      $("pt-nt-nh").value = d.nhanTien.nganHang;
      $("pt-nt-stk").value = d.nhanTien.soTaiKhoan;
      fetch("/api/cloud/partner/nhan-tien")
        .then((r) => r.json())
        .then((j) => !qrMoi && veQr(j?.nhanTien?.anhQr || null))
        .catch(() => {});
    }
  }
  // Ảnh QR chụp màn hình điện thoại có thể vài MB: thu về ≤ 720px trước khi gửi.
  function thuNho(tep) {
    return new Promise((ok, loi) => {
      const url = URL.createObjectURL(tep);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const lam = (canh, kieu, cl) => {
          const k = Math.min(1, canh / Math.max(img.naturalWidth, img.naturalHeight));
          const c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(img.naturalWidth * k));
          c.height = Math.max(1, Math.round(img.naturalHeight * k));
          const g = c.getContext("2d");
          g.fillStyle = "#fff";
          g.fillRect(0, 0, c.width, c.height);
          g.drawImage(img, 0, 0, c.width, c.height);
          return c.toDataURL(kieu, cl);
        };
        let s = lam(720, "image/png");
        if (s.length > 450_000) s = lam(720, "image/jpeg", 0.92);
        if (s.length > 600_000) s = lam(520, "image/jpeg", 0.88);
        ok(s);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        loi(new Error("Không đọc được ảnh."));
      };
      img.src = url;
    });
  }
  $("pt-nt-tep").addEventListener("change", async (e) => {
    const tep = e.target.files?.[0];
    e.target.value = "";
    if (!tep) return;
    try {
      qrMoi = await thuNho(tep);
      veQr(qrMoi);
      baoNt("Đã chọn ảnh — bấm Lưu thông tin.");
    } catch (err) {
      baoNt(err.message, true);
    }
  });
  $("pt-nt-ten").addEventListener("input", (e) => {
    const v = e.target.value.toUpperCase();
    if (v !== e.target.value) e.target.value = v;
  });
  $("pt-nt-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nut = $("pt-nt-luu");
    nut.disabled = true;
    baoNt("Đang lưu…");
    try {
      const kq = await goi("/api/cloud/partner/nhan-tien", {
        chuTaiKhoan: $("pt-nt-ten").value.trim(),
        nganHang: $("pt-nt-nh").value.trim(),
        soTaiKhoan: $("pt-nt-stk").value.trim(),
        anhQr: qrMoi || undefined,
      });
      qrMoi = null;
      veTrangThai(kq.nhanTien);
      baoNt(kq.note || "Đã lưu.");
      try {
        localStorage.removeItem("hts-nhac-nhan-tien");
      } catch {}
    } catch (err) {
      baoNt(err.message, true);
    } finally {
      nut.disabled = false;
    }
  });

  nap();
})();

// Lệnh cài cho khách dùng Mac (28-10-2026): nhúng nguyên script
// /partner/cai-nhanh-mac.sh dạng base64 vào một dòng Terminal — không cần tải
// gì, không cần máy chủ phục vụ thêm tệp. Script hỏi tài khoản Partner, lấy vé,
// ghi data/partner-cai.json rồi chạy lệnh cài Mac chính thức.
async function napLenhMac() {
  const o = document.getElementById("pt-lenh-mac");
  const nut = document.getElementById("pt-chep-lenh-mac");
  if (!o || !nut) return;
  try {
    const text = await fetch("/partner/cai-nhanh-mac.sh?v=20261028", { cache: "no-store" }).then((r) => (r.ok ? r.text() : Promise.reject(r.status)));
    const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(text)));
    const lenh = `echo '${b64}' | base64 --decode | bash`;
    o.textContent = "echo '…' | base64 --decode | bash   (lệnh dài — bấm nút để chép đủ)";
    nut.disabled = false;
    nut.onclick = async () => {
      try {
        await navigator.clipboard.writeText(lenh);
        nut.textContent = "Đã chép — dán vào Terminal trên máy Mac";
      } catch {
        nut.textContent = "Không chép được — thử lại";
      }
    };
  } catch {
    o.textContent = "Không tải được lệnh cài Mac — tải lại trang.";
  }
}
