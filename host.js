// The shared screen. It owns the game; phones only send taps and draw what they are sent.
import {newGame, openGaps, resolveTurn, awardStar, nextTurn, ranking, shuffle, TARGET, MAX_MISSES} from './rules.js';
import {FILMS} from './films.js';
import {Clips, CLIP_SECONDS, since} from './clips.js';
import {LocalClips, readFiles} from './local.js';
import {openRoom} from './net.js';
import {el, button, stars, count, gapName, middleGap, fill, isNarrow, isShort, slate, leader, copyButton, load, save, keepAwake} from './ui.js';
import {studio} from './studio.js';
import {filmSet} from './filmset.js';
import {titleClass} from './decades.js';
import {reels} from './reel.js';
import {programme} from './programme.js';
import qrcode from './vendor/qrcode.mjs';

const DISAGREE_SECONDS = 25;
const MIN_OWN_FILMS = 8;
const GIVE_UP_AFTER = 4;
export const MAX_TEAMS = 4;

export async function openHost() {
  const root = document.getElementById('root');
  document.body.className = 'host';
  const room3d = studio(point), set = filmSet(isNarrow), wheel = reels();
  const top = el('header'), center = el('section', {id: 'center'}), clapper = slate(center), stage = el('div', {id: 'stage', className: 'away'}, el('div', {id: 'player'}));
  // Beside the clapperboard: the carousel and the buttons on a phone, and the finished programme on any.
  const side = el('div', {className: 'side'}), dock = el('div', {className: 'dock'});
  root.replaceChildren(room3d.el, set.el, top, clapper, side, stage);
  center.append(el('h1', {}, 'Opening a game…'));
  new ResizeObserver(() => { if (!document.body.classList.contains('in-reveal')) room3d.clear(clapper.offsetTop + clapper.offsetHeight); }).observe(clapper);

  const record = [];
  let turn = 0;
  const log = entry => record.push({turn, ...entry});
  const youtube = new Clips('player', log), local = new LocalClips(log);
  let clips = youtube, hanging = false;
  youtube.onAd = () => render();
  // Opened during the first tap, so the browser allows sound later.
  const playerOpen = youtube.open(FILMS.find(f => f.themes.length).themes[0][0]);

  let own = {films: [], skipped: []};
  const picker = el('input', {type: 'file', accept: 'audio/*', multiple: '', className: 'picker', 'aria-label': 'Choose music files'});
  root.append(picker);
  picker.onchange = () => { own = readFiles(picker.files, FILMS); render(); };
  const canStart = () => teams.length > 0 && (mode !== 'files' || own.films.length >= MIN_OWN_FILMS);

  const hereName = el('input', {maxlength: '14', placeholder: 'Team name', 'aria-label': 'Name of the team on this screen', autocomplete: 'off', value: load('team', '')});
  const teams = [];           // {name, phones: Set, here: plays on this screen}
  let online = [];
  let mode = 'theme', phase = 'lobby', game = null, preload = null, current = null, played = null, room;
  let pick = null, bets = [], passed = new Set(), result = null, ended = '', heard = false, playing = false, picture = false, slow = false, deadline = 0, timer = null, watch = null, starGiven = false, silent = false, unveiled = 0, best = null, stake = null;

  try {
    room = await openRoom({onMessage, onPhones: ids => { online = ids; if (game) log({event: 'phones', count: ids.length}); render(); }});
  } catch (e) {
    center.replaceChildren(el('h1', {}, 'No connection'), el('p', {}, 'The service that links the phones did not answer. Check the internet connection and try again.'),
      button('Try again', () => location.reload(), 'go'));
    return;
  }
  const shape = () => `${innerWidth} ${isShort()}`;
  let width = shape();
  addEventListener('resize', () => { if (shape() !== width) { width = shape(); if (phase !== 'reveal') render(); } });
  keepAwake();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) keepAwake(); });
  render();

  // ---- messages from phones ----
  function teamOf(phone) { return teams.findIndex(t => t.phones.has(phone)); }
  function onMessage(phone, m) {
    if (m.type === 'team') return joinTeam(phone, m);
    const team = teamOf(phone);
    if (team < 0) return;
    act(team, m);
  }
  // This screen can be a team too. With the name of a team that is there already, it joins that one.
  function joinHere(name) {
    const clean = name.trim().slice(0, 14) || 'This screen';
    const t = teams.find(x => x.name.toLowerCase() === clean.toLowerCase());
    if (t) t.here = true;
    else if (teams.length < MAX_TEAMS) teams.push({name: clean, phones: new Set(), here: true});
    render();
  }
  function leaveHere() {
    const i = home();
    delete teams[i].here;
    if (!teams[i].phones.size) teams.splice(i, 1);
    render();
  }
  function home() { return teams.findIndex(t => t.here); }
  // A gap chosen on this screen: the answer of the team that plays here, or the gap for its star.
  function point(slot) {
    if (phase === 'placing' && here()) act(game.active, {type: 'pick', slot});
    else if (phase === 'disagree' && canBet(home()) && slot !== pick) { stake = slot; render(); }
  }
  function joinTeam(phone, {name, index}) {
    let t = teams[index];
    if (!t) {
      const clean = String(name || '').trim().slice(0, 14);
      if (phase !== 'lobby' || teams.length >= MAX_TEAMS || !clean) return;
      t = teams.find(x => x.name.toLowerCase() === clean.toLowerCase());
      if (!t) teams.push(t = {name: clean, phones: new Set()});
    }
    teams.forEach(x => x.phones.delete(phone));
    t.phones.add(phone);
    if (phase === 'lobby') for (let i = teams.length - 1; i >= 0; i--) if (!teams[i].phones.size && !teams[i].here) teams.splice(i, 1);
    render();
  }

  // Every action, from a phone or from this screen. Anything out of turn is ignored.
  function act(team, m) {
    const mine = game && team === game.active;
    const slot = game && openGaps(active().films).includes(m.slot) ? m.slot : null;
    if (m.type === 'begin' && (phase === 'lobby' || phase === 'over')) begin();
    else if (m.type === 'mode' && phase === 'lobby' && ['mix', 'theme', 'trailer', 'files'].includes(m.mode)) { mode = m.mode; render(); }
    else if (m.type === 'skip' && phase === 'loading' && mine && clips.hangs) clips.skipCurrent();
    else if (m.type === 'skip' && phase === 'placing' && mine) { silent = heard; clips.stop(); } // Costs nothing: startClip moves on to another film.
    else if (m.type === 'retry' && phase === 'stuck') { game.deck.push(...game.failed.splice(0)); preloadNext(); turnStart(); }
    else if (m.type === 'start' && phase === 'ready' && mine) startClip(m.how === 'face down' ? 'face down' : 'tap');
    else if (m.type === 'pick' && phase === 'placing' && mine && slot !== null) { pick = slot; render(); }
    else if (m.type === 'lock' && phase === 'placing' && mine && heard && pick !== null) lock();
    else if (m.type === 'bet' && phase === 'disagree' && canBet(team) && slot !== null && slot !== pick && !bets.some(b => b.slot === slot)) { bets.push({player: team, slot}); settle(); }
    else if (m.type === 'pass' && phase === 'disagree' && canBet(team)) { passed.add(team); settle(); }
    else if (m.type === 'star' && phase === 'reveal' && mine && !starGiven && !game.solo) { starGiven = true; awardStar(game); render(); }
    else if (m.type === 'note' && phase === 'reveal') log({event: 'note', text: String(m.text).slice(0, 40), id: result.id, start: current.start});
    else if (m.type === 'next' && phase === 'reveal') advance();
  }
  const active = () => game.players[game.active];
  const canBet = i => i >= 0 && i !== game.active && game.players[i].stars > 0 && !passed.has(i) && !bets.some(b => b.player === i);

  // ---- the game ----
  async function begin() {
    if (!canStart()) return;
    clips = mode === 'files' ? local : youtube;
    phase = 'loading';
    record.length = 0;
    turn = 1;
    game = {...newGame(teams.map(t => t.name), filmsFor(mode), Math.random, load('recent', [])), failed: []};
    game.players.forEach(p => remember(p.films[0]));
    game.players.forEach(p => { p.missed = []; });
    log({event: 'game', teams: teams.length, phones: online.length, mode, screen: `${innerWidth}x${innerHeight}`});
    render();
    if (clips === youtube) await playerOpen;
    preloadNext();
    turnStart();
  }
  // Remembered on this device, so the next game starts with other films.
  function remember(film) { save('recent', [...load('recent', []).filter(t => t !== film.title), film.title].slice(-200)); }
  function filmsFor(m) {
    if (m === 'files') return own.films;
    return FILMS.filter(f => m === 'mix' ? f.themes.length + f.trailers.length : f[m + 's'].length);
  }
  function candidates(film) {
    if (film.file) return [{film, kind: 'theme', id: 'own file', file: film.file}];
    const kinds = mode === 'mix' ? shuffle(['theme', 'trailer']) : [mode];
    return kinds.flatMap(kind => film[kind + 's'].map(([id, start]) => ({film, kind, id, start})));
  }
  // Loads the next clip while everyone looks at the reveal, so an ad costs less waiting.
  function preloadNext() {
    const p = preload = {clip: null, done: false, readyAt: 0};
    p.promise = (async () => {
      // Several refusals in a row point to a problem with the player or the network, so the films are kept for a retry.
      for (let tries = 0; tries < GIVE_UP_AFTER && game.deck.length && preload === p; tries++) {
        const film = game.deck.shift();
        const clip = await clips.prepare(candidates(film));
        if (preload !== p) return;
        if (clip) { p.clip = clip; break; }
        game.failed.push(film);
      }
      p.done = true;
      p.readyAt = performance.now();
      render();
    })();
  }
  async function turnStart() {
    pick = stake = null; bets = []; passed = new Set(); result = null; picture = slow = heard = starGiven = silent = false;
    phase = 'loading';
    render();
    clearInterval(watch);
    watch = setInterval(() => { if (hanging !== (phase === 'loading' && !!clips.hangs)) { hanging = !hanging; render(); } if (phase !== 'loading') clearInterval(watch); }, 500);
    // After a quick lock and reveal, the last clip may still be stopping. Its successor starts loading only then.
    await played;
    const p = preload, began = performance.now();
    if (!p) return;
    await p.promise;
    if (preload !== p) return;
    const waited = p.readyAt > began;
    log({event: 'turn', waited: waited ? since(began) : 0, readyBefore: waited ? 0 : Math.round((began - p.readyAt) / 1000)});
    if (!p.clip && !game.failed.length) return finish('empty');
    phase = p.clip ? 'ready' : 'stuck';
    if (!p.clip) log({event: 'stuck', left: game.deck.length, failed: game.failed.length});
    render();
  }
  async function startClip(how) {
    const p = preload, clip = current = p.clip;
    log({event: 'start', how});
    phase = 'placing';
    pick = middleGap(active().films);
    playing = true;
    set.load(clip.film.year);
    render();
    played = clips.play(clip, {
      onStart() { heard = true; slow = false; render(); },
      onSlow() { slow = true; render(); },
      onPicture() { picture = true; render(); }
    }).then(started => {
      playing = false;
      return started;
    });
    const started = await played;
    if ((!started || silent) && phase === 'placing') {
      log({event: started ? 'no sound' : 'never started', id: clip.id});
      preloadNext();
      return turnStart();
    }
    render();
  }
  function lock() {
    result = {film: current.film, id: current.id};
    clips.stop();
    phase = 'disagree';
    deadline = Date.now() + DISAGREE_SECONDS * 1000;
    timer = setInterval(() => { if (Date.now() > deadline) reveal(); else render(); }, 1000);
    settle();
  }
  function settle() { if (game.players.some((p, i) => canBet(i))) render(); else reveal(); }
  function reveal() {
    if (phase !== 'disagree') return;
    clearInterval(timer);
    const said = gapName(active().films, pick);
    const keeper = resolveTurn(game, result.film, pick, bets);
    result = {...result, keeper, said};
    if (keeper !== game.active) active().missed.push({title: result.film.title, year: result.film.year, said});
    remember(result.film);
    log({event: 'reveal', film: result.film.title, by: here() ? wheel.way() || (compact() ? 'not moved' : 'click') : 'phone', right: keeper === game.active, said, misses: active().misses, bets: bets.length});
    phase = 'reveal';
    render();
    // Only now, or the next clip would be on screen while the teams still think about this one.
    if (!game.over) played.then(() => { if (phase !== 'over') preloadNext(); });
  }
  function advance() {
    if (game.over) return finish(game.solo ? 'misses' : 'target');
    nextTurn(game);
    turn++;
    turnStart();
  }
  function finish(why) {
    ended = why;
    preload = null;
    clips.close();
    log({event: 'finished', why, films: game.players.map(p => p.films.length)});
    if (game.solo) {
      const films = active().films.length, before = load('best', 0);
      best = {films: Math.max(films, before), now: films > before};
      save('best', best.films);
    }
    phase = 'over';
    render();
  }

  // ---- what phones see ----
  function publicState() {
    return {
      phase, mode, canStart: canStart(), target: TARGET, maxMisses: MAX_MISSES,
      teams: teams.map((t, i) => ({name: t.name, phones: [...t.phones].filter(p => online.includes(p)), ...(game?.players[i] ? {stars: game.players[i].stars, misses: game.players[i].misses, missed: game.players[i].missed, films: game.players[i].films} : {})})),
      members: Object.fromEntries(teams.flatMap((t, i) => [...t.phones].map(p => [p, i]))),
      active: game?.active ?? null, solo: game?.solo ?? false, over: game?.over ?? false,
      kind: phase === 'ready' ? preload.clip.kind : null,
      pick, bets, waiting: phase === 'disagree' ? game.players.map((p, i) => canBet(i)) : [],
      seconds: phase === 'disagree' ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : 0,
      starGiven, heard, slow, hanging, ad: !!clips.adNow, song: current?.kind === 'theme', soon: phase === 'placing' || phase === 'disagree' ? current.film.year : null, headline: headline(), endNote: phase === 'over' ? endNote() : '', result: phase === 'reveal' ? {said: result.said, title: result.film.title, year: result.film.year, keeper: result.keeper} : null
    };
  }
  function headline() {
    if (phase === 'reveal' && game.solo) return result.keeper === null ? `Miss ${active().misses} of ${MAX_MISSES}. You said: ${result.said.toLowerCase()}.` : 'Right, you keep it';
    if (phase === 'reveal') return result.keeper === null ? 'Nobody keeps it' : result.keeper === game.active ? `${active().name} keep it` : `${game.players[result.keeper].name} take it`;
    if (phase === 'over') {
      const [a, b] = ranking(game);
      if (game.solo) return `That’s a wrap: ${count(a.films.length)}`;
      return b.films.length === a.films.length && b.stars === a.stars ? 'It’s a tie' : `${a.name} win`;
    }
    return '';
  }

  function endNote() {
    if (ended === 'clips') return `The game stopped because no more clips would load${game.solo ? `, not because of misses. You had ${active().misses} of ${MAX_MISSES}` : ''}.`;
    if (ended === 'empty') return 'Every film has been played.';
    return game.solo ? `Third miss. ${best.now ? 'This is your new best.' : `Your best is ${count(best.films)}.`}` : '';
  }

  // ---- drawing ----
  function render() {
    room?.broadcast(publicState());
    if (phase === 'over') sendReport();
    drawStage();
    drawStatus();
    if (phase !== 'reveal' && unveiled) { unveiled = 0; set.stop(); room3d.relight(); }
    clapper.classList.toggle('shut', phase === 'placing' || phase === 'disagree');
    document.body.className = `host in-${phase}${stage.className === 'big' ? ' watching' : stage.className === 'ad' ? ' ad-on' : ''}${isNarrow() ? ' narrow' : isShort() ? ' short' : ''}${clips === local ? ' no-video' : ''}`;
    if (!compact() || !game || phase === 'reveal') { side.replaceChildren(); wheel.drop(); }
    ({lobby, loading, stuck, ready, placing, disagree, reveal: revealed, over})[phase]();
  }
  // Always in the same place with the same parts, so nothing jumps when a phone drops out or a turn moves on.
  function drawStatus() {
    top.hidden = !game || (phase === 'over' && game.solo);
    if (top.hidden) return;
    const step = {loading: 0, stuck: 0, ready: 1, placing: 2, disagree: 3, reveal: 4}[phase];
    const steps = ['Load', 'Start', 'Place', 'Disagree', 'Reveal'];
    top.replaceChildren(...[
      el('div', {className: 'teams'}, ...game.players.map((p, i) => {
        const linked = teams[i].here || [...teams[i].phones].some(id => online.includes(id));
        return el('div', {className: `team ${i === game.active && phase !== 'over' ? 'on' : ''}`},
          !(game.solo && teams[i].here) && el('b', {}, p.name),
          el('span', {}, game.solo ? `${count(p.films.length)}, ${p.misses} of ${MAX_MISSES} misses` : `${p.films.length}/${TARGET}`),
          !game.solo && el('span', {className: 'stars', 'aria-label': `${p.stars} stars`}, stars(p.stars)),
          !(game.solo && teams[i].here) && el('small', {className: linked ? 'here' : ''}, teams[i].here ? 'this screen' : linked ? 'phone linked' : 'phone away'));
      })),
      phase !== 'over' && el('ol', {className: 'steps', 'aria-label': 'This turn'}, ...steps.map((s, i) => {
        if (game.solo && i === 3) return null;
        const li = el('li', {}, s);
        if (i === step) li.setAttribute('aria-current', 'step');
        return li;
      }))].filter(Boolean));
  }
  // Small while an ad or the title may show; large once a trailer's title has faded; away when stopped.
  function drawStage() {
    const loading = preload && !preload.done && !playing;
    const big = playing && picture && current.kind === 'trailer';
    stage.className = clips === local ? 'away' : big ? 'big' : loading && clips.adNow && phase === 'loading' ? 'ad' : playing || loading ? 'small' : 'away';
  }
  // On a phone the buttons sit below the timeline, in reach of a thumb.
  const say = (title, ...rest) => {
    const parts = rest.filter(Boolean), below = compact() && phase !== 'over' && phase !== 'lobby' ? parts.filter(p => p.tagName === 'BUTTON') : [];
    center.replaceChildren(el('h1', {}, title), ...parts.filter(p => !below.includes(p)));
    dock.replaceChildren(...below);
  };
  function compact() { return isNarrow() || isShort(); }
  const fromScreen = (label, m) => button(label, () => act(game?.active ?? 0, m), 'quiet');
  // On a phone the timeline is a carousel, on a larger screen the whole film set.
  function showLine(o = {}, next = {}) {
    if (!compact()) return room3d.show({films: active().films, small: stage.className === 'big', ...o});
    room3d.show({films: []});
    fill(side, [wheel.show(turn, active().films, {slot: null, ...next}).el, dock]);
  }
  function here() { return teams[game.active]?.here; }

  function lobby() {
    const url = `${location.origin}${location.pathname}?room=${room.code}`;
    const old = center.querySelector('.lobby');
    const list = el('div', {className: 'lobbyteams'}, ...teams.map(t => el('div', {}, el('b', {}, t.name), el('span', {}, t.here ? 'on this screen' : t.phones.size === 1 ? '1 phone' : `${t.phones.size} phones`))));
    const playing = home() >= 0;
    if (!teams.length) list.append(el('p', {}, 'No teams yet.'));
    const own = playing ? button('Stop playing on this screen', leaveHere, 'quiet')
      : teams.length < MAX_TEAMS && el('form', {className: 'join', onsubmit: e => { e.preventDefault(); save('team', hereName.value.trim()); joinHere(hereName.value); }}, hereName, el('button', {type: 'submit'}, 'Play on this screen'));
    const go = button('Start the game', () => act(0, {type: 'begin'}), 'go');
    go.disabled = !canStart();
    const modes = el('div', {className: 'choice', role: 'group', 'aria-label': 'Clips'}, ...[['theme', 'Themes'], ['mix', 'Mix'], ['trailer', 'Trailers'], ['files', 'My music files']].map(([id, label]) => {
      const b = button(label, () => act(0, {type: 'mode', mode: id}));
      b.setAttribute('aria-pressed', mode === id);
      return b;
    }));
    const right = el('div', {}, el('h1', {}, 'Scan to join'), el('p', {}, `Each team joins with its own phone. One team can play on this screen, also alone. Up to ${MAX_TEAMS} teams.`), list, own, modes, mode === 'files' ? ownFiles() : el('p', {className: 'own'}, mode === 'theme' ? 'YouTube shows the name of the tune, not the film.' : 'YouTube shows the film’s title for a moment when a trailer starts.'), go);
    if (old) old.lastChild.replaceWith(right);
    else center.replaceChildren(el('div', {className: 'lobby'}, el('div', {className: 'code'}, qr(url), el('b', {}, room.code), el('span', {}, url.replace(/^https?:\/\//, '').replace(/\?.*/, ''))), right));
  }
  function ownFiles() {
    const {films, skipped} = own;
    const status = !films.length && !skipped.length ? `Name each file like “Jaws (1975).mp3”. You need at least ${MIN_OWN_FILMS} films. The files stay on this device.`
      : `${count(films.length)} ready${films.length < MIN_OWN_FILMS ? `, at least ${MIN_OWN_FILMS} needed` : ''}.${skipped.length ? ` Skipped, because the name has no known film or year, or is a repeat: ${skipped.slice(0, 4).join(', ')}${skipped.length > 4 ? ` and ${skipped.length - 4} more` : ''}.` : ''}`;
    return el('div', {className: 'own'}, button('Choose files', () => picker.click(), 'quiet'), el('p', {}, status));
  }
  function loading() {
    say(here() ? 'You’re next' : `${active().name}, you’re next`, el('p', {}, clips !== youtube ? 'The next song is loading.' : clips.adNow ? 'YouTube is showing an ad. If the video has a Skip button, use it there.' : 'The next clip is loading.'), leader(), hanging && fromScreen('It hangs. Try another clip', {type: 'skip'}));
    showLine();
  }
  function stuck() {
    say('Clips are not loading', el('p', {}, 'YouTube refused several clips in a row. Check the internet connection, then try again. Nobody loses anything.'),
      game.deck.length + game.failed.length > 0 && button('Try again', () => act(game.active, {type: 'retry'}), 'go'), button('End the game', () => finish('clips'), 'quiet'));
    showLine();
  }
  function ready() {
    say(here() ? 'Your turn' : `${active().name}, your turn`, el('p', {}, `${preload.clip.kind === 'theme' ? 'A theme song.' : 'A trailer or scene. The picture grows after a few seconds.'} ${here() ? '' : game.solo ? 'Tap Start on your phone.' : 'Lay your phone face down to start it.'}`), here() ? button('Start the clip', () => act(game.active, {type: 'start'}), 'go') : fromScreen('Start from here', {type: 'start'}));
    showLine();
  }
  function placing() {
    const song = current.kind === 'theme', films = active().films, mine = here();
    const text = slow ? 'The clip has not started. If an ad is showing, let it finish or skip it. You can also skip this clip without a miss.'
      : !heard ? 'The clip is starting.' : `${song ? 'The film’s year, not the song’s. ' : ''}${!mine ? 'Swipe the films on your phone, then lock it in.' : compact() ? 'Swipe the films.' : 'Click a gap or drag the sheet, then lock it in.'}`;
    const go = mine && heard && button('', () => { if (compact()) pick = wheel.slot(); act(game.active, {type: 'lock'}); }, 'go');
    const name = slot => { if (go) go.textContent = `Lock in: ${gapName(films, slot).toLowerCase()}`; };
    const line = {slot: pick, live: !!mine, marks: mine ? [] : [{slot: pick, text: active().name}], onmove: name, onpick: point};
    name(pick);
    say(mine ? 'Which year?' : `${active().name}: which year?`, el('p', {}, text), go, slow && fromScreen('Skip this clip', {type: 'skip'}),
      heard && mine && clips === youtube && button('No sound? Skip it', () => act(game.active, {type: 'skip'}), 'quiet hush'));
    showLine({slot: pick, label: mine ? 'Here?' : `${active().name} here?`}, line);
  }
  function disagree() {
    const films = active().films, names = game.players.filter((p, i) => canBet(i)).map(p => p.name).join(', '), me = home(), mine = canBet(me);
    const marks = [{slot: pick, text: active().name}, ...bets.map(b => ({slot: b.slot, text: `★ ${game.players[b.player].name}`}))];
    const taken = slot => marks.some(m => m.slot === slot);
    if (stake !== null && taken(stake)) stake = null;
    const go = mine && button('', () => act(me, {type: 'bet', slot: stake}), 'go');
    const name = slot => {
      stake = slot === null || taken(slot) ? null : slot;
      if (!go) return;
      go.disabled = stake === null;
      go.textContent = stake === null ? `${compact() ? 'Swipe to' : 'Click'} another gap to disagree` : `Stake a star: ${gapName(films, stake).toLowerCase()}`;
    };
    if (mine) name(stake);
    say(mine ? `${game.players[me].name}, do you disagree?` : 'Does anyone disagree?', el('p', {}, `${active().name} say ${gapName(films, pick).toLowerCase()}. Still deciding: ${names}.`),
      el('div', {className: 'count'}, leader(String(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)))), !mine && button('Reveal now', reveal, 'quiet')),
      go, mine && button('No, we agree', () => act(me, {type: 'pass'}), 'quiet'));
    showLine({slot: pick, label: `${active().name} say here`, bets: [...bets.map(b => ({slot: b.slot, name: game.players[b.player].name})), ...(mine && stake !== null ? [{slot: stake, name: 'Here?'}] : [])]},
      {slot: pick, once: true, live: mine, kind: mine ? 'star' : 'sheet', marks, onmove: mine ? name : undefined});
  }
  async function revealed() {
    if (unveiled === turn) return;
    unveiled = turn;
    const shown = turn, {film} = result;
    const title = el('h1', {className: titleClass(film)}, film.title), said = el('p', {}, headline()), next = fromScreen(game.over ? 'See the result' : 'Next turn', {type: 'next'});
    const star = !game.solo && here() && button('We named it: add a star', () => { act(game.active, {type: 'star'}); star.disabled = true; star.textContent = 'Star added'; }, 'quiet');
    const words = [title, said, star, next].filter(Boolean);
    words.forEach(w => { w.style.opacity = 0; });
    center.replaceChildren(...words);
    await set.load(film.year);
    if (unveiled === shown) set.play(words, room3d.unveil());
  }
  function over() {
    const [first] = ranking(game); // Every other team sees its own films on its phones.
    say(headline(), endNote() && el('p', {}, endNote()),
      button('Play again', () => act(0, {type: 'begin'}), 'go'), copyButton(report), el('p', {className: 'tip'}, 'To help the test, paste the test data into the chat.'));
    room3d.show({films: []});
    // Built once, so it doesn't start over when a phone drops out.
    if (side.dataset.shown !== `${record.length} ${innerWidth}` || !side.children.length) side.replaceChildren(programme(first.films, game.solo ? first.missed : [], !compact()));
    side.dataset.shown = `${record.length} ${innerWidth}`;
  }

  // In parts, because the phone link silently drops any message over 16 kB, which a long game's report exceeds.
  function sendReport() {
    const parts = report().match(/[^]{1,5000}/g);
    parts.forEach((text, i) => room.broadcast({type: 'report', first: i === 0, text}));
  }
  function report() {
    const loads = record.filter(r => r.event === 'load'), turns = record.filter(r => r.event === 'turn');
    return ['shared screen test 11', `clip length ${CLIP_SECONDS}`, navigator.userAgent,
      `turns ${turns.length}, turns that had to wait ${turns.filter(t => t.waited > 0).length}, waits ${turns.map(t => t.waited).join(' ')}`,
      `loads ${loads.length}, not ready ${loads.filter(l => l.result !== 'ready').map(l => l.id + ' ' + l.result).join('; ') || 'none'}`,
      ...record.map(r => JSON.stringify(r))].join('\n');
  }
}

function qr(text) {
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  const n = code.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.isDark(y, x)) d += `M${x + 3} ${y + 3}h1v1h-1z`;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  svg.setAttribute('viewBox', `0 0 ${n + 6} ${n + 6}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'QR code to join');
  path.setAttribute('d', d);
  svg.append(path);
  return svg;
}
