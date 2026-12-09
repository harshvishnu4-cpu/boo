// The developer test cases from the "Spoken Delivery Scoring Rules" doc, run through the scorer.
//
//   npm test
//
// Each reply is typed as a script with the doc's marks: ↗ voice rises at the end, ↘ voice falls,
// CAPITALS = stress that word. The script is turned into word timings plus a pitch and loudness
// track (the same shape the page gets from Azure and voice.js), so these tests check the rules
// and the arithmetic. They do not replace the recorded test replies the doc asks for.
const path = require('path');
const Rules = require(path.join(__dirname, '../public/delivery-rules.js'));
const Tasks = require(path.join(__dirname, '../public/tasks.js'));

const HOP = 0.01;
const syllables = w => Math.max(1, (w.toLowerCase().replace(/e$/, '').match(/[aeiouy]+/g) || []).length);

// Turn a marked script into { spoken, voice }.
// delivery: { wpm, flat: true | [sentence numbers], fast: [sentence numbers], heat, noiseDb, fillerGap }
function perform(script, delivery = {}) {
  const d = Object.assign({ wpm: 140 }, delivery);
  const sentences = []; let cur = { words: [], end: null };
  script.split(/\s+/).filter(Boolean).forEach(tok => {
    if (tok === '↗' || tok === '↘') { (cur.words.length ? cur : sentences[sentences.length - 1]).end = tok; return; }
    const stress = /^[^a-z]*[A-Z][A-Z-]+[^a-z]*$/.test(tok) && tok.replace(/[^A-Z]/g, '').length > 1;
    cur.words.push({ text: stress ? tok.toLowerCase() : tok, stress });
    if (/[.?!]$/.test(tok)) { sentences.push(cur); cur = { words: [], end: null }; }
  });
  if (cur.words.length) sentences.push(cur);

  const words = [], st = [], db = [], display = [], all = sentences.flatMap(s => s.words);
  const quiet = d.noiseDb === undefined ? -70 : d.noiseDb, speech = -25;
  const silence = s => { for (let i = 0; i < Math.round(s / HOP); i++) { st.push(NaN); db.push(quiet); } };
  silence(0.3);
  sentences.forEach((s, si) => {
    const n = si + 1, last = si === sentences.length - 1;
    const flat = d.flat === true || (Array.isArray(d.flat) && d.flat.includes(n));
    const quick = (Array.isArray(d.fast) && d.fast.includes(n)) || (d.heat && last && sentences.length > 1);
    const wpm = quick ? Math.max(215, d.wpm * 1.5) : d.wpm, loud = speech + (d.heat && last && sentences.length > 1 ? 8 : 0);
    const total = s.words.length, group = quick ? s.words : all;                                     // a rushed sentence is timed on its own
    const perSyllable = group.length * 60 / wpm / group.reduce((n, w) => n + syllables(w.text.replace(/[^A-Za-z]/g, '')), 0);
    s.words.forEach((w, wi) => {
      const word = w.text.replace(/[^A-Za-z0-9'’-]/g, ''), isLast = wi === total - 1;
      const seconds = syllables(word) * perSyllable * (w.stress && !flat ? 1.5 : 1);
      const frames = Math.max(4, Math.round(seconds / HOP)), start = st.length * HOP;
      for (let f = 0; f < frames; f++) {
        const t = f / (frames - 1);
        let p = 2.8 - 5 * (wi / Math.max(1, total - 1)) + 1.6 * Math.sin(wi * 2.1);      // falls gently through the sentence, never flat
        if (isLast) p = s.end === '↗' ? -2 + 7 * t : s.end === '↘' ? 2.5 - 7 * t : -1 - 3.5 * t;
        if (w.stress) p += 4.5 * Math.sin(Math.PI * t);
        if (flat) p = 0.25 * Math.sin(wi);
        st.push(f < frames * 0.15 ? NaN : p);                                           // the first sound of a word has no pitch
        db.push(loud + (w.stress && !flat ? 6 : 0) - (f < 2 || f > frames - 3 ? 6 : 0));
      }
      words.push({ w: word.toLowerCase(), start, end: st.length * HOP, conf: 90, punct: (w.text.match(/[.,?!]$/) || [''])[0], cap: /^[A-Z]/.test(w.text) && wi > 0 });
      display.push(w.text);
      if (/,$/.test(w.text) && !quick) silence(0.12);
      if (d.pauseAfter && d.pauseAfter[word.toLowerCase()]) silence(d.pauseAfter[word.toLowerCase()]);
    });
    silence(last ? 0.3 : quick ? 0.15 : 0.35);
  });
  // same clean-up the page does: "you're" stays one word, punctuation sits on the word before it
  words.forEach(w => { w.w = w.w.replace(/’/g, "'").replace(/-/g, ' ').trim(); });
  const split = []; words.forEach(w => { const parts = w.w.split(' '); parts.forEach((p, i) => split.push(Object.assign({}, w, { w: p, start: w.start + (w.end - w.start) * i / parts.length, end: w.start + (w.end - w.start) * (i + 1) / parts.length, punct: i === parts.length - 1 ? w.punct : '' }))); });
  return { spoken: { words: split, display: display.join(' ') }, voice: { hop: HOP, st: Float32Array.from(st), db: Float32Array.from(db), baseHz: 200 } };
}

const C1A = 'Sorry, could you repeat the part about the DEADLINE, please? ↗';
const C2A = 'Our price is FORTY-FIVE rupees per copy. ↘ Paper costs have gone up this year. We\'re open to discussing delivery dates.';
const C3A = 'That sounds really exhausting. Staying late every day without anyone noticing must be so frustrating. Maybe we could talk to Priya about sharing the load? ↗';
const C4A = 'I hear you, and you\'re right that this came in late. Let\'s move your Friday review to next week so you have time, and from now on I\'ll flag client reports by Monday. Can we agree on that? ↗';
const T1 = 'basics-repeat-01', T2 = 'neg-opening-position-01', T3 = 'listen-validate-01', T4 = 'deleg-pushback-01', T5 = 'cc-directness-01';

// expect: score, band, manner, voice, rest (fluency + grammar), moves (status of each), fit (failed checks), caps, says (words the feedback must contain), gate
const CASES = [
  ['C1-A', T1, C1A, {}, { score: 10, band: 'Secure', manner: 5, voice: 3, rest: 2, moves: 'met met met', fit: [] }],
  ['C1-B', T1, 'Repeat the DEADLINE. ↘ You spoke too fast.', {}, { score: 4, band: 'Beginning', manner: 1, voice: 2, rest: 2, moves: 'missing missing met', fit: ['not_allowed', 'politeness'], caps: ['manner_cap'] }],
  ['C1-C', T1, C1A, { wpm: 230, flat: true }, { score: 6, band: 'Developing', manner: 4, voice: 1, rest: 1.5, moves: 'met met met', fit: ['abrupt_delivery'], says: ['rushed and flat'] }],
  ['C1-D', T1, 'Excuse me, kindly repeat the DEADLINE once more, please? ↗', {}, { score: 10, band: 'Secure', manner: 5, voice: 3, rest: 2, fit: [], says: ['kindly'] }],
  ['C2-A', T2, C2A, {}, { score: 10, band: 'Secure', manner: 5, voice: 3, rest: 2, moves: 'met met met', fit: [] }],
  ['C2-B', T2, C2A.replace('copy. ↘', 'copy? ↗'), {}, { score: 9, band: 'Secure', manner: 5, voice: 2, rest: 2, fit: [], says: ['went up', 'unsure'] }],
  ['C2-C', T2, 'Sorry, but maybe around forty-five rupees per copy? ↗ Paper costs have gone up this year. We\'re open to discussing delivery dates.', {}, { score: 7, band: 'Developing', manner: 4, voice: 1, rest: 2, moves: 'met met met', fit: ['firmness'] }],
  ['C3-A', T3, C3A, {}, { score: 10, band: 'Secure', manner: 5, voice: 3, rest: 2, moves: 'met met met', fit: [] }],
  ['C3-B', T3, 'Maybe we could talk to Priya about sharing the load? ↗ That sounds really exhausting, staying late every day without anyone noticing.', {}, { score: 7, band: 'Developing', manner: 4.5, voice: 3, rest: 2, moves: 'wrong_order met met', fit: [], caps: ['move_order_cap'] }],
  ['C3-C', T3, C3A, { flat: [1], fast: [1] }, { score: 9, band: 'Secure', manner: 4.5, voice: 3, rest: 2, moves: 'partly met met', fit: [], says: ['rehearsed'] }],
  ['C4-A', T4, C4A, {}, { score: 10, band: 'Secure', manner: 5, voice: 3, rest: 2, moves: 'met met met met', fit: [] }],
  ['C4-B', T4, 'I know you\'re busy. As I already said, the report is due Friday. Just do it. I don\'t have time for this.', { heat: true }, { score: 4, band: 'Beginning', manner: 0.375, voice: 3, rest: 2, moves: 'partly missing missing missing', fit: ['not_allowed', 'not_allowed', 'rising_heat'], caps: ['manner_cap'] }],
  ['C4-C', T4, C4A, { heat: true }, { score: 9, band: 'Secure', manner: 4, voice: 3, rest: 2, fit: ['rising_heat'], says: ['louder and faster'] }],
  ['C5-A', T5, 'I was wondering if you might have time to look at my slides before Thursday? ↗ The client meeting is on Friday, so your view would really help. No worries if it\'s a busy week.', {}, { score: 10, band: 'Secure', manner: 5, voice: 3, rest: 2, moves: 'met met met', fit: [] }],
  ['C5-B', T5, 'Review my slides by Thursday. ↘ The client meeting is on Friday.', {}, { score: 7, band: 'Developing', manner: 3, voice: 2, rest: 2, moves: 'met met missing', fit: ['directness_indirect'] }],
  ['G1', T1, C1A, { noiseDb: -31 }, { gate: 'poor_recording', score: null, says: ['record again somewhere quieter'] }],
  ['G2', T1, 'Um… okay.', {}, { gate: 'no_answer', score: 0 }],
  ['G3', T1, 'Maaf kijiye, deadline wala hissa dobara bata dijiye?', {}, { gate: 'not_english', score: 0, says: ['Answer in English'] }],
  ['G4', T1, 'The weather is nice today, I\'m going home early.', {}, { max: 4, band: 'Beginning', manner: 0, caps: ['off_task'] }],
  ['G5', T2, 'FORTY-FIVE per copy. ↘', {}, { max: 4, band: 'Beginning', caps: ['far_too_short'] }],
  ['N2', T1, 'Sorry, could you repeat the DEADLINE part, please? ↗ I didn\'t listen it properly.', {}, { score: 9, band: 'Secure', manner: 5, voice: 3, rest: 1.69 }],
  ['N3', T1, 'Could you, sorry, would you repeat the DEADLINE, please? ↗', {}, { score: 10, band: 'Secure', fit: [] }],
  ['N4', T1, 'Sorry, sorry, I\'m so sorry, could you repeat the DEADLINE, please? ↗', {}, { score: 10, band: 'Secure', fit: [], says: ['Once is enough'] }],
  ['N5', T4, C4A.replace('Let\'s move', 'Um, let\'s move'), {}, { score: 10, band: 'Secure', fit: [], says: ['fillers'] }]
];

let failed = 0;
const near = (a, b) => Math.abs(a - b) < 0.006;
for (const [id, taskId, script, delivery, want] of CASES) {
  const task = Tasks.READY.find(t => t.id === taskId), { spoken, voice } = perform(script, delivery);
  const r = Rules.score(Tasks.forPrompt(task, 0), spoken, voice), again = Rules.score(Tasks.forPrompt(task, 0), spoken, voice);
  const problems = [], said = JSON.stringify(r.feedback);
  if (JSON.stringify(r) !== JSON.stringify(again)) problems.push('two runs gave different results');
  if (want.gate ? r.gate.failed_check !== want.gate : !r.gate.passed) problems.push(`gate: ${r.gate.failed_check}`);
  if ('score' in want && r.score !== want.score) problems.push(`score ${r.score}, expected ${want.score}`);
  if ('max' in want && !(r.score <= want.max)) problems.push(`score ${r.score}, expected ${want.max} at most`);
  if (want.band && r.band !== want.band) problems.push(`band ${r.band}, expected ${want.band}`);
  if ('manner' in want && !near(r.manner.marks, want.manner)) problems.push(`manner ${r.manner.marks}, expected ${want.manner}`);
  if ('voice' in want && !near(r.voice.marks, want.voice)) problems.push(`voice ${r.voice.marks}, expected ${want.voice}`);
  if ('rest' in want && !near(r.fluency.marks + r.grammar.marks, want.rest)) problems.push(`fluency + grammar ${r.fluency.marks + r.grammar.marks}, expected ${want.rest}`);
  if (want.moves && r.manner.moves.map(m => m.status).join(' ') !== want.moves) problems.push(`moves: ${r.manner.moves.map(m => m.status).join(' ')}`);
  if (want.fit && r.manner.fit_failures.map(f => f.check).sort().join() !== want.fit.slice().sort().join()) problems.push(`fit failures: ${r.manner.fit_failures.map(f => f.check).join() || 'none'}`);
  if (want.caps && want.caps.some(c => !r.caps_applied.includes(c))) problems.push(`caps: ${r.caps_applied.join() || 'none'}`);
  (want.says || []).forEach(s => { if (!said.includes(s)) problems.push(`feedback does not say "${s}"`); });
  if (problems.length) failed++;
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${id.padEnd(5)} ${r.score === null ? 'not scored' : r.score + ' ' + r.band}${problems.length ? '\n       ' + problems.join('\n       ') : ''}`);
  if (problems.length && process.argv.includes('-v')) console.log(JSON.stringify(r, (k, v) => k === 'words' || k === 'sentences' ? undefined : v, 1));
}
console.log(failed ? `\n${failed} of ${CASES.length} cases failed` : `\nAll ${CASES.length} cases pass`);
process.exit(failed ? 1 : 0);
