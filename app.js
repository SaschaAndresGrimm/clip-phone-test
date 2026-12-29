import {el, button} from './ui.js';
import {openHost} from './host.js';
import {openPhone} from './phone.js';

const root = document.getElementById('root');
const code = (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z]/g, '');

function front() {
  const input = el('input', {maxlength: '5', placeholder: 'Code', 'aria-label': 'Game code', autocomplete: 'off', autocapitalize: 'characters'});
  const join = () => { const c = input.value.trim().toUpperCase(); if (c.length === 5) location.search = '?room=' + c; };
  document.body.className = 'start';
  root.replaceChildren(Object.assign(new Image(), {src: 'img/sheet.webp', alt: '', className: 'hero'}), el('main', {className: 'front'},
    el('h1', {}, 'Which film came first?'),
    el('p', {}, 'Teams take turns. Hear a theme or watch a trailer on the shared screen, then place the film on your timeline.'),
    button('Use this as the shared screen', openHost, 'go'),
    el('p', {}, 'Best on a laptop or a computer connected to a TV. A tablet or phone in the middle of the table works too.'),
    el('h2', {}, 'Joining from your phone?'),
    el('p', {}, 'Scan the code on the shared screen, or type it here.'),
    el('form', {className: 'join', onsubmit: e => { e.preventDefault(); join(); }}, input, el('button', {type: 'submit'}, 'Join')),
    el('p', {className: 'small'}, 'Test version. Clips come from YouTube and may show ads.')));
}
if (code) openPhone(code); else front();
