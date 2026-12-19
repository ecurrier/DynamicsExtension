import { type SearchPickerOption } from "@/shared/lib";
import { imagePropertyName, imageTypeChoices, imageTypesFor } from "@/shared/lib/pluginRegistration";
import { type ImageType, type RegistrationImage, type StepDraft } from "@/shared/types";

import { IMAGE_TYPE_LABELS } from "./captions";
import { stageText } from "./stepForm";

export const ALL_COLUMNS_TEXT = "All columns";

export const IMAGE_COLUMNS_PLACEHOLDER = "Type to find a Column";

export const NO_IMAGES_TEXT = "None";

export const imageTypeText = (type: ImageType): string => IMAGE_TYPE_LABELS[type];

export const imageTypeOptions = (draft: Pick<StepDraft, "message" | "stage">, current: ImageType): SearchPickerOption[] =>
	imageTypeChoices({ message: draft.message, stage: draft.stage, current }).map((type) => ({ value: type, text: imageTypeText(type) }));

export const imageTypeFromPicker = (value: string): ImageType | null => (value === "PreImage" || value === "PostImage" || value === "Both" ? value : null);

export const imagesStatusText = (draft: Pick<StepDraft, "message" | "stage" | "images">): string | null => {
	if (draft.message === "") {
		return "Select a message first";
	}
	if (imagePropertyName(draft.message) === null) {
		return `Not available for the message ${draft.message}`;
	}
	if (imageTypesFor(draft.message, draft.stage).length === 0) {
		return `Not available for ${draft.message} at ${stageText(draft.stage)}`;
	}
	return draft.images.length === 0 ? NO_IMAGES_TEXT : null;
};

export const imageColumnsPlaceholder = (image: Pick<RegistrationImage, "columns">): string =>
	image.columns.length === 0 ? ALL_COLUMNS_TEXT : IMAGE_COLUMNS_PLACEHOLDER;

export const addImageLabel = (type: ImageType): string => `Add ${imageTypeText(type)}`;

export const removeImageLabel = (image: Pick<RegistrationImage, "entityAlias">): string =>
	image.entityAlias.trim() === "" ? "Remove Image" : `Remove Image ${image.entityAlias}`;
