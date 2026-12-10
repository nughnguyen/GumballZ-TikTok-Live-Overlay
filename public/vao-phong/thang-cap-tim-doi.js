// ============================================================================
// HIỆU ỨNG CHÚC MỪNG THÀNH VIÊN LÊN CẤP TIM ĐỘI (24-10-2026)
// Giả lập & nâng cấp hiệu ứng Thăng cấp Tim Đội (Heart Me / Fan Club Level-Up)
// của TikTok LIVE với 5 màn diễn:
//   1. Tụ năng lượng Tim Đội (hạt Heart Me xoáy tụ về tâm + thanh điểm chạy 100%)
//   2. Đột phá Cấp độ & Tiến hoá Huy hiệu 3D (Lv.Cũ -> Lv.Mới, vỡ pha lê lên bậc)
//   3. Đại lễ Vinh danh (Băng rôn Hoàng gia 3D + Cánh vỗ + Vương miện + Pháo hoa Tim)
//   4. Âm thanh Fanfare WebAudio (hợp âm pha lê & kèn khải hoàn, tự tắt nếu câm)
//   5. Thu gọn êm ái
// ============================================================================
(function (root) {
  "use strict";

  // Ảnh chủ phòng khi app chưa đọc được ảnh tài khoản đang live, hoặc link ảnh
  // TikTok (có ký hạn) đã hết hạn. KHÔNG dùng avt-mau.png — đó là ảnh chủ app.
  const ANH_CHU_MAC_DINH = "/vao-phong/tim-doi/avt-chu-mac-dinh.svg";
  function ganAnhChu(img, url) {
    img.onerror = () => {
      img.onerror = null;
      img.src = ANH_CHU_MAC_DINH;
    };
    img.src = url || ANH_CHU_MAC_DINH;
  }

  const THONG_TIN_BAC = {
    1: {
      ten: "Tân Binh Tim Ấm",
      nhan: "THĂNG CẤP TIM ĐỘI · BẬC 1",
      mauChinh: "#ffad55",
      mauPhu: "#f59e0b",
      mauTia: "#ffe59e",
      khungTop: 3, // Đồng / Amber
      soPhaoHoa: 2,
      soHatTim: 24,
    },
    2: {
      ten: "Chiến Binh Cánh Vàng",
      nhan: "THĂNG CẤP TIM ĐỘI · BẬC 2",
      mauChinh: "#ffd155",
      mauPhu: "#fbbf24",
      mauTia: "#fff3b8",
      khungTop: 1, // Vàng
      soPhaoHoa: 3,
      soHatTim: 34,
    },
    3: {
      ten: "Hiệp Sĩ Hồng Ngọc",
      nhan: "VINH DANH TIM ĐỘI · BẬC 3",
      mauChinh: "#ff477e",
      mauPhu: "#f43f5e",
      mauTia: "#ffc2d1",
      khungTop: 1,
      soPhaoHoa: 4,
      soHatTim: 44,
    },
    4: {
      ten: "Quý Tộc Tinh Tú",
      nhan: "THĂNG HẠNG QUÝ TỘC · BẬC 4",
      mauChinh: "#ff5ce1",
      mauPhu: "#ec4899",
      mauTia: "#ffd6f5",
      khungTop: 1,
      soPhaoHoa: 5,
      soHatTim: 54,
    },
    5: {
      ten: "Thống Lĩnh Huyền Vũ",
      nhan: "ĐẠI THỐNG LĨNH TIM ĐỘI · BẬC 5",
      mauChinh: "#c084fc",
      mauPhu: "#a855f7",
      mauTia: "#ede0ff",
      khungTop: 2, // Bạch kim
      soPhaoHoa: 6,
      soHatTim: 68,
    },
    6: {
      ten: "Đế Vương Tim Đội",
      nhan: "👑 ĐẾ VƯƠNG TIM ĐỘI TỐI THƯỢNG · BẬC 6 👑",
      mauChinh: "#ffd859",
      mauPhu: "#e11d48",
      mauTia: "#fff6bf",
      khungTop: 1,
      soPhaoHoa: 8,
      soHatTim: 85,
    },
  };

  function bacTimDoi(cap) {
    const c = Math.max(1, Math.floor(Number(cap) || 1));
    return Math.min(6, Math.floor(c / 10) + 1);
  }

  function anhTimBac(bac) {
    const b = Math.max(1, Math.min(6, Number(bac) || 1));
    return `/vao-phong/tim-doi/tim-bac-${b}.png?v=20261024`;
  }

  // Tiền nạp ảnh 3D để Canvas vẽ mượt 60fps
  const khoAnh = new Map();
  function napAnh(url) {
    if (!url) return Promise.resolve(null);
    if (!khoAnh.has(url)) {
      khoAnh.set(
        url,
        new Promise((ok) => {
          const img = new Image();
          img.onload = () => ok(img);
          img.onerror = () => ok(null);
          img.src = url;
          setTimeout(() => ok(null), 4000);
        })
      );
    }
    return khoAnh.get(url);
  }

  // Nạp sẵn các lớp 3D dùng chung
  const ANH_DUNG_CHUNG = {
    heart3d: "/likeboard/dragon-leaderboard/layers/heart.png",
    heartMe: "/vao-phong/tim-doi/heart-me.webp",
    star: "/likeboard/dragon-leaderboard/layers/star.png",
    gem: "/likeboard/dragon-leaderboard/layers/gem.png",
    glint: "/likeboard/dragon-leaderboard/layers/glint.png",
    crown: "/likeboard/top-frames/layers/top-1/crown.png",
    laurelL: "/likeboard/top-frames/layers/top-1/laurel-left.png",
    laurelR: "/likeboard/top-frames/layers/top-1/laurel-right.png",
  };

  // ---------- Âm thanh Fanfare WebAudio (không cần file MP3 ngoài) ----------
  let audioCtx = null;
  // tNo: giây nổ đột phá (0.88s thăng cấp thường · 1.52s màn Gia nhập 2 avatar).
  function phatAmThangCap(bacMoi, dotPhaBac, coTieng = true, tNo = 0.88) {
    if (!coTieng) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      const now = audioCtx.currentTime;

      const note = (freq, start, dur, type = "triangle", gainVal = 0.08) => {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + start);
        g.gain.setValueAtTime(0.0001, now + start);
        g.gain.exponentialRampToValueAtTime(gainVal, now + start + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
        osc.connect(g);
        g.connect(audioCtx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.02);
      };

      // Pha 1 (0.0s -> tNo): Chuỗi đàn hạc pha lê nạp năng lượng
      const arp = [523.25, 659.25, 783.99, 1046.5, 1174.66, 1318.51, 1567.98];
      const buoc = (tNo * 0.86) / arp.length;
      arp.forEach((f, i) => note(f, i * buoc, 0.24, "sine", 0.055));
      // Gia nhập: thêm nhịp "tim đập đôi" trầm khi 2 avatar lao vào nhau
      if (tNo > 1) [0.5, 0.68, 1.0, 1.18].forEach((s) => note(98, s, 0.16, "sine", 0.1));

      // Pha 2 (tNo): Tiếng nổ đột phá + hợp âm Khải Hoàn theo bậc
      const baseChord = dotPhaBac || bacMoi >= 5
        ? [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0]
        : [523.25, 659.25, 783.99, 1046.5, 1567.98];
      baseChord.forEach((f, i) => {
        note(f, tNo + i * 0.04, 1.35, i % 2 === 0 ? "triangle" : "sine", 0.075);
      });
      // Âm trầm uy lực lúc nổ
      note(130.81, tNo, 0.7, "sine", 0.14);
    } catch {
      // Trình duyệt chặn tự phát âm thanh -> bỏ qua êm
    }
  }

  // ---------- Khởi tạo DOM Sân Khấu ----------
  let sanKhau = null;
  let canvasSau = null;
  let canvasTruoc = null;
  let rafId = 0;
  let theHe = 0;
  const hangDoi = [];
  let dangDien = false;

  function taoSanKhau() {
    if (sanKhau) return sanKhau;
    sanKhau = document.createElement("div");
    sanKhau.id = "tc-san-khau";
    sanKhau.className = "tc-san-khau";
    sanKhau.hidden = true;
    sanKhau.dataset.bac = "2";
    sanKhau.innerHTML = `
      <canvas class="tc-canvas tc-canvas-sau" id="tc-canvas-sau"></canvas>
      <div class="tc-cum-chinh" id="tc-cum-chinh">
        <div class="tc-hao-quang-nen"></div>
        <div class="tc-tia-xoay"></div>

        <!-- Vòng ma pháp tinh cầu SVG xoay sau lưng Huy hiệu Tim -->
        <svg class="tc-vong-ma-phap" viewBox="0 0 300 300" aria-hidden="true">
          <defs>
            <linearGradient id="tc-grad-vong" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#ffffff" />
              <stop offset="45%" stop-color="var(--tc-a)" />
              <stop offset="100%" stop-color="var(--tc-b)" />
            </linearGradient>
          </defs>
          <circle cx="150" cy="150" r="136" fill="none" stroke="url(#tc-grad-vong)" stroke-width="2.2" stroke-dasharray="12 8 3 8" opacity="0.85" />
          <circle cx="150" cy="150" r="118" fill="none" stroke="url(#tc-grad-vong)" stroke-width="1.4" opacity="0.6" />
          <polygon points="150,18 184,108 278,108 202,164 230,256 150,200 70,256 98,164 22,108 116,108" fill="none" stroke="url(#tc-grad-vong)" stroke-width="1.3" opacity="0.42" />
          <circle cx="150" cy="14" r="5" fill="#fff" />
          <circle cx="150" cy="286" r="5" fill="#fff" />
          <circle cx="14" cy="150" r="5" fill="#fff" />
          <circle cx="286" cy="150" r="5" fill="#fff" />
        </svg>

        <!-- Tầng trên: Huy hiệu Trái Tim 3D tiến hoá + Đôi cánh + Vương miện -->
        <div class="tc-dinh-tim">
          <img class="tc-canh-3d trai" src="${ANH_DUNG_CHUNG.laurelL}" alt="" />
          <img class="tc-canh-3d phai" src="${ANH_DUNG_CHUNG.laurelR}" alt="" />
          <img class="tc-vuong-mien-dinh" src="${ANH_DUNG_CHUNG.crown}" alt="" />

          <!-- Màn Kết hợp 2 Avatar (chỉ hiện ở chế độ "gia-nhap" Lv.0 ➔ Lv.1):
               Người gửi (trái) + Chủ phòng (phải) nối cầu tơ hồng rồi lao vào tâm hợp nhất -->
          <div class="tc-man-hai-avt" aria-hidden="true">
            <div class="tc-cau-to-hong">
              <div class="tc-cau-tia"></div>
              <img class="tc-cau-tim-nho" src="${ANH_DUNG_CHUNG.heartMe}" alt="" />
            </div>
            <div class="tc-avt-bay trai">
              <div class="tc-avt-bay-khung">
                <img class="tc-avt-bay-canh" src="${ANH_DUNG_CHUNG.laurelL}" alt="" />
                <img class="tc-avt-bay-anh" id="tc-bay-anh-trai" src="/vao-phong/tim-doi/avt-nguoi-gui.png" alt="" />
                <img class="tc-avt-bay-vong" src="/likeboard/top-frames/layers/top-3/ring.png" alt="" />
                <img class="tc-avt-bay-de" src="/likeboard/top-frames/layers/top-3/crest.png" alt="" />
              </div>
              <div class="tc-avt-bay-nhan" id="tc-bay-nhan-trai">Ngọc Ánh</div>
            </div>
            <div class="tc-avt-bay phai">
              <div class="tc-avt-bay-khung">
                <img class="tc-avt-bay-canh" src="${ANH_DUNG_CHUNG.laurelR}" alt="" />
                <img class="tc-avt-bay-vm" src="${ANH_DUNG_CHUNG.crown}" alt="" />
                <img class="tc-avt-bay-anh" id="tc-bay-anh-phai" src="/vao-phong/tim-doi/avt-chu-mac-dinh.svg" alt="" />
                <img class="tc-avt-bay-vong" src="/likeboard/top-frames/layers/top-1/ring.png" alt="" />
                <img class="tc-avt-bay-de" src="/likeboard/top-frames/layers/top-1/crest.png" alt="" />
              </div>
              <div class="tc-avt-bay-nhan" id="tc-bay-nhan-phai">👑 GumballZ</div>
            </div>
          </div>

          <div class="tc-loi-tim">
            <div class="tc-song-xung-kich s1"></div>
            <div class="tc-song-xung-kich s2"></div>
            <img class="tc-anh-tim-chinh" id="tc-anh-tim-chinh" alt="Huy hiệu Tim Đội" />
            <!-- Cặp avatar gắn kết trên hai thuỳ Trái Tim Đội sau khi hợp nhất (gia-nhap) -->
            <div class="tc-cap-avt-trong-tim" aria-hidden="true">
              <span class="tc-avt-hat-tim"><img id="tc-tim-avt-trai" src="/vao-phong/tim-doi/avt-nguoi-gui.png" alt="" /></span>
              <img class="tc-khoa-tim-giua" src="${ANH_DUNG_CHUNG.heartMe}" alt="" />
              <span class="tc-avt-hat-tim"><img id="tc-tim-avt-phai" src="/vao-phong/tim-doi/avt-chu-mac-dinh.svg" alt="" /></span>
            </div>
          </div>
          <div class="tc-o-so-cap">
            <small>LV</small>
            <div class="tc-cuon-so">
              <span class="tc-so-cu" id="tc-so-cu">9</span>
              <span class="tc-so-moi" id="tc-so-moi">10</span>
            </div>
          </div>
          <div class="tc-nhan-levelup" id="tc-nhan-levelup">LEVEL UP!</div>
        </div>

        <!-- Tầng dưới: Đại Băng Rôn Vinh Danh Thành Viên -->
        <div class="tc-bang-vinh-danh">
          <svg class="tc-khung-svg" viewBox="0 0 800 220" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="tc-kim-loai" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#fffbe6" />
                <stop offset="22%" stop-color="var(--tc-a)" />
                <stop offset="52%" stop-color="#fff4cc" />
                <stop offset="78%" stop-color="var(--tc-b)" />
                <stop offset="100%" stop-color="var(--tc-c)" />
              </linearGradient>
              <linearGradient id="tc-nen-bang" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="var(--tc-nen)" />
                <stop offset="50%" stop-color="var(--tc-nen-2)" />
                <stop offset="100%" stop-color="var(--tc-nen)" />
              </linearGradient>
            </defs>
            <!-- Cánh trang sức hai bên băng rôn -->
            <path d="M52 46 Q10 26 2 6 Q28 18 68 32 Z M52 174 Q10 194 2 214 Q28 202 68 188 Z" fill="url(#tc-kim-loai)" opacity="0.9" />
            <path d="M748 46 Q790 26 798 6 Q772 18 732 32 Z M748 174 Q790 194 798 214 Q772 202 732 188 Z" fill="url(#tc-kim-loai)" opacity="0.9" />
            <!-- Thân khung kim loại ngoài -->
            <path d="M58 22 L742 22 L782 64 L782 156 L742 198 L58 198 L18 156 L18 64 Z" fill="url(#tc-kim-loai)" stroke="#ffffff" stroke-width="2" />
            <!-- Lòng khung tráng men tối -->
            <path d="M66 32 L734 32 L768 68 L768 152 L734 188 L66 188 L32 152 L32 68 Z" fill="url(#tc-nen-bang)" stroke="var(--tc-b)" stroke-width="2.5" />
            <!-- Đường chỉ vàng nội viền -->
            <path d="M76 42 H724 M76 178 H724" fill="none" stroke="var(--tc-a)" stroke-opacity="0.55" stroke-width="1.5" />
            <!-- Luồng sáng năng lượng chạy quanh viền -->
            <path class="tc-duong-nang-luong" d="M58 22 H742 L782 64 V156 L742 198 H58 L18 156 V64 Z" fill="none" stroke="#ffffff" stroke-width="3" />
          </svg>

          <div class="tc-ruy-bang-tren" id="tc-ruy-bang-tren">✨ CHÚC MỪNG THÀNH VIÊN THĂNG CẤP TIM ĐỘI ✨</div>
          <img class="tc-ngoc-goc trai" src="${ANH_DUNG_CHUNG.gem}" alt="" />
          <img class="tc-ngoc-goc phai" src="${ANH_DUNG_CHUNG.gem}" alt="" />

          <div class="tc-than-bang">
            <div class="tc-cum-avatar">
              <img class="tc-avt-anh" id="tc-avt-anh" src="/vao-phong/avt-mau.png" alt="" />
              <img class="tc-avt-vong" id="tc-avt-vong" src="/likeboard/top-frames/layers/top-1/ring.png" alt="" />
              <img class="tc-avt-de" id="tc-avt-de" src="/likeboard/top-frames/layers/top-1/crest.png" alt="" />
              <!-- Ảnh nhỏ chủ phòng LIVE dưới ảnh người lên cấp (24-10-2026) -->
              <img class="tc-avt-chu" id="tc-avt-chu" alt="" hidden />
            </div>

            <div class="tc-cot-thong-tin">
              <div class="tc-hang-ten">
                <b class="tc-ten-thanh-vien" id="tc-ten-thanh-vien">Ngọc Ánh</b>
                <span class="tc-nhan-doi" id="tc-nhan-doi">
                  <img src="${ANH_DUNG_CHUNG.heartMe}" alt="" />
                  <span id="tc-ten-doi">Tim Đội GumballZ</span>
                </span>
              </div>

              <div class="tc-hang-chuyen-cap">
                <span class="tc-chip-cap cu">
                  <img id="tc-icon-cu" src="/vao-phong/tim-doi/tim-bac-1.png" alt="" />
                  <span id="tc-chu-cap-cu">Cấp 9</span>
                </span>
                <span class="tc-mui-ten-cap">➔</span>
                <span class="tc-chip-cap moi">
                  <img id="tc-icon-moi" src="/vao-phong/tim-doi/tim-bac-2.png" alt="" />
                  <span id="tc-chu-cap-moi">Cấp 10</span>
                </span>
                <span class="tc-danh-hieu-bac" id="tc-danh-hieu-bac">· Chiến Binh Cánh Vàng</span>
              </div>

              <div class="tc-thanh-tien-do-vung">
                <div class="tc-tien-do-nhan">
                  <span id="tc-mo-ta-diem">Điểm thân mật Tim Đội đạt mốc thăng cấp!</span>
                  <b id="tc-so-phan-tram">68%</b>
                </div>
                <div class="tc-thanh-ray" id="tc-thanh-ray" style="--tc-pt: 18%">
                  <div class="tc-thanh-day"></div>
                  <img class="tc-con-tro-tim" src="${ANH_DUNG_CHUNG.heartMe}" alt="" />
                </div>
              </div>
            </div>
          </div>

          <!-- Thân băng rôn riêng của màn Gia nhập Tim Đội lần đầu (Lv.0 ➔ Lv.1) -->
          <div class="tc-than-gia-nhap">
            <div class="tc-gn-dong-nguoi">
              <img class="tc-gn-avt-nho" id="tc-gn-avt" src="/vao-phong/tim-doi/avt-nguoi-gui.png" alt="" />
              <b class="tc-gn-ten-nguoi" id="tc-gn-ten">Ngọc Ánh</b>
              <span class="tc-gn-huy-hieu-lv1"><img src="${ANH_DUNG_CHUNG.heartMe}" alt="" />TIM ĐỘI CẤP 1</span>
            </div>
            <div class="tc-gn-khau-hieu">Đã trở thành thành viên đội của</div>
            <div class="tc-gn-khung-chu-phong">
              <img class="tc-gn-avt-chu-nho" id="tc-gn-avt-chu" src="/vao-phong/tim-doi/avt-chu-mac-dinh.svg" alt="" />
              <img class="tc-gn-icon-vm" src="${ANH_DUNG_CHUNG.crown}" alt="" />
              <b class="tc-gn-ten-chu-phong" id="tc-gn-ten-chu">GumballZ</b>
              <img class="tc-gn-icon-vm" src="${ANH_DUNG_CHUNG.crown}" alt="" />
            </div>
          </div>

          <div class="tc-vet-quet-bang"></div>
        </div>
      </div>
      <canvas class="tc-canvas tc-canvas-truoc" id="tc-canvas-truoc"></canvas>
    `;
    document.body.appendChild(sanKhau);
    apViTri();
    canvasSau = sanKhau.querySelector("#tc-canvas-sau");
    canvasTruoc = sanKhau.querySelector("#tc-canvas-truoc");
    return sanKhau;
  }

  // ---------- Hệ thống Hạt & Pháo Hoa Tim 60fps trên 2 lớp Canvas ----------
  function veTraiTimPath(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y + r * 0.32);
    ctx.bezierCurveTo(x, y - r * 0.25, x - r, y - r * 0.25, x - r, y + r * 0.28);
    ctx.bezierCurveTo(x - r, y + r * 0.72, x, y + r * 0.96, x, y + r * 1.18);
    ctx.bezierCurveTo(x, y + r * 0.96, x + r, y + r * 0.72, x + r, y + r * 0.28);
    ctx.bezierCurveTo(x + r, y - r * 0.25, x, y - r * 0.25, x, y + r * 0.32);
    ctx.closePath();
  }

  async function chayCanvasHieuUng(thongTin, dotPhaBac, kiemTraConSong) {
    cancelAnimationFrame(rafId);
    const [imgHeart, imgHeartMe, imgStar, imgGlint, imgTimMoi] = await Promise.all([
      napAnh(ANH_DUNG_CHUNG.heart3d),
      napAnh(ANH_DUNG_CHUNG.heartMe),
      napAnh(ANH_DUNG_CHUNG.star),
      napAnh(ANH_DUNG_CHUNG.glint),
      napAnh(thongTin.urlTimMoi),
    ]);
    if (!kiemTraConSong()) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth || 1080;
    const H = window.innerHeight || 1920;
    for (const c of [canvasSau, canvasTruoc]) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    const ctxSau = canvasSau.getContext("2d");
    const ctxTruoc = canvasTruoc.getContext("2d");
    ctxSau.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctxTruoc.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Lấy tâm thực tế của Huy hiệu Trái Tim trên màn hình
    const timEl = sanKhau.querySelector(".tc-loi-tim");
    const layTamTim = () => {
      const r = timEl.getBoundingClientRect();
      if (r.width > 0) return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
      return { x: W * 0.5, y: H * 0.42, w: Math.min(W, H) * 0.22 };
    };

    // Mốc nổ: 880ms thăng cấp thường · 1520ms màn Gia nhập (2 avatar hợp nhất)
    const gn = Boolean(thongTin.giaNhap);
    const T = Number(thongTin.tNo) || 880;
    const elBayTrai = sanKhau.querySelector(".tc-avt-bay.trai .tc-avt-bay-anh");
    const elBayPhai = sanKhau.querySelector(".tc-avt-bay.phai .tc-avt-bay-anh");
    // Vệt sao chổi hồng (người gửi) & vàng (chủ phòng) bám theo 2 avatar đang bay
    const vetSao = [];
    const tamEl = (el) => {
      const r = el?.getBoundingClientRect();
      return r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width } : null;
    };

    // 1. Hạt năng lượng Heart Me xoáy tụ vào Lõi Tim (0 -> 900ms)
    const hatNap = Array.from({ length: 34 }, (_, i) => {
      const goc = (i / 34) * Math.PI * 2 + Math.random() * 0.3;
      const banKinh = Math.min(W, H) * (0.32 + Math.random() * 0.28);
      return {
        goc,
        banKinh,
        tocDoGoc: (i % 2 === 0 ? 1 : -1) * (2.6 + Math.random() * 1.8),
        tre: Math.random() * 0.28,
        co: 14 + Math.random() * 18,
        loai: i % 3 === 0 ? "heartMe" : i % 2 === 0 ? "heart" : "star",
      };
    });

    // 2. Mảnh pha lê vỡ & Tia nổ (nổ lúc t = 900ms)
    const manhVo = [];
    // 3. Hạt Trái Tim 3D, Lông vũ ánh kim & Pháo hoa hình Trái Tim sau khi nổ
    const hatBay = [];
    const phaoHoa = [];
    let daNo = false;

    function kichHoatNo(tam) {
      daNo = true;
      // Mảnh pha lê & hạt tim văng từ tâm
      const soManh = dotPhaBac ? 42 : 26;
      for (let i = 0; i < soManh; i++) {
        const a = (i / soManh) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
        const spd = (3.2 + Math.random() * 8.5) * (tam.w / 140);
        manhVo.push({
          x: tam.x,
          y: tam.y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 1.4,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.18,
          co: (10 + Math.random() * 20) * (tam.w / 150),
          life: 1,
          decay: 0.014 + Math.random() * 0.012,
          loai: i % 4 === 0 ? "timMoi" : i % 2 === 0 ? "heart" : "shard",
        });
      }

      // Sinh luồng Trái Tim 3D bay bổng khắp khung hình
      const tongHat = thongTin.soHatTim || 40;
      for (let i = 0; i < tongHat; i++) {
        hatBay.push({
          x: tam.x + (Math.random() - 0.5) * tam.w * 3.4,
          y: tam.y + (Math.random() - 0.2) * tam.w * 1.8,
          vx: (Math.random() - 0.5) * 2.2,
          vy: -(1.2 + Math.random() * 3.2),
          co: (12 + Math.random() * 24) * (tam.w / 150),
          alpha: 0.95,
          tre: Math.random() * 1800,
          pha: Math.random() * Math.PI * 2,
          loai: i % 5 === 0 ? "heartMe" : i % 3 === 0 ? "star" : "heart",
        });
      }

      // Pháo hoa nở thành hình Trái Tim trên bầu trời
      const soPhao = thongTin.soPhaoHoa || 4;
      for (let p = 0; p < soPhao; p++) {
        const px = tam.x + (p % 2 === 0 ? -1 : 1) * (0.28 + (p >> 1) * 0.18) * tam.w * 2.1;
        const py = tam.y - tam.w * (0.35 + (p % 3) * 0.32);
        const batDau = T + 100 + p * 360;
        const hatPhao = [];
        const N = 28;
        for (let k = 0; k < N; k++) {
          const t = (k / N) * Math.PI * 2;
          // Phương trình tham số hình trái tim chuẩn
          const hx = 16 * Math.pow(Math.sin(t), 3);
          const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
          const scale = (0.14 + Math.random() * 0.03) * (tam.w / 140);
          hatPhao.push({
            x: px,
            y: py,
            vx: hx * scale,
            vy: hy * scale,
            alpha: 1,
          });
        }
        phaoHoa.push({ batDau, daNo: false, px, py, hatPhao });
      }

      // Gia nhập: 2 vòng Trái Tim khổng lồ (hồng + vàng) bung ra từ điểm hợp nhất
      if (gn) {
        [["#ff3b79", 0.36], ["#ffd859", 0.26]].forEach(([mau, sc], v) => {
          const hatPhao = [];
          const N = 46;
          for (let k = 0; k < N; k++) {
            const t = (k / N) * Math.PI * 2;
            const hx = 16 * Math.pow(Math.sin(t), 3);
            const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
            const scale = sc * (tam.w / 140);
            hatPhao.push({ x: tam.x, y: tam.y, vx: hx * scale, vy: hy * scale, alpha: 1 });
          }
          phaoHoa.push({ batDau: T + v * 120, daNo: false, px: tam.x, py: tam.y, hatPhao, mau });
        });
      }
    }

    const t0 = performance.now();
    function veKhung(now) {
      if (!kiemTraConSong()) return;
      const dt = now - t0;
      ctxSau.clearRect(0, 0, W, H);
      ctxTruoc.clearRect(0, 0, W, H);
      const tam = layTamTim();

      // Cột sáng Thần Quang (God Pillar) phía sau khi đột phá
      if (dt >= T - 60 && dt <= T + 4520) {
        const fade = dt < T + 220 ? (dt - (T - 60)) / 280 : dt > T + 3820 ? Math.max(0, 1 - (dt - (T + 3820)) / 700) : 1;
        ctxSau.save();
        const grad = ctxSau.createLinearGradient(tam.x, 0, tam.x, H);
        grad.addColorStop(0, "transparent");
        grad.addColorStop(0.25, thongTin.mauTia + "33");
        grad.addColorStop(0.5, thongTin.mauChinh + "66");
        grad.addColorStop(0.75, thongTin.mauTia + "22");
        grad.addColorStop(1, "transparent");
        ctxSau.globalAlpha = fade * (dotPhaBac ? 0.85 : 0.55);
        ctxSau.fillStyle = grad;
        const rw = tam.w * (1.35 + 0.15 * Math.sin(dt * 0.006));
        ctxSau.fillRect(tam.x - rw / 2, 0, rw, H);
        ctxSau.restore();
      }

      // Pha 1: Hạt năng lượng xoáy tụ vào Lõi Tim (0 -> T)
      if (dt < T + 40) {
        const p = Math.min(1, dt / T);
        for (const h of hatNap) {
          const hp = Math.max(0, Math.min(1, (p - h.tre) / (1 - h.tre)));
          if (hp <= 0) continue;
          const ease = 1 - Math.pow(1 - hp, 2.6);
          const r = h.banKinh * (1 - ease);
          const a = h.goc + ease * h.tocDoGoc;
          const x = tam.x + Math.cos(a) * r;
          const y = tam.y + Math.sin(a) * r * 0.78;
          const sz = h.co * (0.45 + 0.65 * (1 - ease));

          ctxTruoc.save();
          ctxTruoc.globalAlpha = Math.sin(hp * Math.PI);
          const img = h.loai === "heartMe" ? imgHeartMe : h.loai === "star" ? imgStar : imgHeart;
          if (img) {
            ctxTruoc.drawImage(img, x - sz / 2, y - sz / 2, sz, sz);
          } else {
            ctxTruoc.fillStyle = thongTin.mauChinh;
            veTraiTimPath(ctxTruoc, x, y - sz * 0.4, sz * 0.5);
            ctxTruoc.fill();
          }
          ctxTruoc.restore();
        }
      }

      // Gia nhập: sinh vệt sao chổi bám theo 2 avatar đang bay (hồng trái, vàng phải)
      if (gn && dt < T) {
        for (const [el, mau] of [[elBayTrai, "#ff3b79"], [elBayPhai, "#ffd859"]]) {
          const c = tamEl(el);
          if (!c) continue;
          for (let k = 0; k < 3; k++) {
            const a = Math.random() * Math.PI * 2;
            const v = Math.random() * 1.6;
            vetSao.push({
              x: c.x + Math.cos(a) * c.w * 0.32,
              y: c.y + Math.sin(a) * c.w * 0.32,
              vx: Math.cos(a) * v,
              vy: Math.sin(a) * v + 0.25,
              co: c.w * (0.05 + Math.random() * 0.07),
              life: 1,
              mau,
              tim: Math.random() < 0.18,
            });
          }
        }
      }
      // Vẽ vệt sao chổi (cộng sáng)
      if (vetSao.length) {
        ctxTruoc.save();
        ctxTruoc.globalCompositeOperation = "lighter";
        for (let i = vetSao.length - 1; i >= 0; i--) {
          const s = vetSao[i];
          s.x += s.vx;
          s.y += s.vy;
          s.life -= 0.032;
          if (s.life <= 0) {
            vetSao.splice(i, 1);
            continue;
          }
          ctxTruoc.globalAlpha = s.life;
          if (s.tim && imgHeartMe) {
            ctxTruoc.drawImage(imgHeartMe, s.x - s.co, s.y - s.co, s.co * 2, s.co * 2);
          } else {
            const g = ctxTruoc.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.co);
            g.addColorStop(0, "#ffffff");
            g.addColorStop(0.35, s.mau);
            g.addColorStop(1, "transparent");
            ctxTruoc.fillStyle = g;
            ctxTruoc.beginPath();
            ctxTruoc.arc(s.x, s.y, s.co, 0, Math.PI * 2);
            ctxTruoc.fill();
          }
        }
        ctxTruoc.restore();
      }

      // Kích hoạt vụ nổ Đột Phá / Hợp nhất ở mốc T
      if (dt >= T && !daNo) {
        kichHoatNo(tam);
      }

      // Chớp sáng Prism Flash ngay khoảnh khắc nổ (T -> T + 340ms)
      if (dt >= T && dt <= T + 340) {
        const fp = 1 - (dt - T) / 340;
        ctxTruoc.save();
        const rg = ctxTruoc.createRadialGradient(tam.x, tam.y, 4, tam.x, tam.y, tam.w * 2.2);
        rg.addColorStop(0, `rgba(255,255,255,${(fp * 0.92).toFixed(3)})`);
        rg.addColorStop(0.35, thongTin.mauTia + "88");
        rg.addColorStop(1, "transparent");
        ctxTruoc.fillStyle = rg;
        ctxTruoc.beginPath();
        ctxTruoc.arc(tam.x, tam.y, tam.w * 2.2, 0, Math.PI * 2);
        ctxTruoc.fill();
        ctxTruoc.restore();
      }

      // Vẽ mảnh pha lê & hạt tim bung nổ
      for (const m of manhVo) {
        if (m.life <= 0) continue;
        m.x += m.vx;
        m.y += m.vy;
        m.vx *= 0.96;
        m.vy = m.vy * 0.96 + 0.14;
        m.rot += m.vrot;
        m.life -= m.decay;
        if (m.life <= 0) continue;

        ctxTruoc.save();
        ctxTruoc.globalAlpha = Math.max(0, m.life);
        ctxTruoc.translate(m.x, m.y);
        ctxTruoc.rotate(m.rot);
        if (m.loai === "timMoi" && imgTimMoi) {
          ctxTruoc.drawImage(imgTimMoi, -m.co / 2, -m.co / 2, m.co, m.co);
        } else if (m.loai === "heart" && imgHeart) {
          ctxTruoc.drawImage(imgHeart, -m.co / 2, -m.co / 2, m.co, m.co);
        } else {
          // Mảnh pha lê kim cương lấp lánh
          ctxTruoc.fillStyle = m.life > 0.5 ? "#ffffff" : thongTin.mauChinh;
          ctxTruoc.beginPath();
          ctxTruoc.moveTo(0, -m.co * 0.55);
          ctxTruoc.lineTo(m.co * 0.38, 0);
          ctxTruoc.lineTo(0, m.co * 0.55);
          ctxTruoc.lineTo(-m.co * 0.38, 0);
          ctxTruoc.closePath();
          ctxTruoc.fill();
        }
        ctxTruoc.restore();
      }

      // Vẽ Pháo hoa nở hình Trái Tim trên nền trời (canvasSau)
      for (const ph of phaoHoa) {
        if (dt < ph.batDau) continue;
        const tuoi = dt - ph.batDau;
        if (tuoi > 1650) continue;
        const p = tuoi / 1650;
        for (const hp of ph.hatPhao) {
          hp.x += hp.vx;
          hp.y += hp.vy;
          hp.vx *= 0.955;
          hp.vy = hp.vy * 0.955 + 0.035;
          ctxSau.save();
          ctxSau.globalAlpha = Math.max(0, 1 - p);
          if (imgGlint && p < 0.45) {
            ctxSau.drawImage(imgGlint, hp.x - 10, hp.y - 10, 20, 20);
          }
          ctxSau.fillStyle = p < 0.3 ? "#ffffff" : ph.mau || thongTin.mauChinh;
          ctxSau.shadowColor = ph.mau || thongTin.mauChinh;
          ctxSau.shadowBlur = 8;
          veTraiTimPath(ctxSau, hp.x, hp.y - 4, 5.5 * (1 - p * 0.4));
          ctxSau.fill();
          ctxSau.restore();
        }
      }

      // Vẽ các Trái Tim 3D & Sao bay bổng sau khi đột phá
      if (dt > T + 40) {
        for (const hb of hatBay) {
          if (dt - (T + 40) < hb.tre) continue;
          hb.x += hb.vx + Math.sin(dt * 0.004 + hb.pha) * 0.45;
          hb.y += hb.vy;
          hb.alpha -= 0.0048;
          if (hb.alpha <= 0) continue;

          ctxTruoc.save();
          ctxTruoc.globalAlpha = Math.max(0, Math.min(1, hb.alpha));
          const img = hb.loai === "heartMe" ? imgHeartMe : hb.loai === "star" ? imgStar : imgHeart;
          if (img) {
            ctxTruoc.drawImage(img, hb.x - hb.co / 2, hb.y - hb.co / 2, hb.co, hb.co);
          }
          ctxTruoc.restore();
        }
      }

      if (dt < T + 4920) {
        rafId = requestAnimationFrame(veKhung);
      }
    }

    rafId = requestAnimationFrame(veKhung);
  }

  const ngu = (ms) => new Promise((r) => setTimeout(r, ms));

  // Tạm ẩn mẫu tĩnh của khung Vào phòng trong lúc diễn hiệu ứng Thăng cấp Tim Đội
  // để khung xem trước (#preview-vp) không bị hai lớp chồng lên nhau.
  const ID_TAM_AN = ["vp-khung", "vp-top", "vp-gioi-khung", "vp-gioi-video"];
  function tamAnKhungTinh(an) {
    for (const id of ID_TAM_AN) {
      const el = document.getElementById(id);
      if (!el) continue;
      if (an) {
        // Đã ẩn bởi lượt trước (bị cắt ngang chưa kịp trả): giữ giá trị GỐC,
        // đừng ghi đè bằng "hidden" — không thì khung tên ẩn luôn tới khi nạp lại.
        if (!("tcAn" in el.dataset)) el.dataset.tcAn = el.style.visibility || "";
        el.style.visibility = "hidden";
      } else if ("tcAn" in el.dataset) {
        el.style.visibility = el.dataset.tcAn;
        delete el.dataset.tcAn;
      }
    }
  }

  // ---------- Chỗ + cỡ riêng của băng rôn (24-10-2026) ----------
  // { x, cach, co } từ config.thangCap; giá trị null = đi theo khung tên Vào
  // phòng (biến --x / --cach / --co đặt ở :root bởi vao-phong.js).
  let viTriCfg = null;
  function apViTri() {
    if (!sanKhau) return;
    const v = viTriCfg || {};
    const dat = (bien, gt) => (gt == null || gt === "" ? sanKhau.style.removeProperty(bien) : sanKhau.style.setProperty(bien, gt));
    dat("--x", v.x == null ? null : `${v.x}%`);
    dat("--cach", v.cach == null ? null : `${v.cach}%`);
    dat("--co", v.co == null ? null : String(v.co));
  }
  function datViTri(v) {
    viTriCfg = v || null;
    apViTri();
  }
  const khungChinh = () => (sanKhau && !sanKhau.hidden ? sanKhau.querySelector(".tc-cum-chinh") : null);

  // Chữ + ảnh của một lượt lên băng rôn; trả các số đo cho phần diễn.
  function datNoiDung(luot) {
    // Thả tim đội đầu tiên (chưa có cấp ➔ Lv.1): màn "Gia nhập" kết hợp 2 avatar.
    const giaNhap =
      luot.giaNhap === true ||
      Number(luot.capMoi ?? luot.capTimDoi) === 1 ||
      (luot.capCu != null && luot.capCu !== "" && Number(luot.capCu) <= 0);
    const capMoi = giaNhap ? 1 : Math.max(2, Math.min(100, Math.floor(Number(luot.capMoi ?? luot.capTimDoi ?? 20))));
    const capCu = giaNhap ? 0 : Math.max(1, Math.min(capMoi - 1, Math.floor(Number(luot.capCu ?? capMoi - 1))));
    const bacCu = bacTimDoi(Math.max(1, capCu));
    const bacMoi = bacTimDoi(capMoi);
    const dotPhaBac = giaNhap || bacMoi > bacCu;
    const ttCu = THONG_TIN_BAC[bacCu] || THONG_TIN_BAC[1];
    const ttMoi = giaNhap
      ? { ...THONG_TIN_BAC[1], ten: "Tân Binh Tim Ấm", soPhaoHoa: 7, soHatTim: 80 }
      : THONG_TIN_BAC[bacMoi] || THONG_TIN_BAC[2];

    const urlTimCu = anhTimBac(bacCu);
    // Gia nhập: Trái Tim Đội 3D hồng ngọc – vàng (bậc 3) cho màn hợp nhất thật hoành tráng.
    // 24-10-2026 (chủ): hợp nhất xong thành trái tim TÂN BINH TIM ẤM (bậc 1) — đúng
    // huy hiệu cấp 1 người mới gia nhập nhận được.
    const urlTimMoi = giaNhap ? anhTimBac(1) : anhTimBac(bacMoi);

    const $ = (sel) => sanKhau.querySelector(sel);
    if (giaNhap) sanKhau.dataset.cheDo = "gia-nhap";
    else delete sanKhau.dataset.cheDo;
    $("#tc-ten-thanh-vien").textContent = String(luot.ten || luot.nguoi || "Ngọc Ánh").trim().slice(0, 50) || "Ngọc Ánh";
    $("#tc-ten-doi").textContent = String(luot.tenDoi || "Tim Đội GumballZ").trim().slice(0, 40);
    $("#tc-avt-anh").src = luot.avatar || "/vao-phong/avt-mau.png";
    const chu = $("#tc-avt-chu");
    chu.hidden = !luot.chuPhong;
    if (luot.chuPhong) ganAnhChu(chu, luot.chuPhong);

    // Khung Avatar 3D theo bậc
    const rankKhung = ttMoi.khungTop || 1;
    $("#tc-avt-vong").src = `/likeboard/top-frames/layers/top-${rankKhung}/ring.png`;
    $("#tc-avt-de").src = `/likeboard/top-frames/layers/top-${rankKhung}/crest.png`;

    // Cấp Cũ -> Cấp Mới
    $("#tc-so-cu").textContent = String(capCu);
    $("#tc-so-moi").textContent = String(capMoi);
    $("#tc-icon-cu").src = urlTimCu;
    $("#tc-icon-moi").src = urlTimMoi;
    $("#tc-chu-cap-cu").textContent = `Cấp ${capCu}`;
    $("#tc-chu-cap-moi").textContent = `Cấp ${capMoi}`;
    $("#tc-danh-hieu-bac").textContent = `· ${ttMoi.ten}`;

    // Nhãn đột phá trên đỉnh và góc
    $("#tc-ruy-bang-tren").textContent = dotPhaBac
      ? `👑 ĐỘT PHÁ BẬC ${bacMoi} · ${ttMoi.ten.toUpperCase()} 👑`
      : `✨ ${ttMoi.nhan} ✨`;
    $("#tc-nhan-levelup").textContent = dotPhaBac ? `ĐỘT PHÁ BẬC ${bacMoi}!` : `LEVEL UP!`;

    // Điểm thật hiếm khi có (TikTok gần như không gửi fansScore) — không có thì
    // không bịa số, ghi lời chúc theo cấp.
    const diem = Number(luot.diemTimDoi || luot.diem) || 0;
    $("#tc-mo-ta-diem").textContent = dotPhaBac
      ? `Tiến hoá huy hiệu: ${ttCu.ten} ➔ ${ttMoi.ten}!`
      : diem
        ? `Điểm thân mật Tim Đội: ${new Intl.NumberFormat("vi-VN").format(diem)} điểm`
        : `Chúc mừng đạt Cấp ${capMoi} Tim Đội!`;

    if (giaNhap) {
      const tenNguoi = String(luot.ten || luot.nguoi || "Ngọc Ánh").trim().slice(0, 50) || "Ngọc Ánh";
      // Ảnh người gửi: lượt thử không có ảnh thật thì dùng ảnh mẫu riêng để
      // hai avatar trái / phải không trùng nhau.
      const avtNguoi = !luot.avatar || /\/vao-phong\/avt-mau\.png$/.test(luot.avatar) ? "/vao-phong/tim-doi/avt-nguoi-gui.png" : luot.avatar;
      const avtChu = luot.avatarChuPhong || luot.chuPhong || ANH_CHU_MAC_DINH;
      // Tên chủ phòng: ưu tiên tên thật; không có thì rút từ tên tim đội ("Tim Đội X" ➔ "X").
      const tuDoi = String(luot.tenDoi || "").replace(/^\s*tim\s*đội\s*/i, "").trim();
      const tenChu = String(luot.tenChuPhong || tuDoi || "GumballZ").trim().replace(/^@+/, "").slice(0, 40);
      $("#tc-bay-anh-trai").src = avtNguoi;
      ganAnhChu($("#tc-bay-anh-phai"), avtChu);
      $("#tc-bay-nhan-trai").textContent = tenNguoi;
      $("#tc-bay-nhan-phai").textContent = `👑 ${tenChu}`;
      $("#tc-tim-avt-trai").src = avtNguoi;
      ganAnhChu($("#tc-tim-avt-phai"), avtChu);
      $("#tc-gn-avt").src = avtNguoi;
      $("#tc-gn-ten").textContent = tenNguoi;
      ganAnhChu($("#tc-gn-avt-chu"), avtChu);
      $("#tc-gn-ten-chu").textContent = tenChu;
      $("#tc-so-cu").textContent = "0";
      $("#tc-so-moi").textContent = "1";
      $("#tc-ruy-bang-tren").textContent = "💖 CHÀO MỪNG THÀNH VIÊN MỚI GIA NHẬP TIM ĐỘI 💖";
      $("#tc-nhan-levelup").textContent = "GIA NHẬP ĐỘI!";
    }
    return { giaNhap, capCu, capMoi, bacCu, bacMoi, dotPhaBac, ttCu, ttMoi, urlTimCu, urlTimMoi };
  }

  // Mẫu tĩnh (24-10-2026): băng rôn đứng yên ở trạng thái cuối để kéo chỉnh chỗ
  // và cỡ trên khung xem trước. Không hạt, không tiếng. boMau() để cất.
  async function mau(luot = {}) {
    taoSanKhau();
    // Một lượt thật / thử bắt đầu trong lúc mẫu đang nạp ảnh thì mẫu nhường.
    if (dangDienThat) return;
    const lan = ++theHe;
    cancelAnimationFrame(rafId);
    const d = datNoiDung(luot);
    await napAnh(d.urlTimMoi);
    if (lan !== theHe || dangDienThat) return;
    const $ = (sel) => sanKhau.querySelector(sel);
    sanKhau.dataset.bac = String(d.giaNhap ? 1 : d.bacMoi);
    $("#tc-anh-tim-chinh").src = d.urlTimMoi;
    $("#tc-thanh-ray").style.setProperty("--tc-pt", "100%");
    $("#tc-so-phan-tram").textContent = "100%";
    sanKhau.classList.remove("ra", "pha-nap");
    sanKhau.classList.add("hien", "da-dot-pha", "tc-mau");
    sanKhau.hidden = false;
  }
  function boMau() {
    if (!sanKhau?.classList.contains("tc-mau")) return;
    sanKhau.classList.remove("tc-mau", "hien", "da-dot-pha");
    sanKhau.hidden = true;
  }

  // ---------- Diễn 1 lượt Chúc mừng Lên cấp Tim Đội ----------
  let dangDienThat = false;
  async function dienMotLuot(luot) {
    taoSanKhau();
    const lan = ++theHe;
    const conSong = () => lan === theHe;
    dangDienThat = true;
    try {
      return await dienMotLuotTrong(luot, lan, conSong);
    } finally {
      if (lan === theHe) dangDienThat = false;
    }
  }
  async function dienMotLuotTrong(luot, lan, conSong) {
    sanKhau.classList.remove("tc-mau");
    tamAnKhungTinh(true);
    const { giaNhap, bacCu, bacMoi, dotPhaBac, ttMoi, urlTimCu, urlTimMoi } = datNoiDung(luot);
    // Gia nhập (Lv.0 ➔ Lv.1): 2 avatar bay vào hợp nhất mất 1.52s rồi mới nổ.
    const T_NO = giaNhap ? 1520 : 880;
    // Nạp sẵn 2 huy hiệu Bậc Cũ và Bậc Mới (+ 2 avatar của màn gia nhập)
    await Promise.all([
      napAnh(urlTimCu),
      napAnh(urlTimMoi),
      ...(giaNhap ? [napAnh(sanKhau.querySelector("#tc-bay-anh-trai").src), napAnh(sanKhau.querySelector("#tc-bay-anh-phai").src)] : []),
    ]);
    if (!conSong()) return;
    const $ = (sel) => sanKhau.querySelector(sel);

    // Bắt đầu ở trạng thái Bậc Cũ (Pha 1: Nạp năng lượng / 2 avatar bay vào)
    sanKhau.classList.remove("hien", "ra", "pha-nap", "da-dot-pha");
    sanKhau.dataset.bac = String(giaNhap ? 3 : bacCu);
    $("#tc-anh-tim-chinh").src = giaNhap ? urlTimMoi : urlTimCu;
    $("#tc-thanh-ray").style.setProperty("--tc-pt", "22%");
    $("#tc-so-phan-tram").textContent = "68%";
    sanKhau.hidden = false;

    // Ép reflow để CSS animation chạy mới hoàn toàn
    void sanKhau.offsetWidth;
    sanKhau.classList.add("hien", "pha-nap");

    // Chạy thanh tiến độ Heart Me từ 22% -> 100%
    requestAnimationFrame(() => {
      if (!conSong()) return;
      $("#tc-thanh-ray").style.setProperty("--tc-pt", "100%");
    });

    // Đếm nhảy phần trăm 68% -> 100% trong 850ms đầu
    const tStart = performance.now();
    const demPt = () => {
      if (!conSong()) return;
      const p = Math.min(1, (performance.now() - tStart) / 840);
      const val = Math.round(68 + 32 * p);
      $("#tc-so-phan-tram").textContent = p >= 1 ? "100% · THĂNG CẤP!" : `${val}%`;
      if (p < 1) requestAnimationFrame(demPt);
    };
    requestAnimationFrame(demPt);

    // Chạy hệ thống Canvas hạt + âm thanh
    chayCanvasHieuUng({ ...ttMoi, urlTimMoi, giaNhap, tNo: T_NO }, dotPhaBac, conSong);
    phatAmThangCap(bacMoi, dotPhaBac, luot.amThanh !== false, T_NO / 1000);

    // Tới T_NO: ĐỘT PHÁ CẤP ĐỘ / HỢP NHẤT! Đổi sang Huy hiệu 3D Bậc Mới
    await ngu(T_NO);
    if (!conSong()) return;
    // Gia nhập: màn bay lại tông hồng (bậc 3), hợp nhất xong sang tông hổ phách Tân Binh.
    sanKhau.dataset.bac = String(giaNhap ? 1 : bacMoi);
    $("#tc-anh-tim-chinh").src = urlTimMoi;
    sanKhau.classList.remove("pha-nap");
    sanKhau.classList.add("da-dot-pha");

    // Giữ Đại lễ Vinh danh cho người xem chiêm ngưỡng (4.3 giây; gia nhập 5 giây)
    await ngu(giaNhap ? 5000 : 4300);
    if (!conSong()) return;

    // Pha 5: Thu gọn êm ái
    sanKhau.classList.add("ra");
    await ngu(480);
    if (!conSong()) return;
    sanKhau.hidden = true;
    sanKhau.classList.remove("hien", "ra", "da-dot-pha");
    cancelAnimationFrame(rafId);
    tamAnKhungTinh(false);
  }

  async function chayHangDoi() {
    if (dangDien) return;
    dangDien = true;
    while (hangDoi.length > 0) {
      const luot = hangDoi.shift();
      await dienMotLuot(luot);
      await ngu(180);
    }
    dangDien = false;
  }

  // Phát ngay lập tức (dùng khi bấm nút Xem thử trong Admin) hoặc xếp hàng
  function phat(luot = {}, catNgang = true) {
    if (catNgang) {
      hangDoi.length = 0;
      theHe++;
      dangDien = false;
      dienMotLuot(luot);
      return;
    }
    hangDoi.push(luot);
    if (hangDoi.length > 15) hangDoi.shift();
    chayHangDoi();
  }

  function dung() {
    theHe++;
    dangDienThat = false;
    hangDoi.length = 0;
    dangDien = false;
    cancelAnimationFrame(rafId);
    if (sanKhau) {
      sanKhau.hidden = true;
      sanKhau.classList.remove("hien", "ra", "pha-nap", "da-dot-pha");
    }
    tamAnKhungTinh(false);
  }

  // Nghe postMessage từ trang cài đặt (likeboard-admin) và sự kiện自定义
  if (typeof window !== "undefined") {
    window.addEventListener("message", (e) => {
      if (e.origin !== location.origin) return;
      if (e.data?.loai === "gumballz-tc-tim-doi") {
        if (e.data.hanhDong === "dung") dung();
        else phat(e.data.luot || e.data, true);
      }
    });
  }

  // Diễn MỘT lượt do hàng đợi bên ngoài điều khiển (24-10-2026): hàng đợi Vào
  // phòng (vao-phong.js) gọi và chờ promise này xong mới tới lượt sau — nên băng
  // rôn không bao giờ chồng lên hiệu ứng user. Cắt ngang bằng dung().
  function dien(luot = {}) {
    hangDoi.length = 0;
    return dienMotLuot(luot).catch(() => {});
  }

  const api = { phat, dien, dung, mau, boMau, datViTri, khungChinh, bacTimDoi, anhTimBac, THONG_TIN_BAC };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GumballZThangCapTimDoi = api;
})(typeof window !== "undefined" ? window : globalThis);
