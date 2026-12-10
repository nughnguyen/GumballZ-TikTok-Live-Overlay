// Shared left sidebar, injected into every control page. Wraps whatever the
// page already rendered into a content column beside it, so each page keeps
// writing plain HTML. It also pulls in the shared stylesheet, so theme.css is
// reachable from every page with a sidebar without editing each <head>.
//
// Laid out like TikTok's own web sidebar: brand mark and wordmark on top, then
// wide icon+label rows with real breathing room, then the one red call to
// action, a rule, and a live-status block below it. The rows are horizontal
// rather than the old stacked icon-over-caption because at this width the label
// is readable at a glance, which is the whole point of a nav.
// Chuyển sang Bảng điều khiển. Từ 28-09-2026 đây không còn là "mở thêm một
// cửa sổ" nữa: cả cửa sổ chính đổi sang chế độ điều khiển, phần thiết lập ẩn
// hẳn, và trên bảng có nút "Chuyển sang Bảng Thiết Lập" để về lại đúng trang
// này (xem chuyenSangDieuKhien trong electron/main.js). Để ngoài IIFE vì trang
// /deck cũng gọi tới.
window.openControlPanel = async function () {
  // Trong app: nhờ tiến trình chính lo. Nó giữ đúng MỘT cửa sổ Bảng điều khiển,
  // biết bung nó ra khi đang thu nhỏ và kéo lên trước khi đang nằm dưới.
  //
  // Đường window.open() bên dưới không làm được việc đó: mỗi lần gọi là app
  // dựng một cửa sổ mới, còn tham chiếu `__controlPanel` thì mất sạch mỗi lần
  // chuyển trang — thanh bên chuyển trang bằng thẻ <a> thật. Đó đúng là lý do
  // bấm vào chữ "Bảng điều khiển" lúc bảng đang nằm dưới thì không thấy gì.
  if (/Electron/i.test(navigator.userAgent)) {
    const xong = await fetch("/api/cua-so/bang-dieu-khien", { method: "POST" })
      .then((r) => r.ok)
      .catch(() => false);
    if (xong) return null;
    // Không xong thì rơi xuống đường cũ — thà mở thừa một cửa sổ còn hơn bấm
    // vào không ra gì.
  }

  // Ngoài app (mở trang quản trị bằng trình duyệt): đổi ngay tab này sang
  // bảng, nhớ trang đang đứng để nút "Chuyển sang Bảng Thiết Lập" quay về.
  try {
    sessionStorage.setItem("gumballz-trang-thiet-lap", location.href);
  } catch {
    /* không nhớ được thì bảng về /admin/ */
  }
  location.href = "/deck/pad.html?cheDo=app";
  return null;
};

(function () {
  const NAV_ITEMS = [
    // Thiết lập nhanh: không còn là mục cố định — xem #nav-tln bên dưới (27-11-2026).
    // "Trò chơi Tự Động" (04-10-2026, theo yêu cầu chủ — trước là "Kết nối tự
    // động"): trang cũ thành dòng con "Phát Video Tự Động", thêm "Vòng quay may
    // mắn". Dòng con có `href` là một TRANG riêng (khác dòng con theo #mục của
    // Lớp phủ màn hình); `khop` là mọi trang làm mục lớn sáng lên.
    {
      href: "/admin",
      icon: "live-connect",
      label: "Trò chơi Tự Động",
      khop: ["/admin", "/tro-choi-admin"],
      // Vòng quay may mắn đã dời sang "Tính năng nâng cao" (04-10-2026).
      // Hiệu ứng vào phòng (08-10-2026) nằm ở "Tính năng nâng cao".
      // Trò chơi đếm giờ (18-11-2026): trang riêng, mỗi trò một URL OBS trochoi.live?id=…
      con: [
        { href: "/admin", icon: "auto-effects", label: "Phát Video Tự Động" },
        { href: "/tro-choi-admin", emoji: "⏱️", label: "Trò chơi đếm giờ", moi: true },
      ],
    },
    { href: "/deck", icon: "stream-deck", label: "Stream Deck" },
    // Chùa Công Đức (04-11-2026, lần 4 — chủ): về làm dòng con của Donate ("Trò chơi nâng cấp"), vẫn URL OBS riêng chua.live.
    {
      href: "/donate-admin",
      icon: "gift-board",
      label: "Donate",
      moi: true,
      khop: ["/donate-admin", "/chua-admin"],
      con: [
        { href: "/donate-admin", icon: "gift-board", label: "Trang Donate" },
        { href: "/chua-admin", emoji: "🪷", label: "Trò chơi nâng cấp", moi: true },
      ],
    },
    {
      href: "/likeboard-admin",
      icon: "overlay",
      // "Tính năng nâng cao" (04-10-2026 — trước là "Lớp phủ màn hình"): mọi
      // khối trên cùng một URL lớp phủ, kể cả Vòng quay may mắn.
      label: "Tính năng nâng cao",
      // Dòng con gom theo URL OBS (08-10-2026, theo yêu cầu chủ): nhìn là biết
      // mục nào dùng CHUNG một URL (một Browser Source) và mục nào URL riêng.
      nhomUrl: { lopphu: "URL lớp Phủ", vaophong: "URL User và Tim đội" },
      // Các khối của lớp phủ, hiện thành dòng con khi đang ở trang này.
      con: [
        { muc: "likeboard", icon: "like-ranking", label: "BXH thả tim", url: "lopphu" },
        { muc: "qua", icon: "gift-board", label: "Bảng quà tặng", url: "lopphu" },
        // moi: nhãn NEW xanh lá (04-10-2026, theo yêu cầu chủ).
        { muc: "hu", icon: "gift-catalog", label: "Hủ quà", moi: true, url: "lopphu" },
        { muc: "vongquay", icon: "lucky-wheel", label: "Vòng quay may mắn", moi: true, url: "lopphu" },
        // Khung vinh danh (28-10-2026, chủ): một khối của URL lớp Phủ.
        { muc: "vinhdanh", icon: "like-ranking", label: "Khung vinh danh", moi: true, url: "lopphu" },
        // Live Fest (21-11-2026, chủ): cột icon quà + phiếu của sự kiện TikTok Live Fest.
        { muc: "livefest", icon: "gift-board", label: "Live Fest", moi: true, url: "lopphu" },
        { muc: "vaophong", icon: "account", label: "User & Tim đội", moi: true, url: "vaophong" },
      ],
    },
    // GumballZ Studio: mở cửa sổ Studio riêng (moStudio) thay vì đổi trang
    // chính sang /studio — trang Studio không có thanh bên nên đổi trang là
    // kẹt luôn, không về được (10-12-2026). Cùng mở một cửa sổ Studio với
    // nút #nav-studio ("Video vinh danh") bên dưới, khác nhau chỉ là nhãn.
    { moStudio: true, khop: [], emoji: "🎨", label: "GumballZ Studio", nhan: "" },
  ];

  if (!document.querySelector('link[href^="/shared/theme.css"]')) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/shared/theme.css";
    document.head.appendChild(link);
  }

  const style = document.createElement("style");
  style.textContent = `
    /* Thanh bên đỏ–đen (bản thiết kế 27-09-2026): một khối bo tròn đặt nổi
       trên nền app — logo + chữ GumballZ Live, ô tài khoản TikTok, công tắc hiệu
       ứng, rồi các mục điều hướng mỗi mục một ô icon. Mục đang mở tô đỏ cả
       dòng; nút Bảng điều khiển là nút viền tối ở dưới cùng nhóm. */
    .nav-rail {
      width: 244px;
      flex-shrink: 0;
      margin: 14px 0 14px 14px;
      background: var(--surface-nav);
      border: 1px solid var(--line);
      border-radius: 24px;
      display: flex;
      flex-direction: column;
      padding: 18px 14px 14px;
      overflow-y: auto;
      box-shadow: 0 18px 40px rgba(0, 0, 0, 0.35);
    }

    .nav-brand {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 2px 4px 16px;
    }
    .nav-brand img { width: 52px; height: 44px; object-fit: contain; flex-shrink: 0; }
    .nav-brand-fallback {
      width: 44px; height: 44px; border-radius: 12px;
      background: var(--gumballz-red-gradient, #e8284d);
      display: flex; align-items: center; justify-content: center;
      font-weight: 800; font-size: 13px; color: #fff; flex-shrink: 0;
    }
    .nav-brand-chu { display: flex; flex-direction: column; min-width: 0; }
    .nav-brand-name {
      font-size: 21px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.1;
      color: var(--ink-strong); white-space: nowrap;
    }
    .nav-brand-name b { color: var(--tt-red); font-weight: 800; }
    .nav-brand-phu {
      margin-top: 3px;
      font-size: 9.5px; font-weight: 700; letter-spacing: 0.22em;
      color: var(--ink-muted); white-space: nowrap;
    }

    .nav-item {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 52px;
      padding: 7px 10px 7px 8px;
      margin-bottom: 4px;
      border-radius: 16px;
      font-size: 13px;
      font-weight: 600;
      color: var(--ink-muted);
      text-decoration: none;
      transition: background-color var(--fast) var(--ease), color var(--fast) var(--ease),
                  transform var(--fast) var(--ease), box-shadow var(--normal) var(--ease);
    }
    button.nav-studio {
      width: 100%;
      background: none;
      border: 0;
      font: inherit;
      font-size: 13px;
      font-weight: 600;
      text-align: left;
      cursor: pointer;
    }
    button.nav-studio:disabled { opacity: 0.6; cursor: progress; }
    button.nav-studio { position: relative; }
    .nav-o {
      width: 38px; height: 38px;
      display: inline-flex; align-items: center; justify-content: center;
      flex-shrink: 0;
      border-radius: 12px;
      background: #211f27;
      border: 1px solid #2e2b35;
      transition: background-color var(--fast) var(--ease), border-color var(--fast) var(--ease);
    }
    .nav-item:hover { background: rgba(255,255,255,0.04); color: var(--ink-strong); }
    .nav-item:hover .nav-o { border-color: var(--line-accent, #784254); }
    .nav-item:active { transform: scale(0.985); }
    .nav-item.is-active {
      background: var(--gumballz-red-gradient, #e8284d);
      color: #fff;
      font-weight: 700;
      box-shadow: 0 10px 24px rgba(220, 36, 73, 0.32), inset 0 1px 0 rgba(255,255,255,0.18);
    }
    .nav-item.is-active .nav-o {
      background: rgba(255,255,255,0.16);
      border-color: rgba(255,255,255,0.22);
    }

    /* Nút đổi cả cửa sổ sang Bảng điều khiển (28-09-2026): nút đỏ nổi bật nhất
       cột — đây là việc người ta làm ngay trước khi lên sóng. Khác mục đang
       chọn (cũng đỏ) ở viền sáng, bóng đỏ đậm và vệt sáng chạy ngang. */
    .nav-cta {
      position: relative;
      overflow: hidden;
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 16px 2px 0;
      min-height: 50px;
      padding: 8px 12px;
      border-radius: 16px;
      border: 1px solid rgba(255, 150, 172, 0.55);
      background: var(--gumballz-red-gradient, linear-gradient(135deg, #ff4b6c, #dc2449));
      color: #fff;
      --gumballz-nhan: currentColor;
      font: inherit;
      font-size: 12.5px;
      font-weight: 800;
      line-height: 1.2;
      text-align: left;
      cursor: pointer;
      box-shadow: 0 12px 28px rgba(220, 36, 73, 0.45), 0 0 0 3px rgba(250, 56, 89, 0.12),
                  inset 0 1px 0 rgba(255, 255, 255, 0.25);
      transition: transform var(--fast) var(--ease), box-shadow var(--normal) var(--ease), filter var(--fast) var(--ease);
    }
    .nav-cta::after {
      content: "";
      position: absolute;
      top: 0; bottom: 0; left: -60%;
      width: 40%;
      background: linear-gradient(100deg, transparent, rgba(255, 255, 255, 0.28), transparent);
      transform: skewX(-18deg);
      animation: nav-cta-sang 4.5s var(--ease) infinite;
      pointer-events: none;
    }
    @keyframes nav-cta-sang { 0%, 60% { left: -60%; } 100% { left: 130%; } }
    @media (prefers-reduced-motion: reduce) { .nav-cta::after { animation: none; display: none; } }
    .nav-cta .nav-o {
      width: 34px; height: 34px; border-radius: 11px;
      background: rgba(255, 255, 255, 0.18);
      border-color: rgba(255, 255, 255, 0.28);
    }
    .nav-cta:hover { filter: brightness(1.07); box-shadow: 0 14px 32px rgba(220, 36, 73, 0.55), 0 0 0 3px rgba(250, 56, 89, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.25); }
    .nav-cta:active { transform: scale(0.985); }

    /* Công tắc hiệu ứng tự động, ngay dưới ô tài khoản.
       Nó nằm ngoài cùng, cạnh mọi trang, vì thứ người ta cần lúc quà đang bắn
       liên tục lên sóng là một nút tắt trong tầm với — không phải một trang
       cài đặt phải mở ra tìm. Trạng thái nói bằng màu VÀ bằng chữ (BẬT/TẮT):
       đọc nhầm nút này nghĩa là cả buổi live im lìm mà không hiểu vì sao. */
    .nav-fx {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 0 0 14px;
      height: 44px;
      padding: 0 12px;
      border-radius: 14px;
      border: 1px solid var(--line-strong);
      background: var(--surface-raise, #1f1d24);
      color: var(--ink);
      font: inherit;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      transition: border-color var(--fast) var(--ease), background-color var(--fast) var(--ease),
                  color var(--fast) var(--ease), transform var(--fast) var(--ease);
    }
    .nav-fx:active { transform: scale(0.985); }
    .nav-fx .nav-fx-icon { display: inline-flex; flex-shrink: 0; }
    .nav-fx .nav-fx-state {
      margin-left: auto; padding: 3px 7px; border-radius: 999px;
      font-size: 9.5px; font-weight: 800; letter-spacing: 0.06em;
    }
    .nav-fx.is-on { border-color: #5a3344; background: linear-gradient(160deg, #2b1d26, #1f171e); color: var(--ink-strong); }
    .nav-fx.is-on .nav-fx-state { background: rgba(42,209,127,0.14); color: #4fe39a; }
    .nav-fx.is-off { border-color: rgba(240,169,60,0.45); background: rgba(240,169,60,0.08); color: #f5b85a; }
    .nav-fx.is-off .nav-fx-state { background: rgba(240,169,60,0.16); color: #f5b85a; }
    .nav-fx.is-off .gumballz-icon { color: #f5b85a; --gumballz-nhan: #f5b85a; }

    .nav-rule { margin: 14px 6px 12px; border: none; border-top: 1px solid var(--line); }

    /* Tài khoản GumballZ đang kích hoạt máy này — số điện thoại, dòng trên
       cùng của cột. Đứng TRÊN ô tài khoản TikTok vì hai thứ này rất dễ bị
       nhầm là một: cái trên là tài khoản mua phần mềm, cái dưới là tài khoản
       TikTok app mượn để đọc dữ liệu LIVE. Chữ nhỏ hơn và không có nút bấm nào,
       nên nó đọc như một cái nhãn chứ không mời gọi bấm vào. */
    .nav-tk {
      display: flex;
      align-items: center;
      gap: 6px;
      width: 100%;
      margin: 0 0 8px;
      padding: 0 6px;
      font-size: 11px;
      color: var(--ink-muted);
      line-height: 1.3;
    }
    .nav-tk-icon { display: inline-flex; flex-shrink: 0; opacity: 0.8; }
    /* 26-11-2026: ảnh đại diện TikTok thay biểu tượng người (api/cloud/anh-tiktok). */
    .nav-tk-icon.co-anh { opacity: 1; width: 22px; height: 22px; border-radius: 50%; overflow: hidden; box-shadow: 0 0 0 1.5px rgba(255,61,110,.7); }
    .nav-tk-icon.co-anh img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .nav-tk-so {
      min-width: 0;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      font-weight: 700;
      font-family: ui-monospace, monospace;
      letter-spacing: 0.02em;
      color: var(--ink);
    }
    .nav-tk.chua-vao .nav-tk-so { color: var(--warn); font-family: inherit; letter-spacing: 0; }
    /* Huy hiệu vai trò cạnh số tài khoản (10-10-2026): PARTNER vàng kim, CHỦ đỏ. */
    .nav-vai {
      flex-shrink: 0;
      padding: 1px 6px;
      border-radius: 6px;
      font-size: 9.5px;
      font-weight: 900;
      letter-spacing: 0.05em;
      white-space: nowrap;
    }
    .nav-vai[data-vai="partner"] {
      color: #2a1a00;
      background: linear-gradient(135deg, #ffe08a, #ffb73b 55%, #e8901a);
      box-shadow: 0 0 10px rgba(255, 190, 70, 0.45);
    }
    .nav-vai[data-vai="owner"] { color: #fff; background: #fe2c55; }
    .nav-partner .nav-o { background: linear-gradient(135deg, #ffe08a, #e8901a); color: #2a1a00; }
    .nav-partner { position: relative; margin-bottom: 8px; }
    /* .nav-item đặt display riêng, thắng [hidden] — phải ẩn tường minh. */
    .nav-partner[hidden], .nav-vai[hidden], .nav-studio[hidden], #nav-tln[hidden], .nav-tln-nho[hidden] { display: none !important; }
    .nav-partner::after {
      content: "";
      position: absolute; inset: 0;
      border-radius: inherit;
      border: 1px solid rgba(255, 196, 61, 0.45);
      pointer-events: none;
    }

    /* Tài khoản TikTok đang được mượn để đọc dữ liệu: một dải mỏng ở ĐÁY cột,
       ngay trên phần phiên bản / cập nhật (28-09-2026). Chấm bên trái kiêm luôn
       trạng thái kết nối (đỏ và thở chậm khi đang LIVE), icon đăng xuất bên
       phải. */
    .nav-day { margin-top: auto; padding-top: 12px; }
    .nav-acct {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      margin: 0 0 10px;
      padding: 0 8px 0 10px;
      height: 30px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--surface-raise, #1f1d24);
      color: var(--ink-muted);
      font: inherit;
      font-size: 11.5px;
      text-align: left;
      cursor: pointer;
      transition: border-color var(--fast) var(--ease), color var(--fast) var(--ease);
    }
    .nav-acct:hover:not(:disabled) { border-color: var(--line-accent, #784254); color: var(--ink); }
    .nav-acct:disabled { cursor: default; }
    .nav-acct-dot {
      width: 8px; height: 8px; border-radius: 999px;
      flex-shrink: 0;
      background: #4a4652;
      transition: background-color var(--normal) var(--ease), box-shadow var(--normal) var(--ease);
    }
    .nav-acct.is-live .nav-acct-dot {
      background: var(--tt-red);
      box-shadow: 0 0 0 3px rgba(250, 56, 89, 0.22);
      animation: nav-acct-pulse 1.9s var(--ease) infinite;
    }
    @keyframes nav-acct-pulse {
      50% { box-shadow: 0 0 0 5px rgba(250, 56, 89, 0.06); opacity: 0.55; }
    }
    @media (prefers-reduced-motion: reduce) {
      .nav-acct.is-live .nav-acct-dot { animation: none; }
    }
    .nav-acct-name {
      min-width: 0; flex: 1;
      font-weight: 700;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .nav-acct.is-in .nav-acct-name { color: var(--ink-strong); }
    .nav-acct-out { display: inline-flex; flex-shrink: 0; opacity: 0.7; }
    .nav-acct:hover:not(:disabled) .nav-acct-out { opacity: 1; }

    /* Dòng con dưới một mục (các khối của Lớp phủ màn hình): thụt vào, chữ nhỏ
       hơn, có một đường dọc bên trái nối về mục cha. */
    .nav-con {
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin: 0 0 8px 26px;
      padding-left: 10px;
      border-left: 1px solid var(--line-strong);
    }
    .nav-con a {
      display: flex;
      align-items: center;
      gap: 9px;
      padding: 7px 9px;
      border-radius: 10px;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--ink-muted);
      text-decoration: none;
      transition: background-color var(--fast) var(--ease), color var(--fast) var(--ease);
    }
    .nav-con a {position:relative;overflow:visible;}
    .nav-con a > span {flex:1;min-width:0;}
    .nav-con a:hover { background: rgba(255,255,255,0.05); color: #fff; }
    .nav-con a.is-active { background: rgba(250,56,89,0.12); color: #fff; }
    /* Nhóm dòng con theo URL OBS: viền trái + nền nhạt cùng màu với thẻ URL
       trong trang (hồng = URL Lớp phủ dùng chung, xanh ngọc = URL riêng). */
    .nav-url {
      position: relative; margin: 8px 0 4px; padding: 14px 2px 4px 6px;
      border: 1px solid rgba(254,44,85,0.35); border-left: 3px solid #fe2c55;
      border-radius: 10px; background: rgba(254,44,85,0.05);
    }
    .nav-url-nhan {
      position: absolute; left: 8px; top: -7px; padding: 0 5px; border-radius: 5px;
      background: var(--surface-nav, #16151b); color: #ff8aa3;
      font-size: 9px; font-weight: 800; letter-spacing: 0.03em; line-height: 14px; white-space: nowrap;
    }
    .nav-emoji { font-size: 17px; line-height: 1; }
    .nav-con a > .nav-emoji-xs { flex: 0 0 16px; font-size: 13px; text-align: center; }
    .nav-moi {
      position:absolute;right:-5px;top:-5px;z-index:2;pointer-events:none;
      display: inline-block; margin-left: 5px; padding: 0 5px; border-radius: 999px;
      background: linear-gradient(180deg, #34d399, #16a34a); color: #fff;
      font-size: 8.5px; font-weight: 900; letter-spacing: 0.04em; line-height: 14px;
      vertical-align: 1px; box-shadow: 0 0 6px rgba(34,197,94,0.45);
    }
    .nav-moi.nav-sap { background: linear-gradient(180deg, #ffd27a, #f0a93c); color: #1b1206; box-shadow: 0 0 6px rgba(240,169,60,0.45); }
    .nav-item { position: relative; }

    /* Đăng xuất khỏi app — chỉ dựng khi có đặt mật khẩu quản trị. Không mật khẩu
       thì nó chẳng làm gì, mà một nút không làm gì còn tệ hơn không có nút. */
    .nav-logout {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      margin-top: 10px;
      width: 100%;
      height: 36px;
      border: 1px solid var(--line-strong);
      border-radius: 12px;
      background: transparent;
      color: var(--ink-muted);
      font: inherit;
      font-size: 12px;
      cursor: pointer;
    }
    .nav-logout:hover { color: var(--ink); border-color: var(--line-accent, #784254); }

    .nav-bao-loi {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 4px 0 8px;
      padding: 7px 10px;
      border: 1px dashed var(--line);
      border-radius: 10px;
      color: var(--ink-muted);
      font-size: 12.5px;
      text-decoration: none;
    }
    .nav-tln-nho { display: block; margin: 2px 0 0; padding: 2px 10px; color: var(--ink-muted); font-size: 11px; opacity: .7; text-decoration: none; }
    .nav-tln-nho:hover { opacity: 1; text-decoration: underline; }
    .nav-bao-loi:hover { color: var(--ink-strong); border-color: var(--line-accent, #784254); border-style: solid; }

    .nav-chan {
      padding: 12px 2px 2px 6px;
      border-top: 1px solid var(--line);
      font-size: 11px;
      color: var(--ink-muted);
      line-height: 1.5;
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 8px;
    }
    .nav-chan b { display: block; font-size: 12.5px; color: var(--ink-strong); }

    /* Góc dưới bên phải: số phiên bản + nút kiểm tra cập nhật (thay cho menu
       Trợ giúp của cửa sổ, đã bỏ ngày 27-09-2026). */
    .nav-ban {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 5px;
      flex-shrink: 0;
    }
    .nav-ban-so {
      font-size: 10.5px;
      line-height: 1;
      color: var(--ink-muted);
      font-variant-numeric: tabular-nums;
    }
    .nav-ban-nut {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 26px;
      padding: 0 9px;
      border: 1px solid var(--line);
      border-radius: 9px;
      background: transparent;
      color: var(--ink-muted);
      font: inherit;
      font-size: 11px;
      cursor: pointer;
      white-space: nowrap;
    }
    .nav-ban-nut:hover { color: var(--ink); border-color: var(--line-accent, #784254); }
    .nav-ban-nut:disabled { cursor: default; opacity: 0.7; }
    .nav-ban-nut.co-moi {
      color: #fff;
      border-color: var(--tt-red, #fa3859);
      background: rgba(250, 56, 89, 0.14);
    }
    .nav-ban-nut.dang .gumballz-icon { animation: nav-ban-quay 0.9s linear infinite; }
    @keyframes nav-ban-quay { to { transform: rotate(360deg); } }

    .app-content {
      flex: 1;
      min-width: 0;
      height: 100%;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
    }

    /* Màn hình hẹp: thanh bên thu lại, chữ phụ đi trước. */
    @media (max-width: 860px) {
      .nav-rail { width: 196px; margin: 10px 0 10px 10px; padding: 14px 10px 10px; }
      .nav-brand img { width: 40px; height: 36px; }
      .nav-brand-name { font-size: 18px; }
      .nav-brand-phu { display: none; }
    }
    @media (max-width: 640px) {
      body { flex-direction: column-reverse !important; }
      .nav-rail {
        width: auto;
        margin: 0 8px 8px;
        flex-direction: row;
        justify-content: space-around;
        border-radius: 18px;
        padding: 6px 8px;
        overflow: visible;
      }
      .nav-brand, .nav-cta, .nav-fx, .nav-rule, .nav-chan, .nav-con,
      .nav-tk, .nav-acct, .nav-logout, .nav-day { display: none; }
      .nav-item {
        flex-direction: column;
        gap: 3px;
        flex: 1;
        min-height: 0;
        margin: 0;
        padding: 6px 2px;
        font-size: 10px;
        text-align: center;
      }
      .nav-o { width: 30px; height: 30px; }
    }
  `;
  document.head.appendChild(style);

  const path = location.pathname;

  // Icon SVG từ sprite chung (/shared/icons.svg). Viết lại ở đây thay vì dựa
  // vào /shared/icon.js: thanh bên phải tự đứng được trên mọi trang.
  const icon = (ten, lop = "") =>
    `<svg class="gumballz-icon ${lop}" aria-hidden="true" focusable="false"><use href="/shared/icons.svg#gumballz-${ten}"></use></svg>`;

  const aside = document.createElement("aside");
  aside.className = "nav-rail";
  aside.innerHTML = `
    <div class="nav-brand">
      <img src="/shared/logo.png" alt="" />
      <span class="nav-brand-chu">
        <span class="nav-brand-name">GumballZ<b> Live</b></span>
        <span class="nav-brand-phu">LIVE CONTROL</span>
      </span>
    </div>

    <div class="nav-tk" id="nav-tk" hidden>
      <span class="nav-tk-icon">${icon("account", "gumballz-icon--xs")}</span>
      <span class="nav-tk-so" id="nav-tk-so"></span>
      <span class="nav-vai" id="nav-vai" hidden></span>
    </div>

    <div class="nav-wallet" id="nav-wallet" hidden>
      <div class="nav-wallet-main"><span class="nav-wallet-label">Ví kim cương</span><strong class="nav-wallet-balance" id="nav-wallet-balance">— KC</strong></div>
      <button type="button" class="nav-wallet-topup" id="nav-wallet-topup" title="Nạp kim cương vào ví tài khoản">Nạp KC</button>
    </div>

    <!-- Cầu dao của cả hệ thống hiệu ứng tự động, đặt NGAY TRÊN "Kết nối tự
         động" vì nó nói cho biết trang đó có đang có tác dụng hay không. Khác
         hẳn nút Dừng trong Bảng điều khiển: cái kia đóng băng khoảnh khắc này,
         cái này ngắt cả hệ thống. -->
    <button type="button" class="nav-fx is-on" id="nav-effects">
      <span class="nav-fx-icon">${icon("auto-effects", "gumballz-icon--sm")}</span>
      <span>Hiệu ứng tự động</span>
      <span class="nav-fx-state">BẬT</span>
    </button>

    <!-- Thiết lập nhanh (23-11-2026; 27-11 chủ: chỉ hiện to cho MÁY MỚI — máy đã có luật mà bấm nhầm từng thêm luật
         chồng lên cài đặt cũ). Mặc định ẩn; hỏi /api/cloud/thiet-lap-nhanh/trang-thai rồi mới hiện mục lớn
         hay dòng chữ nhỏ ở đáy cột. -->
    <a href="/thiet-lap-nhanh/" class="nav-item${path === "/thiet-lap-nhanh" || path.startsWith("/thiet-lap-nhanh/") ? " is-active" : ""}" id="nav-tln" hidden>
      <span class="nav-o"><span class="nav-emoji" aria-hidden="true">⚡</span></span>
      <span>Thiết lập nhanh</span><b class="nav-moi">MỚI CÀI</b>
    </a>
    ${NAV_ITEMS.map((item) => {
      const trung = (h) => path === h || path.startsWith(h + "/");
      const active = (item.khop || [item.href]).some(trung);
      const dong = (c) =>
        c.href
          ? `<a href="${c.href}/" data-trang="${c.href}"${trung(c.href) ? ' class="is-active"' : ""}>${c.emoji ? `<span class="nav-emoji nav-emoji-xs" aria-hidden="true">${c.emoji}</span>` : icon(c.icon, "gumballz-icon--xs")}<span>${c.label}</span>${c.moi ? '<b class="nav-moi">NEW</b>' : ""}</a>`
          : `<a href="${item.href}/#${c.muc}" data-muc="${c.muc}">${icon(c.icon, "gumballz-icon--xs")}<span>${c.label}</span>${c.moi ? '<b class="nav-moi">NEW</b>' : ""}</a>`;
      // Có nhomUrl: gom các dòng cùng URL vào một khung viền màu có nhãn nhỏ.
      let trong = "";
      if (active && item.con && item.nhomUrl) {
        const thuTu = [];
        for (const c of item.con) if (!thuTu.includes(c.url)) thuTu.push(c.url);
        trong = thuTu
          .map(
            (u) =>
              `<div class="nav-url nav-url-${u}"><span class="nav-url-nhan">${item.nhomUrl[u] || ""}</span>${item.con
                .filter((c) => c.url === u)
                .map(dong)
                .join("")}</div>`
          )
          .join("");
      } else if (active && item.con) trong = item.con.map(dong).join("");
      const con = trong ? `<div class="nav-con">${trong}</div>` : "";
      if (item.moStudio) {
        return `
        <button type="button" class="nav-item nav-studio" data-mo-studio title="Mở GumballZ Studio trong một cửa sổ riêng — cửa sổ quản trị vẫn mở">
          <span class="nav-o"><span class="nav-emoji" aria-hidden="true">${item.emoji}</span></span>
          <span>${item.label}</span>${item.nhan ? `<b class="nav-moi nav-sap">${item.nhan}</b>` : ""}
        </button>`;
      }
      return `
        <a href="${item.href}/" class="nav-item${active ? " is-active" : ""}">
          <span class="nav-o">${item.emoji ? `<span class="nav-emoji" aria-hidden="true">${item.emoji}</span>` : icon(item.icon, "gumballz-icon--sm")}</span>
          <span>${item.label}</span>${item.nhan ? `<b class="nav-moi nav-sap">${item.nhan}</b>` : ""}
        </a>${con}`;
    }).join("")}

    <!-- Video vinh danh (16-10-2026; tới 10-11-2026 mang nhãn "GumballZ Studio" — tên đó nay thuộc về app thiết kế
         hiệu ứng ở mục /gumballz-studio, nên nút này đổi nhãn; id và đường gọi giữ nguyên): mở trang Studio
         in-process trong một cửa sổ riêng của app (xem moStudio trong electron/main.js). Chỉ có
         trong app — trình duyệt ngoài không có cửa sổ nào để mở. -->
    <button type="button" class="nav-item nav-studio" id="nav-studio" hidden title="Video vinh danh — tạo video vinh danh bằng AI, xuất webm trong suốt ngay trên máy này">
      <span class="nav-o">${icon("video-library", "gumballz-icon--sm")}</span>
      <span>Video vinh danh</span>
      <b class="nav-moi">NEW</b>
    </button>

    <button type="button" class="nav-cta" id="nav-control-panel" title="Đổi cả cửa sổ sang Bảng điều khiển — phần thiết lập ẩn đi; bấm “Chuyển sang Bảng Thiết Lập” trên bảng để quay về">
      <span class="nav-o">${icon("control-panel", "gumballz-icon--sm")}</span>
      <span>Chuyển sang Bảng điều khiển</span>
    </button>

    <div id="nav-app-logout"></div>

    <div class="nav-day">
    <button type="button" class="nav-acct" id="nav-acct" disabled>
      <span class="nav-acct-dot"></span>
      <span class="nav-acct-name" id="nav-acct-name">Đang kiểm tra…</span>
      <span class="nav-acct-out" aria-hidden="true">${icon("logout", "gumballz-icon--xs")}</span>
    </button>

    <!-- Báo lỗi (23-11-2026): mở Zalo Admin bằng trình duyệt của máy (setWindowOpenHandler
         đẩy link ngoài ra openExternal). -->
    <a class="nav-tln-nho" id="nav-tln-nho" href="/thiet-lap-nhanh/" hidden title="Cài sẵn đồ miễn phí cho máy mới cài — máy đã có cài đặt thì chỉ thêm phần còn thiếu, không đụng luật đang có">⚡ Thiết lập nhanh (máy mới)</a>
    <a class="nav-bao-loi" id="nav-bao-loi" href="https://zalo.me/0388205003" target="_blank" rel="noopener" title="Gặp lỗi? Nhắn thẳng cho shop qua Zalo, kèm ảnh chụp màn hình">🛟 <span>Báo lỗi cho shop</span></a>

    <div class="nav-chan">
      <div><b>GumballZ Live</b>Công cụ cho buổi LIVE</div>
      <div class="nav-ban">
        <span class="nav-ban-so" id="nav-ban-so"></span>
        <button type="button" class="nav-ban-nut" id="nav-ban-nut" title="Kiểm tra bản cập nhật">${icon("refresh", "gumballz-icon--xs")}<span>Cập nhật</span></button>
      </div>
    </div>
    </div>
  `;

  // Whatever format the user drops in as "logo" is accepted — dragging a file
  // into a folder is the whole interaction, and being told the extension was
  // wrong is a bad way to find out it did not work. Each candidate is tried in
  // turn, then the bundled SVG mark, then plain text.
  const LOGO_CANDIDATES = [
    "/shared/logo.png",
    "/shared/logo.jpg",
    "/shared/logo.jpeg",
    "/shared/logo.webp",
    "/shared/logo.svg",
  ];
  const logoImg = aside.querySelector(".nav-brand img");
  logoImg.addEventListener("load", () => {
    // A mark wider than it is tall is a lockup that carries its own wordmark, so
    // it gets the banner. A square or portrait icon stays beside the text.
    if (logoImg.naturalWidth > logoImg.naturalHeight * 1.05) {
      logoImg.closest(".nav-brand").classList.add("has-logo");
    }
  });
  let logoAttempt = 0;
  logoImg.addEventListener("error", () => {
    logoAttempt += 1;
    if (logoAttempt < LOGO_CANDIDATES.length) {
      logoImg.src = LOGO_CANDIDATES[logoAttempt];
      return;
    }
    logoImg.replaceWith(
      Object.assign(document.createElement("div"), {
        className: "nav-brand-fallback",
        textContent: "GumballZ",
      })
    );
  });

  // ---- Bản quyền GumballZ Live (key vĩnh viễn, xác minh local) ----
  //
  // Bấm vào ô → hộp Bản quyền: Machine ID, tên khách, gói key, nút Huỷ kích
  // hoạt. Vẫn KHÔNG có nút huỷ nằm sẵn trên mọi trang (bấm nhầm giữa buổi
  // live): phải mở hộp, rồi qua thêm một hộp xác nhận cảnh báo tắt hiệu ứng.
  const tkBox = aside.querySelector("#nav-tk");
  const tkSo = aside.querySelector("#nav-tk-so");
  const iconNguoi = tkBox.querySelector(".nav-tk-icon")?.innerHTML || "";
  let tkTiktok = null; // {id, ten, anh} — chủ phòng TikTok trên máy này (api/license/status)
  let tkBanQuyen = null; // { machineId, customer, plan } khi đã kích hoạt
  tkBox.style.cursor = "pointer";
  tkBox.setAttribute("role", "button");
  tkBox.tabIndex = 0;
  const moHopBanQuyen = () => {
    if (tkBox.classList.contains("chua-vao")) {
      location.href = "/kich-hoat/";
      return;
    }
    if (document.querySelector(".tk-hop-tai-khoan")) return; // đã mở rồi
    const nen = document.createElement("div");
    nen.className = "tk-hop-tai-khoan";
    // Kiểu INLINE hết: có trang (Trò chơi đếm giờ…) không nạp Tailwind / theme của trang cài đặt.
    nen.style.cssText = "position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.6);font-family:inherit";
    const o = "width:100%;box-sizing:border-box;padding:9px 11px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:inherit;font:inherit;font-size:13px";
    const nut = (nen_, mau) => `padding:8px 14px;border-radius:10px;border:0;font:inherit;font-size:13px;font-weight:700;cursor:pointer;background:${nen_};color:${mau}`;
    const mayId = tkBanQuyen?.machineId || "";
    const khach = tkBanQuyen?.customer || "Khách hàng";
    nen.innerHTML = `
      <div style="width:380px;max-width:100%;box-sizing:border-box;padding:20px;border-radius:16px;background:#17131f;border:1px solid rgba(255,255,255,.1);box-shadow:0 20px 60px rgba(0,0,0,.5);color:#f3eefc">
        <div style="display: flex; align-items: center; gap: 12px; margin: 0 0 14px">
          <span class="tk-hop-anh" style="flex: none; width: 52px; height: 52px; border-radius: 50%; overflow: hidden; display: ${tkTiktok?.anh ? "block" : "none"}; box-shadow: 0 0 0 2px rgba(255,61,110,.7)"></span>
          <div style="min-width: 0">
            <h3 style="font-weight: 800; font-size: 16px; margin: 0 0 2px">Bản quyền GumballZ Live</h3>
            <p class="tk-hop-tiktok" style="margin: 0; font-size: 13px; opacity: .85; display: none"></p>
            <p style="margin: 0; font-size: 13px; opacity: .75">Key vĩnh viễn · <b></b></p>
          </div>
        </div>
        <div style="font-size: 13px; line-height: 1.7">
          <div>Machine ID: <code class="tk-may" style="font-family: ui-monospace, monospace; overflow-wrap: anywhere"></code></div>
          <div style="margin-top: 6px"><button type="button" class="tk-copy-may" style="${nut("rgba(255,255,255,.08)", "inherit")}">Sao chép Machine ID</button></div>
        </div>
        <div class="tk-hoi-ra" style="display: none; margin-top: 16px; padding: 10px 12px; border-radius: 10px; background: rgba(255,80,80,.1); border: 1px solid rgba(255,80,80,.35); font-size: 12px; line-height: 1.5">
          Huỷ kích hoạt là app <b>khoá lại ngay</b>, quay về màn mua key. Nếu đang LIVE: hiệu ứng, overlay và Stream Deck <b>NGỪNG ngay</b>.
          Luật, video và thiết lập trên máy giữ nguyên. Bấm <b>Huỷ kích hoạt</b> lần nữa để chắc chắn.
        </div>
        <div style="display: flex; justify-content: space-between; gap: 8px; margin-top: 16px; padding-top: 12px; border-top: 1px solid rgba(255,255,255,.1)">
          <button type="button" class="tk-ra" style="${nut("rgba(255,80,80,.15)", "#ff8080")}">Huỷ kích hoạt key</button>
          <button type="button" class="tk-dong" style="${nut("rgba(255,255,255,.08)", "inherit")}">Đóng</button>
        </div>
      </div>`;
    nen.querySelector("b").textContent = khach;
    nen.querySelector(".tk-may").textContent = mayId;
    if (tkTiktok) {
      const p = nen.querySelector(".tk-hop-tiktok");
      p.textContent = (tkTiktok.ten ? tkTiktok.ten + " · " : "") + "TikTok @" + tkTiktok.id;
      p.style.display = "block";
      if (tkTiktok.anh) {
        const img = document.createElement("img");
        img.alt = "";
        img.style.cssText = "width:100%;height:100%;object-fit:cover;display:block";
        img.src = "/api/cloud/anh-tiktok?v=" + encodeURIComponent(tkTiktok.anh);
        img.onerror = () => (nen.querySelector(".tk-hop-anh").style.display = "none");
        nen.querySelector(".tk-hop-anh").append(img);
      }
    }
    const dong = () => nen.remove();
    nen.addEventListener("click", (e) => e.target === nen && dong());
    nen.querySelector(".tk-dong").onclick = dong;
    nen.querySelector(".tk-copy-may").onclick = async () => {
      try {
        await navigator.clipboard.writeText(mayId);
        window.thongBao?.("Đã sao chép Machine ID.", "ok");
      } catch {}
    };
    // Hai lần bấm: lần đầu hiện cảnh báo ngay trong hộp (trang nào cũng chạy, không cần hop-thoai.js).
    nen.querySelector(".tk-ra").onclick = async (e) => {
      const hoi = nen.querySelector(".tk-hoi-ra");
      if (hoi.style.display === "none") {
        hoi.style.display = "block";
        e.currentTarget.textContent = "Huỷ kích hoạt";
        return;
      }
      try {
        await fetch("/api/license/deactivate", { method: "POST" });
      } catch {}
      location.href = "/kich-hoat/";
    };
    document.body.append(nen);
  };
  tkBox.addEventListener("click", moHopBanQuyen);
  tkBox.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), moHopBanQuyen()));
  const walletBox = aside.querySelector("#nav-wallet");
  const walletBalance = aside.querySelector("#nav-wallet-balance");
  aside.querySelector("#nav-wallet-topup").addEventListener("click", () => window.GumballZKc?.openTopUp());
  window.addEventListener("gumballz-wallet-change", ({detail}) => {
    walletBox.hidden = !detail.account;
    const balance = detail.vi?.soDu;
    walletBalance.textContent = `${balance == null ? "—" : balance.toLocaleString("vi-VN")} KC`;
    walletBox.classList.toggle("is-stale", detail.error);
    walletBox.title = detail.error
      ? (balance == null ? "Chưa lấy được số dư. Thử làm mới khi có kết nối." : "Chưa cập nhật được ví. Đây là số dư nhận được lần gần nhất.")
      : detail.loading ? "Đang cập nhật ví kim cương…" : "Số dư ví kim cương dùng chung của tài khoản";
  });

  // Ví KC đi theo tài khoản đám mây — app không còn tài khoản nữa nên ví luôn
  // ẩn. Giữ lại đoạn nạp kc.js để các trang Donate/Chùa (dùng KC làm điểm
  // trong trò chơi, không phải tiền) vẫn chạy được widget của chúng.
  let tkVi = null;
  function napVi() {
    if (window.GumballZKc || document.querySelector('script[data-gumballz-kc]')) return;
    // kc.css đã nằm trong theme.css (@import).
    const sc = document.createElement("script"); sc.src = "/shared/kc.js?v=kc2"; sc.dataset.gumballzKc = "1";
    sc.onload = () => { if (tkVi !== undefined) window.GumballZKc?.setAccount(tkVi); };
    document.head.append(sc);
  }
  window.veTaiKhoanMay = function (status) {
    napVi();
    window.GumballZKc?.setAccount(null);
    // Ảnh TikTok chủ phòng (lần live gần nhất trên máy này). Ảnh lỗi → về biểu tượng người.
    const oIcon = tkBox.querySelector(".nav-tk-icon");
    tkTiktok = status?.tiktok || null;
    if (tkTiktok?.anh && oIcon) {
      const img = document.createElement("img");
      img.alt = "";
      img.src = "/api/cloud/anh-tiktok?v=" + encodeURIComponent(tkTiktok.anh);
      img.onerror = () => {
        oIcon.classList.remove("co-anh");
        oIcon.innerHTML = iconNguoi;
      };
      oIcon.classList.add("co-anh");
      oIcon.replaceChildren(img);
    } else if (oIcon && oIcon.classList.contains("co-anh")) {
      oIcon.classList.remove("co-anh");
      oIcon.innerHTML = iconNguoi;
    }
    const lic = status?.license;
    if (lic?.dangChoPhep) {
      tkBanQuyen = { machineId: lic.machineId, customer: lic.customer, plan: lic.plan };
      tkBox.hidden = false;
      tkBox.classList.remove("chua-vao");
      tkSo.textContent = "Đã kích hoạt";
      tkBox.title = "Key GumballZ Live vĩnh viễn — bấm để xem Machine ID hoặc huỷ kích hoạt";
      return;
    }
    tkBanQuyen = null;
    tkBox.hidden = false;
    tkBox.classList.add("chua-vao");
    tkSo.textContent = "Chưa kích hoạt";
    tkBox.title = "Máy này chưa kích hoạt key GumballZ Live (299.000đ vĩnh viễn). Bấm để mua key.";
  };

  fetch("/api/license/status")
    .then((r) => (r.ok ? r.json() : null))
    .then((tt) => tt && window.veTaiKhoanMay(tt))
    .catch(() => {
      /* không lấy được thì để trống, cột nav không phải chỗ báo lỗi mạng */
    });


  // ---- Tài khoản TikTok đang dùng để lấy dữ liệu ----
  // Cùng một chức năng với ô tài khoản trong Bảng điều khiển, và gọi đúng cùng
  // một API — hai chỗ không được phép làm hai việc khác nhau.
  const acctBtn = aside.querySelector("#nav-acct");
  const acctName = aside.querySelector("#nav-acct-name");
  let acctLoggedIn = false;
  // Tooltip gộp hai thứ: đang lấy dữ liệu bằng tài khoản nào, và phiên đọc live
  // đang ở trạng thái nào. Hai nguồn tin khác nhau nên mỗi bên giữ một dòng.
  let acctLine = "";
  let connLine = "";

  function paintTitle() {
    acctBtn.title = [acctLine, connLine].filter(Boolean).join("\n");
  }

  function paintAccount(info) {
    acctLoggedIn = info?.loggedIn === true;
    acctBtn.classList.toggle("is-in", acctLoggedIn);
    acctBtn.disabled = !acctLoggedIn;

    if (acctLoggedIn) {
      acctName.textContent = info.username ? `@${info.username}` : "Đã đăng nhập";
      acctLine = "Tài khoản TikTok app đang dùng để đọc dữ liệu LIVE. Bấm để đăng xuất.";
    } else if (info?.loggedIn === false && info?.running) {
      acctName.textContent = "Chưa đăng nhập";
      acctLine = "Vào Phát Video Tự Động → Đăng nhập TikTok";
    } else {
      acctName.textContent = "Chrome chưa chạy";
      acctLine = "Trạng thái tài khoản TikTok sẽ đọc được khi app mở Chrome";
    }
    paintTitle();
  }

  acctBtn.addEventListener("click", async () => {
    if (!acctLoggedIn) return;
    // Hỏi bằng hộp thoại của chính app, không phải của hệ điều hành — xem
    // ở promptDialog() trong admin/app.js.
    if (!(await hoiDialog("Đăng xuất tài khoản TikTok khỏi app? Phiên LIVE đang đọc sẽ bị ngắt.", "Đăng xuất", true)))
      return;
    acctBtn.disabled = true;
    acctName.textContent = "Đang đăng xuất…";
    const res = await fetch("/api/controls/account/logout", { method: "POST" }).catch(() => null);
    const body = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok) thongBao(body.error || "Không đăng xuất được", "loi");
    paintAccount(body.account || null);
  });

  // Đăng xuất khỏi app chỉ có nghĩa khi có mật khẩu quản trị. Chạy nội bộ không
  // mật khẩu thì nút này không làm gì cả, nên nó không được dựng ra.
  function mountAppLogout() {
    const slot = aside.querySelector("#nav-app-logout");
    if (!slot || slot.childElementCount) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "nav-logout";
    btn.innerHTML = `${icon("logout", "gumballz-icon--xs")}<span>Đăng xuất app</span>`;
    btn.title = "Thoát phiên quản trị trên máy này (không liên quan tài khoản TikTok)";
    btn.addEventListener("click", async () => {
      await fetch("/logout", { method: "POST" }).catch(() => {});
      location.href = "/login";
    });
    slot.appendChild(btn);
  }

  // GumballZ Studio: server xin vé vào một lần rồi nhờ tiến trình chính mở cửa sổ
  // (server/routes/cua-so.js). Cửa sổ đã mở thì chỉ được đưa lên trước.
  const studioBtn = aside.querySelector("#nav-studio");
  if (/Electron/i.test(navigator.userAgent)) {
    fetch("/api/cua-so/kha-nang", { cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then(s => { studioBtn.hidden = s?.studio !== true; })
      .catch(() => { studioBtn.hidden = true; });
  }
  // Mở Studio trong một cửa sổ riêng — dùng chung cho nút "GumballZ Studio"
  // trên thanh bên và nút "Video vinh danh" bên dưới (10-12-2026: hai nút
  // cùng mở cửa sổ Studio, khác nhau chỉ là nhãn). Ngoài trình duyệt (không
  // có cửa sổ app, server trả 501) thì đổi tab này sang /studio — trình duyệt
  // có nút Back nên không kẹt.
  async function moCuaSoStudio(btn) {
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const res = await fetch("/api/cua-so/studio", { method: "POST" }).catch(() => null);
      if (!res) return thongBao("Không gọi được app. Thử lại.", "loi");
      if (res.ok) return;
      if (res.status === 501 && !/Electron/i.test(navigator.userAgent)) { location.href = "/studio/"; return; }
      const body = await res.json().catch(() => ({}));
      if (res.status === 401 || body.needLogin) {
        const di = await hoiDialog(
          (body.error || "Máy này chưa đăng nhập tài khoản GumballZ.") +
            "\n\nĐăng nhập lại để mở Video vinh danh?",
          "Đăng nhập"
        );
        if (di) location.href = "/kich-hoat/";
        return;
      }
      // Mất mạng: báo nhẹ, không viền đỏ.
      if (body.matMang) return thongBao("Chưa kết nối được máy chủ — kiểm tra mạng rồi bấm lại Video vinh danh.");
      thongBao(body.error || "Không mở được Video vinh danh.", "loi");
    } finally {
      btn.disabled = false;
    }
  }
  studioBtn.addEventListener("click", () => moCuaSoStudio(studioBtn));
  aside.querySelector("[data-mo-studio]")?.addEventListener("click", (e) => moCuaSoStudio(e.currentTarget));

  // Đổi cả cửa sổ sang Bảng điều khiển (xem openControlPanel ở đầu file).
  aside.querySelector("#nav-control-panel").addEventListener("click", () => {
    window.openControlPanel();
  });

  // Công tắc hiệu ứng tự động. Trạng thái thật nằm ở server và được phát cho
  // mọi cửa sổ, nên nút này chỉ vẽ lại theo "effects-state" — bảng điều khiển
  // và thanh bên không bao giờ nói hai điều khác nhau.
  const fxBtn = aside.querySelector("#nav-effects");
  let fxEnabled = true;

  function paintEffects(enabled) {
    fxEnabled = Boolean(enabled);
    fxBtn.classList.toggle("is-on", fxEnabled);
    fxBtn.classList.toggle("is-off", !fxEnabled);
    fxBtn.querySelector(".nav-fx-state").textContent = fxEnabled ? "BẬT" : "TẮT";
    fxBtn.title = fxEnabled
      ? "Hệ thống hiệu ứng tự động đang bật — bấm để tắt hẳn, quà và tương tác sẽ không bắn video nữa.\n" +
        "Không đụng tới video đang trên sóng; muốn đóng băng thì dùng nút Dừng trong Bảng điều khiển."
      : "Hệ thống hiệu ứng tự động đang tắt — quà và tương tác không bắn video. Bấm để bật lại.";
  }

  fxBtn.addEventListener("click", async () => {
    const next = !fxEnabled;
    paintEffects(next); // phản hồi ngay; "effects-state" sẽ chốt lại ngay sau đó
    const res = await fetch("/api/controls/effects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: next }),
    }).catch(() => null);
    if (!res || !res.ok) paintEffects(!next);
  });

  paintEffects(true);

  // Phiên bản và kiểm tra cập nhật — trước đây nằm trong menu Trợ giúp của cửa
  // sổ. Có bản mới (kể cả đang tải, đã tải xong) thì nút đỏ lên và nói số bản.
  // Không mở kết nối socket riêng cho chuyện này: hỏi lại mỗi khi cửa sổ được
  // nhìn tới là đủ, lời mời cập nhật thật thì đã có cửa sổ riêng của nó.
  // Thiết lập nhanh (27-11-2026): mục lớn chỉ cho máy mới; còn lại dòng chữ nhỏ. Đang đứng ở trang đó thì luôn hiện mục lớn.
  fetch("/api/cloud/thiet-lap-nhanh/trang-thai", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)
    .then((tt) => {
      const dangO = path === "/thiet-lap-nhanh" || path.startsWith("/thiet-lap-nhanh/");
      const to = Boolean(tt?.moi) || dangO;
      const lon = aside.querySelector("#nav-tln");
      const nho = aside.querySelector("#nav-tln-nho");
      if (lon) lon.hidden = !to;
      if (nho) nho.hidden = to;
    });

  const banSo = aside.querySelector("#nav-ban-so");
  const banNut = aside.querySelector("#nav-ban-nut");
  const CO_BAN_MOI = new Set(["co-ban-moi", "dang-tai", "xong"]);
  function veBan(st) {
    if (!st) return;
    if (st.phienBanApp) {
      banSo.textContent = "v" + st.phienBanApp;
    }
    const moi = CO_BAN_MOI.has(st.giaiDoan) && st.phienBan;
    banNut.classList.toggle("co-moi", Boolean(moi));
    banNut.querySelector("span").textContent = moi ? "Có bản " + st.phienBan : "Cập nhật";
    banNut.title = moi ? "Có bản mới — bấm để xem và cài" : "Kiểm tra bản cập nhật";
  }
  const hoiBan = () =>
    fetch("/api/cap-nhat", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(veBan)
      .catch(() => {});
  hoiBan();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) hoiBan();
  });

  banNut.addEventListener("click", async () => {
    banNut.disabled = true;
    banNut.classList.add("dang");
    const res = await fetch("/api/cap-nhat/kiem-tra", { method: "POST" }).catch(() => null);
    if (!res || !res.ok) {
      const body = res ? await res.json().catch(() => ({})) : {};
      thongBao(body.error || "Không kiểm tra được bản cập nhật", "loi");
    }
    // Kết quả hiện ở cửa sổ cập nhật; nút chỉ quay một nhịp cho biết đã bấm.
    setTimeout(() => {
      banNut.disabled = false;
      banNut.classList.remove("dang");
      hoiBan();
    }, 1500);
  });

  // Dòng con đang chọn đi theo #muc trên địa chỉ. Trang tự đổi mục (bấm dòng
  // trong trang, bấm khối trong khung xem trước) thì bắn "gumballz-muc-con".
  const toMucCon = () => {
    const muc = (location.hash || "").slice(1);
    aside.querySelectorAll(".nav-con a").forEach((a, i) => {
      if (a.dataset.trang) {
        const h = a.dataset.trang;
        a.classList.toggle("is-active", path === h || path.startsWith(h + "/"));
        return;
      }
      a.classList.toggle("is-active", a.dataset.muc === muc || (!muc && i === 0));
    });
  };
  addEventListener("hashchange", toMucCon);
  addEventListener("gumballz-muc-con", toMucCon);
  toMucCon();

  const contentColumn = document.createElement("div");
  contentColumn.className = "app-content";
  while (document.body.firstChild) {
    contentColumn.appendChild(document.body.firstChild);
  }

  document.body.className = "h-full min-h-full flex";
  document.body.appendChild(aside);
  document.body.appendChild(contentColumn);

  // Trạng thái kết nối gộp vào cái đèn của ô tài khoản: đang đọc phòng nào thì
  // hiện trong tooltip, còn đang sống hay không thì thấy ngay bằng màu. Nhờ vậy
  // mọi trang vẫn biết buổi live còn được đọc hay không, mà không cần lại một
  // khối riêng cao gần trăm pixel.
  const STATUS_TEXT = {
    idle: "Chưa kết nối",
    connecting: "Đang kết nối…",
    connected: "Đang LIVE",
    reconnecting: "Đang kết nối lại…",
    waiting: "Đang chờ lên sóng",
    disconnected: "Đã ngắt kết nối",
    error: "Lỗi kết nối — xem Phát Video Tự Động",
  };

  function paintConnection(status) {
    const live = status?.status === "connected" || status?.status === "reconnecting";
    dangLiveTikTok = live;
    kiemDonateObs();
    acctBtn.classList.toggle("is-live", live);
    const room = status?.username ? ` @${status.username}` : "";
    connLine = (STATUS_TEXT[status?.status] || STATUS_TEXT.idle) + room;
    paintTitle();
  }

  // ---- Cảnh báo Donate (26-11-2026) ----
  // Lớp phủ Donate trong OBS không chạy → GumballZ Live KHÔNG hỏi máy chủ (donate.js cycle: !alive()) → máy chủ coi idol
  // offline → donate trả tiền lúc đó bị đánh "late", KHÔNG BAO GIỜ phát. Trước đây chỉ trang Donate ghi "Chưa mở URL
  // trong OBS" — idol đang live ở màn khác không thấy, mất cả buổi (khách haju2603 25-11: 9 donate). Nay: đang live
  // TikTok + Donate bật + lớp phủ không chạy → băng đỏ ở thanh bên MỌI trang, bấm vào mở trang Donate.
  let dangLiveTikTok = false;
  let daHoiCauHinhDonate = false;
  const bangDonate = document.createElement("a");
  bangDonate.href = "/donate-admin/";
  bangDonate.style.cssText = "display:none;margin:0 0 8px;padding:8px 10px;border-radius:10px;background:rgba(255,60,60,.16);border:1px solid rgba(255,80,80,.6);color:#ffb3b3;font-size:12px;font-weight:700;line-height:1.35;text-decoration:none";
  bangDonate.textContent = "⚠ Donate KHÔNG nhận được: lớp phủ Donate trong OBS chưa chạy. Người xem chuyển tiền sẽ không hiện. Bấm để sửa.";
  tkBox.after(bangDonate);
  async function kiemDonateObs() {
    const hien = (x) => (bangDonate.style.display = x ? "block" : "none");
    if (!dangLiveTikTok) return hien(false);
    try {
      let d = await fetch("/api/donate", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null));
      // Thiết lập Donate chỉ được tải khi mở trang Donate — tải một lần mỗi phiên để biết idol có dùng Donate không.
      if (d && d.loggedIn && d.enabled && d.setup == null && !daHoiCauHinhDonate) {
        daHoiCauHinhDonate = true;
        await fetch("/api/donate/config", { cache: "no-store" }).catch(() => null);
        d = await fetch("/api/donate", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null));
      }
      const hong = Boolean(d && d.loggedIn && d.enabled && !d.paused && d.setup?.ready === true && !d.rendererReady);
      hien(hong && !location.pathname.startsWith("/donate-admin"));
    } catch {
      hien(false);
    }
  }
  setInterval(kiemDonateObs, 15000);

  if (window.io) {
    const socket = window.__navSocket || io();
    window.__navSocket = socket;
    socket.on("connection-status", paintConnection);
    // Cảnh báo từ máy chủ app (27-11-2026): vd lên quà mà cảnh FX không có trong OBS / Studio chưa mở (obs.js).
    socket.on("canh-bao-app", ({ chu } = {}) => {
      if (!chu) return;
      const o = document.createElement("div");
      o.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2000;max-width:420px;padding:12px 14px;border-radius:12px;background:#2a1216;border:1px solid rgba(255,80,80,.7);color:#ffd0d0;font-size:13px;font-weight:600;line-height:1.45;box-shadow:0 10px 30px rgba(0,0,0,.5);cursor:pointer";
      o.textContent = "⚠ " + String(chu);
      o.title = "Bấm để đóng";
      o.onclick = () => o.remove();
      document.body.append(o);
      setTimeout(() => o.remove(), 30000);
    });
    socket.on("effects-state", ({ enabled }) => paintEffects(enabled));
    // Phiên TikTok có thể hết hạn, hoặc được đăng xuất từ Bảng điều khiển — cửa
    // sổ này phải theo, chứ không hiện mãi một cái tên đã cũ.
    socket.on("account-state", paintAccount);
    fetch("/api/connection").then((r) => r.json()).then(paintConnection).catch(() => {});
  }

  fetch("/api/controls")
    .then((r) => r.json())
    .then((c) => {
      paintEffects(c.effectsEnabled);
      paintAccount(c.account);
      if (c.authEnabled) mountAppLogout();
    })
    .catch(() => {});

  // Nạp sẵn ảnh đại diện cho toàn bộ clip, một lần, lúc máy rảnh.
  //
  // Thanh bên chuyển trang bằng thẻ <a> thật, nên mỗi lần đổi mục là dựng lại
  // cả trang: ô nào chưa có ảnh trong kho thì phải giải mã clip ngay tại chỗ, và
  // CPU vọt lên đúng vào giây vừa bấm. Nạp trước một lượt thì mọi lần chuyển sau
  // đó chỉ còn là đọc ảnh có sẵn.
  //
  // Đặt ở thanh bên vì đây là thứ duy nhất có mặt trên mọi trang — cửa sổ nào mở
  // trước thì cửa sổ đó nạp. Lần chạy sau thấy kho đã đủ nên chỉ tốn đúng một
  // lần đọc danh sách khoá; xem Thumbs.warm().
  //
  // Hoãn một quãng rồi mới bắt đầu: lúc trang vừa mở còn đang dựng lưới ô và
  // nối socket, chen thêm việc giải mã vào đó là tự tay tạo ra cái khựng mà
  // việc nạp sẵn sinh ra để tránh.
  const WARM_AFTER_MS = 4000;
  if (window.Thumbs) {
    setTimeout(async () => {
      const [videos, slots] = await Promise.all([
        fetch("/api/videos").then((r) => r.json()).catch(() => []),
        fetch("/api/deck").then((r) => r.json()).catch(() => []),
      ]);
      // Thư viện luôn dùng mốc 80%; ô deck dùng mốc riêng của nó nếu đã chỉnh.
      Thumbs.warm([
        ...videos.map((v) => ({ filename: v.filename, percent: 80 })),
        ...slots.map((s) => ({ filename: s.video_filename, percent: s.thumbnail_percent ?? 80 })),
      ]);
    }, WARM_AFTER_MS);
  }
})();

// Nút "Chèn vào OBS" cạnh mọi ô URL OBS (04-11-2026, chủ) — một file dùng chung, trang nào có thanh bên là có.
(function () {
  if (document.querySelector('script[src^="/shared/chen-obs.js"]')) return;
  const s = document.createElement("script");
  s.src = "/shared/chen-obs.js?v=20261104";
  s.defer = true;
  document.head.appendChild(s);
})();
