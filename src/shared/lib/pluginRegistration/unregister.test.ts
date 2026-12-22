import { describe, expect, it, vi } from "vitest";

import { runBulkPlan } from "@/shared/lib/bulkRun";
import { type BulkRunPlan, type UnregisterItem, type UnregisterPlan } from "@/shared/types";
import { registrationAssembly, registrationImage, registrationOf, registrationPackage, registrationPluginType, registrationStep } from "@/test/registration";

import { type UnregisterActions, unregisterExecutor, unregisterPlan, withoutUnregistered } from "./unregister";

const registration = registrationOf({
	packages: [registrationPackage("p1", { name: "Contoso.Plugins" }), registrationPackage("p2", { name: "Two.Assemblies" })],
	assemblies: [
		registrationAssembly("a1", { packageId: "p1" }),
		registrationAssembly("a2", { name: "Contoso.Workflows" }),
		registrationAssembly("a3", { packageId: "p2" }),
		registrationAssembly("a4", { packageId: "p2" }),
	],
	pluginTypes: [
		registrationPluginType("t1", { assemblyId: "a1", typeName: "Contoso.Plugins.Audit" }),
		registrationPluginType("t2", { assemblyId: "a1", typeName: "Contoso.Plugins.Unused" }),
		registrationPluginType("t3", { assemblyId: "a2", typeName: "Contoso.Workflows.Rollup" }),
		registrationPluginType("t4", { assemblyId: "a2", typeName: "Contoso.Workflows.Send", isWorkflowActivity: true }),
		registrationPluginType("t5", { assemblyId: "a3" }),
		registrationPluginType("t6", { assemblyId: "a4" }),
	],
	steps: [
		registrationStep("s1", { pluginTypeId: "t1", message: "Update", images: [registrationImage("i1"), registrationImage("i2")] }),
		registrationStep("s2", { pluginTypeId: "t1", message: "Create", hasSecureConfiguration: true, enabled: false }),
		registrationStep("s3", { pluginTypeId: "t3", message: "Win", images: [registrationImage("i3")] }),
		registrationStep("s4", { pluginTypeId: "t3", message: "Update" }),
		registrationStep("s5", { pluginTypeId: "t5" }),
		registrationStep("s6", { pluginTypeId: "t6" }),
	],
});

const planFor = (kind: "package" | "assembly" | "pluginType", id: string): UnregisterPlan => {
	const plan = unregisterPlan(registration, { kind, id });
	if (!plan) {
		throw new Error(`No plan for ${kind} ${id}`);
	}
	return plan;
};

const order = (plan: UnregisterPlan): string[] => plan.items.map((item) => (item.kind === "step" ? item.step.id : item.parent.id));

describe("unregisterPlan", () => {
	it("lists every step of a classic Assembly's Plug-in Type, then the Plug-in Type", () => {
		const plan = planFor("pluginType", "t3");
		expect(order(plan)).toEqual(["s4", "s3", "t3"]);
		expect(plan).toMatchObject({
			ownerPackage: null,
			pluginTypes: 0,
			steps: 2,
			images: 1,
			target: { kind: "pluginType", name: "Contoso.Workflows.Rollup" },
		});
	});

	it("lists every step of a classic Assembly, then the Assembly alone", () => {
		const plan = planFor("assembly", "a2");
		expect(order(plan)).toEqual(["s4", "s3", "a2"]);
		expect(plan).toMatchObject({ pluginTypes: 2, steps: 2, images: 1 });
	});

	it("lists every step of a Package, with its secure configuration, then the Package alone", () => {
		const plan = planFor("package", "p1");
		expect(order(plan)).toEqual(["s2", "s1", "p1"]);
		expect(plan.items.map((item) => (item.kind === "step" ? item.secureConfiguration : null))).toEqual([true, false, null]);
		expect(plan).toMatchObject({ pluginTypes: 2, steps: 2, images: 2 });
	});

	it("covers every Assembly of a Package", () => {
		const plan = planFor("package", "p2");
		expect(order(plan).slice(0, 2).sort()).toEqual(["s5", "s6"]);
		expect(order(plan)[2]).toBe("p2");
		expect(plan.pluginTypes).toBe(2);
	});

	it("leaves the Plug-in Type of a Package in place and names the Package", () => {
		const plan = planFor("pluginType", "t1");
		expect(order(plan)).toEqual(["s2", "s1"]);
		expect(plan.ownerPackage).toBe("Contoso.Plugins");
	});

	it("holds only the parent when nothing is registered under it", () => {
		expect(order(planFor("pluginType", "t4"))).toEqual(["t4"]);
		expect(order(planFor("pluginType", "t2"))).toEqual([]);
	});

	it("has no plan for an Assembly in a Package, or for a target that is gone", () => {
		expect(unregisterPlan(registration, { kind: "assembly", id: "a1" })).toBeNull();
		expect(unregisterPlan(registration, { kind: "package", id: "gone" })).toBeNull();
	});
});

const bulkPlan = (items: readonly UnregisterItem[]): BulkRunPlan<UnregisterItem> => ({
	title: "Unregister",
	action: "Unregister",
	items: items.map((item) => ({ id: item.kind === "step" ? item.step.id : item.parent.id, label: "", detail: "", args: item })),
});

const actions = (overrides: Partial<UnregisterActions> = {}) => ({
	deleteStep: vi.fn(async () => ({ secureConfigurationFailure: null })),
	deleteParent: vi.fn(async () => undefined),
	...overrides,
});

describe("unregisterExecutor", () => {
	it("deletes the steps, then the parent", async () => {
		const plan = planFor("pluginType", "t3");
		const calls: string[] = [];
		const execute = unregisterExecutor(plan, {
			deleteStep: async (id) => {
				calls.push(id);
				return { secureConfigurationFailure: null };
			},
			deleteParent: async ({ kind, id }) => void calls.push(`${kind} ${id}`),
		});
		const result = await runBulkPlan(bulkPlan(plan.items), (item) => execute(item.args), { concurrency: 1 });
		expect(calls).toEqual(["s4", "s3", "pluginType t3"]);
		expect(result.outcomes.map((outcome) => [outcome.kind, outcome.message])).toEqual([
			["succeeded", null],
			["succeeded", null],
			["succeeded", null],
		]);
	});

	it("does not attempt the parent when a step was not deleted, and attempts it once a retry deletes the step", async () => {
		const plan = planFor("package", "p1");
		let refuses = true;
		const { deleteParent, ...rest } = actions({
			deleteStep: async (id) => {
				if (id === "s2" && refuses) {
					throw new Error("The step is in use.");
				}
				return { secureConfigurationFailure: null };
			},
		});
		const execute = unregisterExecutor(plan, { deleteParent, ...rest });
		const first = await runBulkPlan(bulkPlan(plan.items), (item) => execute(item.args), { concurrency: 1 });
		expect(first.outcomes).toEqual([
			{ id: "s2", kind: "failed", message: "The step is in use." },
			{ id: "s1", kind: "succeeded", message: null },
			{ id: "p1", kind: "skipped", message: "Not attempted, because 1 step was not deleted." },
		]);
		expect(deleteParent).not.toHaveBeenCalled();
		refuses = false;
		const unfinished = plan.items.filter((item) => item.kind === "parent" || item.step.id === "s2");
		const second = await runBulkPlan(bulkPlan(unfinished), (item) => execute(item.args), { concurrency: 1 });
		expect(second.outcomes.map((outcome) => outcome.kind)).toEqual(["succeeded", "succeeded"]);
		expect(deleteParent).toHaveBeenCalledTimes(1);
	});

	it("warns about a secure configuration that stays, and still deletes the parent", async () => {
		const plan = planFor("package", "p1");
		const both = actions({ deleteStep: async (id) => ({ secureConfigurationFailure: id === "s2" ? "No privilege." : null }) });
		const execute = unregisterExecutor(plan, both);
		const result = await runBulkPlan(bulkPlan(plan.items), (item) => execute(item.args), { concurrency: 1 });
		expect(result.outcomes[0]).toEqual({
			id: "s2",
			kind: "succeeded",
			message: "The step was deleted. Its secure configuration was not deleted: No privilege.",
		});
		expect(result.outcomes.map((outcome) => outcome.kind)).toEqual(["succeeded", "succeeded", "succeeded"]);
		expect(both.deleteParent).toHaveBeenCalledTimes(1);
	});
});

describe("withoutUnregistered", () => {
	const idsOf = (parts: { id: string }[]) => parts.map((part) => part.id);

	it("removes a Package with its Assemblies, Plug-in Types and steps", () => {
		const left = withoutUnregistered(registration, { stepIds: ["s1", "s2"], parent: { kind: "package", id: "p1" } });
		expect(idsOf(left.packages)).toEqual(["p2"]);
		expect(idsOf(left.assemblies)).toEqual(["a2", "a3", "a4"]);
		expect(idsOf(left.pluginTypes)).toEqual(["t3", "t4", "t5", "t6"]);
		expect(idsOf(left.steps)).toEqual(["s3", "s4", "s5", "s6"]);
	});

	it("removes a classic Assembly, and a Plug-in Type alone", () => {
		expect(idsOf(withoutUnregistered(registration, { stepIds: [], parent: { kind: "assembly", id: "a2" } }).pluginTypes)).toEqual(["t1", "t2", "t5", "t6"]);
		const left = withoutUnregistered(registration, { stepIds: ["s3", "s4"], parent: { kind: "pluginType", id: "t3" } });
		expect(idsOf(left.assemblies)).toEqual(["a1", "a2", "a3", "a4"]);
		expect(idsOf(left.pluginTypes)).toEqual(["t1", "t2", "t4", "t5", "t6"]);
	});

	it("removes only the steps that were deleted when the parent stays", () => {
		const left = withoutUnregistered(registration, { stepIds: ["s1"], parent: null });
		expect(left).toEqual({ ...registration, steps: registration.steps.filter((step) => step.id !== "s1") });
	});
});
