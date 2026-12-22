import {
	type ImageChanges,
	type ImageType,
	type RegistrationImage,
	type RegistrationStep,
	STEP_STAGE,
	type StepDraft,
	type StepSaveWrite,
} from "@/shared/types";

import { imagePropertyName, imageTypesFor } from "./imageRules";

export const IMAGE_ALIAS_LIMIT = 256;

const NEW_IMAGE_ID = "new-image:";

const ALIAS_MISSING = "Enter an entity alias.";
const ALIAS_TOO_LONG = `Use ${IMAGE_ALIAS_LIMIT} characters or fewer.`;
const ALIAS_TAKEN = "Another Image of this step has this entity alias.";

export type ImageWrite = Extract<StepSaveWrite, { kind: "createImage" | "updateImage" | "deleteImage" }>;

export interface ImageProblem {
	type?: string;
	entityAlias?: string;
}

export type ImageProblems = Record<string, ImageProblem>;

export type ImageEdit = Partial<Pick<RegistrationImage, "type" | "entityAlias" | "columns">>;

type PlacedStep = Pick<RegistrationStep, "message" | "stage">;

type StepWithImages = Pick<RegistrationStep, "message" | "images">;

type DraftWithImages = Pick<StepDraft, "message" | "images">;

const sameList = (left: readonly string[], right: readonly string[]): boolean =>
	left.length === right.length && left.every((value, index) => value === right[index]);

const sameImage = (left: RegistrationImage, right: RegistrationImage): boolean =>
	left.type === right.type &&
	left.name === right.name &&
	left.entityAlias === right.entityAlias &&
	left.messagePropertyName === right.messagePropertyName &&
	sameList(left.columns, right.columns);

const imagesById = (images: readonly RegistrationImage[]): Map<string, RegistrationImage> => new Map(images.map((image) => [image.id, image]));

const newImageId = (images: readonly RegistrationImage[]): string => {
	const used = new Set(images.map((image) => image.id));
	let index = 1;
	while (used.has(`${NEW_IMAGE_ID}${index}`)) {
		index += 1;
	}
	return `${NEW_IMAGE_ID}${index}`;
};

export const newStepImage = ({ type, message, images }: { type: ImageType; message: string; images: readonly RegistrationImage[] }): RegistrationImage => ({
	id: newImageId(images),
	type,
	name: type,
	entityAlias: type,
	columns: [],
	messagePropertyName: imagePropertyName(message) ?? "",
});

export const imageCopies = (images: readonly RegistrationImage[]): RegistrationImage[] =>
	images.map((image, index) => ({ ...image, id: `${NEW_IMAGE_ID}${index + 1}`, name: image.entityAlias, columns: [...image.columns] }));

export const withNewImage =
	(image: RegistrationImage) =>
	(draft: StepDraft): Partial<StepDraft> => ({ images: [...draft.images, image] });

export const withImageEdit =
	(id: string, edit: ImageEdit) =>
	(draft: StepDraft): Partial<StepDraft> => ({
		images: draft.images.map((image) =>
			image.id === id ? { ...image, ...edit, ...(edit.entityAlias === undefined ? {} : { name: edit.entityAlias }) } : image
		),
	});

export const withoutImage =
	(id: string) =>
	(draft: StepDraft): Partial<StepDraft> => ({ images: draft.images.filter((image) => image.id !== id) });

export const imagesWithColumnsOf = (images: RegistrationImage[], known: ReadonlySet<string>): RegistrationImage[] => {
	const pruned = images.map((image) => {
		const columns = image.columns.filter((column) => known.has(column));
		return columns.length === image.columns.length ? image : { ...image, columns };
	});
	return pruned.some((image, index) => image !== images[index]) ? pruned : images;
};

export const imageTypeChoices = ({ message, stage, current }: PlacedStep & { current: ImageType }): ImageType[] => {
	const allowed = imageTypesFor(message, stage);
	return allowed.includes(current) ? allowed : [...allowed, current];
};

const typesNeeded = (type: ImageType): ImageType[] => (type === "Both" ? ["PreImage", "PostImage"] : [type]);

export const imageTypeProblem = ({ type, message, stage }: PlacedStep & { type: ImageType }): string | null => {
	const allowed = imageTypesFor(message, stage);
	const missing = typesNeeded(type).find((needed) => !allowed.includes(needed));
	if (missing === undefined) {
		return null;
	}
	if (imagePropertyName(message) === null) {
		return `The message ${message} does not support Images. Remove this Image.`;
	}
	if (imageTypesFor(message, STEP_STAGE.PostOperation).includes(missing)) {
		return `A ${missing} is available only at PostOperation. Change the stage or remove this Image.`;
	}
	return `The message ${message} has no ${missing}. ${allowed.length > 0 ? "Change the Image type or remove this Image." : "Remove this Image."}`;
};

const aliasProblem = (alias: string): string | null => {
	if (alias.trim() === "") {
		return ALIAS_MISSING;
	}
	return alias.length > IMAGE_ALIAS_LIMIT ? ALIAS_TOO_LONG : null;
};

export const imageProblems = ({
	draft,
	original,
}: {
	draft: Pick<StepDraft, "message" | "stage" | "images">;
	original?: (PlacedStep & Pick<RegistrationStep, "images">) | null;
}): ImageProblems => {
	const stored = imagesById(original?.images ?? []);
	const moved = !original || draft.message !== original.message || draft.stage !== original.stage;
	const keepsAlias = (image: RegistrationImage): boolean => stored.get(image.id)?.entityAlias === image.entityAlias;
	const firstWithAlias = new Map<string, RegistrationImage>();
	const problems: ImageProblems = {};
	for (const image of draft.images) {
		const problem: ImageProblem = {};
		const type =
			moved || stored.get(image.id)?.type !== image.type ? imageTypeProblem({ type: image.type, message: draft.message, stage: draft.stage }) : null;
		if (type) {
			problem.type = type;
		}
		const first = firstWithAlias.get(image.entityAlias);
		if (!first) {
			firstWithAlias.set(image.entityAlias, image);
		}
		const taken = first !== undefined && !(keepsAlias(first) && keepsAlias(image));
		const entityAlias = (keepsAlias(image) ? null : aliasProblem(image.entityAlias)) ?? (taken ? ALIAS_TAKEN : null);
		if (entityAlias) {
			problem.entityAlias = entityAlias;
		}
		if (Object.keys(problem).length > 0) {
			problems[image.id] = problem;
		}
	}
	return problems;
};

export const stepImagesToSave = ({
	original,
	draft,
	created,
}: {
	original: StepWithImages;
	draft: DraftWithImages;
	created?: ReadonlyMap<string, string>;
}): RegistrationImage[] => {
	const stored = imagesById(original.images);
	const keepsPropertyName = draft.message === original.message;
	return draft.images.map((image) => {
		const isStored = stored.has(image.id);
		return {
			...image,
			id: created?.get(image.id) ?? image.id,
			name: isStored ? image.name : image.entityAlias,
			messagePropertyName: isStored && keepsPropertyName ? image.messagePropertyName : (imagePropertyName(draft.message) ?? image.messagePropertyName),
		};
	});
};

const imageChanges = (before: RegistrationImage, after: RegistrationImage): ImageChanges => {
	const changes: ImageChanges = {};
	if (after.type !== before.type) {
		changes.type = after.type;
	}
	if (after.entityAlias !== before.entityAlias) {
		changes.entityAlias = after.entityAlias;
	}
	if (!sameList(after.columns, before.columns)) {
		changes.columns = [...after.columns];
	}
	if (after.messagePropertyName !== before.messagePropertyName) {
		changes.messagePropertyName = after.messagePropertyName;
	}
	return changes;
};

export const imageWrites = ({ original, draft }: { original: StepWithImages & Pick<RegistrationStep, "id">; draft: DraftWithImages }): ImageWrite[] => {
	const stored = imagesById(original.images);
	const kept = new Set(draft.images.map((image) => image.id));
	const created: ImageWrite[] = [];
	const updated: ImageWrite[] = [];
	for (const image of stepImagesToSave({ original, draft })) {
		const before = stored.get(image.id);
		if (!before) {
			created.push({
				kind: "createImage",
				imageId: image.id,
				stepId: original.id,
				type: image.type,
				entityAlias: image.entityAlias,
				columns: [...image.columns],
				messagePropertyName: image.messagePropertyName,
			});
			continue;
		}
		const changes = imageChanges(before, image);
		if (Object.keys(changes).length > 0) {
			updated.push({ kind: "updateImage", id: image.id, entityAlias: image.entityAlias, changes });
		}
	}
	const deleted: ImageWrite[] = original.images
		.filter((image) => !kept.has(image.id))
		.map((image) => ({ kind: "deleteImage", id: image.id, entityAlias: image.entityAlias }));
	return [...created, ...updated, ...deleted];
};

export const storedImagesAfter = ({
	original,
	draft,
	saved,
	created,
}: {
	original: StepWithImages;
	draft: DraftWithImages;
	saved: readonly StepSaveWrite[];
	created: ReadonlyMap<string, string>;
}): RegistrationImage[] => {
	const written = imagesById(stepImagesToSave({ original, draft, created }));
	let stored = original.images;
	for (const write of saved) {
		if (write.kind === "createImage") {
			const image = written.get(created.get(write.imageId) ?? write.imageId);
			stored = image ? [...stored, image] : stored;
		} else if (write.kind === "updateImage") {
			stored = stored.map((image) => (image.id === write.id ? (written.get(write.id) ?? image) : image));
		} else if (write.kind === "deleteImage") {
			stored = stored.filter((image) => image.id !== write.id);
		}
	}
	return stored;
};

export const rebaseStepImages = ({
	draft,
	before,
	after,
}: {
	draft: RegistrationImage[];
	before: readonly RegistrationImage[];
	after: RegistrationImage[];
}): RegistrationImage[] => {
	const stored = imagesById(before);
	const current = imagesById(after);
	const held = new Set(draft.map((image) => image.id));
	const kept = draft.flatMap((image) => {
		const was = stored.get(image.id);
		if (!was || !sameImage(image, was)) {
			return [image];
		}
		const now = current.get(image.id);
		return now ? [now] : [];
	});
	return [...kept, ...after.filter((image) => !stored.has(image.id) && !held.has(image.id))];
};
