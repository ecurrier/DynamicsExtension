import { stepWarnings } from "@/shared/lib/pluginRegistration";
import { type Registration, type StepWarning } from "@/shared/types";

export type WarningsByStep = ReadonlyMap<string, readonly StepWarning[]>;

export const NO_WARNINGS: readonly StepWarning[] = [];

export const STEP_WARNING_TEXTS: Record<StepWarning, string> = {
	updateWithoutFilteringColumns: "This Update step has no filtering Columns. It runs on every update of the Table.",
	imageWithAllColumns: "An Image carries every Column.",
	duplicateStep: "The same Plug-in Type is registered more than once on this message, Table and stage.",
};

export const stepWarningTexts = (warnings: readonly StepWarning[]): string[] => warnings.map((warning) => STEP_WARNING_TEXTS[warning]);

const shared = new Map<string, readonly StepWarning[]>();

const sharedList = (warnings: readonly StepWarning[]): readonly StepWarning[] => {
	const key = warnings.join(",");
	const known = shared.get(key);
	if (known) {
		return known;
	}
	shared.set(key, warnings);
	return warnings;
};

export const warningsByStep = (registration: Registration): WarningsByStep => {
	const byStep = new Map<string, readonly StepWarning[]>();
	for (const step of registration.steps) {
		const warnings = stepWarnings(step, registration);
		if (warnings.length > 0) {
			byStep.set(step.id, sharedList(warnings));
		}
	}
	return byStep;
};
