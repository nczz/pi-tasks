# pi-tasks 0.4.1

`pi-tasks` 0.4.1 prevents evidence and decision identifiers from restarting with the host process and safely recovers older sessions that already contain conflicting evidence IDs.

## Replay-safe identifiers

- Allocates evidence and decision IDs from committed records on the selected branch, including snapshot-only restores.
- Allocates after asynchronous semantic assessment so branch or state changes cannot reuse a stale process-local sequence.
- Reuses an existing evidence ID when the same observation is linked again instead of allocating a replacement ID.

## Legacy collision recovery

- Retains distinct same-task observations with deterministic aliases such as `E1~2` and `E1~3` without rewriting session events.
- Preserves identical retry deduplication and failed-evidence lineage.
- Quarantines ambiguous historical links so they cannot clear multiple failures, cross-link another step, or authorize ordinary completion.
- Surfaces review guidance through `/tasks detail`, `task_resume`, and `task_next`; explicit acknowledgement never clears failed observations.

## Host compatibility hardening

- Treats an all-blank host-serialized optional blocker object as omitted.
- Rejects partially populated blockers and meaningful blockers that do not belong to a blocked task.
- Prevents empty blockers from producing contradictory `task_next` and completion guidance.

## Verification

- Automated release gate: strict typecheck, Biome, 179 unit tests, 7 native Pi SDK 1.10.0 tests, build, source/dist imports, package dry-run, clean tarball install/import, and dependency audit.
- Real Pi 1.10.0: process restart continued `E1` to `E2`, decision allocation produced `D1`, checkpoint restored both records, and fork replay allocated `E3`.
- Real Oh My Pi 19.8.14: `omp_ephemeral` task creation, process resume, `E1` to `E2`, `D1`, and checkpoint restoration passed.
- Pi and OMP `/tasks`, static doctor, explicit live doctor, and clean `/quit` passed; both live probes reported unchanged task state.
- English Pi and Traditional Chinese OMP fixed prompts rejected future-expectation evidence and accepted the observed package version `0.4.1`.
- Packed `dist/index.js` loaded in a clean consumer and completed an installed-package task, evidence, checkpoint, and list smoke.

npm publication is intentionally not part of this release preparation. The maintainer must publish `pi-tasks@0.4.1` manually after reviewing the GitHub release.
