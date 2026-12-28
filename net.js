// Links phones to the shared screen. PeerJS's free public server only introduces the devices;
// game messages then go between them directly, or through its relay if a network blocks that.
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const PREFIX = 'film-timeline-';
const LOST_AFTER_MS = 12000;
const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(5)), n => LETTERS[n % LETTERS.length]).join('');

// Resolves with {code, broadcast}. Phones are known by an id they keep across reconnects.
export function openRoom({onMessage, onPhones}) {
  const links = new Map(); // phone id -> {conn, seen}
  const broadcast = msg => { for (const {conn} of links.values()) if (conn.open) conn.send(msg); };
  setInterval(() => {
    for (const [id, link] of links) {
      if (Date.now() - link.seen > LOST_AFTER_MS) { links.delete(id); link.conn.close(); onPhones([...links.keys()]); }
    }
  }, 2000);
  return new Promise((resolve, reject) => {
    const attempt = left => {
      const code = newCode();
      const peer = new Peer(PREFIX + code);
      let opened = false;
      peer.on('open', () => { if (!opened) { opened = true; resolve({code, broadcast}); } });
      // Phones already linked stay linked when the introduction server drops out.
      peer.on('disconnected', () => { if (opened) setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 2000); });
      peer.on('error', e => {
        if (opened) return;
        peer.destroy();
        if (e.type === 'unavailable-id' && left > 0) attempt(left - 1); else reject(e);
      });
      peer.on('connection', conn => {
        const id = String(conn.metadata?.phone || '').slice(0, 40);
        if (!id) return conn.close();
        conn.on('open', () => {
          const old = links.get(id);
          links.set(id, {conn, seen: Date.now()});
          if (old) old.conn.close();
          onPhones([...links.keys()]);
        });
        conn.on('data', msg => {
          const link = links.get(id);
          if (!link || link.conn !== conn) return;
          link.seen = Date.now();
          // Answered, because the phone also has to know the link works while nothing changes in the game.
          if (msg?.type === 'ping') conn.send({type: 'pong'});
          else if (msg && typeof msg === 'object') onMessage(id, msg);
        });
        // A closed link counts as away only once the phone has had time to reconnect: see the timer above.
      });
    };
    attempt(4);
  });
}

// Keeps trying until the shared screen answers, and again whenever the link drops.
export function joinRoom(code, phone, {onState, onStatus}) {
  let peer = null, conn = null, last = 0, began = 0;
  const connect = () => {
    began = Date.now();
    peer?.destroy();
    conn = null;
    const mine = peer = new Peer();
    mine.on('open', () => {
      if (peer !== mine) return;
      const c = conn = mine.connect(PREFIX + code, {reliable: true, serialization: 'json', metadata: {phone}});
      c.on('open', () => { last = Date.now(); onStatus('linked'); });
      c.on('data', msg => { last = Date.now(); if (msg?.type !== 'pong') onState(msg); });
      c.on('close', () => { if (conn === c) { onStatus('lost'); connect(); } });
    });
    mine.on('error', e => { if (peer === mine) onStatus(e.type === 'peer-unavailable' ? 'no room' : 'lost'); });
  };
  connect();
  const ping = () => { if (conn?.open) conn.send({type: 'ping'}); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = Date.now(); ping(); } });
  setInterval(() => {
    if (conn?.open && Date.now() - last < LOST_AFTER_MS) return ping();
    if (Date.now() - began > 8000) { onStatus('lost'); connect(); }
  }, 2500);
  return {send(msg) { if (conn?.open) conn.send(msg); }};
}
