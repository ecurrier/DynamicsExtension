import { describe, expect, it } from "vitest";

import { type Registration, type RegistrationGroup, STEP_MODE, STEP_STAGE } from "@/shared/types";
import { registrationAssembly, registrationOf, registrationPackage, registrationPluginType, registrationStep } from "@/test/registration";

import { groupRegistration, groupStepIds } from "./groups";

const { PreValidation, PreOperation, PostOperation } = STEP_STAGE;

const registration: Registration = registrationOf({
	packages: [
		registrationPackage("p2", { name: "Fabrikam.Connector", isManaged: true }),
		registrationPackage("p1", { name: "Contoso.Plugins" }),
		registrationPackage("p3", { name: "Northwind.Empty" }),
	],
	assemblies: [
		registrationAssembly("a1", { packageId: "p1", name: "Contoso.Plugins" }),
		registrationAssembly("a2", { name: "Contoso.Legacy" }),
		registrationAssembly("a3", { packageId: "p2", name: "Fabrikam.Core" }),
		registrationAssembly("a4", { packageId: "p2", name: "Fabrikam.Connector.Plugins" }),
	],
	pluginTypes: [
		registrationPluginType("t1", { assemblyId: "a1", typeName: "Contoso.Plugins.ValidateCredit" }),
		registrationPluginType("t2", { assemblyId: "a1", typeName: "Contoso.Plugins.AuditWriter" }),
		registrationPluginType("t3", { assemblyId: "a2", typeName: "Contoso.Legacy.OpportunityRollup" }),
		registrationPluginType("t4", { assemblyId: "a2", typeName: "Contoso.Legacy.SendReminder", isWorkflowActivity: true }),
		registrationPluginType("t5", { assemblyId: "a4", typeName: "Fabrikam.Connector.Plugins.AccountSync" }),
		registrationPluginType("t6", { assemblyId: "a3", typeName: "Fabrikam.Core.Logger" }),
	],
	steps: [
		registrationStep("s1", { pluginTypeId: "t1", message: "Update", table: "account", stage: PreOperation }),
		registrationStep("s2", { pluginTypeId: "t1", message: "Create", table: "account", stage: PreValidation }),
		registrationStep("s3", { pluginTypeId: "t1", message: "Update", table: "account", stage: PostOperation, mode: STEP_MODE.Asynchronous }),
		registrationStep("s4", { pluginTypeId: "t5", message: "Update", table: "account", stage: PostOperation, executionOrder: 2 }),
		registrationStep("s5", { pluginTypeId: "t5", message: "Update", table: "account", stage: PostOperation, executionOrder: 1 }),
		registrationStep("s6", { pluginTypeId: "t3", message: "Win", table: "opportunity", stage: PostOperation }),
		registrationStep("s7", { pluginTypeId: "t3", message: "contoso_CloseQuarter", table: null, stage: PostOperation }),
		registrationStep("s8", { pluginTypeId: "t5", message: "Update", table: "account", stage: PreValidation, executionOrder: 5 }),
		registrationStep("s9", { pluginTypeId: "t6", message: "Update", table: "contact", stage: PreOperation }),
	],
});

const ALL_STEP_IDS = registration.steps.map((step) => step.id).sort();

const groupAt = (groups: RegistrationGroup[], ...keys: string[]): RegistrationGroup => {
	const [key, ...rest] = keys;
	const group = groups.find((candidate) => candidate.key === key);
	if (!group) {
		throw new Error(`No group ${String(key)}`);
	}
	return rest.length === 0 ? group : groupAt(group.groups, ...rest);
};

const keysOf = (groups: RegistrationGroup[]): string[] => groups.map((group) => group.key);

const everyGroup = (groups: RegistrationGroup[]): RegistrationGroup[] => groups.flatMap((group) => [group, ...everyGroup(group.groups)]);

const typeNamesOf = (groups: RegistrationGroup[]): string[] =>
	groups.map((group) => {
		if (group.kind !== "pluginType") {
			throw new Error(`Expected a Plug-in Type, found ${group.kind}`);
		}
		return group.pluginType.typeName;
	});

describe("groupRegistration by Assembly", () => {
	const groups = groupRegistration(registration, "assembly");

	it("puts classic Assemblies at the top level beside Packages, by name", () => {
		expect(keysOf(groups)).toEqual(["assembly:a2", "package:p1", "package:p2", "package:p3"]);
		expect(groups.map((group) => group.kind)).toEqual(["assembly", "package", "package", "package"]);
	});

	it("lists the Plug-in Types of a single-Assembly Package directly beneath it", () => {
		const contoso = groupAt(groups, "package:p1");
		expect(contoso.groups.map((group) => group.kind)).toEqual(["pluginType", "pluginType"]);
		expect(typeNamesOf(contoso.groups)).toEqual(["Contoso.Plugins.AuditWriter", "Contoso.Plugins.ValidateCredit"]);
		expect(keysOf(contoso.groups)).toEqual(["pluginType:t2", "pluginType:t1"]);
	});

	it("keeps the Assembly level in a Package with more than one Assembly", () => {
		const fabrikam = groupAt(groups, "package:p2");
		expect(keysOf(fabrikam.groups)).toEqual(["assembly:a4", "assembly:a3"]);
		expect(fabrikam.groups.map((group) => group.kind)).toEqual(["assembly", "assembly"]);
		expect(typeNamesOf(groupAt(groups, "package:p2", "assembly:a4").groups)).toEqual(["Fabrikam.Connector.Plugins.AccountSync"]);
		expect(typeNamesOf(groupAt(groups, "package:p2", "assembly:a3").groups)).toEqual(["Fabrikam.Core.Logger"]);
	});

	it("lists the Plug-in Types of a classic Assembly beneath it, workflow activities included", () => {
		const legacy = groupAt(groups, "assembly:a2");
		expect(typeNamesOf(legacy.groups)).toEqual(["Contoso.Legacy.OpportunityRollup", "Contoso.Legacy.SendReminder"]);
		expect(groupAt(groups, "assembly:a2", "pluginType:t4").stepCount).toBe(0);
	});

	it("shows a Package with no Assembly and a Plug-in Type with no steps", () => {
		expect(groupAt(groups, "package:p3")).toMatchObject({ stepCount: 0, groups: [], stepIds: [] });
		expect(groupAt(groups, "package:p1", "pluginType:t2")).toMatchObject({ stepCount: 0, groups: [], stepIds: [] });
	});

	it("carries the Package, Assembly or Plug-in Type on its group", () => {
		const contoso = groupAt(groups, "package:p1");
		const legacy = groupAt(groups, "assembly:a2");
		const reminder = groupAt(groups, "assembly:a2", "pluginType:t4");
		expect(contoso.kind === "package" && contoso.package).toBe(registration.packages[1]);
		expect(legacy.kind === "assembly" && legacy.assembly).toBe(registration.assemblies[1]);
		expect(reminder.kind === "pluginType" && reminder.pluginType.isWorkflowActivity).toBe(true);
	});

	it("holds step ids on the Plug-in Type only, by message, then Table, then Run Order", () => {
		expect(groupAt(groups, "package:p1").stepIds).toEqual([]);
		expect(groupAt(groups, "package:p1", "pluginType:t1").stepIds).toEqual(["s2", "s1", "s3"]);
		expect(groupAt(groups, "package:p2", "assembly:a4", "pluginType:t5").stepIds).toEqual(["s8", "s5", "s4"]);
		expect(groupAt(groups, "assembly:a2", "pluginType:t3").stepIds).toEqual(["s7", "s6"]);
	});

	it("counts the steps beneath every group", () => {
		expect(groupAt(groups, "package:p1").stepCount).toBe(3);
		expect(groupAt(groups, "package:p2").stepCount).toBe(4);
		expect(groupAt(groups, "package:p2", "assembly:a4").stepCount).toBe(3);
		expect(groupAt(groups, "package:p2", "assembly:a3").stepCount).toBe(1);
		expect(groupAt(groups, "assembly:a2").stepCount).toBe(2);
		expect(groupAt(groups, "assembly:a2", "pluginType:t3").stepCount).toBe(2);
	});

	it("puts an Assembly whose Package is not in the Registration at the top level", () => {
		const orphaned = registrationOf({ assemblies: [registrationAssembly("a9", { packageId: "gone" })] });
		expect(keysOf(groupRegistration(orphaned, "assembly"))).toEqual(["assembly:a9"]);
	});
});

describe("groupRegistration by Table", () => {
	const groups = groupRegistration(registration, "table");

	it("groups by Table, with steps on no Table last", () => {
		expect(keysOf(groups)).toEqual(["table:account", "table:contact", "table:opportunity", "table:"]);
		expect(groups.map((group) => (group.kind === "table" ? group.table : group.kind))).toEqual(["account", "contact", "opportunity", null]);
	});

	it("groups each Table by message", () => {
		const account = groupAt(groups, "table:account");
		expect(keysOf(account.groups)).toEqual(["table:account/message:Create", "table:account/message:Update"]);
		expect(account.groups.map((group) => (group.kind === "message" ? group.message : group.kind))).toEqual(["Create", "Update"]);
		expect(keysOf(groupAt(groups, "table:").groups)).toEqual(["table:/message:contoso_CloseQuarter"]);
	});

	it("lists the steps of one message on one Table in Run Order", () => {
		expect(groupAt(groups, "table:account", "table:account/message:Update").stepIds).toEqual(["s8", "s1", "s5", "s4", "s3"]);
		expect(groupAt(groups, "table:account", "table:account/message:Create").stepIds).toEqual(["s2"]);
		expect(groupAt(groups, "table:account").stepIds).toEqual([]);
	});

	it("counts the steps beneath every group", () => {
		expect(groups.map((group) => group.stepCount)).toEqual([6, 1, 1, 1]);
		expect(groupAt(groups, "table:account", "table:account/message:Update").stepCount).toBe(5);
	});
});

describe("groupRegistration by message", () => {
	const groups = groupRegistration(registration, "message");

	it("groups by message", () => {
		expect(keysOf(groups)).toEqual(["message:contoso_CloseQuarter", "message:Create", "message:Update", "message:Win"]);
		expect(groups.map((group) => group.kind)).toEqual(["message", "message", "message", "message"]);
	});

	it("groups each message by Table", () => {
		const update = groupAt(groups, "message:Update");
		expect(keysOf(update.groups)).toEqual(["message:Update/table:account", "message:Update/table:contact"]);
		expect(update.groups.map((group) => group.kind)).toEqual(["table", "table"]);
		expect(keysOf(groupAt(groups, "message:contoso_CloseQuarter").groups)).toEqual(["message:contoso_CloseQuarter/table:"]);
	});

	it("lists the steps of one message on one Table in Run Order", () => {
		expect(groupAt(groups, "message:Update", "message:Update/table:account").stepIds).toEqual(["s8", "s1", "s5", "s4", "s3"]);
		expect(groupAt(groups, "message:Update", "message:Update/table:contact").stepIds).toEqual(["s9"]);
	});

	it("counts the steps beneath every group", () => {
		expect(groups.map((group) => group.stepCount)).toEqual([1, 1, 6, 1]);
	});
});

describe("groupRegistration", () => {
	it.each(["assembly", "table", "message"] as const)("shows every step once under the %s grouping", (grouping) => {
		const stepIds = groupRegistration(registration, grouping).flatMap(groupStepIds);
		expect([...stepIds].sort()).toEqual(ALL_STEP_IDS);
	});

	it.each(["assembly", "table", "message"] as const)("gives every group a unique key and its own step count under the %s grouping", (grouping) => {
		const groups = everyGroup(groupRegistration(registration, grouping));
		expect(new Set(keysOf(groups)).size).toBe(groups.length);
		for (const group of groups) {
			expect(group.stepCount).toBe(groupStepIds(group).length);
		}
	});

	it.each(["assembly", "table", "message"] as const)("leaves out a step whose Plug-in Type is not in the Registration under the %s grouping", (grouping) => {
		const withStray = { ...registration, steps: [...registration.steps, registrationStep("stray", { pluginTypeId: "gone" })] };
		expect(groupRegistration(withStray, grouping).flatMap(groupStepIds)).not.toContain("stray");
	});

	it("groups only the steps it is given, so a narrowed Registration gives narrowed counts", () => {
		const narrowed = { ...registration, steps: registration.steps.filter((step) => step.table === "contact") };
		expect(groupRegistration(narrowed, "table").map((group) => [group.key, group.stepCount])).toEqual([["table:contact", 1]]);
		expect(groupAt(groupRegistration(narrowed, "assembly"), "package:p1").stepCount).toBe(0);
		expect(groupAt(groupRegistration(narrowed, "assembly"), "package:p2").stepCount).toBe(1);
	});

	it("returns nothing for an empty Registration", () => {
		expect(groupRegistration(registrationOf(), "assembly")).toEqual([]);
		expect(groupRegistration(registrationOf(), "table")).toEqual([]);
		expect(groupRegistration(registrationOf(), "message")).toEqual([]);
	});
});

describe("groupStepIds", () => {
	it("collects the step ids beneath a group at any depth", () => {
		const fabrikam = groupAt(groupRegistration(registration, "assembly"), "package:p2");
		expect(groupStepIds(fabrikam)).toEqual(["s8", "s5", "s4", "s9"]);
	});
});
