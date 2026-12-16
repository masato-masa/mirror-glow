// かがみのひかり: 光の進み方（盤・鏡・ひかりの道すじ）。画面にもソルバーにも依存しない純粋な計算。
//
// 規則は 3 つだけ。
//  1. ランプから光が出て、まっすぐ進む。かべに当たると消える。ランプは複数ある。光は枝分かれしない（1 本の光が 1 つのゴールへ）。
//  2. 鏡（／ ＼）に当たると 90 度曲がる。鏡をタップするとむきが逆になる（／⇄＼）。
//  3. ほしに光が当たると、ほしがつく。光はほしで止まる（通りぬけない）。ほしを全部つけたらクリア。
//    ほしの数 = 光の本数（ランプの数。ふたごランプは 2 本）。ほしを全部つけたらクリア。
// ほかの部品: ふたごランプ（H=左右 2 本 / I=上下 2 本。1 つのランプから 2 本の光）、固定の鏡 a b（タップできない。2026-12-16 から本編の面では使わない。鏡を置く型で、置いた鏡を表すのに使う）。
// 色（2026-12-14 持ち主の案）: 赤いランプの光は赤い星だけ、青いランプの光は青い星だけをともす。
//   紫の星は、赤と青の両方の光が届いてはじめてともる（光 2 本ぶん）。色の違う星に当たった光もそこで止まる。
//   色は面の paint（rows と同じ形の文字列。r 赤 / b 青 / p 紫、ほかは .）でランプと星に付ける。色なしは今まで通り。

export const W = 6;
export const H = 7;

/** 向き。0=上 1=右 2=下 3=左 */
export type Dir = 0 | 1 | 2 | 3;
export const DR = [-1, 0, 1, 0] as const;
export const DC = [0, 1, 0, -1] as const;

/**
 * 盤の文字。
 *  . 空　# かべ　* ほし　/ ＼ タップできる鏡（初期のむき）　a b 固定の鏡（／ ＼）
 *  ^ > v < ランプ（光を出す向き）　H I ふたごランプ（左右 / 上下の 2 方向へ）
 */
export type Kind = '.' | '#' | '*' | 'H' | 'I' | '/' | '\\' | 'a' | 'b' | '^' | '>' | 'v' | '<';

/** 色。w = 色なし（どの光でも・どの星にも）、r 赤、b 青、p 紫（星だけ。赤と青の両方が要る） */
export type Color = 'w' | 'r' | 'b' | 'p';

export interface Board {
  /** 行ごとの文字列（長さ W、H 行） */
  rows: string[];
  /** タップできる鏡のセル番号（r*W+c）。順番がビット番号 */
  mirrors: number[];
  /** 光の出どころ（ふたごランプは 2 つ） */
  sources: { r: number; c: number; dir: Dir }[];
  stars: number[];
  /** 光ごとの色（sources と同じ順） */
  srcColor: Color[];
  /** 星ごとの色（セル番号 → 色）。無ければ w */
  starColor: Map<number, Color>;
}

/** その星をともすのに要る光の本数（紫は 2 本、ほかは 1 本） */
export const starNeed = (b: Board, cell: number): number => ((b.starColor.get(cell) ?? 'w') === 'p' ? 2 : 1);

export const parseRows = (rows: string[], paint?: string[]): Board => {
  const mirrors: number[] = [];
  const stars: number[] = [];
  const sources: Board['sources'] = [];
  const srcColor: Color[] = [];
  const starColor = new Map<number, Color>();
  const colorAt = (r: number, c: number): Color => {
    const p = paint?.[r]?.[c];
    return p === 'r' || p === 'b' || p === 'p' ? p : 'w';
  };
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      const ch = row[c]!;
      const i = r * W + c;
      const n0 = sources.length;
      if (ch === '/' || ch === '\\') mirrors.push(i);
      else if (ch === '*') stars.push(i);
      else if (ch === '^') sources.push({ r, c, dir: 0 });
      else if (ch === '>') sources.push({ r, c, dir: 1 });
      else if (ch === 'v') sources.push({ r, c, dir: 2 });
      else if (ch === '<') sources.push({ r, c, dir: 3 });
      else if (ch === 'H') sources.push({ r, c, dir: 1 }, { r, c, dir: 3 });
      else if (ch === 'I') sources.push({ r, c, dir: 0 }, { r, c, dir: 2 });
      for (let k = n0; k < sources.length; k++) srcColor.push(colorAt(r, c));
      if (ch === '*' && colorAt(r, c) !== 'w') starColor.set(i, colorAt(r, c));
    }
  });
  if (!sources.length) throw new Error('ランプが無い');
  return { rows, mirrors, sources, stars, srcColor, starColor };
};

/** 鏡で曲がった向き。'/' : 上→右 右→上 下→左 左→下。'\' : 上→左 左→上 下→右 右→下 */
export const bounce = (slash: boolean, d: Dir): Dir => (slash ? ([1, 0, 3, 2][d] as Dir) : ([3, 2, 1, 0][d] as Dir));

export interface Segment {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
  /** どの光か（b.sources の番号）。見た目の色分けにだけ使う */
  k: number;
}

export interface Trace {
  segments: Segment[];
  /** ともったほしのセル番号（色が合い、紫なら赤と青の両方が届いた） */
  lit: Set<number>;
  /** 紫のほしで、片方の色だけ届いているもの（半分ともる） */
  half: Set<number>;
  /** 光 1 本ごと（b.sources と同じ順）: 当たったほしのセル（なければ -1）と、通ったマス */
  beams: { hit: number; cells: Set<number> }[];
  /** セルごとに、光が通った回数（鏡の共有の判定用） */
  passes: Map<number, number>;
}

/** 鏡の状態 mask（ビット = 反転しているか）で光を追う。 */
export function trace(b: Board, mask: number): Trace {
  const flipped = new Map<number, boolean>();
  b.mirrors.forEach((cell, k) => flipped.set(cell, ((mask >> k) & 1) === 1));
  const segments: Segment[] = [];
  const lit = new Set<number>();
  const hits = new Map<number, Set<Color>>();
  const passes = new Map<number, number>();
  const seen = new Set<number>();
  const beams: Trace['beams'] = b.sources.map(() => ({ hit: -1, cells: new Set<number>() }));
  const queue: { r: number; c: number; d: Dir; k: number }[] = b.sources.map((x, k) => ({ r: x.r, c: x.c, d: x.dir, k }));
  let guard = 0;
  while (queue.length && guard++ < 400) {
    const beam = queue.pop()!;
    let { r, c } = beam;
    let d = beam.d;
    for (let step = 0; step < 80; step++) {
      const nr = r + DR[d];
      const nc = c + DC[d];
      if (nr < 0 || nr >= H || nc < 0 || nc >= W) {
        segments.push({ r0: r, c0: c, r1: nr, c1: nc, k: beam.k });
        break;
      }
      const key = (nr * W + nc) * 4 + d;
      const ch = b.rows[nr]![nc]!;
      if (ch === '#') {
        segments.push({ r0: r, c0: c, r1: r + DR[d] * 0.5, c1: c + DC[d] * 0.5, k: beam.k });
        break;
      }
      segments.push({ r0: r, c0: c, r1: nr, c1: nc, k: beam.k });
      const cell = nr * W + nc;
      if (ch === '*') {
        beams[beam.k]!.hit = cell;
        // ほしに光が当たると光はそこで止まる（通りぬけない）。ともるかどうかは色で決まる（下）
        if (!hits.has(cell)) hits.set(cell, new Set());
        hits.get(cell)!.add(b.srcColor[beam.k] ?? 'w');
        break;
      }
      if (ch === '^' || ch === '>' || ch === 'v' || ch === '<' || ch === 'H' || ch === 'I') break;
      if (seen.has(key)) break;
      seen.add(key);
      passes.set(cell, (passes.get(cell) ?? 0) + 1);
      beams[beam.k]!.cells.add(cell);
      r = nr;
      c = nc;
      if (ch === '/' || ch === '\\') {
        const slash = (ch === '/') !== (flipped.get(cell) ?? false);
        d = bounce(slash, d);
      } else if (ch === 'a' || ch === 'b') {
        d = bounce(ch === 'a', d);
      }
    }
  }
  const half = new Set<number>();
  for (const [cell, got] of hits) {
    const want = b.starColor.get(cell) ?? 'w';
    if (want === 'w') lit.add(cell);
    else if (want === 'p') {
      if (got.has('r') && got.has('b')) lit.add(cell);
      else if (got.has('r') || got.has('b')) half.add(cell);
    } else if (got.has(want)) lit.add(cell);
  }
  return { segments, lit, half, passes, beams };
}

export const isClear = (b: Board, mask: number): boolean => trace(b, mask).lit.size === b.stars.length;

/** いまのむきで鏡が「／」か */
export const isSlash = (b: Board, cell: number, mask: number): boolean => {
  const k = b.mirrors.indexOf(cell);
  const ch = b.rows[Math.floor(cell / W)]![cell % W]!;
  const flipped = k >= 0 && ((mask >> k) & 1) === 1;
  return (ch === '/') !== flipped;
};
