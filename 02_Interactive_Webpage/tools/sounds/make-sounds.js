// Synthesises the page's sound effects as small mono WAV files (no third-party audio, no licensing).
// usage: node make-sounds.js <outDir>
const fs = require('fs'), path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../assets/sounds');
const SR = 32000;
fs.mkdirSync(OUT, { recursive: true });

let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const buf = (sec) => new Float32Array(Math.round(sec * SR));
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d)); // attack, exponential decay
function lowpass(x, fc) { const k = Math.exp(-2 * Math.PI * fc / SR); let y = 0; return x.map((v) => (y = (1 - k) * v + k * y)); }
function highpass(x, fc) { const lp = lowpass(x, fc); return x.map((v, i) => v - lp[i]); }
function bandSweep(x, f0, f1) { // time-varying one-pole band (lp - lp) for whoosh/rustle colour
  let a = 0, b = 0; const n = x.length;
  return x.map((v, i) => { const f = f0 * Math.pow(f1 / f0, i / n); const ka = Math.exp(-2 * Math.PI * f * 1.6 / SR), kb = Math.exp(-2 * Math.PI * f * 0.5 / SR); a = (1 - ka) * v + ka * a; b = (1 - kb) * v + kb * b; return a - b; });
}
function reverb(x, sec = 1.2, mix = 0.25) { // light feedback-comb + allpass room
  const out = new Float32Array(x.length + Math.round(sec * SR)); out.set(x);
  const combs = [1557, 1617, 1491, 1422].map((d) => Math.round(d * SR / 44100)), fb = 0.78;
  const wet = new Float32Array(out.length);
  for (const d of combs) { const line = new Float32Array(out.length); for (let i = 0; i < out.length; i++) { line[i] = out[i] + (i >= d ? line[i - d] * fb : 0); wet[i] += line[i] / combs.length; } }
  const lw = lowpass(wet, 5200);
  return out.map((v, i) => v * (1 - mix) + lw[i] * mix * 0.5);
}
function normalise(x, peak) { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); return x.map((v) => v / (m || 1) * peak); }
function fadeOut(x, ms = 60) { const n = Math.round(ms / 1000 * SR); for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n; return x; }
function writeWav(name, x) {
  const n = x.length, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2);
  fs.writeFileSync(path.join(OUT, name), b); console.log(name, (b.length / 1024).toFixed(1) + ' KB');
}
const bell = (x, t0, f, amp, decay) => { // soft inharmonic bell partials
  const parts = [[1, 1], [2.0, .42], [2.76, .22], [5.4, .08]];
  for (let i = Math.round(t0 * SR); i < x.length; i++) { const t = i / SR - t0; const e = env(t, 0.004, decay); for (const [r, a] of parts) x[i] += Math.sin(2 * Math.PI * f * r * t) * a * amp * e * (r > 2 ? Math.exp(-t * 3) : 1); }
};

// 1 · tap — soft felt thump with a tiny paper tick
{ const x = buf(0.32); for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = Math.sin(2 * Math.PI * (150 - 60 * t) * t) * env(t, 0.003, 0.05) * 0.9 + rnd() * env(t, 0.001, 0.008) * 0.25; }
  writeWav('tap.wav', fadeOut(normalise(lowpass(x, 2600), 0.55))); }

// 2 · ribbon — a soft loosening rustle at the knot, then a longer satin slide as it is drawn away
{ const x = buf(1.15);
  const swish = (t0, len, amp) => { for (let i = Math.round(t0 * SR); i < Math.min(x.length, Math.round((t0 + len) * SR)); i++) { const t = i / SR - t0, p = t / len; const e = Math.sin(Math.PI * p) ** 1.8; const grain = 0.7 + 0.3 * Math.sin(2 * Math.PI * (18 + 10 * p) * t); x[i] += rnd() * e * grain * amp; } };
  swish(0.0, 0.32, 0.55); swish(0.28, 0.78, 1.0);
  writeWav("ribbon.wav", fadeOut(normalise(highpass(bandSweep(x, 1900, 3600), 900), 0.26), 140)); }

// 3 · lid — muted cardboard release, then an airy whoosh as it lifts and is set aside
{ const x = buf(1.35);
  for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = Math.sin(2 * Math.PI * (110 - 40 * t) * t) * env(t, 0.004, 0.06) * 0.7 + rnd() * env(t, 0.002, 0.03) * 0.18; }
  const w = buf(1.35); for (let i = 0; i < w.length; i++) { const t = i / SR - 0.08; w[i] = t < 0 ? 0 : rnd() * Math.pow(Math.sin(Math.PI * Math.min(1, t / 1.15)), 2.4); }
  const ww = bandSweep(w, 300, 1300); const y = x.map((v, i) => lowpass([v], 1)[0] * 0 + v + ww[i] * 0.55);
  writeWav("lid.wav", fadeOut(normalise(reverb(lowpass(y, 2800), 0.6, 0.18), 0.36), 180)); }

// 4 · reveal — gentle shimmering chime (E major add9 arpeggio)
{ const x = buf(2.2); [[0, 1318.5, .5], [0.09, 1661.2, .42], [0.18, 1975.5, .36], [0.3, 2489.0, .26], [0.05, 659.3, .3]].forEach(([t0, f, a]) => bell(x, t0, f, a, 0.9));
  for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] += rnd() * 0.02 * env(t, 0.3, 0.5) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 9 * t)); }
  writeWav('reveal.wav', fadeOut(normalise(reverb(highpass(x, 300), 1.4, 0.35), 0.38), 300)); }

// 5 · settle — warm, quiet resolving tone for the final presentation
{ const x = buf(1.6); for (let i = 0; i < x.length; i++) { const t = i / SR; const e = env(t, 0.08, 0.55); x[i] = (Math.sin(2 * Math.PI * 329.6 * t) * .5 + Math.sin(2 * Math.PI * 493.9 * t) * .3 + Math.sin(2 * Math.PI * 659.3 * t) * .18) * e; }
  bell(x, 0.04, 1318.5, 0.12, 0.6);
  writeWav('settle.wav', fadeOut(normalise(reverb(lowpass(x, 4000), 1.0, 0.3), 0.3), 250)); }
