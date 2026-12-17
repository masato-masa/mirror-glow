import gemOn from '../../assets/gem-on.png';
import lamp from '../../assets/lamp.png';
import mirror from '../../assets/mirror.png';
import { ALL_LEVELS, PLACE_LEVELS } from '../../levels.ts';
import { iconGear, iconHelp } from '../icons.ts';
import { openDevSheet, openHelpSheet, openSettingsSheet } from '../sheets.ts';
import { preloadSprites } from '../sprites.ts';
import type { Deps } from '../types.ts';

/** ホームの絵。盤と同じ部品（ChatGPT 製）で、ランプ → 鏡で曲がる → ほし の光の道を見せる。 */
const BEAM = '18,70 66,70 66,28';
const art = (): string => `
<div class="home-hero" aria-hidden="true">
  <svg class="hero-beams" viewBox="0 0 100 100" preserveAspectRatio="none">
    <polyline class="glow" points="${BEAM}" vector-effect="non-scaling-stroke"/>
    <polyline class="core" points="${BEAM}" vector-effect="non-scaling-stroke"/>
    <polyline class="flow" points="${BEAM}" vector-effect="non-scaling-stroke"/>
  </svg>
  <img class="hero-lamp" src="${lamp}" alt="" />
  <img class="hero-mirror" src="${mirror}" alt="" />
  <img class="hero-gem" src="${gemOn}" alt="" />
</div>`;

export function renderHome(root: HTMLElement, deps: Deps): () => void {
  const { store } = deps;
  const draw = (): void => {
    const total = store.total();
    root.innerHTML = `
      <div class="app app-home home-screen">
        <div class="home-top">
          <button class="icon-btn help-btn" type="button" aria-label="遊び方">${iconHelp()}</button>
          <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
        </div>
        <div class="home">
          <div class="home-art">${art()}</div>
          <h1 class="home-title">かがみのひかり</h1>
          <div class="home-buttons">
            <button class="home-btn primary resume-btn" type="button">${total > 0 ? '続きから' : '始める'}</button>
            <button class="home-btn select-btn" type="button">ステージを選ぶ</button>
            ${PLACE_LEVELS.length ? '<button class="home-btn try-btn" type="button">ためし：鏡を置く</button>' : ''}
          </div>
          <p class="home-progress">★ ${total} / ${ALL_LEVELS.length * 3}</p>
        </div>
        <button class="dev-pill" type="button">テスト用</button>
      </div>`;
  };
  draw();
  preloadSprites();
  const sheets: (() => void)[] = [];
  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    if (t.closest('.resume-btn')) deps.go({ screen: 'play', levelId: store.firstUncleared() });
    else if (t.closest('.select-btn')) deps.go({ screen: 'select' });
    else if (t.closest('.try-btn')) deps.go({ screen: 'play', levelId: PLACE_LEVELS[0]!.id });
    else if (t.closest('.help-btn')) sheets.push(openHelpSheet());
    else if (t.closest('.settings-btn')) sheets.push(openSettingsSheet());
    else if (t.closest('.dev-pill')) sheets.push(openDevSheet(store, draw));
  };
  root.addEventListener('click', onClick);
  return () => {
    root.removeEventListener('click', onClick);
    sheets.forEach((close) => close());
  };
}
