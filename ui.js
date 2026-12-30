import {openGaps} from './rules.js';

export function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on') || k === 'className' || k === 'disabled' || k === 'value') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...children.filter(c => c !== null && c !== undefined && c !== false));
  return e;
}
// Fills a box, but leaves its first part in place if it is already there.
export function fill(box, parts) {
  if (!parts.length || box.firstChild !== parts[0]) return box.replaceChildren(...parts);
  while (box.lastChild !== parts[0]) box.lastChild.remove();
  box.append(...parts.slice(1));
}
// The two layouts for phones: upright, and lying on its side with little height. The style sheet uses the same conditions.
export const isNarrow = () => matchMedia('(max-width:700px) and (min-height:501px),(max-width:700px) and (orientation:portrait)').matches;
export const isShort = () => matchMedia('(max-height:500px) and (orientation:landscape)').matches;
export const button = (label, onclick, className = '') => el('button', {type: 'button', onclick, className}, label);
export const stars = n => '★'.repeat(n);
export const count = n => (n === 1 ? '1 film' : `${n} films`);
// Where the sheet stands until the team moves it.
export const middleGap = films => { const g = openGaps(films); return g[Math.floor(g.length / 2)]; };
export const gapName = (films, i) =>
  i === 0 ? `Before ${films[0].year}` : i === films.length ? `After ${films[i - 1].year}` : `Between ${films[i - 1].year} and ${films[i].year}`;

export function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem('film-timeline-' + key)) ?? fallback; } catch (e) { return fallback; }
}
export function save(key, value) {
  try { localStorage.setItem('film-timeline-' + key, JSON.stringify(value)); } catch (e) { /* private mode */ }
}
export function keepAwake() { navigator.wakeLock?.request('screen').catch(() => {}); }

// A clapperboard. Its sticks stand open until the clip starts; `board` holds the words.
export function slate(board) {
  const stick = name => Object.assign(new Image(), {src: `img/stick-${name}.webp`, alt: '', draggable: false, className: name});
  board.classList.add('board');
  return el('div', {className: 'slate'}, el('div', {className: 'sticks', 'aria-hidden': 'true'}, stick('top'), stick('low')), board);
}
// The sweeping countdown circle of a film leader.
export const leader = text => el('div', {className: 'leader'}, el('i'), el('b', {}, text ?? ''));
export function copyButton(text) {
  const b = button('Copy test data', async () => {
    try { await navigator.clipboard.writeText(text()); b.textContent = 'Copied'; }
    catch (e) { const area = el('textarea', {readonly: '', value: text()}); b.replaceWith(area); area.select(); }
  }, 'quiet');
  return b;
}
