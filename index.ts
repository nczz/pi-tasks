import { registerTaskCommands } from "./src/commands.ts";
import { createEventId } from "./src/ids.ts";
import type { TaskEvent } from "./src/model.ts";
import type { ExtensionAPI, ExtensionContext } from "./src/pi-types.ts";
import { unresolvedEvidenceCollision } from "./src/reducer.ts";
import { buildTaskResume } from "./src/render.ts";
import { createSemanticCapabilityMonitor } from "./src/semantic-capability.ts";
import {
	TASK_STATE_EVENT,
	TASK_WIDGET_ID,
	type TaskStateEvent,
	type TaskStateEventReason,
} from "./src/state-events.ts";
import { createTaskRuntimeStore, snapshotState } from "./src/store.ts";
import { reconcileTaskTools, registerTaskTools } from "./src/tools.ts";
import { updateTaskUi } from "./src/widget.ts";

export {
	TASK_STATE_EVENT,
	TASK_WIDGET_ID,
	type TaskStateEvent,
	type TaskStateEventReason,
};

export default function (pi: ExtensionAPI) {
	const store = createTaskRuntimeStore();
	const semanticMonitor = createSemanticCapabilityMonitor();

	const replay = async (
		ctx: ExtensionContext,
		reason: Extract<
			TaskStateEventReason,
			"session_start" | "session_switch" | "session_tree"
		>,
	) => {
		const result = store.replay(ctx.sessionManager.getBranch());
		await reconcileTaskTools(pi, result.state);
		updateTaskUi(pi, ctx, result.state, reason);
		if (result.malformedEvents.length > 0) {
			ctx.ui.notify(
				`pi-tasks skipped ${result.malformedEvents.length} malformed event(s)`,
				"warning",
			);
		}
		const recovered = Object.values(result.state.tasks).filter((task) =>
			unresolvedEvidenceCollision(task),
		);
		if (recovered.length > 0) {
			ctx.ui.notify(
				`pi-tasks recovered conflicting evidence IDs in ${recovered.map((task) => task.id).join(", ")}. Review /tasks detail before completion.`,
				"warning",
			);
		}
		await semanticMonitor.refresh(ctx);
	};

	pi.on("session_start", async (_event, ctx) => replay(ctx, "session_start"));
	pi.on("session_switch", async (_event, ctx) => replay(ctx, "session_switch"));
	pi.on("session_tree", async (_event, ctx) => replay(ctx, "session_tree"));
	pi.on("session_before_compact", async (_event, ctx) => {
		const state = store.getState();
		if (Object.keys(state.tasks).length > 0) {
			const createdAt = new Date().toISOString();
			const event: TaskEvent = {
				version: 2,
				id: createEventId(
					state.activeTaskId ?? "snapshot",
					createdAt,
					"task.snapshot",
				),
				type: "task.snapshot",
				taskId: state.activeTaskId ?? "snapshot",
				createdAt,
				source: "system",
				state: snapshotState(state),
				resume: buildTaskResume(state),
				reason: "compaction",
			};
			const next = store.append(event, (customType, data) => {
				pi.appendEntry(customType, data);
			});
			updateTaskUi(pi, ctx, next, "task_mutation");
		}
	});

	registerTaskTools(pi, store);
	registerTaskCommands(pi, store, semanticMonitor);
}
