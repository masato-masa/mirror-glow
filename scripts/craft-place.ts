// 「鏡を置く」型の面の候補づくり（試作）。手持ち hand 枚の鏡を、空きマスに置いて、ほしを全部ともす。
//   node --experimental-strip-types scripts/craft-place.ts <seed> <秒> [hand] > place.<seed>.jsonl
import { H, W, bounce, DR, DC, parseRows, trace } from '../src/engine.ts';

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

/** base の空きマスに、置いた鏡（0 = ／、1 = ＼）を重ねた盤（固定の鏡 a / b として扱う） */
export function withPlaced(base: string[], placed: Map<number, number>): string[] {
  if (!placed.size) return base;
  return base.map((row, r) => {
    let out = '';
    for (let c = 0; c < W; c++) {
      const p = placed.get(r * W + c);
      out += p === undefined ? row[c]! : p === 0 ? 'a' : 'b';
    }
    return out;
  });
}

export interface PlaceSol {
  cells: number[];
  dirs: number[];
}
/** k 枚で全部ともす置き方を全部（上限 cap 件で打ち切り） */
export function solvePlace(base: string[], k: number, cap = 3): PlaceSol[] {
  const empty: number[] = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (base[r]![c] === '.') empty.push(r * W + c);
  const stars = base.join('').split('*').length - 1;
  const out: PlaceSol[] = [];
  const pick: number[] = [];
  const rec = (from: number, left: number): boolean => {
    if (left === 0) {
      for (let m = 0; m < 1 << k; m++) {
        const placed = new Map<number, number>();
        pick.forEach((cell, j) => placed.set(cell, (m >> j) & 1));
        const b = parseRows(withPlaced(base, placed));
        if (trace(b, 0).lit.size === stars) {
          out.push({ cells: [...pick], dirs: pick.map((_c, j) => (m >> j) & 1) });
          if (out.length >= cap) return true;
        }
      }
      return false;
    }
    for (let i = from; i < empty.length; i++) {
      pick.push(empty[i]!);
      if (rec(i + 1, left - 1)) return true;
      pick.pop();
    }
    return false;
  };
  rec(0, k);
  return out;
}

if (process.argv[1]?.endsWith('craft-place.ts')) {
  const seed = Number(process.argv[2] ?? 1);
  const secs = Number(process.argv[3] ?? 60);
  const hand = Number(process.argv[4] ?? 3);
  const rnd = mulberry32(seed * 104729 + 7);
  const t0 = Date.now();
  const seen = new Set<string>();
  const st: Record<string, number> & { n: number; lit0: number; small: number; none: number; multi: number; triv: number; ok: number; diff: number } = { n: 0, lit0: 0, small: 0, none: 0, multi: 0, triv: 0, ok: 0, diff: 0 };
  process.on('exit', () => console.error(JSON.stringify(st)));
  while (Date.now() - t0 < secs * 1000) {
    // 答えから逆算: ランプ・鏡・石を置いて光を追い、光の行きどまりにほしを置く（かならず解がある）
    const g: string[][] = Array.from({ length: H }, () => Array<string>(W).fill('.'));
    const cells: [number, number][] = [];
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) cells.push([r, c]);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [cells[i], cells[j]] = [cells[j]!, cells[i]!];
    }
    const edge: [number, number, string][] = [];
    for (let r = 0; r < H; r++) (edge.push([r, 0, '>']), edge.push([r, W - 1, '<']));
    for (let c = 1; c < W - 1; c++) (edge.push([0, c, 'v']), edge.push([H - 1, c, '^']));
    const nL = Number(process.argv[5] ?? hand);
    const lamps: [number, number, string][] = [];
    for (let i = 0; i < nL; i++) {
      const e = edge.splice(Math.floor(rnd() * edge.length), 1)[0]!;
      g[e[0]]![e[1]] = e[2];
      lamps.push(e);
    }
    const put = (ch: string): void => {
      for (;;) {
        const p = cells.pop();
        if (!p) return;
        if (g[p[0]]![p[1]] !== '.') continue;
        g[p[0]]![p[1]] = ch;
        return;
      }
    };
    const nWall = 6 + Math.floor(rnd() * 7);
    for (let i = 0; i < nWall; i++) put('#');
    const mir: [number, number][] = [];
    for (let i = 0; i < hand; i++) {
      const p = cells.pop();
      if (!p) break;
      if (g[p[0]]![p[1]] !== '.') { i--; continue; }
      g[p[0]]![p[1]] = rnd() < 0.5 ? 'a' : 'b';
      mir.push(p);
    }
    // 光を追って、行きどまりのマス（空きマス）にほしを置く
    const ends: number[] = [];
    const bn: number[] = [];
    const mset: Set<number>[] = [];
    const arrive: number[] = [];
    const pathCells = new Set<number>();
    let okBoard = true;
    for (const [lr, lc, ch] of lamps) {
      let d = ch === '^' ? 0 : ch === '>' ? 1 : ch === 'v' ? 2 : 3;
      let r = lr;
      let c = lc;
      let bounces = 0;
      const hit = new Set<number>();
      let last = -1;
      let lastD = 0;
      for (let step = 0; step < 60; step++) {
        const nr = r + DR[d]!;
        const nc = c + DC[d]!;
        if (nr < 0 || nr >= H || nc < 0 || nc >= W) break;
        const x = g[nr]![nc]!;
        if (x === '#' || '<>^v'.includes(x)) break;
        r = nr;
        c = nc;
        pathCells.add(r * W + c);
        if (x === 'a' || x === 'b') {
          d = bounce(x === 'a', d as 0 | 1 | 2 | 3);
          bounces++;
          hit.add(r * W + c);
        } else {
          last = r * W + c;
          lastD = d;
        }
      }
      if (bounces < 1 || last < 0 || (r !== Math.floor(last / W) || c !== last % W)) { okBoard = false; break; }
      ends.push(last);
      bn.push(bounces);
      mset.push(hit);
      arrive.push(lastD);
    }
    if (!okBoard || new Set(ends).size !== ends.length || Math.max(...bn) < 2) continue;
    if (process.env.SHARE === '1') {
      // 1 枚の鏡が 2 本以上の光に使われる（別々に解くなら枚数が足りない）盤だけ
      const use = new Map<number, number>();
      for (const hs of mset) for (const m of hs) use.set(m, (use.get(m) ?? 0) + 1);
      const sharedN = [...use.values()].filter((v) => v >= 2).length;
      const sum = mset.reduce((a, hs) => a + hs.size, 0);
      if (sharedN < 2 || sum < hand + 2 || use.size !== hand) continue;
    }
    for (const e of ends) g[Math.floor(e / W)]![e % W] = '*';
    if (process.env.POCKET === '1') {
      // ほしを袋小路にする: 光が入ってくる向き以外の隣を石でふさぐ（ほかの光の通り道・鏡・ランプは除く）
      ends.forEach((e, k) => {
        const er = Math.floor(e / W);
        const ec = e % W;
        for (let dd = 0; dd < 4; dd++) {
          if (dd === (arrive[k]! + 2) % 4) continue;
          const nr = er + DR[dd]!;
          const nc = ec + DC[dd]!;
          if (nr < 0 || nr >= H || nc < 0 || nc >= W) continue;
          if (g[nr]![nc] !== '.' || pathCells.has(nr * W + nc)) continue;
          g[nr]![nc] = '#';
        }
      });
    }
    for (const [r, c] of mir) g[r]![c] = '.';
    const starsCount = ends.length;
    const base = g.map((r) => r.join(''));
    const mirOrig = mir.slice();
    const key = base.join('/');
    if (seen.has(key)) continue;
    seen.add(key);
    // 置かずに最初から全部ともっている盤・1 枚で足りる盤は捨てる
    const stars = nL;
    st.n++;
    if (trace(parseRows(base), 0).lit.size > 0) { st.lit0++; continue; }
    let small = false;
    for (let k = 1; k < hand && !small; k++) if (solvePlace(base, k, 1).length) small = true;
    if (small) { st.small++; continue; }
    let sols = solvePlace(base, hand, 3);
    for (let tries = 0; tries < 6 && sols.length > 1; tries++) {
      // 解どうしで食い違うマス（片方にだけ鏡がある）のうち、本来の解（逆算した置き方）に使わないマスへ石を置く
      const keep = new Set([...pathCells, ...mirOrig.map(([mr, mc]) => mr * W + mc)]);
      const cand: number[] = [];
      for (const sl of sols) for (const c of sl.cells) if (!keep.has(c) && !cand.includes(c)) cand.push(c);
      if (!cand.length) break;
      const c = cand[Math.floor(rnd() * cand.length)]!;
      base[Math.floor(c / W)] = base[Math.floor(c / W)]!.slice(0, c % W) + '#' + base[Math.floor(c / W)]!.slice((c % W) + 1);
      sols = solvePlace(base, hand, 3);
    }
    if (sols.length !== 1) { st[sols.length === 0 ? 'none' : 'multi']++; continue; }
    const sol = sols[0]!;
    if (process.env.SHARE === '1' && !(mirOrig.length === sol.cells.length && mirOrig.every(([mr, mc]) => sol.cells.includes(mr * W + mc)))) { st.diff++; continue; }
    // 「ここしかない」と見える置き方（1 枚で 1 本の光をほしへ届ける置き方）を集める
    const placedAll = new Map<number, number>();
    sol.cells.forEach((c, j) => placedAll.set(c, sol.dirs[j]!));
    const bsol = parseRows(withPlaced(base, placedAll));
    const tsol = trace(bsol, 0);
    const bounces = tsol.beams.map((bm) => sol.cells.filter((c) => bm.cells.has(c)).length);
    // 1 枚ずつ単独で置いて、光 i がどれかのほしに届く置き方
    const triv = new Set<number>();
    for (let r = 0; r < H; r++)
      for (let c = 0; c < W; c++) {
        if (base[r]![c] !== '.') continue;
        for (const d of [0, 1]) {
          const t1 = trace(parseRows(withPlaced(base, new Map([[r * W + c, d]]))), 0);
          if (t1.lit.size > 0) triv.add(r * W + c);
        }
      }
    const trivInSol = sol.cells.filter((c) => triv.has(c)).length;
    const shared = sol.cells.filter((c) => tsol.beams.filter((bm) => bm.cells.has(c)).length >= 2).length;
    if (trivInSol > 3) { st.triv++; continue; }
    st.ok++; // 「光の線とほしの列が交わるところに置く」だけで済む盤は捨てる
    console.log(JSON.stringify({ rows: base, hand, sol, bounces, triv: triv.size, trivInSol, shared, stars }));
  }
}
