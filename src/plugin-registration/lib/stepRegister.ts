import { type RegistrationGroup, type StepDraft, type StepSeed } from "@/shared/types";

import { groupTitle, stepTrigger } from "./captions";

export const ADD_STEP_TEXT = "Step";

export const PLUGIN_TYPE_FIELD = "Plug-in Type";

export const MESSAGE_FIELD = "Message";

export const groupStepSeed = (group: RegistrationGroup, parent: RegistrationGroup | null = null): StepSeed | null => {
	if (group.kind === "pluginType") {
		return group.pluginType.isWorkflowActivity ? null : { pluginTypeId: group.pluginType.id };
	}
	if (group.kind === "message" && parent?.kind === "table") {
		return { message: group.message, table: parent.table };
	}
	if (group.kind === "table" && parent?.kind === "message") {
		return { message: parent.message, table: group.table };
	}
	return null;
};

export const addStepLabel = (group: RegistrationGroup, seed: StepSeed): string =>
	seed.message === undefined
		? `Register a step for ${groupTitle(group)}`
		: `Register a step on ${stepTrigger({ message: seed.message, table: seed.table ?? null })}`;

export const firstEmptyStepField = (draft: Pick<StepDraft, "pluginTypeId" | "message">): string | null => {
	if (draft.pluginTypeId === "") {
		return PLUGIN_TYPE_FIELD;
	}
	return draft.message === "" ? MESSAGE_FIELD : null;
};
