import { describe, expect, it } from "vitest";

import { newStepDraft, stepDraftOf } from "@/shared/lib/pluginRegistration";
import { type RegistrationStepDetails, STEP_STAGE, type StepRegisterOutcome, type StepSaveWrite } from "@/shared/types";
import { registrationImage, registrationOf, registrationStep } from "@/test/registration";

import {
	deleteFailure,
	loadedSecureConfiguration,
	managedStepNotice,
	openedRegisterModal,
	openedStepModal,
	registeredStepModal,
	registerFailure,
	registerModalSubtitle,
	saveFailure,
	stepDeleteConfirmation,
	stepModalSubtitle,
	stepModalTitle,
	stepOf,
	withNewStep,
	withoutStep,
	withSavedImages,
	withStep,
	withStepDetails,
} from "./stepModal";

const step = registrationStep("s1", { name: "Contoso.Plugins.ValidateCredit: Update of account", message: "Update", hasSecureConfiguration: true });

const detailsOf = (overrides: Partial<RegistrationStepDetails> = {}): RegistrationStepDetails => ({
	...step,
	assembly: { name: "Contoso.Plugins", version: "1.4.0.0" },
	secureConfiguration: { state: "readable", id: "c1", value: "secret" },
	...overrides,
});

const UPDATE_STEP: StepSaveWrite = { kind: "updateStep", id: "s1", changes: { stage: STEP_STAGE.PostOperation } };
const UPDATE_SECURE: StepSaveWrite = { kind: "updateSecureConfiguration", id: "c1", value: "new" };

describe("the step modal", () => {
	it("opens on what the list knows, with the secure configuration still to read", () => {
		expect(openedStepModal(3, step)).toEqual({
			visit: 3,
			stepId: "s1",
			original: step,
			secureConfiguration: { state: "loading" },
			draft: stepDraftOf(step),
			busy: null,
			failure: null,
			wrote: false,
			missing: false,
		});
		expect(loadedSecureConfiguration({ state: "loading" })).toBeNull();
		expect(loadedSecureConfiguration({ state: "failed", message: "no" })).toBeNull();
		expect(loadedSecureConfiguration({ state: "none" })).toEqual({ state: "none" });
	});

	it("takes the step as it was read, and keeps what the user changed in the meantime", () => {
		const opened = openedStepModal(1, step);
		const edited = { ...opened, draft: { ...opened.draft, description: "Mine" } };
		const loaded = withStepDetails(edited, detailsOf({ executionOrder: 4, description: "Theirs" }));
		expect(loaded.original).toEqual({ ...step, executionOrder: 4, description: "Theirs" });
		expect(loaded.secureConfiguration).toEqual({ state: "readable", id: "c1", value: "secret" });
		expect(loaded.draft).toEqual({ ...stepDraftOf(step), executionOrder: 4, description: "Mine" });
		expect(loaded.missing).toBe(false);
	});

	it("marks a step that is no longer there", () => {
		const gone = withStepDetails(openedStepModal(1, step), null);
		expect(gone.missing).toBe(true);
		expect(gone.original).toBe(step);
	});

	it("gives the step without its secure configuration", () => {
		expect(stepOf(detailsOf())).toEqual(step);
	});

	it("titles the modal with what triggers the step and the Plug-in Type beneath", () => {
		expect(stepModalTitle(step)).toBe("Update of account");
		expect(stepModalTitle({ message: "PublishAll", table: null })).toBe("PublishAll of any Table");
		expect(stepModalSubtitle(step)).toBe("ValidateCredit");
	});
});

describe("the cached Registration after a write", () => {
	const other = registrationStep("s2");
	const registration = registrationOf({ steps: [step, other] });

	it("holds the saved step in the place of the old one", () => {
		const saved = { ...step, stage: STEP_STAGE.PostOperation };
		const next = withStep(registration, saved);
		expect(next.steps).toEqual([saved, other]);
		expect(next.steps[1]).toBe(other);
		expect(registration.steps[0]).toBe(step);
	});

	it("no longer holds a deleted step, and is the same Registration when the step is not in it", () => {
		expect(withoutStep(registration, "s1").steps).toEqual([other]);
		expect(withoutStep(registration, "s9")).toBe(registration);
	});
});

describe("the Images of a save that failed in part", () => {
	const pre = registrationImage("i1");
	const post = registrationImage("i2", { type: "PostImage", name: "PostImage", entityAlias: "PostImage", columns: [] });
	const stored = registrationStep("s1", { message: "Update", stage: STEP_STAGE.PostOperation, images: [pre, post] });
	const added = registrationImage("new-image:1", { name: "Before", entityAlias: "Before", messagePropertyName: "" });
	const opened = openedStepModal(1, stored);
	const modal = { ...opened, draft: { ...opened.draft, images: [pre, { ...post, columns: ["name"] }, added] } };
	const createImage: StepSaveWrite = {
		kind: "createImage",
		imageId: "new-image:1",
		stepId: "s1",
		type: "PreImage",
		entityAlias: "Before",
		columns: ["name"],
		messagePropertyName: "Target",
	};

	it("changes nothing when no write was done", () => {
		expect(withSavedImages(modal, { saved: [], created: new Map() })).toBe(modal);
	});

	it("gives a created Image its id in the step and in the draft, so the next save does not create it again", () => {
		const kept = withSavedImages(modal, { saved: [createImage], created: new Map([["new-image:1", "i9"]]) });
		const created = { ...added, id: "i9", messagePropertyName: "Target" };
		expect(kept.original.images).toEqual([pre, post, created]);
		expect(kept.draft.images).toEqual([pre, { ...post, columns: ["name"] }, created]);
		const read = detailsOf({ ...stored, images: [pre, post, created], secureConfiguration: { state: "none" } });
		expect(withStepDetails(kept, read).draft.images).toEqual([pre, { ...post, columns: ["name"] }, created]);
	});
});

describe("what the modal says", () => {
	it("reports a save that failed, with what was saved and the platform's message", () => {
		expect(saveFailure({ saved: [], failed: UPDATE_STEP, message: "The stage is not valid.", notRun: [UPDATE_SECURE] })).toEqual({
			title: "The save failed",
			summary: "Nothing was saved.",
			message: "The stage is not valid.",
			inMoreOptions: false,
		});
		expect(saveFailure({ saved: [UPDATE_STEP], failed: UPDATE_SECURE, message: "A privilege is missing.", notRun: [] })).toEqual({
			title: "The save failed",
			summary: "The step was saved. The secure configuration was not saved.",
			message: "A privilege is missing.",
			inMoreOptions: true,
		});
	});

	it("names the Image whose write failed, and does not point at More options for it", () => {
		const createImage: StepSaveWrite = {
			kind: "createImage",
			imageId: "new-image:1",
			stepId: "s1",
			type: "PreImage",
			entityAlias: "Before",
			columns: [],
			messagePropertyName: "Target",
		};
		expect(saveFailure({ saved: [UPDATE_STEP], failed: createImage, message: "The Image cannot be created.", notRun: [UPDATE_SECURE] })).toEqual({
			title: "The save failed",
			summary: "The step was saved. The Image Before and the secure configuration were not saved.",
			message: "The Image cannot be created.",
			inMoreOptions: false,
		});
	});

	it("reports a delete that failed", () => {
		expect(deleteFailure("A managed step cannot be deleted.")).toEqual({
			title: "The step was not deleted",
			summary: null,
			message: "A managed step cannot be deleted.",
			inMoreOptions: false,
		});
	});

	it("warns that a change to a managed step adds an Active layer, or that one is there already", () => {
		expect(managedStepNotice(undefined).title).toBe("This step is managed");
		expect(managedStepNotice({ hasUnmanagedLayer: false }).text).toContain("adds an Active layer on top of its solution");
		expect(managedStepNotice({ hasUnmanagedLayer: true })).toEqual({
			title: "This step already has an Active layer",
			text: "Solution imports do not override it. The changes you save now become part of that layer.",
		});
	});

	it("asks before a delete and says how many Images go with the step", () => {
		const confirmation = (images: number) =>
			stepDeleteConfirmation({
				step: { ...step, images: Array.from({ length: images }, (_, index) => registrationImage(`i${index}`)) },
				targetName: "Contoso Dev",
			});
		expect(confirmation(0)).toEqual({
			title: "Delete this step?",
			effect: "ValidateCredit stops running on Update of account for every user in Contoso Dev.",
			images: "The step has no Images.",
			confirmLabel: "Delete",
		});
		expect(confirmation(1).images).toBe("The platform deletes its 1 Image with it.");
		expect(confirmation(2).images).toBe("The platform deletes its 2 Images with it.");
	});
});

describe("the register modal", () => {
	const draft = {
		...newStepDraft({ message: "Update", table: "account" }),
		pluginTypeId: "t1",
		pluginTypeName: "Contoso.Plugins.ValidateCredit",
		stage: STEP_STAGE.PostOperation,
		secureConfiguration: { kind: "replace" as const, value: "secret" },
		images: [
			registrationImage("new-image:1", { entityAlias: "Before", name: "Before" }),
			registrationImage("new-image:2", { type: "PostImage", entityAlias: "After", name: "After" }),
		],
	};
	const createImage = (imageId: string, entityAlias: string): StepSaveWrite => ({
		kind: "createImage",
		imageId,
		stepId: "s9",
		type: "PreImage",
		entityAlias,
		columns: ["name"],
		messagePropertyName: "Target",
	});

	it("opens on a draft that belongs to no step, and remembers the step it copies", () => {
		expect(openedRegisterModal(4, { draft })).toEqual({
			visit: 4,
			draft,
			sourceStepId: null,
			secureConfigurationLeftOut: false,
			busy: false,
			failure: null,
		});
		expect(openedRegisterModal(5, { draft, sourceStepId: "s1", secureConfigurationLeftOut: true })).toMatchObject({
			sourceStepId: "s1",
			secureConfigurationLeftOut: true,
		});
	});

	it("says which step a duplicate copies, and nothing for a new step", () => {
		expect(registerModalSubtitle(step)).toBe("A copy of ValidateCredit: Update of account");
		expect(registerModalSubtitle(undefined)).toBeNull();
	});

	it("puts a registered step into the list, once", () => {
		const registration = registrationOf({ steps: [step] });
		const added = registrationStep("s9");
		expect(withNewStep(registration, added).steps).toEqual([step, added]);
		const again = { ...added, stage: STEP_STAGE.PostOperation };
		expect(withNewStep(withNewStep(registration, added), again).steps).toEqual([step, again]);
	});

	it("reports a step that was not registered, and points at More options when the secure configuration was refused", () => {
		expect(registerFailure({ state: "registered", stepId: "s9", hasSecureConfiguration: false, createdImages: new Map() })).toBeNull();
		expect(registerFailure({ state: "notRegistered", failed: "step", message: "The message is not allowed.", orphan: null })).toEqual({
			title: "The step was not registered",
			summary: "Nothing was registered.",
			message: "The message is not allowed.",
			inMoreOptions: false,
		});
		expect(registerFailure({ state: "notRegistered", failed: "secureConfiguration", message: "A privilege is missing.", orphan: null })).toMatchObject({
			inMoreOptions: true,
		});
		expect(
			registerFailure({ state: "notRegistered", failed: "step", message: "No.", orphan: { id: "c9", message: "A privilege is missing." } })?.summary
		).toBe(
			"Nothing was registered. The secure configuration was created before the step and could not be deleted again. It stays in the Environment and no step uses it: A privilege is missing."
		);
	});

	it("becomes the modal of the new step when an Image was refused, with what was registered as stored and the rest still to save", () => {
		const outcome: Extract<StepRegisterOutcome, { state: "registeredInPart" }> = {
			state: "registeredInPart",
			stepId: "s9",
			hasSecureConfiguration: true,
			createdImages: new Map([["new-image:1", "i1"]]),
			images: { saved: [createImage("new-image:1", "Before")], failed: createImage("new-image:2", "After"), message: "Images are refused.", notRun: [] },
		};
		const modal = registeredStepModal({ visit: 7, draft, outcome });
		const stored = registrationImage("i1", { entityAlias: "Before", name: "Before" });
		expect(modal).toMatchObject({
			visit: 7,
			stepId: "s9",
			secureConfiguration: { state: "loading" },
			busy: "saving",
			wrote: true,
			missing: false,
			failure: {
				title: "Not everything was registered",
				summary: "The step and the Image Before were registered. The Image After was not registered.",
				message: "Images are refused.",
				inMoreOptions: false,
			},
		});
		expect(modal.original).toMatchObject({
			id: "s9",
			name: "Contoso.Plugins.ValidateCredit: Update of account",
			enabled: true,
			isManaged: false,
			stage: STEP_STAGE.PostOperation,
			hasSecureConfiguration: true,
			images: [stored],
		});
		expect(modal.draft.secureConfiguration).toEqual({ kind: "unchanged" });
		expect(modal.draft.images).toEqual([stored, registrationImage("new-image:2", { type: "PostImage", entityAlias: "After", name: "After" })]);
	});
});
