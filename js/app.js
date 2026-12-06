/* =========================================================
 * いろこころ  app.js ― 画面遷移とインタラクション
 * ========================================================= */
(function () {
  'use strict';
  const { color: C, data: D, engine: E, scenes: SC, art: A, qr: QR, share: SH } = window.CE;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const STEPS = [
    { type: 'paint', scene: 0 }, { type: 'q', q: 'q1' },
    { type: 'paint', scene: 1 }, { type: 'q', q: 'q2' },
    { type: 'paint', scene: 2 }, { type: 'q', q: 'q3' },
    { type: 'paint', scene: 3 },
  ];

  const state = {
    step: -1, nickname: '', fills: {}, answers: {}, behavior: {}, qviews: {},
    active: null, activeSince: 0, lastPoint: null, result: null, stopBloom: null,
    shareHash: '', restored: false, own: false, gender: null, age: null, pstep: 0,
  };

  // ---------- 画面 ----------
  function show(id) {
    A.Voice.stop();
    document.querySelectorAll('.screen').forEach((s) => s.removeAttribute('data-active'));
    const el = $('#screen-' + id);
    el.setAttribute('data-active', '');
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    $('#progress').classList.toggle('show', id === 'paint' || id === 'question');
  }

  function renderProgress() {
    $('#progress').innerHTML = STEPS.map((s, i) => {
      let style = '', cls = '';
      if (s.type === 'paint') {
        const sc = SC.SCENES[s.scene];
        const f = state.fills[sc.id] || {};
        const cols = sc.regions.map((r) => f[r.id]).filter(Boolean);
        if (cols.length === sc.regions.length) { cls = 'done'; style = `background:linear-gradient(135deg,${cols.join(',')})`; }
      } else if (state.answers[s.q]) { cls = 'done'; style = 'background:var(--gold)'; }
      if (i === state.step) cls += ' now';
      return `<i class="${cls}" style="${style}"></i>`;
    }).join('');
  }

  function setTint(hex) {
    document.documentElement.style.setProperty('--tint', C.mix(hex, '#FBF7F2', 0.55));
  }

  function next() {
    state.step++;
    if (state.step >= STEPS.length) return brew();
    const s = STEPS[state.step];
    if (s.type === 'paint') renderPaint(s.scene);
    else renderQuestion(s.q);
    renderProgress();
  }

  // ---------- パレット ----------
  function buildPalette() {
    const pal = $('#palette');
    let html = '';
    const tones = ['淡', '彩', '深'];
    tones.forEach((tone, ti) => {
      D.PALETTE.forEach(([, list]) => {
        const [name, hex] = list[ti];
        html += `<button class="swatch" style="--c:${hex}" data-hex="${hex}" aria-label="${name}（${tone}）" title="${name}"></button>`;
      });
    });
    D.NEUTRALS.forEach(([name, hex]) => {
      html += `<button class="swatch" style="--c:${hex}" data-hex="${hex}" aria-label="${name}" title="${name}"></button>`;
    });
    pal.innerHTML = html;
    pal.addEventListener('click', (e) => {
      const b = e.target.closest('.swatch');
      if (b) paint(b.dataset.hex);
    });
    $('#customColor').addEventListener('change', (e) => paint(e.target.value.toUpperCase()));
  }

  // ---------- 塗り絵 ----------
  function currentScene() { return SC.SCENES[STEPS[state.step].scene]; }

  function renderPaint(idx) {
    const sc = SC.SCENES[idx];
    state.fills[sc.id] = state.fills[sc.id] || {};
    state.behavior[sc.id] = state.behavior[sc.id] || {};
    $('#sceneLayer').textContent = `${idx + 1} / 4 ・ ${sc.layer}`;
    $('#sceneTitle').textContent = sc.title;
    $('#sceneStory').textContent = sc.story;
    $('#sceneHost').innerHTML = SC.sceneSVG(sc);
    $('#paintHint').style.opacity = 1;
    const svg = $('#sceneHost svg');
    svg.querySelectorAll('.paint').forEach((g) => {
      const id = g.dataset.region;
      applyFill(g, state.fills[sc.id][id]);
      g.addEventListener('click', (e) => {
        state.lastPoint = svgPoint(svg, e);
        setActive(id);
      });
    });
    $('#nextBtn').textContent = idx === 3 ? '診断する' : '次へ';
    show('paint');
    speak(`${sc.title}。${sc.story}`, 's-' + sc.id);
    const first = sc.regions.find((r) => !state.fills[sc.id][r.id]) || sc.regions[0];
    setActive(first.id);
    updatePaintUI();
  }

  function applyFill(g, hex) {
    if (hex) { g.setAttribute('fill', hex); g.classList.remove('empty'); g.classList.add('painted'); }
    else { g.removeAttribute('fill'); g.classList.add('empty'); g.classList.remove('painted'); }
  }

  function svgPoint(svg, e) {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: p.x, y: p.y };
  }

  function setActive(id) {
    state.active = id;
    state.activeSince = performance.now();
    const svg = $('#sceneHost svg');
    svg.querySelectorAll('.paint').forEach((g) => g.classList.toggle('active', g.dataset.region === id));
    updatePaintUI();
  }

  function updatePaintUI() {
    const sc = currentScene();
    const f = state.fills[sc.id];
    $('#regionChips').innerHTML = sc.regions.map((r) => `
      <button class="chip" role="tab" data-id="${r.id}" aria-selected="${r.id === state.active}">
        <i class="${f[r.id] ? 'filled' : ''}" style="${f[r.id] ? 'background:' + f[r.id] : ''}"></i>${r.label}<small>${Math.round(r.weight * 100)}%</small>
      </button>`).join('');
    $('#regionChips').querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => { state.lastPoint = null; setActive(b.dataset.id); }));
    document.querySelectorAll('.swatch').forEach((s) => s.classList.toggle('selected', s.dataset.hex === f[state.active]));
    $('#nextBtn').disabled = sc.regions.some((r) => !f[r.id]);
  }

  function paint(hex) {
    const sc = currentScene();
    const id = state.active;
    if (!id) return;
    const prev = state.fills[sc.id][id];
    if (prev === hex) return;
    // 行動シグナル（迷い指数）
    const b = state.behavior[sc.id][id] || { time: 0, repaints: 0 };
    if (!prev) b.time = (performance.now() - state.activeSince) / 1000;
    else b.repaints += 1;
    state.behavior[sc.id][id] = b;

    state.fills[sc.id][id] = hex;
    A.Sound.play(hex);
    A.Ambient.addColor(hex);
    if (sc.regions[0].id === id) setTint(hex);
    $('#paintHint').style.opacity = 0;

    const svg = $('#sceneHost svg');
    const g = svg.querySelector(`.paint[data-region="${id}"]`);
    ripple(svg, g, hex, () => applyFill(g, hex));

    // 次の未塗りパーツへ
    const nextR = sc.regions.find((r) => !state.fills[sc.id][r.id]);
    if (nextR) setTimeout(() => { if (state.active === id) { state.lastPoint = null; setActive(nextR.id); } }, 520);
    updatePaintUI();
    renderProgress();
  }

  let clipSeq = 0;
  function ripple(svg, g, hex, done) {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return done();
    const NS = 'http://www.w3.org/2000/svg';
    const bb = g.getBBox();
    const p = state.lastPoint || { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 };
    const maxR = Math.hypot(Math.max(p.x - bb.x, bb.x + bb.width - p.x), Math.max(p.y - bb.y, bb.y + bb.height - p.y)) + 4;
    const cid = 'rip' + ++clipSeq;
    const clip = document.createElementNS(NS, 'clipPath');
    clip.setAttribute('id', cid);
    const circ = document.createElementNS(NS, 'circle');
    circ.setAttribute('cx', p.x); circ.setAttribute('cy', p.y); circ.setAttribute('r', 0);
    clip.appendChild(circ);
    svg.appendChild(clip);
    const layer = g.cloneNode(true);
    layer.removeAttribute('data-region');
    layer.setAttribute('class', 'ripple-layer painted');
    layer.setAttribute('fill', hex);
    layer.setAttribute('clip-path', `url(#${cid})`);
    layer.style.filter = 'url(#watercolor)';
    g.after(layer);
    const start = performance.now(), dur = 760;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / dur);
      const e = 1 - Math.pow(1 - t, 3);
      circ.setAttribute('r', (maxR * e).toFixed(1));
      if (t < 1) requestAnimationFrame(tick);
      else { done(); layer.remove(); clip.remove(); }
    };
    requestAnimationFrame(tick);
  }

  // ---------- 絵カード質問 ----------
  // 塗った絵から「まだ見分けられていない2つの候補」を読み取り、それを最もよく分ける問いを出す
  // 毎回同じ問いにならないよう、十分に役立つ問いの中からランダムに選び、最近の診断で出た問いは後回しにする
  const ADAPT_LEAD = {
    q1: [
      (a, b) => `いまの心は「${a}」と「${b}」のあいだで揺れているようです。`,
      (a, b) => `空の色に「${a}」と「${b}」、ふたつの気配が映っています。`,
      (a, b) => `「${a}」なのか、「${b}」なのか…もう少しだけ心の声を聞かせてください。`,
    ],
    q2: [
      (a, b) => `部屋の色から「${a}」と「${b}」、ふたつの素顔が見えています。`,
      (a, b) => `この部屋の主は「${a}」？ それとも「${b}」？`,
      (a, b) => `「${a}」と「${b}」の花が、どちらも咲きかけています。`,
    ],
    q3: [
      (a, b) => `扉の色が示す未来は「${a}」か、「${b}」か…。`,
      (a, b) => `扉の向こうに「${a}」と「${b}」、ふたつの季節が重なっています。`,
      (a, b) => `これからのあなたは「${a}」へ？ それとも「${b}」へ？`,
    ],
  };
  const HISTORY_KEY = 'irokokoro:asked';
  const recentAsked = () => { try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch (e) { return []; } };
  function rememberAsked(ids) {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify([...ids, ...recentAsked().filter((x) => !ids.includes(x))].slice(0, 9))); } catch (e) { /* noop */ }
  }
  const shuffle = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  function renderQuestion(qid) {
    // 戻って同じ絵のまま来たときは、同じ問い・同じ並びを出す
    const sig = JSON.stringify([state.fills, ['q1', 'q2', 'q3'].slice(0, ['q1', 'q2', 'q3'].indexOf(qid)).map((k) => state.answers[k])]);
    let view = state.qviews[qid];
    if (!view || view.sig !== sig) {
      const sel = E.chooseQuestion(qid, { scenes: scenesInput(), answers: state.answers }, { rand: Math.random, recent: recentAsked() });
      const leads = ADAPT_LEAD[qid];
      view = state.qviews[qid] = { sig, q: sel.question, order: shuffle(sel.question.options),
        lead: leads[Math.floor(Math.random() * leads.length)](sel.top[0].label, sel.top[1].label) };
    }
    const q = view.q;
    $('#qTitle').textContent = q.title;
    $('#qLead').innerHTML = view.lead + '<br>' + q.lead;
    const tints = Object.values(state.fills).flatMap((f) => Object.values(f));
    $('#qCards').innerHTML = view.order.map((o, i) => `
      <button class="card-opt ${state.answers[qid] === q.id + '.' + o.id ? 'chosen' : ''}" data-id="${q.id}.${o.id}">
        <span class="icon-wrap" style="--ic:${C.mix(tints[i % tints.length] || '#F1E6DD', '#FFFFFF', 0.45)}">${SC.icon(o.icon)}</span>
        <span>${o.label}</span>
      </button>`).join('');
    $('#qCards').querySelectorAll('.card-opt').forEach((b) => b.addEventListener('click', () => {
      state.answers[qid] = b.dataset.id;
      A.Voice.stop();
      b.classList.add('chosen');
      A.Sound.play(tints[tints.length - 1] || '#C98B8B', 0.7);
      setTimeout(next, 480);
    }));
    show('question');
    speak(`${q.title}。${view.lead}${q.lead}`, q.id);
  }

  // ---------- 調合演出 ----------
  function brew() {
    show('brew');
    const all = Object.values(state.fills).flatMap((f) => Object.values(f));
    const orb = $('#brewOrb');
    [0, 3, 6, 9].forEach((i, k) => orb.style.setProperty('--o' + (k + 1), all[i] || '#F3C9CF'));
    A.Ambient.setColors(all);
    A.Ambient.swirl(true);
    A.Sound.chord([all[0], all[3], all[6], all[9]]);
    const msgs = ['色の明るさと鮮やかさを読み取っています…', '4枚の絵の調和と緊張を測っています…', '迷いの時間に耳をすませています…', '心の花を咲かせています…'];
    let i = 0;
    const el = $('#brewStep');
    const iv = setInterval(() => {
      i++;
      if (i < msgs.length) { el.style.opacity = 0; setTimeout(() => { el.textContent = msgs[i]; el.style.opacity = 1; }, 300); }
    }, 950);
    // 診断
    const behavior = {};
    Object.entries(state.behavior).forEach(([k, v]) => { behavior[k] = Object.values(v); });
    // URLに保存する値（2桁に丸めた迷い指数・年月）で診断し、復元時と完全に同じ結果にする
    const hesitation = Math.round(Math.min(0.99, E.hesitationIndex(behavior)) * 100) / 100;
    const today = new Date();
    const date = new Date(today.getFullYear(), today.getMonth(), 15);
    state.result = E.diagnose({ scenes: scenesInput(), answers: state.answers, hesitation, now: date, gender: state.gender, age: state.age });
    rememberAsked(['q1', 'q2', 'q3'].map((k) => String(state.answers[k]).split('.')[0]));
    state.restored = false;
    saveToUrl(hesitation, date);
    setTimeout(() => {
      clearInterval(iv);
      A.Ambient.swirl(false);
      renderResult(state.result);
    }, 4000);
  }

  function scenesInput() {
    const scenes = {};
    SC.SCENES.forEach((sc) => {
      scenes[sc.id] = sc.regions.map((r) => ({ id: r.id, weight: r.weight, hex: (state.fills[sc.id] || {})[r.id] || '#FFFFFF' }));
    });
    return scenes;
  }

  // ---------- 結果の保存（URL）と復元 ----------
  function saveToUrl(hesitation, date) {
    state.shareHash = SH.encode({ fills: state.fills, answers: state.answers, hesitation, date, nickname: state.nickname, gender: state.gender, age: state.age });
    history.replaceState(null, '', '#' + state.shareHash);
    SH.remember(state.shareHash);
  }

  function restoreFromHash(hash) {
    const saved = SH.decode(hash);
    if (!saved) return false;
    Object.assign(state, { fills: saved.fills, answers: saved.answers, nickname: saved.nickname, gender: saved.gender, age: saved.age, step: STEPS.length, restored: true });
    state.shareHash = String(hash).replace(/^#/, '');
    // この端末で診断した自分の結果か（他の人から受け取ったQRコードの結果ではないか）
    state.own = SH.history().some((x) => x.h === state.shareHash);
    history.replaceState(null, '', '#' + state.shareHash);
    state.result = E.diagnose({ scenes: scenesInput(), answers: saved.answers, hesitation: saved.hesitation, now: saved.date, gender: saved.gender, age: saved.age });
    const all = Object.values(saved.fills).flatMap((f) => Object.values(f));
    A.Ambient.setColors(all);
    setTint(all[0]);
    renderResult(state.result);
    return true;
  }

  function shareSection() {
    const url = SH.urlFor(state.shareHash);
    let qrSvg = '';
    try { qrSvg = QR.toSVG(QR.encode(url)); } catch (e) { qrSvg = '<p class="meta">URLが長すぎるためQRコードを作れませんでした。</p>'; }
    const local = location.protocol === 'file:';
    return `
      <section class="r-card reveal share-card">
        <div class="r-label"><b>07</b><h3>結果を保存する</h3></div>
        <div class="share">
          <div class="share-qr">${qrSvg}</div>
          <div class="share-body">
            <p class="r-text">このQRコードを読み取るか、下のURLを開くと、いつでもこの診断結果をもう一度ひらけます。スマートフォンで読み取って持ち歩いたり、大切な人に見せたりしてください。</p>
            <div class="share-url"><input id="shareUrl" type="text" readonly value="${esc(url)}" aria-label="診断結果のURL"><button class="btn btn-ghost btn-sm" id="copyUrl">コピー</button></div>
            ${navigator.share ? '<button class="btn btn-ghost btn-sm" id="nativeShare">共有する</button>' : ''}
            <p class="meta">${local ? '※ いまはパソコン内のファイルとして開いているため、このURLは他の端末では開けません。公開サイトから診断すると、どこでも開けるQRコードになります。' : '※ 結果はURLの中だけに記録され、サーバーには送信されません。'}${state.nickname ? 'お名前もURLに含まれます。' : ''}</p>
          </div>
        </div>
      </section>`;
  }

  // ---------- 結果 ----------
  const stars = (n) => '★'.repeat(n) + `<span class="off">${'★'.repeat(5 - n)}</span>`;
  const pct = (v) => Math.round(((v + 1) / 2) * 100);

  function radarSVG(traits) {
    const cx = 150, cy = 150, R = 100, n = traits.length;
    const pt = (i, r) => {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    };
    let grid = '';
    [0.25, 0.5, 0.75, 1].forEach((k) => {
      grid += `<polygon points="${traits.map((_, i) => pt(i, R * k).join(',')).join(' ')}" fill="none" stroke="rgba(107,90,82,.15)"/>`;
    });
    const axes = traits.map((_, i) => `<line x1="${cx}" y1="${cy}" x2="${pt(i, R)[0]}" y2="${pt(i, R)[1]}" stroke="rgba(107,90,82,.15)"/>`).join('');
    const shape = traits.map((t, i) => pt(i, (R * t.v) / 100).join(',')).join(' ');
    const labels = traits.map((t, i) => {
      const [x, y] = pt(i, R + 24);
      return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle">${t.label} ${t.v}</text>`;
    }).join('');
    return `<svg class="radar" viewBox="-40 -6 380 312" role="img" aria-label="5つの特性">
      <defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E8B4B8"/><stop offset="1" stop-color="#B6A8D0"/></linearGradient></defs>
      ${grid}${axes}<polygon class="shape" points="${shape}" fill="url(#rg)" fill-opacity=".55" stroke="#C98B8B" stroke-width="1.5"/>${labels}</svg>`;
  }

  function umbrellaIcon(hex) {
    return `<svg viewBox="0 0 64 64"><path d="M6 32 Q32 2 58 32 Q51 28 45 32 Q38 28 32 32 Q26 28 19 32 Q13 28 6 32Z" fill="${hex}" stroke="#6B5A52" stroke-width="1.4"/><path d="M32 32 V52 q0 5 -5 5" fill="none" stroke="#6B5A52" stroke-width="1.6" stroke-linecap="round"/></svg>`;
  }

  function sceneThumb(sc) {
    const wrap = document.createElement('div');
    wrap.innerHTML = SC.sceneSVG(sc);
    wrap.querySelectorAll('.paint').forEach((g) => applyFill(g, state.fills[sc.id][g.dataset.region]));
    return wrap.innerHTML;
  }

  function renderResult(r) {
    const name = state.nickname ? `${esc(state.nickname)} さん` : 'あなた';
    const lc = r.lucky.color;
    const lcText = C.readableTextOn(lc.hex);
    const acc = r.analysis.accessibility;
    const prof = [D.GENDERS.find((g) => g.id === r.profile.gender), r.profile.age ? { label: r.profile.ageLabel } : null]
      .filter((x) => x && x.label !== '答えない').map((x) => x.label).join('・');
    $('#result').innerHTML = `
      ${state.restored ? `<p class="restored-note">${state.own ? 'これまでの診断結果を表示しています' : '保存された診断結果を表示しています'}</p>` : ''}
      ${prof ? `<p class="restored-note">${prof}の色の傾向と比べて診断しました</p>` : ''}
      <section class="r-hero">
        <p class="r-eyebrow">${name}の心の花</p>
        <canvas id="bloom" aria-label="あなたの色だけで咲いた心の花"></canvas>
        <h2 class="r-name">${r.archetype.name}</h2>
        <p class="r-en">${r.archetype.en}</p>
        <p class="r-catch">${r.archetype.catch}</p>
      </section>

      <section class="r-card reveal">
        <div class="r-label"><b>01</b><h3>いまの感情</h3></div>
        <div class="emo-head">
          <div class="emo-dot" style="--c:${r.emotion.hex}"></div>
          <div><p class="emo-name">${r.emotion.name}</p><p class="emo-sub">${r.emotion.sub}</p></div>
        </div>
        <p class="r-text">${r.emotion.text}</p>
        <div class="gauges">
          ${[['心のあたたかさ', r.layers.now.p, 'ひんやり', 'ぽかぽか'], ['心の鼓動', r.layers.now.a, 'しずか', 'ときめく'], ['心の芯', r.layers.now.d, 'しなやか', 'りん']].map(([l, v, a, b]) => `
            <div class="gauge"><span>${l}</span><span class="bar"><i data-w="${pct(v)}"></i></span><span class="ends"><span>${a}</span><span>${b}</span></span></div>`).join('')}
        </div>
        <p class="meta">一致度 ${r.emotionConfidence}% ・ 次に近い気持ち「${r.emotionSecond.name}」</p>
        <p class="r-advice">${r.emotion.advice}</p>
      </section>

      <section class="r-card reveal">
        <div class="r-label"><b>02</b><h3>あなたの本質</h3></div>
        <div class="two-col">
          <div>
            <p class="r-text">${r.archetype.text}</p>
            <ul class="strengths">${r.archetype.strengths.map((s) => `<li>${s}</li>`).join('')}</ul>
          </div>
          ${radarSVG(r.traits)}
        </div>
        <ul class="notes">
          <li>${r.notes.harmony}</li><li>${r.notes.tension}</li><li>${r.notes.hesitation}</li>
          ${r.notes.gender ? `<li>${r.notes.gender}</li>` : ''}${r.notes.age ? `<li>${r.notes.age}</li>` : ''}
          <li>いちばん輝いている特性は「${r.topTrait.label}」。</li>
        </ul>
        <p class="r-advice"><b>ひそかな一面：</b>${r.archetype.shadow}</p>
      </section>

      <section class="r-card reveal">
        <div class="r-label"><b>03</b><h3>未来予測</h3></div>
        <p class="future-title">${r.future.title}</p>
        <p class="meta">いまの空と未来の扉の色の差から読み取った「心の推進力」… ${r.future.momentum}%</p>
        ${r.future.stage ? `<p class="r-text" style="margin-top:8px">${r.future.stage}</p>` : ''}
        <ul class="timeline">${r.future.timeline.map((t) => `<li><span class="when">${t.label} ・ ${t.when}頃</span><p>${t.text}</p></li>`).join('')}</ul>
        <div class="fortunes">${r.fortunes.map((f) => `<div class="fortune"><small>${f.label}</small><span class="stars">${stars(f.v)}</span></div>`).join('')}</div>
      </section>

      <section class="r-card reveal">
        <div class="r-label"><b>04</b><h3>幸せになれる${r.profile.partnerLabel}</h3></div>
        <div class="partner-head">
          <div class="umbrellas">${umbrellaIcon(r.partner.myUmb)}${umbrellaIcon(r.partner.theirUmb)}</div>
          <p class="partner-name">${r.partner.name}</p>
          <div class="compat"><b>${r.partner.compatibility}%</b><small>ふたりの傘の相性</small></div>
        </div>
        <p class="r-text" style="margin-top:14px">${r.partner.text}</p>
        <ul class="conds">${r.partner.conds.map((c) => `<li>${c}</li>`).join('')}</ul>
        <dl class="kv"><dt>出会いの場所</dt><dd>${r.partner.meet}</dd><dt>目印</dt><dd>${r.partner.wear}</dd></dl>
      </section>

      <section class="r-card reveal">
        <div class="r-label"><b>05</b><h3>ラッキー</h3></div>
        <div class="lucky-grid">
          <div class="lucky-color" style="background:${lc.hex};color:${lcText}">
            <small>LUCKY COLOR</small><strong>${lc.name}</strong><span>${lc.hex} ・ ${lc.meaning}</span>
          </div>
          <div style="display:grid;gap:12px">
            <div class="lucky-item"><small>LUCKY ITEM</small><strong>${r.lucky.item.name}</strong><p>${r.lucky.item.how}</p></div>
            <div class="lucky-item"><small>LUCKY ACTION</small><strong>${r.lucky.action.name}</strong></div>
          </div>
        </div>
        <div class="minis" style="margin-top:12px">
          <div class="lucky-item"><small>SPOT</small><strong>${r.lucky.spot.name}</strong></div>
          <div class="lucky-item"><small>DAY</small><strong>${r.lucky.day}</strong></div>
          <div class="lucky-item"><small>NUMBER</small><strong>${r.lucky.number}</strong></div>
        </div>
        <p class="meta" style="margin-top:18px">開運の配色 ― 服やネイル、インテリアに（サブのラッキーカラー：${r.lucky.sub.name}）</p>
        <div class="lucky-palette">${r.lucky.palette.map((p, i) => `<div style="flex:${[70, 25, 12][i]};background:${p.hex};color:${C.readableTextOn(p.hex)}"><b>${p.name}</b>${i < 2 ? p.role : ''}</div>`).join('')}</div>
      </section>

      <section class="r-card reveal">
        <div class="r-label"><b>06</b><h3>あなたの色彩分析</h3></div>
        <div class="gallery">${SC.SCENES.map((sc) => `<figure>${sceneThumb(sc)}<figcaption>${sc.title}</figcaption></figure>`).join('')}</div>
        <div class="metrics">
          <div class="metric"><small>調和度</small><b>${pct(r.analysis.harmony)}</b><p>色同士のまとまり（Moon&amp;Spencer）</p></div>
          <div class="metric"><small>緊張感</small><b>${Math.round(r.analysis.tension * 100)}</b><p>補色・明度差・鮮やかさ</p></div>
          <div class="metric"><small>迷いの深さ</small><b>${Math.round(r.hesitation * 100)}</b><p>塗る前の時間と塗り直し</p></div>
          <div class="metric"><small>色のやさしさ</small><b>${acc.score}</b><p>${acc.score >= 60 ? 'どんな色覚の人にも伝わりやすい配色' : (acc.label ? acc.label + 'の人には見分けにくい組み合わせも' : 'やわらかく溶け合う配色')}</p></div>
        </div>
        <div class="qpath">
          <small>あなたに届いた問い</small>
          <ol>${r.path.map((p) => `<li><span class="qp-why">「${p.top[0]}」と「${p.top[1]}」を見分けるために</span><b>${p.question}</b><span class="qp-ans">→ ${p.answer}</span></li>`).join('')}</ol>
        </div>
        <details class="algo">
          <summary>診断のしくみ（クロマ・レゾナンス法）</summary>
          <ol>
            <li>塗った各色を CIE Lab に変換し、12の基準色との ΔE2000 距離で重み付けした実測値と、Valdez &amp; Mehrabian (1994) の明度・彩度回帰式を合成して「快・覚醒・支配（PAD）」の感情ベクトルを求めます。</li>
            <li>絵ごとに、パーツの面積比率（地・図・アクセント）で加重した調和度・緊張度・WCAGコントラストを計算し、配色効果として感情ベクトルに加えます。</li>
            <li>塗る前の迷い時間と塗り直し回数から「迷い指数」を算出します。</li>
            <li>問いは塗った絵ごとに3問の候補から選ばれます。いまの塗りから「まだ見分けられていない候補」を確率で推定し、答えによってそれを最もよく分けられる問い（期待情報利得が最大の問い）を出します。</li>
            <li>「空＝いま」「部屋＝本質」「扉＝未来」「傘＝恋」の4層を、2万通りのランダム塗りから求めた母集団分布で白色化し、感情・性格の8タイプ・未来のテーマに写像します。</li>
            <li>未来は「扉 − 空」の感情モメンタム、理想の相手は相補モデルと「隣の傘」の色を合成、ラッキーカラーは心の不足を補う点に最も近い和色を選びます。</li>
          </ol>
        </details>
      </section>

      ${shareSection()}

      <div class="r-actions">
        <button class="btn btn-primary" id="saveBtn">心の花カードを保存</button>
        <button class="btn btn-ghost" id="againBtn">${state.restored && !state.own ? '自分も塗ってみる' : 'もう一度塗る'}</button>
        ${SH.history().length > 1 ? '<button class="btn btn-ghost" id="historyBtn">これまでの診断結果</button>' : ''}
      </div>
      <p class="disclaimer">※ 本診断は色彩心理学の知見をもとにしたエンターテインメントです。医学的・心理学的な診断ではありません。</p>
    `;
    show('result');
    $('#progress').classList.remove('show');
    if (state.stopBloom) state.stopBloom();
    requestAnimationFrame(() => { state.stopBloom = A.animateBloom($('#bloom'), r); });

    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add('in');
      en.target.querySelectorAll('.bar i').forEach((i) => { i.style.width = i.dataset.w + '%'; });
      io.unobserve(en.target);
    }), { threshold: 0.15 });
    document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

    $('#saveBtn').addEventListener('click', async () => {
      let qr = null;
      try { qr = QR.encode(SH.urlFor(state.shareHash)); } catch (e) { qr = null; }
      const url = await A.renderCard(r, state.nickname, qr);
      $('#saveImg').src = url;
      $('#saveLink').href = url;
      $('#saveModal').hidden = false;
    });
    $('#againBtn').addEventListener('click', restart);
    if ($('#historyBtn')) $('#historyBtn').addEventListener('click', renderHistory);
    $('#copyUrl').addEventListener('click', async (e) => {
      const input = $('#shareUrl');
      try { await navigator.clipboard.writeText(input.value); }
      catch (err) { input.select(); document.execCommand('copy'); }
      e.currentTarget.textContent = 'コピーしました';
    });
    const ns = $('#nativeShare');
    if (ns) ns.addEventListener('click', () => {
      navigator.share({ title: 'いろこころ ― 心の花', text: `わたしの心の花は「${r.archetype.name}」でした`, url: $('#shareUrl').value }).catch(() => {});
    });
  }

  // ---------- はじめの質問（お名前・性別・年代を1ページずつ） ----------
  const PROFILE_PAGES = D.PROFILE_PAGES;
  const GENDER_GLYPH = { f: '♀', m: '♂', n: '…' };
  function renderProfile(i) {
    state.pstep = i;
    const page = PROFILE_PAGES[i];
    $('#pStep').textContent = `はじめに ${i + 1} / ${PROFILE_PAGES.length}`;
    $('#pDots').innerHTML = PROFILE_PAGES.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'now' : ''}"></i>`).join('');
    $('#pTitle').textContent = page.title;
    $('#pLead').innerHTML = page.lead;
    const body = $('#pBody');
    if (page.key === 'nickname') {
      body.innerHTML = `
        <form class="nick" id="nickForm" autocomplete="off">
          <input id="nickname" type="text" maxlength="12" placeholder="例）さくら" autocomplete="nickname" aria-label="お名前（ニックネーム・任意）" value="${esc(state.nickname)}">
          <button class="btn btn-primary" type="submit">${state.nickname ? '次へ' : '次へ（空欄でもOK）'}</button>
        </form>`;
      const input = $('#nickname');
      input.addEventListener('input', () => { body.querySelector('button').textContent = input.value.trim() ? '次へ' : '次へ（空欄でもOK）'; });
      $('#nickForm').addEventListener('submit', (e) => {
        e.preventDefault();
        state.nickname = input.value.trim();
        input.blur();
        A.Sound.play('#F3C9CF', 0.5);
        renderProfile(1);
      });
    } else {
      const opts = page.key === 'gender'
        ? D.GENDERS.map((g) => ({ v: g.id, label: g.label, glyph: GENDER_GLYPH[g.id] }))
        : D.AGES.map((a) => ({ v: a.id, label: a.label, glyph: a.id ? `${a.label.match(/\d+/)[0]}<small>${a.id === 6 ? '代〜' : '代'}</small>` : '…' }));
      const tints = ['#F3C9CF', '#F6E2C0', '#CFE0D3', '#D4E8F6', '#D9D0EA', '#F2D9C4', '#E6E1DA'];
      body.innerHTML = `<div class="cards p-cards ${page.key}">${opts.map((o, k) => `
        <button class="card-opt ${state[page.key] !== null && String(state[page.key]) === String(o.v) ? 'chosen' : ''}" data-v="${o.v}" aria-label="${o.label}">
          <span class="icon-wrap" style="--ic:${tints[k % tints.length]}"><b class="glyph">${o.glyph}</b></span>
          ${page.key === 'age' && o.v ? '' : `<span>${o.label}</span>`}
        </button>`).join('')}</div>`;
      body.querySelectorAll('.card-opt').forEach((b, k) => b.addEventListener('click', () => {
        state[page.key] = page.key === 'age' ? Number(b.dataset.v) : b.dataset.v;
        A.Voice.stop();
        body.querySelectorAll('.card-opt').forEach((x) => x.classList.toggle('chosen', x === b));
        A.Sound.play(tints[k % tints.length], 0.6);
        setTimeout(() => (i + 1 < PROFILE_PAGES.length ? renderProfile(i + 1) : startBreath()), 480);
      }));
    }
    $('#pBack').textContent = i === 0 ? 'トップへもどる' : 'もどる';
    show('profile');
    speak(`${page.title}。${page.lead}`, 'p-' + page.key);
    if (page.key === 'nickname' && matchMedia('(pointer: fine)').matches) $('#nickname').focus();
  }

  // 読み上げ（高品質音声があればそれを、なければ端末の声で）。声のボタンを押し直したときに読み直せるよう覚えておく
  function speak(text, key) {
    state.lastSpeech = { text, key, screen: $('[data-active]').id };
    A.Voice.say(text, 450, key);
  }

  function startBreath() {
    show('breath');
    const txt = $('#breathText');
    txt.textContent = '吸って…';
    const t1 = setTimeout(() => { txt.textContent = '吐いて…'; }, 4000);
    const t2 = setTimeout(go, 8000);
    function go() { clearTimeout(t1); clearTimeout(t2); state.step = -1; next(); }
    $('#skipBreath').onclick = go;
  }

  function restart() {
    if (state.stopBloom) { state.stopBloom(); state.stopBloom = null; }
    // 保存URLから開いた他の人の結果なら、プロフィールも引き継がない
    if (state.restored && !state.own) Object.assign(state, { nickname: '', gender: null, age: null });
    Object.assign(state, { step: -1, fills: {}, answers: {}, behavior: {}, qviews: {}, active: null, result: null, restored: false, shareHash: '' });
    history.replaceState(null, '', location.pathname + location.search);
    setTint('#FBF7F2');
    updateLastLink();
    show('intro');
  }

  // ---------- これまでの診断結果 ----------
  function updateLastLink() {
    const n = SH.history().length;
    const a = $('#historyLink');
    a.hidden = n === 0;
    a.textContent = `これまでの診断結果（${n}件）`;
    a.onclick = (e) => { e.preventDefault(); A.Sound.ensure(); A.Music.start(); renderHistory(); };
  }

  function fmtDate(t, d) {
    if (t) {
      const x = new Date(t);
      return `${x.getFullYear()}年${x.getMonth() + 1}月${x.getDate()}日 ${x.getHours()}:${String(x.getMinutes()).padStart(2, '0')}`;
    }
    return `${d.getFullYear()}年${d.getMonth() + 1}月`;
  }

  function renderHistory() {
    const list = SH.history();
    if (!list.length) { updateLastLink(); show('intro'); return; }
    const ul = $('#historyList');
    ul.innerHTML = list.map((item) => {
      const s = SH.decode(item.h);
      const scenes = {};
      SC.SCENES.forEach((sc) => { scenes[sc.id] = sc.regions.map((r) => ({ id: r.id, weight: r.weight, hex: s.fills[sc.id][r.id] })); });
      const r = E.diagnose({ scenes, answers: s.answers, hesitation: s.hesitation, now: s.date, gender: s.gender, age: s.age });
      const cols = [s.fills.sky.sky, s.fills.room.wall, s.fills.door.light, s.fills.love.mine, r.lucky.color.hex];
      return `<li class="h-item">
        <button class="h-open" data-h="${esc(item.h)}">
          <span class="h-swatch" style="background:conic-gradient(${cols.map((c, i) => `${c} ${i * 20}% ${(i + 1) * 20}%`).join(',')})"></span>
          <span class="h-text">
            <small>${fmtDate(item.t, s.date)}${s.nickname ? `　${esc(s.nickname)} さん` : ''}</small>
            <b>${esc(r.archetype.name)}</b>
            <span>${esc(r.emotion.name)} ・ ${esc(r.future.title)}</span>
          </span>
        </button>
        <button class="h-del" data-h="${esc(item.h)}" aria-label="この結果を削除">削除</button>
      </li>`;
    }).join('');
    ul.querySelectorAll('.h-open').forEach((b) => b.addEventListener('click', () => restoreFromHash(b.dataset.h)));
    ul.querySelectorAll('.h-del').forEach((b) => b.addEventListener('click', () => {
      if (!confirm('この診断結果を削除しますか？（元に戻せません）')) return;
      SH.removeHistory(b.dataset.h);
      updateLastLink();
      renderHistory();
    }));
    show('history');
  }

  // ---------- 起動 ----------
  function init() {
    A.Ambient.init($('#ambient'));
    buildPalette();

    // 「アトリエに入る」→ お名前・性別・年代を1ページずつたずねてから、深呼吸へ
    $('#startBtn').addEventListener('click', () => {
      A.Voice.unlock();
      A.Sound.ensure();
      A.Music.start();
      A.Sound.play('#F3C9CF', 0.6);
      renderProfile(0);
    });
    $('#pBack').addEventListener('click', () => (state.pstep > 0 ? renderProfile(state.pstep - 1) : show('intro')));
    $('#nextBtn').addEventListener('click', next);
    $('#historyBack').addEventListener('click', () => { updateLastLink(); show('intro'); });
    // 質問の読み上げ（日本語の声がある端末だけボタンを出す）。設定はこの端末に記憶する
    A.Voice.init();
    try { if (localStorage.getItem('irokokoro:voice') === 'off') A.Voice.enabled = false; } catch (e) { /* noop */ }
    const vb = $('#voiceBtn');
    const syncVoiceBtn = () => { vb.hidden = !A.Voice.available; vb.setAttribute('aria-pressed', String(A.Voice.enabled)); };
    syncVoiceBtn();
    A.Voice.onready = syncVoiceBtn;
    if (A.Voice.supported && speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', syncVoiceBtn);
    vb.addEventListener('click', () => {
      A.Voice.enabled = !A.Voice.enabled;
      A.Voice.unlock();
      syncVoiceBtn();
      try { localStorage.setItem('irokokoro:voice', A.Voice.enabled ? 'on' : 'off'); } catch (err) { /* noop */ }
      if (!A.Voice.enabled) A.Voice.stop();
      else if (state.lastSpeech && state.lastSpeech.screen === $('[data-active]').id) A.Voice.say(state.lastSpeech.text, 100, state.lastSpeech.key);
    });
    $('#logoBtn').addEventListener('click', () => { if (confirm('はじめに戻りますか？（塗った色はリセットされます）')) restart(); });
    // 音のON/OFF（BGMと色の音の両方）。設定はこの端末に記憶する
    try { if (localStorage.getItem('irokokoro:sound') === 'off') A.Sound.enabled = false; } catch (e) { /* noop */ }
    $('#soundBtn').setAttribute('aria-pressed', String(A.Sound.enabled));
    $('#soundBtn').addEventListener('click', (e) => {
      A.Sound.enabled = !A.Sound.enabled;
      e.currentTarget.setAttribute('aria-pressed', String(A.Sound.enabled));
      try { localStorage.setItem('irokokoro:sound', A.Sound.enabled ? 'on' : 'off'); } catch (err) { /* noop */ }
      if (A.Sound.enabled) { A.Sound.ensure(); A.Music.start(); } else { A.Music.stop(); A.Voice.stop(); }
    });
    // ポータル（こころの小部屋）から来たときは、BGMを途切れさせないよう、ひらいた瞬間に鳴らしてみる
    // （同じサイト内の移動ならブラウザが許すことがある。許されなければ下の「最初の操作」で始まる）
    if (A.Sound.enabled && /\/Portal\//.test(document.referrer)) { A.Sound.ensure(); A.Music.start(); }
    // 最初の操作でBGMを始める（ブラウザの自動再生制限のため）。トップ画面のタップやキー操作でも始める
    const firstTouch = (e) => {
      if (e.target.closest && e.target.closest('#soundBtn, #startBtn')) return;
      if (!A.Music.playing && A.Sound.enabled) { A.Sound.ensure(); A.Music.start(); }
      window.removeEventListener('pointerdown', firstTouch);
      window.removeEventListener('keydown', firstTouch);
    };
    window.addEventListener('pointerdown', firstTouch);
    window.addEventListener('keydown', firstTouch);
    $('#closeModal').addEventListener('click', () => { $('#saveModal').hidden = true; });
    $('#saveModal').addEventListener('click', (e) => { if (e.target.id === 'saveModal') $('#saveModal').hidden = true; });
    updateLastLink();
    // QRコード／保存URLから開かれた場合は結果を直接表示
    if (location.hash.startsWith('#r=')) restoreFromHash(location.hash);
    window.addEventListener('hashchange', () => { if (location.hash.startsWith('#r=') && location.hash.slice(1) !== state.shareHash) restoreFromHash(location.hash); });
  }
  init();
})();
