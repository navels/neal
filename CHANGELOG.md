# Changelog

All notable changes to neal are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
This project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html) as
a CLI contract. While neal is pre-1.0, minor versions may include breaking
changes. See [docs/maintenance.md](docs/maintenance.md) for the versioning and
dependency-update policy.

## [Unreleased]

## [0.8.3] - 2026-12-10

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.330` to `0.3.339` and `@openai/codex-sdk` from `0.171.0` to `0.174.0`. Re-qualified both native adapters with `neal compat`; no behavior change.
- Updated `ai` from `7.0.177` to `7.1.0` and `@ai-sdk/openai-compatible` from `3.0.93` to `3.0.99`.

## [0.8.2] - 2026-11-25

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.325` to `0.3.330` and `@openai/codex-sdk` from `0.169.0` to `0.171.0`. Re-qualified both native adapters with `neal compat`; no behavior change.
- `docs/providers.md` has a new "What a session inherits from your setup"
  section: which of your own Claude Code and Codex settings, hooks, plugins,
  and skills apply to neal's sessions on each provider. The line about
  "external provider plugins" is reworded to say that the set of providers is
  fixed (#132).

## [0.8.1] - 2026-11-17

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.316` to `0.3.325` and `@openai/codex-sdk` from `0.166.0` to `0.169.0`. Re-qualified both native adapters with `neal compat`; no behavior change.

## [0.8.0] - 2026-11-16

### Added

- Writer runs wait for provider-reported usage resets within six hours, then
  resume automatically through the existing resume path. Status and terminal
  output show the wait; three consecutive waits without progress stop the
  run. Compat runs never wait (#115).

### Changed

- neal now supports Node.js 22 and newer. `engines.node` is `>=22`, down from
  the `>=26.13.0` that 0.7.0 required. That floor had been raised
  automatically by weekly dependency updates, not on purpose, and npm
  silently installs an older neal for anyone below it. CI now runs on Node 22
  and 24 as well as the development version, and Renovate no longer updates
  `engines`. `engines.pnpm` is removed; `packageManager` pins pnpm for
  contributors.
- Scope review, final completion review, and `neal review` now deliver
  commit-range diffs as an index and numbered patch files for every reviewer
  provider. The reviewer `git_diff` tool and pasted range diffs are removed;
  OpenAI-compatible `read_file` supports byte-offset paging. Git 2.30 or newer
  is required for artifact creation (#116).
- All three adapters classify usage limits as `usage_limit`, with an optional
  reset timestamp in provider errors and status JSON. Codex usage-limit
  messages no longer consume transient API retries (#115).
- A run blocked at final completion review is now resumable. A plain
  `neal resume` runs the final review again on the same final commit; the
  reviewer still decides, the continue-execution count is kept, and a
  repeated request to continue with the cap unchanged blocks again. Resume
  refuses, changing nothing, unless `HEAD` is still the final commit and the
  worktree is clean, because the final review discards worktree changes when
  it finishes (an edited plan document is allowed only when the run does not
  squash on completion). The block reason no longer suggests
  `neal resume --message`, which this state doesn't accept, and names the
  config key when the continue-execution cap tripped (#116).
- README documents `neal.max_review_rounds` (per scope, not per plan) and
  `neal.final_completion_continue_execution_max` (#116).
- Updated `ai` from `7.0.157` to `7.0.171` and `@ai-sdk/openai-compatible`
  from `3.0.81` to `3.0.91`.

### Fixed

- Whole-plan reviewers receive the complete aggregate diff even when it exceeds
  the former 200,000-character inline limit, avoiding final review loops caused
  by truncated evidence (#116).
- Provider failures that end a run now send a blocked notification regardless
  of error wording, including usage limits and rejected final-completion
  payloads. Provider-failure notification text is capped at 300 characters;
  the event log keeps the full reason (#115).
- `neal review` no longer fails with "neal review is read-only but the
  worktree changed outside its review artifacts" when the coder is
  `openai-compatible` and the repository does not ignore `.neal/`. Since
  0.7.0 the coder adapter wrote a resumable session mirror under
  `.neal/provider-sessions/openai-compatible/` for every draft turn, which
  the review's own unchanged-worktree check then rejected. Review draft
  turns are never resumed, so they now run with an ephemeral session that
  writes nothing.
- The Claude adapter now emits a `tool_started` event for every tool call,
  with the tool name and, where it has one, a bounded target: the file for
  file tools, the directory or glob for search tools (never the search
  pattern), the command for Bash. Before, it reported only Bash and write
  tools, and only on completion, so a Claude reviewer's reads left no trace
  in the run events, `neal status` saw no progress while it read, and the
  startup-silence watchdog had nothing to disarm it. Bash and write tools
  still produce `command_completed` and `file_changed` as before.

## [0.7.0] - 2026-11-04

### Added

- The OpenAI-compatible coder and planner now support session resume. Chat
  Completions has no provider-side session object, so neal persists its own
  message-history mirror under `.neal/provider-sessions/openai-compatible/`
  behind an opaque handle: `neal resume` continues an interrupted scope's
  conversation (including a partially completed tool loop or finalization
  turn) instead of redoing the scope from scratch. Scope boundaries still
  start fresh sessions, the reviewer stays stateless, and mirrors idle for 30
  days are swept when a new session starts. Contributed by @seytar (#85).

- `neal changes` shows what a selected run changed without hand-built Git
  ranges: committed changes since the current scope's recorded base,
  uncommitted worktree changes (neal-owned and admitted dirty paths filtered
  out), and a whole-run summary from `initialBaseCommit`, with `--run` and
  `--json`. When `HEAD` is not descended from the recorded base the range is
  reported as unknown instead of being attributed to neal. Contributed by
  @seytar (#83).

### Fixed

- A coder resume that fails with `session_unavailable` (a dropped Codex
  thread, or a missing, corrupt, or model-mismatched OpenAI-compatible
  session mirror) now routes to the orchestrator's fresh-session retry
  instead of failing the run with the dead handle still persisted.

## [0.6.13] - 2026-11-04

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.293` to `0.3.316` and `@openai/codex-sdk` from `0.161.0` to `0.166.0`. Re-qualified both native adapters with `neal compat`; no behavior change.

### Fixed

- A run could become permanently unresumable after a round that followed a
  fresh-session retry. The retry nulls both coder session fields, the next
  round then starts a fresh structured session, and the
  interactive-blocked-recovery dispositions and the coder-response persist
  wrote that new handle with a null `coderSessionProtocol`; every later
  coder-scope resume then exited with `Cannot resume coder scope session
  without coderSessionProtocol.` A shared `coderSessionFields` helper now
  owns the handle+protocol pair at every persist site, a save-time state
  invariant rejects an active handle without a protocol (matching the
  planner-side invariant), and state hydration heals already-corrupted run
  states so stuck runs resume again (#104).
- A Codex SDK stream parse failure (`Failed to parse item: ...`, seen when a
  command's output corrupts a `codex exec` event line) was classified by
  keyword-sniffing the embedded raw line — arbitrary command output could make
  it look like a permission or timeout error — and was never retried, failing
  the round even though a rerun usually succeeds. It now classifies as a
  retryable `api_error`, burns the normal in-round retry budget, and the
  embedded line is truncated to 400 characters in the error message (#105).

## [0.6.12] - 2026-10-08

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.287` to `0.3.293` and `@openai/codex-sdk` from `0.160.0` to `0.161.0`. Re-qualified both native adapters with `neal compat`; no behavior change.

### Added

- `providers.openai_compatible.structured_output_mode` (`json_schema` or
  `json_object`, default `json_schema`) for OpenAI-compatible endpoints that
  support JSON mode but not schema-enforced output, such as direct DeepSeek.
  In `json_object` mode neal asks for plain JSON, accepts a reply wrapped in a
  `` ```json `` fence, and checks it with the same protocol validator. The
  default is unchanged (#81).
- `neal usage` totals turns, tokens, and cost by provider and role for the
  current run, one run (`--run <run-id>`), or every run in the repo (`--all`),
  with `--json` for scripts. It reads each run's `events.ndjson`, so it covers
  whole runs, including unfinished ones. `RUN_METRICS.json` only has whole-run
  totals for finished runs (#82).

### Fixed

- OpenAI-compatible runs overstated cost. The AI SDK reports cached input as
  `inputTokenDetails.cacheReadTokens`, and the cost math never read it, so
  every cached token was billed at the full input rate. Agent loops resend the
  whole conversation each turn, so most input is cached: on an 80%-cached turn
  with cached input priced at a tenth of the full rate, the input cost came out
  about 3.6 times too high. Run metrics now also count
  cache writes and reasoning tokens from the same shape. Costs already recorded
  in old runs aren't recomputed.
- A run could finish even though a manual gate's results showed a failure. A
  gate's checks usually only prove the operator did the work, and once they
  passed, neal forgot the gate. Now the run keeps a record of each gate and
  shows it to the coder and both reviewers, who are told to read the results.
  On a failure, the coder either opens a new gate or splits the plan so the fix
  gets reviewed and the gate runs again (#87).
- When a gate's checks required success and the manual step failed, the run
  was stuck: the checks kept failing, and `neal resume --message` was refused
  while the gate was open. `--message` now closes the gate and passes the
  message to the coder (#87).

## [0.6.11] - 2026-10-02

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.280` to `0.3.287` and `@openai/codex-sdk` from `0.156.1` to `0.160.0`. Re-qualified both native adapters with `neal compat`; no behavior change.

## [0.6.10] - 2026-09-23

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.274` to `0.3.280` and `@openai/codex-sdk` from `0.154.0` to `0.156.1`. Re-qualified both native adapters with `neal compat`; no behavior change.

## [0.6.9] - 2026-09-20

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.269` to `0.3.274`. Re-qualified the native adapter with `neal compat`; no behavior change.

- A manual gate opens during the coder's first pass on a scope, before any
  review. A scope that both built something for the operator to use (a test
  harness, a procedure, a script) and gated on the operator using it handed over
  unreviewed tooling, and a buggy handoff looped gate, resume, coder fix, gate
  without ever reaching the reviewer. The planner now puts that tooling in its
  own scope ahead of the gate scope, the plan reviewer raises a blocking finding
  on a scope that does both, and a coder that lands in one returns `split_plan`
  instead of opening the gate. A plan authored `one_shot` may expand to
  `multi_scope` for this case only. `docs/plan-format.md` has a new "Manual
  gates" section and `docs/troubleshooting.md` covers the reopening gate. The
  `plan_author` (now 6), `plan_reviewer` (now 5), and `scope_coder` (now 4)
  prompt-spec versions bumped (#70).

## [0.6.8] - 2026-09-14

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.261` to `0.3.269` and `@openai/codex-sdk` from `0.153.4` to `0.154.0`. Re-qualified both native adapters with `neal compat`; no behavior change.

## [0.6.7] - 2026-09-08

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.260` to `0.3.261` and `@openai/codex-sdk` from `0.153.2` to `0.153.4`. Re-qualified both native adapters with `neal compat`; no behavior change.

## [0.6.6] - 2026-09-04

### Fixed

- The read-only reviewer doctrine told every reviewer it had read tools and no
  shell. That's true for Claude and for OpenRouter models, but a Codex reviewer
  reads through a shell in a read-only sandbox, so a model that took the wording
  literally (`gpt-6-astra` did) had no way to open files and blocked every
  review. The doctrine now says read access may be a read-only shell and that a
  shell is for reading and searching only. The `scope_reviewer` and
  `completion_reviewer` prompt-spec versions bumped (#57).

## [0.6.5] - 2026-09-04

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.252` to `0.3.260` and `@openai/codex-sdk` from `0.151.0` to `0.153.2`. Re-qualified both native adapters with `neal compat`; no behavior change.

## [0.6.4] - 2026-09-04

### Fixed

- A planner block during `neal plan` no longer loses its reason. The planner's
  explanation is saved with the run and shown on the console, in the run result,
  and in `neal status`. The run result's next step now says a plain `neal resume`
  re-runs the planner when that's what the block needs, instead of the generic
  `--message` hint. A crashed round (a provider error or timeout) now prints its
  error on the console too, instead of a bare "Run failed."; `neal status`
  already showed it (#49).

## [0.6.3] - 2026-09-03

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.251` to `0.3.252`. Re-qualified the native adapter with `neal compat`; no behavior change.

## [0.6.2] - 2026-09-01

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.246` to `0.3.251` and `@openai/codex-sdk` from `0.149.1` to `0.151.0`. Re-qualified both native adapters with `neal compat`; no behavior change.

## [0.6.1] - 2026-08-28

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.240` to `0.3.246` and `@openai/codex-sdk` from `0.149.0` to `0.149.1`. Re-qualified both native adapters with `neal compat`; no behavior change.

### Added

- Operator guidance during a block can revise a later scope. When a
  `neal resume --message` directive calls for changing a scope after the current
  one, the coder rewrites that scope and neal validates and writes it into the
  plan, so the decision lands where the later scope runs against it instead of in
  a side note. The coder never revises the current or an earlier scope, and a
  consultant-injected directive can't trigger it.
- `neal.review_level` (`strict | moderate | lenient`, default `moderate`) sets
  how strict the scope and final-completion reviewers are about what rises to
  a blocking finding. Under every level a blocking finding must be reachable
  under the assumed trust boundaries, and `~/.neal/guidance/reviewer.md` can
  widen or narrow those boundaries or demote and promote finding categories
  without turning off the reachability filter, the adversarial stance, or
  blocking on reachable correctness failures. Blank means unset; any other
  unknown value fails `neal check`, fresh writer commands, and a `neal resume`
  that is about to resume writer work, before any run state is touched or an
  agent turn starts.
  The `scope_reviewer` and `completion_reviewer` prompt-spec versions bumped.

### Fixed

- A blocked run that exhausted the recovery turn cap and was then given a
  terminal directive resolving to `terminal_block` no longer fails to save. The
  terminal directive records one resolution turn past the cap, and the state
  invariant now allows that single extra turn (#37).
- `neal review` no longer fails with `ENOTDIR` when the runs directory holds a
  stray file such as macOS `.DS_Store`. Its read-only state check now looks at
  run directories only.

## [0.6.0] - 2026-08-25

### Fixed

- Final-completion review could exceed the reviewer provider's input limit
  because the completion packet embedded the run's whole verification-command
  history in both completion prompts, and `neal resume` rebuilt the same
  oversized prompt and failed the same way (#28).

### Changed

- The completion packet now carries a small verification tally (pass/fail/unknown
  counts plus the last 10 failing commands) and points at `events.ndjson` for the
  full record, instead of embedding every command (#28).
- Prompt inputs that grow with run length — operator guidance, agent-authored
  free text, changed-file lists, commit subjects, diff stats, and completed-scope
  history — are capped when the prompt is built, with a visible truncation marker
  (#28).
- A provider can declare a hard input limit (Codex is 1,048,576 characters). neal
  checks the prompt against it before the call and fails fast with a non-retryable
  `input_too_large` error that names the three largest sections. Codex's own
  over-limit rejection maps to the same error (#28).
- `neal status` explains an input-size failure and tells you to trim the named
  input and resume, rather than just saying to resume. Resume still runs and
  re-measures the prompt each time, so it works once the input is smaller (#28).
  See [docs/prompt-specs.md](docs/prompt-specs.md) for the prompt-size contract.
- Raised the default `final_completion_continue_execution_max` from 2 to 3, so
  the final-completion reviewer gets one more round to send the coder back
  before a run blocks for the operator.
- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.239` to `0.3.240`.
  Re-qualified the native adapter with `neal compat`; no behavior change.

## [0.5.1] - 2026-08-24

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.238` to `0.3.239`. Re-qualified the native adapter with `neal compat`; no behavior change.

## [0.5.0] - 2026-08-24

### Changed

- Updated `ai` from `7.0.65` to `7.0.73` and `@ai-sdk/openai-compatible` from
  `3.0.30` to `3.0.34`.

### Removed

- Removed unattended mode: the `--unattended` flag on `neal plan` /
  `neal execute` / `neal run`, the `agent.unattended` config key, the
  unattended prompt variants, and the persisted `unattended` /
  `unattendedAutoResumeCount` run-state fields (#22). There is exactly one
  block-recovery story: every operator stop lands in a controlled,
  operator-actionable state and the writer exits `2`. Interactive-recovery
  and top-level plan-review blocks accept `neal resume --message`; a blocked
  final-completion review stays blocked for status/artifact inspection.
  Migration: drop `--unattended` from scripts and `agent.unattended` from
  config, and have harnesses that need a hard verdict treat an exit-2 operator
  stop as a failure themselves (`neal compat` already does).

## [0.4.3] - 2026-08-24

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.237` to `0.3.238` and `@openai/codex-sdk` from `0.148.0` to `0.149.0`. Re-qualified both native adapters with `neal compat`; no behavior change.

## [0.4.2] - 2026-08-23

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.235` to `0.3.237`.
  Re-qualified the native adapter with `neal compat`; no behavior change.

## [0.4.1] - 2026-08-21

### Changed

- Updated `@openai/codex-sdk` from `0.147.0` to `0.148.0` and
  `@anthropic-ai/claude-agent-sdk` from `0.3.234` to `0.3.235`. Re-qualified
  both native adapters with `neal compat`; no behavior change.

## [0.4.0] - 2026-08-20

### Changed

- Updated `@anthropic-ai/claude-agent-sdk` from `0.3.227` to `0.3.234`.
  Re-qualified the native adapter with `neal compat`; no behavior change.
- Updated `ai` from `7.0.58` to `7.0.65` and `@ai-sdk/openai-compatible` from
  `3.0.27` to `3.0.30`.
- Anthropic Claude structured-advisor (reviewer) and repair turns now set
  `strictMcpConfig`, so MCP servers from the operator's user settings, plugins,
  and project `.mcp.json` no longer load into the read-only reviewer session.
  The `tools` allowlist never covered them, and they often include tools that
  write.
- `docs/providers.md` now states what the read-only reviewer invariant does and
  does not enforce per provider, that the reviewer shares the coder's checkout,
  and that the `neal review` draft round runs on the coder capability with
  read-only as a prompt instruction plus after-the-fact detection.
- `neal review` draft and reviewer prompts now require plain-language wording
  in the summary, findings, warnings, and accepted `finalMarkdown`: short
  sentences, everyday words, no undefined shorthand, with exact paths,
  identifiers, numbers, and SHAs preserved. The reviewer treats wording that
  breaks those rules as a revise reason.
- The scope reviewer now sees earlier accepted scopes' per-file diffs for any
  file the current scope diff touches again, under "Earlier-scope changes to
  files in this diff", and its doctrine says that weakening or removing a
  test, assertion, or check an earlier scope introduced is a blocking finding
  unless the plan calls for it. The reviewer continuity packet also lists each
  completed scope's changed files. Before this, the reviewer's only record of
  an earlier scope was the coder's summary, so a later scope could meet its own
  criteria by undoing an earlier one without the reviewer noticing. `scope_reviewer`
  prompt spec bumped to version 3. (#10)

### Fixed

- Structured-JSON repair could not recover a payload that was already valid.
  When a response had two `neal-json` blocks, the repair prompt got no JSON at
  all; the original response was cut at 12,000 chars, which truncated a
  nine-finding review payload mid-object; and a repair that answered with one
  ```json fence was rejected for the fence label alone. The repair prompt now
  receives the first block's JSON, the original-response bound is 60,000 chars,
  and a lone fenced JSON object is accepted with the same tolerance as a raw
  JSON object. (#11)
- `neal review` printed `claude --resume <id>` for every recorded session, even
  when the reviewer was `openai-codex` and the id was a Codex thread id that
  `claude --resume` cannot open. Rounds now record which provider owns each
  session, and the resume hint prints that provider's command (`codex resume
  <id>` for Codex, `claude --resume <id>` for Claude) or just the id when it
  has no command for the provider.

## [0.3.3] - 2026-08-14

### Changed

- Updated `@openai/codex-sdk` from `0.146.0` to `0.147.0` and
  `@anthropic-ai/claude-agent-sdk` from `0.3.220` to `0.3.227`. Re-qualified
  both native adapters with `neal compat`; no behavior change.
- Updated `ai` from `7.0.31` to `7.0.58` and `@ai-sdk/openai-compatible` from
  `3.0.12` to `3.0.27`.

## [0.3.2] - 2026-08-04

### Changed

- Updated `@openai/codex-sdk` from `0.145.0` to `0.146.0` and
  `@anthropic-ai/claude-agent-sdk` from `0.3.218` to `0.3.220`. Re-qualified
  both native adapters with `neal compat`; no behavior change.

## [0.3.1] - 2026-07-27

Initial release from the reset public repository.
