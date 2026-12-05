// 置く型の盤を 1 面ためす: node --experimental-strip-types scripts/check-place.ts <手持ち> <行1> <行2> ... （7 行）
import { solvePlace } from './craft-place.ts';
const hand = Number(process.argv[2]);
const rows = process.argv.slice(3);
const BS = String.fromCharCode(92);
for (let k = 1; k <= hand; k++) {
  const sols = solvePlace(rows, k, 5);
  console.log(`${k} 枚: ${sols.length >= 5 ? '5+' : sols.length} 通り`);
  if (k === hand || sols.length) for (const sl of sols.slice(0, 2)) {
    const g = rows.map((r) => r.split(''));
    sl.cells.forEach((c, j) => (g[Math.floor(c / 6)]![c % 6] = sl.dirs[j] === 0 ? '/' : BS));
    console.log(g.map((r) => r.join('')).join('\n'), '\n');
  }
}
