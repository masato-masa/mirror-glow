import { type Board, type Segment, H, W, isSlash, parseRows, trace } from '../../engine.ts';
import { boardOf, getLevel, nextLevelId, starsFor, ALL_LEVELS } from '../../levels.ts';
import { nextTap } from '../../solver.ts';
import { iconBack, iconGear, iconHelp, iconHint, iconReset, iconUndo } from '../icons.ts';
import { GEM_OFF, GEM_ON, sprite } from '../sprites.ts';
import { openHelpSheet, openSettingsSheet } from '../sheets.ts';
import { seen } from '../storage.ts';
import { sfx } from '../sfx.ts';
import type { Deps } from '../types.ts';


/** 画面の見出し用: 全ステージを通した番号（1 始まり） */
const stageNo = (id: string): number => ALL_LEVELS.findIndex((l) => l.id === id) + 1;

/** 色なしの光の色の数（ランプごとに色を変える。4 つめ以降はくり返す） */
const HUES = 4;
/** 色の付いた光と星の色の番号（h4 赤・h5 青・h6 紫）。CSS の .h4〜.h6 */
const COLOR_HUE: Record<string, number> = { r: 4, b: 5, p: 6 };
const ALL_HUES = 7;
const COLOR_NAME: Record<string, string> = { r: '赤い', b: '青い', p: '紫の' };
const DIRNAME = ['上', '右', '下', '左'];

/** 初めて出る部品を一度だけ案内する面（盤の中身から決める。面のデータは変えない） */
const firstWith = (test: (rows: string[]) => boolean): string | undefined => ALL_LEVELS.find((l) => test(l.rows))?.id;
const lampCount = (rows: string[]): number => rows.join('').replace(/[^\^>v<HI]/g, '').length;
const INTRO: Record<string, string> = {};
{
  const two = firstWith((rows) => lampCount(rows) >= 2);
  const twin = firstWith((rows) => /[HI]/.test(rows.join('')));
  if (two) INTRO[two] = 'ランプが二つ。両方の星を同時にともそう';
  if (twin) INTRO[twin] = 'ふたごランプは 1 つで光を 2 本、反対向きに出します';
  const colored = ALL_LEVELS.find((l) => /[rb]/.test((l.paint ?? []).join('')))?.id;
  const purple = ALL_LEVELS.find((l) => /p/.test((l.paint ?? []).join('')))?.id;
  if (colored) INTRO[colored] = '赤い光は赤い星、青い光は青い星だけをともします';
  if (purple) INTRO[purple] = '紫の星は、赤と青の両方の光でともります';
}

/** 光 1 本ぶんの線分を、ランプからの折れ線の点にまとめる（盤の座標、マスの中心 = +0.5） */
function beamPoints(segs: Segment[]): [number, number][] {
  const clampX = (v: number): number => Math.max(0, Math.min(W, v));
  const clampY = (v: number): number => Math.max(0, Math.min(H, v));
  const pts: [number, number][] = [];
  for (const s of segs) {
    if (!pts.length) pts.push([s.c0 + 0.5, s.r0 + 0.5]);
    pts.push([clampX(s.c1 + 0.5), clampY(s.r1 + 0.5)]);
  }
  // 同じ向きに続く点は 1 本の線にまとめる（光の流れの模様が途切れない）
  const out: [number, number][] = [];
  for (const p of pts) {
    const a = out[out.length - 2];
    const b = out[out.length - 1];
    if (a && b && ((a[0] === b[0] && b[0] === p[0]) || (a[1] === b[1] && b[1] === p[1]))) out[out.length - 1] = p;
    else out.push(p);
  }
  return out;
}
const lenOf = (pts: [number, number][]): number =>
  pts.reduce((n, p, i) => (i ? n + Math.abs(p[0] - pts[i - 1]![0]) + Math.abs(p[1] - pts[i - 1]![1]) : 0), 0);
const ptsAttr = (pts: [number, number][]): string => pts.map((p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`).join(' ');
export function renderGame(root: HTMLElement, levelId: string, deps: Deps): () => void {
  const def = getLevel(levelId);
  if (!def) {
    deps.go({ screen: 'home' });
    return () => {};
  }
  const level = def;
  // まだ開いていない面を URL で直接開いたときは、ステージ選択へ
  if (!level.hand && !deps.store.isUnlocked(level.id)) {
    deps.replace({ screen: 'select' });
    return () => {};
  }
  const board: Board = boardOf(level);
  // 「鏡を置く」型（試作）: 手持ちの鏡を空きマスに置く。置いた鏡は固定の鏡（a / b）として光を追う。
  const hand = level.hand ?? 0;
  const placed = new Map<number, number>(); // マス → 0 = ／、1 = ＼
  const phist: string[] = [];
  const snapPlaced = (): string => JSON.stringify([...placed]);
  const traceBoard = (): Board =>
    hand
      ? parseRows(
          board.rows.map((row, r) => {
            let o = '';
            for (let c = 0; c < W; c++) {
              const p = placed.get(r * W + c);
              o += p === undefined ? row[c]! : p === 0 ? 'a' : 'b';
            }
            return o;
          }),
        )
      : board;
  const next = nextLevelId(level.id);
  let mask = 0;
  const history: number[] = [];
  let taps = 0;
  let winTimer = 0;
  let toastTimer = 0;
  let disposed = false;
  let cleared = false;
  let prevLit = 0;

  // ランプごとの色（ふたごランプの 2 本は同じ色）。光 k → 色の番号
  const lampCells: number[] = [];
  const hueOf: number[] = board.sources.map((s, k) => {
    const cell = s.r * W + s.c;
    if (!lampCells.includes(cell)) lampCells.push(cell);
    const col = board.srcColor[k]!;
    return col !== 'w' ? COLOR_HUE[col]! : lampCells.indexOf(cell) % HUES;
  });
  const lampHue = (cell: number): number => hueOf[board.sources.findIndex((s) => s.r * W + s.c === cell)]!;
  /** 色の付いた星（赤・青・紫）は、ついていなくても色が見える */
  const starHue = (cell: number): number | undefined => {
    const col = board.starColor.get(cell);
    return col ? COLOR_HUE[col] : undefined;
  };
  const starName = (cell: number): string => `${COLOR_NAME[board.starColor.get(cell) ?? ''] ?? ''}星`;
  const emitters = new Map<number, string>();
  board.sources.forEach((s) => {
    const cell = s.r * W + s.c;
    emitters.set(cell, (emitters.get(cell) ?? '') + `<i class="emit d${s.dir}" aria-hidden="true"></i>`);
  });
  // 最初の面は、正解の 1 枚だけを脈打たせる（光に関係ない鏡は光らせない）
  const lead = level.id === ALL_LEVELS[0]!.id ? board.mirrors[nextTap(board, 0) ?? -1] : undefined;

  let cells = '';
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const ch = board.rows[r]![c]!;
      const i = r * W + c;
      const tappable = board.mirrors.includes(i) || (hand > 0 && ch === '.');
      const lamp = lampCells.indexOf(i);
      const sh = ch === '*' ? starHue(i) : undefined;
      const hueCls = lamp >= 0 ? ` lampcell h${lampHue(i)}` : sh !== undefined ? ` tinted h${sh}` : '';
      const lampCol = lamp >= 0 ? (COLOR_NAME[board.srcColor[board.sources.findIndex((s) => s.r * W + s.c === i)]!] ?? '').replace('い', '') : '';
      const label =
        lamp >= 0
          ? ` role="img" aria-label="${lampCol ? `${lampCol}の` : ''}ランプ（${board.sources.filter((s) => s.r * W + s.c === i).map((s) => DIRNAME[s.dir]).join('と')}向き）"`
          : tappable
            ? ` role="button" tabindex="0" aria-label="${ch === '.' ? '空きマス' : '鏡'}"`
            : ch === '*'
              ? ` role="img" aria-label="${starName(i)}${board.starColor.get(i) === 'p' ? '（赤と青の光が要る）' : ''}"`
              : ch === '#'
                ? ' role="img" aria-label="壁"'
                : '';
      cells += `<div class="cell${tappable ? ' tap' : ''}${i === lead ? ' lead' : ''}${hueCls}" data-i="${i}" data-k="${ch}"${label}>${sprite(ch)}${emitters.get(i) ?? ''}</div>`;
    }
  }

  root.innerHTML = `
    <div class="app app-game game-screen">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="戻る">${iconBack()}</button></div>
          <h1 class="title">${hand ? '鏡を置く' : `ステージ ${stageNo(level.id)}`}</h1>
          <div class="header-actions">
            <button class="icon-btn help-btn" type="button" aria-label="遊び方">${iconHelp()}</button>
            <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
          </div>
        </div>
        <div class="status-bar">
          ${hand ? `<span class="stat tap-stat"><span class="stat-label">鏡</span><span class="stat-num taps">0</span><span class="stat-label">/ ${hand} 枚</span></span>` : `<span class="stat tap-stat"><span class="stat-label">タップ</span><span class="stat-num taps">0</span><span class="stat-label">最短 ${level.par}</span></span>`}
          <span class="stat star-stat" role="img" aria-label="星 0 / ${board.stars.length}"><span class="stat-label">星</span><span class="pips">${board.stars.map(() => '<i></i>').join('')}</span><span class="stat-num lit" hidden>0</span></span>
        </div>
      </header>
      <div class="board-wrap">
        <div class="board${lead !== undefined ? ' first' : ''}" style="--cols:${W};--rows:${H}">
          ${cells}
          <svg class="beams" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"></svg>
          <svg class="beams flows" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"></svg>
          <svg class="beams top" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"></svg>
          <div class="toast" role="status" aria-live="polite" hidden></div>
        </div>
      </div>
      <footer class="footer">
        <span class="tool-col"><button class="tool undo-btn" type="button" aria-label="戻す" disabled>${iconUndo()}</button><span class="tool-label" aria-hidden="true">戻す</span></span>
        <span class="tool-col"><button class="tool retry-btn" type="button" aria-label="やり直し">${iconReset()}</button><span class="tool-label" aria-hidden="true">やり直し</span></span>
        <span class="tool-col"><button class="tool hint-btn" type="button" aria-label="ヒント">${iconHint()}</button><span class="tool-label" aria-hidden="true">ヒント</span></span>
      </footer>
      <div class="overlay game-message" hidden>
        <div class="sheet message-card" role="dialog" aria-modal="true" aria-labelledby="clear-title">
          <p class="message-title" id="clear-title">${next || hand ? 'クリア!' : '全ステージクリア!'}</p>
          <div class="stars"></div>
          <p class="message-moves"></p>
          <div class="message-buttons">
            <button class="sheet-btn next-btn" type="button">次へ</button>
            <button class="sheet-btn quiet again-btn" type="button">もう一度</button>
            <button class="sheet-btn quiet select-btn" type="button">${hand ? 'ホームへ' : 'ステージ選択'}</button>
          </div>
        </div>
      </div>
    </div>`;

  const q = <T extends HTMLElement | SVGElement>(sel: string): T => root.querySelector<T>(sel)!;
  const boardEl = q<HTMLElement>('.board');
  const beamsEl = q<SVGElement>('.beams:not(.flows):not(.top)');
  const flowsEl = q<SVGElement>('.beams.flows');
  /** 鏡のマスだけ、光を鏡の絵より手前に描く層（光が鏡の面で跳ね返って見える） */
  const topEl = q<SVGElement>('.beams.top');
  const toastEl = q<HTMLElement>('.toast');
  const tapsEl = q<HTMLElement>('.taps');
  const litEl = q<HTMLElement>('.lit');
  const pipEls = Array.from(root.querySelectorAll<HTMLElement>('.pips > i'));
  const starStat = q<HTMLElement>('.star-stat');
  const tapStat = q<HTMLElement>('.tap-stat');
  /** 前回描いた光の道（光ごと）。変わった光だけ、ランプから引き直す動きをつける */
  let prevPaths: string[] = [];
  const undoBtn = q<HTMLButtonElement>('.undo-btn');
  const msg = q<HTMLElement>('.game-message');
  const cellEls = Array.from(boardEl.querySelectorAll<HTMLElement>('.cell'));
  if (!next) q('.next-btn').setAttribute('hidden', '');

  /** 光の道すじとほしの点灯を、いまの mask に合わせて描き直す。鏡のむきも合わせる。 */
  function render(play = false): void {
    const t = trace(traceBoard(), hand ? 0 : mask);
    const paths: string[] = [];
    // にじみは盤の座標（1 マス = 1）でぼかす。CSS の blur(px) だとマス数ぶんぼけて消えてしまう
    let svg = `<defs><filter id="beamGlow" filterUnits="userSpaceOnUse" x="-1" y="-1" width="${W + 2}" height="${H + 2}"><feGaussianBlur stdDeviation="0.09"/></filter></defs>`;
    let flows = '';
    // 鏡のマス（置いた鏡も）。光はこのマスの中だけ鏡の絵の上を通り、曲がる所に光の粒（照り返し）を置く
    const mirrorCells = new Set<number>(board.mirrors);
    for (const cell of placed.keys()) mirrorCells.add(cell);
    let clip = '';
    for (const cell of mirrorCells) clip += `<rect x="${cell % W}" y="${Math.floor(cell / W)}" width="1" height="1"/>`;
    let top = `<defs><clipPath id="onMirror">${clip}</clipPath><filter id="topGlow" filterUnits="userSpaceOnUse" x="-1" y="-1" width="${W + 2}" height="${H + 2}"><feGaussianBlur stdDeviation="0.09"/></filter></defs>`;
    const hitMirrors = new Set<number>();
    t.beams.forEach((bm, k) => {
      const pts = beamPoints(t.segments.filter((s) => s.k === k));
      if (pts.length < 2) {
        paths.push('');
        return;
      }
      const attr = ptsAttr(pts);
      paths.push(attr);
      const len = lenOf(pts);
      const redraw = play && prevPaths[k] !== attr;
      const end = pts[pts.length - 1]!;
      const hit = bm.hit >= 0;
      // 壁や盤の外で光が止まったところに小さな火花。ほしに届いた光は、ほしが光る
      const spark = hit ? '' : `<circle class="spark" cx="${end[0]}" cy="${end[1]}" r="0.11"/>`;
      const cls = `beam h${hueOf[k]}${redraw ? ' draw' : ''}${hit ? ' hit' : ''}`;
      svg += `<g class="${cls}" style="--len:${len.toFixed(3)}">`
        + `<polyline class="glow" points="${attr}" filter="url(#beamGlow)"/><polyline class="core" points="${attr}"/></g>`;
      // 流れる光の粒と火花は別の層に置く（動くものと、ぼかした光を同じ絵にしない＝毎フレームのぼかし直しを避ける）
      flows += `<g class="${cls}"><polyline class="flow" points="${attr}"/>${spark}</g>`;
      // 曲がり角（ランプと終点のあいだの点）はどれも鏡のマスの中心。そこに照り返しを描く
      let glints = '';
      for (const [x, y] of pts.slice(1, -1)) {
        const cell = Math.floor(y) * W + Math.floor(x);
        if (!mirrorCells.has(cell)) continue;
        hitMirrors.add(cell);
        glints += `<g class="glint" transform="translate(${x} ${y})"><circle r="0.14"/><path d="M0 -0.24Q0.035 -0.035 0.24 0Q0.035 0.035 0 0.24Q-0.035 0.035 -0.24 0Q-0.035 -0.035 0 -0.24Z" transform="rotate(45)"/></g>`;
      }
      top += `<g class="${cls}"><g clip-path="url(#onMirror)"><polyline class="glow" points="${attr}" filter="url(#topGlow)"/><polyline class="core" points="${attr}"/><polyline class="flow" points="${attr}"/></g>${glints}</g>`;
    });
    // 光の道が変わっていなければ描き直さない（流れる粒が飛ばない）
    if (paths.join('|') !== prevPaths.join('|') || !beamsEl.firstChild) {
      beamsEl.innerHTML = svg;
      flowsEl.innerHTML = flows;
      topEl.innerHTML = top;
      cellEls.forEach((el, i) => el.classList.toggle('struck', hitMirrors.has(i)));
    }
    prevPaths = paths;
    // どの光がどのほしをつけたか（ほしの光り方をその光の色にする）
    const hueAt = new Map<number, number>();
    t.beams.forEach((bm, k) => bm.hit >= 0 && hueAt.set(bm.hit, hueOf[k]!));
    for (const i of board.mirrors) {
      const el = cellEls[i]!;
      const slash = isSlash(board, i, mask);
      el.classList.toggle('slash', slash);
      el.classList.toggle('back', !slash);
      el.setAttribute('aria-label', `鏡 ${slash ? '／' : '＼'}`);
    }
    if (hand) {
      for (let i = 0; i < W * H; i++) {
        if (board.rows[Math.floor(i / W)]![i % W] !== '.') continue;
        const el = cellEls[i]!;
        const p = placed.get(i);
        const has = el.querySelector('.mirror') !== null;
        if (p === undefined && has) el.innerHTML = '';
        if (p !== undefined && !has) el.innerHTML = sprite('/');
        el.classList.toggle('slash', p === 0);
        el.classList.toggle('back', p === 1);
      }
      tapsEl.textContent = String(placed.size);
    }
    let n = 0;
    for (const i of board.stars) {
      const on = t.lit.has(i);
      const el = cellEls[i]!;
      const was = el.classList.contains('on');
      const sh = starHue(i);
      el.classList.toggle('on', on);
      el.classList.toggle('half', t.half.has(i));
      // 色なしの星は届いた光の色で、色の付いた星はいつも自分の色で光る
      if (sh === undefined) for (let h = 0; h < ALL_HUES; h++) el.classList.toggle(`h${h}`, on && hueAt.get(i) === h);
      el.setAttribute('aria-label', `${starName(i)}${on ? '（ついた）' : t.half.has(i) ? '（片方の光だけ届いた）' : ''}`);
      if (on !== was || sh !== undefined) el.querySelector<HTMLImageElement>('img')!.src = on || sh !== undefined ? GEM_ON : GEM_OFF;
      if (on && !was && play) {
        el.classList.remove('pop');
        void el.offsetWidth;
        el.classList.add('pop');
        sfx.star(n);
      }
      if (on) n++;
    }
    litEl.textContent = String(n);
    pipEls.forEach((p, j) => p.classList.toggle('on', j < n));
    starStat.setAttribute('aria-label', `星 ${n} / ${board.stars.length}`);
    tapStat.classList.toggle('over', !hand && taps > level.par);
    if (play && n < prevLit) sfx.lose();
    prevLit = n;
    if (n === board.stars.length && !cleared) {
      cleared = true;
      // 記録はクリアした瞬間に残す（カードが出る前に画面を離れても消えない）
      if (!hand) deps.store.record(level.id, starsFor(taps, level.par), taps);
      clearHint();
      boardEl.classList.add('win');
      winTimer = window.setTimeout(showClear, play ? 950 : 520);
    }
  }
  for (const i of board.mirrors) {
    const el = cellEls[i]!;
    el.classList.add(isSlash(board, i, 0) ? 'slash' : 'back');
  }
  render();

  const toast = (t: string, ms = 1800): void => {
    toastEl.textContent = t;
    toastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (toastEl.hidden = true), ms);
  };

  if (hand) toast(`鏡を${hand}枚置いて、星を全部ともそう`, 3500);
  else if (lead !== undefined && !deps.store.isCleared(level.id)) toast('光っている鏡をタップしてみよう', 3500);
  else if (INTRO[level.id] && !seen.has(`intro:${level.id}`)) {
    toast(INTRO[level.id]!, 3500);
    seen.add(`intro:${level.id}`);
  }

  function showClear(): void {
    if (disposed) return;
    const stars = hand ? 3 : starsFor(taps, level.par);
    sfx.clear();
    q('.stars').innerHTML = hand
      ? ''
      : [0, 1, 2].map((i) => `<span class="star${i < stars ? ' on' : ''}" style="--i:${i}"><img src="${i < stars ? GEM_ON : GEM_OFF}" alt="" /></span>`).join('');
    q('.stars').setAttribute('role', 'img');
    q('.stars').setAttribute('aria-label', `★ ${stars} / 3`);
    q('.message-moves').textContent = hand
      ? `鏡 ${placed.size} 枚でともした!`
      : taps <= level.par ? `${taps} タップ — 最短!` : `${taps} タップ ・ あと ${taps - level.par} 減らすと ★3`;
    msg.hidden = false;
    q<HTMLElement>(next ? '.next-btn' : '.again-btn').focus({ preventScroll: true });
  }

  function clearHint(): void {
    cellEls.forEach((e) => e.classList.remove('hint'));
    beamsEl.querySelector('.preview')?.remove();
    boardEl.classList.remove('previewing');
  }

  /** タップしたマスに、光の輪が広がる */
  const ripple = (cell: number): void => {
    const c = cellEls[cell]!;
    c.classList.remove('turn');
    void c.offsetWidth;
    c.classList.add('turn');
    c.querySelector('.ripple')?.remove();
    const r = document.createElement('span');
    r.className = 'ripple';
    c.append(r);
    window.setTimeout(() => r.remove(), 600);
  };

  const placeTap = (cell: number): void => {
    if (!msg.hidden || cleared) return;
    const ch = board.rows[Math.floor(cell / W)]![cell % W]!;
    const cur = placed.get(cell);
    if (ch !== '.' || (cur === undefined && placed.size >= hand)) {
      sfx.nope();
      if (ch === '.') toast(`鏡は ${hand} 枚まで。置いた鏡をタップして消そう`);
      const c = cellEls[cell]!;
      c.classList.remove('nope');
      void c.offsetWidth;
      c.classList.add('nope');
      return;
    }
    phist.push(snapPlaced());
    ripple(cell);
    if (cur === undefined) placed.set(cell, 0);
    else if (cur === 0) placed.set(cell, 1);
    else placed.delete(cell);
    taps++;
    undoBtn.disabled = false;
    clearHint();
    sfx.flip();
    render(true);
  };

  const flip = (cell: number): void => {
    if (hand) return placeTap(cell);
    if (!msg.hidden || cleared) return;
    const k = board.mirrors.indexOf(cell);
    if (k < 0) {
      sfx.nope();
      const c = cellEls[cell]!;
      c.classList.remove('nope');
      void c.offsetWidth;
      c.classList.add('nope');
      return;
    }
    boardEl.classList.remove('first');
    ripple(cell);
    history.push(mask);
    mask ^= 1 << k;
    taps++;
    tapsEl.textContent = String(taps);
    undoBtn.disabled = false;
    clearHint();
    sfx.flip();
    render(true);
  };

  const reset = (): void => {
    window.clearTimeout(winTimer);
    mask = 0;
    history.length = 0;
    placed.clear();
    phist.length = 0;
    taps = 0;
    cleared = false;
    tapsEl.textContent = '0';
    undoBtn.disabled = true;
    msg.hidden = true;
    boardEl.classList.remove('win');
    if (lead !== undefined) boardEl.classList.add('first');
    clearHint();
    sfx.undo();
    render();
  };

  const undo = (): void => {
    if (hand) {
      if (!phist.length || !msg.hidden || cleared) return;
      placed.clear();
      for (const [k, v] of JSON.parse(phist.pop()!) as [number, number][]) placed.set(k, v);
      undoBtn.disabled = phist.length === 0;
      sfx.undo();
      render();
      return;
    }
    if (!history.length || !msg.hidden || cleared) return;
    mask = history.pop()!;
    taps--;
    tapsEl.textContent = String(taps);
    undoBtn.disabled = history.length === 0;
    sfx.undo();
    clearHint();
    render();
  };

  const hint = (): void => {
    if (cleared || !msg.hidden) return;
    clearHint();
    if (hand) {
      toast('この型にヒントはまだありません');
      return;
    }
    const k = nextTap(board, mask);
    if (k === null) {
      toast('ここからは難しそう。一つ戻してみよう');
      return;
    }
    boardEl.classList.remove('first');
    boardEl.classList.add('previewing');
    sfx.hint();
    cellEls[board.mirrors[k]!]!.classList.add('hint');
    // その 1 タップのあとの光の道すじを、点滅する点線で見せる（押す前に結果が分かる）
    const after = trace(board, mask ^ (1 << k));
    // 光ごとに、その光の色の点線。次にタップするまで残す
    const lines = after.beams
      .map((_, j) => [j, beamPoints(after.segments.filter((sg) => sg.k === j))] as const)
      .filter(([, pts]) => pts.length > 1)
      .map(([j, pts]) => `<polyline class="h${hueOf[j]}" points="${ptsAttr(pts)}"/>`)
      .join('');
    beamsEl.insertAdjacentHTML('beforeend', `<g class="preview">${lines}</g>`);
  };

  // 指を置いた瞬間に反応する
  const onPointerDown = (ev: PointerEvent): void => {
    if (ev.button !== 0) return; // 右・中ボタンでは返さない
    const c = (ev.target as HTMLElement).closest<HTMLElement>('.cell');
    if (!c || !boardEl.contains(c)) return;
    ev.preventDefault();
    flip(Number(c.dataset.i));
  };
  boardEl.addEventListener('pointerdown', onPointerDown);

  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    if (t.closest('.back-btn')) deps.replace({ screen: hand ? 'home' : 'select' });
    else if (t.closest('.help-btn')) sheets.push(openHelpSheet());
    else if (t.closest('.settings-btn')) sheets.push(openSettingsSheet());
    else if (t.closest('.undo-btn')) undo();
    else if (t.closest('.retry-btn')) reset();
    else if (t.closest('.hint-btn')) hint();
    else if (t.closest('.next-btn') && next) deps.replace({ screen: 'play', levelId: next });
    else if (t.closest('.again-btn')) reset();
    else if (t.closest('.select-btn')) deps.replace({ screen: hand ? 'home' : 'select' });
  };
  const sheets: (() => void)[] = [];
  root.addEventListener('click', onClick);
  const onKey = (ev: KeyboardEvent): void => {
    if (document.querySelector('body > .overlay')) return; // シートが開いている間は盤を動かさない
    const cell = (ev.target as HTMLElement).closest?.<HTMLElement>('.cell.tap');
    if (cell && (ev.key === 'Enter' || ev.key === ' ')) {
      ev.preventDefault();
      flip(Number(cell.dataset.i));
      return;
    }
    if (ev.key === 'z' || ev.key === 'Backspace') undo();
  };
  window.addEventListener('keydown', onKey);

  return () => {
    disposed = true;
    window.clearTimeout(winTimer);
    window.clearTimeout(toastTimer);
    sheets.forEach((close) => close());
    boardEl.removeEventListener('pointerdown', onPointerDown);
    root.removeEventListener('click', onClick);
    window.removeEventListener('keydown', onKey);
  };
}
