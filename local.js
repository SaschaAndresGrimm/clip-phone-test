// Plays the host's own music files. They stay on this device: nothing is uploaded or stored.
import {CLIP_SECONDS, since} from './clips.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
const words = s => ' ' + s.normalize('NFD').replace(/[\u0300-\u036f.'’]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';

// "Jaws (1975).mp3" works for any film. Without a year, the name must contain a film the game knows.
export function filmFromName(name, known) {
  const base = name.replace(/\.[^.]+$/, '').replace(/^\d{1,3}\s*[-._]\s*/, '').replace(/_/g, ' ');
  const dated = base.match(/^(.*\S)\s*\((\d{4})\)/);
  if (dated && dated[2] >= 1888 && dated[2] <= new Date().getFullYear() + 1) return {title: dated[1], year: Number(dated[2])};
  const film = [...known].sort((a, b) => b.title.length - a.title.length).find(f => words(base).includes(words(f.title)));
  return film ? {title: film.title, year: film.year} : null;
}

export function readFiles(files, known) {
  const films = [], skipped = [];
  for (const file of files) {
    const film = filmFromName(file.name, known);
    if (!film || films.some(f => words(f.title) === words(film.title) && f.year === film.year)) skipped.push(file.name);
    else films.push({...film, file});
  }
  return {films, skipped};
}

// Same methods as Clips, so the game does not care where the music comes from.
export class LocalClips {
  constructor(log) {
    this.log = log;
    this.audio = new Audio();
  }

  async open() {}

  async prepare(candidates) {
    const [clip] = candidates;
    const t0 = performance.now();
    URL.revokeObjectURL(this.audio.src);
    const loaded = new Promise(resolve => {
      this.audio.oncanplay = () => resolve('ready');
      this.audio.onerror = () => resolve('unreadable');
    });
    this.audio.src = URL.createObjectURL(clip.file);
    this.audio.load();
    const result = await Promise.race([loaded, wait(15000).then(() => 'timeout')]);
    this.log({event: 'load', film: clip.film.title, kind: 'own file', id: 'own file', result, seconds: since(t0)});
    return result === 'ready' ? clip : null;
  }

  async play(clip, {onStart, onSlow}) {
    this.stopped = false;
    let started = false;
    const t0 = performance.now();
    this.audio.play().then(() => { started = true; onStart(); }, () => { this.stopped = true; });
    while (!this.stopped && !this.audio.ended && this.audio.currentTime < CLIP_SECONDS) {
      await wait(100);
      if (!started && performance.now() - t0 > 4000) { onSlow(); break; }
    }
    this.audio.pause();
    this.log({event: 'end', id: 'own file', seconds: since(t0)});
    return started;
  }

  skipCurrent() {}
  get hangs() { return false; }
  stop() { this.stopped = true; }
  close() { this.stop(); this.audio.pause(); }
}
