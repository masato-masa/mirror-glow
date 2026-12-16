// climb.ts の候補から 49 面を選び、易しい → 難しいに並べて src/levels.json に書く（2026-12-16）。
// 面ごとに「種類」と「目標の探索量」を決め、目標にいちばん近い盤を選ぶ（同じくらいなら鏡の少ない盤）。
// 新しい部品が初めて出る面は目標を少し下げる（覚える面は易しく）。最後に最初の鏡の向きを決めて、最短タップ数（par）を付ける。
//   node --experimental-strip-types scripts/pick-ramp.ts <候補の jsonl ...> [--write]
import { readFileSync, writeFileSync } from 'node:fs';
import { parseRows, trace } from '../src/engine.ts';
import { solve } from '../src/solver.ts';
import { effortOf } from './effort.ts';

interface Cand { kind: string; rows: string[]; paint?: string[]; effort: number; m: number }
const files = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const pool = new Map<string, Cand[]>();
const seenKey = new Set<string>();
for (const f of files) {
  for (const line of readFileSync(f, 'utf8').split('\n')) {
    if (!line) continue;
    const c = JSON.parse(line) as Cand;
    const key = c.rows.join('/');
    if (seenKey.has(key)) continue;
    seenKey.add(key);
    if (!pool.has(c.kind)) pool.set(c.kind, []);
    pool.get(c.kind)!.push(c);
  }
}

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
const rnd = mulberry32(20261216);

/** 7 ワールド × 7 面。ワールドの名前と手筋はデータだけ（画面には出さない） */
const WORLDS: { name: string; trick: string; kinds: string[] }[] = [
  { name: 'はじめの光', trick: '鏡をひっくり返して、光を星へ届ける。鏡が増えると道すじが長くなる', kinds: ['1', '1', '1', '1', '1', '1', '1'] },
  { name: 'ふたつのランプ', trick: 'ランプが 2 つ。2 本の光が同じ鏡を取り合うので、片方だけ見ていると行き詰まる', kinds: ['2', '2', '1', '2', '2', '1', '2'] },
  { name: 'ふたごランプ', trick: '1 つのランプから光が反対向きに 2 本。どちらの光をどの星へ向けるかを決める', kinds: ['twin', 'twin', '2', 'twin', '1', 'twin', '2'] },
  { name: '赤と青', trick: '赤い光は赤い星、青い光は青い星。紫の星は赤と青の両方が要る', kinds: ['rb', 'rb', 'p', 'twin', 'rb', 'p', '2'] },
  { name: 'みっつの光', trick: '光が 3 本。1 枚の鏡が 2 本の光の道に入る', kinds: ['3', 'twin2', '1', 'rp', '3', 'twin2', 'p'] },
  { name: 'からまる光', trick: '光 3〜4 本と色。どの光から決めるかで、探す量が大きく変わる', kinds: ['rp', '3', '2', 'twin2', '4', '1', 'rbp'] },
  { name: 'さいごの夜', trick: 'いちばん長い道すじと、いちばん多い光', kinds: ['3', '1', 'rbp', '2', 'twin2', '4', '1'] },
];
const N = 49;
const E0 = 4;
const E1 = Number(process.env.EMAX ?? 170);
/** 目標の探索量: 4 から E1 まで等比で上げる */
const target = (i: number): number => E0 * Math.pow(E1 / E0, i / (N - 1));
const firstSeen = new Set<string>();
const featureOf = (k: string): string[] =>
  ({ '1': [], '2': ['two'], twin: ['twin'], '3': ['two', 'three'], twin2: ['twin', 'two'], rb: ['color'], p: ['color', 'purple'], rp: ['color', 'purple'], rbp: ['color', 'purple'], '4': ['twin', 'three'] })[k] ?? [];

const used = new Set<string>();
/** 選んだ盤の部品（位置と種類。鏡は向きを問わない）。似た盤が並ばないように比べる */
const chosenParts: Set<string>[] = [];
const partsOf = (rows: string[]): Set<string> => {
  const s = new Set<string>();
  rows.forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch !== '.') s.add(`${y},${x},${ch === '/' || ch === '\\' ? 'm' : ch}`);
  }));
  return s;
};
/** 部品の重なり（共通 ÷ 合わせた数）。0.4 を超える盤は「前の面と似ている」 */
const overlap = (a: Set<string>, b: Set<string>): number => {
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n / (a.size + b.size - n);
};
const out: { name: string; trick: string; levels: Record<string, unknown>[] }[] = [];
const report: string[] = [];
let i = 0;
for (const [wi, w] of WORLDS.entries()) {
  const levels: Record<string, unknown>[] = [];
  for (const [li, kind] of w.kinds.entries()) {
    const feats = featureOf(kind);
    const fresh = feats.some((f) => !firstSeen.has(f));
    feats.forEach((f) => firstSeen.add(f));
    // 新しい部品の面は目標を下げる
    let t = target(i) * (fresh ? 0.6 : 1);
    if (i === 0) t = 3;
    const cands = (pool.get(kind) ?? []).filter((c) => !used.has(c.rows.join('/')));
    if (!cands.length) throw new Error(`候補なし: ${kind}`);
    // 目標との差（比）が小さい順。鏡の数は少ないほどよい（枚数で難しくしない）
    const cost = (c: Cand): number => Math.abs(Math.log(c.effort / t)) + 0.03 * c.m + (i < 3 ? 0.2 * c.m : 0);
    cands.sort((a, b) => cost(a) - cost(b));
    let chosen: Record<string, unknown> | null = null;
    for (const c of cands.slice(0, 4000)) {
      const b = parseRows(c.rows, c.paint);
      const parts = partsOf(c.rows);
      if (chosenParts.some((p) => overlap(p, parts) > 0.4)) continue;
      const e = effortOf(b);
      if (e.solutions !== 1) continue;
      const sol = e.sols[0]!;
      // 最初の向き: 解のうち par 枚だけ逆にしておく。光の通らない鏡はでたらめ
      const usedIdx = sol.map((v, k) => (v >= 0 ? k : -1)).filter((k) => k >= 0);
      // どの光も、解では鏡で 1 回以上曲がる（まっすぐ星に届く光は、最初から星がついてしまう）
      const solvedRows = c.rows.map((r) => [...r]);
      b.mirrors.forEach((cell, k) => {
        if (sol[k]! >= 0) solvedRows[Math.floor(cell / 6)]![cell % 6] = sol[k] === 1 ? '/' : '\\';
      });
      const st = trace(parseRows(solvedRows.map((r) => r.join('')), c.paint), 0);
      if (st.beams.some((bm) => ![...bm.cells].some((cell) => b.mirrors.includes(cell)))) continue;
      if (usedIdx.length < Math.min(2 + Math.floor(i / 8), 5)) continue;
      const basePar = Math.max(1, Math.min(usedIdx.length, Math.round(1 + (7 * i) / (N - 1))));
      let ok = false;
      for (let tries = 0; tries < 400 && !ok; tries++) {
        // 最初から星がつかない向きが見つからないときは、par を少しずつ上げる
        const wantPar = Math.min(usedIdx.length, basePar + Math.floor(tries / 100));
        const flip = [...usedIdx].sort(() => rnd() - 0.5).slice(0, wantPar);
        const rows = c.rows.map((r) => [...r]);
        b.mirrors.forEach((cell, k) => {
          const r = Math.floor(cell / 6);
          const col = cell % 6;
          const want = sol[k]! >= 0 ? sol[k] === 1 !== flip.includes(k) : rnd() < 0.5;
          rows[r]![col] = want ? '/' : '\\';
        });
        const rs = rows.map((r) => r.join(''));
        const nb = parseRows(rs, c.paint);
        if (trace(nb, 0).lit.size > 0) continue;
        const s = solve(nb);
        if (s.par !== wantPar || s.optimal !== 1) continue;
        ok = true;
        chosen = { id: `${wi + 1}-${li + 1}`, rows: rs, ...(c.paint ? { paint: c.paint } : {}), par: wantPar };
        report.push(`${String(i + 1).padStart(2)} ${wi + 1}-${li + 1} ${kind.padEnd(5)} 目標 ${t.toFixed(0).padStart(3)} 探索量 ${String(e.effort).padStart(3)} 鏡 ${String(b.mirrors.length).padStart(2)} 光の通る鏡 ${usedIdx.length} 光 ${b.sources.length} par ${wantPar}${fresh ? ' 初' : ''}`);
      }
      if (ok) {
        used.add(c.rows.join('/'));
        chosenParts.push(partsOf(c.rows));
        break;
      }
    }
    if (!chosen) { console.error(`選べない: ${kind} ${i} 目標 ${t.toFixed(0)} 候補 ${cands.length} 上位 ${cands.slice(0,5).map((c)=>c.effort+'/'+c.m).join(' ')}`); process.exit(1); }
    levels.push(chosen);
    i++;
  }
  out.push({ name: w.name, trick: w.trick, levels });
}
console.log(report.join('\n'));
if (process.argv.includes('--write')) writeFileSync(new URL('../src/levels.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
