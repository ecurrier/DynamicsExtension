import { type StepFilters } from "@/shared/types";

export type StepFilterKey = keyof StepFilters;

export const STEP_FILTER_KEYS: readonly StepFilterKey[] = ["hideManaged", "onlyDisabled", "onlyWithWarning"];

export const STEP_FILTER_LABELS: Record<StepFilterKey, string> = {
	hideManaged: "Hide managed",
	onlyDisabled: "Only disabled steps",
	onlyWithWarning: "Only steps with a warning",
};

export const activeFilters = (filters: StepFilters): StepFilterKey[] => STEP_FILTER_KEYS.filter((key) => filters[key]);

export const isFiltering = (filters: StepFilters): boolean => activeFilters(filters).length > 0;

export const filtersFrom = (keys: readonly string[]): StepFilters => ({
	hideManaged: keys.includes("hideManaged"),
	onlyDisabled: keys.includes("onlyDisabled"),
	onlyWithWarning: keys.includes("onlyWithWarning"),
});

export const filterButtonText = (filters: StepFilters): string => {
	const count = activeFilters(filters).length;
	return count === 0 ? "Filter" : `Filter (${count})`;
};

export const filterButtonLabel = (filters: StepFilters): string => {
	const count = activeFilters(filters).length;
	if (count === 0) {
		return "Filter steps";
	}
	return count === 1 ? "Filter steps, 1 filter is on" : `Filter steps, ${count} filters are on`;
};

export const noStepsText = ({ search, filters }: { search: string; filters: StepFilters }): string => {
	const searching = search.trim() !== "";
	const filtering = isFiltering(filters);
	if (searching && filtering) {
		return "No steps match the search and the filters.";
	}
	if (searching) {
		return "No steps match the search.";
	}
	return filtering ? "No steps match the filters." : "No steps are registered.";
};
