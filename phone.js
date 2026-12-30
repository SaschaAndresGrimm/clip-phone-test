// A team's controller. It draws the state the shared screen sends and returns taps.
import {joinRoom} from './net.js';
import {allowMotion, whenFaceDown} from './flip.js';
import {yearList} from './yearlist.js';
import {reels} from './reel.js';
import {filmSet} from './filmset.js';
import {titleClass} from './decades.js';
import {programme} from './programme.js';
import {el, button, stars, count, gapName, fill, slate, leader, copyButton, load, save, keepAwake} from './ui.js';

export function openPhone(code) {
  const root = document.getElementById('root');
  const board = el('section'), rest = el('div', {className: 'rest'}), clapper = slate(board), main = el('main', {}, clapper, rest), note = el('div', {id: 'note', role: 'status'}), set = filmSet(() => innerHeight >= innerWidth), wheel = reels();
  root.replaceChildren(set.el, note, main);
  document.body.className = 'phone';
  let id = load('phone', null);
  if (!id) save('phone', id = crypto.randomUUID());
  let state = null, armed = null, shown = '', choosing = false, warning, phase = '', unveiled = false, settled = 0, report = '';
  // Kept across redraws, so nobody loses a half-typed name when another team joins.
  const nameInput = el('input', {maxlength: '14', placeholder: 'New team name', 'aria-label': 'New team name', autocomplete: 'off', value: load('team', '')});

  const link = joinRoom(code, id, {
    onState(s) {
      if (s.type === 'report') { report = (s.first ? '' : report) + s.text; return; }
      state = s;
      draw();
    },
    onStatus(s) {
      clearTimeout(warning);
      // A short drop mends itself, so only a longer one is worth a message.
      if (s === 'lost') { warning = setTimeout(() => { note.textContent = 'The shared screen is not answering. Keep it open and visible on its device. Reconnecting…'; }, 4000); return; }
      note.textContent = s === 'linked' ? '' : `No game with code ${code} right now. Still trying…`;
      if (s === 'linked') keepAwake();
    }
  });
  // The second half of a double tap would otherwise press whatever the next screen puts in the same place.
  main.addEventListener('click', e => { if (performance.now() < settled) { e.preventDefault(); e.stopPropagation(); } }, true);
  note.textContent = 'Connecting…';
  document.addEventListener('visibilitychange', () => { if (!document.hidden) keepAwake(); });
  const send = m => link.send(m);

  function disarm() { armed?.cancel(); armed = null; }
  async function arm() {
    keepAwake();
    await allowMotion();
    if (state.phase !== 'ready') return;
    disarm();
    const mine = armed = whenFaceDown();
    draw();
    mine.promise.then(() => { if (armed === mine) { disarm(); navigator.vibrate?.(80); send({type: 'start', how: 'face down'}); } });
  }

  function draw() {
    const team = state.members[id];
    const me = state.teams[team];
    if (state.phase !== phase) { if (phase) settled = performance.now() + 400; phase = state.phase; }
    if (state.phase !== 'ready') disarm();
    if (state.phase !== 'placing' && state.phase !== 'disagree') wheel.drop();
    document.body.className = `phone in-${me && !choosing ? state.phase : 'lobby'}`;
    if (state.soon) set.load(state.soon);
    if (state.phase !== 'reveal' && unveiled) { unveiled = false; set.stop(); }
    // Skip identical redraws, so typing a name or scrolling is not interrupted.
    const {seconds, ...view} = state;
    const key = JSON.stringify([view, !!armed, choosing]);
    if (key === shown) return;
    shown = key;
    const parts = content(team, me).filter(Boolean), list = parts.findIndex(p => p.classList.contains('years') || p.classList.contains('reel') || p.classList.contains('programme'));
    board.replaceChildren(...(list < 0 ? parts : parts.slice(0, list)));
    fill(rest, list < 0 ? [] : parts.slice(list));
    clapper.classList.toggle('shut', state.phase === 'placing' || state.phase === 'disagree');
    if (state.phase === 'reveal' && me && !unveiled) unveil();
  }
  // In step with the shared screen, which takes about a second to pull the sheet away.
  async function unveil() {
    unveiled = true;
    const {year} = state.result, words = [...board.children];
    words.forEach(w => { w.style.opacity = 0; });
    document.body.classList.add('dark');
    await set.load(year);
    if (unveiled) set.play(words, 1.08);
  }

  function content(team, me) {
    if (!me || choosing) return choose();
    const mine = state.active === team, other = state.teams[state.active]?.name;
    const head = el('p', {className: 'who'}, el('b', {}, me.name), state.phase === 'lobby' ? '' : state.solo ? ` ${count(me.films.length)}, ${me.misses} of ${state.maxMisses} misses` : ` ${me.films.length}/${state.target} ${stars(me.stars)}`);
    const own = me.films && yearList(me.films);
    switch (state.phase) {
      case 'lobby': return [head, el('h1', {}, 'You’re in'), el('p', {}, 'Teammates can scan the code and pick the same team.'),
        el('p', {}, `Teams so far: ${state.teams.map(t => t.name).join(', ')}.`),
        startButton(), button('Change team', () => { choosing = true; draw(); }, 'quiet')];
      case 'loading': return [head, el('h1', {}, mine ? 'You’re next' : `${other} are next`), el('p', {}, state.ad ? 'YouTube is showing an ad on the shared screen. If it has a Skip button, use it there.' : 'The clip is loading on the shared screen.'), leader(),
        mine && state.hanging && button('It hangs. Try another clip', () => send({type: 'skip'}), 'quiet'), own];
      case 'stuck': return [head, el('h1', {}, 'Clips are not loading'), el('p', {}, 'Nobody loses anything.'), button('Try again', () => send({type: 'retry'}), 'go'), own];
      case 'ready': return state.solo ? [head, el('h1', {}, 'Ready to play'), button('Start the clip', () => send({type: 'start'}), 'go'), own]
        : mine ? [head, el('h1', {}, armed ? 'Now lay it face down' : 'Your turn'),
        el('p', {}, armed ? 'The clip starts on the shared screen. Look up!' : 'Tap Ready, then lay this phone face down to start the clip.'),
        !armed && button('Ready', arm, 'go'), button('Start without turning it over', () => send({type: 'start'}), 'quiet')]
        : [head, el('h1', {}, `${other} start the clip`), el('p', {}, 'Listen along. You can disagree with their answer afterwards.'), own];
      case 'placing': return mine ? [head, el('h1', {}, 'When did it come out?'), el('p', {}, `${state.song ? 'The film’s year, not the song’s. ' : ''}Swipe the films.`), ...placing(me.films),
        (state.slow || state.heard) && button(state.heard ? 'No sound? Skip it, no miss' : 'Skip this clip, no miss', () => send({type: 'skip'}), state.heard ? 'quiet hush' : 'quiet')]
        : [head, el('h1', {}, `${other} are deciding`), el('p', {}, 'Where would you put it?'), watching(state.teams[state.active].films, [{slot: state.pick, text: other}])];
      case 'disagree': return disagree(team, head, mine, other);
      case 'reveal': return [el('h1', {className: titleClass(state.result), 'aria-label': `${state.result.title}, ${state.result.year}`}, state.result.title), el('p', {}, state.headline),
        mine && !state.solo && !state.starGiven && button('We named it: add a star', () => send({type: 'star'}), 'quiet'),
        mine && state.starGiven && el('p', {}, 'Star added.'),
        button(state.over ? 'See the result' : 'Next turn', () => send({type: 'next'}), 'go'),
        el('details', {}, el('summary', {}, 'Something wrong with this clip?'), ...['It started at a dull spot', 'Title was visible', 'Clip gave the year away', 'An ad interrupted'].map(text => button(text, e => { e.target.disabled = true; send({type: 'note', text}); }, 'quiet')))];
      case 'over': return [head, el('h1', {}, state.headline), state.endNote && el('p', {}, state.endNote), button('Play again', () => send({type: 'begin'}), 'go'), copyButton(() => report), programme(me.films, state.solo ? me.missed : [], false)];
    }
    return [head];
  }

  function choose() {
    const pickTeam = m => { choosing = false; send({type: 'team', ...m}); };
    return [el('h1', {}, state.teams.length ? 'Pick your team' : 'Name your team'),
      ...state.teams.map((t, i) => button(`Join ${t.name}`, () => pickTeam({index: i}), `teambutton c${i}`)),
      state.phase !== 'lobby' ? el('p', {}, 'The game has started, so you can join an existing team.')
        : state.teams.length < 4 && el('form', {className: 'join', onsubmit: e => { e.preventDefault(); const name = nameInput.value.trim(); if (name) { save('team', name); pickTeam({name}); } }}, nameInput, el('button', {type: 'submit'}, 'Create'))];
  }

  function startButton() {
    const b = button('Everyone is in: start', () => send({type: 'begin'}), 'go');
    b.disabled = !state.canStart;
    return b;
  }

  // The carousel with its button, whose words follow the swipe.
  function placing(films) {
    const b = button('', () => { navigator.vibrate?.(60); send({type: 'pick', slot: r.slot()}); send({type: 'lock'}); }, 'go lock');
    b.disabled = !state.heard;
    const r = wheel.show('turn', films, {slot: state.pick, live: true, onpick: slot => send({type: 'pick', slot}),
      onmove: slot => { b.textContent = state.heard ? `Lock in: ${gapName(films, slot).toLowerCase()}` : 'Wait for the clip'; }});
    return [r.el, b];
  }
  const watching = (films, marks) => wheel.show('turn', films, {slot: state.pick, marks}).el;

  function disagree(team, head, mine, other) {
    const films = state.teams[state.active].films, marks = [{slot: state.pick, text: mine ? 'Your answer' : other}, ...state.bets.map(b => ({slot: b.slot, text: `★ ${state.teams[b.player].name}`}))];
    if (mine) return [head, el('h1', {}, 'Locked in'), el('p', {}, 'The other teams can now disagree.'), watching(films, marks)];
    if (!state.waiting[team]) return [head, el('h1', {}, state.bets.some(b => b.player === team) ? 'Star staked' : 'Waiting for the reveal'), watching(films, marks)];
    const b = button('', () => { navigator.vibrate?.(60); send({type: 'bet', slot: r.slot()}); }, 'go lock');
    const r = wheel.show('turn', films, {slot: state.pick, once: true, live: true, kind: 'star', marks, onmove: slot => {
      b.disabled = marks.some(m => m.slot === slot);
      b.textContent = b.disabled ? 'Swipe to another gap to disagree' : `Stake a star: ${gapName(films, slot).toLowerCase()}`;
    }});
    return [head, el('h1', {}, 'Do you disagree?'), el('p', {}, `Stake a star on another gap. If ${other} are wrong and you are right, you take the film. Otherwise the star is gone.`),
      r.el, b, button('No, we agree', () => send({type: 'pass'}), 'quiet')];
  }
}
