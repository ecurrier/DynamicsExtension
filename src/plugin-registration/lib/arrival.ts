import { normalizeGuid } from "@/shared/lib/guid";
import { type Registration } from "@/shared/types";

export const NOT_ARRIVED_TOAST = {
	title: "The list does not show the step",
	text: "The step is not in this Environment, or the platform hides it.",
};

export interface RegistrationRead {
	data: Registration | undefined;
	isSuccess: boolean;
	isFetching: boolean;
}

export type Arrival = { state: "waiting" } | { state: "found"; stepId: string } | { state: "missing" };

export const arrivalOf = (arrivingStepId: string | null, { data, isSuccess, isFetching }: RegistrationRead): Arrival => {
	if (arrivingStepId === null || !data || !isSuccess) {
		return { state: "waiting" };
	}
	const stepId = normalizeGuid(arrivingStepId);
	if (data.steps.some((step) => step.id === stepId)) {
		return { state: "found", stepId };
	}
	return isFetching ? { state: "waiting" } : { state: "missing" };
};
