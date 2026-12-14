// ワールドの中の面を、易しい順に並べ直す（2026-12-14 持ち主から任された）。
// 難しさ = 最短手数 → おとり（1 手で星がつくのに答えに入っていない鏡）の数 → 惜しい形（par 手以内で、星があと 1 つ足りない並び）の数。面 ID は並べた順に振り直す。
//   node --experimental-strip-types scripts/order.ts [--write]
import { readFileSync, writeFileSync } from 'node:fs';
import { parseRows, trace } from '../src/engine.ts';
import { solve } from '../src/solver.ts';

const data = JSON.parse(readFileSync('src/levels.json', 'utf8')) as { levels: { id: string; rows: string[]; par: number; paint?: string[] }[] }[];
const score = (l: { rows: string[]; par: number; paint?: string[] }): number => {
  const b = parseRows(l.rows, l.paint);
  const best = solve(b).best;
  let decoys = 0;
  for (let k = 0; k < b.mirrors.length; k++) if (!((best >> k) & 1) && trace(b, 1 << k).lit.size > 0) decoys++;
  let near = 0;
  const pop = (x: number): number => { let n = 0; while (x) { n += x & 1; x >>= 1; } return n; };
  for (let x = 0; x < 1 << b.mirrors.length; x++) if (pop(x) <= l.par && trace(b, x).lit.size === b.stars.length - 1) near++;
  return l.par * 1000 + decoys * 100 + Math.min(near, 99);
};
data.forEach((w, wi) => {
  const before = w.levels.map((l) => `${l.id}:${score(l)}`).join(' ');
  w.levels.sort((a, b) => score(a) - score(b));
  w.levels.forEach((l, i) => (l.id = `${wi + 1}-${i + 1}`));
  console.log(`W${wi + 1}`, before, '→', w.levels.map((l) => score(l)).join(' '));
});
if (process.argv.includes('--write')) writeFileSync('src/levels.json', JSON.stringify(data, null, 1) + '\n');
