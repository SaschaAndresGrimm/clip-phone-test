// The film set of the shared screen: a team's years in plaster on a key-coloured backdrop, the unknown film under a red sheet,
// and a camera on its track that follows the sheet.
// Nothing here may hint at the film's era.
import {plaster} from './decades.js';
import {el} from './ui.js';

const WHIP = ['04', '06', '08', '10', '12', '14', '16'];
// Pixels inside the pictures: where an object stands, and the size of a picture.
const YEAR = {w: 640, x: 212, base: 530}, FLIGHT = {w: 640, x: 212, base: 1066};
const pic = src => Object.assign(new Image(), {src: `img/${src}.webp`, alt: '', draggable: false});

export function studio(onpick) {
  const root = el('div', {id: 'studio'}, Object.assign(pic('set-wide'), {className: 'plate wide'}), Object.assign(pic('set-tall'), {className: 'plate tall'}));
  const set = el('div', {className: 'set'});
  root.append(set);
  const sheet = pic('sheet'), sheetLabel = el('div', {className: 'label team'});
  sheet.className = 'sheet';
  const whip = WHIP.map(f => Object.assign(pic('f' + f), {className: 'whip'}));
  const camera = Object.assign(pic('camera'), {className: 'camera'});
  set.append(camera, ...whip, sheet, sheetLabel);
  let bounds = [];           // [{x, slot}]: tapping left of x means that gap
  root.onclick = e => { const x = e.clientX - root.getBoundingClientRect().left, b = bounds.find(o => x < o.x); if (b) onpick(b.slot); };
  // The sheet also follows a finger or a pressed mouse.
  let slid = null;
  root.onpointerdown = () => { slid = -1; };
  root.onpointermove = e => { if (slid === null || !e.buttons) return; const x = e.clientX - root.getBoundingClientRect().left, b = bounds.find(o => x < o.x); if (b && b.slot !== slid) { slid = b.slot; onpick(b.slot); } };
  root.onpointerup = root.onpointercancel = () => { slid = null; };
  const years = new Map(), stakes = new Map();
  let last = null, standing = false, taken = 0; // taken: pixels at the top covered by the clapperboard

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
    const W = root.clientWidth, H = root.clientHeight, narrow = W < 700, u = narrow ? W / 1100 : Math.min(W / 1920, H / 1080);
    const items = [];
    for (let i = 0; i <= films.length; i++) {
      if (slot === i) items.push({sheet: true, size: 1});
      for (const b of bets) if (b.slot === i) items.push({bet: b, size: .62});
      if (films[i]) items.push({film: films[i], size: 1});
    }
    const total = items.reduce((n, i) => n + i.size, 0);
    // The video keeps its corner free all the time, so nothing jumps when a clip loads.
    const from = 14 * u, room = W - from - (narrow ? 14 * u : 232), full = (small ? 230 : 450) * u;
    const plate = narrow ? {w: 900, h: 1950, ground: .80, track: .945} : {w: 1920, h: 1080, ground: .772, track: .962},
      cover = Math.max(W / plate.w, H / plate.h), at = share => H / 2 + (share - .5) * plate.h * cover,
      ground = small ? H * .875 : narrow ? Math.min(at(plate.ground), H - 290) : at(plate.ground);
    // Neither the clapperboard above nor a long timeline may cover the figures.
    const fit = Math.max(130 * u, small ? Infinity : ground - taken - 16), step = Math.min(full, fit, room / Math.max(total, 1)), k = step / 450;
    bounds = [];
    let x = from + Math.max(0, (room - step * total) / 2);
    const gone = new Set(years.keys()), goneStakes = new Set(stakes.keys());
    sheet.classList.toggle('here', slot !== null);
    sheetLabel.classList.toggle('here', slot !== null && !!label);
    for (const it of items) {
      const c = x + step * it.size / 2;
      x += step * it.size;
      if (it.film) {
        const nth = films.indexOf(it.film);
        bounds.push({x: c, slot: nth});
        if (nth === films.length - 1) bounds.push({x: Infinity, slot: nth + 1});
        const key = `${it.film.year}|${it.film.title}`;
        gone.delete(key);
        let y = years.get(key);
        if (!y) { y = {img: plaster(it.film.year), label: el('div', {className: 'label'}, el('span', {className: 'tape'}, it.film.title))}; years.set(key, y); set.prepend(y.img); set.append(y.label); fresh(y.img); fresh(y.label); }
        place(y.img, YEAR, c, ground, k);
        y.img.style.setProperty('--k', k);
        // In a long line only the sheet's neighbours keep their titles: the years are what counts.
        const crowded = step < 96, near = slot !== null && (nth === slot || nth === slot - 1);
        y.label.style.opacity = crowded && !near ? 0 : '';
        mark(y.label, c, crowded ? step * 1.5 : step, ground, k);
      } else if (it.sheet) {
        if (!standing) { fresh(sheet); fresh(sheetLabel); }
        place(sheet, YEAR, c, ground, k);
        whip.forEach(w => place(w, FLIGHT, c, ground, k));
        sheetLabel.replaceChildren(el('span', {className: 'tape dark'}, label));
        sheetLabel.style.opacity = step < 96 ? 0 : '';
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
    const cw = (narrow ? 190 : 300 * cover), aim = items.findIndex(i => i.sheet), size = aim < 0 ? null : from + Math.max(0, (room - step * total) / 2) + step * (items.slice(0, aim).reduce((n, i) => n + i.size, 0) + .5);
    if (!camera.style.width) fresh(camera);
    camera.style.opacity = narrow || small ? 0 : 1;
    camera.style.width = cw + 'px';
    camera.style.transform = `translate(${Math.max(-cw * .1, Math.min(W - 232 - cw, size === null ? W * .5 : size + cw * .12))}px,${at(plate.track) - cw * .72}px)`;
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
    place(node, null, c - step * .48, ground + 26 * k + 6, k);
  }
  // Whips the sheet away and puts the room into darkness. Returns the seconds until it is dark.
  function unveil() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
    root.classList.add('dark');
    if (!standing) return .5; // A narrow screen shows the timeline as a list, without the sheet.
    const t = window.gsap.timeline();
    t.set(sheet, {opacity: 0}, .75);
    whip.forEach((w, i) => t.set(w, {opacity: 1}, .75 + i * .045).set(w, {opacity: 0}, .75 + (i + 1) * .045));
    t.set(sheet, {clearProps: 'opacity'}, 1.4);
    return 1.08;
  }
  function relight() { root.classList.remove('dark'); }
  new ResizeObserver(() => show()).observe(root);
  function clear(px) { if (px !== taken) { taken = px; show(); } }
  return {el: root, show, clear, unveil, relight};
}
