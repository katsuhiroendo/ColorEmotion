/* =========================================================
 * いろこころ  scenes.js  ― 塗り絵イラスト（SVG線画）と絵カードアイコン
 *  .paint[data-region] … 塗れるパーツ / .ink … 線画（塗れない）
 * ========================================================= */
(function (root) {
  'use strict';
  const CE = (root.CE = root.CE || {});
  const INK = '#6B5A52';
  const PAPER = '#FBF6EF';

  const ink = (d, extra = '') => `<path class="ink" d="${d}" ${extra}/>`;
  const R = (id, inner) => `<g class="paint" data-region="${id}">${inner}</g>`;

  function rain(n, seed, x0, x1, y0, y1, len = 12) {
    let s = seed, out = '';
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < n; i++) {
      const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0);
      out += `M${x.toFixed(1)} ${y.toFixed(1)} l-3 ${len} `;
    }
    return `<path class="ink rain" d="${out}" opacity=".35"/>`;
  }

  // ---------- 1. 心の空 ----------
  const sky = `
  ${R('sky', `<rect x="0" y="0" width="400" height="300"/>`)}
  <g class="ink-soft">
    <path d="M52 92 q6 -18 26 -14 q8 -14 26 -6 q18 -4 20 12 q14 2 10 14 H50 q-12 -2 2 -6z" fill="#fff" fill-opacity=".55"/>
    <path d="M196 54 q5 -13 20 -10 q7 -11 21 -4 q14 -2 15 9 q11 2 8 11 h-63 q-10 -2 -1 -6z" fill="#fff" fill-opacity=".5"/>
  </g>
  ${ink('M52 92 q6 -18 26 -14 q8 -14 26 -6 q18 -4 20 12 q14 2 10 14 H50 q-12 -2 2 -6z')}
  ${ink('M196 54 q5 -13 20 -10 q7 -11 21 -4 q14 -2 15 9 q11 2 8 11 h-63 q-10 -2 -1 -6z')}
  ${R('moon', `<circle cx="306" cy="84" r="30"/>`)}
  ${ink('M306 54 a30 30 0 1 0 0.01 0', 'fill="none"')}
  ${ink('M150 128 l7 5 l7 -5 M172 116 l5 4 l5 -4 M120 140 l4 3 l4 -3')}
  ${ink('M350 36 v8 M346 40 h8 M262 30 v6 M259 33 h6 M370 120 v6 M367 123 h6 M30 40 v6 M27 43 h6')}
  ${R('sea', `<path d="M0 190 Q25 182 50 190 T100 190 T150 190 T200 190 T250 190 T300 190 T350 190 T400 190 V300 H0 Z"/>`)}
  ${ink('M0 190 Q25 182 50 190 T100 190 T150 190 T200 190 T250 190 T300 190 T350 190 T400 190', 'fill="none"')}
  ${ink('M20 225 q12 -6 24 0 M80 250 q12 -6 24 0 M160 232 q12 -6 24 0 M220 268 q12 -6 24 0 M330 240 q12 -6 24 0 M40 280 q12 -6 24 0', 'fill="none" opacity=".7"')}
  ${ink('M292 205 h28 M286 216 h40 M294 228 h24 M300 240 h12', 'fill="none" opacity=".6"')}
  <g>
    <path d="M106 206 h52 l-8 12 h-36z" fill="${PAPER}"/>
    ${ink('M106 206 h52 l-8 12 h-36z M132 206 V160 M132 162 l20 38 h-20 M130 166 l-16 34 h16', 'fill="none"')}
  </g>`;

  // ---------- 2. 心の部屋 ----------
  const room = `
  ${R('wall', `<rect x="0" y="0" width="400" height="216"/>`)}
  <rect x="0" y="216" width="400" height="84" fill="#EFE5D8"/>
  ${ink('M0 216 H400 M0 244 H400 M0 274 H400 M60 216 L40 300 M150 216 L140 300 M250 216 L260 300 M340 216 L360 300', 'fill="none" opacity=".5"')}
  <rect x="150" y="26" width="84" height="78" rx="3" fill="#fff" fill-opacity=".55"/>
  ${ink('M150 26 h84 v78 h-84z M192 26 v78 M150 64 h84', 'fill="none"')}
  ${ink('M142 22 q-6 40 4 92 M242 22 q6 40 -4 92 M138 20 h108', 'fill="none" opacity=".7"')}
  <rect x="296" y="44" width="56" height="44" fill="#fff" fill-opacity=".6"/>
  ${ink('M296 44 h56 v44 h-56z M303 51 h42 v30 h-42z M310 76 l10 -12 l8 8 l6 -5 l9 9', 'fill="none"')}
  ${ink('M50 0 V40 M36 62 L42 40 H58 L64 62 Z', 'fill="none"')}
  <circle cx="50" cy="68" r="4" fill="#fff" stroke="${INK}" stroke-width="1.4"/>
  ${R('sofa', `
    <path d="M95 150 Q95 128 117 128 H263 Q285 128 285 150 V186 H95 Z"/>
    <path d="M76 172 Q76 156 92 156 Q108 156 108 172 V228 H76 Z"/>
    <path d="M272 172 Q272 156 288 156 Q304 156 304 172 V228 H272 Z"/>
    <path d="M104 182 H276 Q282 182 282 190 V226 H98 V190 Q98 182 104 182 Z"/>`)}
  ${ink('M95 150 Q95 128 117 128 H263 Q285 128 285 150 V182 M76 172 Q76 156 92 156 Q108 156 108 172 V228 H76 Z M272 172 Q272 156 288 156 Q304 156 304 172 V228 H272 Z M108 182 H272 M98 204 H282 M190 132 V182 M190 186 V204 M86 228 v10 M294 228 v10 M112 226 h160', 'fill="none"')}
  <path d="M140 136 q14 -4 30 2 q4 16 -2 30 q-16 4 -30 -2 q-4 -16 2 -30z" fill="#fff" fill-opacity=".5"/>
  ${ink('M140 136 q14 -4 30 2 q4 16 -2 30 q-16 4 -30 -2 q-4 -16 2 -30z', 'fill="none"')}
  <rect x="318" y="198" width="56" height="6" fill="${PAPER}"/>
  ${ink('M318 198 h56 v6 h-56z M326 204 v50 M366 204 v50', 'fill="none"')}
  <path d="M336 198 q-6 -14 2 -30 h16 q8 16 2 30z" fill="#fff"/>
  ${ink('M336 198 q-6 -14 2 -30 h16 q8 16 2 30z M346 168 q-2 -12 -12 -22 M346 168 q0 -14 4 -28 M346 168 q4 -10 14 -16', 'fill="none"')}
  ${R('flower', `<circle cx="334" cy="146" r="10"/><circle cx="351" cy="136" r="11"/><circle cx="361" cy="152" r="9"/><circle cx="340" cy="128" r="7"/>`)}
  ${ink('M334 136 a10 10 0 1 0 .01 0 M351 125 a11 11 0 1 0 .01 0 M361 143 a9 9 0 1 0 .01 0 M340 121 a7 7 0 1 0 .01 0 M331 146 q3 -4 6 0 M348 136 q3 -4 6 0 M358 152 q3 -3 5 0', 'fill="none"')}`;

  // ---------- 3. 未来への扉 ----------
  const door = `
  ${R('garden', `<rect x="0" y="0" width="400" height="300"/>`)}
  ${ink('M0 262 H400', 'fill="none"')}
  ${ink('M20 262 q4 -14 8 0 q4 -18 8 0 q4 -12 8 0 M356 262 q4 -14 8 0 q4 -18 8 0 q4 -12 8 0 M90 262 q3 -10 6 0 q3 -12 6 0 M300 262 q3 -10 6 0 q3 -12 6 0', 'fill="none"')}
  ${ink('M60 262 C50 200 70 160 60 110 M60 200 q-26 -6 -34 -28 q26 -2 34 18 M62 170 q22 -10 34 -34 q-26 0 -34 24 M58 140 q-22 -10 -26 -34 q22 6 26 26 M60 112 q14 -14 12 -36 q-16 14 -12 34', 'fill="none"')}
  ${ink('M340 262 C350 210 330 170 342 120 M342 210 q26 -6 34 -28 q-26 -2 -34 18 M338 176 q-22 -10 -34 -34 q26 0 34 24 M342 146 q22 -10 26 -34 q-22 6 -26 26', 'fill="none"')}
  ${ink('M90 50 v6 M87 53 h6 M310 40 v8 M306 44 h8 M200 22 v6 M197 25 h6', 'fill="none"')}
  <path d="M126 262 V118 A74 74 0 0 1 274 118 V262 Z" fill="#F7F1E8"/>
  ${ink('M126 262 V118 A74 74 0 0 1 274 118 V262', 'fill="none"')}
  ${ink('M126 150 h22 M126 190 h22 M126 230 h22 M252 150 h22 M252 190 h22 M252 230 h22 M150 62 l10 14 M250 62 l-10 14 M200 44 v20', 'fill="none" opacity=".55"')}
  ${R('light', `<path d="M148 262 V124 A52 52 0 0 1 252 124 V262 Z"/><path d="M226 262 L252 262 L320 300 L170 300 Z"/>`)}
  ${ink('M148 262 V124 A52 52 0 0 1 252 124 V262', 'fill="none"')}
  ${R('door', `<path d="M148 262 V124 Q150 76 200 72 Q216 74 228 84 L228 256 Z"/>`)}
  ${ink('M148 262 V124 Q150 76 200 72 Q216 74 228 84 L228 256 Z M162 130 Q166 98 196 92 Q208 94 214 100 V170 H162 Z M162 186 h52 v56 h-52z', 'fill="none"')}
  <circle cx="218" cy="178" r="4" fill="#fff" stroke="${INK}" stroke-width="1.4"/>
  ${ink('M110 262 h180 l14 12 H96z M96 274 l-12 14 h232 l-12 -14', 'fill="none" opacity=".8"')}`;

  // ---------- 4. ふたりの傘 ----------
  const umb = (cx, cy, w) => {
    const l = cx - w / 2, r = cx + w / 2, s = w / 4;
    return `M${l} ${cy} Q${cx} ${cy - w * 0.62} ${r} ${cy} Q${r - s / 2} ${cy - 8} ${r - s} ${cy} Q${r - s * 1.5} ${cy - 8} ${cx} ${cy} Q${l + s * 1.5} ${cy - 8} ${l + s} ${cy} Q${l + s / 2} ${cy - 8} ${l} ${cy} Z`;
  };
  const love = `
  ${R('town', `<rect x="0" y="0" width="400" height="300"/>`)}
  <g fill="#fff" fill-opacity=".35">
    <path d="M10 250 V120 L40 96 L70 120 V250Z"/><path d="M78 250 V80 H130 V250Z"/><path d="M270 250 V100 H318 V250Z"/><path d="M326 250 V130 L356 104 L386 130 V250Z"/>
  </g>
  ${ink('M10 250 V120 L40 96 L70 120 V250 M78 250 V80 H130 V250 M270 250 V100 H318 V250 M326 250 V130 L356 104 L386 130 V250', 'fill="none" opacity=".75"')}
  <g fill="#FFF6D8" fill-opacity=".8" stroke="${INK}" stroke-width="1" stroke-opacity=".6">
    <rect x="26" y="140" width="10" height="14"/><rect x="46" y="140" width="10" height="14"/><rect x="26" y="180" width="10" height="14"/>
    <rect x="90" y="96" width="10" height="14"/><rect x="110" y="96" width="10" height="14"/><rect x="90" y="132" width="10" height="14"/><rect x="110" y="168" width="10" height="14"/>
    <rect x="282" y="118" width="10" height="14"/><rect x="298" y="154" width="10" height="14"/><rect x="342" y="150" width="10" height="14"/><rect x="360" y="186" width="10" height="14"/>
  </g>
  ${ink('M0 250 H400', 'fill="none"')}
  ${rain(70, 7, 0, 400, 0, 250)}
  ${ink('M60 272 q30 -8 60 0 q-30 8 -60 0z M250 282 q34 -8 68 0 q-34 8 -68 0z', 'fill="#fff" fill-opacity=".4" opacity=".6"')}
  <path d="M124 250 L130 178 Q142 168 154 178 L160 250 Z" fill="${PAPER}"/>
  <circle cx="142" cy="156" r="12" fill="${PAPER}"/>
  ${ink('M124 250 L130 178 Q142 168 154 178 L160 250 Z M142 144 a12 12 0 1 0 .01 0 M130 152 q12 -14 24 0', 'fill="none"')}
  <path d="M240 250 L246 170 Q260 160 274 170 L280 250 Z" fill="${PAPER}"/>
  <circle cx="260" cy="148" r="13" fill="${PAPER}"/>
  ${ink('M240 250 L246 170 Q260 160 274 170 L280 250 Z M260 135 a13 13 0 1 0 .01 0', 'fill="none"')}
  ${ink('M142 120 V184 q0 8 -7 8 M152 188 l-10 -6 M262 110 V178 q0 8 7 8 M250 182 l12 -4', 'fill="none"')}
  ${R('mine', `<path d="${umb(142, 120, 130)}"/>`)}
  ${ink(umb(142, 120, 130) + ' M142 120 L142 80 M110 120 Q126 92 142 80 Q158 92 174 120', 'fill="none"')}
  ${R('theirs', `<path d="${umb(264, 110, 136)}"/>`)}
  ${ink(umb(264, 110, 136) + ' M264 110 L264 68 M230 110 Q247 80 264 68 Q281 80 298 110', 'fill="none"')}`;

  const SCENES = [
    { id: 'sky', title: '心の空', layer: 'いまの気持ち', story: '目を閉じて、いまの心に広がる空を思い浮かべてください。どんな色の空で、どんな色の海が揺れていますか？',
      regions: [{ id: 'sky', label: '空', weight: 0.62 }, { id: 'sea', label: '海', weight: 0.28 }, { id: 'moon', label: '月', weight: 0.1 }], svg: sky },
    { id: 'room', title: '心の部屋', layer: 'あなたの本質', story: 'ここは、誰にも気をつかわずにいられる、あなただけの部屋。いちばん心が落ち着く色で整えてください。',
      regions: [{ id: 'wall', label: '壁', weight: 0.58 }, { id: 'sofa', label: 'ソファ', weight: 0.3 }, { id: 'flower', label: '花', weight: 0.12 }], svg: room },
    { id: 'door', title: '未来への扉', layer: 'これからの未来', story: '庭の奥に、少しだけ開いた扉があります。その向こうからこぼれる光は、何色でしょう？',
      regions: [{ id: 'garden', label: '庭と空', weight: 0.55 }, { id: 'door', label: '扉', weight: 0.33 }, { id: 'light', label: '扉の向こうの光', weight: 0.12 }], svg: door },
    { id: 'love', title: 'ふたりの傘', layer: '恋とご縁', story: 'やさしい雨の街。あなたの隣で、誰かが傘をさしています。ふたりの傘を、心に浮かぶ色で塗ってください。',
      regions: [{ id: 'town', label: '雨の街', weight: 0.55 }, { id: 'mine', label: 'あなたの傘', weight: 0.25 }, { id: 'theirs', label: '隣の人の傘', weight: 0.2 }], svg: love },
  ];

  function sceneSVG(scene) {
    return `<svg class="scene-svg" viewBox="0 0 400 300" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${scene.title}の塗り絵">
      <g class="scene-root" stroke-linecap="round" stroke-linejoin="round">${scene.svg}</g>
      <rect class="grain" x="0" y="0" width="400" height="300" filter="url(#paperGrain)" pointer-events="none"/>
    </svg>`;
  }

  // ---------- 絵カードアイコン ----------
  const ICONS = {
    sun: '<circle cx="32" cy="32" r="11"/><path d="M32 8v8M32 48v8M8 32h8M48 32h8M15 15l6 6M43 43l6 6M15 49l6-6M43 21l6-6"/>',
    cloud: '<path d="M18 44h30a9 9 0 0 0 0-18a13 13 0 0 0-25-3a10 10 0 0 0-5 21z"/>',
    rain: '<path d="M18 36h30a9 9 0 0 0 0-18a13 13 0 0 0-25-3a10 10 0 0 0-5 21z"/><path d="M22 44l-3 8M33 44l-3 8M44 44l-3 8"/>',
    rainbow: '<path d="M10 44a22 22 0 0 1 44 0M17 44a15 15 0 0 1 30 0M24 44a8 8 0 0 1 16 0"/><path d="M6 48h12M46 48h12"/>',
    book: '<path d="M32 18c-6-4-14-5-22-4v32c8-1 16 0 22 4c6-4 14-5 22-4V14c-8-1-16 0-22 4z"/><path d="M32 18v32"/>',
    tea: '<path d="M14 26h30v10a15 15 0 0 1-30 0z"/><path d="M44 29h4a6 6 0 0 1 0 12h-6M10 54h40"/><path d="M24 20c0-4 4-4 4-8M32 20c0-4 4-4 4-8"/>',
    letter: '<rect x="10" y="18" width="44" height="30" rx="2"/><path d="M10 20l22 16l22-16"/><path d="M29 40c0-3 3-4 3-1c0-3 3-2 3 1c0 3-3 4-3 6c0-2-3-3-3-6z"/>',
    sketch: '<rect x="14" y="10" width="34" height="44" rx="2"/><path d="M18 10V6M26 10V6M34 10V6M42 10V6"/><path d="M22 40c6-12 10 4 18-10"/><path d="M50 30l6-6l3 3l-6 6z"/>',
    bird: '<path d="M10 34c8-2 14 2 18 8c4-10 12-18 26-18c-6 4-8 10-10 16c-4 10-16 12-24 6"/><path d="M28 42c-6 0-12-2-18-8"/><circle cx="46" cy="27" r="1"/>',
    cat: '<path d="M20 52c-4-8-2-18 4-24l-2-12l8 7c3-1 6-1 8 0l8-7l-2 12c6 6 8 16 4 24z"/><path d="M27 33h0M37 33h0M30 38l2 2l2-2"/><path d="M44 50c8 0 12-6 8-12"/>',
    star: '<path d="M32 10l6 14l15 1l-11 10l4 15l-14-8l-14 8l4-15l-11-10l15-1z"/><path d="M8 54l8-6M50 12l4-3"/>',
    moon: '<path d="M40 12a20 20 0 1 0 12 32a16 16 0 0 1-12-32z"/><path d="M48 14v6M45 17h6"/>',
    glass: '<path d="M20 14h24l-3 38a3 3 0 0 1-3 3H26a3 3 0 0 1-3-3z"/><path d="M21 24h22"/><circle cx="29" cy="34" r="2"/><circle cx="35" cy="42" r="1.6"/><circle cx="31" cy="47" r="1.3"/><path d="M38 14l6-6"/>',
    cup: '<path d="M16 22h28v14a14 14 0 0 1-28 0z"/><path d="M44 25h3a6 6 0 0 1 0 12h-4"/><path d="M12 54h36"/><path d="M22 30h16"/>',
    drop: '<path d="M32 8c10 13 16 21 16 30a16 16 0 0 1-32 0c0-9 6-17 16-30z"/><path d="M25 40a7 7 0 0 0 7 7"/>',
    lamp: '<path d="M24 12h16l-2 6H26z"/><path d="M22 18h20v22a10 10 0 0 1-20 0z"/><path d="M32 26c3 3 3 7 0 9c-3-2-3-6 0-9z"/><path d="M32 8v4M26 54h12M32 50v4"/>',
    leaf: '<path d="M14 50C14 26 28 12 52 12c0 24-14 38-38 38z"/><path d="M14 50L40 24M24 40h10M30 34v-8"/>',
    candle: '<rect x="24" y="26" width="16" height="26" rx="2"/><path d="M32 26v-5"/><path d="M32 8c5 6 4 11 0 12c-4-1-5-6 0-12z"/><path d="M18 52h28"/>',
    chat: '<path d="M10 16h28v18H22l-8 6v-6h-4z"/><path d="M42 26h12v16h-4v6l-7-6H30v-4"/>',
    wave: '<path d="M6 26c6-6 12-6 18 0s12 6 18 0s12-6 16-2"/><path d="M6 38c6-6 12-6 18 0s12 6 18 0s12-6 16-2"/><path d="M6 50c6-6 12-6 18 0s12 6 18 0s12-6 16-2"/>',
    clock: '<circle cx="32" cy="34" r="20"/><path d="M32 22v12l8 6"/><path d="M26 10h12"/>',
    music: '<path d="M24 46V14l26-6v32"/><circle cx="18" cy="46" r="6"/><circle cx="44" cy="40" r="6"/><path d="M24 22l26-6"/>',
    heart: '<path d="M32 52C14 40 8 30 12 20c4-8 14-8 20 0c6-8 16-8 20 0c4 10-2 20-20 32z"/>',
    map: '<path d="M8 16l14-6l20 6l14-6v38l-14 6l-20-6l-14 6z"/><path d="M22 10v38M42 16v38"/>',
    camera: '<rect x="8" y="20" width="48" height="30" rx="4"/><path d="M22 20l4-8h12l4 8"/><circle cx="32" cy="35" r="9"/>',
    charm: '<path d="M18 18h28v34a14 8 0 0 1-28 0z"/><path d="M26 10c0-4 12-4 12 0v8"/><path d="M26 30h12M26 38h12"/>',
    key: '<circle cx="20" cy="32" r="10"/><path d="M30 32h26M48 32v8M54 32v6"/>',
    sprout: '<path d="M32 54V30"/><path d="M32 34c-12 0-18-8-18-18c12 0 18 8 18 18z"/><path d="M32 30c0-10 6-16 16-16c0 10-6 16-16 16z"/><path d="M20 54h24"/>',
    ring: '<circle cx="32" cy="38" r="16"/><path d="M24 14l8-6l8 6l-8 8z"/>',
    mountain: '<path d="M4 52l18-28l10 14l8-10l20 24z"/><path d="M18 30l4 2l4-2"/><circle cx="48" cy="14" r="5"/>',
    city: '<path d="M8 54V30h12v24M20 54V16h14v38M34 54V24h12v30M46 54V36h10v18"/><path d="M25 24h4M25 32h4M25 40h4M38 32h4M38 40h4"/>',
    bouquet: '<circle cx="24" cy="20" r="7"/><circle cx="38" cy="16" r="7"/><circle cx="34" cy="30" r="6"/><path d="M26 36l6 20l6-20M22 34l10 6l10-6"/>',
  };
  function icon(name) {
    return `<svg viewBox="0 0 64 64" class="icon" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
  }

  // 塗り絵の問いかけも読み上げの対象に加える（voice/s-<id>.mp3）
  const D = CE.data;
  if (D && D.VOICE_LINES && !D.VOICE_LINES.some((l) => l.key.startsWith('s-'))) {
    SCENES.forEach((sc) => {
      const text = D.speechText(sc.title, sc.story);
      D.VOICE_LINES.push({ key: 's-' + sc.id, text, hash: D.textHash(text) });
    });
  }

  CE.scenes = { SCENES, sceneSVG, icon };
})(typeof window !== 'undefined' ? window : globalThis);
