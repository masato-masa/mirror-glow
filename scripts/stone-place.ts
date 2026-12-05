// 手で作った骨組みに石を足して、手持ちちょうどの置き方を 1 通りにする（試作）。山登り。
import { H, W, parseRows, trace } from '../src/engine.ts';
import { solvePlace, withPlaced } from './craft-place.ts';
const hand = 4;
const base = ['.v..*.', '.....<', '.*....', '......', '>....<', '.*..*.', '......'];
const intended: [number, number, number][] = [[1, 1, 1], [1, 4, 1], [4, 4, 0], [4, 1, 1]];
const placed = new Map<number, number>(intended.map(([r, c, d]) => [r * W + c, d]));
const t = trace(parseRows(withPlaced(base, placed)), 0);
const keep = new Set<number>();
for (const bm of t.beams) for (const c of bm.cells) keep.add(c);
for (const [r, c] of intended) keep.add(r * W + c);
const free: number[] = [];
for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (base[r]![c] === '.' && !keep.has(r * W + c)) free.push(r * W + c);
let seed = Number(process.argv[2] ?? 1) * 7919 + 1;
const rnd = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const mk = (st: Set<number>): string[] => base.map((row, r) => row.split('').map((ch, c) => (st.has(r * W + c) ? '#' : ch)).join(''));
const score = (st: Set<number>): number => {
  const rows = mk(st);
  let s = 0;
  for (let k = 1; k < hand; k++) s += 10 * solvePlace(rows, k, 6).length;
  s += solvePlace(rows, hand, 4).length - 1;
  return s;
};
let cur = new Set<number>();
let cs = score(cur);
const t0 = Date.now();
while (Date.now() - t0 < Number(process.argv[3] ?? 120) * 1000) {
  const nx = new Set(cur);
  const m = free[Math.floor(rnd() * free.length)]!;
  if (nx.has(m)) nx.delete(m);
  else nx.add(m);
  const ns = score(nx);
  if (ns <= cs) {
    cur = nx;
    cs = ns;
    if (cs === 0) {
      console.log(JSON.stringify({ rows: mk(cur) }));
      break;
    }
  }
}
console.error('score', cs, 'stones', cur.size);
