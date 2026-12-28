// A team's controller. It draws the state the shared screen sends and returns taps.
import {joinRoom} from './net.js';
import {openGaps} from './rules.js';
import {allowMotion, whenFaceDown} from './flip.js';
import {el, button, stars, count, gapName, missList, load, save, keepAwake} from './ui.js';

export function openPhone(code) {
  const root = document.getElementById('root');
  const main = el('main'), note = el('div', {id: 'note', role: 'status'});
  root.replaceChildren(note, main);
  document.body.className = 'phone';
  let id = load('phone', null);
  if (!id) save('phone', id = crypto.randomUUID());
  let state = null, armed = null, bet = null, shown = '', choosing = false, warning, phase = '', settled = 0, report = '';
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
      if (s === 'lost') { warning = setTimeout(() => { note.textContent = 'Connection lost. Reconnecting…'; }, 4000); return; }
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
    document.body.className = 'phone' + (me ? ` c${team}` : '') + (me && state.active === team && state.phase !== 'lobby' && state.phase !== 'over' ? ' on' : '');
    // Skip identical redraws, so typing a name or scrolling is not interrupted.
    const {seconds, ...rest} = state;
    const key = JSON.stringify([rest, !!armed, bet, choosing]);
    if (key === shown) return;
    shown = key;
    main.replaceChildren(...content(team, me).filter(Boolean));
  }

  function content(team, me) {
    if (!me || choosing) return choose();
    const mine = state.active === team, other = state.teams[state.active]?.name;
    const head = el('p', {className: 'who'}, el('b', {}, me.name), state.phase === 'lobby' ? '' : state.solo ? ` ${count(me.films.length)}, ${me.misses} of ${state.maxMisses} misses` : ` ${me.films.length}/${state.target} ${stars(me.stars)}`);
    const own = me.films && el('details', {}, el('summary', {}, 'Your timeline'), gaps(me.films));
    switch (state.phase) {
      case 'lobby': return [head, el('h1', {}, 'You’re in'), el('p', {}, 'Teammates can scan the code and pick the same team.'),
        el('p', {}, `Teams so far: ${state.teams.map(t => t.name).join(', ')}.`),
        startButton(), button('Change team', () => { choosing = true; draw(); }, 'quiet')];
      case 'loading': return [head, el('h1', {}, mine ? 'You’re next' : `${other} are next`), el('p', {}, 'The clip is loading on the shared screen.'),
        mine && state.mode !== 'files' && button('Try another clip', () => send({type: 'skip'}), 'quiet'), own];
      case 'stuck': return [head, el('h1', {}, 'Clips are not loading'), el('p', {}, 'Nobody loses anything.'), button('Try again', () => send({type: 'retry'}), 'go'), own];
      case 'ready': return state.solo ? [head, el('h1', {}, 'Ready to play'), button('Start the clip', () => send({type: 'start'}), 'go'), own]
        : mine ? [head, el('h1', {}, armed ? 'Now lay it face down' : 'Your turn'),
        el('p', {}, armed ? 'The clip starts on the shared screen. Look up!' : 'Tap Ready, then lay this phone face down to start the clip.'),
        !armed && button('Ready', arm, 'go'), button('Start without turning it over', () => send({type: 'start'}), 'quiet')]
        : [head, el('h1', {}, `${other} start the clip`), el('p', {}, 'Listen along. You can disagree with their answer afterwards.'), own];
      case 'placing': return mine ? [head, el('h1', {}, 'When did it come out?'), gaps(me.films, {picked: state.pick, onpick: i => send({type: 'pick', slot: i})}), lockButton(), state.slow && button('Skip this clip, no miss', () => send({type: 'skip'}), 'quiet')]
        : [head, el('h1', {}, `${other} are deciding`), el('p', {}, state.pick === null ? 'Where would you put it?' : `They lean towards: ${gapName(state.teams[state.active].films, state.pick).toLowerCase()}.`), gaps(state.teams[state.active].films, {picked: state.pick})];
      case 'disagree': return disagree(team, head, mine, other);
      case 'reveal': return [head, el('p', {className: 'year'}, String(state.result.year)), el('h1', {}, state.result.title), el('p', {}, state.headline),
        mine && !state.solo && !state.starGiven && button('We named it: add a star', () => send({type: 'star'}), 'quiet'),
        mine && state.starGiven && el('p', {}, 'Star added.'),
        button(state.over ? 'See the result' : 'Next turn', () => send({type: 'next'}), 'go'),
        el('details', {}, el('summary', {}, 'Something wrong with this clip?'), ...['Title was visible', 'Clip gave the year away', 'An ad interrupted'].map(text => button(text, e => { e.target.disabled = true; send({type: 'note', text}); }, 'quiet')))];
      case 'over': return [head, el('h1', {}, state.headline), state.endNote && el('p', {}, state.endNote), state.solo && missList(me.missed), button('Play again', () => send({type: 'begin'}), 'go'), copyButton(), gaps(me.films)];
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

  function lockButton() {
    const b = button('Lock it in', () => send({type: 'lock'}), 'go');
    b.disabled = state.pick === null || !state.heard;
    if (!state.heard) b.textContent = 'Wait for the clip';
    else if (state.pick !== null) b.textContent = `Lock in: ${gapName(state.teams[state.active].films, state.pick).toLowerCase()}`;
    return b;
  }

  function disagree(team, head, mine, other) {
    if (mine) return [head, el('h1', {}, 'Locked in'), el('p', {}, 'The other teams can now disagree.')];
    if (!state.waiting[team]) return [head, el('h1', {}, state.bets.some(b => b.player === team) ? 'Star staked' : 'Waiting for the reveal')];
    const ok = button('Stake a star on it', () => send({type: 'bet', slot: bet}), 'go');
    ok.disabled = bet === null;
    return [head, el('h1', {}, 'Do you disagree?'), el('p', {}, `If ${other} are wrong and you are right, you take the film. Otherwise you lose the star.`),
      gaps(state.teams[state.active].films, {picked: state.pick, taken: state.bets.map(b => b.slot), mine: bet, onpick: i => { bet = i; draw(); }}),
      ok, button('No, we agree', () => send({type: 'pass'}), 'quiet')];
  }

  function gaps(films, {picked = null, taken = [], mine = null, onpick} = {}) {
    const list = el('div', {className: 'gaps'});
    const open = openGaps(films);
    for (let i = 0; i <= films.length; i++) {
      if (open.includes(i) && (onpick || picked === i)) {
        const rivalView = state.phase === 'disagree';
        const b = button(gapName(films, i), () => onpick?.(i), 'gap');
        b.setAttribute('aria-pressed', rivalView ? mine === i : picked === i);
        b.disabled = !onpick || (rivalView && (picked === i || taken.includes(i)));
        if (rivalView && picked === i) b.append(' (their answer)');
        list.append(b);
      }
      if (films[i]) list.append(el('div', {className: 'film'}, el('b', {}, String(films[i].year)), films[i].title));
    }
    return list;
  }

  function copyButton() {
    const b = button('Copy test data', async () => {
      const text = report;
      try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; }
      catch (e) { const area = el('textarea', {readonly: '', value: text}); b.replaceWith(area); area.select(); }
    }, 'quiet');
    return b;
  }
}
