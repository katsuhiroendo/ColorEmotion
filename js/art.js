/* =========================================================
 * いろこころ  art.js
 * 背景の光の粒 / 色の音（共感覚サウンド）/ BGM / 心の花（Soul Bloom）/ 結果カード画像
 * ========================================================= */
(function (root) {
  'use strict';
  const CE = (root.CE = root.CE || {});
  const C = CE.color;
  const reduceMotion = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- 背景：浮遊する光の粒 ----------
  const Ambient = {
    canvas: null, ctx: null, parts: [], colors: ['#F3C9CF', '#CFE0D3', '#D9D0EA', '#F6E2C0', '#CFE3EE'],
    mode: 'float', t: 0,
    init(canvas) {
      this.canvas = canvas; this.ctx = canvas.getContext('2d');
      const resize = () => {
        const dpr = Math.min(root.devicePixelRatio || 1, 2);
        canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      resize(); addEventListener('resize', resize);
      const n = reduceMotion ? 14 : Math.round(Math.min(46, innerWidth / 22));
      for (let i = 0; i < n; i++) this.parts.push(this.spawn(true));
      const loop = () => { this.step(); requestAnimationFrame(loop); };
      loop();
    },
    spawn(initial) {
      return {
        x: Math.random() * innerWidth, y: initial ? Math.random() * innerHeight : innerHeight + 40,
        r: 6 + Math.random() * 34, vy: 0.08 + Math.random() * 0.32, vx: (Math.random() - 0.5) * 0.2,
        a: 0.12 + Math.random() * 0.28, c: this.colors[Math.floor(Math.random() * this.colors.length)],
        ph: Math.random() * Math.PI * 2,
      };
    },
    setColors(list) {
      if (!list.length) return;
      this.colors = list;
      this.parts.forEach((p, i) => { if (i % 2 === 0) p.c = list[i % list.length]; });
    },
    addColor(hex) {
      const p = this.parts[Math.floor(Math.random() * this.parts.length)];
      if (p) p.c = hex;
      this.colors = [...this.colors.slice(-7), hex];
    },
    step() {
      const { ctx } = this;
      this.t += 1;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      const cx = innerWidth / 2, cy = innerHeight / 2;
      for (const p of this.parts) {
        if (this.mode === 'swirl') {
          const dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy) + 1;
          p.x += (-dy / d) * 3.2 - dx * 0.018; p.y += (dx / d) * 3.2 - dy * 0.018;
        } else if (!reduceMotion) {
          p.y -= p.vy; p.x += p.vx + Math.sin(this.t / 90 + p.ph) * 0.15;
          if (p.y < -60) Object.assign(p, this.spawn(false), { c: p.c });
        }
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        g.addColorStop(0, hexA(p.c, p.a));
        g.addColorStop(1, hexA(p.c, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
    },
    swirl(on) {
      this.mode = on ? 'swirl' : 'float';
      if (!on) this.parts.forEach((p) => { p.x = Math.random() * innerWidth; p.y = Math.random() * innerHeight; });
    },
  };

  function hexA(hex, a) {
    const { r, g, b } = C.hexToRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  }

  // ---------- 色の音：色相 → ペンタトニック、明度 → オクターブ ----------
  const Sound = {
    ctx: null, enabled: true,
    ensure() {
      if (!this.ctx) {
        const AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    freqOf(hex) {
      const { h, s, l } = C.makeColor(hex).hsl;
      const scale = [0, 2, 4, 7, 9]; // ド レ ミ ソ ラ
      const step = Math.floor((h / 360) * 10) % 10;
      const octave = l > 70 ? 2 : l > 35 ? 1 : 0;
      const semis = scale[step % 5] + 12 * (Math.floor(step / 5) + octave) - (s < 10 ? 5 : 0);
      return 261.63 * Math.pow(2, semis / 12);
    },
    play(hex, gainMul = 1) {
      if (!this.enabled) return;
      const ctx = this.ensure(); if (!ctx) return;
      Music.duck();
      const f = this.freqOf(hex), t = ctx.currentTime;
      [1, 2.01, 3.0].forEach((m, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = i === 0 ? 'sine' : 'triangle';
        o.frequency.value = f * m;
        const peak = [0.09, 0.025, 0.012][i] * gainMul;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6 - i * 0.3);
        o.connect(g).connect(ctx.destination);
        o.start(t); o.stop(t + 1.7);
      });
    },
    chord(hexes) {
      hexes.forEach((h, i) => setTimeout(() => this.play(h, 0.8), i * 140));
    },
  };

  // ---------- BGM（ループ再生・フェード・色の音が鳴る間は少し下げる） ----------
  const Music = {
    src: 'BGM/bgm.mp3', level: 0.6, el: null, gain: null, playing: false, wanted: false, fadeTimer: null,
    setup() {
      if (this.el) return;
      const el = new Audio();
      el.src = this.src; el.loop = true; el.preload = 'auto';
      this.el = el;
      // http(s) では WebAudio の GainNode で音量を制御（iOS は audio.volume が効かないため）。
      // file:// ではメディアが別オリジン扱いで無音になるので audio.volume を使う。
      const ctx = location.protocol.startsWith('http') ? Sound.ensure() : null;
      if (ctx && ctx.createMediaElementSource) {
        const node = ctx.createMediaElementSource(el);
        this.gain = ctx.createGain();
        this.gain.gain.value = 0;
        node.connect(this.gain).connect(ctx.destination);
      } else {
        el.volume = 0;
      }
      document.addEventListener('visibilitychange', () => {
        if (!this.el) return;
        if (document.hidden) this.el.pause();
        else if (this.playing) this.el.play().catch(() => {});
      });
    },
    _vol(v, sec) {
      if (this.gain) {
        const t = Sound.ctx.currentTime, g = this.gain.gain;
        g.cancelScheduledValues(t);
        g.setValueAtTime(g.value, t);
        g.linearRampToValueAtTime(v, t + sec);
      } else {
        clearInterval(this.fadeTimer);
        const el = this.el, from = el.volume, steps = Math.max(1, Math.round(sec * 30));
        let i = 0;
        this.fadeTimer = setInterval(() => {
          i++; el.volume = Math.min(1, Math.max(0, from + (v - from) * (i / steps)));
          if (i >= steps) clearInterval(this.fadeTimer);
        }, 1000 / 30);
      }
    },
    /** ユーザー操作（クリック等）の中で呼ぶこと */
    start() {
      this.wanted = true;
      if (!Sound.enabled) return;
      this.setup();
      if (Sound.ctx && Sound.ctx.state === 'suspended') Sound.ctx.resume();
      this.el.play().then(() => {
        this.playing = true;
        this._vol(this.level, 3);
      }).catch(() => { this.playing = false; });
    },
    stop(sec = 1.2) {
      if (!this.el || !this.playing) return;
      this.playing = false;
      this._vol(0, sec);
      setTimeout(() => { if (!this.playing) this.el.pause(); }, sec * 1000 + 50);
    },
    /** 読み上げの間だけ音量を下げる（on=true で下げ、false で戻す） */
    hold(on) {
      if (!this.playing) return;
      this._vol(on ? this.level * 0.4 : this.level, on ? 0.4 : 1.2);
    },
    /** 色の音を引き立てるため一瞬だけ音量を下げる */
    duck() {
      if (!this.playing || !this.gain) return;
      const t = Sound.ctx.currentTime, g = this.gain.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(this.level * 0.55, t + 0.08);
      g.linearRampToValueAtTime(this.level, t + 1.4);
    },
  };

  // ---------- 質問の読み上げ ----------
  // 1) voice/manifest.json があれば、Google Cloud TTS で作った高品質な音声（voice/<key>.mp3）を再生する
  //    （tools/make-voice.mjs で生成。文言が変わったら hash が合わなくなり、その文は 2) に切り替わる）
  // 2) なければ Web Speech API：端末に入っている日本語の女性の声で、ゆっくり・やわらかく読み上げる。
  // 声の種類は端末ごとに異なる（iPhone/Mac：Kyoko・O-ren、Windows：Nanami・Haruka・Ayumi、Android/Chrome：Google 日本語 など）。
  const FEMALE_VOICES = ['Nanami', 'Kyoko', 'O-ren', 'Haruka', 'Ayumi', 'Sayaka', 'Mizuki', 'Google 日本語', 'Shiori', 'Aoi', 'Mayu', 'Flo', 'Sandy', 'Shelley', 'Grandma'];
  const MALE_VOICES = /Otoya|Hattori|Ichiro|Keita|Daichi|Naoki|Kenji|Takumi|Hiroshi|Eddy|Grandpa|Reed|Rocko|Male|男性/i;
  const Voice = {
    supported: typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined',
    enabled: true, voice: null, timer: null, unlocked: false,
    files: null, buffers: {}, src: null, srcGain: null,
    rate: 0.82, pitch: 1.08,
    init() {
      // 高品質音声の目録（http(s) で開いたときだけ）
      if (typeof fetch !== 'undefined' && location.protocol.startsWith('http')) {
        fetch('voice/manifest.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((m) => {
          if (!m) return;
          const lines = CE.data.VOICE_LINES;
          this.files = {};
          lines.forEach((l) => { if (m.lines[l.key] && m.lines[l.key].hash === l.hash) this.files[l.key] = `voice/${l.key}.mp3`; });
          if (this.onready) this.onready();
        }).catch(() => {});
      }
      if (!this.supported) return;
      const choose = () => { this.voice = this.pick(); };
      choose();
      speechSynthesis.addEventListener && speechSynthesis.addEventListener('voiceschanged', choose);
    },
    pick() {
      const ja = speechSynthesis.getVoices().filter((v) => /^ja/i.test(v.lang) && !MALE_VOICES.test(v.name));
      if (!ja.length) return null;
      const score = (v) => {
        const i = FEMALE_VOICES.findIndex((n) => v.name.includes(n));
        return (i >= 0 ? 100 - i * 5 : 0) + (/Natural|Enhanced|Premium|拡張|プレミアム|Online/i.test(v.name) ? 30 : 0) + (v.localService ? 2 : 0);
      };
      return ja.sort((a, b) => score(b) - score(a))[0];
    },
    get available() { return (this.files && Object.keys(this.files).length > 0) || (this.supported && !!(this.voice || this.pick())); },
    /** 高品質音声を読み込んでおく（WebAudio のバッファにして、iOS でも操作の後に再生できるようにする） */
    load(key) {
      const ctx = Sound.ctx;
      if (!this.files || !this.files[key] || !ctx) return Promise.resolve(null);
      if (!this.buffers[key]) {
        this.buffers[key] = fetch(this.files[key]).then((r) => r.arrayBuffer())
          .then((b) => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej))).catch(() => null);
      }
      return this.buffers[key];
    },
    preloadAll() { if (this.files) Object.keys(this.files).forEach((k) => this.load(k)); },
    /** 最初のクリックの中で呼ぶ（iOS は操作の中で一度話さないと、その後も話せない） */
    unlock() {
      Sound.ensure();
      this.preloadAll();
      if (!this.supported || this.unlocked) return;
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0; u.lang = 'ja-JP';
      speechSynthesis.speak(u);
      this.unlocked = true;
    },
    say(text, delay = 450, key = null) {
      this.stop();
      if (!this.enabled || !Sound.enabled) return;
      if (key && this.files && this.files[key] && Sound.ctx) {
        const token = (this.token = (this.token || 0) + 1);
        this.timer = setTimeout(() => this.load(key).then((buf) => {
          if (!buf || token !== this.token) { if (!buf) this.sayBrowser(text, 0); return; }
          const ctx = Sound.ctx;
          if (ctx.state === 'suspended') ctx.resume();
          const src = ctx.createBufferSource(), g = ctx.createGain();
          src.buffer = buf; g.gain.value = 1;
          src.connect(g).connect(ctx.destination);
          src.onended = () => { if (this.src === src) { this.src = null; Music.hold(false); } };
          this.src = src;
          Music.hold(true);
          src.start();
        }), delay);
        return;
      }
      this.sayBrowser(text, delay);
    },
    sayBrowser(text, delay) {
      if (!this.supported) return;
      if (!this.voice) this.voice = this.pick();
      if (!this.voice) return; // 日本語の声がない端末では読み上げない
      const clean = String(text).replace(/<br\s*\/?>/g, '').replace(/<[^>]+>/g, '').replace(/…+/g, '、').replace(/([？！?!])。/g, '$1').replace(/\s+/g, ' ').trim();
      this.timer = setTimeout(() => {
        const u = new SpeechSynthesisUtterance(clean);
        u.voice = this.voice; u.lang = this.voice.lang || 'ja-JP';
        u.rate = this.rate; u.pitch = this.pitch; u.volume = 1;
        u.onstart = () => Music.hold(true);
        u.onend = u.onerror = () => Music.hold(false);
        speechSynthesis.speak(u);
      }, delay);
    },
    stop() {
      clearTimeout(this.timer);
      this.token = (this.token || 0) + 1;
      if (this.src) { try { this.src.stop(); } catch (e) { /* noop */ } this.src = null; Music.hold(false); }
      if (this.supported && (speechSynthesis.speaking || speechSynthesis.pending)) { speechSynthesis.cancel(); Music.hold(false); }
    },
  };

  // ---------- 心の花（Soul Bloom） ----------
  function bloomParams(result) {
    const L = result.layers;
    const cols = result.allColors;
    // 面積の大きい順（各シーンの1番目）＋アクセント
    // 空 → ソファ → 扉 → あなたの傘（大きな色から小さなアクセントへ）
    const layerCols = [cols[0], cols[4], cols[7], cols[10], cols[1], cols[3]];
    return {
      petals: 5 + Math.round(((L.now.a + 1) / 2) * 6),
      round: 0.55 + ((L.core.p + 1) / 2) * 0.5,
      length: 0.8 + ((L.core.d + 1) / 2) * 0.25,
      cols: layerCols,
      center: result.lucky.color.hex,
      accent: cols[11] || cols[2],
    };
  }

  function petalPath(ctx, len, w, round) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(w, -len * 0.28, w * round, -len * 0.92, 0, -len);
    ctx.bezierCurveTo(-w * round, -len * 0.92, -w, -len * 0.28, 0, 0);
    ctx.closePath();
  }

  function drawBloom(ctx, cx, cy, size, P, t = 0, grow = 1) {
    ctx.save();
    ctx.translate(cx, cy);
    // 後光
    const glow = ctx.createRadialGradient(0, 0, size * 0.1, 0, 0, size * 1.15);
    glow.addColorStop(0, hexA(P.center, 0.35));
    glow.addColorStop(1, hexA(P.center, 0));
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, size * 1.15, 0, Math.PI * 2); ctx.fill();

    const layers = [
      { n: P.petals, len: size * P.length, w: size * 0.42, col: P.cols[0], col2: P.cols[4], rot: t * 0.04 },
      { n: P.petals, len: size * P.length * 0.78, w: size * 0.34, col: P.cols[1], col2: P.cols[5], rot: Math.PI / P.petals - t * 0.05 },
      { n: Math.max(5, P.petals - 1), len: size * P.length * 0.55, w: size * 0.26, col: P.cols[2], col2: P.cols[0], rot: t * 0.07 },
      { n: Math.max(5, P.petals - 2), len: size * P.length * 0.34, w: size * 0.18, col: P.cols[3], col2: P.cols[2], rot: Math.PI / 3 - t * 0.09 },
    ];
    layers.forEach((ly, li) => {
      const g = Math.max(0, Math.min(1, grow * 1.6 - li * 0.22));
      if (g <= 0) return;
      for (let i = 0; i < ly.n; i++) {
        ctx.save();
        ctx.rotate(ly.rot + (i / ly.n) * Math.PI * 2 + Math.sin(t * 0.6 + i) * 0.015);
        const len = ly.len * easeOut(g);
        const grad = ctx.createLinearGradient(0, 0, 0, -len);
        grad.addColorStop(0, C.mix(ly.col2, '#FFFFFF', 0.2));
        grad.addColorStop(0.55, ly.col);
        grad.addColorStop(1, C.mix(ly.col, '#FFFFFF', 0.35));
        petalPath(ctx, len, ly.w * easeOut(g), P.round);
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = grad; ctx.fill();
        ctx.globalAlpha = 0.7;
        ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = Math.max(1, size * 0.008); ctx.stroke();
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = C.mix(ly.col, '#3B302C', 0.35); ctx.lineWidth = Math.max(0.6, size * 0.004);
        ctx.beginPath(); ctx.moveTo(0, -len * 0.12); ctx.lineTo(0, -len * 0.75); ctx.stroke();
        ctx.restore();
      }
    });
    ctx.globalAlpha = 1;
    // 花芯
    const cr = size * 0.13 * easeOut(Math.min(1, grow * 1.3));
    const cg = ctx.createRadialGradient(-cr * 0.3, -cr * 0.3, 0, 0, 0, cr);
    cg.addColorStop(0, C.mix(P.center, '#FFFFFF', 0.5));
    cg.addColorStop(1, P.center);
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(0, 0, cr, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + t * 0.1, rr = cr * 1.25;
      ctx.fillStyle = hexA(P.accent, 0.9);
      ctx.beginPath(); ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, size * 0.012, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  const easeOut = (x) => 1 - Math.pow(1 - x, 3);

  function animateBloom(canvas, result) {
    const ctx = canvas.getContext('2d');
    const P = bloomParams(result);
    const dpr = Math.min(root.devicePixelRatio || 1, 2);
    const size = canvas.clientWidth;
    canvas.width = size * dpr; canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const start = performance.now();
    let stopped = false;
    const frame = (now) => {
      if (stopped) return;
      const t = (now - start) / 1000;
      ctx.clearRect(0, 0, size, size);
      drawBloom(ctx, size / 2, size / 2, size * 0.42, P, reduceMotion ? 0 : t, reduceMotion ? 1 : Math.min(1, t / 2.6));
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    return () => { stopped = true; };
  }

  // ---------- 結果カード画像（1080×1350） ----------
  async function renderCard(result, nickname, qr) {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const W = 1080, H = 1350;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    const base = result.allColors[0];
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, C.mix(base, '#FBF7F2', 0.82));
    bg.addColorStop(1, C.mix(result.lucky.color.hex, '#FBF7F2', 0.8));
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    // 金の細枠
    ctx.strokeStyle = '#C2A26B'; ctx.lineWidth = 2;
    ctx.strokeRect(40, 40, W - 80, H - 80);
    ctx.strokeRect(52, 52, W - 104, H - 104);

    drawBloom(ctx, W / 2, 400, 250, bloomParams(result), 0, 1);

    const serif = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", serif';
    const sans = '"Zen Kaku Gothic New", "Hiragino Sans", "Yu Gothic", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8A7A70';
    ctx.font = `500 30px ${serif}`;
    ctx.fillText('いろこころ ― 心の花', W / 2, 110);
    ctx.fillStyle = '#3B302C';
    ctx.font = `500 34px ${sans}`;
    ctx.fillText(`${nickname ? nickname + ' さん' : 'あなた'}の心のかたち`, W / 2, 740);
    ctx.font = `700 76px ${serif}`;
    ctx.fillText(result.archetype.name, W / 2, 840);
    ctx.font = `400 30px ${sans}`;
    ctx.fillStyle = '#6B5A52';
    ctx.fillText(result.archetype.catch, W / 2, 900);

    // 情報行
    const rows = [
      ['いまの感情', result.emotion.name],
      ['未来のテーマ', result.future.title],
      ['ラッキーアイテム', result.lucky.item.name],
    ];
    ctx.textAlign = 'left';
    rows.forEach(([k, v], i) => {
      const y = 990 + i * 58;
      ctx.fillStyle = '#9A8A80'; ctx.font = `400 26px ${sans}`; ctx.fillText(k, 170, y);
      ctx.fillStyle = '#3B302C'; ctx.font = `500 32px ${serif}`; ctx.fillText(v, 420, y);
    });
    // ラッキーカラー
    const ly = 1190;
    ctx.fillStyle = result.lucky.color.hex;
    ctx.beginPath(); ctx.arc(200, ly, 40, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#9A8A80'; ctx.font = `400 26px ${sans}`; ctx.fillText('ラッキーカラー', 262, ly - 8);
    ctx.fillStyle = '#3B302C'; ctx.font = `600 38px ${serif}`; ctx.fillText(`${result.lucky.color.name}  ${result.lucky.color.hex}`, 262, ly + 36);
    // パレット帯
    const sw = (W - 340) / result.allColors.length;
    result.allColors.forEach((h, i) => { ctx.fillStyle = h; ctx.fillRect(170 + i * sw, 1260, sw - 4, 18); });
    // 結果をひらくQRコード
    if (qr && CE.qr) {
      CE.qr.drawToCanvas(ctx, qr, 800, 1080, 150, { margin: 3 });
      ctx.textAlign = 'center'; ctx.fillStyle = '#9A8A80'; ctx.font = `400 20px ${sans}`;
      ctx.fillText('結果をひらく', 875, 1252);
    }
    return cv.toDataURL('image/png');
  }

  CE.art = { Ambient, Sound, Music, Voice, animateBloom, renderCard, drawBloom, bloomParams };
})(typeof window !== 'undefined' ? window : globalThis);
