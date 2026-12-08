// Read-Aloud Scoring Rules — the scorer behind BOO's Read mode.
//
// It follows the "Read-Aloud Scoring Rules" doc: every mistake lands in one of five outcomes.
//   error    counts as one error
//   minor    counts, but weighs less
//   unclear  counts only when the word could not be understood
//   note     recorded for feedback, never lowers the score
//   (not an error: ignored, or praised when the learner fixed it themselves)
//
// BOO listens twice at the same time:
//   "scripted" — Azure is told the sentence. Good at: skipped words, clear vs unclear sounds,
//                timing. Bad at: it tends to hear the sentence even when another word was said.
//   "heard"    — Azure is NOT told the sentence, like a listener who can't see the card.
//                Good at: what was really said. Bad at: it sometimes mishears a correct word.
// The rules below combine the two so that an accent is never counted as a mistake.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ReadRules = factory();
})(this, function () {

  // ---------- settings: the points still to agree with the language expert ----------
  const CFG = {
    weight: { error: 1, minor: 0.5, unclear: 1, added: 1 },   // minor = half an error; added words count as one
    // Azure gives each word a clearness score from 0 to 100.
    unclearBelow: 30,      // below this the word counts as "hard to understand"
    clearAbove: 80,        // the listener who can't see the card scored the word this high: it was clear
    endingBelow: 80,       // a dropped/added ending or tense change counts only if the word scored below this
    smallWordBelow: 95,    // a small-word or same-meaning swap counts only if the word scored below this
    pauseMs: { midPhrase: 600, longHesitation: 2000, runThrough: 100 },   // pause inside a phrase / stuck on a word / no stop at a full stop
    wordByWord: { gapMs: 250, share: 0.6 },                    // most gaps between words this long = word-by-word reading
    paceWpm: { tooSlow: 55, slow: 80, fast: 270, tooFast: 310 },     // words per minute while speaking (a single sentence has no rests, so these run high)
    accuracyMarks: [[95, 4], [85, 3], [70, 2]],                // % of words right -> marks out of 4 (below 70% = 1)
    instructions: ['read this aloud']                          // printed on the card; reading it is not a mistake
  };

  // ---------- word lists ----------
  const SMALL = new Set('a an the this that these those my your his her its our their some any in on at of for to from by with into onto over under and or but so as if than'.split(' '));
  const FILLERS = new Set('um umm uh uhh er err erm ah ahh hmm hm mm mmm eh'.split(' '));
  const MARKERS = new Set('no sorry oops'.split(' '));          // "foot, no, fruit"
  const PUNCT_WORDS = ['full stop', 'question mark', 'exclamation mark', 'exclamation point', 'comma', 'period', 'colon', 'semicolon'];
  const SYNONYMS = ['kids children', 'kid child', 'big large', 'small little', 'happy glad', 'begin start', 'mom mother', 'mum mother', 'dad father', 'quick fast', 'speak talk', 'shut close', 'sick ill', 'gift present', 'street road', 'photo picture', 'sofa couch', 'hi hello', 'ok okay', 'tv television', 'bike bicycle', 'phone telephone', 'pretty beautiful', 'home house', 'shop store', 'near close', 'finish end', 'reply answer'].map(p => p.split(' '));
  const VERBS = ['be am is are was were been being', 'go goes went gone going', 'have has had having', 'do does did done doing', 'say says said', 'get gets got gotten', 'make made', 'see saw seen', 'come came', 'take took taken', 'give gave given', 'eat ate eaten', 'run ran', 'write wrote written', 'tell told', 'think thought', 'know knew known', 'find found', 'buy bought', 'bring brought', 'sit sat', 'stand stood', 'speak spoke spoken', 'send sent', 'leave left', 'meet met', 'teach taught', 'catch caught', 'sing sang sung', 'drink drank drunk', 'swim swam swum', 'begin began begun', 'fall fell fallen', 'feel felt', 'keep kept', 'sleep slept', 'hear heard', 'hold held', 'lose lost', 'pay paid', 'sell sold', 'wear wore worn', 'win won', 'fly flew flown', 'grow grew grown', 'draw drew drawn', 'drive drove driven', 'ride rode ridden', 'break broke broken', 'choose chose chosen', 'forget forgot forgotten', 'can could', 'will would', 'shall should', 'may might'];
  const LEMMA = {}; VERBS.forEach(g => g.split(' ').forEach(w => { LEMMA[w] = g.split(' ')[0]; }));
  const CONTRACTIONS = { "can't": 'can not', "cannot": 'can not', "won't": 'will not', "shan't": 'shall not', "i'm": 'i am', "let's": 'let us', "it's": 'it is', "that's": 'that is', "what's": 'what is', "there's": 'there is', "he's": 'he is', "she's": 'she is', "who's": 'who is', "where's": 'where is', "how's": 'how is', "here's": 'here is' };
  const SHORT_FORMS = { dr: 'doctor', mr: 'mister', mrs: 'missus', ms: 'miss', st: 'street', rd: 'road', vs: 'versus', jr: 'junior', sr: 'senior', prof: 'professor' };
  const SILENT = { knife: 'k', knee: 'k', know: 'k', knew: 'k', knock: 'k', knight: 'k', knot: 'k', wednesday: 'd', island: 's', write: 'w', wrote: 'w', wrong: 'w', wrist: 'w', hour: 'h', honest: 'h', listen: 't', castle: 't', often: 't', climb: 'b', comb: 'b', lamb: 'b', thumb: 'b', half: 'l', calm: 'l', talk: 'l', walk: 'l', could: 'l', would: 'l', should: 'l', answer: 'w', sword: 'w', doubt: 'b', debt: 'b', autumn: 'n', column: 'n', sign: 'g', design: 'g', foreign: 'g' };

  // ---------- small helpers ----------
  const key = w => String(w).toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9']/g, '').replace(/^'+|'+$/g, '');
  const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const TENS = ' twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  function numberWords(n) {
    if (n < 20) return [ONES[n]];
    if (n < 100) return [TENS[Math.floor(n / 10) - 1]].concat(n % 10 ? [ONES[n % 10]] : []);
    if (n < 1000) return [ONES[Math.floor(n / 100)], 'hundred'].concat(n % 100 ? ['and'].concat(numberWords(n % 100)) : []);
    if (n < 1000000) return numberWords(Math.floor(n / 1000)).concat(['thousand'], n % 1000 ? numberWords(n % 1000) : []);
    return [String(n)];
  }
  // one written word -> the spoken words it stands for ("don't" -> do not, "20" -> twenty, "Dr." -> doctor)
  function units(k, withShortForms) {
    if (/^\d+$/.test(k)) return numberWords(+k);
    if (CONTRACTIONS[k]) return CONTRACTIONS[k].split(' ');
    if (/n't$/.test(k)) return [k.slice(0, -3), 'not'];
    if (/'(re|ve|ll)$/.test(k)) return [k.replace(/'(re|ve|ll)$/, ''), { re: 'are', ve: 'have', ll: 'will' }[k.match(/'(re|ve|ll)$/)[1]]];
    if (withShortForms && SHORT_FORMS[k]) return SHORT_FORMS[k].split(' ');
    return [k];
  }
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  const isSubsequence = (s, w) => { let i = 0; for (const c of w) if (c === s[i]) i++; return i === s.length; };
  // the possible base forms of a word: flowers -> flower, walked -> walk, tried -> try, running -> run
  function stems(w) {
    const out = new Set([w]);
    const add = s => { if (s.length >= 2) { out.add(s); out.add(s + 'e'); if (/(.)\1$/.test(s)) out.add(s.slice(0, -1)); } };
    if (/ies$/.test(w)) add(w.slice(0, -3) + 'y');
    if (/ied$/.test(w)) add(w.slice(0, -3) + 'y');
    for (const suf of ['es', 's', 'ed', 'd', 'ing', 'est', 'er', 'ly', "'s"]) if (w.endsWith(suf)) add(w.slice(0, -suf.length));
    return out;
  }
  const lemma = w => { for (const s of stems(w)) if (LEMMA[s]) return LEMMA[s]; return null; };
  const sameStem = (a, b) => { const B = stems(b); for (const s of stems(a)) if (B.has(s)) return true; return false; };
  const synonyms = (a, b) => SYNONYMS.some(p => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a));
  const looksClose = (a, b) => lev(a, b) / Math.max(a.length, b.length) <= 0.5 || (a.length > 2 && b.length > 2 && a[0] === b[0] && a[a.length - 1] === b[b.length - 1]);

  // What kind of swap is "said" for "expected"? Returns the outcome and the rule it falls under.
  function classify(expected, said) {
    const e = expected, s = said;
    if (lemma(e) && lemma(e) === lemma(s) && !sameStem(e, s)) return { outcome: 'error', kind: 'tense' };
    if (sameStem(e, s)) return { outcome: 'error', kind: s.length < e.length ? 'drop-ending' : 'add-ending' };
    if (SMALL.has(e) && SMALL.has(s)) return { outcome: 'minor', kind: 'small' };
    if (synonyms(e, s)) return { outcome: 'minor', kind: 'synonym' };
    if (!s.includes(' ') && e.length - s.length >= 2 && e[0] === s[0] && isSubsequence(s, e)) return { outcome: 'error', kind: 'syllable' };
    if (lev(e, s) <= 2 && Math.min(e.length, s.length) > 2) return { outcome: 'error', kind: 'look-alike' };
    if (e[0] === s[0]) return { outcome: 'error', kind: 'first-letter' };
    return { outcome: 'error', kind: 'different' };
  }

  // ---------- line the heard words up against the sentence ----------
  function align(R, H) {
    const n = R.length, m = H.length;
    const insCost = h => (FILLERS.has(h) || PUNCT_WORDS.some(p => p.split(' ').includes(h)) ? 0.3 : 1);
    const subCost = (r, h) => (r === h ? 0 : (sameStem(r, h) || (lemma(r) && lemma(r) === lemma(h)) || (SMALL.has(r) && SMALL.has(h)) || synonyms(r, h) || looksClose(r, h)) ? 0.6 : 1.3);
    const D = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = 1; i <= n; i++) D[i][0] = i;
    for (let j = 1; j <= m; j++) D[0][j] = D[0][j - 1] + insCost(H[j - 1]);
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
      D[i][j] = Math.min(D[i - 1][j - 1] + subCost(R[i - 1], H[j - 1]), D[i - 1][j] + 1, D[i][j - 1] + insCost(H[j - 1]));
    const ops = []; let i = n, j = m; const eq = (a, b) => Math.abs(a - b) < 1e-9;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && eq(D[i][j], D[i - 1][j - 1] + subCost(R[i - 1], H[j - 1]))) { ops.push({ t: R[i - 1] === H[j - 1] ? 'same' : 'swap', r: i - 1, h: H[j - 1], hi: j - 1 }); i--; j--; }
      else if (j > 0 && eq(D[i][j], D[i][j - 1] + insCost(H[j - 1]))) { ops.push({ t: 'extra', before: i, h: H[j - 1] }); j--; }
      else { ops.push({ t: 'missing', r: i - 1 }); i--; }
    }
    return ops.reverse();
  }

  // ---------- the scorer ----------
  // ref: the sentence on the card.
  // scripted: [{word, err: 'None'|'Mispronunciation'|'Omission'|'Insertion', score, start, end}] (times in ms)
  // heard: ['words', 'the', 'listener', 'heard'] in order, or null if that listener failed.
  function score(ref, scripted, heard, cfg) {
    const C = Object.assign({}, CFG, cfg || {});
    const raw = String(ref).trim().split(/\s+/).filter(w => key(w));
    const tokens = raw.map((text, i) => {
      const k = key(text), special = /^\d+$/.test(k) || (!!SHORT_FORMS[k] && /\.$/.test(text));
      const startsSentence = i === 0 || /[.!?]["')\]]*$/.test(raw[i - 1]);
      // punct: a pause is fine after this word. stop: a pause is expected (end of a sentence inside the text).
      return { text, key: k, special, units: units(k, special), punct: !special && /[.,;:!?]["')\]]*$/.test(text), stop: !special && /[.!?]["')\]]*$/.test(text), name: /^[A-Z]/.test(text) && !startsSentence && k !== 'i', outcome: 'ok' };
    });
    const findings = [];
    const bare = t => t.text.replace(/[^\w']+$/, '').replace(/^[^\w]+/, '');
    const found = (outcome, kind, t, extra) => findings.push(Object.assign({ outcome, kind, word: t ? bare(t) : '', at: t ? tokens.indexOf(t) : -1 }, extra || {}));

    // 1. what the scripted listener says about each word of the sentence
    const sWords = (scripted || []).filter(w => w.err !== 'Insertion');
    if (sWords.length === tokens.length) sWords.forEach((w, i) => { tokens[i].s = w; });
    else { let x = 0; align(tokens.map(t => t.key), sWords.map(w => key(w.word))).forEach(o => { if (o.t === 'missing') return; if (o.t === 'same') tokens[o.r].s = sWords[x]; x++; }); }

    // 2. line up what the unscripted listener heard
    const R = []; tokens.forEach((t, ti) => t.units.forEach(u => R.push({ w: u, ti })));
    const refWords = new Set(R.map(r => r.w));
    let H = null; const clear = [];
    if (heard && heard.length) {
      H = [];
      heard.forEach(x => {                              // each heard word may carry its own clearness score
        const h = key(x && x.word !== undefined ? x.word : x), sc = x && Number.isFinite(x.score) ? x.score : null; if (!h) return;
        units(SHORT_FORMS[h] && !refWords.has(h) ? SHORT_FORMS[h] : h, false).forEach(u => { H.push(u); clear.push(sc); });
      });
      // "to day" for "today", or "icecream" for "ice cream": the same word, just split differently
      for (let i = 0; i < H.length - 1; i++) if (refWords.has(H[i] + H[i + 1]) && !(refWords.has(H[i]) && refWords.has(H[i + 1]))) { H.splice(i, 2, H[i] + H[i + 1]); clear.splice(i, 1); }
      for (let i = 0; i < R.length - 1; i++) { const x = H.indexOf(R[i].w + R[i + 1].w); if (x >= 0) { H.splice(x, 1, R[i].w, R[i + 1].w); clear.splice(x, 0, clear[x]); } }
      // reading the instructions on the card first is not part of the sentence
      for (const ins of C.instructions) { const w = ins.split(' '); if (w.every((x, i) => H[i] === x) && R.slice(0, w.length).some((r, i) => r.w !== w[i])) { H.splice(0, w.length); clear.splice(0, w.length); } }
    }
    let ops = H ? align(R.map(r => r.w), H) : [];

    // a number or short form read out wrongly ("two zero" for 20, "D R" for Dr.) is one mistake, however many words it took
    if (H) for (let x = 0; x < ops.length; x++) {
      const o = ops[x]; if (o.t !== 'swap' || !tokens[R[o.r].ti].special) continue;
      while (x > 0 && ops[x - 1].t === 'extra') { o.h = ops[x - 1].h + ' ' + o.h; ops.splice(x - 1, 1); x--; }
    }

    // 3. two neighbouring words said the other way round: one error, "changing the word order"
    for (let x = 0; x < ops.length; x++) {
      const a = ops[x], b = ops[x + 1], c = ops[x + 2];
      let pair = null, drop = -1;
      if (b && a.t === 'swap' && b.t === 'swap' && a.h === R[b.r].w && b.h === R[a.r].w) pair = [a.r, b.r];
      else if (c && a.t === 'extra' && b.t === 'same' && c.t === 'missing' && a.h === R[c.r].w) { pair = [b.r, c.r]; drop = x; }
      else if (c && a.t === 'missing' && b.t === 'same' && c.t === 'extra' && c.h === R[a.r].w) { pair = [a.r, b.r]; drop = x + 2; }
      if (!pair) continue;
      const t1 = tokens[R[pair[0]].ti], t2 = tokens[R[pair[1]].ti];
      if (t1 === t2 || t1.units.length > 1 || t2.units.length > 1) continue;
      t1.fixed = t2.fixed = true; t1.outcome = 'error'; t1.kind = 'order'; t1.heard = t2.key + ' ' + t1.key; t2.outcome = 'ok'; t2.joined = true;
      found('error', 'order', t1, { heard: t2.key + ' ' + t1.key, expected: t1.key + ' ' + t2.key });
      if (drop >= 0) ops.splice(drop, 1);
    }

    // 4. decide each word of the sentence
    const evidence = tokens.map(() => []);
    ops.forEach(o => { if (o.t !== 'extra') evidence[R[o.r].ti].push(o); });
    tokens.forEach((t, ti) => {
      if (t.fixed) return;
      const ev = evidence[ti], st = t.s ? t.s.err : null, acc = t.s && t.s.score !== null && t.s.score !== undefined ? t.s.score : null;
      const saidWords = ev.filter(o => o.t !== 'missing').map(o => o.h);
      const same = !!H && ev.length > 0 && ev.every(o => o.t === 'same'), none = !H || !saidWords.length, said = saidWords.join(' ');
      const set = (outcome, kind, extra) => { t.outcome = outcome; t.kind = kind; if (extra && extra.heard) t.heard = extra.heard; if (outcome !== 'ok') found(outcome, kind, t, extra); };
      const swap = gate => {
        const c = classify(t.units.join(' '), said);
        if (gate && !gate(c)) return false;
        set(c.outcome, c.kind, { heard: said }); return true;
      };
      const tip = () => set('tip', SILENT[t.key] ? 'silent' : 'sound', SILENT[t.key] ? { letter: SILENT[t.key] } : null);
      if (t.special) {                                  // numbers and short forms: the scripted listener accepts anything here
        if (!none && !same) return set('error', 'number', { heard: said });
        if (none && st === 'Omission') return set('error', 'skip');
        return;
      }
      if (st === 'Omission') {
        if (same) return;                               // the other listener heard it clearly
        if (none) return set('error', 'skip');
        if (t.name) return set('ok', 'name');
        return swap();
      }
      if (t.name) return;                               // a name said differently is not an error
      if (st === 'Mispronunciation') {
        if (!none && !same) return swap();              // the listener who can't see the card heard another word
        // The same word was heard without the card. If that listener also found it clear, the low score is
        // only an echo of something nearby (a repeat, a filler), not this word.
        const open = ev.filter(o => o.t === 'same' && clear[o.hi] !== null && clear[o.hi] !== undefined).map(o => clear[o.hi]);
        if (open.length && Math.min(...open) >= C.clearAbove) return;
        if (acc !== null && acc < C.unclearBelow) return set('unclear', 'unclear');
        return tip();                                   // understood, but worth practising
      }
      if (!none && !same) {
        if (st === null) return swap();                 // no scripted result for this word: go by what was heard
        // Scripted says the word was fine. Count the swap only when it is a real reading slip, not an accent.
        swap(c => (['drop-ending', 'add-ending', 'tense'].includes(c.kind) && acc !== null && acc < C.endingBelow) ||
                  (c.outcome === 'minor' && acc !== null && acc < C.smallWordBelow));
      }
    });
    // every unread word at the end counts as skipped: say so once
    let tail = tokens.length; while (tail > 0 && tokens[tail - 1].kind === 'skip') tail--;
    const stopped = tokens.length - tail >= 2 && tail > 0 ? tokens.length - tail : 0;
    if (stopped) { tokens.slice(tail).forEach(t => { t.kind = 'stopped'; }); findings.forEach(f => { if (f.kind === 'skip' && f.at >= tail) f.kind = 'stopped'; }); }

    // 5. words that are not in the sentence
    const runs = [];
    ops.forEach(o => { if (o.t !== 'extra') return; const last = runs[runs.length - 1]; if (last && last.before === o.before) last.words.push(o.h); else runs.push({ before: o.before, words: [o.h] }); });
    const extras = [];                                   // for drawing: {beforeToken, text, outcome}
    runs.forEach(run => {
      const next = R[run.before] ? tokens[R[run.before].ti] : null, nextWord = R[run.before] ? R[run.before].w : '';
      const nextOk = !!next && next.outcome !== 'error' && next.outcome !== 'unclear';
      const near = new Set(R.slice(Math.max(0, run.before - 4), run.before + 2).map(r => r.w));
      let words = run.words.slice();
      const beforeToken = R[run.before] ? R[run.before].ti : tokens.length;
      const draw = (text, outcome) => extras.push({ beforeToken, text, outcome });
      // fillers
      const fill = words.filter(w => FILLERS.has(w)); words = words.filter(w => !FILLERS.has(w));
      if (fill.length) { found('note', 'filler', null, { heard: fill.join(', ') }); draw(fill.join(' '), 'note'); }
      // punctuation said aloud
      let joined = ' ' + words.join(' ') + ' ';
      for (const p of PUNCT_WORDS) while (joined.includes(' ' + p + ' ')) { joined = joined.replace(' ' + p + ' ', ' '); found('minor', 'punct', null, { heard: p }); draw(p, 'minor'); }
      words = joined.trim() ? joined.trim().split(/\s+/) : [];
      // sounding a word out letter by letter
      const letters = words.filter(w => w.length === 1 && w !== 'a' && w !== 'i');
      if (letters.length >= 2) { words = words.filter(w => !letters.includes(w)); found('note', 'sounding-out', next, { heard: letters.join('-') }); draw(letters.join('-'), 'note'); }
      // "foot, no, fruit": the learner corrected themselves
      const marked = words.some(w => MARKERS.has(w)) && nextOk; if (marked) words = words.filter(w => !MARKERS.has(w));
      const repeats = [], fixes = [], added = [];
      words.forEach(w => {
        if (near.has(w)) repeats.push(w);
        else if (nextOk && (marked || (!SMALL.has(w) && (sameStem(w, nextWord) || looksClose(w, nextWord))))) fixes.push(w);
        else added.push(w);
      });
      if (repeats.length) { found('note', repeats.length >= 4 ? 'lost-place' : 'repeat', null, { heard: repeats.join(' ') }); draw(repeats.join(' '), 'note'); }
      if (fixes.length) { found('good', 'self-correct', next, { heard: fixes.join(' ') }); draw(fixes.join(' '), 'good'); }
      added.forEach(w => { found('error', 'added', null, { heard: w }); draw(w, 'error'); });
    });

    // 6. pace and phrasing, from the scripted listener's timings
    const read = tokens.map((t, ti) => ({ t, ti })).filter(x => x.t.s && x.t.s.err !== 'Omission' && Number.isFinite(x.t.s.start) && Number.isFinite(x.t.s.end));
    const filled = new Set(extras.map(e => e.beforeToken));
    let midPauses = [], hesitations = [], ranThrough = 0, gaps = 0, wordGaps = 0, skipMs = 0;
    for (let x = 1; x < read.length; x++) {
      const a = read[x - 1], b = read[x], gap = b.t.s.start - a.t.s.end;
      let isFilled = false; for (let k = a.ti; k <= b.ti + 1; k++) if (filled.has(k)) isFilled = true;   // a repeat or filler nearby: that time was not silence
      if (isFilled) continue;
      if (gap >= C.pauseMs.longHesitation) { hesitations.push(b.t); skipMs += gap; continue; }
      if (a.t.stop && gap < C.pauseMs.runThrough) ranThrough++;
      if (a.t.punct) continue;
      gaps++; if (gap >= C.wordByWord.gapMs) wordGaps++;
      if (gap >= C.pauseMs.midPhrase) midPauses.push(a.t);
    }
    hesitations.forEach(t => found('note', 'hesitation', t));
    const wordByWord = gaps >= 4 && wordGaps / gaps >= C.wordByWord.share;
    const enough = read.length >= Math.max(3, Math.ceil(tokens.length / 2));
    const span = read.length ? read[read.length - 1].t.s.end - read[0].t.s.start - skipMs : 0;
    const wpm = enough && span > 0 ? Math.round(read.length / (span / 60000)) : null;
    const P = C.paceWpm;
    let pace = 0, paceNote = '', phrasing = 0; const phrasingNotes = [];
    if (read.length) {
      if (!enough || wpm === null) { pace = 1; phrasing = 1; paceNote = 'too-little'; }
      else {
        pace = wpm < P.tooSlow || wpm > P.tooFast ? 1 : wpm < P.slow || wpm > P.fast ? 2 : 3;
        paceNote = wordByWord ? 'word-by-word' : wpm < P.slow ? 'slow' : wpm > P.fast ? 'fast' : '';
        if (wordByWord) pace = Math.min(pace, wpm < P.slow ? 1 : 2);
        phrasing = 3;
        if (midPauses.length && !wordByWord) phrasingNotes.push({ kind: 'mid-pause', after: midPauses.map(t => t.text) });
        if (midPauses.length) phrasing -= midPauses.length >= 3 ? 2 : 1;
        if (ranThrough) { phrasing -= 1; phrasingNotes.push({ kind: 'run-through' }); }
        phrasing = Math.max(1, phrasing);
      }
    }

    // 7. marks
    const weightOf = f => (f.outcome === 'error' ? (f.kind === 'added' ? C.weight.added : C.weight.error) : f.outcome === 'minor' ? C.weight.minor : f.outcome === 'unclear' ? C.weight.unclear : 0);
    const points = findings.reduce((s, f) => s + weightOf(f), 0);
    const percent = tokens.length ? Math.max(0, Math.round((1 - points / tokens.length) * 100)) : 0;
    let accuracy = 0;
    if (read.length || (H && H.length)) { accuracy = 1; for (const [min, marks] of C.accuracyMarks) if (percent >= min) { accuracy = marks; break; } }
    return {
      marks: { accuracy, pace, phrasing, total: accuracy + pace + phrasing }, percent, points, wpm, paceNote, phrasingNotes,
      tokens: tokens.map(t => ({ text: t.text, outcome: t.outcome, kind: t.kind || '', heard: t.heard || '', joined: !!t.joined })),
      extras, findings, usedHeard: !!H
    };
  }

  return { score, classify, CFG };
});
