import {
	type ImageType,
	type RegistrationGroup,
	type RegistrationGrouping,
	type RegistrationImage,
	type RegistrationStep,
	STEP_MODE_LABELS,
	STEP_STAGE_LABELS,
	type StepWarning,
} from "@/shared/types";

import { NO_WARNINGS, stepWarningTexts } from "./warnings";

export type TableNames = ReadonlyMap<string, string>;

export const NO_TABLE_NAMES: TableNames = new Map();

export const tableNamesFrom = (tables: readonly { logicalName: string; displayName: string }[]): TableNames =>
	new Map(tables.map((table) => [table.logicalName.toLowerCase(), table.displayName]));

const SEPARATOR = " · ";

const NO_TABLE_TITLE = "No Table";

const ANY_TABLE = "any Table";

export const IMAGE_TYPE_LABELS: Record<ImageType, string> = {
	PreImage: "PreImage",
	PostImage: "PostImage",
	Both: "PreImage and PostImage",
};

const joined = (parts: (string | null)[], separator: string): string => parts.filter((part): part is string => part !== null && part !== "").join(separator);

export const stepCountText = (count: number): string => {
	if (count === 0) {
		return "no steps";
	}
	return count === 1 ? "1 step" : `${count} steps`;
};

export const shortTypeName = (typeName: string): string => {
	const name = typeName.trim();
	const last = name.slice(name.lastIndexOf(".") + 1);
	return last === "" ? name : last;
};

export const groupTitle = (group: RegistrationGroup): string => {
	switch (group.kind) {
		case "package":
			return group.package.name;
		case "assembly":
			return group.assembly.name;
		case "pluginType":
			return shortTypeName(group.pluginType.typeName);
		case "table":
			return group.table ?? NO_TABLE_TITLE;
		case "message":
			return group.message;
	}
};

const tableDisplayName = (table: string | null, tableNames: TableNames): string | null => {
	if (table === null) {
		return null;
	}
	const displayName = tableNames.get(table.toLowerCase())?.trim() ?? "";
	return displayName === "" || displayName === table ? null : displayName;
};

const groupCaptionParts = (group: RegistrationGroup, tableNames: TableNames): (string | null)[] => {
	const count = stepCountText(group.stepCount);
	switch (group.kind) {
		case "package":
			return ["Package", group.package.version, count];
		case "assembly":
			return ["Assembly", group.assembly.version, count];
		case "pluginType":
			return [group.pluginType.isWorkflowActivity ? "Workflow activity" : count];
		case "table":
			return [tableDisplayName(group.table, tableNames), count];
		case "message":
			return [count];
	}
};

export const groupCaption = (group: RegistrationGroup, tableNames: TableNames = NO_TABLE_NAMES): string =>
	joined(groupCaptionParts(group, tableNames), SEPARATOR);

export const groupIsManaged = (group: RegistrationGroup): boolean => {
	switch (group.kind) {
		case "package":
			return group.package.isManaged;
		case "assembly":
			return group.assembly.isManaged;
		case "pluginType":
			return group.pluginType.isManaged;
		case "table":
		case "message":
			return false;
	}
};

export const groupFullName = (group: RegistrationGroup): string => (group.kind === "pluginType" ? group.pluginType.typeName : groupTitle(group));

type TitledStep = Pick<RegistrationStep, "message" | "table" | "pluginTypeName">;

export const stepTrigger = (step: Pick<RegistrationStep, "message" | "table">): string => `${step.message} of ${step.table ?? ANY_TABLE}`;

export const stepTitle = (step: TitledStep, grouping: RegistrationGrouping): string =>
	grouping === "assembly" ? stepTrigger(step) : shortTypeName(step.pluginTypeName);

export const showsExecutionOrder = (grouping: RegistrationGrouping): boolean => grouping !== "assembly";

const stageLabel = (stage: number): string => STEP_STAGE_LABELS[stage] ?? `Stage ${stage}`;

const modeLabel = (mode: number): string => STEP_MODE_LABELS[mode] ?? `Execution mode ${mode}`;

export const stepCaption = (step: Pick<RegistrationStep, "stage" | "mode">): string => `${stageLabel(step.stage)}${SEPARATOR}${modeLabel(step.mode)}`;

export const stepStateText = (step: Pick<RegistrationStep, "enabled">): string => (step.enabled ? "Enabled" : "Disabled");

export const imageColumnsText = (image: Pick<RegistrationImage, "columns">): string => (image.columns.length === 0 ? "all columns" : image.columns.join(", "));

export const imageCaption = (image: Pick<RegistrationImage, "type" | "columns">): string =>
	`${IMAGE_TYPE_LABELS[image.type]}${SEPARATOR}${imageColumnsText(image)}`;

export const groupLabel = (group: RegistrationGroup, tableNames: TableNames = NO_TABLE_NAMES): string =>
	joined([groupTitle(group), ...groupCaptionParts(group, tableNames), groupIsManaged(group) ? "Managed" : null], ", ");

type LabelledStep = TitledStep & Pick<RegistrationStep, "executionOrder" | "stage" | "mode" | "isManaged" | "enabled" | "images">;

const imageCountText = (count: number): string | null => {
	if (count === 0) {
		return null;
	}
	return count === 1 ? "1 Image" : `${count} Images`;
};

export const stepWarningLabel = (warnings: readonly StepWarning[]): string | null =>
	warnings.length === 0 ? null : `Warning: ${stepWarningTexts(warnings).join(" ")}`;

export const stepLabel = (step: LabelledStep, grouping: RegistrationGrouping, warnings: readonly StepWarning[] = NO_WARNINGS): string =>
	joined(
		[
			stepTitle(step, grouping),
			showsExecutionOrder(grouping) ? `execution order ${step.executionOrder}` : null,
			stageLabel(step.stage),
			modeLabel(step.mode),
			stepWarningLabel(warnings),
			step.isManaged ? "Managed" : null,
			stepStateText(step),
			imageCountText(step.images.length),
		],
		", "
	);

export const imageLabel = (image: Pick<RegistrationImage, "entityAlias" | "type" | "columns">): string =>
	joined(["Image", image.entityAlias, IMAGE_TYPE_LABELS[image.type], imageColumnsText(image)], ", ");
