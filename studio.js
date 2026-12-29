// The grey studio of the shared screen: a team's years in plaster, and the unknown film under a red sheet.
// Nothing here may hint at the film's era.
import {plaster} from './decades.js';
import {el} from './ui.js';

const WHIP = ['04', '06', '08', '10', '12', '14', '16'];
// Pixels inside the pictures: where an object stands, and the size of a picture.
const YEAR = {w: 640, x: 212, base: 530}, FLIGHT = {w: 640, x: 212, base: 1066};
const pic = src => Object.assign(new Image(), {src: `img/${src}.webp`, alt: '', draggable: false});

export function studio() {
  const root = el('div', {id: 'studio'}, Object.assign(pic('plate'), {className: 'plate'}));
  const set = el('div', {className: 'set'});
  root.append(set);
  const sheet = pic('sheet'), sheetLabel = el('div', {className: 'label team'});
  sheet.className = 'sheet';
  const whip = WHIP.map(f => Object.assign(pic('f' + f), {className: 'whip'}));
  set.append(...whip, sheet, sheetLabel);
  const years = new Map(), stakes = new Map();
  let last = null, standing = false;

  function place(node, box, x, ground, k) {
    if (box) { node.style.width = box.w * k + 'px'; node.style.transform = `translate(${x - box.x * k}px,${ground - box.base * k}px)`; }
    else node.style.transform = `translate(${x}px,${ground}px)`;
  }
  function fresh(node) { node.style.transition = 'none'; requestAnimationFrame(() => requestAnimationFrame(() => { node.style.transition = ''; })); }

  // films: the line; slot: where the sheet stands, or null; bets: [{slot, name}]; small: leave room for a trailer above.
  function show(v = last) {
    if (!v) return;
    last = v;
    const {films, slot = null, bets = [], label = '', small = false} = v;
    const W = root.clientWidth, H = root.clientHeight, narrow = W < 700, u = Math.min(W / 1920, H / 1080);
    const items = [];
    for (let i = 0; i <= films.length; i++) {
      if (slot === i) items.push({sheet: true, size: 1});
      for (const b of bets) if (b.slot === i) items.push({bet: b, size: .62});
      if (films[i]) items.push({film: films[i], size: 1});
    }
    const total = items.reduce((n, i) => n + i.size, 0);
    // The video keeps its corner free all the time, so nothing jumps when a clip loads.
    const from = 14 * u, room = W - from - (narrow || v.wide ? 14 * u : 232), step = Math.min((small ? 230 : 450) * u, room / Math.max(total, 1));
    const k = step / 450, ground = small ? H * .885 : narrow ? H - 330 : H * .745;
    let x = from + Math.max(0, (room - step * total) / 2);
    const gone = new Set(years.keys()), goneStakes = new Set(stakes.keys());
    sheet.classList.toggle('here', slot !== null);
    sheetLabel.classList.toggle('here', slot !== null && !!label);
    for (const it of items) {
      const c = x + step * it.size / 2;
      x += step * it.size;
      if (it.film) {
        const key = `${it.film.year}|${it.film.title}`;
        gone.delete(key);
        let y = years.get(key);
        if (!y) { y = {img: plaster(it.film.year), label: el('div', {className: 'label'}, it.film.title)}; years.set(key, y); set.prepend(y.img); set.append(y.label); fresh(y.img); fresh(y.label); }
        place(y.img, YEAR, c, ground, k);
        y.img.style.setProperty('--k', k);
        mark(y.label, c, step, ground, k);
      } else if (it.sheet) {
        if (!standing) { fresh(sheet); fresh(sheetLabel); }
        place(sheet, YEAR, c, ground, k);
        whip.forEach(w => place(w, FLIGHT, c, ground, k));
        sheetLabel.textContent = label;
        mark(sheetLabel, c, step, ground, k);
      } else {
        const key = it.bet.name;
        goneStakes.delete(key);
        let s = stakes.get(key);
        if (!s) { s = el('div', {className: 'stake'}, el('b', {}, '★'), key); stakes.set(key, s); set.append(s); fresh(s); }
        s.style.width = step * it.size + 'px';
        s.style.fontSize = Math.max(13, 62 * k) + 'px';
        place(s, null, c - step * it.size / 2, ground, k);
      }
    }
    if (slot !== null && !standing) { sheet.classList.remove('drop'); void sheet.offsetWidth; sheet.classList.add('drop'); }
    standing = slot !== null;
    // Pictures further right stand in front, as their shadows fall to the right.
    items.forEach((it, i) => { const n = it.film ? years.get(`${it.film.year}|${it.film.title}`).img : it.sheet ? sheet : null; if (n) n.style.zIndex = i + 1; });
    for (const key of gone) { years.get(key).img.remove(); years.get(key).label.remove(); years.delete(key); }
    for (const key of goneStakes) { stakes.get(key).remove(); stakes.delete(key); }
  }
  function mark(node, c, step, ground, k) {
    const size = Math.max(12, Math.min(32, step * .078));
    node.style.width = step * .96 + 'px';
    node.style.fontSize = size + 'px';
    place(node, null, c - step * .48, ground + 26 * k + 8, k);
  }
  // Whips the sheet away and puts the room into darkness. Returns the seconds until it is dark.
  function unveil() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
    root.classList.add('dark');
    const t = window.gsap.timeline();
    t.set(sheet, {opacity: 0}, .75);
    whip.forEach((w, i) => t.set(w, {opacity: 1}, .75 + i * .045).set(w, {opacity: 0}, .75 + (i + 1) * .045));
    t.set(sheet, {clearProps: 'opacity'}, 1.4);
    return 1.08;
  }
  function relight() { root.classList.remove('dark'); }
  new ResizeObserver(() => show()).observe(root);
  return {el: root, show, unveil, relight};
}
