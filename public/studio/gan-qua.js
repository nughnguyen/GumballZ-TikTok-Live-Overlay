// Chọn quà TikTok cho một hiệu ứng trên máy — Studio nhờ GumballZ Live tạo luật "Chạy hiệu ứng" hộ.
//   FX.ganQua.ve(o, idMay, { khiXong, loiChao })  — vẽ vào phần tử o (bước 3 của hộp Mua 3 bước)
//   FX.ganQua.mo(idMay)                          — mở hộp riêng (chỉ báo bước: Thử / Mua đã xong)
// Máy chủ Studio: GET /api/bo/:id/qua, GET /api/live/qua, POST /api/bo/:id/qua,
// DELETE /api/bo/:id/qua/:luatId. GumballZ Live tắt / chưa kích hoạt / có mật khẩu → hiện câu báo và mở
// sẵn "Cách khác" (đường link cho TikFinity / Streamer.bot, hoặc chuyển sang cảnh FX · tên trong OBS).
(() => {
  const { s, api, thoat, thongBao, khongDau } = FX;
  const so = (n) => Number(n || 0).toLocaleString("vi-VN");
  const TOI_DA_O = 240; // số ô quà vẽ một lần (lọc bằng ô tìm để thấy quà khác)

  const tenBo = (id) => (s.dsBo || []).find((b) => b.id === id)?.ten || (s.bo?.id === id ? s.bo.ten : "") || "";

  function mo(idMay) {
    if (!idMay) return;
    if (/^banthu-/.test(idMay)) return thongBao("Đây là bản thử — mua để gắn quà.", "loi");
    const the = FX.hop.mo(
      `<div class="hm"><h3 class="hm-ten">🎁 Gắn quà cho “${thoat(tenBo(idMay) || "hiệu ứng")}”</h3>${FX.mua3Buoc?.chiBao?.(3, true) || ""}<div id="hm-than"></div></div>`,
      { rong: true }
    );
    ve(the.querySelector("#hm-than"), idMay, { khiXong: () => FX.hop.dong() });
  }

  function ve(o, idMay, { khiXong, loiChao } = {}) {
    if (!o || !idMay) return;
    const g = { o, id: idMay, qua: [], chon: null, du: null, loiLive: null, cong: null, sinh: 0, khiXong, dangGan: false };
    o.innerHTML = `<div class="gq">
      ${loiChao ? `<p class="ok gq-chao">${loiChao}</p>` : ""}
      <div id="gq-trang-thai" class="gq-trang-thai"><span class="mo">Đang hỏi GumballZ Live…</span></div>
      <div class="gq-hai-cot">
        <div class="gq-chon">
          <input id="gq-tim" type="search" placeholder="Tìm quà… (hoa hồng, tim, sư tử)" autocomplete="off" spellcheck="false">
          <div id="gq-luoi" class="gq-luoi"><p class="mo nho">Đang tải danh sách quà…</p></div>
        </div>
        <div class="gq-dat">
          <div id="gq-da-chon" class="gq-da-chon mo">Chọn một quà bên trái</div>
          <label>Số lượng <input id="gq-so-luong" type="number" min="1" max="9999" step="1" value="1" inputmode="numeric"></label>
          <p id="gq-so-luong-giai" class="mo nho" hidden></p>
          <label class="ngang"><input type="checkbox" id="gq-combo"> Tặng combo thì chạy đủ số lần</label>
          <button id="gq-gan" class="rong" disabled>Gắn</button>
          <div id="gq-kq" class="hm-kq"></div>
          <h4>Đã gắn</h4>
          <div id="gq-da-gan" class="gq-da-gan"><p class="mo nho">…</p></div>
        </div>
      </div>
      <details id="gq-cach-khac" class="gq-cach-khac">
        <summary>Cách khác — không dùng GumballZ Live</summary>
        <div class="gq-cach">
          <b>1 · Đường link</b>
          <p class="mo nho">Dán vào ô Webhook của TikFinity / Streamer.bot (hoặc Stream Deck): gọi link là hiệu ứng chạy.</p>
          <div class="hang"><code id="gq-link" class="gq-link">…</code><button class="phu nho" data-gq="chep">Chép</button></div>
        </div>
        <div class="gq-cach">
          <b>2 · Chuyển cảnh trong OBS</b>
          <p class="mo nho">Trong app kia chọn “chuyển sang cảnh <b id="gq-canh">FX · …</b>” — app tự chạy hiệu ứng rồi về cảnh chính.</p>
          <div class="hang"><button class="phu nho" data-gq="tao-canh">Tạo cảnh trong OBS</button><span id="gq-canh-kq" class="nho"></span></div>
        </div>
      </details>
      <div class="hang gq-cuoi"><button id="gq-xong" class="rong">Xong</button></div>
    </div>`;
    const q = (sel) => o.querySelector(sel);
    q("#gq-tim").oninput = () => veLuoi(g);
    q("#gq-luoi").onclick = (ev) => {
      const b = ev.target.closest(".gq-qua");
      if (!b) return;
      g.chon = { ten: b.dataset.ten, kc: b.dataset.kc === "" ? null : Number(b.dataset.kc), anh: b.dataset.anh || null };
      for (const x of q("#gq-luoi").querySelectorAll(".gq-qua")) x.classList.toggle("chon", x === b);
      veChon(g);
    };
    q("#gq-so-luong").oninput = () => veChon(g);
    q("#gq-gan").onclick = () => gan(g);
    q("#gq-xong").onclick = () => (typeof g.khiXong === "function" ? g.khiXong() : FX.hop.dong());
    o.addEventListener("click", (ev) => {
      const n = ev.target.closest("[data-gq]");
      if (!n || !o.contains(n)) return;
      const v = n.dataset.gq;
      if (v === "kiem-lai") nap(g);
      else if (v === "chep") chep(g);
      else if (v === "tao-canh") taoCanh(g, n);
      else if (v === "go") {
        const id = n.closest("[data-luat]")?.dataset.luat;
        if (id) FX.haiLan(n, "Bấm lần nữa để gỡ", () => go(g, id, n));
      }
    });
    nap(g);
    return g;
  }

  // ---------------- nạp ----------------
  async function nap(g) {
    const sinh = ++g.sinh;
    const q = (sel) => g.o.querySelector(sel);
    q("#gq-trang-thai").innerHTML = '<span class="mo">Đang hỏi GumballZ Live…</span>';
    const [bq, lq] = await Promise.allSettled([api(`/api/bo/${encodeURIComponent(g.id)}/qua`), api("/api/live/qua")]);
    if (sinh !== g.sinh || !g.o.isConnected) return;
    g.loiLive = null;
    if (bq.status === "fulfilled") {
      g.du = bq.value;
      if (bq.value.live && bq.value.live.chay === false) g.loiLive = { ma: bq.value.live.ma, thongBao: bq.value.live.thongBao };
    } else {
      // Studio bản cũ chưa có route gắn quà: vẫn đưa được đường link + cảnh.
      g.du = { canh: "FX · " + tenBo(g.id), luat: [], link: "", khongCoRoute: bq.reason?.status === 404 && !bq.reason?.duLieu?.loi };
      try {
        const k = await api(`/api/kich-hoat/${encodeURIComponent(g.id)}`);
        g.du.link = k.link || "";
      } catch {}
      if (!g.loiLive)
        g.loiLive = g.du.khongCoRoute
          ? { ma: "khong-ho-tro", thongBao: "Bản Studio này chưa gắn quà qua GumballZ Live được — dùng Cách khác bên dưới." }
          : { ma: bq.reason?.ma || "", thongBao: bq.reason?.message || "Chưa đọc được danh sách quà đã gắn." };
    }
    if (lq.status === "fulfilled") {
      g.qua = Array.isArray(lq.value.qua) ? lq.value.qua : [];
      g.cong = lq.value.cong || null;
    } else {
      g.qua = [];
      if (!g.loiLive) g.loiLive = { ma: lq.reason?.ma || "", thongBao: lq.reason?.message || "Mở GumballZ Live để gắn quà." };
    }
    veTrangThai(g);
    veLuoi(g);
    veChon(g);
    veDaGan(g);
    q("#gq-link").textContent = g.du.link || "(chưa có)";
    q("#gq-canh").textContent = g.du.canh || "FX · " + tenBo(g.id);
  }

  function veTrangThai(g) {
    const o = g.o.querySelector("#gq-trang-thai");
    const l = g.loiLive;
    if (l) {
      const cau = l.ma === "live-tat" || !l.thongBao ? "Mở GumballZ Live để gắn quà." : l.thongBao;
      o.className = "gq-trang-thai tat";
      o.innerHTML = `<span>⚠ ${thoat(cau)}</span><button class="phu nho" data-gq="kiem-lai">↻ Kiểm lại</button>`;
      g.o.querySelector("#gq-cach-khac").open = true;
    } else {
      o.className = "gq-trang-thai bat";
      o.innerHTML = `<span>✓ GumballZ Live đang mở — chọn quà rồi bấm <b>Gắn</b>.</span><button class="phu nho" data-gq="kiem-lai" title="Đọc lại danh sách">↻</button>`;
    }
    if (g.du?.trungTen)
      o.insertAdjacentHTML("beforeend", `<div class="canh-bao nho gq-trung">Có hiệu ứng khác cùng tên “${thoat(tenBo(g.id))}” — bấm Gắn là Studio tự đặt tên riêng cho hiệu ứng này (thêm số 2, 3…).</div>`);
  }

  function veLuoi(g) {
    const o = g.o.querySelector("#gq-luoi");
    const tim = khongDau(g.o.querySelector("#gq-tim").value.trim());
    if (!g.qua.length) {
      o.innerHTML = g.loiLive
        ? '<p class="mo nho">Mở GumballZ Live để thấy danh sách quà TikTok. Hoặc dùng “Cách khác” bên dưới.</p>'
        : '<p class="mo nho">GumballZ Live chưa có danh sách quà — trong GumballZ Live nối TikTok một lần là có. Gõ đúng tên quà vào ô tìm rồi bấm Gắn cũng được.</p>';
      if (!g.loiLive && tim) g.chon = { ten: g.o.querySelector("#gq-tim").value.trim(), kc: null, anh: null };
      return veChon(g);
    }
    const ds = tim ? g.qua.filter((x) => khongDau([x.ten, ...(x.tenKhac || [])].join(" ")).includes(tim)) : g.qua;
    o.innerHTML = ds.slice(0, TOI_DA_O).map((x) => `<button type="button" class="gq-qua ${g.chon?.ten === x.ten ? "chon" : ""}" data-ten="${thoat(x.ten)}" data-kc="${Number.isFinite(x.kc) ? x.kc : ""}" data-anh="${thoat(x.anh || "")}" title="${thoat(x.ten)}${Number.isFinite(x.kc) ? " · " + so(x.kc) + " kim cương" : ""}">
        ${x.anh ? `<img src="${thoat(x.anh)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="gq-chu">${thoat(String(x.ten || "?").slice(0, 2))}</span>`}
        <b>${thoat(x.ten)}</b>${Number.isFinite(x.kc) ? `<i>💎 ${so(x.kc)}</i>` : ""}</button>`).join("")
      + (ds.length > TOI_DA_O ? `<p class="mo nho gq-them">Còn ${so(ds.length - TOI_DA_O)} quà nữa — gõ tên để tìm.</p>` : "")
      || `<p class="mo nho">Không có quà nào khớp “${thoat(g.o.querySelector("#gq-tim").value.trim())}”.</p>`;
  }

  function docSoLuong(g) {
    const n = Math.round(Number(g.o.querySelector("#gq-so-luong").value));
    return Number.isFinite(n) ? n : 1;
  }
  function veChon(g) {
    const q = (sel) => g.o.querySelector(sel);
    const c = g.chon;
    q("#gq-da-chon").className = "gq-da-chon" + (c ? "" : " mo");
    q("#gq-da-chon").innerHTML = c
      ? `${c.anh ? `<img src="${thoat(c.anh)}" alt="" referrerpolicy="no-referrer">` : "🎁"} <span>Quà: <b>${thoat(c.ten)}</b>${c.kc != null ? ` · 💎 ${so(c.kc)}` : ""}</span>`
      : "Chọn một quà bên trái";
    const n = docSoLuong(g);
    const giai = q("#gq-so-luong-giai");
    const sai = n < 1 || n > 9999;
    giai.hidden = n <= 1 && !sai;
    if (sai) giai.innerHTML = '<span class="canh-bao">Số lượng từ 1 đến 9.999.</span>';
    else if (n > 1)
      giai.innerHTML = c?.kc != null
        ? `Với số lượng &gt; 1, hiệu ứng chạy khi MỘT lượt tặng đạt ≥ <b>${so(n * c.kc)}</b> kim cương — tính cả quà khác có giá trị tương đương.`
        : '<span class="canh-bao">Số lượng &gt; 1 cần quà có giá kim cương — chọn quà trong danh sách.</span>';
    q("#gq-gan").disabled = g.dangGan || !c || sai || (n > 1 && c?.kc == null) || ["live-tat", "khong-ho-tro"].includes(g.loiLive?.ma);
    q("#gq-gan").textContent = c ? `Gắn “${c.ten}”${n > 1 ? " × " + so(n) : ""}` : "Gắn";
  }

  function moTaLuat(l) {
    const phan = [];
    if (l.loai === "khoang") phan.push(`mỗi lượt tặng ≥ ${so(l.kcToiThieu)} kim cương`);
    else if (l.loai === "khac") phan.push(l.ten || "sự kiện khác");
    else if (l.soLuong > 1) phan.push(`× ${so(l.soLuong)}`);
    if (l.combo) phan.push("chạy theo combo");
    if (l.bat === false) phan.push("đang tắt trong GumballZ Live");
    return phan.join(" · ");
  }
  function veDaGan(g) {
    const o = g.o.querySelector("#gq-da-gan");
    const ds = g.du?.luat || [];
    if (!ds.length) {
      o.innerHTML = `<p class="mo nho">${g.loiLive ? "Chưa xem được (GumballZ Live chưa mở)." : "Chưa gắn quà nào."}</p>`;
      return;
    }
    o.innerHTML = ds.map((l) => `<div class="gq-dong ${l.bat === false ? "tat" : ""}" data-luat="${thoat(l.id)}">
        ${l.anh ? `<img src="${thoat(l.anh)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="gq-dong-bieu">🎁</span>'}
        <span class="gq-dong-chu"><b>${thoat(l.tenQua || l.ten || "Luật")}</b><i>${thoat(moTaLuat(l))}</i></span>
        <button class="phu nho" data-gq="go">Gỡ</button></div>`).join("");
  }

  // ---------------- việc ----------------
  async function gan(g) {
    const c = g.chon;
    if (!c || g.dangGan) return;
    const soLuong = docSoLuong(g);
    const kq = g.o.querySelector("#gq-kq");
    g.dangGan = true;
    veChon(g);
    g.o.querySelector("#gq-gan").textContent = "Đang gắn…";
    kq.innerHTML = "";
    try {
      const d = await api(`/api/bo/${encodeURIComponent(g.id)}/qua`, { tenQua: c.ten, ...(c.kc != null ? { kcQua: c.kc } : {}), soLuong, combo: g.o.querySelector("#gq-combo").checked, giay: 5 });
      let html = `<p class="ok">✓ Đã gắn “${thoat(c.ten)}”${soLuong > 1 ? " × " + so(soLuong) : ""} — người xem tặng quà này là hiệu ứng tự chạy.</p>`;
      if (d.canhBao) html += `<p class="canh-bao nho">${thoat(d.canhBao)}</p>`;
      if (d.doiTenThanh) {
        html += `<p class="mo nho">Tên bị trùng nên hiệu ứng đã được đổi thành “${thoat(d.doiTenThanh)}”.</p>`;
        FX.napDsBo?.().catch?.(() => {});
      }
      if (d.cua && d.cua.daCai === false) {
        html += `<div class="canh-bao-hop">Đã gắn quà. Kết nối OBS rồi bấm “Tạo cảnh trong OBS” (mục Cách khác) để hiệu ứng chạy được.</div>`;
        g.o.querySelector("#gq-cach-khac").open = true;
      }
      kq.innerHTML = html;
      g.chon = null;
      g.o.querySelector("#gq-so-luong").value = "1";
      g.dangGan = false;
      await nap(g);
    } catch (err) {
      g.dangGan = false;
      const ma = err.ma || err.duLieu?.ma || "";
      kq.innerHTML = `<p class="loi">${thoat(err.message)}</p>`;
      if (/^live-/.test(ma)) {
        g.loiLive = { ma, thongBao: err.message };
        veTrangThai(g);
      }
      veChon(g);
    }
  }

  async function go(g, luatId, nut) {
    nut.disabled = true;
    try {
      await api(`/api/bo/${encodeURIComponent(g.id)}/qua/${encodeURIComponent(luatId)}`, undefined, "DELETE");
      thongBao("Đã gỡ quà khỏi hiệu ứng.", "ok", 3);
      await nap(g);
    } catch (err) {
      nut.disabled = false;
      g.o.querySelector("#gq-kq").innerHTML = `<p class="loi">Gỡ chưa được: ${thoat(err.message)}</p>`;
    }
  }

  async function chep(g) {
    const link = g.du?.link;
    if (!link) return thongBao("Chưa có đường link.", "loi", 3);
    try {
      await navigator.clipboard.writeText(link);
      thongBao("Đã chép đường link.", "ok", 2);
    } catch {
      // Không chép được (quyền clipboard): chọn sẵn chữ để người dùng tự chép.
      const r = document.createRange();
      r.selectNodeContents(g.o.querySelector("#gq-link"));
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      thongBao("Bấm ⌘C / Ctrl+C để chép đường link đang được chọn.", "", 4);
    }
  }

  async function taoCanh(g, nut) {
    const o = g.o.querySelector("#gq-canh-kq");
    nut.disabled = true;
    o.className = "nho mo";
    o.textContent = "Đang tạo…";
    try {
      await api(`/api/kich-hoat/${encodeURIComponent(g.id)}/cai`, {});
      o.className = "nho ok";
      o.textContent = "✓ Đã tạo cảnh trong OBS.";
    } catch (err) {
      o.className = "nho canh-bao";
      o.textContent = err.status === 409 && !/bản thử/i.test(err.message) ? "Kết nối OBS trước." : err.message;
    }
    nut.disabled = false;
  }

  FX.ganQua = { ve, mo };
})();
