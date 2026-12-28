// Phone orientation: 1 = screen facing up, -1 = facing down.
let up = null;
const listeners = new Set();
addEventListener('deviceorientation', e => {
  if (e.beta === null) return;
  up = Math.cos(e.beta * Math.PI / 180) * Math.cos(e.gamma * Math.PI / 180);
  listeners.forEach(f => f());
});

// iPhones ask for permission, which must happen in a tap.
export async function allowMotion() {
  if (typeof DeviceOrientationEvent?.requestPermission !== 'function') return 'not needed';
  try { return await DeviceOrientationEvent.requestPermission(); } catch (e) { return 'refused'; }
}

function when(test, holdMs) {
  let check, timer;
  const promise = new Promise(resolve => {
    check = () => {
      if (up === null || !test(up)) { clearTimeout(timer); timer = null; }
      else timer ??= setTimeout(resolve, holdMs);
    };
    listeners.add(check);
    check();
  });
  return {promise, cancel() { listeners.delete(check); clearTimeout(timer); }};
}
export const whenFaceDown = () => when(u => u < -0.85, 400);
export const whenFaceUp = () => when(u => u > 0.3, 300);
