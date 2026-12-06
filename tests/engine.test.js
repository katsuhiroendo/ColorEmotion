/* 診断エンジン検証:  node tests/engine.test.js [--calibrate] */
'use strict';
const path = require('path');
const assert = require('assert');
globalThis.window = globalThis;
for (const f of ['color.js', 'data.js', 'engine.js', 'scenes.js', 'qr.js', 'share.js']) require(path.join(__dirname, '..', 'js', f));
const CE = globalThis.CE;
const { color: C, engine: E, data: D } = CE;

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { console.error('  ✗ ' + name + '\n    ' + e.message); process.exitCode = 1; }
}

const SWATCHES = [...D.PALETTE.flatMap(([, t]) => t.map((x) => x[1])), ...D.NEUTRALS.map((n) => n[1])];
const SCENE_DEF = {
  sky: [['sky', 0.62], ['sea', 0.28], ['moon', 0.1]],
  room: [['wall', 0.58], ['sofa', 0.3], ['flower', 0.12]],
  door: [['garden', 0.55], ['door', 0.33], ['light', 0.12]],
  love: [['town', 0.55], ['mine', 0.25], ['theirs', 0.2]],
};
function randomInput(rand) {
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const scenes = {};
  for (const [k, regs] of Object.entries(SCENE_DEF)) scenes[k] = regs.map(([id, weight]) => ({ id, weight, hex: pick(SWATCHES) }));
  // 実際のアプリと同じく、塗り終えた絵から問いを選んでから答える
  const answers = {};
  for (const q of ['q1', 'q2', 'q3']) {
    const question = E.chooseQuestion(q, { scenes, answers }, { rand }).question;
    answers[q] = question.id + '.' + pick(question.options).id;
  }
  const behavior = { sky: [{ time: 1 + rand() * 8, repaints: Math.floor(rand() * 3) }] };
  return { scenes, answers, behavior, now: new Date(2026, 11, 6) };
}

console.log('\n[color]');
test('WCAG: 黒×白 = 21:1', () => {
  assert.strictEqual(Math.round(C.contrastRatio(C.hexToRgb('#000000'), C.hexToRgb('#FFFFFF'))), 21);
});
test('WCAG: #DC2626 on white ≈ 4.83', () => {
  const r = C.contrastRatio(C.hexToRgb('#DC2626'), C.hexToRgb('#FFFFFF'));
  assert.ok(Math.abs(r - 4.83) < 0.05, r);
});
test('ΔE2000: Sharma 2005 テストペア (50,2.6772,-79.7751)/(50,0,-82.7485) = 2.0425', () => {
  const d = C.deltaE2000({ L: 50, a: 2.6772, b: -79.7751 }, { L: 50, a: 0, b: -82.7485 });
  assert.ok(Math.abs(d - 2.0425) < 1e-3, d);
});
test('色覚シミュレーション: 赤と緑は2型で見分けにくくなる', () => {
  const g = C.hexToRgb('#22C55E'), r = C.hexToRgb('#EF4444');
  const normal = C.deltaE2000(C.rgbToLab(g), C.rgbToLab(r));
  const deut = C.deltaE2000(C.rgbToLab(C.simulateCVD(g, 'deuteranopia')), C.rgbToLab(C.simulateCVD(r, 'deuteranopia')));
  assert.ok(deut < normal / 2, `${normal} -> ${deut}`);
});
test('配色評価: 水色×淡緑は 黄×黒 より調和的で緊張が低い', () => {
  const a = C.evaluatePair(C.makeColor('#87CEEB'), C.makeColor('#A8E6CF'));
  const b = C.evaluatePair(C.makeColor('#FFD700'), C.makeColor('#111111'));
  assert.ok(a.tension < b.tension && a.tension < 0.2, JSON.stringify({ a, b }));
});

console.log('\n[engine: color → PAD]');
test('アンカー色はほぼ実測値を再現する', () => {
  for (const an of D.ANCHORS) {
    const p = E.colorToPAD(C.makeColor(an.hex));
    const d = Math.hypot(p.p - an.p, p.a - an.a, p.d - an.d);
    assert.ok(d < 0.4, `${an.hex} dist ${d.toFixed(2)}`);
  }
});
test('淡いピンクは鮮やかな赤より快・低覚醒', () => {
  const pink = E.colorToPAD(C.makeColor('#F7D9E8')), red = E.colorToPAD(C.makeColor('#E2475A'));
  assert.ok(pink.p > red.p && pink.a < red.a);
});
test('深い色ほど支配性（重さ）が高い', () => {
  const navy = E.colorToPAD(C.makeColor('#1C2457')), sky = E.colorToPAD(C.makeColor('#D4E8F6'));
  assert.ok(navy.d > sky.d);
});

console.log('\n[engine: diagnose]');
const sample = {
  scenes: {
    sky: [{ id: 'sky', weight: 0.62, hex: '#D4E8F6' }, { id: 'sea', weight: 0.28, hex: '#4FA3DB' }, { id: 'moon', weight: 0.1, hex: '#FAF0C4' }],
    room: [{ id: 'wall', weight: 0.58, hex: '#F2EBDD' }, { id: 'sofa', weight: 0.3, hex: '#D3EBDA' }, { id: 'flower', weight: 0.12, hex: '#E05A9C' }],
    door: [{ id: 'garden', weight: 0.55, hex: '#E5F0C8' }, { id: 'door', weight: 0.33, hex: '#8A4A23' }, { id: 'light', weight: 0.12, hex: '#F2C230' }],
    love: [{ id: 'town', weight: 0.55, hex: '#BFBDBA' }, { id: 'mine', weight: 0.25, hex: '#F7D9E8' }, { id: 'theirs', weight: 0.2, hex: '#1C2457' }],
  },
  answers: { q1: 'sunny', q2: 'tea', q3: 'flower' },
  behavior: { sky: [{ time: 3, repaints: 0 }] },
  now: new Date(2026, 11, 6),
};
test('全項目が出力される', () => {
  const r = E.diagnose(sample);
  for (const k of ['emotion', 'archetype', 'traits', 'future', 'partner', 'lucky', 'fortunes', 'analysis']) assert.ok(r[k], k);
  assert.ok(/^#[0-9A-F]{6}$/.test(r.lucky.color.hex));
  assert.strictEqual(r.future.timeline[0].when, '2027年1月');
  assert.ok(r.partner.compatibility >= 58 && r.partner.compatibility <= 99);
  console.log(`    → ${r.emotion.name} / ${r.archetype.name} / ${r.future.title} / ${r.partner.name} / ${r.lucky.color.name} / ${r.lucky.item.name}`);
});
test('決定論的：同じ入力は同じ結果', () => {
  const a = E.diagnose(sample), b = E.diagnose(sample);
  assert.deepStrictEqual(
    [a.emotion.id, a.archetype.name, a.partner.id, a.lucky.color.name, a.partner.conds.join()],
    [b.emotion.id, b.archetype.name, b.partner.id, b.lucky.color.name, b.partner.conds.join()]);
});
test('暗く緊張感のある塗りは、明るく穏やかな塗りと異なる感情になる', () => {
  const dark = JSON.parse(JSON.stringify(sample));
  dark.scenes.sky = [{ id: 'sky', weight: 0.62, hex: '#121212' }, { id: 'sea', weight: 0.28, hex: '#7A1F2B' }, { id: 'moon', weight: 0.1, hex: '#F2C230' }];
  dark.answers.q1 = 'cloudy';
  dark.now = sample.now;
  const a = E.diagnose(sample), b = E.diagnose(dark);
  assert.notStrictEqual(a.emotion.id, b.emotion.id);
  assert.ok(a.layers.now.p > b.layers.now.p);
});

console.log('\n[share: URL保存とQR]');
test('URLへの保存→復元で塗り・回答・名前・年月が一致（自由色を含む）', () => {
  const fills = {};
  CE.scenes.SCENES.forEach((sc) => { fills[sc.id] = {}; sc.regions.forEach((r, i) => { fills[sc.id][r.id] = CE.share.SWATCHES[(i * 7 + sc.id.length) % 36]; }); });
  fills.love.theirs = '#ABCDEF';
  const answers = { q1: 'A2.thrill', q2: 'B3.charm', q3: 'C2.seed' };
  const h = CE.share.encode({ fills, answers, hesitation: 0.37, date: new Date(2026, 11, 15), nickname: 'さくら.も' });
  const d = CE.share.decode('#' + h);
  assert.deepStrictEqual(d.fills, fills);
  assert.deepStrictEqual(d.answers, answers);
  assert.strictEqual(d.hesitation, 0.37);
  assert.strictEqual(d.nickname, 'さくら.も');
  assert.strictEqual(d.date.getMonth(), 11);
});
test('復元した入力は元の診断と完全に同じ結果になる', () => {
  const fills = {};
  CE.scenes.SCENES.forEach((sc) => { fills[sc.id] = {}; sample.scenes[sc.id].forEach((r) => { fills[sc.id][r.id] = r.hex; }); });
  const date = new Date(2026, 11, 15);
  const a = E.diagnose({ ...sample, hesitation: 0.42, now: date });
  const d = CE.share.decode(CE.share.encode({ fills, answers: sample.answers, hesitation: 0.42, date, nickname: '' }));
  const scenes = {};
  CE.scenes.SCENES.forEach((sc) => { scenes[sc.id] = sc.regions.map((r) => ({ id: r.id, weight: r.weight, hex: d.fills[sc.id][r.id] })); });
  const b = E.diagnose({ scenes, answers: d.answers, hesitation: d.hesitation, now: d.date });
  const pick = (r) => [r.emotion.id, r.archetype.name, r.future.title, r.partner.id, r.partner.compatibility, r.lucky.color.name, r.lucky.item.name, r.future.timeline[0].when, r.traits.map((t) => t.v).join()];
  assert.deepStrictEqual(pick(b), pick(a));
});
test('性別・年代がURLに保存され、旧形式(v1)のURLも読める', () => {
  const fills = {};
  CE.scenes.SCENES.forEach((sc) => { fills[sc.id] = {}; sc.regions.forEach((r) => { fills[sc.id][r.id] = CE.share.SWATCHES[3]; }); });
  const answers = { q1: 'sunny', q2: 'book', q3: 'bird' };
  const d = CE.share.decode(CE.share.encode({ fills, answers, hesitation: 0.2, date: new Date(2026, 11, 15), nickname: 'ゆう', gender: 'm', age: 4 }));
  assert.strictEqual(d.gender, 'm'); assert.strictEqual(d.age, 4); assert.strictEqual(d.nickname, 'ゆう');
  const v1 = CE.share.decode('#r=1.' + '3'.repeat(12) + '.000.20.202612');
  assert.strictEqual(v1.gender, 'n'); assert.strictEqual(v1.age, 0);
  const v2 = CE.share.decode('#r=2.' + '3'.repeat(12) + '.123.20.202612.f3');
  assert.deepStrictEqual(v2.answers, { q1: 'A1.cloudy', q2: 'B1.letter', q3: 'C1.flower' });
});

console.log('\n[適応型の問い]');
test('旧形式の回答ID（プール先頭の問い）もそのまま解釈できる', () => {
  assert.strictEqual(E.resolveAnswer('q1', 'sunny').option.id, 'sunny');
  assert.strictEqual(E.resolveAnswer('q2', 'B2.plan').question.id, 'B2');
  const a = E.diagnose(sample), b = E.diagnose({ ...sample, answers: { q1: 'A1.sunny', q2: 'B1.tea', q3: 'C1.flower' } });
  assert.strictEqual(a.emotion.id, b.emotion.id); assert.strictEqual(a.partner.id, b.partner.id);
});
test('塗り方によって次の問いが変わり、どの問いも出番がある', () => {
  // アプリと同じく直近3回ぶんの問いを覚えながら1500回遊ぶ
  const rand = E.mulberry32(5), count = {};
  let recent = [];
  for (let i = 0; i < 1500; i++) {
    const inp = randomInput(rand), answers = {}, asked = [];
    for (const q of ['q1', 'q2', 'q3']) {
      const sel = E.chooseQuestion(q, { scenes: inp.scenes, answers }, { rand, recent });
      asked.push(sel.question.id); answers[q] = sel.question.id + '.' + sel.question.options[0].id;
      count[sel.question.id] = (count[sel.question.id] || 0) + 1;
    }
    recent = [...asked, ...recent].slice(0, 9);
  }
  console.log('    → ' + Object.keys(count).sort().map((k) => `${k}:${(count[k] / 15).toFixed(0)}%`).join(' '));
  for (const pool of Object.values(D.POOLS)) for (const q of pool) assert.ok((count[q.id] || 0) / 1500 > 0.08, q.id + ' が出にくい');
});
test('選ばれる問いは決定論的で、情報利得が最大のもの', () => {
  const s1 = E.chooseQuestion('q1', { scenes: sample.scenes, answers: {} });
  const s2 = E.chooseQuestion('q1', { scenes: sample.scenes, answers: {} });
  assert.strictEqual(s1.question.id, s2.question.id);
  assert.ok(s1.ranking[0].ig >= s1.ranking[1].ig && s1.ranking[1].ig >= s1.ranking[2].ig);
  assert.strictEqual(s1.top.length, 2);
  const r = E.diagnose(sample);
  assert.strictEqual(r.path.length, 3);
});
test('最近出た問いは後回しになり、続けて遊んでも同じ問いが続かない', () => {
  const rand = E.mulberry32(21);
  let recent = [], repeats = 0;
  for (let i = 0; i < 300; i++) {
    const inp = randomInput(rand), answers = {}, asked = [];
    for (const q of ['q1', 'q2', 'q3']) {
      const sel = E.chooseQuestion(q, { scenes: inp.scenes, answers }, { rand, recent });
      if (recent.includes(sel.question.id)) repeats++;
      asked.push(sel.question.id); answers[q] = sel.question.id + '.' + sel.question.options[0].id;
    }
    recent = [...asked, ...recent].slice(0, 9);
  }
  assert.ok(repeats / 900 < 0.05, `直近3回の問いの再出題 ${(repeats / 9).toFixed(1)}%`);
});
test('どの問いも情報利得が最大の VARIETY 倍以上のものから選ばれる', () => {
  const rand = E.mulberry32(8);
  for (let i = 0; i < 200; i++) {
    const inp = randomInput(rand);
    const sel = E.chooseQuestion('q2', { scenes: inp.scenes, answers: inp.answers }, { rand });
    const ig = sel.ranking.find((r) => r.id === sel.question.id).ig;
    assert.ok(ig >= sel.ranking[0].ig * 0.6 - 1e-9);
  }
});
test('v3のURLに出された問いが保存される', () => {
  const fills = {};
  CE.scenes.SCENES.forEach((sc) => { fills[sc.id] = {}; sc.regions.forEach((r) => { fills[sc.id][r.id] = CE.share.SWATCHES[5]; }); });
  const answers = { q1: 'A6.forest', q2: 'B2.mood', q3: 'C5.lantern' };
  const h = CE.share.encode({ fills, answers, hesitation: 0.1, date: new Date(2026, 11, 15), nickname: '', gender: 'f', age: 3 });
  assert.ok(h.startsWith('r=3.'));
  assert.deepStrictEqual(CE.share.decode(h).answers, answers);
});
test('性別：男性には女性向けアイテムが出ず、相手は女性の呼び名になる', () => {
  const rand = E.mulberry32(11);
  for (let i = 0; i < 400; i++) {
    const inp = randomInput(rand);
    const m = E.diagnose({ ...inp, gender: 'm', age: 3 });
    assert.notStrictEqual(m.lucky.item.g, 'f', m.lucky.item.name);
    assert.notStrictEqual(m.lucky.action.g, 'f');
    assert.ok(!/紳士|少年/.test(m.partner.name), m.partner.name);
    const f = E.diagnose({ ...inp, gender: 'f', age: 3 });
    assert.notStrictEqual(f.lucky.item.g, 'm');
    assert.strictEqual(f.profile.partnerLabel, '異性');
  }
});
test('性別・年代は感情や性格タイプ（PAD）を変えず、特性と年齢条件に反映される', () => {
  const a = E.diagnose({ ...sample, gender: 'f', age: 2 });
  const b = E.diagnose({ ...sample, gender: 'm', age: 6 });
  assert.strictEqual(a.emotion.id, b.emotion.id);
  assert.strictEqual(a.archetype.name, b.archetype.name);
  assert.notDeepStrictEqual(a.traits.map((t) => t.v), b.traits.map((t) => t.v));
  assert.ok(a.partner.conds.includes(CE.data.PARTNER_AGE[a.partner.age][2]));
  assert.ok(b.partner.conds.includes(CE.data.PARTNER_AGE[b.partner.age][6]));
  assert.ok(a.future.stage.startsWith('20代') && b.future.stage.startsWith('60代'));
});
test('これまでの診断結果：新しい順に保存・重複なし・削除・旧形式の「前回」を引き継ぐ', () => {
  const store = {};
  globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const fills = {};
  CE.scenes.SCENES.forEach((sc) => { fills[sc.id] = {}; sc.regions.forEach((r) => { fills[sc.id][r.id] = CE.share.SWATCHES[8]; }); });
  const mk = (q1) => CE.share.encode({ fills, answers: { q1, q2: 'B1.tea', q3: 'C1.cat' }, hesitation: 0.2, date: new Date(2026, 11, 15), nickname: '' });
  const [a, b, c] = [mk('A1.sunny'), mk('A2.rest'), mk('A3.song')];
  store['irokokoro:last'] = a;                       // 以前の版の保存
  assert.deepStrictEqual(CE.share.history().map((x) => x.h), [a]);
  CE.share.remember(b, 2); CE.share.remember(c, 3); CE.share.remember(b, 4);
  assert.deepStrictEqual(CE.share.history().map((x) => x.h), [b, c, a]);
  CE.share.removeHistory(c);
  assert.deepStrictEqual(CE.share.history().map((x) => x.h), [b, a]);
  for (let i = 0; i < 60; i++) CE.share.remember(mk('A1.sunny').replace('.20.', '.' + String(i).padStart(2, '0').slice(-2) + '.'), 10 + i);
  assert.ok(CE.share.history().length <= 50);
  delete globalThis.localStorage;
});
test('壊れたURLは null を返す', () => {
  for (const bad of ['', '#x=1', '#r=2.abc', '#r=2.' + '0'.repeat(12) + '.000.10.202612.x9', '#r=3.' + '0'.repeat(12) + '.000.10.202612', '#r=1.zzz.000.10.202612', '#r=1.' + '0'.repeat(12) + '.009.10.202612', '#r=1.' + '0'.repeat(12) + '.000.10.202613']) assert.strictEqual(CE.share.decode(bad), null, bad);
});
test('QR: 長い日本語ニックネーム付きURLも15型以内に収まり、サイズと機能パターンが正しい', () => {
  const url = 'https://katsuhiroendo.github.io/ColorEmotion/#r=1.' + '~ABCDEF'.repeat(12) + '.123.99.202612.' + encodeURIComponent('あいうえおかきくけこさし') + '/extra/path/for/custom/domain';
  const q = CE.qr.encode(url);
  assert.ok(q.version <= 15 && q.size === q.version * 4 + 17);
  const m = q.modules, n = q.size;
  for (const [x0, y0] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
    assert.ok(m[y0][x0] && m[y0 + 6][x0 + 6] && !m[y0 + 1][x0 + 1] && m[y0 + 3][x0 + 3], 'finder');
  }
  for (let i = 8; i < n - 8; i++) assert.strictEqual(m[6][i], i % 2 === 0, 'timing');
  assert.ok(m[n - 8][8], 'dark module');
});

// ---- 分布チェック & 基準点キャリブレーション ----
console.log('\n[distribution: random 20000 runs]');
const rand = E.mulberry32(42);
const N = 20000;
const cnt = { arche: {}, emo: {}, partner: {}, lucky: {}, item: {}, future: {} };
let core = { p: 0, a: 0, d: 0 };
for (let i = 0; i < N; i++) {
  const r = E.diagnose(randomInput(rand));
  core.p += r.layers.core.p; core.a += r.layers.core.a; core.d += r.layers.core.d;
  const inc = (o, k) => { o[k] = (o[k] || 0) + 1; };
  inc(cnt.arche, r.archetype.name); inc(cnt.emo, r.emotion.name); inc(cnt.partner, r.partner.name);
  inc(cnt.lucky, r.lucky.color.name); inc(cnt.item, r.lucky.item.name); inc(cnt.future, r.future.title);
}
const mean = { p: core.p / N, a: core.a / N, d: core.d / N };
console.log(`  core mean: P=${mean.p.toFixed(3)} A=${mean.a.toFixed(3)} D=${mean.d.toFixed(3)}  (BASELINE ${JSON.stringify(E.BASELINE)})`);
const show = (title, o) => console.log(`  ${title}: ` + Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / N * 100).toFixed(1)}%`).join(', '));
for (const [k, o] of Object.entries(cnt)) show(k, o);

test('8アーキタイプがすべて出現し、最大でも30%未満', () => {
  assert.strictEqual(Object.keys(cnt.arche).length, 8);
  assert.ok(Math.max(...Object.values(cnt.arche)) / N < 0.3);
});
test('感情は8種類以上が出現', () => assert.ok(Object.keys(cnt.emo).length >= 8));
test('理想の相手は8タイプすべてが出現し、どのタイプも8〜18%', () => {
  assert.strictEqual(Object.keys(cnt.partner).length, 8);
  for (const v of Object.values(cnt.partner)) assert.ok(v / N > 0.08 && v / N < 0.18, (v / N).toFixed(3));
});
test('ラッキーカラーは12色以上が出現', () => assert.ok(Object.keys(cnt.lucky).length >= 12));
test('基準点が母集団平均と近い (|Δ| < 0.05)', () => {
  assert.ok(Math.abs(mean.p - E.BASELINE.p) < 0.05 && Math.abs(mean.a - E.BASELINE.a) < 0.05 && Math.abs(mean.d - E.BASELINE.d) < 0.05);
});

if (process.argv.includes('--calibrate')) {
  const r2 = E.mulberry32(7); const L = { now: [], core: [], future: [] };
  for (let i = 0; i < N; i++) { const r = E.diagnose(randomInput(r2)); for (const k in L) L[k].push(r.raw[k]); }
  const stat = (arr, ax) => { const v = arr.map((x) => x[ax]).sort((a, b) => a - b); const m = v.reduce((s, x) => s + x, 0) / v.length;
    return { med: +v[v.length >> 1].toFixed(3), std: +Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length).toFixed(3) }; };
  const corr = (arr, a, b) => { const n = arr.length, ma = arr.reduce((s, x) => s + x[a], 0) / n, mb = arr.reduce((s, x) => s + x[b], 0) / n;
    let c = 0, va = 0, vb = 0; for (const x of arr) { c += (x[a] - ma) * (x[b] - mb); va += (x[a] - ma) ** 2; vb += (x[b] - mb) ** 2; } return +(c / Math.sqrt(va * vb)).toFixed(2); };
  for (const k in L) console.log(k, JSON.stringify({ p: stat(L[k], 'p'), a: stat(L[k], 'a'), d: stat(L[k], 'd') }), 'corr pa/pd/ad', corr(L[k], 'p', 'a'), corr(L[k], 'p', 'd'), corr(L[k], 'a', 'd'));
  // 相手タイプ：相手ベクトルの平均・標準偏差 → 原型空間へ写像し、各タイプが1/8になる補正値を反復推定
  {
    const T = []; const r3 = E.mulberry32(9);
    for (let i = 0; i < N; i++) T.push(E.diagnose(randomInput(r3)).raw.partner);
    const ax = ['p', 'a', 'd'], { PR_M, PR_S } = E.PARTNER_MATCH;
    const PT_M = ax.map((k) => +(T.reduce((s, x) => s + x[k], 0) / N).toFixed(3));
    const PT_S = ax.map((k, j) => +Math.sqrt(T.reduce((s, x) => s + (x[k] - PT_M[j]) ** 2, 0) / N).toFixed(3));
    const pts = T.map((x) => ax.map((k, j) => PR_M[j] + (x[k] - PT_M[j]) / PT_S[j] * PR_S[j]));
    const P = D.PARTNERS.map((p) => p.pad), b = P.map(() => 0);
    const share = () => { const c = P.map(() => 0); for (const q of pts) { let bi = 0, bd = Infinity; P.forEach((pp, i) => { const d = (q[0] - pp[0]) ** 2 + (q[1] - pp[1]) ** 2 + (q[2] - pp[2]) ** 2 - b[i]; if (d < bd) { bd = d; bi = i; } }); c[bi]++; } return c.map((x) => x / N); };
    for (let it = 0; it < 400; it++) { const sh = share(); sh.forEach((x, i) => { b[i] += 0.3 * (1 / P.length - x); }); }
    const m0 = b.reduce((s, x) => s + x, 0) / b.length;
    console.log('PARTNER PT_M', JSON.stringify(PT_M), 'PT_S', JSON.stringify(PT_S));
    console.log('PARTNER_BIAS', JSON.stringify(b.map((x) => +(x - m0).toFixed(4))), 'share', share().map((x) => (x * 100).toFixed(1)).join(' '));
  }
  // ZCA 白色化行列 W = Σ^(-1/2)（Jacobi 固有値分解）
  const zca = (arr) => {
    const ax = ['p', 'a', 'd'], n = arr.length;
    const m = ax.map((a) => arr.reduce((s, x) => s + x[a], 0) / n);
    const S = ax.map((a, i) => ax.map((b, j) => arr.reduce((s, x) => s + (x[a] - m[i]) * (x[b] - m[j]), 0) / n));
    let A = S.map((r) => r.slice()), V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (let it = 0; it < 100; it++) {
      let p = 0, q = 1; for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) if (Math.abs(A[i][j]) > Math.abs(A[p][q])) { p = i; q = j; }
      if (Math.abs(A[p][q]) < 1e-12) break;
      const th = 0.5 * Math.atan2(2 * A[p][q], A[q][q] - A[p][p]), c = Math.cos(th), s = Math.sin(th);
      const J = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; J[p][p] = c; J[q][q] = c; J[p][q] = s; J[q][p] = -s;
      const mul = (X, Y) => X.map((r, i) => Y[0].map((_, j) => r.reduce((t, _, k) => t + X[i][k] * Y[k][j], 0)));
      const Jt = J[0].map((_, i) => J.map((r) => r[i]));
      A = mul(mul(Jt, A), J); V = mul(V, J);
    }
    const W = [0, 1, 2].map((i) => [0, 1, 2].map((j) => [0, 1, 2].reduce((t, k) => t + V[i][k] * V[j][k] / Math.sqrt(A[k][k]), 0)));
    return { m: m.map((x) => +x.toFixed(4)), W: W.flat().map((x) => +x.toFixed(4)) };
  };
  for (const k in L) console.log('CAL', k, JSON.stringify(zca(L[k])));
  const colorPads = [...SWATCHES, ...D.WA_COLORS.map((w) => w[1])].map((h) => E.colorToPAD(C.makeColor(h)));
  console.log('CAL', 'color', JSON.stringify(zca(colorPads)));
}
console.log(`\n${passed} passed${process.exitCode ? ', some FAILED' : ''}\n`);
