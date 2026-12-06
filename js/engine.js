/* =========================================================
 * いろこころ  engine.js
 * クロマ・レゾナンス法（Chroma Resonance Method）診断エンジン
 * ========================================================= */
(function (root) {
  'use strict';
  const CE = (root.CE = root.CE || {});
  const C = CE.color;
  const D = CE.data;
  const clamp = C.clamp;

  // ---------- ユーティリティ ----------
  const v3 = (p, a, d) => ({ p, a, d });
  const add = (x, y, k = 1) => v3(x.p + y.p * k, x.a + y.a * k, x.d + y.d * k);
  const scale = (x, k) => v3(x.p * k, x.a * k, x.d * k);
  const sub = (x, y) => v3(x.p - y.p, x.a - y.a, x.d - y.d);
  const clampV = (x) => v3(clamp(x.p, -1, 1), clamp(x.a, -1, 1), clamp(x.d, -1, 1));
  const fromArr = (a) => v3(a[0], a[1], a[2]);
  const dist = (x, y) => Math.hypot(x.p - y.p, x.a - y.a, x.d - y.d);
  const sigmoid = (x) => 1 / (1 + Math.exp(-x));

  function hashString(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function familyOf(color) {
    const { h } = color.hsl;
    if (C.chroma(color.hsl) < 0.1) return 'neutral';
    if (h < 12 || h >= 348) return 'red';
    if (h < 40) return 'orange';
    if (h < 68) return 'yellow';
    if (h < 165) return 'green';
    if (h < 252) return 'blue';
    if (h < 300) return 'purple';
    return 'pink';
  }

  // ---------- Step 1: 色 → PAD（アンカー・カーネル・ハイブリッド） ----------
  // 色相補正テーブル（Valdez & Mehrabian の色相傾向を補間）
  const HUE_TABLE = [
    // deg,   P,     A,     D
    [0, 0.0, 0.25, 0.15], [30, 0.05, 0.2, 0.0], [55, -0.1, 0.1, -0.1], [85, -0.15, 0.15, 0.1],
    [130, 0.1, -0.1, 0.0], [180, 0.15, -0.15, -0.1], [220, 0.2, -0.2, 0.05], [275, 0.05, 0.0, 0.15],
    [320, 0.05, 0.1, 0.0], [360, 0.0, 0.25, 0.15],
  ];
  function hueTerm(h) {
    for (let i = 0; i < HUE_TABLE.length - 1; i++) {
      const [h0, ...a] = HUE_TABLE[i];
      const [h1, ...b] = HUE_TABLE[i + 1];
      if (h >= h0 && h <= h1) {
        const t = (h - h0) / (h1 - h0);
        return v3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
      }
    }
    return v3(0, 0, 0);
  }

  function regressionPAD(color) {
    const B = color.hsl.l / 100;
    const S = C.chroma(color.hsl);
    const P = ((0.69 * B + 0.22 * S) / 0.91) * 2 - 1;
    const A = ((-0.31 * B + 0.6 * S + 0.31) / 0.91) * 2 - 1;
    const Dm = ((-0.76 * B + 0.32 * S + 0.76) / 1.08) * 2 - 1;
    const base = scale(v3(P, A, Dm), 0.8);
    return clampV(add(base, hueTerm(color.hsl.h), Math.max(S, 0.15) * 1.2));
  }

  const ANCHOR_CACHE = D.ANCHORS.map((a) => {
    const c = C.makeColor(a.hex);
    return { lab: C.rgbToLab(c.rgb), pad: v3(a.p, a.a, a.d) };
  });

  const padCache = new Map();
  function colorToPAD(color) {
    if (padCache.has(color.hex)) return padCache.get(color.hex);
    const lab = C.rgbToLab(color.rgb);
    let sw = 0, acc = v3(0, 0, 0);
    for (const an of ANCHOR_CACHE) {
      const de = C.deltaE2000(lab, an.lab);
      const w = Math.exp(-Math.pow(de / 16, 2));
      sw += w;
      acc = add(acc, an.pad, w);
    }
    const reg = regressionPAD(color);
    const alpha = sw / (sw + 0.15);
    const anchor = sw > 1e-9 ? scale(acc, 1 / sw) : reg;
    const pad = clampV(add(scale(anchor, alpha), reg, 1 - alpha));
    padCache.set(color.hex, pad);
    return pad;
  }

  // ---------- Step 2: シーン評価 ----------
  /** regions: [{id, weight, hex}] */
  function evaluateScene(regions) {
    const items = regions.map((r) => ({ color: C.makeColor(r.hex), weight: r.weight }));
    const tot = items.reduce((s, i) => s + i.weight, 0);
    let pad = v3(0, 0, 0);
    items.forEach((i) => { pad = add(pad, colorToPAD(i.color), i.weight / tot); });
    const ev = C.evaluateWeighted(items);
    const adj = v3(0.25 * ev.harmony, 0.35 * (ev.tension - 0.3), 0.2 * (ev.contrast - 0.3));
    return { pad: clampV(add(pad, adj)), raw: pad, ...ev, colors: items.map((i) => i.color) };
  }

  // ---------- Step 3: 迷い指数 ----------
  function hesitationIndex(behavior) {
    const list = Object.values(behavior || {}).flat();
    if (!list.length) return 0.3;
    const avgT = list.reduce((s, b) => s + (b.time || 0), 0) / list.length;
    const avgR = list.reduce((s, b) => s + (b.repaints || 0), 0) / list.length;
    return clamp(sigmoid((avgT - 4.5) / 2.5) * 0.7 + (Math.min(avgR, 3) / 3) * 0.3, 0, 1);
  }

  // 母集団キャリブレーション（tests/engine.test.js --calibrate のランダム塗り2万回で推定）
  // 各層の中央値と標準偏差。個人の値を「母集団の中でどこにいるか」に変換して感情空間へ写像する。
  // ZCA白色化：m = 平均, W = Σ^(-1/2)。相関した P/A/D を独立な軸に直し、8タイプが偏りなく出るようにする。
  const CAL = {
    now: { m: [0.4768,  -0.171,  0.0213], W: [5.7105,  -0.1357,  1.5646,  -0.1357,  4.012,  -1.2274,  1.5646,  -1.2274,  4.3526] }, 
    core: { m: [0.5154,  -0.1864,  0.0535], W: [9.3303,  -0.2217,  2.1084,  -0.2217,  6.3844,  -1.6193,  2.1084,  -1.6193,  6.6891] }, 
    future: { m: [0.5208,  -0.1769,  0.0527], W: [5.8557,  0.0784,  1.4539,  0.0784,  4.2078,  -1.1632,  1.4539,  -1.1632,  4.2665] }, 
    color: { m: [0.3818, -0.1166, 0.0567], W: [8.1205, -0.6107, 3.2695, -0.6107, 3.2968, -1.5314, 3.2695, -1.5314, 4.9318] }, 
  };
  const CENTER = v3(0.25, 0.0, 0.12);
  const SPREAD = 0.42;
  function calibrate(x, layer) {
    const { m, W } = CAL[layer];
    const d0 = x.p - m[0], d1 = x.a - m[1], d2 = x.d - m[2];
    const z = [W[0] * d0 + W[1] * d1 + W[2] * d2, W[3] * d0 + W[4] * d1 + W[5] * d2, W[6] * d0 + W[7] * d1 + W[8] * d2];
    return clampV(v3(CENTER.p + z[0] * SPREAD, CENTER.a + z[1] * SPREAD, CENTER.d + z[2] * SPREAD));
  }
  const BASELINE = CENTER;
  const IDEAL = v3(0.55, 0.05, 0.2);

  // ---------- 適応型の問い選択（期待情報利得） ----------
  // 塗り終えた絵から「まだ見分けられていない候補」を確率分布として推定し、
  // 3問のプールのうち、答えによってその候補を最もよく分けられる問いを選ぶ。
  //   事前分布  P(h)   ∝ exp(−|x − h|² / τ)              x = いまの推定値, h = 候補の座標
  //   尤度      P(o|h) ∝ exp(κ · (h − c)・ô)            ô = 選択肢の向き（正規化した pad）
  //   情報利得  IG(q)  = H(P) − Σ_o P(o) · H(P(h | o))
  const SEL_FIXED_HES = 0.3; // 選択時は迷い指数を固定し、塗りと回答だけで再現できるようにする
  const KAPPA = 4;
  // 相手タイプ空間への分布合わせ：PT = 相手ベクトルの母集団平均・標準偏差, PR = タイプ原型の平均・標準偏差
  const PT_M = [0.307, -0.032, 0.155], PT_S = [0.271, 0.239, 0.262];
  const PR_M = [0.44, 0.016, 0.145], PR_S = [0.186, 0.442, 0.393];
  // 相手タイプの補正値（D.PARTNERS の順。tests/engine.test.js --calibrate で推定）
  const PARTNER_BIAS = [-0.118, 0.0099, -0.0318, -0.0092, 0.0512, 0.0438, -0.0109, 0.0651];
  const M_BIAS = v3(-0.193, 0.05, -0.106);

  function resolveAnswer(slot, value) {
    const pool = D.POOLS[slot];
    let q = pool[0], oid = value;
    if (typeof value === 'string' && value.includes('.')) {
      const [qid, opt] = value.split('.');
      q = pool.find((x) => x.id === qid) || pool[0];
      oid = opt;
    }
    const opt = q.options.find((x) => x.id === oid) || q.options[0];
    return { question: q, option: opt };
  }

  function hypotheses(slot, partial) {
    const S = (k) => evaluateScene(partial.scenes[k]).pad;
    if (slot === 'q1') {
      const hes = SEL_FIXED_HES;
      const x = calibrate(clampV(add(S('sky'), v3(-0.1 * hes, 0.15 * (hes - 0.4), -0.15 * (hes - 0.3)))), 'now');
      return { x, tau: 0.12, center: CENTER,
        list: D.EMOTIONS.map((e) => ({ id: e.id, label: e.name, h: fromArr(e.pad) })) };
    }
    if (slot === 'q2') {
      // 部屋までの部分的な本質ベクトル（空0.2・部屋0.45 を正規化）
      const x0 = clampV(add(scale(S('sky'), 0.2 / 0.65), S('room'), 0.45 / 0.65));
      const x = sub(calibrate(x0, 'core'), CENTER);
      const list = Object.entries(D.ARCHETYPES).map(([k, a]) => ({
        id: k, label: a.name, h: v3((k[0] === '+' ? 1 : -1) * 0.45, (k[1] === '+' ? 1 : -1) * 0.45, (k[2] === '+' ? 1 : -1) * 0.45) }));
      return { x, tau: 0.3, center: v3(0, 0, 0), list };
    }
    // q3: 未来の扉 − いまの空 = 感情モメンタム
    const hes = SEL_FIXED_HES;
    const a1 = resolveAnswer('q1', partial.answers.q1).option;
    const now = calibrate(clampV(add(add(S('sky'), fromArr(a1.pad), 0.6), v3(-0.1 * hes, 0.15 * (hes - 0.4), -0.15 * (hes - 0.3)))), 'now');
    // 第3問の回答がまだ無いぶんの偏りを、母集団平均（ランダム塗り4000回で推定）で補正
    const x = sub(sub(calibrate(S('door'), 'future'), now), M_BIAS);
    const list = Object.entries(D.FUTURES).map(([k, f]) => {
      const s = k[1] === '+' ? 0.7 : -0.7;
      return { id: k, label: f.title, h: k[0] === 'P' ? v3(s, 0, 0) : k[0] === 'A' ? v3(0, s, 0) : v3(0, 0, s) };
    });
    return { x, tau: 0.1, center: v3(0, 0, 0), list };
  }

  const entropy = (ps) => -ps.reduce((s, p) => s + (p > 1e-12 ? p * Math.log2(p) : 0), 0);
  const normalize = (ws) => { const t = ws.reduce((s, w) => s + w, 0) || 1; return ws.map((w) => w / t); };

  /**
   * partial = { scenes:{…塗り終えた絵}, answers:{…それまでの回答} } → 次に出す問い
   * opts.recent … 最近の診断で出した問いID（同じ問いが続かないよう後回しにする）
   * opts.rand   … 乱数関数。与えると「十分に役立つ問い（情報利得が最大の VARIETY 倍以上）」の中から
   *               利得に比例した確率で選ぶ。省略時は利得最大の問い（決定論的）。
   */
  const VARIETY = 0.6;
  function chooseQuestion(slot, partial, opts = {}) {
    const H = hypotheses(slot, partial);
    const prior = normalize(H.list.map((c) => Math.exp(-Math.pow(dist(H.x, c.h), 2) / H.tau)));
    const h0 = entropy(prior);
    const ranking = D.POOLS[slot].map((q) => {
      // 選択肢の向き：問いごとの平均を引いて正規化（その問いが「どの軸を分けるか」だけを見る）
      const mean = scale(q.options.reduce((s, op) => add(s, fromArr(op.pad)), v3(0, 0, 0)), 1 / q.options.length);
      const dirs = q.options.map((op) => { const p = sub(fromArr(op.pad), mean), n = Math.hypot(p.p, p.a, p.d) || 1; return scale(p, 1 / n); });
      // P(o|h)
      const lik = H.list.map((c) => {
        const d = sub(c.h, H.center);
        return normalize(dirs.map((u) => Math.exp(KAPPA * (d.p * u.p + d.a * u.a + d.d * u.d))));
      });
      let expH = 0;
      q.options.forEach((_, oi) => {
        const joint = prior.map((p, hi) => p * lik[hi][oi]);
        const po = joint.reduce((s, x) => s + x, 0);
        if (po > 0) expH += po * entropy(joint.map((x) => x / po));
      });
      return { id: q.id, question: q, ig: h0 - expH };
    }).sort((a, b) => b.ig - a.ig || a.id.localeCompare(b.id));
    const top = prior.map((p, i) => ({ ...H.list[i], p })).sort((a, b) => b.p - a.p).slice(0, 2);
    const recent = opts.recent || [];
    const best = ranking[0].ig;
    const useful = ranking.filter((r) => r.ig >= best * VARIETY);
    const fresh = useful.filter((r) => !recent.includes(r.id));
    // 役立つ問いが全部最近出ていたら、少し基準をゆるめて新しい問いを探す
    const wider = ranking.filter((r) => r.ig >= best * 0.4 && !recent.includes(r.id));
    const cands = fresh.length ? fresh : wider.length ? wider : useful;
    let chosen = cands[0];
    if (opts.rand) {
      const tot = cands.reduce((t, r) => t + r.ig, 0);
      let u = opts.rand() * tot;
      chosen = cands.find((r) => (u -= r.ig) <= 0) || cands[cands.length - 1];
    }
    return { question: chosen.question, ranking, top, entropy: h0, candidates: cands.map((r) => r.id) };
  }

  // ---------- メイン診断 ----------
  /**
   * input = {
   *   scenes: { sky:[{id,weight,hex}], room:[...], door:[...], love:[...] },
   *   answers: { q1:'sunny', q2:'tea', q3:'star' },
   *   behavior: { sky:[{time,repaints}], ... },
   *   gender: 'f' | 'm' | 'n',  age: 1〜6（10代〜60代以上）| 0（答えない）,
   *   now: Date
   * }
   */
  function diagnose(input) {
    const now = input.now || new Date();
    const S = {};
    for (const k of ['sky', 'room', 'door', 'love']) S[k] = evaluateScene(input.scenes[k]);

    const ans = {}, asked = {};
    for (const q of ['q1', 'q2', 'q3']) {
      const r = resolveAnswer(q, input.answers[q]);
      ans[q] = r.option; asked[q] = r.question;
    }
    // 問いの道すじ（どの候補を見分けるために、どの問いが選ばれたか）
    const path = ['q1', 'q2', 'q3'].map((slot) => {
      const sel = chooseQuestion(slot, { scenes: input.scenes, answers: input.answers });
      return { slot, id: asked[slot].id, question: asked[slot].title, answer: ans[slot].label, top: sel.top.map((t) => t.label) };
    });
    // 保存URLから復元するときは、記録済みの迷い指数をそのまま使う
    const hes = typeof input.hesitation === 'number' ? input.hesitation : hesitationIndex(input.behavior);
    const allHex = ['sky', 'room', 'door', 'love'].flatMap((k) => input.scenes[k].map((r) => r.hex)).join('');
    const rand = mulberry32(hashString(allHex + Object.values(input.answers).join('')));
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];

    // Step 4: 心の4層
    const rNow = clampV(add(add(S.sky.pad, fromArr(ans.q1.pad), 0.6), v3(-0.1 * hes, 0.15 * (hes - 0.4), -0.15 * (hes - 0.3))));
    let rCore = v3(0, 0, 0);
    rCore = add(rCore, S.sky.pad, 0.2);
    rCore = add(rCore, S.room.pad, 0.45);
    rCore = add(rCore, S.door.pad, 0.15);
    rCore = add(rCore, S.love.pad, 0.2);
    rCore = clampV(add(rCore, fromArr(ans.q2.pad), 0.5));
    const rFuture = clampV(add(S.door.pad, fromArr(ans.q3.pad), 0.6));
    const eNow = calibrate(rNow, 'now');
    const eCore = calibrate(rCore, 'core');
    const eFuture = calibrate(rFuture, 'future');

    const allColors = [...S.sky.colors, ...S.room.colors, ...S.door.colors, ...S.love.colors];

    // ---- 感情 ----
    const emoRank = D.EMOTIONS.map((e) => ({ e, d: dist(eNow, fromArr(e.pad)) })).sort((a, b) => a.d - b.d);
    const emotion = emoRank[0].e;
    const emotionConfidence = Math.round(clamp(1 - emoRank[0].d / (emoRank[1].d + emoRank[0].d) , 0, 1) * 100);
    const emotionSecond = emoRank[1].e;

    // ---- 性格 ----
    const centered = sub(eCore, BASELINE);
    const key = (centered.p >= 0 ? '+' : '-') + (centered.a >= 0 ? '+' : '-') + (centered.d >= 0 ? '+' : '-');
    const archetype = D.ARCHETYPES[key];

    const hues = allColors.filter((c) => C.chroma(c.hsl) > 0.1).map((c) => c.hsl.h * Math.PI / 180);
    let hueSpread = 0;
    if (hues.length > 1) {
      const cx = hues.reduce((s, h) => s + Math.cos(h), 0) / hues.length;
      const cy = hues.reduce((s, h) => s + Math.sin(h), 0) / hues.length;
      hueSpread = 1 - Math.hypot(cx, cy); // 円周分散 0..1
    }
    const warmRatio = allColors.filter((c) => ['red', 'orange', 'yellow', 'pink'].includes(familyOf(c))).length / allColors.length;
    const coolRatio = allColors.filter((c) => ['green', 'blue', 'purple'].includes(familyOf(c))).length / allColors.length;
    const avgHarmony = (S.sky.harmony + S.room.harmony + S.door.harmony + S.love.harmony) / 4;
    const avgTension = (S.sky.tension + S.room.tension + S.door.tension + S.love.tension) / 4;
    // ---- プロフィール補正（性別・年代） ----
    // ※ PAD（感情の層）は変えず、「同じ性別・年代の典型からどれだけ離れているか」を個性として読む
    const gender = ['f', 'm'].includes(input.gender) ? input.gender : 'n';
    const ageInfo = D.AGES.find((a) => a.id === Number(input.age)) || D.AGES.find((a) => a.id === 0);
    const weighted = ['sky', 'room', 'door', 'love'].flatMap((k) => input.scenes[k].map((r) => ({ c: C.makeColor(r.hex), w: r.weight })));
    let typicality = 0;
    if (gender !== 'n') {
      const peak = D.GENDER_HUE[gender] * Math.PI / 180;
      let num = 0, den = 0;
      weighted.forEach(({ c, w }) => { const k = w * C.chroma(c.hsl); num += k * Math.cos(c.hsl.h * Math.PI / 180 - peak); den += k; });
      typicality = den > 1e-6 ? num / den : 0; // -1..1（1 = その性別に多い色相の好み）
    }
    const avgChroma = weighted.reduce((s, x) => s + x.w * C.chroma(x.c.hsl), 0) / weighted.reduce((s, x) => s + x.w, 0);
    const vividness = (avgChroma - ageInfo.c) / 0.066; // 同年代の平均と比べた鮮やかさ（標準偏差単位）
    const atypical = gender === 'n' ? 0 : -typicality;
    const tb = (t) => [ans.q1, ans.q2, ans.q3].reduce((s, o) => s + (o.trait[t] || 0), 0);
    const toScore = (x) => Math.round(30 + 65 * sigmoid(x));
    const traits = [
      { id: 'passion', label: '情熱', v: toScore(2.2 * centered.a + 1.5 * (avgTension - 0.3) + 1.6 * (warmRatio - 0.4) + 4 * tb('passion') + 0.35 * vividness) },
      { id: 'kindness', label: 'やさしさ', v: toScore(2.0 * centered.p - 1.5 * centered.d + 1.8 * avgHarmony - 0.4 + 4 * tb('kindness')) },
      { id: 'intellect', label: '知性', v: toScore(2.0 * centered.d - 1.4 * centered.a + 1.6 * (coolRatio - 0.4) + 4 * tb('intellect')) },
      { id: 'sensitivity', label: '感受性', v: toScore(3.0 * (hes - 0.35) - 1.2 * centered.d + 1.5 * (hueSpread - 0.4) + 4 * tb('sensitivity') + 0.4 * atypical) },
      { id: 'creativity', label: '創造性', v: toScore(3.0 * (hueSpread - 0.4) + 1.5 * (avgTension - 0.3) + 4 * tb('creativity') + 0.6 * atypical + 0.2 * Math.abs(vividness)) },
    ];
    const topTrait = [...traits].sort((a, b) => b.v - a.v)[0];

    const harmonyNote = avgHarmony > 0.45
      ? '配色に強い統一感があり、物事をまとめ上げる「調和の力」が際立っています。'
      : avgHarmony > 0.15
        ? '統一感と個性のバランスが良く、場に合わせて自分を自然に表現できる人です。'
        : '思いがけない色の組み合わせを選ぶ、型にはまらない独創性の持ち主です。';
    const tensionNote = avgTension > 0.42
      ? 'メリハリの効いた配色からは、刺激を力に変える芯の強さが読み取れます。'
      : avgTension > 0.25
        ? '程よい緊張感のある配色は、オンとオフを上手に切り替えられる証です。'
        : 'やわらかく溶け合う配色は、人と争わず穏やかな関係を築く才能を示しています。';
    const hesNote = hes > 0.55
      ? '塗る前にじっくり迷った時間は、物事を丁寧に味わう繊細さの表れ。'
      : hes < 0.25
        ? '迷わず色を決めた潔さは、直感を信じられる心の強さの表れ。'
        : '迷いすぎず急ぎすぎない選び方は、心のバランスが取れている証。';

    const genderNote = gender === 'f'
      ? (typicality > 0.35 ? '女性に好まれやすい桃色〜赤紫の系統を素直に選ぶ、自分の感性に正直な人です。'
        : typicality < -0.2 ? '一般的な女性の色の好みにとらわれず、自分の感覚を信じて色を選べる人です。'
          : '女性らしいやわらかさと、凛とした落ち着きをバランスよく併せ持っています。')
      : gender === 'm'
        ? (typicality > 0.35 ? '男性に好まれやすい青〜青緑の系統を選ぶ、落ち着きと安定感の持ち主です。'
          : typicality < -0.2 ? '男性には珍しい暖かな色も自然に選べる、やわらかな感受性の持ち主です。'
            : '冷静さとあたたかさをバランスよく併せ持つ、包容力のある人です。')
        : '';
    const ageNote = ageInfo.id === 0 ? ''
      : vividness > 1 ? `${ageInfo.label}の平均よりも鮮やかな色を選ぶ、若々しい好奇心とエネルギーの持ち主です。`
        : vividness < -1 ? `${ageInfo.label}の平均よりも落ち着いた深みのある色を選ぶ、成熟した審美眼の持ち主です。`
          : `${ageInfo.label}らしい感覚と自分らしさのバランスが取れた色選びです。`;

    // ---- 未来 ----
    const M = sub(eFuture, eNow);
    const comps = [['P', M.p * 1.1], ['A', M.a], ['D', M.d]];
    comps.sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]));
    const futureKey = comps[0][0] + (comps[0][1] >= 0 ? '+' : '-');
    const future = D.FUTURES[futureKey];
    const month = (n) => {
      const d = new Date(now.getFullYear(), now.getMonth() + n, 1);
      return `${d.getFullYear()}年${d.getMonth() + 1}月`;
    };
    const timeline = [1, 3, 6].map((n, i) => ({ when: month(n), label: ['1ヶ月後', '3ヶ月後', '半年後'][i], text: future.steps[i] }));
    const momentum = Math.round(clamp(0.25 + Math.hypot(M.p, M.a, M.d) / 2.4, 0, 1) * 100);

    // ---- 恋愛・理想の相手 ----
    const loveRegions = input.scenes.love;
    const myUmb = C.makeColor(loveRegions.find((r) => r.id === 'mine').hex);
    const theirUmb = C.makeColor(loveRegions.find((r) => r.id === 'theirs').hex);
    const town = C.makeColor(loveRegions.find((r) => r.id === 'town').hex);
    const model = v3(0.6 * eCore.p + 0.3, -0.8 * eCore.a, -0.7 * eCore.d + 0.25);
    const partnerTarget = clampV(add(scale(model, 0.45), calibrate(colorToPAD(theirUmb), 'color'), 0.55));
    // 相手タイプ空間へ分布合わせ（平均・標準偏差のモーメントマッチング）
    const pt = v3(PR_M[0] + (partnerTarget.p - PT_M[0]) / PT_S[0] * PR_S[0],
      PR_M[1] + (partnerTarget.a - PT_M[1]) / PT_S[1] * PR_S[1],
      PR_M[2] + (partnerTarget.d - PT_M[2]) / PT_S[2] * PR_S[2]);
    // 各タイプの「なわばり」の広さの差を、タイプごとの補正値（母集団で各タイプ≒1/8になるよう推定）で打ち消す
    const partnerBase = D.PARTNERS.map((p, i) => ({ p, d: Math.pow(dist(pt, fromArr(p.pad)), 2) - PARTNER_BIAS[i] })).sort((a, b) => a.d - b.d)[0].p;
    const partner = { ...partnerBase, name: (partnerBase.names && partnerBase.names[gender]) || partnerBase.name };
    const umbPair = C.evaluatePair(myUmb, theirUmb);
    const townA = C.evaluatePair(town, myUmb), townB = C.evaluatePair(town, theirUmb);
    const compatibility = Math.round(clamp(72 + 18 * umbPair.harmony + 6 * ((townA.harmony + townB.harmony) / 2) - 8 * Math.abs(umbPair.tension - 0.35), 58, 99));
    const conds = [...partner.conds];
    // 決定論的シャッフルで5条件中4つ + 色にまつわる条件
    for (let i = conds.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [conds[i], conds[j]] = [conds[j], conds[i]]; }
    const theirFam = D.FAMILY_LABEL[familyOf(theirUmb)];
    const partnerConds = [...conds.slice(0, 3), D.PARTNER_AGE[partner.age][ageInfo.id], `${theirFam}の色が似合う、または好きな人`];

    // ---- ラッキー ----
    const target = clampV(add(eNow, sub(IDEAL, eNow), 0.4));
    const famCount = {};
    allColors.forEach((c) => { const f = familyOf(c); famCount[f] = (famCount[f] || 0) + 1; });
    const mainColor = [...S.room.colors].sort((a, b) => C.chroma(b.hsl) - C.chroma(a.hsl))[0];
    const waScored = D.WA_COLORS.map(([name, hex, meaning]) => {
      const c = C.makeColor(hex);
      const fam = familyOf(c);
      const missing = famCount[fam] ? 0 : 1;
      const score = dist(calibrate(colorToPAD(c), 'color'), target) - 0.25 * C.evaluatePair(c, mainColor).harmony - 0.1 * missing;
      return { name, hex: c.hex, meaning, color: c, fam, score };
    }).sort((a, b) => a.score - b.score);
    const luckyColor = waScored[0];
    const subLucky = waScored.find((w) => w.fam !== luckyColor.fam && C.evaluatePair(w.color, luckyColor.color).harmony > 0.2) || waScored[1];

    const motifs = [ans.q1.motif, ans.q2.motif, ans.q3.motif];
    const scoreThing = (t, famBonus) => dist(fromArr(t.pad), target)
      - (famBonus && t.fam === luckyColor.fam ? 0.12 : 0)
      - (motifs.includes(t.motif) ? 0.1 : 0);
    const forMe = (t) => !t.g || gender === 'n' || t.g === gender;
    const item = [...D.ITEMS].filter(forMe).sort((a, b) => scoreThing(a, true) - scoreThing(b, true))[0];
    const spot = [...D.SPOTS].sort((a, b) => scoreThing(a) - scoreThing(b))[0];
    const action = [...D.ACTIONS].filter(forMe).sort((a, b) => scoreThing(a) - scoreThing(b))[0];
    const luckyNumber = (hashString(allHex) % 9) + 1;
    const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
    const luckyDay = weekdays[Math.round(((luckyColor.color.hsl.h % 360) / 360) * 6)];

    // 開運配色：ラッキーカラー（地）＋つなぐ色＋あなたのメイン色（アクセント）
    const bridge = D.WA_COLORS.map(([name, hex]) => ({ name, color: C.makeColor(hex) }))
      .filter((w) => w.color.hex !== luckyColor.hex && w.color.hex !== mainColor.hex)
      .map((w) => ({ ...w, s: C.evaluateWeighted([
        { color: luckyColor.color, weight: 0.7 }, { color: w.color, weight: 0.25 }, { color: mainColor, weight: 0.05 }]).harmony }))
      .sort((a, b) => b.s - a.s)[0];
    const luckyPalette = [
      { name: luckyColor.name, hex: luckyColor.hex, role: 'ベース 70%' },
      { name: bridge.name, hex: bridge.color.hex, role: 'サブ 25%' },
      { name: 'あなたの色', hex: mainColor.hex, role: 'アクセント 5%' },
    ];

    // ---- 運勢 ----
    const star = (x) => clamp(Math.round(1 + 4 * sigmoid(x)), 1, 5);
    const fortunes = [
      { id: 'love', label: '恋愛運', v: star(2.2 * umbPair.harmony + 1.5 * eFuture.p + 0.8 * (theirUmb.hsl.l / 100 - 0.5)) },
      { id: 'work', label: '仕事運', v: star(2.0 * eFuture.d + 2.0 * S.door.contrast + 0.8 * eFuture.a - 0.6) },
      { id: 'money', label: '金運', v: star(1.6 * S.door.harmony + 1.2 * eCore.d + 1.0 * M.p) },
      { id: 'health', label: '健康運', v: star(1.6 * eNow.p - 2.0 * (avgTension - 0.3) - 1.5 * (hes - 0.4)) },
    ];

    // ---- 色彩分析 ----
    // 色のやさしさ：絵ごとに（同じ画面で並ぶ色同士で）評価して平均
    const perScene = ['sky', 'room', 'door', 'love'].map((k) => C.accessibilityIndex(S[k].colors));
    const worst = [...perScene].sort((a, b) => a.minDeltaE - b.minDeltaE)[0];
    const access = { score: Math.round(perScene.reduce((s, a) => s + a.score, 0) / perScene.length), worstType: worst.minDeltaE < 10 ? worst.worstType : null, minDeltaE: worst.minDeltaE };
    const cvdLabel = { protanopia: '1型色覚', deuteranopia: '2型色覚', tritanopia: '3型色覚' };

    return {
      scenes: S, hesitation: hes,
      layers: { now: eNow, core: eCore, future: eFuture, momentum: M },
      raw: { now: rNow, core: rCore, future: rFuture, partner: partnerTarget },
      emotion, emotionSecond, emotionConfidence,
      archetype, archetypeKey: key, traits, topTrait,
      notes: { harmony: harmonyNote, tension: tensionNote, hesitation: hesNote, gender: genderNote, age: ageNote },
      profile: { gender, age: ageInfo.id, ageLabel: ageInfo.label, typicality, vividness, partnerLabel: gender === 'n' ? '相手' : '異性' },
      path,
      future: { ...future, key: futureKey, timeline, momentum, stage: ageInfo.stage },
      partner: { ...partner, target: partnerTarget, conds: partnerConds, compatibility, myUmb: myUmb.hex, theirUmb: theirUmb.hex },
      lucky: { color: luckyColor, sub: subLucky, item, spot, action, number: luckyNumber, day: luckyDay + '曜日', palette: luckyPalette },
      fortunes,
      analysis: {
        harmony: avgHarmony, tension: avgTension, hueSpread, warmRatio, coolRatio,
        accessibility: { ...access, label: cvdLabel[access.worstType] || '' },
        mainColor: mainColor.hex,
      },
      allColors: allColors.map((c) => c.hex),
      pick,
    };
  }

  CE.engine = { PARTNER_MATCH: { PT_M, PT_S, PR_M, PR_S }, colorToPAD, regressionPAD, evaluateScene, hesitationIndex, diagnose, chooseQuestion, resolveAnswer, familyOf, hashString, mulberry32, BASELINE };
  if (typeof module !== 'undefined' && module.exports) module.exports = CE;
})(typeof window !== 'undefined' ? window : globalThis);
