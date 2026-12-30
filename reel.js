// The timeline as a carousel. The unknown film stays in the middle under its sheet, and a swipe pulls the years past it.
// A native scroller with one snap point per gap takes the swipes. The figures are drawn in a layer above it, from the scroll position.
import {plaster} from './decades.js';
import {openGaps} from './rules.js';
import {el, gapName, load, save} from './ui.js';

const PICTURE = {ratio: 896 / 1024, center: .331, width: .62}; // Where a figure stands in its picture, and how much of the picture it fills.
const SETTLE = 130, TOUCHED = 1200;
// Upright phones: the films further away stand further back on the set, so they are smaller and higher. Per distance .5, 1.5, 2.5, 3.5.
const DEPTH = {out: [0, .16, .3, .4], up: [0, .64, .9, .98], scale: [1, .52, .34, .26], show: [1, .72, .45, 0]};
const along = (list, a) => { const p = clamp(a - .5, 0, 2.999), i = Math.floor(p); return list[i] + (list[i + 1] - list[i]) * (p - i); };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// slot null shows the line without a sheet. After creation, update() takes:
// slot, once (slot is only where it starts), live (can be swiped), kind ('sheet' or 'star'), marks [{slot, text}], onmove(slot) at once, onpick(slot) when it has come to rest.
export function reel(films, open) {
  const gaps = openGaps(films), groups = [];
  for (const f of films) { const g = groups.at(-1); if (g?.year === f.year) g.titles.push(f.title); else groups.push({year: f.year, titles: [f.title]}); }
  const scroller = el('div', {className: 'scroller', tabindex: '-1'}, ...gaps.map(() => el('i')));
  const figures = groups.map(g => { const e = el('div', {className: 'figure'}, plaster(g.year), el('div', {className: 'titles'}, ...g.titles.map(t => el('span', {className: 'tape'}, t)))); return e; });
  const sheet = Object.assign(new Image(), {src: 'img/sheet.webp', alt: '', draggable: false, className: 'silk'}), star = el('div', {className: 'bigstar', 'aria-hidden': 'true'}, '★');
  const layer = el('div', {className: 'layer'}, ...figures, open && sheet, open && star);
  const every = Math.ceil(groups.length / 9);
  // A small overview of the whole line. It only shows where the sheet is; the swipe happens on the films.
  const here = el('i'), years = el('div', {className: 'ticks', 'aria-hidden': 'true'}, ...groups.map((g, i) => el('span', {}, i % every ? '·' : `’${String(g.year).slice(-2)}`)), here);
  const cue = el('div', {className: 'cue tape', 'aria-hidden': 'true'}, '‹  Swipe the films  ›');
  const box = el('div', {className: `reel ${open ? '' : 'quiet'}`}, el('div', {className: 'view'}, open && el('div', {className: 'rig', 'aria-hidden': 'true'}), scroller, layer, open && years, open && cue));
  if (open) for (const [k, v] of Object.entries({role: 'slider', 'aria-label': 'Where the film goes', 'aria-valuemin': 0, 'aria-valuemax': gaps.length - 1})) box.setAttribute(k, v);
  let o = {live: false, kind: 'sheet', marks: []}, tags = [], ground = 0, year = 0, step = 1, width = 0, height = 0, size = 0, deep = false;
  let at = open ? Math.floor(gaps.length / 2) : (gaps.length - 1) / 2, target = null, targetTimer, touched = -TOUCHED, rest, told = null, frame = 0, seen = null, lean = 0, way = '', nudged = 0;

  function measure() {
    const v = scroller.getBoundingClientRect();
    if (!v.width || !v.height) return;
    width = v.width; height = v.height;
    // On a phone held sideways the titles get one line.
    const low = height < 230, label = (low ? 34 : 58) + (open ? 26 : 0), room = low ? 4 : open ? 64 : 8;
    deep = open && !low;
    size = Math.min((height - label - room) / PICTURE.ratio, width * (deep ? .57 : .52), 420);
    ground = height - label - Math.max(0, height - label - room - size * PICTURE.ratio) * (deep ? .12 : .32);
    year = Math.max(size * PICTURE.width * 1.06, low ? 112 : 0);
    box.classList.toggle('low', low);
    box.style.setProperty('--year', year - 6 + 'px');
    // One gap is as wide as one film, so the films stay under the finger.
    step = Math.round(Math.max(deep ? near() : year, 90));
    scroller.style.setProperty('--step', step + 'px');
    scroller.style.setProperty('--pad', (width - step) / 2 + 'px');
    box.style.setProperty('--size', size + 'px');
    // A change of size stops a glide, so it ends where it was going.
    scroller.scrollLeft = (at = target ?? at) * step;
    draw();
  }
  // How far from the middle something stands that is d gaps away. The sheet pushes the years beside it apart.
  function place(d) {
    const a = Math.abs(d);
    return Math.sign(d) * (a < .5 ? a * 2 * near() : near() + (deep ? along(DEPTH.out, a) * size : (a - .5) * year));
  }
  function near() { return open ? (size * PICTURE.width + year) * (deep ? .435 : .49) : year / 2; }
  function draw() {
    frame = 0;
    if (!size) return;
    let t = scroller.scrollLeft / step;
    // Until someone has swiped once, the line sways a little to show that it moves.
    const sway = (performance.now() - nudged) / 1100;
    if (nudged && sway < 1 && !calm.matches) { if (sway > 0) t += Math.sin(sway * Math.PI * 2) * .22 * (1 - sway); ask(); }
    if (seen !== null && !calm.matches) lean = clamp(lean * .82 + (t - seen) * 14, -9, 9);
    seen = t;
    figures.forEach((f, i) => {
      const d = i + .5 - t, a = Math.abs(d), x = width / 2 + place(d), k = !open ? 1 : a < .5 ? .72 + .56 * a : deep ? along(DEPTH.scale, a) : Math.max(.8, 1 - (a - .5) * .1);
      const y = ground - (deep ? along(DEPTH.up, a) * size : 0);
      f.style.visibility = Math.abs(x - width / 2) > width / 2 + size ? 'hidden' : '';
      f.style.transform = `translate(${x}px,${y}px) scale(${k})`;
      // Every shadow falls to the right, so what stands left goes behind the sheet and its shadow stays off the silk.
      f.style.zIndex = !open ? 3 + i : a < .4 ? 1 : (d < 0 ? 40 : 80) - Math.round(a * 4);
      f.style.opacity = open ? clamp(a * 2.6 - .1, .15, 1) * (deep ? along(DEPTH.show, a) : 1) : 1;
      f.lastChild.style.opacity = deep ? clamp(1.6 - a * 1.2, 0, 1) : 1;
    });
    if (open) sheet.style.transform = star.style.transform = `translate(${width / 2}px,${ground}px) skewX(${lean.toFixed(2)}deg)`;
    tags.forEach((g, i) => { const d = gaps.indexOf(o.marks[i].slot) - t; g.style.transform = `translate(${clamp(width / 2 + place(d), 34, width - 34)}px,0) translateX(-50%)`; });
    here.style.left = (gaps.length > 1 ? clamp(t / (gaps.length - 1), 0, 1) * 100 : 50) + '%';
    if (Math.abs(lean) > .05) ask();
  }
  function ask() { frame ||= requestAnimationFrame(draw); }
  function learnt() { if (!box.classList.contains('new')) return; box.classList.remove('new'); nudged = 0; save('swiped', true); }
  function show() {
    const i = target ?? Math.round(at), slot = gaps[i];
    if (!open) return;
    box.setAttribute('aria-valuenow', i);
    box.setAttribute('aria-valuetext', gapName(films, slot));
    box.classList.toggle('starred', o.kind === 'star' && !o.marks.some(m => m.slot === slot));
    if (slot === told) return;
    if (told !== null && o.live) navigator.vibrate?.(8);
    told = slot;
    o.onmove?.(slot);
  }
  function report() {
    clearTimeout(rest);
    if (o.live) rest = setTimeout(() => o.onpick?.(current()), SETTLE);
  }
  function current() { return gaps[target ?? Math.round(at)]; }
  function go(i, smooth = true) {
    target = clamp(i, 0, gaps.length - 1);
    clearTimeout(targetTimer);
    targetTimer = setTimeout(() => { target = null; show(); }, 900);
    if (size) scroller.scrollTo({left: target * step, behavior: smooth && !calm.matches ? 'smooth' : 'instant'});
    else at = target;
    show();
  }
  scroller.onscroll = () => {
    // Turning the phone moves the scroller before it is measured again. That is no swipe.
    if (!size || Math.abs(scroller.clientWidth - width) > 1 || Math.abs(scroller.clientHeight - height) > 1) return;
    at = scroller.scrollLeft / step;
    if (target !== null && Math.abs(at - target) < .02) { target = null; clearTimeout(targetTimer); }
    ask(); show();
    if (performance.now() - touched < 4000) report();
  };
  const hand = () => { touched = performance.now(); };
  scroller.onpointerdown = () => { hand(); target = null; };
  scroller.onwheel = scroller.ontouchmove = () => { hand(); target = null; way = 'swipe'; learnt(); };
  // A tap on either side moves one gap that way.
  scroller.onclick = e => {
    if (!o.live) return;
    const x = e.clientX - scroller.getBoundingClientRect().left - width / 2;
    if (Math.abs(x) > size * PICTURE.width * .5) { way = 'tap'; learnt(); go(Math.round(at) + Math.sign(x)); report(); }
  };
  box.onkeydown = e => {
    const by = {ArrowLeft: -1, ArrowRight: 1}[e.key];
    if (!o.live || !by) return;
    e.preventDefault(); hand(); way = 'keys'; learnt(); go((target ?? Math.round(at)) + by); report();
  };
  new ResizeObserver(measure).observe(scroller);

  return {
    el: box, slot: current, way: () => way,
    update(next) {
      o = {live: false, kind: 'sheet', marks: [], ...next};
      box.classList.toggle('live', o.live);
      if (o.live) box.tabIndex = 0; else box.removeAttribute('tabindex');
      const fresh = o.live && gaps.length > 1 && !load('swiped', false);
      if (fresh && !box.classList.contains('new')) nudged = performance.now() + 700;
      box.classList.toggle('new', fresh);
      if (tags.map(t => t.textContent).join('|') !== o.marks.map(m => m.text).join('|')) { tags.forEach(t => t.remove()); tags = o.marks.map(m => el('span', {className: 'tape dark tag'}, m.text)); layer.append(...tags); }
      // Someone else on the team moved it, unless this hand is still on it.
      const i = gaps.indexOf(o.slot);
      if (open && i >= 0 && !(o.once && told !== null) && i !== (target ?? Math.round(at)) && (!o.live || performance.now() - touched > TOUCHED)) go(i, !!size);
      told = told === null ? null : gaps[target ?? Math.round(at)];
      show();
      if (open) o.onmove?.(current());
      ask();
    }
  };
}

// Keeps one reel across redraws, because a new one would interrupt a swipe.
export function reels() {
  let last = null, key = '';
  return {
    show(id, films, next) {
      const open = next.slot !== null && next.slot !== undefined, k = JSON.stringify([id, open, films.map(f => f.title)]);
      if (k !== key || !last) { last = reel(films, open); key = k; }
      last.update(next);
      return last;
    },
    slot: () => last.slot(),
    way: () => last?.way() ?? '',
    drop() { last = null; key = ''; }
  };
}
