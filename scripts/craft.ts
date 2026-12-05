// 手作り面の候補づくり: 鏡 3〜6 枚の小さい盤を大量に作り、「普通の発想では解けない」度合いを測って記録する。
//   node --experimental-strip-types scripts/craft.ts <seed> <秒> > cand.<seed>.jsonl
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
interface Spec { mirrors: [number, number]; lamps: [number, number]; twins?: [number, number]; locked: [number, number]; walls: [number, number]; stops?: [number, number] }
const pop = (x: number): number => {
  let n = 0;
  while (x) {
    n += x & 1;
    x >>= 1;
  }
  return n;
};
const between = (rnd: () => number, [lo, hi]: [number, number]): number => lo + Math.floor(rnd() * (hi - lo + 1));

function randomBoard(rnd: () => number, spec: Spec): string[] | null {
  const g: string[][] = Array.from({ length: H }, () => Array<string>(W).fill('.'));
  const free: [number, number][] = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) free.push([r, c]);
  for (let i = free.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [free[i], free[j]] = [free[j]!, free[i]!];
  }
  // ランプは外周の縁、内向き（ちがう場所に）
  const edge: [number, number, string][] = [];
  for (let r = 0; r < H; r++) {
    edge.push([r, 0, '>']);
    edge.push([r, W - 1, '<']);
  }
  for (let c = 1; c < W - 1; c++) {
    edge.push([0, c, 'v']);
    edge.push([H - 1, c, '^']);
  }
  const nL = between(rnd, spec.lamps);
  const nT = between(rnd, spec.twins ?? [0, 0]);
  for (let i = 0; i < nL; i++) {
    const e = edge.splice(Math.floor(rnd() * edge.length), 1)[0]!;
    g[e[0]]![e[1]] = e[2];
  }
  const put = (ch: string): void => {
    for (;;) {
      const p = free.pop();
      if (!p) return;
      if (g[p[0]]![p[1]] !== '.') continue;
      g[p[0]]![p[1]] = ch;
      return;
    }
  };
  const nM = between(rnd, spec.mirrors);
  for (let i = 0; i < nM; i++) put(rnd() < 0.5 ? '/' : '\\');
  for (let i = 0; i < nT; i++) put(rnd() < 0.5 ? 'H' : 'I');
  for (let i = between(rnd, spec.locked); i > 0; i--) put(rnd() < 0.5 ? 'a' : 'b');
  for (let i = between(rnd, spec.walls); i > 0; i--) put('#');
  for (let i = nL + 2 * nT; i > 0; i--) put('*');
  if (spec.stops) for (let i = between(rnd, spec.stops); i > 0; i--) put('S');
  return g.map((r) => r.join(''));
}


const seed = Number(process.argv[2] ?? 1);
const secs = Number(process.argv[3] ?? 60);
const rnd = mulberry32(seed * 7919 + 13);
const t0 = Date.now();
const seen = new Set<string>();
while (Date.now() - t0 < secs * 1000) {
  const MULTI = process.env.MULTI === '1';
  const m = MULTI ? 4 + Math.floor(rnd() * 4) : 3 + Math.floor(rnd() * 4);
  const spec: Spec = { mirrors: [m, m], lamps: rnd() < 0.3 ? [1, 1] : [2, 2], twins: rnd() < 0.2 ? [1, 1] : [0, 0], locked: [0, Math.floor(rnd() * 3)], walls: [2, 5] };
  if (MULTI) { const x = rnd(); if (x < 0.6) { spec.lamps = [2, 2]; spec.twins = [0, 0]; } else if (x < 0.85) { spec.lamps = [1, 1]; spec.twins = [1, 1]; } else { spec.lamps = [0, 0]; spec.twins = [1, 1]; } } else
  if (spec.twins![0] === 1) spec.lamps = rnd() < 0.5 ? [0, 0] : [1, 1];
  const rows = randomBoard(rnd, spec);
  if (!rows) continue;
  const b = parseRows(rows);
  if (b.stars.length === 0 || b.mirrors.length < 3) continue;
  const lit0 = trace(b, 0).lit.size;
  if (lit0 === b.stars.length) continue;
  const s = solve(b);
  if (s.par === null || s.par < 2 || s.optimal !== 1 || s.total > s.par + 2) continue;
  const t = trace(b, s.best);
  if (t.segments.length < 8) continue;
  const nb = b.sources.length;
  const t0b = trace(b, 0);
  const done0 = t0b.beams.filter((x) => x.hit >= 0).length;
  // 絡み: 共有の鏡でつながっているか / 食い違い
  const link: number[][] = Array.from({ length: nb }, () => []);
  const shared = new Set<number>();
  for (let i = 0; i < nb; i++)
    for (let j = i + 1; j < nb; j++)
      for (const cell of t.beams[i]!.cells) if (t.beams[j]!.cells.has(cell) && b.mirrors.includes(cell)) { link[i]!.push(j); link[j]!.push(i); shared.add(cell); }
  const sn = new Set<number>([0]);
  const st = [0];
  while (st.length) for (const j of link[st.pop()!]!) if (!sn.has(j)) (sn.add(j), st.push(j));
  const connected = sn.size === nb;
  let conflicts = 0;
  for (let i = 0; i < nb; i++) {
    let bestK = 99;
    let sols: number[] = [];
    for (let mask = 0; mask < 1 << b.mirrors.length; mask++) {
      if (trace(b, mask).beams[i]!.hit < 0) continue;
      const k = pop(mask);
      if (k < bestK) (bestK = k, (sols = [mask]));
      else if (k === bestK) sols.push(mask);
    }
    for (const cell of shared) {
      const bit = b.mirrors.indexOf(cell);
      const g = (s.best >> bit) & 1;
      if (sols.length && sols.every((m2) => ((m2 >> bit) & 1) !== g)) conflicts++;
    }
  }
  // おとり: 1 手で星が増えるのに答えに入っていない鏡
  let decoys = 0;
  let top = lit0;
  for (let k = 0; k < b.mirrors.length; k++) top = Math.max(top, trace(b, 1 << k).lit.size);
  for (let k = 0; k < b.mirrors.length; k++) if (trace(b, 1 << k).lit.size > lit0 && !((s.best >> k) & 1)) decoys++;
  let trap = top > lit0;
  for (let k = 0; k < b.mirrors.length; k++) if (trace(b, 1 << k).lit.size === top && (s.best >> k) & 1) trap = false;
  let unlight = false;
  for (let k = 0; k < b.mirrors.length; k++) if (((s.best >> k) & 1) && trace(b, 1 << k).lit.size < lit0) unlight = true;
  let two = false;
  for (const cell of b.mirrors) if ((t.passes.get(cell) ?? 0) >= 2) two = true;
  if (nb >= 2 && done0 > 0 && !unlight) continue;
  if (nb >= 2 && !connected) continue;
  if (nb >= 2 && s.par >= 3 && conflicts === 0) continue;
  const key = rows.join('/');
  if (seen.has(key)) continue;
  seen.add(key);
  console.log(JSON.stringify({ rows, par: s.par, nm: b.mirrors.length, nb, total: s.total, conflicts, decoys, trap, unlight, two, done0 }));
}
