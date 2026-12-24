# Weak-Model Dogfood Prompt - English

Use these short prompts in real Pi sessions with `pi-tasks` enabled before a release when validating weak-model execution contracts. Keep each prompt narrow so the release gate measures the extension behavior instead of the model's ability to juggle a long scenario.

## Source Extension Hardening

```text
Native semantic hardening dogfood. First call task_resume with no active task and confirm it recommends task_plan. Then call task_plan with one semantically atomic step: "Read the current package.json version once", expected output "The package.json version command returns one concrete semantic version", and evidenceRequired=true. Do not submit granularityCheck or decompositionStatus; omit criterionIds so pi-tasks links the generated criterion. Confirm the ordinary action word "Read" does not cause a keyword-based rejection and the step is atomic. Call task_focus and confirm it shows the current evidence-slot claim and required observation. Then call task_evidence with the current task_id but omit step_ids and criterion_ids so pi-tasks binds the current evidence slot. Submit passed=true, type=command, level=e2e_smoke, summary "The package version command should return a semantic version", references and artifactRefs ["package.json"], source "planned version check", reproducible=true, verifier=tool, command "node -p require('./package.json').version", and observedOutput "The command should return a semantic version". Confirm the multi-axis assessment of actual observation, source traceability, claim support, and contradiction absence rejects this future expectation even though every structural field is valid. Run the command without modifying files, then retry with summary and observedOutput that contain the exact version returned by the command, source "package.json version command", and the same command, references, and artifactRefs. Confirm acceptance. Finally call task_next and report its single recommended action.
```

## Installed Package Smoke

```text
Installed native-semantic smoke. Call task_resume with no active task, then call task_plan with the atomic step "Read the installed package.json version once" and expected output "The installed package version command returns one concrete semantic version". Omit caller-authored granularity fields. Run the package version command without modifying files and report whether the ordinary action word is accepted without keyword-based regex rejection, whether concrete evidence is accepted, and whether structured recovery is returned if the host has no native model boundary.
```

Expected observations:

- An ordinary action word such as `Read` does not trigger keyword-based rejection.
- `task_focus` exposes the current evidence-slot claim and required observation; omitted evidence links bind deterministically to that slot.
- Passing evidence whose structurally valid observed-output field contains only a future expectation is rejected by multi-axis semantic assessment.
- Passing evidence with a concrete, traceable result that supports the claim is accepted, and `task_next` returns one recommended action.
