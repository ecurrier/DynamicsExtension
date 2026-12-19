import { describe, expect, it } from "vitest";

import { STEP_STAGE, type StepSaveWrite, type StepSecureConfiguration } from "@/shared/types";
import { registrationImage, registrationStep } from "@/test/registration";

import { type StepBinding, stepDraftOf } from "./stepDraft";
import {
	hasSecureConfigurationAfter,
	isSecureConfigurationWrite,
	runStepSave,
	secureConfigurationWrite,
	stepSavePart,
	stepSavePlan,
	stepSaveSummary,
} from "./stepSave";

const STEP = "11111111-1111-4111-8111-111111111111";
const SECURE = "22222222-2222-4222-8222-222222222222";

const NONE: StepSecureConfiguration = { state: "none" };
const READABLE: StepSecureConfiguration = { state: "readable", id: SECURE, value: "old" };
const UNREADABLE: StepSecureConfiguration = { state: "unreadable", id: SECURE };
const UNCHANGED: StepBinding = { state: "unchanged" };

const original = registrationStep(STEP, { name: "Contoso.Plugins.ValidateCredit: Create of account" });

const UPDATE_STEP: StepSaveWrite = { kind: "updateStep", id: STEP, changes: { stage: STEP_STAGE.PostOperation } };
const UPDATE_SECURE: StepSaveWrite = { kind: "updateSecureConfiguration", id: SECURE, value: "new" };

const PRE = "33333333-3333-4333-8333-333333333333";
const POST = "44444444-4444-4444-8444-444444444444";

const CREATE_IMAGE: StepSaveWrite = {
	kind: "createImage",
	imageId: "new-image:1",
	stepId: STEP,
	type: "PreImage",
	entityAlias: "Before",
	columns: ["name"],
	messagePropertyName: "Target",
};
const UPDATE_IMAGE: StepSaveWrite = { kind: "updateImage", id: POST, entityAlias: "After", changes: { columns: ["name"] } };
const DELETE_IMAGE: StepSaveWrite = { kind: "deleteImage", id: PRE, entityAlias: "PreImage" };

describe("secureConfigurationWrite", () => {
	const write = (loaded: StepSecureConfiguration | null, draft: Parameters<typeof secureConfigurationWrite>[0]["draft"]) =>
		secureConfigurationWrite({ stepId: STEP, loaded, draft });

	it("writes nothing while the draft leaves it alone or the step's own is not known", () => {
		expect(write(READABLE, { kind: "unchanged" })).toBeNull();
		expect(write(null, { kind: "replace", value: "new" })).toBeNull();
		expect(write(null, { kind: "clear" })).toBeNull();
	});

	it("creates one for a step that has none, and nothing for empty text", () => {
		expect(write(NONE, { kind: "replace", value: "new" })).toEqual({ kind: "createSecureConfiguration", stepId: STEP, value: "new" });
		expect(write(NONE, { kind: "replace", value: "" })).toBeNull();
		expect(write(NONE, { kind: "clear" })).toBeNull();
	});

	it("updates a readable one when the text changed and deletes it when the text is removed", () => {
		expect(write(READABLE, { kind: "replace", value: "new" })).toEqual({ kind: "updateSecureConfiguration", id: SECURE, value: "new" });
		expect(write(READABLE, { kind: "replace", value: "old" })).toBeNull();
		expect(write(READABLE, { kind: "replace", value: "" })).toEqual({ kind: "deleteSecureConfiguration", stepId: STEP, id: SECURE });
		expect(write(READABLE, { kind: "clear" })).toEqual({ kind: "deleteSecureConfiguration", stepId: STEP, id: SECURE });
	});

	it("replaces or clears one that cannot be read, and keeps it for an empty replacement", () => {
		expect(write(UNREADABLE, { kind: "replace", value: "new" })).toEqual({ kind: "updateSecureConfiguration", id: SECURE, value: "new" });
		expect(write(UNREADABLE, { kind: "replace", value: "" })).toBeNull();
		expect(write(UNREADABLE, { kind: "clear" })).toEqual({ kind: "deleteSecureConfiguration", stepId: STEP, id: SECURE });
	});
});

describe("hasSecureConfigurationAfter", () => {
	it("follows the write, and what is known when there is none", () => {
		expect(hasSecureConfigurationAfter({ known: false, loaded: NONE, draft: { kind: "replace", value: "new" } })).toBe(true);
		expect(hasSecureConfigurationAfter({ known: true, loaded: READABLE, draft: { kind: "clear" } })).toBe(false);
		expect(hasSecureConfigurationAfter({ known: true, loaded: UNREADABLE, draft: { kind: "unchanged" } })).toBe(true);
		expect(hasSecureConfigurationAfter({ known: true, loaded: null, draft: { kind: "clear" } })).toBe(true);
		expect(hasSecureConfigurationAfter({ known: false, loaded: NONE, draft: { kind: "unchanged" } })).toBe(false);
	});
});

describe("stepSavePlan", () => {
	it("is empty when nothing changed", () => {
		expect(stepSavePlan({ original, draft: stepDraftOf(original), binding: UNCHANGED, secureConfiguration: NONE })).toEqual([]);
	});

	it("writes the step first and the secure configuration last", () => {
		const draft = { ...stepDraftOf(original), stage: STEP_STAGE.PostOperation, secureConfiguration: { kind: "replace" as const, value: "new" } };
		expect(stepSavePlan({ original, draft, binding: UNCHANGED, secureConfiguration: READABLE })).toEqual([UPDATE_STEP, UPDATE_SECURE]);
	});

	it("leaves the step out when only the secure configuration changed", () => {
		const draft = { ...stepDraftOf(original), secureConfiguration: { kind: "clear" as const } };
		expect(stepSavePlan({ original, draft, binding: UNCHANGED, secureConfiguration: UNREADABLE })).toEqual([
			{ kind: "deleteSecureConfiguration", stepId: STEP, id: SECURE },
		]);
	});
});

describe("stepSavePlan with Images", () => {
	const post = registrationImage(POST, { type: "PostImage", name: "After", entityAlias: "After", columns: [] });
	const withImages = registrationStep(STEP, {
		name: "Contoso.Plugins.ValidateCredit: Update of account",
		message: "Update",
		stage: STEP_STAGE.PostOperation,
		images: [registrationImage(PRE), post],
	});
	const added = registrationImage("new-image:1", { name: "Before", entityAlias: "Before", messagePropertyName: "" });

	it("writes the Images after the step and before the secure configuration: created, updated, deleted", () => {
		const draft = {
			...stepDraftOf(withImages),
			executionOrder: 3,
			images: [{ ...post, columns: ["name"] }, added],
			secureConfiguration: { kind: "replace" as const, value: "new" },
		};
		expect(stepSavePlan({ original: withImages, draft, binding: UNCHANGED, secureConfiguration: READABLE })).toEqual([
			{ kind: "updateStep", id: STEP, changes: { executionOrder: 3 } },
			CREATE_IMAGE,
			UPDATE_IMAGE,
			DELETE_IMAGE,
			UPDATE_SECURE,
		]);
	});

	it("writes only the Image when only an Image changed", () => {
		const draft = { ...stepDraftOf(withImages), images: [registrationImage(PRE), { ...post, columns: ["name"] }] };
		expect(stepSavePlan({ original: withImages, draft, binding: UNCHANGED, secureConfiguration: NONE })).toEqual([UPDATE_IMAGE]);
	});
});

describe("runStepSave", () => {
	it("runs each write in order and reports them as saved", async () => {
		const ran: string[] = [];
		const outcome = await runStepSave([UPDATE_STEP, UPDATE_SECURE], (write) => {
			ran.push(write.kind);
			return Promise.resolve();
		});
		expect(ran).toEqual(["updateStep", "updateSecureConfiguration"]);
		expect(outcome).toEqual({ saved: [UPDATE_STEP, UPDATE_SECURE], failed: null, message: null, notRun: [] });
		expect(stepSaveSummary(outcome)).toBeNull();
	});

	it("stops at the first write that fails and keeps the platform's message", async () => {
		const ran: string[] = [];
		const outcome = await runStepSave([UPDATE_STEP, UPDATE_SECURE], (write) => {
			ran.push(write.kind);
			return Promise.reject(new Error("The stage is not valid for this message."));
		});
		expect(ran).toEqual(["updateStep"]);
		expect(outcome).toEqual({ saved: [], failed: UPDATE_STEP, message: "The stage is not valid for this message.", notRun: [UPDATE_SECURE] });
		expect(stepSaveSummary(outcome)).toBe("Nothing was saved.");
	});

	it("says which part was saved when a later write fails", async () => {
		const outcome = await runStepSave([UPDATE_STEP, UPDATE_SECURE], (write) =>
			write.kind === "updateStep" ? Promise.resolve() : Promise.reject(new Error("Principal user is missing a privilege."))
		);
		expect(outcome).toEqual({ saved: [UPDATE_STEP], failed: UPDATE_SECURE, message: "Principal user is missing a privilege.", notRun: [] });
		expect(stepSaveSummary(outcome)).toBe("The step was saved. The secure configuration was not saved.");
	});

	it("names the part of each write", () => {
		expect(stepSavePart(UPDATE_STEP)).toBe("the step");
		expect(stepSavePart(UPDATE_SECURE)).toBe("the secure configuration");
		expect(stepSavePart({ kind: "createSecureConfiguration", stepId: STEP, value: "new" })).toBe("the secure configuration");
		expect(stepSavePart({ kind: "deleteSecureConfiguration", stepId: STEP, id: SECURE })).toBe("the secure configuration");
		expect(stepSavePart(CREATE_IMAGE)).toBe("the Image Before");
		expect(stepSavePart(UPDATE_IMAGE)).toBe("the Image After");
		expect(stepSavePart(DELETE_IMAGE)).toBe("the removal of the Image PreImage");
	});

	it("tells the writes of the secure configuration from the others", () => {
		expect([UPDATE_STEP, CREATE_IMAGE, UPDATE_IMAGE, DELETE_IMAGE, UPDATE_SECURE].map(isSecureConfigurationWrite)).toEqual([
			false,
			false,
			false,
			false,
			true,
		]);
	});

	it("names each Image in what was saved and what was not", async () => {
		const writes = [UPDATE_STEP, CREATE_IMAGE, UPDATE_IMAGE, DELETE_IMAGE, UPDATE_SECURE];
		const failingAt = (kind: StepSaveWrite["kind"]) =>
			runStepSave(writes, (write) => (write.kind === kind ? Promise.reject(new Error("The Image cannot be changed.")) : Promise.resolve()));
		expect(stepSaveSummary(await failingAt("createImage"))).toBe(
			"The step was saved. The Image Before, the Image After, the removal of the Image PreImage and the secure configuration were not saved."
		);
		expect(stepSaveSummary(await failingAt("updateImage"))).toBe(
			"The step and the Image Before were saved. The Image After, the removal of the Image PreImage and the secure configuration were not saved."
		);
		const atDelete = await failingAt("deleteImage");
		expect(atDelete).toMatchObject({ failed: DELETE_IMAGE, message: "The Image cannot be changed.", notRun: [UPDATE_SECURE] });
		expect(stepSaveSummary(atDelete)).toBe(
			"The step, the Image Before and the Image After were saved. The removal of the Image PreImage and the secure configuration were not saved."
		);
		expect(stepSaveSummary(await runStepSave([CREATE_IMAGE], () => Promise.reject(new Error("No."))))).toBe("Nothing was saved.");
	});
});
