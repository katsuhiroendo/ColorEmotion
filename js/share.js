/* =========================================================
 * いろこころ  share.js ― 診断結果を URL に保存・復元する
 *  形式:  #r=3.<12色>.<問い×回答 6桁>.<迷い2桁>.<年月>.<性別f/m/n><年代0-6>[.<ニックネーム(UTF-8のbase64url)>]
 *         問い×回答 … 各スロットについて「出された問いの番号(0-5)」「選んだ答えの番号(0-3)」
 *         （旧形式 #r=2.… は回答3桁＝各プール先頭の問い、#r=1.… はさらに性別・年代「答えない」）
 *   12色 … パレット36色は 0-9a-z の1文字、自由色は "~RRGGBB"
 *  結果はURLのハッシュ（#以降）だけに入るので、サーバーには送られません。
 * ========================================================= */
(function (root) {
  'use strict';
  const CE = (root.CE = root.CE || {});
  const D = CE.data;
  const SCENES = CE.scenes.SCENES;
  const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
  const QIDS = ['q1', 'q2', 'q3'];
  const STORE_KEY = 'irokokoro:last';
  const HISTORY_KEY = 'irokokoro:history';
  const HISTORY_MAX = 50;

  /** パレット順（淡・彩・深 × 10色相 → 無彩色） */
  const SWATCHES = [0, 1, 2].flatMap((t) => D.PALETTE.map(([, list]) => list[t][1])).concat(D.NEUTRALS.map((n) => n[1]));

  // ニックネームは UTF-8 → base64url（%エンコードより短く、QRを小さく保てる）
  function b64urlEncode(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64urlDecode(s) {
    if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('bad');
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  }

  function encode({ fills, answers, hesitation, date, nickname, gender = 'n', age = 0 }) {
    let cols = '';
    SCENES.forEach((sc) => sc.regions.forEach((r) => {
      const hex = fills[sc.id][r.id].toUpperCase();
      const idx = SWATCHES.indexOf(hex);
      cols += idx >= 0 ? DIGITS[idx] : '~' + hex.slice(1);
    }));
    const ans = QIDS.map((q) => {
      const { question, option } = CE.engine.resolveAnswer(q, answers[q]);
      return `${D.POOLS[q].indexOf(question)}${question.options.indexOf(option)}`;
    }).join('');
    const hes = String(Math.round(Math.min(0.99, Math.max(0, hesitation)) * 100)).padStart(2, '0');
    const ym = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`;
    const g = ['f', 'm'].includes(gender) ? gender : 'n';
    const a = Number.isInteger(+age) && +age >= 0 && +age <= 6 ? +age : 0;
    const parts = ['3', cols, ans, hes, ym, g + a];
    if (nickname) parts.push(b64urlEncode(nickname));
    return 'r=' + parts.join('.');
  }

  /** 失敗時は null */
  function decode(hash) {
    try {
      const s = String(hash || '').replace(/^#/, '');
      if (!s.startsWith('r=')) return null;
      const parts = s.slice(2).split('.');
      const ver = parts[0];
      if (!['1', '2', '3'].includes(ver)) return null;
      const [, cols, ans, hes, ym] = parts;
      let gender = 'n', age = 0, rest = parts.slice(5);
      if (ver !== '1') {
        const prof = rest.shift();
        if (!/^[fmn][0-6]$/.test(prof || '')) return null;
        gender = prof[0]; age = +prof[1];
      }
      if (parts.length < 5 || rest.length > 1) return null;
      const nickname = rest.length ? b64urlDecode(rest[0]).slice(0, 12) : '';
      const hexes = [];
      for (let i = 0; i < cols.length;) {
        if (cols[i] === '~') {
          const h = cols.slice(i + 1, i + 7);
          if (!/^[0-9A-Fa-f]{6}$/.test(h)) return null;
          hexes.push('#' + h.toUpperCase()); i += 7;
        } else {
          const idx = DIGITS.indexOf(cols[i]);
          if (idx < 0 || idx >= SWATCHES.length) return null;
          hexes.push(SWATCHES[idx]); i += 1;
        }
      }
      if (hexes.length !== 12) return null;
      const fills = {};
      let k = 0;
      SCENES.forEach((sc) => { fills[sc.id] = {}; sc.regions.forEach((r) => { fills[sc.id][r.id] = hexes[k++]; }); });
      const answers = {};
      if (ver === '3') {
        if (!/^([0-5][0-3]){3}$/.test(ans)) return null;
        QIDS.forEach((q, i) => {
          const question = D.POOLS[q][+ans[2 * i]];
          if (!question) throw new Error('bad');
          answers[q] = question.id + '.' + question.options[+ans[2 * i + 1]].id;
        });
      } else {
        if (!/^[0-3]{3}$/.test(ans)) return null;
        QIDS.forEach((q, i) => { answers[q] = D.POOLS[q][0].id + '.' + D.POOLS[q][0].options[+ans[i]].id; });
      }
      if (!/^\d{2}$/.test(hes) || !/^\d{6}$/.test(ym)) return null;
      const y = +ym.slice(0, 4), m = +ym.slice(4);
      if (m < 1 || m > 12) return null;
      return { fills, answers, hesitation: +hes / 100, date: new Date(y, m - 1, 15), nickname, gender, age };
    } catch (e) {
      return null;
    }
  }

  function urlFor(hashBody) {
    const base = root.location ? root.location.origin + root.location.pathname : '';
    return base + '#' + hashBody;
  }

  // ---------- これまでの診断結果（この端末の localStorage に新しい順で最大50件） ----------
  // 各件は { h: URLのハッシュ, t: 診断した日時(ms) }。結果そのものはハッシュから毎回計算し直す。
  function history() {
    let list = [];
    try { list = JSON.parse(root.localStorage.getItem(HISTORY_KEY) || '[]'); } catch (e) { list = []; }
    if (!Array.isArray(list)) list = [];
    // 以前の版で保存した「前回の結果」1件を引き継ぐ
    const last = lastSaved();
    if (last && !list.some((x) => x.h === last) && decode(last)) {
      list.push({ h: last, t: 0 });
      saveHistory(list);
    }
    return list.filter((x) => x && typeof x.h === 'string' && decode(x.h));
  }
  function saveHistory(list) {
    try { root.localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, HISTORY_MAX))); } catch (e) { /* 保存不可の環境では無視 */ }
  }
  function removeHistory(hashBody) {
    saveHistory(history().filter((x) => x.h !== hashBody));
    if (lastSaved() === hashBody) { try { root.localStorage.removeItem(STORE_KEY); } catch (e) { /* noop */ } }
  }

  function remember(hashBody, time = Date.now()) {
    try { root.localStorage.setItem(STORE_KEY, hashBody); } catch (e) { /* 保存不可の環境では無視 */ }
    saveHistory([{ h: hashBody, t: time }, ...history().filter((x) => x.h !== hashBody)]);
  }
  function lastSaved() {
    try { return root.localStorage.getItem(STORE_KEY); } catch (e) { return null; }
  }

  CE.share = { encode, decode, urlFor, remember, lastSaved, history, removeHistory, SWATCHES };
  if (typeof module !== 'undefined' && module.exports) module.exports = CE;
})(typeof window !== 'undefined' ? window : globalThis);
