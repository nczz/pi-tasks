# pi-tasks 0.4.0

`pi-tasks` 0.4.0 makes semantic verification more reliable for both capable and weak models by reducing each step to a compact evidence contract and keeping final decisions deterministic.

## Compact evidence contracts

- Derives one versioned evidence slot from each step's ID, expected output, linked criteria, and verification hints without another model call.
- Exposes the current slot, claim, and required observation through `task_focus`, `task_resume`, and `task_next`.
- Binds omitted `task_evidence` step and criterion IDs to the current step while preserving explicit links for other targets.

## Typed semantic evidence assessment

- Classifies passing evidence across actual observation, source traceability, claim support, and contradiction absence.
- Derives `supported`, `unsupported`, or `uncertain` in deterministic code instead of accepting a model-authored final decision.
- Rechecks only low-confidence evidence axes once on the same Pi classifier. Substantive rejection, Pi chat, and Oh My Pi assessments are not retried.
- Rejects mismatched provider/model provenance, malformed judgments, stale input hashes, and inconsistent derived decisions before persistence.

## Bounded plan recovery

- Reassesses a plan step once in isolation only when low confidence is its sole rejection reason.
- Preserves the original fail-closed result when an optional recheck fails or returns invalid provenance.
- Reports all five plan judgments and confidences, combines usage across attempts, and propagates cancellation.

## Replay and compatibility

- Validates evidence contracts and typed judgments during reducer replay and snapshot restoration.
- Keeps older version 1/2 histories and snapshots without the additive fields readable through deterministic contract derivation.
- Keeps replay, rendering, branch navigation, completion checks, and static diagnostics model-free.

## Verification

- Full automated release gate: strict typecheck, Biome, 164 unit tests, 7 native Pi SDK 1.10.0 tests, build, source/dist imports, package dry-run, clean tarball install/import, and dependency audit.
- Real Pi 1.10.0 and Oh My Pi 19.8.14 semantic diagnostics, task lifecycle, current-step evidence binding, unsupported future-expectation rejection, concrete evidence acceptance, session resume, Pi fork replay, `/tasks`, and clean `/quit`.
- Fixed English and Traditional Chinese weak-model prompts passed with a real read-only version command returning `0.4.0`.
- Ordered-step rejection, duplicate evidence reuse, decision/blocker rendering, and a clean installed-package `pi-tasks@0.4.0` lifecycle passed.
