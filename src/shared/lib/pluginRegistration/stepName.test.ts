import { describe, expect, it } from "vitest";

import { registrationStep } from "@/test/registration";

import { derivedStepName, isDerivedStepName } from "./stepName";

describe("derivedStepName", () => {
	it("names the Plug-in Type, the message and the Table", () => {
		expect(derivedStepName({ pluginTypeName: "Contoso.Plugins.ValidateCredit", message: "Update", table: "account" })).toBe(
			"Contoso.Plugins.ValidateCredit: Update of account"
		);
	});

	it("says any Entity when the step has no Table", () => {
		expect(derivedStepName({ pluginTypeName: "Contoso.Plugins.CloseQuarter", message: "contoso_CloseQuarter", table: null })).toBe(
			"Contoso.Plugins.CloseQuarter: contoso_CloseQuarter of any Entity"
		);
	});
});

describe("isDerivedStepName", () => {
	it("is true when the stored name is the derived name", () => {
		const step = registrationStep("s1", { name: "Contoso.Plugins.ValidateCredit: Create of account" });
		expect(isDerivedStepName(step)).toBe(true);
	});

	it("is true for a derived name with no Table", () => {
		const step = registrationStep("s1", { table: null, name: "Contoso.Plugins.ValidateCredit: Create of any Entity" });
		expect(isDerivedStepName(step)).toBe(true);
	});

	it("is false for a name a person typed", () => {
		expect(isDerivedStepName(registrationStep("s1", { name: "Validate the credit limit" }))).toBe(false);
	});

	it("is false for a typed name that differs only slightly from the derived one", () => {
		expect(isDerivedStepName(registrationStep("s1", { name: "Contoso.Plugins.ValidateCredit: Create of Account" }))).toBe(false);
		expect(isDerivedStepName(registrationStep("s1", { name: "Contoso.Plugins.ValidateCredit: Create of account (copy)" }))).toBe(false);
	});

	it("is false when the stored name was derived from a message the step no longer has", () => {
		const step = registrationStep("s1", { message: "Update", name: "Contoso.Plugins.ValidateCredit: Create of account" });
		expect(isDerivedStepName(step)).toBe(false);
	});

	it("is true when no name is stored yet", () => {
		expect(isDerivedStepName(registrationStep("s1", { name: "" }))).toBe(true);
		expect(isDerivedStepName(registrationStep("s1", { name: "  " }))).toBe(true);
	});
});
