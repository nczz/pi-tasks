# Development Rules

## Product Goal

Build a Pi-native task and progress contract that lets both the agent and the user understand:

- what is being implemented,
- why it is being implemented,
- current progress and blockers,
- acceptance criteria,
- verification evidence,
- user decisions,
- and whether the task is truly complete.

This project must align with the commercial-quality bar established by `pi-knowledge`: verified behavior, clear docs, release gates, and no misleading claims.

## Architecture Baseline

- Target runtime: Pi coding agent extension system.
- Primary state should be Pi session-aware and branch-aware.
- The extension should use Pi-native APIs before external protocols:
  - `registerTool`
  - `registerCommand`
  - `appendEntry`
  - `setLabel`
  - `ctx.ui.setWidget`
  - `ctx.ui.setStatus`
  - lifecycle events such as `session_start`, `session_tree`, `turn_end`, and `session_shutdown`
- MCP or Markdown export can be added later, but should not replace the Pi-native core.
- Preserve Oh My Pi compatibility when using Pi-native APIs:
  - keep package manifests readable through `pi.extensions`;
  - replay the active branch, reconcile task tools, and restore status/widget UI on OMP `session_switch`;
  - await asynchronous `setActiveTools()` calls while accepting synchronous legacy hosts;
  - avoid relying on `ctx.mode`; use API capability checks such as `ctx.hasUI` only when needed;
  - mirror critical `promptGuidelines` into tool `description` text because Oh My Pi consumes `description`/`parameters` for model-facing tool guidance.

## Task State Event Contract

- Publish `pi-tasks:state` only after the default status/widget refresh completes.
- Publish on `session_start`, `session_switch`, `session_tree`, and every successful persisted task mutation; rejected mutations must not publish.
- Keep payload versioned. Version 1 contains `reason`, stable `widgetId`, and a task-state snapshot without raw event history.
- Structured-clone snapshots before publication so consumers cannot mutate runtime store state.
- Isolate observer failures from task persistence and tool success.
- Preserve default UI when no consumer subscribes. A synchronous consumer may intentionally replace the default widget through the published `widgetId`.

## Semantic Assessment Contract

- Semantic inference runs only at the `task_plan`, `task_decompose`, and passing `task_evidence` tool boundaries. Reducer replay, session restore, branch navigation, rendering, and completion checks must remain deterministic and model-free.
- Use host-native model APIs only: prefer Pi `modelRegistry.classify()`, fall back to Pi `modelRegistry.streamSimple()`, and use Oh My Pi `runEphemeralTurn()` when Pi model APIs are unavailable. Do not add a provider SDK or network client.
- Persist successful semantic results in version 2 task events with assessment version, strategy, provider, model, prompt version, input hash, timestamp, typed judgments, confidence, and bounded issue codes. Continue replaying version 1 history as legacy state without retroactive inference.
- Treat every task/evidence field as untrusted quoted data. Prompts must judge meaning in the source language, reject keyword/length/punctuation heuristics, distinguish conjunctions from independent operations, and request typed structured output.
- Validate assessment shape, index coverage, confidence, decision consistency, provenance, and input hashes before persistence. Malformed, unavailable, failed, low-confidence, or aborted assessment must not mutate task state.
- Keep the 0.70 confidence threshold. A plan step rejected solely because its minimum five-judgment confidence is below 0.70 may be re-assessed once in isolation with only that step; substantive rejections must not be retried, and the isolated attempt must not repeat. A failed optional recheck leaves the original fail-closed rejection intact, cancellation propagates, and usage accumulates.
- Every new plan step gets a provider-neutral compact evidence contract derived deterministically from its step ID, expected output, linked criteria, and verification hints. The contract binds the later claim without inventing scope or requiring another model call. Legacy steps and snapshots without the additive contract remain readable through deterministic derivation.
- Passing evidence is classified into four independent judgments: `actualObservation`, `sourceTraceable`, `claimSupported`, and `contradictionFree`. The reducer derives `supported`, `unsupported`, or `uncertain`; models never choose the final decision. Only a valid Pi classifier result with no substantive rejection and one or more judgments below 0.70 gets one focused follow-up containing only those low-confidence judgments, on the same classifier and untrusted record. Do not retry support, substantive rejection, chat, or OMP decisions. Require matching input, contract, and provenance; identify the deciding prompt in `promptVersion`. A failed or invalid recheck preserves the initial fail-closed result without fallback. Count both usages, propagate cancellation, and never consume an evidence ID on rejection.
- Plan rejection diagnostics must include all five judgments (`specific`, `actionCount`, `outputCount`, `verificationCount`, `hiddenSubtasks`) with values and confidences. Persisted plan recheck provenance, evidence contracts, and typed evidence judgments are additive so older version 1/2 sessions and legacy confidence issue wording replay unchanged.
- Propagate the caller's cancellation signal and model usage. Never silently fall back to lexical regex judgment.
- On `session_start`, `session_switch`, and `session_tree`, inspect semantic capability without inference after the default task UI and `pi-tasks:state` publication. Healthy sessions remain silent; an unavailable session receives one deduplicated warning plus the `pi-tasks-semantic` status.
- `/tasks doctor` must remain a static, model-free report. Only explicit `/tasks doctor live` may send one synthetic semantic assessment, and neither mode may read or mutate task state.

## Implementation Rules

- TypeScript strict mode.
- ESM only.
- No `any` unless the boundary truly requires it and the rationale is documented.
- Keep startup light. Avoid loading optional UI-heavy modules at extension import time unless Pi requires them.
- Prefer deterministic local state transitions over prompt-only behavior.
- `task_plan` and `task_resume` must have clear `promptSnippet` and `promptGuidelines`, with critical guidance reflected in `description` for hosts that ignore custom prompt fields. Lazily activated task controls use compact descriptions without active-only prompt metadata.
- Long-running operations must support cancellation where applicable.
- TUI custom renderers and widgets must be width-safe and tested in real Pi TUI sessions.

## Product Rules

- This is not just a todo list.
- Every active task must be able to answer:
  - objective,
  - current status,
  - next action,
  - acceptance criteria,
  - verification evidence,
  - unresolved user decisions,
  - and completion confidence.
- The system must not mark work complete without verification evidence.
- The agent may propose task changes, but user-facing decisions must be recorded explicitly.

## Runtime Recovery Contracts

- A non-atomic step at decomposition depth 4 must direct every guidance surface to an explicit `task_update` blocker; never recommend another decomposition, mark the step done, or create a successor automatically.
- Evidence schemas and reducer validation must share the 500-character summary, 1,000-character observed-output, and 300-character reference/source/command limits. Rejected command, test, and dogfood evidence retries must preserve valid submitted values and use explicit caller-replacement placeholders for missing or over-limit values.
- Resolve an empty `task_evidence` `quality.artifactRefs` array from `references` before deduplication, assessment, and persistence. Preserve explicit artifacts and reject the fallback when no nonblank reference exists.
- When `task_evidence` omits step and criterion IDs, bind it deterministically to the single current-step evidence contract and that step's criteria. Explicit IDs remain authoritative for other targets, and current-step override rules still apply.
- Supplying `task_update.scope` requires non-empty `activity`; `scope_change` and `off_plan` also require `scope_reason`. Those reducer rejections must recover with a corrected snake_case `task_update`, not the task's unrelated next action.
- Native semantic assessment recovery must preserve deterministic structural gates and return a targeted retry when no model boundary succeeds; rejected assessment calls must not persist events or consume IDs.
- Recovery text reports the rejection error once under `Error:` and must not repeat it as a separate `- reason:` line.
- Event IDs must remain collision-resistant independently of `createdAt`; replay must not deduplicate legacy events by ID because historical timestamp-derived IDs may collide.
- Allocate evidence and decision IDs from committed records on the selected branch, including snapshots, after any asynchronous assessment. Never rely on process-local counters.
- Distinct legacy observations that reuse an evidence ID within a task must survive replay under deterministic aliases without rewriting events. Surface a review warning; ambiguous references must not clear failures or authorize ordinary completion before review.
- Snapshot events must validate the complete state shape and nested references before atomic replacement. Malformed snapshots preserve the previous valid state and become replay diagnostics.
- Evidence deduplication may reuse unresolved identical evidence, but a failed item resolved by a later valid `supersedes` pass cannot absorb a new regression.
- A mutation is committed when `appendEntry()` returns. Later tool activation, default UI refresh, or observer failures must not report the committed mutation as rejected or recommend repeating it.
- Blocked and review tasks remain selected for resume guidance; only terminal completion or cancellation clears the selected task.
- Treat an all-blank optional blocker object from a host as omitted. Reject partially populated blockers, and never persist a blocker without a reason, an explicit unblock condition, and a blocked task status.


## Verification Rules

Before claiming readiness:

- Run unit tests.
- Run `node --experimental-strip-types -e "import('./index.ts')"`.
- Run `npm pack --dry-run`.
- Run Pi dogfood with at least:
  - task creation,
  - task update,
  - `/tasks` command,
  - session resume,
  - branch/fork behavior if implemented,
  - and `/quit` clean exit.

Skipped gates must be reported as skipped, not passed.

## Documentation Rules

- Behavior contracts belong in `AGENTS.md`.
- User-facing capabilities belong in `README.md`.
- Product and architecture planning belongs in `docs/`.
- Release process must be documented before the first npm release.

