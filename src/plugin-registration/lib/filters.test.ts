import { describe, expect, it } from "vitest";

import { NO_STEP_FILTERS } from "@/shared/lib/pluginRegistration";

import { activeFilters, filterButtonLabel, filterButtonText, filtersFrom, isFiltering, noStepsText, STEP_FILTER_KEYS, STEP_FILTER_LABELS } from "./filters";

const ALL = { hideManaged: true, onlyDisabled: true, onlyWithWarning: true };

describe("the step filters", () => {
	it("offers the three filters in a fixed order", () => {
		expect(STEP_FILTER_KEYS.map((key) => STEP_FILTER_LABELS[key])).toEqual(["Hide managed", "Only disabled steps", "Only steps with a warning"]);
	});

	it("lists the filters that are on", () => {
		expect(activeFilters(NO_STEP_FILTERS)).toEqual([]);
		expect(activeFilters({ ...NO_STEP_FILTERS, onlyWithWarning: true, hideManaged: true })).toEqual(["hideManaged", "onlyWithWarning"]);
		expect(isFiltering(NO_STEP_FILTERS)).toBe(false);
		expect(isFiltering({ ...NO_STEP_FILTERS, onlyDisabled: true })).toBe(true);
	});

	it("reads the filters back from the checked menu items", () => {
		expect(filtersFrom([])).toEqual(NO_STEP_FILTERS);
		expect(filtersFrom(["onlyDisabled", "something else"])).toEqual({ ...NO_STEP_FILTERS, onlyDisabled: true });
		expect(filtersFrom(activeFilters(ALL))).toEqual(ALL);
	});

	it("shows on the button how many filters are on", () => {
		expect(filterButtonText(NO_STEP_FILTERS)).toBe("Filter");
		expect(filterButtonText({ ...NO_STEP_FILTERS, hideManaged: true })).toBe("Filter (1)");
		expect(filterButtonText(ALL)).toBe("Filter (3)");
		expect(filterButtonLabel(NO_STEP_FILTERS)).toBe("Filter steps");
		expect(filterButtonLabel({ ...NO_STEP_FILTERS, hideManaged: true })).toBe("Filter steps, 1 filter is on");
		expect(filterButtonLabel(ALL)).toBe("Filter steps, 3 filters are on");
	});

	it("says why the list is empty", () => {
		expect(noStepsText({ search: " ", filters: NO_STEP_FILTERS })).toBe("No steps are registered.");
		expect(noStepsText({ search: "credit", filters: NO_STEP_FILTERS })).toBe("No steps match the search.");
		expect(noStepsText({ search: "", filters: ALL })).toBe("No steps match the filters.");
		expect(noStepsText({ search: "credit", filters: ALL })).toBe("No steps match the search and the filters.");
	});
});
