// A team's controller. It draws the state the shared screen sends and returns taps.
import {joinRoom} from './net.js';
import {allowMotion, whenFaceDown} from './flip.js';
import {yearList} from './yearlist.js';
import {filmSet} from './filmset.js';
import {titleClass} from './decades.js';
import {programme} from './programme.js';
import {el, button, stars, count, gapName, slate, leader, copyButton, load, save, keepAwake} from './ui.js';

export function openPhone(code) {
  const root = document.getElementById('root');
  const board = el('section'), rest = el('div', {className: 'rest'}), clapper = slate(board), main = el('main', {}, clapper, rest), note = el('div', {id: 'note', role: 'status'}), set = filmSet(true);
  root.replaceChildren(set.el, note, main);
  document.body.className = 'phone';
  let id = load('phone', null);
  if (!id) save('phone', id = crypto.randomUUID());
  let state = null, armed = null, bet = null, shown = '', choosing = false, warning, phase = '', unveiled = false, settled = 0, report = '';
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
    if (state.phase !== 'disagree') bet = null;
    document.body.className = `phone in-${me && !choosing ? state.phase : 'lobby'}`;
    if (state.soon) set.load(state.soon);
    if (state.phase !== 'reveal' && unveiled) { unveiled = false; set.stop(); }
    // Skip identical redraws, so typing a name or scrolling is not interrupted.
    const {seconds, ...view} = state;
    const key = JSON.stringify([view, !!armed, bet, choosing]);
    if (key === shown) return;
    shown = key;
    const scroll = main.querySelector('.years')?.scrollTop ?? 0;
    const parts = content(team, me).filter(Boolean), list = parts.findIndex(p => p.classList.contains('years') || p.classList.contains('programme'));
    board.replaceChildren(...(list < 0 ? parts : parts.slice(0, list)));
    rest.replaceChildren(...(list < 0 ? [] : parts.slice(list)));
    clapper.classList.toggle('shut', state.phase === 'placing' || state.phase === 'disagree');
    const years = main.querySelector('.years');
    if (years) { years.scrollTop = scroll; years.querySelector('.held')?.scrollIntoView({block: 'nearest'}); }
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
      case 'loading': return [head, el('h1', {}, mine ? 'You’re next' : `${other} are next`), el('p', {}, 'The clip is loading on the shared screen.'), leader(),
        mine && state.mode !== 'files' && button('Try another clip', () => send({type: 'skip'}), 'quiet'), own];
      case 'stuck': return [head, el('h1', {}, 'Clips are not loading'), el('p', {}, 'Nobody loses anything.'), button('Try again', () => send({type: 'retry'}), 'go'), own];
      case 'ready': return state.solo ? [head, el('h1', {}, 'Ready to play'), button('Start the clip', () => send({type: 'start'}), 'go'), own]
        : mine ? [head, el('h1', {}, armed ? 'Now lay it face down' : 'Your turn'),
        el('p', {}, armed ? 'The clip starts on the shared screen. Look up!' : 'Tap Ready, then lay this phone face down to start the clip.'),
        !armed && button('Ready', arm, 'go'), button('Start without turning it over', () => send({type: 'start'}), 'quiet')]
        : [head, el('h1', {}, `${other} start the clip`), el('p', {}, 'Listen along. You can disagree with their answer afterwards.'), own];
      case 'placing': return mine ? [head, el('h1', {}, 'When did it come out?'), state.song && el('p', {}, 'The film’s year, not the song’s.'),
        yearList(me.films, {open: state.pick, hint: state.heard ? 'Hold to lock it in' : 'Wait for the clip', onpick: i => send({type: 'pick', slot: i}), onhold: state.heard ? lock : null}),
        state.slow && button('Skip this clip, no miss', () => send({type: 'skip'}), 'quiet')]
        : [head, el('h1', {}, `${other} are deciding`), el('p', {}, 'Where would you put it?'), yearList(state.teams[state.active].films, {open: state.pick, hint: `${other} lean here`})];
      case 'disagree': return disagree(team, head, mine, other);
      case 'reveal': return [el('h1', {className: titleClass(state.result), 'aria-label': `${state.result.title}, ${state.result.year}`}, state.result.title), el('p', {}, state.headline),
        mine && !state.solo && !state.starGiven && button('We named it: add a star', () => send({type: 'star'}), 'quiet'),
        mine && state.starGiven && el('p', {}, 'Star added.'),
        button(state.over ? 'See the result' : 'Next turn', () => send({type: 'next'}), 'go'),
        el('details', {}, el('summary', {}, 'Something wrong with this clip?'), ...['Title was visible', 'Clip gave the year away', 'An ad interrupted'].map(text => button(text, e => { e.target.disabled = true; send({type: 'note', text}); }, 'quiet')))];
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

  function lock() { navigator.vibrate?.(60); send({type: 'lock'}); }

  function disagree(team, head, mine, other) {
    const films = state.teams[state.active].films;
    const theirs = {slot: state.pick, text: `${gapName(films, state.pick)}: ${mine ? 'your answer' : other}`};
    if (mine) return [head, el('h1', {}, 'Locked in'), el('p', {}, 'The other teams can now disagree.'), yearList(films, {open: state.pick, hint: 'Your answer'})];
    if (!state.waiting[team]) return [head, el('h1', {}, state.bets.some(b => b.player === team) ? 'Star staked' : 'Waiting for the reveal'), yearList(films, {theirs, open: state.bets.find(b => b.player === team)?.slot ?? null, kind: 'star', hint: 'Your star'})];
    return [head, el('h1', {}, 'Do you disagree?'), el('p', {}, `Tap another gap to stake a star. If ${other} are wrong and you are right, you take the film. Otherwise the star is gone.`),
      yearList(films, {theirs, taken: state.bets.map(b => b.slot), open: bet, kind: 'star', hint: 'Hold to stake a star', onpick: i => { bet = i; draw(); }, onhold: () => { navigator.vibrate?.(60); send({type: 'bet', slot: bet}); }}),
      button('No, we agree', () => send({type: 'pass'}), 'go')];
  }
}
