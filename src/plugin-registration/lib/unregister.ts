import { type Unregistered } from "@/shared/lib/pluginRegistration";
import {
	type BulkRunPlan,
	type BulkRunResult,
	type RegistrationGroup,
	type UnregisterItem,
	type UnregisterParent,
	type UnregisterPlan,
	type UnregisterTarget,
} from "@/shared/types";

import { groupIsManaged, shortTypeName, stepCaption } from "./captions";
import { stepRunLabel } from "./stepState";
import { type StepsById } from "./view";

export interface UnregisterMenuItem {
	target: UnregisterTarget;
	text: string;
	disabled: boolean;
}

export interface UnregisterRun {
	plan: BulkRunPlan<UnregisterItem>;
	summary: string;
	confirmLabel: string;
}

const PARENT_LABELS: Record<UnregisterTarget["kind"], string> = { package: "Package", assembly: "Assembly", pluginType: "Plug-in Type" };

const counted = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? "" : "s"}`;

const listed = (parts: readonly string[]): string =>
	parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1] ?? ""}`;

const inPackage = (parent: RegistrationGroup | null): boolean =>
	parent?.kind === "package" || (parent?.kind === "assembly" && parent.assembly.packageId !== null);

const UNREGISTER_TEXT = "Unregister…";

export const unregisterMenuItem = ({
	group,
	parent,
	steps,
}: {
	group: RegistrationGroup;
	parent: RegistrationGroup | null;
	steps: StepsById;
}): UnregisterMenuItem | null => {
	if (groupIsManaged(group)) {
		return null;
	}
	switch (group.kind) {
		case "package":
			return { target: { kind: "package", id: group.package.id }, text: UNREGISTER_TEXT, disabled: false };
		case "assembly":
			return group.assembly.packageId === null ? { target: { kind: "assembly", id: group.assembly.id }, text: UNREGISTER_TEXT, disabled: false } : null;
		case "pluginType": {
			const { id } = group.pluginType;
			const target: UnregisterTarget = { kind: "pluginType", id };
			if (!inPackage(parent)) {
				return { target, text: UNREGISTER_TEXT, disabled: false };
			}
			const count = [...steps.values()].filter((step) => step.pluginTypeId === id).length;
			return { target, text: `Delete ${counted(count, "step")}…`, disabled: count === 0 };
		}
		case "table":
		case "message":
			return null;
	}
};

const shownName = ({ kind, name }: UnregisterParent): string => (kind === "pluginType" ? shortTypeName(name) : name);

const unregisterSummary = (plan: UnregisterPlan, targetName: string): string => {
	const beneath = [
		{ count: plan.pluginTypes, noun: "Plug-in Type" },
		{ count: plan.steps, noun: "step" },
		{ count: plan.images, noun: "Image" },
	]
		.filter(({ count }) => count > 0)
		.map(({ count, noun }) => counted(count, noun));
	const name = shownName(plan.target);
	if (plan.ownerPackage !== null) {
		const owner = plan.ownerPackage === "" ? "a Package" : `the Package ${plan.ownerPackage}`;
		return `This deletes ${listed(beneath)} from ${targetName}. The Plug-in Type ${name} belongs to ${owner} and goes when you upload a build without it.`;
	}
	return beneath.length === 0
		? `This deletes ${name} from ${targetName}. Nothing is registered under it.`
		: `This deletes ${name} from ${targetName}, together with ${listed(beneath)}.`;
};

const stepDetail = ({ step, secureConfiguration }: Extract<UnregisterItem, { kind: "step" }>): string => {
	const beneath = [...(step.images.length > 0 ? [counted(step.images.length, "Image")] : []), ...(secureConfiguration ? ["its secure configuration"] : [])];
	return `Delete${beneath.length > 0 ? ` with ${listed(beneath)}` : ""} · ${stepCaption(step)}`;
};

const parentDetail = ({ kind }: UnregisterParent, pluginTypes: number): string =>
	`Delete the ${PARENT_LABELS[kind]}${pluginTypes > 0 ? ` and its ${counted(pluginTypes, "Plug-in Type")}` : ""}`;

export const unregisterRun = ({ plan, targetName }: { plan: UnregisterPlan; targetName: string }): UnregisterRun => {
	const name = shownName(plan.target);
	const keepsParent = plan.ownerPackage !== null;
	const confirmLabel = keepsParent ? `Delete ${counted(plan.steps, "step")}` : "Unregister";
	return {
		plan: {
			title: keepsParent ? `Delete ${counted(plan.steps, "step")} of ${name}` : `Unregister ${name}`,
			action: keepsParent ? "Delete" : "Unregister",
			items: plan.items.map((item) =>
				item.kind === "step"
					? { id: item.step.id, label: stepRunLabel(item.step), detail: stepDetail(item), args: item }
					: { id: item.parent.id, label: shownName(item.parent), detail: parentDetail(item.parent, plan.pluginTypes), args: item }
			),
		},
		summary: unregisterSummary(plan, targetName),
		confirmLabel,
	};
};

export const unregisteredBy = (result: BulkRunResult<UnregisterItem>): Unregistered => {
	const done = new Set(result.outcomes.filter((outcome) => outcome.kind === "succeeded").map((outcome) => outcome.id));
	const items = result.plan.items.filter((item) => done.has(item.id)).map((item) => item.args);
	return {
		stepIds: items.flatMap((item) => (item.kind === "step" ? [item.step.id] : [])),
		parent: items.flatMap((item) => (item.kind === "parent" ? [item.parent] : []))[0] ?? null,
	};
};
