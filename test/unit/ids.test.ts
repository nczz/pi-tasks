import { describe, expect, it } from "vitest";
import { createEventId } from "../../src/ids.ts";

describe("event IDs", () => {
	it("distinguishes writes with the same task, type, and timestamp", () => {
		const createdAt = "2026-01-01T00:00:00.000Z";
		const first = createEventId("T1", createdAt, "task.updated");
		const second = createEventId("T1", createdAt, "task.updated");

		expect(first).not.toBe(second);
		expect(first).toContain("T1-task-updated-");
		expect(second).toContain("T1-task-updated-");
	});
});
