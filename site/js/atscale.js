// Heat maps for lesson part 03.7 (RUDY against a router). Data: site/data/atscale.json, written by
// research/at-scale/rudy_vs_router.py. Shared by the lesson page and the slides.
import {ramp, escapeText as E} from './board.js';

export const AGREE = {both: '#0f6b5c', est: '#c9a24a', ref: '#a33b3b', none: '#e8e2d6'};

export function topSet(m, frac = 0.1) {
  const flat = m.flat().map((v, k) => [v, k]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  return new Set(flat.slice(0, Math.round(frac * flat.length)).map(x => x[1]));
}

export function agreement(est, ref) {
  const ny = est[0].length, tE = topSet(est), tR = topSet(ref);
  return est.map((col, i) => col.map((_, j) => { const k = i * ny + j, a = tE.has(k), b = tR.has(k); return a && b ? 'both' : a ? 'est' : b ? 'ref' : 'none'; }));
}

// m[i][j], i = column, j = row (row 0 at the bottom); mode 'heat' (own maximum) or 'agree'
export function heatSvg(m, mode, label) {
  const nx = m.length, ny = m[0].length, c = 10, mx = Math.max(...m.flat().map(Number).filter(Number.isFinite), 1e-9);
  const cells = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const fill = mode === 'agree' ? AGREE[m[i][j]] : ramp(m[i][j] / mx);
    cells.push(`<rect x="${i * c}" y="${(ny - 1 - j) * c}" width="${c}" height="${c}" fill="${fill}"/>`);
  }
  return `<figure class="scale-map"><svg viewBox="0 0 ${nx * c} ${ny * c}" role="img" aria-label="${E(label)}">${cells.join('')}</svg><figcaption>${E(label)}</figcaption></figure>`;
}
