import { describe, expect, it } from "vitest";

import { type RegistrationImage, type RegistrationStep, STEP_STAGE, type StepDraft, type StepSaveWrite } from "@/shared/types";
import { registrationImage, registrationStep } from "@/test/registration";

import { stepDraftOf } from "./stepDraft";
import {
	imageProblems,
	imagesWithColumnsOf,
	imageTypeChoices,
	imageTypeProblem,
	imageWrites,
	newStepImage,
	rebaseStepImages,
	stepImagesToSave,
	storedImagesAfter,
	withImageEdit,
	withNewImage,
	withoutImage,
} from "./stepImages";

const STEP = "11111111-1111-4111-8111-111111111111";
const PRE = "22222222-2222-4222-8222-222222222222";
const POST = "33333333-3333-4333-8333-333333333333";
const NEW = "44444444-4444-4444-8444-444444444444";

const pre = registrationImage(PRE, { columns: ["name", "creditlimit"] });
const post = registrationImage(POST, { type: "PostImage", name: "PostImage", entityAlias: "PostImage", columns: [] });

const original = registrationStep(STEP, { message: "Update", stage: STEP_STAGE.PostOperation, images: [pre, post] });

const draftOf = (change: Partial<StepDraft> = {}, step: RegistrationStep = original): StepDraft => ({ ...stepDraftOf(step), ...change });

const added = (images: readonly RegistrationImage[], change: Partial<RegistrationImage> = {}): RegistrationImage => ({
	...newStepImage({ type: "PreImage", message: "Update", images }),
	...change,
});

describe("newStepImage", () => {
	it("starts with the alias equal to its type, no Columns and the request property of the message", () => {
		expect(newStepImage({ type: "PostImage", message: "Update", images: [] })).toEqual({
			id: "new-image:1",
			type: "PostImage",
			name: "PostImage",
			entityAlias: "PostImage",
			columns: [],
			messagePropertyName: "Target",
		});
		expect(newStepImage({ type: "PostImage", message: "Create", images: [] }).messagePropertyName).toBe("Id");
		expect(newStepImage({ type: "PreImage", message: "Win", images: [] }).messagePropertyName).toBe("");
	});

	it("takes an id that no Image of the step has", () => {
		const first = added([pre, post]);
		const second = added([pre, post, first]);
		expect([first.id, second.id]).toEqual(["new-image:1", "new-image:2"]);
		expect(added([pre, second]).id).toBe("new-image:1");
	});
});

describe("the changes to the Images of a draft", () => {
	it("adds an Image at the end", () => {
		const image = added(original.images);
		expect(withNewImage(image)(draftOf())).toEqual({ images: [pre, post, image] });
	});

	it("changes one Image and keeps the name equal to a changed alias", () => {
		expect(withImageEdit(PRE, { columns: ["name"] })(draftOf())).toEqual({ images: [{ ...pre, columns: ["name"] }, post] });
		expect(withImageEdit(POST, { entityAlias: "After" })(draftOf())).toEqual({ images: [pre, { ...post, entityAlias: "After", name: "After" }] });
		expect(withImageEdit(PRE, { type: "Both" })(draftOf()).images?.[0]).toEqual({ ...pre, type: "Both" });
	});

	it("removes one Image", () => {
		expect(withoutImage(PRE)(draftOf())).toEqual({ images: [post] });
	});

	it("drops the Columns a Table does not have, and gives the same list back when nothing is dropped", () => {
		const images = [pre, post];
		expect(imagesWithColumnsOf(images, new Set(["name"]))).toEqual([{ ...pre, columns: ["name"] }, post]);
		expect(imagesWithColumnsOf(images, new Set(["name", "creditlimit"]))).toBe(images);
	});
});

describe("imageTypeChoices", () => {
	it("offers what the message and stage allow", () => {
		expect(imageTypeChoices({ message: "Update", stage: STEP_STAGE.PostOperation, current: "PreImage" })).toEqual(["PreImage", "PostImage"]);
		expect(imageTypeChoices({ message: "Update", stage: STEP_STAGE.PreOperation, current: "PreImage" })).toEqual(["PreImage"]);
	});

	it("keeps the type the Image has when it is not allowed, and never adds Both for another Image", () => {
		expect(imageTypeChoices({ message: "Update", stage: STEP_STAGE.PreOperation, current: "PostImage" })).toEqual(["PreImage", "PostImage"]);
		expect(imageTypeChoices({ message: "Update", stage: STEP_STAGE.PostOperation, current: "Both" })).toEqual(["PreImage", "PostImage", "Both"]);
		expect(imageTypeChoices({ message: "Win", stage: STEP_STAGE.PostOperation, current: "PreImage" })).toEqual(["PreImage"]);
	});
});

describe("imageTypeProblem", () => {
	it("finds none where the type is allowed", () => {
		expect(imageTypeProblem({ type: "PreImage", message: "Update", stage: STEP_STAGE.PreOperation })).toBeNull();
		expect(imageTypeProblem({ type: "PostImage", message: "Create", stage: STEP_STAGE.PostOperation })).toBeNull();
		expect(imageTypeProblem({ type: "Both", message: "Update", stage: STEP_STAGE.PostOperation })).toBeNull();
	});

	it("says that a PostImage needs PostOperation", () => {
		const problem = "A PostImage is available only at PostOperation. Change the stage or remove this Image.";
		expect(imageTypeProblem({ type: "PostImage", message: "Update", stage: STEP_STAGE.PreOperation })).toBe(problem);
		expect(imageTypeProblem({ type: "Both", message: "Update", stage: STEP_STAGE.PreValidation })).toBe(problem);
	});

	it("says that the message does not have the type", () => {
		expect(imageTypeProblem({ type: "PreImage", message: "Create", stage: STEP_STAGE.PostOperation })).toBe(
			"The message Create has no PreImage. Change the Image type or remove this Image."
		);
		expect(imageTypeProblem({ type: "PreImage", message: "Create", stage: STEP_STAGE.PreOperation })).toBe(
			"The message Create has no PreImage. Remove this Image."
		);
		expect(imageTypeProblem({ type: "PostImage", message: "Delete", stage: STEP_STAGE.PostOperation })).toBe(
			"The message Delete has no PostImage. Change the Image type or remove this Image."
		);
	});

	it("says that the message supports no Images", () => {
		expect(imageTypeProblem({ type: "PreImage", message: "Win", stage: STEP_STAGE.PostOperation })).toBe(
			"The message Win does not support Images. Remove this Image."
		);
	});
});

describe("imageProblems", () => {
	it("finds none in a step as it was read", () => {
		expect(imageProblems({ draft: draftOf(), original })).toEqual({});
	});

	it("marks an Image that the new stage does not allow, and no other", () => {
		expect(imageProblems({ draft: draftOf({ stage: STEP_STAGE.PreOperation }), original })).toEqual({
			[POST]: { type: "A PostImage is available only at PostOperation. Change the stage or remove this Image." },
		});
	});

	it("marks every Image when the new message supports none", () => {
		const problem = { type: "The message Win does not support Images. Remove this Image." };
		expect(imageProblems({ draft: draftOf({ message: "Win" }), original })).toEqual({ [PRE]: problem, [POST]: problem });
	});

	it("marks the PreImage when the message becomes Create", () => {
		expect(imageProblems({ draft: draftOf({ message: "Create" }), original })).toEqual({
			[PRE]: { type: "The message Create has no PreImage. Change the Image type or remove this Image." },
		});
	});

	it("clears the mark when the Image is removed, its type is changed or the step is changed back", () => {
		const moved = draftOf({ stage: STEP_STAGE.PreOperation });
		expect(imageProblems({ draft: { ...moved, ...withoutImage(POST)(moved) }, original })).toEqual({});
		expect(imageProblems({ draft: { ...moved, ...withImageEdit(POST, { type: "PreImage", entityAlias: "Before" })(moved) }, original })).toEqual({});
		expect(imageProblems({ draft: { ...moved, stage: STEP_STAGE.PostOperation }, original })).toEqual({});
	});

	it("does not block a step whose stored Image is already not allowed, until that Image or the step's place changes", () => {
		const stored = registrationStep(STEP, { message: "Update", stage: STEP_STAGE.PreOperation, images: [post] });
		expect(imageProblems({ draft: draftOf({ description: "Changed" }, stored), original: stored })).toEqual({});
		expect(imageProblems({ draft: draftOf({ stage: STEP_STAGE.PreValidation }, stored), original: stored })).toHaveProperty(POST);
		const both = registrationStep(STEP, { message: "Update", stage: STEP_STAGE.PreOperation, images: [{ ...pre, type: "Both" }] });
		expect(imageProblems({ draft: draftOf({}, both), original: both })).toEqual({});
	});

	it("checks every Image of a step that does not exist yet", () => {
		const draft = draftOf({ stage: STEP_STAGE.PreOperation });
		expect(imageProblems({ draft })).toHaveProperty(POST);
		expect(imageProblems({ draft, original: null })).toHaveProperty(POST);
	});

	it("asks for an entity alias, and limits its length", () => {
		const blank = draftOf();
		expect(imageProblems({ draft: { ...blank, ...withImageEdit(PRE, { entityAlias: "  " })(blank) }, original })).toEqual({
			[PRE]: { entityAlias: "Enter an entity alias." },
		});
		expect(imageProblems({ draft: { ...blank, ...withImageEdit(PRE, { entityAlias: "a".repeat(257) })(blank) }, original })).toEqual({
			[PRE]: { entityAlias: "Use 256 characters or fewer." },
		});
		expect(imageProblems({ draft: { ...blank, ...withImageEdit(PRE, { entityAlias: "a".repeat(256) })(blank) }, original })).toEqual({});
	});

	it("marks the second of two Images that share an entity alias", () => {
		const image = added(original.images);
		const draft = draftOf({ images: [pre, post, image] });
		expect(imageProblems({ draft, original })).toEqual({ [image.id]: { entityAlias: "Another Image of this step has this entity alias." } });
		expect(imageProblems({ draft: { ...draft, ...withImageEdit(image.id, { entityAlias: "Before" })(draft) }, original })).toEqual({});
		const renamed = draftOf();
		expect(imageProblems({ draft: { ...renamed, ...withImageEdit(PRE, { entityAlias: "PostImage" })(renamed) }, original })).toEqual({
			[POST]: { entityAlias: "Another Image of this step has this entity alias." },
		});
	});

	it("leaves two stored Images that already share an entity alias alone", () => {
		const shared = registrationStep(STEP, {
			message: "Update",
			stage: STEP_STAGE.PostOperation,
			images: [
				{ ...pre, entityAlias: "Image" },
				{ ...post, entityAlias: "Image" },
			],
		});
		expect(imageProblems({ draft: draftOf({ description: "Changed" }, shared), original: shared })).toEqual({});
	});

	it("gives both problems of one Image", () => {
		const draft = draftOf({ stage: STEP_STAGE.PreOperation });
		expect(imageProblems({ draft: { ...draft, ...withImageEdit(POST, { entityAlias: "" })(draft) }, original })).toEqual({
			[POST]: {
				type: "A PostImage is available only at PostOperation. Change the stage or remove this Image.",
				entityAlias: "Enter an entity alias.",
			},
		});
	});
});

describe("stepImagesToSave", () => {
	it("keeps the request property an Image was read with while the message is the step's own", () => {
		const stored = registrationStep(STEP, { message: "Create", stage: STEP_STAGE.PostOperation, images: [{ ...post, messagePropertyName: "Target" }] });
		const image = newStepImage({ type: "PostImage", message: "Create", images: stored.images });
		const saved = stepImagesToSave({ original: stored, draft: draftOf({ images: [...stored.images, { ...image, entityAlias: "After" }] }, stored) });
		expect(saved.map((entry) => [entry.entityAlias, entry.name, entry.messagePropertyName])).toEqual([
			["PostImage", "PostImage", "Target"],
			["After", "After", "Id"],
		]);
	});

	it("gives every Image the request property of a new message", () => {
		const saved = stepImagesToSave({ original, draft: draftOf({ message: "SetState" }) });
		expect(saved.map((image) => image.messagePropertyName)).toEqual(["EntityMoniker", "EntityMoniker"]);
		expect(stepImagesToSave({ original, draft: draftOf({ message: "Win" }) }).map((image) => image.messagePropertyName)).toEqual(["Target", "Target"]);
	});

	it("gives a created Image the id the platform gave it", () => {
		const image = added(original.images, { entityAlias: "Before" });
		const saved = stepImagesToSave({ original, draft: draftOf({ images: [pre, image] }), created: new Map([[image.id, NEW]]) });
		expect(saved.map((entry) => entry.id)).toEqual([PRE, NEW]);
	});
});

describe("imageWrites", () => {
	it("writes nothing for a step as it was read", () => {
		expect(imageWrites({ original, draft: draftOf() })).toEqual([]);
	});

	it("creates a new Image with its type, alias, Columns and request property", () => {
		const image = added(original.images, { entityAlias: "Before", name: "Before", columns: ["name", "creditlimit"] });
		expect(imageWrites({ original, draft: draftOf({ images: [pre, post, image] }) })).toEqual([
			{
				kind: "createImage",
				imageId: image.id,
				stepId: STEP,
				type: "PreImage",
				entityAlias: "Before",
				columns: ["name", "creditlimit"],
				messagePropertyName: "Target",
			},
		]);
	});

	it("updates an Image with only what changed, and names it by its alias", () => {
		const draft = draftOf();
		expect(imageWrites({ original, draft: { ...draft, ...withImageEdit(PRE, { columns: ["name"] })(draft) } })).toEqual([
			{ kind: "updateImage", id: PRE, entityAlias: "PreImage", changes: { columns: ["name"] } },
		]);
		expect(
			imageWrites({ original, draft: { ...draft, ...withImageEdit(POST, { entityAlias: "After", type: "Both", columns: ["name"] })(draft) } })
		).toEqual([{ kind: "updateImage", id: POST, entityAlias: "After", changes: { type: "Both", entityAlias: "After", columns: ["name"] } }]);
	});

	it("deletes an Image the draft no longer holds", () => {
		expect(imageWrites({ original, draft: draftOf({ images: [post] }) })).toEqual([{ kind: "deleteImage", id: PRE, entityAlias: "PreImage" }]);
	});

	it("orders the writes: created, then updated, then deleted", () => {
		const image = added(original.images, { entityAlias: "Before", name: "Before" });
		const draft = draftOf({ images: [image, { ...post, columns: ["name"] }] });
		expect(imageWrites({ original, draft }).map((write) => write.kind)).toEqual(["createImage", "updateImage", "deleteImage"]);
	});

	it("updates the request property of the Images when the message changes", () => {
		expect(imageWrites({ original, draft: draftOf({ message: "SetState" }) })).toEqual([
			{ kind: "updateImage", id: PRE, entityAlias: "PreImage", changes: { messagePropertyName: "EntityMoniker" } },
			{ kind: "updateImage", id: POST, entityAlias: "PostImage", changes: { messagePropertyName: "EntityMoniker" } },
		]);
		expect(imageWrites({ original, draft: draftOf({ message: "Delete" }) })).toEqual([]);
	});
});

describe("storedImagesAfter", () => {
	it("gives the Images the step holds once some of the writes are done", () => {
		const image = added(original.images, { entityAlias: "Before", name: "Before" });
		const draft = draftOf({ images: [image, { ...post, columns: ["name"] }] });
		const [create, update, remove] = imageWrites({ original, draft });
		const created = new Map([[image.id, NEW]]);
		const saved = (writes: (StepSaveWrite | undefined)[]) => writes.filter((write) => write !== undefined);
		expect(storedImagesAfter({ original, draft, saved: [], created: new Map() })).toEqual([pre, post]);
		expect(storedImagesAfter({ original, draft, saved: saved([create]), created })).toEqual([pre, post, { ...image, id: NEW }]);
		expect(storedImagesAfter({ original, draft, saved: saved([create, update, remove]), created })).toEqual([
			{ ...post, columns: ["name"] },
			{ ...image, id: NEW },
		]);
	});
});

describe("rebaseStepImages", () => {
	it("follows the step where the Images were not changed", () => {
		const after = [{ ...pre, columns: ["name"] }, post];
		expect(rebaseStepImages({ draft: [pre, post], before: [pre, post], after })).toEqual(after);
		expect(rebaseStepImages({ draft: [pre, post], before: [pre, post], after: [post] })).toEqual([post]);
	});

	it("keeps an Image the user changed or added, and takes the others as they are read", () => {
		const image = added(original.images);
		const mine = { ...pre, columns: ["name"] };
		const theirs = { ...post, entityAlias: "After", name: "After" };
		const other = registrationImage(NEW, { entityAlias: "Other" });
		expect(rebaseStepImages({ draft: [mine, post, image], before: [pre, post], after: [pre, theirs, other] })).toEqual([mine, theirs, image, other]);
	});

	it("keeps an Image removed by the user removed", () => {
		expect(rebaseStepImages({ draft: [post], before: [pre, post], after: [pre, post] })).toEqual([post]);
	});

	it("leaves nothing to write once the step holds what the draft asked for", () => {
		const image = added(original.images, { entityAlias: "Before", name: "Before" });
		const draft = draftOf({ images: [image, { ...post, columns: ["name"] }] });
		const writes = imageWrites({ original, draft });
		const created = new Map([[image.id, NEW]]);
		const before = storedImagesAfter({ original, draft, saved: writes.slice(0, 2), created });
		const after = [pre, { ...post, columns: ["name"] }, { ...image, id: NEW }];
		const rebased = rebaseStepImages({ draft: stepImagesToSave({ original, draft, created }), before, after });
		expect(imageWrites({ original: { ...original, images: after }, draft: { message: "Update", images: rebased } })).toEqual([
			{ kind: "deleteImage", id: PRE, entityAlias: "PreImage" },
		]);
	});
});
