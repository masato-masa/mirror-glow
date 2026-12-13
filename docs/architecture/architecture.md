# かがみのひかり — Master Architecture（逆起こし）

## Document Status

- Version: 1（コードから逆に書いたもの。commit `64924c6` 時点）
- Last Updated: 2026-12-13
- Engine: Web（DOM＋CSS、ライブラリなし）／ Vite 7.3.8 ／ TypeScript 5.9.3（strict）
- GDDs Covered: `design/gdd/light-and-mirrors.md`・`progression-and-stars.md`・`systems-index.md`
- ADRs Referenced: なし（ADR は 1 本もない）
- 書いた役割: lead-programmer（create-architecture を逆起こしで短く。TD・LP のサインオフは autonomous のため省略）

## Engine Knowledge Gap Summary

- 使っている API は素の DOM・SVG・CSS（`:has()`・`100dvh`・`aspect-ratio`・`clip-path`）・Web Audio・Pointer Events・localStorage だけ。
  どれも 2023 年以前から主要ブラウザで使える。知識の切れ目による危険は **LOW**。
- `:has()` は Safari 15.4+／Chrome 105+。これより古い Android の WebView では空きマスの見た目だけが崩れる（遊びは壊れない）。
- iOS Safari の AudioContext の解錠（`pointerdown` で鳴るか）と `interrupted` 状態は **実機で未確認**。

## System Layer Map

| 層 | 中身 | ファイル |
|---|---|---|
| Foundation | 盤の文字列 → 盤、光の追跡、クリア判定（純粋な計算。DOM なし） | `src/engine.ts` |
| Core | 全探索ソルバー（par・解の数）、ヒント（`nextTap`） | `src/solver.ts` |
| Core | 面データ（10 ワールド×4 面＋置く型 1 面）、★ の式 | `src/levels.json`・`src/place-levels.json`・`src/levels.ts` |
| Feature | 進行の記録（★最大・タップ最少・解放）、効果音の入切 | `src/ui/storage.ts` |
| Presentation | 画面遷移（hash）、ホーム・選択・盤の画面、シート、効果音、絵 | `src/main.ts`・`src/ui/**`・`src/styles/**` |
| Tools | 面の生成・検証・公開・絵の切り出し（Node で直接 .ts を実行） | `scripts/*` |

依存の向きは下から上だけ（engine は何も import しない）。循環なし。

## Module Ownership

| 状態 | 持ち主 | 書く所 | 読む所 |
|---|---|---|---|
| 盤（`Board`） | `engine.parseRows` | 面を開くとき 1 回 | engine・solver・game |
| 鏡の向き `mask`、履歴、タップ数、`cleared` | `renderGame` の閉包（画面ごとに作り直し） | `flip`・`undo`・`reset` | `render` |
| 置く型の `placed`・`phist` | 同上 | `placeTap`・`undo`・`reset` | `traceBoard`・`render` |
| 進行（`mirrorglow:v1`） | `Progress`（`main.ts` で 1 つ作って `Deps` で渡す） | `record`・`unlockAll`・`clear` | home・select・game |
| 効果音の入切（`mirrorglow:sfx`） | `sfx.ts` のモジュール変数＋`settings` | 設定シート | `sfx.*` |
| 今の画面 | `location.hash`（`Router`） | `Router.go`・ブラウザの戻る | `main.ts` |
| シート（遊び方・設定・テスト・ステージ選択） | `document.body` に足した要素 | `openSheet`・`openStageSheet` | 自分で閉じる（※画面の片付けに入っていない → code-review B2） |

## Data Flow

1. 起動: `main.ts` が `Progress` を読み、`Router.start()` → `hashchange` ごとに前の画面の片付け関数を呼んで、次の画面を `#app` に描く。
2. 盤: 指を置く（`pointerdown`）→ `flip(cell)` → `mask ^= bit`・履歴に積む・`taps++` → `render(true)`。
   `render` は `trace(board, mask)` を 1 回呼び、SVG の光を作り直し、鏡・星の class を合わせる。
3. クリア: `render` が「星が全部ついた」を見つけると `cleared = true`、0.95 秒後に `showClear()` → **ここで初めて** `store.record()`。
4. ヒント: `nextTap(board, mask)` が 2^m（m ≤ 7）を全部調べ、今から一番近い解への 1 手を返す。押した後の光を点線で見せる。
5. 保存: `Progress.record` → `localStorage`（使えない環境ではメモリ）。読むのは起動時だけ。

## API Boundaries

- `engine.ts`: `parseRows(rows) → Board`、`trace(board, mask) → Trace`、`isClear`、`isSlash`。DOM に触らない。テストと生成スクリプトの共通の土台。
- `solver.ts`: `solve(board) → Solution`、`nextTap(board, mask) → 鏡の番号 | null`。
- `levels.ts`: `getLevel`・`nextLevelId`・`starsFor(taps, par)`。
- 画面: `render*(root, …, deps) → 片付け関数`。`Deps = { store, go }`。片付け関数は「タイマー・リスナーを外す」約束。
- `shared/` の 2 本（`stage-list.ts`・`tool-icons.ts`）は shared-ui の写しで直接編集しない。

## ADR Audit

ADR なし。`docs/architecture/tr-registry.yaml` も空。小さなゲームなので重い ADR は要らないが、下の 3 つは他の作業を縛るので短く残す価値がある。

## Required ADRs（短いもので足りる）

1. **画面の寿命**: 画面は片付け関数を返し、その画面が開いたタイマー・リスナー・**body に足したシート**を全部外す（今はシートが漏れている）。
2. **進行の保存**: キー `mirrorglow:v1` の形、記録するのは「クリアした瞬間」であること、版を上げるときの移し方。
3. **光の描画**: SVG 3 層（にじみ・芯・流れ）と、止まっている間の描き直しの予算（今は常に毎フレーム描き直している → code-review P1）。

## Architecture Principles

1. 規則の計算は `engine.ts` だけが持ち、画面・ソルバー・テスト・生成が同じ関数を使う（見た目と検証がずれない）。
2. 面は全探索で検証できる大きさに保つ（鏡 ≤ 12、今は最大 7）。`npm test` が par・最少解 1 通りを毎回確かめる。
3. 画面は作り直し式（innerHTML）で、状態は画面の閉包に閉じる。共有の状態は `Progress` と `location.hash` だけ。
4. 絵は ChatGPT 製の PNG、音は WebAudio の合成。コードで絵を描かない（持ち主の決まり）。
5. ニャンドク／shared-ui と同じ画面の作りに合わせる。

## Open Questions

- 鏡を置く型（`hand`）を本編に入れるか。入れるなら `game.ts` から分けたほうがよい（今は 1 つの関数に 2 つの遊びが混ざっている）。
- 面の途中の状態を保存するか（今は再読み込みで最初から）。
- ★ と「戻す」の数え方（`design/gdd/progression-and-stars.md` 参照）— 持ち主が決める。
