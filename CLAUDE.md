# かがみのひかり（mirror-glow）

鏡をタップしてひっくり返し、ランプの光をすべての星まで届けるパズル。規則と面の作り方は README.md が正本。

## このゲームの決まりごと（Game Studios より優先）

- 公開: https://masato-masa.github.io/mirror-glow/ （`npm run deploy` で gh-pages へ）。直したら確認を待たずに公開まで行う。持ち主は公開ページで遊んで確かめる。
- ゲーム棚（masato-masa/all-game）に載っている。タイトル・説明・絵が変わったら棚の項目も合わせる。
- パズルなので、画面の作り（ホーム・ステージ選択のポップアップ・ボタン・素材）は ニャンドク（masato-masa/nyandoku）と masato-masa/shared-ui に合わせる。`src/styles/shared/` と `src/ui/shared/` はその写し。
- 規則（光はまっすぐ・鏡で 90 度・タップで向きが逆・星で止まる・枝分かれしない）を変えるときは、必ず持ち主に聞く。面・par・★ の付け方も同じ。
- 絵と音は今あるものを使う。コードで描いた絵の素材は持ち主が好まない。新しい絵が要るときは /art-bible と /asset-spec で仕様を書き、絵は ChatGPT で作る。
- 画面の文言は漢字まじりの普通の日本語。分かち書きにしない。
- 直したら `npm test`（全面の par・最少解 1 通り・解の再生）と `npm run build` を通す。スマホ幅（390×844 と 320×568）で見て確かめる。
- コミットは日本語で、何を変えたかが分かる一行。

## コマンド

- `npm run dev`（5262 番）/ `npm run build` / `npm test` / `npm run deploy`
- 面を作る: `node --experimental-strip-types scripts/climb.ts <種類> <seed> <秒>` で候補 → `scripts/pick-ramp.ts 候補*.jsonl --write` で 49 面を並べる（README）。動きの点検は `?test`（f 止める・. 1コマ・s ゆっくり）

---

# Claude Code Game Studios -- Game Studio Agent Architecture

Indie game development managed through 49 coordinated Claude Code subagents.
Each agent owns a specific domain, enforcing separation of concerns and quality.

## Technology Stack

- **Engine**: Web（Canvas でなく DOM ＋ CSS。ライブラリなし）
- **Language**: TypeScript（strict）
- **Version Control**: Git with trunk-based development
- **Build System**: Vite 7（`npm run build` = `tsc --noEmit && vite build`）
- **Asset Pipeline**: ChatGPT で描いた assets-src/parts3d.png を `node scripts/build-art.mjs` で src/assets/ に切り出す（assets-src は gitignore）

> **Note**: Engine-specialist agents exist for Godot, Unity, and Unreal with
> dedicated sub-specialists. Use the set matching your engine.

## Project Structure

@.claude/docs/directory-structure.md

## Engine Version Reference

<!-- ENGINE-REFERENCE-IMPORT: the line under this comment is engine-specific,
     and there is none until an engine is set. /setup-engine, the grow's record
     step and /project-settings (engine.name) write
     @docs/engine-reference/<engine>/VERSION.md here for the chosen engine. Skills
     that need the pinned version read that file on demand either way. -->


## Technical Preferences

`project.yaml` at the repo root is the primary config store — engine, specialists,
naming, platform, performance, modes. Skills resolve it via `resolve_config`
(see `.claude/docs/config-resolution.md`).

`.claude/docs/technical-preferences.md` is the **legacy fallback**, read on demand
when a key is absent from `project.yaml`. It is not imported here: before
`/setup-engine` runs it is almost entirely `[TO BE CONFIGURED]` placeholders, and
after it runs `project.yaml` holds the real values.

## Coordination Rules

@.claude/docs/coordination-rules.md

## Collaboration Protocol

**User-driven collaboration, not autonomous execution.**
Every task follows: **Question -> Options -> Decision -> Draft -> Approval**

- Agents MUST ask "May I write this to [filepath]?" before using Write/Edit tools
  (exempt: `active.md` appends, agent memory, a subagent's new file at the path
  its orchestrating skill named; see `.claude/rules/agent-memory.md`)
- Agents MUST show drafts or summaries before requesting approval
- Multi-file changes require explicit approval for the full changeset
- No commits without user instruction
- A skipped or dismissed question is not an answer: act on nothing, re-ask in
  plain text and wait
- Started outside this file's folder? Warn first: hooks, deny rules and the
  ask-first mode load only when Claude Code starts here

See `docs/COLLABORATIVE-DESIGN-PRINCIPLE.md` for full protocol and examples.

> **First session?** Say "make me a game" (`/prototype`), or run `/start` to begin
> the guided onboarding flow.

## Coding Standards

@.claude/docs/coding-standards.md

## Context Management

Read `.claude/docs/context-management.md` on demand — it is a reference, not
session context. Two of its conventions are load-bearing and cited by name
elsewhere in the repo, so they are restated here rather than lost:

- **`production/session-state/active.md` is the session checkpoint.** The file is
  the memory, not the conversation. Read it first after any compaction, crash, or
  `/clear`.
- **Helpers in `.claude/scripts/` emit observations, never verdicts.** A script
  that scores or judges will eventually contradict a mode or override it cannot
  see. (Cited by `artifact-check.sh` and `adr-dep-graph.sh`.)
