import { type RegistrationStep } from "@/shared/types";

import { compareText } from "./text";

type OrderedStep = Pick<RegistrationStep, "stage" | "mode" | "executionOrder" | "name">;

export const compareRunOrder = (left: OrderedStep, right: OrderedStep): number =>
	left.stage - right.stage || left.mode - right.mode || left.executionOrder - right.executionOrder || compareText(left.name, right.name);
