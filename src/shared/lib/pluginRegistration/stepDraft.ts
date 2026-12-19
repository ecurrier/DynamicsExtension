import {
	type MessageTables,
	type RegistrationPluginType,
	type RegistrationStep,
	STEP_MODE,
	STEP_STAGE,
	type StepChanges,
	type StepDraft,
	type StepDraftChange,
	type StepMessage,
} from "@/shared/types";

import { takesFilteringColumns } from "./filteringColumns";
import { type ImageProblems, imageProblems, imagesWithColumnsOf, rebaseStepImages, stepImagesToSave } from "./stepImages";
import { derivedStepName, isDerivedStepName } from "./stepName";

export const STEP_TEXT_LIMIT = 256;

export const EXECUTION_ORDER_LIMIT = 2_147_483_647;

export type StepDraftField = "table" | "executionOrder" | "name" | "description";

export type StepDraftProblems = Partial<Record<StepDraftField, string>> & { images?: ImageProblems };

export type StepBinding =
	| { state: "unchanged" }
	| { state: "pending" }
	| { state: "resolved"; messageId: string; filterId: string | null }
	| { state: "unavailable"; problem: string };

type BoundStep = Pick<RegistrationStep, "message" | "table">;

export const stepDraftOf = (step: RegistrationStep): StepDraft => ({
	pluginTypeId: step.pluginTypeId,
	pluginTypeName: step.pluginTypeName,
	message: step.message,
	messageId: null,
	table: step.table,
	stage: step.stage,
	mode: step.mode,
	executionOrder: step.executionOrder,
	filteringColumns: [...step.filteringColumns],
	images: step.images,
	name: isDerivedStepName(step) ? "" : step.name,
	runAsUser: step.runAsUser,
	description: step.description ?? "",
	asyncAutoDelete: step.asyncAutoDelete,
	unsecureConfiguration: step.unsecureConfiguration ?? "",
	secureConfiguration: { kind: "unchanged" },
});

export const applyStepDraftChange = (draft: StepDraft, change: StepDraftChange): StepDraft => ({
	...draft,
	...(typeof change === "function" ? change(draft) : change),
});

export const withStepPluginType = (pluginType: Pick<RegistrationPluginType, "id" | "typeName">): Partial<StepDraft> => ({
	pluginTypeId: pluginType.id,
	pluginTypeName: pluginType.typeName,
});

export const withStepMessage = (message: Pick<StepMessage, "id" | "name">): Partial<StepDraft> => ({
	message: message.name,
	messageId: message.id,
	...(takesFilteringColumns(message.name) ? {} : { filteringColumns: [] }),
});

export const withStepTable = (table: string | null): Partial<StepDraft> => ({
	table,
	...(table === null ? { filteringColumns: [] } : {}),
});

export const withTableColumns =
	(table: string, columns: readonly string[]) =>
	(draft: StepDraft): Partial<StepDraft> => {
		if (draft.table !== table) {
			return {};
		}
		const known = new Set(columns);
		const kept = draft.filteringColumns.filter((column) => known.has(column));
		const images = imagesWithColumnsOf(draft.images, known);
		return {
			...(kept.length === draft.filteringColumns.length ? {} : { filteringColumns: kept }),
			...(images === draft.images ? {} : { images }),
		};
	};

export const holdsTableColumns = (draft: Pick<StepDraft, "filteringColumns" | "images">): boolean =>
	draft.filteringColumns.length > 0 || draft.images.some((image) => image.columns.length > 0);

export const withStepStage = (draft: StepDraft, stage: number): Partial<StepDraft> => ({
	stage,
	...(stage !== STEP_STAGE.PostOperation && draft.mode === STEP_MODE.Asynchronous ? { mode: STEP_MODE.Synchronous } : {}),
});

export const withStepMode = (draft: StepDraft, mode: number): Partial<StepDraft> => ({
	mode,
	...(mode === STEP_MODE.Asynchronous ? { stage: STEP_STAGE.PostOperation } : {}),
});

export const showsFilteringColumns = (draft: Pick<StepDraft, "message" | "filteringColumns">): boolean =>
	takesFilteringColumns(draft.message) || draft.filteringColumns.length > 0;

export const hasTypedStepName = (draft: Pick<StepDraft, "name">): boolean => draft.name.trim() !== "";

export const stepNameToSave = (draft: Pick<StepDraft, "name" | "pluginTypeName" | "message" | "table">): string =>
	hasTypedStepName(draft) ? draft.name : derivedStepName(draft);

const nameChanged = (original: RegistrationStep, draft: StepDraft): boolean => {
	const name = stepNameToSave(draft);
	if (name === original.name) {
		return false;
	}
	return hasTypedStepName(draft) || original.name.trim() !== "" || name !== derivedStepName(original);
};

const sameList = (left: readonly string[], right: readonly string[]): boolean =>
	left.length === right.length && left.every((value, index) => value === right[index]);

const textOrNull = (value: string): string | null => (value === "" ? null : value);

export const stepBindingChanged = (original: BoundStep, draft: BoundStep): boolean => draft.message !== original.message || draft.table !== original.table;

export const stepMessageId = (draft: Pick<StepDraft, "message" | "messageId">, messages: readonly StepMessage[] | undefined): string | null | undefined => {
	if (draft.messageId !== null) {
		return draft.messageId;
	}
	if (messages === undefined) {
		return undefined;
	}
	return messages.find((message) => message.name === draft.message)?.id ?? null;
};

export const stepBinding = ({
	original,
	draft,
	messageId,
	tables,
}: {
	original: BoundStep;
	draft: BoundStep;
	messageId: string | null | undefined;
	tables: MessageTables | undefined;
}): StepBinding => {
	if (!stepBindingChanged(original, draft)) {
		return { state: "unchanged" };
	}
	if (messageId === null) {
		return { state: "unavailable", problem: `The message ${draft.message} does not allow custom steps.` };
	}
	if (messageId === undefined || tables === undefined) {
		return { state: "pending" };
	}
	if (draft.table === null) {
		return tables.allowsNoTable
			? { state: "resolved", messageId, filterId: tables.noTableFilterId }
			: { state: "unavailable", problem: `The message ${draft.message} needs a Primary table.` };
	}
	const filter = tables.tables.find((entry) => entry.table === draft.table);
	return filter
		? { state: "resolved", messageId, filterId: filter.filterId }
		: { state: "unavailable", problem: `The message ${draft.message} is not available for the Table ${draft.table}.` };
};

export const stepChanges = ({ original, draft, binding }: { original: RegistrationStep; draft: StepDraft; binding: StepBinding }): StepChanges => {
	const changes: StepChanges = {};
	if (nameChanged(original, draft)) {
		changes.name = stepNameToSave(draft);
	}
	if (draft.pluginTypeId !== original.pluginTypeId) {
		changes.pluginTypeId = draft.pluginTypeId;
	}
	if (binding.state === "resolved") {
		if (draft.message !== original.message) {
			changes.messageId = binding.messageId;
		}
		changes.filterId = binding.filterId;
	}
	if (draft.stage !== original.stage) {
		changes.stage = draft.stage;
	}
	if (draft.mode !== original.mode) {
		changes.mode = draft.mode;
	}
	if (draft.executionOrder !== null && draft.executionOrder !== original.executionOrder) {
		changes.executionOrder = draft.executionOrder;
	}
	if (!sameList(draft.filteringColumns, original.filteringColumns)) {
		changes.filteringColumns = [...draft.filteringColumns];
	}
	if (draft.description !== (original.description ?? "")) {
		changes.description = textOrNull(draft.description);
	}
	if ((draft.runAsUser?.id ?? null) !== (original.runAsUser?.id ?? null)) {
		changes.runAsUserId = draft.runAsUser?.id ?? null;
	}
	if (draft.asyncAutoDelete !== original.asyncAutoDelete) {
		changes.asyncAutoDelete = draft.asyncAutoDelete;
	}
	if (draft.unsecureConfiguration !== (original.unsecureConfiguration ?? "")) {
		changes.unsecureConfiguration = textOrNull(draft.unsecureConfiguration);
	}
	return changes;
};

export const hasStepChanges = (changes: StepChanges): boolean => Object.keys(changes).length > 0;

export const stepDraftProblems = ({
	draft,
	binding,
	original,
}: {
	draft: StepDraft;
	binding: StepBinding;
	original?: Pick<RegistrationStep, "message" | "stage" | "images"> | null;
}): StepDraftProblems => {
	const problems: StepDraftProblems = {};
	const images = imageProblems({ draft, original });
	if (Object.keys(images).length > 0) {
		problems.images = images;
	}
	if (binding.state === "unavailable") {
		problems.table = binding.problem;
	}
	if (draft.executionOrder === null) {
		problems.executionOrder = `Enter a whole number from 1 to ${EXECUTION_ORDER_LIMIT}.`;
	}
	if (draft.name.length > STEP_TEXT_LIMIT) {
		problems.name = `Use ${STEP_TEXT_LIMIT} characters or fewer.`;
	}
	if (draft.description.length > STEP_TEXT_LIMIT) {
		problems.description = `Use ${STEP_TEXT_LIMIT} characters or fewer.`;
	}
	return problems;
};

export const hasStepDraftProblems = (problems: StepDraftProblems): boolean => Object.keys(problems).length > 0;

export const toExecutionOrder = (text: string): number | null => {
	const value = Number(text.trim());
	return text.trim() !== "" && Number.isInteger(value) && value >= 1 && value <= EXECUTION_ORDER_LIMIT ? value : null;
};

export const stepFromDraft = ({
	original,
	draft,
	hasSecureConfiguration,
	createdImages,
}: {
	original: RegistrationStep;
	draft: StepDraft;
	hasSecureConfiguration: boolean;
	createdImages?: ReadonlyMap<string, string>;
}): RegistrationStep => ({
	...original,
	name: nameChanged(original, draft) ? stepNameToSave(draft) : original.name,
	pluginTypeId: draft.pluginTypeId,
	pluginTypeName: draft.pluginTypeName,
	message: draft.message,
	table: draft.table,
	stage: draft.stage,
	mode: draft.mode,
	executionOrder: draft.executionOrder ?? original.executionOrder,
	filteringColumns: [...draft.filteringColumns],
	description: textOrNull(draft.description),
	runAsUser: draft.runAsUser,
	asyncAutoDelete: draft.asyncAutoDelete,
	unsecureConfiguration: textOrNull(draft.unsecureConfiguration),
	hasSecureConfiguration,
	images: stepImagesToSave({ original, draft, created: createdImages }),
});

const sameValue = (left: unknown, right: unknown): boolean => JSON.stringify(left) === JSON.stringify(right);

export const rebaseStepDraft = ({ draft, before, after }: { draft: StepDraft; before: RegistrationStep; after: RegistrationStep }): StepDraft => {
	const previous = stepDraftOf(before);
	const next = stepDraftOf(after);
	const rebased: Partial<Record<keyof StepDraft, unknown>> = {};
	for (const key of Object.keys(draft) as (keyof StepDraft)[]) {
		rebased[key] = sameValue(draft[key], previous[key]) ? next[key] : draft[key];
	}
	rebased.images = rebaseStepImages({ draft: draft.images, before: before.images, after: after.images });
	return rebased as StepDraft;
};
