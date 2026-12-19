import { describe, expect, it } from "vitest";

import { STEP_STAGE, type StepSaveWrite, type StepSecureConfiguration } from "@/shared/types";
import { registrationStep } from "@/test/registration";

import { type StepBinding, stepDraftOf } from "./stepDraft";
import { hasSecureConfigurationAfter, runStepSave, secureConfigurationWrite, stepSavePart, stepSavePlan, stepSaveSummary } from "./stepSave";

const STEP = "11111111-1111-4111-8111-111111111111";
const SECURE = "22222222-2222-4222-8222-222222222222";

const NONE: StepSecureConfiguration = { state: "none" };
const READABLE: StepSecureConfiguration = { state: "readable", id: SECURE, value: "old" };
const UNREADABLE: StepSecureConfiguration = { state: "unreadable", id: SECURE };
const UNCHANGED: StepBinding = { state: "unchanged" };

const original = registrationStep(STEP, { name: "Contoso.Plugins.ValidateCredit: Create of account" });

const UPDATE_STEP: StepSaveWrite = { kind: "updateStep", id: STEP, changes: { stage: STEP_STAGE.PostOperation } };
const UPDATE_SECURE: StepSaveWrite = { kind: "updateSecureConfiguration", id: SECURE, value: "new" };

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
	});
});
