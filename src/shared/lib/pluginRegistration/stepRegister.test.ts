import { describe, expect, it } from "vitest";

import { STEP_MODE, STEP_STAGE, type StepDraft, type StepRegisterOutcome, type StepRegisterPlan } from "@/shared/types";
import { registrationImage, registrationPluginType, registrationStep } from "@/test/registration";

import { type StepBinding, stepDraftProblems } from "./stepDraft";
import {
	canRegisterStep,
	duplicateStepDraft,
	newStepDraft,
	NO_STEP_BINDING,
	registeredImages,
	registeredStep,
	runStepRegister,
	type StepRegisterActions,
	stepRegisterPlan,
	stepRegisterSummary,
} from "./stepRegister";

const TYPE = "11111111-1111-4111-8111-111111111111";
const MESSAGE = "22222222-2222-4222-8222-222222222222";
const FILTER = "33333333-3333-4333-8333-333333333333";
const USER = "44444444-4444-4444-8444-444444444444";

const pluginTypes = [
	registrationPluginType(TYPE, { typeName: "Contoso.Plugins.ValidateCreditLimit" }),
	registrationPluginType("activity", { typeName: "Contoso.Workflows.SendNotification", isWorkflowActivity: true }),
];

const RESOLVED: StepBinding = { state: "resolved", messageId: MESSAGE, filterId: FILTER };

const draftOf = (changes: Partial<StepDraft> = {}): StepDraft => ({
	...newStepDraft({ pluginTypeId: TYPE, message: "Update", table: "account" }, pluginTypes),
	...changes,
});

describe("newStepDraft", () => {
	it("starts at PreOperation, Synchronous, execution order 1, Calling User, a derived name, no Images and no configuration", () => {
		expect(newStepDraft()).toEqual({
			pluginTypeId: "",
			pluginTypeName: "",
			message: "",
			messageId: null,
			table: null,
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

	it("holds the Plug-in Type it was opened from, with no message and no Table", () => {
		expect(newStepDraft({ pluginTypeId: TYPE }, pluginTypes)).toMatchObject({
			pluginTypeId: TYPE,
			pluginTypeName: "Contoso.Plugins.ValidateCreditLimit",
			message: "",
			table: null,
		});
	});

	it("holds the message and Table it was opened from, with no Plug-in Type", () => {
		expect(newStepDraft({ message: "Update", table: "account" }, pluginTypes)).toMatchObject({ pluginTypeId: "", message: "Update", table: "account" });
		expect(newStepDraft({ message: "PublishAll", table: null }, pluginTypes)).toMatchObject({ message: "PublishAll", table: null });
	});

	it("leaves out a Plug-in Type that is not registered or is a workflow activity", () => {
		expect(newStepDraft({ pluginTypeId: "gone" }, pluginTypes).pluginTypeId).toBe("");
		expect(newStepDraft({ pluginTypeId: "activity" }, pluginTypes).pluginTypeId).toBe("");
	});
});

describe("duplicateStepDraft", () => {
	const source = registrationStep("s1", {
		name: "Recalculate when the discount changes",
		pluginTypeId: TYPE,
		pluginTypeName: "Contoso.Plugins.ValidateCreditLimit",
		message: "Update",
		table: "account",
		stage: STEP_STAGE.PostOperation,
		mode: STEP_MODE.Asynchronous,
		executionOrder: 5,
		enabled: false,
		filteringColumns: ["creditlimit"],
		description: "Checks the limit",
		runAsUser: { id: USER, name: "Integration Service" },
		asyncAutoDelete: true,
		unsecureConfiguration: "{}",
		hasSecureConfiguration: true,
		images: [registrationImage("i1", { entityAlias: "Before", name: "Stored name" }), registrationImage("i2", { type: "PostImage", entityAlias: "After" })],
	});

	it("copies every field of the step", () => {
		expect(duplicateStepDraft(source)).toMatchObject({
			pluginTypeId: TYPE,
			pluginTypeName: "Contoso.Plugins.ValidateCreditLimit",
			message: "Update",
			table: "account",
			stage: STEP_STAGE.PostOperation,
			mode: STEP_MODE.Asynchronous,
			executionOrder: 5,
			filteringColumns: ["creditlimit"],
			description: "Checks the limit",
			runAsUser: { id: USER, name: "Integration Service" },
			asyncAutoDelete: true,
			unsecureConfiguration: "{}",
		});
	});

	it("leaves the name derived and does not copy the secure configuration", () => {
		const draft = duplicateStepDraft(source);
		expect(draft.name).toBe("");
		expect(draft.secureConfiguration).toEqual({ kind: "unchanged" });
		expect(stepRegisterPlan({ draft, binding: RESOLVED })).toMatchObject({
			secureConfiguration: null,
			step: { name: "Contoso.Plugins.ValidateCreditLimit: Update of account" },
		});
	});

	it("copies the Images under new local ids, so each is created again", () => {
		const draft = duplicateStepDraft(source);
		expect(draft.images).toEqual([
			{ id: "new-image:1", type: "PreImage", name: "Before", entityAlias: "Before", columns: ["name"], messagePropertyName: "Target" },
			{ id: "new-image:2", type: "PostImage", name: "After", entityAlias: "After", columns: ["name"], messagePropertyName: "Target" },
		]);
		expect(draft.images[0]?.columns).not.toBe(source.images[0]?.columns);
		expect(stepRegisterPlan({ draft, binding: RESOLVED })?.images.map((image) => image.imageId)).toEqual(["new-image:1", "new-image:2"]);
	});

	it("does not share lists with the step", () => {
		const draft = duplicateStepDraft(source);
		expect(draft.filteringColumns).not.toBe(source.filteringColumns);
		expect(draft.runAsUser).not.toBe(source.runAsUser);
	});
});

describe("canRegisterStep", () => {
	const can = (draft: StepDraft, binding: StepBinding) => canRegisterStep({ draft, binding, problems: stepDraftProblems({ draft, binding }) });

	it("needs a Plug-in Type, a message and a resolved binding", () => {
		expect(can(draftOf(), RESOLVED)).toBe(true);
		expect(can(draftOf({ pluginTypeId: "" }), RESOLVED)).toBe(false);
		expect(can(draftOf({ message: "" }), { state: "unchanged" })).toBe(false);
		expect(can(draftOf(), { state: "pending" })).toBe(false);
	});

	it("is blocked by a message that needs a Primary table and by any other problem", () => {
		expect(can(draftOf({ table: null }), { state: "unavailable", problem: "The message Update needs a Primary table." })).toBe(false);
		expect(can(draftOf({ executionOrder: null }), RESOLVED)).toBe(false);
		expect(can(draftOf({ images: [registrationImage("new-image:1", { type: "PostImage" })] }), RESOLVED)).toBe(false);
	});

	it("is not blocked by a warning", () => {
		expect(can(draftOf({ filteringColumns: [] }), RESOLVED)).toBe(true);
	});

	it("never matches the binding of a step that exists", () => {
		expect(NO_STEP_BINDING).toEqual({ message: "", table: null });
	});
});

describe("stepRegisterPlan", () => {
	it("plans nothing until the Plug-in Type, the message, the execution order and the binding are there", () => {
		expect(stepRegisterPlan({ draft: draftOf({ pluginTypeId: "" }), binding: RESOLVED })).toBeNull();
		expect(stepRegisterPlan({ draft: draftOf({ message: "" }), binding: RESOLVED })).toBeNull();
		expect(stepRegisterPlan({ draft: draftOf({ executionOrder: null }), binding: RESOLVED })).toBeNull();
		expect(stepRegisterPlan({ draft: draftOf(), binding: { state: "pending" } })).toBeNull();
		expect(stepRegisterPlan({ draft: draftOf(), binding: { state: "unchanged" } })).toBeNull();
	});

	it("plans the step alone for the defaults, with the derived name", () => {
		expect(stepRegisterPlan({ draft: draftOf(), binding: RESOLVED })).toEqual({
			secureConfiguration: null,
			step: {
				name: "Contoso.Plugins.ValidateCreditLimit: Update of account",
				pluginTypeId: TYPE,
				messageId: MESSAGE,
				filterId: FILTER,
				stage: STEP_STAGE.PreOperation,
				mode: STEP_MODE.Synchronous,
				executionOrder: 1,
				filteringColumns: [],
				description: null,
				runAsUserId: null,
				asyncAutoDelete: false,
				unsecureConfiguration: null,
			},
			images: [],
		});
	});

	it("carries what was filled in, and a typed name as typed", () => {
		const draft = draftOf({
			name: "My step",
			stage: STEP_STAGE.PostOperation,
			mode: STEP_MODE.Asynchronous,
			executionOrder: 7,
			filteringColumns: ["name", "creditlimit"],
			description: "Why",
			runAsUser: { id: USER, name: "Integration Service" },
			asyncAutoDelete: true,
			unsecureConfiguration: "{}",
		});
		expect(stepRegisterPlan({ draft, binding: { state: "resolved", messageId: MESSAGE, filterId: null } })?.step).toEqual({
			name: "My step",
			pluginTypeId: TYPE,
			messageId: MESSAGE,
			filterId: null,
			stage: STEP_STAGE.PostOperation,
			mode: STEP_MODE.Asynchronous,
			executionOrder: 7,
			filteringColumns: ["name", "creditlimit"],
			description: "Why",
			runAsUserId: USER,
			asyncAutoDelete: true,
			unsecureConfiguration: "{}",
		});
	});

	it("does not ask to delete the AsyncOperation for a synchronous step", () => {
		expect(stepRegisterPlan({ draft: draftOf({ asyncAutoDelete: true }), binding: RESOLVED })?.step.asyncAutoDelete).toBe(false);
	});

	it("plans the secure configuration only when one was typed", () => {
		const plan = (secureConfiguration: StepDraft["secureConfiguration"]) =>
			stepRegisterPlan({ draft: draftOf({ secureConfiguration }), binding: RESOLVED })?.secureConfiguration;
		expect(plan({ kind: "replace", value: "secret" })).toBe("secret");
		expect(plan({ kind: "replace", value: "" })).toBeNull();
		expect(plan({ kind: "clear" })).toBeNull();
		expect(plan({ kind: "unchanged" })).toBeNull();
	});

	it("plans one create for each Image, with the request property of the message and the name equal to the alias", () => {
		const images = [
			registrationImage("new-image:1", { entityAlias: "Before", columns: ["name"], messagePropertyName: "" }),
			registrationImage("new-image:2", { type: "PostImage", entityAlias: "After", columns: [], messagePropertyName: "Id" }),
		];
		expect(stepRegisterPlan({ draft: draftOf({ stage: STEP_STAGE.PostOperation, images }), binding: RESOLVED })?.images).toEqual([
			{ imageId: "new-image:1", type: "PreImage", entityAlias: "Before", columns: ["name"], messagePropertyName: "Target" },
			{ imageId: "new-image:2", type: "PostImage", entityAlias: "After", columns: [], messagePropertyName: "Target" },
		]);
	});
});

describe("runStepRegister", () => {
	const plan: StepRegisterPlan = {
		secureConfiguration: "secret",
		step: {
			name: "Contoso.Plugins.ValidateCreditLimit: Update of account",
			pluginTypeId: TYPE,
			messageId: MESSAGE,
			filterId: FILTER,
			stage: STEP_STAGE.PostOperation,
			mode: STEP_MODE.Synchronous,
			executionOrder: 1,
			filteringColumns: [],
			description: null,
			runAsUserId: null,
			asyncAutoDelete: false,
			unsecureConfiguration: null,
		},
		images: [
			{ imageId: "new-image:1", type: "PreImage", entityAlias: "Before", columns: ["name"], messagePropertyName: "Target" },
			{ imageId: "new-image:2", type: "PostImage", entityAlias: "After", columns: [], messagePropertyName: "Target" },
		],
	};

	const recording = (failing: Partial<Record<keyof StepRegisterActions, string>> = {}, failingImage = "") => {
		const calls: string[] = [];
		const run = <T>(name: keyof StepRegisterActions, detail: string, value: T): Promise<T> => {
			calls.push(`${name} ${detail}`);
			const refusal = failing[name];
			return refusal === undefined || (name === "createImage" && detail !== failingImage) ? Promise.resolve(value) : Promise.reject(new Error(refusal));
		};
		const actions: StepRegisterActions = {
			createSecureConfiguration: (value) => run("createSecureConfiguration", value, "secure-1"),
			deleteSecureConfiguration: (id) => run("deleteSecureConfiguration", id, undefined),
			createStep: (step, secureConfigurationId) => run("createStep", `${step.name} ${secureConfigurationId}`, "step-1"),
			createImage: (image) => run("createImage", `${image.entityAlias} ${image.stepId}`, `image-${image.entityAlias}`),
		};
		return { calls, actions };
	};

	it("creates the secure configuration, then the step, then each Image", async () => {
		const { calls, actions } = recording();
		const outcome = await runStepRegister(plan, actions);
		expect(calls).toEqual([
			"createSecureConfiguration secret",
			"createStep Contoso.Plugins.ValidateCreditLimit: Update of account secure-1",
			"createImage Before step-1",
			"createImage After step-1",
		]);
		expect(outcome).toEqual({
			state: "registered",
			stepId: "step-1",
			hasSecureConfiguration: true,
			createdImages: new Map([
				["new-image:1", "image-Before"],
				["new-image:2", "image-After"],
			]),
		});
		expect(stepRegisterSummary(outcome)).toBeNull();
	});

	it("creates the step alone when nothing else was filled in", async () => {
		const { calls, actions } = recording();
		const outcome = await runStepRegister({ ...plan, secureConfiguration: null, images: [] }, actions);
		expect(calls).toEqual(["createStep Contoso.Plugins.ValidateCreditLimit: Update of account null"]);
		expect(outcome).toEqual({ state: "registered", stepId: "step-1", hasSecureConfiguration: false, createdImages: new Map() });
	});

	it("registers nothing when the secure configuration is refused", async () => {
		const { calls, actions } = recording({ createSecureConfiguration: "No privilege" });
		const outcome = await runStepRegister(plan, actions);
		expect(calls).toEqual(["createSecureConfiguration secret"]);
		expect(outcome).toEqual({ state: "notRegistered", failed: "secureConfiguration", message: "No privilege", orphan: null });
		expect(stepRegisterSummary(outcome)).toBe("Nothing was registered.");
	});

	it("deletes the secure configuration again when the step is refused, and says nothing was registered", async () => {
		const { calls, actions } = recording({ createStep: "The message is not allowed" });
		const outcome = await runStepRegister(plan, actions);
		expect(calls).toEqual([
			"createSecureConfiguration secret",
			"createStep Contoso.Plugins.ValidateCreditLimit: Update of account secure-1",
			"deleteSecureConfiguration secure-1",
		]);
		expect(outcome).toEqual({ state: "notRegistered", failed: "step", message: "The message is not allowed", orphan: null });
		expect(stepRegisterSummary(outcome)).toBe("Nothing was registered.");
	});

	it("says so when the secure configuration cannot be deleted again", async () => {
		const { actions } = recording({ createStep: "The message is not allowed", deleteSecureConfiguration: "No delete privilege" });
		const outcome = await runStepRegister(plan, actions);
		expect(outcome).toEqual({
			state: "notRegistered",
			failed: "step",
			message: "The message is not allowed",
			orphan: { id: "secure-1", message: "No delete privilege" },
		});
		expect(stepRegisterSummary(outcome)).toBe(
			"Nothing was registered. The secure configuration was created before the step and could not be deleted again. It stays in the Environment and no step uses it: No delete privilege"
		);
	});

	it("has nothing to clean up when a step without a secure configuration is refused", async () => {
		const { calls, actions } = recording({ createStep: "The message is not allowed" });
		const outcome = await runStepRegister({ ...plan, secureConfiguration: null }, actions);
		expect(calls).toEqual(["createStep Contoso.Plugins.ValidateCreditLimit: Update of account null"]);
		expect(outcome).toMatchObject({ state: "notRegistered", orphan: null });
	});

	it("stops at the first Image that is refused and keeps what was registered", async () => {
		const { calls, actions } = recording({ createImage: "Images are refused" }, "Before step-1");
		const outcome = await runStepRegister(plan, actions);
		expect(calls).toEqual([
			"createSecureConfiguration secret",
			"createStep Contoso.Plugins.ValidateCreditLimit: Update of account secure-1",
			"createImage Before step-1",
		]);
		expect(outcome).toMatchObject({
			state: "registeredInPart",
			stepId: "step-1",
			hasSecureConfiguration: true,
			createdImages: new Map(),
			images: { saved: [], message: "Images are refused" },
		});
		expect(stepRegisterSummary(outcome)).toBe("The step was registered. The Image Before and the Image After were not registered.");
	});

	it("names the Images that were registered before the one that was refused", async () => {
		const { actions } = recording({ createImage: "Images are refused" }, "After step-1");
		const outcome = await runStepRegister(plan, actions);
		expect(outcome).toMatchObject({ state: "registeredInPart", createdImages: new Map([["new-image:1", "image-Before"]]) });
		expect(stepRegisterSummary(outcome)).toBe("The step and the Image Before were registered. The Image After was not registered.");
	});
});

describe("registeredStep", () => {
	const draft = draftOf({
		stage: STEP_STAGE.PostOperation,
		description: "Why",
		filteringColumns: ["name"],
		asyncAutoDelete: true,
		images: [
			registrationImage("new-image:1", { entityAlias: "Before", name: "Before", messagePropertyName: "" }),
			registrationImage("new-image:2", { type: "PostImage", entityAlias: "After", name: "After" }),
		],
	});

	it("is the step as the list shows it: enabled, unmanaged, with the derived name and the new ids of its Images", () => {
		const createdImages = new Map([
			["new-image:1", "i1"],
			["new-image:2", "i2"],
		]);
		expect(registeredStep({ id: "s9", draft, hasSecureConfiguration: true, createdImages })).toEqual({
			id: "s9",
			name: "Contoso.Plugins.ValidateCreditLimit: Update of account",
			pluginTypeId: TYPE,
			pluginTypeName: "Contoso.Plugins.ValidateCreditLimit",
			message: "Update",
			table: "account",
			stage: STEP_STAGE.PostOperation,
			mode: STEP_MODE.Synchronous,
			executionOrder: 1,
			enabled: true,
			isManaged: false,
			filteringColumns: ["name"],
			description: "Why",
			runAsUser: null,
			asyncAutoDelete: false,
			unsecureConfiguration: null,
			hasSecureConfiguration: true,
			images: [
				{ id: "i1", type: "PreImage", name: "Before", entityAlias: "Before", columns: ["name"], messagePropertyName: "Target" },
				{ id: "i2", type: "PostImage", name: "After", entityAlias: "After", columns: ["name"], messagePropertyName: "Target" },
			],
		});
	});

	it("holds only the Images that were created", () => {
		const createdImages = new Map([["new-image:1", "i1"]]);
		expect(registeredStep({ id: "s9", draft, hasSecureConfiguration: false, createdImages }).images.map((image) => image.id)).toEqual(["i1"]);
		expect(registeredImages(draft, createdImages).map((image) => image.id)).toEqual(["i1", "new-image:2"]);
	});
});

describe("stepRegisterSummary", () => {
	it("says the step was registered in part when the same Image is on both sides", () => {
		const image = {
			kind: "createImage" as const,
			imageId: "new-image:1",
			stepId: "s9",
			type: "PreImage" as const,
			entityAlias: "Same",
			columns: [],
			messagePropertyName: "Target",
		};
		const outcome: StepRegisterOutcome = {
			state: "registeredInPart",
			stepId: "s9",
			hasSecureConfiguration: false,
			createdImages: new Map(),
			images: { saved: [image], failed: { ...image, imageId: "new-image:2" }, message: "no", notRun: [] },
		};
		expect(stepRegisterSummary(outcome)).toBe("The step and the Image Same were registered in part.");
	});
});
