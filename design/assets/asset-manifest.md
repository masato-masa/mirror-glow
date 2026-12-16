# 素材一覧（asset manifest）— かがみのひかり

> 2026-12-13 時点。大きさは `stat` / PNG の頭を読んだ実測。「パレット化後」は sharp の `png({ palette: true, quality: 90, effort: 10 })` で試した実測（見た目の差なし、160px を夜の地に重ねて拡大比較）。
> 決まりは design/art/art-bible.md §8（部品 1 枚 ≤ 15 KB・合計 ≤ 75 KB・アイコン 512px ≤ 60 KB。暫定の目安）。

## 盤の部品（src/assets/、ChatGPT 製 assets-src/parts3d.png から scripts/build-art.mjs で切り出し）

| ファイル | 寸法 | 大きさ | パレット化後 | 使う所 | 問題 |
|---|---|---|---|---|---|
| lamp.png | 160×160 RGBA | 43,958 B | 11,427 B | 盤のランプ（`sprites.ts`、色違いは CSS hue-rotate）／ホームの絵 | 目安 15 KB 超え（約 3 倍） |
| gem-off.png | 160×160 RGBA | 38,334 B | 10,803 B | 消えた星（`sprites.ts`）。点灯時に gem-on と差し替え（`game.ts`） | 目安超え。プレイ画面で初めて読む（ホームで先読みされない） |
| gem-on.png | 160×160 RGBA | 38,159 B | 10,390 B | ついた星（`game.ts`）／ホームの絵 | 目安超え |
| mirror.png | 160×160 RGBA | 36,764 B | 9,794 B | 押せる鏡・固定の鏡（＼は CSS の左右反転、固定は grayscale）／ホームの絵 | 目安超え |
| wall.png | 160×160 RGBA | 42,155 B | 12,165 B | 石（壁）（`sprites.ts`） | 目安超え。プレイ画面で初めて読む |
| crystal.png | 160×160 RGBA | 39,680 B | — | どこからも読まれていない（2026-12-05 クリスタル廃止）。`game.css` に `.crystal` の規則だけ残る | 使われていない素材。ビルドには入らない（Vite は import した物だけ出す）が、リポジトリに残っている |

合計（使用中の 5 枚）: **199,370 B → パレット化で 54,579 B（−73%）**。

## PWA・アイコン（public/、そのまま dist/ へ）

| ファイル | 寸法 | 大きさ | パレット化後 | 使う所 | 問題 |
|---|---|---|---|---|---|
| icon-512.png | 512×512 RGBA | 160,840 B | 38,437 B | manifest（any） | 目安 60 KB 超え。ホーム画面に追加するときだけ読まれる |
| icon-maskable-512.png | 512×512 RGBA | 99,193 B | 25,950 B | manifest（maskable） | 目安超え |
| icon-192.png | 192×192 RGBA | 29,483 B | 9,658 B | manifest | — |
| apple-touch-icon.png | 180×180 RGBA | 26,504 B | 8,690 B | index.html | 不透明（角まで #1d2146）。iOS 向けとして正しい |
| favicon.png | 64×64 RGBA | 4,199 B | — | index.html | — |
| manifest.webmanifest | — | 860 B | — | index.html | theme/background #15183a（夜空と一致） |

アイコンの絵は**古い版のランプ**（太い茶色の縁取り付き）で、いま盤で使っている縁取りなしの立体ランプと描き方が違う。またランプ 1 個だけで、鏡と光の遊びが伝わらない（→ 新しい絵が要る候補）。

## 音

音声ファイルは無い。効果音はすべて `src/ui/sfx.ts` が WebAudio で合成（三角波・正弦波・矩形波＋ローパス、コンプレッサー、主音量 0.85）。イベント: flip・star(n)・lose・nope・undo・clear。`?mute` で無音、設定で入切（localStorage）。

## コードで描いている装飾（素材ではない・CSS／SVG の効果）

光の 3 層（SVG polyline）、火花、ランプの矢じり（clip-path の三角）、押せる鏡の溝（linear-gradient）、空きマスの点、部品の足もとの影、固定の鏡の鋲、タップの輪、星の粒（clip-path の星）、夜空の小さな星、ホームの光。いずれも PNG の上に重ねる効果で、絵の素材の代わりではない（持ち主の決まりの範囲）。

## ビルド後（dist/assets、参考）

JS 30,040 B・CSS 22,756 B（gzip 前）。画像 5 枚 199,370 B が初回プレイ画面の転送量の大半。
