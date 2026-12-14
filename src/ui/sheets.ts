// 遊びかた・設定・開発者メニュー。素の DOM で、開くときに作って body に足し、閉じるときに外す。
import { isOn, setOn, sfx } from './sfx.ts';
import type { Progress } from './storage.ts';

/** シートを開く。返り値の関数で閉じる（画面を離れるときに呼ぶと、シートが残らない）。 */
function openSheet(body: string, wire?: (root: HTMLElement, close: () => void) => void): () => void {
  const opener = document.activeElement as HTMLElement | null;
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${body}</div>`;
  document.body.appendChild(overlay);
  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    overlay.remove();
    document.removeEventListener('keydown', onKey);
    if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
  };
  const onKey = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') close();
  };
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    if (t === overlay || t.closest('.sheet-close')) close();
  });
  wire?.(overlay, close);
  const title = overlay.querySelector<HTMLElement>('.sheet-title');
  if (title) {
    title.id = `sheet-title-${Date.now()}`;
    overlay.querySelector('.sheet')!.setAttribute('aria-labelledby', title.id);
  }
  overlay.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  return close;
}

export function openHelpSheet(): () => void {
  return openSheet(
    `<h2 class="sheet-title">遊び方</h2>
     <ul class="help-list">
       <li>鏡をタップすると向きが変わります（／ と ＼）。</li>
       <li>光は鏡で直角に曲がり、星に当たるとそこで止まります。光は分かれません。</li>
       <li>ランプが二つ以上の面や、光を 2 本出すふたごランプの面は、全部の光を同時に星へ届けるとクリアです。</li>
       <li>くすんだ鏡（鋲の付いた鏡）は動かせません。</li>
       <li>赤い光は赤い星、青い光は青い星だけをともします。紫の星は赤と青の両方の光が要ります。</li>
       <li>最短のタップ数でクリアすると ★3。戻すとタップ数も戻ります。ヒントは何度使っても大丈夫です。</li>
     </ul>
     <button class="sheet-btn sheet-close" type="button">閉じる</button>`,
  );
}

export function openSettingsSheet(): () => void {
  return openSheet(
    `<h2 class="sheet-title">設定</h2>
     <div class="sheet-row static">
       <span>効果音</span>
       <button class="switch mute-toggle" type="button" role="switch" aria-checked="${isOn()}" aria-label="効果音の入切"></button>
     </div>
     <button class="sheet-btn sheet-close" type="button">閉じる</button>`,
    (root) => {
      const t = root.querySelector<HTMLButtonElement>('.mute-toggle')!;
      t.addEventListener('click', () => {
        const next = !isOn();
        setOn(next);
        t.setAttribute('aria-checked', String(next));
        if (next) sfx.flip();
      });
    },
  );
}

export function openDevSheet(store: Progress, refresh: () => void): () => void {
  return openSheet(
    `<h2 class="sheet-title">テストツール</h2>
     <p class="dev-note">本番では使わない、動作確認用のボタンです。</p>
     <button class="sheet-row unlock-all" type="button">全ステージ開放</button>
     <button class="sheet-row danger clear-all" type="button">記録を全部消す</button>
     <p class="dev-status"></p>
     <button class="sheet-link sheet-close" type="button">閉じる</button>`,
    (root) => {
      const status = root.querySelector<HTMLElement>('.dev-status')!;
      root.querySelector('.unlock-all')!.addEventListener('click', () => {
        store.unlockAll();
        status.textContent = '全ステージを開放しました。';
        refresh();
      });
      root.querySelector('.clear-all')!.addEventListener('click', () => {
        if (!window.confirm('記録を全部消しますか？')) return;
        store.clear();
        status.textContent = '記録を消しました。';
        refresh();
      });
    },
  );
}
