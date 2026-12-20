# pi-tasks 0.3.3

`pi-tasks` 0.3.3 hardens the event ledger, replay boundary, evidence lineage, and post-commit recovery contracts.

## Ledger and replay fixes

- Generates collision-resistant IDs for task events and compaction snapshots, including distinct writes in the same millisecond.
- Retains a new failed evidence occurrence after an identical earlier failure was superseded, while unresolved retries remain idempotent.
- Validates snapshot state and nested task references before replacement, preserving the last valid replay state when a snapshot is malformed.

## Mutation recovery fixes

- Reports a mutation as committed when later tool activation or UI refresh work fails, with explicit guidance not to repeat the committed call.
- Keeps blocked tasks selected so `task_resume` recommends `task_update` and renders the existing blocker instead of proposing a new plan.

## Verification

- Focused reducer, tool, replay, and event-ID regressions for all four fixes.
- Full automated release gate: typecheck, Biome, 119 unit tests, 7 native Pi SDK 1.10.0 extension tests, build, source/dist imports, package dry-run, clean tarball install/import, and dependency audit.
- Real Pi 1.10.0 and Oh My Pi 19.3.0 task creation, blocked-task recovery, static/live semantic diagnostics, `/tasks`, session resume, Pi fork replay, and clean `/quit`.
- Native semantic provenance persisted through Pi chat and OMP ephemeral assessment.
- Fixed English and Traditional Chinese weak-model prompts, ordered-step misuse, duplicate evidence, decision rendering, and blocker rendering.
- Packed `pi-tasks@0.3.3` extension smoke loaded from the clean consumer install and persisted active task `T1`.

npm publication remains a manual maintainer action.
