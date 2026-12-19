import { groupRegistration, stepMatches } from "@/shared/lib/pluginRegistration";
import { type Registration, type RegistrationGroup, type RegistrationGrouping, type RegistrationStep } from "@/shared/types";

const STEP_KEY_PREFIX = "step:";

const IMAGE_KEY_PREFIX = "image:";

export const stepKey = (stepId: string): string => `${STEP_KEY_PREFIX}${stepId}`;

export const imageKey = (imageId: string): string => `${IMAGE_KEY_PREFIX}${imageId}`;

export const isStepKey = (key: string): boolean => key.startsWith(STEP_KEY_PREFIX);

export type StepsById = ReadonlyMap<string, RegistrationStep>;

export interface RegistrationView {
	groups: RegistrationGroup[];
	searching: boolean;
	stepCount: number;
}

export interface Expansion {
	expanded: ReadonlySet<string>;
	closedInSearch: ReadonlySet<string>;
	searching: boolean;
}

export const isSearching = (search: string): boolean => search.trim() !== "";

export const isEmptyRegistration = (registration: Registration): boolean =>
	registration.packages.length === 0 && registration.assemblies.length === 0 && registration.pluginTypes.length === 0 && registration.steps.length === 0;

export const stepsById = (registration: Registration): StepsById => new Map(registration.steps.map((step) => [step.id, step]));

const withSteps = (groups: readonly RegistrationGroup[]): RegistrationGroup[] =>
	groups.filter((group) => group.stepCount > 0).map((group) => ({ ...group, groups: withSteps(group.groups) }));

export const registrationView = ({
	registration,
	grouping,
	search,
}: {
	registration: Registration;
	grouping: RegistrationGrouping;
	search: string;
}): RegistrationView => {
	const searching = isSearching(search);
	const narrowed = searching ? { ...registration, steps: registration.steps.filter((step) => stepMatches(step, search)) } : registration;
	const grouped = groupRegistration(narrowed, grouping);
	const groups = searching ? withSteps(grouped) : grouped;
	return { groups, searching, stepCount: groups.reduce((count, group) => count + group.stepCount, 0) };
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

export const isOpen = (key: string, { expanded, closedInSearch, searching }: Expansion): boolean =>
	searching && !isStepKey(key) ? !closedInSearch.has(key) : expanded.has(key);

export const openKeys = (keys: readonly string[], expansion: Expansion): Set<string> => new Set(keys.filter((key) => isOpen(key, expansion)));

export const anyGroupOpen = (groups: readonly RegistrationGroup[], expansion: Expansion): boolean =>
	groups.some((group) => groupIsExpandable(group) && isOpen(group.key, expansion));
