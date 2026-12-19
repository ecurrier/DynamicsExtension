import { type Registration, type RegistrationStep, type StepFilters } from "@/shared/types";

import { stepWarnings } from "./warnings";
import { matchesFilter } from "../filterText";

type SearchedStep = Pick<RegistrationStep, "pluginTypeName" | "message" | "table" | "filteringColumns">;

export const NO_STEP_FILTERS: StepFilters = { hideManaged: false, onlyDisabled: false, onlyWithWarning: false };

export const stepMatches = (step: SearchedStep, text: string): boolean =>
	matchesFilter([step.pluginTypeName, step.message, step.table, ...step.filteringColumns], text);

export const stepPassesFilters = ({ step, filters, registration }: { step: RegistrationStep; filters: StepFilters; registration: Registration }): boolean =>
	!(filters.hideManaged && step.isManaged) &&
	!(filters.onlyDisabled && step.enabled) &&
	!(filters.onlyWithWarning && stepWarnings(step, registration).length === 0);
