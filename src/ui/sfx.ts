// 効果音は WebAudio で合成する（音声ファイルを持たない）。URL に ?mute を付けると鳴らさない。
import { settings } from './storage.ts';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const forceMute = typeof location !== 'undefined' && new URLSearchParams(location.search).has('mute');
let on = !forceMute && settings.sfx();

export const isOn = (): boolean => on;
export function setOn(v: boolean): void {
  on = v && !forceMute;
  settings.setSfx(v);
}

function audio(): AudioContext | null {
  if (!on) return null;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 20;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(comp).connect(ctx.destination);
    }
    // iOS は 'interrupted' にもなる。動いていなければ起こす
    if (ctx.state !== 'running') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

// iOS Safari は指を離した（touchend / click）ときの操作でないと音を解禁しないことがある。最初の 1 回だけ起こしておく
if (typeof document !== 'undefined') {
  const unlock = (): void => {
    if (audio()) {
      document.removeEventListener('touchend', unlock, true);
      document.removeEventListener('click', unlock, true);
    }
  };
  document.addEventListener('touchend', unlock, true);
  document.addEventListener('click', unlock, true);
}

const last: Record<string, number> = {};
const gate = (k: string, ms: number): boolean => {
  const n = performance.now();
  if (n - (last[k] ?? -1e9) < ms) return false;
  last[k] = n;
  return true;
};

function tone(freq: number, dur: number, type: OscillatorType, vol: number, at = 0, slideTo?: number, lp = 0): void {
  const c = audio();
  if (!c || !master) return;
  const t0 = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  if (lp) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lp;
    o.connect(f).connect(g);
  } else o.connect(g);
  g.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.03);
}

// ペンタトニック（ド レ ミ ソ ラ）。ほしがつくたびに音が上がる。
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98, 1760];
const buzz = (ms: number): void => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* 無視 */
  }
};

export const sfx = {
  /** 鏡をひっくり返した（カチッ） */
  flip(): void {
    if (!gate('flip', 45)) return; // 連打でも音が重ならない
    // 毎回ほんの少し音の高さを揺らす（同じ音の連打で耳が疲れない）
    const j = 1 + (Math.random() - 0.5) * 0.08;
    tone(900 * j, 0.05, 'square', 0.05, 0, 600 * j, 2600);
    tone(1500 * j, 0.03, 'sine', 0.04, 0.01);
    tone(2400 * j, 0.09, 'sine', 0.012, 0.03); // ガラスの余韻
    buzz(6);
  },
  /** ほしがついた。n = このタップで何個目か（0 から）。つくたびに音が上がる */
  star(n: number): void {
    if (!gate('star' + n, 30)) return;
    const f = SCALE[Math.min(2 + n * 2, SCALE.length - 1)]!;
    tone(f, 0.26, 'triangle', 0.13, n * 0.07, 0, 3600);
    tone(f * 2, 0.16, 'sine', 0.04, n * 0.07 + 0.02);
    buzz(8);
  },
  /** ほしが消えた（つけていたほしが外れた） */
  lose(): void {
    if (!gate('lose', 80)) return;
    tone(300, 0.12, 'triangle', 0.07, 0.02, 200, 900);
    tone(600, 0.1, 'sine', 0.025, 0.02, 400); // スマホのスピーカーでも聞こえる倍音
  },
  /** 鏡でないマスをタップ */
  nope(): void {
    if (!gate('nope', 120)) return;
    tone(170, 0.09, 'triangle', 0.09, 0, 130, 700);
    tone(340, 0.07, 'sine', 0.03, 0, 260); // スマホのスピーカーでも聞こえる倍音
  },
  /** ヒントを出した（小さく 2 音） */
  hint(): void {
    if (!gate('hint', 120)) return;
    tone(1046.5, 0.12, 'sine', 0.035, 0);
    tone(1318.5, 0.16, 'sine', 0.03, 0.07);
  },
  undo(): void {
    if (gate('undo', 60)) tone(420, 0.08, 'sine', 0.07, 0, 300);
  },
  clear(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      tone(f, 0.34, 'triangle', 0.11, i * 0.1, 0, 3400);
      tone(f * 2, 0.2, 'sine', 0.03, i * 0.1 + 0.02);
    });
    tone(1318.5, 0.6, 'sine', 0.05, 0.42);
    buzz(60);
  },
};
