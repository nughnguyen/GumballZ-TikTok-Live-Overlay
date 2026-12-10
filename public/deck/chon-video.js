// Hộp "Đổi video" của một ô Stream Deck — dùng chung cho trang /deck và Bảng
// điều khiển, nên đổi ở đâu thì hai nơi cũng giống nhau.
//
// Hai đường vào, đặt cạnh nhau:
//   • Tải video mới từ máy (bấm, hoặc kéo thả file vào hộp).
//   • Chọn một clip đã có trong thư viện — bằng ẢNH, không phải một danh sách
//     tên. Tên file kiểu "GumballZ - Hieu ung 12 OBS" không nói được nó trông ra sao,
//     mà nhận ra clip bằng mắt mới là cách người ta tìm.
//
// Tải lên một clip đã có sẵn trong thư viện thì server trả lại dòng cũ (xem
// server/video-trung.js) và Deck.uploadAndAssign báo cho người dùng biết — nên
// ở đây không phải tự so gì cả.
window.ChonVideo = (function () {
  const THUMB_AT = 80; // cùng mốc với thư viện và mặt ô → dùng chung ảnh đã chụp
  let dangMo = null; // { lop, dong }

  const tenVideo = (v) => (v.display_name || "").trim() || v.original_name || "(không tên)";

  function dong() {
    if (!dangMo) return;
    dangMo.dong();
    dangMo = null;
  }

  function mo(slot) {
    dong();
    window.DeckMenu?.close?.();

    const lop = document.createElement("div");
    lop.className = "gumballz-lop-mo cv-lop fixed inset-0 z-[110] flex items-center justify-center p-3";
    lop.innerHTML = `
      <div class="cv-hop" role="dialog" aria-modal="true" aria-label="Đổi video cho ô">
        <div class="cv-dau">
          <div class="min-w-0">
            <p class="cv-tieu-de">${slot.video_id ? "Đổi video cho ô" : "Chọn video cho ô"}</p>
            <p class="cv-phu"></p>
          </div>
          <button type="button" class="cv-dong" title="Đóng (Esc)" aria-label="Đóng">×</button>
        </div>

        <button type="button" class="cv-tai-len">
          <span class="cv-tai-len-icon" aria-hidden="true">${window.gumballzIcon ? gumballzIcon("import") : "⬆"}</span>
          <span class="cv-tai-len-chu">
            <strong>Tải video mới từ máy</strong>
            <small>Bấm để chọn, hoặc kéo thả file vào đây. Trùng với video đã có thì dùng lại bản cũ.</small>
          </span>
        </button>

        <div class="cv-thu-vien-dau">
          <span class="cv-nhan">${window.gumballzIcon ? gumballzIcon("video-library") : ""}THƯ VIỆN VIDEO <b class="cv-dem"></b></span>
          <input type="search" class="cv-tim" placeholder="Tìm theo tên…" aria-label="Tìm video theo tên" />
        </div>
        <div class="cv-luoi" tabindex="-1"></div>
        <p class="cv-trong hidden">Thư viện chưa có video nào — tải một video lên ở trên.</p>
      </div>`;

    const hop = lop.querySelector(".cv-hop");
    const luoi = lop.querySelector(".cv-luoi");
    const tim = lop.querySelector(".cv-tim");
    const nutTai = lop.querySelector(".cv-tai-len");
    const phu = lop.querySelector(".cv-phu");
    phu.textContent = slot.video_id ? `Đang dùng: ${Deck.labelFor(slot)}` : "Ô đang trống";

    // Ảnh chỉ chụp khi ô ảnh LỌT VÀO khung nhìn: thư viện 60 clip mà xin cả 60
    // ảnh một lúc thì mấy cái đầu tiên — thứ người ta đang nhìn — phải xếp hàng
    // chờ sau cả lũ.
    const quan = new IntersectionObserver(
      (muc) => {
        for (const m of muc) {
          if (!m.isIntersecting) continue;
          quan.unobserve(m.target);
          const img = m.target.querySelector("img");
          Thumbs.get(m.target.dataset.file, THUMB_AT).then((url) => {
            if (!img.isConnected) return;
            if (url) img.src = url;
            m.target.classList.add("da-co-anh");
          });
        }
      },
      { root: luoi, rootMargin: "120px" }
    );

    function veLuoi() {
      const loc = tim.value.trim().toLowerCase();
      const ds = Deck.state.videos.filter((v) => !loc || tenVideo(v).toLowerCase().includes(loc));
      lop.querySelector(".cv-dem").textContent = Deck.state.videos.length ? `· ${Deck.state.videos.length}` : "";
      lop.querySelector(".cv-trong").classList.toggle("hidden", Deck.state.videos.length > 0);
      luoi.replaceChildren();
      for (const v of ds) {
        const o = document.createElement("button");
        o.type = "button";
        o.className = `cv-o${v.id === slot.video_id ? " dang-dung" : ""}`;
        o.dataset.file = v.filename;
        o.title = tenVideo(v);
        o.innerHTML = `<span class="cv-anh"><img class="w-full h-full object-contain" alt="" draggable="false" /></span><span class="cv-ten"></span>`;
        // Cùng cách đóng khung với mặt ô "Tự động": phóng đúng vùng có hình.
        const anh = o.querySelector("img");
        anh.addEventListener("load", () => Deck.khungTuDong(anh), { once: true });
        o.querySelector(".cv-ten").textContent = tenVideo(v);
        if (v.id === slot.video_id) {
          const nhan = document.createElement("span");
          nhan.className = "cv-dang-dung";
          nhan.textContent = "Đang dùng";
          o.querySelector(".cv-anh").append(nhan);
        }
        o.addEventListener("click", async () => {
          if (v.id === slot.video_id) return dong();
          o.classList.add("dang-gan");
          const xong = await Deck.patchSlot(slot.id, { video_id: v.id });
          if (xong) dong();
          else o.classList.remove("dang-gan");
        });
        luoi.append(o);
        quan.observe(o);
      }
      if (!ds.length && Deck.state.videos.length) {
        const p = document.createElement("p");
        p.className = "cv-khong-thay";
        p.textContent = "Không có video nào khớp tên này.";
        luoi.append(p);
      }
    }

    async function taiLen(file) {
      if (!file) return;
      nutTai.disabled = true;
      nutTai.classList.add("dang-tai");
      nutTai.querySelector("strong").textContent = "Đang tải lên…";
      await Deck.uploadAndAssign(slot.id, file);
      dong();
    }

    nutTai.addEventListener("click", () => Deck.pickVideoFile(taiLen));

    // Kéo thả: cả hộp là vùng nhận, để khỏi phải nhắm đúng vào cái nút.
    hop.addEventListener("dragover", (e) => {
      if (![...(e.dataTransfer?.types || [])].includes("Files")) return;
      e.preventDefault();
      nutTai.classList.add("keo-vao");
    });
    hop.addEventListener("dragleave", (e) => {
      if (!hop.contains(e.relatedTarget)) nutTai.classList.remove("keo-vao");
    });
    hop.addEventListener("drop", (e) => {
      e.preventDefault();
      nutTai.classList.remove("keo-vao");
      taiLen(e.dataTransfer?.files?.[0]);
    });

    tim.addEventListener("input", veLuoi);
    lop.querySelector(".cv-dong").addEventListener("click", dong);
    lop.addEventListener("mousedown", (e) => {
      if (e.target === lop) dong();
    });
    const phim = (e) => {
      if (e.key === "Escape") dong();
    };
    document.addEventListener("keydown", phim);

    document.body.append(lop);
    window.chotHoatAnhVao?.(lop);
    veLuoi();
    // Nhảy tới clip đang dùng — thư viện dài thì nó thường nằm tít dưới.
    luoi.querySelector(".dang-dung")?.scrollIntoView({ block: "center" });

    dangMo = {
      lop,
      dong() {
        quan.disconnect();
        document.removeEventListener("keydown", phim);
        lop.remove();
      },
    };

    // Thư viện có thể vừa đổi ở cửa sổ khác (tải thêm, đổi tên) — nạp lại rồi
    // vẽ lại, không bắt người dùng chờ trước khi thấy gì.
    Deck.loadVideos()
      .then(() => {
        if (dangMo?.lop === lop) veLuoi();
      })
      .catch(() => {});
  }

  return { mo, dong };
})();
