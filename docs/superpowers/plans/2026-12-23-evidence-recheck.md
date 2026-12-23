# Uncertain passing evidence implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give `task_evidence` one focused chance to resolve an uncertain Pi classifier answer without rerunning the agent's work.

**Architecture:** Keep the new question in `assessEvidenceSemantics`, on the same classifier and original record. Reuse typed result validation, usage merging, the existing provenance fields and the deterministic reducer. Keep the existing plan recheck independent.

**Tech Stack:** TypeScript, Node.js, Pi native model registry, Vitest.

**Spec:** [Approved design](../specs/2026-12-23-evidence-recheck-design.md)

## Global Constraints

- Retain the 0.70 threshold, native providers only, no retry of `unsupported` and no optional fallback to a different assessor.
- No inference on replay; no new required event fields. Propagate abort and reported usage.
- Update existing PR #20 only, without merging, force pushing or installing the fork.

## Review Focus

- Initial support or strong rejection: one call only.
- Repeated uncertainty: two calls, no acceptance.
- Invalid response, mismatched source or provider failure: preserve original rejection.
- Cancellation during retry: signal propagated and both reported usages counted.
- Persistence: one valid record on success; no ID consumed for a rejected submission.

---

### Task 1: Clarify uncertain classifier evidence

**Files:** `src/semantic-assessment.ts`, `src/reducer.ts`, `test/unit/semantic-assessment.test.ts`, `test/unit/tools.test.ts`, `AGENTS.md`, `README.md`, `docs/IMPLEMENTATION_SPEC.md`, `CHANGELOG.md`.

**Interface:** Keep `assessEvidenceSemantics(ctx: ExtensionContext, input: EvidenceAssessmentInput, signal?: AbortSignal): Promise<AssessmentRun<EvidenceSemanticAssessment>>`.

- [ ] Add failing classifier fixtures for the review cases, including a focused question and identical untrusted input. For `[0.5, 0.7]` assert `expect(calls).toHaveLength(2)` and `expect(run.assessment.decision).toBe("supported")`. For `[0.5, 0.5]` assert `uncertain` and no third call. Add tool tests for diagnostics, ID allocation and replay.
- [ ] Run `./node_modules/.bin/vitest --run test/unit/semantic-assessment.test.ts test/unit/tools.test.ts`; confirm missing recheck/diagnostic failures.
- [ ] Disambiguate claim and observation in one classifier-only follow-up. Validate the response before replacing the original result. Identify the deciding prompt in provenance. Preserve all reported usage and cancellation.
- [ ] Clarify the rejection in `validateEvidenceSemanticAssessment` without including user data.
- [ ] Run the focused tests again; expect all green.
- [ ] Document both the extra call and the rejection limits in the four contract/release documents above.
- [ ] Run `npm test`, `npm run typecheck`, Biome in read-only mode, `npm run test:native` with `PI_SDK_ROOT`, `npm run build`, the entrypoint import and `npm pack --dry-run`. Report live Pi coverage separately.
- [ ] Review the branch and resolve material findings before publishing.
- [ ] Commit only the approved files on `fix/low-confidence-semantic-recheck`.
- [ ] Push normally to `origin` and update `nczz/pi-tasks#20` with scope, checks and limitations. Verify the remote head and PR text.
