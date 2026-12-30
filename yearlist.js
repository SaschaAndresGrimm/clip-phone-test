// A team's timeline as a plain list, for reading while others play.
import {plasterLine} from './decades.js';
import {el} from './ui.js';

export const yearList = films => el('div', {className: 'years'}, ...films.map(f => el('div', {className: 'row'}, plasterLine(f.year), el('span', {className: 'tape'}, f.title))));
