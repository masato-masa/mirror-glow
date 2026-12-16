// 色の面（赤と青の光・紫の星）を探す。2026-12-14 持ち主の案:
//   赤い光は赤い星だけ、青い光は青い星だけをともす。紫の星は赤と青の両方の光でともる。
// 面ごとの型（ランプと星の色の組み）と目標 par を決め、決定的な乱数で盤を作ってソルバーで確かめる。
//   node --experimental-strip-types scripts/craft-color.ts <型番号> <秒> [seed]
// 出力: 条件を満たす候補を 1 行 1 JSON（rows・paint・par と、選ぶための目安）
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
const pop = (x: number): number => { let n = 0; while (x) { n += x & 1; x >>= 1; } return n; };

interface Kind { lamps: string; stars: string; mirrors: [number, number]; par: [number, number]; locked: [number, number] }
/** 型: lamps はランプの色（1 文字 1 つ）、stars は星の色 */
export const KINDS: Kind[] = [
  { lamps: 'rb', stars: 'rb', mirrors: [4, 5], par: [2, 2], locked: [0, 0] },
  { lamps: 'rb', stars: 'rb', mirrors: [5, 7], par: [3, 3], locked: [0, 1] },
  { lamps: 'rb', stars: 'p', mirrors: [4, 6], par: [2, 3], locked: [0, 0] },
  { lamps: 'rb', stars: 'p', mirrors: [6, 8], par: [3, 4], locked: [0, 1] },
  { lamps: 'rrb', stars: 'pr', mirrors: [6, 8], par: [4, 4], locked: [0, 1] },
  { lamps: 'rbrb', stars: 'pp', mirrors: [7, 9], par: [4, 5], locked: [0, 2] },
];

const kind = KINDS[Number(process.argv[2] ?? 0)]!;
const secs = Number(process.argv[3] ?? 30);
const rnd = mulberry32(Number(process.argv[4] ?? 1) * 7919 + Number(process.argv[2] ?? 0));
const between = ([lo, hi]: [number, number]): number => lo + Math.floor(rnd() * (hi - lo + 1));
const seen = new Set<string>();
const t0 = Date.now();
while (Date.now() - t0 < secs * 1000) {
  const g = Array.from({ length: H }, () => Array<string>(W).fill('.'));
  const p = Array.from({ length: H }, () => Array<string>(W).fill('.'));
  const edge: [number, number, string][] = [];
  for (let r = 0; r < H; r++) edge.push([r, 0, '>'], [r, W - 1, '<']);
  for (let c = 1; c < W - 1; c++) edge.push([0, c, 'v'], [H - 1, c, '^']);
  for (const col of kind.lamps) {
    const e = edge.splice(Math.floor(rnd() * edge.length), 1)[0]!;
    g[e[0]]![e[1]] = e[2];
    p[e[0]]![e[1]] = col;
  }
  const free: [number, number][] = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (g[r]![c] === '.') free.push([r, c]);
  for (let i = free.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [free[i], free[j]] = [free[j]!, free[i]!];
  }
  const put = (ch: string, col = '.'): void => {
    const q = free.pop()!;
    g[q[0]]![q[1]] = ch;
    p[q[0]]![q[1]] = col;
  };
  for (let i = between(kind.mirrors); i > 0; i--) put(rnd() < 0.5 ? '/' : '\\');
  for (let i = between(kind.locked); i > 0; i--) put(rnd() < 0.5 ? 'a' : 'b');
  for (let i = 2 + Math.floor(rnd() * 4); i > 0; i--) put('#');
  for (const col of kind.stars) put('*', col);
  const rows = g.map((r) => r.join(''));
  const paint = p.map((r) => r.join(''));
  const key = rows.join('/') + paint.join('/');
  if (seen.has(key)) continue;
  seen.add(key);
  const b = parseRows(rows, paint);
  if (b.mirrors.length > 10) continue;
  const t0b = trace(b, 0);
  if (t0b.lit.size > 0 || t0b.half.size > 0) continue;
  const s = solve(b);
  if (s.par === null || s.optimal !== 1 || s.par < kind.par[0] || s.par > kind.par[1] || s.total > s.par + 3) continue;
  const t = trace(b, s.best);
  if (t.segments.length < 9) continue;
  // 色が効いている: 色を消した盤（紫は無し）では答えが変わる。少なくとも 1 手で、光が色の違う星に当たる形がある
  let wrong = 0;
  for (let k = 0; k < b.mirrors.length; k++) {
    const tk = trace(b, 1 << k);
    tk.beams.forEach((bm, j) => {
      if (bm.hit < 0) return;
      const want = b.starColor.get(bm.hit) ?? 'w';
      const got = b.srcColor[j]!;
      if (want !== 'p' && want !== got) wrong++;
    });
  }
  if (kind.stars.replace(/p/g, '').length > 0 && wrong === 0) continue;
  // 紫: 片方だけ届く形（半分ともる）が途中にある
  let halfSeen = 0;
  for (let k = 0; k < b.mirrors.length; k++) halfSeen += trace(b, 1 << k).half.size;
  if (kind.stars.includes('p') && halfSeen === 0) continue;
  // 光どうしが同じ鏡を使う（絡み）
  let shared = 0;
  for (const cell of b.mirrors) if ((t.passes.get(cell) ?? 0) >= 2) shared++;
  console.log(JSON.stringify({ rows, paint, par: s.par, nm: b.mirrors.length, total: s.total, wrong, halfSeen, shared, len: t.segments.length }));
}
