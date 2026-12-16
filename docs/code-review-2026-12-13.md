# Code Review: src/ 全体（かがみのひかり）2026-12-13

- 役割: lead-programmer（Web の Primary）＋ qa-lead ＋ performance-analyst
- 対象: `src/**`、`scripts/audit.ts`・`scripts/deploy-pages.mjs`、`index.html`、`vite.config.ts`、`package.json`
- 確かめ方: 読んだうえで、主なものは headless Chromium で再現（`production/qa/smoke-2026-12-13.md`）。下の指摘はすべて **VERIFIED**（自分で再現・確認）か、そう書いていないものは「要実機確認」。

### Engine Specialist Findings: ISSUES FOUND
Web の Primary は lead-programmer（＝この review 自身）。別の文脈の helper はこの環境では起動できないので、lens-engine.md の観点を自分で当てた。
- 毎フレームの処理: ゲームループは無い（イベント駆動）。JS の per-frame 割り当ては無い。ただし CSS／SVG の無限アニメーションで、止まっている間も毎フレーム Style＋Layout＋Paint が走る（P1）。
- 寿命: 画面の片付け関数はタイマー 3 つとリスナー 3 つを外している（良い）。**body に足したシートは外していない**（B2）。
- イベント: 盤の `pointerdown` がボタンの種類を見ていない（B4）。

### Testability: N/A — ストーリーが無い
テストの継ぎ目は良い: `engine`・`solver` は DOM なしで呼べ、`Progress` は `Deps` で渡る。`Progress` は `localStorage` を直接使うので Node ではテストしにくい（`kv` を差し込めると良い）。

### ADR Compliance: NO ADRS FOUND

### Standards Compliance: 3/6
- ✗ 公開関数のドキュメント: `renderGame`・`renderHome`・`renderSelect`・`Progress` の各メソッド・`sfx.undo` などに無い。
- ✗ 1 関数 40 行以内: `renderGame` が 400 行の閉包（`render` だけで 75 行）。置く型と通常型が 1 つに混ざる。
- ✓ 依存の注入（`Deps`）。`sfx` はモジュールの単体だがゲームの状態ではない。
- △ 設定値のデータ化: 面は JSON。演出の時間（950/520/3500/1800 ms）は直書き（このゲームの規模なら許容）。
- ✓ インターフェース（`Deps`・`Board`・`Trace`）。
- ✗ 循環的複雑度: `render` と `onClick` が 10 を超える。

### Architecture: MINOR ISSUES
依存の向きは正しく循環なし。規則の計算は engine だけが持つ（良い）。画面の寿命の約束（片付け関数）がシートに及んでいない。置く型が `game.ts` に `if (hand)` で散らばっている。

### SOLID: ISSUES FOUND
`renderGame` が 2 つの遊び・描画・入力・音・記録を全部持つ（単一責任）。

### Game-Specific Concerns（下の「バグ」「性能」）

### Positive Observations
- engine が純粋関数で、画面・ソルバー・テスト・生成が同じ `trace` を使う。`npm test` が全面の par・最少解 1 通り・再生を毎回確かめる。
- 画面ごとの片付け関数でタイマー・リスナーを外している。`disposed` で遅れた `showClear` を止めている。
- 保存できない環境でメモリに逃がす。
- クリア後・カード表示中の入力を `cleared`・`msg.hidden` で止めている（連打で記録が狂わない）。
- ヒントが「今の状態から一番近い解」なので、途中から押しても最短で導く（全面で確認）。

---

## バグ（重い順）

### B1【高】クリアの記録が、0.95 秒以内に画面を離れると消える — VERIFIED
- 再現: 1-1 で鏡（マス 30）を押す → 0.2 秒後にヘッダーの戻る（またはブラウザ／Android の戻る、またはやり直し）→ `localStorage['mirrorglow:v1']` が null、次の面も解放されない。
- 原因: 記録は `showClear()` の中（`src/ui/screens/game.ts:262-263`）。`showClear` は `render` が 0.95 秒後に予約（`:239-243`）。片付け（`:434-436`）とやり直し（`:340-341`）がこのタイマーを消す。
- 直し方: クリアを見つけた所（`:239-241`、`cleared = true` の直後）で `if (!hand) deps.store.record(level.id, starsFor(taps, level.par), taps)` を呼び、`showClear` からは記録を外して表示だけにする。

### B2【中】遊び方・設定（・テスト用）のシートが画面遷移で残る — VERIFIED
- 再現: 面で ？ を押す → ブラウザの戻る（Android の戻るボタン）→ 選択シートの後ろに遊び方が残り、閉じてもホームに残る。document の keydown リスナーも残る。
- 原因: `src/ui/sheets.ts:5-23` の `openSheet` は閉じる関数を外に返さず、`game.ts:434-442`・`home.ts:337` の片付けに入っていない。
- 直し方: `openSheet`（と `openHelpSheet`・`openSettingsSheet`・`openDevSheet`）が `close` を返す。画面側で開いているシートを持ち、片付けで閉じる。簡単な代わり: `main.ts:16` の `cleanup?.()` の直後に `document.querySelectorAll('body > .overlay').forEach(o => o.remove())`（ただし keydown リスナーは残るので前者が正）。

### B3【低】シートを開いたまま盤のキー操作が効く — VERIFIED
- 再現: 面で遊び方を開き Backspace（または z）→ 後ろの盤で「戻す」が走る。
- 原因: `game.ts:423-432` が window で常に受ける。
- 直し方: `onKey` の先頭で `if (document.querySelector('body > .overlay')) return;`。

### B4【低】マウスの右クリック・中クリックでも鏡が回る — VERIFIED
- 再現: パソコンで鏡を右クリック → タップ 1 になる（右クリックメニューも出る）。
- 原因: `game.ts:402-407` が `ev.button` を見ていない。
- 直し方: `if (ev.button !== 0) return;`（タッチ・ペンの主接触は 0）。

### B5【低】ヘッダーの戻る・次へ・選択シートの「とじる」が履歴を積む — VERIFIED
- 再現: ホーム → 続きから → 戻る → 面を選ぶ → 戻る で `history.length` 6。ここでブラウザ／Android の戻る → さっき離れた面に戻ってしまう。
- 原因: `game.ts:412・418・420`、`select.ts:12` が `Router.go`（`router.ts:48-52`、`location.hash =`）で毎回 push。
- 直し方: `Router` に `replace(r)`（`location.replace('#…')`）を足し、戻る・とじる・次へで使う。もしくは「前の画面が選択なら `history.back()`」。

### B6【低・needs owner】鍵のかかった面を URL で直接遊べる — VERIFIED
- 再現: 新しい端末で `#/play/10-4` → 遊べてクリアも記録される。その後の選択シートは `isUnlocked` が前の面のクリアを見るので、クリアした面が出ず、その次の面だけ出る。
- 原因: `game.ts:40-46` が `isUnlocked` を見ない。`storage.ts:55-59`。
- 直し方（案）: 鍵の面はホームへ戻す。ただし公開ページの共有リンクの扱いなので持ち主に確認。

### B7【低】UI の文言が CLAUDE.md の決まり（漢字まじり）に合っていない — VERIFIED
- `game.ts:147` 「ステージせんたく」→「ステージを選ぶ」（ホームと同じ）か「ステージ選択」。置く型では行き先がホームなのに「ステージせんたく」。
- `game.ts:258` 「鏡を N 枚おいて、ほしを全部ともそう」→「鏡を N 枚置いて、星を全部ともそう」。
- `game.ts:118` aria-label「遊びかた」とシート見出し「遊び方」の不一致。

### B8【低】複数のタブで記録を上書きしあう
- 原因: `Progress` は起動時に 1 回読むだけで、`save()` は自分のメモリを丸ごと書く（`storage.ts:43-45`）。2 つのタブで別の面をクリアすると、後で書いた方だけが残る。
- 直し方: `record` の前に `kv.get(KEY)` を読み直して合わせる、または `window` の `storage` イベントで `data` を更新。

### 要実機確認
- iOS Safari で最初のタップに音が出るか（`pointerdown` で `AudioContext` を作る、`sfx.ts:181-201`）。裏から戻ったとき iOS は `interrupted` 状態になるが、`resume` は `suspended` だけ見ている（`:196`）。直すなら `if (ctx.state !== 'running') void ctx.resume();`。

---

## 性能（perf-profile）

予算（`performance.*`）は `project.yaml` に無い → **予算に対する判定は NOT ASSESSED**。測った値だけ書く（headless Chromium、DPR 3、ステージ 40）。

| 項目 | 予算 | 測定 | 判定 |
|---|---|---|---|
| 1 タップの処理 | 未設定 | 0.7 ms（JS）、Layout 4・Style 6 | NOT ASSESSED（十分軽い） |
| ヒント | 未設定 | 6.7 ms（2^7 を全探索） | NOT ASSESSED（十分軽い） |
| 止まっている間 | 未設定 | 3 秒で Layout 97・Style 97、2 秒で Paint 56・Raster 330・Commit 25 ms | NOT ASSESSED（下の P1） |
| 最初の読み込み | 未設定 | 215 KB（PNG 161 KB） | NOT ASSESSED（下の P2） |

### P1【中】止まっている間も毎フレーム描き直している
- `game.css:510-517` の光の流れ（`stroke-dashoffset` の無限アニメ）、`:419-422` ランプの矢じり（`filter: drop-shadow` 付きの要素の opacity）、`:539-546` 火花、ヒント・1-1 の脈。SVG の中に `filter: blur()` の層（`:500-505`）があり、流れが動くたびに同じ SVG ごと描き直す。
- reduced-motion にすると 2 秒で Layout 1 回に落ちるので、原因はこのアニメ群。スマホの電池・発熱に効く。
- 直し方（見た目を変えない順）: ①にじみ（glow）を別の `<svg>` に分け、流れ（flow）だけの軽い SVG を上に重ねる（blur の再描画を止める）②矢じりは filter を外し、光らせる絵を別要素にして opacity だけ動かす（`will-change: opacity`）③（見た目が少し変わる）流れはタップ後の数秒だけ。③は art-director／持ち主の判断。

### P2【低】絵の PNG が 1 枚 37〜44 KB（160×160）
- 4 枚で 161 KB、最初の読み込みの 75%。sharp（devDependency にある）で試算: パレット PNG で 10〜13 KB、WebP（q90）で 7 KB、WebP ロスレスで 21〜25 KB。
- 直し方: `scripts/build-art.mjs` の書き出しをパレット PNG（見た目の差はほぼ無い）かロスレス WebP に。絵の見た目が変わるかは並べて確認。`src/assets/crystal.png` はどこからも使われていない（2026-12-05 にクリスタル廃止）ので消してよい。

### P3【低】タップごとに光の SVG を丸ごと作り直す
- `game.ts:192` の `beamsEl.innerHTML = svg`。変わっていない光の「流れ」アニメも最初からになり、粒が一瞬跳ぶ。`render` の中で星ごとに `offsetWidth` を読む（`:227`）ので強制レイアウトが星の数だけ起きる（今は 1〜2 回で問題なし）。
- 直し方: 光ごとの `<g>` を持っておき、`prevPaths[k] !== attr` の光だけ差し替える。

---

## そのほか（コード・道具）

- I1 `scripts/deploy-pages.mjs:71-72` は build だけで `npm test` を回さない。CLAUDE.md の「test と build を通す」を公開の前に強制するなら `runNpm(['test'])` を先に。コミットの sha は作業ツリーが汚れていても HEAD を名乗る（`:112`）。
- I2 面の途中の状態は保存しない（再読み込みで最初から）。`sessionStorage` に `mask`・履歴を置けば戻せる。仕様の判断なので任意。
- I3 `game.ts:386` 「ここからは難しそう」は届かない分岐（鏡は全部いつでも反転できるので解は常にある）。害は無い。
- I4 `game.ts:88` の `void k` など使っていない変数。

## needs owner（規則・面・★ に触れる）

- ★: 戻すでタップが減るので、試して戻せば必ず ★3。逆に 1 回まちがえて押し直すと +2 で ★1 になり ★2 がほぼ出ない（`design/gdd/progression-and-stars.md` に詳しい）。
- 鍵の面への直接リンク（B6）。
- ホームの「テスト用」ボタンが公開ページに出ている（全開放・記録消去ができる）。ニャンドクに合わせた意図なら残す。

## Required Changes
B1、B2。

## Suggestions
B3〜B8、P1〜P3、I1〜I4。

### Verdict: CHANGES REQUIRED
