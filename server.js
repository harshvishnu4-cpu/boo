// BOO Talk Coach — server side.
// Keeps your Azure Speech key (and the optional Azure OpenAI or Anthropic key) on the server,
// and gives the browser only what it needs.
//
// On your computer:  npm install   then   npm start   then open http://localhost:3000
// On Vercel: this file is not started as a server. The small files in api/ call api() below,
// and Vercel serves the public/ folder itself.

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const SPEECH_KEY = process.env.SPEECH_KEY;
const SPEECH_REGION = process.env.SPEECH_REGION;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || '';
const ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5';
// Optional: Azure OpenAI writes BOO's replies in Chat mode and checks grammar. Speech keys cannot do this; it is a separate Azure resource.
const clean = v => String(v || '').trim();
const AZURE_OPENAI_ENDPOINT = clean(process.env.AZURE_OPENAI_ENDPOINT).replace(/\/openai\/.*$/, '').replace(/\/+$/, '');   // https://NAME.openai.azure.com
const AZURE_OPENAI_KEY = clean(process.env.AZURE_OPENAI_KEY);
const AZURE_OPENAI_DEPLOYMENT = clean(process.env.AZURE_OPENAI_DEPLOYMENT);                                             // the name you gave the model when you deployed it
const AZURE_OPENAI_API_VERSION = clean(process.env.AZURE_OPENAI_API_VERSION) || '2024-10-21';
const AZURE_AI = !!(AZURE_OPENAI_ENDPOINT && AZURE_OPENAI_KEY && AZURE_OPENAI_DEPLOYMENT);
const AI = AZURE_AI ? 'Azure OpenAI' : ANTHROPIC_API_KEY ? 'Claude' : '';
const BOO_VOICE = process.env.BOO_VOICE || process.env.KIKI_VOICE || 'en-US-AnaNeural';   // a child voice suits a little ghost
const STT_LANGUAGE = process.env.STT_LANGUAGE || 'en-IN';            // language BOO listens for

const READY = !!(SPEECH_KEY && SPEECH_REGION);

const PUBLIC = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };

// ---------- helpers ----------
const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};
// Vercel hands over the request body already read; a plain Node server gives a stream.
const readBody = req => new Promise((ok, bad) => {
  try {
    const pre = req.body;
    if (pre !== undefined) return ok(Buffer.isBuffer(pre) || typeof pre === 'string' ? JSON.parse(String(pre) || '{}') : pre || {});
  } catch (e) { return bad(e); }
  let d = ''; req.on('data', c => { d += c; if (d.length > 20000) { bad(new Error('too big')); req.destroy(); } });
  req.on('end', () => { try { ok(d ? JSON.parse(d) : {}); } catch (e) { bad(e); } });
  req.on('error', bad);
});
const xml = s => String(s).replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));

// Simple per-IP rate limit so nobody burns your Azure credits.
const hits = new Map();
function limited(req, max = 40) {
  // behind Vercel (or any proxy) the visitor's address is in x-forwarded-for
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || '?', now = Date.now();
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

// ---------- Azure: text to speech (normal voice, squeaky voice, or a fast or slow speaker for speaking-task prompts) ----------
async function tts(text, squeak, fast, slow) {
  const prosody = squeak ? `<prosody pitch="+45%" rate="+12%">${xml(text)}</prosody>` : `<prosody pitch="+10%"${slow ? ' rate="-25%"' : fast ? ' rate="+25%"' : ''}>${xml(text)}</prosody>`;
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

// ---------- optional: an AI model writes BOO's replies and checks grammar and tone ----------
function coachPrompt({ text, mode, scene, opener, history }) {
  const convo = (history || []).slice(-8).map(h => (h.r === 'u' ? 'Learner: ' : 'BOO: ') + h.t).join('\n');
  return `You are BOO, a cheerful little ghost mascot who wears headphones and coaches English communication for learners (often Indian school students or young professionals). Be warm, short and encouraging, like a friendly app character.
Mode: ${mode === 'repeat'
    ? "repeat — like Talking Tom, BOO repeats the learner's sentence back, corrected. Keep the corrected sentence as close to their words as possible; change only what is wrong. reply can be empty"
    : mode === 'chat'
      ? 'chat — a friendly spoken conversation. Answer what the learner actually said (answer their question, react to their news), then ask one short follow-up question so they keep talking. Never repeat a question you already asked. Also check their grammar and word choice'
      : 'coach — reply, and check grammar, word choice and whether the tone fits the situation'}.
Situation: ${scene || 'Free talk'}${opener ? ` (BOO plays the other person; BOO opened with: "${opener}")` : ''}.
Conversation so far:
${convo || '(none)'}
The learner just said: """${String(text).slice(0, 500)}"""
Return ONLY JSON: {"reply": "BOO's in-character reply, max 2 short sentences, simple English", "corrected": "the learner's sentence rewritten naturally and correctly (same meaning)", "mistakes": [{"wrong":"exact words","right":"fix","why":"under 14 words, kid-friendly"}], "tone": "one or two words e.g. casual, polite, formal, too blunt", "fit": "one short line: does this suit the situation?", "score": 0-100, "tip": "one practical tip"}. Ignore missing final punctuation and capital letters in speech. If it is perfect, mistakes is [].`;
}
async function askAzure(prompt) {
  const url = `${AZURE_OPENAI_ENDPOINT}/openai/deployments/${encodeURIComponent(AZURE_OPENAI_DEPLOYMENT)}/chat/completions?api-version=${AZURE_OPENAI_API_VERSION}`;
  const call = body => fetch(url, { method: 'POST', headers: { 'api-key': AZURE_OPENAI_KEY, 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ messages: [{ role: 'user', content: prompt }] }, body)) });
  // newer models take max_completion_tokens (and spend some of it thinking); older ones only know max_tokens
  let r = await call({ max_completion_tokens: 2000, response_format: { type: 'json_object' } });
  if (r.status === 400) r = await call({ max_tokens: 700 });
  if (!r.ok) throw new Error('Azure OpenAI failed: ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const j = await r.json();
  return String((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '');
}
async function askClaude(prompt) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: ANTHROPIC_MODEL, max_tokens: 700, messages: [{ role: 'user', content: prompt }] })
  });
  if (!r.ok) throw new Error('Claude failed: ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const j = await r.json();
  return (j.content || []).map(c => c.text || '').join('');
}
async function check(body) {
  const t = await (AZURE_AI ? askAzure : askClaude)(coachPrompt(body));
  const m = t.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('No JSON in reply');
  return JSON.parse(m[0]);
}

// ---------- the four things the page can ask for ----------
const ROUTES = {
  async config(req, res) {
    send(res, 200, { region: SPEECH_REGION, sttLanguage: STT_LANGUAGE, ai: !!AI });
  },
  async token(req, res) {
    if (limited(req)) return send(res, 429, { error: 'slow down' });
    send(res, 200, { token: await speechToken(), region: SPEECH_REGION });
  },
  async tts(req, res) {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
    if (limited(req)) return send(res, 429, { error: 'slow down' });
    const { text, squeak, fast, slow } = await readBody(req);
    if (!text || String(text).length > 600) return send(res, 400, { error: 'text required (max 600 chars)' });
    send(res, 200, await tts(text, !!squeak, !!fast, !!slow), 'audio/mpeg');
  },
  async check(req, res) {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
    if (!AI) return send(res, 501, { error: 'no AI key; page uses offline checks' });
    if (limited(req, 30)) return send(res, 429, { error: 'slow down' });
    send(res, 200, await check(await readBody(req)));
  }
};
// Runs one route and never lets an error crash the server.
async function api(name, req, res) {
  try {
    if (!ROUTES[name]) return send(res, 404, { error: 'not found' });
    if (!READY) return send(res, 503, { error: 'The Azure key is missing on the server. Add SPEECH_KEY and SPEECH_REGION, then restart or redeploy.' });
    await ROUTES[name](req, res);
  } catch (e) {
    console.error(e.message);
    if (!res.headersSent) send(res, 500, { error: e.message });
  }
}

// ---------- local server: the routes above, plus the files in public/ ----------
function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  const m = url.pathname.match(/^\/api\/(\w+)$/);
  if (m) return api(m[1], req, res);
  const file = path.normalize(path.join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname));
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'no', 'text/plain');
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'Not found', 'text/plain');
    const type = TYPES[path.extname(file)] || 'application/octet-stream';
    const keep = type.startsWith('image/') || url.pathname.startsWith('/sdk/');   // big files that rarely change
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': keep ? 'max-age=3600' : 'no-store' });
    res.end(data);
  });
}

module.exports = { api, handler };

if (require.main === module) {
  if (!READY) {
    console.error('\n  Missing SPEECH_KEY or SPEECH_REGION. Copy .env.example to .env and fill them in.\n');
    process.exit(1);
  }
  http.createServer(handler).listen(PORT, () => console.log(`\n  BOO is ready:  http://localhost:${PORT}\n  Azure region: ${SPEECH_REGION} · AI replies and grammar check: ${AI ? 'on (' + AI + ')' : 'off (built-in rules)'}\n`));
}
