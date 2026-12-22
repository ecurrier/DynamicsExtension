import { describe, expect, it } from "vitest";

import { STEP_MODE } from "@/shared/types";
import { registrationAssembly, registrationImage, registrationOf, registrationPluginType, registrationStep } from "@/test/registration";

import { stepWarningTexts, warningsByStep } from "./warnings";

const registration = registrationOf({
	assemblies: [registrationAssembly("a1")],
	pluginTypes: [registrationPluginType("t1"), registrationPluginType("t2")],
	steps: [
		registrationStep("s1", { pluginTypeId: "t1", message: "Update", mode: STEP_MODE.Synchronous }),
		registrationStep("s2", { pluginTypeId: "t1", message: "Update", mode: STEP_MODE.Asynchronous }),
		registrationStep("s3", { pluginTypeId: "t2", message: "Create", images: [registrationImage("i1", { columns: [] })] }),
		registrationStep("s4", { pluginTypeId: "t2", message: "Delete" }),
	],
});

describe("warningsByStep", () => {
	it("holds the warnings of each step that has one", () => {
		const warnings = warningsByStep(registration);
		expect([...warnings.keys()]).toEqual(["s1", "s2", "s3"]);
		expect(warnings.get("s1")).toEqual(["updateWithoutFilteringColumns", "duplicateStep"]);
		expect(warnings.get("s3")).toEqual(["imageWithAllColumns"]);
		expect(warnings.get("s4")).toBeUndefined();
	});

	it("gives steps with the same warnings the same list, also after the Registration is read again", () => {
		const warnings = warningsByStep(registration);
		expect(warnings.get("s1")).toBe(warnings.get("s2"));
		const again = warningsByStep({ ...registration, steps: registration.steps.map((step) => ({ ...step })) });
		expect(again.get("s1")).toBe(warnings.get("s1"));
		expect(again.get("s3")).toBe(warnings.get("s3"));
	});
});

describe("stepWarningTexts", () => {
	it("names each warning in a short sentence", () => {
		expect(stepWarningTexts(["updateWithoutFilteringColumns", "imageWithAllColumns", "duplicateStep"])).toEqual([
			"This Update step has no filtering Columns. It runs on every update of the Table.",
			"An Image carries every Column.",
			"The same Plug-in Type is registered more than once on this message, Table and stage.",
		]);
		expect(stepWarningTexts([])).toEqual([]);
	});
});
