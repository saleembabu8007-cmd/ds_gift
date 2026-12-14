// Recolours the ribbon/bow layers from champagne gold to Christmas red, keeping each pixel's relative
// shading (luminance), alpha and dimensions. Box layers are never touched.
// usage: node recolor-ribbon.js <inDir> <outDir>     (needs: npm i sharp)
const sharp = require(process.env.SHARP_PATH || 'sharp');
const path = require('path');
const [, , IN, OUT] = process.argv;

const BASE = [197, 31, 53];        // #C51F35 at the gold midtone
const SHADOW = [74, 8, 20];        // deepest folds
const SHEEN = [240, 142, 140];     // warm satin highlight
const GOLD_MID = 176;              // measured gold midtone luminance
const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

function red(L) {
  const t = L / GOLD_MID;
  if (t <= 1) {                                      // midtone → shadow: darken toward a deep crimson
    const k = Math.pow(Math.max(0, 1 - t) / 0.65, 1.1);
    return mix(BASE.map((v) => v * Math.pow(t, 0.55)), SHADOW, Math.min(1, k) * 0.55);
  }
  const k = Math.pow(Math.min(1, (t - 1) / 0.45), 1.5);   // midtone → sheen
  return mix(BASE, SHEEN, k);
}

(async () => {
  for (const n of ['gb-bow', 'gb-ribbon-left', 'gb-ribbon-right']) {
    const { data, info } = await sharp(path.join(IN, n + '.webp')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let changed = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i + 3]) continue;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (r < 40 && g < 60) continue;                // cast-shadow pixels (deep teal) stay as they are
      const c = red(lum(r, g, b));
      data[i] = Math.round(c[0]); data[i + 1] = Math.round(c[1]); data[i + 2] = Math.round(c[2]); changed++;
    }
    await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
      .webp({ quality: 90, alphaQuality: 100, effort: 6, smartSubsample: true }).toFile(path.join(OUT, n + '.webp'));
    console.log(n, 'recoloured px', changed);
  }
})();
