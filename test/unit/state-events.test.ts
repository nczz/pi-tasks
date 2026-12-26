import { describe, expect, it } from "vitest";
import taskExtension, {
	TASK_STATE_EVENT,
	TASK_WIDGET_ID,
	type TaskStateEvent,
} from "../../index.ts";
import { TASK_EVENT_CUSTOM_TYPE, type TaskEvent } from "../../src/model.ts";
import type {
	ExtensionAPI,
	ExtensionContext,
	ToolDefinition,
} from "../../src/pi-types.ts";
import { SEMANTIC_CAPABILITY_STATUS_ID } from "../../src/semantic-capability.ts";
import { fakeSemanticRuntime } from "./semantic-fixture.ts";

const createEvent: TaskEvent = {
	version: 1,
	id: "T1-created",
	type: "task.created",
	taskId: "T1",
	createdAt: "2026-07-21T00:00:00.000Z",
	source: "tool",
	title: "State hook replay",
	objective: "Verify replay publication",
	acceptanceCriteria: ["State is published"],
	planSteps: [
		{
			text: "Inspect state event",
			expectedOutput: "Versioned state event payload observed",
			criterionIds: ["T1-AC1"],
			evidenceRequired: true,
			allowedActions: ["read"],
			decompositionStatus: "atomic",
			granularityCheck: {
				isAtomic: true,
				reason: "Single event inspection",
				canBeDoneInOneAgentAction: true,
				hasSingleObservableOutput: true,
				hasSingleVerificationMethod: true,
				hasNoHiddenSubtasks: true,
			},
		},
	],
	activate: true,
};

const failedEvidence = {
	version: 1,
	id: "first-run",
	type: "task.evidence_added",
	taskId: "T1",
	createdAt: "2026-07-21T00:00:01.000Z",
	source: "tool",
	stepIds: ["T1-S1"],
	criterionIds: ["T1-AC1"],
	evidence: {
		id: "E1",
		type: "test",
		level: "unit_test",
		passed: false,
		summary: "Initial test failed",
		references: ["test.log"],
		quality: {
			source: "vitest",
			reproducible: true,
			verifier: "tool",
			command: "npm test",
			artifactRefs: ["test.log"],
			observedOutput: "1 failed",
		},
	},
} satisfies TaskEvent;

const mutationPlanParams: Record<string, unknown> = {
	title: "Mutation hook",
	objective: "Verify mutation publication",
	acceptance_criteria: ["Mutation state is published"],
	plan_steps: [
		{
			text: "Inspect mutation event",
			expectedOutput: "Mutation event payload observed",
			evidenceRequired: true,
			allowedActions: ["read"],
			decompositionStatus: "atomic",
			granularityCheck: {
				isAtomic: true,
				reason: "Single mutation inspection",
				canBeDoneInOneAgentAction: true,
				hasSingleObservableOutput: true,
				hasSingleVerificationMethod: true,
				hasNoHiddenSubtasks: true,
			},
		},
	],
	activate: true,
};

type Handler = (event: unknown, ctx: ExtensionContext) => Promise<void> | void;

function createHarness(
	initialEvents: TaskEvent[] = [],
	semanticRuntime: Partial<ExtensionContext> = fakeSemanticRuntime(),
) {
	const branchEvents = [...initialEvents];
	const emitted: TaskStateEvent[] = [];
	const operations: string[] = [];
	const notifications: Array<{
		message: string;
		type?: "info" | "warning" | "error";
	}> = [];
	const statuses = new Map<string, string | undefined>();
	const subscribers: Array<(value: unknown) => void> = [];
	const handlers = new Map<string, Handler>();
	const tools = new Map<string, ToolDefinition<Record<string, unknown>>>();
	const ui = { widget: undefined as string[] | undefined };
	const pi: ExtensionAPI = {
		events: {
			emit: (event, data) => {
				expect(event).toBe(TASK_STATE_EVENT);
				operations.push("event");
				emitted.push(data as TaskStateEvent);
				for (const subscriber of subscribers) subscriber(data);
			},
		},
		on: (event, handler) => handlers.set(event, handler),
		registerTool: (tool) => tools.set(tool.name, tool),
		registerCommand: () => {},
		appendEntry: (customType, data) => {
			expect(customType).toBe(TASK_EVENT_CUSTOM_TYPE);
			branchEvents.push(data as TaskEvent);
		},
	};
	const ctx: ExtensionContext = {
		sessionManager: {
			getBranch: () =>
				branchEvents.map((event, index) => ({
					type: "custom",
					customType: TASK_EVENT_CUSTOM_TYPE,
					id: `entry-${index}`,
					data: event,
				})),
		},
		ui: {
			notify: (message, type) => notifications.push({ message, type }),
			setStatus: (key, text) => {
				operations.push(
					key === SEMANTIC_CAPABILITY_STATUS_ID ? "semantic-status" : "status",
				);
				statuses.set(key, text);
			},
			setWidget: (key, content) => {
				expect(key).toBe(TASK_WIDGET_ID);
				operations.push("widget");
				ui.widget = content;
			},
		},
		...semanticRuntime,
	};

	taskExtension(pi);
	return {
		ctx,
		emitted,
		handlers,
		operations,
		subscribe: (subscriber: (value: unknown) => void) =>
			subscribers.push(subscriber),
		tools,
		ui,
		branchEvents,
		notifications,
		statuses,
	};
}

async function execute(
	tool: ToolDefinition<Record<string, unknown>> | undefined,
	params: Record<string, unknown>,
	ctx: ExtensionContext,
) {
	if (!tool) throw new Error("Expected registered tool");
	return tool.execute("call-1", params, undefined, undefined, ctx);
}

function createConsumer() {
	let ctx: ExtensionContext | undefined;
	let latest: TaskStateEvent | undefined;
	const render = () => {
		if (!ctx || !latest) return;
		const active = latest.state.activeTaskId
			? latest.state.tasks[latest.state.activeTaskId]
			: undefined;
		ctx.ui.setWidget(
			latest.widgetId,
			active ? [`Custom task: ${active.id} ${active.title}`] : undefined,
			{ placement: "aboveEditor" },
		);
	};
	return {
		attach(nextCtx: ExtensionContext) {
			ctx = nextCtx;
			render();
		},
		receive(value: unknown) {
			if (
				!value ||
				typeof value !== "object" ||
				(value as { version?: unknown }).version !== 1
			)
				return;
			latest = value as TaskStateEvent;
			render();
		},
	};
}

describe("task state event hook", () => {
	it("publishes cloned replay state after restoring the default widget", async () => {
		const { ctx, emitted, handlers, operations, tools } = createHarness([
			createEvent,
		]);

		await handlers.get("session_start")?.({}, ctx);
		expect(operations).toEqual([
			"status",
			"widget",
			"event",
			"semantic-status",
		]);
		expect(emitted[0]).toMatchObject({
			version: 1,
			reason: "session_start",
			widgetId: TASK_WIDGET_ID,
			state: { activeTaskId: "T1" },
		});
		expect("events" in (emitted[0]?.state ?? {})).toBe(false);

		const publishedTask = emitted[0]?.state.tasks.T1;
		if (!publishedTask) throw new Error("Expected published task");
		publishedTask.title = "consumer mutation";
		const focus = await execute(tools.get("task_focus"), {}, ctx);
		expect(focus.content[0]?.text).toContain("State hook replay");
		expect(focus.content[0]?.text).not.toContain("consumer mutation");

		await handlers.get("session_tree")?.({}, ctx);
		expect(emitted.at(-1)?.reason).toBe("session_tree");
	});

	it("replays the target branch and replaces stale UI state on session switch", async () => {
		const { branchEvents, ctx, emitted, handlers, operations, ui } =
			createHarness([createEvent]);

		await handlers.get("session_start")?.({}, ctx);
		expect(emitted.at(-1)?.state.activeTaskId).toBe("T1");

		branchEvents.splice(0);
		operations.length = 0;
		await handlers.get("session_switch")?.({}, ctx);

		expect(operations).toEqual([
			"status",
			"widget",
			"event",
			"semantic-status",
		]);
		expect(emitted.at(-1)).toMatchObject({
			version: 1,
			reason: "session_switch",
			state: { tasks: {} },
		});
		expect(emitted.at(-1)?.state.activeTaskId).toBeUndefined();

		branchEvents.push(createEvent);
		await handlers.get("session_switch")?.({}, ctx);
		expect(emitted.at(-1)).toMatchObject({
			reason: "session_switch",
			state: { activeTaskId: "T1" },
		});
		expect(ui.widget?.join("\n")).toContain("Active task: T1");
	});

	it.each(["context-first", "state-first"] as const)(
		"lets a subscriber own the final widget when %s",
		async (order) => {
			const { ctx, handlers, subscribe, ui } = createHarness([createEvent]);
			const consumer = createConsumer();
			subscribe(consumer.receive);
			if (order === "context-first") consumer.attach(ctx);

			await handlers.get("session_start")?.({}, ctx);
			if (order === "state-first") consumer.attach(ctx);

			expect(ui.widget).toEqual(["Custom task: T1 State hook replay"]);
		},
	);

	it("warns once when lifecycle replay lacks a native semantic strategy", async () => {
		const { ctx, handlers, notifications, statuses } = createHarness([], {});

		await handlers.get("session_start")?.({}, ctx);
		await handlers.get("session_switch")?.({}, ctx);
		await handlers.get("session_tree")?.({}, ctx);

		expect(notifications).toEqual([
			expect.objectContaining({
				message: expect.stringContaining("Run /tasks doctor"),
				type: "warning",
			}),
		]);
		expect(statuses.get(SEMANTIC_CAPABILITY_STATUS_ID)).toBe(
			"semantic unavailable · /tasks doctor",
		);
	});
	it("publishes each successful task mutation", async () => {
		const { ctx, emitted, handlers, operations, tools } = createHarness();
		await handlers.get("session_start")?.({}, ctx);
		operations.length = 0;

		const result = await execute(
			tools.get("task_plan"),
			mutationPlanParams,
			ctx,
		);

		expect(result.content[0]?.text).toContain("Created task T1");
		expect(operations).toEqual(["status", "widget", "event"]);
		expect(emitted.at(-1)).toMatchObject({
			version: 1,
			reason: "task_mutation",
			state: { activeTaskId: "T1" },
		});
	});

	it.each(["false", "true"])(
		"continues committed evidence IDs after restart (passed=%s)",
		async (passed) => {
			const { ctx, handlers, tools, branchEvents, emitted } = createHarness([
				createEvent,
				failedEvidence,
			]);
			await handlers.get("session_start")?.({}, ctx);
			expect(emitted.at(-1)?.state.tasks.T1?.evidence).toMatchObject([
				{ id: "E1" },
			]);
			await execute(
				tools.get("task_evidence"),
				{
					task_id: "T1",
					type: "test",
					level: "unit_test",
					summary: "Second test run",
					passed,
					references: ["test.log"],
					quality: {
						...failedEvidence.evidence.quality,
						observedOutput: passed === "true" ? "1 passed" : "1 failed",
					},
				},
				ctx,
			);
			expect(branchEvents.at(-1)).toMatchObject({ evidence: { id: "E2" } });
			expect(emitted.at(-1)?.state.tasks.T1?.planSteps[0]?.evidenceIds).toEqual(
				["E1", "E2"],
			);
			await execute(tools.get("task_checkpoint"), {}, ctx);
			expect(branchEvents.at(-1)?.type).toBe("task.snapshot");
		},
	);

	it("persists the existing ID when linking an observation to another criterion", async () => {
		const { ctx, handlers, tools, branchEvents } = createHarness([
			{ ...createEvent, acceptanceCriteria: ["First", "Second"] },
			failedEvidence,
		]);
		await handlers.get("session_start")?.({}, ctx);
		const { id: _id, ...observation } = failedEvidence.evidence;
		const params = {
			...observation,
			task_id: "T1",
			passed: "false",
			criterion_ids: ["T1-AC2"],
		};
		await execute(tools.get("task_evidence"), params, ctx);
		await execute(
			tools.get("task_evidence"),
			{ ...params, summary: "Distinct failure" },
			ctx,
		);
		expect(branchEvents.slice(2)).toMatchObject([
			{ evidence: { id: "E1" }, criterionIds: ["T1-AC2"] },
			{ evidence: { id: "E2" } },
		]);
	});

	it("rejects a live supersedes of ambiguous E1 before assessment", async () => {
		const passed = {
			...failedEvidence.evidence,
			passed: true,
			summary: "First pass",
			quality: {
				...failedEvidence.evidence.quality,
				observedOutput: "1 passed",
			},
		};
		const { id: _id, ...observation } = passed;
		const { ctx, handlers, tools, branchEvents } = createHarness([
			createEvent,
			{ ...failedEvidence, evidence: passed },
			{
				...failedEvidence,
				id: "reused",
				evidence: { ...passed, summary: "Other pass" },
			},
		]);
		await handlers.get("session_start")?.({}, ctx);
		const result = await execute(
			tools.get("task_evidence"),
			{
				...observation,
				task_id: "T1",
				passed: "true",
				summary: "New check",
				supersedes: ["E1"],
			},
			ctx,
		);
		expect(result.isError).toBe(true);
		expect(result.content[0]?.text).toContain("evidence_id_collision: E1");
		expect(result.usage).toBeUndefined();
		expect(branchEvents).toHaveLength(3);
	});

	it("allocates decisions from the selected branch, not the previous session", async () => {
		const { ctx, handlers, tools, branchEvents } = createHarness([createEvent]);
		const params = {
			task_id: "T1",
			question: "Retry?",
			decision: "Yes",
			decided_by: "user",
		};
		await handlers.get("session_start")?.({}, ctx);
		await execute(tools.get("task_decision"), params, ctx);
		const first = branchEvents.at(-1);
		if (first?.type !== "task.decision_recorded")
			throw new Error("Missing decision");
		branchEvents[1] = { ...first, decision: { ...first.decision, id: "D9" } };
		await handlers.get("session_switch")?.({}, ctx);
		await execute(tools.get("task_decision"), params, ctx);
		expect(branchEvents.at(-1)).toMatchObject({ decision: { id: "D10" } });
		branchEvents.splice(1);
		await handlers.get("session_tree")?.({}, ctx);
		await execute(tools.get("task_decision"), params, ctx);
		expect(branchEvents.at(-1)).toMatchObject({ decision: { id: "D1" } });
	});

	it("checkpoints and compacts a recovered collision without duplicating retries", async () => {
		const retry = { ...failedEvidence, id: "identical-retry" };
		const collision = {
			...failedEvidence,
			id: "different-run",
			evidence: { ...failedEvidence.evidence, summary: "Another failure" },
		};
		const { ctx, handlers, tools, branchEvents, notifications } = createHarness(
			[createEvent, failedEvidence, retry, collision],
		);
		await handlers.get("session_start")?.({}, ctx);
		await execute(tools.get("task_checkpoint"), {}, ctx);
		expect(branchEvents.at(-1)?.type).toBe("task.snapshot");
		await handlers.get("session_before_compact")?.({}, ctx);
		const snapshot = branchEvents.at(-1);
		if (snapshot?.type !== "task.snapshot") throw new Error("Missing snapshot");
		expect(snapshot.reason).toBe("compaction");
		expect(snapshot.state.tasks.T1?.evidence.map((item) => item.id)).toEqual([
			"E1",
			"E1~2",
		]);
		expect(snapshot.state.tasks.T1?.warnings).toHaveLength(1);
		expect(notifications).toContainEqual({
			type: "warning",
			message: expect.stringMatching(/evidence.*T1/i),
		});
		const restored = createHarness([snapshot]);
		await restored.handlers.get("session_start")?.({}, restored.ctx);
		expect(restored.emitted.at(-1)?.state.tasks.T1).toEqual(
			snapshot.state.tasks.T1,
		);
	});

	it("publishes compaction snapshots after persisting them", async () => {
		const { branchEvents, ctx, emitted, handlers, operations } = createHarness([
			createEvent,
		]);
		await handlers.get("session_start")?.({}, ctx);
		operations.length = 0;
		const emissionCount = emitted.length;

		await handlers.get("session_before_compact")?.({}, ctx);

		const snapshotEvent = branchEvents.at(-1);
		expect(snapshotEvent).toMatchObject({
			type: "task.snapshot",
			reason: "compaction",
			taskId: "T1",
		});
		expect(operations).toEqual(["status", "widget", "event"]);
		expect(emitted).toHaveLength(emissionCount + 1);
		expect(emitted.at(-1)).toMatchObject({
			version: 1,
			reason: "task_mutation",
			state: {
				activeTaskId: "T1",
				lastUpdatedAt: snapshotEvent?.createdAt,
			},
		});
		expect("events" in (emitted.at(-1)?.state ?? {})).toBe(false);
	});

	it("does not publish rejected mutations", async () => {
		const { ctx, emitted, handlers, tools } = createHarness();
		await handlers.get("session_start")?.({}, ctx);
		const emissionCount = emitted.length;

		const result = await execute(
			tools.get("task_plan"),
			{
				title: "Rejected mutation",
				objective: "Verify rejected publication",
				acceptance_criteria: [],
				initial_steps: ["Inspect rejection"],
			},
			ctx,
		);

		expect(result.isError).toBe(true);
		expect(emitted).toHaveLength(emissionCount);
	});

	it("isolates observer failures from persisted mutations", async () => {
		const { ctx, handlers, subscribe, tools } = createHarness();
		subscribe(() => {
			throw new Error("consumer failed");
		});
		await handlers.get("session_start")?.({}, ctx);

		const result = await execute(
			tools.get("task_plan"),
			mutationPlanParams,
			ctx,
		);
		const focus = await execute(tools.get("task_focus"), {}, ctx);

		expect(result.isError).not.toBe(true);
		expect(result.content[0]?.text).toContain("Created task T1");
		expect(focus.content[0]?.text).toContain("Mutation hook");
	});
});
