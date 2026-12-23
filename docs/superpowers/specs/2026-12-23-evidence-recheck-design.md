# Passing evidence: one classifier recheck for uncertain evidence

## Intent

Avoid asking the agent to repeat work solely because the native classifier could not decide whether a reported result supports the claim. This is a bounded second look, not automatic acceptance. It does not rerun commands, tools or the caller's script.

## Approaches

- **Chosen: ask the same Pi classifier a focused follow-up.** One extra classification only for a valid `uncertain` result, using the original evidence. A differently framed question can clarify the claim-to-observation link; repeating the identical prompt at temperature zero may not.
- Ask a chat model for a second opinion: potentially more expensive and may change providers. Not chosen.
- Improve rejection diagnostics only: no extra inference, but every ambiguous result still goes back to the agent. Keep diagnostics as a complement, not a substitute.

## Contract

- Only a passing `task_evidence` request with a valid initial `pi_classifier` decision of `uncertain` qualifies. Leave initial support, substantive rejection (including `missing_observation`), structural validation and the existing chat/OMP paths alone.
- Ask the same classifier once, with the same untrusted record, to distinguish the claim, actual observation and whether the observation substantiates the claim. No added session history, execution, lexical shortcuts or inference from a nonempty field. Do not retry the follow-up through another model.
- Accept only a valid supported result at the existing 0.70 threshold, with matching provenance and input. Record the deciding assessment with an identifiable follow-up prompt version. Keep old records replayable without inference. Existing preflight, duplicate and stale-state checks remain in force.
- A valid second rejection still rejects. Failure or invalid follow-up data preserves the original rejection. Propagate cancellation, account for reported usage from both attempts, and never allocate an evidence ID on rejection. Explain uncertainty and insufficient support without claiming a nonempty result was absent or echoing private evidence.

## Verification

Use deterministic classifier fixtures to cover support, rejection, continued uncertainty, malformed results, provider failure, cancellation, usage totals, replay and the tool's mutation boundary. Run the package checks and report what ran in PR #20. Actual savings depend on live classifier behavior; the tests establish correctness, not a savings estimate.
