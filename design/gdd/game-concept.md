# Game Concept: かがみのひかり

> **Reverse-documented from implementation** — `/reverse-document concept` 相当で
> `src/`・`README.md`・`docs/gamestudio/brushup.md` から 2026-12-13 に書いた（commit `64924c6`）。
> コードが「何をするか」の記録。`INTENT UNKNOWN` と書いた所は推測で、持ち主の確認はまだ。
> この文書とコードが食い違うとき、この文書を要件とみなさない。

**Status**: Reverse-Documented ・ **Stage**: Polish ・ **Engine**: Web（DOM＋CSS、TypeScript、Vite 7）
**公開**: https://masato-masa.github.io/mirror-glow/

## Elevator Pitch

鏡をタップしてひっくり返し（／⇄＼）、ランプの光をすべての星へ同時に届ける、6×7 マスの小さな一筆パズル。
最短手数（par）で解くと ★3。

## Core Identity

| 項目 | 内容 |
|---|---|
| ジャンル | 論理パズル（光の反射・トグル） |
| 対象 | スマホのすき間時間に 1 面 30 秒〜数分で遊ぶ人 |
| 操作 | 盤のマスをタップするだけ（戻す・やり直し・ヒント） |
| 面数 | 10 ワールド × 4 面 = 40 面（＋試作の「鏡を置く」1 面） |
| 収益 | なし（趣味・GitHub Pages） |

## Core Fantasy

暗い部屋で鏡を一枚返すと、光の道がすっと引き直され、星がともる。
「この一枚が両方の光の決め手だった」と読み切る快感。`[inferred — confirm]`

## Unique Hook

光は枝分かれせず、光 1 本に星 1 つ。光が 2 本の面では **1 枚の鏡を 2 本の光が取り合う**
（片方に合わせるともう片方が外れる）。鏡を増やさず、小さい盤の「読み」で難しくする。

## Player Experience Analysis (MDA)

- **Aesthetics**: 挑戦（読み切る）、発見（共有の鏡に気づく）、静けさ（夜の部屋・ガラスの音）。
- **Dynamics**: 光をたどる → 共有の鏡を探す → どちらの光に合わせるか決める → 手数を数える。
- **Mechanics**: 鏡のトグル、直進・90 度反射、星で停止、最短手数と ★、無料ヒント、戻す。

## Player Motivation Profile

- 有能感（最少の解が 1 通りに作られているので「正解した」とはっきり分かる）。
- 自律性は低め（解は 1 つ）。関係性なし。
- Bartle: Achiever（★3 集め）寄り。
- Flow: 面は par 2〜6 の小さな盤。行き詰まりはヒント（何度でも、★ に影響しない）で外す。

## Core Loop

- **30 秒**: 光の道を見る → 鏡を 1 枚タップ → 光が引き直される → 星の点灯を見る。
- **5〜15 分**: 1 ワールド 4 面。★3 を取り直す。
- **長期**: 40 面・★120。

## Game Pillars（brushup.md の柱を採用）

1. **光の道が一目で読める** — 盤を見れば、どの光がどこへ向かうか迷わない。
2. **一手ごとの手応え** — タップすると何が変わったかが目と耳で分かる。
3. **静かな夜の美しさ** — 画面全体が夜の部屋。

### Anti-Pillars

- 鏡の枚数や盤の広さで難しくしない（README）。
- 時間制限・ライフ・課金はない。`[inferred — confirm]`
- コードで描いた絵の素材は使わない（CLAUDE.md）。

## Target Player Profile

ニャンドクなど持ち主の他のパズルを遊ぶ人。ルール説明を読まずに始める人が多い前提。`[inferred — confirm]`

## Technical Considerations

- 盤は DOM のマス＋SVG の光。ソルバーは 2^鏡 の総当たり（鏡 ≤ 12）。
- 進み具合は localStorage（`mirrorglow:v1`）。
- 画面の作り（ホーム・ステージ選択のポップアップ）はニャンドク／shared-ui と同じ。

## Risks and Open Questions

- **Design**: 説明が「遊び方」の 1 文だけで、光 2 本・固定の鏡・★ の意味を遊びの中で教えていない（design-review 参照）。
- **Design**: ★2 がほぼ取れない（偶奇の問題。balance-check 参照）。
- **Open**: ふたごランプ（H/I）はエンジンにあるが、どの面にも出てこない。出す予定か？ `INTENT UNKNOWN`
- **Open**: 「鏡を置く」型（P-1）を本編に入れるか？ `INTENT UNKNOWN`

## MVP Definition

公開済み。今は Polish 段階（新規の規則・面は持ち主の判断が要る）。

## Next Steps

`design/gdd/design-review-2026-12-13.md` の改善リストを持ち主に見せ、規則・面・par・★ に触れる項目は可否を聞く。
