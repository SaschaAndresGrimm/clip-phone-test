// Game rules only: no screen or player code, so they can be tested alone. A player is a team of one or more people.
export const TARGET = 5;
export const MAX_MISSES = 3;
export const START_STARS = 2;
export const MAX_STARS = 5;

export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// recent: titles played lately, oldest first. They go to the bottom of the deck, the latest last; at most half the films count as recent.
export function newGame(names, films, rng = Math.random, recent = []) {
  const late = recent.slice(-Math.floor(films.length / 2)), age = f => late.lastIndexOf(f.title);
  const deck = shuffle(films, rng).sort((a, b) => age(a) - age(b));
  const players = names.map(name => ({name, stars: START_STARS, misses: 0, films: [deck.shift()]}));
  return {players, deck, active: 0, solo: names.length === 1, over: false};
}

// Films from the same year are right in either order.
export function fits(films, slot, year) {
  return (slot === 0 || films[slot - 1].year <= year) && (slot === films.length || films[slot].year >= year);
}

// Gaps a film can go into. Films from the same year sit together, with no gap between them.
export function openGaps(films) {
  return Array.from({length: films.length + 1}, (_, i) => i)
    .filter(i => i === 0 || i === films.length || films[i - 1].year !== films[i].year);
}

function addFilm(player, film) {
  player.films.push(film);
  player.films.sort((a, b) => a.year - b.year);
}

// challenges: [{player: index, slot}]. Returns the index of whoever keeps the film, or null.
export function resolveTurn(game, film, slot, challenges = []) {
  const active = game.players[game.active];
  const line = [...active.films];
  let keeper = null;
  if (fits(line, slot, film.year)) keeper = game.active;
  else active.misses++;
  for (const c of challenges) {
    if (keeper === null && fits(line, c.slot, film.year)) keeper = c.player;
    else game.players[c.player].stars--;
  }
  if (keeper !== null) addFilm(game.players[keeper], film);
  game.over = game.solo ? active.misses >= MAX_MISSES : game.players.some(p => p.films.length >= TARGET);
  return keeper;
}

export function awardStar(game) {
  const p = game.players[game.active];
  p.stars = Math.min(MAX_STARS, p.stars + 1);
}

export function nextTurn(game) {
  game.active = (game.active + 1) % game.players.length;
}

export function ranking(game) {
  return [...game.players].sort((a, b) => b.films.length - a.films.length || b.stars - a.stars);
}
