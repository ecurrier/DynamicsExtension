import {
	type Registration,
	type RegistrationAssembly,
	type RegistrationGroup,
	type RegistrationGrouping,
	type RegistrationGroupSubject,
	type RegistrationPackage,
	type RegistrationPart,
	type RegistrationPluginType,
	type RegistrationStep,
} from "@/shared/types";

import { compareRunOrder } from "./runOrder";
import { compareText } from "./text";

type StepComparator = (left: RegistrationStep, right: RegistrationStep) => number;

const groupBy = <T, K>(items: readonly T[], keyOf: (item: T) => K): Map<K, T[]> => {
	const groups = new Map<K, T[]>();
	for (const item of items) {
		const key = keyOf(item);
		const group = groups.get(key);
		if (group) {
			group.push(item);
		} else {
			groups.set(key, [item]);
		}
	}
	return groups;
};

const compareTables = (left: string | null, right: string | null): number => {
	if (left === null || right === null) {
		return Number(left === null) - Number(right === null);
	}
	return compareText(left, right);
};

const compareTriggers: StepComparator = (left, right) =>
	compareText(left.message, right.message) || compareTables(left.table, right.table) || compareRunOrder(left, right);

export const registrationPartKey = ({ kind, id }: RegistrationPart): string => `${kind}:${id}`;

const tableKey = (table: string | null): string => `table:${table ?? ""}`;

const messageKey = (message: string): string => `message:${message}`;

const branch = (subject: RegistrationGroupSubject, key: string, groups: RegistrationGroup[]): RegistrationGroup => ({
	...subject,
	key,
	stepCount: groups.reduce((count, group) => count + group.stepCount, 0),
	groups,
	stepIds: [],
});

const leaf = ({
	subject,
	key,
	steps,
	order,
}: {
	subject: RegistrationGroupSubject;
	key: string;
	steps: readonly RegistrationStep[];
	order: StepComparator;
}): RegistrationGroup => ({
	...subject,
	key,
	stepCount: steps.length,
	groups: [],
	stepIds: [...steps].sort(order).map((step) => step.id),
});

const placedSteps = (registration: Registration): RegistrationStep[] => {
	const assemblyIds = new Set(registration.assemblies.map((assembly) => assembly.id));
	const pluginTypeIds = new Set(registration.pluginTypes.filter((pluginType) => assemblyIds.has(pluginType.assemblyId)).map((pluginType) => pluginType.id));
	return registration.steps.filter((step) => pluginTypeIds.has(step.pluginTypeId));
};

const groupByAssembly = (registration: Registration, steps: readonly RegistrationStep[]): RegistrationGroup[] => {
	const stepsByPluginType = groupBy(steps, (step) => step.pluginTypeId);
	const pluginTypesByAssembly = groupBy(registration.pluginTypes, (pluginType) => pluginType.assemblyId);
	const assembliesByPackage = groupBy(registration.assemblies, (assembly) => assembly.packageId);
	const packageIds = new Set(registration.packages.map((pkg) => pkg.id));

	const pluginTypeGroup = (pluginType: RegistrationPluginType): RegistrationGroup =>
		leaf({
			subject: { kind: "pluginType", pluginType },
			key: registrationPartKey({ kind: "pluginType", id: pluginType.id }),
			steps: stepsByPluginType.get(pluginType.id) ?? [],
			order: compareTriggers,
		});

	const pluginTypeGroups = (assemblyId: string): RegistrationGroup[] =>
		[...(pluginTypesByAssembly.get(assemblyId) ?? [])].sort((left, right) => compareText(left.typeName, right.typeName)).map(pluginTypeGroup);

	const assemblyGroup = (assembly: RegistrationAssembly): RegistrationGroup =>
		branch({ kind: "assembly", assembly }, registrationPartKey({ kind: "assembly", id: assembly.id }), pluginTypeGroups(assembly.id));

	const packageGroup = (pkg: RegistrationPackage): RegistrationGroup => {
		const assemblies = [...(assembliesByPackage.get(pkg.id) ?? [])].sort((left, right) => compareText(left.name, right.name));
		const [only, ...others] = assemblies;
		const groups = only && others.length === 0 ? pluginTypeGroups(only.id) : assemblies.map(assemblyGroup);
		return branch({ kind: "package", package: pkg }, registrationPartKey({ kind: "package", id: pkg.id }), groups);
	};

	const classicAssemblies = registration.assemblies.filter((assembly) => assembly.packageId === null || !packageIds.has(assembly.packageId));

	return [
		...registration.packages.map((pkg) => ({ name: pkg.name, group: packageGroup(pkg) })),
		...classicAssemblies.map((assembly) => ({ name: assembly.name, group: assemblyGroup(assembly) })),
	]
		.sort((left, right) => compareText(left.name, right.name))
		.map(({ group }) => group);
};

const stepsByMessage = (steps: readonly RegistrationStep[]): [string, RegistrationStep[]][] =>
	[...groupBy(steps, (step) => step.message)].sort(([left], [right]) => compareText(left, right));

const stepsByTable = (steps: readonly RegistrationStep[]): [string | null, RegistrationStep[]][] =>
	[...groupBy(steps, (step) => step.table)].sort(([left], [right]) => compareTables(left, right));

const groupByTable = (steps: readonly RegistrationStep[]): RegistrationGroup[] =>
	stepsByTable(steps).map(([table, ofTable]) => {
		const key = tableKey(table);
		const groups = stepsByMessage(ofTable).map(([message, own]) =>
			leaf({ subject: { kind: "message", message }, key: `${key}/${messageKey(message)}`, steps: own, order: compareRunOrder })
		);
		return branch({ kind: "table", table }, key, groups);
	});

const groupByMessage = (steps: readonly RegistrationStep[]): RegistrationGroup[] =>
	stepsByMessage(steps).map(([message, ofMessage]) => {
		const key = messageKey(message);
		const groups = stepsByTable(ofMessage).map(([table, own]) =>
			leaf({ subject: { kind: "table", table }, key: `${key}/${tableKey(table)}`, steps: own, order: compareRunOrder })
		);
		return branch({ kind: "message", message }, key, groups);
	});

export const groupRegistration = (registration: Registration, grouping: RegistrationGrouping): RegistrationGroup[] => {
	const steps = placedSteps(registration);
	if (grouping === "assembly") {
		return groupByAssembly(registration, steps);
	}
	return grouping === "table" ? groupByTable(steps) : groupByMessage(steps);
};

export const groupStepIds = (group: RegistrationGroup): string[] => [...group.stepIds, ...group.groups.flatMap(groupStepIds)];
