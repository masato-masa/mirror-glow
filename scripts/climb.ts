// 難しい面を育てる: 条件を満たす盤から始め、部品を 1 つ動かす・足す・消すをくり返して探索量（effort.ts）を上げる。
// 通る盤（解がちょうど 1 通り・飾りの鏡なし・鏡 12 枚以下）を見つけるたびに 1 行出す。
//   node --experimental-strip-types scripts/climb.ts <種類> <seed> <秒> > climb.<種類>.<seed>.jsonl
//   種類: 1 / 2 / twin / 3 / twin2 / rb / p / rp / 4 / rbp
import { H, W, parseRows, starNeed } from '../src/engine.ts';
import { effortOf } from './effort.ts';

const mulberry32 = (seed: number) => {
  let a = seed >>> 0;
  return (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const kind = process.argv[2] ?? '1';
const seed = Number(process.argv[3] ?? 1);
const secs = Number(process.argv[4] ?? 60);
const maxM = Number(process.env.MAXM ?? 12);
const rnd = mulberry32(seed * 104729 + kind.length * 31 + kind.charCodeAt(0));
const rint = (n: number): number => Math.floor(rnd() * n);

type Grid = { g: string[][]; p: string[][] };
const EDGE: [number, number, string][] = [];
for (let r = 0; r < H; r++) EDGE.push([r, 0, '>'], [r, W - 1, '<']);
for (let c = 1; c < W - 1; c++) EDGE.push([0, c, 'v'], [H - 1, c, '^']);

/** 種類ごとの部品: ランプ（色）・ふたご・星（色） */
const SPEC: Record<string, { lamps: string[]; twins: number; stars: string[] }> = {
  '1': { lamps: ['.'], twins: 0, stars: ['.'] },
  '2': { lamps: ['.', '.'], twins: 0, stars: ['.', '.'] },
  twin: { lamps: [], twins: 1, stars: ['.', '.'] },
  '3': { lamps: ['.', '.', '.'], twins: 0, stars: ['.', '.', '.'] },
  twin2: { lamps: ['.'], twins: 1, stars: ['.', '.', '.'] },
  rb: { lamps: ['r', 'b'], twins: 0, stars: ['r', 'b'] },
  p: { lamps: ['r', 'b'], twins: 0, stars: ['p'] },
  rp: { lamps: ['r', 'b', 'r'], twins: 0, stars: ['r', 'p'] },
  rbp: { lamps: ['r', 'b', 'r', 'b'], twins: 0, stars: ['r', 'b', 'p'] },
  '4': { lamps: ['.', '.'], twins: 1, stars: ['.', '.', '.', '.'] },
};
const spec = SPEC[kind]!;
const colored = spec.lamps.some((c) => c !== '.');

const empties = (x: Grid): [number, number][] => {
  const out: [number, number][] = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (x.g[r]![c] === '.') out.push([r, c]);
  return out;
};
const cellsOf = (x: Grid, test: (ch: string) => boolean): [number, number][] => {
  const out: [number, number][] = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (test(x.g[r]![c]!)) out.push([r, c]);
  return out;
};
const putRandom = (x: Grid, ch: string, col = '.'): boolean => {
  const e = empties(x);
  if (!e.length) return false;
  const [r, c] = e[rint(e.length)]!;
  x.g[r]![c] = ch;
  x.p[r]![c] = col;
  return true;
};
const putLamp = (x: Grid, col: string): boolean => {
  for (let t = 0; t < 40; t++) {
    const [r, c, ch] = EDGE[rint(EDGE.length)]!;
    if (x.g[r]![c] !== '.') continue;
    x.g[r]![c] = ch;
    x.p[r]![c] = col;
    return true;
  }
  return false;
};
function fresh(): Grid {
  const x: Grid = { g: Array.from({ length: H }, () => Array<string>(W).fill('.')), p: Array.from({ length: H }, () => Array<string>(W).fill('.')) };
  for (const col of spec.lamps) putLamp(x, col);
  for (let i = 0; i < spec.twins; i++) putRandom(x, rnd() < 0.5 ? 'H' : 'I');
  for (const s of spec.stars) putRandom(x, '*', s);
  const nm = 3 + rint(5);
  for (let i = 0; i < nm; i++) putRandom(x, rnd() < 0.5 ? '/' : '\\');
  for (let i = rint(4); i > 0; i--) putRandom(x, '#');
  return x;
}
const clone = (x: Grid): Grid => ({ g: x.g.map((r) => [...r]), p: x.p.map((r) => [...r]) });
const move = (x: Grid, test: (ch: string) => boolean): boolean => {
  const from = cellsOf(x, test);
  const to = empties(x);
  if (!from.length || !to.length) return false;
  const [r0, c0] = from[rint(from.length)]!;
  const [r1, c1] = to[rint(to.length)]!;
  x.g[r1]![c1] = x.g[r0]![c0]!;
  x.p[r1]![c1] = x.p[r0]![c0]!;
  x.g[r0]![c0] = '.';
  x.p[r0]![c0] = '.';
  return true;
};
function mutate(x0: Grid): Grid {
  const x = clone(x0);
  const op = rint(10);
  const isM = (ch: string): boolean => ch === '/' || ch === '\\';
  if (op <= 2) move(x, isM);
  else if (op === 3) putRandom(x, rnd() < 0.5 ? '/' : '\\');
  else if (op === 4) {
    const ms = cellsOf(x, isM);
    if (ms.length > 3) {
      const [r, c] = ms[rint(ms.length)]!;
      x.g[r]![c] = '.';
    }
  } else if (op === 5) move(x, (ch) => ch === '#');
  else if (op === 6) {
    if (rnd() < 0.5) putRandom(x, '#');
    else {
      const ws = cellsOf(x, (ch) => ch === '#');
      if (ws.length) {
        const [r, c] = ws[rint(ws.length)]!;
        x.g[r]![c] = '.';
      }
    }
  } else if (op === 7) move(x, (ch) => ch === '*');
  else if (op === 8) {
    // ランプを縁の別の場所へ
    const ls = cellsOf(x, (ch) => '^>v<'.includes(ch));
    if (ls.length) {
      const [r, c] = ls[rint(ls.length)]!;
      const col = x.p[r]![c]!;
      x.g[r]![c] = '.';
      x.p[r]![c] = '.';
      if (!putLamp(x, col)) return x0;
    } else move(x, (ch) => ch === 'H' || ch === 'I');
  } else {
    // 2 つ同時に動かす
    move(x, isM);
    move(x, (ch) => ch === '#' || ch === '*');
  }
  return x;
}
interface Scored {
  x: Grid;
  e: number;
  m: number;
}
function score(x: Grid): Scored | null {
  const rows = x.g.map((r) => r.join(''));
  const paint = colored ? x.p.map((r) => r.join('')) : undefined;
  let b;
  try {
    b = parseRows(rows, paint);
  } catch {
    return null;
  }
  if (b.mirrors.length < 3 || b.mirrors.length > maxM) return null;
  const need = b.stars.reduce((n, c) => n + starNeed(b, c), 0);
  if (need !== b.sources.length) return null;
  const e = effortOf(b);
  if (e.solutions !== 1 || e.touched !== b.mirrors.length) return null;
  return { x, e: e.effort, m: b.mirrors.length };
}
const out = new Set<string>();
const emit = (s: Scored): void => {
  const rows = s.x.g.map((r) => r.join(''));
  const key = rows.join('/');
  if (out.has(key)) return;
  out.add(key);
  const rec: Record<string, unknown> = { kind, rows, effort: s.e, m: s.m };
  if (colored) rec.paint = s.x.p.map((r) => r.join(''));
  console.log(JSON.stringify(rec));
};
const t0 = Date.now();
while (Date.now() - t0 < secs * 1000) {
  // 出発点を探す
  let cur: Scored | null = null;
  for (let t = 0; t < 4000 && !cur; t++) cur = score(fresh());
  if (!cur) continue;
  emit(cur);
  let stall = 0;
  while (stall < 1500 && Date.now() - t0 < secs * 1000) {
    const nx = score(mutate(cur.x));
    if (nx && (nx.e > cur.e || (nx.e === cur.e && rnd() < 0.3))) {
      if (nx.e > cur.e) stall = 0;
      cur = nx;
      emit(cur);
    } else stall++;
  }
}
