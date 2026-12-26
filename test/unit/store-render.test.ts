import { describe, expect, it } from "vitest";
import { TASK_EVENT_CUSTOM_TYPE, type TaskEvent } from "../../src/model.ts";
import {
	buildTaskResume,
	formatStatusText,
	formatTaskFocus,
	formatTaskList,
	formatTaskNext,
	formatTaskResume,
	formatWidgetLines,
} from "../../src/render.ts";
import { replayBranchEntries, snapshotState } from "../../src/store.ts";
import { planAssessment } from "./semantic-fixture.ts";

const createEvent: TaskEvent = {
	version: 1,
	id: "T1-created",
	type: "task.created",
	taskId: "T1",
	createdAt: "2026-06-18T00:00:00.000Z",
	source: "tool",
	title:
		"A very long task title that must be truncated in narrow status displays",
	objective: "Test branch replay",
	acceptanceCriteria: ["criterion"],
	planSteps: [
		{
			text: "verify renderer",
			expectedOutput: "Renderer output includes task contract",
			criterionIds: ["T1-AC1"],
			evidenceRequired: true,
			allowedActions: ["render helper"],
			decompositionStatus: "atomic",
			granularityCheck: {
				isAtomic: true,
				reason: "Single render helper assertion",
				canBeDoneInOneAgentAction: true,
				hasSingleObservableOutput: true,
				hasSingleVerificationMethod: true,
				hasNoHiddenSubtasks: true,
			},
		},
	],
	activate: true,
};

const blockEvent: TaskEvent = {
	version: 1,
	id: "T1-blocked",
	type: "task.updated",
	taskId: "T1",
	createdAt: "2026-06-18T00:01:00.000Z",
	source: "tool",
	status: "blocked",
	blocker: {
		reason: "Waiting on external approval",
		blockedBy: "external",
		neededToUnblock: "Approval received",
	},
};

const coarseEvent: TaskEvent = {
	version: 1,
	id: "T2-created",
	type: "task.created",
	taskId: "T2",
	createdAt: "2026-06-18T00:00:00.000Z",
	source: "tool",
	title: "Compaction resume",
	objective: "Verify resume after compaction",
	acceptanceCriteria: ["resume restores child step"],
	planSteps: [
		{
			text: "Prepare release",
			expectedOutput: "Release is prepared",
			criterionIds: ["T2-AC1"],
			evidenceRequired: true,
			allowedActions: ["inspect", "test"],
			granularityCheck: {
				isAtomic: false,
				reason: "Contains multiple hidden subtasks",
				canBeDoneInOneAgentAction: false,
				hasSingleObservableOutput: false,
				hasSingleVerificationMethod: false,
				hasNoHiddenSubtasks: false,
			},
		},
	],
	activate: true,
};

const decomposeEvent: TaskEvent = {
	version: 1,
	id: "T2-decompose",
	type: "task.steps_decomposed",
	taskId: "T2",
	createdAt: "2026-06-18T00:01:00.000Z",
	source: "tool",
	parentStepId: "T2-S1",
	reason: "Create atomic resume steps",
	childSteps: [
		{
			text: "Run resume smoke",
			expectedOutput: "Resume smoke passes",
			criterionIds: ["T2-AC1"],
			evidenceRequired: true,
			allowedActions: ["run smoke"],
			decompositionStatus: "atomic",
			granularityCheck: {
				isAtomic: true,
				reason: "Single resume smoke check",
				canBeDoneInOneAgentAction: true,
				hasSingleObservableOutput: true,
				hasSingleVerificationMethod: true,
				hasNoHiddenSubtasks: true,
			},
		},
		{
			text: "Record resume evidence",
			expectedOutput: "Evidence is linked",
			criterionIds: ["T2-AC1"],
			evidenceRequired: true,
			allowedActions: ["task_evidence"],
			decompositionStatus: "atomic",
			granularityCheck: {
				isAtomic: true,
				reason: "Single evidence recording step",
				canBeDoneInOneAgentAction: true,
				hasSingleObservableOutput: true,
				hasSingleVerificationMethod: true,
				hasNoHiddenSubtasks: true,
			},
		},
	],
};

function observation(
	second: number,
	passed: boolean,
	id = "E1",
	supersedes: string[] = [],
): Extract<TaskEvent, { type: "task.evidence_added" }> {
	return {
		version: 1,
		id: `run-${second}`,
		type: "task.evidence_added",
		taskId: "T1",
		createdAt: `2026-06-18T00:00:0${second}.000Z`,
		source: "tool",
		stepIds: ["T1-S1"],
		criterionIds: ["T1-AC1"],
		evidence: {
			id,
			type: "review",
			level: "static_read",
			passed,
			summary: `Review ${second}`,
			references: ["review.md"],
			supersedes,
		},
	};
}

function replay(...events: TaskEvent[]) {
	return replayBranchEntries(
		events.map((data) => ({
			type: "custom",
			customType: TASK_EVENT_CUSTOM_TYPE,
			data,
		})),
	);
}

describe("store replay and render helpers", () => {
	it("retains distinct legacy E1 failures without guessing which one a rerun cleared", () => {
		const history = [
			createEvent,
			observation(1, false),
			observation(2, false),
			observation(3, true, "E1", ["E1"]),
			observation(4, true, "E2"),
		];
		const original = structuredClone(history);
		const { state, malformedEvents } = replay(...history);
		expect(malformedEvents).toEqual([]);
		const task = state.tasks.T1;
		const ids = ["E1", "E1~2", "E1~3", "E2"];
		expect(task?.evidence.map((item) => item.id)).toEqual(ids);
		expect(task?.planSteps[0]?.evidenceIds).toEqual(ids);
		expect(task?.acceptanceCriteria[0]?.evidenceIds).toEqual(ids);
		expect(buildTaskResume(state).verificationGaps).toContain(
			"T1-S1 has failing evidence E1,E1~2",
		);
		expect(formatTaskResume(state)).toContain("evidence_id_collision: E1");
		expect(history).toEqual(original);

		const ack = {
			version: 1,
			taskId: "T1",
			source: "tool",
			type: "task.updated",
			id: "review",
			createdAt: "2026-06-18T00:00:05.000Z",
			resolveWarnings: ["evidence_id_collision:"],
		} satisfies TaskEvent;
		expect(
			buildTaskResume(replay(...history, ack).state).verificationGaps,
		).toContain("T1-S1 has failing evidence E1,E1~2");
		const reviewed = replay(
			...history,
			ack,
			observation(6, true, "E3", ["E1", "E1~2"]),
		);
		expect(reviewed.malformedEvents).toEqual([]);
		expect(buildTaskResume(reviewed.state).verificationGaps).toEqual([
			"T1-S1 step pending",
		]);
	});

	it("compares the declared supersedes links before quarantining ambiguous ones", () => {
		const plain = observation(3, true, "E2");
		const linked = observation(4, true, "E3", ["E1"]);
		linked.evidence.summary = plain.evidence.summary;
		const { state } = replay(
			createEvent,
			observation(1, false),
			observation(2, false),
			plain,
			linked,
		);
		expect(state.tasks.T1?.evidence.map((item) => item.id)).toEqual([
			"E1",
			"E1~2",
			"E2",
			"E3",
		]);
		expect(buildTaskResume(state).verificationGaps).toContain(
			"T1-S1 has failing evidence E1,E1~2",
		);
	});

	it("still rejects a failed check claiming to supersede an ambiguous ID", () => {
		const { malformedEvents } = replay(
			createEvent,
			observation(1, false),
			observation(2, false),
			observation(3, false, "E2", ["E1"]),
		);
		expect(malformedEvents[0]).toContain("must pass to supersede");
	});

	it("deduplicates retries of the first rerun that reused its target ID", () => {
		const rerun = observation(2, true, "E1", ["E1"]);
		const { state } = replay(createEvent, observation(1, false), rerun, {
			...rerun,
			id: "retry",
		});
		expect(state.tasks.T1?.evidence.map((item) => item.id)).toEqual([
			"E1",
			"E1~2",
		]);
	});

	it("does not copy a previous step's failure into a recovered step", () => {
		const steps = createEvent.planSteps ?? [];
		const second = observation(4, true);
		second.stepIds = ["T1-S2"];
		const done = {
			version: 1,
			id: "first",
			type: "task.updated",
			taskId: "T1",
			createdAt: "2026-06-18T00:00:03.000Z",
			source: "tool",
			stepId: "T1-S1",
			stepStatus: "done",
			stepEvidenceIds: ["E2"],
		} satisfies TaskEvent;
		const { state, malformedEvents } = replay(
			{ ...createEvent, planSteps: [...steps, ...steps] },
			observation(1, false),
			observation(2, true, "E2", ["E1"]),
			done,
			second,
			{ ...done, id: "second", stepId: "T1-S2", stepEvidenceIds: ["E1"] },
		);
		expect(malformedEvents).toEqual([]);
		expect(state.tasks.T1?.planSteps[1]?.evidenceIds).toEqual(["E1~2"]);
		expect(buildTaskResume(state).verificationGaps).not.toContain(
			"T1-S2 has failing evidence E1",
		);
	});

	it("requires review before accepting a completion with a reused passing ID", () => {
		const done = {
			version: 1,
			id: "step",
			type: "task.updated",
			taskId: "T1",
			createdAt: "2026-06-18T00:00:03.000Z",
			source: "tool",
			stepId: "T1-S1",
			stepStatus: "done",
			stepEvidenceIds: ["E1"],
		} satisfies TaskEvent;
		const complete = {
			version: 1,
			id: "complete",
			type: "task.completed",
			taskId: "T1",
			createdAt: "2026-06-18T00:00:04.000Z",
			source: "tool",
			evidenceIds: ["E1"],
			summary: "Both checks passed",
		} satisfies TaskEvent;
		const history = [
			createEvent,
			observation(1, true),
			observation(2, true),
			done,
		];
		const result = replay(...history, complete);
		expect(result.state.tasks.T1?.status).not.toBe("done");
		expect(buildTaskResume(result.state).recommendedTool).toBe("task_update");
		expect(buildTaskResume(result.state).minimumParams).toMatchObject({
			task_id: "T1",
			resolve_warnings: [
				expect.stringContaining("evidence_id_collision: E1 ->"),
			],
		});
		expect(result.malformedEvents[0]).toContain("evidence_id_collision");
		const restored = replay(...history, complete, {
			version: 1,
			id: "after-recovery",
			type: "task.snapshot",
			taskId: "T1",
			createdAt: complete.createdAt,
			source: "system",
			reason: "compaction",
			state: snapshotState(result.state),
			resume: buildTaskResume(result.state),
		});
		expect(restored.state.warnings).toEqual(result.state.warnings);

		const reviewed = replay(
			...history,
			{
				version: 1,
				id: "review",
				type: "task.updated",
				taskId: "T1",
				createdAt: done.createdAt,
				source: "tool",
				resolveWarnings: ["evidence_id_collision:"],
			},
			complete,
		);
		expect(reviewed.state.tasks.T1?.status).toBe("done");
	});

	it("replays task events from custom branch entries", () => {
		const result = replayBranchEntries([
			{ type: "message", id: "m1" },
			{
				type: "custom",
				customType: TASK_EVENT_CUSTOM_TYPE,
				id: "e1",
				data: createEvent,
			},
		]);
		expect(result.malformedEvents).toEqual([]);
		expect(result.state.activeTaskId).toBe("T1");
	});

	it("keeps loading valid events and reports malformed custom entries", () => {
		const result = replayBranchEntries([
			{
				type: "custom",
				customType: TASK_EVENT_CUSTOM_TYPE,
				id: "bad",
				data: { nope: true },
			},
			{
				type: "custom",
				customType: TASK_EVENT_CUSTOM_TYPE,
				id: "good",
				data: createEvent,
			},
		]);
		expect(result.state.activeTaskId).toBe("T1");
		expect(result.malformedEvents[0]).toContain("bad");
	});

	it("rejects malformed snapshots without losing valid replay state", () => {
		const result = replayBranchEntries([
			{
				type: "custom",
				customType: TASK_EVENT_CUSTOM_TYPE,
				id: "good",
				data: createEvent,
			},
			{
				type: "custom",
				customType: TASK_EVENT_CUSTOM_TYPE,
				id: "bad-snapshot",
				data: {
					version: 1,
					id: "snapshot-1",
					type: "task.snapshot",
					taskId: "T1",
					createdAt: "2026-06-18T00:01:00.000Z",
					source: "system",
					state: { tasks: {} },
				},
			},
			{
				type: "custom",
				customType: TASK_EVENT_CUSTOM_TYPE,
				id: "bad-entry",
				data: {},
			},
		]);

		expect(result.state.activeTaskId).toBe("T1");
		expect(result.state.tasks.T1?.title).toBe(createEvent.title);
		expect(result.malformedEvents).toHaveLength(2);
		expect(result.malformedEvents[0]).toContain(
			"Invalid task snapshot: state.warnings must be a string array",
		);
		expect(result.malformedEvents[1]).toContain("bad-entry");
		expect(result.state.warnings).toEqual(result.malformedEvents);
	});

	const semanticAssessment = planAssessment({
		...createEvent,
		steps: createEvent.planSteps ?? [],
	});
	const { provenance } = semanticAssessment;
	it.each([
		["absent", undefined, true],
		["valid", { provenance }, true],
		["null", null, false],
		["array", [], false],
		["missing provenance", {}, false],
		[
			"invalid provenance",
			{ provenance: { ...provenance, inputHash: "bad" } },
			false,
		],
	] as const)(
		"validates %s step recheck metadata before replacing snapshot state",
		(_kind, recheck, valid) => {
			const before = replayBranchEntries([
				{
					type: "custom",
					customType: TASK_EVENT_CUSTOM_TYPE,
					data: { ...createEvent, version: 2, semanticAssessment },
				},
			]);
			expect(before.malformedEvents).toEqual([]);
			const state = structuredClone(snapshotState(before.state));
			const assessment = state.tasks.T1?.planSteps[0]?.semanticAssessment;
			if (!assessment) throw new Error("Missing step assessment");
			if (recheck !== undefined) Object.assign(assessment, { recheck });
			const result = replayBranchEntries([
				{
					type: "custom",
					customType: TASK_EVENT_CUSTOM_TYPE,
					data: coarseEvent,
				},
				{
					type: "custom",
					customType: TASK_EVENT_CUSTOM_TYPE,
					data: {
						version: 1,
						id: "snapshot-1",
						type: "task.snapshot",
						taskId: "T1",
						createdAt: "2026-06-18T00:01:00.000Z",
						source: "system",
						state,
					},
				},
			]);
			if (valid) {
				expect(result.malformedEvents).toEqual([]);
				expect(result.state.activeTaskId).toBe("T1");
				expect(result.state.tasks.T1?.planSteps[0]?.semanticAssessment).toEqual(
					assessment,
				);
			} else {
				expect(result.malformedEvents).toHaveLength(1);
				expect(result.malformedEvents[0]).toMatch(
					/Invalid task snapshot: .*recheck/,
				);
				expect(result.state.activeTaskId).toBe("T2");
				expect(result.state.tasks.T1).toBeUndefined();
			}
		},
	);

	it("accepts legacy snapshots without evidence contracts", () => {
		const before = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: createEvent },
		]);
		const state = structuredClone(snapshotState(before.state));
		const step = state.tasks.T1?.planSteps[0];
		if (!step) throw new Error("Missing plan step");
		delete step.evidenceContract;
		const result = replayBranchEntries([
			{
				type: "custom",
				customType: TASK_EVENT_CUSTOM_TYPE,
				data: {
					version: 1,
					id: "legacy-snapshot",
					type: "task.snapshot",
					taskId: "T1",
					createdAt: "2026-06-18T00:01:00.000Z",
					source: "system",
					state,
				},
			},
		]);
		expect(result.malformedEvents).toEqual([]);
		expect(
			result.state.tasks.T1?.planSteps[0]?.evidenceContract,
		).toBeUndefined();
		expect(formatTaskFocus(result.state)).toContain("Evidence slot: T1-S1-V1");
	});

	it("rejects snapshot evidence contracts that do not match their step", () => {
		const before = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: createEvent },
		]);
		const state = structuredClone(snapshotState(before.state));
		const step = state.tasks.T1?.planSteps[0];
		if (!step?.evidenceContract) {
			throw new Error("Missing generated evidence contract");
		}
		step.evidenceContract.claim = "A different claim";
		const result = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: coarseEvent },
			{
				type: "custom",
				customType: TASK_EVENT_CUSTOM_TYPE,
				data: {
					version: 1,
					id: "snapshot-contract",
					type: "task.snapshot",
					taskId: "T1",
					createdAt: "2026-06-18T00:01:00.000Z",
					source: "system",
					state,
				},
			},
		]);
		expect(result.malformedEvents).toHaveLength(1);
		expect(result.malformedEvents[0]).toMatch(
			/Invalid task snapshot: .*evidenceContract/,
		);
		expect(result.state.activeTaskId).toBe("T2");
	});

	it("replays only the provided session branch", () => {
		const branchAUpdate: TaskEvent = {
			version: 1,
			id: "T1-update-a",
			type: "task.updated",
			taskId: "T1",
			createdAt: "2026-06-18T00:02:00.000Z",
			source: "tool",
			progress: 25,
			nextAction: "branch A",
		};
		const branchBUpdate: TaskEvent = {
			version: 1,
			id: "T1-update-b",
			type: "task.updated",
			taskId: "T1",
			createdAt: "2026-06-18T00:03:00.000Z",
			source: "tool",
			progress: 75,
			nextAction: "branch B",
		};

		const branchA = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: createEvent },
			{
				type: "custom",
				customType: TASK_EVENT_CUSTOM_TYPE,
				data: branchAUpdate,
			},
		]);
		const branchB = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: createEvent },
			{
				type: "custom",
				customType: TASK_EVENT_CUSTOM_TYPE,
				data: branchBUpdate,
			},
		]);

		expect(branchA.state.tasks.T1?.progress).toBe(25);
		expect(branchA.state.tasks.T1?.nextAction).toBe("branch A");
		expect(branchB.state.tasks.T1?.progress).toBe(75);
		expect(branchB.state.tasks.T1?.nextAction).toBe("branch B");
	});

	it("formats active status text with truncation", () => {
		const state = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: createEvent },
		]).state;
		const text = formatStatusText(state, 32);
		expect(text).toHaveLength(32);
		expect(text).toContain("Task T1 active");
	});

	it("formats compact widget lines", () => {
		const state = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: createEvent },
		]).state;
		const lines = formatWidgetLines(state, 80);
		expect(lines).toBeDefined();
		expect(lines?.length).toBeLessThanOrEqual(5);
		expect(lines?.[0]).toContain("Active task: T1");
	});

	it("includes criterion IDs when evidence details are requested", () => {
		const state = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: createEvent },
		]).state;
		expect(formatTaskList(state, { includeEvidence: true })).toContain(
			"T1-AC1",
		);
	});

	it("bounds long evidence detail output", () => {
		const longText = "x".repeat(260);
		const state = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: createEvent },
			{
				type: "custom",
				customType: TASK_EVENT_CUSTOM_TYPE,
				data: {
					version: 1,
					id: "T1-evidence",
					type: "task.evidence_added",
					taskId: "T1",
					createdAt: "2026-06-18T00:02:00.000Z",
					source: "tool",
					evidence: {
						id: "E1",
						type: "command",
						level: "unit_test",
						summary: longText,
						passed: true,
						references: [longText],
						quality: {
							source: longText,
							reproducible: true,
							verifier: "tool",
							command: "npm test",
							artifactRefs: [longText],
							observedOutput: longText,
						},
					},
					criterionIds: ["T1-AC1"],
					stepIds: ["T1-S1"],
				},
			},
		]).state;
		const output = formatTaskList(state, { includeEvidence: true });
		expect(output).toContain("E1 evidence");
		expect(output).toContain("…");
		expect(output).not.toContain(longText);
	});

	it("formats the active focus with step contract details", () => {
		const state = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: createEvent },
		]).state;
		const output = formatTaskFocus(state);
		expect(output).toContain("Current step: T1-S1");
		expect(output).toContain("Granularity: atomic");
		expect(output).toContain("Expected output");
		expect(output).toContain("Evidence slot: T1-S1-V1");
		expect(output).toContain("Claim:");
		expect(output).toContain("Observation required:");
		expect(output).toContain("Evidence: none (required)");
	});

	it("formats one-step next guidance for weak models", () => {
		const state = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: createEvent },
		]).state;
		const output = formatTaskNext(state);
		expect(output).toContain("Only next tool: task_evidence");
		expect(output).toContain("Current step lock: T1-S1");
		expect(output).toContain("Evidence slot: T1-S1-V1");
		expect(output).toContain("Observation required:");
		expect(output).toContain("Do not call: task_update done, task_complete");
	});

	it("replays a compaction snapshot with resume fields for a decomposed step", () => {
		const beforeSnapshot = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: coarseEvent },
			{
				type: "custom",
				customType: TASK_EVENT_CUSTOM_TYPE,
				data: decomposeEvent,
			},
		]).state;
		const snapshot: TaskEvent = {
			version: 1,
			id: "T2-snapshot",
			type: "task.snapshot",
			taskId: "T2",
			createdAt: "2026-06-18T00:02:00.000Z",
			source: "system",
			state: snapshotState(beforeSnapshot),
			resume: buildTaskResume(beforeSnapshot),
			reason: "compaction",
		};
		const result = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: snapshot },
		]);
		const output = formatTaskResume(result.state);
		expect(result.state.activeTaskId).toBe("T2");
		expect(output).toContain("Current step: T2-S1.1");
		expect(output).toContain("Lineage: T2-S1:breaking_down > T2-S1.1:atomic");
		expect(output).toContain("task_evidence.step_ids");
		expect(snapshot.resume.currentStepId).toBe("T2-S1.1");
	});

	it("continues replay correctly after a snapshot checkpoint", () => {
		const beforeSnapshot = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: coarseEvent },
			{
				type: "custom",
				customType: TASK_EVENT_CUSTOM_TYPE,
				data: decomposeEvent,
			},
		]).state;
		const snapshot: TaskEvent = {
			version: 1,
			id: "T2-snapshot",
			type: "task.snapshot",
			taskId: "T2",
			createdAt: "2026-06-18T00:02:00.000Z",
			source: "system",
			state: snapshotState(beforeSnapshot),
			resume: buildTaskResume(beforeSnapshot),
			reason: "manual",
		};
		const evidenceEvent: TaskEvent = {
			version: 1,
			id: "T2-evidence",
			type: "task.evidence_added",
			taskId: "T2",
			createdAt: "2026-06-18T00:03:00.000Z",
			source: "tool",
			evidence: {
				id: "E1",
				type: "test",
				level: "unit_test",
				summary: "resume smoke passed",
				passed: true,
				references: ["npm test"],
				quality: {
					source: "vitest",
					reproducible: true,
					verifier: "tool",
					artifactRefs: ["npm test"],
					observedOutput: "resume smoke test passed",
				},
			},
			criterionIds: ["T2-AC1"],
			stepIds: ["T2-S1.1"],
		};
		const doneEvent: TaskEvent = {
			version: 1,
			id: "T2-step-done",
			type: "task.updated",
			taskId: "T2",
			createdAt: "2026-06-18T00:04:00.000Z",
			source: "tool",
			stepId: "T2-S1.1",
			stepStatus: "done",
		};
		const result = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: snapshot },
			{
				type: "custom",
				customType: TASK_EVENT_CUSTOM_TYPE,
				data: evidenceEvent,
			},
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: doneEvent },
		]);
		expect(result.state.tasks.T2?.planSteps[0]?.status).toBe("done");
		expect(result.state.tasks.T2?.planSteps[0]?.evidenceIds).toEqual(["E1"]);
		expect(formatTaskResume(result.state)).toContain("Current step: T2-S1.2");
	});

	it("includes unresolved blocker details when evidence details are requested", () => {
		const state = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: createEvent },
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: blockEvent },
		]).state;
		const output = formatTaskList(state, { includeEvidence: true });
		expect(output).toContain("Waiting on external approval");
		expect(output).toContain("Approval received");
	});

	it("includes decisions and resolved blockers when evidence details are requested", () => {
		const unblockEvent: TaskEvent = {
			version: 1,
			id: "T1-unblocked",
			type: "task.updated",
			taskId: "T1",
			createdAt: "2026-06-18T00:02:00.000Z",
			source: "tool",
			status: "active",
			reason: "User approved option A",
		};
		const decisionEvent: TaskEvent = {
			version: 1,
			id: "T1-decision",
			type: "task.decision_recorded",
			taskId: "T1",
			createdAt: "2026-06-18T00:03:00.000Z",
			source: "tool",
			decision: {
				id: "D1",
				question: "Which option?",
				decision: "Use option A",
				decidedBy: "user",
				rationale: "Matches release scope",
			},
		};
		const state = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: createEvent },
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: blockEvent },
			{
				type: "custom",
				customType: TASK_EVENT_CUSTOM_TYPE,
				data: unblockEvent,
			},
			{
				type: "custom",
				customType: TASK_EVENT_CUSTOM_TYPE,
				data: decisionEvent,
			},
		]).state;
		const output = formatTaskList(state, { includeEvidence: true });
		expect(output).toContain("blocker T1-B1 [resolved]");
		expect(output).toContain("D1 decision [user]");
		expect(output).toContain("Use option A");
	});

	it("includes task warnings in detailed task output", () => {
		const driftEvent: TaskEvent = {
			version: 1,
			id: "T1-drift",
			type: "task.updated",
			taskId: "T1",
			createdAt: "2026-06-18T00:04:00.000Z",
			source: "tool",
			activity: "Changed unrelated files",
			scope: "off_plan",
			scopeReason: "Testing warning output",
		};
		const state = replayBranchEntries([
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: createEvent },
			{ type: "custom", customType: TASK_EVENT_CUSTOM_TYPE, data: driftEvent },
		]).state;
		const output = formatTaskList(state, { includeEvidence: true });
		expect(output).toContain("warning off_plan");
		expect(output).toContain("Testing warning output");
	});
});
