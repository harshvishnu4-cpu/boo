// Spoken Delivery Scoring Rules — the scorer behind BOO's Talk mode.
//
// It follows the "Spoken Delivery Scoring Rules" doc step by step:
//   1. gate checks   2. manner (moves, fit, not-allowed language) and grammar, from the words
//   3. intonation and voice, from the sound   4. word and voice match   5. final score and feedback
// Everything here is fixed rules and arithmetic: the same recording and transcript always give the same result.
// Every threshold is in SETTINGS below, so the language expert can tune them after the calibration recordings.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DeliveryRules = factory();
})(this, function () {

  // ---------- settings (all starting values from the doc) ----------
  const SETTINGS = {
    gate: { minSnrDb: 10, minSpeechDb: -50, minVoicedShare: 0.2, minWords: 3, minEnglishShare: 0.7, cap: 4 },   // minSpeechDb: quieter than this (dB below full scale) is too quiet to score
    lowConfidence: 40,                 // a word Azure scored below this can't trigger a not-allowed rule or a grammar error
    contour: { riseSt: 2, fallSt: -2, minTrackedShare: 0.5, quietDb: 12, loudFrameDb: 20 },
    stress: { pitchSt: 2, loudDb: 3, lengthTimes: 1.3, need: 2 },
    pitchVariety: { flatBelowSt: 3, noteBelowSt: 4 },
    pace: { min: 110, max: 170, halfMargin: 20, ignorePauseOverS: 2 },
    midPhrasePause: { seconds: 0.4, perWords: 10 },
    fillers: { countsOver: 5, noteFrom: 3 },             // per 100 words
    longHesitationS: 3,
    fadingDb: 10,
    abrupt: { pitchSt: 3, wpm: 170 },
    recited: { pitchSt: 3, wpm: 190 },
    heat: { louderDb: 6, fasterTimes: 1.2 },
    softenersForIndirect: 2, softenersForDirect: 2,
    sorryTip: 3, overLength: 1.2,
    caps: { mannerUnder: 2, mannerCap: 4, orderCap: 7 },
    bands: [[8, 'Secure'], [5, 'Developing'], [0, 'Beginning']]
  };

  // ---------- word lists ----------
  const SOFTENERS = ['please', 'could', 'would', 'might', 'perhaps', 'maybe', 'possibly', 'just', '(i wonder|i was wondering|wondering)', 'i think', 'it seems', 'a bit'];
  const HEDGES = ['maybe', 'around', 'kind of', 'sort of', 'i think', 'i guess', 'perhaps', 'probably', 'roughly', 'more or less'];
  const APOLOGIES = ['sorry', 'apologies', 'i apologise', 'i apologize', 'i am afraid'];
  const BLUNT = ['you must', 'you need to', 'you have to', 'that is wrong', 'obviously'];
  const POLITE = ['please', '(could|would|can|will|may|might) (you|i|we)', 'would you mind', 'if you (could|would|can|might)', '(i wonder|i was wondering) if'];
  const INFORMAL = ['hey', 'guys', 'yeah', 'yep', 'nope'];
  const FILLERS = ['um', 'umm', 'uh', 'uhh', 'er', 'erm', 'hmm', 'mm'];
  const FILLER_PHRASES = ['you know'];
  const LEAD_INS = new Set('sorry excuse me please kindly okay ok so well now hey hi hello sir madam maam and but then just also first next oh right'.split(' '));
  const COMMANDS = new Set('repeat say tell send give do review check look come go wait stop listen explain show make take get call write read finish fix bring put keep hurry move start try remember speak talk slow answer open close sit stand turn help follow use submit share email reply update complete calm'.split(' '));
  const SUBJECTS = 'you|we|i|they|he|she|it|that|this|there';
  const AUX = 'can|could|would|will|shall|should|may|might|do|does|did|is|are|was|were|have|has|am';
  const WH = 'what|where|when|why|who|how|which';
  const CLAUSE_STARTS = new Set('and but so because if when while although though that which who since unless until or then before after'.split(' '));
  const FUNCTION_WORDS = new Set('a an the of to in on at by for with from and or but so if as is are was were be been am it this that these those i you we they he she me my your our their his her us them do does did have has had not no'.split(' '));
  const NUMBER = 'zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|lakhs|crore|crores|million|[0-9]+';
  // Azure writes Hindi in Roman letters. These common Hindi words are not English words.
  const HINDI = new Set('maaf kijiye dijiye wala wali wale hissa dobara bata batao bataye bataiye mujhe mujhko nahi nahin aaya aayi phir hai hain kabhi kya kyun kyon kaise aur lekin magar mein aap tum yeh woh kuch bahut accha acha theek thik haan abhi kab kahan yahan wahan hoga hogi tha thi raha rahi rahe mera meri mere apna apni liye bhi toh karo karna karke kiya gaya gayi samajh samaj baat kaam zaroor shukriya dhanyavaad namaste bhai sahab saab kripya krupya ka ki ke ko se ho hoon hun kar ek nahi matlab chahiye sakta sakti sakte bol bolo boliye dena lena jaldi dheere thoda zyada'.split(' '));
  const INDIAN_ENGLISH = [['kindly', 'please'], ['do the needful', 'please do what is needed'], ['prepone', 'move it earlier'], ['revert back', 'reply'], ['out of station', 'out of town'], ['pass out from', 'graduate from'], ['today morning', 'this morning'], ['good name', 'name']];
  const NOT_ALLOWED = [
    { phrase: 'calm down', why: 'it sounds dismissive' }, { phrase: 'you are wrong', why: 'it sounds dismissive' },
    { phrase: 'as i already said', why: 'it sounds dismissive' }, { phrase: 'in your culture', why: 'it assumes things about a culture' },
    { phrase: 'you people', why: 'it assumes things about a culture' }
  ];
  const LEADING = ['do not you think', 'would not you agree', 'is not it true', 'do you not think'];
  const CONTRACTIONS = { "can't": 'can not', cannot: 'can not', "won't": 'will not', "shan't": 'shall not', "i'm": 'i am', "let's": 'let us', "it's": 'it is', "that's": 'that is', "what's": 'what is', "there's": 'there is', "he's": 'he is', "she's": 'she is', "who's": 'who is', "where's": 'where is', "how's": 'how is', "here's": 'here is', "ma'am": 'maam' };
  // Grammar: each rule has one exact correction (no correction, no error).
  const PP = { went: 'gone', ate: 'eaten', saw: 'seen', did: 'done', came: 'come', took: 'taken', wrote: 'written', spoke: 'spoken', gave: 'given', drank: 'drunk', broke: 'broken', forgot: 'forgotten', chose: 'chosen', began: 'begun' };
  const BASE = { went: 'go', saw: 'see', came: 'come', took: 'take', wrote: 'write', spoke: 'speak', gave: 'give', ate: 'eat', said: 'say', told: 'tell', got: 'get', made: 'make', knew: 'know', thought: 'think', goes: 'go', has: 'have', does: 'do', likes: 'like', wants: 'want', needs: 'need', knows: 'know', works: 'work', says: 'say', makes: 'make', comes: 'come', takes: 'take', thinks: 'think', lives: 'live' };
  const UNCOUNTABLE = { childs: 'children', mans: 'men', womans: 'women', peoples: 'people', informations: 'information', advices: 'advice', furnitures: 'furniture', equipments: 'equipment', feedbacks: 'feedback', softwares: 'software', homeworks: 'homework', knowledges: 'knowledge', staffs: 'staff', luggages: 'luggage', sheeps: 'sheep', foots: 'feet', tooths: 'teeth' };
  const VERB_S = 'go|do|have|want|need|like|know|work|say|make|come|take|think|live|give|get|see|feel|look|speak|write|send|tell';
  const GRAMMAR = [
    { re: `(?<!(?:${AUX}|to|let|make|makes|made|help|helps|and|or) )(?:he|she|it) (${VERB_S}) `, fix: m => m[0].trim().replace(/ (\w+)$/, (_, v) => ' ' + ({ go: 'goes', do: 'does', have: 'has' }[v] || v + 's')), kind: 'verb' },
    { re: '(?:they|we|you) was ', fix: m => m[0].trim().replace('was', 'were'), kind: 'verb' },
    { re: '(?<!(?:if|wish) )(?:i|he|she|it) were ', fix: m => m[0].trim().replace('were', 'was'), kind: 'verb' },
    { re: `(?:have|has|had) (${Object.keys(PP).join('|')}) `, fix: m => m[0].trim().replace(m[1], PP[m[1]]), kind: 'verb' },
    { re: `(?:did|does|do) not (${Object.keys(BASE).join('|')}) `, fix: m => m[0].trim().replace(m[1], BASE[m[1]]), kind: 'verb' },
    { re: '(?:he|she|it) do not ', fix: m => m[0].trim().replace('do not', 'does not'), kind: 'verb' },
    { re: 'i am agree ', fix: () => 'i agree', kind: 'verb' },
    { re: '(?:must|can|could|should|will|would|may|might) to ', fix: m => m[0].trim().replace(' to', ''), kind: 'verb' },
    { re: `(${Object.keys(UNCOUNTABLE).join('|')}) `, fix: m => UNCOUNTABLE[m[1]], kind: 'noun' },
    { re: 'one of (?:my|the|our|his|her|their) (friend|colleague|teacher|student|manager|client|customer|reason|problem) ', fix: m => m[0].trim() + 's', kind: 'noun' },
    { re: 'discuss(?:ed|ing|es)? about ', fix: m => m[0].trim().replace(' about', ''), kind: 'small word' },
    { re: 'listen(?:ed|ing|s)? (it|him|her|me|them|this|that|you) ', fix: m => m[0].trim().replace(/ (\w+)$/, ' to $1'), kind: 'small word' },
    { re: 'explain(?:ed|ing|s)? (me|him|her|us|them) ', fix: m => m[0].trim().replace(/ (\w+)$/, ' to $1'), kind: 'small word' },
    { re: 'married with ', fix: () => 'married to', kind: 'small word' },
    { re: 'cope up with ', fix: () => 'cope with', kind: 'small word' },
    { re: `^ (${WH}) (you|he|she|they|we|it) (are|is|was|were|do|does|did|will|can|have|has) `, fix: m => `${m[1]} ${m[3]} ${m[2]}`, kind: 'word order', sentenceStart: true },
    { re: '(?:do not|did not|does not|can not|will not|never|have not) (?:[^ ]+ ){0,3}(nothing|nobody|nowhere) ', fix: m => m[0].trim().replace(m[1], { nothing: 'anything', nobody: 'anybody', nowhere: 'anywhere' }[m[1]]), kind: 'double negative' },
    { re: 'i am (boring|interesting|exciting|tiring|confusing) (?!(?:you|him|her|them|people|the|a|my) )', fix: m => 'i am ' + { boring: 'bored', interesting: 'interested', exciting: 'excited', tiring: 'tired', confusing: 'confused' }[m[1]], kind: 'word choice' },
    { re: 'more (better|easier|faster|bigger|smaller|worse|cheaper) ', fix: m => m[1], kind: 'word choice' }
  ];

  // ---------- small helpers ----------
  const median = a => { if (!a.length) return NaN; const s = Array.from(a).sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const pct = (a, p) => { if (!a.length) return NaN; const s = Array.from(a).sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))]; };
  const round = (v, d = 1) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);
  const key = w => String(w).toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9'ऀ-ॿ]/g, '').replace(/^'+|'+$/g, '');
  const expand = k => CONTRACTIONS[k] ? CONTRACTIONS[k].split(' ') : /n't$/.test(k) ? [k.slice(0, -3), 'not'] : /'(re|ve|ll|d)$/.test(k) ? [k.replace(/'(re|ve|ll|d)$/, ''), { re: 'are', ve: 'have', ll: 'will', d: 'would' }[k.match(/'(re|ve|ll|d)$/)[1]]] : [k];
  const syllables = w => Math.max(1, (w.replace(/e$/, '').match(/[aeiouy]+/g) || []).length);
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const quote = s => '“' + s + '”';

  // Words that sound the same. The speech engine often writes one for the other ("you spoke to fast"),
  // so a phrase with one of them also matches the other.
  const SOUND_ALIKE = { too: 'to|two', to: 'too', two: 'to|too', for: 'four', four: 'for', hear: 'here', here: 'hear', know: 'no', right: 'write', by: 'buy|bye', there: 'their', their: 'there', our: 'hour|are|r', week: 'weak', whether: 'weather', would: 'wood', wait: 'weight' };

  // A setter's phrase -> a matcher. Plain words must appear together and in order.
  //   (could|would) you   either word        *   up to four words in between        #   a number        (really)?   optional
  function compile(phrase) {
    let p = String(phrase).toLowerCase().replace(/[‘’]/g, "'").replace(/…|\.\.\./g, ' ').replace(/[^a-z0-9'()|?*# ]/g, ' ');
    p = p.split(/\s+/).filter(Boolean).map(tok => tok.replace(/[a-z0-9']+/g, w => expand(w).join(' '))).join(' ');
    let out = '';
    p.replace(/\(|\)\?|\)|\||\*|#|[a-z0-9']+/g, a => {
      out += a === '(' ? '(?:' : a === ')?' ? ')?' : a === ')' ? ')' : a === '|' ? '|' : a === '*' ? '(?:[^ ]+ ){0,4}' : a === '#' ? `(?:(?:${NUMBER}) )+` : (SOUND_ALIKE[a] ? '(?:' + a + '|' + SOUND_ALIKE[a] + ')' : a.replace(/'/g, "\\'")) + ' ';
      return a;
    });
    return new RegExp('(?<= )' + out, 'g');
  }

  // ---------- transcript: Azure's result -> words with times, punctuation and sentences ----------
  // segments: the JSON Azure returns for each stretch of speech (NBest[0] with Display, Lexical and Words).
  function fromAzure(segments) {
    const words = [];
    (segments || []).forEach((g, si) => {
      const nb = g && g.NBest && g.NBest[0]; if (!nb || !nb.Words) return;
      const first = words.length;
      nb.Words.forEach(w => { const k = key(w.Word); if (k) words.push({ w: k, start: w.Offset / 1e7, end: (w.Offset + w.Duration) / 1e7, conf: w.PronunciationAssessment && Number.isFinite(w.PronunciationAssessment.AccuracyScore) ? w.PronunciationAssessment.AccuracyScore : null, punct: '', cap: false, seg: si }); });
      // copy the punctuation and capital letters from the display text onto the timed words
      const toks = String(nb.Display || '').split(/\s+/).filter(Boolean).map(t => ({ k: key(t), punct: (t.match(/[.,?!;:]+$/) || [''])[0].slice(-1), cap: /^[^a-z]*[A-Z]/.test(t) }));
      let i = first;
      for (let t = 0; t < toks.length && i < words.length; t++) {
        const same = (tok, wd) => tok.k === wd.w || expand(tok.k).join(' ') === wd.w || expand(tok.k)[0] === wd.w;
        if (same(toks[t], words[i])) {
          const span = expand(toks[t].k).length > 1 && toks[t].k !== words[i].w && words[i + 1] && expand(toks[t].k)[1] === words[i + 1].w ? 2 : 1;
          words[i].cap = toks[t].cap; i += span; words[i - 1].punct = toks[t].punct; continue;
        }
        // numbers, currency and the like are written differently: find where the two line up again
        let found = null;
        for (let dj = 1; dj <= 3 && !found; dj++) for (let di = 1; di <= 6 && !found; di++) if (toks[t + dj] && words[i + di] && same(toks[t + dj], words[i + di])) found = [di, dj];
        if (!found) { if (t === toks.length - 1) { words[words.length - 1].punct = toks[t].punct; i = words.length; } else { words[i].punct = toks[t].punct; i++; } continue; }
        words[i + found[0] - 1].punct = toks[t + found[1] - 1].punct; i += found[0]; t += found[1] - 1;
      }
      if (words.length > first && !/[.?!]/.test(words[words.length - 1].punct)) words[words.length - 1].punct = '.';
    });
    return { words, display: (segments || []).map(g => g && g.NBest && g.NBest[0] ? g.NBest[0].Display : '').filter(Boolean).join(' ') };
  }

  // ---------- the scorer ----------
  // setup:  the task setup the question setter filled in (see tasks.js).
  // spoken: { words, display } from fromAzure().
  // voice:  the tracks from voice.js ({ hop, st, db }), or null when there is no audio.
  function score(setup, spoken, voice, settings) {
    const C = Object.assign({}, SETTINGS, settings || {});
    const words = spoken.words || [], log = [];
    const isFiller = w => FILLERS.includes(w.w);
    const said = words.filter(w => !isFiller(w));
    const result = { task_id: setup.id, setup_version: setup.version || 1, gate: { passed: true, failed_check: null }, transcript: spoken.display || words.map(w => w.w).join(' ') };
    const finish = (scoreValue, extra) => Object.assign(result, { score: scoreValue, band: scoreValue === null ? null : C.bands.find(b => scoreValue >= b[0])[1], log }, extra);
    const gateFail = (check, scoreValue, text) => { result.gate = { passed: false, failed_check: check }; return finish(scoreValue, { caps_applied: [], feedback: { did_well: [], work_on: [{ part: 'gate', text }], tips: [], next_step: text } }); };

    // ----- voice measurements used everywhere -----
    const V = voice && voice.st ? voice : null;
    const frames = (a, b) => V ? [Math.max(0, Math.round(a / V.hop)), Math.min(V.st.length, Math.round(b / V.hop))] : [0, 0];
    const pitchIn = (a, b) => { const [x, y] = frames(a, b), out = []; for (let i = x; i < y; i++) if (!Number.isNaN(V.st[i])) out.push(V.st[i]); return out; };
    const loudIn = (a, b) => { const [x, y] = frames(a, b); return Array.from(V.db.slice(x, y)); };
    const energyDb = vals => vals.length ? 10 * Math.log10(vals.reduce((s, d) => s + 10 ** (d / 10), 0) / vals.length) : NaN;
    const speechPitch = V ? words.flatMap(w => pitchIn(w.start, w.end)) : [];
    const pitchRange = speechPitch.length >= 10 ? pct(speechPitch, 0.9) - pct(speechPitch, 0.1) : null;
    let snr = null, voicedShare = null, level = null;
    if (V && words.length) {
      const inWord = new Uint8Array(V.db.length); words.forEach(w => { const [x, y] = frames(w.start, w.end); for (let i = x; i < y; i++) inWord[i] = 1; });
      const speech = [], rest = []; for (let i = 0; i < V.db.length; i++) (inWord[i] ? speech : rest).push(V.db[i]);
      const noise = Math.max(-90, rest.length >= 20 ? median(rest) : pct(Array.from(V.db), 0.05));
      snr = energyDb(speech) - noise;
      // of the loud part of the speech (vowels, not the gaps between sounds), how much has a pitch reading
      const top = pct(speech, 0.9); let loud = 0, pitched = 0;
      for (let i = 0; i < V.db.length; i++) if (inWord[i] && V.db[i] >= top - C.contour.loudFrameDb) { loud++; if (!Number.isNaN(V.st[i])) pitched++; }
      voicedShare = loud ? pitched / loud : 0; level = top;
      log.push({ check: 'recording', snr_db: round(snr), speech_db: round(top), voiced_share: round(voicedShare, 2), base_hz: round(V.baseHz, 0) });
    }

    // ----- 1. gate checks, in order -----
    if (V && words.length && (snr < C.gate.minSnrDb || level < C.gate.minSpeechDb || voicedShare < C.gate.minVoicedShare)) return gateFail('poor_recording', null, "We couldn't hear you clearly. Please record again somewhere quieter.");
    if (said.length < C.gate.minWords) return gateFail('no_answer', 0, 'No answer was heard.');
    {
      const counted = said.filter((w, i) => !/^[0-9]+$/.test(w.w) && !new RegExp(`^(?:${NUMBER})$`).test(w.w) && !(w.cap && w.w !== 'i' && words.indexOf(w) > 0 && !/[.?!]/.test(words[words.indexOf(w) - 1].punct)));
      const english = counted.filter(w => !HINDI.has(w.w) && !/[ऀ-ॿ]/.test(w.w)).length, share = counted.length ? english / counted.length : 1;
      log.push({ check: 'english', share: round(share, 2) });
      if (share < C.gate.minEnglishShare) return gateFail('not_english', 0, 'Answer in English.');
    }

    // ----- sentences and the search text -----
    const sentences = []; { let a = 0; words.forEach((w, i) => { if (/[.?!]/.test(w.punct) || i === words.length - 1) { sentences.push({ a, b: i, end: w.punct === '?' ? '?' : '.', start: words[a].start, stop: w.end }); a = i + 1; } }); }
    const sentenceOf = wi => sentences.findIndex(s => wi >= s.a && wi <= s.b);
    const toks = []; words.forEach((w, wi) => expand(w.w).forEach(t => toks.push({ t, wi })));
    const offsets = []; let text = ' '; toks.forEach(t => { offsets.push(text.length); text += t.t + ' '; });
    const tokAt = off => { let lo = 0, hi = offsets.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (offsets[m] <= off) lo = m; else hi = m - 1; } return lo; };
    // every place a phrase is said: [{ a, b }] as word indexes
    const firstWord = s => { let i = s.a; while (i < s.b && LEAD_INS.has(words[i].w)) i++; return i; };
    const find = phrase => { const atStart = typeof phrase === 'string' && phrase.trim()[0] === '^', re = phrase instanceof RegExp ? phrase : compile(phrase), out = []; let m; re.lastIndex = 0;
      while ((m = re.exec(text))) { if (!m[0].length) { re.lastIndex++; continue; } out.push({ a: toks[tokAt(m.index)].wi, b: toks[tokAt(m.index + m[0].length - 2)].wi, m }); }
      return atStart ? out.filter(h => { const s = sentences[sentenceOf(h.a)]; return h.a === s.a || h.a === firstWord(s); }) : out; };
    const findAny = phrases => phrases.flatMap(p => find(p)).sort((x, y) => x.a - y.a);
    const sure = h => words.slice(h.a, h.b + 1).every(w => w.conf === null || w.conf >= C.lowConfidence);
    const sayWords = (a, b) => words.slice(a, b + 1).map(w => w.w).join(' ');
    const wordCount = said.length;

    // ----- pace, pauses, fillers (needed by several checks) -----
    const speedOf = (a, b) => {                       // words a minute between two word indexes, leaving out pauses over 2 s
      let time = words[b].end - words[a].start, n = 0;
      for (let i = a; i <= b; i++) { if (!isFiller(words[i])) n++; if (i > a) { const gap = words[i].start - words[i - 1].end; if (gap > C.pace.ignorePauseOverS) time -= gap; } }
      return time > 0 ? n / (time / 60) : 0;
    };
    const wpm = speedOf(0, words.length - 1);
    const pauses = [], hesitations = [];
    for (let i = 1; i < words.length; i++) {
      const gap = words[i].start - words[i - 1].end;
      if (gap >= C.longHesitationS) hesitations.push({ time_s: round(words[i - 1].end), seconds: round(gap), i: i - 1 });
      else if (gap >= C.midPhrasePause.seconds && !words[i - 1].punct && !CLAUSE_STARTS.has(words[i].w) && !isFiller(words[i]) && !isFiller(words[i - 1])) pauses.push({ time_s: round(words[i - 1].end), after: words[i - 1].w, seconds: round(gap, 2), i: i - 1 });
    }
    const fillerCount = words.filter(isFiller).length + findAny(FILLER_PHRASES).length + words.filter((w, i) => w.w === 'like' && i > 0 && words[i - 1].punct === ',' && w.punct === ',').length;
    const fillersPer100 = Math.round(100 * fillerCount / Math.max(1, words.length));

    // ----- 2a. required moves -----
    const moves = (setup.moves || []).map(mv => {
      const hits = findAny(mv.accept || []), part = findAny(mv.partly || []);
      const need = mv.count || 1, distinct = hits.filter((h, i) => !hits.slice(0, i).some(o => h.a <= o.b && h.b >= o.a)).slice(mv.skip || 0);
      let status = distinct.length >= need ? 'met' : (distinct.length || (part.length && !mv.skip)) ? 'partly' : 'missing';
      const ev = distinct[0] || part[0] || null;
      return { id: mv.id, name: mv.name, marks: mv.marks || 1, status, at: ev, evidence: ev ? sayWords(ev.a, ev.b) : '', setup: mv };
    });
    const byId = id => moves.find(m => m.id === id);
    let wrongOrder = false;
    moves.forEach(m => (m.setup.before || []).forEach(id => { const later = byId(id);
      if (m.at && later && later.at && later.at.a < m.at.a && m.status !== 'missing') { m.status = 'wrong_order'; m.after = later.id; wrongOrder = true; } }));
    // a validation or reflective phrase said flat and fast sounds recited: the move becomes Partly met
    if (V) moves.forEach(m => {
      if (!m.setup.recited || m.status !== 'met' || !m.at) return;
      const s = sentences[sentenceOf(m.at.a)], a = Math.min(m.at.a, s.a), b = Math.max(m.at.b, Math.min(s.b, m.at.a + 3));
      const p = pitchIn(words[a].start, words[b].end), range = p.length >= 5 ? pct(p, 0.9) - pct(p, 0.1) : null, speed = speedOf(a, b);
      log.push({ check: 'recited_phrase', move: m.id, pitch_range_st: round(range), wpm: round(speed, 0) });
      if (range !== null && range < C.recited.pitchSt && speed > C.recited.wpm) { m.status = 'partly'; m.recited = true; }
    });
    const earned = moves.reduce((s, m) => s + m.marks * (m.status === 'met' ? 1 : m.status === 'missing' ? 0 : 0.5), 0);
    const possible = moves.reduce((s, m) => s + m.marks, 0) || 1;
    const offTask = moves.length > 0 && moves.every(m => m.status === 'missing');

    // ----- 2b. not-allowed language (always counts; one fit mark per distinct phrase) -----
    const fitFailures = [], banned = [];
    const notAllowed = NOT_ALLOWED.concat((setup.leading ? LEADING.map(p => ({ phrase: p, why: 'it is a leading question' })) : []), (setup.notAllowed || []).map(n => typeof n === 'string' ? { phrase: n, why: 'it does not fit this task' } : n));
    notAllowed.forEach(n => {
      let hs = find(n.phrase).filter(sure);
      if (n.where === 'start') hs = hs.filter(h => sentenceOf(h.a) === 0);                               // only when the reply opens with it
      if (n.where === 'alone') hs = hs.filter(h => said.length - (h.b - h.a + 1) <= 1);                  // only when it is the whole reply
      if (n.after) { const m = byId(n.after), si = m && m.at ? sentenceOf(m.at.b) : -1;                  // only straight after that move
        hs = hs.filter(h => si >= 0 && h.a > m.at.b && (sentenceOf(h.a) === si || (sentenceOf(h.a) === si + 1 && h.a === firstWord(sentences[si + 1])))); }
      const h = hs[0]; if (h && !banned.some(x => x.at.a <= h.b && x.at.b >= h.a)) banned.push({ phrase: n.phrase, why: n.why, at: h, said: sayWords(h.a, h.b) }); });
    if (said.length === 1 && /^(what|huh)$/.test(said[0].w)) banned.push({ phrase: said[0].w, why: 'on its own it sounds abrupt', at: { a: 0, b: 0 }, said: said[0].w });
    sentences.forEach(s => { if (words[s.a].w === 'listen' && (words[s.a].punct || s.a === s.b || (words[s.a + 1] && words[s.a + 1].w !== 'to')) && !banned.some(x => x.at.a === s.a)) banned.push({ phrase: 'listen', why: 'it sounds dismissive', at: { a: s.a, b: s.a }, said: 'listen' }); });
    banned.forEach(b => fitFailures.push({ check: 'not_allowed', phrase: b.said, why: b.why, time_s: round(words[b.at.a].start), at: [b.at.a, b.at.b] }));
    const isBanned = s => banned.some(x => x.at.a <= s.b && x.at.b >= s.a);

    // ----- 2c. fit checks: politeness, directness, firmness, register -----
    const inSentence = (s, phrases) => findAny(phrases).filter(h => h.a >= s.a && h.b <= s.b);
    const commands = sentences.filter(s => {            // a bare command to the listener: "Repeat it", "Send it"
      let i = s.a; while (i < s.b && LEAD_INS.has(words[i].w)) i++;
      const w = words[i].w, next = words[i + 1] && i < s.b ? words[i + 1].w : '';
      if (!COMMANDS.has(w) || (w === 'do' && new RegExp(`^(?:${SUBJECTS})$`).test(next)) || s.end === '?' && new RegExp(`^(?:${AUX})$`).test(w)) return false;
      return !inSentence(s, POLITE).length && !isBanned(s);
    });
    const bluntHits = findAny(BLUNT).filter(h => !banned.some(x => x.at.a <= h.b && x.at.b >= h.a));
    const noOnly = said.length === 1 && said[0].w === 'no';
    const softeners = findAny(SOFTENERS).filter((h, i, all) => !all.slice(0, i).some(o => o.a === h.a));
    const target = setup.directness || 'neutral';
    const firstCommand = commands[0] ? sayWords(commands[0].a, commands[0].b) : '';
    if (target === 'neutral' && commands.length) fitFailures.push({ check: 'politeness', phrase: firstCommand, time_s: round(commands[0].start), at: [commands[0].a, commands[0].b] });
    if (target === 'indirect' && (softeners.length < C.softenersForIndirect || commands.length || bluntHits.length || noOnly))
      fitFailures.push({ check: 'directness_indirect', phrase: firstCommand || (bluntHits[0] ? sayWords(bluntHits[0].a, bluntHits[0].b) : ''), softeners: softeners.length, time_s: commands[0] ? round(commands[0].start) : bluntHits[0] ? round(words[bluntHits[0].a].start) : undefined, at: commands[0] ? [commands[0].a, commands[0].b] : bluntHits[0] ? [bluntHits[0].a, bluntHits[0].b] : null });
    if (target === 'direct') { const heavy = sentences.find(s => softeners.filter(h => h.a >= s.a && h.a <= s.b).length > C.softenersForDirect);
      if (heavy) fitFailures.push({ check: 'directness_direct', phrase: sayWords(heavy.a, heavy.b), time_s: round(heavy.start), at: [heavy.a, heavy.b] }); }
    if (target !== 'indirect' && (bluntHits.length || noOnly) && !(target === 'neutral' && commands.length))
      if (target === 'neutral') fitFailures.push({ check: 'politeness', phrase: noOnly ? 'no' : sayWords(bluntHits[0].a, bluntHits[0].b), time_s: round(noOnly ? words[0].start : words[bluntHits[0].a].start), at: noOnly ? [0, words.length - 1] : [bluntHits[0].a, bluntHits[0].b] });
    const firmMoves = moves.filter(m => m.setup.firm && m.at);
    if (setup.firmness === 'firm') firmMoves.some(m => {   // the key statement must have no hedge and no apology before it
      const s = sentences[sentenceOf(m.at.a)], hedge = inSentence(s, HEDGES)[0];
      const prev = sentences[sentenceOf(m.at.a) - 1], apology = findAny(APOLOGIES).find(h => (h.a >= s.a && h.b < m.at.a) || (prev && h.a >= prev.a && h.b <= prev.b && prev.b - prev.a <= 2));
      if (!hedge && !apology) return false;
      fitFailures.push({ check: 'firmness', phrase: [apology && sayWords(apology.a, apology.b), hedge && sayWords(hedge.a, hedge.b)].filter(Boolean).join(', '), time_s: round(s.start), at: hedge ? [hedge.a, hedge.b] : [apology.a, apology.b] }); return true; });
    if (setup.register === 'formal') { const h = findAny(INFORMAL)[0]; if (h) fitFailures.push({ check: 'register', phrase: sayWords(h.a, h.b), time_s: round(words[h.a].start), at: [h.a, h.b] }); }

    // ----- 4. words and voice don't match (each costs one fit mark) -----
    let abrupt = false, heat = false;
    if (V && pitchRange !== null && target !== 'direct' && pitchRange < C.abrupt.pitchSt && wpm > C.abrupt.wpm) { abrupt = true; fitFailures.push({ check: 'abrupt_delivery', pitch_range_st: round(pitchRange), wpm: round(wpm, 0) }); }
    if (V && setup.heat && sentences.length >= 2) {
      const f = sentences[0], l = sentences[sentences.length - 1];
      const louder = energyDb(loudIn(l.start, l.stop)) - energyDb(loudIn(f.start, f.stop)), faster = speedOf(l.a, l.b) / Math.max(1, speedOf(f.a, f.b));
      log.push({ check: 'rising_heat', louder_db: round(louder), faster_times: round(faster, 2) });
      if (louder >= C.heat.louderDb && faster >= C.heat.fasterTimes) { heat = true; fitFailures.push({ check: 'rising_heat', louder_db: round(louder), faster_times: round(faster, 2), time_s: round(l.start) }); }
    }
    const fit = Math.max(0, 2 - fitFailures.length);
    const manner = offTask ? 0 : earned / possible * 3 + fit;

    // ----- 3. intonation and voice -----
    // The direction of the last pitch movement of a sentence: rise (+2 st or more), fall (-2 st or less) or level.
    const contourOf = s => {
      // can the pitch be trusted here? share of the sentence's loud frames that have a pitch reading
      const all = words.slice(s.a, s.b + 1).flatMap(w => { const [x, y] = frames(w.start, w.end), out = []; for (let i = x; i < y; i++) out.push(i); return out; });
      const top = pct(all.map(i => V.db[i]), 0.9), loud = all.filter(i => V.db[i] >= top - C.contour.loudFrameDb);
      const tracked = loud.length ? loud.filter(i => !Number.isNaN(V.st[i])).length / loud.length : 0;
      // the stretch to read: from the word before the last one (at least 0.45 s), to just past the last word
      let a = Math.max(s.a, s.b - 1); while (a > s.a && words[s.b].end - words[a].start < 0.45) a--;
      const stop = Math.min(words[s.b].end + 0.08, s.b + 1 < words.length ? words[s.b + 1].start : Infinity);
      const [x, y] = frames(words[a].start, stop), floor = pct(loudIn(words[s.b].start, words[s.b].end), 0.9) - C.contour.quietDb;
      let runs = [], run = null;
      for (let i = x; i < y; i++) {
        if (Number.isNaN(V.st[i]) || V.db[i] < floor) continue;
        if (!run || i - run[run.length - 1].i > 3 || Math.abs(V.st[i] - run[run.length - 1].v) > 2) runs.push(run = []);
        run.push({ i, v: V.st[i] });
      }
      runs = runs.filter(r => r.length >= 3);                                                  // one or two stray readings are not a tone
      const pts = [];                                                                          // the middle pitch of every 50 ms
      runs.forEach(r => { for (let k = 0; k < r.length; k += 5) { const part = r.slice(k, r.length - k < 8 ? r.length : k + 5); pts.push({ t: part[0].i * V.hop, v: median(part.map(p => p.v)) }); if (part.length > 5) break; } });
      if (tracked < C.contour.minTrackedShare || pts.length < 3) return { tracked: round(tracked, 2), measured: null };
      const end = pts[pts.length - 1].v, slack = C.contour.riseSt - 0.01; let lo = end, hi = end, at = pts[pts.length - 1].t;
      for (let i = pts.length - 2, min = end; i >= 0 && pts[i].v <= min + slack; i--) if (pts[i].v < min) { min = pts[i].v; lo = min; }
      for (let i = pts.length - 2, max = end; i >= 0 && pts[i].v >= max - slack; i--) if (pts[i].v > max) { max = pts[i].v; hi = max; }
      const change = Math.abs(end - lo) >= Math.abs(end - hi) ? end - lo : end - hi;
      for (const p of pts) if (p.v === (change >= 0 ? lo : hi)) { at = p.t; }
      return { tracked: round(tracked, 2), change_st: round(change), measured: change >= C.contour.riseSt ? 'rise' : change <= C.contour.fallSt ? 'fall' : 'level', time_s: round(at) };
    };
    const startsWith = (s, re) => { let i = s.a; while (i < s.b && LEAD_INS.has(words[i].w)) i++; return new RegExp('^(?:' + re + ') ').test(words.slice(i, s.b + 1).flatMap(w => expand(w.w)).join(' ') + ' '); };
    const typeOf = (s, si) => {
      if (firmMoves.some(m => sentenceOf(m.at.a) === si)) return ['fall', 'your key statement'];
      if (startsWith(s, 'what if|how about|maybe|perhaps') || inSentence(s, ['(i wonder|i was wondering) if', 'would you mind']).length) return ['rise', 'your suggestion'];
      if (startsWith(s, `(?:${WH})`)) return ['either', 'your question'];
      if (startsWith(s, `(?:${AUX}) (?:${SUBJECTS}|not)`) && (s.end === '?' || !startsWith(s, 'do (?:it|that|this)'))) return ['rise', 'your question'];   // "Do it." is an order, not a question
      if (s.end === '?') return ['rise', 'your question'];
      return [null, ''];
    };
    const contours = [];
    if (V) {
      if ((setup.contours || []).length) setup.contours.forEach(k => {
        const m = (k.moves || []).map(byId).find(x => x && x.at); if (!m) return;
        const si = sentenceOf(m.at.a); if (!contours.some(c => c.sentence === si + 1)) contours.push(Object.assign({ sentence: si + 1, name: k.name || 'your key sentence', expected: k.expect }, contourOf(sentences[si])));
      });
      else sentences.forEach((s, si) => { const [expected, name] = typeOf(s, si); if (expected) contours.push(Object.assign({ sentence: si + 1, name, expected }, contourOf(s))); });
    }
    contours.forEach(c => { c.pass = c.measured === null ? null : c.expected === 'either' ? c.measured !== 'level' : c.measured === c.expected; });
    const scoredContours = contours.filter(c => c.pass !== null);

    // A key word is stressed when it meets 2 of 3: higher pitch, louder, longer than usual.
    const speechSeconds = said.reduce((s, w) => s + (w.end - w.start), 0), perSyllable = speechSeconds / Math.max(1, said.reduce((s, w) => s + syllables(w.w), 0));
    const stressOf = (a, b) => {
      const near = []; for (let i = a - 1, n = 0; i >= 0 && n < 2; i--, n++) near.push(words[i]); for (let i = b + 1, n = 0; i < words.length && n < 2; i++, n++) near.push(words[i]);
      const peak = pct(pitchIn(words[a].start, words[b].end), 0.9), around = median(near.map(w => median(pitchIn(w.start, w.end))).filter(Number.isFinite));
      const loud = pct(loudIn(words[a].start, words[b].end), 0.9), loudAround = median(near.map(w => pct(loudIn(w.start, w.end), 0.9)).filter(Number.isFinite));
      const length = (words[b].end - words[a].start) / words.slice(a, b + 1).reduce((s, w) => s + syllables(w.w), 0) / perSyllable;
      const tests = [Number.isFinite(peak - around) && peak - around >= C.stress.pitchSt, Number.isFinite(loud - loudAround) && loud - loudAround >= C.stress.loudDb, length >= C.stress.lengthTimes];
      return { pitch_st: round(peak - around), louder_db: round(loud - loudAround), length_times: round(length, 2), stressed: tests.filter(Boolean).length >= C.stress.need };
    };
    const keyWords = [];
    if (V) (setup.keyWords || []).forEach(k => {
      const want = !(k && k.stress === false), options = [].concat(k && k.word !== undefined ? k.word : k);
      for (const o of options) { const all = find(o).map(h => Object.assign({ at: h }, stressOf(h.a, h.b))); if (!all.length) continue;
        const pick = all.find(m => m.stressed) || all[0];
        keyWords.push(Object.assign({ word: o, want, time_s: round(words[pick.at.a].start), ok: pick.stressed === want }, pick)); break; } });

    const tracked = V && pitchRange !== null;
    const varietyOk = !tracked || pitchRange >= (setup.minPitchRange || C.pitchVariety.flatBelowSt);
    const varietyMark = varietyOk || abrupt ? 1 : 0;             // a flat, fast reply already lost a mark under Manner
    const contourMark = !tracked ? 1 : scoredContours.length ? scoredContours.filter(c => c.pass).length / scoredContours.length : contours.length ? 1 : varietyMark;
    const stressMark = !tracked ? 1 : keyWords.length ? keyWords.filter(k => k.ok).length / keyWords.length : varietyMark;
    const voiceMarks = contourMark + stressMark + varietyMark;
    log.push({ check: 'pitch_variety', pitch_range_st: round(pitchRange) });

    // ----- fluency -----
    const band = setup.pace || { min: C.pace.min, max: C.pace.max };
    const lo = band.min || 0, hi = band.max || 999;
    const paceMark = wpm >= lo && wpm <= hi ? 0.5 : wpm >= lo - C.pace.halfMargin && wpm <= hi + C.pace.halfMargin ? 0.25 : 0;
    const pausesOk = pauses.length <= wordCount / C.midPhrasePause.perWords, fillersOk = fillersPer100 <= C.fillers.countsOver;
    const fluency = paceMark + (pausesOk && fillersOk ? 0.5 : pausesOk || fillersOk ? 0.25 : 0);
    log.push({ check: 'pace', wpm: round(wpm, 0), target: `${lo}-${hi}` }, { check: 'pauses_inside_phrases', count: pauses.length, allowed: round(wordCount / C.midPhrasePause.perWords) }, { check: 'fillers', per_100_words: fillersPer100 });

    // ----- grammar: 1 x (1 - 4 x errors / words) -----
    const errors = [];
    GRAMMAR.forEach(rule => {
      if (rule.sentenceStart) { sentences.forEach(s => { const t = ' ' + words.slice(s.a, s.b + 1).flatMap(w => expand(w.w)).join(' ') + ' ', m = new RegExp(rule.re).exec(t);
        if (m && words.slice(s.a, Math.min(s.b, s.a + 3) + 1).every(w => w.conf === null || w.conf >= C.lowConfidence)) errors.push({ said: m[0].trim(), fix: rule.fix(m), kind: rule.kind, time_s: round(s.start), at: [s.a, Math.min(s.b, s.a + 2)] }); }); return; }
      find(new RegExp('(?<= )' + rule.re, 'g')).filter(sure).forEach(h => errors.push({ said: h.m[0].trim(), fix: rule.fix(h.m), kind: rule.kind, time_s: round(words[h.a].start), at: [h.a, h.b] }));
    });
    const grammarErrors = errors.filter((e, i) => !errors.slice(0, i).some(o => o.said === e.said));   // the same mistake on the same words counts once
    const grammar = Math.max(0, 1 - 4 * grammarErrors.length / Math.max(1, wordCount));

    // ----- 5. final score -----
    const total = manner + voiceMarks + fluency + grammar, caps = [];
    const length = setup.length || {}, seconds = words[words.length - 1].end - words[0].start;
    let top = 10;
    if (offTask || manner < C.caps.mannerUnder) { top = Math.min(top, C.caps.mannerCap); caps.push(offTask ? 'off_task' : 'manner_cap'); }
    if (length.min && seconds < length.min / 2) { top = Math.min(top, C.gate.cap); caps.push('far_too_short'); }
    if (wrongOrder) { top = Math.min(top, C.caps.orderCap); caps.push('move_order_cap'); }
    const final = Math.floor(Math.min(total, top) + 1e-9);
    log.push({ check: 'length', seconds: round(seconds), minimum: length.min || null, maximum: length.max || null }, { check: 'total', before_caps: round(total, 3) });

    // ----- notes: shown as tips, never lower the score -----
    const tips = [];
    if (fillersPer100 >= C.fillers.noteFrom && fillersOk) tips.push('You used a few fillers like “um”. A short silent pause sounds more confident.');
    hesitations.forEach(h => tips.push(`There was a long pause of about ${Math.round(h.seconds)} seconds. Plan your first words before you start.`));
    if (V && said.length >= 6) { const last = said.slice(-3), fade = energyDb(words.flatMap(w => loudIn(w.start, w.end))) - energyDb(last.flatMap(w => loudIn(w.start, w.end)));
      log.push({ check: 'voice_fading', quieter_db: round(fade) }); if (fade >= C.fadingDb) tips.push('Your voice faded on the last few words. Keep it strong to the end.'); }
    if (tracked && varietyOk && pitchRange < C.pitchVariety.noteBelowSt) tips.push('Your voice was slightly flat. Let it rise and fall a little more.');
    if (setup.firmness !== 'firm' && find('sorry').length >= C.sorryTip) tips.push('You said “sorry” several times. Once is enough.');
    if (length.max && seconds > length.max * C.overLength) tips.push(`Your reply was long. Try to keep it under ${length.max} seconds.`);
    INDIAN_ENGLISH.forEach(([p, alt]) => { if (find(p).length) tips.push(`${quote(p)} is clear in India. For international listeners, say ${quote(alt)}.`); });

    // ----- feedback: did well, work on (up to three, by marks lost), tips, next step -----
    const well = [], work = [];
    const moveShare = m => m.marks / possible * 3;
    const done = moves.filter(m => m.status === 'met');
    if (done.length) well.push(done.every(m => m.setup.did) ? 'You ' + list(done.map(m => m.setup.did)) + '.' : 'You did ' + (done.length > 1 ? 'these' : 'this') + ': ' + done.map(m => m.name.toLowerCase()).join('; ') + '.');
    if (setup.praisePause) { const m = byId(setup.praisePause.before);
      if (m && m.at && m.at.a > 0 && words[m.at.a].start - words[m.at.a - 1].end >= (setup.praisePause.seconds || 0.5)) well.push('You paused before your key point, so it stood out.'); }
    scoredContours.filter(c => c.pass).forEach(c => well.push(c.measured === 'fall' ? `Your voice went down on ${c.name}, so it sounded firm.` : `Your voice went up at the end of ${c.name}, so it sounded open and polite.`));
    keyWords.filter(k => k.ok && k.want).forEach(k => well.push(`You stressed ${quote(k.word)}, so the key word stood out.`));
    if (paceMark === 0.5 && pausesOk && fillersOk && !offTask) well.push('You spoke at a comfortable pace.');
    const add = (part, lost, textValue, practise, time) => work.push({ part, lost, text: textValue, practise, time_s: time === undefined ? null : time });
    moves.forEach(m => {
      if (m.status === 'missing') add('manner', moveShare(m), m.setup.add || `Add this: ${m.name.toLowerCase()}.`, m.setup.add || `Practise this: ${m.name.toLowerCase()}.`);
      else if (m.status === 'wrong_order') add('manner', moveShare(m) / 2 + 3, `This came too late: ${m.name.toLowerCase()}. Do it before this step: ${byId(m.after).name.toLowerCase()}.`, `Practise the reply in the right order. First: ${m.name.toLowerCase()}.`, round(words[m.at.a].start));
      else if (m.recited) add('manner', moveShare(m) / 2, `${quote(m.evidence)} sounded rehearsed. Say it more slowly, as if you mean it.`, `Practise saying ${quote(m.evidence)} slowly and warmly.`, round(words[m.at.a].start));
      else if (m.status === 'partly') add('manner', moveShare(m) / 2, m.setup.more || `You started this but didn't finish it: ${m.name.toLowerCase()}.`, m.setup.add || `Practise this: ${m.name.toLowerCase()}.`, round(words[m.at.a].start));
    });
    fitFailures.forEach(f => {
      const t = f.time_s;
      if (f.check === 'not_allowed') add('manner', 1, `Avoid ${quote(f.phrase)}: ${f.why}.`, `Practise the reply without ${quote(f.phrase)}.`, t);
      if (f.check === 'politeness') add('manner', 1, `${quote(f.phrase)} sounded like an order. Use “Could you…” or add “please”.`, 'Practise asking with “Could you…, please?”', t);
      if (f.check === 'directness_indirect') add('manner', 1, f.phrase ? `${quote(f.phrase)} is too direct for this listener. Soften it with “I was wondering if…” or “could”.` : 'This listener prefers a softer request. Add words like “could”, “might” or “I was wondering if…”.', 'Practise making the request with two softening words.', t);
      if (f.check === 'directness_direct') add('manner', 1, 'Your request had too many softening words. Say it in one clear sentence.', 'Practise saying the request in one clear sentence.', t);
      if (f.check === 'firmness') add('manner', 1, `Words like ${quote(f.phrase)} made your key statement sound unsure. Say it plainly.`, 'Practise your key statement with no “maybe” and no “sorry”.', t);
      if (f.check === 'register') add('manner', 1, `${quote(f.phrase)} is too casual here. Use a formal greeting.`, 'Practise a formal greeting with a title and surname.', t);
      if (f.check === 'abrupt_delivery') add('manner', 1, 'Your words were polite, but you sounded rushed and flat. Slow down and let your voice rise and fall.', 'Practise the same words more slowly, with your voice rising and falling.');
      if (f.check === 'rising_heat') add('manner', 1, 'You got louder and faster as you went on, which can sound defensive.', 'Practise keeping the last sentence as calm as the first.', t);
    });
    const perContour = scoredContours.length ? 1 / scoredContours.length : 0;
    scoredContours.filter(c => !c.pass).forEach(c => {
      if (c.expected === 'fall') add('voice', perContour, c.measured === 'rise' ? `Your voice went up on ${c.name}, so it sounded unsure. Let it fall.` : `Your voice stayed level on ${c.name}. Let it fall at the end to sound firm.`, `Practise saying ${c.name} with your voice going down at the end.`, c.time_s);
      else add('voice', perContour, c.measured === 'fall' ? `Your voice went down at the end of ${c.name}, so it sounded like an order. Let it rise.` : `Your voice stayed flat at the end of ${c.name}. Let it rise.`, `Practise ${c.name} with your voice going up at the end.`, c.time_s);
    });
    keyWords.filter(k => !k.ok).forEach(k => k.want ? add('voice', 1 / keyWords.length, `Stress ${quote(k.word)}: say it a little louder, higher and longer.`, `Practise the sentence with extra weight on ${quote(k.word)}.`, k.time_s)
      : add('voice', 1 / keyWords.length, `Don\u2019t put extra weight on ${quote(k.word)}. It can sound like a test.`, `Practise the sentence with no extra weight on ${quote(k.word)}.`, k.time_s));
    if (tracked && !varietyOk && !abrupt) add('voice', 1, 'Your voice stayed on one note, which can sound bored. Let it rise and fall.', 'Practise the reply with your voice rising and falling.');
    grammarErrors.forEach(e => add('grammar', Math.min(1, 4 / Math.max(1, wordCount)), `Say ${quote(e.fix)}, not ${quote(e.said)}.`, `Practise saying ${quote(e.fix)}.`, e.time_s));
    if (paceMark < 0.5) add('fluency', 0.5 - paceMark, wpm > hi ? 'You spoke too fast. Slow down so each word is clear.' : 'You spoke quite slowly. Keep the words moving.', wpm > hi ? 'Practise the reply at a slower, steady pace.' : 'Practise the reply at a steady, flowing pace.');
    if (!pausesOk) add('fluency', 0.25, 'You paused in the middle of phrases. Pause at commas and full stops instead.', 'Practise pausing only at the end of a phrase.', pauses[0].time_s);
    if (!fillersOk) add('fluency', 0.25, 'You used many fillers like “um”. Replace them with a short silent pause.', 'Practise the reply without fillers.');
    if (offTask) add('manner', 5, 'Your reply did not do the task. Read the situation again and answer the other person.', 'Listen to the situation again and plan what to say.');
    const order = ['manner', 'voice', 'grammar', 'fluency'];
    work.sort((x, y) => y.lost - x.lost || order.indexOf(x.part) - order.indexOf(y.part));
    const lostBy = order.map(p => [p, work.filter(w => w.part === p).reduce((s, w) => s + w.lost, 0)]).sort((x, y) => y[1] - x[1]);
    const worst = work.find(w => w.part === lostBy[0][0]);
    if (!tracked && voice !== undefined && !offTask) tips.push('Intonation could not be checked on this recording, so no voice marks were lost.');
    else if (contours.some(c => c.pass === null)) tips.push('Part of the recording was too unclear to check your tone, so no marks were lost there.');

    return finish(final, {
      manner: { moves: moves.map(m => ({ id: m.id, name: m.name, status: m.status, evidence: m.evidence, at: m.at ? [m.at.a, m.at.b] : null })), fit_failures: fitFailures, fit, marks: round(manner, 3) },
      voice: { contours: contours.map(c => ({ sentence: c.sentence, name: c.name, expected: c.expected, measured: c.measured, change_st: c.change_st === undefined ? null : c.change_st, tracked_share: c.tracked, time_s: c.time_s === undefined ? null : c.time_s, pass: c.pass })),
        key_words: keyWords.map(k => ({ word: k.word, stressed: k.stressed, pass: k.ok, pitch_st: k.pitch_st, louder_db: k.louder_db, length_times: k.length_times, at: [k.at.a, k.at.b] })), pitch_range_st: round(pitchRange), tracked: !!tracked, marks: round(voiceMarks, 3) },
      fluency: { wpm: Math.round(wpm), mid_phrase_pauses: pauses.length, fillers_per_100: fillersPer100, pauses, long_hesitations: hesitations, marks: fluency },
      grammar: { errors: grammarErrors, marks: round(grammar, 3) },
      caps_applied: caps,
      words: words.map(w => ({ w: w.w, start: w.start, end: w.end, punct: w.punct, filler: isFiller(w) || undefined })),
      sentences: sentences.map(s => [s.a, s.b]),
      feedback: { did_well: well, work_on: work.slice(0, 3).map(w => ({ part: w.part, text: w.text, time_s: w.time_s })), tips, next_step: worst ? worst.practise : 'Try the next task. You did everything this one asks for.' }
    });
  }

  return { score, fromAzure, compile, SETTINGS };
});
