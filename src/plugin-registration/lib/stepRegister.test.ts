import { describe, expect, it } from "vitest";

import { groupRegistration } from "@/shared/lib/pluginRegistration";
import { type RegistrationGroup } from "@/shared/types";
import { registrationAssembly, registrationOf, registrationPackage, registrationPluginType, registrationStep } from "@/test/registration";

import { addStepLabel, firstEmptyStepField, groupStepSeed } from "./stepRegister";

const registration = registrationOf({
	packages: [registrationPackage("p1", { name: "Contoso.Plugins" })],
	assemblies: [registrationAssembly("a1", { packageId: "p1", name: "Contoso.Plugins" }), registrationAssembly("a2", { name: "Contoso.Workflows" })],
	pluginTypes: [
		registrationPluginType("t1", { assemblyId: "a1", typeName: "Contoso.Plugins.ValidateCreditLimit" }),
		registrationPluginType("t2", { assemblyId: "a2", typeName: "Contoso.Workflows.SendNotification", isWorkflowActivity: true }),
		registrationPluginType("t3", { assemblyId: "a2", typeName: "Fabrikam.SyncOrders", isManaged: true }),
	],
	steps: [
		registrationStep("s1", { pluginTypeId: "t1", message: "Update", table: "account" }),
		registrationStep("s2", { pluginTypeId: "t1", message: "PublishAll", table: null }),
	],
});

interface Placed {
	group: RegistrationGroup;
	parent: RegistrationGroup | null;
}

const placed = (groups: readonly RegistrationGroup[], parent: RegistrationGroup | null = null): Placed[] =>
	groups.flatMap((group) => [{ group, parent }, ...placed(group.groups, group)]);

const seeds = (grouping: "assembly" | "table" | "message") =>
	Object.fromEntries(placed(groupRegistration(registration, grouping)).map(({ group, parent }) => [group.key, groupStepSeed(group, parent)]));

describe("groupStepSeed", () => {
	it("offers a step on each Plug-in Type, managed or not, and never on a workflow activity, a Package or an Assembly", () => {
		expect(seeds("assembly")).toEqual({
			"package:p1": null,
			"pluginType:t1": { pluginTypeId: "t1" },
			"assembly:a2": null,
			"pluginType:t2": null,
			"pluginType:t3": { pluginTypeId: "t3" },
		});
	});

	it("offers a step on a message under a Table, with both filled in, and not on the Table", () => {
		expect(seeds("table")).toEqual({
			"table:account": null,
			"table:account/message:Update": { message: "Update", table: "account" },
			"table:": null,
			"table:/message:PublishAll": { message: "PublishAll", table: null },
		});
	});

	it("offers a step on a Table under a message, with both filled in, and not on the message", () => {
		expect(seeds("message")).toEqual({
			"message:PublishAll": null,
			"message:PublishAll/table:": { message: "PublishAll", table: null },
			"message:Update": null,
			"message:Update/table:account": { message: "Update", table: "account" },
		});
	});
});

describe("addStepLabel", () => {
	it("names what the step is registered for", () => {
		const labels = (grouping: "assembly" | "table") =>
			placed(groupRegistration(registration, grouping)).flatMap(({ group, parent }) => {
				const seed = groupStepSeed(group, parent);
				return seed ? [addStepLabel(group, seed)] : [];
			});
		expect(labels("assembly")).toEqual(["Register a step for ValidateCreditLimit", "Register a step for SyncOrders"]);
		expect(labels("table")).toEqual(["Register a step on Update of account", "Register a step on PublishAll of any Table"]);
	});
});

describe("firstEmptyStepField", () => {
	it("is the Plug-in Type, then the message, then nothing", () => {
		expect(firstEmptyStepField({ pluginTypeId: "", message: "" })).toBe("Plug-in Type");
		expect(firstEmptyStepField({ pluginTypeId: "", message: "Update" })).toBe("Plug-in Type");
		expect(firstEmptyStepField({ pluginTypeId: "t1", message: "" })).toBe("Message");
		expect(firstEmptyStepField({ pluginTypeId: "t1", message: "Update" })).toBeNull();
	});
});
