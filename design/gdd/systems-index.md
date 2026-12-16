# Systems Index: かがみのひかり

> **Reverse-documented from implementation**（2026-12-13、commit `64924c6`）。既存のコードから系を洗い出したもの。

## Overview

小さなパズルなので系は少ない。中心は「光と鏡」の計算（`src/engine.ts`）で、面データ・ソルバー・進行（★・解放）・
盤の画面がそれを使う。

## Systems Enumeration

| # | 系 | 層 | 実装 | GDD | 状態 |
|---|---|---|---|---|---|
| 1 | 光と鏡（盤・光の追跡・クリア判定） | Foundation | `src/engine.ts` | `light-and-mirrors.md` | Reverse-Documented / Needs Revision（説明面） |
| 2 | ソルバー・ヒント | Core | `src/solver.ts` | `light-and-mirrors.md` §3 に同居 | Reverse-Documented |
| 3 | 面データ（10 ワールド × 4 面） | Core | `src/levels.json`・`src/levels.ts`・`scripts/craft.ts`・`scripts/audit.ts` | `progression-and-stars.md` | Reverse-Documented |
| 4 | 進行・★・解放・記録 | Feature | `src/levels.ts`（`starsFor`）・`src/ui/storage.ts` | `progression-and-stars.md` | Reverse-Documented / Needs Revision（★2） |
| 5 | 盤の画面（操作・光の描画・演出・クリアカード） | Presentation | `src/ui/screens/game.ts`・`src/styles/game.css` | `light-and-mirrors.md` §UI | Reverse-Documented |
| 6 | ホーム・ステージ選択・遊び方・設定 | Presentation | `src/ui/screens/home.ts`・`select.ts`・`src/ui/sheets.ts`・`src/ui/shared/` | なし（shared-ui の写し） | 対象外（ニャンドクに合わせる） |
| 7 | 効果音 | Presentation | `src/ui/sfx.ts` | なし | 未文書化 |
| 8 | 鏡を置く型（試作） | Feature（試作） | `game.ts` の `hand`・`src/place-levels.json`・`scripts/craft-place.ts` | なし | 試作。本編に入れるか未定 |

## Dependency Map

- Foundation: 光と鏡
- Core: ソルバー（← 光と鏡）、面データ（← 光と鏡・ソルバー）
- Feature: 進行・★（← 面データ）、鏡を置く型（← 光と鏡）
- Presentation: 盤の画面（← 全部）、ホーム／選択（← 進行）

## Circular Dependencies

なし。

## High-Risk Systems

- **進行・★**: ★2 が偶奇のせいでほぼ出ない（`design-review-2026-12-13.md`）。変えるなら持ち主の判断。
- **教え方**: どの系にも「初めて出てきた部品を教える」仕組みがない。

## Progress Tracker

| 系 | GDD | Review |
|---|---|---|
| 光と鏡 | ✓ | NEEDS REVISION（2026-12-13） |
| 進行・★ | ✓ | NEEDS REVISION（2026-12-13） |
| 効果音・ホーム | — | — |

## Next Steps

1. 持ち主に改善リストを見せる（規則・面・par・★ に触れる項目は「要確認」）。
2. 教え方（初回の案内）を盤の画面の仕様として足す。
