// Voice analysis for the Spoken Delivery Scoring Rules.
// Turns a recording into the two tracks the rules need, one value every 10 ms:
//   pitch    — how high the voice is, in Hz (0 where there is no voiced sound)
//   loudness — in dB
// It is plain arithmetic with no randomness, so the same recording always gives the same numbers.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Voice = factory();
})(this, function () {
  const RATE = 16000, HOP = 160;                 // 16 kHz audio, one frame every 10 ms
  const WINDOW = 320;                             // 20 ms of sound compared at each step
  const MIN_HZ = 65, MAX_HZ = 500;                // covers low adult voices up to children's voices
  const YIN_THRESHOLD = 0.25;                     // how regular a sound must be to count as voiced (tuned on normal and fast speech)

  // Any sample rate -> 16 kHz (simple averaging then linear steps; good enough for speech).
  function resample(pcm, from) {
    if (from === RATE) return pcm;
    const ratio = from / RATE, out = new Float32Array(Math.floor(pcm.length / ratio));
    for (let i = 0; i < out.length; i++) {
      const a = Math.floor(i * ratio), b = Math.min(pcm.length, Math.floor((i + 1) * ratio));
      let s = 0; for (let j = a; j < b; j++) s += pcm[j];
      out[i] = b > a ? s / (b - a) : pcm[Math.min(a, pcm.length - 1)];
    }
    return out;
  }

  const median = a => { if (!a.length) return NaN; const s = Array.from(a).sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const percentile = (a, p) => { if (!a.length) return NaN; const s = Array.from(a).sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))]; };

  // pcm: Float32Array of samples between -1 and 1.
  function analyse(pcm, sampleRate) {
    const x = resample(pcm, sampleRate || RATE);
    const frames = Math.floor(x.length / HOP);
    const db = new Float32Array(frames), hz = new Float32Array(frames);
    const tauMin = Math.floor(RATE / MAX_HZ), tauMax = Math.ceil(RATE / MIN_HZ);

    // loudness of every frame (20 ms around it)
    for (let i = 0; i < frames; i++) {
      const a = i * HOP, b = Math.min(x.length, a + 2 * HOP); let s = 0;
      for (let j = a; j < b; j++) s += x[j] * x[j];
      db[i] = 10 * Math.log10(s / Math.max(1, b - a) + 1e-10);
    }
    const loud = percentile(db, 0.95), quiet = Math.max(loud - 40, -62);   // too quiet to be voice

    // pitch of every frame (the YIN method)
    const d = new Float32Array(tauMax + 2);
    for (let i = 0; i < frames; i++) {
      const start = i * HOP;
      if (db[i] < quiet || start + WINDOW + tauMax + 1 >= x.length) continue;
      let running = 0, best = -1;
      d[0] = 1;
      for (let tau = 1; tau <= tauMax + 1; tau++) {
        let s = 0;
        for (let j = 0; j < WINDOW; j++) { const diff = x[start + j] - x[start + j + tau]; s += diff * diff; }
        running += s;
        d[tau] = running > 0 ? s * tau / running : 1;
      }
      for (let tau = tauMin; tau <= tauMax; tau++) {
        if (d[tau] < YIN_THRESHOLD) { while (tau + 1 <= tauMax && d[tau + 1] < d[tau]) tau++; best = tau; break; }
      }
      if (best < 0) continue;
      const a = d[best - 1], b = d[best], c = d[best + 1], shift = a - 2 * b + c ? (a - c) / (2 * (a - 2 * b + c)) : 0;
      hz[i] = RATE / (best + Math.max(-1, Math.min(1, shift)));
    }

    // tidy the pitch track: drop octave slips and stray single frames, then smooth
    const voiced = Array.from(hz).filter(v => v > 0), mid = median(voiced);
    if (voiced.length) for (let i = 0; i < frames; i++) if (hz[i] > 0 && Math.abs(12 * Math.log2(hz[i] / mid)) > 14) hz[i] = 0;
    for (let i = 0; i < frames; i++) {
      if (!hz[i]) continue;
      const near = []; for (let k = -3; k <= 3; k++) if (k && hz[i + k] > 0) near.push(hz[i + k]);
      if (near.length < 2 || Math.abs(12 * Math.log2(hz[i] / median(near))) > 5) hz[i] = 0;
    }
    const smooth = new Float32Array(frames);
    for (let i = 0; i < frames; i++) {
      if (!hz[i]) continue;
      const near = []; for (let k = -2; k <= 2; k++) if (hz[i + k] > 0) near.push(hz[i + k]);
      smooth[i] = median(near);
    }
    const kept = Array.from(smooth).filter(v => v > 0), base = median(kept) || 0;
    const st = new Float32Array(frames);           // semitones above or below the speaker's own middle pitch
    for (let i = 0; i < frames; i++) st[i] = smooth[i] > 0 ? 12 * Math.log2(smooth[i] / base) : NaN;
    return { hop: HOP / RATE, frames, db, hz: smooth, st, baseHz: base, seconds: x.length / RATE };
  }

  return { analyse, resample, median, percentile, RATE };
});
