import { groupRegistration, registrationPartKey, stepMatches, stepPassesFilters } from "@/shared/lib/pluginRegistration";
import {
	type Registration,
	type RegistrationGroup,
	type RegistrationGrouping,
	type RegistrationPart,
	type RegistrationStep,
	type StepFilters,
} from "@/shared/types";

import { isFiltering } from "./filters";

const STEP_KEY_PREFIX = "step:";

const IMAGE_KEY_PREFIX = "image:";

export const stepKey = (stepId: string): string => `${STEP_KEY_PREFIX}${stepId}`;

export const imageKey = (imageId: string): string => `${IMAGE_KEY_PREFIX}${imageId}`;

export const isStepKey = (key: string): boolean => key.startsWith(STEP_KEY_PREFIX);

export type StepsById = ReadonlyMap<string, RegistrationStep>;

export interface RegistrationView {
	groups: RegistrationGroup[];
	narrowed: boolean;
	stepCount: number;
}

export interface Expansion {
	expanded: ReadonlySet<string>;
	closedWhileNarrowed: ReadonlySet<string>;
	narrowed: boolean;
}

export const isSearching = (search: string): boolean => search.trim() !== "";

export const isNarrowed = ({ search, filters }: { search: string; filters: StepFilters }): boolean => isSearching(search) || isFiltering(filters);

export const isEmptyRegistration = (registration: Registration): boolean =>
	registration.packages.length === 0 && registration.assemblies.length === 0 && registration.pluginTypes.length === 0 && registration.steps.length === 0;

export const stepsById = (registration: Registration): StepsById => new Map(registration.steps.map((step) => [step.id, step]));

const withSteps = (groups: readonly RegistrationGroup[]): RegistrationGroup[] =>
	groups.filter((group) => group.stepCount > 0).map((group) => ({ ...group, groups: withSteps(group.groups) }));

const narrowedSteps = ({ registration, search, filters }: { registration: Registration; search: string; filters: StepFilters }): RegistrationStep[] => {
	const searching = isSearching(search);
	const filtering = isFiltering(filters);
	return registration.steps.filter((step) => (!searching || stepMatches(step, search)) && (!filtering || stepPassesFilters({ step, filters, registration })));
};

export const registrationView = ({
	registration,
	grouping,
	search,
	filters,
}: {
	registration: Registration;
	grouping: RegistrationGrouping;
	search: string;
	filters: StepFilters;
}): RegistrationView => {
	const narrowed = isNarrowed({ search, filters });
	const shown = narrowed ? { ...registration, steps: narrowedSteps({ registration, search, filters }) } : registration;
	const grouped = groupRegistration(shown, grouping);
	const groups = narrowed ? withSteps(grouped) : grouped;
	return { groups, narrowed, stepCount: groups.reduce((count, group) => count + group.stepCount, 0) };
};

const groupPathTo = (groups: readonly RegistrationGroup[], stepId: string): string[] | null => {
	for (const group of groups) {
		if (group.stepIds.includes(stepId)) {
			return [group.key];
		}
		const beneath = groupPathTo(group.groups, stepId);
		if (beneath) {
			return [group.key, ...beneath];
		}
	}
	return null;
};

export interface StepReveal {
	groupKeys: string[];
	widen: boolean;
}

export const stepReveal = ({
	registration,
	grouping,
	search,
	filters,
	stepId,
}: {
	registration: Registration;
	grouping: RegistrationGrouping;
	search: string;
	filters: StepFilters;
	stepId: string;
}): StepReveal | null => {
	const groupKeys = groupPathTo(groupRegistration(registration, grouping), stepId);
	if (!groupKeys) {
		return null;
	}
	const shown = !isNarrowed({ search, filters }) || narrowedSteps({ registration, search, filters }).some((step) => step.id === stepId);
	return { groupKeys, widen: !shown };
};

export interface GroupReveal extends StepReveal {
	grouping: RegistrationGrouping;
	groupKey: string;
}

const PART_GROUPING: RegistrationGrouping = "assembly";

const groupPath = (groups: readonly RegistrationGroup[], key: string): string[] | null => {
	for (const group of groups) {
		const beneath = group.key === key ? [] : groupPath(group.groups, key);
		if (beneath) {
			return [group.key, ...beneath];
		}
	}
	return null;
};

export const groupReveal = ({
	registration,
	search,
	filters,
	part,
}: {
	registration: Registration;
	search: string;
	filters: StepFilters;
	part: RegistrationPart;
}): GroupReveal | null => {
	const groupKey = registrationPartKey(part);
	const groupKeys = groupPath(groupRegistration(registration, PART_GROUPING), groupKey);
	if (!groupKeys) {
		return null;
	}
	const shown = registrationView({ registration, grouping: PART_GROUPING, search, filters });
	return { grouping: PART_GROUPING, groupKey, groupKeys, widen: groupPath(shown.groups, groupKey) === null };
};

export const groupIsExpandable = (group: RegistrationGroup): boolean => group.groups.length > 0 || group.stepIds.length > 0;

export const stepIsExpandable = (step: Pick<RegistrationStep, "images">): boolean => step.images.length > 0;

export const groupKeys = (groups: readonly RegistrationGroup[]): string[] =>
	groups.flatMap((group) => [...(groupIsExpandable(group) ? [group.key] : []), ...groupKeys(group.groups)]);

const expandableStepKeys = (groups: readonly RegistrationGroup[], steps: StepsById): string[] =>
	groups.flatMap((group) => [
		...expandableStepKeys(group.groups, steps),
		...group.stepIds.filter((id) => stepIsExpandable(steps.get(id) ?? { images: [] })).map(stepKey),
	]);

export const expandableKeys = (groups: readonly RegistrationGroup[], steps: StepsById): string[] => [
	...groupKeys(groups),
	...expandableStepKeys(groups, steps),
];

export const isOpen = (key: string, { expanded, closedWhileNarrowed, narrowed }: Expansion): boolean =>
	narrowed && !isStepKey(key) ? !closedWhileNarrowed.has(key) : expanded.has(key);

export const openKeys = (keys: readonly string[], expansion: Expansion): Set<string> => new Set(keys.filter((key) => isOpen(key, expansion)));

export const anyGroupOpen = (groups: readonly RegistrationGroup[], expansion: Expansion): boolean =>
	groups.some((group) => groupIsExpandable(group) && isOpen(group.key, expansion));
