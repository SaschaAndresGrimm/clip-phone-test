import {newGame, resolveTurn, awardStar, nextTurn, ranking, shuffle, TARGET, MAX_MISSES} from './rules.js';
import {FILMS} from './films.js';
import {Clips, since} from './clips.js';
import {allowMotion, whenFaceDown, whenFaceUp} from './flip.js';

const main = document.getElementById('main');
const stage = document.getElementById('stage');
const dataButton = document.getElementById('data');
const record = [];
const log = entry => record.push({turn, ...entry});
const clips = new Clips('player', log);
let game = null, mode = 'mix', turn = 0, audio, preload;

// ---- small helpers ----
function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on') || k === 'className' || k === 'disabled' || k === 'value') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...children.filter(c => c !== null && c !== undefined));
  return e;
}
const button = (label, onclick, className = '') => el('button', {onclick, className, type: 'button'}, label);
const show = (...children) => { main.replaceChildren(...children.filter(Boolean)); scrollTo(0, 0); };
const stars = n => '★'.repeat(n) || 'no stars';
// The stopped player waits out of view, so it does not give the next film away.
const showPlayer = visible => { stage.classList.toggle('away', !visible); document.body.classList.toggle('staged', visible); };

function beep() {
  const tone = audio.createOscillator();
  tone.frequency.value = 880;
  tone.connect(audio.destination);
  tone.start();
  tone.stop(audio.currentTime + 0.5);
  navigator.vibrate?.(400);
}

// ---- start ----
function setup(names = load('names', ['', '', '', ''])) {
  dataButton.hidden = true;
  showPlayer(false);
  const inputs = names.map((n, i) => el('input', {value: n, maxlength: '14', placeholder: i ? 'Empty seat' : 'Player 1', 'aria-label': `Player ${i + 1}`, autocomplete: 'off'}));
  const modes = el('div', {className: 'choice', role: 'group', 'aria-label': 'Clips'});
  const drawModes = () => modes.replaceChildren(...[['mix', 'Mix'], ['theme', 'Themes'], ['trailer', 'Trailers']].map(([id, label]) => {
    const b = button(label, () => { mode = id; drawModes(); });
    b.setAttribute('aria-pressed', mode === id);
    return b;
  }));
  drawModes();
  const best = load('best', 0);
  show(
    el('h1', {}, 'Which film came first?'),
    el('p', {}, `Hear a theme or watch a trailer, then place the film on your timeline. First to ${TARGET} films wins. Alone, you play until ${MAX_MISSES} misses.`),
    el('h2', {}, 'Players'), el('div', {className: 'names'}, ...inputs),
    el('h2', {}, 'Clips'), modes,
    button('Start game', () => {
      const all = inputs.map(i => i.value.trim());
      save('names', all);
      const given = all.filter(Boolean);
      start(given.length ? given : ['Player 1']);
    }, 'go'),
    best ? el('p', {className: 'small'}, `Best solo timeline: ${best} films`) : null,
    el('p', {className: 'small'}, 'Test version. Clips come from YouTube and may show ads. Your game is not sent anywhere.')
  );
}

async function start(names) {
  audio ??= new (window.AudioContext || window.webkitAudioContext)();
  audio.resume();
  record.length = 0;
  dataButton.hidden = false;
  turn = 1;
  game = newGame(names, mode === 'trailer' ? FILMS.filter(f => f.trailers.length) : FILMS);
  log({event: 'game', players: names.length, mode});
  keepAwake();
  show(el('h1', {}, 'Getting the player ready…'));
  if (!clips.yt) {
    showPlayer(true);
    const f = game.deck[0];
    await clips.open((f.themes[0] || f.trailers[0])[0]);
  }
  preloadNext();
  turnStart();
}

function keepAwake() { navigator.wakeLock?.request('screen').catch(() => {}); }
document.addEventListener('visibilitychange', () => {
  if (!game) return;
  log({event: document.hidden ? 'page hidden' : 'page visible'});
  if (!document.hidden) keepAwake();
});

// ---- loading the next clip while others are still playing ----
function candidates(film) {
  const kinds = mode === 'mix' ? shuffle(['theme', 'trailer']) : [mode, mode === 'theme' ? 'trailer' : 'theme'];
  return kinds.flatMap(kind => film[kind + 's'].map(([id, start]) => ({film, kind, id, start})));
}
function preloadNext() {
  const p = preload = {clip: null, done: false, readyAt: 0};
  showPlayer(true);
  p.promise = (async () => {
    while (game.deck.length && preload === p) {
      const clip = await clips.prepare(candidates(game.deck.shift()));
      if (preload !== p) return;
      if (clip) { p.clip = clip; break; }
    }
    p.done = true;
    p.readyAt = performance.now();
    showPlayer(false);
  })();
}

// ---- one turn ----
const active = () => game.players[game.active];
function heading(text) {
  return [
    game.solo
      ? el('p', {className: 'score'}, `${active().films.length} films, ${active().misses} of ${MAX_MISSES} misses`)
      : el('p', {className: 'score'}, ...game.players.map((p, i) => el('span', {className: i === game.active ? 'on' : ''}, `${p.name} ${p.films.length}/${TARGET} `, el('i', {}, stars(p.stars))))),
    el('h1', {}, text)
  ];
}

async function turnStart() {
  const p = preload, began = performance.now();
  if (!p.done) {
    show(...heading(`${active().name}, your turn is next`),
      el('p', {}, 'The clip is loading below. An ad may play first; skip it when YouTube lets you.'),
      button('Try another clip', () => clips.skipCurrent(), 'quiet'));
    await p.promise;
    if (preload !== p) return;
  }
  log({event: 'turn', waited: p.readyAt > began ? since(began) : 0, readyBefore: p.readyAt > began ? 0 : Math.round((began - p.readyAt) / 1000)});
  if (!p.clip) return finish('No more films with a working clip.');
  const theme = p.clip.kind === 'theme';
  show(...heading(`${active().name}, it’s your turn`),
    el('p', {}, theme
      ? 'This one is a theme song. Tap Ready, then lay the phone face down. Turn it up again when you have heard enough.'
      : 'This one is a trailer or scene. Tap Ready, then lay the phone face down. Turn it up at the beep and watch.'),
    button('Ready', () => listen(p.clip), 'go'),
    timeline(active().films));
}

async function listen(clip) {
  const theme = clip.kind === 'theme';
  audio.resume();
  const permission = await allowMotion();
  showPlayer(true);
  const down = whenFaceDown();
  let how = 'face down';
  await Promise.race([
    down.promise,
    new Promise(resolve => show(...heading('Lay the phone face down'),
      el('p', {}, 'The clip starts by itself.'),
      button('Start without turning it over', () => { how = 'tap'; resolve(); }, 'quiet')))
  ]);
  down.cancel();
  log({event: 'start', how, permission});

  let upWatch = null;
  const playing = (...extra) => show(...heading(theme ? 'Listen' : 'Watch'), ...extra, button('I know enough', () => clips.stop(), 'quiet'));
  playing();
  const started = await clips.play(clip, {
    onStart() {
      if (theme && how === 'face down') {
        upWatch = whenFaceUp();
        upWatch.promise.then(() => clips.stop());
      }
    },
    onSlow() { playing(el('p', {}, 'The clip has not started. An ad may be playing, or tap the video to start it.')); },
    onBeep() { if (!theme) beep(); }
  });
  upWatch?.cancel();
  showPlayer(false);
  if (!started) log({event: 'never started', id: clip.id});
  place(clip);
}

function timeline(films, {onpick, picked, marks = {}} = {}) {
  const row = el('div', {className: 'line'});
  for (let i = 0; i <= films.length; i++) {
    if (onpick) {
      const where = films.length === 0 ? 'Here' : i === 0 ? `Before ${films[0].year}` : i === films.length ? `After ${films[i - 1].year}` : `Between ${films[i - 1].year} and ${films[i].year}`;
      const b = button(marks[i] || (picked === i ? '?' : '+'), () => onpick(i), 'slot');
      b.setAttribute('aria-label', where);
      b.setAttribute('aria-pressed', picked === i);
      row.append(b);
    }
    if (films[i]) row.append(el('div', {className: 'film'}, el('b', {}, String(films[i].year)), films[i].title));
  }
  return row;
}

function place(clip) {
  preloadNext();
  const line = active().films;
  let slot = null;
  const draw = () => {
    const ok = button('Place it here', () => (game.solo ? reveal(clip, slot, []) : challenge(clip, slot)), 'go');
    ok.disabled = slot === null;
    show(...heading('When did it come out?'),
      el('p', {}, game.solo ? 'Tap a gap in your timeline.' : 'Say the title aloud if you know it. Then tap a gap in your timeline.'),
      timeline(line, {picked: slot, onpick: i => { slot = i; draw(); }}), ok);
  };
  draw();
}

function challenge(clip, slot) {
  const line = active().films;
  const bets = [];
  let who = null;
  const draw = () => {
    const marks = {[slot]: active().name.slice(0, 3)};
    for (const b of bets) marks[b.slot] = game.players[b.player].name.slice(0, 3);
    const rivals = game.players.map((p, i) => ({p, i})).filter(({p, i}) => i !== game.active && p.stars > 0 && !bets.some(b => b.player === i));
    show(...heading(who === null ? 'Does anyone disagree?' : `${game.players[who].name}, tap the right gap`),
      el('p', {}, 'A rival can stake a star on another gap. If they are right and the player is wrong, they take the film.'),
      timeline(line, {picked: slot, marks, onpick: i => {
        if (who === null || marks[i]) return;
        bets.push({player: who, slot: i});
        who = null;
        draw();
      }}),
      el('div', {className: 'rivals'}, ...rivals.map(({p, i}) => {
        const b = button(`${p.name} disagrees`, () => { who = who === i ? null : i; draw(); }, 'quiet');
        b.setAttribute('aria-pressed', who === i);
        return b;
      })),
      button('Reveal', () => reveal(clip, slot, bets), 'go'));
  };
  draw();
}

function reveal(clip, slot, bets) {
  const player = active();
  const keeper = resolveTurn(game, clip.film, slot, bets);
  log({event: 'reveal', film: clip.film.title, right: keeper === game.active});
  const result = keeper === game.active ? `${player.name} keeps it`
    : keeper !== null ? `${game.players[keeper].name} takes it` : 'Nobody keeps it';
  const named = game.solo ? null : button(`${player.name} named it: add a star`, e => { awardStar(game); e.target.disabled = true; e.target.textContent = 'Star added'; }, 'quiet');
  const notes = ['Title was visible', 'Clip gave the year away', 'An ad interrupted'].map(text => {
    const b = button(text, () => { b.disabled = true; log({event: 'note', text, id: clip.id}); }, 'quiet');
    return b;
  });
  show(...heading(result),
    el('div', {className: 'film big ' + (keeper === null ? 'lost' : '')}, el('b', {}, String(clip.film.year)), clip.film.title),
    named,
    button(game.over ? 'See the result' : 'Next', () => {
      if (game.over) return finish();
      nextTurn(game);
      turn++;
      turnStart();
    }, 'go'),
    el('details', {}, el('summary', {}, 'Something wrong with this clip?'), el('div', {className: 'rivals'}, ...notes)));
}

function finish(reason) {
  dataButton.hidden = true;
  preload = null;
  clips.close();
  showPlayer(false);
  const rank = ranking(game);
  const top = rank[0];
  if (game.solo) save('best', Math.max(load('best', 0), top.films.length));
  const tied = rank[1] && rank[1].films.length === top.films.length && rank[1].stars === top.stars;
  log({event: 'finished', films: game.players.map(p => p.films.length)});
  const out = el('textarea', {readonly: '', 'aria-label': 'Test data', value: report()});
  const copy = button('Copy test data', async () => {
    try { await navigator.clipboard.writeText(out.value); copy.textContent = 'Copied'; }
    catch (e) { out.select(); copy.textContent = 'Select the text and copy it'; }
  });
  show(el('h1', {}, game.solo ? `Your timeline has ${top.films.length} films` : tied ? 'It’s a tie' : `${top.name} wins`),
    reason ? el('p', {}, reason) : null,
    ...game.players.map(p => el('section', {}, el('h2', {}, `${p.name}, ${p.films.length} films`), timeline(p.films))),
    button('Play again', () => setup(), 'go'),
    el('h2', {}, 'Help improve the test'),
    el('p', {}, 'Copy this and paste it into the chat. It holds clip timings, not names.'), copy, out);
}

function report() {
  const loads = record.filter(r => r.event === 'load'), turns = record.filter(r => r.event === 'turn');
  return [
    'playable test 1', navigator.userAgent,
    `turns ${turns.length}, turns that had to wait ${turns.filter(t => t.waited > 0).length}, waits ${turns.map(t => t.waited).join(' ')}`,
    `loads ${loads.length}, not ready ${loads.filter(l => l.result !== 'ready').map(l => l.id + ' ' + l.result).join('; ') || 'none'}`,
    ...record.map(r => JSON.stringify(r))
  ].join('\n');
}
dataButton.onclick = () => {
  navigator.clipboard.writeText(report()).then(() => { dataButton.textContent = 'Copied'; });
};

// ---- storage ----
function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem('film-timeline-' + key)) ?? fallback; } catch (e) { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem('film-timeline-' + key, JSON.stringify(value)); } catch (e) { /* private mode */ }
}

setup();
