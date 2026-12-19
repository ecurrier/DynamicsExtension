import { describe, expect, it } from "vitest";

import { type MessageTables, STEP_MODE, STEP_STAGE, type StepDraft } from "@/shared/types";
import { registrationImage, registrationStep } from "@/test/registration";

import {
	applyStepDraftChange,
	hasStepChanges,
	hasStepDraftProblems,
	holdsTableColumns,
	rebaseStepDraft,
	showsFilteringColumns,
	type StepBinding,
	stepBinding,
	stepChanges,
	stepDraftOf,
	stepDraftProblems,
	stepFromDraft,
	stepMessageId,
	stepNameToSave,
	toExecutionOrder,
	withStepMessage,
	withStepMode,
	withStepPluginType,
	withStepStage,
	withStepTable,
	withTableColumns,
} from "./stepDraft";

const UPDATE = "11111111-1111-4111-8111-111111111111";
const CREATE = "22222222-2222-4222-8222-222222222222";
const FILTER_ACCOUNT = "33333333-3333-4333-8333-333333333333";
const FILTER_CONTACT = "44444444-4444-4444-8444-444444444444";
const FILTER_NONE = "55555555-5555-4555-8555-555555555555";
const USER = "66666666-6666-4666-8666-666666666666";

const UNCHANGED: StepBinding = { state: "unchanged" };

const original = registrationStep("s1", {
	name: "Contoso.Plugins.ValidateCredit: Update of account",
	message: "Update",
	table: "account",
	filteringColumns: ["creditlimit", "name"],
	description: "Checks the credit limit.",
	unsecureConfiguration: '{"limit":10}',
	images: [registrationImage("i1")],
});

const draftOf = (change: Partial<StepDraft> = {}): StepDraft => ({ ...stepDraftOf(original), ...change });

const changesOf = (change: Partial<StepDraft>, binding: StepBinding = UNCHANGED) => stepChanges({ original, draft: draftOf(change), binding });

const tables: MessageTables = {
	tables: [
		{ table: "account", filterId: FILTER_ACCOUNT },
		{ table: "contact", filterId: FILTER_CONTACT },
	],
	allowsNoTable: false,
	noTableFilterId: null,
};

describe("stepDraftOf", () => {
	it("copies the step, with empty text for what is not set and no typed name while the stored name is derived", () => {
		expect(stepDraftOf(registrationStep("s2", { name: "Contoso.Plugins.ValidateCredit: Create of account" }))).toEqual({
			pluginTypeId: "t1",
			pluginTypeName: "Contoso.Plugins.ValidateCredit",
			message: "Create",
			messageId: null,
			table: "account",
			stage: STEP_STAGE.PreOperation,
			mode: STEP_MODE.Synchronous,
			executionOrder: 1,
			filteringColumns: [],
			images: [],
			name: "",
			runAsUser: null,
			description: "",
			asyncAutoDelete: false,
			unsecureConfiguration: "",
			secureConfiguration: { kind: "unchanged" },
		});
	});

	it("keeps a typed name", () => {
		expect(stepDraftOf(registrationStep("s2", { name: "Check credit" })).name).toBe("Check credit");
	});

	it("gives a draft with no change to save", () => {
		expect(changesOf({})).toEqual({});
		expect(hasStepChanges(changesOf({}))).toBe(false);
	});
});

describe("applyStepDraftChange", () => {
	it("applies a patch, or what a function makes of the current draft", () => {
		const draft = draftOf();
		expect(applyStepDraftChange(draft, { stage: STEP_STAGE.PostOperation }).stage).toBe(STEP_STAGE.PostOperation);
		expect(applyStepDraftChange(draft, (current) => ({ executionOrder: (current.executionOrder ?? 0) + 1 })).executionOrder).toBe(2);
	});
});

describe("the changes a field brings with it", () => {
	it("takes the Plug-in Type by id and name", () => {
		expect(withStepPluginType({ id: "t2", typeName: "Contoso.Plugins.Audit" })).toEqual({ pluginTypeId: "t2", pluginTypeName: "Contoso.Plugins.Audit" });
	});

	it("keeps the filtering Columns for a message that takes them and clears them for one that does not", () => {
		expect(withStepMessage({ id: UPDATE, name: "UpdateMultiple" })).toEqual({ message: "UpdateMultiple", messageId: UPDATE });
		expect(withStepMessage({ id: CREATE, name: "Create" })).toEqual({ message: "Create", messageId: CREATE, filteringColumns: [] });
	});

	it("clears the filtering Columns when the Table becomes none", () => {
		expect(withStepTable("contact")).toEqual({ table: "contact" });
		expect(withStepTable(null)).toEqual({ table: null, filteringColumns: [] });
	});

	it("drops the filtering Columns the new Table does not have, once its Columns are known", () => {
		const moved = draftOf({ table: "contact" });
		expect(withTableColumns("contact", ["name", "emailaddress1"])(moved)).toEqual({ filteringColumns: ["name"] });
		expect(withTableColumns("contact", ["name", "creditlimit"])(moved)).toEqual({});
		expect(withTableColumns("opportunity", [])(moved)).toEqual({});
	});

	it("drops the Columns of an Image the new Table does not have, and says when the draft holds Columns of a Table", () => {
		const moved = draftOf({
			table: "contact",
			images: [registrationImage("i1", { columns: ["name", "creditlimit"] }), registrationImage("i2", { columns: [] })],
		});
		expect(withTableColumns("contact", ["name", "emailaddress1"])(moved)).toEqual({
			filteringColumns: ["name"],
			images: [registrationImage("i1", { columns: ["name"] }), registrationImage("i2", { columns: [] })],
		});
		expect(withTableColumns("contact", ["creditlimit", "name"])(moved)).toEqual({});
		expect(holdsTableColumns(moved)).toBe(true);
		expect(holdsTableColumns(draftOf({ filteringColumns: [] }))).toBe(true);
		expect(holdsTableColumns(draftOf({ filteringColumns: [], images: [registrationImage("i2", { columns: [] })] }))).toBe(false);
	});

	it("moves the stage to PostOperation when Asynchronous is chosen", () => {
		const draft = draftOf({ stage: STEP_STAGE.PreOperation, mode: STEP_MODE.Synchronous });
		expect(withStepMode(draft, STEP_MODE.Asynchronous)).toEqual({ mode: STEP_MODE.Asynchronous, stage: STEP_STAGE.PostOperation });
		expect(withStepMode(draft, STEP_MODE.Synchronous)).toEqual({ mode: STEP_MODE.Synchronous });
	});

	it("makes an asynchronous step synchronous when the stage leaves PostOperation", () => {
		const draft = draftOf({ stage: STEP_STAGE.PostOperation, mode: STEP_MODE.Asynchronous });
		expect(withStepStage(draft, STEP_STAGE.PreValidation)).toEqual({ stage: STEP_STAGE.PreValidation, mode: STEP_MODE.Synchronous });
		expect(withStepStage(draft, STEP_STAGE.PostOperation)).toEqual({ stage: STEP_STAGE.PostOperation });
		expect(withStepStage(draftOf(), STEP_STAGE.PreValidation)).toEqual({ stage: STEP_STAGE.PreValidation });
	});

	it("shows the filtering Columns for Update and UpdateMultiple, and for any step that has some", () => {
		expect(showsFilteringColumns({ message: "Update", filteringColumns: [] })).toBe(true);
		expect(showsFilteringColumns({ message: "UpdateMultiple", filteringColumns: [] })).toBe(true);
		expect(showsFilteringColumns({ message: "Create", filteringColumns: [] })).toBe(false);
		expect(showsFilteringColumns({ message: "Assign", filteringColumns: ["ownerid"] })).toBe(true);
	});

	it("reads the execution order as a whole number from 1", () => {
		expect(toExecutionOrder("12")).toBe(12);
		expect(toExecutionOrder(" 3 ")).toBe(3);
		expect(toExecutionOrder("")).toBeNull();
		expect(toExecutionOrder("0")).toBeNull();
		expect(toExecutionOrder("1.5")).toBeNull();
		expect(toExecutionOrder("-2")).toBeNull();
		expect(toExecutionOrder("2147483648")).toBeNull();
	});
});

describe("stepMessageId", () => {
	const messages = [
		{ id: CREATE, name: "Create", isCustomApi: false },
		{ id: UPDATE, name: "Update", isCustomApi: false },
	];

	it("uses the id the draft holds, then the message of that name", () => {
		expect(stepMessageId({ message: "Update", messageId: CREATE }, messages)).toBe(CREATE);
		expect(stepMessageId({ message: "Update", messageId: null }, messages)).toBe(UPDATE);
	});

	it("is undefined while the messages are not read and null when the message is not offered", () => {
		expect(stepMessageId({ message: "Update", messageId: null }, undefined)).toBeUndefined();
		expect(stepMessageId({ message: "Execute", messageId: null }, messages)).toBeNull();
	});
});

describe("stepBinding", () => {
	const known = { messageId: UPDATE, tables };
	const bind = (
		draft: { message: string; table: string | null },
		resolved: { messageId: string | null | undefined; tables: MessageTables | undefined } = known
	) => stepBinding({ original, draft, ...resolved });

	it("is unchanged while the message and the Table are the step's own, whatever is known", () => {
		expect(bind({ message: "Update", table: "account" }, { messageId: null, tables: undefined })).toEqual({ state: "unchanged" });
	});

	it("resolves another Table to its filter", () => {
		expect(bind({ message: "Update", table: "contact" })).toEqual({ state: "resolved", messageId: UPDATE, filterId: FILTER_CONTACT });
	});

	it("waits for the messages and for the Tables of the message", () => {
		expect(bind({ message: "Create", table: "account" }, { messageId: undefined, tables })).toEqual({ state: "pending" });
		expect(bind({ message: "Create", table: "account" }, { messageId: CREATE, tables: undefined })).toEqual({ state: "pending" });
	});

	it("resolves no Table to the filter with no Table, or to no filter, when the message allows that", () => {
		const withFilter = { tables: [], allowsNoTable: true, noTableFilterId: FILTER_NONE };
		const withoutFilter = { tables: [], allowsNoTable: true, noTableFilterId: null };
		expect(bind({ message: "PublishAll", table: null }, { messageId: CREATE, tables: withFilter })).toEqual({
			state: "resolved",
			messageId: CREATE,
			filterId: FILTER_NONE,
		});
		expect(bind({ message: "contoso_Notify", table: null }, { messageId: CREATE, tables: withoutFilter })).toEqual({
			state: "resolved",
			messageId: CREATE,
			filterId: null,
		});
	});

	it("says what is wrong when the message needs a Table, does not have that Table, or is not offered", () => {
		expect(bind({ message: "Update", table: null })).toEqual({ state: "unavailable", problem: "The message Update needs a Primary table." });
		expect(bind({ message: "Update", table: "lead" })).toEqual({
			state: "unavailable",
			problem: "The message Update is not available for the Table lead.",
		});
		expect(bind({ message: "Execute", table: "account" }, { messageId: null, tables: undefined })).toEqual({
			state: "unavailable",
			problem: "The message Execute does not allow custom steps.",
		});
	});
});

describe("stepChanges", () => {
	it("holds only the stage when only the stage changed", () => {
		expect(changesOf({ stage: STEP_STAGE.PostOperation })).toEqual({ stage: STEP_STAGE.PostOperation });
	});

	it("holds each column that changed", () => {
		expect(
			changesOf({
				mode: STEP_MODE.Asynchronous,
				executionOrder: 5,
				filteringColumns: ["name"],
				description: "",
				asyncAutoDelete: true,
				unsecureConfiguration: "",
				runAsUser: { id: USER, name: "Integration Service" },
			})
		).toEqual({
			mode: STEP_MODE.Asynchronous,
			executionOrder: 5,
			filteringColumns: ["name"],
			description: null,
			asyncAutoDelete: true,
			unsecureConfiguration: null,
			runAsUserId: USER,
		});
	});

	it("clears the user for Calling User", () => {
		const runAs = registrationStep("s3", { name: "Contoso.Plugins.ValidateCredit: Create of account", runAsUser: { id: USER, name: null } });
		expect(stepChanges({ original: runAs, draft: { ...stepDraftOf(runAs), runAsUser: null }, binding: UNCHANGED })).toEqual({ runAsUserId: null });
	});

	it("leaves out an execution order that is not a number", () => {
		expect(changesOf({ executionOrder: null })).toEqual({});
	});

	it("binds the filter alone when only the Table changed, and renames a step whose name is derived", () => {
		expect(changesOf({ table: "contact" }, { state: "resolved", messageId: UPDATE, filterId: FILTER_CONTACT })).toEqual({
			name: "Contoso.Plugins.ValidateCredit: Update of contact",
			filterId: FILTER_CONTACT,
		});
	});

	it("binds the message and the filter when the message changed, and removes the filter when there is none", () => {
		expect(
			changesOf({ message: "Create", messageId: CREATE, filteringColumns: [] }, { state: "resolved", messageId: CREATE, filterId: FILTER_ACCOUNT })
		).toEqual({
			name: "Contoso.Plugins.ValidateCredit: Create of account",
			messageId: CREATE,
			filterId: FILTER_ACCOUNT,
			filteringColumns: [],
		});
		expect(
			changesOf({ message: "PublishAll", messageId: CREATE, table: null, filteringColumns: [] }, { state: "resolved", messageId: CREATE, filterId: null })
		).toMatchObject({ name: "Contoso.Plugins.ValidateCredit: PublishAll of any Entity", messageId: CREATE, filterId: null });
	});

	it("leaves the message and the filter out until they are resolved", () => {
		expect(changesOf({ table: "contact" }, { state: "pending" })).toEqual({ name: "Contoso.Plugins.ValidateCredit: Update of contact" });
	});

	it("takes the Plug-in Type and the derived name that follows it", () => {
		expect(changesOf({ pluginTypeId: "t2", pluginTypeName: "Contoso.Plugins.Audit" })).toEqual({
			pluginTypeId: "t2",
			name: "Contoso.Plugins.Audit: Update of account",
		});
	});

	it("sends a typed name as typed and keeps it when the message changes later", () => {
		expect(changesOf({ name: "Check credit " })).toEqual({ name: "Check credit " });
		const typed = registrationStep("s4", { name: "Check credit", message: "Update" });
		const moved = { ...stepDraftOf(typed), table: "contact" };
		expect(stepChanges({ original: typed, draft: moved, binding: { state: "resolved", messageId: UPDATE, filterId: FILTER_CONTACT } })).toEqual({
			filterId: FILTER_CONTACT,
		});
	});

	it("goes back to the derived name when the typed name is removed", () => {
		const typed = registrationStep("s4", { name: "Check credit", message: "Update" });
		expect(stepChanges({ original: typed, draft: { ...stepDraftOf(typed), name: "  " }, binding: UNCHANGED })).toEqual({
			name: "Contoso.Plugins.ValidateCredit: Update of account",
		});
	});

	it("does not name a step whose stored name is blank until its trigger changes", () => {
		const blank = registrationStep("s5", { name: "", message: "Update" });
		expect(stepChanges({ original: blank, draft: stepDraftOf(blank), binding: UNCHANGED })).toEqual({});
		expect(stepChanges({ original: blank, draft: { ...stepDraftOf(blank), stage: STEP_STAGE.PostOperation }, binding: UNCHANGED })).toEqual({
			stage: STEP_STAGE.PostOperation,
		});
	});

	it("gives the name to save", () => {
		expect(stepNameToSave(draftOf())).toBe("Contoso.Plugins.ValidateCredit: Update of account");
		expect(stepNameToSave(draftOf({ name: "Check credit" }))).toBe("Check credit");
	});
});

describe("stepDraftProblems", () => {
	it("finds none in a step as it was read", () => {
		expect(stepDraftProblems({ draft: draftOf(), binding: UNCHANGED })).toEqual({});
	});

	it("names the field and says what to do", () => {
		expect(
			stepDraftProblems({
				draft: draftOf({ executionOrder: null, name: "n".repeat(257), description: "d".repeat(257) }),
				binding: { state: "unavailable", problem: "The message Update needs a Primary table." },
			})
		).toEqual({
			table: "The message Update needs a Primary table.",
			executionOrder: "Enter a whole number from 1 to 2147483647.",
			name: "Use 256 characters or fewer.",
			description: "Use 256 characters or fewer.",
		});
	});

	it("accepts text of 256 characters", () => {
		expect(stepDraftProblems({ draft: draftOf({ name: "n".repeat(256), description: "d".repeat(256) }), binding: UNCHANGED })).toEqual({});
	});

	it("holds the problems of the Images by Image, and none while every Image is allowed", () => {
		const post = registrationImage("i2", { type: "PostImage", entityAlias: "PostImage" });
		const stored = { ...original, stage: STEP_STAGE.PostOperation, images: [registrationImage("i1"), post] };
		const draft = { ...stepDraftOf(stored), stage: STEP_STAGE.PreOperation };
		expect(stepDraftProblems({ draft: stepDraftOf(stored), binding: UNCHANGED, original: stored })).toEqual({});
		expect(stepDraftProblems({ draft, binding: UNCHANGED, original: stored })).toEqual({
			images: { i2: { type: "A PostImage is available only at PostOperation. Change the stage or remove this Image." } },
		});
		expect(hasStepDraftProblems(stepDraftProblems({ draft, binding: UNCHANGED, original: stored }))).toBe(true);
		expect(stepDraftProblems({ draft: { ...draft, images: [registrationImage("i1")] }, binding: UNCHANGED, original: stored })).toEqual({});
	});
});

describe("stepFromDraft", () => {
	it("gives the step as the list shows it after a save", () => {
		const draft = draftOf({ stage: STEP_STAGE.PostOperation, table: "contact", description: "", filteringColumns: ["name"] });
		expect(stepFromDraft({ original, draft, hasSecureConfiguration: true })).toEqual({
			...original,
			name: "Contoso.Plugins.ValidateCredit: Update of contact",
			table: "contact",
			stage: STEP_STAGE.PostOperation,
			description: null,
			filteringColumns: ["name"],
			hasSecureConfiguration: true,
		});
	});

	it("gives the Images as they are saved, with the ids of the new ones", () => {
		const added = registrationImage("new-image:1", { type: "PostImage", name: "PostImage", entityAlias: "After", messagePropertyName: "" });
		const draft = draftOf({ stage: STEP_STAGE.PostOperation, images: [registrationImage("i1", { columns: [] }), added] });
		const saved = stepFromDraft({ original, draft, hasSecureConfiguration: false, createdImages: new Map([["new-image:1", "i9"]]) });
		expect(saved.images).toEqual([
			registrationImage("i1", { columns: [] }),
			registrationImage("i9", { type: "PostImage", name: "After", entityAlias: "After", messagePropertyName: "Target" }),
		]);
	});

	it("keeps the stored name, the id and the state when nothing that names the step changed", () => {
		const typed = registrationStep("s4", { name: "Check credit", enabled: false, isManaged: true });
		expect(stepFromDraft({ original: typed, draft: stepDraftOf(typed), hasSecureConfiguration: false })).toEqual(typed);
	});
});

describe("rebaseStepDraft", () => {
	it("follows the step where the draft was not changed and keeps what was", () => {
		const draft = draftOf({ stage: STEP_STAGE.PostOperation, description: "Mine" });
		const after = { ...original, executionOrder: 7, description: "Theirs", filteringColumns: ["name"] };
		expect(rebaseStepDraft({ draft, before: original, after })).toEqual({
			...stepDraftOf(after),
			stage: STEP_STAGE.PostOperation,
			description: "Mine",
		});
	});

	it("leaves nothing to save once the step holds what the draft asked for", () => {
		const draft = draftOf({ stage: STEP_STAGE.PostOperation, secureConfiguration: { kind: "replace", value: "secret" } });
		const after = { ...original, stage: STEP_STAGE.PostOperation };
		const rebased = rebaseStepDraft({ draft, before: original, after });
		expect(stepChanges({ original: after, draft: rebased, binding: UNCHANGED })).toEqual({});
		expect(rebased.secureConfiguration).toEqual({ kind: "replace", value: "secret" });
	});

	it("keeps an Image the user added and follows the step for the Images that were not changed", () => {
		const added = registrationImage("new-image:1", { entityAlias: "Mine" });
		const draft = draftOf({ images: [registrationImage("i1"), added] });
		const read = registrationImage("i1", { columns: ["name", "creditlimit"] });
		expect(rebaseStepDraft({ draft, before: original, after: { ...original, images: [read] } }).images).toEqual([read, added]);
	});
});
