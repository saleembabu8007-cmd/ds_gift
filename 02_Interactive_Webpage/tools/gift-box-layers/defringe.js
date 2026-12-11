// Remove white-background halos from layer edges by unmixing edge pixels from white.
// usage: node defringe.js <in.png> <out.png>
const sharp = require('sharp');
const [, , IN, OUT] = process.argv;
(async () => {
  const { data, info } = await sharp(IN).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, px = Buffer.from(data);
  const A = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 0 : data[(y * W + x) * 4 + 3];
  let fixed = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4; if (data[i + 3] < 8) continue;
    // edge pixel: some transparent pixel within 2px
    let edge = false; for (let dy = -2; dy <= 2 && !edge; dy++) for (let dx = -2; dx <= 2; dx++) if (A(x + dx, y + dy) < 8) { edge = true; break; }
    if (!edge) continue;
    // interior colour: opaque pixels 3-5px away whose own 2px neighbourhood is opaque
    const c = [0, 0, 0]; let n = 0;
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
      const d = Math.hypot(dx, dy); if (d < 3 || d > 5.5) continue;
      const xx = x + dx, yy = y + dy; if (A(xx, yy) < 250) continue;
      let inner = true; for (let ey = -2; ey <= 2 && inner; ey++) for (let ex = -2; ex <= 2; ex++) if (A(xx + ex, yy + ey) < 250) { inner = false; break; }
      if (!inner) continue; const j = (yy * W + xx) * 4; c[0] += data[j]; c[1] += data[j + 1]; c[2] += data[j + 2]; n++;
    }
    if (!n) continue; c[0] /= n; c[1] /= n; c[2] /= n;
    const o = [data[i], data[i + 1], data[i + 2]];
    const wc = [255 - c[0], 255 - c[1], 255 - c[2]], wo = [255 - o[0], 255 - o[1], 255 - o[2]];
    const den = wc[0] ** 2 + wc[1] ** 2 + wc[2] ** 2; if (den < 400) continue; // interior itself near white
    const a = Math.max(0, Math.min(1, (wo[0] * wc[0] + wo[1] * wc[1] + wo[2] * wc[2]) / den));
    if (a > 0.97) continue;
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = Math.round(data[i + 3] * a); fixed++;
  }
  await sharp(px, { raw: { width: W, height: H, channels: 4 } }).png().toFile(OUT);
  console.log(IN.split(/[\\/]/).pop(), 'defringed', fixed);
})();
