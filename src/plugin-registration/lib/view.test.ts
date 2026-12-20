import { describe, expect, it } from "vitest";

import { groupStepIds, NO_STEP_FILTERS } from "@/shared/lib/pluginRegistration";
import { type RegistrationGroup } from "@/shared/types";
import { registrationAssembly, registrationImage, registrationOf, registrationPackage, registrationPluginType, registrationStep } from "@/test/registration";

import {
	anyGroupOpen,
	expandableKeys,
	type Expansion,
	groupIsExpandable,
	groupKeys,
	groupReveal,
	imageKey,
	isEmptyRegistration,
	isNarrowed,
	isOpen,
	isSearching,
	isStepKey,
	openKeys,
	registrationView,
	stepKey,
	stepReveal,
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

const expansion = (parts: Partial<Expansion> = {}): Expansion => ({ expanded: new Set(), closedWhileNarrowed: new Set(), narrowed: false, ...parts });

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
		const view = registrationView({ registration, grouping: "assembly", search: "  ", filters: NO_STEP_FILTERS });
		expect(view.narrowed).toBe(false);
		expect(view.stepCount).toBe(3);
		expect(keysOf(view.groups)).toEqual(["package:p1", "pluginType:t2", "pluginType:t3", "pluginType:t1", "assembly:a2", "pluginType:t4", "package:p2"]);
	});

	it("shows the same steps in every grouping", () => {
		for (const grouping of ["assembly", "table", "message"] as const) {
			expect(shownStepIds(registrationView({ registration, grouping, search: "", filters: NO_STEP_FILTERS }).groups)).toEqual(["s1", "s2", "s3"]);
		}
	});

	it("keeps only the matching steps while a search is on, and hides the groups left with none", () => {
		const view = registrationView({ registration, grouping: "assembly", search: "credit", filters: NO_STEP_FILTERS });
		expect(view.narrowed).toBe(true);
		expect(view.stepCount).toBe(2);
		expect(keysOf(view.groups)).toEqual(["package:p1", "pluginType:t1"]);
		expect(shownStepIds(view.groups)).toEqual(["s1", "s2"]);
	});

	it("counts only the matching steps in a group's caption", () => {
		const view = registrationView({ registration, grouping: "table", search: "update credit", filters: NO_STEP_FILTERS });
		expect(keysOf(view.groups)).toEqual(["table:account", "table:account/message:Update"]);
		expect(view.groups.map((group) => group.stepCount)).toEqual([1]);
	});

	it("shows no group when nothing matches", () => {
		const view = registrationView({ registration, grouping: "message", search: "nothing like this", filters: NO_STEP_FILTERS });
		expect(view.groups).toEqual([]);
		expect(view.stepCount).toBe(0);
	});
});

describe("registrationView with filters", () => {
	const mixed = registrationOf({
		packages: [registrationPackage("p1", { name: "Contoso.Plugins" }), registrationPackage("p2", { name: "Fabrikam.Integration", isManaged: true })],
		assemblies: [registrationAssembly("a1", { packageId: "p1" }), registrationAssembly("a2", { packageId: "p2", isManaged: true })],
		pluginTypes: [
			registrationPluginType("t1", { assemblyId: "a1", typeName: "Contoso.Plugins.AuditWriter" }),
			registrationPluginType("t2", { assemblyId: "a1", typeName: "Contoso.Plugins.Unused" }),
			registrationPluginType("t3", { assemblyId: "a2", typeName: "Fabrikam.Integration.SyncOrders", isManaged: true }),
		],
		steps: [
			registrationStep("s1", { pluginTypeId: "t1", message: "Update", table: "account", enabled: false }),
			registrationStep("s2", { pluginTypeId: "t1", message: "Create", table: "account" }),
			registrationStep("s3", { pluginTypeId: "t3", message: "Create", table: "salesorder", isManaged: true }),
			registrationStep("s4", {
				pluginTypeId: "t3",
				message: "Update",
				table: "salesorder",
				isManaged: true,
				enabled: false,
				filteringColumns: ["totalamount"],
			}),
		],
	});

	const viewOf = (grouping: "assembly" | "table" | "message", filters: Partial<typeof NO_STEP_FILTERS>, search = "") =>
		registrationView({ registration: mixed, grouping, search, filters: { ...NO_STEP_FILTERS, ...filters } });

	it("is not narrowed while every filter is off and there is no search", () => {
		const view = viewOf("assembly", {});
		expect(view.narrowed).toBe(false);
		expect(keysOf(view.groups)).toEqual(["package:p1", "pluginType:t1", "pluginType:t2", "package:p2", "pluginType:t3"]);
	});

	it("hides managed steps, and the managed Package and Plug-in Type left with none, in every grouping", () => {
		const byAssembly = viewOf("assembly", { hideManaged: true });
		expect(byAssembly.narrowed).toBe(true);
		expect(keysOf(byAssembly.groups)).toEqual(["package:p1", "pluginType:t1"]);
		expect(keysOf(viewOf("table", { hideManaged: true }).groups)).toEqual([
			"table:account",
			"table:account/message:Create",
			"table:account/message:Update",
		]);
		expect(keysOf(viewOf("message", { hideManaged: true }).groups)).toEqual([
			"message:Create",
			"message:Create/table:account",
			"message:Update",
			"message:Update/table:account",
		]);
		for (const grouping of ["assembly", "table", "message"] as const) {
			expect(shownStepIds(viewOf(grouping, { hideManaged: true }).groups)).toEqual(["s1", "s2"]);
		}
	});

	it("keeps only the disabled steps and counts them in each group", () => {
		const view = viewOf("assembly", { onlyDisabled: true });
		expect(shownStepIds(view.groups)).toEqual(["s1", "s4"]);
		expect(view.stepCount).toBe(2);
		expect(view.groups.map((group) => [group.key, group.stepCount])).toEqual([
			["package:p1", 1],
			["package:p2", 1],
		]);
	});

	it("keeps only the steps with a warning, judged against the whole Registration", () => {
		const view = viewOf("table", { onlyWithWarning: true });
		expect(shownStepIds(view.groups)).toEqual(["s1"]);
		expect(keysOf(view.groups)).toEqual(["table:account", "table:account/message:Update"]);
	});

	it("applies the filters and the search together", () => {
		expect(shownStepIds(viewOf("assembly", { onlyDisabled: true }, "salesorder").groups)).toEqual(["s4"]);
		expect(viewOf("assembly", { hideManaged: true, onlyDisabled: true }, "salesorder").groups).toEqual([]);
	});

	it("opens every group that a filter leaves", () => {
		const { groups, narrowed } = viewOf("assembly", { onlyDisabled: true });
		const keys = expandableKeys(groups, stepsById(mixed));
		expect([...openKeys(keys, expansion({ narrowed }))]).toEqual(["package:p1", "pluginType:t1", "package:p2", "pluginType:t3"]);
	});
});

describe("isNarrowed", () => {
	it("is true for a search or for any filter", () => {
		expect(isNarrowed({ search: " ", filters: NO_STEP_FILTERS })).toBe(false);
		expect(isNarrowed({ search: "a", filters: NO_STEP_FILTERS })).toBe(true);
		expect(isNarrowed({ search: "", filters: { ...NO_STEP_FILTERS, onlyWithWarning: true } })).toBe(true);
	});
});

describe("what can be expanded", () => {
	const { groups } = registrationView({ registration, grouping: "assembly", search: "", filters: NO_STEP_FILTERS });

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
	const { groups } = registrationView({ registration, grouping: "assembly", search: "", filters: NO_STEP_FILTERS });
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
		const searched = registrationView({ registration, grouping: "assembly", search: "credit", filters: NO_STEP_FILTERS });
		const searchedKeys = expandableKeys(searched.groups, steps);
		const state = expansion({ narrowed: true });
		expect([...openKeys(searchedKeys, state)]).toEqual(["package:p1", "pluginType:t1"]);
		expect(isOpen("step:s1", state)).toBe(false);
		expect(isOpen("step:s1", expansion({ narrowed: true, expanded: new Set(["step:s1"]) }))).toBe(true);
	});

	it("keeps a group closed that the user closed during the search", () => {
		const state = expansion({ narrowed: true, closedWhileNarrowed: new Set(["pluginType:t1"]) });
		expect(isOpen("pluginType:t1", state)).toBe(false);
		expect(isOpen("package:p1", state)).toBe(true);
	});
});

describe("isSearching", () => {
	it("ignores white space", () => {
		expect([isSearching(""), isSearching("   "), isSearching(" a ")]).toEqual([false, false, true]);
	});
});

describe("stepReveal", () => {
	const reveal = (stepId: string, parts: Partial<Parameters<typeof stepReveal>[0]> = {}) =>
		stepReveal({ registration, grouping: "assembly", search: "", filters: NO_STEP_FILTERS, stepId, ...parts });

	it("names the groups above the step in each grouping, outermost first", () => {
		expect(reveal("s1")).toEqual({ groupKeys: ["package:p1", "pluginType:t1"], widen: false });
		expect(reveal("s1", { grouping: "table" })).toEqual({ groupKeys: ["table:account", "table:account/message:Update"], widen: false });
		expect(reveal("s3", { grouping: "message" })).toEqual({ groupKeys: ["message:Update", "message:Update/table:contact"], widen: false });
	});

	it("keeps a search or a filter that still shows the step", () => {
		expect(reveal("s1", { search: "credit" })).toEqual({ groupKeys: ["package:p1", "pluginType:t1"], widen: false });
		expect(reveal("s3", { filters: { ...NO_STEP_FILTERS, hideManaged: true } })?.widen).toBe(false);
	});

	it("asks to drop a search or a filter that hides the step", () => {
		expect(reveal("s3", { search: "credit" })).toEqual({ groupKeys: ["package:p1", "pluginType:t2"], widen: true });
		expect(reveal("s1", { filters: { ...NO_STEP_FILTERS, onlyDisabled: true } })?.widen).toBe(true);
	});

	it("is null for a step that is not in the Registration", () => {
		expect(reveal("gone")).toBeNull();
		expect(reveal("gone", { grouping: "table" })).toBeNull();
	});
});

describe("groupReveal", () => {
	const reveal = (kind: "package" | "assembly" | "pluginType", id: string, parts: Partial<Parameters<typeof groupReveal>[0]> = {}) =>
		groupReveal({ registration, search: "", filters: NO_STEP_FILTERS, part: { kind, id }, ...parts });

	it("names the group and the groups above it, always By Assembly", () => {
		expect(reveal("package", "p2")).toEqual({ grouping: "assembly", groupKey: "package:p2", groupKeys: ["package:p2"], widen: false });
		expect(reveal("pluginType", "t3")).toEqual({
			grouping: "assembly",
			groupKey: "pluginType:t3",
			groupKeys: ["package:p1", "pluginType:t3"],
			widen: false,
		});
		expect(reveal("assembly", "a2")?.groupKeys).toEqual(["assembly:a2"]);
	});

	it("asks to drop a search or a filter that hides the group, and keeps one that shows it", () => {
		expect(reveal("package", "p1", { search: "credit" })?.widen).toBe(false);
		expect(reveal("package", "p2", { search: "credit" })?.widen).toBe(true);
		expect(reveal("pluginType", "t2", { search: "credit" })?.widen).toBe(true);
		expect(reveal("package", "p2", { filters: { ...NO_STEP_FILTERS, hideManaged: true } })?.widen).toBe(true);
	});

	it("is null for a part that has no row", () => {
		expect(reveal("package", "gone")).toBeNull();
		expect(reveal("assembly", "a1")).toBeNull();
	});
});
