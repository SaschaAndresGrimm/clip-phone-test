// The end of a game: every film kept, each in the film set of its decade, and what ended on the cutting room floor.
import {setName, hasPicture, loadFace, titleClass} from './decades.js';
import {el} from './ui.js';

const TALL = 'p';
function card(film, shape, i) {
  loadFace(film.year);
  const pic = Object.assign(new Image(), {src: `img/set/${setName(film.year)}${shape}.webp`, alt: String(film.year), draggable: false});
  const box = el('li', {className: 'card'}, el('div', {className: 'still'}, pic, !hasPicture(film.year) && el('b', {}, String(film.year))), el('span', {className: titleClass(film)}, film.title));
  box.style.setProperty('--i', i);
  return box;
}
// A year in stacked digits needs a frame at least .42 as wide as high; one line of digits needs 1.32.
function grid(n, w, h) {
  let rows = 1;
  while (rows < 4 && w / Math.ceil(n / rows) / (h / rows) < .42) rows++;
  const columns = Math.ceil(n / rows);
  return {rows, columns, shape: w / columns / (h / rows) > 1.32 ? '' : TALL, cell: w / columns};
}
export function programme(films, missed, wide) {
  const cards = el('ul', {className: 'cards'}), box = el('section', {className: `programme ${wide ? 'wide' : ''}`}, cards);
  let shape = '';
  if (wide) {
    const g = grid(films.length, innerWidth, innerHeight * .56);
    shape = g.shape;
    cards.style.gridTemplateColumns = `repeat(${g.columns},minmax(0,1fr))`;
    cards.style.gridTemplateRows = `repeat(${g.rows},minmax(0,1fr))`;
    cards.style.setProperty('--cell', g.cell + 'px');
  }
  cards.append(...films.map((f, i) => card(f, shape, i)));
  if (missed.length) {
    box.append(el('div', {className: 'floor'}, el('h2', {}, 'On the cutting room floor'),
      el('ul', {className: 'misses'}, ...missed.map(m => el('li', {}, el('span', {className: 'tape'}, `${m.title}, ${m.year}`), el('small', {}, `You said ${m.said.toLowerCase()}`))))));
  }
  return box;
}
