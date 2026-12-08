// BOO Talk Coach — small Node server.
// Keeps your Azure Speech key (and optional Anthropic key) on the server,
// and gives the browser only what it needs.
//
// Start:  npm install   then   npm start   then open http://localhost:3000

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const SPEECH_KEY = process.env.SPEECH_KEY;
const SPEECH_REGION = process.env.SPEECH_REGION;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || '';
const ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5';
const BOO_VOICE = process.env.BOO_VOICE || process.env.KIKI_VOICE || 'en-US-AnaNeural';   // a child voice suits a little ghost
const STT_LANGUAGE = process.env.STT_LANGUAGE || 'en-IN';            // language BOO listens for

if (!SPEECH_KEY || !SPEECH_REGION) {
  console.error('\n  Missing SPEECH_KEY or SPEECH_REGION. Copy .env.example to .env and fill them in.\n');
  process.exit(1);
}

const PUBLIC = path.join(__dirname, 'public');
const SDK = path.join(__dirname, 'node_modules', 'microsoft-cognitiveservices-speech-sdk',
  'distrib', 'browser', 'microsoft.cognitiveservices.speech.sdk.bundle-min.js');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };

// ---------- helpers ----------
const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};
const readBody = req => new Promise((ok, bad) => {
  let d = ''; req.on('data', c => { d += c; if (d.length > 20000) { bad(new Error('too big')); req.destroy(); } });
  req.on('end', () => { try { ok(d ? JSON.parse(d) : {}); } catch (e) { bad(e); } });
});
const xml = s => String(s).replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));

// Simple per-IP rate limit so nobody burns your Azure credits.
const hits = new Map();
function limited(req, max = 40) {
  const ip = req.socket.remoteAddress, now = Date.now();
  const h = (hits.get(ip) || []).filter(t => now - t < 60000);
  h.push(now); hits.set(ip, h);
  return h.length > max;
}

// ---------- Azure: short-lived token for the browser's microphone ----------
let cached = { token: '', at: 0 };
async function speechToken() {
  if (cached.token && Date.now() - cached.at < 8 * 60 * 1000) return cached.token; // tokens last 10 min
  const r = await fetch(`https://${SPEECH_REGION}.api.cognitive.microsoft.com/sts/v1.0/issueToken`, {
    method: 'POST', headers: { 'Ocp-Apim-Subscription-Key': SPEECH_KEY, 'Content-Length': '0' }
  });
  if (!r.ok) throw new Error('Azure token failed: ' + r.status);
  cached = { token: await r.text(), at: Date.now() };
  return cached.token;
}

// ---------- Azure: text to speech (normal voice or squeaky voice) ----------
async function tts(text, squeak) {
  const prosody = squeak ? `<prosody pitch="+45%" rate="+12%">${xml(text)}</prosody>` : `<prosody pitch="+10%">${xml(text)}</prosody>`;
  const ssml = `<speak version="1.0" xml:lang="en-US"><voice name="${BOO_VOICE}">${prosody}</voice></speak>`;
  const r = await fetch(`https://${SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': SPEECH_KEY,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
      'User-Agent': 'kiki-talk-coach'
    },
    body: ssml
  });
  if (!r.ok) throw new Error('Azure TTS failed: ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return Buffer.from(await r.arrayBuffer());
}

// ---------- optional: Claude grammar & tone check ----------
function coachPrompt({ text, mode, scene, opener, history }) {
  const convo = (history || []).slice(-8).map(h => (h.r === 'u' ? 'Learner: ' : 'BOO: ') + h.t).join('\n');
  return `You are BOO, a cheerful little ghost mascot who wears headphones and coaches English communication for learners (often Indian school students or young professionals). Be warm, short and encouraging, like a friendly app character.
Mode: ${mode === 'repeat'
    ? "repeat — like Talking Tom, BOO repeats the learner's sentence back, corrected. Keep the corrected sentence as close to their words as possible; change only what is wrong. reply can be empty"
    : 'coach — reply, and check grammar, word choice and whether the tone fits the situation'}.
Situation: ${scene || 'Free talk'}${opener ? ` (BOO plays the other person; BOO opened with: "${opener}")` : ''}.
Conversation so far:
${convo || '(none)'}
The learner just said: """${String(text).slice(0, 500)}"""
Return ONLY JSON: {"reply": "BOO's in-character reply, max 2 short sentences, simple English", "corrected": "the learner's sentence rewritten naturally and correctly (same meaning)", "mistakes": [{"wrong":"exact words","right":"fix","why":"under 14 words, kid-friendly"}], "tone": "one or two words e.g. casual, polite, formal, too blunt", "fit": "one short line: does this suit the situation?", "score": 0-100, "tip": "one practical tip"}. Ignore missing final punctuation and capital letters in speech. If it is perfect, mistakes is [].`;
}
async function check(body) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: ANTHROPIC_MODEL, max_tokens: 700, messages: [{ role: 'user', content: coachPrompt(body) }] })
  });
  if (!r.ok) throw new Error('Claude failed: ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const j = await r.json();
  const t = (j.content || []).map(c => c.text || '').join('');
  const m = t.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('No JSON in reply');
  return JSON.parse(m[0]);
}

// ---------- routes ----------
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/config') {
      return send(res, 200, { region: SPEECH_REGION, sttLanguage: STT_LANGUAGE, ai: !!ANTHROPIC_API_KEY });
    }
    if (url.pathname === '/api/token') {
      if (limited(req)) return send(res, 429, { error: 'slow down' });
      return send(res, 200, { token: await speechToken(), region: SPEECH_REGION });
    }
    if (url.pathname === '/api/tts' && req.method === 'POST') {
      if (limited(req)) return send(res, 429, { error: 'slow down' });
      const { text, squeak } = await readBody(req);
      if (!text || String(text).length > 600) return send(res, 400, { error: 'text required (max 600 chars)' });
      return send(res, 200, await tts(text, !!squeak), 'audio/mpeg');
    }
    if (url.pathname === '/api/check' && req.method === 'POST') {
      if (!ANTHROPIC_API_KEY) return send(res, 501, { error: 'no AI key; page uses offline checks' });
      if (limited(req, 30)) return send(res, 429, { error: 'slow down' });
      return send(res, 200, await check(await readBody(req)));
    }
    if (url.pathname === '/sdk/speech.js') {
      if (!fs.existsSync(SDK)) return send(res, 404, '// Run npm install first', 'text/javascript');
      res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'max-age=86400' });
      return fs.createReadStream(SDK).pipe(res);
    }
    // static files
    const file = path.normalize(path.join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname));
    if (!file.startsWith(PUBLIC)) return send(res, 403, 'no', 'text/plain');
    fs.readFile(file, (err, data) => {
      if (err) return send(res, 404, 'Not found', 'text/plain');
      const type = TYPES[path.extname(file)] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': type.startsWith('image/') ? 'max-age=3600' : 'no-store' });
      res.end(data);
    });
  } catch (e) {
    console.error(e.message);
    send(res, 500, { error: e.message });
  }
}).listen(PORT, () => console.log(`\n  BOO is ready:  http://localhost:${PORT}\n  Azure region: ${SPEECH_REGION} · Claude grammar check: ${ANTHROPIC_API_KEY ? 'on' : 'off (offline rules)'}\n`));
