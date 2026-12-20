import {
	type NewStep,
	type OrphanedSecureConfiguration,
	type RegistrationImage,
	type RegistrationPluginType,
	type RegistrationStep,
	STEP_MODE,
	STEP_STAGE,
	type StepDraft,
	type StepRegisterOutcome,
	type StepRegisterPlan,
	type StepSaveWrite,
	type StepSeed,
} from "@/shared/types";

import { hasStepDraftProblems, type StepBinding, stepDraftOf, type StepDraftProblems, stepNameToSave } from "./stepDraft";
import { imageCopies, stepImagesToSave } from "./stepImages";
import { partsSentence, runStepSave, stepSaveParts } from "./stepSave";
import { describeError } from "../errors";

export type ImageCreation = Extract<StepSaveWrite, { kind: "createImage" }>;

export interface StepRegisterActions {
	createSecureConfiguration: (value: string) => Promise<string>;
	deleteSecureConfiguration: (id: string) => Promise<unknown>;
	createStep: (step: NewStep, secureConfigurationId: string | null) => Promise<string>;
	createImage: (image: ImageCreation) => Promise<string>;
}

export const NEW_STEP_EXECUTION_ORDER = 1;

export const NO_STEP_BINDING: Pick<RegistrationStep, "message" | "table"> = { message: "", table: null };

const STEP_PART = "the step";
const NOTHING_REGISTERED = "Nothing was registered.";
const ORPHAN_LEFT = "The secure configuration was created before the step and could not be deleted again. It stays in the Environment and no step uses it:";

const textOrNull = (value: string): string | null => (value === "" ? null : value);

export const newStepDraft = (
	seed: StepSeed = {},
	pluginTypes: readonly Pick<RegistrationPluginType, "id" | "typeName" | "isWorkflowActivity">[] = []
): StepDraft => {
	const pluginType = pluginTypes.find((candidate) => candidate.id === seed.pluginTypeId && !candidate.isWorkflowActivity);
	return {
		pluginTypeId: pluginType?.id ?? "",
		pluginTypeName: pluginType?.typeName ?? "",
		message: seed.message ?? "",
		messageId: null,
		table: seed.table ?? null,
		stage: STEP_STAGE.PreOperation,
		mode: STEP_MODE.Synchronous,
		executionOrder: NEW_STEP_EXECUTION_ORDER,
		filteringColumns: [],
		images: [],
		name: "",
		runAsUser: null,
		description: "",
		asyncAutoDelete: false,
		unsecureConfiguration: "",
		secureConfiguration: { kind: "unchanged" },
	};
};

export const duplicateStepDraft = (step: RegistrationStep): StepDraft => ({
	...stepDraftOf(step),
	name: "",
	runAsUser: step.runAsUser ? { ...step.runAsUser } : null,
	images: imageCopies(step.images),
});

export const canRegisterStep = ({ draft, binding, problems }: { draft: StepDraft; binding: StepBinding; problems: StepDraftProblems }): boolean =>
	draft.pluginTypeId !== "" && draft.message !== "" && binding.state === "resolved" && !hasStepDraftProblems(problems);

export const stepRegisterPlan = ({ draft, binding }: { draft: StepDraft; binding: StepBinding }): StepRegisterPlan | null => {
	if (draft.pluginTypeId === "" || draft.message === "" || draft.executionOrder === null || binding.state !== "resolved") {
		return null;
	}
	const secure = draft.secureConfiguration;
	return {
		secureConfiguration: secure.kind === "replace" && secure.value !== "" ? secure.value : null,
		step: {
			name: stepNameToSave(draft),
			pluginTypeId: draft.pluginTypeId,
			messageId: binding.messageId,
			filterId: binding.filterId,
			stage: draft.stage,
			mode: draft.mode,
			executionOrder: draft.executionOrder,
			filteringColumns: [...draft.filteringColumns],
			description: textOrNull(draft.description),
			runAsUserId: draft.runAsUser?.id ?? null,
			asyncAutoDelete: draft.mode === STEP_MODE.Asynchronous && draft.asyncAutoDelete,
			unsecureConfiguration: textOrNull(draft.unsecureConfiguration),
		},
		images: stepImagesToSave({ original: { message: draft.message, images: [] }, draft }).map((image) => ({
			imageId: image.id,
			type: image.type,
			entityAlias: image.entityAlias,
			columns: [...image.columns],
			messagePropertyName: image.messagePropertyName,
		})),
	};
};

const orphanLeftBy = async (id: string | null, actions: StepRegisterActions): Promise<OrphanedSecureConfiguration | null> => {
	if (id === null) {
		return null;
	}
	try {
		await actions.deleteSecureConfiguration(id);
		return null;
	} catch (error) {
		return { id, message: describeError(error) };
	}
};

export const runStepRegister = async (plan: StepRegisterPlan, actions: StepRegisterActions): Promise<StepRegisterOutcome> => {
	let secureConfigurationId: string | null = null;
	let stepId: string;
	try {
		if (plan.secureConfiguration !== null) {
			secureConfigurationId = await actions.createSecureConfiguration(plan.secureConfiguration);
		}
	} catch (error) {
		return { state: "notRegistered", failed: "secureConfiguration", message: describeError(error), orphan: null };
	}
	try {
		stepId = await actions.createStep(plan.step, secureConfigurationId);
	} catch (error) {
		return { state: "notRegistered", failed: "step", message: describeError(error), orphan: await orphanLeftBy(secureConfigurationId, actions) };
	}
	const createdImages = new Map<string, string>();
	const writes: ImageCreation[] = plan.images.map((image) => ({ kind: "createImage", stepId, ...image }));
	const images = await runStepSave(writes, async (write) => {
		if (write.kind === "createImage") {
			createdImages.set(write.imageId, await actions.createImage(write));
		}
	});
	const hasSecureConfiguration = secureConfigurationId !== null;
	return images.failed
		? { state: "registeredInPart", stepId, hasSecureConfiguration, createdImages, images }
		: { state: "registered", stepId, hasSecureConfiguration, createdImages };
};

export const stepRegisterSummary = (outcome: StepRegisterOutcome): string | null => {
	if (outcome.state === "registered") {
		return null;
	}
	if (outcome.state === "notRegistered") {
		return outcome.orphan ? `${NOTHING_REGISTERED} ${ORPHAN_LEFT} ${outcome.orphan.message}` : NOTHING_REGISTERED;
	}
	const { saved, failed, notRun } = outcome.images;
	const registered = [STEP_PART, ...stepSaveParts(saved)];
	const notRegistered = stepSaveParts([...(failed ? [failed] : []), ...notRun]).filter((part) => !registered.includes(part));
	return notRegistered.length === 0
		? partsSentence(registered, "registered in part")
		: `${partsSentence(registered, "registered")} ${partsSentence(notRegistered, "not registered")}`;
};

export const registeredImages = (draft: Pick<StepDraft, "message" | "images">, createdImages: ReadonlyMap<string, string>): RegistrationImage[] =>
	stepImagesToSave({ original: { message: draft.message, images: [] }, draft, created: createdImages });

export const registeredStep = ({
	id,
	draft,
	hasSecureConfiguration,
	createdImages,
}: {
	id: string;
	draft: StepDraft;
	hasSecureConfiguration: boolean;
	createdImages: ReadonlyMap<string, string>;
}): RegistrationStep => ({
	id,
	name: stepNameToSave(draft),
	pluginTypeId: draft.pluginTypeId,
	pluginTypeName: draft.pluginTypeName,
	message: draft.message,
	table: draft.table,
	stage: draft.stage,
	mode: draft.mode,
	executionOrder: draft.executionOrder ?? NEW_STEP_EXECUTION_ORDER,
	enabled: true,
	isManaged: false,
	filteringColumns: [...draft.filteringColumns],
	description: textOrNull(draft.description),
	runAsUser: draft.runAsUser,
	asyncAutoDelete: draft.mode === STEP_MODE.Asynchronous && draft.asyncAutoDelete,
	unsecureConfiguration: textOrNull(draft.unsecureConfiguration),
	hasSecureConfiguration,
	images: registeredImages(draft, createdImages).filter((_, index) => createdImages.has(draft.images[index]?.id ?? "")),
});
