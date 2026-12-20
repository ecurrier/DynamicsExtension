import {
	type BulkRunNote,
	type Registration,
	type RegistrationGroup,
	type StepDeletion,
	type UnregisterItem,
	type UnregisterParent,
	type UnregisterPlan,
	type UnregisterTarget,
} from "@/shared/types";

import { groupRegistration, groupStepIds } from "./groups";

export interface UnregisterActions {
	deleteStep: (id: string) => Promise<StepDeletion>;
	deleteParent: (parent: UnregisterParent) => Promise<void>;
}

export interface Unregistered {
	stepIds: readonly string[];
	parent: UnregisterTarget | null;
}

const parentOf = (group: RegistrationGroup): UnregisterParent | null => {
	switch (group.kind) {
		case "package":
			return { kind: "package", id: group.package.id, name: group.package.name };
		case "assembly":
			return { kind: "assembly", id: group.assembly.id, name: group.assembly.name };
		case "pluginType":
			return { kind: "pluginType", id: group.pluginType.id, name: group.pluginType.typeName };
		case "table":
		case "message":
			return null;
	}
};

const findGroup = (groups: readonly RegistrationGroup[], target: UnregisterTarget): RegistrationGroup | null => {
	for (const group of groups) {
		const parent = parentOf(group);
		const found = parent?.kind === target.kind && parent.id === target.id ? group : findGroup(group.groups, target);
		if (found) {
			return found;
		}
	}
	return null;
};

const countPluginTypes = (group: RegistrationGroup): number =>
	group.groups.reduce((count, child) => count + (child.kind === "pluginType" ? 1 : countPluginTypes(child)), 0);

const packageNameOf = (registration: Registration, packageId: string): string =>
	registration.packages.find((candidate) => candidate.id === packageId)?.name ?? "";

const owningPackageId = (registration: Registration, target: UnregisterTarget): string | null => {
	if (target.kind === "package") {
		return null;
	}
	const assemblyId = target.kind === "assembly" ? target.id : registration.pluginTypes.find((candidate) => candidate.id === target.id)?.assemblyId;
	return registration.assemblies.find((candidate) => candidate.id === assemblyId)?.packageId ?? null;
};

export const unregisterPlan = (registration: Registration, target: UnregisterTarget): UnregisterPlan | null => {
	const group = findGroup(groupRegistration(registration, "assembly"), target);
	const parent = group ? parentOf(group) : null;
	if (!group || !parent) {
		return null;
	}
	const packageId = owningPackageId(registration, target);
	if (target.kind === "assembly" && packageId !== null) {
		return null;
	}
	const byId = new Map(registration.steps.map((step) => [step.id, step]));
	const steps = groupStepIds(group).flatMap((id) => byId.get(id) ?? []);
	const items: UnregisterItem[] = steps.map((step) => ({ kind: "step", step, secureConfiguration: step.hasSecureConfiguration }));
	return {
		target: parent,
		ownerPackage: packageId === null ? null : packageNameOf(registration, packageId),
		pluginTypes: countPluginTypes(group),
		steps: steps.length,
		images: steps.reduce((count, step) => count + step.images.length, 0),
		items: packageId === null ? [...items, { kind: "parent", parent }] : items,
	};
};

export const parentNotAttempted = (stepsLeft: number): string =>
	`Not attempted, because ${stepsLeft === 1 ? "1 step was" : `${stepsLeft} steps were`} not deleted.`;

export const secureConfigurationLeft = (message: string): string => `The step was deleted. Its secure configuration was not deleted: ${message}`;

export const unregisterExecutor = (
	plan: UnregisterPlan,
	{ deleteStep, deleteParent }: UnregisterActions
): ((item: UnregisterItem) => Promise<BulkRunNote | undefined>) => {
	const left = new Set(plan.items.flatMap((item) => (item.kind === "step" ? [item.step.id] : [])));
	return async (item) => {
		if (item.kind === "step") {
			const { secureConfigurationFailure } = await deleteStep(item.step.id);
			left.delete(item.step.id);
			return secureConfigurationFailure === null ? undefined : { kind: "succeeded", message: secureConfigurationLeft(secureConfigurationFailure) };
		}
		if (left.size > 0) {
			return { kind: "skipped", message: parentNotAttempted(left.size) };
		}
		await deleteParent(item.parent);
		return undefined;
	};
};

export const withoutUnregistered = (registration: Registration, { stepIds, parent }: Unregistered): Registration => {
	const goneSteps = new Set(stepIds);
	const gonePackage = parent?.kind === "package" ? parent.id : null;
	const assemblies = registration.assemblies.filter(
		(assembly) => !(parent?.kind === "assembly" && assembly.id === parent.id) && (gonePackage === null || assembly.packageId !== gonePackage)
	);
	const keptAssemblies = new Set(assemblies.map((assembly) => assembly.id));
	const goneAssemblies = new Set(registration.assemblies.filter((assembly) => !keptAssemblies.has(assembly.id)).map((assembly) => assembly.id));
	const pluginTypes = registration.pluginTypes.filter(
		(pluginType) => !goneAssemblies.has(pluginType.assemblyId) && !(parent?.kind === "pluginType" && pluginType.id === parent.id)
	);
	const keptPluginTypes = new Set(pluginTypes.map((pluginType) => pluginType.id));
	return {
		packages: registration.packages.filter((pkg) => pkg.id !== gonePackage),
		assemblies,
		pluginTypes,
		steps: registration.steps.filter((step) => !goneSteps.has(step.id) && keptPluginTypes.has(step.pluginTypeId)),
	};
};
