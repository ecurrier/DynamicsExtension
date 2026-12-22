import { type RegistrationStep } from "@/shared/types";

type TriggeredStep = Pick<RegistrationStep, "pluginTypeName" | "message" | "table">;

type NamedStep = TriggeredStep & Pick<RegistrationStep, "name">;

const ANY_TABLE = "any Entity";

export const derivedStepName = (step: TriggeredStep): string => `${step.pluginTypeName}: ${step.message} of ${step.table ?? ANY_TABLE}`;

export const isDerivedStepName = (step: NamedStep): boolean => {
	const name = step.name.trim();
	return name === "" || name === derivedStepName(step);
};
