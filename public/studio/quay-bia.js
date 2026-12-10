// ẢNH BÌA ĐỘNG — quay 4–6 giây hiệu ứng từ khung xem trước thành video webm (VP9, không có thì VP8),
// không tiếng, 360×480 (dọc 3:4), 30 khung/giây, ≤ 4 MB, để thẻ cửa hàng tự chạy. KHÔNG tốn KC, không
// gọi AI, không đụng OBS (không chạy hiệu ứng lên buổi live, không StartRecord, không /api/fx-obs/chup).
//
// FX.quayBia = {
//   hoTro() → { duoc, mime },
//   nguonMacDinh() → { nguon: "camera" | "mau", lyDo, camDuoc },
//   quay({ nguon, giay?, bitrate?, khiTienDo?({ da, tong, lan }) }) → Promise<{ blob, dataUrl, poster, giay, kich, mime }>,
//   huy(), dangQuay()
// }
// Cách quay: mỗi requestAnimationFrame đặt s.t theo đồng hồ, FX.ve(), chép 3 lớp canvas xem trước
// (cv-sau → cv-nen → cv-tren) theo vùng cắt 3:4 vào canvas ghi, captureStream(0) + requestFrame().
// Dùng FX.boXem() (đã nhân chỉnh nhanh của tác giả — đúng với gói đã nướng khi đăng bán).
(() => {
  const { s } = FX;
  const RONG = 360, CAO = 480, KHUNG_GIAY = 30;
  const BIA_DONG_TOI_DA = 4 * 1024 * 1024;
  const LAN_QUAY = [{ bitrate: 1_200_000 }, { bitrate: 700_000 }, { bitrate: 500_000, giay: 4 }];

  function hoTro() {
    try {
      if (typeof MediaRecorder !== "function" || typeof HTMLCanvasElement.prototype.captureStream !== "function") return { duoc: false, mime: null };
      for (const mime of ["video/webm;codecs=vp9", "video/webm;codecs=vp8"])
        if (!MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(mime)) return { duoc: true, mime };
    } catch {}
    return { duoc: false, mime: null };
  }

  const coTachNen = () => (FX.boXem()?.tracks || []).some((t) => t.loai === "tach-nen" && !t.tat);

  // Camera thật chỉ khi: OBS nối, khung xem trước đang là camera trực tiếp (khung mới), OBS không
  // live / ghi (nhịp ≤ 60 ms) và bộ không tách nền (khung xem trước không giả lập được tách nền).
  // 23-11-2026 (chủ): bìa động LUÔN quay bằng idol mẫu (ảnh AI) — không lộ mặt người tạo hiệu ứng trên cửa hàng.
  function nguonMacDinh() {
    return { nguon: "mau", camDuoc: false, lyDo: "Quay bằng idol mẫu — cửa hàng không hiện mặt người tạo hiệu ứng." };
  }
  // eslint-disable-next-line no-unused-vars
  function nguonMacDinhCu() {
    const cam = FX.camTrucTiep?.() || {};
    if (!s.obs?.noi || !cam.bat || !cam.laCamera || !cam.moi) return { nguon: "mau", camDuoc: false, lyDo: "Chưa có hình camera OBS trực tiếp nên quay bằng mặt mẫu." };
    if (coTachNen()) return { nguon: "mau", camDuoc: false, lyDo: "Hiệu ứng có tách nền nên quay bằng mặt mẫu (khung xem trước không tách nền camera thật được)." };
    if (cam.live || (cam.cho != null && cam.cho > 60)) return { nguon: "mau", camDuoc: false, lyDo: "OBS đang live nên quay bằng mặt mẫu cho khỏi rớt khung." };
    return { nguon: "camera", camDuoc: true, lyDo: "" };
  }

  // Vùng cắt 3:4 từ khung 9:16: rộng = cả chiều ngang, tâm dọc theo điểm "ma" (kẹp trong khung).
  function vungCat(W, H) {
    let w = W, h = (W * 4) / 3;
    if (h > H) {
      h = H;
      w = (H * 3) / 4;
    }
    const ma = FX.diem("ma");
    const cy = Math.min(H - h / 2, Math.max(h / 2, (ma ? ma.y : 0.5) * H));
    const cx = W / 2;
    return { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w: Math.round(w), h: Math.round(h) };
  }

  const docDataUrl = (blob) => new Promise((xong, hong) => {
    const r = new FileReader();
    r.onload = () => xong(String(r.result));
    r.onerror = () => hong(new Error("Không đọc được video vừa quay."));
    r.readAsDataURL(blob);
  });

  let dang = null; // { huy(lyDo) } lượt đang quay

  function quayMotLan({ mime, giay, bitrate, khiTienDo, lan, doc }) {
    // doc (23-11-2026): quay CẢ khung dọc 9:16 (360×640) — video mẫu thẻ cửa hàng trông như một phòng live.
    const RONG_Q = RONG, CAO_Q = doc ? 640 : CAO;
    return new Promise((xong, hong) => {
      const lop = FX.xemTruoc?.lop?.() || ["cv-sau", "cv-nen", "cv-tren"].map((id) => document.getElementById(id));
      if (!lop[0] || lop[0].width < 4) return hong(new Error("Chưa có khung xem trước để quay — mở hiệu ứng ở màn thiết kế trước."));
      const cv = document.createElement("canvas");
      cv.width = RONG_Q;
      cv.height = CAO_Q;
      const c = cv.getContext("2d");
      const stream = cv.captureStream(0);
      const track = stream.getVideoTracks()[0];
      const coRequestFrame = typeof track?.requestFrame === "function";
      let rec;
      try {
        rec = new MediaRecorder(coRequestFrame ? stream : cv.captureStream(KHUNG_GIAY), { mimeType: mime, videoBitsPerSecond: bitrate });
      } catch (e) {
        return hong(new Error("Máy này không quay được video bìa (" + (e.message || e) + ")."));
      }
      const manh = [];
      rec.ondataavailable = (ev) => ev.data?.size && manh.push(ev.data);

      const tong = Math.max(0.5, FX.tong());
      const dai = tong < 4 ? 4 : Math.min(tong, giay); // ngắn hơn 4 giây thì lặp lại cho đủ 4 giây
      let t0 = 0, raf = 0, ketThuc = false, poster = null, mocKhung = 0, loi = null, soKhung = 0;

      const ve = () => {
        const { width: W, height: H } = lop[0];
        const v = doc ? { x: 0, y: 0, w: W, h: H } : vungCat(W, H);
        c.fillStyle = "#0a0a0c";
        c.fillRect(0, 0, RONG_Q, CAO_Q);
        for (const l of lop) if (l && l.width) c.drawImage(l, v.x, v.y, v.w, v.h, 0, 0, RONG_Q, CAO_Q);
        if (coRequestFrame) track.requestFrame();
        soKhung++;
        return { W, H, v };
      };
      const chupPoster = (W, H, v) => {
        // Poster nét hơn video: cắt cùng vùng từ khung gốc, tối đa 720×960, JPEG.
        const k = Math.min(1, 720 / v.w);
        const p = document.createElement("canvas");
        p.width = Math.max(2, Math.round(v.w * k));
        p.height = Math.max(2, Math.round(v.h * k));
        const pc = p.getContext("2d");
        pc.fillStyle = "#0a0a0c";
        pc.fillRect(0, 0, p.width, p.height);
        for (const l of lop) if (l && l.width) pc.drawImage(l, v.x, v.y, v.w, v.h, 0, 0, p.width, p.height);
        return p.toDataURL("image/jpeg", 0.86);
      };

      const dungLai = (lyDo) => {
        if (ketThuc) return;
        ketThuc = true;
        cancelAnimationFrame(raf);
        if (lyDo) loi = lyDo;
        try {
          if (rec.state !== "inactive") rec.stop();
          else rec.onstop?.();
        } catch {
          rec.onstop?.();
        }
      };
      rec.onstop = () => {
        try {
          track?.stop();
        } catch {}
        if (loi) return hong(loi instanceof Error ? loi : new Error(String(loi)));
        const blob = new Blob(manh, { type: "video/webm" });
        if (!blob.size) return hong(new Error("Quay xong nhưng video trống — thử lại."));
        // Trình duyệt bị bóp nhịp (cửa sổ bị che / chạy nền) → video giật cục: báo để quay lại.
        if (soKhung < dai * 10) return hong(new Error("Máy đang bận nên video bìa bị giật — để cửa sổ Studio hiện rõ trên màn hình rồi bấm quay lại."));
        xong({ blob, poster, giay: dai, kich: blob.size, mime });
      };

      const buoc = (now) => {
        if (ketThuc) return;
        if (document.hidden) return dungLai(new Error("Đừng thu nhỏ cửa sổ khi đang quay — bấm quay lại nhé."));
        if (!t0) t0 = now;
        const da = (now - t0) / 1000;
        if (da >= dai) {
          s.t = tong < 4 ? da % tong : Math.min(da, tong);
          FX.ve();
          const { W, H, v } = ve();
          if (!poster) poster = chupPoster(W, H, v);
          return dungLai();
        }
        s.t = tong < 4 ? da % tong : da;
        // Giữ ~30 khung/giây (màn 120 Hz không làm video nặng gấp bốn).
        if (now - mocKhung >= 1000 / KHUNG_GIAY - 2) {
          mocKhung = now;
          FX.ve();
          const { W, H, v } = ve();
          if (!poster && da >= dai / 2) poster = chupPoster(W, H, v);
          khiTienDo?.({ da: Math.min(da, dai), tong: dai, lan });
        }
        raf = requestAnimationFrame(buoc);
      };

      dang = { huy: (lyDo) => dungLai(lyDo || new Error("Đã huỷ quay.")) };
      s.t = 0;
      FX.ve();
      ve();
      rec.start(250);
      raf = requestAnimationFrame(buoc);
    });
  }

  async function quay({ nguon, giay, bitrate, khiTienDo, doc = false } = {}) {
    nguon = "mau"; // luôn idol mẫu (xem nguonMacDinh)
    const ht = hoTro();
    if (!ht.duoc) throw new Error("Máy này không quay được video bìa — vẫn đăng bán bình thường.");
    if (dang) throw new Error("Đang quay rồi — chờ một chút.");
    if (!s.bo) throw new Error("Mở một hiệu ứng trước đã.");
    if (document.hidden) throw new Error("Đừng thu nhỏ cửa sổ khi đang quay.");
    FX.dungPhat?.();
    const goc = { t: s.t };
    const nguonThat = nguon === "camera" && nguonMacDinh().camDuoc ? "camera" : "mau";
    FX.xemTruoc?.tamNen?.(nguonThat);
    s.dangPhat = true; // ẩn tay nắm, vòng đỏ
    // Chờ hai khung cho nền mới (mặt mẫu) lên texture rồi mới quay.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const giayMax = Math.min(6, Math.max(4, Number(giay) || 6));
    try {
      let kq = null;
      for (let i = 0; i < LAN_QUAY.length; i++) {
        const l = LAN_QUAY[i];
        const b = i === 0 && bitrate ? bitrate : l.bitrate;
        kq = await quayMotLan({ mime: ht.mime, giay: l.giay ? Math.min(l.giay, giayMax) : giayMax, bitrate: b, khiTienDo, lan: i + 1, doc });
        if (kq.kich <= BIA_DONG_TOI_DA) break;
        if (i === LAN_QUAY.length - 1) throw new Error("Video bìa nặng quá — bỏ bớt món đồ chuyển động hoặc đăng không có bìa động.");
      }
      kq.dataUrl = await docDataUrl(kq.blob);
      kq.nguon = nguonThat;
      return kq;
    } finally {
      dang = null;
      s.dangPhat = false;
      FX.xemTruoc?.traNen?.();
      s.t = goc.t;
      FX.doi("t");
      FX.ve();
    }
  }

  function huy(lyDo) {
    dang?.huy(lyDo ? new Error(lyDo) : undefined);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && dang) dang.huy(new Error("Đừng thu nhỏ cửa sổ khi đang quay — bấm quay lại nhé."));
  });

  FX.quayBia = { hoTro, nguonMacDinh, quay, huy, dangQuay: () => !!dang, TOI_DA: BIA_DONG_TOI_DA };
})();
