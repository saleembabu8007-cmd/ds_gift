// Decompose the flattened gift-box render into independently animatable layers.
// usage: node decompose.js <raw.png> <outDir>
const sharp = require('sharp');
const fs = require('fs');
const [, , RAW, OUT] = process.argv;

// ---------- geometry (raw image px) ----------
const P = {
  Lt: [250, 375], B: [612, 184], Rt: [1030, 330], Ft: [683, 550],
  Llb: [250, 488], Flb: [684, 668], Rlb: [1030, 450],
  bL: [268, 495], bF: [686, 669], bR: [1007, 456],
  bLb: [270, 705], bFb: [688, 897], bRb: [1004, 682],
  rL: [268, 392], rF: [688, 562], rR: [1007, 355], rB: [606, 206],
};
const lidEdgeY = x => x <= 683.5 ? 488 + (x - 250) * (668 - 488) / (683 - 250) : 668 + (x - 683) * (450 - 668) / (1030 - 683);
const rimY = x => x <= 688 ? 392 + (x - 268) * (562 - 392) / (688 - 268) : 562 + (x - 688) * (355 - 562) / (1007 - 688);
const tailLine = x => 475 + (x - 780) * 0.642; // lower edge of right bow tail
const SH = 22; // lid shadow band height on base
const CROP = { x: 180, y: 140, w: 920, h: 800 };

const faces = {
  lidTop: [P.Lt, P.B, P.Rt, P.Ft],
  lidL: [P.Lt, P.Ft, P.Flb, P.Llb],
  lidR: [P.Ft, P.Rt, P.Rlb, P.Flb],
  baseL: [P.bL, P.bF, P.bFb, P.bLb],
  baseR: [P.bF, P.bR, P.bRb, P.bFb],
};
const internalEdges = [ // [a, b] segments where texture edges live
  [P.Lt, P.Ft], [P.Ft, P.Rt], [P.Llb, P.Flb], [P.Flb, P.Rlb], [P.Lt, P.B], [P.B, P.Rt], [P.Ft, P.Flb],
];

function inPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function segDist(x, y, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}
function polyEdgeDist(x, y, poly) {
  let d = 1e9; for (let i = 0; i < poly.length; i++) d = Math.min(d, segDist(x, y, poly[i], poly[(i + 1) % poly.length])); return d;
}
function solve(A, b) { // gaussian elimination
  const n = b.length; A = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k]; }
  }
  return A.map((r, i) => r[n] / r[i]);
}

(async () => {
  const { data, info } = await sharp(RAW).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, N = W * H;
  const R = i => data[i * 3], G = i => data[i * 3 + 1], Bc = i => data[i * 3 + 2];
  const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

  // ---------- classify ----------
  const bgLike = new Uint8Array(N), teal = new Uint8Array(N), BG = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const r = R(i), g = G(i), b = Bc(i), mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    bgLike[i] = (mx - mn) < 18 && mn > 115 ? 1 : 0;
    teal[i] = (g > r + 15 && !(r > b + 12 && r >= g - 12)) ? 1 : 0;
  }
  { // flood fill outer background
    const q = []; const push = i => { if (!BG[i] && bgLike[i]) { BG[i] = 1; q.push(i); } };
    for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
    while (q.length) { const i = q.pop(), x = i % W, y = (i / W) | 0; if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (y > 0) push(i - W); if (y < H - 1) push(i + W); }
  }
  { const sil=[P.Lt,P.B,P.Rt,P.Rlb,P.bR,P.bRb,P.bFb,P.bLb,P.bL,P.Llb]; for (let y=170;y<910;y++) for (let x=240;x<1040;x++){ const i=y*W+x; if (BG[i] && inPoly(x+0.5,y+0.5,sil) && polyEdgeDist(x,y,sil)>1.5) BG[i]=0; } }
  const SIL = [P.Lt,P.B,P.Rt,P.Rlb,P.bR,P.bRb,P.bFb,P.bLb,P.bL,P.Llb];
  const objPix = new Uint8Array(N); for (let y=160;y<920;y++) for (let x=230;x<1050;x++){ const i=y*W+x; if (inPoly(x+0.5,y+0.5,SIL) || (polyEdgeDist(x,y,SIL)<=1.2 && !BG[i])) objPix[i]=1; }
  const gold = new Uint8Array(N);
  { const warm = new Uint8Array(N); for (let i = 0; i < N; i++) { const r = R(i), g = G(i), b = Bc(i); warm[i] = (!BG[i] && r > b + 10 && r >= g - 15) ? 1 : 0; }
    const near = dilate0(warm, 3); for (let i = 0; i < N; i++) gold[i] = (!BG[i] && !teal[i] && near[i]) ? 1 : 0; }
  // remove tiny teal specks inside gold (closing-ish): teal pixel with >=6 gold neighbours in 3x3 -> gold
  for (let pass = 0; pass < 2; pass++) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x; if (gold[i] || BG[i]) continue; let c = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) c += gold[i + dy * W + dx];
    if (c >= 6) gold[i] = 1;
  }

  function dilate0(m, r) { let a = Uint8Array.from(m); for (let k = 0; k < r; k++) { const b = Uint8Array.from(a); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (!a[i] && (a[i - 1] || a[i + 1] || a[i - W] || a[i + W])) b[i] = 1; } a = b; } return a; }
  function dilate(m, r) {
    let a = Uint8Array.from(m);
    for (let k = 0; k < r; k++) {
      const b = Uint8Array.from(a);
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (a[i]) continue; if (a[i - 1] || a[i + 1] || a[i - W] || a[i + W]) b[i] = 1; }
      a = b;
    }
    return a;
  }
  const near40 = dilate(gold, 40);
  const mask = dilate(gold, 4); // inpaint mask (gold + AA)
  { const m9 = dilate(gold, 10); for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; if (m9[i] && y > lidEdgeY(x) - 4 && !BG[i]) mask[i] = 1; } }

  // face id map
  const faceNames = Object.keys(faces), faceOf = new Int8Array(N).fill(-1);
  for (let y = 150; y < 920; y++) for (let x = 230; x < 1050; x++) {
    for (let f = 0; f < faceNames.length; f++) if (inPoly(x + 0.5, y + 0.5, faces[faceNames[f]])) { faceOf[y * W + x] = f; break; }
  }

  // ---------- per-face quadratic shading fit ----------
  const fits = [];
  const basis = (x, y) => { const u = (x - 640) / 400, v = (y - 540) / 400; return [1, u, v, u * u, u * v, v * v]; };
  const linBasis = (x, y) => { const u = (x - 640) / 400, v = (y - 540) / 400; return [1, u, v]; };
  function fitFace(f, bfn, extraExclude) {
    const n = bfn(0, 0).length, ATA = [...Array(n)].map(() => Array(n).fill(0)), ATb = [Array(n).fill(0), Array(n).fill(0), Array(n).fill(0)];
    const poly = faces[faceNames[f]];
    for (let y = 150; y < 920; y += 2) for (let x = 230; x < 1050; x += 2) {
      const i = y * W + x; if (faceOf[i] !== f || near40[i] || polyEdgeDist(x, y, poly) < 8) continue;
      if (extraExclude && extraExclude(x, y)) continue;
      const bs = bfn(x, y);
      for (let a = 0; a < n; a++) { for (let b = 0; b < n; b++) ATA[a][b] += bs[a] * bs[b]; ATb[0][a] += bs[a] * R(i); ATb[1][a] += bs[a] * G(i); ATb[2][a] += bs[a] * Bc(i); }
    }
    for (let a = 0; a < n; a++) ATA[a][a] += 1e-3;
    const co = ATb.map(v => solve(ATA, v));
    return (x, y) => { const bs = bfn(x, y); return co.map(c => c.reduce((s, ci, k) => s + ci * bs[k], 0)); };
  }
  const shadowBandExcl = (x, y) => y < lidEdgeY(x) + SH + 6; // keep lid shadow out of base fits
  for (let f = 0; f < faceNames.length; f++) fits[f] = fitFace(f, basis, faceNames[f].startsWith('base') ? shadowBandExcl : null);
  const linFits = faceNames.map((n, f) => n.startsWith('base') ? fitFace(f, linBasis, shadowBandExcl) : null);

  // ribbon / bow shadows on box faces -> add to mask
  for (let i = 0; i < N; i++) {
    if (mask[i] || !near40[i] || faceOf[i] < 0) continue;
    const x = i % W, y = (i / W) | 0, fc = fits[faceOf[i]](x, y);
    if (faceNames[faceOf[i]].startsWith('base') && y < lidEdgeY(x) + SH + 4) continue;
    if (lum(R(i), G(i), Bc(i)) < lum(...fc) - 7) mask[i] = 1;
  }
  const maskD = dilate(mask, 4);
  for (let i = 0; i < N; i++) mask[i] = maskD[i] && (faceOf[i] >= 0 || gold[i] || !BG[i]) ? 1 : 0;

  // ---------- inpaint clean box ----------
  const clean = new Float32Array(N * 3), cleanA = new Float32Array(N);
  for (let i = 0; i < N; i++) { clean[i * 3] = R(i); clean[i * 3 + 1] = G(i); clean[i * 3 + 2] = Bc(i); cleanA[i] = BG[i] ? 0 : 1; }
  // low-frequency field: normalised blur of unmasked pixels of the same face, then Laplace fill inside the mask
  const blurC = new Float32Array(N * 3);
  {
    const r = 7, w0 = new Float32Array(N), v0 = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) if (!mask[i] && faceOf[i] >= 0) { w0[i] = 1; for (let c = 0; c < 3; c++) v0[i * 3 + c] = data[i * 3 + c]; }
    const pass = (src, ch, horiz) => { const out = new Float32Array(N * ch);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; const acc = new Array(ch).fill(0);
        for (let k = -r; k <= r; k++) { const xx = horiz ? x + k : x, yy = horiz ? y : y + k; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; for (let c = 0; c < ch; c++) acc[c] += src[j * ch + c]; }
        for (let c = 0; c < ch; c++) out[i * ch + c] = acc[c]; }
      return out; };
    const wb = pass(pass(w0, 1, true), 1, false), vb = pass(pass(v0, 3, true), 3, false);
    for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) blurC[i * 3 + c] = wb[i] > 0.5 ? vb[i * 3 + c] / wb[i] : 0;
  }
  const low = new Float32Array(N * 3);
  const holes = [];
  for (let i = 0; i < N; i++) {
    const f = faceOf[i]; if (f < 0) continue; const x = i % W, y = (i / W) | 0;
    if (mask[i]) { holes.push(i); const fc = fits[f](x, y); for (let c = 0; c < 3; c++) low[i * 3 + c] = fc[c]; }
    else for (let c = 0; c < 3; c++) low[i * 3 + c] = blurC[i * 3 + c] || data[i * 3 + c];
  }
  for (let it = 0; it < 900; it++) for (const i of holes) {
    const f = faceOf[i]; let n = 0; const s = [0, 0, 0];
    for (const j of [i - 1, i + 1, i - W, i + W]) if (faceOf[j] === f) { n++; for (let c = 0; c < 3; c++) s[c] += low[j * 3 + c]; }
    if (n) for (let c = 0; c < 3; c++) low[i * 3 + c] += 1.9 * (s[c] / n - low[i * 3 + c]);
  }
  const hp = (j) => [R(j) - blurC[j * 3], G(j) - blurC[j * 3 + 1], Bc(j) - blurC[j * 3 + 2]];
  const usable = (x, y, f) => { if (x < 0 || y < 0 || x >= W || y >= H) return false; const i = y * W + x; return faceOf[i] === f && !mask[i] && polyEdgeDist(x, y, faces[faceNames[f]]) >= 7; };
  const BS = 16;
  for (let by = 150; by < 920; by += BS) for (let bx = 230; bx < 1050; bx += BS) {
    for (let f = 0; f < faceNames.length; f++) {
      const cells = [];
      for (let y = by; y < by + BS; y++) for (let x = bx; x < bx + BS; x++) { const i = y * W + x; if (mask[i] && faceOf[i] === f) cells.push([x, y]); }
      if (!cells.length) continue;
      // search source offset: spiral on BS grid
      let best = null;
      outer: for (let rad = 1; rad < 30; rad++) for (let k = -rad; k <= rad; k++) for (const [dx, dy] of [[k, -rad], [k, rad], [-rad, k], [rad, k]]) {
        const ox = dx * BS + (rad % 2 ? 3 : 0), oy = dy * BS; let ok = true;
        for (let y = by; y < by + BS && ok; y += 3) for (let x = bx; x < bx + BS && ok; x += 3) if (!usable(x + ox, y + oy, f)) ok = false;
        if (ok) { best = [ox, oy]; break outer; }
      }
      for (const [x, y] of cells) {
        const i = y * W + x; let res = [0, 0, 0];
        if (best) { const j = (y + best[1]) * W + (x + best[0]); res = hp(j); }
        for (let c = 0; c < 3; c++) clean[i * 3 + c] = low[i * 3 + c] + res[c];
        cleanA[i] = 1;
      }
    }
  }
  // masked pixels outside every face (bow over background) -> transparent
  for (let i = 0; i < N; i++) if (mask[i] && faceOf[i] < 0) {
    const x = i % W, y = (i / W) | 0; let nearFace = false;
    for (const f of Object.values(faces)) if (polyEdgeDist(x, y, f) < 1.2) nearFace = true;
    cleanA[i] = nearFace ? 1 : 0;
  }
  // edges: masked pixels near an edge -> sample along the edge direction
  for (let i = 0; i < N; i++) {
    if (!mask[i]) continue; const x = i % W, y = (i / W) | 0;
    for (const [a, b] of internalEdges) {
      if (segDist(x, y, a, b) > 5) continue;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
      let src = -1;
      for (let t = 4; t < 420 && src < 0; t += 2) for (const s of [1, -1]) {
        const sx = Math.round(x + s * t * ux), sy = Math.round(y + s * t * uy); if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
        const j = sy * W + sx; if (!mask[j] && segDist(sx, sy, a, b) <= 5.5) { src = j; break; }
      }
      if (src >= 0) { for (let c = 0; c < 3; c++) clean[i * 3 + c] = data[src * 3 + c]; cleanA[i] = BG[src] ? 0 : 1; }
      break;
    }
  }

  // ---------- base: remove lid shadow band and extend walls up to the rim ----------
  const baseRGB = new Float32Array(N * 3), baseA = new Float32Array(N);
  const localMean = (x, y) => { const m = [0, 0, 0]; let n = 0; for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) { const j = (y + dy) * W + x + dx; if (faceOf[j] !== faceOf[y * W + x]) continue; n++; for (let c = 0; c < 3; c++) m[c] += clean[j * 3 + c]; } return m.map(v => v / Math.max(1, n)); };
  const colLowRaw = {}, colLow = {};
  for (let x = 262; x <= 1012; x++) { const st = Math.floor(lidEdgeY(x) + SH) + 4; const m = [0, 0, 0]; let n = 0; for (let y = st; y < st + 12; y++) { const i = y * W + x; if (faceOf[i] < 0) continue; n++; for (let c = 0; c < 3; c++) m[c] += clean[i * 3 + c]; } colLowRaw[x] = n ? m.map(v => v / n) : null; }
  for (let x = 262; x <= 1012; x++) { const m = [0, 0, 0]; let n = 0; for (let k = -5; k <= 5; k++) { const v = colLowRaw[x + k]; if (!v || Math.abs((x + k) - 686) < 3 !== Math.abs(x - 686) < 3) continue; if ((x < 686) !== (x + k < 686)) continue; n++; for (let c = 0; c < 3; c++) m[c] += v[c]; } colLow[x] = n ? m.map(v => v / n) : (colLowRaw[x] || [20, 120, 130]); }
  for (let x = 262; x <= 1012; x++) {
    const le = lidEdgeY(x), rim = rimY(x), top = Math.ceil(Math.max(rim, 150)), synthTo = Math.floor(le + SH);
    const shift = Math.ceil(synthTo - top + 4);
    for (let y = top; y < 905; y++) {
      const i = y * W + x;
      if (y <= le + 1.5 && (x < 268 || x > 1007)) continue;
      if (y > synthTo) { if (y > le + 1.5 && cleanA[i] > 0 && objPix[i]) { for (let c = 0; c < 3; c++) baseRGB[i * 3 + c] = clean[i * 3 + c]; baseA[i] = cleanA[i]; } continue; }
      const sy = y + shift, j = sy * W + x, f = faceOf[j];
      if (f < 0) continue;
      const lm = localMean(x, sy), lo = colLow[x];
      // gentle vertical falloff toward the rim so the wall reads as lit from above
      const lift = 1 + 0.06 * Math.max(0, (synthTo - y) / Math.max(1, synthTo - top));
      for (let c = 0; c < 3; c++) baseRGB[i * 3 + c] = lo[c] * lift + (clean[j * 3 + c] - lm[c]);
      baseA[i] = 1;
    }
    // board edge highlight on the rim
    for (let k = 0; k < 3; k++) { const y = top + k, i = y * W + x; if (!baseA[i]) continue; const g = [0.45, 0.25, 0.1][k]; for (let c = 0; c < 3; c++) baseRGB[i * 3 + c] += (235 - baseRGB[i * 3 + c]) * g; }
  }
  // close 1-3px gaps at the wall edges where the extension found no source face
  for (let y = 360; y < 560; y++) {
    for (let x = 996; x <= 1009; x++) { const i = y * W + x; if (!baseA[i] && baseA[i - 1] > 0 && y > rimY(x) && objPix[i] && x <= 1007) { for (let c = 0; c < 3; c++) baseRGB[i * 3 + c] = baseRGB[(i - 1) * 3 + c]; baseA[i] = 1; } }
    for (let x = 280; x >= 266; x--) { const i = y * W + x; if (!baseA[i] && baseA[i + 1] > 0 && y > rimY(x) && objPix[i] && x >= 268) { for (let c = 0; c < 3; c++) baseRGB[i * 3 + c] = baseRGB[(i + 1) * 3 + c]; baseA[i] = 1; } }
  }
  // silhouette AA for the extension sides
  for (let y = 380; y < 520; y++) { for (const x of [267, 1008]) { const i = y * W + x; if (y > rimY(x) && baseA[i - (x === 267 ? -1 : 1)]) { for (let c = 0; c < 3; c++) baseRGB[i * 3 + c] = baseRGB[(i + (x === 267 ? 1 : -1)) * 3 + c]; baseA[i] = 0.5; } } }

  // ---------- layer pixels for ribbon (gold + AA + shadows) ----------
  // nearest gold colour via BFS
  const gnear = new Int32Array(N).fill(-1); { const q = []; for (let i = 0; i < N; i++) if (gold[i]) { gnear[i] = i; q.push(i); }
    for (let h = 0; h < q.length; h++) { const i = q[h], x = i % W, y = (i / W) | 0; for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) if (j >= 0 && gnear[j] < 0 && mask[j]) { gnear[j] = gnear[i]; q.push(j); } } }
  const rib = new Float32Array(N * 4); // rgba straight
  const near12 = dilate(gold, 12);
  for (let i = 0; i < N; i++) {
    if (!mask[i]) continue; const o = [R(i), G(i), Bc(i)];
    if (gold[i]) { rib.set([...o, 1], i * 4); continue; }
    const cl = [clean[i * 3], clean[i * 3 + 1], clean[i * 3 + 2]], ca = cleanA[i];
    if (!objPix[i] || !near12[i]) continue;
    if (ca === 0) continue;
    if (o[0] > cl[0] + 12 && gnear[i] >= 0) { // gold/teal antialias
      const g = gnear[i], gc = [R(g), G(g), Bc(g)]; let num = 0, den = 0;
      for (let c = 0; c < 3; c++) { num += (o[c] - cl[c]) * (gc[c] - cl[c]); den += (gc[c] - cl[c]) ** 2; }
      const a = Math.max(0, Math.min(1, num / Math.max(den, 1))); rib.set([...gc, a], i * 4);
    } else { // shadow: multiply toward deep teal
      const Lo = lum(...o), Lc = lum(...cl), a = Math.max(0, Math.min(0.85, 1 - Lo / Math.max(Lc, 1)));
      rib.set([6, 36, 44, a], i * 4);
    }
  }

  // ---------- assemble layers in crop space ----------
  const { x: CX, y: CY, w: CW, h: CH } = CROP;
  const mk = () => Buffer.alloc(CW * CH * 4);
  const L = { lidShadow: mk(), shadow: mk(), base: mk(), lid: mk(), bow: mk(), ribL: mk(), ribR: mk(), interior: mk(), check: mk() };
  const put = (buf, x, y, r, g, b, a) => { const k = ((y - CY) * CW + (x - CX)) * 4; buf[k] = clamp(r); buf[k + 1] = clamp(g); buf[k + 2] = clamp(b); buf[k + 3] = clamp(a * 255); };
  const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
  const dl = lum(14, 38, 52);
  // uniform lid-shadow profile (alpha by distance below the lid edge), measured on ribbon-free columns
  const prof = { L: new Float32Array(SH + 1), R: new Float32Array(SH + 1) }, profN = { L: new Float32Array(SH + 1), R: new Float32Array(SH + 1) };
  for (let x = 280; x <= 995; x++) { if (x > 670 && x < 700) continue; const side = x < 683 ? 'L' : 'R', le = lidEdgeY(x);
    for (let t = 1; t <= SH; t++) { const y = Math.round(le + 1.5 + t), i = y * W + x; if (mask[i] || !baseA[i]) continue;
      const a = 1 - lum(R(i), G(i), Bc(i)) / Math.max(1, lum(baseRGB[i * 3], baseRGB[i * 3 + 1], baseRGB[i * 3 + 2])); prof[side][t] += a; profN[side][t]++; } }
  for (const s of ['L', 'R']) for (let t = 1; t <= SH; t++) prof[s][t] = Math.max(0, Math.min(0.9, prof[s][t] / Math.max(1, profN[s][t])));
  console.log('shadow profile L', Array.from(prof.L).map(v => v.toFixed(2)).join(' '));
  for (let y = CY; y < CY + CH; y++) for (let x = CX; x < CX + CW; x++) {
    const i = y * W + x, le = lidEdgeY(x);
    // contact shadow
    if (!objPix[i] && !gold[i]) { const a = Math.max(0, Math.min(1, (255 - lum(R(i), G(i), Bc(i))) / (255 - dl))); if (a > 0.012) put(L.shadow, x, y, 14, 38, 52, a); }
    // lid
    if (y <= le + 1.5 && cleanA[i] > 0 && objPix[i]) put(L.lid, x, y, clean[i * 3], clean[i * 3 + 1], clean[i * 3 + 2], cleanA[i]);
    // lid shadow band on base
    if (y > le + 1.5 && y <= le + SH && baseA[i] > 0 && x >= 268 && x <= 1007) {
      const t = Math.max(1, Math.min(SH, Math.round(y - le - 1.5))), a = prof[x < 683 ? 'L' : 'R'][t];
      if (a > 0.01) put(L.lidShadow, x, y, 6, 36, 44, a);
    }
    // base
    if (baseA[i] > 0) put(L.base, x, y, baseRGB[i * 3], baseRGB[i * 3 + 1], baseRGB[i * 3 + 2], baseA[i]);
    // ribbons
    if (rib[i * 4 + 3] > 0) {
      const inBase = y > le + 1.5 && x >= 262 && x <= 1012;
      const isTail = x > 832 && x < 955 && y < tailLine(x) + 7;
      const tgt = !inBase || isTail || x < 415 ? L.bow : (x < 683 ? L.ribL : L.ribR);
      let [r, g, b, a] = rib.subarray(i * 4, i * 4 + 4);
      if (tgt !== L.bow && y <= le + SH) { // unshadowed band copy from below
        const j = (y + SH + 4) * W + x; if (rib[j * 4 + 3] > 0) [r, g, b, a] = rib.subarray(j * 4, j * 4 + 4);
      }
      put(tgt, x, y, r, g, b, a);
    }
  }
  // right band continuation under the tail tip
  for (let x = 834; x < 932; x++) for (let y = Math.ceil(lidEdgeY(x) + 1.5); y < tailLine(x) + 10; y++) {
    const k = ((y - CY) * CW + (x - CX)) * 4; const sy = Math.ceil(tailLine(x) + 14) + ((y - Math.ceil(lidEdgeY(x))) % 60);
    const j = sy * W + x; if (!gold[j]) continue;
    if (L.ribR[k + 3] < 250) put(L.ribR, x, y, R(j), G(j), Bc(j), 1);
  }

  // clean, unshadowed tops for the base ribbon bands (also continues the right band under the bow tail)
  for (let x = 262; x <= 1012; x++) {
    const le = lidEdgeY(x), right = x > 683, tailCol = right && x > 832 && x < 955;
    const top = Math.ceil(le + 1.5), bot = Math.ceil(tailCol ? Math.max(le + 40, tailLine(x) + 10) : le + 40), shift = bot - top + 6;
    const probe = (bot + shift + 10) * W + x; if (rib[probe * 4 + 3] < 0.9 || !gold[probe]) continue;
    const tgt = right ? L.ribR : L.ribL;
    for (let y = top; y <= bot; y++) { const j = (y + shift) * W + x; const a = rib[j * 4 + 3]; if (a <= 0) continue; put(tgt, x, y, rib[j * 4], rib[j * 4 + 1], rib[j * 4 + 2], a); }
  }
  // ---------- interior (inside the open box) ----------
  const opening = [P.rL, P.rB, P.rR, P.rF];
  const backY = x => x <= P.rB[0] ? P.rL[1] + (x - P.rL[0]) * (P.rB[1] - P.rL[1]) / (P.rB[0] - P.rL[0]) : P.rB[1] + (x - P.rB[0]) * (P.rR[1] - P.rB[1]) / (P.rR[0] - P.rB[0]);
  const fitL = fits[faceNames.indexOf('baseL')], fitR = fits[faceNames.indexOf('baseR')];
  for (let y = CY; y < CY + CH; y++) for (let x = CX; x < CX + CW; x++) {
    if (!inPoly(x + 0.5, y + 0.5, opening)) continue;
    const d = Math.max(0, y - backY(x)), leftWall = x < P.rB[0];
    const ref = (leftWall ? fitR : fitL)(leftWall ? 900 : 420, 640); // inner wall lit like the opposite outer face
    const k = (leftWall ? 0.78 : 1.0) * (1 - 0.42 * Math.min(1, d / 320)) * (1 - (Math.abs(x - P.rB[0]) < 2 ? 0.25 : 0));
    // borrow texture from the outer face
    let sx = Math.min(990, Math.max(290, x)); if (Math.abs(sx - 687) < 16) sx += sx < 687 ? -24 : 24; let sy = y + 330; if (faceOf[sy * W + sx] < 0) sy = y + 250; if (faceOf[sy * W + sx] < 0) sy = y + 170; const j = sy * W + sx, f = faceOf[j];
    let res = [0, 0, 0]; if (f >= 0) { const fs = fits[f](sx, sy); res = [clean[j * 3] - fs[0], clean[j * 3 + 1] - fs[1], clean[j * 3 + 2] - fs[2]]; }
    const edge = polyEdgeDist(x, y, opening), lip = edge < 3 ? (3 - edge) / 3 * 0.35 : 0;
    const hsh = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453, grain = ((hsh - Math.floor(hsh)) - 0.5) * 7;
    const col = ref.map((v, c) => (v * k + grain) * (1 - lip) + 230 * lip);
    put(L.interior, x, y, col[0], col[1], col[2], Math.min(1, edge + 0.3));
  }

  // ---------- reconstruction check (all layers composited over white) ----------
  const order = ['shadow', 'base', 'lidShadow', 'lid', 'ribL', 'ribR', 'bow'];
  const comp = new Float32Array(CW * CH * 3).fill(255);
  for (const n of order) { const b = L[n]; for (let k = 0; k < CW * CH; k++) { const a = b[k * 4 + 3] / 255; for (let c = 0; c < 3; c++) comp[k * 3 + c] = comp[k * 3 + c] * (1 - a) + b[k * 4 + c] * a; } }
  let diff = 0, big = 0; const cb = Buffer.alloc(CW * CH * 3);
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) { const k = y * CW + x, i = (y + CY) * W + (x + CX); let d = 0; for (let c = 0; c < 3; c++) { d += Math.abs(comp[k * 3 + c] - data[i * 3 + c]); cb[k * 3 + c] = clamp(comp[k * 3 + c]); } diff += d / 3; if (d / 3 > 25) big++; }
  console.log('recon mean abs diff', (diff / (CW * CH)).toFixed(2), 'pixels >25:', big);
  await sharp(cb, { raw: { width: CW, height: CH, channels: 3 } }).png().toFile(OUT + '/_check-recon.png');

  fs.mkdirSync(OUT, { recursive: true });
  const names = { lidShadow: 'gb-lid-shadow', shadow: 'gb-shadow', base: 'gb-base', lid: 'gb-lid', bow: 'gb-bow', ribL: 'gb-ribbon-left', ribR: 'gb-ribbon-right', interior: 'gb-interior' };
  for (const [k, n] of Object.entries(names)) await sharp(L[k], { raw: { width: CW, height: CH, channels: 4 } }).png().toFile(`${OUT}/${n}.png`);
  // clean box preview (no ribbon) over white for QA
  const qa = new Float32Array(CW * CH * 3).fill(255);
  for (const n of ['shadow', 'base', 'lidShadow', 'lid']) { const b = L[n]; for (let k = 0; k < CW * CH; k++) { const a = b[k * 4 + 3] / 255; for (let c = 0; c < 3; c++) qa[k * 3 + c] = qa[k * 3 + c] * (1 - a) + b[k * 4 + c] * a; } }
  await sharp(Buffer.from(qa.map(clamp)), { raw: { width: CW, height: CH, channels: 3 } }).png().toFile(OUT + '/_check-clean.png');
  fs.writeFileSync(OUT + '/geometry.json', JSON.stringify({ crop: CROP, rim: { L: P.rL, B: P.rB, R: P.rR, F: P.rF }, lidTop: faces.lidTop }, null, 1));
  console.log('done');
})();
