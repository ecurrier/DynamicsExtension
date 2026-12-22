import { type Registration, type RegistrationImage, type RegistrationStep, type StepWarning } from "@/shared/types";

type CheckedStep = Pick<RegistrationStep, "id" | "pluginTypeId" | "message" | "table" | "stage" | "filteringColumns"> & {
	images: readonly Pick<RegistrationImage, "columns">[];
};

type PlacedStep = Pick<RegistrationStep, "pluginTypeId" | "message" | "table" | "stage">;

const placements = new WeakMap<readonly RegistrationStep[], Map<string, string[]>>();

const placementOf = (step: PlacedStep): string => JSON.stringify([step.pluginTypeId, step.message, step.table, step.stage]);

const stepIdsByPlacement = (steps: readonly RegistrationStep[]): Map<string, string[]> => {
	const known = placements.get(steps);
	if (known) {
		return known;
	}
	const index = new Map<string, string[]>();
	for (const step of steps) {
		const placement = placementOf(step);
		const ids = index.get(placement);
		if (ids) {
			ids.push(step.id);
		} else {
			index.set(placement, [step.id]);
		}
	}
	placements.set(steps, index);
	return index;
};

const isRegisteredTwice = (step: CheckedStep, steps: readonly RegistrationStep[]): boolean =>
	(stepIdsByPlacement(steps).get(placementOf(step)) ?? []).some((id) => id !== step.id);

export const stepWarnings = (step: CheckedStep, registration: Registration): StepWarning[] => {
	const warnings: StepWarning[] = [];
	if (step.message === "Update" && step.filteringColumns.length === 0) {
		warnings.push("updateWithoutFilteringColumns");
	}
	if (step.images.some((image) => image.columns.length === 0)) {
		warnings.push("imageWithAllColumns");
	}
	if (isRegisteredTwice(step, registration.steps)) {
		warnings.push("duplicateStep");
	}
	return warnings;
};
