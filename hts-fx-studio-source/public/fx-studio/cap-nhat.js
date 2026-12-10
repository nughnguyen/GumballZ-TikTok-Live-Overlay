// Băng "Có bản HTS Studio mới" (24-11-2026) — máy chủ: server/cap-nhat.js (GET /api/cap-nhat, socket "cap-nhat").
// Bấm "Cập nhật ngay": Studio tải bộ cài, kiểm mã, cài im lặng rồi tự mở lại (bản cài cho mọi người dùng hỏi UAC).
(() => {
  const ANH = "hts-cap-nhat-de-sau";
  let tt = null;
  let deSau = "";
  try {
    deSau = sessionStorage.getItem(ANH) || "";
  } catch {}
  const thoat = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const bang = document.createElement("div");
  bang.id = "cap-nhat-bang";
  bang.hidden = true;
  document.body.append(bang);

  function ve() {
    if (!tt?.coBanMoi || (deSau === tt.moiNhat && !tt.dang && !tt.loi)) {
      bang.hidden = true;
      return;
    }
    bang.hidden = false;
    const dang = tt.dang === "tai" ? `Đang tải bản ${thoat(tt.moiNhat)}… ${tt.phanTram || 0}%` : tt.dang === "cai" ? "Đang mở bộ cài — nếu Windows hỏi quyền, bấm Yes…" : tt.dang === "thoat" ? "Đang cài — Studio sẽ tự mở lại sau ít giây." : tt.dang === "keo-mac" ? "Đã mở bộ cài: kéo HTS FX Studio vào Applications → chọn Thay thế, rồi mở lại Studio." : "";
    bang.innerHTML = `<span class="cnb-icon">⬆</span>
      <div class="cnb-chu"><b>Có bản HTS Studio mới ${thoat(tt.moiNhat)}</b><span>${dang ? thoat(dang) : `Bạn đang dùng ${thoat(tt.hienTai)}.${tt.ghiChu ? " " + thoat(tt.ghiChu.replace(/^[\d.]+:\s*/, "")) : ""}`}</span>${tt.loi ? `<em>${thoat(tt.loi)}</em>` : ""}</div>
      ${dang ? `<div class="cnb-thanh"><i style="width:${tt.dang === "tai" ? tt.phanTram || 0 : 100}%"></i></div>` : tt.tuCai
        ? '<button id="cnb-cai">Cập nhật ngay</button><button class="phu" id="cnb-sau">Để sau</button>'
        : '<span class="cnb-goi-y">Tải bộ cài mới ở trang <b>HTS Studio</b> trong HTSLive.</span><button class="phu" id="cnb-sau">Đóng</button>'}`;
    const cai = bang.querySelector("#cnb-cai");
    if (cai)
      cai.onclick = async () => {
        cai.disabled = true;
        try {
          const r = await fetch("/api/cap-nhat/cai", { method: "POST" });
          const d = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(d.loi || d.error || "Lỗi " + r.status);
          tt = d;
        } catch (e) {
          tt = { ...tt, loi: e.message };
        }
        ve();
      };
    const sau = bang.querySelector("#cnb-sau");
    if (sau)
      sau.onclick = () => {
        deSau = tt.moiNhat;
        try {
          sessionStorage.setItem(ANH, deSau);
        } catch {}
        tt = { ...tt, loi: null };
        ve();
      };
  }

  fetch("/api/cap-nhat", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (d) {
        tt = d;
        ve();
      }
    })
    .catch(() => {});
  try {
    io().on("cap-nhat", (d) => {
      tt = d;
      ve();
    });
  } catch {}
})();
