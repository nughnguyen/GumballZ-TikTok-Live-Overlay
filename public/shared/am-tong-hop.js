// Âm thanh có sẵn, tạo bằng WebAudio (không cần tệp, không tốn dung lượng gói .gumballzfx).
// Dùng chung cho lớp phủ OBS và xem trước trong Studio.
(function () {
  const AM_CO_SAN = { bop: "Bốp (đập)", vut: "Vút (bay qua)", ting: "Ting (lấp lánh)", boing: "Boing (nảy)", re: "Rè (glitch)", bum: "Bùm (nổ)", kieng: "Kiiing (lóe sao bay mất)", chao: "Boong (đập chảo)" };
  let ctx = null;
  const lay = () => (ctx = ctx || new AudioContext());

  function nhieu(c, giay) {
    const b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * giay)), c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource();
    s.buffer = b;
    return s;
  }
  function osc(c, kieu, tu, den, giay, to, t, ra = c.destination) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = kieu;
    o.frequency.setValueAtTime(tu, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, den), t + giay);
    g.gain.setValueAtTime(to, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + giay);
    o.connect(g).connect(ra);
    o.start(t);
    o.stop(t + giay + 0.02);
  }
  function locNhieu(c, loai, tanSo, giay, to, t, quet, ra = c.destination) {
    const s = nhieu(c, giay), f = c.createBiquadFilter(), g = c.createGain();
    f.type = loai;
    f.frequency.setValueAtTime(tanSo, t);
    if (quet) f.frequency.exponentialRampToValueAtTime(quet, t + giay);
    g.gain.setValueAtTime(to, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + giay);
    s.connect(f).connect(g).connect(ra);
    s.start(t);
  }

  function phat(ten, amLuong = 1) {
    try {
      const c = lay();
      const t = c.currentTime + 0.005, v = Math.max(0, Math.min(1, amLuong));
      if (ten === "vut") locNhieu(c, "bandpass", 400, 0.35, 0.9 * v, t, 3500);
      else if (ten === "ting") {
        osc(c, "sine", 1760, 1700, 0.5, 0.35 * v, t);
        osc(c, "sine", 2637, 2600, 0.4, 0.2 * v, t + 0.06);
      } else if (ten === "boing") osc(c, "triangle", 180, 520, 0.35, 0.6 * v, t);
      else if (ten === "re") {
        osc(c, "square", 90, 70, 0.3, 0.15 * v, t);
        locNhieu(c, "highpass", 2500, 0.3, 0.35 * v, t);
      } else if (ten === "bum") {
        // nổ thật: tiếng nứt chát + cú đấm trầm + ầm ầm kéo dài, dồn qua bộ nén cho khỏi vỡ tiếng
        const ra = c.createDynamicsCompressor();
        ra.threshold.value = -14;
        ra.ratio.value = 6;
        ra.connect(c.destination);
        locNhieu(c, "highpass", 1800, 0.09, 0.9 * v, t, 0, ra);
        osc(c, "sine", 95, 28, 1.2, 1 * v, t, ra);
        osc(c, "triangle", 60, 22, 0.9, 0.5 * v, t, ra);
        locNhieu(c, "lowpass", 2400, 1.6, 1 * v, t, 70, ra);
        locNhieu(c, "lowpass", 320, 2.2, 0.7 * v, t + 0.12, 60, ra);
      } else if (ten === "kieng") {
        // "kiiing!" lấp lánh kiểu hoạt hình khi bị văng mất hút
        osc(c, "sine", 2093, 2160, 0.7, 0.3 * v, t);
        osc(c, "sine", 3136, 3200, 0.55, 0.16 * v, t + 0.015);
        osc(c, "triangle", 1200, 4200, 0.12, 0.12 * v, t);
        osc(c, "sine", 4186, 4300, 0.35, 0.08 * v, t + 0.05);
      } else if (ten === "chao") {
        // "BOONG!" chảo gang: cú đấm trầm + các hoạ âm lệch (kim loại) ngân dài, rung nhẹ
        const ra = c.createDynamicsCompressor();
        ra.threshold.value = -12;
        ra.ratio.value = 5;
        ra.connect(c.destination);
        osc(c, "sine", 160, 45, 0.3, 0.9 * v, t, ra);
        locNhieu(c, "bandpass", 3200, 0.06, 0.8 * v, t, 0, ra);
        for (const [f, dai, to] of [[310, 1.4, 0.32], [523, 1.2, 0.3], [847, 0.9, 0.22], [1263, 0.7, 0.16], [1790, 0.5, 0.11], [2411, 0.35, 0.08]]) {
          osc(c, "sine", f, f * 0.985, dai, to * v, t, ra);
          osc(c, "sine", f * 1.006, f * 0.99, dai * 0.8, to * 0.5 * v, t, ra); // lệch nhẹ → tiếng rung "oong"
        }
      } else {
        // bop
        osc(c, "sine", 190, 55, 0.25, 0.9 * v, t);
        locNhieu(c, "bandpass", 1800, 0.08, 0.7 * v, t);
      }
    } catch {}
  }
  window.AmTongHop = { phat, AM_CO_SAN };
})();
