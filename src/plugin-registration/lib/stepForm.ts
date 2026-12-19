import { type SearchPickerOption } from "@/shared/lib";
import { hasTypedStepName, stepWarnings } from "@/shared/lib/pluginRegistration";
import {
	type MessageTables,
	type QueryColumn,
	type QueryTableSummary,
	type Registration,
	type RegistrationUser,
	STEP_MODE,
	STEP_MODE_LABELS,
	STEP_STAGE,
	STEP_STAGE_LABELS,
	type StepDraft,
	type StepMessage,
	type StepSecureConfiguration,
	type SystemUser,
	type TableMessage,
} from "@/shared/types";

import { type TableNames } from "./captions";
import { stepWarningTexts } from "./warnings";

export type LoadedSecureConfiguration = StepSecureConfiguration | { state: "loading" } | { state: "failed"; message: string };

export interface ColumnOption {
	value: string;
	label: string;
	description?: string;
}

export const NO_TABLE_VALUE = "";

export const NO_TABLE_TEXT = "(none)";

export const CALLING_USER_ID = "";

export const CALLING_USER: SystemUser = { id: CALLING_USER_ID, fullName: "Calling User", azureAdObjectId: null, domainName: null, isDisabled: false };

const UNKNOWN_USER = "Unknown user";

const compareText = (left: string, right: string): number => left.localeCompare(right, undefined, { sensitivity: "base" });

export const pluginTypeOptions = (registration: Pick<Registration, "pluginTypes" | "assemblies">): SearchPickerOption[] => {
	const assemblies = new Map(registration.assemblies.map((assembly) => [assembly.id, assembly.name]));
	return registration.pluginTypes
		.filter((type) => !type.isWorkflowActivity)
		.map((type) => ({ value: type.id, text: type.typeName, secondary: assemblies.get(type.assemblyId) }))
		.sort((left, right) => compareText(left.text, right.text));
};

export const messageOptions = (messages: readonly StepMessage[] | undefined, ofTable: readonly TableMessage[] | undefined): SearchPickerOption[] => {
	const offered = ofTable ? new Set(ofTable.map((message) => message.id)) : null;
	return (messages ?? [])
		.filter((message) => offered === null || offered.has(message.id))
		.map((message) => ({ value: message.id, text: message.name, secondary: message.isCustomApi ? "Custom API" : undefined }));
};

const UNLISTED_MESSAGE_PREFIX = "name:";

export const messagePickerValue = (draft: Pick<StepDraft, "message">, messageId: string | null | undefined): string | null => {
	if (draft.message === "") {
		return null;
	}
	return messageId ?? `${UNLISTED_MESSAGE_PREFIX}${draft.message}`;
};

const tableOption = (table: string, tableNames: TableNames): SearchPickerOption => {
	const displayName = tableNames.get(table.toLowerCase())?.trim() ?? "";
	return { value: table, text: table, secondary: displayName === "" || displayName === table ? undefined : displayName };
};

export const tableOptions = ({
	ofMessage,
	tables,
	tableNames,
}: {
	ofMessage: MessageTables | undefined;
	tables: readonly Pick<QueryTableSummary, "logicalName">[] | undefined;
	tableNames: TableNames;
}): SearchPickerOption[] => {
	const names = ofMessage ? ofMessage.tables.map((entry) => entry.table) : (tables ?? []).map((table) => table.logicalName).sort(compareText);
	return [{ value: NO_TABLE_VALUE, text: NO_TABLE_TEXT }, ...names.map((name) => tableOption(name, tableNames))];
};

export const tablePickerValue = (table: string | null): string => table ?? NO_TABLE_VALUE;

export const tableFromPicker = (value: string): string | null => (value === NO_TABLE_VALUE ? null : value);

export const columnOptions = (columns: readonly QueryColumn[] | undefined, selected: readonly string[]): ColumnOption[] => {
	const offered = (columns ?? [])
		.filter((column) => column.attributeOf === null && !column.isPrimaryId)
		.map((column) => ({ value: column.logicalName, label: column.logicalName, description: column.displayName }))
		.sort((left, right) => compareText(left.label, right.label));
	const known = new Set(offered.map((option) => option.value));
	return [...offered, ...selected.filter((column) => !known.has(column)).map((column) => ({ value: column, label: column }))];
};

const numberedOption = (value: number, labels: Record<number, string>, secondary?: string): SearchPickerOption => ({
	value: String(value),
	text: labels[value] ?? String(value),
	secondary,
});

export const STAGE_OPTIONS: readonly SearchPickerOption[] = [STEP_STAGE.PreValidation, STEP_STAGE.PreOperation, STEP_STAGE.PostOperation].map((stage) =>
	numberedOption(stage, STEP_STAGE_LABELS)
);

export const MODE_OPTIONS: readonly SearchPickerOption[] = [
	numberedOption(STEP_MODE.Synchronous, STEP_MODE_LABELS),
	numberedOption(STEP_MODE.Asynchronous, STEP_MODE_LABELS, "PostOperation only"),
];

export const stageText = (stage: number): string => STEP_STAGE_LABELS[stage] ?? `Stage ${stage}`;

export const modeText = (mode: number): string => STEP_MODE_LABELS[mode] ?? `Execution mode ${mode}`;

export const userToRunAs = (user: SystemUser): RegistrationUser | null => (user.id === CALLING_USER_ID ? null : { id: user.id, name: user.fullName });

export const runAsSystemUser = (user: RegistrationUser | null): SystemUser =>
	user === null ? CALLING_USER : { id: user.id, fullName: user.name ?? UNKNOWN_USER, azureAdObjectId: null, domainName: null, isDisabled: false };

export const runAsChoices = (selected: RegistrationUser | null, found: readonly SystemUser[]): SystemUser[] => {
	const others = found.filter((user) => user.id !== selected?.id);
	return selected === null ? [CALLING_USER, ...others] : [CALLING_USER, runAsSystemUser(selected), ...others];
};

export const secureConfigurationShownAsSet = (loaded: LoadedSecureConfiguration, draft: Pick<StepDraft, "secureConfiguration">, known: boolean): boolean => {
	const edit = draft.secureConfiguration;
	if (edit.kind === "clear") {
		return false;
	}
	if (edit.kind === "replace" && edit.value !== "") {
		return true;
	}
	if (edit.kind === "replace" && loaded.state === "readable") {
		return false;
	}
	if (loaded.state === "loading" || loaded.state === "failed") {
		return known;
	}
	return loaded.state !== "none";
};

export const moreOptionsSet = ({ draft, secureConfigurationSet }: { draft: StepDraft; secureConfigurationSet: boolean }): number =>
	[
		hasTypedStepName(draft),
		draft.runAsUser !== null,
		draft.description !== "",
		draft.mode === STEP_MODE.Asynchronous && draft.asyncAutoDelete,
		draft.unsecureConfiguration !== "",
		secureConfigurationSet,
	].filter(Boolean).length;

export const moreOptionsCaption = (set: number): string => (set === 0 ? "(optional)" : `(optional) · ${set} set`);

export const draftWarningTexts = ({ stepId, draft, registration }: { stepId: string | null; draft: StepDraft; registration: Registration }): string[] =>
	stepWarningTexts(
		stepWarnings(
			{
				id: stepId ?? "",
				pluginTypeId: draft.pluginTypeId,
				message: draft.message,
				table: draft.table,
				stage: draft.stage,
				filteringColumns: draft.filteringColumns,
				images: draft.images,
			},
			registration
		)
	);
