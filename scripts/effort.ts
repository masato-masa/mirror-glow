// 面の難しさを測る: 人が光を 1 本ずつ追い、決まっていない鏡に来たら向きを 2 通り試し、行き止まりで戻る探し方をまねる。
// その探しの木の大きさ（試した向きの数）を「探索量」とする。人は追う順を選べるので、
//  - ランプから光を追う（前向き）か、星から逆にランプへたどる（後ろ向き。星から出る向きも 4 通り試す）
//  - 光を追う順番
// の組み合わせのうち、いちばん小さく済むものを取る。
// 解（全部の光が星に届く鏡の向き）も同じ探索で出るので、総当たり（solver.ts）と一致するかを audit で確かめる。
import { type Board, type Dir, DC, DR, H, W, bounce } from '../src/engine.ts';

export interface Effort {
  /** 探索量（木の節の数）。向きと順番のうち最小 */
  effort: number;
  /** 前向き・後ろ向き、それぞれの最小 */
  fwd: number;
  rev: number;
  /** 解の数（光が通らない鏡はどちらでもよいので数えない） */
  solutions: number;
  /** 解の 1 つで、光が通る鏡の数（連鎖の長さ） */
  used: number;
  /** 探索の途中で一度でも光が届いた鏡の数（一度も届かない鏡は飾り） */
  touched: number;
  /** 解の鏡の向き（1 = ／、0 = ＼、-1 = 光が通らないのでどちらでもよい）。最大 64 個 */
  sols: number[][];
}

const perms = (n: number): number[][] => {
  if (n <= 1) return [[0]];
  const out: number[][] = [];
  for (const p of perms(n - 1)) for (let i = 0; i <= p.length; i++) out.push([...p.slice(0, i), n - 1, ...p.slice(i)]);
  return out;
};
const LAMPS = '^>v<HI';
const LAMP_DIRS: Record<string, Dir[]> = { '^': [0], '>': [1], v: [2], '<': [3], H: [1, 3], I: [0, 2] };

/** 1 本の「光」: 出どころと、出る向きの候補（後ろ向きは 4 通り）と色 */
interface Ray {
  r: number;
  c: number;
  dirs: Dir[];
  col: string;
}

function search(b: Board, rays: Ray[], reverse: boolean): Omit<Effort, 'effort' | 'fwd' | 'rev'> & { nodes: number } {
  const idx = new Map<number, number>();
  b.mirrors.forEach((cell, k) => idx.set(cell, k));
  const n = rays.length;
  let best: (Omit<Effort, 'effort' | 'fwd' | 'rev'> & { nodes: number }) | null = null;
  // 終点が受けたもの（前向き = 星が受けた色、後ろ向き = ランプの出口が使われたか）
  for (const order of perms(n)) {
    const set = new Int8Array(b.mirrors.length).fill(-1);
    const seen = new Set<number>();
    const got = new Map<number, string>();
    let nodes = 0;
    let sols = 0;
    let used = 0;
    const touched = new Set<number>();
    const found: number[][] = [];
    /** 終点に着いたか。受けられれば印を付けて true */
    const arrive = (cell: number, ch: string, d: Dir, col: string): string | null => {
      if (!reverse) {
        if (ch !== '*') return null;
        const want = b.starColor.get(cell) ?? 'w';
        const g = got.get(cell) ?? '';
        let ok = false;
        if (want === 'w') ok = g === '';
        else if (want === 'p') ok = (col === 'r' || col === 'b') && !g.includes(col);
        else ok = col === want && g === '';
        return ok ? g : null;
      }
      // 後ろ向き: ランプの出口（ランプが光を出す向きの逆から入ってくる）に、同じ色で着く
      if (!LAMPS.includes(ch)) return null;
      const out = ((d + 2) % 4) as Dir;
      if (!LAMP_DIRS[ch]!.includes(out)) return null;
      const k = b.sources.findIndex((s) => s.r * W + s.c === cell && s.dir === out);
      const lampCol = b.srcColor[k] ?? 'w';
      if (lampCol !== col) return null;
      const key = cell * 4 + out;
      if (got.has(key)) return null;
      return '';
    };
    const mark = (cell: number, d: Dir, col: string, prev: string): number => {
      const key = reverse ? cell * 4 + ((d + 2) % 4) : cell;
      got.set(key, prev + col);
      return key;
    };
    const run = (oi: number): void => {
      if (oi === n) {
        sols++;
        if (!used) used = [...set].filter((v) => v >= 0).length;
        if (found.length < 64) found.push([...set]);
        return;
      }
      const ray = rays[order[oi]!]!;
      const walk = (r: number, c: number, d: Dir, added: number[]): void => {
        for (;;) {
          const nr = r + DR[d];
          const nc = c + DC[d];
          if (nr < 0 || nr >= H || nc < 0 || nc >= W) return;
          const ch = b.rows[nr]![nc]!;
          const cell = nr * W + nc;
          if (ch === '#') return;
          if (ch === '*' || LAMPS.includes(ch)) {
            const prev = arrive(cell, ch, d, ray.col);
            if (prev === null) return;
            const key = mark(cell, d, ray.col, prev);
            run(oi + 1);
            if (prev) got.set(key, prev);
            else got.delete(key);
            return;
          }
          const key = cell * 4 + d;
          if (seen.has(key)) return;
          seen.add(key);
          added.push(key);
          r = nr;
          c = nc;
          if (ch === '/' || ch === '\\') {
            const m = idx.get(cell)!;
            touched.add(m);
            if (set[m]! < 0) {
              for (const v of [1, 0]) {
                nodes++;
                set[m] = v;
                const mine: number[] = [];
                walk(r, c, bounce(v === 1, d), mine);
                for (const x of mine) seen.delete(x);
              }
              set[m] = -1;
              return;
            }
            d = bounce(set[m] === 1, d);
          } else if (ch === 'a' || ch === 'b') d = bounce(ch === 'a', d);
        }
      };
      for (const d of ray.dirs) {
        if (ray.dirs.length > 1) nodes++;
        const mine: number[] = [];
        walk(ray.r, ray.c, d, mine);
        for (const x of mine) seen.delete(x);
      }
    };
    run(0);
    if (!best || nodes < best.nodes) best = { nodes, solutions: sols, used, touched: touched.size, sols: found };
  }
  return best!;
}

export function effortOf(b: Board): Effort {
  const fw = search(
    b,
    b.sources.map((s, k) => ({ r: s.r, c: s.c, dirs: [s.dir], col: b.srcColor[k]! })),
    false,
  );
  const rays: Ray[] = [];
  for (const cell of b.stars) {
    const r = Math.floor(cell / W);
    const c = cell % W;
    const col = b.starColor.get(cell) ?? 'w';
    const all: Dir[] = [0, 1, 2, 3];
    if (col === 'p') rays.push({ r, c, dirs: all, col: 'r' }, { r, c, dirs: all, col: 'b' });
    else rays.push({ r, c, dirs: all, col });
  }
  // 後ろ向きは 4 本まで（順番の数が増えすぎないように）
  const rv = rays.length <= 4 ? search(b, rays, true) : null;
  const fwd = fw.nodes;
  const rev = rv ? rv.nodes : Infinity;
  return { ...fw, effort: Math.min(fwd, rev), fwd, rev: rv ? rev : -1 };
}
