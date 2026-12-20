import { describe, expect, it } from "vitest";

import { NO_STEP_FILTERS, unregisterPlan } from "@/shared/lib/pluginRegistration";
import { type Registration, type UnregisterTarget } from "@/shared/types";
import { registrationAssembly, registrationImage, registrationOf, registrationPackage, registrationPluginType, registrationStep } from "@/test/registration";

import { unregisteredBy, unregisterMenuItem, unregisterRun } from "./unregister";
import { registrationView, stepsById } from "./view";

const registration = registrationOf({
	packages: [registrationPackage("p1", { name: "Contoso.Plugins" }), registrationPackage("p2", { name: "Fabrikam", isManaged: true })],
	assemblies: [
		registrationAssembly("a1", { packageId: "p1" }),
		registrationAssembly("a2", { name: "Contoso.Workflows" }),
		registrationAssembly("a3", { packageId: "p2", isManaged: true }),
		registrationAssembly("a4", { packageId: "p2", isManaged: true }),
	],
	pluginTypes: [
		registrationPluginType("t1", { assemblyId: "a1", typeName: "Contoso.Plugins.Audit" }),
		registrationPluginType("t2", { assemblyId: "a1", typeName: "Contoso.Plugins.Unused" }),
		registrationPluginType("t3", { assemblyId: "a2", typeName: "Contoso.Workflows.Rollup" }),
		registrationPluginType("t4", { assemblyId: "a3", typeName: "Fabrikam.Sync", isManaged: true }),
	],
	steps: [
		registrationStep("s1", { pluginTypeId: "t1", pluginTypeName: "Contoso.Plugins.Audit", message: "Create", table: "account" }),
		registrationStep("s2", { pluginTypeId: "t1", pluginTypeName: "Contoso.Plugins.Audit", message: "Update", table: "contact" }),
		registrationStep("s3", {
			pluginTypeId: "t3",
			pluginTypeName: "Contoso.Workflows.Rollup",
			message: "Win",
			table: "opportunity",
			hasSecureConfiguration: true,
			images: [registrationImage("i1")],
		}),
	],
});

const steps = stepsById(registration);

const viewOf = (search = "", grouping: "assembly" | "table" = "assembly") =>
	registrationView({ registration, grouping, search, filters: NO_STEP_FILTERS }).groups;

const runFor = (target: UnregisterTarget, from: Registration = registration) => {
	const plan = unregisterPlan(from, target);
	if (!plan) {
		throw new Error("There is no plan");
	}
	return unregisterRun({ plan, targetName: "Contoso Dev" });
};

describe("unregisterMenuItem", () => {
	const [pkg, classic, managed] = viewOf();

	it("offers Unregister on an unmanaged Package, a classic Assembly and its Plug-in Type", () => {
		expect(pkg && unregisterMenuItem({ group: pkg, parent: null, steps })).toEqual({
			target: { kind: "package", id: "p1" },
			text: "Unregister…",
			disabled: false,
		});
		expect(classic && unregisterMenuItem({ group: classic, parent: null, steps })?.target).toEqual({ kind: "assembly", id: "a2" });
		const type = classic?.groups[0];
		expect(classic && type && unregisterMenuItem({ group: type, parent: classic, steps })).toMatchObject({
			target: { kind: "pluginType", id: "t3" },
			text: "Unregister…",
		});
	});

	it("offers to delete the steps of a Plug-in Type in a Package, and nothing to do without steps", () => {
		const items = pkg?.groups.map((group) => unregisterMenuItem({ group, parent: pkg, steps }));
		expect(items?.map((item) => [item?.text, item?.disabled])).toEqual([
			["Delete 2 steps…", false],
			["Delete 0 steps…", true],
		]);
	});

	it("counts the steps that a search hides", () => {
		const [found] = viewOf("contact");
		const type = found?.groups[0];
		expect(type?.stepCount).toBe(1);
		expect(found && type && unregisterMenuItem({ group: type, parent: found, steps })?.text).toBe("Delete 2 steps…");
	});

	it("offers nothing on a managed group, an Assembly in a Package, a Table or a message", () => {
		expect(managed && unregisterMenuItem({ group: managed, parent: null, steps })).toBeNull();
		expect(managed?.groups.map((group) => unregisterMenuItem({ group, parent: managed, steps }))).toEqual([null, null]);
		const [table] = viewOf("", "table");
		expect(table && unregisterMenuItem({ group: table, parent: null, steps })).toBeNull();
	});
});

describe("unregisterRun", () => {
	it("says in one sentence what goes, and lists the steps before the parent", () => {
		const run = runFor({ kind: "assembly", id: "a2" });
		expect(run.summary).toBe("This deletes Contoso.Workflows from Contoso Dev, together with 1 Plug-in Type, 1 step and 1 Image.");
		expect(run).toMatchObject({ confirmLabel: "Unregister", plan: { title: "Unregister Contoso.Workflows", action: "Unregister" } });
		expect(run.plan.items.map((item) => [item.id, item.label, item.detail])).toEqual([
			["s3", "Rollup: Win of opportunity", "Delete with 1 Image and its secure configuration · PreOperation · Synchronous"],
			["a2", "Contoso.Workflows", "Delete the Assembly and its 1 Plug-in Type"],
		]);
	});

	it("leaves out what there is none of", () => {
		expect(runFor({ kind: "package", id: "p1" }).summary).toBe("This deletes Contoso.Plugins from Contoso Dev, together with 2 Plug-in Types and 2 steps.");
		const bare = registrationOf({ packages: [registrationPackage("p9", { name: "Empty" })] });
		expect(runFor({ kind: "package", id: "p9" }, bare).summary).toBe("This deletes Empty from Contoso Dev. Nothing is registered under it.");
	});

	it("says why a Plug-in Type in a Package stays", () => {
		const run = runFor({ kind: "pluginType", id: "t1" });
		expect(run.summary).toBe(
			"This deletes 2 steps from Contoso Dev. The Plug-in Type Audit belongs to the Package Contoso.Plugins and goes when you upload a build without it."
		);
		expect(run).toMatchObject({ confirmLabel: "Delete 2 steps", plan: { title: "Delete 2 steps of Audit", action: "Delete" } });
	});
});

describe("unregisteredBy", () => {
	it("holds only what was deleted", () => {
		const { plan } = runFor({ kind: "package", id: "p1" });
		const outcome = (id: string, kind: "succeeded" | "failed" | "skipped") => ({ id, kind, message: null });
		expect(unregisteredBy({ plan, outcomes: [outcome("s1", "succeeded"), outcome("s2", "failed"), outcome("p1", "skipped")] })).toEqual({
			stepIds: ["s1"],
			parent: null,
		});
		expect(unregisteredBy({ plan, outcomes: [outcome("s1", "succeeded"), outcome("s2", "succeeded"), outcome("p1", "succeeded")] })).toMatchObject({
			stepIds: ["s1", "s2"],
			parent: { kind: "package", id: "p1" },
		});
	});
});
