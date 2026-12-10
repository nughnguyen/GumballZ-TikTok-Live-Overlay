/* V3 geometry. All coordinates are CSS px or canvas logical px.
   Browser: window.AvatarFrameV3. Node/CommonJS: require('./ghep-khung.js').
   The 210px radius is the nominal avatar circle. Original ornaments may
   overlap its edge; read each manifest for its guaranteed clear radius. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AvatarFrameV3 = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const GEOMETRY = Object.freeze({
    canvas: 1024,
    avatar: Object.freeze({ x: 512, y: 532, radius: 210, diameter: 420 }),
    nameplate: Object.freeze({ x: 52, y: 896, width: 920, height: 116 }),
    text: Object.freeze({ x: 232, y: 932, width: 560, height: 44 }),
  });
  const LAYER_ORDER = Object.freeze(['vong', 'canh-trai', 'canh-phai', 'vuong-mien', 'de', 'bang-ten']);

  function frameLayout(avatarLeft, avatarTop, avatarDiameter) {
    if (![avatarLeft, avatarTop, avatarDiameter].every(Number.isFinite) || avatarDiameter <= 0) {
      throw new RangeError('Avatar coordinates must be finite and diameter must be positive.');
    }
    const scale = avatarDiameter / GEOMETRY.avatar.diameter;
    const left = avatarLeft + avatarDiameter / 2 - GEOMETRY.avatar.x * scale;
    const top = avatarTop + avatarDiameter / 2 - GEOMETRY.avatar.y * scale;
    const rect = (r) => ({ left: left + r.x * scale, top: top + r.y * scale, width: r.width * scale, height: r.height * scale });
    return {
      scale,
      frame: { left, top, width: GEOMETRY.canvas * scale, height: GEOMETRY.canvas * scale },
      nameplate: rect(GEOMETRY.nameplate),
      name: Object.assign(rect(GEOMETRY.text), {
        centerX: left + 512 * scale,
        centerY: top + 954 * scale,
      }),
    };
  }

  function positionFrameElement(element, avatarLeft, avatarTop, avatarDiameter) {
    const layout = frameLayout(avatarLeft, avatarTop, avatarDiameter);
    Object.assign(element.style, {
      position: 'absolute', left: `${layout.frame.left}px`, top: `${layout.frame.top}px`,
      width: `${layout.frame.width}px`, height: `${layout.frame.height}px`,
      objectFit: 'contain', pointerEvents: 'none',
    });
    return layout;
  }

  function drawFrameOnCanvas(context, image, avatarLeft, avatarTop, avatarDiameter) {
    const layout = frameLayout(avatarLeft, avatarTop, avatarDiameter);
    const r = layout.frame;
    context.drawImage(image, r.left, r.top, r.width, r.height);
    return layout;
  }

  function drawLayersOnCanvas(context, images, avatarLeft, avatarTop, avatarDiameter) {
    const layout = frameLayout(avatarLeft, avatarTop, avatarDiameter);
    const r = layout.frame;
    for (const part of LAYER_ORDER) {
      if (!images[part]) throw new Error(`Missing layer: ${part}`);
      context.drawImage(images[part], r.left, r.top, r.width, r.height);
    }
    return layout;
  }

  function fontString(size, options) {
    return `${options.weight || 700} ${size}px ${options.family || 'Arial, sans-serif'}`;
  }

  function inkMetrics(context, text, size, options) {
    context.font = fontString(size, options);
    const m = context.measureText(text);
    // Modern Canvas provides actual ink bounds, including Vietnamese marks.
    // Conservative fallbacks also keep text inside its declared rectangle.
    const left = Number.isFinite(m.actualBoundingBoxLeft) ? m.actualBoundingBoxLeft : 0;
    const right = Number.isFinite(m.actualBoundingBoxRight) ? m.actualBoundingBoxRight : m.width;
    const ascent = Number.isFinite(m.actualBoundingBoxAscent) ? m.actualBoundingBoxAscent : size * 1.08;
    const descent = Number.isFinite(m.actualBoundingBoxDescent) ? m.actualBoundingBoxDescent : size * 0.28;
    return { left, right, ascent, descent, width: Math.max(m.width, left + right), height: ascent + descent };
  }

  function fitNameText(context, value, width, height, options = {}) {
    const text = String(value == null ? '' : value).normalize('NFC').replace(/\s+/g, ' ').trim();
    const padding = options.padding == null ? 2 : Math.max(0, Number(options.padding));
    const maxWidth = Math.max(0, width - 2 * padding);
    const maxHeight = Math.max(0, height - 2 * padding);
    const maxFont = options.maxFont == null ? 48 : Math.floor(options.maxFont);
    const minFont = options.minFont == null ? 24 : Math.max(1, Math.floor(options.minFont));
    const measure = (s, n) => inkMetrics(context, s, n, options);
    const fits = (m) => m.width <= maxWidth + 1e-7 && m.height <= maxHeight + 1e-7;
    if (!text) return { text: '', fontSize: maxFont,
      metrics: { left: 0, right: 0, ascent: 0, descent: 0, width: 0, height: 0 },
      ellipsized: false, padding };
    for (let size = maxFont; size >= minFont; size--) {
      const metrics = measure(text, size);
      if (fits(metrics)) return { text, fontSize: size, metrics, ellipsized: false, padding };
    }
    // If diacritics still exceed the height at minFont, reduce further to
    // honor the hard image bounds before considering horizontal truncation.
    let size = minFont;
    while (size > 1 && measure(text, size).height > maxHeight) size--;
    const points = Array.from(text);
    let low = 0, high = points.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (fits(measure(points.slice(0, mid).join('') + '…', size))) low = mid;
      else high = mid - 1;
    }
    let result = points.slice(0, low).join('').trimEnd() + '…';
    if (!fits(measure(result, size))) result = '';
    return { text: result, fontSize: size, metrics: measure(result, size), ellipsized: result !== text, padding };
  }

  function renderNameTexture(canvas, value, options = {}) {
    canvas.width = GEOMETRY.text.width;
    canvas.height = GEOMETRY.text.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('A 2D canvas context is required.');
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';
    const result = fitNameText(context, value, canvas.width, canvas.height, options);
    if (!result.text) return result;
    context.font = fontString(result.fontSize, options);
    context.fillStyle = options.color || '#ffffff';
    // Center the actual ink, not the font's line box. This keeps accents
    // and descenders clear of the frame rim.
    const px = (canvas.width + result.metrics.left - result.metrics.right) / 2;
    const py = (canvas.height + result.metrics.ascent - result.metrics.descent) / 2;
    context.fillText(result.text, px, py);
    return Object.assign(result, { inkX: px - result.metrics.left, inkY: py - result.metrics.ascent });
  }

  return Object.freeze({ GEOMETRY, LAYER_ORDER, frameLayout, positionFrameElement,
    drawFrameOnCanvas, drawLayersOnCanvas, fitNameText, renderNameTexture });
});
