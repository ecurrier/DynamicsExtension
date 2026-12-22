import { describe, expect, it } from "vitest";

import { stepDraftOf } from "@/shared/lib/pluginRegistration";
import { type QueryColumn, STEP_MODE, STEP_STAGE, type StepDraft } from "@/shared/types";
import { registrationAssembly, registrationImage, registrationOf, registrationPluginType, registrationStep } from "@/test/registration";

import { tableNamesFrom } from "./captions";
import {
	CALLING_USER,
	columnOptions,
	draftWarningTexts,
	messageOptions,
	messagePickerValue,
	MODE_OPTIONS,
	modeText,
	moreOptionsCaption,
	moreOptionsSet,
	NO_TABLE_VALUE,
	pluginTypeOptions,
	runAsChoices,
	runAsSystemUser,
	secureConfigurationShownAsSet,
	STAGE_OPTIONS,
	stageText,
	tableFromPicker,
	tableOptions,
	tablePickerValue,
	userToRunAs,
} from "./stepForm";

const step = registrationStep("s1", { name: "Contoso.Plugins.ValidateCredit: Update of account", message: "Update", filteringColumns: ["name"] });

const draftOf = (change: Partial<StepDraft> = {}): StepDraft => ({ ...stepDraftOf(step), ...change });

const column = (logicalName: string, overrides: Partial<QueryColumn> = {}): QueryColumn => ({
	logicalName,
	displayName: logicalName.toUpperCase(),
	attributeType: "String",
	attributeTypeName: "StringType",
	columnType: null,
	attributeOf: null,
	isPrimaryId: false,
	isPrimaryName: false,
	isValidForRead: true,
	dateOnly: false,
	options: [],
	targets: [],
	...overrides,
});

const user = (id: string, fullName: string) => ({ id, fullName, azureAdObjectId: null, domainName: null, isDisabled: false });

describe("the options of the step pickers", () => {
	it("offers each Plug-in Type that is not a workflow activity, by name, with its Assembly", () => {
		const registration = registrationOf({
			assemblies: [registrationAssembly("a1", { name: "Contoso.Plugins" })],
			pluginTypes: [
				registrationPluginType("t2", { typeName: "Contoso.Plugins.Sync" }),
				registrationPluginType("t1", { typeName: "Contoso.Plugins.Audit" }),
				registrationPluginType("t3", { typeName: "Contoso.Plugins.Notify", isWorkflowActivity: true }),
			],
		});
		expect(pluginTypeOptions(registration)).toEqual([
			{ value: "t1", text: "Contoso.Plugins.Audit", secondary: "Contoso.Plugins" },
			{ value: "t2", text: "Contoso.Plugins.Sync", secondary: "Contoso.Plugins" },
		]);
	});

	it("offers every message, marks a Custom API, and keeps to the messages of the Table once that is known", () => {
		const messages = [
			{ id: "m1", name: "Create", isCustomApi: false },
			{ id: "m2", name: "contoso_Score", isCustomApi: true },
		];
		expect(messageOptions(messages, undefined)).toEqual([
			{ value: "m1", text: "Create", secondary: undefined },
			{ value: "m2", text: "contoso_Score", secondary: "Custom API" },
		]);
		expect(messageOptions(messages, [{ id: "m2", name: "contoso_Score", filterId: "f1" }]).map((option) => option.value)).toEqual(["m2"]);
		expect(messageOptions(undefined, undefined)).toEqual([]);
	});

	it("gives the message picker the id, or a value that is in no list for a message that is not offered", () => {
		expect(messagePickerValue({ message: "Update" }, "m1")).toBe("m1");
		expect(messagePickerValue({ message: "Execute" }, null)).toBe("name:Execute");
		expect(messagePickerValue({ message: "Update" }, undefined)).toBe("name:Update");
		expect(messagePickerValue({ message: "" }, undefined)).toBeNull();
	});

	it("offers (none), then the Tables of the message with their display names", () => {
		const tableNames = tableNamesFrom([{ logicalName: "account", displayName: "Account" }]);
		const ofMessage = {
			tables: [
				{ table: "account", filterId: "f1" },
				{ table: "contact", filterId: "f2" },
			],
			allowsNoTable: false,
			noTableFilterId: null,
		};
		expect(tableOptions({ ofMessage, tables: [{ logicalName: "lead" }], tableNames })).toEqual([
			{ value: NO_TABLE_VALUE, text: "(none)" },
			{ value: "account", text: "account", secondary: "Account" },
			{ value: "contact", text: "contact", secondary: undefined },
		]);
	});

	it("offers every Table, by logical name, while no message narrows them", () => {
		const options = tableOptions({ ofMessage: undefined, tables: [{ logicalName: "lead" }, { logicalName: "account" }], tableNames: new Map() });
		expect(options.map((option) => option.value)).toEqual([NO_TABLE_VALUE, "account", "lead"]);
		expect(tableOptions({ ofMessage: undefined, tables: undefined, tableNames: new Map() })).toHaveLength(1);
	});

	it("maps no Table to the picker and back", () => {
		expect(tablePickerValue(null)).toBe(NO_TABLE_VALUE);
		expect(tablePickerValue("account")).toBe("account");
		expect(tableFromPicker(NO_TABLE_VALUE)).toBeNull();
		expect(tableFromPicker("account")).toBe("account");
	});

	it("offers the Columns of the Table by logical name, without the primary key and derived name Columns", () => {
		const columns = [
			column("name"),
			column("accountid", { isPrimaryId: true }),
			column("primarycontactidname", { attributeOf: "primarycontactid" }),
			column("creditlimit"),
		];
		expect(columnOptions(columns, [])).toEqual([
			{ value: "creditlimit", label: "creditlimit", description: "CREDITLIMIT" },
			{ value: "name", label: "name", description: "NAME" },
		]);
	});

	it("keeps a selected Column that the Table's Columns do not hold", () => {
		expect(columnOptions([column("name")], ["name", "new_gone"]).map((option) => option.value)).toEqual(["name", "new_gone"]);
		expect(columnOptions(undefined, ["name"])).toEqual([{ value: "name", label: "name" }]);
	});

	it("offers the three stages and the two execution modes in the platform's words", () => {
		expect(STAGE_OPTIONS.map((option) => [option.value, option.text])).toEqual([
			["10", "PreValidation"],
			["20", "PreOperation"],
			["40", "PostOperation"],
		]);
		expect(MODE_OPTIONS).toEqual([
			{ value: "0", text: "Synchronous", secondary: undefined },
			{ value: "1", text: "Asynchronous", secondary: "PostOperation only" },
		]);
		expect(stageText(STEP_STAGE.PreOperation)).toBe("PreOperation");
		expect(stageText(30)).toBe("Stage 30");
		expect(modeText(STEP_MODE.Asynchronous)).toBe("Asynchronous");
		expect(modeText(7)).toBe("Execution mode 7");
	});
});

describe("the user a step runs as", () => {
	it("has Calling User as the empty choice", () => {
		expect(runAsSystemUser(null)).toBe(CALLING_USER);
		expect(userToRunAs(CALLING_USER)).toBeNull();
		expect(userToRunAs(user("u1", "Jane Doe"))).toEqual({ id: "u1", name: "Jane Doe" });
		expect(runAsSystemUser({ id: "u1", name: null })).toMatchObject({ id: "u1", fullName: "Unknown user" });
	});

	it("lists Calling User first, then the user that is chosen, then what the search found", () => {
		const found = [user("u1", "Jane Doe"), user("u2", "John Doe")];
		expect(runAsChoices(null, found).map((choice) => choice.fullName)).toEqual(["Calling User", "Jane Doe", "John Doe"]);
		expect(runAsChoices({ id: "u2", name: "John Doe" }, found).map((choice) => choice.fullName)).toEqual(["Calling User", "John Doe", "Jane Doe"]);
		expect(runAsChoices({ id: "u9", name: "Integration Service" }, []).map((choice) => choice.fullName)).toEqual(["Calling User", "Integration Service"]);
	});
});

describe("More options", () => {
	it("says the fields are optional, and how many are set", () => {
		expect(moreOptionsCaption(0)).toBe("(optional)");
		expect(moreOptionsCaption(3)).toBe("(optional) · 3 set");
	});

	it("counts a typed name, a user, a description, each configuration, and the delete setting of an asynchronous step", () => {
		expect(moreOptionsSet({ draft: draftOf(), secureConfigurationSet: false })).toBe(0);
		const full = draftOf({
			name: "Check credit",
			runAsUser: { id: "u1", name: "Jane Doe" },
			description: "Checks the credit limit.",
			mode: STEP_MODE.Asynchronous,
			asyncAutoDelete: true,
			unsecureConfiguration: "{}",
		});
		expect(moreOptionsSet({ draft: full, secureConfigurationSet: true })).toBe(6);
		expect(moreOptionsSet({ draft: { ...full, mode: STEP_MODE.Synchronous }, secureConfigurationSet: false })).toBe(4);
	});

	it("shows a secure configuration as set from what was read and what the draft asks for", () => {
		const unchanged = draftOf();
		const typed = draftOf({ secureConfiguration: { kind: "replace", value: "secret" } });
		const emptied = draftOf({ secureConfiguration: { kind: "replace", value: "" } });
		const cleared = draftOf({ secureConfiguration: { kind: "clear" } });
		expect(secureConfigurationShownAsSet({ state: "loading" }, unchanged, true)).toBe(true);
		expect(secureConfigurationShownAsSet({ state: "failed", message: "no" }, unchanged, false)).toBe(false);
		expect(secureConfigurationShownAsSet({ state: "none" }, unchanged, true)).toBe(false);
		expect(secureConfigurationShownAsSet({ state: "none" }, typed, false)).toBe(true);
		expect(secureConfigurationShownAsSet({ state: "readable", id: "c1", value: "old" }, emptied, true)).toBe(false);
		expect(secureConfigurationShownAsSet({ state: "unreadable", id: "c1" }, emptied, true)).toBe(true);
		expect(secureConfigurationShownAsSet({ state: "unreadable", id: "c1" }, cleared, true)).toBe(false);
	});
});

describe("draftWarningTexts", () => {
	const registration = registrationOf({ steps: [step, registrationStep("s2", { message: "Update", stage: STEP_STAGE.PostOperation })] });

	it("is empty for a step with filtering Columns, and warns as soon as the draft has none", () => {
		expect(draftWarningTexts({ stepId: "s1", draft: draftOf(), registration })).toEqual([]);
		expect(draftWarningTexts({ stepId: "s1", draft: draftOf({ filteringColumns: [] }), registration })).toEqual([
			"This Update step has no filtering Columns. It runs on every update of the Table.",
		]);
	});

	it("warns of an Image with every Column and of a second registration, and does not count the step as its own duplicate", () => {
		const draft = draftOf({ stage: STEP_STAGE.PostOperation, images: [registrationImage("i1", { columns: [] })] });
		expect(draftWarningTexts({ stepId: "s1", draft, registration })).toEqual([
			"An Image carries every Column.",
			"The same Plug-in Type is registered more than once on this message, Table and stage.",
		]);
		expect(draftWarningTexts({ stepId: null, draft: draftOf(), registration })).toEqual([
			"The same Plug-in Type is registered more than once on this message, Table and stage.",
		]);
	});
});
