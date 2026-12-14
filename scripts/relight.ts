// 最初から星がついている面を、盤はそのままに「鏡の最初の向き」だけ選び直す（2026-12-14 持ち主の指示）。
// 条件: 最初は星が 1 つもついていない・最少タップの解が 1 つだけ・par はなるべく元のまま。
//   node --experimental-strip-types scripts/relight.ts [--write]
import { readFileSync, writeFileSync } from 'node:fs';
import { W, parseRows, trace } from '../src/engine.ts';

const pop = (x: number): number => { let n = 0; while (x) { n += x & 1; x >>= 1; } return n; };
const data = JSON.parse(readFileSync('src/levels.json', 'utf8')) as { levels: { id: string; rows: string[]; par: number; paint?: string[] }[] }[];
const write = process.argv.includes('--write');
for (const w of data) for (const l of w.levels) {
  const b = parseRows(l.rows, l.paint);
  if (trace(b, 0).lit.size === 0) continue;
  const m = b.mirrors.length;
  const sols: number[] = [];
  for (let x = 0; x < 1 << m; x++) if (trace(b, x).lit.size === b.stars.length) sols.push(x);
  const cands: { S: number; par: number; decoys: number; change: number }[] = [];
  for (let S = 0; S < 1 << m; S++) {
    if (trace(b, S).lit.size > 0) continue;
    let par = 99, n = 0, best = 0;
    for (const x of sols) { const d = pop(x ^ S); if (d < par) { par = d; n = 1; best = x; } else if (d === par) n++; }
    if (n !== 1 || par === 0) continue;
    // おとり: 1 手で星がつくのに答えに入っていない鏡
    let decoys = 0;
    for (let k = 0; k < m; k++) if (!(((best ^ S) >> k) & 1) && trace(b, S ^ (1 << k)).lit.size > 0) decoys++;
    cands.push({ S, par, decoys, change: pop(S) });
  }
  cands.sort((a, c) => Math.abs(a.par - l.par) - Math.abs(c.par - l.par) || c.decoys - a.decoys || a.change - c.change);
  const pick = cands[0];
  console.log(l.id, 'par', l.par, '→', pick ? `${pick.par}（おとり ${pick.decoys}、向きを変える鏡 ${pick.change}）` : 'なし', `候補 ${cands.length}`);
  if (pick && write) {
    const rows = l.rows.map((r) => r.split(''));
    b.mirrors.forEach((cell, k) => {
      if (!((pick.S >> k) & 1)) return;
      const r = Math.floor(cell / W), c = cell % W;
      rows[r]![c] = rows[r]![c] === '/' ? '\\' : '/';
    });
    l.rows = rows.map((r) => r.join(''));
    l.par = pick.par;
  }
}
if (write) writeFileSync('src/levels.json', JSON.stringify(data, null, 1) + '\n');
