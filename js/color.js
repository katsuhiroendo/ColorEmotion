/* =========================================================
 * いろこころ  color.js
 * 色空間変換 / WCAGコントラスト / CIE ΔE2000 / 色覚シミュレーション / 配色評価
 * ========================================================= */
(function (root) {
  'use strict';
  const CE = (root.CE = root.CE || {});

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function hexToRgb(hex) {
    let h = hex.replace('#', '').trim();
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgbToHex({ r, g, b }) {
    const t = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
    return ('#' + t(r) + t(g) + t(b)).toUpperCase();
  }

  /** RGB -> HSL (h:0-360, s:0-100, l:0-100) */
  function rgbToHsl({ r, g, b }) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h, s: s * 100, l: l * 100 };
  }

  function hslToRgb({ h, s, l }) {
    s /= 100; l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return { r: f(0) * 255, g: f(8) * 255, b: f(4) * 255 };
  }

  function makeColor(hex) {
    const rgb = hexToRgb(hex);
    return { hex: rgbToHex(rgb), rgb, hsl: rgbToHsl(rgb) };
  }

  /** 明るさを混ぜた色（背景演出用） */
  function mix(hexA, hexB, t) {
    const a = hexToRgb(hexA), b = hexToRgb(hexB);
    return rgbToHex({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t });
  }

  // ---------- sRGB / 輝度 / WCAG ----------
  const LUT = new Float64Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    LUT[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  const lin = (v) => LUT[clamp(Math.round(v), 0, 255)];
  function linToSrgb(v) {
    const c = clamp(v, 0, 1);
    return Math.round((c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055) * 255);
  }

  function luminance(rgb) {
    return 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b);
  }

  function contrastRatio(rgbA, rgbB) {
    const a = luminance(rgbA), b = luminance(rgbB);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }

  /** 背景色に対して読みやすい文字色（WCAG AA 4.5:1 を優先） */
  function readableTextOn(hex, dark = '#3B302C', light = '#FFFFFF') {
    const bg = hexToRgb(hex);
    const cd = contrastRatio(bg, hexToRgb(dark));
    const cl = contrastRatio(bg, hexToRgb(light));
    if (cd >= 4.5 && cd >= cl * 0.8) return dark;
    return cl > cd ? light : dark;
  }

  // ---------- CIE Lab / ΔE2000 ----------
  function rgbToLab(rgb) {
    const r = lin(rgb.r), g = lin(rgb.g), b = lin(rgb.b);
    const X = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
    const Y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
    const Z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883;
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const fx = f(X), fy = f(Y), fz = f(Z);
    return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
  }

  function deltaE2000(l1, l2) {
    const rad = Math.PI / 180, deg = 180 / Math.PI;
    const c1 = Math.hypot(l1.a, l1.b), c2 = Math.hypot(l2.a, l2.b);
    const avgC = (c1 + c2) / 2;
    const G = 0.5 * (1 - Math.sqrt(Math.pow(avgC, 7) / (Math.pow(avgC, 7) + Math.pow(25, 7))));
    const a1p = (1 + G) * l1.a, a2p = (1 + G) * l2.a;
    const c1p = Math.hypot(a1p, l1.b), c2p = Math.hypot(a2p, l2.b);
    const h1p = l1.b === 0 && a1p === 0 ? 0 : (Math.atan2(l1.b, a1p) * deg + 360) % 360;
    const h2p = l2.b === 0 && a2p === 0 ? 0 : (Math.atan2(l2.b, a2p) * deg + 360) % 360;
    const dLp = l2.L - l1.L, dCp = c2p - c1p;
    let dhp = 0;
    if (c1p * c2p !== 0) {
      const d = h2p - h1p;
      dhp = Math.abs(d) <= 180 ? d : d > 180 ? d - 360 : d + 360;
    }
    const dHp = 2 * Math.sqrt(c1p * c2p) * Math.sin((dhp / 2) * rad);
    const avgLp = (l1.L + l2.L) / 2, avgCp = (c1p + c2p) / 2;
    let avgHp = h1p + h2p;
    if (c1p * c2p !== 0) {
      if (Math.abs(h1p - h2p) <= 180) avgHp = (h1p + h2p) / 2;
      else avgHp = h1p + h2p < 360 ? (h1p + h2p + 360) / 2 : (h1p + h2p - 360) / 2;
    }
    const T = 1 - 0.17 * Math.cos((avgHp - 30) * rad) + 0.24 * Math.cos(2 * avgHp * rad)
      + 0.32 * Math.cos((3 * avgHp + 6) * rad) - 0.2 * Math.cos((4 * avgHp - 63) * rad);
    const Sl = 1 + (0.015 * Math.pow(avgLp - 50, 2)) / Math.sqrt(20 + Math.pow(avgLp - 50, 2));
    const Sc = 1 + 0.045 * avgCp, Sh = 1 + 0.015 * avgCp * T;
    const dTheta = 30 * Math.exp(-Math.pow((avgHp - 275) / 25, 2));
    const Rc = 2 * Math.sqrt(Math.pow(avgCp, 7) / (Math.pow(avgCp, 7) + Math.pow(25, 7)));
    const Rt = -Rc * Math.sin(2 * dTheta * rad);
    return Math.sqrt(Math.pow(dLp / Sl, 2) + Math.pow(dCp / Sc, 2) + Math.pow(dHp / Sh, 2)
      + Rt * (dCp / Sc) * (dHp / Sh));
  }

  // ---------- 色覚シミュレーション（Brettel/Viénot 合成行列, リニアsRGB） ----------
  const CVD = {
    protanopia: [0.17055699, 0.82944301, 0, 0.17055699, 0.82944301, 0, -0.00452308, 0.04658742, 0.95793566],
    deuteranopia: [0.33066007, 0.66933993, 0, 0.33066007, 0.66933993, 0, -0.02986427, 0.13028682, 0.89957745],
    tritanopia: [1, 0.15217408, -0.15217408, 0, 0.86720042, 0.13279958, 0, 0.86720042, 0.13279958],
  };
  function simulateCVD(rgb, type) {
    const m = CVD[type];
    const r = lin(rgb.r), g = lin(rgb.g), b = lin(rgb.b);
    return {
      r: linToSrgb(m[0] * r + m[1] * g + m[2] * b),
      g: linToSrgb(m[3] * r + m[4] * g + m[5] * b),
      b: linToSrgb(m[6] * r + m[7] * g + m[8] * b),
    };
  }

  // ---------- 配色評価（ペア／面積加重パレット） ----------
  function hueDiff(h1, h2) {
    const d = Math.abs(h1 - h2) % 360;
    return d > 180 ? 360 - d : d;
  }

  /** 無彩色に近いと色相の意味は薄れる → 有効彩度 (0-1) */
  function chroma(hsl) {
    return (hsl.s / 100) * (1 - Math.abs((2 * hsl.l) / 100 - 1));
  }

  function evaluatePair(a, b) {
    const ratio = contrastRatio(a.rgb, b.rgb);
    const normContrast = (ratio - 1) / 20;
    const dH = hueDiff(a.hsl.h, b.hsl.h);
    const dL = Math.abs(a.hsl.l - b.hsl.l);
    const dS = Math.abs(a.hsl.s - b.hsl.s);
    // 無彩色を含むペアは色相の不調和が生じにくい
    const hueWeight = Math.min(chroma(a.hsl), chroma(b.hsl)) > 0.08 ? 1 : 0;

    let hueHarmony;
    if (dH <= 20) hueHarmony = 1 - (dH / 20) * 0.2;
    else if (dH < 50) hueHarmony = -0.6 + (Math.abs(dH - 35) / 15) * 0.4;
    else if (dH < 130) hueHarmony = 0.2 + ((dH - 50) / 80) * 0.4;
    else hueHarmony = 0.7 + ((dH - 130) / 50) * 0.3;
    hueHarmony = hueWeight ? hueHarmony : 0.75;

    const tonePenalty = (dL / 100) * 0.3 + (dS / 100) * 0.2;
    const harmony = clamp(hueHarmony - tonePenalty + 0.1, -1, 1);

    const avgSat = ((chroma(a.hsl) + chroma(b.hsl)) / 2);
    const comp = Math.pow(dH / 180, 2) * (hueWeight ? 1 : 0.2);
    const rawT = (comp * 0.4 + normContrast * 0.35 + avgSat * 0.25) * (avgSat > 0.15 ? 1 : 0.4);
    const tension = clamp(rawT, 0, 1);
    return { ratio, normContrast, hueDiff: dH, harmony, tension };
  }

  /** items: [{color, weight}] → 面積加重 harmony / tension / contrast */
  function evaluateWeighted(items) {
    const tot = items.reduce((s, i) => s + i.weight, 0);
    const ws = items.map((i) => i.weight / tot);
    let sumW = 0;
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) sumW += ws[i] * ws[j];
    let h = 0, t = 0, c = 0;
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const m = evaluatePair(items[i].color, items[j].color);
        const W = (ws[i] * ws[j]) / sumW;
        const boost = 1 + Math.abs(ws[i] - ws[j]) * m.normContrast * 0.5;
        h += W * m.harmony;
        t += W * Math.min(1, m.tension * boost);
        c += W * m.normContrast;
      }
    }
    return { harmony: clamp(h, -1, 1), tension: clamp(t, 0, 1), contrast: clamp(c, 0, 1) };
  }

  /** 配色全体の“やさしさ”：3種の色覚で最も見分けにくいペアの ΔE2000 */
  function accessibilityIndex(colors) {
    const types = Object.keys(CVD);
    let minDE = Infinity, worstType = null;
    for (const t of types) {
      const labs = colors.map((c) => rgbToLab(simulateCVD(c.rgb, t)));
      for (let i = 0; i < labs.length; i++)
        for (let j = i + 1; j < labs.length; j++) {
          // 元々ほぼ同じ色のペアは対象外
          if (deltaE2000(rgbToLab(colors[i].rgb), rgbToLab(colors[j].rgb)) < 6) continue;
          const d = deltaE2000(labs[i], labs[j]);
          if (d < minDE) { minDE = d; worstType = t; }
        }
    }
    if (!isFinite(minDE)) minDE = 30;
    return { minDeltaE: minDE, worstType, score: Math.round(clamp(minDE / 15, 0, 1) * 100) };
  }

  CE.color = {
    clamp, hexToRgb, rgbToHex, rgbToHsl, hslToRgb, makeColor, mix,
    luminance, contrastRatio, readableTextOn, rgbToLab, deltaE2000,
    simulateCVD, hueDiff, chroma, evaluatePair, evaluateWeighted, accessibilityIndex,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = CE;
})(typeof window !== 'undefined' ? window : globalThis);
