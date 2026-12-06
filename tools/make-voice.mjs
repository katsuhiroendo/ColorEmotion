#!/usr/bin/env node
/* =========================================================
 * いろこころ  質問の読み上げ音声を Google Cloud Text-to-Speech で作る
 *
 *   GOOGLE_TTS_API_KEY=xxxx node tools/make-voice.mjs            # 変わった文だけ作り直す
 *   GOOGLE_TTS_API_KEY=xxxx node tools/make-voice.mjs --all      # すべて作り直す
 *   GOOGLE_TTS_API_KEY=xxxx node tools/make-voice.mjs --list     # 使える日本語の声を一覧表示
 *
 *   声を変えたいとき：  TTS_VOICE=ja-JP-Neural2-B  TTS_RATE=0.88
 *
 * 出力：voice/<key>.mp3 と voice/manifest.json（文のハッシュつき）
 * サイトはこの MP3 を再生します。APIキーはサイトに含まれません。
 * 読み上げる文は js/data.js の VOICE_LINES（はじめの質問3つ＋絵カードの質問18問）と、js/scenes.js の塗り絵の問いかけ4つ。
 * ========================================================= */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
require(path.join(root, 'js/color.js'));
require(path.join(root, 'js/data.js'));
require(path.join(root, 'js/scenes.js'));
const { VOICE_LINES } = globalThis.CE.data;

const KEY = process.env.GOOGLE_TTS_API_KEY;
if (!KEY) {
  console.error('環境変数 GOOGLE_TTS_API_KEY に Google Cloud の APIキーを入れて実行してください。');
  process.exit(1);
}
const API = 'https://texttospeech.googleapis.com/v1';
const headers = { 'Content-Type': 'application/json', 'X-Goog-Api-Key': KEY };
const RATE = Number(process.env.TTS_RATE || 0.88);
const outDir = path.join(root, 'voice');
const manifestPath = path.join(outDir, 'manifest.json');

async function api(url, body) {
  const res = await fetch(url, body ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${json.error ? json.error.message : res.statusText}`);
  return json;
}

// やさしい女性の声：Chirp 3 HD → Neural2 → WaveNet の順に、女性の声を選ぶ
async function pickVoice() {
  const { voices = [] } = await api(`${API}/voices?languageCode=ja-JP`);
  if (process.argv.includes('--list')) {
    voices.forEach((v) => console.log(v.name.padEnd(30), v.ssmlGender));
    process.exit(0);
  }
  if (process.env.TTS_VOICE) return voices.find((v) => v.name === process.env.TTS_VOICE) || { name: process.env.TTS_VOICE };
  const female = voices.filter((v) => v.ssmlGender === 'FEMALE');
  const prefer = ['Chirp3-HD-Aoede', 'Chirp3-HD-Leda', 'Chirp3-HD-Kore', 'Chirp3-HD', 'Neural2', 'Wavenet'];
  for (const p of prefer) { const v = female.find((x) => x.name.includes(p)); if (v) return v; }
  if (!female.length) throw new Error('日本語の女性の声が見つかりません');
  return female[0];
}

const voice = await pickVoice();
const isChirp = voice.name.includes('Chirp');
console.log(`声：${voice.name}  速さ：${RATE}`);

fs.mkdirSync(outDir, { recursive: true });
const old = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : { lines: {} };
const all = process.argv.includes('--all') || old.voice !== voice.name || old.rate !== RATE;
const manifest = { voice: voice.name, rate: RATE, lines: {} };

for (const line of VOICE_LINES) {
  const file = path.join(outDir, `${line.key}.mp3`);
  const prev = old.lines[line.key];
  if (!all && prev && prev.hash === line.hash && fs.existsSync(file)) {
    manifest.lines[line.key] = prev;
    continue;
  }
  const audioConfig = { audioEncoding: 'MP3', speakingRate: RATE, sampleRateHertz: 24000 };
  if (!isChirp) audioConfig.pitch = 1.0; // Chirp 3 HD は pitch 指定に対応していない
  const { audioContent } = await api(`${API}/text:synthesize`, {
    input: { text: line.text },
    voice: { languageCode: 'ja-JP', name: voice.name },
    audioConfig,
  });
  fs.writeFileSync(file, Buffer.from(audioContent, 'base64'));
  manifest.lines[line.key] = { hash: line.hash };
  console.log(`  ✓ ${line.key}  ${line.text}`);
}
// 使われなくなった音声を消す
for (const f of fs.readdirSync(outDir)) {
  if (f.endsWith('.mp3') && !manifest.lines[f.replace(/\.mp3$/, '')]) fs.unlinkSync(path.join(outDir, f));
}
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(`完了：${Object.keys(manifest.lines).length} 件 → voice/`);
