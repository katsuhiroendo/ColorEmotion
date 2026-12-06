/* =========================================================
 * いろこころ  share.js ― 診断結果を URL に保存・復元する
 *  形式:  #r=1.<12色>.<回答3桁>.<迷い2桁>.<年月>[.<ニックネーム(UTF-8のbase64url)>]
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

  function encode({ fills, answers, hesitation, date, nickname }) {
    let cols = '';
    SCENES.forEach((sc) => sc.regions.forEach((r) => {
      const hex = fills[sc.id][r.id].toUpperCase();
      const idx = SWATCHES.indexOf(hex);
      cols += idx >= 0 ? DIGITS[idx] : '~' + hex.slice(1);
    }));
    const ans = QIDS.map((q) => D.QUESTIONS[q].options.findIndex((o) => o.id === answers[q])).join('');
    const hes = String(Math.round(Math.min(0.99, Math.max(0, hesitation)) * 100)).padStart(2, '0');
    const ym = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`;
    const parts = ['1', cols, ans, hes, ym];
    if (nickname) parts.push(b64urlEncode(nickname));
    return 'r=' + parts.join('.');
  }

  /** 失敗時は null */
  function decode(hash) {
    try {
      const s = String(hash || '').replace(/^#/, '');
      if (!s.startsWith('r=')) return null;
      const parts = s.slice(2).split('.');
      if (parts[0] !== '1' || parts.length < 5) return null;
      const [, cols, ans, hes, ym] = parts;
      if (parts.length > 6) return null;
      const nickname = parts.length > 5 ? b64urlDecode(parts[5]).slice(0, 12) : '';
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
      if (!/^[0-3]{3}$/.test(ans)) return null;
      const answers = {};
      QIDS.forEach((q, i) => { answers[q] = D.QUESTIONS[q].options[+ans[i]].id; });
      if (!/^\d{2}$/.test(hes) || !/^\d{6}$/.test(ym)) return null;
      const y = +ym.slice(0, 4), m = +ym.slice(4);
      if (m < 1 || m > 12) return null;
      return { fills, answers, hesitation: +hes / 100, date: new Date(y, m - 1, 15), nickname };
    } catch (e) {
      return null;
    }
  }

  function urlFor(hashBody) {
    const base = root.location ? root.location.origin + root.location.pathname : '';
    return base + '#' + hashBody;
  }

  function remember(hashBody) {
    try { root.localStorage.setItem(STORE_KEY, hashBody); } catch (e) { /* 保存不可の環境では無視 */ }
  }
  function lastSaved() {
    try { return root.localStorage.getItem(STORE_KEY); } catch (e) { return null; }
  }

  CE.share = { encode, decode, urlFor, remember, lastSaved, SWATCHES };
  if (typeof module !== 'undefined' && module.exports) module.exports = CE;
})(typeof window !== 'undefined' ? window : globalThis);
