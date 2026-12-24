import { EVIDENCE_CONTRACT_VERSION } from "./model.ts";
import { semanticProvenanceProblem } from "./semantic-assessment.ts";
import { isObjectRecord } from "./type-guards.ts";

const TASK_STATUSES = {
	pending: true,
	active: true,
	blocked: true,
	review: true,
	done: true,
	cancelled: true,
} as const;
const TASK_PRIORITIES = {
	low: true,
	normal: true,
	high: true,
	urgent: true,
} as const;
const STEP_STATUSES = {
	pending: true,
	active: true,
	done: true,
	skipped: true,
} as const;
const DECOMPOSITION_STATUSES = {
	needs_breakdown: true,
	breaking_down: true,
	atomic: true,
	deferred: true,
} as const;
const CRITERION_STATUSES = {
	pending: true,
	satisfied: true,
	failed: true,
	skipped: true,
} as const;
const EVIDENCE_TYPES = {
	test: true,
	command: true,
	review: true,
	file: true,
	commit: true,
	dogfood: true,
	user_acceptance: true,
	external: true,
	note: true,
} as const;
const VERIFICATION_LEVELS = {
	not_verified: true,
	static_read: true,
	unit_test: true,
	integration_test: true,
	e2e_smoke: true,
	release_grade_e2e: true,
	pi_dogfood: true,
	external_unverified: true,
} as const;
const VERIFIERS = {
	agent: true,
	tool: true,
	user: true,
	external: true,
} as const;
const DECIDERS = { user: true, agent: true } as const;
const BLOCKER_SOURCES = {
	user: true,
	external: true,
	environment: true,
	dependency: true,
	ambiguity: true,
} as const;

export function snapshotStateIssue(value: unknown): string | undefined {
	if (!isObjectRecord(value)) return "state must be an object";
	if (!isObjectRecord(value.tasks)) return "state.tasks must be an object";
	if (!isStringArray(value.warnings))
		return "state.warnings must be a string array";
	if (value.events !== undefined) return "state.events must be omitted";
	if (
		value.lastUpdatedAt !== undefined &&
		!isIsoTimestamp(value.lastUpdatedAt)
	) {
		return "state.lastUpdatedAt must be an ISO timestamp";
	}
	if (
		value.activeTaskId !== undefined &&
		!isNonEmptyString(value.activeTaskId)
	) {
		return "state.activeTaskId must be a non-empty string";
	}

	for (const [taskId, task] of Object.entries(value.tasks)) {
		const issue = taskIssue(task, taskId);
		if (issue) return issue;
	}
	if (
		typeof value.activeTaskId === "string" &&
		!Object.hasOwn(value.tasks, value.activeTaskId)
	) {
		return `state.activeTaskId references missing task ${value.activeTaskId}`;
	}
	return undefined;
}

function taskIssue(value: unknown, taskId: string): string | undefined {
	const label = `task ${taskId}`;
	if (!isObjectRecord(value)) return `${label} must be an object`;
	if (value.id !== taskId) return `${label}.id must match its state key`;
	for (const field of [
		"title",
		"objective",
		"createdAt",
		"updatedAt",
	] as const) {
		if (!isNonEmptyString(value[field])) return `${label}.${field} is required`;
	}
	if (!hasAllowedValue(TASK_STATUSES, value.status)) {
		return `${label}.status is invalid`;
	}
	if (!hasAllowedValue(TASK_PRIORITIES, value.priority)) {
		return `${label}.priority is invalid`;
	}
	if (!isBoundedNumber(value.progress, 0, 100)) {
		return `${label}.progress must be between 0 and 100`;
	}
	if (
		value.confidence !== undefined &&
		!isBoundedNumber(value.confidence, 0, 100)
	) {
		return `${label}.confidence must be between 0 and 100`;
	}
	for (const field of [
		"dependencies",
		"tags",
		"linkedFiles",
		"linkedCommits",
		"warnings",
	] as const) {
		if (!isStringArray(value[field]))
			return `${label}.${field} must be a string array`;
	}
	for (const field of [
		"currentStep",
		"nextAction",
		"parentId",
		"completedAt",
		"cancelledAt",
		"completionSummary",
	] as const) {
		if (value[field] !== undefined && typeof value[field] !== "string") {
			return `${label}.${field} must be a string`;
		}
	}
	for (const field of [
		"planSteps",
		"acceptanceCriteria",
		"evidence",
		"decisions",
		"blockers",
	] as const) {
		if (!Array.isArray(value[field]))
			return `${label}.${field} must be an array`;
	}

	const criteria = value.acceptanceCriteria as unknown[];
	const evidence = value.evidence as unknown[];
	const steps = value.planSteps as unknown[];
	const criterionIds = new Set<string>();
	const evidenceIds = new Set<string>();
	const stepIds = new Set<string>();

	for (const item of criteria) {
		const issue = criterionIssue(item, label);
		if (issue) return issue;
		const id = (item as Record<string, unknown>).id as string;
		if (criterionIds.has(id)) return `${label} has duplicate criterion ${id}`;
		criterionIds.add(id);
	}
	for (const item of evidence) {
		const issue = evidenceIssue(item, taskId, label);
		if (issue) return issue;
		const id = (item as Record<string, unknown>).id as string;
		if (evidenceIds.has(id)) return `${label} has duplicate evidence ${id}`;
		evidenceIds.add(id);
	}
	for (const item of steps) {
		const issue = stepIssue(item, taskId, label);
		if (issue) return issue;
		const id = (item as Record<string, unknown>).id as string;
		if (stepIds.has(id)) return `${label} has duplicate step ${id}`;
		stepIds.add(id);
	}
	for (const item of value.decisions as unknown[]) {
		const issue = decisionIssue(item, taskId, label);
		if (issue) return issue;
	}
	for (const item of value.blockers as unknown[]) {
		const issue = blockerIssue(item, taskId, label);
		if (issue) return issue;
	}

	for (const item of criteria) {
		const criterion = item as Record<string, unknown>;
		for (const evidenceId of criterion.evidenceIds as string[]) {
			if (!evidenceIds.has(evidenceId)) {
				return `${label} criterion ${criterion.id} references missing evidence ${evidenceId}`;
			}
		}
	}
	for (const item of evidence) {
		const evidenceItem = item as Record<string, unknown>;
		for (const supersededId of (evidenceItem.supersedes as
			| string[]
			| undefined) ?? []) {
			if (!evidenceIds.has(supersededId)) {
				return `${label} evidence ${evidenceItem.id} supersedes missing evidence ${supersededId}`;
			}
		}
	}
	for (const item of steps) {
		const step = item as Record<string, unknown>;
		for (const criterionId of step.criterionIds as string[]) {
			if (!criterionIds.has(criterionId)) {
				return `${label} step ${step.id} references missing criterion ${criterionId}`;
			}
		}
		for (const evidenceId of step.evidenceIds as string[]) {
			if (!evidenceIds.has(evidenceId)) {
				return `${label} step ${step.id} references missing evidence ${evidenceId}`;
			}
		}
		for (const childId of step.childStepIds as string[]) {
			if (!stepIds.has(childId)) {
				return `${label} step ${step.id} references missing child ${childId}`;
			}
		}
	}
	return undefined;
}

function criterionIssue(value: unknown, taskLabel: string): string | undefined {
	if (!isObjectRecord(value)) return `${taskLabel} criterion must be an object`;
	if (!isNonEmptyString(value.id))
		return `${taskLabel} criterion.id is required`;
	if (!isNonEmptyString(value.text))
		return `${taskLabel} criterion ${value.id}.text is required`;
	if (!hasAllowedValue(CRITERION_STATUSES, value.status)) {
		return `${taskLabel} criterion ${value.id}.status is invalid`;
	}
	if (!isStringArray(value.evidenceIds)) {
		return `${taskLabel} criterion ${value.id}.evidenceIds must be a string array`;
	}
	if (value.note !== undefined && typeof value.note !== "string") {
		return `${taskLabel} criterion ${value.id}.note must be a string`;
	}
	return undefined;
}

function evidenceIssue(
	value: unknown,
	taskId: string,
	taskLabel: string,
): string | undefined {
	if (!isObjectRecord(value)) return `${taskLabel} evidence must be an object`;
	if (!isNonEmptyString(value.id))
		return `${taskLabel} evidence.id is required`;
	if (value.taskId !== taskId)
		return `${taskLabel} evidence ${value.id}.taskId is invalid`;
	if (!hasAllowedValue(EVIDENCE_TYPES, value.type)) {
		return `${taskLabel} evidence ${value.id}.type is invalid`;
	}
	if (!hasAllowedValue(VERIFICATION_LEVELS, value.level)) {
		return `${taskLabel} evidence ${value.id}.level is invalid`;
	}
	if (!isNonEmptyString(value.summary)) {
		return `${taskLabel} evidence ${value.id}.summary is required`;
	}
	if (
		value.passed !== true &&
		value.passed !== false &&
		value.passed !== "unknown"
	) {
		return `${taskLabel} evidence ${value.id}.passed is invalid`;
	}
	if (!isStringArray(value.references)) {
		return `${taskLabel} evidence ${value.id}.references must be a string array`;
	}
	if (!isIsoTimestamp(value.createdAt)) {
		return `${taskLabel} evidence ${value.id}.createdAt must be an ISO timestamp`;
	}
	if (value.supersedes !== undefined && !isStringArray(value.supersedes)) {
		return `${taskLabel} evidence ${value.id}.supersedes must be a string array`;
	}
	if (value.semanticAssessment !== undefined) {
		const label = `${taskLabel} evidence ${value.id}.semanticAssessment`;
		if (!isObjectRecord(value.semanticAssessment)) {
			return `${label} must be an object`;
		}
		if (value.semanticAssessment.contract !== undefined) {
			const contractIssue = evidenceContractIssue(
				value.semanticAssessment.contract,
				`${label}.contract`,
			);
			if (contractIssue) return contractIssue;
		}
		if (value.semanticAssessment.judgments !== undefined) {
			const judgmentsIssue = evidenceJudgmentsIssue(
				value.semanticAssessment.judgments,
				`${label}.judgments`,
			);
			if (judgmentsIssue) return judgmentsIssue;
		}
	}
	return qualityIssue(
		value.quality,
		`${taskLabel} evidence ${value.id}.quality`,
	);
}

function qualityIssue(value: unknown, label: string): string | undefined {
	if (!isObjectRecord(value)) return `${label} must be an object`;
	if (!isNonEmptyString(value.source)) return `${label}.source is required`;
	if (typeof value.reproducible !== "boolean") {
		return `${label}.reproducible must be a boolean`;
	}
	if (!hasAllowedValue(VERIFIERS, value.verifier)) {
		return `${label}.verifier is invalid`;
	}
	if (!isStringArray(value.artifactRefs)) {
		return `${label}.artifactRefs must be a string array`;
	}
	for (const field of ["command", "observedOutput"] as const) {
		if (value[field] !== undefined && typeof value[field] !== "string") {
			return `${label}.${field} must be a string`;
		}
	}
	return undefined;
}

function stepIssue(
	value: unknown,
	taskId: string,
	taskLabel: string,
): string | undefined {
	if (!isObjectRecord(value)) return `${taskLabel} step must be an object`;
	if (!isNonEmptyString(value.id)) return `${taskLabel} step.id is required`;
	if (value.taskId !== taskId)
		return `${taskLabel} step ${value.id}.taskId is invalid`;
	for (const field of ["text", "expectedOutput"] as const) {
		if (!isNonEmptyString(value[field])) {
			return `${taskLabel} step ${value.id}.${field} is required`;
		}
	}
	if (!hasAllowedValue(STEP_STATUSES, value.status)) {
		return `${taskLabel} step ${value.id}.status is invalid`;
	}
	if (!hasAllowedValue(DECOMPOSITION_STATUSES, value.decompositionStatus)) {
		return `${taskLabel} step ${value.id}.decompositionStatus is invalid`;
	}
	if (!Number.isInteger(value.depth) || (value.depth as number) < 0) {
		return `${taskLabel} step ${value.id}.depth must be a non-negative integer`;
	}
	for (const field of [
		"childStepIds",
		"evidenceIds",
		"criterionIds",
		"allowedActions",
	] as const) {
		if (!isStringArray(value[field])) {
			return `${taskLabel} step ${value.id}.${field} must be a string array`;
		}
	}
	if (typeof value.evidenceRequired !== "boolean") {
		return `${taskLabel} step ${value.id}.evidenceRequired must be a boolean`;
	}
	for (const field of [
		"parentStepId",
		"note",
		"startedAt",
		"completedAt",
	] as const) {
		if (value[field] !== undefined && typeof value[field] !== "string") {
			return `${taskLabel} step ${value.id}.${field} must be a string`;
		}
	}
	if (value.evidenceContract !== undefined) {
		const contractLabel = `${taskLabel} step ${value.id}.evidenceContract`;
		const contractIssue = evidenceContractIssue(
			value.evidenceContract,
			contractLabel,
			String(value.id),
		);
		if (contractIssue) return contractIssue;
		const contract = value.evidenceContract as Record<string, unknown>;
		if (
			contract.id !== `${String(value.id)}-V1` ||
			contract.claim !== value.expectedOutput ||
			!sameStringArrays(contract.criterionIds, value.criterionIds) ||
			!sameStringArrays(contract.verificationHints, value.allowedActions)
		) {
			return `${contractLabel} does not match its plan step`;
		}
	}
	if (value.semanticAssessment !== undefined) {
		const label = `${taskLabel} step ${value.id}.semanticAssessment`;
		if (!isObjectRecord(value.semanticAssessment)) {
			return `${label} must be an object`;
		}
		const { recheck } = value.semanticAssessment;
		if (recheck !== undefined) {
			if (!isObjectRecord(recheck)) return `${label}.recheck must be an object`;
			if (semanticProvenanceProblem(recheck.provenance)) {
				return `${label}.recheck.provenance is invalid`;
			}
		}
	}
	const granularityIssue = granularityCheckIssue(
		value.granularityCheck,
		`${taskLabel} step ${value.id}.granularityCheck`,
	);
	if (granularityIssue) return granularityIssue;
	return planQualityIssue(
		value.planQuality,
		`${taskLabel} step ${value.id}.planQuality`,
	);
}

function sameStringArrays(left: unknown, right: unknown): boolean {
	return (
		Array.isArray(left) &&
		Array.isArray(right) &&
		left.length === right.length &&
		left.every((value, index) => value === right[index])
	);
}

function evidenceContractIssue(
	value: unknown,
	label: string,
	expectedStepId?: string,
): string | undefined {
	if (!isObjectRecord(value)) return `${label} must be an object`;
	if (value.version !== EVIDENCE_CONTRACT_VERSION) {
		return `${label}.version is invalid`;
	}
	if (!isNonEmptyString(value.id)) return `${label}.id is required`;
	if (!isNonEmptyString(value.stepId)) return `${label}.stepId is required`;
	if (expectedStepId && value.stepId !== expectedStepId) {
		return `${label}.stepId is invalid`;
	}
	if (!isNonEmptyString(value.claim)) return `${label}.claim is required`;
	if (!isNonEmptyString(value.observationRequirement)) {
		return `${label}.observationRequirement is required`;
	}
	if (!isStringArray(value.criterionIds)) {
		return `${label}.criterionIds must be a string array`;
	}
	if (!isStringArray(value.verificationHints)) {
		return `${label}.verificationHints must be a string array`;
	}
	return undefined;
}

function evidenceJudgmentsIssue(
	value: unknown,
	label: string,
): string | undefined {
	if (!isObjectRecord(value)) return `${label} must be an object`;
	for (const name of [
		"actualObservation",
		"sourceTraceable",
		"claimSupported",
		"contradictionFree",
	] as const) {
		const judgment = value[name];
		if (!isObjectRecord(judgment)) return `${label}.${name} must be an object`;
		if (typeof judgment.value !== "boolean") {
			return `${label}.${name}.value must be a boolean`;
		}
		if (!isBoundedNumber(judgment.confidence, 0, 1)) {
			return `${label}.${name}.confidence must be between 0 and 1`;
		}
	}
	return undefined;
}

function granularityCheckIssue(
	value: unknown,
	label: string,
): string | undefined {
	if (!isObjectRecord(value)) return `${label} must be an object`;
	if (!isNonEmptyString(value.reason)) return `${label}.reason is required`;
	for (const field of [
		"isAtomic",
		"canBeDoneInOneAgentAction",
		"hasSingleObservableOutput",
		"hasSingleVerificationMethod",
		"hasNoHiddenSubtasks",
	] as const) {
		if (typeof value[field] !== "boolean")
			return `${label}.${field} must be a boolean`;
	}
	return undefined;
}

function planQualityIssue(value: unknown, label: string): string | undefined {
	if (!isObjectRecord(value)) return `${label} must be an object`;
	if (!isBoundedNumber(value.score, 0, 100)) {
		return `${label}.score must be between 0 and 100`;
	}
	if (!isStringArray(value.issues))
		return `${label}.issues must be a string array`;
	return undefined;
}

function decisionIssue(
	value: unknown,
	taskId: string,
	taskLabel: string,
): string | undefined {
	if (!isObjectRecord(value)) return `${taskLabel} decision must be an object`;
	if (!isNonEmptyString(value.id))
		return `${taskLabel} decision.id is required`;
	if (value.taskId !== taskId)
		return `${taskLabel} decision ${value.id}.taskId is invalid`;
	for (const field of ["question", "decision"] as const) {
		if (!isNonEmptyString(value[field])) {
			return `${taskLabel} decision ${value.id}.${field} is required`;
		}
	}
	if (!hasAllowedValue(DECIDERS, value.decidedBy)) {
		return `${taskLabel} decision ${value.id}.decidedBy is invalid`;
	}
	if (!isIsoTimestamp(value.createdAt)) {
		return `${taskLabel} decision ${value.id}.createdAt must be an ISO timestamp`;
	}
	for (const field of ["rationale", "impact"] as const) {
		if (value[field] !== undefined && typeof value[field] !== "string") {
			return `${taskLabel} decision ${value.id}.${field} must be a string`;
		}
	}
	return undefined;
}

function blockerIssue(
	value: unknown,
	taskId: string,
	taskLabel: string,
): string | undefined {
	if (!isObjectRecord(value)) return `${taskLabel} blocker must be an object`;
	if (!isNonEmptyString(value.id)) return `${taskLabel} blocker.id is required`;
	if (value.taskId !== taskId)
		return `${taskLabel} blocker ${value.id}.taskId is invalid`;
	for (const field of ["reason", "neededToUnblock"] as const) {
		if (!isNonEmptyString(value[field])) {
			return `${taskLabel} blocker ${value.id}.${field} is required`;
		}
	}
	if (!hasAllowedValue(BLOCKER_SOURCES, value.blockedBy)) {
		return `${taskLabel} blocker ${value.id}.blockedBy is invalid`;
	}
	if (!isIsoTimestamp(value.since)) {
		return `${taskLabel} blocker ${value.id}.since must be an ISO timestamp`;
	}
	if (value.resolvedAt !== undefined && !isIsoTimestamp(value.resolvedAt)) {
		return `${taskLabel} blocker ${value.id}.resolvedAt must be an ISO timestamp`;
	}
	return undefined;
}

function hasAllowedValue(
	values: Readonly<Record<string, true>>,
	value: unknown,
): boolean {
	return typeof value === "string" && values[value] === true;
}

function isNonEmptyString(value: unknown): value is string {
	return typeof value === "string" && value.trim().length > 0;
}

function isStringArray(value: unknown): value is string[] {
	return (
		Array.isArray(value) && value.every((item) => typeof item === "string")
	);
}

function isBoundedNumber(
	value: unknown,
	minimum: number,
	maximum: number,
): boolean {
	return (
		typeof value === "number" &&
		Number.isFinite(value) &&
		value >= minimum &&
		value <= maximum
	);
}

function isIsoTimestamp(value: unknown): value is string {
	if (typeof value !== "string") return false;
	const timestamp = Date.parse(value);
	return (
		Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
	);
}
