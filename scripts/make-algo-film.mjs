// Writes content/films/algo.json (the 算法 film) from the walkthrough frames in site/js/router-walk.js, so the film,
// the lesson stepper (03.8) and the algorithm slide tell the same story with the same numbers. Run before build-films.mjs.
import {writeFileSync, readFileSync} from 'node:fs';
import {routerFrames} from '../site/js/router-walk.js';

const {frames, wl, hpwlTiles, overflows} = routerFrames();
const TITLE = {
  design: ['一个小例子：6 × 4 个格，容量 1', 'A tiny example: 6 × 4 tiles, capacity 1'], rudy: ['RUDY：布线之前的估计', 'RUDY: the estimate before routing'],
  split: ['拆成两点连接', 'Split into two-pin connections'], patterns: ['几种形状，按边算代价', 'A few shapes, priced edge by edge'],
  compare: ['估计和布线结果并排', 'Estimate and routed result side by side'],
};
const title = f => TITLE[f.id] ?? (f.id.startsWith('rip') ? [`第 ${f.id.slice(3)} 轮：拆线重布`, `Round ${f.id.slice(3)}: rip up and reroute`]
  : [`第 ${f.id.slice(5)} 轮结束`, `End of round ${f.id.slice(5)}`]);
const chapter = f => (f.id === 'design' || f.id === 'rudy' ? '01' : f.id === 'split' || f.id === 'patterns' ? '02' : f.id === 'compare' ? '04' : '03');

// Split a frame's text into caption lines: zh at "。", en at ". " / ": "-free sentence ends; if the counts differ, keep one pair.
function lines(f) {
  const zh = f.zh.split(/(?<=。)/).map(s => s.trim()).filter(Boolean);
  const en = f.en.split(/(?<=\.)\s+(?=[A-Z0-9“(])/).map(s => s.trim()).filter(Boolean);
  if (zh.length === en.length) return zh.map((z, i) => ({zh: z, en: en[i]}));
  return [{zh: f.zh, en: f.en}];
}

const cues = [{id: 'g00', chapter: '01', layout: 'board', scene: 'router_walk', frame: 0, title: {zh: '算法：从 RUDY 估计到协商布线', en: 'The algorithm: from the RUDY estimate to negotiated routing'},
  lines: [{zh: 'RUDY 在布线之前猜哪里会挤。真正的布线器又是怎样把线放下去的？', en: 'RUDY guesses where it will be crowded before routing. How does a real router lay the wires?', hold: 3},
    {zh: '这一片一步一步走：估计、拆分、挑路、一轮一轮地协商。', en: 'Step by step: estimate, split, pick paths, and negotiate round after round.', hold: 3}]}];
frames.forEach((f, k) => cues.push({id: `g${String(k + 1).padStart(2, '0')}`, chapter: chapter(f), layout: 'board', scene: 'router_walk', frame: k,
  title: {zh: title(f)[0], en: title(f)[1]}, lines: lines(f).map(l => ({...l, hold: 2.5}))}));
cues.push({id: 'g99', chapter: '04', layout: 'board', scene: 'router_walk', frame: frames.length - 1, title: {zh: '小结', en: 'Summary'},
  lines: [{zh: `RUDY 一遍扫完，便宜到布局的每一步都能用；布线器协商了 ${overflows.length} 轮，溢出 ${overflows.join(' → ')}，用线 ${wl} 格，比 HPWL 之和 ${hpwlTiles} 多。`, en: `RUDY takes one pass, cheap enough for every placement step; the router negotiated for ${overflows.length} rounds, overflow ${overflows.join(' → ')}, using ${wl} tiles of wire, more than the HPWL sum ${hpwlTiles}.`, hold: 4},
    {zh: '在网页的 03.8 节可以逐步重看这个过程。', en: 'Step through it again in part 03.8 of the lesson page.', hold: 3}]});
const film = {id: 'algo', kind: 'reading', title: {zh: '算法 · 从估计到协商布线', en: 'Algorithm · From estimate to negotiated routing'},
  chapters: {'01': {zh: '一 · RUDY 估计', en: 'I · The RUDY estimate'}, '02': {zh: '二 · 拆分与模式', en: 'II · Connections and patterns'}, '03': {zh: '三 · 协商', en: 'III · Negotiation'}, '04': {zh: '四 · 对照', en: 'IV · Side by side'}},
  cues};
const out = JSON.stringify(film, null, 1) + '\n';
const path = new URL('../content/films/algo.json', import.meta.url);
if (process.argv.includes('--check')) {
  if (readFileSync(path, 'utf8') !== out) { console.error('content/films/algo.json is out of date: run node scripts/make-algo-film.mjs'); process.exit(1); }
} else writeFileSync(path, out);
console.log(`algo: ${cues.length} cues, ${cues.reduce((a, c) => a + c.lines.length, 0)} lines`);
