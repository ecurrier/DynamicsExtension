import { describe, expect, it } from "vitest";

import { type StepFilters } from "@/shared/types";
import { registrationImage, registrationOf, registrationStep } from "@/test/registration";

import { NO_STEP_FILTERS, stepMatches, stepPassesFilters } from "./search";

describe("stepMatches", () => {
	const step = registrationStep("s1", {
		name: "Typed by a person",
		description: "Checks the limit",
		pluginTypeName: "Contoso.Plugins.ValidateCredit",
		message: "Update",
		table: "account",
		filteringColumns: ["creditlimit", "creditonhold"],
	});

	it("matches everything when the text is blank", () => {
		expect(stepMatches(step, "")).toBe(true);
		expect(stepMatches(step, "   ")).toBe(true);
	});

	it.each([
		["the Plug-in Type", "validatecredit"],
		["the message", "update"],
		["the Table", "account"],
		["a filtering Column", "creditonhold"],
	])("matches on %s", (_what, text) => {
		expect(stepMatches(step, text)).toBe(true);
	});

	it("ignores case and surrounding space", () => {
		expect(stepMatches(step, "  CONTOSO.plugins ")).toBe(true);
	});

	it("needs every word to match", () => {
		expect(stepMatches(step, "update account")).toBe(true);
		expect(stepMatches(step, "update contact")).toBe(false);
	});

	it("does not match on the stored name or the description", () => {
		expect(stepMatches(step, "person")).toBe(false);
		expect(stepMatches(step, "checks")).toBe(false);
	});

	it("matches a step with no Table on its other parts", () => {
		const global = registrationStep("s2", { message: "contoso_CloseQuarter", table: null });
		expect(stepMatches(global, "closequarter")).toBe(true);
		expect(stepMatches(global, "account")).toBe(false);
	});
});

describe("stepPassesFilters", () => {
	const plain = registrationStep("plain");
	const managed = registrationStep("managed", { message: "Delete", isManaged: true });
	const disabled = registrationStep("disabled", { message: "Assign", enabled: false });
	const unfiltered = registrationStep("unfiltered", { message: "Update" });
	const wideImage = registrationStep("wide-image", { message: "Merge", images: [registrationImage("i1", { columns: [] })] });
	const twin = registrationStep("twin");
	const registration = registrationOf({ steps: [plain, managed, disabled, unfiltered, wideImage, twin] });

	const passing = (filters: Partial<StepFilters>): string[] =>
		registration.steps.filter((step) => stepPassesFilters({ step, filters: { ...NO_STEP_FILTERS, ...filters }, registration })).map((step) => step.id);

	it("starts with every filter off, which passes every step", () => {
		expect(NO_STEP_FILTERS).toEqual({ hideManaged: false, onlyDisabled: false, onlyWithWarning: false });
		expect(passing({})).toEqual(["plain", "managed", "disabled", "unfiltered", "wide-image", "twin"]);
	});

	it("hides managed steps", () => {
		expect(passing({ hideManaged: true })).toEqual(["plain", "disabled", "unfiltered", "wide-image", "twin"]);
	});

	it("keeps only disabled steps", () => {
		expect(passing({ onlyDisabled: true })).toEqual(["disabled"]);
	});

	it("keeps only steps with a warning", () => {
		expect(passing({ onlyWithWarning: true })).toEqual(["plain", "unfiltered", "wide-image", "twin"]);
	});

	it("applies the filters together", () => {
		expect(passing({ hideManaged: true, onlyDisabled: true })).toEqual(["disabled"]);
		expect(passing({ onlyDisabled: true, onlyWithWarning: true })).toEqual([]);
	});

	it("needs the whole Registration to find a duplicate, not the steps left after filtering", () => {
		const filters = { ...NO_STEP_FILTERS, onlyWithWarning: true };
		const narrowed = { ...registration, steps: registration.steps.filter((step) => step.id !== "twin") };
		expect(stepPassesFilters({ step: plain, filters, registration })).toBe(true);
		expect(stepPassesFilters({ step: plain, filters, registration: narrowed })).toBe(false);
	});
});
