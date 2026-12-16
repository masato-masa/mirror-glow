// 動きの点検用（URL に ?test を付けたときだけ）: f = 止める／動かす、. = 止めたまま 1 コマ（1/60 秒）進める、
// s = ふつう → 1/4 のスロー → 1/10 → ふつう。CSS のアニメーションと光の動き（Web Animations）に効く。
// 光を引き直したあとクリアのカードが出るまでの待ち（setTimeout）は止まらない。
/** ?test のときだけキーを付ける */
export function installTestKeys(): void {
  if (!new URLSearchParams(location.search).has('test')) return;
  let frozen = false;
  const rates = [1, 0.25, 0.1];
  let ri = 0;
  const badge = document.createElement('div');
  badge.className = 'test-badge';
  document.body.append(badge);
  const show = (): void => {
    badge.textContent = `テスト ${frozen ? '止' : '動'} ×${rates[ri]}`;
  };
  show();
  const tick = (): void => {
    for (const a of document.getAnimations()) {
      if (a.playbackRate !== rates[ri]) a.playbackRate = rates[ri]!;
      if (frozen && a.playState === 'running') a.pause();
      if (!frozen && a.playState === 'paused') a.play();
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'f') frozen = !frozen;
    else if (ev.key === 's') ri = (ri + 1) % rates.length;
    else if (ev.key === '.' && frozen) {
      for (const a of document.getAnimations()) {
        a.pause();
        a.currentTime = (Number(a.currentTime) || 0) + (1000 / 60) * rates[ri]!;
      }
    } else return;
    show();
  });
}
