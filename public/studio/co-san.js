// Tab 🧰 Có sẵn — thư viện hiệu ứng dựng sẵn cho nhà sáng tạo: bấm một thẻ là chèn vào
// dòng thời gian TẠI ĐẦU PHÁT, không tốn tiền AI. Chèn xong chỉnh tiếp bằng tay như mọi track.
(() => {
  const { $, s, thoat, thongBao } = FX;
  const r2 = (x) => Number(x.toFixed(2));
  // keyframe filter: 0 → đỉnh (kiểu `ease`) → giữ → về 0
  const kfDinh = (t, ten, dinh, { len = 0.3, giu = 1.5, ve = 0.5, ease = "out", trungTinh = 0 } = {}) => [
    { t: r2(t), [ten]: trungTinh },
    { t: r2(t + len), [ten]: dinh, ease },
    { t: r2(t + len + giu), [ten]: dinh },
    { t: r2(t + len + giu + ve), [ten]: trungTinh, ease: "inOut" },
  ];
  const filter = (mau, kfs, them = {}) => ({ loai: "filter", nguon: "CAM_IDOL", mau, keyframes: kfs, ...them });
  const cam = (ten, kfs) => ({ loai: "nguon", nguon: "CAM_IDOL", ten, keyframes: kfs });
  const cam0 = (t) => ({ t: r2(t), dx: 0, dy: 0, scale: 1, xoay: 0 });
  const camK = (t, o, ease) => ({ t: r2(t), dx: 0, dy: 0, scale: 1, xoay: 0, ...o, ...(ease ? { ease } : {}) });
  const am = (t, ten) => ({ loai: "su-kien", t: r2(t), viec: "am-thanh", am: ten, amLuong: 1 });
  const kfEl = (t, x, y, o = {}) => ({ t: r2(t), x, y, xoay: 0, scale: 1, opacity: 1, ...o });

  // Track nền SAU camera (bối cảnh): hiện nhanh, giữ, mờ ra.
  const nenSau = (t, giay, anh, ten) => ({ loai: "nen", lop: "sau", anh, vua: "cover", ten, keyframes: [
    { t: r2(t), opacity: 0, scale: 1 }, { t: r2(t + 0.1), opacity: 1, scale: 1, ease: "out" },
    { t: r2(t + giay), opacity: 1, scale: 1.05 }, { t: r2(t + giay + 0.3), opacity: 0, scale: 1.05, ease: "inOut" }] });

  // 💣 Combo: bom bay tới → nổ → idol (đã tách nền) văng ra xa xoay tít trên chiến trường → bay về.
  async function comboBom(t) {
    await FX.api(`/api/bo/${s.bo.id}/chep-co-san`, { ten: "bom.png" });
    s.tep = [...new Set([...(s.tep || []), "bom.png"])];
    let el = s.bo.elements.find((e) => e.anh === "bom.png");
    if (!el) {
      el = { id: FX.idElementMoi("bom"), ten: "Quả bom", anh: "bom.png", kichThuoc: 0.26 };
      s.bo.elements.push(el);
    }
    const no = t + 0.9; // lúc nổ
    const xa = { x: 0.84, y: 0.07 }; // chỗ idol bị văng tới (góc trên phải)
    const mat = no + 1.2; // lúc idol mất hút → lóe sao
    const ve = no + 2.35, cham = ve + 0.4; // rơi lại từ trên xuống, chạm đất
    const toi = (p, o) => ({ dx: p.x - 0.5, dy: p.y - 0.5, ...o });
    return [
      nenSau(no - 0.05, cham - no + 0.35, null, "Chiến trường"),
      { loai: "tach-nen", nguon: "CAM_IDOL", cach: "ai", t: r2(no - 0.05), giay: r2(cham - no + 0.4) },
      { loai: "overlay", element: el.id, keyframes: [
        kfEl(t, 1.2, -0.12, { scale: 0.6 }), kfEl(no - 0.02, "@ma.x", "@ma.y", { xoay: 600, ease: "in" }), kfEl(no, "@ma.x", "@ma.y", { xoay: 610, opacity: 0 })] },
      am(t, "vut"),
      { loai: "su-kien", t: r2(no), viec: "no-lon", tai: "@ma", co: 0.45 },
      am(no, "bum"),
      { loai: "su-kien", t: r2(no), viec: "chop", mau: "#ffd8a0", giay: 0.3, doManh: 0.75 },
      { loai: "su-kien", t: r2(no), viec: "rung", nguon: "CAM_IDOL", giay: 0.7, bienDo: 0.03 },
      cam("Văng xa xoay tít → mất hút → rơi về", [
        cam0(no),
        camK(no + 0.95, toi({ x: 0.8, y: 0.1 }, { scale: 0.07, xoay: 1080 }), "out"),
        camK(mat - 0.05, toi(xa, { scale: 0.025, xoay: 1200 }), "in"),
        camK(mat, toi(xa, { scale: 0.001, xoay: 1230 })), // tắt hẳn — chỉ còn ánh sao
        camK(ve, { dy: -0.9, xoay: 1440 }, "nhay"), // dời lên trên khung lúc đang ẩn
        camK(cham, { xoay: 1440 }, "in")]),
      { loai: "su-kien", t: r2(mat), viec: "loe-sao", tai: xa, co: 0.13, mau: "#9fdcff" },
      am(mat - 0.02, "kieng"),
      am(cham, "bop"),
      { loai: "su-kien", t: r2(cham), viec: "rung", nguon: "CAM_IDOL", giay: 0.35, bienDo: 0.02 },
    ];
  }

  // 🍳 Combo đập chảo: chảo vụt xuống đỉnh đầu → BOONG + khói bụp → idol (đã tách nền) bẹp dí sát đất →
  // dính vào chảo bị nhấc lên → bong ra, đung đưa qua lại như tờ giấy rơi → chạm đất bịch → nằm một nhịp → bung lại.
  // Toạ độ camera tính như khung camera phủ kín màn hình: bẹp sát đất thì dy = (1 - sy) / 2.
  async function comboChao(t) {
    await FX.api(`/api/bo/${s.bo.id}/chep-co-san`, { ten: "chao.png" });
    s.tep = [...new Set([...(s.tep || []), "chao.png"])];
    let el = s.bo.elements.find((e) => e.anh === "chao.png");
    if (!el) {
      el = { id: FX.idElementMoi("chao"), ten: "Cái chảo", anh: "chao.png", kichThuoc: 0.9 };
      s.bo.elements.push(el);
    }
    el.kichThuoc = Math.max(el.kichThuoc || 0, 0.9);
    const BEP = { sx: 1.35, sy: 0.16 }; // hình bẹp dí
    // Chảo vẽ góc nhìn 3D (cán chĩa về phía người xem): tâm miệng chảo ở giữa hình, đáy chảo cách tâm
    // 0,294 bề rộng hình (chao.png ảnh thực tế 21-11; chao.svg cũ là 123/400) → theo chiều cao màn hình 9:16
    // với kichThuoc 0.9 là 0,294 × 0,9 × 9/16 ≈ 0.149. Miệng chảo = 76% bề ngang ảnh (svg cũ 85%) nên cỡ 0.8 → 0.9.
    const R_CHAO = 0.149;
    const CHAM = "@ma.y-0.31"; // tâm chảo lúc đáy chảo chạm đỉnh đầu
    const dap = t + 0.62; // lúc chảo chạm đầu
    const nhac = dap + 0.85; // chảo nhấc idol dính theo lên tới đây
    const bong = nhac + 0.2; // idol bong khỏi chảo, bắt đầu rơi
    const dat = bong + 1.6; // chạm đất
    const bung = dat + 0.75; // bung lại
    const xong = bung + 0.6;
    const yNhac = 0.42; // tâm idol lúc dính chảo trên cao
    const camB = (tt, o, ease) => camK(tt, { sx: 1, sy: 1, ...o }, ease);
    const bep = (tt, o, ease) => camB(tt, { ...BEP, dy: (1 - BEP.sy) / 2, ...o }, ease);
    const xChao = "@ma.x+0.06";
    const ep = (sy) => r2(1 - sy * 0.95 - R_CHAO); // tâm chảo khi đè lên idol đang bẹp cỡ sy
    // Idol bị ép quá tay rồi rung như thạch mới nằm yên (giãn ngang ngược chiều ép dọc).
    const THACH = [[0.05, 1.55, 0.1], [0.11, 1.26, 0.21], [0.17, 1.43, 0.13], [0.23, 1.31, 0.18], [0.3, 1.37, 0.15], [0.38, 1.35, 0.16]];
    // Cú bổ (người cầm chảo đứng phía ống kính): chảo bay vào → giơ cao, kéo về gần ống kính nên TO ra
    // (lấy đà, chậm lại) → bổ xuống xa dần về đầu idol nên NHỎ lại về cỡ thật, thật nhanh.
    // Chỉ nghiêng nhẹ — chảo 3D xoay tròn trên mặt phẳng trông giả.
    const GIO = ["@ma.x+0.14", "@ma.y-0.55"];
    const boXuong = [
      kfEl(t, 1.25, -0.3, { xoay: 18, scale: 1.5 }),
      kfEl(t + 0.3, "@ma.x+0.18", "@ma.y-0.5", { xoay: -6, scale: 1.3, ease: "out" }),
      kfEl(dap - 0.12, ...GIO, { xoay: -14, scale: 1.4, ease: "inOut" }), // giơ cao hết cỡ, sát ống kính
      kfEl(dap, xChao, CHAM, { xoay: 3, ease: "in" }), // chạm đỉnh đầu
    ];
    // Vệt mờ: hai bóng chảo trễ nhịp, mờ dần — chỉ hiện lúc bổ xuống.
    const bong_ = (tre, mo) => ({ loai: "overlay", element: el.id, ten: "Vệt mờ chảo", keyframes: [
      kfEl(dap - 0.12 + tre, ...GIO, { xoay: -14, scale: 1.4, opacity: 0 }),
      kfEl(dap - 0.1 + tre, ...GIO, { xoay: -14, scale: 1.4, opacity: mo }),
      kfEl(dap + tre, xChao, CHAM, { xoay: 3, opacity: mo, ease: "in" }),
      kfEl(dap + tre + 0.03, xChao, CHAM, { xoay: 3, opacity: 0 })] });
    return [
      nenSau(dap - 0.03, xong - dap + 0.05, null, "Căn bếp"),
      { loai: "tach-nen", nguon: "CAM_IDOL", cach: "ai", t: r2(dap - 0.03), giay: r2(xong - dap + 0.1) },
      bong_(0.05, 0.18),
      bong_(0.025, 0.35),
      { loai: "overlay", element: el.id, keyframes: [
        ...boXuong,
        // đè xuống theo idol, dội lên theo nhịp thạch, chảo còn ngân rung
        // khựng ở đỉnh đầu một chút: OBS áp transform camera trễ vài chục ms, chảo đè sớm sẽ lún qua mặt
        kfEl(dap + 0.04, xChao, CHAM, { xoay: 1 }),
        ...THACH.map(([d, , sy], i) => kfEl(dap + d + 0.04, xChao, ep(sy), { xoay: [3, -3, 2, -1.5, 1, 0][i], ease: i ? "inOut" : "out" })),
        kfEl(dap + 0.5, xChao, ep(BEP.sy)),
        kfEl(nhac, xChao, r2(yNhac - 0.06 - R_CHAO), { xoay: 4, ease: "inOut" }), // nhấc lên, idol dính theo
        kfEl(bong + 0.05, xChao, r2(yNhac - 0.1 - R_CHAO), { xoay: -6, ease: "out" }),
        kfEl(bong + 0.5, 1.35, -0.4, { xoay: 30, scale: 1.5, ease: "in" }), // rút về phía ống kính, ra khỏi khung
        kfEl(bong + 0.52, 1.35, -0.4, { xoay: 30, scale: 1.5, opacity: 0 })] },
      am(t, "vut"),
      am(dap - 0.13, "vut"),
      am(dap, "chao"),
      am(dap, "bop"),
      { loai: "su-kien", t: r2(dap), viec: "chop", mau: "#ffffff", giay: 0.1, doManh: 0.7 },
      { loai: "su-kien", t: r2(dap), viec: "no-sao", tai: { x: "@ma.x+0.06", y: "@ma.y-0.17" }, soHat: 18 },
      { loai: "su-kien", t: r2(dap + 0.03), viec: "khoi-bup", tai: { x: 0.5, y: 0.9 }, co: 0.38, det: 0.3, mau: "#efe9e1" },
      { loai: "su-kien", t: r2(dap + 0.02), viec: "rung", nguon: "CAM_IDOL", giay: 0.35, bienDo: 0.022 },
      cam("Bẹp dí → dính chảo → đung đưa rơi → bung lại", [
        camB(dap),
        ...THACH.map(([d, sx, sy], i) => bep(dap + d, { sx, sy, dy: r2((1 - sy) / 2) }, i ? "inOut" : "out")),
        bep(dap + 0.5),
        bep(nhac, { dy: r2(yNhac - 0.5), sy: 0.18, xoay: 4 }, "inOut"),
        bep(bong, { dy: r2(yNhac - 0.5), xoay: -5 }),
        // rơi như tờ giấy: lắc sang phải (mép phải hếch lên) → sang trái → … biên độ nhỏ dần
        bep(bong + 0.4, { dx: 0.15, dy: 0.04, xoay: -26 }, "inOut"),
        bep(bong + 0.8, { dx: -0.14, dy: 0.16, xoay: 24 }, "inOut"),
        bep(bong + 1.15, { dx: 0.11, dy: 0.27, xoay: -18 }, "inOut"),
        bep(bong + 1.45, { dx: -0.06, dy: 0.36, xoay: 10 }, "inOut"),
        bep(dat, {}, "in"),
        bep(dat + 0.06, { sx: 1.42, sy: 0.12, dy: 0.44 }, "out"),
        bep(dat + 0.16, {}, "out"),
        bep(bung),
        camB(xong, {}, "elastic")]),
      { loai: "su-kien", t: r2(dat), viec: "khoi-bup", tai: { x: 0.5, y: 0.96 }, co: 0.2, det: 0.22, mau: "#e8e1d7" },
      am(dat, "bop"),
      { loai: "su-kien", t: r2(dat), viec: "rung", nguon: "CAM_IDOL", giay: 0.2, bienDo: 0.006 },
      am(bung, "boing"),
    ];
  }

  // Chuyển động Element (áp cho một Element: hình hoặc chữ)
  const CHUYEN_DONG_EL = {
    "bay-toi": { ten: "Bay tới điểm rồi văng", bieu: "🎯", tao: (t) => [
      kfEl(t, 1.25, "@ma.y-0.15", { scale: 0.8 }), kfEl(t + 0.7, "@ma.x", "@ma.y", { xoay: 540, ease: "in" }),
      kfEl(t + 1.2, "@ma.x+0.35", "@ma.y-0.3", { xoay: 760, scale: 0.8, opacity: 0, ease: "out" })] },
    "roi-nay": { ten: "Rơi từ trên xuống, nảy", bieu: "⬇️", tao: (t) => [
      kfEl(t, "@ma.x", -0.15), kfEl(t + 0.6, "@ma.x", "@ma.y-0.05", { ease: "in" }),
      kfEl(t + 1.1, "@ma.x", "@ma.y-0.05", { ease: "elastic" }), kfEl(t + 1.6, "@ma.x", "@ma.y-0.05", { opacity: 0 })] },
    "bat-len": { ten: "Bật lên tại chỗ (pop)", bieu: "💥", tao: (t) => [
      kfEl(t, "@ma.x", "@ma.y-0.12", { scale: 0 }), kfEl(t + 0.35, "@ma.x", "@ma.y-0.12", { scale: 1, ease: "back" }),
      kfEl(t + 1.4, "@ma.x", "@ma.y-0.12"), kfEl(t + 1.7, "@ma.x", "@ma.y-0.16", { scale: 1.2, opacity: 0, ease: "in" })] },
    "quay-quanh": { ten: "Bay vòng quanh mặt", bieu: "🔄", tao: (t) => {
      const kf = [];
      for (let i = 0; i <= 12; i++) {
        const g = (i / 12) * Math.PI * 2;
        kf.push(kfEl(t + i * 0.18, `@ma.x${Math.cos(g) * 0.28 + 0.13 >= 0 ? "+" : ""}${(Math.cos(g) * 0.28 + 0.13).toFixed(3)}`, `@ma.y${Math.sin(g) * 0.16 - 0.03 >= 0 ? "+" : ""}${(Math.sin(g) * 0.16 - 0.03).toFixed(3)}`, { xoay: i * 30, opacity: i === 12 ? 0 : 1 }));
      }
      return kf;
    } },
    "luot-ngang": { ten: "Lướt ngang qua màn hình", bieu: "➡️", tao: (t) => [
      kfEl(t, -0.25, 0.35, { xoay: -10 }), kfEl(t + 1.4, 1.25, 0.3, { xoay: 10, ease: "inOut" })] },
    "phong-mat": { ten: "Phóng to rồi biến mất", bieu: "🔍", tao: (t) => [
      kfEl(t, 0.5, 0.45, { scale: 0.3, opacity: 0 }), kfEl(t + 0.25, 0.5, 0.45, { scale: 1, ease: "back" }),
      kfEl(t + 1.2, 0.5, 0.45, { scale: 1.1 }), kfEl(t + 1.6, 0.5, 0.45, { scale: 3, opacity: 0, ease: "in" })] },
    "rung-tai-cho": { ten: "Rung lắc tại chỗ", bieu: "〰️", tao: (t) => {
      const kf = [kfEl(t, "@ma.x", "@ma.y-0.12", { scale: 0 }), kfEl(t + 0.2, "@ma.x", "@ma.y-0.12", { ease: "back" })];
      for (let i = 1; i <= 8; i++) kf.push(kfEl(t + 0.2 + i * 0.08, "@ma.x", "@ma.y-0.12", { xoay: i % 2 ? 12 : -12 }));
      kf.push(kfEl(t + 1.1, "@ma.x", "@ma.y-0.12", { opacity: 0 }));
      return kf;
    } },
  };

  const CHU = [["BỐP!", "#ffe066", "#d62828"], ["ÁI DA!", "#ffffff", "#e63946"], ["WOW!", "#80ffdb", "#3a0ca3"], ["HAHA", "#ffd6a5", "#9d0208"], ["CẢM ƠN!", "#ffc8dd", "#7209b7"]];

  const NHOM = [
    { ten: "Tác động lên mặt", goiY: "cần phần phụ trợ biến dạng mặt", ds: [
      { ten: "Má sưng", bieu: "😮‍💨", tao: (t) => [filter("phong-ma", kfDinh(t, "do_manh", 0.85, { ease: "elastic", giu: 2 }), { tam: "@ma", co: { do_do: 0.55 } })] },
      { ten: "Trán u cục", bieu: "🤕", tao: (t) => [filter("phong-ma", kfDinh(t, "do_manh", 1.1, { ease: "elastic", giu: 2 }), { tam: "@tran", co: { do_do: 0.7 } })] },
      { ten: "Mặt móp", bieu: "🫠", tao: (t) => [filter("lom", kfDinh(t, "do_manh", 0.8, { ease: "back" }), { tam: "@ma" })] },
      { ten: "Xoáy chóng mặt", bieu: "😵‍💫", tao: (t) => [filter("xoay-xoan", [{ t: r2(t), do_manh: 0 }, { t: r2(t + 0.8), do_manh: 2.2, ease: "inOut" }, { t: r2(t + 1.6), do_manh: 0, ease: "inOut" }], { tam: "@ma" })] },
      { ten: "Gợn sóng", bieu: "🌊", tao: (t) => [filter("song", kfDinh(t, "do_manh", 0.8, { giu: 1.2 }), { tam: "@ma" })] },
    ] },
    { ten: "Màu & màn hình", goiY: "màu sắc có sẵn trong OBS; nhiễu / mờ / che mờ cần phần phụ trợ", ds: [
      { ten: "Glitch", bieu: "📺", tao: (t) => [
        filter("tach-mau", [0, 0.06, 0.12, 0.2, 0.3, 0.42, 0.55].map((d, i) => ({ t: r2(t + d), do_manh: [0, 0.9, 0.2, 1, 0.3, 0.8, 0][i] }))),
        { loai: "su-kien", t: r2(t), viec: "rung", nguon: "CAM_IDOL", giay: 0.5, bienDo: 0.008 }, am(t, "re")] },
      { ten: "Mờ choáng", bieu: "🥴", tao: (t) => [filter("mo", kfDinh(t, "do_manh", 0.7, { len: 0.4, giu: 1 }))] },
      { ten: "Vỡ hạt", bieu: "🧩", tao: (t) => [filter("kham", kfDinh(t, "do_manh", 0.6, { len: 0.2, giu: 0.8 }))] },
      { ten: "Đỏ rực (giận)", bieu: "😡", tao: (t) => [filter("mau-sac", [
        { t: r2(t), brightness: 0, contrast: 0, saturation: 0, hue_shift: 0 }, { t: r2(t + 0.3), brightness: 0.05, contrast: 0.3, saturation: 1.2, hue_shift: -12, ease: "out" },
        { t: r2(t + 2), brightness: 0.05, contrast: 0.3, saturation: 1.2, hue_shift: -12 }, { t: r2(t + 2.6), brightness: 0, contrast: 0, saturation: 0, hue_shift: 0, ease: "inOut" }])] },
      { ten: "Đen trắng (hồi tưởng)", bieu: "🎞", tao: (t) => [filter("mau-sac", kfDinh(t, "saturation", -1, { len: 0.4, giu: 2 }))] },
      { ten: "Tối sầm", bieu: "🌑", tao: (t) => [filter("mau-sac", kfDinh(t, "brightness", -0.6, { len: 0.3, giu: 1.5 }))] },
      { ten: "Chớp trắng", bieu: "⚡", tao: (t) => [{ loai: "su-kien", t: r2(t), viec: "chop", mau: "#ffffff", giay: 0.3, doManh: 0.9 }] },
      { ten: "Chớp đỏ", bieu: "🟥", tao: (t) => [{ loai: "su-kien", t: r2(t), viec: "chop", mau: "#ff1744", giay: 0.4, doManh: 0.6 }] },
    ] },
    { ten: "Chuyển động camera", goiY: "chạy ngay, không cần cài thêm", ds: [
      { ten: "Zoom giật", bieu: "🔎", tao: (t) => [cam("Zoom giật", [cam0(t), camK(t + 0.1, { scale: 1.25 }, "out"), camK(t + 0.6, {}, "elastic")])] },
      { ten: "Zoom từ từ (kịch tính)", bieu: "🎬", tao: (t) => [cam("Zoom kịch tính", [cam0(t), camK(t + 1.4, { scale: 1.45 }, "inOut"), camK(t + 2.6, { scale: 1.45 }), camK(t + 3.2, {}, "inOut")])] },
      { ten: "Lắc mạnh", bieu: "📳", tao: (t) => [{ loai: "su-kien", t: r2(t), viec: "rung", nguon: "CAM_IDOL", giay: 0.6, bienDo: 0.03 }] },
      { ten: "Nảy lên", bieu: "🦘", tao: (t) => [cam("Nảy", [cam0(t), camK(t + 0.15, { dy: -0.06 }, "out"), camK(t + 0.75, {}, "elastic")])] },
      { ten: "Lắc lư", bieu: "🙃", tao: (t) => [cam("Lắc lư", [cam0(t), ...[-7, 7, -5, 4, -2, 0].map((g, i) => camK(t + 0.15 * (i + 1), { xoay: g }, "inOut"))])] },
      { ten: "Xoay vòng 360°", bieu: "🌀", tao: (t) => [cam("Xoay vòng", [cam0(t), camK(t + 0.5, { xoay: 180, scale: 0.7 }, "in"), camK(t + 1, { xoay: 360 }, "out"), camK(t + 1.01, {})])] },
      { ten: "Bị đẩy văng", bieu: "💨", tao: (t) => [cam("Bị đẩy văng", [cam0(t), camK(t + 0.15, { dx: 0.22, xoay: 8 }, "out"), camK(t + 0.9, {}, "elastic")])] },
      { ten: "Lộn ngược", bieu: "🔃", tao: (t) => [cam("Lộn ngược", [cam0(t), camK(t + 0.4, { xoay: 180 }, "back"), camK(t + 1.8, { xoay: 180 }), camK(t + 2.2, { xoay: 360 }, "back"), camK(t + 2.21, {})])] },
    ] },
    { ten: "Tách nền & bối cảnh", goiY: "tách người khỏi phông rồi đặt bối cảnh phía sau", ds: [
      { ten: "Bom nổ — chiến trường (combo)", bieu: "💣", combo: "bom" },
      { ten: "Đập chảo — bẹp dí (combo)", bieu: "🍳", combo: "chao" },
      { ten: "Tách nền sau người", bieu: "✂️", tao: (t) => [{ loai: "tach-nen", nguon: "CAM_IDOL", cach: "ai", t: r2(t), giay: 3 }] },
      { ten: "Tách phông xanh", bieu: "🟩", tao: (t) => [{ loai: "tach-nen", nguon: "CAM_IDOL", cach: "phong-xanh", t: r2(t), giay: 3 }] },
      { ten: "Nền phía sau người", bieu: "🏞", tao: (t) => [nenSau(t, 3, null, "Bối cảnh")] },
    ] },
    { ten: "Hạt & mưa", goiY: "hình trên OBS — chạy ngay, không cần cài thêm", ds: [
      { ten: "Nổ lớn", bieu: "💥", tao: (t) => [{ loai: "su-kien", t: r2(t), viec: "no-lon", tai: "@ma", co: 0.35 }, am(t, "bum"), { loai: "su-kien", t: r2(t), viec: "rung", nguon: "CAM_IDOL", giay: 0.6, bienDo: 0.025 }] },
      { ten: "Khói bụp", bieu: "💨", tao: (t) => [{ loai: "su-kien", t: r2(t), viec: "khoi-bup", tai: "@ma", co: 0.22, det: 0.35, mau: "#efe9e1" }, am(t, "bop")] },
      { ten: "Lóe sao bay mất", bieu: "✦", tao: (t) => [{ loai: "su-kien", t: r2(t), viec: "loe-sao", tai: "@dau", co: 0.11, mau: "#9fdcff" }, am(t, "kieng")] },
      { ten: "Nổ sao ở má", bieu: "✨", tao: (t) => [{ loai: "su-kien", t: r2(t), viec: "no-sao", tai: "@ma", soHat: 26 }] },
      { ten: "Mưa tim", bieu: "💖", tao: (t) => [{ loai: "su-kien", t: r2(t), viec: "mua", kieu: "tim", giay: 3, matDo: 0.5 }, am(t, "ting")] },
      { ten: "Pháo giấy", bieu: "🎊", tao: (t) => [{ loai: "su-kien", t: r2(t), viec: "mua", kieu: "giay", giay: 2.5, matDo: 0.7 }, am(t, "bum")] },
      { ten: "Mưa sao", bieu: "⭐", tao: (t) => [{ loai: "su-kien", t: r2(t), viec: "mua", kieu: "sao", giay: 2.5, matDo: 0.4 }, am(t, "ting")] },
    ] },
    { ten: "Âm thanh", goiY: "tạo sẵn, không cần tệp", ds: Object.entries(AmTongHop.AM_CO_SAN).map(([k, v]) => ({ ten: v, bieu: "🔊", nghe: k, tao: (t) => [am(t, k)] })) },
  ];

  // ---------------- vẽ tab ----------------
  function the(id, o) {
    return `<button class="the-cs" data-id="${id}" title="${thoat(o.ten)} — bấm để thêm vào chỗ đang xem"><span class="bieu">${o.bieu}</span><span>${thoat(o.ten)}</span>${o.nghe ? '<i data-nghe="' + o.nghe + '">▶</i>' : ""}</button>`;
  }
  const bang = {};
  let html = `<p class="mo nho">Bấm một thẻ để thêm vào <b>chỗ đang xem</b> trên dòng thời gian — miễn phí, không dùng AI. Thêm xong sửa tiếp như mọi lớp.</p>`;
  NHOM.forEach((n, i) => {
    html += `<h3>${n.ten} <span class="phu-de">${n.goiY}</span></h3><div class="luoi-cs">`;
    n.ds.forEach((o, j) => {
      bang[`${i}-${j}`] = o;
      html += the(`${i}-${j}`, o);
    });
    html += "</div>";
  });
  html += `<h3>Chữ nổi <span class="phu-de">bật lên cạnh má</span></h3><div class="luoi-cs">`;
  CHU.forEach(([chu], i) => (html += `<button class="the-cs" data-chu="${i}"><span class="bieu chu-mau">${thoat(chu)}</span><span>Chữ “${thoat(chu)}”</span></button>`));
  html += `<button class="the-cs" data-chu="tu-go"><span class="bieu">✏️</span><span>Chữ tự gõ…</span></button></div>`;
  html += `<h3>Chuyển động cho món đồ <span class="phu-de">áp cho món đồ / chữ đang chọn (hoặc cái đầu tiên)</span></h3><div class="luoi-cs">`;
  for (const [k, o] of Object.entries(CHUYEN_DONG_EL)) html += the("el-" + k, o);
  html += "</div>";
  $("ds-co-san").innerHTML = html;

  function chen(tracks, ten) {
    if (!s.bo) return;
    const dau = s.bo.tracks.length;
    s.bo.tracks.push(...tracks);
    s.chon = { track: dau, kf: null };
    FX.doi("bo");
    thongBao(`✓ Đã thêm “${thoat(ten)}” ở giây ${s.t.toFixed(1).replace(".", ",")}`, "ok", 2);
  }

  $("ds-co-san").onclick = (ev) => {
    const nghe = ev.target.dataset?.nghe;
    if (nghe) {
      ev.stopPropagation();
      return AmTongHop.phat(nghe);
    }
    const b = ev.target.closest(".the-cs");
    if (!b || !s.bo) return;
    const t = s.t;
    if (b.dataset.chu !== undefined) {
      let chu, mau, vien;
      // Electron không có prompt() — tạo chữ mẫu rồi sửa nội dung ở bảng thuộc tính bên phải.
      if (b.dataset.chu === "tu-go") [chu, mau, vien] = ["CHỮ CỦA BẠN", "#ffe066", "#111111"];
      else [chu, mau, vien] = CHU[Number(b.dataset.chu)];
      const el = { id: FX.idElementMoi("chu-" + chu), ten: chu, chu, mau, vien, kichThuoc: 0.32 };
      s.bo.elements.push(el);
      return chen([{ loai: "overlay", element: el.id, keyframes: CHUYEN_DONG_EL["bat-len"].tao(t).map((k) => ({ ...k, x: "@ma.x+0.12", y: k.y })) }], "Chữ " + chu);
    }
    const id = b.dataset.id;
    if (id.startsWith("el-")) {
      const cd = CHUYEN_DONG_EL[id.slice(3)];
      const trChon = s.bo.tracks[s.chon.track];
      const el = (trChon?.loai === "overlay" && s.bo.elements.find((e) => e.id === trChon.element)) || s.bo.elements[0];
      if (!el) return thongBao("Chưa có món đồ nào — kéo ảnh vào, vẽ ở 🎨 Vẽ hình, hoặc thêm một Chữ nổi trước.", "loi");
      return chen([{ loai: "overlay", element: el.id, keyframes: cd.tao(t) }], cd.ten + " · " + (el.ten || el.id));
    }
    const o = bang[id];
    // Combo nào cũng dời camera ~4,7 giây. Chèn chồng lên chuyển động camera đã có (bấm combo 2 lần,
    // hay chèn combo Chảo vào bộ Bom) thì lúc chạy hai cái giành nhau → hiệu ứng hỏng. Chặn từ đây.
    if (o.combo) {
      const dang = NoiSuy.camChiem(s.bo.tracks, t, t + 4.7);
      if (dang.length) {
        return thongBao(`Đoạn ${t.toFixed(2)}–${(t + 4.7).toFixed(2)}s đã có chuyển động camera “${thoat(dang[0].ten || "Camera")}”` +
          ` — thêm combo nữa là hai cái giành camera, người giật lung tung. Muốn có cả hai thì tạo hiệu ứng mới, hoặc kéo chỗ đang xem ra sau đoạn đó.`, "loi", 10);
      }
    }
    if (o.combo === "bom") {
      return comboBom(t).then((tracks) => {
        chen(tracks, o.ten);
        // Bối cảnh chiến trường chưa có hình → mở 🎨 Tạo hình, điền sẵn mô tả để AI vẽ.
        FX.moTab("tao-hinh");
        document.querySelector('#th-loai [data-v="nen"]')?.click();
        $("th-mo-ta").value = "Chiến trường đổ nát sau trận đánh: nhà cửa sập, khói lửa bốc lên, đất cháy xém, bầu trời đỏ cam u ám, phong cách hoạt hình điện ảnh";
        thongBao("💣 Đã thêm combo Bom nổ. Bước tiếp: bấm 🎨 Vẽ để AI vẽ chiến trường (hoặc kéo ảnh của bạn vào), rồi bấm “+ Nền phía sau” trên hình đó.", "ok", 9);
      }).catch((e) => thongBao(thoat(e.message), "loi"));
    }
    if (o.combo === "chao") {
      return comboChao(t).then((tracks) => {
        chen(tracks, o.ten);
        FX.moTab("tao-hinh");
        document.querySelector('#th-loai [data-v="nen"]')?.click();
        $("th-mo-ta").value = "Căn bếp hoạt hình ấm cúng: tủ bếp gỗ, bếp ga, nồi niêu treo tường, sàn gạch ô vuông, ánh đèn vàng, phong cách hoạt hình 2D tươi sáng";
        thongBao("🍳 Đã thêm combo Đập chảo. Bước tiếp: bấm 🎨 Vẽ để AI vẽ căn bếp (hoặc kéo ảnh của bạn vào), rồi bấm “+ Nền phía sau” trên hình đó.", "ok", 9);
      }).catch((e) => thongBao(thoat(e.message), "loi"));
    }
    chen(o.tao(t), o.ten);
  };
})();
