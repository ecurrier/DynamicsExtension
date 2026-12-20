import {
	isSecureConfigurationWrite,
	rebaseStepDraft,
	registeredImages,
	registeredStep,
	stepDraftOf,
	stepImagesToSave,
	stepRegisterSummary,
	stepSaveSummary,
	storedImagesAfter,
} from "@/shared/lib/pluginRegistration";
import {
	type Registration,
	type RegistrationStep,
	type RegistrationStepDetails,
	type SolutionLayers,
	type StepDraft,
	type StepRegisterOutcome,
	type StepSaveOutcome,
	type StepSaveWrite,
	type StepSecureConfiguration,
} from "@/shared/types";

import { shortTypeName, stepTrigger } from "./captions";
import { type LoadedSecureConfiguration } from "./stepForm";

export interface StepModalFailure {
	title: string;
	summary: string | null;
	message: string;
	inMoreOptions: boolean;
}

export interface StepModal {
	visit: number;
	stepId: string;
	original: RegistrationStep;
	secureConfiguration: LoadedSecureConfiguration;
	draft: StepDraft;
	busy: "saving" | "deleting" | null;
	failure: StepModalFailure | null;
	wrote: boolean;
	missing: boolean;
}

export interface RegisterModal {
	visit: number;
	draft: StepDraft;
	sourceStepId: string | null;
	secureConfigurationLeftOut: boolean;
	busy: boolean;
	failure: StepModalFailure | null;
}

export interface RegisterModalOpening {
	draft: StepDraft;
	sourceStepId?: string | null;
	secureConfigurationLeftOut?: boolean;
}

export interface StepNotice {
	title: string;
	text: string;
}

export interface StepDeleteConfirmation {
	title: string;
	effect: string;
	images: string;
	confirmLabel: string;
}

export const openedStepModal = (visit: number, step: RegistrationStep): StepModal => ({
	visit,
	stepId: step.id,
	original: step,
	secureConfiguration: { state: "loading" },
	draft: stepDraftOf(step),
	busy: null,
	failure: null,
	wrote: false,
	missing: false,
});

export const openedRegisterModal = (
	visit: number,
	{ draft, sourceStepId = null, secureConfigurationLeftOut = false }: RegisterModalOpening
): RegisterModal => ({ visit, draft, sourceStepId, secureConfigurationLeftOut, busy: false, failure: null });

export const stepOf = ({ assembly: _assembly, secureConfiguration: _secureConfiguration, ...step }: RegistrationStepDetails): RegistrationStep => step;

export const withStepDetails = (modal: StepModal, details: RegistrationStepDetails | null): StepModal => {
	if (!details) {
		return { ...modal, missing: true, secureConfiguration: { state: "none" } };
	}
	const original = stepOf(details);
	return {
		...modal,
		missing: false,
		original,
		secureConfiguration: details.secureConfiguration,
		draft: rebaseStepDraft({ draft: modal.draft, before: modal.original, after: original }),
	};
};

export const withSavedImages = (modal: StepModal, { saved, created }: { saved: readonly StepSaveWrite[]; created: ReadonlyMap<string, string> }): StepModal => {
	if (saved.length === 0) {
		return modal;
	}
	const { original, draft } = modal;
	return {
		...modal,
		original: { ...original, images: storedImagesAfter({ original, draft, saved, created }) },
		draft: { ...draft, images: stepImagesToSave({ original, draft, created }) },
	};
};

export const loadedSecureConfiguration = (loaded: LoadedSecureConfiguration): StepSecureConfiguration | null =>
	loaded.state === "loading" || loaded.state === "failed" ? null : loaded;

export const withStep = (registration: Registration, step: RegistrationStep): Registration => ({
	...registration,
	steps: registration.steps.map((candidate) => (candidate.id === step.id ? step : candidate)),
});

export const withNewStep = (registration: Registration, step: RegistrationStep): Registration =>
	registration.steps.some((candidate) => candidate.id === step.id) ? withStep(registration, step) : { ...registration, steps: [...registration.steps, step] };

export const withoutStep = (registration: Registration, stepId: string): Registration =>
	registration.steps.some((step) => step.id === stepId) ? { ...registration, steps: registration.steps.filter((step) => step.id !== stepId) } : registration;

export const stepModalTitle = (step: Pick<RegistrationStep, "message" | "table">): string => stepTrigger(step);

export const stepModalSubtitle = (step: Pick<RegistrationStep, "pluginTypeName">): string => shortTypeName(step.pluginTypeName);

export const STEP_MISSING: StepNotice = {
	title: "This step is not in the Environment",
	text: "Another user deleted it, or it is not a Plug-in Step. Close this window. The list is read again.",
};

export const REGISTER_TITLE = "Register step";

export const registerModalSubtitle = (source: Pick<RegistrationStep, "pluginTypeName" | "message" | "table"> | undefined): string | null =>
	source ? `A copy of ${shortTypeName(source.pluginTypeName)}: ${stepTrigger(source)}` : null;

export const SECURE_CONFIGURATION_NOT_COPIED = "The secure configuration of the copied step is not copied.";

export const DUPLICATE_BLOCKED = "Save or cancel your changes before you duplicate this step.";

export const REGISTERED_TOAST = "Step registered";

export const REGISTER_FAILURE_TITLE = "The step was not registered";

export const REGISTERED_IN_PART_TITLE = "Not everything was registered";

export const SAVED_TOAST = "Step saved";

export const DELETED_TOAST = "Step deleted";

export const SAVE_FAILURE_TITLE = "The save failed";

export const DELETE_FAILURE_TITLE = "The step was not deleted";

export const saveFailure = (outcome: StepSaveOutcome): StepModalFailure => ({
	title: SAVE_FAILURE_TITLE,
	summary: stepSaveSummary(outcome),
	message: outcome.message ?? "",
	inMoreOptions: outcome.failed !== null && isSecureConfigurationWrite(outcome.failed),
});

export const registerFailure = (outcome: StepRegisterOutcome): StepModalFailure | null => {
	if (outcome.state === "registered") {
		return null;
	}
	const summary = stepRegisterSummary(outcome);
	return outcome.state === "notRegistered"
		? { title: REGISTER_FAILURE_TITLE, summary, message: outcome.message, inMoreOptions: outcome.failed === "secureConfiguration" }
		: { title: REGISTERED_IN_PART_TITLE, summary, message: outcome.images.message ?? "", inMoreOptions: false };
};

export const registeredStepModal = ({
	visit,
	draft,
	outcome,
}: {
	visit: number;
	draft: StepDraft;
	outcome: Extract<StepRegisterOutcome, { state: "registeredInPart" }>;
}): StepModal => {
	const { stepId, hasSecureConfiguration, createdImages } = outcome;
	return {
		...openedStepModal(visit, registeredStep({ id: stepId, draft, hasSecureConfiguration, createdImages })),
		draft: { ...draft, images: registeredImages(draft, createdImages), secureConfiguration: { kind: "unchanged" } },
		busy: "saving",
		failure: registerFailure(outcome),
		wrote: true,
	};
};

export const deleteFailure = (message: string): StepModalFailure => ({ title: DELETE_FAILURE_TITLE, summary: null, message, inMoreOptions: false });

export const managedStepNotice = (layers: Pick<SolutionLayers, "hasUnmanagedLayer"> | undefined): StepNotice =>
	layers?.hasUnmanagedLayer
		? {
				title: "This step already has an Active layer",
				text: "Solution imports do not override it. The changes you save now become part of that layer.",
			}
		: {
				title: "This step is managed",
				text: "A change here adds an Active layer on top of its solution. Later imports of that solution do not replace the change until you remove the layer.",
			};

const imagesText = (count: number): string => {
	if (count === 0) {
		return "The step has no Images.";
	}
	return count === 1 ? "The platform deletes its 1 Image with it." : `The platform deletes its ${count} Images with it.`;
};

export const stepDeleteConfirmation = ({
	step,
	targetName,
}: {
	step: Pick<RegistrationStep, "pluginTypeName" | "message" | "table" | "images">;
	targetName: string;
}): StepDeleteConfirmation => ({
	title: "Delete this step?",
	effect: `${shortTypeName(step.pluginTypeName)} stops running on ${stepTrigger(step)} for every user in ${targetName}.`,
	images: imagesText(step.images.length),
	confirmLabel: "Delete",
});
