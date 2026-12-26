import { randomUUID } from "node:crypto";
import type { TaskState } from "./model.ts";

export interface IdGenerator {
	next(prefix: "E" | "D", state: TaskState): string;
}

export class SequentialIdGenerator implements IdGenerator {
	next(prefix: "E" | "D", state: TaskState): string {
		// The selected branch (including snapshot-only restores) owns the sequence.
		let max = 0n;
		for (const task of Object.values(state.tasks)) {
			const records = prefix === "E" ? task.evidence : task.decisions;
			for (const { id } of records) {
				if (typeof id !== "string" || !id.startsWith(prefix)) continue;
				const suffix = id.slice(1);
				if (!/^\d+$/.test(suffix)) continue;
				const value = BigInt(suffix);
				if (value > max) max = value;
			}
		}
		return `${prefix}${max + 1n}`;
	}
}

export function createEventId(
	taskId: string,
	createdAt: string,
	type: string,
): string {
	const safeType = type.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
	return `${taskId}-${safeType}-${createdAt}-${randomUUID()}`;
}
