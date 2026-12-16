# Design Review ＋ Balance Check — 2026-12-13

対象: `design/gdd/light-and-mirrors.md`、`design/gdd/progression-and-stars.md`（どちらも同日に reverse-document したもの）
設定: rigor full（workflow full・review full）、automation autonomous。

> **注意**: `/design-review` の full モードは専門エージェント（game-designer・systems-designer・level-designer・
> ux-designer・qa-lead・creative-director）を別セッションで立てる決まりだが、この実行環境にはエージェントを立てる道具がない。
> そのため **実際には lean 相当（1 セッションでの分析）** で、下の [役割] 表記は「その観点で見た」という意味。
> 別セッションの専門家レビューではない。

---

## Design Review: 光と鏡（light-and-mirrors.md）

Specialists consulted: なし（上の注意）／ Re-review: No — first review

### Completeness: 8/8（workflow full で必須の 8 節すべてあり。`gdd-structure-check.sh` で確認）

### Dependency Graph
- ✓ progression-and-stars.md — exists

### Registry Values
`design/registry/entities.yaml` は空。関連 GDD（progression-and-stars.md）と par・鏡の数・光の本数を照合し、食い違いなし。

### Required Before Implementation（説明・教え方の仕様が欠けている）
1. [game-designer] 初めて出る部品を教える仕様がない。固定の鏡（2-2 初出）・光 2 本（3-1 初出）が説明なしに出る。遊び方シートは 1 文だけ。
2. [ux-designer] 1-1 の「押せる鏡が脈打つ」は 4 枚全部が光る。うち 1 枚（(5,4)）は光の道に無関係なおとり。最初の 1 手で外すと、戻し方を知らない人は par+2 で ★1 になる。

### Recommended Revisions
1. [ux-designer] 固定の鏡を押したとき、揺れるだけで理由が出ない。
2. [ux-designer] 案内の吹き出し（toast）が盤の下端 12px に重なる。下の列にランプ・鏡がある面（1-4 のランプ、10-2 のランプなど）では 1.8 秒隠れる。案内文は盤の外に出したい。
3. [systems-designer] ふたごランプ（H/I）がエンジン・README・絵にあるが、40 面のどこにも出ない。使うか外すかを決める。
4. [qa-lead] `Backspace`・`z` の戻すが、遊び方・設定のシートを開いていても効く。
5. [accessibility] 固定の鏡に読み上げ名がない（押せる鏡・星・ランプにはある）。

### Nice-to-Have
- ヒントの「ここからは難しそう」は出ない分岐（どの状態からも解に届く）。
- ヒントの点線は 3.5 秒で消える。次に押すまで残す方が読みやすい。

### Verdict: NEEDS REVISION（規則・面そのものは健全。教え方の仕様を足す必要がある）
Rough scope signal: S（画面と文言だけ。規則・面は触らない）

---

## Design Review: 進行・★・ヒント（progression-and-stars.md）

Specialists consulted: なし（上の注意）／ Re-review: No — first review

### Completeness: 8/8

### Dependency Graph
- ✓ light-and-mirrors.md — exists

### Required Before Implementation
1. [systems-designer] ★2 の幅（par+1）がタップの偶奇と合っていない（下の balance-check）。持ち主の判断が要る。

### Recommended Revisions
1. [game-designer] ヒント・戻すが ★ に影響しないことが、どこにも書かれていない。
2. [level-designer] ワールドの切り替わり（新しい部品・新しい読み）が画面で伝わらない。ワールド名はデータにあるが出ていない。出すなら分かち書きを直す（CLAUDE.md の文言ルール）。
3. [qa-lead] `levels.json` の W10 の説明が「6 面」だが実際は 4 面。W8 の説明「何度も交わる」も、実際はどの面も共有の鏡 1 枚。画面には出ないが、面を作り直すときの誤解のもと。
4. [ux-designer] クリアカードの「ステージせんたく」はひらがな。ホームは「ステージを選ぶ」。置く型の案内は「ほし」、ほかは「星」。

### Verdict: NEEDS REVISION
Rough scope signal: S

### Senior Verdict（creative-director の観点）
規則と面は小さく締まっていて、柱 1「光の道が一目で読める」は brushup で十分に達成。弱いのは「初めての人に教える」と「★ の意味」。
どちらも規則・面を変えずに画面と文言で直せる部分が大きい。★2 の式だけは持ち主に聞く。

---

## Balance Check: 進行・★

### Data Sources Analyzed
- FOUND: `src/levels.json`（40 面）、`src/place-levels.json`、`src/levels.ts`（`starsFor`）、`src/solver.ts`、`src/ui/screens/game.ts`（taps の数え方）
- FOUND: `design/gdd/progression-and-stars.md`（同日作成。目標値は README・brushup.md の記述のみ）
- ABSENT: `design/registry/entities.yaml` の項目（空）、`design/balance/`
- 分析は `src/engine.ts`・`src/solver.ts` を node で全面に回した（読み取りのみ）。

### Health Summary: CRITICAL ISSUES
（skill の判定規則で「1 つの選び方が他を全部上回る」= 縮退戦略があるため。下の 1。実際の遊びへの害は中程度）

### Degenerate Strategies Found
1. **戻すは無料、ヒントも無料 → ★3 は必ず取れる**。まちがえたら「もう一度押す」でなく「戻す」を使えば手数が増えない。
   「戻す」を知っている人と知らない人で ★ が分かれるだけで、読みの上手さは ★ に出ない。
   brushup では「ヒントで ★3 が取れるのはゆるいパズルとして妥当」と判断済み。戻すの扱いは判断されていない。
2. **★2 はほぼ出ない（偶奇）**。par の解で終わると taps は par・par+2・… のどれか。par+1 は、解に関係ない鏡を 1 枚返したままのときだけ。
   おとりの鏡がない 6-3・9-2 では ★2 は取れない。ほかの 38 面でも、★2 は「まちがいの直し方」でなく「おとりを返したまま」のときにしか出ない。

### Outliers Detected
| 値 | 期待 | 実際 | 問題 |
|---|---|---|---|
| ★2 の幅 | まちがい 1 回で ★2（推測。目標値の記述なし） | par+1（偶奇で到達しにくい） | 上の 2 |
| W3 の par | W2 より下がってよい（brushup） | 4 → 2 | 新しい規則の入口として妥当 |
| W4・W5・W7・W8 の par | 記述なし | 3,3,3,3 / 3,3,3,3 / 4,4,4,4 / 4,4,4,4 | 手数では平ら。読みで上がる設計（brushup）。遊んで確かめる |

### Progression Analysis
par: W1 1,1,2,2 / W2 2,3,3,4 / W3 2,2,2,3 / W4 3,3,3,3 / W5 3,3,3,3 / W6 3,3,4,4 / W7 4,4,4,4 / W8 4,4,4,4 / W9 4,4,5,5 / W10 5,5,5,6。
par 以内の押し方の中で解になる割合（あてずっぽうで解ける確率の目安）: W1 1/5〜1/11、W3 1/11〜1/29、W5 1/42、W7 1/31〜1/57、W10 1/120〜1/127。
手数は平らでも探索の広さは単調に増えていて、行き止まり（何も進まない区間）はない。W2→W3 の段差（光 2 本）は 3-1 で 1 本目が最初から届いている（2 本目に集中できる）ので入口として良い。

### Recommendations
| 優先 | 問題 | 案 | 影響 |
|---|---|---|---|
| 高 | ★2 が出ない | `starsFor` の ★2 を `taps ≤ par+2` に（**持ち主**） | ★ の付け方の変更。既存の記録は変わらない（取り直せば上がるだけ） |
| 中 | 戻す・ヒントが無料で ★3 が確定 | そのままにし、遊び方に「ヒント・戻すは手数に入らない」と書く（ゆるさを明示）。数えるなら **持ち主** | 説明の追加だけなら規則は変わらない |
| 低 | W4・W5・W7・W8 の par が平ら | 遊んで退屈なら、各ワールド内を「あてずっぽうで解ける割合」の大きい順に並べ替え（**持ち主**） | 面の並び |

### Values That Need Attention
- `starsFor` の `par + 1`: 目標値の記述なし（not judged against a target）。上の偶奇の事実だけを記録。
- ヒントの表示 3.5 秒・光の引き直し 0.32 秒・クリアまで 0.95 秒: 目標値なし — not judged。

---

## 自動モードで決めたこと（autonomous）
- design-review の specialist 委任: 道具がないため lean 相当で実施し、この文書に明記。
- balance-check の Phase 6: 「[B] レポートを保存」を選び、この文書に含めた（`design/balance/` は作らない）。
- 判定はどちらも NEEDS REVISION（GDD）／CRITICAL ISSUES（balance、skill の規則どおり）。systems-index に反映済み。
