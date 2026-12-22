import { describe, expect, it } from "vitest";

import { type RegistrationStep, STEP_STAGE } from "@/shared/types";
import { registrationImage, registrationOf, registrationStep } from "@/test/registration";

import { stepWarnings } from "./warnings";

const warningsAmong = (step: RegistrationStep, others: RegistrationStep[] = []): string[] => stepWarnings(step, registrationOf({ steps: [step, ...others] }));

describe("stepWarnings", () => {
	it("returns nothing for a step with no problem", () => {
		const step = registrationStep("s1", { message: "Update", filteringColumns: ["creditlimit"], images: [registrationImage("i1")] });
		expect(warningsAmong(step, [registrationStep("s2", { message: "Create" })])).toEqual([]);
	});

	describe("an Update step with no filtering Columns", () => {
		it("warns", () => {
			expect(warningsAmong(registrationStep("s1", { message: "Update" }))).toEqual(["updateWithoutFilteringColumns"]);
		});

		it("does not warn once a filtering Column is set", () => {
			expect(warningsAmong(registrationStep("s1", { message: "Update", filteringColumns: ["name"] }))).toEqual([]);
		});

		it("does not warn on another message", () => {
			expect(warningsAmong(registrationStep("s1", { message: "Create" }))).toEqual([]);
			expect(warningsAmong(registrationStep("s1", { message: "Delete" }))).toEqual([]);
			expect(warningsAmong(registrationStep("s1", { message: "UpdateMultiple" }))).toEqual([]);
		});
	});

	describe("an Image that carries every Column", () => {
		it("warns", () => {
			const step = registrationStep("s1", { images: [registrationImage("i1", { columns: [] })] });
			expect(warningsAmong(step)).toEqual(["imageWithAllColumns"]);
		});

		it("warns when only one of several Images carries every Column", () => {
			const step = registrationStep("s1", { images: [registrationImage("i1"), registrationImage("i2", { type: "PostImage", columns: [] })] });
			expect(warningsAmong(step)).toEqual(["imageWithAllColumns"]);
		});

		it("does not warn when every Image names its Columns, or the step has no Image", () => {
			expect(warningsAmong(registrationStep("s1", { images: [registrationImage("i1", { columns: ["name", "creditlimit"] })] }))).toEqual([]);
			expect(warningsAmong(registrationStep("s1"))).toEqual([]);
		});
	});

	describe("the same Plug-in Type registered twice on one message, Table and stage", () => {
		const step = registrationStep("s1", { pluginTypeId: "t1", message: "Create", table: "account", stage: STEP_STAGE.PreOperation });

		it("warns on both steps", () => {
			const twin = { ...step, id: "s2", name: "Another name", executionOrder: 2, enabled: false };
			const registration = registrationOf({ steps: [step, twin] });
			expect(stepWarnings(step, registration)).toEqual(["duplicateStep"]);
			expect(stepWarnings(twin, registration)).toEqual(["duplicateStep"]);
		});

		it("warns when neither step has a Table", () => {
			expect(warningsAmong({ ...step, table: null }, [{ ...step, id: "s2", table: null }])).toEqual(["duplicateStep"]);
		});

		it.each([
			["Plug-in Type", { pluginTypeId: "t2" }],
			["message", { message: "Delete" }],
			["Table", { table: "contact" }],
			["Table, one having none", { table: null }],
			["stage", { stage: STEP_STAGE.PostOperation }],
		])("does not warn when the %s differs", (_what, difference) => {
			expect(warningsAmong(step, [{ ...step, id: "s2", ...difference }])).toEqual([]);
		});

		it("does not count a step as a duplicate of itself", () => {
			expect(warningsAmong(step)).toEqual([]);
		});

		it("checks a changed copy of a step against the Registration it came from", () => {
			const other = registrationStep("s2", { pluginTypeId: "t1", message: "Delete", table: "account", stage: STEP_STAGE.PreOperation });
			const registration = registrationOf({ steps: [step, other] });
			expect(stepWarnings({ ...step, message: "Delete" }, registration)).toEqual(["duplicateStep"]);
			expect(stepWarnings({ ...step, stage: STEP_STAGE.PostOperation }, registration)).toEqual([]);
		});

		it("checks a step that is not registered yet", () => {
			const registration = registrationOf({ steps: [step] });
			expect(stepWarnings({ ...step, id: "" }, registration)).toEqual(["duplicateStep"]);
			expect(stepWarnings({ ...step, id: "", message: "Delete" }, registration)).toEqual([]);
		});
	});

	it("returns every warning a step has, in a fixed order", () => {
		const step = registrationStep("s1", { message: "Update", images: [registrationImage("i1", { columns: [] })] });
		expect(warningsAmong(step, [{ ...step, id: "s2" }])).toEqual(["updateWithoutFilteringColumns", "imageWithAllColumns", "duplicateStep"]);
	});
});
