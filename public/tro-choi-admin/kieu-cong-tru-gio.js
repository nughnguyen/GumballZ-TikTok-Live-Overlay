// Phần cài riêng của kiểu "Cộng / trừ giờ" (máy chủ: server/tro-choi/kieu/cong-tru-gio.js).
// rieng = { qua: [{ id, maQua, ten, anh, kc, giay }] } — giay dương = cộng, âm = trừ.
(() => {
  FX.troChoi?.dangKyKieu("cong-tru-gio", {
    ve(el, rieng, { luu, thu, chonQua, thoat }) {
      const qua = (rieng.qua || []).map((q) => ({ ...q }));
      const gui = (ngay) => luu({ qua: qua.map((q) => ({ ...q })) }, ngay);

      function ve() {
        el.innerHTML = `<div class="tg-dau-the"><h3><span class="tg-so">03</span> Quà cộng / trừ giờ</h3><button type="button" id="tg-them-qua" class="nho">+ Thêm quà</button></div>
          <p class="mo nho">Mỗi món cộng hoặc trừ một số giây, nhân theo combo (Rose ×10 = 10 lần). Quà <b>cộng</b> lúc đang nghỉ sẽ mở màn mới; quà <b>trừ</b> chỉ có tác dụng khi màn đang chạy.</p>
          <div class="tg-ds-qua">${
            qua.length
              ? qua
                  .map(
                    (q, i) => `<div class="tg-dong-qua" data-i="${i}">
                <span class="tg-anh">${q.anh ? `<img src="${thoat(q.anh)}" alt="" referrerpolicy="no-referrer">` : "🎁"}</span>
                <span class="tg-ten-qua"><b>${thoat(q.ten || "Quà")}</b><small class="mo">${q.kc != null ? q.kc + " xu" : ""}</small></span>
                <span class="tg-dau-cong"><button type="button" class="cong" data-dau="1" aria-pressed="${q.giay >= 0}">＋ Cộng</button><button type="button" class="tru" data-dau="-1" aria-pressed="${q.giay < 0}">− Trừ</button></span>
                <span class="tg-giay"><input inputmode="numeric" value="${Math.abs(q.giay)}" data-giay aria-label="Số giây"> giây</span>
                <button type="button" class="phu nho" data-thu title="Bắn thử ×1 như người xem vừa tặng">Thử</button>
                <button type="button" class="icon" data-xoa title="Bỏ món này" aria-label="Bỏ món này">✕</button>
              </div>`
                  )
                  .join("")
              : '<p class="tg-trong">Chưa có món nào. Bấm <b>+ Thêm quà</b> để chọn từ kho quà của GumballZ Live.</p>'
          }</div>`;
        el.querySelector("#tg-them-qua").onclick = async () => {
          const chon = await chonQua(qua);
          if (!chon) return;
          const cu = new Map(qua.map((q) => [q.maQua ? "#" + q.maQua : "@" + q.ten, q]));
          const moi = chon.map((x) => cu.get("#" + x.maQua) || cu.get("@" + x.ten) || { ...x, giay: 10 });
          qua.splice(0, qua.length, ...moi);
          ve();
          gui(true);
        };
      }

      el.onclick = (e) => {
        const hang = e.target.closest(".tg-dong-qua");
        if (!hang) return;
        const q = qua[Number(hang.dataset.i)];
        if (!q) return;
        const dau = e.target.closest("[data-dau]");
        if (dau) {
          q.giay = Math.abs(q.giay || 10) * Number(dau.dataset.dau);
          ve();
          return gui(true);
        }
        if (e.target.closest("[data-xoa]")) {
          qua.splice(Number(hang.dataset.i), 1);
          ve();
          return gui(true);
        }
        if (e.target.closest("[data-thu]")) thu({ maQua: q.maQua, ten: q.ten, anh: q.anh, soMon: 1 });
      };
      el.oninput = (e) => {
        const o = e.target.closest("[data-giay]");
        if (!o) return;
        const q = qua[Number(o.closest(".tg-dong-qua").dataset.i)];
        const n = Math.min(3600, Math.max(0, Math.round(Number(o.value.replace(/[^\d]/g, ""))) || 0));
        q.giay = q.giay < 0 ? -n : n;
        gui(false);
      };
      ve();
    },
  });
})();
