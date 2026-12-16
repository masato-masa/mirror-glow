# Accessibility Requirements — かがみのひかり

> **Status**: Committed（自動進行モードで決定。持ち主が変えてよい）
> **Author**: ux-designer ＋ accessibility-specialist（Claude）
> **Last Updated**: 2026-12-13
> **Accessibility Tier Target**: Basic（＋下の「上乗せ」）
> **Platform(s)**: Web（iOS Safari・Android Chrome・PC ブラウザ）
> **External Standards Targeted**: WCAG 2.1 AA（文字のコントラストと操作の当たり判定のみ。ズーム禁止は意図的な例外）／Apple・Google のタッチ目安 44px
> **Accessibility Consultant**: None engaged
> **Linked Documents**: `design/gdd/systems-index.md`, `design/ux/interaction-patterns.md`, `design/ux/screens.md`
> **Template**: Accessibility Requirements

---

## Accessibility Tier Definition

### This Project's Commitment

**Target Tier**: Basic

**Rationale**: 趣味の無料ブラウザパズルで、時間制限・音だけの合図・台詞がない。盤は 6×7 の静かな読み物なので、Basic の柱（読める文字、色だけに頼らない、点滅で危険がない）を満たせば大半の人が遊べる。Standard の入力の割り当て直し・字幕・文字サイズ変更は、タップ 1 種類・文字が少ないこの作りでは効果が小さい。持ち主の決まり（ニャンドク と同じ画面）を崩す大きな UI の作り直しはしない。

**Features explicitly in scope（Basic より上乗せ）**:
- 動きを減らす: `prefers-reduced-motion` で光の流れ・点滅・引き直し・シートの出入りを止める（実装済み）。
- キーボードだけで最後まで遊べる（押せる鏡に Tab ＋ Enter/スペース、`z`・Backspace で戻す。一部実装済み）。
- 盤の部品の読み上げ名（鏡の向き・星の点灯・ランプの向き。一部実装済み）。

**Features explicitly out of scope**:
- 色覚モード（別の配色）: 今の面はランプ最大 2 色（金・水色＝青黄の軸）で区別がつく。代わりに色以外の手がかりを足す（下記）。
- ピンチ拡大: ズームを止めている（Known Intentional Limitations）。
- 文字サイズ設定・ハイコントラスト設定: 画面の文字が少なく、ニャンドク の見た目に関わるため。

---

## Visual Accessibility

| 項目 | 要件 | 現状 |
|---|---|---|
| 文字の大きさ | 本文 13px 以上、ボタン 15px 以上 | ツールの名前 11px・ステータスのラベル 12px（補足なので可） |
| 文字のコントラスト | 4.5:1 以上（大きい文字 3:1） | 夜の上の月色 11:1、淡い月色 7:1、遊び方 5.7:1、金ボタン 6.6:1。**紫のシートボタンの白文字 3.6:1（写し。shared-ui 側の課題）** |
| UI 部品のコントラスト | 3:1 以上 | ヘッダーの紫アイコン 3.6:1（可） |
| 点滅 | 1 秒に 3 回を超えない | 最速の点滅はヒントの点線 600ms 往復（可） |
| 盤のマス | 指 44px 以上 | 320 幅でも約 45px（可） |

### Color-as-Only-Indicator Audit

| 情報 | 色以外の手がかり | 判定 |
|---|---|---|
| どの光がどのランプのものか | 線がランプから途切れず続く | **弱い**: 2 本が同じ線分を通ると読めない。芯がどれも白っぽい |
| どの光が星をつけたか | なし（星の絵は常に金、にじみの色だけ） | **不足** |
| 星がついたか | 絵が銀→金、上の粒の数 | 可 |
| 最短を超えた | 「最短 N」の数字が隣にある | 可 |
| 押せる鏡か固定か | 床の青さ＋固定はくすみと鋲 | 可 |
| ヒントの鏡 | 枠の脈打ち（1-1 では他と同じ枠） | **1-1 で不足** |

## Motor Accessibility

- 操作はタップ 1 種類。長押し・ドラッグ・同時押し・時間制限なし。
- 押した瞬間に反応（pointerdown）。誤タップは「戻す」で無料で取り消せ、★ にだけ響く。
- 丸ボタンは見た目 44px、当たりも 44px。ツール行は 54〜60px（高さ 600px 以下で 46px）。

## Cognitive Accessibility

- 規則は 3 つ。遊び方シートは 1 文で、**星で光が止まる・固定の鏡・★ の決まり・ヒントが ★ に響かないこと**が書かれていない。
- 新しい部品（固定の鏡 2-2、光 2 本 3-1）は説明なしで出る。ワールドの最初の面で短い案内が要る。
- ヒントは何度でも無料。詰まっても先に進める。
- 責めない: 失敗の表示・赤は使わない（最短超えは淡い橙だけ）。

## Auditory Accessibility

- 音は飾り。すべての音に同時の見た目の変化がある（Gameplay-critical SFX なし）。
- 効果音の入切あり。音量の段階はなし（Basic の範囲外として受け入れる）。

### Gameplay-Critical SFX Audit

| 音 | 見た目の代わり |
|---|---|
| 星がつく／消える | 星の絵と粒 |
| 押せない所 | マスの揺れ |
| クリア | 盤の光とカード |

## Platform Accessibility API Integration

- `lang="ja"`、ボタンはすべて `<button>` と `aria-label`。
- 盤: 押せる鏡 `role="button"`、星・ランプ `role="img"`。**固定の鏡・壁は名前なし**。
- 進み具合: 星の粒に `aria-label="星 n / m"`。**変化は読み上げに通知されない**（live region なし）。
- シート・クリアのカード: **`role="dialog"` なし、フォーカスの移動・閉じこめ・戻しなし**。
- トースト: **`role="status"` なし**。

## Per-Feature Accessibility Matrix

| 機能 | 視覚 | 運動 | 認知 | 聴覚 | 読み上げ |
|---|---|---|---|---|---|
| 盤（鏡を回す） | 可（2 本の光の見分けは弱い） | 可 | 可 | 可 | 一部（固定の鏡・壁なし） |
| ヒント | 1-1 で不足 | 可 | 可 | 可 | なし |
| ツール行 | 可 | 可 | 可 | 可 | 可 |
| クリアのカード | 可 | 可 | 可 | 可 | 不足（フォーカス） |
| ステージ選択 | 可（ボタン文字 3.6:1） | 可 | 可 | 可 | 一部（写し） |
| 遊び方・設定 | 可 | 可 | 説明が足りない | 可 | 一部 |

## Accessibility Test Plan

1. 390×844・320×568 で、全画面の文字が切れない・重ならない（スクリーンショット）。
2. 端末の「視差効果を減らす」を入れて、光の流れ・点滅・引き直しが止まる。
3. キーボードだけで 1-1 をクリアし、カードから「次へ」で 1-2 に進める。
4. VoiceOver で 1-1 の盤を読み、鏡の向き・星の点灯・ランプの向きが分かる。
5. 色覚シミュレーション（第 1・第 2・第 3）で 3-1 と P-1 を見て、どの光がどの星に届いたか分かる。

## Known Intentional Limitations

- ピンチ拡大を止めている（`user-scalable=no` とジェスチャー止め）。盤の連続タップで画面が拡大・移動しないため。ニャンドク と同じ。
- 横向き（高さ 500px 以下）は遊べず「縦にして」の幕。
- 色覚モードなし（上の代わりの手がかりで補う）。

## Audit History

| 日付 | 誰 | 範囲 | 結果 |
|---|---|---|---|
| 2026-12-13 | Claude（accessibility-specialist の観点） | ホーム・選択・1-1・3-1・10-4・P-1・クリア・シート、390×844／320×568／844×390 | Basic に対し 4 項目不足（光の見分け・星の色・1-1 のヒント・ダイアログのフォーカス）。`design/ux/ux-review-2026-12-13.md` |

## External Resources

- WCAG 2.1（コントラスト 1.4.3／1.4.11、点滅 2.3.1、当たり判定 2.5.5）
- Game Accessibility Guidelines（basic）

## Open Questions

- 紫ボタンの白文字 3.6:1 を shared-ui で直すか（ニャンドク 全体に効く）。
- 若葉（4 色目）を使う面を作るなら、金と隣り合わせない（art-bible §4）。
