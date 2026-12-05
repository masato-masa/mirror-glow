import { type Board, H, W, isSlash, parseRows, trace } from '../../engine.ts';
import { boardOf, getLevel, nextLevelId, starsFor, ALL_LEVELS } from '../../levels.ts';
import { nextTap } from '../../solver.ts';
import { iconBack, iconGear, iconHelp, iconHint, iconReset, iconUndo } from '../icons.ts';
import { GEM_OFF, GEM_ON, sprite } from '../sprites.ts';
import { openHelpSheet, openSettingsSheet } from '../sheets.ts';
import { sfx } from '../sfx.ts';
import type { Deps } from '../types.ts';


/** 画面の見出し用: 全ステージを通した番号（1 始まり） */
const stageNo = (id: string): number => ALL_LEVELS.findIndex((l) => l.id === id) + 1;
export function renderGame(root: HTMLElement, levelId: string, deps: Deps): () => void {
  const def = getLevel(levelId);
  if (!def) {
    deps.go({ screen: 'home' });
    return () => {};
  }
  const level = def;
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
  let hintTimer = 0;
  let disposed = false;
  let cleared = false;
  let prevLit = 0;

  let cells = '';
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const ch = board.rows[r]![c]!;
      const i = r * W + c;
      const tappable = board.mirrors.includes(i) || (hand > 0 && ch === '.');
      cells += `<div class="cell${tappable ? ' tap' : ''}" data-i="${i}" data-k="${ch}">${sprite(ch)}</div>`;
    }
  }

  root.innerHTML = `
    <div class="app app-game game-screen">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="戻る">${iconBack()}</button></div>
          <h1 class="title">${hand ? 'ためし（鏡を置く）' : `ステージ ${stageNo(level.id)}`}</h1>
          <div class="header-actions">
            <button class="icon-btn help-btn" type="button" aria-label="遊びかた">${iconHelp()}</button>
            <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
          </div>
        </div>
        <div class="status-bar">
          ${hand ? `<span class="stat"><span class="stat-label">鏡</span><span class="stat-num taps">0</span><span class="stat-label">/ ${hand} 枚</span></span>` : `<span class="stat"><span class="stat-label">タップ</span><span class="stat-num taps">0</span><span class="stat-label">最短 ${level.par}</span></span>`}
          <span class="stat"><span class="stat-label">星</span><span class="stat-num lit">0</span><span class="stat-label">/ ${board.stars.length}</span></span>
        </div>
      </header>
      <div class="board-wrap">
        <div class="board${level.id === '1-1' ? ' first' : ''}" style="--cols:${W};--rows:${H}">
          ${cells}
          <svg class="beams" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"></svg>
          <div class="toast" hidden></div>
        </div>
      </div>
      <footer class="footer">
        <button class="tool undo-btn" type="button" aria-label="戻す" disabled>${iconUndo()}</button>
        <button class="tool retry-btn" type="button" aria-label="やり直し">${iconReset()}</button>
        <button class="tool hint-btn" type="button" aria-label="ヒント">${iconHint()}</button>
      </footer>
      <div class="overlay game-message" hidden>
        <div class="sheet message-card">
          <p class="message-title">クリア!</p>
          <div class="stars"></div>
          <p class="message-moves"></p>
          <div class="message-buttons">
            <button class="sheet-btn next-btn" type="button">次へ</button>
            <button class="sheet-btn quiet again-btn" type="button">もう一度</button>
            <button class="sheet-btn quiet select-btn" type="button">ステージせんたく</button>
          </div>
        </div>
      </div>
    </div>`;

  const q = <T extends HTMLElement | SVGElement>(sel: string): T => root.querySelector<T>(sel)!;
  const boardEl = q<HTMLElement>('.board');
  const beamsEl = q<SVGElement>('.beams');
  const toastEl = q<HTMLElement>('.toast');
  const tapsEl = q<HTMLElement>('.taps');
  const litEl = q<HTMLElement>('.lit');
  const undoBtn = q<HTMLButtonElement>('.undo-btn');
  const msg = q<HTMLElement>('.game-message');
  const cellEls = Array.from(boardEl.querySelectorAll<HTMLElement>('.cell'));
  if (!next) q('.next-btn').setAttribute('hidden', '');

  const clamp = (v: number, hi: number): number => Math.max(0, Math.min(hi, v));

  /** 光の道すじとほしの点灯を、いまの mask に合わせて描き直す。鏡のむきも合わせる。 */
  function render(play = false): void {
    const t = trace(traceBoard(), hand ? 0 : mask);
    const lines = t.segments
      .map((s) => `<line x1="${s.c0 + 0.5}" y1="${s.r0 + 0.5}" x2="${clamp(s.c1 + 0.5, W)}" y2="${clamp(s.r1 + 0.5, H)}"/>`)
      .join('');
    beamsEl.innerHTML = `<g class="glow">${lines}</g><g class="core">${lines}</g>`;
    for (const i of board.mirrors) {
      const el = cellEls[i]!;
      const slash = isSlash(board, i, mask);
      el.classList.toggle('slash', slash);
      el.classList.toggle('back', !slash);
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
      el.classList.toggle('on', on);
      if (on !== was) el.querySelector<HTMLImageElement>('img')!.src = on ? GEM_ON : GEM_OFF;
      if (on && !was && play) {
        el.classList.remove('pop');
        void el.offsetWidth;
        el.classList.add('pop');
        sfx.star(n);
      }
      if (on) n++;
    }
    litEl.textContent = String(n);
    if (play && n < prevLit) sfx.lose();
    prevLit = n;
    if (n === board.stars.length && !cleared) {
      cleared = true;
      winTimer = window.setTimeout(showClear, 520);
    }
  }
  for (const i of board.mirrors) {
    const el = cellEls[i]!;
    el.classList.add(isSlash(board, i, 0) ? 'slash' : 'back');
  }
  render();

  const toast = (t: string): void => {
    toastEl.textContent = t;
    toastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (toastEl.hidden = true), 1800);
  };

  if (hand) toast(`鏡を ${hand} 枚おいて、ほしを全部ともそう`);

  function showClear(): void {
    if (disposed) return;
    const stars = hand ? 3 : starsFor(taps, level.par);
    if (!hand) deps.store.record(level.id, stars, taps);
    sfx.clear();
    q('.stars').innerHTML = hand ? '' : [0, 1, 2].map((i) => `<span class="star${i < stars ? ' on' : ''}" style="--i:${i}">★</span>`).join('');
    q('.message-moves').textContent = hand
      ? `鏡 ${placed.size} 枚でともした!`
      : taps <= level.par ? `${taps} タップ — 最短!` : `${taps} タップ ・ あと ${taps - level.par} 減らすと ★3`;
    msg.hidden = false;
  }

  function clearHint(): void {
    cellEls.forEach((e) => e.classList.remove('hint'));
    beamsEl.querySelector('.preview')?.remove();
    window.clearTimeout(hintTimer);
  }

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
    if (level.id === '1-1') boardEl.classList.add('first');
    clearHint();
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
    cellEls[board.mirrors[k]!]!.classList.add('hint');
    // その 1 タップのあとの光の道すじを、点滅する点線で見せる（押す前に結果が分かる）
    const after = trace(board, mask ^ (1 << k));
    const lines = after.segments
      .map((sg) => `<line x1="${sg.c0 + 0.5}" y1="${sg.r0 + 0.5}" x2="${clamp(sg.c1 + 0.5, W)}" y2="${clamp(sg.r1 + 0.5, H)}"/>`)
      .join('');
    beamsEl.insertAdjacentHTML('beforeend', `<g class="preview">${lines}</g>`);
    hintTimer = window.setTimeout(clearHint, 3500);
  };

  // 指を置いた瞬間に反応する
  const onPointerDown = (ev: PointerEvent): void => {
    const c = (ev.target as HTMLElement).closest<HTMLElement>('.cell');
    if (!c || !boardEl.contains(c)) return;
    ev.preventDefault();
    flip(Number(c.dataset.i));
  };
  boardEl.addEventListener('pointerdown', onPointerDown);

  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    if (t.closest('.back-btn')) deps.go({ screen: hand ? 'home' : 'select' });
    else if (t.closest('.help-btn')) openHelpSheet();
    else if (t.closest('.settings-btn')) openSettingsSheet();
    else if (t.closest('.undo-btn')) undo();
    else if (t.closest('.retry-btn')) reset();
    else if (t.closest('.hint-btn')) hint();
    else if (t.closest('.next-btn') && next) deps.go({ screen: 'play', levelId: next });
    else if (t.closest('.again-btn')) reset();
    else if (t.closest('.select-btn')) deps.go({ screen: hand ? 'home' : 'select' });
  };
  root.addEventListener('click', onClick);
  const onKey = (ev: KeyboardEvent): void => {
    if (ev.key === 'z' || ev.key === 'Backspace') undo();
  };
  window.addEventListener('keydown', onKey);

  return () => {
    disposed = true;
    window.clearTimeout(winTimer);
    window.clearTimeout(toastTimer);
    window.clearTimeout(hintTimer);
    boardEl.removeEventListener('pointerdown', onPointerDown);
    root.removeEventListener('click', onClick);
    window.removeEventListener('keydown', onKey);
  };
}
