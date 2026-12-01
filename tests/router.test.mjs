// The negotiated-congestion router walkthrough (03.8, the algorithm slide, the 算法 film): patterns, costs,
// convergence on the worked example, conservation of usage, and that the film script is current.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {edgesOf, mstPairs, patterns, route, tileUsage, rudyTiles} from '../site/js/router.js';
import {routerFrames, drawRouter, EXAMPLE} from '../site/js/router-walk.js';

const manhattan = (s, t) => Math.abs(s[0] - t[0]) + Math.abs(s[1] - t[1]);

test('every pattern joins s to t; Ls and Zs are shortest, a U by d tiles is 2d longer', () => {
  for (const [s, t] of [[[0, 0], [3, 2]], [[1, 3], [4, 0]], [[2, 1], [2, 3]], [[0, 2], [5, 2]]]) {
    const ps = patterns(s, t, 6, 4, 2);
    assert.ok(ps.length >= 2);
    const keys = new Set(ps.map(p => edgesOf(p.path).join(' ')));
    assert.equal(keys.size, ps.length, 'no duplicate patterns');
    for (const p of ps) {
      const len = edgesOf(p.path).length, extra = len - manhattan(s, t);
      if (/^[LZ]/.test(p.name)) assert.equal(extra, 0, p.name);
      else assert.ok(extra > 0 && extra % 2 === 0 && extra <= 4, `${p.name} ${extra}`);
      // the path's edges form a walk from s to t: count tile degrees
      const deg = new Map(), bump = k => deg.set(k, (deg.get(k) ?? 0) + 1);
      for (const e of edgesOf(p.path)) { const [i, j] = e.slice(1).split(',').map(Number); bump(`${i},${j}`); bump(e[0] === 'h' ? `${i + 1},${j}` : `${i},${j + 1}`); }
      const odd = [...deg].filter(([, d]) => d % 2).map(([k]) => k).sort();
      assert.deepEqual(odd, [`${s[0]},${s[1]}`, `${t[0]},${t[1]}`].sort(), p.name);
    }
  }
});

test('the MST split gives k − 1 connections whose total is the Manhattan MST length', () => {
  const pins = [[0, 0], [4, 2], [2, 2], [5, 0]];
  const pairs = mstPairs(pins);
  assert.equal(pairs.length, 3);
  assert.equal(pairs.reduce((a, [i, j]) => a + manhattan(pins[i], pins[j]), 0), 9);
});

test('worked example: 6 connections, overflow 3 → 2 → 0 in 3 rounds, 24 tiles of wire vs HPWL sum 22', () => {
  const R = route(EXAMPLE);
  assert.deepEqual(R.conns.map(c => c.id), ['N11', 'N12', 'N21', 'N31', 'N41', 'N51']);
  assert.deepEqual(R.trace.map(t => t.overflow), [3, 2, 0]);
  assert.deepEqual(R.trace.map(t => t.pf), [0.5, 1, 2]);
  const W = routerFrames();
  assert.deepEqual([W.wl, W.hpwlTiles, W.rounds], [24, 22, 3]);
  assert.equal(Object.values(R.usage).reduce((a, u) => a + u, 0), 24);
  assert.ok(Object.values(R.usage).every(u => u <= EXAMPLE.cap));
});

test('tile usage and RUDY conserve their totals (usage = wire, RUDY = HPWL)', () => {
  const R = route(EXAMPLE);
  const sum = m => m.flat().reduce((a, v) => a + v, 0);
  assert.ok(Math.abs(sum(tileUsage(EXAMPLE, R.usage)) - 24) < 1e-9);
  assert.ok(Math.abs(sum(rudyTiles(EXAMPLE)) - 22) < 1e-9);
});

test('history only grows on edges that overflowed, and a congested random case converges or keeps history', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 10; k++) {
    const nets = Array.from({length: 8}, (_, n) => ({id: `N${n + 1}`, pins: [[Math.floor(rnd() * 6), Math.floor(rnd() * 4)], [Math.floor(rnd() * 6), Math.floor(rnd() * 4)]]}));
    const R = route({nx: 6, ny: 4, cap: 2, nets});
    for (let r = 1; r < R.trace.length; r++) for (const [e, h] of Object.entries(R.trace[r].hist)) {
      const before = R.trace[r - 1].hist[e] ?? 0;
      assert.equal(h - before, R.trace[r].overEdges.includes(e) ? 1 : 0);
    }
    assert.equal(R.overflow, R.trace.at(-1).overflow);
  }
});

test('frames: every frame has zh and en text and draws an SVG in both languages', () => {
  const {frames} = routerFrames();
  assert.ok(frames.length >= 8);
  for (const f of frames) for (const lang of ['zh', 'en']) {
    assert.ok(f[lang].length > 20, f.id);
    assert.match(drawRouter(f, {lang}), /^<svg[\s\S]*<\/svg>$/);
  }
});

test('the 算法 film script matches the walkthrough (scripts/make-algo-film.mjs --check)', () => {
  execFileSync(process.execPath, [new URL('../scripts/make-algo-film.mjs', import.meta.url).pathname, '--check']);
});
