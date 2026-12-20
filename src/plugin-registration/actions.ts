import { createContext, useContext } from "react";

import { type RegistrationStep, type StepSeed } from "@/shared/types";

export interface GroupStepStateRequest {
	steps: readonly RegistrationStep[];
	enabled: boolean;
}

export interface RegistrationActions {
	toggleStep: (step: RegistrationStep) => void;
	setGroupStepState: (request: GroupStepStateRequest) => void;
	openStep: (stepId: string) => void;
	openRegisterStep: (seed: StepSeed) => void;
}

export const RegistrationActionsContext = createContext<RegistrationActions | null>(null);

export const useRegistrationActions = (): RegistrationActions => {
	const actions = useContext(RegistrationActionsContext);
	if (!actions) {
		throw new Error("The Plug-in Registration actions are used outside Plug-in Registration");
	}
	return actions;
};
