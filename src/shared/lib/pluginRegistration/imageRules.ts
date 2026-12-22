import { type ImageType, STEP_STAGE } from "@/shared/types";

const IMAGE_PROPERTY_NAMES: ReadonlyMap<string, string> = new Map([
	["Create", "Id"],
	["Update", "Target"],
	["Delete", "Target"],
	["Assign", "Target"],
	["Route", "Target"],
	["SetState", "EntityMoniker"],
	["Merge", "Target"],
	["Send", "EmailId"],
	["DeliverIncoming", "EmailId"],
	["DeliverPromote", "EmailId"],
]);

export const imagePropertyName = (message: string): string | null => IMAGE_PROPERTY_NAMES.get(message) ?? null;

export const imageTypesFor = (message: string, stage: number): ImageType[] => {
	if (!IMAGE_PROPERTY_NAMES.has(message)) {
		return [];
	}
	const types: ImageType[] = [];
	if (message !== "Create") {
		types.push("PreImage");
	}
	if (message !== "Delete" && stage === STEP_STAGE.PostOperation) {
		types.push("PostImage");
	}
	return types;
};
