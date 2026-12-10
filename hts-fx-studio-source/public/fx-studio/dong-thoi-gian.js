// Dòng thời gian kiểu CapCut: thước giây, đầu phát kéo được, mỗi track một dòng.
//   • Element / Filter: thanh màu từ keyframe đầu tới keyframe cuối, có ◆ keyframe.
//     Kéo ◆ = đổi thời điểm keyframe đó; kéo thân thanh = dời cả track.
//   • Sự kiện: một viên tròn tại thời điểm t, kéo ngang để dời.
// Giữ Shift khi kéo để bỏ hít (mặc định hít theo 0,05 giây và theo đầu phát).
(() => {
  const { $, s } = FX;
  const cuon = $("dtg-cuon"), noi = $("dtg-noi"), lan = $("dtg-lan"), nhan = $("dtg-nhan"), thuoc = $("thuoc"), dauPhat = $("dau-phat");
  const LE = 16; // lề trái trong vùng làn (px) để keyframe ở 0s không bị cắt

  const tSangPx = (t) => LE + t * s.pxGiay;
  const pxSangT = (px) => Math.max(0, (px - LE) / s.pxGiay);

  function hit(t, tat) {
    if (tat) return Math.max(0, Number(t.toFixed(3)));
    if (Math.abs(t - s.t) * s.pxGiay < 6) return Number(s.t.toFixed(3));
    return Math.max(0, Math.round(t / 0.05) * 0.05);
  }

  function veThuoc() {
    const rong = noi.clientWidth;
    const dpr = devicePixelRatio || 1;
    thuoc.width = rong * dpr;
    thuoc.height = 24 * dpr;
    thuoc.style.width = rong + "px";
    const c = thuoc.getContext("2d");
    c.scale(dpr, dpr);
    c.fillStyle = "#161618";
    c.fillRect(0, 0, rong, 24);
    c.strokeStyle = "#3a3a42";
    c.fillStyle = "#8d8d98";
    c.font = "10px system-ui";
    const buoc = s.pxGiay >= 300 ? 0.1 : s.pxGiay >= 120 ? 0.25 : 0.5;
    for (let t = 0; tSangPx(t) < rong; t = Number((t + buoc).toFixed(3))) {
      const x = Math.round(tSangPx(t)) + 0.5;
      const chan = Math.abs(t - Math.round(t)) < 1e-6;
      c.beginPath();
      c.moveTo(x, chan ? 8 : 16);
      c.lineTo(x, 24);
      c.stroke();
      if (chan || (buoc <= 0.25 && Math.abs(t * 2 - Math.round(t * 2)) < 1e-6)) c.fillText(chan ? `${t}s` : t.toFixed(1), x + 3, 11);
    }
    c.fillStyle = "#e5393555";
    c.fillRect(tSangPx(FX.tong()), 0, 2, 24);
  }

  function veDauPhat() {
    dauPhat.style.left = tSangPx(s.t) - 1 + "px";
    $("thoi-gian").textContent = `${FX.dinhDangGio(s.t)} / ${FX.dinhDangGio(FX.tong())}`;
  }

  function ve() {
    if (!s.bo) return;
    const rong = Math.max(cuon.clientWidth, tSangPx(FX.tong() + 2));
    noi.style.width = rong + "px";
    nhan.innerHTML = "";
    lan.innerHTML = "";
    s.bo.tracks.forEach((tr, i) => {
      const dangChon = s.chon.track === i;
      // nhãn
      const n = document.createElement("div");
      n.className = "dong-nhan" + (dangChon ? " dang" : "") + (tr.tat ? " tat" : "");
      n.innerHTML = `<span class="cham" style="background:${FX.mauTrack(tr)}"></span><span class="ten" title="${FX.thoat(FX.tenTrack(tr))}">${FX.thoat(FX.tenTrack(tr))}</span>
        <button data-viec="tat" title="${tr.tat ? "Bật lại lớp này" : "Tắt tạm lớp này"}">${tr.tat ? "🙈" : "👁"}</button><button data-viec="nhan" title="Nhân đôi (Ctrl/⌘ + D)">⧉</button><button data-viec="xoa" title="Xoá lớp">🗑</button>`;
      n.onclick = (ev) => {
        const v = ev.target.dataset.viec;
        if (v === "tat") {
          tr.tat = !tr.tat;
          return FX.doi("bo");
        }
        if (v === "xoa") return FX.xoaTrack(i);
        if (v === "nhan") return FX.nhanBanTrack(i);
        s.chon = { track: i, kf: null };
        FX.doi("chon");
      };
      nhan.appendChild(n);

      // làn
      const l = document.createElement("div");
      l.className = "lan" + (dangChon ? " dang" : "") + (tr.tat ? " tat" : "");
      if (tr.keyframes?.length) {
        const kfs = tr.keyframes;
        const t0 = kfs[0].t, t1 = NoiSuy.doDai(kfs);
        const th = document.createElement("div");
        th.className = "thanh " + ({ overlay: "el", nen: "nen", nguon: "cam" }[tr.loai] || "ft");
        th.style.left = tSangPx(t0) + "px";
        th.style.width = Math.max(8, (t1 - t0) * s.pxGiay) + "px";
        const el = tr.loai === "overlay" ? s.bo.elements.find((e) => e.id === tr.element) : tr.loai === "nen" ? { anh: tr.anh } : null;
        th.innerHTML = (el?.anh ? `<img src="/bo-hieu-ung/${s.bo.id}/${el.anh}">` : "") + FX.thoat(FX.tenTrack(tr).replace(/^\S+ /, ""));
        th.onpointerdown = (ev) => batDauKeo(ev, { loai: "thanh", i, goc: kfs.map((k) => k.t) });
        l.appendChild(th);
        kfs.forEach((k, j) => {
          const d = document.createElement("div");
          d.className = "kf" + (dangChon && s.chon.kf === j ? " dang" : "");
          d.style.left = tSangPx(k.t) + "px";
          d.title = `${k.t.toFixed(2)}s`;
          d.onpointerdown = (ev) => batDauKeo(ev, { loai: "kf", i, j });
          l.appendChild(d);
        });
      } else if (tr.t !== undefined) { // sự kiện, tách nền: một viên tại t (+ đuôi thời lượng)
        const d = document.createElement("div");
        d.className = "su-kien" + (dangChon ? " dang" : "");
        d.style.left = tSangPx(tr.t) + "px";
        d.textContent = FX.tenTrack(tr).split(" ")[0];
        if (tr.giay) {
          const duoi = document.createElement("span");
          duoi.className = "duoi";
          duoi.style.width = tr.giay * s.pxGiay + "px";
          d.appendChild(duoi);
        }
        d.title = FX.tenTrack(tr) + ` · ${tr.t.toFixed(2)}s`;
        d.onpointerdown = (ev) => batDauKeo(ev, { loai: "sk", i, goc: tr.t });
        l.appendChild(d);
      }
      lan.appendChild(l);
    });
    veThuoc();
    veDauPhat();
  }

  // ---------------- kéo ----------------
  let keo = null;
  function batDauKeo(ev, k) {
    ev.stopPropagation();
    if (s.dangPhat) FX.dungPhat();
    const chonKf = k.loai === "kf" ? k.j : null;
    if (s.chon.track !== k.i || s.chon.kf !== chonKf) {
      s.chon = { track: k.i, kf: chonKf };
      FX.doi("chon");
    }
    // Đang chỉnh nhanh (hệ số ≠ 100%): mốc ở đây là mốc gốc, kéo sẽ lệch với khung xem trước → chỉ chọn, không kéo.
    if (FX.dangChinhNhanh?.()) return FX.nhacKhoaChinhNhanh?.();
    keo = { ...k, x0: ev.clientX, daKeo: false };
    window.addEventListener("pointermove", diChuyen);
    window.addEventListener("pointerup", thaRa, { once: true });
  }
  function diChuyen(ev) {
    if (!keo) return;
    const dt = (ev.clientX - keo.x0) / s.pxGiay;
    if (!keo.daKeo && Math.abs(ev.clientX - keo.x0) < 3) return;
    keo.daKeo = true;
    const tr = s.bo.tracks[keo.i];
    if (keo.loai === "kf") {
      const k = tr.keyframes[keo.j];
      if (keo.goc === undefined) keo.goc = k.t;
      k.t = hit(keo.goc + dt, ev.shiftKey);
      s.t = k.t; // đầu phát đi theo để thấy ngay khung đó
    } else if (keo.loai === "thanh") {
      const lech = hit(keo.goc[0] + dt, ev.shiftKey) - keo.goc[0];
      tr.keyframes.forEach((k, j) => (k.t = Number(Math.max(0, keo.goc[j] + lech).toFixed(3))));
    } else if (keo.loai === "sk") {
      tr.t = hit(keo.goc + dt, ev.shiftKey);
      s.t = tr.t;
    }
    FX.doi("bo");
  }
  function thaRa() {
    window.removeEventListener("pointermove", diChuyen);
    if (keo?.loai === "kf" && keo.daKeo) {
      // giữ thứ tự keyframe theo thời gian, và giữ đúng keyframe đang chọn
      const tr = s.bo.tracks[keo.i];
      const k = tr.keyframes[keo.j];
      tr.keyframes.sort((a, b) => a.t - b.t);
      s.chon.kf = tr.keyframes.indexOf(k);
      FX.doi("bo");
    }
    keo = null;
  }

  // Bấm / kéo trên thước = tua.
  function tuaTheo(ev) {
    const r = noi.getBoundingClientRect();
    s.t = Math.min(FX.tong(), pxSangT(ev.clientX - r.left));
    FX.doi("t");
  }
  thuoc.addEventListener("pointerdown", (ev) => {
    if (s.dangPhat) FX.dungPhat();
    tuaTheo(ev);
    const mv = (e) => tuaTheo(e);
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", () => window.removeEventListener("pointermove", mv), { once: true });
  });
  dauPhat.querySelector(".nam").addEventListener("pointerdown", (ev) => thuoc.dispatchEvent(new PointerEvent("pointerdown", ev)));
  // bấm vào chỗ trống trên làn cũng tua
  lan.addEventListener("pointerdown", (ev) => {
    if (ev.target === lan || ev.target.classList.contains("lan")) {
      if (s.dangPhat) FX.dungPhat();
      tuaTheo(ev);
    }
  });

  $("zoom").oninput = () => {
    s.pxGiay = Number($("zoom").value);
    ve();
  };
  // Cuộn dọc nhãn theo làn.
  cuon.addEventListener("scroll", () => (nhan.scrollTop = cuon.scrollTop));
  new ResizeObserver(() => ve()).observe(cuon);

  FX.nghe((lyDo) => (lyDo === "t" ? veDauPhat() : lyDo !== "thiet-lap" && lyDo !== "nen" && ve()));
})();
