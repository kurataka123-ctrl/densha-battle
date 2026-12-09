// こうかおん（ピコピコ音を その場で つくる。音の ファイルは つかわない）
const KEY = 'densha-mute';
let ac = null;
let muted = false;
try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}

export const isMuted = () => muted;
export function setMuted(v) {
  muted = !!v;
  try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {}
}

// iPhone では、さいしょに 画面を タップした ときに 音の じゅんびを する ひつようが ある
export function unlock() {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
  } catch (e) {}
}

function play(seq) {
  if (muted) return;
  try {
    unlock();
    let t = ac.currentTime + 0.01;
    for (const [f, d, type = 'square', vol = 0.07] of seq) {
      if (f > 0) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + d);
        o.connect(g).connect(ac.destination);
        o.start(t); o.stop(t + d + 0.02);
      }
      t += d * 0.9;
    }
  } catch (e) {}
}

export const SE = {
  get: () => play([[523, .1], [659, .1], [784, .1], [1047, .32]]),
  rare: () => play([[784, .08], [988, .08], [1175, .08], [1568, .08], [1175, .08], [1568, .4]]),
  bad: () => play([[220, .25, 'sawtooth', .05]]),
  pick: () => play([[880, .06]]),
  tap: () => play([[660, .04, 'triangle', .06]]),
  clash: () => play([[180, .15, 'sawtooth', .06], [120, .3, 'sawtooth', .06]]),
  hit: () => play([[300, .08, 'square', .05], [200, .12, 'square', .05]]),
  start: () => play([[392, .12], [523, .12], [659, .12], [784, .3]]),
  win: () => play([[523, .15], [659, .15], [784, .15], [1047, .15], [784, .12], [1047, .5]]),
  lose: () => play([[392, .2, 'triangle'], [330, .2, 'triangle'], [262, .45, 'triangle']]),
  join: () => play([[660, .1], [880, .2]]),
};
