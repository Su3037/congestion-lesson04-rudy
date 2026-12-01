// A tiny negotiated-congestion global router (PathFinder style) with a full trace, for lesson part 03.8, its slide
// and the 算法 film. Same rules as research/at-scale/rudy_vs_router.py:route(): multi-pin nets are split into
// two-pin connections by a Manhattan minimum spanning tree; each connection picks the cheapest pattern (two Ls,
// Zs inside the box, Us that leave it by up to `detour` tiles); the cost of a tile edge is (1 + history) × (1 + pf ×
// overflow-if-used); every round rips up and reroutes each connection in turn, pf doubles, and history grows on
// every edge that ended the round overflowed. Coordinates are tile indices (i, j).

const key = (k, a, b) => `${k}${a},${b}`;
// A run along row j from column i0 to i1 crosses the horizontal edges (i, j)–(i+1, j) for i in [min, max).
const segH = (j, i0, i1) => ['h', j, Math.min(i0, i1), Math.max(i0, i1)];
const segV = (i, j0, j1) => ['v', i, Math.min(j0, j1), Math.max(j0, j1)];

/** Edge ids a path uses: 'h{i},{j}' = edge right of tile (i, j); 'v{i},{j}' = edge above tile (i, j). */
export function edgesOf(path) {
  const out = [];
  for (const [k, a, b, c] of path) for (let t = b; t < c; t++) out.push(k === 'h' ? key('h', t, a) : key('v', a, t));
  return out;
}

export function mstPairs(tiles) {
  const n = tiles.length, inT = [true, ...Array(n - 1).fill(false)];
  const d = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);
  const best = tiles.map(t => d(t, tiles[0])), parent = Array(n).fill(0), out = [];
  for (let k = 1; k < n; k++) {
    let v = -1;
    for (let i = 0; i < n; i++) if (!inT[i] && (v < 0 || best[i] < best[v])) v = i;
    inT[v] = true; out.push([parent[v], v]);
    for (let i = 0; i < n; i++) if (!inT[i] && d(tiles[i], tiles[v]) < best[i]) { best[i] = d(tiles[i], tiles[v]); parent[i] = v; }
  }
  return out;
}

/** Candidate patterns between tiles s and t, in the same order as the Python study. Each gets a short name. */
export function patterns(s, t, nx, ny, detour = 2) {
  const [i0, j0] = s, [i1, j1] = t, out = [];
  out.push({name: 'L₁', path: [segH(j0, i0, i1), segV(i1, j0, j1)]}, {name: 'L₂', path: [segV(i0, j0, j1), segH(j1, i0, i1)]});
  for (let im = Math.min(i0, i1) + 1; im < Math.max(i0, i1); im++) out.push({name: `Z x=${im}`, path: [segH(j0, i0, im), segV(im, j0, j1), segH(j1, im, i1)]});
  for (let jm = Math.min(j0, j1) + 1; jm < Math.max(j0, j1); jm++) out.push({name: `Z y=${jm}`, path: [segV(i0, j0, jm), segH(jm, i0, i1), segV(i1, jm, j1)]});
  const [loJ, hiJ, loI, hiI] = [Math.min(j0, j1), Math.max(j0, j1), Math.min(i0, i1), Math.max(i0, i1)];
  const rng = (a, b) => Array.from({length: Math.max(0, b - a)}, (_, k) => a + k);
  for (const jm of [...rng(Math.max(0, loJ - detour), loJ), ...rng(hiJ + 1, Math.min(ny, hiJ + detour + 1))]) if (i0 !== i1) out.push({name: `U y=${jm}`, path: [segV(i0, j0, jm), segH(jm, i0, i1), segV(i1, jm, j1)]});
  for (const im of [...rng(Math.max(0, loI - detour), loI), ...rng(hiI + 1, Math.min(nx, hiI + detour + 1))]) if (j0 !== j1) out.push({name: `U x=${im}`, path: [segH(j0, i0, im), segV(im, j0, j1), segH(j1, im, i1)]});
  // drop duplicates (an L and a Z can coincide when the box is one tile wide)
  const seen = new Set();
  return out.filter(p => { const k = edgesOf(p.path).join(' '); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Route; returns the final state and a trace of every decision. */
export function route(design, {rounds = 6, detour = 2} = {}) {
  const {nx, ny, cap} = design;
  const conns = [];
  for (const net of design.nets) {
    const uniq = [...new Map(net.pins.map(p => [`${p[0]},${p[1]}`, p])).values()];
    for (const [a, b] of mstPairs(uniq)) conns.push({net: net.id, s: uniq[a], t: uniq[b], id: `${net.id}${conns.filter(c => c.net === net.id).length + 1}`});
  }
  const use = new Map(), hist = new Map();
  const get = (m, k) => m.get(k) ?? 0;
  const apply = (path, sgn) => { for (const e of edgesOf(path)) use.set(e, get(use, e) + sgn); };
  const cost = (path, pf) => edgesOf(path).reduce((s, e) => s + (1 + get(hist, e)) * (1 + pf * Math.max(0, get(use, e) + 1 - cap)), 0);
  const overflow = () => [...use].reduce((s, [, u]) => s + Math.max(0, u - cap), 0);
  const overEdges = () => [...use].filter(([, u]) => u > cap).map(([e]) => e).sort();
  const chosen = conns.map(() => null);
  const trace = [];
  for (let r = 0; r < rounds; r++) {
    const pf = 0.5 * 2 ** r;
    const decisions = [];
    for (let n = 0; n < conns.length; n++) {
      const before = chosen[n];
      if (before) apply(before.path, -1);
      const cands = patterns(conns[n].s, conns[n].t, nx, ny, detour).map(p => ({...p, cost: Math.round(cost(p.path, pf) * 1000) / 1000}));
      let best = cands[0];
      for (const c of cands) if (c.cost < best.cost - 1e-12) best = c;
      chosen[n] = best;
      apply(best.path, +1);
      decisions.push({conn: n, cands, chosen: best.name, changed: before ? before.name !== best.name : true, usage: Object.fromEntries(use)});
    }
    const over = overEdges();
    for (const e of over) hist.set(e, get(hist, e) + 1);
    trace.push({round: r + 1, pf, decisions, overflow: overflow(), overEdges: over, hist: Object.fromEntries(hist), usage: Object.fromEntries(use), paths: chosen.map(c => c.name)});
    if (over.length === 0) break;
  }
  return {conns, chosen, trace, usage: Object.fromEntries(use), overflow: overflow()};
}

/** Per-tile routed usage: each tile gets half of every border edge's usage (as in the Python study). */
export function tileUsage(design, usage) {
  const m = Array.from({length: design.nx}, () => Array(design.ny).fill(0));
  for (const [e, u] of Object.entries(usage)) {
    const [i, j] = e.slice(1).split(',').map(Number);
    m[i][j] += u / 2;
    if (e[0] === 'h') m[i + 1][j] += u / 2; else m[i][j + 1] += u / 2;
  }
  return m;
}

/** RUDY model P in tile units: each net's HPWL (in tiles) shared equally over the tiles of its box. */
export function rudyTiles(design) {
  const m = Array.from({length: design.nx}, () => Array(design.ny).fill(0));
  for (const net of design.nets) {
    const xs = net.pins.map(p => p[0]), ys = net.pins.map(p => p[1]);
    const [i0, i1, j0, j1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const share = ((i1 - i0) + (j1 - j0)) / ((i1 - i0 + 1) * (j1 - j0 + 1));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) m[i][j] += share;
  }
  return m;
}
