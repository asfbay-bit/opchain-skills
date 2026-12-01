# opchain skills — CHANGELOG

The breaking-change + release log for the opchain skill set. Skills that carry a
`governance:` frontmatter block (15 of 33; the block is optional) point
`governance.breaking_change_policy` here. Skills are versioned in
**lockstep** — one minor bump moves the whole catalog — so entries are per
release, not per skill.

Versioning: additive capability → MINOR. A change that alters a documented
contract another skill depends on → called out as **BREAKING**. The on-disk
checkpoint `protocol_version` is tracked separately (see
`oc-checkpoint-protocol/SKILL.md`).

## [2.1.2] — 2026-11-30 — "Hooks that read Grok Build"

Two fixes and no new capability: the plugin's hooks read the hook input that
Grok Build writes, and the legacy commit gate fails closed on input it cannot
read. Back-compatible with 2.1.1; no migration required. This is work item A1
of the 2.2 "opchain optimized for Grok" scope
(`docs/plans/2026-11-30-grok-optimization-scope.md`), shipped ahead of that
release by owner decision (2026-11-30).

### Fixed

- **Every hook reads Grok Build's envelope.** Grok Build (xAI's coding agent)
  loads Claude-format plugins unchanged, maps a `matcher: "Bash"` to its own
  `run_terminal_command`, and writes the hook stdin in camelCase (`toolName`,
  `toolInput`, `sessionId`, `transcriptPath`, the last sent only sometimes).
  Every opchain hook read the snake_case keys alone, and the two PreToolUse
  hooks compared `tool_name` with `"Bash"` and returned on anything else, so
  under Grok Build the router redirect never fired and the legacy commit gate
  allowed every commit. One shared `hooks/lib/envelope.cjs` now reads both
  runtimes' envelopes once, treats `Bash` and `run_terminal_command` as the same
  shell tool, and reports the runtime (`claude`, `grok`, `unknown`).
  `pre-commit-gate.cjs`, `route-redirect.cjs`, `session-state.cjs`,
  `next-suggestion.cjs` and `route-prompt.cjs` read through it; `hooks.json` is
  unchanged. What still does not reach the model on Grok Build (SessionStart
  stdout, an allowing UserPromptSubmit hook's `additionalContext`) is 2.2 work.
  Scope note: the live commit boundary in an enrolled repository is the Git
  pre-commit verifier that `/oc-enroll` installs, which runs under any agent and
  was never open on Grok Build; the PreToolUse `pre-commit-gate.cjs` has been
  unregistered since 1.9.2 (installs on 1.9.1 or earlier still run it), and it
  is the hook the 2026-11-30 scope audit measured.
- **The legacy commit gate fails closed on an envelope it cannot read.** Empty
  or non-JSON stdin, a JSON value that is not an object, a tool name neither
  runtime uses, or a shell call with no command string now denies with a
  one-line reason (GATE-13); each was an allow before, under "malformed harness
  input is not the user's problem", which is the GATE-03 hole in another shape.
  A recognised non-shell tool still allows. Every gate fixture now runs under
  both envelopes (183 cases → 386, plus 20 cases on the envelope itself). No
  `failClosed` key goes into `hooks.json`: Grok Build has no such hook field
  (it records a crashed hook and proceeds; only an explicit deny blocks a tool
  call), and Claude Code's `onFailure: "block"` belongs on a registered gate.
- **Checkpoint lock files no longer reach git in consumer repositories.** Every
  mutating checkpoint verb (`update`, `done`, `reset`, `handoff`, `acceptance`)
  leaves a zero-byte `.checkpoints/<skill>.checkpoint.json.lock` on disk. This
  repository ignored it, nothing gave a consumer repository the rule, and one
  committed two of them. The checkpoint CLI now adds `*.lock` and `.*.tmp` to
  `.checkpoints/.gitignore` before it takes the lock, so an enrolled repository,
  a skills-only install and a repository enrolled before this release are all
  covered by their next checkpoint write, with no re-enrollment. `/oc-enroll`
  (and `--ci`) writes the same two lines up front. Only missing lines are
  appended and the repo-root `.gitignore` is not touched. `/oc-enroll --doctor`
  prints a WARN, which does not fail the run, when the rule is absent, when only
  this clone has it (`.git/info/exclude` or a global excludes file), or when a
  lock file is already tracked, and `/oc-repo verify` blocks on a tracked one. A
  lock file committed earlier stays tracked until
  `git rm --cached -- '.checkpoints/*.lock'`. The lock file itself stays where
  it was: removing it after release would let two writers hold the lock at
  once, and the local MCP store locks the same path.

## [2.1.1] — 2026-11-09 — "An opchain section in AGENTS.md"

One addition, contributed by dag618 (#680): agents that read `AGENTS.md` instead
of `CLAUDE.md` are now told the same rules. Back-compatible with 2.1.0; no
migration required.

This adds a capability, which the versioning rule above calls a MINOR. It ships
as a patch by owner decision (2026-11-09), so that 2.2 stays the planned
"Installs anywhere + the open-source split" release.

### Added

- **Managed `AGENTS.md` section.** Codex, Cursor, Copilot and other agents that
  do not read `CLAUDE.md` now get an agent-neutral opchain section in the
  repo-root `AGENTS.md`: read `.checkpoints/` first, pick the matching skill,
  and never hand-edit vendored `oc-*` skills. `/oc-enroll` writes it, with the
  commit-gate rules, and `/oc-update` refreshes it. The gate rules appear only
  where the commit-gate runtime is installed under the Git common directory. In
  a repository that is not enrolled, an update adds the section only to an
  `AGENTS.md` that already exists; `--agents-md` creates one. Only the text
  between `<!-- opchain:agents-section -->` and `<!-- /opchain:agents-section -->`
  changes, the section names no version, and nothing is written under
  `--check`. Opt out with `--no-agents-md` or a line reading
  `<!-- opchain:agents-section off -->` in `AGENTS.md`; a symlinked `AGENTS.md`
  and source checkouts are skipped, and a release template this updater cannot
  read is a reported skip, never a failed update. Existing installs see the
  section on the second update after this release: the first update runs the
  installed updater, which has no `AGENTS.md` code.

## [2.1.0] — 2026-11-05 — "Enforcement and Jev"

The oc- dev pipeline gains a check at each place its work goes through: the
commit, the push, the pull request, the deploy and the release. TypeSafe's Jev
model, which the skill router already used in shadow mode, becomes a shared
client with a registry of uses, each scored against a labelled set before it is
used for anything. The skill router stays an experimental preview in shadow
mode. The oc- catalog moves to 2.1.0 in lockstep. The ow- planning family for
client work is not part of this release: it stays unshipped on `main` and ships
with 2.2 (owner decision 2026-11-05; `docs/governance/RELEASING.md` §2a).

### Added

- **J5 in the Worker, J8 in `/oc-docs pr` (plan §6, 2026-10-29).** With
  `platform.security.feedback-triage` on (default off) and the
  `TYPESAFE_API_KEY` Worker secret set, a roadmap request that J5 reads as a
  likely security report is filed privately in Linear instead of as a public
  GitHub issue; any failure keeps the public path, and `/privacy` says what is
  sent. oc-docs-forge gains an optional, never-blocking `jev J8 --pr` hint
  after the PR opens.
- **Jev use J5, feedback triage, and `jev J8 --pr` (plan §6, 2026-10-29).**
  J5 is the first Choice use: it picks bug, improvement, feature, security or
  general from a feedback submission's text, with security winning at
  p ≥ 0.3 because roadmap requests become public issues. 24 synthetic rows,
  live 22/24, every security report caught. `route-eval jev J8 --pr <n>`
  prints which parts of a live PR body are missing. Both are eval only.
- **Jev use J8, PR docs completeness (plan §6, 2026-10-28).** `route-eval jev
  J8` asks, per PR body, whether it covers what the change does, why, and how
  it was checked. A 38-row gold set from nine merged PR bodies scores 36/38
  live (recall 1.000); both misses are cut bodies near the line. Eval only: not
  wired into `/oc-docs pr` yet.
- **`route-eval outcomes --judge jev` (plan §4, 2026-10-27).** Jev's J2
  outcome judgement runs over every suggestion rescored from a transcript and
  reports its agreement with the hand labels beside the command proxy's. First
  live run: J2 14/21, proxy 18/21. J2 catches confirmations and handed-over
  merges the proxy misses but counts work the prompt did not ask for, so it
  stays report-only and the go/no-go is unchanged.
- **Router spec `+route4` (plan §3, 2026-10-26).** Opening or raising a PR is
  `/oc-git-sync` and `/oc-pr` only drafts the description; planning what ships to
  staging then production is oc-release-ops even when the request names the
  environments; a message that only names the checks ("and bug check") is not an
  oc-bug-check run. On the J1 gold set, live: 24/27 on `+route3`, 27/27 in five
  runs on `+route4`; the 574-row blind-labelled set is unchanged (P 1.000 / R 0.805
  / silent 1.000); the 60 hand-labelled production prompts go from recall 0.917
  to 1.000. The day-8 shadow re-run stays NO-GO on volume and unlabelled
  suggestions. Write-up: `docs/audits/2026-10-26-jev-day8-and-route4.md`.
- **Shared Jev client and use registry (plan §2, 2026-10-24).** The TypeSafe/Jev
  transport, redaction and answer readers the prompt router used privately now
  live in `plugins/opchain/hooks/lib/jev-client.cjs` and are re-exported by
  `route-dispatch.cjs` unchanged (no router behaviour or threshold moves). A
  registry of Jev uses, `scripts/jev-uses.json` (J1 prompt routing in shadow;
  J2 outcome judgement and J9 embedded-instruction detection with gold sets;
  J3–J8 planned or rejected with the reason), is expanded by
  `gen-route-spec.mjs` into `plugins/opchain/hooks/jev-questions.json`, which
  ships beside `route-spec.json` and is drift-checked with it. `route-eval jev
  <use>` scores a use against its gold set, offline on canned answers or live
  with `TYPESAFE_API_KEY`. J9 quotes a sentence from the unshipped ow- protocol and changes no ow-
  text. Plan: `docs/plans/2026-10-24-jev-integration-plan.md`.
- **Enforcement at chokepoints (audit 2026-10-08).** The effectiveness audit of
  two repositories found that every skill-to-skill edge held only where something
  outside the catalog checked it. The skill text now says where each edge is held
  and by what. `orchestrator.md` §3 gains an *Enforcement map* (commit → enrolled
  pre-commit verifier + post-commit bypass record + pre-push refusal; PR →
  `evidence:pr`, wired into consumers by `install-git-drivers --ci`; deploy →
  consumer deploy wrapper; release → `check-release-tag` + SessionStart
  release-resume; spec → `scaffold-spec` stubs; security → the
  `.opchain/hardening.yaml` replay; integrations / eval → named, not yet checked)
  and replaces "read that skill's SKILL.md" with the
  tool-named invocation form, which the audit measured at 72/72 against 80/143 for
  prose. `oc-bug-check`'s bypass is now `/oc-bugcheck bypass` + `OPCHAIN_BYPASS=1`
  with the approval quoted in an `Opchain-Bypass: <reason>` git trailer (the old
  `bugcheck: bypassed (<reason>)` footer survives only as a legacy alias); bare
  `--no-verify` is recorded by `post-commit` and refused by `pre-push`;
  INCONCLUSIVE is retried, not bypassed; `verify-candidate.mjs explain` names the
  failing check. `oc-git-ops` refuses `/oc-commit` in an unenrolled repo, binds
  pre-PR evidence with `checkpoint.mjs handoff` by default (the two Skill
  invocations stay for PRs that change reader-facing docs), and orders the sync
  bind → push → PR. `oc-app-architect` scaffolds `spec/01…10` with producer-line
  stubs (`scaffold-spec.mjs` ships in the plugin's `scripts/`; the build-phase
  check that refuses a stub is specified, not yet wired), standardises the
  evaluator spawn template (`skill_invoked:` line + findings artifact), records `ux_eval_ref` /
  `security_review_ref` per sprint, and codifies delegated lanes (per-lane
  checkpoints, traffic through files, Agent subagents preferred).
  `oc-code-auditor` adds `/oc-audit diff --read-only <range>`, which writes
  `audit/findings-<sha>.json` and a `handoffs.verification.verdict` with no Fixer.
  `oc-deploy-ops` documents the consumer deploy wrapper, copied from the plugin's
  `templates/deploy.mjs` into `scripts/deploy.mjs` and configured under
  `opchain.deploy` in `package.json` (clean tree, exact `origin/main` with a
  staging-only `<PROJECT>_ALLOW_OFF_MAIN_STAGING=1` opt-out, a live-SHA ancestor
  check that refuses an unreadable live version unless `--allow-unknown-live`,
  an explicit `--prod` argument with no env-var selector, and a checkpoint
  written after each deploy that lands; a refused run writes nothing).
  `oc-update` adds `/oc-update doctor` and the uncommitted-install warning.
  `oc-qa-ops`, `oc-security-auditor`, `oc-integrations-engineer` and
  `oc-prompt-ops` each name the artifact their gate keys on (`spec/06-testing.md` +
  `.opchain/qa.yaml`; `.opchain/hardening.yaml` + `security_review_ref`;
  `integrations/<service>.md` for a new secret binding; a current eval score for
  a prompt commit). Only the hardening replay is checked today, and only in
  opchain's own deploy (`check-hardening` is not shipped to consumers). The other three
  are specified, not yet wired: the skill asks the agent to check them, and no
  hook does yet. One verb was added to a `commands:` list, `/oc-update doctor`;
  it inherits the existing `skills.command.oc-update.enabled` flag.
- **Navigation rule: top navigation only.** Primary navigation on every surface
  (public sites, apps, admin and CRM shells, dashboards, docs) is a top bar or
  header. A sidebar or rail used as primary navigation is a blocking regression.
  `oc-app-architect` holds the rule through Phase 3 (wireframes, the
  oc-dash-forge handoff, the design-approval gate), the Phase 6 Evaluator
  (Visual/UX capped at 3/10, sprint FAIL) and the launch checklist, and its
  reference guides no longer teach a sidebar layout. `oc-ux-engineer` adds a
  blocking Navigation gate before scoring, plus Flow Audit and Fidelity rows.
  `oc-release-ops` adds a pre-tag `/oc-release verify` row in every project. In-page
  tables of contents, filter panels and record side panels are not navigation.
  The only exception is the project owner's written approval for one named
  screen, recorded in `skill_state.nav_exceptions[]`. A project that ships a
  sidebar today fails `/oc-release verify` until that screen moves to a top bar
  or is recorded as an exception.
- **`/oc-merge <pr>` (oc-git-ops).** Merges a reviewed pull request: reads it
  from GitHub, refuses a draft or a failing required check, pins the merge with
  `--match-head-commit <headRefOid>`, follows the repository's merge method
  (squash, merge commit, DCO sign-off, or handing the command to the human who
  merges), and fast-forwards the main checkout afterwards. "Merge" was the
  commonest git request in the router's shadow log and had no verb: 7 of 11
  oc-git-ops routes landed on the `/oc-git` menu. New flag
  `skills.command.oc-merge.enabled`; the consumer CLAUDE.md template lists the
  verb.
- **A skill invoked with a step skips the welcome.** `orchestrator.md` §1: when
  the args already name the step (by the user, another skill or the router's
  line), skip the announcement, the menu and the clarifying question, and run
  it.
- **Every skill-to-skill handoff is written in the tool-named form.** A
  2026-10-24 reading of five days of sessions found 18 of 18 chained skill
  calls came from the two skills whose text said `Skill(skill="…", args="…")`
  and none from the 33 that said "chain to" or "invoke oc-X" in prose. Twelve
  skills (oc-agent-forge, oc-api-dev, oc-app-architect, oc-data-ops,
  oc-fleet-ops, oc-integrations-engineer, oc-migration-ops, oc-modularize-ops,
  oc-release-ops, oc-reverse-spec, oc-security-auditor, oc-signal-forge) now
  write their handoffs that way. `orchestrator.md` §3 *Context Passing* says to
  put ids, paths and verdicts in `args` (no skill read a sibling checkpoint in
  that window) and keeps checkpoints for resume and typed handoffs. New typed
  handoff `acceptance.checks` (`checkpoint acceptance`): a build sprint's
  acceptance-check ids and statuses, one per sprint, published by
  oc-app-architect Phase 6 so a reader outside the loop stops parsing
  `eval-round-M.md`. The router stays silent on `/ow-*` and "use ow-…"
  prompts (logged as `envelope: "ow"`): its spec holds oc- skills only.

### Experimental

- **Skill router — experimental preview (shadow by default, opt-in).** A
  UserPromptSubmit hook routes each prompt in an opchain project to at most one
  skill. It does nothing until you set `TYPESAFE_API_KEY` (a key from
  TypeSafe; calls are made under your TypeSafe account and its terms): without
  one the hook exits before any network, git or log work. With a key it runs in shadow mode, logging what it would have
  suggested to `$TMPDIR/opchain-route-log.jsonl` and injecting nothing. It sends
  the redacted prompt and a small repo summary (branch name, ahead/behind, dirty
  count, open PR, enrollment, and, when a core pipeline skill wrote an
  in-progress checkpoint in the last 24 hours, its skill, phase and first next
  action, up to 200 characters) to the third-party TypeSafe API
  (`api.typesafe.ai`); credential-shaped text is redacted, but names in the
  branch or that next action are sent as written. It makes up to two requests
  per prompt, with decisions cached for 24 hours; conversation context is sent only with `OPCHAIN_ROUTE_CONTEXT=1`.
  Nothing is sent for slash commands, outside opchain projects, or for a typed
  `/oc-*` instruction, which routes locally; negated or questioned mentions do
  not route. A desktop prompt that opens with reminder blocks is routed on the
  text after them, and a brief from another session on its `Task:` paragraph
  (the first shadow window left 13 of 14 such prompts unrouted). It never
  suggests a verb that only prints a skill's menu, nor anything below a
  combined confidence of 0.6 (the first shadow window's two false
  suggestions sat at 0.43 and 0.52), and the line it injects carries the
  chosen step's description. Task notifications, CI events and other sessions'
  messages neither route nor end the measured window of the prompt before them. Unset the key or set `OPCHAIN_ROUTE=0` to turn it off. It has an offline
  eval (574 labelled past prompts: precision 1.000, recall 0.805, silent
  1.000 on `+route4`). The shadow-period go/no-go is **GO**: the
  day-8 re-run of 2026-10-26 (`docs/audits/2026-10-26-jev-day8-and-route4.md`)
  was NO-GO on volume and unlabelled suggestions, not on precision; with every
  row hand-labelled (`docs/audits/2026-11-05-jev-performance-since-install.md`,
  311 prompts since install, all builds) the day-8 gate reads GO on 65
  suggestions: precision 0.836, recall 0.836, silent rate 0.954. The shipped
  default stays shadow, and whether the router changes skill use is not yet
  measured. `OPCHAIN_ROUTE_MODE=live`, which injects the suggestion, is
  supported as an opt-in now that the go/no-go
  (`docs/runbooks/skill-router-eval.md` §6) records a GO; `OPCHAIN_ROUTE_AB=1`
  shows it to half the sessions so the effect can be measured.
  Two additions landed with the GO (#677). A `PreToolUse` (Bash) hook,
  `route-redirect.cjs`, registered in `hooks.json`, holds the agent to a shown
  suggestion: it acts only when the prompt being answered was routed in live
  mode to oc-git-ops or oc-deploy-ops and the agent then runs `gh pr merge`,
  `gh pr create`, `npm run deploy*`, `wrangler deploy`, `scripts/deploy.mjs` or
  `wrangler d1 migrations apply … --remote` without having invoked that skill.
  The first attempt is denied with the exact Skill call to make; a retry of the
  same command class in the same turn goes through and is logged as an
  override; every failure lets the command through; it never acts on `git
  commit`. In shadow mode, the default, it does nothing.
  `OPCHAIN_ROUTE_REDIRECT=0` turns it off. And `route-eval outcomes` counts
  work done elsewhere: a PR the request names, or the session branch's PR,
  merged, set to auto-merge or opened on GitHub, and another routed session in
  the same repository merging, opening or deploying, within
  `--elsewhere-hours` of the prompt (default 2; `--no-elsewhere` turns it off).
  Its report gains a Follow-through section (done through the suggested skill,
  with raw commands in the session, elsewhere, or not at all), and a compaction
  summary no longer closes a prompt's outcome window.

### Fixed

- **Pre-PR evidence no longer makes sibling PRs conflict (2026-10-27).** The
  `pr-docs-v1` and `pr-readiness-v1` verdicts `checkpoint handoff` binds now go
  to a file of the branch's own, `.checkpoints/handoffs/<policy>/<branch>.json`,
  instead of being appended to the shared `oc-docs-forge` and `oc-repo-ops`
  checkpoints. Every merge used to make every other open PR conflict on those two
  files with no code overlap; deftwright-site #260 and #261 broke three times in
  an hour, each repair a commit-gate run and a CI round. Concurrent PRs now only
  add different paths and merge in either order. `release-evidence --stage pr`
  reads the store first and the checkpoints' `handoffs` second, so evidence an
  older binder wrote still passes; the checkpoint-hygiene hook accepts a store
  file too. The binder keeps writing the checkpoint while the gate that will judge
  the PR cannot read the store (the base branch's reader predates it). The release
  PR prunes the store with the new `checkpoint prune-handoffs`.
- **The legacy commit gate checks the repository the commit lands in.**
  `plugins/opchain/hooks/pre-commit-gate.cjs` read the bug-check checkpoint of
  the session's working directory, whatever the command said. A session rooted
  in one repo that ran `cd <other repo> && git commit` or `git -C <other repo>
  commit` was denied although the other repo held a fresh PASS matching its
  tree. The reverse failed open: a PASS in the session's repo cleared a commit
  in a repo that had none. The gate now follows `cd`, `pushd`/`popd`,
  subshells, literal variables, `eval` and `sh -c` to each commit, gates every
  commit in its own repo, and names that repo in every deny (GATE-12). A
  directory it cannot know, such as `cd "$(mktemp -d)"`, denies only when the
  session's repo is enrolled. The hook has been unregistered since 1.9.2, but
  installs on 1.9.1 or earlier still run it.

### Compatibility

- **Handoff store (consumers).** Enrolled repositories pick up the per-branch
  handoff store on their next `.opchain/runtime/` update (`/oc-enroll --ci
  --force`). Their evidence workflow runs the base branch's runtime, so the PR
  that carries the update still binds into the checkpoints; the PR after it
  uses the store. No migration: evidence already in the checkpoints stays valid.
- **BREAKING (deploy template): production now requires `--prod`.** The
  consumer deploy wrapper (`plugins/opchain/templates/deploy.mjs`) has no
  default target and accepts no environment variable as the production
  selector; the pre-release draft defaulted to production and took
  `<PROJECT>_PROD_GO=1`. With neither `--staging` nor `--prod` it refuses. It
  also refuses a dirty tree, and refuses when the live version can't be read
  unless `--allow-unknown-live` is passed. *Migration:* point `npm run deploy`
  at `node scripts/deploy.mjs --prod` and `npm run deploy:staging` at
  `node scripts/deploy.mjs --staging`, drop any `*_PROD_GO` export, and pass
  `--allow-unknown-live` once for a first deploy.

## [2.0.4] — 2026-09-21 — "Bug fixes"

A patch release. It fixes what the 2026-09-21 feature-execution audit of
2.0.1–2.0.3 (`docs/audits/2026-09-21-v2.0.3-feature-execution-audit.md`) found
when it ran the shipped hooks and gates in real Claude Code sessions, and
refreshes dependencies. No new capability.

### Fixed

- **Task lifecycle stamps.** `Task ended:` now prints in every repository, not
  only ones with `.checkpoints/`: the start stamp always printed, so a new
  repository saw tasks begin and never end. A resumed or compacted session now
  prints `Task resumed:` instead of a second `Task started:`. Stop still fires
  after every reply; the last `Task ended:` is the task's end.
- **Release-surface gate.** `check-release-surfaces.mjs` now probes the mirror
  README, plugin README and styleguide badge at full semver, and fails the
  skill-page loop tag if it calls a shipped release `next`. The 2.0.3 entry
  said these were gated; three of them were not.
- **Patch releases are one PR.** oc-release-ops and `RELEASING.md` described a
  product-only patch PR followed by a site PR after the tag, but the 2.0.3 gate
  fails a product-only patch PR. The docs now describe what #556 did: the patch
  release PR carries its site surfaces.
- **`skills.coverage` copy.** The registry header, `/flag` table, CLAUDE.md and
  `/architecture` now describe the per-pack flags as reserved; nothing reads them.
- **Dependency refresh.** zod 4.6.5, the Astro and Markdown groups and
  `@playwright/test` are bumped, and the skills' bundled runtimes are rebuilt
  against them (#549).

### Compatibility

Back-compatible with v2.0; no migration required.

## [2.0.3] — 2026-09-18 — "Release-surface honesty and CI signal cleanup"

A patch release closing out the 2026-09-11 CI-failure root-cause work and the
2.0.2 release-surface audit. No skill behavior changes; the fixes are in the
flag registry, CI noise, changelog/README copy, and the production monitoring
baseline.

### Fixed

- **Flag registry drift.** `skills.coverage`'s description no longer disagrees
  with its documented namespace; the namespace is now spelled out in
  `/flag`'s reference copy.
- **CI signal quality.** Playwright e2e no longer posts a PR comment on a green
  run — only failures get a comment, cutting notification noise on healthy PRs.
- **Release-surface honesty.** The changelog hero, README, mirror README,
  plugin README, skill-library callout, and skill-page version chip all agree
  on v2.0.2 at minor level again; `check-release-surfaces.mjs` now gates this
  in CI instead of relying on manual review.
- **Monitoring baseline.** Production's approved runtime record now reflects
  commit `f196207`, the reviewed post-2.0.2 hotfix line; Canary and Deploy lag
  stop flagging a stale baseline.

### Compatibility

Back-compatible with v2.0; no migration required.

## [2.0.2] — 2026-09-15 — "Every task has a beginning and an end — release ledger correction"

Patch release for the task lifecycle timestamps shipped in 2.0.1. This release
anchors the merged production history with an immutable tag after the 2.0.1
branch was squash-merged.

## [2.0.1] — 2026-09-14 — "Every task has a beginning and an end"

A patch release adding task lifecycle stamps to the opchain plugin. Every task
now begins and ends with the local date, time, and IANA time zone.

### Fixed

- **Task lifecycle context.** The first `SessionStart` hook emits `Task started:`
  before checkpoint context, and a dedicated `Stop` hook emits `Task ended:`
  independently of next-skill suggestions.

### Compatibility

Back-compatible with v2.0; no migration required.

## [2.0.0] — 2026-09-14 — "The shared runtime"

Adds oc-update, oc-hindsight and oc-evolve, bringing the catalog to 36 skills
and 16 plugin commands. The shared runtime includes atomic checkpoint saves,
machine-local tracking consent, explicit Git enrollment and candidate receipts,
complete runtime packages and recorded task evidence for reviewed learning.
The release includes the verified 1.9.2 repairs and four simulation findings,
Slate and Emerald site design, the comparison refresh and 15 demo scenarios.

The updater installs complete skill folders, backs up replaced files and keeps
saved progress, local consent and unrelated skills. Users on 1.9 or earlier can
bootstrap the updater with the copyable prompt on the install page.

Learning starts off. Provider access, separate evaluator sessions and an external
reviewer must be configured by the team. Context delivery is explicit. Demo
scores are scripted examples; they are not real provider improvement evidence.
Checkpoint wire remains 1.1. Wire 1.2 migration and the repository split are not
part of this release. Broader provider and native-host acceptance remains tracked
in the release record; this release does not claim that those checks passed.

## [1.9.2] — 2026-09-13 — "Verified handoffs"

Continues the 1.9.1 audit repairs with executable verification and shared state.
The maintainer selected 1.9.2 for the complete approved remediation scope,
including the additive local tools listed below. Release artifacts and staging verification are recorded separately from production deployment.

### Fixed

- Local MCP rejects symlinked skill entry points and reference paths outside the
  skill tree; reference reads must match the startup manifest and content digest.

- Commit verification checks the actual staged candidate at the Git commit
  boundary, including partial staging, compound commands, alternate repositories
  and linked worktrees. Receipts bind the candidate, repository and declared policy.
- Required PR/deploy evidence and release checks reject missing or invalid results;
  compliance remains warn-only. Release phases and monitoring-baseline policy agree.
- Local MCP retrieves bundled references and persists provider-issued sessions and
  typed checkpoints. Atomic writes and revision checks protect concurrent updates;
  lifecycle hooks distinguish fresh verification from old records.
- Telemetry consent stays local rather than following a cloned checkpoint. Field
  validation, aggregate/export privacy rules and PM retry/revision identities are explicit.

### Added

- Explicit `/oc-enroll` setup plus packaged verification runtime, with path-safe
  installation and a refusal to overwrite foreign hooks.
- Runnable prompt evaluation and cost checks with versioned baselines, failure
  artifacts and a bounded HTTP adapter; live-provider certification is separate.
- Local telemetry event/aggregate/export commands, delivery-capability diagnostics,
  a dependency-included local runtime and optional bounded execution kits.

### Compatibility and security posture

**Migration/setup required before relying on the new behavior.** All 33 skill
versions move together; no skills are added. The wire protocol remains 1.1, with
an additional typed state contract for consumers that require validated evidence.
Re-enroll each target Git repository. Old handwritten checkpoint PASS values do
not replace executable receipts; configure required checks in `.bugcheck.json`.
Obtain a fresh local MCP session when migrating from the process-local provider,
and explicitly enable telemetry locally. Legacy records may need fresh producer
runs to satisfy typed consumers. Local durability requires macOS lockf or Linux
flock; native Windows support is absent. Local hooks are bypassable, hosted state
is advisory, and execution kits declare `isolation:none`. Remote protected CI,
live PM/provider delivery and deployment remain separate release gates.

Hindsight/Evolve and the repository split remain outside this release's scope.

## [1.9.1] — 2026-09-13 — "The chain holds"

A patch release: no new skills, commands or checkpoint fields. The 2026-09-11
skill-chain audit (`docs/audits/2026-09-11-skillchain-2.0-audit.md`) upheld 484
findings against the 2.0 chain at v1.9.0: the one mechanical gate opchain ships
could be walked past or deadlocked, the checkpoint tooling misreported state, and
the skills described handoffs, gates and reads their siblings did not back. This
release makes the documented chain true. Every change passed one test — does it make
documented behaviour true, or correct a document to match real behaviour? — and
anything that failed it is deferred to v2.0 (internal plan:
`docs/plans/2026-09-12-v1.9.1-skillchain-integrity-release-plan.md`).

### Fixed

- **Commit gate (plugin) — the tree hash is mandatory, and the documented schema
  passes.** `hooks/pre-commit-gate.cjs` allowed a PASS with no `verified_tree` for
  10 minutes, so a recent PASS also covered edits made after it. It now denies any
  PASS without a tree hash, at any age; reads `skill_state.last_run.verdict` (the
  shape oc-bug-check's SKILL.md documented, which the gate previously ignored); and
  denies when recorded verdict fields disagree. **Stricter:** a checkpoint that
  records a verdict but no `skill_state.verified_tree` is now denied where it used
  to pass for 10 minutes — re-run `/oc-bugcheck` so the run records the tree.
- **Commit gate (plugin) — a wrapper's re-scan covers only what it runs.** Once a
  wrapper (`sh -c`, `bash -c`, `eval`, `… | sh`) appeared anywhere in a command,
  the gate re-scanned the *whole* command for `git commit`, so quoted data — a JSON
  dry-run payload piped into the gate — plus an unrelated `sh -c` on the next line
  was denied as a commit. The re-scan now covers the wrapper's own command, plus
  anything piped into it or fed to it by a here-doc. **Stricter:** wrappers are
  found in the same command position as `git`, so `FOO=1 bash -c '…'`,
  `/bin/sh -c '…'`, `nice sh -c '…'` and `then sh -c '…'`, which each committed
  past the gate, now deny. The prefix grammar no longer backtracks
  exponentially (26 × `time` outran the hook's 10s timeout), and quote spans
  follow bash's rules: `\'` inside single quotes is not an escape, so
  `echo 'a\' ; git commit …` no longer hides a commit.
- **Commit gate (plugin) — commands are also read the way bash reads them.**
  Quoted text was data to every matcher, but bash reads inside it, so each of
  these committed past the gate: `echo "$(git commit -m x)"` and
  `` echo `git commit -m x` `` (substitutions run inside double quotes and
  unquoted here-documents); `\git commit`, `"git" commit` and `\sh -c '…'`
  (quotes are removed before the command is looked up);
  `find . -exec sh -c '…' \;`; `sh -c 'true;git commit …'`; and a commit after
  an apostrophe in a comment or in `<<'EOF'` prose, where `don't` opened a quote
  bash never saw. The gate now reads each command a second time with bash's
  quoting rules and treats a commit found by either reading as a commit, so no
  command it denied before is allowed now. Quoted here-document prose,
  `echo "use git commit"` and `grep 'git commit'` stay data. **Stricter:** these
  forms deny; `--no-verify` counts only where both readings see it outside
  quotes; and a command inside `"$(…)"` is judged like the same command outside
  it, so a dry run that pipes a payload naming `git commit` into `sh -c "…"` is
  denied there too.
- **Commit gate (plugin) — comments and here-document prose stay data.** Three
  data commands were denied as commits: `ls # then git commit later` (both
  readings read comments), `cat > notes.md <<"EOF"` prose mentioning
  `$(git commit …)` (the first reading lexed the body as shell), and a `"` in
  `"$(cat <<'EOF' … EOF)"` prose, which mis-paired every quote after it. What the
  bash-style reading knows now masks what the first reading lexes: a comment that
  could start no command is hidden from both, and a here-document body read only
  by a plain `cat` or `tee` — not piped, not grouped, and written to no file the
  command names again — is hidden from the first reading. Any other reader still
  has its body read as commands (`dash <<EOF`, `ssh host <<'EOF'`,
  `cat <<'EOF' | dash`, `cat > x.sh <<'EOF' … sh x.sh`), and a comment holding
  `;`, `&`, `|`, a group or a substitution is still read, because a shell can
  read `#` as a word. **Stricter:** `--no-verify` or `OPCHAIN_BYPASS=1` inside a
  comment (`git commit -m x # --no-verify`) was taken as an explicit bypass; it
  now denies.
- **Commit gate (plugin) — `exec`, `caffeinate`, `builtin` and `script` are
  transparent prefixes too.** `exec git commit` replaces the shell with git and
  committed past the gate; `exec` was simply missing from the prefix chain that
  already covered `nice`, `time` and `sudo`. So did `caffeinate git commit`,
  `builtin exec git commit`, `builtin eval 'git commit …'`, `exec sh -c '…'` and
  `script -q /dev/null git commit` (its log-file argument is a value token before
  git). Each was verified to create a real commit under a pty. **Stricter:** these
  forms now deny; `caffeinate git status`, `script … git log`, `exec ls` and
  quoted phrases like `echo "exec git commit"` stay allowed. `doas`, `chronic`,
  `unbuffer`, `watch` and `parallel` were probed too but were absent on the test
  box, so none could be confirmed to commit and none was added.
- **Commit gate (plugin) — tracking `.checkpoints/` no longer deadlocks the tree
  binding.** oc-git-ops and oc-checkpoint-protocol both tell you to track
  `.checkpoints/`, but a run must hash the tree before writing the checkpoint that
  carries the hash, and that write then moved the tree. In any repo that followed
  the docs, every honest PASS was denied as "the repo has changed", and re-running
  the gate moved the tree again. The opchain repo never saw it because it gitignores
  that one file, and so did the hook's fixtures. The gate and the documented tree
  recipe now both drop `.checkpoints/oc-bug-check.checkpoint.json` from the hash, so
  writing, rewriting or staging it no longer invalidates the PASS. Every other file,
  other skills' checkpoints included, still does. Record the tree with the updated
  recipe in oc-bug-check § Commit gate contract; a tree recorded with the old recipe
  in a repo that ignores the file is unchanged.
- **oc-bug-check** — the Checkpoint Schema documents `last_run_verdict` and
  `verified_tree`, and a new Commit gate contract section gives the exact tree
  recipe: `git add -A` into a throwaway index. The `/oc-bugcheck` command had said
  bare `git write-tree`, which misses unstaged and untracked files and so never
  matched a dirty tree. The hook suite now builds its accepted checkpoint from that
  section, so the docs and the gate cannot drift apart silently again.
- **oc-git-ops** — the Pre-Commit Gate note describes the tree-bound hook instead
  of a freshness window.
- **oc-git-ops** — `/oc-git-sync` runs the bug-check gate before it structures
  commits. It listed the commits at step 5 and the gate at step 6, an order the
  commit-gate hook refuses, since no PASS exists yet when the first commit runs.
- **oc-git-ops, oc-bug-check** — the FAIL guidance no longer presents
  `/oc-bugcheck bypass` as the override. It records the bypass; the commit still
  needs `OPCHAIN_BYPASS=1` or `--no-verify` to clear the hook. Corrected in the
  Pre-Commit Gate table and in the FAIL report template.
- **Checkpoint CLI — `status <skill>` reads its argument.** It printed the whole
  table and exited 0 whatever skill was named, so oc-deploy-ops' audit gate, which
  runs `status oc-security-auditor`, could not tell that no security assessment
  existed. It now prints that one checkpoint and exits 1 when there is none.
- **Checkpoint CLI — `update` operators combine in either order.** oc-git-ops'
  documented restamp, `--skill_state.merged_prs+:json={…}`, wrote a literal key
  named `merged_prs+` instead of appending. `+:json` and `:json+` now both append,
  a key still carrying an operator is refused, and oc-git-ops' recipe uses
  `:json+=`. An append adds one element, as documented.
- **Checkpoint CLI — the validator accepts ISO-8601 offsets** (`+00:00`) as well as
  `Z`, and **warns** when status and blockers disagree: `blocked` with no blockers,
  or `complete` with an open user decision.
- **Checkpoint CLI — `doctor` catches more drift.** It validates each file against
  its real path, so a filename that does not match its skill is now reported; it
  flags a `verified_for_sha` that is not in HEAD's history, the stale PASS a squash
  merge leaves behind; and it reports every missing `generated_files` path, not just
  the first three under ten fixed prefixes. `status --brief` skips actions whose PR
  already merged, as `next` does. A scaffolded checkpoint takes its project name
  from `package.json` instead of always writing `opchain.dev`.
- **Checkpoint merge driver** — a one-sided telemetry update (`last_run`,
  `run_history`, …) is no longer discarded when the other side has the newer
  `updated_at`. Newer-wins now applies only when both sides changed that field.
- **Session-state hook (plugin)** — a `{ text, done_when }` next action renders as
  its text instead of `[object Object]`, and "next" is the most recently touched
  in-progress work rather than the first file alphabetically, skipping work already
  awaiting your decision.
- **oc-git-ops, oc-repo-ops** — a pre-PR PASS counts only when `verified_for_sha`
  equals the branch HEAD; oc-repo-ops defines "stale" the same way.
- **oc-deploy-ops** — the audit gate is labelled agent-executed, reuses an audit only
  if it covered the deploying SHA's runtime code, blocks when no security assessment
  is on record unless a waiver is recorded, and hands off to `/oc-security posture`
  instead of an undeclared verb.
- **Every handoff names a verb its target declares, and every menu verb is declared.**
  Fifteen handoffs named subcommands the target documented but did not declare in
  `commands:` (`/oc-audit pre-deploy`, `/oc-security posture`, `/oc-deploy prod`,
  `/oc-release verify`, `/oc-scale loadtest`, …); the sixteenth, `/oc-security
  pre-deploy`, was repointed earlier in this release. Frontmatter now declares every
  verb in each skill's own command menu, 84 new declarations in all (222 → 306),
  including `/oc-deploy rollback`, `/oc-deploy env` and `/oc-audit fix-all`, each
  already documented in its skill's command menu; `/oc-deploy env` and `/oc-rev-spec`
  also gain behaviour text. `/oc-rev-spec`, which the skill's description and the site
  already advertised, is declared as a root verb. Menu-only root verbs are not
  declared, since a new root verb is a minor-release change: `/oc-export-spec`,
  `/oc-punch-list`, `/oc-git-init`, `/oc-git-status`, `/oc-git-convention`,
  `/oc-stack-compare`, `/oc-rev-status`, `/oc-rev-diff`, `/oc-df-status` and
  `/oc-df-resume` are now documented as plain requests. `/oc-rollback` and
  `/oc-git-commit`, which no skill declared, now read `/oc-deploy rollback` and
  `/oc-commit`; oc-deploy-ops hands off to `/oc-monitor health` instead of an
  undefined `/oc-monitor verify`. oc-git-ops, oc-stack-forge and oc-ux-engineer title
  their menus with their declared `/oc-git`, `/oc-stack` and `/oc-uxe`. The production
  deploy verb is `/oc-deploy prod` everywhere; bare `/oc-deploy` is the menu.
- **orchestrator.md — the map covers the catalog.** Upstream/Downstream rows for
  oc-checkpoint-protocol, oc-claude-api, oc-agent-forge, oc-rag-forge, oc-prompt-ops,
  oc-signal-forge, oc-modularize-ops and oc-fleet-ops; Handoff Points rows for the
  AI-app branch, the model-migration eval, validated signals and the
  modularize → migration → fleet chain. §7 is generated from frontmatter: 11 of 32
  blocks had drifted. `npm run check-skill-contracts` (in `pretest` and `prebuild`)
  fails when a cited verb is undeclared or §7 drifts. oc-code-auditor's description takes §7's routing wording
  back ("escalate to oc-bug-check / oc-security-auditor") and drops "security
  audit", which collided with oc-security-auditor.
- **oc-checkpoint-protocol matches the tooling.** Staleness is per status (7 days
  `in_progress`, 14 `complete`, 3 `blocked`), not 7 days regardless; restart archives to
  `.checkpoints/history/`, as `checkpoint reset` does, instead of a `.bak` file; `status`
  is documented as not rendering `pm_refs`, which it never did; `doctor --online`
  compares against the approved release baseline, not local HEAD; `/checkpoint` is
  described as the prose convention it is; the undefined `resumed_from` field, the
  nonexistent enterprise scenarios and the pre-1.0 "Today" section are gone; and the
  Cross-Skill Reads table matches the orchestrator map. The "never read `skill_state`"
  rule now matches the chain as built: a key its owner documents for siblings (the
  commit gate's oc-bug-check fields, for one) is a published contract; the rest stays
  private. The PM-MCP deferred-write fields are listed as optional. `references/INTEGRATION.md`
  falls back to editing the JSON when the CLI is absent and mirrors oc-app-architect's
  real gates and progress table.
- **Commit gate (plugin) — 60-second timeout.** The gate hashes the full working tree on
  every commit, and a hook killed at the old 10-second limit writes no deny, so a slow
  repository could commit unchecked. The longer limit narrows that window; a gate run
  slower than 60 seconds still allows. Nine gate behaviours with no test gained cases
  (array or invalid checkpoint, `.opchain/` enrolment, `OPCHAIN_GATE=1`,
  `OPCHAIN_BYPASS=1`, the `verdict` and `verified_for_tree` aliases, `xargs`, `sudo`).
- **Plan & design skills say what they do (Sprint 5a).** oc-app-architect runs the
  Design Evaluator itself on UI sprints (`/oc-uxe attach`) instead of waiting for an
  "auto-attach" nothing performed, and ITERATE/FAIL map the same way on both sides.
  oc-reverse-spec and oc-dash-forge write inside the project instead of claude.ai
  sandbox paths; reverse-spec hands off by copying its specs to `spec/` (asking before
  overwriting) and running `/oc-roadmap`. Spec numbering agrees everywhere (09
  documentation plan, 10 cost estimate, 11 AI architecture). oc-dash-forge's
  checkpoint follows the protocol and names its real upstream skills; oc-stack-forge
  no longer claims app-architect uses its build ordering. oc-ux-engineer's phases are
  `[plan, build]`, matching its build loop. 70 findings fixed, 7 already fixed.
- **Gate and assurance skills say what they do (Sprint 5d-1).** oc-bug-check's
  private-key grep actually matches PEM and PGP headers (it was BRE and never
  did); its verdicts are PASS, FAIL or UNSUPPORTED as the commit gate reads them,
  and a bypass is `OPCHAIN_BYPASS=1` or `--no-verify`, never the record alone.
  oc-orchestrator's ranking matches `checkpoint.mjs next`, its CLI steps apply only
  where the CLI exists, and its memory/session-file and per-app filename text is
  gone. Cross-skill reads in oc-code-auditor, oc-security-auditor,
  oc-security-hardening and oc-compliance-ops use fields their owners publish;
  oc-compliance-ops says no capture allowlist exists rather than implying one.
  60 findings fixed, 15 already fixed.
- **AI-native and instrumentation skills say what they do (Sprint 5c).**
  oc-agent-forge, oc-rag-forge, oc-prompt-ops and oc-cost-ops no longer claim
  oc-deploy-ops gates production on their suites; `/oc-prompt regress` and
  `/oc-cost gate` are agent-driven PR-time checks, not required CI jobs, and the
  nonexistent `npm run oc-prompt` recipe is gone. Siblings read model routing from
  oc-claude-api's `context_primer.key_decisions` and `11-ai-architecture.md` (not
  its private state or an unproduced `05-llm-design.md`). The `cost` block lives in
  the oc-cost-ops checkpoint, with `cost_per_eval` documented in oc-prompt-ops'
  baseline. oc-telemetry-ops documents the four verbs `scripts/telemetry.mjs` has;
  oc-signal-forge's Evaluator loop is capped at three rounds like its siblings.
  44 findings fixed, 6 already fixed, 2 deferred to the release tooling.
- **Build & integrate skills say what they do (Sprint 5b).** oc-modularize-ops,
  oc-migration-ops and oc-fleet-ops share one named artifact,
  `modularization/module-map.json`, with its shape written on every side; migration
  plans the code move for every module and holds only live cutover (and fleet only
  deploy) until `equivalence_verified`. oc-api-dev's drift check and oc-scale-ops'
  budgets are described as recommendations oc-deploy-ops does not enforce, and
  duties oc-monitoring-ops never took on are gone. Sandbox paths, undefined keys and
  a false "fixtures are gitignored" claim are corrected; abandon archives to
  `.checkpoints/history/`. 55 findings fixed, 8 already fixed, 7 won't-fix.
- **Ship-side skills and the orchestrator map say what they do (Sprint 5d-2).**
  oc-release-ops describes the real release order: a minor release flips the probed
  site surfaces in the release PR with the CHANGELOG heading, before the tag (CI's
  surface check requires it); a patch keeps product PR → tag → site PR; deploy always
  follows the tag. Its verify gate splits pre-tag from post-tag checks, its drafts
  match the hero-card changelog and five-hero rule, and `version-locations.md` is
  rebuilt from the surface checker. oc-deploy-ops runs the project's deploy script
  when there is one, detects `wrangler.jsonc`, and hands post-deploy checks to
  `/oc-monitor health`. A failed `/oc-docs verify` now clears `verified_for_sha`
  and blocks the PR at oc-repo-ops. oc-git-ops commits the docs edits before the
  readiness check and records UNSUPPORTED. orchestrator.md carries a routing row
  for every skill, the "release PR merged → `/oc-git-release`" handoff, and the map
  rows the other sweeps made stale. 67 findings fixed, 20 already fixed.
- **Every cross-skill edge is documented on both sides (Sprint 5 exit).** The
  reciprocity pass the 2026-09-11 audit never completed found 66 edges one skill
  documented and the other did not; 62 now carry the reverse row (oc-reverse-spec
  and oc-app-architect gain Read-by tables) and 4 false claims are gone, including
  the orchestrator map's app-architect → migration-ops edge, which runs the other
  way. Tri-agent skills describe the Verifier/Evaluator's separation as a
  same-session discipline, not a separate agent; `remediation_owners` is described
  as the optional `.opchain/pm.yaml` key it is; oc-monitoring-ops' description
  carves out oc-telemetry-ops.
- **The catalog is reachable (Sprint 6).** The MCP `route` tool resolves a natural
  request to every one of the 32 invocable skills (17 before), mirroring
  orchestrator.md §4, with collisions resolved deliberately ("tag the release" →
  oc-git-ops `/oc-git-release`, "build an agent" → oc-agent-forge, "kubernetes" →
  oc-fleet-ops) and pinned in tests. `/pipeline-builder` builds from the live
  catalog instead of a v1.5 table: it always includes the commit and pre-PR gates,
  and its generated CLAUDE.md describes them as they run. The plugin README lists the
  twelve registered slash commands and why only those ship. **Plugin
  `next-suggestion`**: a handoff to a skill with no plugin command is suggested by
  name instead of re-targeting the skill that just finished. The routing eval covers
  every skill, grades all collision cases with `llm_judge`, and fails on any miss.
- **orchestrator.md §7 backfill and the F6 release-surface procedure.** Two post-1.9.0
  changes to shipped text (#482, #484) that this section never recorded.
- **Every skill points at its bundled checkpoint protocol.** 29 Checkpoint sections
  never named `references/checkpoint-protocol.md`; they do now.

### Compatibility

**Skill and on-disk checkpoint compatibility:** back-compatible with v1.9.0. All 33
skills lockstep-bump to `1.9.1`; no checkpoint field, command, route or flag that
1.9.0 shipped is removed, and no checkpoint file needs migration. What behaves
differently:

- **The commit gate is stricter.** A PASS must carry `skill_state.verified_tree` for
  the tree being committed, at any age — a PASS without it was allowed for 10 minutes
  and is now denied (re-run `/oc-bugcheck`). The wrapper, prefix, quoting, comment
  and here-document forms listed under *Fixed* that used to commit past the gate now
  deny, and `--no-verify` or `OPCHAIN_BYPASS=1` inside a comment is no longer read as
  a bypass. The hook's timeout rises from 10 to 60 seconds.
- **Routing.** "Tag the release" routes to oc-git-ops (`/oc-git-release`), which owns
  the tag; oc-code-auditor's description no longer claims "security audit", which
  routes to oc-security-auditor. The MCP `route` tool now reaches every skill.
- **Verbs.** 83 subcommands that skills already documented are now declared in
  frontmatter, inheriting their parent verb's flag, and `/oc-rev-spec`, already
  advertised, is declared as a root verb (222 → 306 entries). Menu entries that were never commands
  (`/oc-git-status`, `/oc-export-spec` and similar) are documented as plain requests.
- **Checkpoint CLI.** `status <skill>` shows one skill and exits 1 when it has no
  checkpoint; the validator accepts ISO-8601 offsets and warns (never errors) on
  contradictory lifecycle states.
- **Release order** (repo governance, not a skill contract): a minor release flips the
  site's live-claim surfaces in the release PR with the CHANGELOG heading, before the
  tag; a patch keeps product PR → tag → site PR.

## [1.9.0] — 2026-09-02 — "Assurance and governed delivery ops"

Four new skills, catalog 29 → 33 (internal plan:
docs/plans/2026-08-28-v1.9-assurance-release-plan.md; roadmap
issues [#8](https://github.com/asfbay-bit/opchain-skills/issues/8)
[#9](https://github.com/asfbay-bit/opchain-skills/issues/9)
[#10](https://github.com/asfbay-bit/opchain-skills/issues/10)
[#11](https://github.com/asfbay-bit/opchain-skills/issues/11)):

- **oc-qa-ops** (`/oc-qa`) — test-pyramid design: coverage strategy,
  contract-test matrix, load-test planning. The strategy layer split out of
  oc-bug-check; writes `.opchain/qa.yaml`, which oc-bug-check's test check
  reads when present. Budget misses report as WARN by default; setting
  `coverage.enforce: fail` in the manifest (a human opt-in) flips a
  global-budget miss to FAIL at the commit gate, with the normal bypass
  protocol. No manifest, or an unparseable one, leaves oc-bug-check exactly
  as before v1.9.
- **oc-data-ops** (`/oc-data-ops`, tri-agent Designer/Builder/Contract-Verifier)
  — data pipelines: ingestion patterns, transformation layering, dbt, and
  observable data contracts (`.opchain/data-contracts/*.yaml`) with
  freshness/volume/schema verification.
- **oc-compliance-ops** (`/oc-comply`) — standing control register + audit-ready
  evidence bundles generated at deploy/release time. Activated per-project by
  `.opchain/compliance.yaml`; inert without it. Readiness and evidence, not
  certification.
- **oc-security-hardening** (`/oc-harden`) — the execution half of the security
  pair: oc-security-auditor assesses (`/oc-hardening`), this skill executes
  (`/oc-harden`) and maintains `.opchain/hardening.yaml`, adding a
  manifest-verify row to the oc-deploy-ops audit gate when present.

**Changed (deliberate, the one non-additive edit):** oc-security-auditor's
trigger phrases were re-pointed at the new security pair split — "harden this"
now routes to oc-security-hardening (`/oc-harden baseline`), several assessment
phrases were recast in audit form ("audit the CSP policy", "review WAF rules",
"check TLS config", "is it hardened"), and "how would someone attack this" was
dropped. All slash-command triggers, `/oc-hardening` included, are unchanged.

Reciprocal edges (additive): oc-app-architect Phase 2 authors
`06-testing.md` via oc-qa-ops and gains a data-heavy discovery branch to
oc-data-ops (its Phase 6 Evaluator grades against qa.yaml budgets);
oc-deploy-ops' audit gate gains two conditional manifest rows;
oc-security-auditor hands findings to oc-security-hardening; oc-scale-ops
executes oc-qa-ops load plans; oc-signal-forge chains estate-level pipelines
to oc-data-ops — plus paired rows in eight more skills (oc-api-dev,
oc-code-auditor, oc-dash-forge, oc-integrations-engineer, oc-migration-ops,
oc-monitoring-ops, oc-release-ops, oc-stack-forge), fourteen in total. The
opchain plugin registers four new slash commands (8 → 12) and suggests the new
skills from its Stop hook.

**Release-assurance hardening (rides this release; repo tooling + CI, not
catalog-skill changes):**

- The release now dogfoods its new assurance rail: a repository-specific test
  pyramid and contract matrix live in `.opchain/qa.yaml`; the first
  `oc-security-hardening` remediation closes the hosted MCP checkpoint HIGH;
  and the compliance scope is explicitly recorded as none-yet rather than
  silently skipped.
- MCP checkpoint clients now call `create_checkpoint_session` and retain its
  private token; hosted tokens are HMAC-signed so invented values cannot read
  or pre-seed state. The server validates skill ids and HTTP origins, caps
  checkpoint state at 64 KiB and request bodies at 256 KiB, rate-limits session
  creation and writes, and expires state 30 days after its latest write. The
  signing key is a required hosted secret. Email-capture KV records now carry
  their documented 365-day TTL. `.opchain/hardening.yaml` is replayed after
  input generation immediately before deploy and against the live target.
- `npm run telemetry -- status` gains a liveness guard: `enabled=true` with
  no store on disk now reports `ENABLED — NOT RECORDING ⚠`, prints
  `⚠ LIVENESS FAIL` to stderr, and **exits 1** instead of reporting a healthy
  ENABLED state over a silent sink — the exact state that sat undetected for
  24 days in 2026-06/07. Scripted callers relying on exit 0 there will now
  fail; that is the point.
- `npm run check-release-tag` now names the deploy-freeze window: when the
  tagged catalog and the working tree agree on the lockstep version but
  disagree on skill *identity* (added, removed, or swapped skills — not just
  count), the check reports the tree as the *next* release still wearing the
  old number and prescribes `/oc-release bump` + `/oc-git-release` — never a
  re-tag; staging stays open. The deploy wrapper stops offering the untagged
  escape hatch in that state.
- 13 routing eval cases (`route-016`–`route-028`) added to the
  `/oc-prompt eval` goldset (`prompts/opchain-eval/`), covering the four new
  skills and the near-miss routes (`/oc-harden` vs `/oc-hardening`, api-dev
  vs data-ops schema drift, SOC 2 assess vs evidence, qa-ops load-planning
  vs scale-ops execution).
- The full GitHub Actions surface becomes a locally runnable release sequence:
  `scripts/release-sequence.mjs` (repo-internal, not part of the catalog) maps
  every workflow to a named step across three stages (pre-merge / pre-tag /
  post-deploy) with fail/warn classes, and `tests/release-sequence.test.js`
  fails CI if a workflow is ever added without a ledger entry. Manual deploys
  no longer depend on Actions firing to be fully verified.
- The pre-tag sequence's machine-readable tag probe now actually emits JSON;
  its intended `missing-tag` success condition is covered by regression tests
  instead of failing on human-formatted output.
- The MCP Registry publisher now uses the real non-mutating `validate` command
  and preserves the established `io.github.asfbay-bit/opchain-skills` identity
  after the source-repository ownership transfer. Authentication uses the
  existing fine-grained `asfbay-bit` mirror token; the now-invalid source-repo
  OIDC permission is removed.
- Three CI pins so load-bearing catalog text cannot be silently edited away:
  the boundary cross-references in `description:` frontmatter
  (`tests/routing-disambiguation.test.js`), the not-certification /
  not-legal-advice / redaction / no-offensive-testing lines
  (`tests/liability-disclaimers.test.js`), and the telemetry liveness guard
  (`tests/telemetry-status.test.js`).
- Manifest-driven execution now states its trust boundaries: hardening checks
  forbid shell execution and cross-origin/path escape, data invariants compile
  expression-only predicates under read-only query guards, and compliance
  captures default unknown commands/origins to explicit approval or a refused
  stub.

### Compatibility

**Skill and on-disk checkpoint compatibility:** back-compatible with v1.8.3.
All 33 skills lockstep-bump to `1.9.0`; no checkpoint-file migration, commands,
or routes are removed. **All MCP checkpoint callers must now call
`create_checkpoint_session` before `read_checkpoint` or `write_checkpoint`;**
client-invented tokens and the former shared `default` session are rejected as
a security fix. The 16 pre-v1.9 hosted checkpoint records are intentionally
deleted during rollout because they cannot be bound to signed sessions; local
on-disk skill checkpoints are unaffected. The other behavioural changes are the
oc-security-auditor trigger re-point and telemetry `status` exit code above.

## [1.8.3] — 2026-08-27 — "Open seams, closed ledger"

The first Apache-2.0 release, and the one that stops the release process from
lying about itself.

### Licensing

- The opchain skill catalog, plugin, and MCP tooling are licensed under
  **Apache-2.0** (decision recorded 2026-08-22; applied 2026-08-24).
  Releases up to and including **1.8.2** were published under MIT; every
  release from **1.8.3** onward is Apache-2.0. Copyright 2026 Aidan Elsesser
  and the opchain contributors — see `LICENSE` and `NOTICE` at the repo root.
- `LICENSE` and `NOTICE` now ship inside every distributed artifact — the
  skills zip, the plugin, and every machine-readable discovery surface — so a
  consumer who never visits the repo still receives the terms.

### The release ledger closes

An audit on 2026-08-26 compared `/changelog` to `git tag` and found **thirteen
shipped releases and three tags**. v1.0 through v1.7 all shipped untagged.
`publish-mcp-registry.yml` fires on `v*` tags, so ten releases never
republished the registry pointer; `/oc-release plan`, which reads
`git log <last-release-tag>..HEAD`, had been falling back to scraping the
changelog page.

The cause was structural, not careless. `oc-release-ops` handed off "the merge
/ tag" to `oc-git-ops` — **a skill with no tag verb.** The handoff named a step
that did not exist, and nothing checked whether it happened.

- **`/oc-git-release <semver>`** — oc-git-ops finally owns the tag. It refuses
  to tag an unmerged HEAD, a semver that disagrees with the lockstep catalog, or
  a tag that already exists (a published tag is never moved; cut the next patch).
- **`scripts/check-release-tag.mjs`** — asserts the lockstep catalog version has
  a signed tag that is an ancestor of HEAD, present as the same raw tag object on
  origin, and carries the reviewed `release-seal.json` baseline. The seal binds
  the catalog to the exact publisher-workflow digest and `server.json` registry
  payload; `--local` verifies both before a tag push can trigger OIDC publishing.
  Fails closed: a split catalog, stale seal, invalid signature, unreadable
  catalog, remote mismatch, or no git is a refusal, never a pass.
- **`npm run deploy` enforces it.** A production deploy is refused when the
  catalog version moved somewhere no tag follows. Scope is narrow on purpose —
  the guard reads the lockstep catalog version, so blog and hotfix deploys never
  trip it. A guard that fired on every deploy would be switched off within a
  month.
- **`/oc-release verify`** gained a matching gate row calling the same script, so
  the check you run and the check that blocks you cannot drift apart.
- **`.github/workflows/release-ledger.yml`** — daily backstop; one tracking issue
  when a shipped release has no tag.
- **A monotonicity guard on `publish-mcp-registry.yml`** — only the newest
  release tag may publish. This makes backfilling the ten historical tags safe;
  without it, pushing `v1.3.0` today would walk the public registry pointer
  backwards from 1.8.x.

Staging is deliberately exempt: you deploy staging to review a release *before*
committing to it, and tagging an unreviewed build is backwards.

### Repository seams (OSS split groundwork)

Five seam changes let the skills tree build and ship independently of the
private site tooling — prep for inverting the public mirror:

- Input-path overrides for every skills-tree reader (S1), so readers no longer
  assume a monorepo layout.
- Flag-registry drift checks split out of the product validator (S2).
- Internal identifiers scrubbed from shipped product text (S3).
- The site builds against a vendored skills tree (S4).
- `plugins/opchain/skills` materialised, retiring the last cross-boundary test
  read (S5).

### Changed

- `/changelog` roadmap data is sourced from **GitHub Issues instead of Linear**,
  with contact details kept out of public issues. v1.9 direction is set and v2
  theme voting is open.
- Vulnerability reports become GitHub security incidents rather than ordinary
  issues.
- `gray-matter` replaced with a minimal in-repo frontmatter parser, dropping a
  dependency from the build path.

### Fixed

- **Accessibility** — scrollable code blocks on `/install`, `/pipeline-builder`
  and `/security` are keyboard-focusable, so keyboard users can scroll them.
- **Site truth sweep** — fabricated claims, incorrect counts, and scattered repo
  links corrected and centralised.

### Security & dependencies

- Open Dependabot alerts cut from **60 to 6**. Astro migrated to **7.x**,
  unblocking the esbuild and sharp advisories; vite, postcss, undici, wrangler,
  js-yaml, nanoid, dompurify, brace-expansion, svgo and others bumped. The
  residue is blocked on upstream `@lhci/cli` transitive deps.

### Compatibility

**Back-compatible with v1.8.2.** All 29 skills lockstep-bump to `1.8.3`. No
checkpoint migration; no commands or routes removed. `/oc-git-release` is
additive. The one behavioural change is that `npm run deploy` now refuses an
untagged release — deliberate, with `OPCHAIN_ALLOW_UNTAGGED_RELEASE=1` as the
loud escape hatch.

**License change:** this release is Apache-2.0, not MIT. Prior releases remain
under the terms they shipped with.

## [1.8.2] — 2026-07-24 — "Enforcement that ships"

The catalog stops describing gates it cannot enforce and starts shipping one that
works. opchain now installs as a Claude Code **plugin** carrying executable hooks —
previously the bundle was markdown only, so every "auto-invokes" claim in it was
unenforceable everywhere except the opchain.dev repo itself.

### Added
- **Claude Code plugin** (`/plugin marketplace add asfbay-bit/opchain-skills` →
  `/plugin install opchain`). Ships three hooks and eight registered slash commands
  alongside the 29 skills. The skills-only zip is unchanged and still supported.
  - **Commit gate** (`PreToolUse`) — blocks `git commit` unless oc-bug-check
    recorded a PASS bound to the full working-tree state. Fails closed.
  - **Session state** (`SessionStart`) — surfaces stale checkpoints, open findings,
    and the next action, computed from `.checkpoints/` rather than asked for.
  - **Next-skill suggestion** (`Stop`) — when a skill finishes, names the one to
    invoke next. Fires on checkpoint *transitions*, not standing state; silent when
    nothing changed. Mute with `OPCHAIN_SUGGEST=0`.

### Fixed
- **oc-bug-check** — added Swift stack support and a terminal `UNSUPPORTED` verdict
  distinct from PASS; an unrecognized stack previously reported green on code it
  never read. Secret-detection greps were scoped to TypeScript/JS includes and so
  matched nothing in Swift, Kotlin, Ruby or Java — now unscoped, plus JWT (`eyJ…`)
  and `sk_test_` patterns.
- **oc-git-ops** — removed a paragraph claiming a `PreToolUse` hook enforced the
  pre-commit gate. That hook existed in exactly one repository; the claim shipped to
  everyone. The plugin now makes it true where installed, and the text says so.
- **Checkpoint staleness detection** — `doctor`/`status` only flagged
  `in_progress` checkpoints, so a `complete` one asserting a long-shipped release
  drew no warning for 30 days. Now status-aware across `in_progress`, `complete`,
  and `blocked`.
- **Checkpoint next-action drift** — the highest-priority ranks (`user_decision`
  blockers, `failed`/`blocked` status) bypassed the stale-work filter entirely,
  which is how `next` recommended tagging a release that had shipped twelve days
  earlier. Both now route through the filter.

### Changed
- **Honesty pass, all 29 skills + the shared `orchestrator.md`.** Every
  `Auto-invokes X` and `Trigger liberally` claim removed from frontmatter and the
  bundled protocol doc. Measured across 87 transcripts: zero of 54 skill
  invocations were autonomous, so those phrases described a mechanism that has
  never once fired. Replaced with "chains to (when you invoke it)" and an explicit
  note that cross-skill edges need enforcement outside the catalog.
- Lockstep patch bump: all 29 skills → `1.8.2`.

### Compatibility
- Back-compatible with v1.8.1. No checkpoint migration, no route/command removals.
  The plugin is an additive install channel; existing zip installs keep working
  exactly as before, minus the enforcement they never actually had.

## [1.8.1] — 2026-07-12 — "Checkpoint truth without the CLI"

Consumer repos no longer lose trustworthy project status merely because they do not
carry opchain.dev's optional checkpoint CLI.

### Fixed
- **oc-orchestrator** — treats direct `.checkpoints/*.checkpoint.json` reads as the
  authoritative fallback and no longer recommends a repo-local scaffolder where it
  cannot exist.
- **oc-checkpoint-protocol** — explicitly requires agents to corroborate directly
  read checkpoint state against specs, git, tests, and release artifacts; missing CLI
  output is neither a blocker nor product progress.
- Lockstep patch bump: all 29 skills → `1.8.1`.

### Compatibility
- Back-compatible with v1.8.0. Existing checkpoint files require no migration.

## [1.8.0] — 2026-07-04 — "The quality-gate rail"

Every PR now rides a documentation + hygiene rail before it opens. The catalog
goes from 27 → **29 skills**.

### Added
- **oc-docs-forge** (`/oc-docs`) — documentation generator for every PR: the PR
  body's required `## Documentation` section (long packets overflow to a PR
  comment with marker `opchain:oc-docs-forge:pr-docs`), README/catalog/product-doc
  upkeep, changelog + ADR notes, and freshness/drift review (`/oc-docs upkeep`).
  Auto-invoked by oc-git-ops before PR creation and by release flows before
  release PRs. "No docs needed" is valid only with evidence — silence is not a pass.
- **oc-repo-ops** (`/oc-repo`) — repository hygiene and PR readiness gate:
  verifies the docs packet exists and is current, generated files + catalogs are
  in sync with source, git state is clean, and `.gitignore` policy holds. Fails
  closed and blocks the PR. Required every-PR order: oc-docs-forge → oc-repo-ops
  → oc-bug-check (already run at commit) → PR.

### Changed
- **oc-git-ops** — gains the pre-PR gate: auto-invokes oc-docs-forge then
  oc-repo-ops before every PR (mirroring the oc-bug-check pre-commit gate); the
  PR template gains a `## Documentation` section sourced from the docs-forge
  checkpoint; `.checkpoints/` is no longer gitignored by default (the checkpoint
  protocol tracks it unless the project opts out — oc-repo-ops enforces this).
- **oc-release-ops** — `/oc-release ship` invokes oc-docs-forge for the release
  docs packet before handing to oc-git-ops; `/oc-release verify` gains
  docs-packet and repo-readiness gate rows.
- **orchestrator.md** — pipeline map, upstream/downstream map, handoff points,
  routing tables, and ecosystem bullets gain the pre-PR gate rail (re-synced
  into every skill's bundled copy).
- Lockstep bump: all 29 skills → `1.8.0`.

### Not breaking
- Both new skills are additive gates. The `.checkpoints/` gitignore default in
  oc-git-ops flips to match the checkpoint protocol's documented tracking policy —
  a doc-consistency fix, not a contract change (the protocol was already the
  source of truth).

## [1.7.0] — 2026-06-26 — "Seams & Signals"

Seams between systems and the signals that prove they work. The catalog goes
from 24 → **27 skills**.

### Added
- **oc-signal-forge** (`/oc-signal`) — turns a *question* into a trustworthy
  metric: designs the instrumentation, builds the harvester + transform, and
  adversarially proves the signal answers the question before wiring it to a
  surface. The product-analytics backend none of the instrumentation skills
  owned (oc-telemetry-ops meters the pipeline; oc-dash-forge renders;
  oc-monitoring-ops watches prod). Designer/Builder/Evaluator loop.
- **oc-modularize-ops** (`/oc-modularize`) — decomposes a live monolith with
  **provably zero functionality or data loss**, using golden fixtures captured
  from real traffic as the equivalence oracle; refuses when modularization
  isn't warranted, then hands the bulk code-move + live cutover to
  oc-migration-ops's Structural type.
- **oc-fleet-ops** (`/oc-fleet`) — provisions, deploys, and operates
  one-or-more containers across self-managed environments (k8s/Nomad/Compose,
  IaC, on-prem VMs, GCE) — the bare-metal/self-managed territory oc-deploy-ops
  routes away. Mandatory dry-run/plan gate before any IaC apply.

### Changed
- **oc-deploy-ops** — Platform Matrix "What's NOT first-class" re-point: the
  bare-metal / VPS / multi-node row now routes to **oc-fleet-ops** (was the
  oc-migration-ops default pointer). deploy-ops and fleet-ops are peers —
  managed app → deploy-ops; self-managed fleet → fleet-ops.
- **oc-dash-forge** + **oc-monitoring-ops** — gain oc-signal-forge as the
  upstream that feeds validated metrics (dash-forge renders them;
  monitoring-ops enforces each signal's freshness SLA).
- Lockstep bump: all 27 skills → `1.7.0`.

### Not breaking
- No documented cross-skill contract was removed. The three new skills are
  additive; the oc-deploy-ops re-point only changes where bare-metal *routes*,
  a surface that was a default pointer, not a guarantee.

## [1.6.0] — 2026-06-25 — "The instrumented pipeline"

Cost + telemetry instrumentation. The catalog goes from 22 → **24 skills**.

### Added
- **oc-cost-ops** (`/oc-cost`) — LLM cost attribution per skill phase, budget
  gates in the checkpoint, model-tier routing recommendations, and a
  cost-regression gate that runs beside oc-prompt-ops's score gate.
- **oc-telemetry-ops** (`/oc-telemetry`) — opt-in, local-first usage metering to
  `.checkpoints/usage.sqlite`, with anonymized aggregates for the public
  `/dashboard`. Default OFF; content-free by schema.
- Checkpoint protocol **wire 1.1** — additive optional fields `cost`,
  `eval_scores`, `telemetry_handle`. Both `"1.0"` and `"1.1"` validate;
  oc-migration-ops sweeps existing checkpoints. Not breaking — old checkpoints
  stay valid and the fields are optional.
- oc-bug-check + oc-code-auditor now emit `eval_scores` against a stable rubric
  (binary verdict / letter grade unchanged — the score is additive, for trend).
- oc-monitoring-ops AI-app monitoring template (token rate, cost rate, eval
  drift, hallucination/refusal flags).
- oc-orchestrator `/oc-ops next` factors cost/budget (over-budget checkpoints
  sort first within a priority rank).

### Changed
- oc-prompt-ops: the `cost_per_eval` placeholder is now wired to oc-cost-ops
  (measured, not estimated) plus `budget_per_eval` / `regression_pct` config.
- Lockstep bump: all 24 skills → `1.6.0`.

### Not breaking
- No documented cross-skill contract changed. The wire 1.1 fields are optional
  and backward compatible; every prior checkpoint validates unchanged.

## [1.5.0] — 2026-06-22 — "Build the AI app"

Four AI-native skills added: **oc-claude-api**, **oc-rag-forge**,
**oc-agent-forge**, **oc-prompt-ops**. oc-stack-forge gained vector-DB packs;
oc-app-architect gained an AI-app `/oc-discover` branch; oc-code-auditor gained
an AI-safety rule pack. Lockstep bump: all 22 skills → `1.5.0`.

## [1.4.x] — 2026-06 — pack registry + governance + multi-mobile

oc-stack-forge pack registry (languages, frameworks, mobile, hosting), the
`governance:` frontmatter rollout, and v1.4.3 Codex / any-MCP-agent support.

## [1.3.0] — 2026-05 — PM-MCP runtime + release-ops

PM-tool MCP runtime across five skills, the platform menu
(Cloudflare/Django/Rails/Go/Rust), and **oc-release-ops** — opchain's own
release cadence, dogfooded.
