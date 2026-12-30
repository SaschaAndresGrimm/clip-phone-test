// Draws a rendered film set: two exposures of the same room (practical lights only, all lights) mixed live, so lights can strike, flicker and sweep.
import {setName, hasPicture, loadFace, decadeOf} from './decades.js';

const VERT = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const FRAG = `precision highp float;varying vec2 v;uniform sampler2D dim,lit;uniform vec2 fit;uniform float a,b,zoom,t;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 u=(v-.5)*fit/zoom+.5+vec2(sin(t*.11),cos(t*.09))*.0022;
vec3 d=pow(texture2D(dim,u).rgb,vec3(2.2)),l=pow(texture2D(lit,u).rgb,vec3(2.2));
float sweep=smoothstep(0.,.35,b*1.35-v.x*.9-(1.-v.y)*.1);
vec3 c=mix(d*a,l,sweep);
vec2 q=v-.5;c*=1.-dot(q,q)*.42;c*=mix(.2,1.,smoothstep(.0,.34,v.y));c*=1.-.74*smoothstep(.58,1.,v.x)*smoothstep(.68,.95,v.y);
c=pow(c,vec3(1./2.2));c+=(h(gl_FragCoord.xy+fract(t)*91.)-.5)*.022;gl_FragColor=vec4(c,1.);}`;

const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const within = (promise, ms) => Promise.race([promise, new Promise((_, no) => setTimeout(no, ms, new Error('slow')))]);

// Returns the element to show, and load/play/stop. `isTall` tells whether to use the pictures made for upright phones.
export function filmSet(isTall) {
  const box = document.createElement('div'), canvas = document.createElement('canvas'), typed = document.createElement('b');
  box.className = 'filmset';
  typed.setAttribute('aria-hidden', 'true');
  box.append(canvas, typed);
  const gl = canvas.getContext('webgl', {alpha: false, antialias: false});
  const light = {a: 0, b: 0, zoom: 1.12};
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let running = false, ratio = 1, at, textures, year = 0, tall = false, loading = Promise.resolve(), tl;
  if (gl) {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    at = Object.fromEntries(['dim', 'lit', 'fit', 'a', 'b', 'zoom', 't'].map(n => [n, gl.getUniformLocation(prog, n)]));
    gl.uniform1i(at.dim, 0);
    gl.uniform1i(at.lit, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    textures = [0, 1].map(i => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(3));
      for (const [k, x] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
      return t;
    });
  }
  function draw(now) {
    if (!running) return;
    const r = canvas.getBoundingClientRect(), k = Math.min(devicePixelRatio, 1920 / Math.max(r.width, 1), 2);
    const w = Math.max(1, Math.round(r.width * k)), h = Math.max(1, Math.round(r.height * k));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    gl.uniform2f(at.fit, Math.min(1, w / h / ratio), Math.min(1, ratio * h / w));
    gl.uniform1f(at.a, light.a);
    gl.uniform1f(at.b, light.b);
    gl.uniform1f(at.zoom, light.zoom);
    gl.uniform1f(at.t, now / 1000 % 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    requestAnimationFrame(draw);
  }
  // Safe to call again for the same year. Never rejects: without pictures the year appears in type on black.
  function load(y) {
    if (y === year && tall === isTall()) return loading;
    year = y;
    tall = isTall();
    const base = `img/set/${setName(y)}${tall ? 'p' : ''}`;
    return loading = (async () => {
      let pics = null;
      try { pics = await within(Promise.all([picture(`${base}-dim.webp`), picture(`${base}.webp`), loadFace(y)]), 8000); } catch (e) { /* drawn in type instead */ }
      if (year !== y) return;
      box.style.backgroundImage = pics && !gl ? `url(${base}.webp)` : '';
      typed.textContent = pics && hasPicture(y) ? '' : tall ? `${String(y).slice(0, 2)} ${String(y).slice(2)}` : String(y);
      typed.className = 'f' + decadeOf(y);
      canvas.hidden = !gl || !pics;
      if (!gl || !pics) return;
      ratio = pics[1].width / pics[1].height;
      pics.slice(0, 2).forEach((p, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, textures[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, p); });
    })();
  }
  // Tubes strike unevenly, hold, and then the main light sweeps across the set. `words` arrive with it.
  function play(words, delay) {
    tl?.kill();
    Object.assign(light, {a: 0, b: 0, zoom: 1.12});
    const start = () => { box.classList.add('on'); if (!running && gl) { running = true; requestAnimationFrame(draw); } };
    if (still) { Object.assign(light, {a: 1, b: 1, zoom: 1}); start(); return; }
    const t = tl = window.gsap.timeline({delay});
    t.call(start, null, 0).set(typed, {opacity: 0}, 0).set(words, {opacity: 0}, 0);
    for (const [when, a] of [[.24, .7], [.3, .08], [.39, .9], [.44, .25], [.52, 1]]) t.set(light, {a}, when);
    t.set(typed, {opacity: 1}, .52).to(light, {b: 1, duration: 1.15, ease: 'power2.inOut'}, .87).to(light, {zoom: 1, duration: 5.5, ease: 'expo.out'}, .24);
    words.forEach((w, i) => t.fromTo(w, {opacity: 0, yPercent: i ? 0 : 30}, {opacity: 1, yPercent: 0, duration: .8, ease: 'expo.out', clearProps: 'transform'}, 1.17 + i * .22));
  }
  function stop() { tl?.kill(); running = false; box.classList.remove('on'); }
  return {el: box, load, play, stop};
}
