import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame, fits, openGaps, resolveTurn, awardStar, nextTurn, ranking, TARGET, MAX_STARS} from './rules.js';
import {FILMS} from './films.js';
import {filmFromName, readFiles} from './local.js';

const film = year => ({title: String(year), year});
const game = (years, players = 3) => ({
  players: Array.from({length: players}, (_, i) => ({name: 'P' + i, stars: 2, misses: 0, films: i ? [film(1990)] : years.map(film)})),
  deck: [], active: 0, solo: players === 1, over: false
});

test('a film fits only between its neighbours, and same years fit either way', () => {
  const line = [1970, 1980, 1990].map(film);
  assert.deepEqual([0, 1, 2, 3].map(s => fits(line, s, 1985)), [false, false, true, false]);
  assert.deepEqual([0, 1, 2, 3].map(s => fits(line, s, 1980)), [false, true, true, false]);
  assert.deepEqual([0, 1, 2, 3].map(s => fits(line, s, 1960)), [true, false, false, false]);
});
test('films from the same year have no gap between them, and every year still has a right gap', () => {
  const line = [1980, 1994, 1994, 2001, 2001].map(film);
  assert.deepEqual(openGaps(line), [0, 1, 3, 5]);
  assert.deepEqual(openGaps([film(1980)]), [0, 1]);
  for (let year = 1975; year < 2005; year++) assert.ok(openGaps(line).some(g => fits(line, g, year)), String(year));
});
test('a correct player keeps the film and challengers lose their star', () => {
  const g = game([1970, 1990]);
  assert.equal(resolveTurn(g, film(1980), 1, [{player: 1, slot: 0}]), 0);
  assert.deepEqual(g.players[0].films.map(f => f.year), [1970, 1980, 1990]);
  assert.equal(g.players[1].stars, 1);
});
test('a right challenger takes the film and keeps the star', () => {
  const g = game([1970, 1990]);
  assert.equal(resolveTurn(g, film(1980), 0, [{player: 2, slot: 2}, {player: 1, slot: 1}]), 1);
  assert.equal(g.players[1].films.length, 2);
  assert.deepEqual(g.players.map(p => p.stars), [2, 2, 1]);
});
test('nobody keeps a film that everyone misplaced', () => {
  const g = game([1970, 1990]);
  assert.equal(resolveTurn(g, film(1980), 0), null);
  assert.equal(g.players[0].films.length, 2);
});
test('the game ends at the target, and a solo run after three misses', () => {
  const g = game(Array.from({length: TARGET - 1}, (_, i) => 1960 + i));
  resolveTurn(g, film(2000), TARGET - 1);
  assert.ok(g.over);
  const s = game([1990], 1);
  for (let i = 0; i < 3; i++) { assert.ok(!s.over); resolveTurn(s, film(1980), 1); }
  assert.ok(s.over);
});
test('stars are capped, turns go round, ranking uses films then stars', () => {
  const g = game([1970, 1990]);
  for (let i = 0; i < 9; i++) awardStar(g);
  assert.equal(g.players[0].stars, MAX_STARS);
  nextTurn(g); nextTurn(g); nextTurn(g);
  assert.equal(g.active, 0);
  assert.equal(ranking(g)[0].name, 'P0');
});
test('music files are matched by name', () => {
  const read = n => { const f = filmFromName(n, FILMS); return f && `${f.title} ${f.year}`; };
  assert.equal(read('Jaws (1975).mp3'), 'Jaws 1975');
  assert.equal(read('12 Angry Men (1957).mp3'), '12 Angry Men 1957');
  assert.equal(read('03 - Amélie (2001) theme.m4a'), 'Amélie 2001');
  assert.equal(read('John Williams - E.T. Flying Theme.mp3'), 'E.T. 1982');
  assert.equal(read('star_wars main title.mp3'), 'Star Wars 1977');
  assert.equal(read('Holiday mix.mp3'), null);
  const {films, skipped} = readFiles([{name: 'Jaws.mp3'}, {name: 'jaws (1975).mp3'}, {name: 'x.mp3'}], FILMS);
  assert.deepEqual([films.length, skipped.length], [1, 2]);
});
test('films have a year, enough have clips, and a new game deals one film each', () => {
  for (const f of FILMS) assert.ok(f.year > 1900, f.title);
  for (const kind of ['themes', 'trailers']) assert.ok(FILMS.filter(f => f[kind].length).length >= 20, kind);
  const g = newGame(['A', 'B', 'C', 'D'], FILMS);
  assert.equal(g.deck.length, FILMS.length - 4);
  assert.equal(new Set([...g.deck, ...g.players.flatMap(p => p.films)]).size, FILMS.length);
});
test('films played lately come last, and never more than half the films wait', () => {
  const films = Array.from({length: 10}, (_, i) => ({title: 'f' + i, year: 1980 + i}));
  const order = recent => { const g = newGame(['A'], films, Math.random, recent); return [...g.players[0].films, ...g.deck].map(f => f.title); };
  assert.deepEqual(order(['f3', 'f1', 'f7']).slice(-3), ['f3', 'f1', 'f7']);
  assert.deepEqual(order(films.map(f => f.title)).slice(-5), ['f5', 'f6', 'f7', 'f8', 'f9']);
  assert.equal(new Set(order(['f3', 'gone'])).size, 10);
});
