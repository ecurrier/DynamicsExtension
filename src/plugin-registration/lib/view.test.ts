import { describe, expect, it } from "vitest";

import { groupStepIds } from "@/shared/lib/pluginRegistration";
import { type RegistrationGroup } from "@/shared/types";
import { registrationAssembly, registrationImage, registrationOf, registrationPackage, registrationPluginType, registrationStep } from "@/test/registration";

import {
	anyGroupOpen,
	expandableKeys,
	type Expansion,
	groupIsExpandable,
	groupKeys,
	imageKey,
	isEmptyRegistration,
	isOpen,
	isSearching,
	isStepKey,
	openKeys,
	registrationView,
	stepKey,
	stepsById,
} from "./view";

const registration = registrationOf({
	packages: [registrationPackage("p1", { name: "Contoso.Plugins" }), registrationPackage("p2", { name: "Northwind.Empty" })],
	assemblies: [registrationAssembly("a1", { packageId: "p1", name: "Contoso.Plugins" }), registrationAssembly("a2", { name: "Contoso.Workflows" })],
	pluginTypes: [
		registrationPluginType("t1", { assemblyId: "a1", typeName: "Contoso.Plugins.ValidateCreditLimit" }),
		registrationPluginType("t2", { assemblyId: "a1", typeName: "Contoso.Plugins.AuditWriter" }),
		registrationPluginType("t3", { assemblyId: "a1", typeName: "Contoso.Plugins.Unused" }),
		registrationPluginType("t4", { assemblyId: "a2", typeName: "Contoso.Workflows.SendNotification", isWorkflowActivity: true }),
	],
	steps: [
		registrationStep("s1", {
			pluginTypeId: "t1",
			pluginTypeName: "Contoso.Plugins.ValidateCreditLimit",
			message: "Update",
			table: "account",
			filteringColumns: ["creditlimit"],
			images: [registrationImage("i1")],
		}),
		registrationStep("s2", { pluginTypeId: "t1", pluginTypeName: "Contoso.Plugins.ValidateCreditLimit", message: "Create", table: "account" }),
		registrationStep("s3", { pluginTypeId: "t2", pluginTypeName: "Contoso.Plugins.AuditWriter", message: "Update", table: "contact" }),
	],
});

const steps = stepsById(registration);

const everyGroup = (groups: readonly RegistrationGroup[]): RegistrationGroup[] => groups.flatMap((group) => [group, ...everyGroup(group.groups)]);

const keysOf = (groups: readonly RegistrationGroup[]): string[] => everyGroup(groups).map((group) => group.key);

const shownStepIds = (groups: readonly RegistrationGroup[]): string[] => groups.flatMap(groupStepIds).sort();

const expansion = (parts: Partial<Expansion> = {}): Expansion => ({ expanded: new Set(), closedInSearch: new Set(), searching: false, ...parts });

describe("keys", () => {
	it("tells a step's key from a group's key", () => {
		expect(stepKey("s1")).toBe("step:s1");
		expect(imageKey("i1")).toBe("image:i1");
		expect(isStepKey(stepKey("s1"))).toBe(true);
		expect(isStepKey("pluginType:t1")).toBe(false);
		expect(isStepKey("table:account/message:Update")).toBe(false);
	});
});

describe("isEmptyRegistration", () => {
	it("is true only when nothing is registered", () => {
		expect(isEmptyRegistration(registrationOf())).toBe(true);
		expect(isEmptyRegistration(registrationOf({ assemblies: [registrationAssembly("a1")] }))).toBe(false);
		expect(isEmptyRegistration(registration)).toBe(false);
	});
});

describe("registrationView", () => {
	it("shows everything registered under By Assembly while no search is on", () => {
		const view = registrationView({ registration, grouping: "assembly", search: "  " });
		expect(view.searching).toBe(false);
		expect(view.stepCount).toBe(3);
		expect(keysOf(view.groups)).toEqual(["package:p1", "pluginType:t2", "pluginType:t3", "pluginType:t1", "assembly:a2", "pluginType:t4", "package:p2"]);
	});

	it("shows the same steps in every grouping", () => {
		for (const grouping of ["assembly", "table", "message"] as const) {
			expect(shownStepIds(registrationView({ registration, grouping, search: "" }).groups)).toEqual(["s1", "s2", "s3"]);
		}
	});

	it("keeps only the matching steps while a search is on, and hides the groups left with none", () => {
		const view = registrationView({ registration, grouping: "assembly", search: "credit" });
		expect(view.searching).toBe(true);
		expect(view.stepCount).toBe(2);
		expect(keysOf(view.groups)).toEqual(["package:p1", "pluginType:t1"]);
		expect(shownStepIds(view.groups)).toEqual(["s1", "s2"]);
	});

	it("counts only the matching steps in a group's caption", () => {
		const view = registrationView({ registration, grouping: "table", search: "update credit" });
		expect(keysOf(view.groups)).toEqual(["table:account", "table:account/message:Update"]);
		expect(view.groups.map((group) => group.stepCount)).toEqual([1]);
	});

	it("shows no group when nothing matches", () => {
		const view = registrationView({ registration, grouping: "message", search: "nothing like this" });
		expect(view.groups).toEqual([]);
		expect(view.stepCount).toBe(0);
	});
});

describe("what can be expanded", () => {
	const { groups } = registrationView({ registration, grouping: "assembly", search: "" });

	it("leaves out a group with nothing beneath it", () => {
		expect(
			everyGroup(groups)
				.filter((group) => !groupIsExpandable(group))
				.map((group) => group.key)
		).toEqual(["pluginType:t3", "pluginType:t4", "package:p2"]);
		expect(groupKeys(groups)).toEqual(["package:p1", "pluginType:t2", "pluginType:t1", "assembly:a2"]);
	});

	it("adds the steps that have Images", () => {
		expect(expandableKeys(groups, steps)).toEqual(["package:p1", "pluginType:t2", "pluginType:t1", "assembly:a2", "step:s1"]);
	});
});

describe("what is open", () => {
	const { groups } = registrationView({ registration, grouping: "assembly", search: "" });
	const keys = expandableKeys(groups, steps);

	it("starts with everything collapsed", () => {
		expect([...openKeys(keys, expansion())]).toEqual([]);
		expect(anyGroupOpen(groups, expansion())).toBe(false);
	});

	it("opens what the user expanded", () => {
		const state = expansion({ expanded: new Set(["package:p1", "step:s1", "table:account"]) });
		expect([...openKeys(keys, state)]).toEqual(["package:p1", "step:s1"]);
		expect(anyGroupOpen(groups, state)).toBe(true);
	});

	it("does not count a group whose parent is closed as open", () => {
		expect(anyGroupOpen(groups, expansion({ expanded: new Set(["pluginType:t1"]) }))).toBe(false);
	});

	it("opens every group while a search is on, and leaves a step's Images as the user set them", () => {
		const searched = registrationView({ registration, grouping: "assembly", search: "credit" });
		const searchedKeys = expandableKeys(searched.groups, steps);
		const state = expansion({ searching: true });
		expect([...openKeys(searchedKeys, state)]).toEqual(["package:p1", "pluginType:t1"]);
		expect(isOpen("step:s1", state)).toBe(false);
		expect(isOpen("step:s1", expansion({ searching: true, expanded: new Set(["step:s1"]) }))).toBe(true);
	});

	it("keeps a group closed that the user closed during the search", () => {
		const state = expansion({ searching: true, closedInSearch: new Set(["pluginType:t1"]) });
		expect(isOpen("pluginType:t1", state)).toBe(false);
		expect(isOpen("package:p1", state)).toBe(true);
	});
});

describe("isSearching", () => {
	it("ignores white space", () => {
		expect([isSearching(""), isSearching("   "), isSearching(" a ")]).toEqual([false, false, true]);
	});
});
