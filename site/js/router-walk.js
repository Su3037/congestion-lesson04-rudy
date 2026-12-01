// Frames of the "from RUDY to a negotiated route" walkthrough (lesson part 03.8, slide 14 and the 算法 film).
// Every number in the text is read from the traced run in router.js; drawRouter() draws a frame in the film palette.
import {route, rudyTiles, tileUsage, edgesOf, patterns} from './router.js';
import {THEME, ramp, escapeText as E} from './board.js';

export const EXAMPLE = {nx: 6, ny: 4, cap: 1, nets: [
  {id: 'N1', pins: [[0, 0], [4, 2], [2, 2]]}, {id: 'N2', pins: [[4, 3], [5, 1]]}, {id: 'N3', pins: [[3, 1], [0, 2]]},
  {id: 'N4', pins: [[5, 2], [0, 0]]}, {id: 'N5', pins: [[3, 1], [2, 2]]}]};
const COLORS = {N1: '#76cbb5', N2: '#d9b06c', N3: '#a18bc0', N4: '#86a9e0', N5: '#d99a9a'};

export const PSEUDO = {
  zh: ['用曼哈顿最小生成树把每个线网拆成两引脚连接', '对轮次 r = 1, 2, …：pf ← 0.5 × 2^(r−1)', '  对每个连接 c（按顺序）：', '    拆掉 c 原来的路径（rip-up）', '    在 L、Z、U 模式里选代价最小的：Σ (1 + 历史) × (1 + pf × 超出)', '    放下这条路径（reroute），更新各条格边的用量', '  每条超过容量的格边：历史 += 1', '  若没有溢出：停止'],
  en: ['split every net into two-pin connections with a Manhattan MST', 'for round r = 1, 2, …: pf ← 0.5 × 2^(r−1)', '  for each connection c (in order):', '    remove c’s old path (rip-up)', '    pick the cheapest L, Z or U: Σ (1 + hist) × (1 + pf × excess)', '    lay the path (reroute) and update every tile edge’s usage', '  every tile edge over capacity: history += 1', '  if nothing overflows: stop'],
};

const t2 = ([i, j]) => `(${i}, ${j})`;
const f2 = v => (Math.round(v * 100) / 100).toString();
// every tile at the maximum (ties included), in (i, j) order
const topTiles = m => { const all = m.flatMap((col, i) => col.map((v, j) => ({i, j, v}))); const mx = Math.max(...all.map(t => t.v)); return all.filter(t => t.v > mx - 1e-9); };
const edgeName = (e, lang) => { const [i, j] = e.slice(1).split(',').map(Number); return e[0] === 'h' ? `${t2([i, j])}–${t2([i + 1, j])}` : `${t2([i, j])}–${t2([i, j + 1])}`; };

export function routerFrames(design = EXAMPLE) {
  const R = route(design), T = R.trace, rudy = rudyTiles(design), used = tileUsage(design, R.usage);
  const conn = n => R.conns[n];
  const fr = [];
  const pinsCount = design.nets.reduce((a, n) => a + n.pins.length, 0);
  const hpwlTiles = design.nets.reduce((a, n) => { const xs = n.pins.map(p => p[0]), ys = n.pins.map(p => p[1]); return a + Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys); }, 0);
  const wl = Object.values(R.usage).reduce((a, u) => a + u, 0);
  const rTop = topTiles(rudy), uTop = topTiles(used);
  const inside = uTop.every(u => rTop.some(r => r.i === u.i && r.j === u.j));
  fr.push({id: 'design', lines: [], draw: {flylines: true},
    zh: `${design.nets.length} 个线网、${pinsCount} 个引脚，放在 ${design.nx} × ${design.ny} 个布线格里（引脚按所在的格画在格中心）。相邻两格之间的“格边”只能走 ${design.cap} 条线：这就是容量。`,
    en: `${design.nets.length} nets and ${pinsCount} pins on ${design.nx} × ${design.ny} routing tiles (each pin drawn at the centre of its tile). The edge between two neighbouring tiles carries at most ${design.cap} wire: that is the capacity.`});
  fr.push({id: 'rudy', lines: [], draw: {heat: rudy, values: true, flylines: true},
    zh: `布线之前，RUDY 先估计：每个线网的 HPWL 平均分给它盒子里的格（本课的模型 P，这里以格为单位）。估计最挤的是 ${rTop.map(x => t2([x.i, x.j])).join('、')} 这 ${rTop.length} 格，各 ${f2(rTop[0].v)}。估计只扫一遍，一根线都不画。`,
    en: `Before routing, RUDY estimates: each net's HPWL is shared equally over the tiles of its box (this lesson's model P, in tile units). The busiest are the ${rTop.length} tiles ${rTop.map(x => t2([x.i, x.j])).join(', ')}, ${f2(rTop[0].v)} each. One pass, and not a single wire drawn.`});
  const n1 = R.conns.filter(c => c.net === 'N1');
  fr.push({id: 'split', lines: [0], draw: {conns: true},
    zh: `布线器先把多引脚线网拆成两引脚连接：N1 的三个引脚用曼哈顿最小生成树拆成 ${n1.map(c => `${t2(c.s)}–${t2(c.t)}`).join(' 和 ')}。一共 ${R.conns.length} 个连接，要一个一个地找路。`,
    en: `The router first splits multi-pin nets into two-pin connections: N1's three pins become ${n1.map(c => `${t2(c.s)}–${t2(c.t)}`).join(' and ')} by a Manhattan minimum spanning tree. ${R.conns.length} connections in all, each needing a path.`});
  // candidate patterns for the longest connection in round 1
  const longest = R.conns.reduce((b, c, k) => (Math.abs(c.s[0] - c.t[0]) + Math.abs(c.s[1] - c.t[1]) > Math.abs(R.conns[b].s[0] - R.conns[b].t[0]) + Math.abs(R.conns[b].s[1] - R.conns[b].t[1]) ? k : b), 0);
  const d1 = T[0].decisions[longest];
  fr.push({id: 'patterns', lines: [4], draw: {round: 0, upto: longest, cands: {conn: longest, list: d1.cands, chosen: d1.chosen}},
    zh: `每个连接只在几种“模式”里挑：两种 L 形、盒子里的 Z 形、最多绕出盒子 ${2} 格的 U 形。一条格边的代价 = (1 + 历史) × (1 + pf × 用了它就超出的量)。第 1 轮 pf = ${T[0].pf}：${conn(longest).id} 的 ${d1.cands.length} 种模式代价是 ${d1.cands.map(c => `${c.name} ${f2(c.cost)}`).join('、')}，选 ${d1.chosen}。`,
    en: `Each connection chooses among a few patterns: two Ls, Zs inside the box, and Us that leave the box by up to ${2} tiles. A tile edge costs (1 + history) × (1 + pf × the excess if used). Round 1, pf = ${T[0].pf}: ${conn(longest).id}'s ${d1.cands.length} patterns cost ${d1.cands.map(c => `${c.name} ${f2(c.cost)}`).join(', ')}; it takes ${d1.chosen}.`});
  T.forEach((tr, r) => {
    const changed = tr.decisions.filter(x => x.changed).map(x => `${conn(x.conn).id} → ${x.chosen}`);
    if (r === 0) {
      fr.push({id: 'round1', lines: [1, 2, 5, 6], draw: {round: r},
        zh: `第 1 轮：按顺序给 ${R.conns.length} 个连接各挑一次。挑的时候只看已经放下的线，所以先来的占了好位置。结果有 ${tr.overEdges.length} 条格边超了容量（红色），总溢出 ${tr.overflow}。这些边的“历史”各加 1，下一轮会更贵。`,
        en: `Round 1: each of the ${R.conns.length} connections picks once, in order. Each sees only the wires already laid, so early ones take the good spots. ${tr.overEdges.length} tile edges end over capacity (red), total overflow ${tr.overflow}. Each of them gets history + 1, so it costs more next round.`});
      return;
    }
    // a decision worth showing: the first connection that changed to a U (or else the first change)
    const show = tr.decisions.find(x => x.changed && x.chosen.startsWith('U')) ?? tr.decisions.find(x => x.changed);
    if (show) {
      const old = T[r - 1].paths[show.conn];
      const oldC = show.cands.find(c => c.name === old);
      fr.push({id: `rip${r + 1}`, lines: [3, 4, 5], draw: {round: r, upto: show.conn, cands: {conn: show.conn, list: show.cands, chosen: show.chosen, old}},
        zh: `第 ${r + 1} 轮，pf 翻倍到 ${tr.pf}。轮到 ${conn(show.conn).id}：先把它原来的 ${old} 拆掉，再重新比较。原路现在要 ${f2(oldC.cost)}（经过有历史、已被占用的边），${show.chosen} 只要 ${f2(show.cands.find(c => c.name === show.chosen).cost)}，于是它改走 ${show.chosen}。这就是“协商”：拥挤的地方越来越贵，总有连接愿意让路。`,
        en: `Round ${r + 1}, pf doubles to ${tr.pf}. ${conn(show.conn).id}'s turn: rip up its old ${old} and compare again. The old path now costs ${f2(oldC.cost)} (edges with history, already taken); ${show.chosen} costs ${f2(show.cands.find(c => c.name === show.chosen).cost)}, so it moves to ${show.chosen}. That is the negotiation: crowded edges keep getting dearer until some connection gives way.`});
    }
    fr.push({id: `round${r + 1}`, lines: tr.overflow ? [6] : [7], draw: {round: r},
      zh: `第 ${r + 1} 轮结束：${changed.length ? `改道的有 ${changed.join('、')}。` : ''}${tr.overflow ? `还有 ${tr.overEdges.length} 条格边超容量，溢出 ${tr.overflow}，接着下一轮。` : `溢出 0，所有连接都放下了，停止。`}`,
      en: `End of round ${r + 1}: ${changed.length ? `rerouted ${changed.join(', ')}. ` : ''}${tr.overflow ? `${tr.overEdges.length} tile edges still over capacity, overflow ${tr.overflow}: next round.` : 'overflow 0, every connection fits: stop.'}`});
  });
  fr.push({id: 'compare', lines: [], draw: {compare: {rudy, used}},
    zh: `左边是 RUDY 的估计，右边是布线后每格的实际用量（每条格边的用量平分给它两边的格）。布线总长 ${wl} 格，比 HPWL 之和 ${hpwlTiles} 多 ${wl - hpwlTiles}：多出来的就是拆线网和绕路。实际最忙的是 ${uTop.map(x => t2([x.i, x.j])).join('、')}，用量 ${f2(uTop[0].v)}${inside ? '，正落在 RUDY 标出的热点块里' : '，不在 RUDY 标出的热点块里'}；可热点块里别的格，布线后并不都一样挤。RUDY 在布线前就指出了拥挤的区域，但具体哪一格最挤，要看布线器怎么协商。`,
    en: `Left is RUDY's estimate, right is each tile's routed usage (every tile edge's usage split between its two tiles). The wires total ${wl} tiles, ${wl - hpwlTiles} more than the HPWL sum ${hpwlTiles}: that is the splitting and the detours. The busiest routed tile is ${uTop.map(x => t2([x.i, x.j])).join(', ')}, usage ${f2(uTop[0].v)}${inside ? ', right inside the hotspot block RUDY marked' : ', outside the hotspot block RUDY marked'}; the other tiles of that block do not all end up as crowded. RUDY points at the crowded region before any routing, but which tile ends up busiest depends on how the router negotiates.`});
  return {frames: fr, result: R, rudy, used, wl, hpwlTiles, rounds: T.length, overflows: T.map(t => t.overflow)};
}

export function drawRouter(frame, {design = EXAMPLE, width = 760, height = 560, lang = 'zh'} = {}) {
  const C = THEME, d = frame.draw, R = route(design);
  if (d.compare) {
    const ss0 = Math.min((width - 60) / 2 / design.nx, (height - 90) / design.ny);
    const half = (m, x0, title) => grid(m, x0, Math.max(40, (height - design.ny * ss0) / 2), (width - 60) / 2, height - 90, title, true);
    return `<svg class="router-walk" viewBox="0 0 ${width} ${height}" role="img" aria-label="${E(frame[lang])}" font-family="JetBrains Mono, monospace"><rect width="${width}" height="${height}" fill="${C.bg}"/>${half(d.compare.rudy, 20, lang === 'zh' ? 'RUDY 估计' : 'RUDY estimate')}${half(d.compare.used, width / 2 + 10, lang === 'zh' ? '布线后的用量' : 'routed usage')}</svg>`;
  }
  const pad = 44, s = Math.min((width - 2 * pad) / design.nx, (height - 2 * pad - 30) / design.ny);
  const X = i => pad + (i + 0.5) * s, Y = j => height - pad - (j + 0.5) * s;
  const out = [`<svg class="router-walk" viewBox="0 0 ${width} ${height}" role="img" aria-label="${E(frame[lang])}" font-family="JetBrains Mono, monospace"><rect width="${width}" height="${height}" fill="${C.bg}"/>`];
  for (let i = 0; i < design.nx; i++) for (let j = 0; j < design.ny; j++) {
    const v = d.heat ? d.heat[i][j] : null;
    out.push(`<rect x="${X(i) - s / 2 + 2}" y="${Y(j) - s / 2 + 2}" width="${s - 4}" height="${s - 4}" rx="4" fill="${v !== null ? ramp(v / 2.5) : C.node}" stroke="${C.line}"/>`);
    if (d.values && v !== null) out.push(`<text x="${X(i) + s / 2 - 8}" y="${Y(j) + s / 2 - 10}" fill="${C.ink}" font-size="15" text-anchor="end">${f2(v)}</text>`);
  }
  for (let i = 0; i < design.nx; i++) out.push(`<text x="${X(i)}" y="${height - pad + 22}" fill="${C.tick}" font-size="14" text-anchor="middle">${i}</text>`);
  for (let j = 0; j < design.ny; j++) out.push(`<text x="${pad - 12}" y="${Y(j) + 5}" fill="${C.tick}" font-size="14" text-anchor="end">${j}</text>`);
  const off = n => ((n % 5) - 2) * 4;
  const pathD = (path, n) => {
    const pts = [];
    for (const [k, a, b, c] of path) {
      const seg = k === 'h' ? [[b, a], [c, a]] : [[a, b], [a, c]];
      pts.push(seg);
    }
    return pts.map(([[i0, j0], [i1, j1]]) => `M${X(i0) + off(n)},${Y(j0) + off(n)}L${X(i1) + off(n)},${Y(j1) + off(n)}`).join('');
  };
  if (d.flylines) for (const net of design.nets) for (let k = 1; k < net.pins.length; k++) out.push(`<line x1="${X(net.pins[0][0])}" y1="${Y(net.pins[0][1])}" x2="${X(net.pins[k][0])}" y2="${Y(net.pins[k][1])}" stroke="${COLORS[net.id]}" stroke-width="2" stroke-dasharray="5 6" opacity=".7"/>`);
  if (d.conns) R.conns.forEach((c, n) => out.push(`<line x1="${X(c.s[0])}" y1="${Y(c.s[1])}" x2="${X(c.t[0])}" y2="${Y(c.t[1])}" stroke="${COLORS[c.net]}" stroke-width="3" stroke-dasharray="8 5"/><text x="${0.62 * X(c.s[0]) + 0.38 * X(c.t[0]) + 6}" y="${0.62 * Y(c.s[1]) + 0.38 * Y(c.t[1]) - 8}" fill="${COLORS[c.net]}" font-size="16" font-weight="700">${c.id}</text>`));
  if (d.round !== undefined) {
    const tr = R.trace[d.round];
    const upto = d.upto ?? R.conns.length - 1;
    // paths as they stand after connection `upto` of that round (later ones keep the previous round's path)
    const names = R.conns.map((c, n) => (n < upto || (n === upto && !d.cands)) ? tr.decisions[n].chosen : (d.round > 0 ? R.trace[d.round - 1].paths[n] : null));
    const usage = d.cands ? (upto > 0 ? tr.decisions[upto - 1].usage : (d.round > 0 ? R.trace[d.round - 1].usage : {})) : (d.upto !== undefined ? tr.decisions[upto].usage : tr.usage);
    names.forEach((nm, n) => {
      if (!nm || (d.cands && n === d.cands.conn)) return;
      const p = patterns(R.conns[n].s, R.conns[n].t, design.nx, design.ny).find(x => x.name === nm);
      out.push(`<path d="${pathD(p.path, n)}" stroke="${COLORS[R.conns[n].net]}" stroke-width="5" stroke-linecap="round" fill="none" opacity="${d.cands ? 0.45 : 0.95}"/>`);
    });
    if (d.cands) {
      const c = R.conns[d.cands.conn];
      for (const cand of d.cands.list) {
        const p = patterns(c.s, c.t, design.nx, design.ny).find(x => x.name === cand.name);
        const ch = cand.name === d.cands.chosen, old = cand.name === d.cands.old;
        if (!ch && !old) out.push(`<path d="${pathD(p.path, d.cands.conn)}" stroke="${C.muted}" stroke-width="2" stroke-dasharray="4 6" fill="none" opacity=".55"/>`);
      }
      const P = n => patterns(c.s, c.t, design.nx, design.ny).find(x => x.name === n);
      if (d.cands.old && d.cands.old !== d.cands.chosen) out.push(`<path d="${pathD(P(d.cands.old).path, d.cands.conn)}" stroke="${C.rose}" stroke-width="4" stroke-dasharray="10 6" fill="none"/>`);
      out.push(`<path d="${pathD(P(d.cands.chosen).path, d.cands.conn)}" stroke="${C.gold}" stroke-width="7" stroke-linecap="round" fill="none"/>`);
    }
    // overflowed edges and history marks
    const hist = d.round > 0 ? R.trace[d.round - 1].hist : {};
    const mark = (e, color, w) => {
      const [i, j] = e.slice(1).split(',').map(Number);
      return e[0] === 'h' ? `<line x1="${X(i) + s / 2}" x2="${X(i) + s / 2}" y1="${Y(j) - s * 0.35}" y2="${Y(j) + s * 0.35}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`
        : `<line x1="${X(i) - s * 0.35}" x2="${X(i) + s * 0.35}" y1="${Y(j) - s / 2}" y2="${Y(j) - s / 2}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
    };
    for (const e of Object.keys(hist)) out.push(mark(e, C.gold, 3) + (() => { const [i, j] = e.slice(1).split(',').map(Number); const x = e[0] === 'h' ? X(i) + s / 2 + 6 : X(i) + s * 0.38, y = e[0] === 'h' ? Y(j) - s * 0.38 : Y(j) - s / 2 - 6; return `<text x="${x}" y="${y}" fill="${C.gold}" font-size="13">h${hist[e]}</text>`; })());
    for (const [e, u] of Object.entries(usage)) if (u > design.cap) out.push(mark(e, '#e0564a', 7));
    const ovf = Object.values(usage).reduce((a, u) => a + Math.max(0, u - design.cap), 0);
    out.push(`<text x="${pad}" y="26" fill="${C.ink}" font-size="18">${lang === 'zh' ? `第 ${d.round + 1} 轮 · pf ${tr.pf} · 溢出 ${ovf}` : `round ${d.round + 1} · pf ${tr.pf} · overflow ${ovf}`}</text>`);
  }
  for (const net of design.nets) for (const p of net.pins) out.push(`<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="9" fill="${COLORS[net.id]}" stroke="${C.bg}" stroke-width="2"/>`);
  out.push(`<g font-size="14">${design.nets.map((n, k) => `<circle cx="${width - pad - (design.nets.length - k) * 54 + 8}" cy="20" r="6" fill="${COLORS[n.id]}"/><text x="${width - pad - (design.nets.length - k) * 54 + 18}" y="25" fill="${C.ink}">${n.id}</text>`).join('')}</g>`);
  out.push('</svg>');
  return out.join('');

  function grid(m, x0, y0, w, h, title, vals) {
    const ss = Math.min(w / design.nx, (h - 30) / design.ny);
    const o = [`<text x="${x0}" y="${y0 - 14}" fill="${C.ink}" font-size="17">${E(title)}</text>`];
    const max = Math.max(...m.flat());
    const top = new Set(topTiles(m).map(t => `${t.i},${t.j}`));
    for (let i = 0; i < design.nx; i++) for (let j = 0; j < design.ny; j++) {
      const x = x0 + i * ss, y = y0 + (design.ny - 1 - j) * ss;
      o.push(`<rect x="${x + 1}" y="${y + 1}" width="${ss - 2}" height="${ss - 2}" rx="3" fill="${ramp(m[i][j] / 2.5)}" stroke="${top.has(`${i},${j}`) ? C.ink : C.line}" stroke-width="${top.has(`${i},${j}`) ? 3 : 1}"/>`);
      if (vals) o.push(`<text x="${x + ss / 2}" y="${y + ss / 2 + 5}" fill="${C.ink}" font-size="14" text-anchor="middle">${f2(m[i][j])}</text>`);
    }
    return o.join('') + `<text x="${x0}" y="${y0 + design.ny * ss + 22}" fill="${C.muted}" font-size="13">max ${f2(max)}</text>`;
  }
}

export {edgesOf};
