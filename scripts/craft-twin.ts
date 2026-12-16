// ふたごランプ（1 つのランプから 2 本の光）の面を探す。2026-12-14 持ち主の「お任せ」を受けて。
//   node --experimental-strip-types scripts/craft-twin.ts <型番号> <秒> [seed]
// 出力: 条件を満たす候補を 1 行 1 JSON（rows・par と、選ぶための目安）
import { H, W, parseRows, trace } from '../src/engine.ts';
import { solve } from '../src/solver.ts';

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

interface Kind { extra: number; stars: number; mirrors: [number, number]; par: [number, number]; locked: [number, number] }
/** 型: extra はふつうのランプの数、stars は星の数（ふたごの 2 本 + extra） */
export const KINDS: Kind[] = [
  { extra: 0, stars: 2, mirrors: [4, 5], par: [2, 2], locked: [0, 0] },
  { extra: 0, stars: 2, mirrors: [5, 7], par: [3, 3], locked: [0, 1] },
  { extra: 1, stars: 3, mirrors: [6, 8], par: [3, 3], locked: [0, 1] },
];

const kind = KINDS[Number(process.argv[2] ?? 0)]!;
const secs = Number(process.argv[3] ?? 30);
const rnd = mulberry32(Number(process.argv[4] ?? 1) * 7919 + Number(process.argv[2] ?? 0) + 101);
const between = ([lo, hi]: [number, number]): number => lo + Math.floor(rnd() * (hi - lo + 1));
const seen = new Set<string>();
const t0 = Date.now();
while (Date.now() - t0 < secs * 1000) {
  const g = Array.from({ length: H }, () => Array<string>(W).fill('.'));
  // ふたごランプは内側に置く（2 本とも盤を進むように）
  const tr = 1 + Math.floor(rnd() * (H - 2));
  const tc = 1 + Math.floor(rnd() * (W - 2));
  g[tr]![tc] = rnd() < 0.5 ? 'H' : 'I';
  const edge: [number, number, string][] = [];
  for (let r = 0; r < H; r++) edge.push([r, 0, '>'], [r, W - 1, '<']);
  for (let c = 1; c < W - 1; c++) edge.push([0, c, 'v'], [H - 1, c, '^']);
  for (let i = 0; i < kind.extra; i++) {
    const e = edge.splice(Math.floor(rnd() * edge.length), 1)[0]!;
    g[e[0]]![e[1]] = e[2];
  }
  const free: [number, number][] = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (g[r]![c] === '.') free.push([r, c]);
  for (let i = free.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [free[i], free[j]] = [free[j]!, free[i]!];
  }
  const put = (ch: string): void => {
    const q = free.pop()!;
    g[q[0]]![q[1]] = ch;
  };
  for (let i = between(kind.mirrors); i > 0; i--) put(rnd() < 0.5 ? '/' : '\\');
  for (let i = between(kind.locked); i > 0; i--) put(rnd() < 0.5 ? 'a' : 'b');
  for (let i = 2 + Math.floor(rnd() * 4); i > 0; i--) put('#');
  for (let i = 0; i < kind.stars; i++) put('*');
  const rows = g.map((r) => r.join(''));
  const key = rows.join('/');
  if (seen.has(key)) continue;
  seen.add(key);
  const b = parseRows(rows);
  if (b.mirrors.length > 10) continue;
  if (trace(b, 0).lit.size > 0) continue;
  const s = solve(b);
  if (s.par === null || s.optimal !== 1 || s.par < kind.par[0] || s.par > kind.par[1] || s.total > s.par + 3) continue;
  const t = trace(b, s.best);
  if (t.segments.length < 9) continue;
  // どの光も鏡を 1 枚以上通る（ふたごの片方がまっすぐ星へ行くだけの面にしない）
  const mset = new Set(b.mirrors);
  if (!t.beams.every((bm) => [...bm.cells].some((c) => mset.has(c)))) continue;
  let shared = 0;
  for (const cell of b.mirrors) if ((t.passes.get(cell) ?? 0) >= 2) shared++;
  console.log(JSON.stringify({ rows, par: s.par, nm: b.mirrors.length, total: s.total, shared, len: t.segments.length }));
}
