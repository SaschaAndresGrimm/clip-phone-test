// A phone's timeline: plaster years with tappable gaps, and one open gap that holds the sheet or a star.
import {plasterLine} from './decades.js';
import {openGaps} from './rules.js';
import {el, button, gapName} from './ui.js';

const HOLD = 600;

// opts: open (slot shown open), kind ('sheet' or 'star'), hint (text under the open gap's name), onpick(slot), onhold(), theirs ({slot, text}), bets [{slot, text}] and taken [slots]
export function yearList(films, {open = null, kind = 'sheet', hint = '', onpick, onhold, theirs, bets = [], taken = []} = {}) {
  const box = el('div', {className: `years ${films.length > 3 ? 'many' : ''} ${onpick || theirs || open !== null ? '' : 'quiet'}`});
  const gaps = openGaps(films);
  for (let i = 0; i <= films.length; i++) {
    if (gaps.includes(i)) {
      if (open === i) box.append(openGap(gapName(films, i)));
      else if (theirs?.slot === i) box.append(el('div', {className: 'gap theirs'}, theirs.text));
      else if (bets.some(b => b.slot === i)) box.append(el('div', {className: 'gap theirs'}, bets.find(b => b.slot === i).text));
      else if (onpick) { const b = button(gapName(films, i), () => onpick(i), 'gap'); b.disabled = taken.includes(i); box.append(b); }
    }
    if (films[i]) box.append(el('div', {className: 'row'}, plasterLine(films[i].year), el('span', {className: 'tape'}, films[i].title)));
  }
  return box;

  function openGap(name) {
    const prop = kind === 'star' ? el('span', {className: 'star', 'aria-hidden': 'true'}, '★') : Object.assign(new Image(), {src: 'img/sheet.webp', alt: '', draggable: false});
    const words = el('div', {}, el('b', {}, name), hint && el('small', {className: onhold ? 'bar' : ''}, el('span', {}, hint)));
    if (!onhold) return el('div', {className: 'held'}, prop, words);
    const b = el('button', {type: 'button', className: 'held can'}, prop, words);
    let timer;
    const stop = () => { clearTimeout(timer); b.classList.remove('holding'); };
    b.onpointerdown = () => { stop(); b.classList.add('holding'); timer = setTimeout(() => { stop(); onhold(); }, HOLD); };
    b.onpointerup = b.onpointercancel = b.onpointerleave = stop;
    b.oncontextmenu = e => e.preventDefault();
    b.onclick = e => { if (e.detail === 0) onhold(); }; // Keyboard and screen readers.
    return b;
  }
}
