import { createContext, useContext } from "react";

import { type RegistrationStep, type StepSeed, type TraceLaunchFilter, type UnregisterTarget } from "@/shared/types";

import { type UpdateTarget } from "./lib";

export interface GroupStepStateRequest {
	steps: readonly RegistrationStep[];
	enabled: boolean;
}

export interface RegistrationActions {
	toggleStep: (step: RegistrationStep) => void;
	setGroupStepState: (request: GroupStepStateRequest) => void;
	openStep: (stepId: string) => void;
	openRegisterStep: (seed: StepSeed) => void;
	openRegisterPackage: () => void;
	openUpdate: (target: UpdateTarget) => void;
	openUnregister: (target: UnregisterTarget, groupKey: string) => void;
	openTraces: (filter: TraceLaunchFilter) => void;
}

export const RegistrationActionsContext = createContext<RegistrationActions | null>(null);

export const useRegistrationActions = (): RegistrationActions => {
	const actions = useContext(RegistrationActionsContext);
	if (!actions) {
		throw new Error("The Plug-in Registration actions are used outside Plug-in Registration");
	}
	return actions;
};
