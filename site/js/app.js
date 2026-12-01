import {createPythonLab} from '../python-lab/python-lab.js';
// Page bootstrap: language, sections, figures, worked table, lab, film player, challenges, quiz, slides.
import {prepareFixtures, makeState, analyse, fmt, frac} from './domain.js';
import {Board, netColor, ramp, escapeText as E} from './board.js';
import {TEXT, REPO, TEACHER} from './content.js';
import {createLab} from './lab.js';
import {createPlayer} from './player.js';
import {CHALLENGES, grade} from './grade.js';

const params = new URLSearchParams(location.search);
const lang = params.get('lang') === 'en' ? 'en' : 'zh';
const T = TEXT[lang];
document.documentElement.lang = T.lang;
document.title = `${T.title} · Congestion Lesson 04`;

async function data(path) { const r = await fetch(path); if (!r.ok) throw new Error(`${path} (HTTP ${r.status})`); return r.json(); }
const store = {
  get() { try { return JSON.parse(localStorage.getItem('rudy-progress') || '{}'); } catch { return {}; } },
  set(v) { try { localStorage.setItem('rudy-progress', JSON.stringify(v)); } catch { /* storage unavailable: progress is per page view */ } },
};
const links = html => html.replace('href="REPO"', `href="${REPO}"`).replace('href="TEACHER"', `href="${TEACHER}"`);

function figure(fixtures, kind) {
  const F = fixtures;
  const v = (fx, pl, extra) => ({...makeState(F[fx], pl), showBoxes: 'none', highlights: {}, ...extra});
  const views = {
    grid: v('teacher', 'spread', {layer: 'demand', highlights: {indices: true, values: true}}),
    box: v('teacher', 'spread', {layer: 'none', selectedNet: 'ABCD', showBoxes: 'selected', visibleNets: ['ABCD'], highlights: {flylines: true}}),
    edge: v('edge', 'online', {layer: 'none', selectedNet: 'PQ', showBoxes: 'selected', highlights: {edge: {x: 3}, tilesOf: 'PQ'}}),
    tiles: v('teacher', 'spread', {layer: 'none', selectedNet: 'ABCD', showBoxes: 'selected', visibleNets: ['ABCD'], highlights: {corners: 1, tilesOf: 'ABCD'}}),
    deposit: v('teacher', 'spread', {layer: 'demand', upto: 5, selectedNet: 'ABCD', showBoxes: 'selected', highlights: {tilesOf: 'ABCD', values: true}}),
    overflow: v('teacher', 'spread', {layer: 'overflow', highlights: {values: true, overflowMarks: true}}),
  };
  return Board(views[kind], {width: 560, height: 480, lang, compact: true, id: `fig-${kind}`});
}

const tileStr = t => `(${t.i}, ${t.j})`;
function workedTable(fixtures) {
  const s = makeState(fixtures.teacher, 'spread');
  const a = analyse(s);
  const th = T.th;
  return `<div class="table-wrap"><table class="contrib"><thead><tr><th>${th.net}</th><th>${th.pins}</th><th>${th.w}</th><th>${th.h}</th><th>${th.hpwl}</th><th>${th.lo}</th><th>${th.hi}</th><th>${th.tiles}</th><th>${th.share}</th></tr></thead><tbody>
  ${a.nets.map((n, i) => `<tr><td><span class="nettag" style="--c:${netColor(n.id, i)}">${n.id}</span></td><td>${n.pins.map(p => `${p}(${fmt(s.positions[p].x)},${fmt(s.positions[p].y)})`).join(' ')}</td><td>${fmt(n.bbox.w)}</td><td>${fmt(n.bbox.h)}</td><td><b>${fmt(n.hpwl)}</b></td><td>${tileStr(n.lo)}</td><td>${tileStr(n.hi)}</td><td>${n.tiles.length}</td><td><b>${frac(n.share)}</b></td></tr>`).join('')}
  </tbody><tfoot><tr><td colspan="4">${lang === 'zh' ? '总和' : 'total'}</td><td><b>${fmt(a.totalHpwl)}</b></td><td colspan="4"></td></tr></tfoot></table></div>`;
}

function demandGrid(fixtures) {
  const a = analyse(makeState(fixtures.teacher, 'spread'));
  const G = a.G, th = T.th;
  const rows = [];
  for (let j = G.ny - 1; j >= 0; j--) rows.push(`<tr><th>y = ${j}</th>${Array.from({length: G.nx}, (_, i) => `<td>${frac(a.demand[i][j])}</td>`).join('')}</tr>`);
  return `<div class="table-wrap"><table class="contrib"><thead><tr><th>${th.demand}</th>${Array.from({length: G.nx}, (_, i) => `<th>x = ${i}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

function capacityTable(fixtures) {
  const th = T.th;
  const row = c => { const m = analyse(makeState(fixtures.teacher, 'spread', {capacity: c})).metrics; return `<tr><td>C = ${c}</td><td>${frac(m.sumDemand)}</td><td><b>${frac(m.total)}</b></td><td>${frac(m.max)}</td><td>${m.count}</td></tr>`; };
  return `<div class="table-wrap"><table class="contrib"><thead><tr><th>${th.cap}</th><th>${th.sum}</th><th>${th.total}</th><th>${th.max}</th><th>${th.count}</th></tr></thead><tbody>${row(2)}${row(1)}</tbody></table></div>`;
}

function compareTable(fixtures) {
  const th = T.th, names = T.lab.presetName ?? {};
  const rows = [];
  for (const pl of ['spread', 'cluster', 'boundary']) for (const model of ['P', 'A']) {
    const a = analyse(makeState(fixtures.teacher, pl, {model}));
    const m = a.metrics;
    rows.push(`<tr><td>${E(names[pl] ?? pl)}</td><td>${model}</td><td>${fmt(a.totalHpwl)}</td><td>${fmt(m.sumDemand, 3)}</td><td><b>${fmt(m.total, 3)}</b></td><td>${fmt(m.max, 3)}</td><td>${m.count}</td></tr>`);
  }
  return `<div class="table-wrap"><table class="contrib"><thead><tr><th>${th.placement}</th><th>${th.model}</th><th>${th.hpwl}</th><th>${th.sum}</th><th>${th.total}</th><th>${th.max}</th><th>${th.count}</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

// 03.7 at scale: RUDY against a router (data from research/at-scale/rudy_vs_router.py, site/data/atscale.json)
let ATSCALE = null;
function heatSvg(m, mode, label, hot) {
  const nx = m.length, ny = m[0].length, c = 10, mx = Math.max(...m.flat());
  const cells = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const fill = mode === 'agree' ? ({both: '#0f6b5c', est: '#c9a24a', ref: '#a33b3b'}[m[i][j]] ?? '#e8e2d6') : ramp(m[i][j] / mx);
    cells.push(`<rect x="${i * c}" y="${(ny - 1 - j) * c}" width="${c}" height="${c}" fill="${fill}"/>`);
  }
  return `<figure class="scale-map"><svg viewBox="0 0 ${nx * c} ${ny * c}" role="img" aria-label="${E(label)}">${cells.join('')}</svg><figcaption>${label}</figcaption></figure>`;
}
function topSet(m, frac = 0.1) {
  const flat = m.flat().map((v, k) => [v, k]).sort((a, b) => b[0] - a[0]);
  return new Set(flat.slice(0, Math.round(frac * flat.length)).map(x => x[1]));
}
function atScale() {
  const A = T.atscale;
  if (!ATSCALE) return `<p>${A.intro}</p><p class="muted">${A.missing}</p>`;
  const ex = ATSCALE.example, S = ATSCALE.summary, ny = ex.ny;
  const tE = topSet(ex.P), tR = topSet(ex.routed);
  const agree = ex.P.map((col, i) => col.map((_, j) => { const k = i * ny + j, a = tE.has(k), b = tR.has(k); return a && b ? 'both' : a ? 'est' : b ? 'ref' : ''; }));
  const f = (o, d = 2) => `${o.mean.toFixed(d)} <span class="muted">(${o.min.toFixed(d)}–${o.max.toFixed(d)})</span>`;
  const rows = ['P', 'A', 'A+RISA', 'pinDensity'].map(n => `<tr><td>${E(A.names[n])}</td><td>${f(S.spearman[n])}</td><td>${f(S.spearmanBusy[n])}</td><td><b>${f(S.hotspot10[n])}</b></td></tr>`).join('');
  const run = ATSCALE.runs[0];
  return `<p>${A.intro}</p><p>${A.setup(run)}</p>
  <div class="scale-maps">${heatSvg(ex.P, 'heat', A.mapP)}${heatSvg(ex.routed, 'heat', A.mapR)}${heatSvg(agree, 'agree', A.mapAgree)}</div>
  <p class="scale-key"><span style="--k:#0f6b5c"></span>${A.keyBoth}<span style="--k:#c9a24a"></span>${A.keyEst}<span style="--k:#a33b3b"></span>${A.keyRef}</p>
  <p>${A.tableIntro(ATSCALE.seeds.length)}</p>
  <div class="table-wrap"><table class="contrib"><thead><tr><th>${A.th[0]}</th><th>${A.th[1]}</th><th>${A.th[2]}</th><th>${A.th[3]}</th></tr></thead><tbody>${rows}</tbody></table></div>
  <ul>${A.findings(S, ATSCALE.runs).map(x => `<li>${x}</li>`).join('')}</ul>
  <p class="callout">${A.caveat}</p>`;
}

function partBody(id, fixtures) {
  if (id === 'atscale') return atScale();
  if (id === 'background') return T.background.map(p => `<p>${p}</p>`).join('');
  if (id === 'definitions') return `<div class="defs">${T.defs.map(d => `<article class="def"><div class="fig">${figure(fixtures, d.fig)}</div><h4>${d.term}</h4><p>${d.text}</p></article>`).join('')}</div>`;
  if (id === 'worked') return `<p>${T.workedIntro}</p>${workedTable(fixtures)}${demandGrid(fixtures)}<p class="callout">${T.workedNote}</p>`;
  if (id === 'capacity') return `<p>${T.capacityIntro}</p>${capacityTable(fixtures)}<p class="callout">${T.capacityNote}</p>`;
  if (id === 'compare') return `<p>${T.compareIntro}</p>${compareTable(fixtures)}<p>${T.compareNote}</p><p class="callout">${T.boundaryNote}</p>`;
  if (id === 'pseudocode') return `<pre class="code">${E(T.pseudo)}</pre><ul>${T.pseudoNotes.map(n => `<li>${n}</li>`).join('')}</ul>`;
  return '';
}

function challengeCard(ch) {
  const c = T.ch[ch.id], ui = T.chUi;
  const field = k => {
    if (c.options && (k === 'cause')) return `<fieldset><legend>${E(c.labels[k])}</legend>${Object.entries(c.options).map(([v, l]) => `<label><input type="radio" name="${ch.id}-${k}" value="${v}"> ${E(l)}</label>`).join('')}</fieldset>`;
    if (c.options && k === 'reasons') return `<fieldset><legend>${E(c.labels[k])}</legend>${Object.entries(c.options).map(([v, l]) => `<label><input type="checkbox" name="${ch.id}-${k}" value="${v}"> ${E(l)}</label>`).join('')}</fieldset>`;
    return `<label class="numfield">${E(c.labels[k])} <input type="text" inputmode="decimal" name="${ch.id}-${k}" autocomplete="off"></label>`;
  };
  return `<article class="challenge" id="${ch.id}" data-id="${ch.id}">
    <header><h3>${E(c.title)}</h3><span class="tag cat">${E(T.cat[ch.category])}</span><span class="tag diff d${ch.difficulty}">${E(T.diff[ch.difficulty])}</span><span class="tag progress" data-k="progress"></span></header>
    <p class="goal"><b>${ui.goal}:</b> ${E(c.goal)}</p><p>${E(c.prompt)}</p>
    <form>${(ch.fields ?? []).map(field).join('')}
      <div class="ch-actions">${ch.kind === 'state' ? `<button type="button" data-a="start">${ui.start}</button>` : ''}<button type="submit" class="primary">${ui.check}</button><button type="button" data-a="hint">${ui.hint1}</button><button type="button" data-a="answer">${ui.showAnswer}</button><button type="reset">${ui.retry}</button></div>
    </form>
    <div class="ch-hints" data-k="hints"></div><div class="ch-result" data-k="result" aria-live="polite"></div></article>`;
}

function wireChallenges(root, fixtures, lab) {
  const progress = store.get();
  const paint = () => root.querySelectorAll('.challenge').forEach(el => {
    const p = progress[el.dataset.id];
    const badge = el.querySelector('[data-k="progress"]');
    badge.textContent = p?.done ? (p.studied ? T.chUi.studied : T.chUi.independent) : T.chUi.notYet;
    badge.className = `tag progress ${p?.done ? (p.studied ? 'studied' : 'indep') : ''}`;
  });
  root.querySelectorAll('.challenge').forEach(el => {
    const ch = CHALLENGES.find(c => c.id === el.dataset.id), c = T.ch[ch.id];
    let hintLevel = 0;
    const form = el.querySelector('form');
    const answers = () => {
      const out = {};
      for (const k of ch.fields ?? []) {
        const inputs = [...form.querySelectorAll(`[name="${ch.id}-${k}"]`)];
        if (inputs[0]?.type === 'checkbox') out[k] = inputs.filter(i => i.checked).map(i => i.value);
        else if (inputs[0]?.type === 'radio') out[k] = inputs.find(i => i.checked)?.value ?? null;
        else out[k] = inputs[0]?.value ?? '';
      }
      return out;
    };
    form.addEventListener('submit', e => {
      e.preventDefault();
      const needsLab = ch.kind === 'state';
      const state = needsLab ? (lab.activeChallenge() === ch.id ? lab.getState() : null) : null;
      const g = grade(ch.id, {state, answers: answers(), fixtures});
      const names = c.check ?? Object.fromEntries((ch.fields ?? []).map(k => [k, c.labels[k] ?? k]));
      const res = el.querySelector('[data-k="result"]');
      if (g.pass) {
        progress[ch.id] = {...(progress[ch.id] ?? {}), done: true, studied: Boolean(progress[ch.id]?.sawAnswer)};
        store.set(progress);
        res.className = 'ch-result ok';
        res.innerHTML = `<b>${T.chUi.pass}</b> ${E(c.explain)}`;
      } else {
        res.className = 'ch-result bad';
        res.innerHTML = `<b>${T.chUi.fail}</b> ${g.checks.map(x => `<span class="${x.ok ? 'okc' : 'badc'}">${x.ok ? '✓' : '✗'} ${E(names[x.key] ?? x.key)}${x.got !== undefined && !x.ok ? ` (${fmt(x.got, 4)})` : ''}</span>`).join(' ')}`;
      }
      paint();
    });
    form.addEventListener('reset', () => { el.querySelector('[data-k="result"]').textContent = ''; hintLevel = 0; el.querySelector('[data-k="hints"]').innerHTML = ''; el.querySelector('[data-a="hint"]').textContent = T.chUi.hint1; if (ch.kind === 'state') lab.setup(ch); });
    el.addEventListener('click', e => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'start') { lab.setup(ch); document.getElementById('lab').scrollIntoView(); }
      if (a === 'hint' && hintLevel < 2) {
        el.querySelector('[data-k="hints"]').innerHTML += `<p class="hint">${hintLevel === 0 ? T.chUi.hint1 : T.chUi.hint2}: ${E(c.hints[hintLevel])}</p>`;
        hintLevel++;
        e.target.textContent = hintLevel === 1 ? T.chUi.hint2 : T.chUi.hint2;
        e.target.disabled = hintLevel >= 2;
      }
      if (a === 'answer') {
        progress[ch.id] = {...(progress[ch.id] ?? {}), sawAnswer: true}; store.set(progress);
        el.querySelector('[data-k="hints"]').innerHTML += `<p class="answer">${E(c.answer)}</p>`;
        paint();
      }
    });
  });
  paint();
}

function wireQuiz(root) {
  root.querySelectorAll('.quiz-item').forEach((el, i) => el.addEventListener('change', e => {
    const q = T.quiz[i], pick = Number(e.target.value);
    const fb = el.querySelector('.fb');
    fb.className = `fb ${pick === q.ok ? 'ok' : 'bad'}`;
    fb.textContent = `${pick === q.ok ? '✓' : '✗'} ${q.why}`;
  }));
}

function wireSlides(root, manifest) {
  const slides = manifest?.[lang] ?? manifest?.zh;
  if (!slides?.length) { root.querySelector('.slide-view').textContent = '—'; return; }
  let i = 0;
  const show = () => {
    const s = slides[i];
    root.querySelector('.slide-img').src = s.img; root.querySelector('.slide-img').alt = s.title;
    root.querySelector('.slide-notes-text').textContent = s.notes;
    root.querySelector('.slide-page').textContent = T.page(i + 1, slides.length);
  };
  root.querySelector('[data-a="prev"]').addEventListener('click', () => { i = Math.max(0, i - 1); show(); });
  root.querySelector('[data-a="next"]').addEventListener('click', () => { i = Math.min(slides.length - 1, i + 1); show(); });
  show();
}

const sec = (id, no, title, intro, body, cls = '') => `<section id="${id}" class="section ${cls}"><div class="wrap">
  <div class="section-head"><div><p class="eyebrow">${no} / ${E(T.nav.find(n => n[0] === id)?.[1] ?? '')}</p><h2>${title}</h2></div>${intro ? `<p>${intro}</p>` : ''}</div>${body}</div></section>`;
const BRAND = '<svg viewBox="0 0 26 26" aria-hidden="true"><rect x="4.5" y="7.5" width="17" height="11" fill="none" stroke="#0f6b5c" stroke-width="1.4" stroke-dasharray="3 2"/><circle cx="4.5" cy="18.5" r="2.6" fill="#fffdf8" stroke="#0f6b5c" stroke-width="1.4"/><circle cx="21.5" cy="7.5" r="2.6" fill="#fffdf8" stroke="#0f6b5c" stroke-width="1.4"/><circle cx="12" cy="12" r="2.2" fill="#946a17"/></svg>';

function wireNav() {
  const links = [...document.querySelectorAll('.module-nav a')];
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(entries => entries.forEach(en => {
    if (en.isIntersecting) links.forEach(a => a.classList.toggle('active', a.hash === `#${en.target.id}`));
  }), {rootMargin: '-45% 0px -50% 0px'});
  links.forEach(a => { const el = document.querySelector(a.hash); if (el) io.observe(el); });
}

async function main() {
  const app = document.getElementById('app');
  app.textContent = T.loading;
  const [fx, films] = await Promise.all([data('data/fixtures.json'), data('data/films/index.json')]);
  const slidesManifest = await data('slides/manifest.json').catch(() => null);
  ATSCALE = await data('data/atscale.json').catch(() => null);
  const fixtures = prepareFixtures(fx);
  const other = lang === 'zh' ? 'en' : 'zh';
  app.innerHTML = `
  <a class="skip" href="#main">${lang === 'zh' ? '跳到正文' : 'Skip to content'}</a>
  <header class="topbar"><div class="wrap"><a class="brand" href="./${lang === 'en' ? '?lang=en' : ''}">${BRAND}<span class="brand-name">Congestion Lesson 04</span><span class="brand-sub">${E(T.title)}</span></a>
    <nav class="topnav" aria-label="${lang === 'zh' ? '页面' : 'Page'}"><a href="#films">${E(T.nav[1][1])}</a><a href="#lab">${E(T.nav[4][1])}</a><a href="#challenges">${E(T.nav[5][1])}</a><a href="${REPO}">GitHub</a></nav>
    <div class="lang-switch" role="group" aria-label="Language">${lang === 'zh' ? '<span aria-current="true" lang="zh-CN">中文</span><a href="?lang=en" lang="en">EN</a>' : '<a href="?lang=zh" lang="zh-CN">中文</a><span aria-current="true" lang="en">EN</span>'}</div></div></header>
  <nav class="module-nav" aria-label="${lang === 'zh' ? '本课各部分' : 'Sections'}"><div class="wrap">${T.nav.map(([id, l, n]) => `<a href="#${id}"><span>${n}</span>${E(l)}</a>`).join('')}</div></nav>
  <main id="main">
  <header class="mod-hero"><div class="wrap"><div><p class="eyebrow">${E(T.eyebrow)}</p><h1>${E(T.title)}</h1><p class="sub">${E(T.heroSub)}</p><p class="byline">${E(T.meta)}</p></div>
    <aside class="factbox"><dl>${T.facts.map(([k, v]) => `<dt>${E(k)}</dt><dd>${E(v)}</dd>`).join('')}</dl></aside></div></header>
  ${sec('goals', '01', T.outcomesTitle, '', `<div class="grid-2"><div><ol class="objectives">${T.outcomes.map(o => `<li>${o}</li>`).join('')}</ol></div>
    <div><h3>${T.problemTitle}</h3><div class="problem">${T.problem.map(([k, v]) => `<div><b>${E(k)}</b><p>${E(v)}</p></div>`).join('')}</div></div></div>`)}
  ${sec('films', '02', T.filmsTitle, T.filmsIntro, '<div data-k="player"></div>', 'dark')}
  ${sec('lesson', '03', T.lessonTitle, '', `<div class="lesson-layout"><nav class="lesson-toc">${T.parts.map(([id, t], i) => `<a href="#${id}"><span>03.${i + 1}</span>${E(t)}</a>`).join('')}</nav>
    <div class="prose wide">${T.parts.map(([id, t], i) => `<div class="lesson-part" id="${id}"><span class="part-no">03.${i + 1}</span><h3>${t}</h3>${partBody(id, fixtures)}</div>`).join('')}</div></div>`)}
  ${sec('slides', '04', T.slidesTitle, `${T.slidesIntro} <a href="slides/rudy-slides.${lang}.pdf">${T.slidesPdf}</a> · <a href="slides/rudy-slides.${lang}.pptx">${T.slidesPptx}</a>`,
    `<div class="slides slide-view"><div class="slide-bar"><button type="button" class="btn small" data-a="prev">${T.prev}</button><span class="pageno slide-page"></span><button type="button" class="btn small" data-a="next">${T.next}</button></div>
     <div class="slide-stage"><img class="slide-img" alt="" width="1600" height="900"></div><div class="slide-notes"><h4>${lang === 'zh' ? '讲稿' : 'Notes'}</h4><p class="slide-notes-text"></p></div></div>`)}
  ${sec('lab', '05', T.labTitle, T.labIntro, '<div data-k="lab" class="lab"></div>', 'dark')}
  ${sec('challenges', '06', T.challengesTitle, T.challengesIntro, `<div class="challenges">${CHALLENGES.map(challengeCard).join('')}</div>`)}
  ${sec('quiz', '07', T.quizTitle, '', T.quiz.map((q, i) => `<fieldset class="quiz-item"><legend><span>${String(i + 1).padStart(2, '0')}</span> ${E(q.q)}</legend>${q.a.map((a, j) => `<label><input type="radio" name="quiz-${i}" value="${j}"> ${E(a)}</label>`).join('')}<p class="fb" aria-live="polite"></p></fieldset>`).join(''))}
  ${sec('python', '08', T.pythonTitle, T.pythonIntro, `<div data-python-lab></div><details class="offline-practice"><summary>${lang === 'zh' ? '离线练习与下载（可选）' : 'Offline practice and download (optional)'}</summary><ol class="objectives">${T.pythonSteps.map(s => `<li>${s}</li>`).join('')}</ol><p class="btn-row"><a class="btn" href="downloads/rudy-python.zip" download>${T.pythonDownload}</a></p><p class="small muted">${T.pythonNote}</p></details>`)}
  ${sec('mistakes', '09', T.mistakesTitle, '', `<div class="mistakes">${T.mistakes.map(([a, b]) => `<div class="mistake"><h4>${a}</h4><p>${b}</p></div>`).join('')}</div>
    <div class="limits"><h3>${T.limitsTitle}</h3><ul class="prose">${T.limits.map(l => `<li>${l}</li>`).join('')}</ul></div>`)}
  ${sec('repro', '10', T.reproTitle, '', `<div class="grid-2"><div class="prose">${T.repro.map(p => `<p>${links(p)}</p>`).join('')}</div><div><h3>${T.sourcesTitle}</h3><ul class="credits-list">${T.sources.map(s => `<li>${links(s)}</li>`).join('')}</ul></div></div>`)}
  </main>
  <footer class="footer"><div class="wrap"><p>${T.footer}</p><p><a href="${REPO}">GitHub</a> · <a href="?lang=${other}">${T.switchTo}</a></p></div></footer>`;
  const lab = createLab(app.querySelector('[data-k="lab"]'), {fixtures, text: T, lang});
  window.rudyLab = lab; // exposed for the browser tests
  window.rudyPlayer = createPlayer(app.querySelector('[data-k="player"]'), {fixtures, films, text: T, lang, lab});
  wireChallenges(app.querySelector('#challenges'), fixtures, lab);
  wireQuiz(app.querySelector('#quiz'));
  wireSlides(app.querySelector('#slides'), slidesManifest);
  wireNav();
  await createPythonLab(app.querySelector('[data-python-lab]'), {lang});
  await window.rudyPlayer.ready.catch(e => console.error(e));
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
  window.appReady = true;
}

main().catch(e => {
  document.getElementById('app').innerHTML = `<p class="fatal">${E(T.loadError)}${E(String(e.message ?? e))}</p>`;
  window.appError = String(e);
  console.error(e);
});
