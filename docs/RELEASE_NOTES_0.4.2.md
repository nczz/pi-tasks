# pi-tasks 0.4.2

`pi-tasks` 0.4.2 removes duplicate evidence-reference input while preserving the evidence quality gate and semantic provenance contract.

## Evidence reference normalization

- Reuses nonblank top-level `references` when `quality.artifactRefs` is an empty array.
- Normalizes once before duplicate lookup, semantic assessment, and event persistence so the assessed input hash matches replayed state.
- Preserves explicitly supplied artifact references and caller-owned input arrays.
- Continues to reject empty or blank-only fallback references.
- Reuses an existing evidence ID when an identical normalized observation is submitted again.

## User acceptance guidance

- Defines reproducible user acceptance as a recorded reply that another person can inspect.
- Directs callers to cite that reply and name the verification action instead of asking the user to repeat approval.
- Keeps explicit `quality.reproducible: false` fail-closed before semantic assessment.

## Verification

- Automated release gate passed strict typecheck, Biome, 181 unit tests, 7 native extension tests against Pi SDK 1.10.0, build, source and dist imports, `npm pack --dry-run`, clean `pi-tasks-0.4.2.tgz` install/import, and dependency audit.
- Real Pi 1.10.0 with `openai-codex/gpt-5.6-sol` rejected future-expectation evidence without consuming an ID, accepted concrete evidence submitted with `artifactRefs: []`, persisted `artifactRefs: ["package.json"]`, and reused `E1` on an identical retry without creating `E2`.
- Pi process resume and fork replay retained the task, `E1`, decision, and blocker. `/tasks detail` rendered the blocker source, unblock condition, decision, and evidence; static and live doctor passed through Pi chat; `/quit` exited cleanly.
- Real Oh My Pi 19.8.14 persisted `omp_ephemeral` plan and evidence provenance, rejected unsupported future evidence, accepted the observed `0.4.2` result with an empty artifact list, and reused `E1`. Process resume, `/tasks detail`, static and live doctor, and clean `/quit` passed.
- A clean installed-package Pi smoke loaded `node_modules/pi-tasks/dist/index.js`, observed package version `0.4.2`, normalized the empty artifact list, recorded `E1`, and completed the task with its criterion satisfied.

npm publication is intentionally not part of this release preparation. The maintainer must publish `pi-tasks@0.4.2` manually after reviewing the GitHub release.
