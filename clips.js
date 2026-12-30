// Loads clips ahead of time and plays them. A clip is "ready" once YouTube has shown any ad,
// started the video and been stopped again at its first moments.
export const CLIP_SECONDS = 30;
const LOAD_LIMIT_MS = 90000;
const SOUND_AFTER_MS = 800, AD_AFTER_MS = 2500;
const wait = ms => new Promise(r => setTimeout(r, ms));

export class Clips {
  constructor(elementId, log) {
    this.elementId = elementId;
    this.log = log;
    this.job = 0;
    this.heard = [];
    this.onAd = () => {};
  }

  // Must first run from a tap, so the browser allows sound later.
  async open(firstId) {
    if (this.yt) return;
    await new Promise(resolve => {
      if (window.YT?.Player) return resolve();
      window.onYouTubeIframeAPIReady = resolve;
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      document.head.append(s);
    });
    await new Promise(resolve => {
      const yt = new YT.Player(this.elementId, {
        width: '100%', height: '100%', videoId: firstId,
        playerVars: {playsinline: 1, controls: 0, disablekb: 1, fs: 0, rel: 0},
        events: {
          onReady: () => { this.yt = yt; resolve(); },
          onStateChange: e => { this.heard.push('state ' + e.data); this.onState?.(e.data); },
          onError: e => this.heard.push('error ' + e.data),
          onAutoplayBlocked: () => this.heard.push('blocked')
        }
      });
    });
  }

  // Tries each clip in turn. Resolves with the ready clip, or null if none works or a newer job took over.
  async prepare(candidates) {
    const job = ++this.job;
    for (const clip of candidates) {
      this.skip = false;
      this.loadingSince = performance.now();
      const t0 = performance.now();
      this.heard = [];
      this.yt.mute();
      this.yt.setVolume(100);
      this.#stopAtFirstFrame();
      this.yt.loadVideoById({videoId: clip.id, startSeconds: clip.start});
      const result = await this.#untilPlaying(clip, job, t0);
      if (job !== this.job) return null;
      this.onState = null;
      clearTimeout(this.adTimer);
      clearTimeout(this.soundTimer);
      this.#showing(false);
      this.log({event: 'load', film: clip.film.title, kind: clip.kind, id: clip.id, result, ad: this.ad, seconds: since(t0)});
      this.yt.pauseVideo();
      if (result === 'ready') return clip;
    }
    return null;
  }

  // The clip loads muted, so nobody hears it early. An ad gets its sound back: it shows as "unstarted" (-1)
  // that lasts, while a clip without an ad mostly moves on within a second or two. After the ad
  // the clip buffers (3), which mutes it again, and then plays (1), which pauses it.
  #stopAtFirstFrame() {
    let loaded = false;
    this.caught = this.ad = false;
    clearTimeout(this.adTimer);
    clearTimeout(this.soundTimer);
    this.onState = state => {
      clearTimeout(this.adTimer);
      clearTimeout(this.soundTimer);
      if (state !== -1) this.#showing(false);
      if (state === -1) {
        loaded = this.yt.getDuration() > 0;
        this.soundTimer = setTimeout(() => { loaded = true; this.yt.unMute(); }, SOUND_AFTER_MS);
        this.adTimer = setTimeout(() => { this.ad = true; this.#showing(true); }, AD_AFTER_MS);
      } else if (state === 3) this.yt.mute();
      else if (state === 1 && loaded) { this.yt.pauseVideo(); this.caught = true; }
    };
  }

  #showing(on) { if (!!this.adNow !== on) { if (!on) this.loadingSince = performance.now(); this.adNow = on; this.onAd(); } }

  async #untilPlaying(clip, job, t0) {
    while (performance.now() - t0 < LOAD_LIMIT_MS) {
      if (job !== this.job) return 'replaced';
      if (this.skip) return 'skipped by tap';
      const error = this.heard.find(h => h.startsWith('error'));
      if (error) return error;
      if (this.caught) return 'ready';
      // Fallback. The state must have changed since loading, or it could still describe the previous clip.
      if (this.heard.includes('state 1') && this.yt.getPlayerState() === 1 && this.yt.getCurrentTime() > clip.start + 0.2) return 'ready';
      await wait(100);
    }
    return this.heard.includes('blocked') ? 'blocked' : 'timeout';
  }

  skipCurrent() { this.skip = true; }
  // Only for a load that hangs. YouTube does not allow a way around its ads, so an ad does not count as hanging.
  get hangs() { const ms = performance.now() - this.loadingSince; return ms > (this.adNow ? 60000 : 8000); }

  // Plays a ready clip. Times follow the playback position, so an ad cannot shift them.
  // onPicture comes once YouTube's title should have faded.
  async play(clip, {onStart, onSlow, onPicture}) {
    const t0 = performance.now();
    const from = this.yt.getCurrentTime();
    this.stopped = false;
    this.heard = [];
    this.yt.unMute();
    this.yt.playVideo();
    let started = false, slow = false, pictured = false, result = 'finished';
    for (;;) {
      await wait(100);
      const played = this.yt.getCurrentTime() - from;
      if (this.yt.isMuted()) this.yt.unMute();
      if (this.stopped) { result = 'stopped'; break; }
      if (this.heard.some(h => h.startsWith('error'))) { result = 'error'; break; }
      if (!started && played > 0.2) {
        started = true;
        // Sent again now that the clip runs, in case the player missed it while it was stopped.
        this.yt.unMute();
        this.yt.setVolume(100);
        this.log({event: 'play', id: clip.id, delay: since(t0)});
        onStart();
      }
      if (!started && !slow && performance.now() - t0 > 4000) {
        slow = true;
        this.log({event: 'slow start', id: clip.id, heard: this.heard.join(', ')});
        onSlow();
      }
      if (!pictured && played > 6) { pictured = true; onPicture(); }
      if (played >= CLIP_SECONDS || this.yt.getPlayerState() === 0) break;
    }
    this.log({event: 'end', id: clip.id, result, seconds: since(t0), muted: this.yt.isMuted(), volume: this.yt.getVolume()});
    this.yt.pauseVideo();
    return started;
  }

  stop() { this.stopped = true; }
  close() { this.job++; this.stopped = true; this.yt?.stopVideo?.(); }
}

export const since = t0 => Math.round((performance.now() - t0) / 100) / 10;
