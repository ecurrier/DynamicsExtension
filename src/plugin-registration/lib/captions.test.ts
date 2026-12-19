import { describe, expect, it } from "vitest";

import { groupRegistration } from "@/shared/lib/pluginRegistration";
import { type RegistrationGroup, STEP_MODE, STEP_STAGE } from "@/shared/types";
import { registrationAssembly, registrationImage, registrationOf, registrationPackage, registrationPluginType, registrationStep } from "@/test/registration";

import {
	groupCaption,
	groupFullName,
	groupIsManaged,
	groupLabel,
	groupTitle,
	imageCaption,
	imageLabel,
	shortTypeName,
	showsExecutionOrder,
	stepCaption,
	stepCountText,
	stepLabel,
	stepStateText,
	stepTitle,
	stepWarningLabel,
	tableNamesFrom,
} from "./captions";

const registration = registrationOf({
	packages: [
		registrationPackage("p1", { name: "Contoso.Plugins", version: "1.4.0" }),
		registrationPackage("p2", { name: "Fabrikam", version: null, isManaged: true }),
	],
	assemblies: [
		registrationAssembly("a1", { packageId: "p1", name: "Contoso.Plugins" }),
		registrationAssembly("a2", { name: "Contoso.Workflows", version: "1.0.0.0" }),
	],
	pluginTypes: [
		registrationPluginType("t1", { assemblyId: "a1", typeName: "Contoso.Plugins.ValidateCreditLimit" }),
		registrationPluginType("t2", { assemblyId: "a1", typeName: "Contoso.Plugins.Unused" }),
		registrationPluginType("t3", { assemblyId: "a2", typeName: "Contoso.Workflows.SendNotification", isWorkflowActivity: true }),
		registrationPluginType("t4", { assemblyId: "a2", typeName: "Contoso.Workflows.Rollup", isManaged: true }),
	],
	steps: [
		registrationStep("s1", { pluginTypeId: "t1", message: "Update", table: "account" }),
		registrationStep("s2", { pluginTypeId: "t1", message: "Create", table: "account" }),
		registrationStep("s3", { pluginTypeId: "t4", message: "contoso_CloseQuarter", table: null }),
	],
});

const find = (groups: RegistrationGroup[], key: string): RegistrationGroup => {
	const all = (list: RegistrationGroup[]): RegistrationGroup[] => list.flatMap((group) => [group, ...all(group.groups)]);
	const group = all(groups).find((candidate) => candidate.key === key);
	if (!group) {
		throw new Error(`No group ${key}`);
	}
	return group;
};

const byAssembly = groupRegistration(registration, "assembly");
const byTable = groupRegistration(registration, "table");
const byMessage = groupRegistration(registration, "message");

const tableNames = tableNamesFrom([
	{ logicalName: "Account", displayName: "Account" },
	{ logicalName: "contact", displayName: "Contact" },
]);

describe("stepCountText", () => {
	it("says no steps, one step, or how many", () => {
		expect([0, 1, 2, 14].map(stepCountText)).toEqual(["no steps", "1 step", "2 steps", "14 steps"]);
	});
});

describe("shortTypeName", () => {
	it("keeps what follows the last dot", () => {
		expect(shortTypeName("Contoso.Plugins.ValidateCreditLimit")).toBe("ValidateCreditLimit");
		expect(shortTypeName("ValidateCreditLimit")).toBe("ValidateCreditLimit");
	});

	it("keeps the whole name when it ends with a dot", () => {
		expect(shortTypeName("Contoso.")).toBe("Contoso.");
	});
});

describe("group rows", () => {
	it("captions a Package with its kind, version and step count", () => {
		const group = find(byAssembly, "package:p1");
		expect(groupTitle(group)).toBe("Contoso.Plugins");
		expect(groupCaption(group)).toBe("Package · 1.4.0 · 2 steps");
		expect(groupIsManaged(group)).toBe(false);
	});

	it("leaves the version out when a Package has none, and marks a managed one", () => {
		const group = find(byAssembly, "package:p2");
		expect(groupCaption(group)).toBe("Package · no steps");
		expect(groupIsManaged(group)).toBe(true);
		expect(groupLabel(group)).toBe("Fabrikam, Package, no steps, Managed");
	});

	it("captions a classic Assembly with its kind, version and step count", () => {
		expect(groupCaption(find(byAssembly, "assembly:a2"))).toBe("Assembly · 1.0.0.0 · 1 step");
	});

	it("shows a Plug-in Type by its short name and keeps the full name for the tooltip", () => {
		const group = find(byAssembly, "pluginType:t1");
		expect(groupTitle(group)).toBe("ValidateCreditLimit");
		expect(groupFullName(group)).toBe("Contoso.Plugins.ValidateCreditLimit");
		expect(groupCaption(group)).toBe("2 steps");
	});

	it("captions a Plug-in Type with no steps as no steps, and a workflow activity as that", () => {
		expect(groupCaption(find(byAssembly, "pluginType:t2"))).toBe("no steps");
		expect(groupCaption(find(byAssembly, "pluginType:t3"))).toBe("Workflow activity");
	});

	it("marks a managed Plug-in Type", () => {
		expect(groupIsManaged(find(byAssembly, "pluginType:t4"))).toBe(true);
	});

	it("captions a Table with its display name and step count once the name is known", () => {
		const group = find(byTable, "table:account");
		expect(groupTitle(group)).toBe("account");
		expect(groupCaption(group)).toBe("2 steps");
		expect(groupCaption(group, tableNames)).toBe("Account · 2 steps");
		expect(groupLabel(group, tableNames)).toBe("account, Account, 2 steps");
	});

	it("leaves out a display name that only repeats the logical name", () => {
		const names = tableNamesFrom([{ logicalName: "account", displayName: "account" }]);
		expect(groupCaption(find(byTable, "table:account"), names)).toBe("2 steps");
	});

	it("names the group of steps that have no Table", () => {
		const group = find(byTable, "table:");
		expect(groupTitle(group)).toBe("No Table");
		expect(groupCaption(group, tableNames)).toBe("1 step");
	});

	it("captions a message with its step count, at either level", () => {
		expect(groupCaption(find(byMessage, "message:Update"))).toBe("1 step");
		expect(groupCaption(find(byTable, "table:account/message:Create"))).toBe("1 step");
		expect(groupIsManaged(find(byMessage, "message:Update"))).toBe(false);
	});
});

describe("step rows", () => {
	const step = registrationStep("s1", {
		pluginTypeName: "Contoso.Plugins.AuditWriter",
		message: "Update",
		table: "account",
		stage: STEP_STAGE.PostOperation,
		mode: STEP_MODE.Asynchronous,
		executionOrder: 2,
	});

	it("shows what triggers the step under By Assembly and its Plug-in Type under the other groupings", () => {
		expect(stepTitle(step, "assembly")).toBe("Update of account");
		expect(stepTitle(step, "table")).toBe("AuditWriter");
		expect(stepTitle(step, "message")).toBe("AuditWriter");
		expect(stepTitle({ ...step, table: null }, "assembly")).toBe("Update of any Table");
	});

	it("shows the execution order only where the steps are in Run Order", () => {
		expect([showsExecutionOrder("assembly"), showsExecutionOrder("table"), showsExecutionOrder("message")]).toEqual([false, true, true]);
	});

	it("captions the stage and execution mode in the platform's words", () => {
		expect(stepCaption(step)).toBe("PostOperation · Asynchronous");
		expect(stepCaption({ stage: STEP_STAGE.PreValidation, mode: STEP_MODE.Synchronous })).toBe("PreValidation · Synchronous");
		expect(stepCaption({ stage: 50, mode: 7 })).toBe("Stage 50 · Execution mode 7");
	});

	it("says whether the step is enabled", () => {
		expect(stepStateText({ enabled: true })).toBe("Enabled");
		expect(stepStateText({ enabled: false })).toBe("Disabled");
	});

	it("reads a whole row as one sentence for a screen reader", () => {
		expect(stepLabel(step, "assembly")).toBe("Update of account, PostOperation, Asynchronous, Enabled");
		expect(stepLabel({ ...step, enabled: false, isManaged: true, images: [registrationImage("i1"), registrationImage("i2")] }, "table")).toBe(
			"AuditWriter, execution order 2, PostOperation, Asynchronous, Managed, Disabled, 2 Images"
		);
		expect(stepLabel({ ...step, images: [registrationImage("i1")] }, "message")).toBe(
			"AuditWriter, execution order 2, PostOperation, Asynchronous, Enabled, 1 Image"
		);
	});

	it("says in the label that a step has a warning, and which", () => {
		expect(stepWarningLabel([])).toBeNull();
		expect(stepLabel(step, "assembly", ["imageWithAllColumns"])).toBe(
			"Update of account, PostOperation, Asynchronous, Warning: An Image carries every Column., Enabled"
		);
		expect(stepLabel({ ...step, isManaged: true }, "table", ["updateWithoutFilteringColumns", "duplicateStep"])).toBe(
			"AuditWriter, execution order 2, PostOperation, Asynchronous, Warning: This Update step has no filtering Columns. It runs on every update of the Table. The same Plug-in Type is registered more than once on this message, Table and stage., Managed, Enabled"
		);
	});
});

describe("Image rows", () => {
	it("lists the Columns of an Image", () => {
		const image = registrationImage("i1", { entityAlias: "PreImage", type: "PreImage", columns: ["name", "creditlimit"] });
		expect(imageCaption(image)).toBe("PreImage · name, creditlimit");
		expect(imageLabel(image)).toBe("Image, PreImage, PreImage, name, creditlimit");
	});

	it("says all columns for an Image with every Column", () => {
		expect(imageCaption(registrationImage("i1", { type: "PostImage", columns: [] }))).toBe("PostImage · all columns");
	});

	it("names both types for an Image of both", () => {
		expect(imageCaption(registrationImage("i1", { type: "Both", columns: ["name"] }))).toBe("PreImage and PostImage · name");
	});
});
