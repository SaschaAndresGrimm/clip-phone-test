// The timeline as a carousel. The unknown film stays in the middle under its sheet, and a swipe pulls the years past it.
// A native scroller with one snap point per gap takes the swipes. The figures are drawn in a layer above it, from the scroll position.
import {plaster} from './decades.js';
import {openGaps} from './rules.js';
import {el, gapName, middleGap} from './ui.js';

const PICTURE = {ratio: 896 / 1024, center: .331, width: .62}; // Where a figure stands in its picture, and how much of the picture it fills.
const SETTLE = 130, TOUCHED = 1200;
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
  const slider = el('input', {type: 'range', min: '0', max: String(gaps.length - 1), step: '1', 'aria-label': 'Where the film goes'});
  const every = Math.ceil(groups.length / 9);
  const years = el('div', {className: 'ticks', 'aria-hidden': 'true'}, ...groups.map((g, i) => el('span', {}, i % every ? '·' : `’${String(g.year).slice(-2)}`)));
  const box = el('div', {className: `reel ${open ? '' : 'quiet'}`}, el('div', {className: 'view'}, scroller, layer), open && el('div', {className: 'scrub'}, slider, years));
  let o = {live: false, kind: 'sheet', marks: []}, tags = [], ground = 0, year = 0, step = 1, width = 0, height = 0, size = 0;
  let at = open ? Math.floor(gaps.length / 2) : (gaps.length - 1) / 2, target = null, targetTimer, touched = -TOUCHED, rest, told = null, frame = 0, seen = null, lean = 0;

  function measure() {
    const v = scroller.getBoundingClientRect();
    if (!v.width || !v.height) return;
    width = v.width; height = v.height;
    // On a phone held sideways the titles get one line.
    const low = height < 230, label = low ? 34 : 58, room = low ? 4 : open ? 26 : 8;
    size = Math.min((height - label - room) / PICTURE.ratio, width * .52, 420);
    ground = height - label - Math.max(0, height - label - room - size * PICTURE.ratio) * .32;
    year = Math.max(size * PICTURE.width * 1.06, low ? 112 : 0);
    box.classList.toggle('low', low);
    box.style.setProperty('--year', year - 6 + 'px');
    step = Math.round(Math.min(width * .42, 260));
    scroller.style.setProperty('--step', step + 'px');
    scroller.style.setProperty('--pad', (width - step) / 2 + 'px');
    box.style.setProperty('--size', size + 'px');
    // A change of size stops a glide, so it ends where it was going.
    scroller.scrollLeft = (at = target ?? at) * step;
    draw();
  }
  // How far from the middle something stands that is d gaps away. The sheet pushes the years beside it apart.
  function place(d) {
    const near = open ? (size * PICTURE.width + year) * .49 : year / 2, a = Math.abs(d);
    return Math.sign(d) * (a < .5 ? a * 2 * near : near + (a - .5) * year);
  }
  function draw() {
    frame = 0;
    if (!size) return;
    const t = scroller.scrollLeft / step;
    if (seen !== null) lean = clamp(lean * .82 + (t - seen) * 14, -9, 9);
    seen = t;
    figures.forEach((f, i) => {
      const d = i + .5 - t, a = Math.abs(d), x = width / 2 + place(d), k = open ? (a < .5 ? .72 + .5 * a : Math.max(.8, .97 - (a - .5) * .07)) : 1;
      f.style.visibility = Math.abs(x - width / 2) > width / 2 + size ? 'hidden' : '';
      f.style.transform = `translate(${x}px,${ground}px) scale(${k})`;
      f.style.zIndex = open && a < .4 ? 1 : 3 + i;
      f.style.opacity = open ? clamp(a * 2.6 - .1, .15, 1) : 1;
    });
    if (open) sheet.style.transform = star.style.transform = `translate(${width / 2}px,${ground}px) skewX(${lean.toFixed(2)}deg)`;
    tags.forEach((g, i) => { const d = gaps.indexOf(o.marks[i].slot) - t; g.style.transform = `translate(${clamp(width / 2 + place(d), 34, width - 34)}px,0) translateX(-50%)`; });
    if (Math.abs(lean) > .05) ask();
  }
  function ask() { frame ||= requestAnimationFrame(draw); }
  function show() {
    const i = target ?? Math.round(at), slot = gaps[i];
    if (!open) return;
    slider.value = i;
    slider.setAttribute('aria-valuetext', gapName(films, slot));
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
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (size) scroller.scrollTo({left: target * step, behavior: smooth && !still ? 'smooth' : 'instant'});
    else at = target;
    show();
  }
  scroller.onscroll = () => {
    if (!size) return;
    at = scroller.scrollLeft / step;
    if (target !== null && Math.abs(at - target) < .02) { target = null; clearTimeout(targetTimer); }
    ask(); show();
    if (performance.now() - touched < 4000) report();
  };
  const hand = () => { touched = performance.now(); };
  scroller.onpointerdown = scroller.onwheel = scroller.ontouchmove = () => { hand(); target = null; };
  // A tap on either side moves one gap that way.
  scroller.onclick = e => {
    if (!o.live) return;
    const x = e.clientX - scroller.getBoundingClientRect().left - width / 2;
    if (Math.abs(x) > size * PICTURE.width * .5) { go(Math.round(at) + Math.sign(x)); report(); }
  };
  slider.oninput = () => { hand(); go(Number(slider.value)); report(); };
  new ResizeObserver(measure).observe(scroller);

  return {
    el: box, slot: current,
    update(next) {
      o = {live: false, kind: 'sheet', marks: [], ...next};
      box.classList.toggle('live', o.live);
      slider.disabled = !o.live;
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
    drop() { last = null; key = ''; }
  };
}
