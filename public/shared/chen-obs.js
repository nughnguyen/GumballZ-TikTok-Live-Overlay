// Nút "Chèn vào OBS" (04-11-2026, chủ): cạnh MỌI ô URL OBS (ô chỉ đọc có URL *.live của app) thêm một nút bấm là
// app tạo nguồn Browser "GumballZ <tính năng>" trong cảnh OBS đang phát — 1080×1920, phủ kín màn hình, nằm trên cùng
// (server/obs.js chenNguon, POST /api/obs/chen). Bấm lần hai thì cập nhật nguồn cũ, không tạo thêm.
// Tự gắn: quét trang mỗi giây (ô URL nhiều trang điền sau khi tải xong / vẽ lại danh sách kênh), không cần sửa từng trang.
// Chưa nối được OBS (chưa bật WebSocket, sai mật khẩu): hiện hướng dẫn + ô mật khẩu ngay dưới hàng URL.
(function () {
  if (window.__gumballzChenObs) return;
  window.__gumballzChenObs = true;

  // Tên nguồn theo đường dẫn — chủ: "đặt tên với cú pháp GumballZ (+ tên tính năng)".
  const TEN = {
    lopphu: "Lớp phủ",
    vaophong: "User và Tim đội",
    vinhdanh: "Khung vinh danh",
    vongquay: "Vòng quay",
    donate: "Donate",
    chua: "Chùa Công Đức",
    trochoi: "Trò chơi",
  };
  function tenNguon(url) {
    let u;
    try { u = new URL(url); } catch { return null; }
    const m = u.pathname.match(/\/gumballz\/([^/]+?)\.live$/) || u.pathname.match(/\/([^/]+?)\.live$/);
    if (!m) return null;
    const slug = decodeURIComponent(m[1]);
    const ten = TEN[slug] || (u.pathname.startsWith("/gumballz/") ? `Phát Video ${slug}` : slug);
    const phu = u.searchParams.get("khung") || u.searchParams.get("id") || "";
    return `GumballZ ${ten}${phu ? " " + phu : ""}`.slice(0, 60);
  }

  const css = document.createElement("style");
  css.textContent = `
    .chen-obs { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; white-space: nowrap; padding: 0 12px; height: 32px;
      border-radius: 10px; border: 0; cursor: pointer; font: inherit; font-size: 12.5px; font-weight: 800; color: #fff;
      background: linear-gradient(135deg, #7c5cff, #4f8bff); box-shadow: 0 4px 12px rgba(90, 110, 255, .3); }
    .chen-obs:hover { filter: brightness(1.1); }
    .chen-obs:disabled { opacity: .6; cursor: wait; }
    .chen-obs svg { width: 15px; height: 15px; }
    .chen-obs-hop { margin-top: 8px; padding: 10px 12px; border-radius: 12px; font-size: 12.5px; line-height: 1.5;
      border: 1px solid rgba(124, 92, 255, .45); background: rgba(124, 92, 255, .1); color: var(--ink, #e5e7eb); }
    .chen-obs-hop.ok { border-color: rgba(60, 220, 140, .45); background: rgba(60, 220, 140, .1); }
    .chen-obs-hop b { color: var(--ink-strong, #fff); }
    .chen-obs-hop ol { margin: 6px 0; padding-left: 18px; }
    .chen-obs-mk { display: flex; gap: 6px; margin-top: 6px; }
    .chen-obs-mk input { flex: 1; min-width: 0; height: 30px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--line, #333);
      background: var(--surface-sunken, #111); color: inherit; font: inherit; }
    .chen-obs-mk button { height: 30px; padding: 0 12px; border-radius: 8px; border: 0; font: inherit; font-weight: 700; cursor: pointer;
      background: #7c5cff; color: #fff; }`;
  document.head.append(css);

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 8v5M9.5 10.5h5M8 21h8"/></svg>';

  function hop(input) {
    const hang = input.parentElement;
    let h = hang.nextElementSibling;
    if (!h?.classList.contains("chen-obs-hop")) {
      h = document.createElement("div");
      h.className = "chen-obs-hop";
      hang.after(h);
    }
    return h;
  }

  async function chen(input, nut) {
    const url = input.value.trim(), ten = tenNguon(url);
    if (!ten) return;
    nut.disabled = true;
    const chuCu = nut.lastChild.textContent;
    nut.lastChild.textContent = "Đang chèn…";
    try {
      const r = await fetch("/api/obs/chen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url, ten }) });
      const d = await r.json().catch(() => ({}));
      const h = hop(input);
      if (r.ok) {
        h.className = "chen-obs-hop ok";
        h.innerHTML = `✓ Đã ${d.capNhat ? "cập nhật" : "chèn"} nguồn <b></b> vào cảnh <b></b> — ${d.rong}×${d.cao}, phủ kín màn hình ${d.manRong}×${d.manCao}, nằm trên cùng.`;
        h.querySelectorAll("b")[0].textContent = d.ten;
        h.querySelectorAll("b")[1].textContent = d.canh;
        setTimeout(() => { if (h.classList.contains("ok")) h.remove(); }, 9000);
        return;
      }
      h.className = "chen-obs-hop";
      h.innerHTML = `<div>⚠ <span class="chen-obs-loi"></span></div>`;
      h.querySelector(".chen-obs-loi").textContent = d.error || "Chưa chèn được vào OBS.";
      if (d.canCaiDat) {
        h.insertAdjacentHTML("beforeend", `<ol>
          <li>Mở <b>OBS Studio</b> (bản 28 trở lên).</li>
          <li>Vào <b>Công cụ (Tools) → Cài đặt máy chủ WebSocket</b>, tick <b>Bật máy chủ WebSocket</b>, cổng <b>4455</b>.</li>
          <li>Có bật <b>xác thực</b> thì bấm <b>Hiện thông tin kết nối</b>, chép mật khẩu dán vào ô dưới. Rồi bấm lại.</li>
        </ol>
        <div class="chen-obs-mk"><input type="password" placeholder="Mật khẩu WebSocket của OBS (nếu có)" autocomplete="off"><button type="button">Lưu &amp; chèn lại</button></div>`);
        h.querySelector(".chen-obs-mk button").addEventListener("click", async () => {
          const mk = h.querySelector(".chen-obs-mk input").value;
          await fetch("/api/obs", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ matKhau: mk, bat: true }) }).catch(() => {});
          chen(input, nut);
        });
      }
    } catch {
      hop(input).textContent = "⚠ Không gọi được app — thử lại.";
    } finally {
      nut.disabled = false;
      nut.lastChild.textContent = chuCu;
    }
  }

  function gan() {
    for (const input of document.querySelectorAll("input[readonly]")) {
      if (input.dataset.chenObs) continue;
      if (!tenNguon(input.value || "")) continue;
      input.dataset.chenObs = "1";
      const nut = document.createElement("button");
      nut.type = "button";
      nut.className = "chen-obs";
      nut.title = "Tạo nguồn Browser trong cảnh OBS đang phát — 1080×1920, phủ kín màn hình (cần bật WebSocket trong OBS)";
      nut.innerHTML = ICON + "<span>Chèn vào OBS</span>";
      nut.addEventListener("click", () => chen(input, nut));
      const chep = [...input.parentElement.querySelectorAll("button")].find((b) => /Sao chép|Chép/.test(b.textContent));
      (chep || input).after(nut);
    }
  }
  gan();
  setInterval(gan, 1000);
})();
