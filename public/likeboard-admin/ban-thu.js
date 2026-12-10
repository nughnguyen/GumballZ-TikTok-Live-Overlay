// Bắn thử quà ngay dưới khung xem trước của trang Tính năng nâng cao
// (04-10-2026, theo yêu cầu chủ). Cùng một lệnh với khối "Bắn thử quà" ở Bảng
// điều khiển (/api/connection/test): một lượt tặng có số lượng, mang cờ thử —
// luật quà chạy thật, bảng quà sáng, quà rơi vào hủ, vòng quay tự quay — nên
// thử cả lớp phủ mà không cần ai tặng thật. Quà thử không vào top người tặng.
(function () {
  const $ = (id) => document.getElementById(id);
  const chonEl = $("bt-chon");
  if (!chonEl) return;
  const anhEl = $("bt-anh");
  const tenEl = $("bt-ten");
  const slEl = $("bt-sl");
  const banEl = $("bt-ban");
  const baoEl = $("bt-bao");
  const esc = (x) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const boDau = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();
  let kho = [];
  let qua = null;
  let henBao = null;

  function bao(chu, loi = false) {
    baoEl.textContent = chu;
    baoEl.classList.toggle("loi", loi);
    baoEl.hidden = false;
    clearTimeout(henBao);
    henBao = setTimeout(() => (baoEl.hidden = true), 3500);
  }

  function datQua(g) {
    qua = g;
    tenEl.textContent = g ? `${g.name}${g.diamond_count != null ? ` · ${g.diamond_count} xu` : ""}` : "Chọn quà…";
    if (g?.image_url) {
      anhEl.src = g.image_url;
      anhEl.hidden = false;
    } else anhEl.hidden = true;
  }

  async function napKho() {
    kho = await fetch("/api/gifts")
      .then((r) => r.json())
      .catch(() => []);
    kho = (Array.isArray(kho) ? kho : []).sort((a, b) => (a.diamond_count ?? 0) - (b.diamond_count ?? 0));
    // Mặc định: Hoa hồng (món ai cũng biết), không có thì món rẻ nhất.
    if (!qua) datQua(kho.find((g) => /^(rose|hoa hồng)$/i.test(g.name)) || kho[0] || null);
  }

  function moKho() {
    const lop = document.createElement("div");
    lop.className = "bt-lop";
    lop.innerHTML = `<div class="bt-hop pop">
        <div class="bt-hop-dau"><input type="search" class="input" placeholder="Tìm tên quà, hoặc gõ số xu (vd 99, 10-99)…" /><button type="button" class="btn btn-ghost btn-sm">Đóng</button></div>
        <div class="bt-luoi"></div>
      </div>`;
    const tim = lop.querySelector("input");
    const luoi = lop.querySelector(".bt-luoi");
    const dong = () => {
      removeEventListener("keydown", phim);
      lop.remove();
    };
    const phim = (e) => e.key === "Escape" && dong();
    const ve = () => {
      const loc = boDau(tim.value.trim());
      const ds = kho.filter((g) => (window.GumballZTimQua ? GumballZTimQua.khop(g, tim.value) : !loc || boDau(g.name).includes(loc))).slice(0, 400); // số = theo giá (shared/tim-qua.js)
      luoi.innerHTML = ds.length
        ? ds
            .map(
              (g) => `<button type="button" class="bt-o${qua && String(qua.id) === String(g.id) ? " dang-chon" : ""}" data-id="${esc(g.id)}" title="${esc(g.name)}">
            ${g.image_url ? `<img src="${esc(g.image_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : "🎁"}
            <b>${esc(g.name)}</b><small>${g.diamond_count ?? "?"} xu</small></button>`
            )
            .join("")
        : `<p class="bt-trong">${kho.length ? "Không có quà nào khớp tên này." : "Kho quà trống — kết nối LIVE một lần để app học danh sách quà."}</p>`;
    };
    luoi.addEventListener("click", (e) => {
      const o = e.target.closest(".bt-o");
      if (!o) return;
      datQua(kho.find((g) => String(g.id) === o.dataset.id) || qua);
      dong();
    });
    tim.addEventListener("input", ve);
    lop.querySelector(".btn").addEventListener("click", dong);
    lop.addEventListener("mousedown", (e) => e.target === lop && dong());
    addEventListener("keydown", phim);
    document.body.append(lop);
    ve();
    tim.focus();
  }

  chonEl.addEventListener("click", moKho);
  slEl.addEventListener("keydown", (e) => e.key === "Enter" && banEl.click());
  banEl.addEventListener("click", async () => {
    if (!qua) return bao("Chọn một món quà trước đã.", true);
    const sl = Math.max(1, Math.min(9999, Number(slEl.value) || 1));
    slEl.value = String(sl);
    const res = await fetch("/api/connection/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event_type: "gift", event_value: qua.name, gift_id: qua.id, repeat_count: sl }),
    }).catch(() => null);
    if (res && res.ok) bao(`Đã bắn ${qua.name} ×${sl}`);
    else bao("Không bắn được — mất kết nối tới app.", true);
  });

  socket.on("gifts-updated", napKho);
  napKho();
})();
