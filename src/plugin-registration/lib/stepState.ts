import { groupStepIds } from "@/shared/lib/pluginRegistration";
import { type BulkRunPlan, type BulkRunResult, type Registration, type RegistrationGroup, type RegistrationStep } from "@/shared/types";

import { shortTypeName, stepCaption, stepTrigger } from "./captions";
import { modeText, stageText } from "./stepForm";
import { type StepsById } from "./view";

export interface StepStateCounts {
	total: number;
	enabled: number;
	disabled: number;
}

export interface StepStateArgs {
	id: string;
	enabled: boolean;
}

export interface StepStateRun {
	plan: BulkRunPlan<StepStateArgs>;
	warning: string;
}

export interface StepStateConfirmation {
	title: string;
	effect: string;
	managed: string | null;
	confirmLabel: string;
}

type StatefulStep = Pick<RegistrationStep, "enabled">;

type RunStep = Pick<RegistrationStep, "id" | "pluginTypeName" | "message" | "table" | "stage" | "mode" | "enabled" | "isManaged">;

export const MANAGED_STEPS_RESET = "and may be reset by the next solution import.";

const DETAIL_SEPARATOR = " · ";

export const groupSteps = (group: RegistrationGroup, steps: StepsById): RegistrationStep[] =>
	groupStepIds(group).flatMap((id) => {
		const step = steps.get(id);
		return step ? [step] : [];
	});

export const stepStateCounts = (steps: readonly StatefulStep[]): StepStateCounts => {
	const enabled = steps.filter((step) => step.enabled).length;
	return { total: steps.length, enabled, disabled: steps.length - enabled };
};

const stepStateVerb = (enabled: boolean): string => (enabled ? "Enable" : "Disable");

const stepStateWord = (enabled: boolean): string => (enabled ? "enabled" : "disabled");

const countOf = (count: number): string => (count === 1 ? "1 step" : `${count} steps`);

export const stepStateItemText = (enabled: boolean, counts: StepStateCounts): string => `${stepStateVerb(enabled)} ${countOf(counts.total)}`;

export const canSetStepState = (enabled: boolean, counts: StepStateCounts): boolean => (enabled ? counts.disabled : counts.enabled) > 0;

export const stepStateEffect = (enabled: boolean, targetName: string): string =>
	`${enabled ? "Enabled steps run" : "Disabled steps stop running"} for every user in ${targetName} as soon as the change is saved.`;

export const managedStepsText = (managed: number): string | null => (managed === 0 ? null : `${managed} of them ${managed === 1 ? "is" : "are"} managed`);

const leftOutText = (leftOut: number, enabled: boolean): string | null =>
	leftOut === 0
		? null
		: `${countOf(leftOut)} ${leftOut === 1 ? "is" : "are"} already ${stepStateWord(enabled)} and ${leftOut === 1 ? "is" : "are"} left out.`;

export const stepRunLabel = (step: Pick<RegistrationStep, "pluginTypeName" | "message" | "table">): string =>
	`${shortTypeName(step.pluginTypeName)}: ${stepTrigger(step)}`;

export const stepSwitchLabel = (step: Pick<RegistrationStep, "pluginTypeName" | "message" | "table" | "stage" | "mode">): string =>
	["Enabled", stepRunLabel(step), stageText(step.stage), modeText(step.mode)].join(", ");

export const stepStateConfirmation = ({
	steps,
	enabled,
	targetName,
}: {
	steps: readonly Pick<RegistrationStep, "isManaged">[];
	enabled: boolean;
	targetName: string;
}): StepStateConfirmation => ({
	title: `${stepStateVerb(enabled)} ${countOf(steps.length)}?`,
	effect: stepStateEffect(enabled, targetName),
	managed: managedStepsText(steps.filter((step) => step.isManaged).length),
	confirmLabel: stepStateVerb(enabled),
});

export const stepStateRun = ({ steps, enabled, targetName }: { steps: readonly RunStep[]; enabled: boolean; targetName: string }): StepStateRun => {
	const changing = steps.filter((step) => step.enabled !== enabled);
	const managed = managedStepsText(changing.filter((step) => step.isManaged).length);
	const warning = [
		stepStateEffect(enabled, targetName),
		managed === null ? null : `${managed} ${MANAGED_STEPS_RESET}`,
		leftOutText(steps.length - changing.length, enabled),
	]
		.filter((part) => part !== null)
		.join(" ");
	return {
		plan: {
			title: `${stepStateVerb(enabled)} ${countOf(changing.length)}`,
			action: stepStateVerb(enabled),
			items: changing.map((step) => ({
				id: step.id,
				label: stepRunLabel(step),
				detail: [stepStateVerb(enabled), stepCaption(step), step.isManaged ? "Managed" : null].filter((part) => part !== null).join(DETAIL_SEPARATOR),
				args: { id: step.id, enabled },
			})),
		},
		warning,
	};
};

export const appliedStepIds = (result: BulkRunResult<StepStateArgs>): string[] =>
	result.outcomes.filter((outcome) => outcome.kind === "succeeded").map((outcome) => outcome.id);

export const withStepState = (registration: Registration, ids: readonly string[], enabled: boolean): Registration => {
	const changing = new Set(ids);
	if (!registration.steps.some((step) => changing.has(step.id) && step.enabled !== enabled)) {
		return registration;
	}
	return { ...registration, steps: registration.steps.map((step) => (changing.has(step.id) && step.enabled !== enabled ? { ...step, enabled } : step)) };
};

export const stepStateToast = (enabled: boolean): string => (enabled ? "Step enabled" : "Step disabled");

export const stepStateFailureTitle = (enabled: boolean): string => `The step could not be ${stepStateWord(enabled)}`;
