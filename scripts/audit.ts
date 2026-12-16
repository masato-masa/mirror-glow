// 全面の再検証: 最初から解けていない・最少タップが par と一致・最少の解がちょうど 1 つ・ほしが全部つく解がある。
//   npm test
import { isClear, parseRows, starNeed, trace } from '../src/engine.ts';
import data from '../src/levels.json' with { type: 'json' };
import { solve } from '../src/solver.ts';
import place from '../src/place-levels.json' with { type: 'json' };
import { solvePlace } from './craft-place.ts';
import { effortOf } from './effort.ts';

const ALL_LEVELS = data.flatMap((w) => w.levels) as { id: string; rows: string[]; par: number; paint?: string[] }[];
let ng = 0;
const t0 = Date.now();
for (const l of ALL_LEVELS) {
  const b = parseRows(l.rows, l.paint);
  const s = solve(b);
  const problems: string[] = [];
  if (isClear(b, 0)) problems.push('最初から解けている');
  if (s.par !== l.par) problems.push(`par 不一致（解いた結果 ${s.par}、面の値 ${l.par}）`);
  if (s.optimal !== 1) problems.push(`最少の解が ${s.optimal} 個`);
  if (s.best !== 0 && !isClear(b, s.best)) problems.push('解の再生が通らない');
  const need = b.stars.reduce((n, c) => n + starNeed(b, c), 0);
  if (need !== b.sources.length) problems.push(`ほしに要る光 ${need} ≠ 光の本数 ${b.sources.length}`);
  for (const col of ['r', 'b'] as const) {
    const want = b.stars.filter((c) => b.starColor.get(c) === col || b.starColor.get(c) === 'p').length;
    const have = b.srcColor.filter((c) => c === col).length;
    if (want !== have) problems.push(`${col} の光 ${have} 本に、要る星 ${want}`);
  }
  // 2026-12-14 持ち主の指示: 最初から星がついている面はつくらない
  if (trace(b, 0).lit.size > 0) problems.push('最初から星がついている');
  if (/Y/.test(l.rows.join(''))) problems.push('クリスタルが残っている');
  if (b.mirrors.length > 12) problems.push('鏡が多すぎる');
  // 2026-12-16 持ち主の指示: 動かせない鏡は使わない（全部の鏡をタップで動かせる）
  if (/[ab]/.test(l.rows.join(''))) problems.push('動かせない鏡がある');
  // 光の通る鏡の向きの組み合わせで、全部の星がつくのは 1 通りだけ（探索量の数え方の前提）
  const e = effortOf(b);
  if (e.solutions !== 1) problems.push(`星が全部つく向きが ${e.solutions} 通り`);
  if (problems.length) {
    ng++;
    console.log(`NG ${l.id}: ${problems.join(' / ')}`);
  }
}
// 鏡を置く型（試作）: 手持ちより少ない枚数では解けず、手持ち枚数ちょうどの置き方が 1 通りだけ
// 2026-12-16: 似た盤が並ばない（部品の位置と種類の重なりが 4 割以下。鏡は向きを問わない）
{
  const partsOf = (rows: string[]): Set<string> => {
    const s = new Set<string>();
    rows.forEach((r, y) => [...r].forEach((ch, x) => {
      if (ch !== '.') s.add(`${y},${x},${ch === '/' || ch === '\\' ? 'm' : ch}`);
    }));
    return s;
  };
  const ps = ALL_LEVELS.map((l) => partsOf(l.rows));
  for (let i = 0; i < ps.length; i++) {
    for (let j = 0; j < i; j++) {
      let n = 0;
      for (const x of ps[i]!) if (ps[j]!.has(x)) n++;
      const o = n / (ps[i]!.size + ps[j]!.size - n);
      if (o > 0.4) {
        ng++;
        console.log(`NG ${ALL_LEVELS[i]!.id}: ${ALL_LEVELS[j]!.id} と似ている（重なり ${Math.round(o * 100)}%）`);
      }
    }
  }
}
for (const l of place) {
  const problems: string[] = [];
  if (parseRows(l.rows).stars.length === 0) problems.push('ほしが無い');
  for (let k = 1; k < l.hand; k++) if (solvePlace(l.rows, k, 1).length) problems.push(`${k} 枚で解ける`);
  const n = solvePlace(l.rows, l.hand, 3).length;
  if (n !== 1) problems.push(`${l.hand} 枚の置き方が ${n} 通り`);
  if (problems.length) {
    ng++;
    console.log(`NG ${l.id}: ${problems.join(' / ')}`);
  }
}
console.log(`${ALL_LEVELS.length} 面（＋置く型 ${place.length} 面）、NG ${ng}（${Date.now() - t0}ms）`);
process.exit(ng ? 1 : 0);
