// Thiết kế hiệu ứng video User — DÒ ĐOẠN CAO TRÀO của một bài nhạc (21-11-2026, chủ yêu cầu: chọn nhạc ở
// wizard xong thì tự chèn đoạn cao trào thay vì nhạc "ting ting" của mẫu).
//
//   FX.vuCaoTrao.tim(buf, doDai) → { tu, den, diem: Float32Array (đường năng lượng 0..1, mỗi ô KHUNG giây), khung }
//     buf   AudioBuffer đã giải mã
//     doDai số giây cần (độ dài video). Bài ngắn hơn → { tu: 0, den: null } (lặp cả bài như cũ).
//
// Cách làm (chạy trên máy, không gọi AI, ~50 ms cho bài 4 phút):
//   1. Trộn về mono, chia ô 0,1 s → độ to RMS (dB, chuẩn hoá theo bài) + "độ dồn nhịp" (spectral-flux thô:
//      phần tăng năng lượng dương giữa hai ô liên tiếp, đo trên tín hiệu đã lọc thông cao để bắt trống/hi-hat).
//   2. Điểm mỗi ô = 0,7 × độ to + 0,3 × độ dồn nhịp, làm mượt 1 s.
//   3. Trượt cửa sổ dài `doDai` qua bài, chọn cửa sổ có TRUNG BÌNH điểm cao nhất; phạt nhẹ cửa sổ dính 8 s đầu
//      (intro) và 3 s cuối (đuôi bài) — điệp khúc gần như không bao giờ nằm ở đó.
//   4. Canh điểm bắt đầu: trong [tu − 2 s, tu + 1 s] chọn ô mà độ to tăng mạnh nhất (chỗ nhạc "bùng" lên) —
//      cắt đúng nhịp vào điệp khúc thay vì giữa câu.
// Không phải nhận dạng điệp khúc theo lặp lại giai điệu; với nhạc pop/EDM/nhạc TikTok đoạn to + dồn nhất gần như
// luôn là điệp khúc/drop. Khách vẫn kéo lại được trên dạng sóng (wizard) hoặc hộp ✂ Cắt nhạc (trình sửa).
(() => {
  const FX = window.FX;
  if (!FX) return;
  const KHUNG = 0.1; // giây mỗi ô

  function langMuot(a, n) {
    // Trung bình trượt cửa sổ n ô (đối xứng).
    const ra = new Float32Array(a.length);
    const nua = Math.max(1, Math.floor(n / 2));
    let tong = 0, dem = 0;
    for (let i = 0; i < Math.min(a.length, nua); i++) (tong += a[i]), dem++;
    for (let i = 0; i < a.length; i++) {
      const vao = i + nua, ra_ = i - nua - 1;
      if (vao < a.length) (tong += a[vao]), dem++;
      if (ra_ >= 0) (tong -= a[ra_]), dem--;
      ra[i] = tong / Math.max(1, dem);
    }
    return ra;
  }
  function chuan(a) {
    let lo = Infinity, hi = -Infinity;
    for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const ra = new Float32Array(a.length);
    const k = hi - lo > 1e-9 ? 1 / (hi - lo) : 0;
    for (let i = 0; i < a.length; i++) ra[i] = (a[i] - lo) * k;
    return ra;
  }

  function doNangLuong(buf) {
    const sr = buf.sampleRate;
    const n = buf.length;
    const kenh = [];
    for (let c = 0; c < Math.min(2, buf.numberOfChannels); c++) kenh.push(buf.getChannelData(c));
    const buoc = Math.max(1, Math.round(sr * KHUNG));
    const soO = Math.floor(n / buoc);
    const rms = new Float32Array(soO);
    const cao = new Float32Array(soO); // năng lượng phần tần cao (lọc thông cao bậc 1 ~ 1 kHz)
    const a = Math.exp((-2 * Math.PI * 1000) / sr);
    let truocX = 0, truocY = 0;
    for (let o = 0; o < soO; o++) {
      let s = 0, sc = 0;
      const dau = o * buoc;
      for (let i = dau; i < dau + buoc; i++) {
        let x = 0;
        for (const k of kenh) x += k[i];
        x /= kenh.length;
        s += x * x;
        const y = a * (truocY + x - truocX); // thông cao
        truocX = x;
        truocY = y;
        sc += y * y;
      }
      rms[o] = 10 * Math.log10(s / buoc + 1e-10);
      cao[o] = Math.sqrt(sc / buoc);
    }
    // Độ dồn nhịp: tăng dương của năng lượng tần cao giữa hai ô, làm mượt 0,5 s.
    const flux = new Float32Array(soO);
    for (let o = 1; o < soO; o++) flux[o] = Math.max(0, cao[o] - cao[o - 1]);
    // Độ to chuẩn hoá trong khoảng [p10, p98] của bài — câu lặng / đoạn im không kéo méo thang.
    const sx = Float32Array.from(rms).sort();
    const p10 = sx[Math.floor(sx.length * 0.1)] ?? 0, p98 = sx[Math.floor(sx.length * 0.98)] ?? 0;
    const to = new Float32Array(soO);
    for (let o = 0; o < soO; o++) to[o] = Math.max(0, Math.min(1, (rms[o] - p10) / Math.max(1e-6, p98 - p10)));
    return { to, don: chuan(langMuot(flux, 5)), soO };
  }

  function tim(buf, doDai) {
    const giayBai = buf.duration;
    const L = Math.max(1, Number(doDai) || 15);
    const { to, don, soO } = doNangLuong(buf);
    const diemTho = new Float32Array(soO);
    for (let o = 0; o < soO; o++) diemTho[o] = 0.7 * to[o] + 0.3 * don[o];
    const diem = chuan(langMuot(diemTho, Math.round(1 / KHUNG)));
    if (giayBai <= L + 0.5) return { tu: 0, den: null, diem, khung: KHUNG };

    const w = Math.round(L / KHUNG);
    // Tổng tiền tố → trung bình mỗi cửa sổ O(1).
    const tt = new Float64Array(soO + 1);
    for (let o = 0; o < soO; o++) tt[o + 1] = tt[o] + diem[o];
    const dauIntro = Math.round(8 / KHUNG), duoiBai = soO - Math.round(3 / KHUNG);
    // Thưởng cửa sổ MỞ ĐẦU bằng đoạn to (3 s đầu): video nên vào thẳng cao trào, không mở bằng câu lặng
    // rồi mới bùng (thử 21-11: video 30 s trên bài có 20 s cao trào từng chọn 10 s lặng phía trước).
    const dau = Math.min(w, Math.round(3 / KHUNG));
    const diemCua = new Float32Array(Math.max(0, soO - w + 1));
    let totDiem = -Infinity;
    for (let o = 0; o + w <= soO; o++) {
      let d = (tt[o + w] - tt[o]) / w + 0.15 * ((tt[o + dau] - tt[o]) / dau);
      if (o < dauIntro) d -= 0.08 * (1 - o / dauIntro); // dính intro
      if (o + w > duoiBai) d -= 0.08; // dính đuôi bài
      diemCua[o] = d;
      if (d > totDiem) totDiem = d;
    }
    // Nhiều cửa sổ gần ngang điểm (cao trào dài hơn video) → lấy cái SỚM nhất: vào đúng lúc nhạc bùng.
    let tot = 0;
    for (let o = 0; o < diemCua.length; o++) if (diemCua[o] >= totDiem - 0.012) { tot = o; break; }
    // Canh vào chỗ nhạc bùng lên: tăng độ to (đã mượt 0,3 s) lớn nhất quanh điểm chọn.
    const toMuot = langMuot(to, 3);
    let canh = tot, tang = -Infinity;
    for (let o = Math.max(1, tot - Math.round(2 / KHUNG)); o <= Math.min(soO - w, tot + Math.round(1 / KHUNG)); o++) {
      const dt = toMuot[o] - toMuot[Math.max(0, o - 3)];
      if (dt > tang) (tang = dt), (canh = o);
    }
    const tu = Math.max(0, Math.round(canh * KHUNG * 10) / 10);
    const den = Math.min(Math.round(giayBai * 10) / 10, Math.round((tu + L) * 10) / 10);
    return { tu, den, diem, khung: KHUNG };
  }

  FX.vuCaoTrao = { tim, KHUNG };
})();
