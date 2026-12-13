# Asset Audit Report -- all -- 2026-12-13

> /asset-audit の手順どおり。基準は design/art/art-bible.md §8。Web 版なので素材の置き場は skill の表（Godot/Unity/Unreal）に無い。Vite が配る `src/assets/` と `public/` を対象にし、コードの根は `src/`（code-root-resolution の Web 行）。
> 末尾に /team-polish の Phase 4（音）の所見を足した。

## 入力

| 入力 | 状態 |
|---|---|
| 美術の基準（art-bible §8：大きさの目安・名前の決まり・形式） | FOUND（本日作成。性能予算は project.yaml に無く、§8 の暫定の目安を使用） |
| 素材ファイル | FOUND（PNG 11 個＋manifest） |
| コード（参照の検索先 `src/`、`index.html`、`public/manifest.webmanifest`） | FOUND |
| 音声ファイル | ABSENT（音はすべてコードで合成。音声ファイルの検査は対象なし） |

## Summary
- **Total assets scanned**: 12（src/assets 6、public 6）
- **Naming violations**: 0（art-bible §8 の決まり＝小文字・ハイフン。Godot 流の命名は Web では使わないと §8 で明記）
- **Size violations**: 7
- **Format violations**: 0
- **Orphaned assets**: 1
- **Missing assets**: 0
- **Sections not assessed**: 音声ファイル（ファイルが無い）／転送・描画の実測（性能予算が未設定、プロファイラ計測なし）

## Naming Violations
| File | Expected Pattern | Issue |
|------|-----------------|-------|
| — | 小文字・ハイフン（§8） | なし |

## Size Violations
| File | Budget | Actual | Overage |
|------|--------|--------|---------|
| src/assets/lamp.png | 15 KB | 43,958 B | +28.6 KB |
| src/assets/wall.png | 15 KB | 42,155 B | +26.8 KB |
| src/assets/gem-off.png | 15 KB | 38,334 B | +23.0 KB |
| src/assets/gem-on.png | 15 KB | 38,159 B | +22.8 KB |
| src/assets/mirror.png | 15 KB | 36,764 B | +21.4 KB |
| public/icon-512.png | 60 KB | 160,840 B | +100.8 KB |
| public/icon-maskable-512.png | 60 KB | 99,193 B | +39.2 KB |

部品 5 枚の合計 199,370 B（目安 75 KB）。どれも 160×160 の RGBA を `compressionLevel: 9` だけで書き出しているのが原因（パレット化していない）。

## Format Violations
| File | Expected Format | Actual Format |
|------|----------------|---------------|
| — | 透過 PNG | すべて PNG RGBA 8bit。160px は 2 の累乗ではないが、DOM の `<img>` で表示するので GPU テクスチャの制約は当てはまらない（違反としない） |

## Orphaned Assets (no code references found)
| File | Last Modified | Size | Recommendation |
|------|-------------|------|---------------|
| src/assets/crystal.png | 2026-12-13（git 上は ML-9 で追加、2026-12-05 に規則から廃止） | 39,680 B | 消す（`git rm`）。`src/styles/game.css` の `.crystal { … }` と `scripts/build-art.mjs` の名前の並び（6 番目）も合わせて整理。build-art は 6 区画を切り出すので、名前を `_unused` にするか書き出しを飛ばす |

## Missing Assets (referenced but not found)
| Reference Location | Expected Path |
|-------------------|---------------|
| — | なし（sprites.ts・home.ts の import 5 件、index.html の 3 件、manifest の 3 件、すべて実在） |

## Recommendations
1. **部品 5 枚をパレット PNG にする**（同じ絵のまま）。今のファイルをその場で変換するなら
   `sharp(f).png({ palette: true, quality: 90, effort: 10, compressionLevel: 9 })`。実測 199 KB → 55 KB。
   次に絵を切り出し直しても戻らないよう、`scripts/build-art.mjs` の `.png({ compressionLevel: 9 })` も同じ指定にする。
   WebP（quality 90）ならさらに 36 KB まで下がるが、拡張子と import が変わるのでパレット PNG を先に推す。
2. **icon-512 と maskable をパレット化**（161 KB → 38 KB、99 KB → 26 KB）。icon-192・apple-touch も同時に（29→10 KB、27→9 KB）。
3. **crystal.png を消す**（上表）。
4. プレイ画面で初めて読む gem-off・wall を、ホーム表示中に先読みする（`new Image().src = …` を main.ts かホームで 1 回）。初回のプレイ画面で部品が遅れて出るのを防ぐ。

## Verdict: NON-COMPLIANT

サイズ超過 7 件（素材が足りない・壊れている件は無し）。上の 1・2 で全部解消する見込み（変換後の実測はすべて目安以内）。

---

## 音（/team-polish Phase 4 の観点、sound-designer）

音声ファイルは無く、`src/ui/sfx.ts` の合成音 6 種。持ち主の決まりで**今の音は作り替えない**。以下は鳴らす場面の抜けと、スマホで聞こえるかの調整だけ。

**イベントの抜け**
| 操作 | 今 | 所見 |
|---|---|---|
| 鏡を押す・置く | flip（ガラスのカチッ、高さ ±4% 揺らし） | 良い |
| 星がつく | star(n)（ペンタトニックで上がる） | 良い。調は C で clear と揃っている |
| 星が消える | lose（300→200 Hz） | スマホのスピーカーは 300 Hz 未満がほぼ出ない。聞こえにくい |
| 鏡でない所を押す | nope（170→130 Hz） | 同上。iPhone ではほぼ無音のはず（要実機確認） |
| 戻す | undo | 良い |
| やり直し | **無音** | 抜け。undo を流用すれば足りる |
| ヒント | **無音** | 抜け。押したのに盤だけ変わる |
| クリア | clear（和音の上昇＋余韻） | カードの★が 140ms おきに出るのに、音はカードが出る瞬間の 1 回だけ |
| シート・ステージ選択の開閉 | 無音 | shared の `openStageSheet` に `onTap` があるが渡していない。ニャンドク に合わせるならここ |

**ミックス**: 主音量 0.85＋コンプレッサー（-16 dB, 6:1）。star 0.13・clear 0.11 が大、flip 0.05 が小で、ごほうびが操作音より大きい順序は正しい。dB の実測はしていない（NOT ASSESSED）。

**環境音**: 足さない。§1「常時ループは足さない」と、持ち主の「音は今あるもの」に反する。

**iOS の注意（要実機確認）**: AudioContext を初めて作るのが `pointerdown` の中。iOS Safari では touchstart／pointerdown が音の解禁と見なされないことがあり、最初の数タップ（場合によっては全部）が無音になる恐れがある。`touchend`／`click` で一度 `ctx.resume()` する解禁処理を足すのが安全。
