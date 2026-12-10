// Khung xem trước giữa màn hình — vẽ được ở BẤT KỲ thời điểm t nào (kéo đầu phát là thấy ngay).
//   • lớp nền (WebGL): ảnh chụp OBS hoặc mặt mẫu + MỌI filter camera (phồng, lõm, xoáy, gợn,
//     tách màu, mờ, khảm, màu sắc — cùng công thức với obs-shaders/) + chuyển động nguồn camera
//     (dời / phóng / xoay quanh tâm, rung);
//   • lớp trên (2D): đúng mã vẽ của lớp phủ OBS (shared/ve-lop-phu.js) + tay nắm chỉnh sửa.
// Chỉnh trực tiếp trên khung:
//   Element  — kéo thân = dời, kéo ô vuông góc = phóng to / thu nhỏ, kéo chấm tròn trên = xoay;
//   Camera   — chọn track "Chuyển động camera" rồi kéo trên khung = dời, lăn chuột = phóng,
//              Shift + lăn = xoay;
//   Điểm     — kéo vòng đỏ = dời điểm khoanh, lăn chuột trên vòng = đổi cỡ.
// Mọi thao tác ghi vào keyframe TẠI ĐẦU PHÁT (có sẵn thì sửa, chưa có thì thêm).
(() => {
  const { $, s } = FX;
  const cvSau = $("cv-sau"), cvNen = $("cv-nen"), cvTren = $("cv-tren");
  const cSau = cvSau.getContext("2d");
  const c2 = cvTren.getContext("2d");
  const gl = cvNen.getContext("webgl", { premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: true });
  const nenTam = document.createElement("canvas");
  let W = 0, H = 0, canTaiNen = true;
  const SO_O = 6; // tối đa 6 filter xem trước cùng lúc

  // ---------------- WebGL ----------------
  const VS = "attribute vec2 p; varying vec2 uv; void main(){ uv = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }";
  const FS = `precision mediump float;
uniform sampler2D tex; uniform vec2 kich; uniform float tg;
uniform float kieu[${SO_O}]; uniform vec4 a[${SO_O}]; uniform vec4 b[${SO_O}];
uniform vec4 bienDoi; // dx, dy (px), phóng k, xoay (rad)
uniform vec2 gian; // giãn riêng ngang / dọc (ép bẹp)
uniform float laMau, tachNen; // nền là mặt mẫu (ảnh có alpha) · đang tách nền
varying vec2 uv;
vec3 doiTong(vec3 c, float goc) {
  const mat3 sangYiq = mat3(.299,.596,.211, .587,-.274,-.523, .114,-.322,.312);
  const mat3 yiqSang = mat3(1.,1.,1., .956,-.272,-1.106, .621,-.647,1.703);
  vec3 y = sangYiq * c; float h = atan(y.z, y.y) + goc; float m = length(y.yz);
  return yiqSang * vec3(y.x, m*cos(h), m*sin(h));
}
void main(){
  // 1) chuyển động nguồn: điểm trên màn hình → điểm trên ảnh gốc (ngược phép biến đổi quanh tâm)
  vec2 tam0 = kich * .5;
  vec2 p = uv * kich - tam0 - bienDoi.xy;
  float cs = cos(-bienDoi.w), sn = sin(-bienDoi.w);
  p = vec2(p.x*cs - p.y*sn, p.x*sn + p.y*cs) / (bienDoi.z * max(gian, vec2(.0001))) + tam0;
  if (p.x < 0. || p.y < 0. || p.x > kich.x || p.y > kich.y) { gl_FragColor = vec4(0.); return; } // ngoài camera: thấy lớp sau
  // 2) filter biến dạng theo thứ tự track
  float ung = 0.; vec3 mauMau = vec3(0.); float tach = 0.; float mo = 0.; float kham = 0.; vec4 mau4 = vec4(0.);
  for (int i = 0; i < ${SO_O}; i++) {
    float k = kieu[i]; vec4 A = a[i];
    if (k < .5) continue;
    vec2 c = A.xy * kich; float r = max(1., A.z * kich.y); vec2 d = p - c; float kk = length(d) / r;
    if (abs(k-1.) < .5) { // phồng
      if (kk < 1. && A.w > 0.) { p = c + d * (pow(kk, 1. + A.w*1.6) / max(kk,.0001)); ung = max(ung, (1.-kk)*(1.-kk)*b[i].x*min(A.w,1.)); }
    } else if (abs(k-2.) < .5) { // lõm
      if (kk < 1. && A.w > 0.) p = c + d * (pow(kk, 1./(1. + A.w*1.6)) / max(kk,.0001));
    } else if (abs(k-3.) < .5) { // xoáy
      if (kk < 1.) { float g = A.w*(1.-kk)*(1.-kk)*3.14159; float s2 = sin(g), c2 = cos(g); p = c + vec2(d.x*c2 - d.y*s2, d.x*s2 + d.y*c2); }
    } else if (abs(k-4.) < .5) { // gợn sóng
      float r2 = max(1., A.z*kich.y*2.5); float k2 = length(d)/r2;
      if (k2 < 1. && A.w > 0.) p += normalize(d + .0001) * sin(k2*28. - tg*14.) * A.w * (1.-k2) * .025 * kich.y;
    } else if (abs(k-5.) < .5) tach = max(tach, A.w);
    else if (abs(k-6.) < .5) mo = max(mo, A.w);
    else if (abs(k-7.) < .5) kham = max(kham, A.w);
    else if (abs(k-8.) < .5) mau4 += b[i];
  }
  vec2 q = p / kich;
  if (kham > .001) { vec2 o = (2. + kham*60.) / kich; q = (floor(q/o) + .5) * o; }
  vec4 m = texture2D(tex, q);
  if (mo > .001) {
    vec2 bb = (1. + mo*14.) / kich; vec4 t = vec4(0.);
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) t += texture2D(tex, q + vec2(float(x), float(y))*bb);
    m = mix(m, t/9., min(1., mo*3.));
  }
  if (tach > .001) { vec2 l = vec2(.025, .006)*tach; m.r = texture2D(tex, q + l).r; m.b = texture2D(tex, q - l).b; }
  m.rgb = mix(m.rgb, m.rgb*vec3(1.18,.82,.82), ung);
  // màu sắc (giống color_filter_v2 của OBS: sáng, tương phản, bão hoà, đổi tông)
  m.rgb = (m.rgb - .5) * (1. + mau4.y) + .5 + mau4.x;
  float xam = dot(m.rgb, vec3(.299,.587,.114)); m.rgb = mix(vec3(xam), m.rgb, 1. + mau4.z);
  if (abs(mau4.w) > .1) m.rgb = doiTong(m.rgb, radians(mau4.w));
  // mặt mẫu vẽ không nền: chưa tách nền thì đắp lại phông gốc; đang tách nền thì để trong suốt
  float alpha = 1.;
  if (laMau > 1.5) alpha = m.a; // idol mẫu có phòng live vẽ sẵn ở lớp sau → luôn trong suốt quanh người
  else if (laMau > .5) {
    if (tachNen > .5) alpha = m.a;
    else m.rgb = mix(mix(vec3(.169,.184,.29), vec3(.078,.082,.133), q.y), m.rgb, m.a);
  }
  gl_FragColor = vec4(clamp(m.rgb, 0., 1.) * alpha, alpha);
}`;
  let ct, U = {}, tex;
  function dungGl() {
    const sh = (loai, src) => {
      const x = gl.createShader(loai);
      gl.shaderSource(x, src);
      gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x));
      return x;
    };
    ct = gl.createProgram();
    gl.attachShader(ct, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(ct, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(ct);
    gl.useProgram(ct);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(ct, "p");
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    for (const ten of ["kich", "tg", "kieu", "a", "b", "bienDoi", "gian", "laMau", "tachNen"]) U[ten] = gl.getUniformLocation(ct, ten);
    tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  if (gl) dungGl();

  // Ảnh idol mẫu nạp xong sau khi khung đã vẽ → vẽ lại nền.
  window.addEventListener("idol-mau-san", () => {
    canTaiNen = true;
    FX.doi?.("nen");
  });
  function chuanBiNen() {
    nenTam.width = W;
    nenTam.height = H;
    const c = nenTam.getContext("2d");
    c.clearRect(0, 0, W, H);
    if (s.nen) c.drawImage(s.nen, 0, 0, W, H);
    // Idol mẫu: có phòng phía sau, trừ khi bộ có tách nền (khi đó chỉ vẽ người, nền trong suốt).
    else window.veMatMau(c, W, H, false, (FX.boXem?.()?.tracks || []).some((t) => t.loai === "tach-nen" && !t.tat));
    if (gl) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, nenTam);
    }
    canTaiNen = false;
  }

  function coKhung() {
    const khung = $("khung-xem");
    khung.style.aspectRatio = `${s.man.W} / ${s.man.H}`;
    const r = khung.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
    if (w === W && h === H) return;
    W = w;
    H = h;
    for (const cv of [cvSau, cvNen, cvTren]) {
      cv.width = W;
      cv.height = H;
    }
    canTaiNen = true;
  }
  new ResizeObserver(() => {
    coKhung();
    ve();
  }).observe($("san-xem"));

  // Chuyển động nguồn camera tại t (cộng mọi track "nguon" + rung) — cùng công thức máy chủ.
  function bienDoiNguon(tracks, t) {
    let dx = 0, dy = 0, k = 1, xoay = 0, sx = 1, sy = 1;
    for (const tr of tracks) {
      if (tr.loai === "nguon" && tr.keyframes?.length) {
        const st = NoiSuy.trangThaiTai(tr.keyframes, t);
        dx += st.dx || 0;
        dy += st.dy || 0;
        k *= st.scale ?? 1;
        sx *= st.sx ?? 1;
        sy *= st.sy ?? 1;
        xoay += st.xoay || 0;
      } else if (tr.viec === "rung") {
        const p = (t - tr.t) / (tr.giay || 0.3);
        if (p < 0 || p >= 1) continue;
        const bienDo = tr.bienDo ?? 0.01; // cùng mặc định máy chủ (chỉnh nhanh "Mạnh" nhân vào số này)
        dx += Math.sin(t * 95) * bienDo * (1 - p);
        dy += (Math.cos(t * 71) * bienDo * 0.6 * (1 - p) * s.man.W) / s.man.H;
      }
    }
    return { dx, dy, k, xoay, sx, sy };
  }

  // ---------------- vẽ ----------------
  let hopEl = [];
  function ve() {
    if (!W || !s.bo) return;
    if (canTaiNen) chuanBiNen();
    const t = s.t;
    const bx = FX.boXem(); // bộ đã nhân hệ số chỉnh nhanh (không chỉnh thì chính s.bo); cùng thứ tự track
    const tatCa = bx.tracks.filter((x) => !x.tat);
    const tracks = tatCa.filter((x) => (x.lop || "truoc") !== "sau");
    const tracksSau = tatCa.filter((x) => x.lop === "sau");
    const dangTachNen = tatCa.some((x) => x.loai === "tach-nen" && t >= (x.t || 0) && t < (x.t || 0) + (x.giay || 3));

    // lớp SAU (dưới camera): phông tối + bối cảnh
    cSau.fillStyle = "#0a0a0c";
    cSau.fillRect(0, 0, W, H);
    // Idol mẫu + bộ có tách nền: người vẽ không nền → đặt phòng live phía sau; phông của hiệu ứng (vẽ ngay sau đây,
    // phủ kín) che phòng khi tới lượt (23-11-2026, thẻ cửa hàng trông như phòng live).
    const phong = window.IDOL_MAU?.phong;
    const phongSau = !s.nen && phong?.complete && phong.naturalWidth && tatCa.some((x) => x.loai === "tach-nen");
    if (phongSau) {
      const k = Math.max(W / phong.naturalWidth, H / phong.naturalHeight);
      cSau.drawImage(phong, (W - phong.naturalWidth * k) / 2, (H - phong.naturalHeight * k) / 2, phong.naturalWidth * k, phong.naturalHeight * k);
    }
    if (tracksSau.length) {
      const g = tracksSau.map((tr) => ({ ...tr, keyframes: tr.keyframes && FX.giaiKeyframes(tr.keyframes) }));
      window.veLopPhu(cSau, W, H, { tracks: g, elements: bx.elements, t, anh: FX.anhElement, banKinh: FX.diem("ma")?.r });
    }

    if (gl) {
      const kieu = new Float32Array(SO_O), A = new Float32Array(SO_O * 4), B = new Float32Array(SO_O * 4);
      let i = 0;
      for (const tr of tracks) {
        const mau = MauFilter.MAU[tr.mau];
        if (tr.loai !== "filter" || !mau || i >= SO_O) continue;
        const st = NoiSuy.trangThaiTai(tr.keyframes || [], t);
        const tenDiem = String(tr.tam || "@ma").slice(1).split(".")[0];
        const tam = mau.coTam ? FX.giaiDiem(tr.tam || "@ma") || { x: 0.5, y: 0.5 } : { x: 0.5, y: 0.5 };
        const r = FX.diem(tenDiem)?.r || 0.06;
        kieu[i] = mau.xemTruoc;
        A.set([tam.x, tam.y, r, st.do_manh || 0], i * 4);
        if (tr.mau === "mau-sac") B.set([st.brightness || 0, st.contrast || 0, st.saturation || 0, st.hue_shift || 0], i * 4);
        else B.set([tr.co?.do_do ?? mau.co?.do_do?.macDinh ?? 0, 0, 0, 0], i * 4);
        i++;
      }
      const bd = bienDoiNguon(tracks, t);
      gl.viewport(0, 0, W, H);
      gl.useProgram(ct);
      gl.uniform2f(U.kich, W, H);
      gl.uniform1f(U.tg, t);
      gl.uniform1fv(U.kieu, kieu);
      gl.uniform4fv(U.a, A);
      gl.uniform4fv(U.b, B);
      gl.uniform4f(U.bienDoi, bd.dx * W, bd.dy * H, bd.k, (bd.xoay * Math.PI) / 180);
      gl.uniform2f(U.gian, bd.sx, bd.sy);
      gl.uniform1f(U.laMau, s.nen ? 0 : phongSau ? 2 : 1);
      gl.uniform1f(U.tachNen, dangTachNen ? 1 : 0);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    c2.clearRect(0, 0, W, H);
    // Lớp phủ: đúng mã của OBS. Toạ độ "@ma…" giải sẵn theo điểm đã khoanh.
    const daGiai = tracks.map((tr) => {
      const o = { ...tr };
      if (o.keyframes) o.keyframes = FX.giaiKeyframes(o.keyframes);
      if (o.tai) o.tai = FX.giaiDiem(o.tai);
      return o;
    });
    hopEl = window.veLopPhu(c2, W, H, {
      tracks: daGiai, elements: bx.elements, t, anh: FX.anhElement, banKinh: FX.diem("ma")?.r,
      chiSoGoc: (tr) => bx.tracks.indexOf(tracks[daGiai.indexOf(tr)]), // chỉ số trong bx = chỉ số trong s.bo
      veChoTrong: (c, el, w) => {
        c.fillStyle = "#3b82f655";
        c.strokeStyle = "#93c5fd";
        c.setLineDash([6, 4]);
        c.fillRect(-w / 2, -w / 2, w, w);
        c.strokeRect(-w / 2, -w / 2, w, w);
        c.fillStyle = "#dbeafe";
        c.font = `${Math.max(11, W * 0.028)}px system-ui`;
        c.textAlign = "center";
        c.fillText(el.ten || el.id, 0, 4);
      },
    });

    if (!s.dangPhat) {
      // tay nắm của Element đang chọn
      const h = hopEl.find((x) => x.track === s.chon.track);
      if (h) {
        const tn = tayNam(h);
        c2.save();
        c2.translate(h.x, h.y);
        c2.rotate((h.xoay * Math.PI) / 180);
        c2.strokeStyle = "#22d3ee";
        c2.lineWidth = 2;
        c2.strokeRect(-h.w / 2, -h.h / 2, h.w, h.h);
        c2.beginPath();
        c2.moveTo(0, -h.h / 2);
        c2.lineTo(0, -h.h / 2 - tn.canXoay);
        c2.stroke();
        c2.restore();
        c2.fillStyle = "#22d3ee";
        c2.strokeStyle = "#0b0b0d";
        for (const g of tn.goc) {
          c2.fillRect(g.x - 6, g.y - 6, 12, 12);
          c2.strokeRect(g.x - 6, g.y - 6, 12, 12);
        }
        c2.beginPath();
        c2.arc(tn.xoay.x, tn.xoay.y, 7, 0, Math.PI * 2);
        c2.fill();
        c2.stroke();
      }
      // khung camera khi đang chọn track chuyển động camera
      const trChon = s.bo.tracks[s.chon.track];
      if (trChon?.loai === "nguon") {
        const bd = bienDoiNguon(tracks, t);
        c2.save();
        c2.translate(W / 2 + bd.dx * W, H / 2 + bd.dy * H);
        c2.rotate((bd.xoay * Math.PI) / 180);
        c2.strokeStyle = "#f472b6";
        c2.setLineDash([10, 6]);
        c2.lineWidth = 2;
        c2.strokeRect((-W / 2) * bd.k * bd.sx, (-H / 2) * bd.k * bd.sy, W * bd.k * bd.sx, H * bd.k * bd.sy);
        c2.restore();
        c2.fillStyle = "#f472b6";
        c2.font = `600 ${Math.max(11, W * 0.026)}px system-ui`;
        c2.textAlign = "center";
        c2.fillText("Kéo = dời camera · lăn chuột = phóng · Shift+lăn = xoay", W / 2, H - 14);
      }
    }

    if (dangTachNen && s.nen) {
      c2.fillStyle = "rgba(0,0,0,.6)";
      c2.fillRect(0, H - 34, W, 34);
      c2.fillStyle = "#fde68a";
      c2.font = `600 ${Math.max(11, W * 0.025)}px system-ui`;
      c2.textAlign = "center";
      c2.fillText("Ảnh chụp OBS không tách nền được ở đây — xem thật trên OBS (hoặc dùng mặt mẫu)", W / 2, H - 13);
    }
    if ($("hien-diem").checked && !s.dangPhat) {
      for (const id of diemDangDung()) {
        const p = FX.diem(id);
        if (!p) continue;
        c2.save();
        c2.strokeStyle = "#ff5252";
        c2.fillStyle = "rgba(229,57,53,.12)";
        c2.setLineDash([6, 5]);
        c2.lineWidth = 1.5;
        c2.beginPath();
        c2.arc(p.x * W, p.y * H, p.r * H, 0, Math.PI * 2);
        c2.fill();
        c2.stroke();
        c2.setLineDash([]);
        c2.fillStyle = "#ff5252";
        c2.beginPath();
        c2.arc(p.x * W, p.y * H, 4, 0, Math.PI * 2);
        c2.fill();
        c2.font = `600 ${Math.max(11, W * 0.026)}px system-ui`;
        c2.fillStyle = "#fff";
        c2.textAlign = "center";
        const moTa = s.bo.diem?.[id] || "";
        const nhan = moTa.length > 22 ? moTa.slice(0, 20) + "…" : moTa;
        c2.fillText(FX.chuyenGia() ? "@" + id + (nhan ? " · " + nhan : "") : FX.tenDiem(id), p.x * W, p.y * H - p.r * H - 6);
        c2.restore();
      }
    }
  }

  // Bốn góc (phóng) + chấm xoay của hộp Element (đã xoay theo Element).
  function tayNam(h) {
    const g = (h.xoay * Math.PI) / 180, cs = Math.cos(g), sn = Math.sin(g);
    const quay = (x, y) => ({ x: h.x + x * cs - y * sn, y: h.y + x * sn + y * cs });
    const canXoay = Math.max(22, H * 0.035);
    return {
      goc: [quay(-h.w / 2, -h.h / 2), quay(h.w / 2, -h.h / 2), quay(h.w / 2, h.h / 2), quay(-h.w / 2, h.h / 2)],
      xoay: quay(0, -h.h / 2 - canXoay),
      canXoay,
    };
  }
  // Điểm nằm trong hộp Element đã xoay?
  function trongHop(h, px, py) {
    const g = (-h.xoay * Math.PI) / 180;
    const x = (px - h.x) * Math.cos(g) - (py - h.y) * Math.sin(g);
    const y = (px - h.x) * Math.sin(g) + (py - h.y) * Math.cos(g);
    return Math.abs(x) <= h.w / 2 && Math.abs(y) <= h.h / 2;
  }

  function diemDangDung() {
    const ds = new Set(Object.keys(s.bo?.diem || {}));
    JSON.stringify(s.bo?.tracks || []).replace(/"@(\w+)/g, (_, x) => ds.add(x));
    if (!ds.size) ds.add("ma");
    return [...ds];
  }

  // ---------------- keyframe tại đầu phát ----------------
  function kfTaiDauPhat(tr) {
    let k = tr.keyframes.find((q) => Math.abs(q.t - s.t) < 0.02);
    if (!k) {
      const truoc = [...tr.keyframes].reverse().find((q) => q.t <= s.t) || tr.keyframes[0];
      k = { ...truoc, ...NoiSuy.trangThaiTai(FX.giaiKeyframes(tr.keyframes), s.t), t: Number(s.t.toFixed(2)), ease: "linear" };
      for (const x of ["x", "y"]) if (typeof truoc?.[x] === "string") k[x] = truoc[x];
      tr.keyframes.push(k);
      tr.keyframes.sort((a, b) => a.t - b.t);
    }
    s.chon.kf = tr.keyframes.indexOf(k);
    return k;
  }
  FX.kfTaiDauPhat = kfTaiDauPhat;

  function datViTriElement(chiSo, x, y) {
    const k = kfTaiDauPhat(s.bo.tracks[chiSo]);
    // Giữ tham chiếu điểm: "@ma.x+0.04" → chỉ đổi phần cộng thêm.
    const datTruc = (truc, gt) => {
      const cu = k[truc];
      const m = typeof cu === "string" && /^@(\w+)\.(x|y)/.exec(cu);
      if (m) {
        const d = FX.diem(m[1]);
        const lech = gt - d[m[2]];
        k[truc] = `@${m[1]}.${m[2]}${lech >= 0 ? "+" : "-"}${Math.abs(lech).toFixed(3)}`;
      } else k[truc] = Number(gt.toFixed(4));
    };
    datTruc("x", x);
    datTruc("y", y);
  }

  // ---------------- chuột trên khung ----------------
  let keo = null;
  const viTri = (ev) => {
    const r = cvTren.getBoundingClientRect();
    return { x: (ev.clientX - r.left) / r.width, y: (ev.clientY - r.top) / r.height, px: ((ev.clientX - r.left) / r.width) * W, py: ((ev.clientY - r.top) / r.height) * H };
  };
  function timDiem(p) {
    if (!$("hien-diem").checked) return null;
    for (const id of diemDangDung()) {
      const d = FX.diem(id);
      if (Math.hypot((p.x - d.x) * W, (p.y - d.y) * H) < Math.max(12, d.r * H)) return { id };
    }
    return null;
  }
  // Thứ tự ưu tiên khi bấm: tay nắm của Element đang chọn → Element → điểm khoanh → camera.
  function timThu(p) {
    if (!s.bo) return null; // chưa mở hiệu ứng nào (đang ở Cửa hàng)
    const h = hopEl.find((x) => x.track === s.chon.track);
    if (h) {
      const tn = tayNam(h);
      if (Math.hypot(p.px - tn.xoay.x, p.py - tn.xoay.y) < 12) return { loai: "xoay", h };
      if (tn.goc.some((g) => Math.abs(p.px - g.x) < 10 && Math.abs(p.py - g.y) < 10)) return { loai: "phong", h };
    }
    const e = [...hopEl].reverse().find((x) => trongHop(x, p.px, p.py));
    if (e) return { loai: "el", h: e };
    const d = timDiem(p);
    if (d) return { loai: "diem", id: d.id };
    if (s.bo.tracks[s.chon.track]?.loai === "nguon") return { loai: "camera" };
    return null;
  }

  // Đang chỉnh nhanh: khung vẽ bộ đã nhân hệ số, kéo tay nắm sẽ ghi vào mốc gốc → nhìn lệch. Khoá lại.
  let mocNhacKhoa = 0;
  function nhacKhoa() {
    if (performance.now() - mocNhacKhoa < 4000) return;
    mocNhacKhoa = performance.now();
    FX.thongBao(FX.chuyenGia()
      ? "Đang chỉnh nhanh — bấm <b>Áp hẳn vào dòng thời gian</b> hoặc <b>Bỏ chỉnh nhanh</b> rồi mới kéo tay được."
      : "Đang chỉnh nhanh bằng thanh trượt — bấm <b>Đặt lại</b> nếu muốn kéo tay trên khung.", "", 5);
  }
  FX.nhacKhoaChinhNhanh = nhacKhoa;

  cvTren.addEventListener("pointerdown", (ev) => {
    if (s.dangPhat) FX.dungPhat?.();
    const p = viTri(ev);
    const thu = timThu(p);
    if (thu && thu.loai !== "diem" && FX.dangChinhNhanh()) {
      if (s.chon.track !== thu.h?.track && thu.h) {
        s.chon = { track: thu.h.track, kf: null }; // vẫn chọn được để xem thuộc tính
        FX.doi("chon");
      }
      return nhacKhoa();
    }
    if (!thu) {
      if (s.chon.track != null) {
        s.chon = { track: null, kf: null };
        FX.doi("chon");
      }
      return;
    }
    if (thu.loai === "diem") keo = { loai: "diem", id: thu.id, x0: p.x, y0: p.y, goc: { ...FX.diem(thu.id) } };
    else if (thu.loai === "camera") {
      const st = NoiSuy.trangThaiTai(s.bo.tracks[s.chon.track].keyframes, s.t);
      keo = { loai: "camera", x0: p.x, y0: p.y, dx0: st.dx || 0, dy0: st.dy || 0 };
    } else {
      const h = thu.h;
      if (s.chon.track !== h.track) {
        s.chon = { track: h.track, kf: null };
        FX.doi("chon");
      }
      const tr = s.bo.tracks[h.track];
      const st = NoiSuy.trangThaiTai(FX.giaiKeyframes(tr.keyframes), s.t);
      keo = { loai: thu.loai, track: h.track, dx: p.px - h.x, dy: p.py - h.y, cx: h.x, cy: h.y,
        kc0: Math.hypot(p.px - h.x, p.py - h.y), scale0: st.scale ?? 1, xoay0: st.xoay || 0, goc0: Math.atan2(p.py - h.y, p.px - h.x) };
    }
    cvTren.setPointerCapture(ev.pointerId);
  });
  cvTren.addEventListener("pointermove", (ev) => {
    const p = viTri(ev);
    if (!keo) {
      const thu = timThu(p);
      cvTren.style.cursor = !thu ? "default" : thu.loai === "phong" ? "nwse-resize" : thu.loai === "xoay" ? "alias" : thu.loai === "camera" ? "move" : thu.loai === "diem" ? "move" : "grab";
      return;
    }
    if (keo.loai === "diem") {
      const d = (s.thietLap.diem[keo.id] = { ...(s.thietLap.diem[keo.id] || {}), banKinhManHinh: keo.goc.r });
      d.x = Math.min(1, Math.max(0, keo.goc.x + p.x - keo.x0));
      d.y = Math.min(1, Math.max(0, keo.goc.y + p.y - keo.y0));
      keo.daDoi = true;
      return FX.doi("thiet-lap");
    }
    if (keo.loai === "camera") {
      const k = kfTaiDauPhat(s.bo.tracks[s.chon.track]);
      k.dx = Number((keo.dx0 + p.x - keo.x0).toFixed(4));
      k.dy = Number((keo.dy0 + p.y - keo.y0).toFixed(4));
      return FX.doi("bo");
    }
    const tr = s.bo.tracks[keo.track];
    if (keo.loai === "el") datViTriElement(keo.track, (p.px - keo.dx) / W, (p.py - keo.dy) / H);
    else if (keo.loai === "phong") {
      const k = kfTaiDauPhat(tr);
      k.scale = Number(Math.max(0.05, (keo.scale0 * Math.hypot(p.px - keo.cx, p.py - keo.cy)) / Math.max(1, keo.kc0)).toFixed(3));
    } else if (keo.loai === "xoay") {
      const k = kfTaiDauPhat(tr);
      let goc = keo.xoay0 + ((Math.atan2(p.py - keo.cy, p.px - keo.cx) - keo.goc0) * 180) / Math.PI;
      if (ev.shiftKey) goc = Math.round(goc / 15) * 15; // Shift = hít mỗi 15°
      k.xoay = Number(goc.toFixed(1));
    }
    FX.doi("bo");
  });
  cvTren.addEventListener("pointerup", () => {
    if (keo?.loai === "diem" && keo.daDoi) FX.luuDiem(keo.id);
    keo = null;
  });
  cvTren.addEventListener("wheel", (ev) => {
    const p = viTri(ev);
    const dm = timDiem(p);
    if (dm) {
      ev.preventDefault();
      const goc = FX.diem(dm.id);
      const d = (s.thietLap.diem[dm.id] = { ...(s.thietLap.diem[dm.id] || {}), x: goc.x, y: goc.y });
      d.banKinhManHinh = Math.min(0.25, Math.max(0.015, goc.r * (ev.deltaY < 0 ? 1.06 : 0.94)));
      FX.doi("thiet-lap");
      return FX.luuDiemHen(dm.id);
    }
    const tr = s.bo.tracks[s.chon.track];
    if (tr?.loai === "nguon") {
      ev.preventDefault();
      if (FX.dangChinhNhanh()) return nhacKhoa();
      const k = kfTaiDauPhat(tr);
      if (ev.shiftKey) k.xoay = Number(((k.xoay || 0) + (ev.deltaY < 0 ? 2 : -2)).toFixed(1));
      else k.scale = Number(Math.max(0.2, (k.scale ?? 1) * (ev.deltaY < 0 ? 1.03 : 0.97)).toFixed(3));
      FX.doi("bo");
    }
  }, { passive: false });

  FX.nghe((lyDo) => {
    if (lyDo === "nen") {
      coKhung();
      canTaiNen = true;
    }
    ve();
  });
  FX.ve = ve;
  FX.diemDangDung = diemDangDung;

  // Quay bìa động (quay-bia.js) đổi tạm nguồn hình: "mau" = mặt mẫu vẽ tay (luồng camera OBS trực tiếp
  // tạm không được thay nền), "camera" = giữ khung camera đang có. traNen() trả lại như trước.
  let nenGiu = undefined;
  FX.xemTruoc = {
    tamNen(nguon) {
      if (nguon !== "mau") return;
      if (nenGiu === undefined) nenGiu = s.nen;
      s.khoaNen = true;
      s.nen = null;
      canTaiNen = true;
      FX.doi("nen");
    },
    traNen() {
      if (!s.khoaNen && nenGiu === undefined) return;
      s.khoaNen = false;
      if (nenGiu !== undefined && !s.nen) s.nen = nenGiu;
      nenGiu = undefined;
      canTaiNen = true;
      FX.doi("nen");
    },
    lop: () => [cvSau, cvNen, cvTren],
  };
})();
