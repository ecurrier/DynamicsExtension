import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef } from "react";

import { useAppToast, useConfirm } from "@/shared/components";
import { describeError } from "@/shared/lib";
import {
	duplicateStepDraft,
	hasSecureConfigurationAfter,
	newStepDraft,
	registeredStep,
	runStepRegister,
	runStepSave,
	stepFromDraft,
} from "@/shared/lib/pluginRegistration";
import { type Registration, type StepRegisterPlan, type StepSaveWrite, type StepSeed } from "@/shared/types";

import { type PluginRegistrationGateway } from "./usePluginRegistrationGateway";
import { useRevealStep } from "./useRevealStep";
import {
	DELETED_TOAST,
	deleteFailure,
	focusStepRow,
	loadedSecureConfiguration,
	REGISTERED_TOAST,
	registerFailure,
	SAVED_TOAST,
	saveFailure,
	stepDeleteConfirmation,
	stepOf,
	withNewStep,
	withoutStep,
	withStep,
} from "../lib";
import { usePluginRegistrationStoreApi } from "../store";

const THIS_ENVIRONMENT = "this environment";

export const useStepModal = (gateway: PluginRegistrationGateway, solution: string) => {
	const queryClient = useQueryClient();
	const confirm = useConfirm();
	const toast = useAppToast();
	const store = usePluginRegistrationStoreApi();
	const opener = useRef<Element | null>(null);
	const registered = useRef<string | null>(null);
	const revealStep = useRevealStep(gateway);
	const targetName = gateway.environment?.name ?? THIS_ENVIRONMENT;

	const showRegistration = useCallback(
		(update: (registration: Registration) => Registration) => {
			const queryKey = gateway.key("getRegistration");
			queryClient.setQueryData<Registration>(queryKey, (current) => (current ? update(current) : current));
			void queryClient.invalidateQueries({ queryKey });
		},
		[gateway, queryClient]
	);

	const readStep = useCallback(
		async (visit: number, stepId: string) => {
			try {
				const details = await gateway.ops.getStep({ id: stepId });
				store.getState().loadStepDetails(visit, details);
				return { read: true, details };
			} catch (error) {
				store.getState().patchStepModal(visit, { secureConfiguration: { state: "failed", message: describeError(error) } });
				return { read: false, details: null };
			}
		},
		[gateway, store]
	);

	const openStep = useCallback(
		(stepId: string) => {
			const step = queryClient.getQueryData<Registration>(gateway.key("getRegistration"))?.steps.find((candidate) => candidate.id === stepId);
			if (!step) {
				return;
			}
			opener.current = document.activeElement;
			void readStep(store.getState().openStepModal(step), stepId).then(({ read, details }) => {
				if (read && !details) {
					showRegistration((registration) => withoutStep(registration, stepId));
				}
			});
		},
		[gateway, queryClient, readStep, showRegistration, store]
	);

	const execute = useCallback(
		(write: StepSaveWrite, createdImages: Map<string, string>): Promise<unknown> => {
			switch (write.kind) {
				case "updateStep":
					return gateway.ops.updateStep({ id: write.id, changes: write.changes });
				case "createImage":
					return gateway.ops
						.createImage({
							stepId: write.stepId,
							type: write.type,
							entityAlias: write.entityAlias,
							columns: write.columns,
							messagePropertyName: write.messagePropertyName,
							solution,
						})
						.then(({ id }) => createdImages.set(write.imageId, id));
				case "updateImage":
					return gateway.ops.updateImage({ id: write.id, changes: write.changes });
				case "deleteImage":
					return gateway.ops.deleteImage({ id: write.id });
				case "createSecureConfiguration":
					return gateway.ops.createSecureConfiguration({ stepId: write.stepId, value: write.value });
				case "updateSecureConfiguration":
					return gateway.ops.updateSecureConfiguration({ id: write.id, value: write.value });
				case "deleteSecureConfiguration":
					return gateway.ops.deleteSecureConfiguration({ stepId: write.stepId, id: write.id });
			}
		},
		[gateway, solution]
	);

	const saveStep = useCallback(
		async (writes: readonly StepSaveWrite[]) => {
			const modal = store.getState().stepModal;
			if (!modal || modal.busy || writes.length === 0) {
				return;
			}
			const { visit, stepId, original, draft } = modal;
			store.getState().patchStepModal(visit, { busy: "saving", failure: null });
			const createdImages = new Map<string, string>();
			const outcome = await runStepSave(writes, (write) => execute(write, createdImages));
			if (!outcome.failed) {
				const hasSecureConfiguration = hasSecureConfigurationAfter({
					known: original.hasSecureConfiguration,
					loaded: loadedSecureConfiguration(modal.secureConfiguration),
					draft: draft.secureConfiguration,
				});
				showRegistration((registration) => withStep(registration, stepFromDraft({ original, draft, hasSecureConfiguration, createdImages })));
				toast.success(SAVED_TOAST);
				store.getState().closeStepModal(visit);
				return;
			}
			store.getState().keepSavedImages(visit, { saved: outcome.saved, created: createdImages });
			const { read, details } = await readStep(visit, stepId);
			showRegistration((registration) => {
				if (!read) {
					return registration;
				}
				return details ? withStep(registration, stepOf(details)) : withoutStep(registration, stepId);
			});
			store.getState().patchStepModal(visit, { busy: null, failure: saveFailure(outcome), wrote: modal.wrote || outcome.saved.length > 0 });
		},
		[execute, readStep, showRegistration, store, toast]
	);

	const deleteStep = useCallback(async () => {
		const modal = store.getState().stepModal;
		if (!modal || modal.busy) {
			return;
		}
		const { visit, stepId } = modal;
		const { title, effect, images, confirmLabel } = stepDeleteConfirmation({ step: modal.original, targetName });
		const confirmed = await confirm({
			title,
			content: (
				<>
					<p>{effect}</p>
					<p>{images}</p>
				</>
			),
			confirmLabel,
		});
		if (!confirmed || store.getState().stepModal?.visit !== visit) {
			return;
		}
		store.getState().patchStepModal(visit, { busy: "deleting", failure: null });
		try {
			await gateway.ops.deleteStep({ id: stepId });
		} catch (error) {
			store.getState().patchStepModal(visit, { busy: null, failure: deleteFailure(describeError(error)) });
			return;
		}
		showRegistration((registration) => withoutStep(registration, stepId));
		toast.success(DELETED_TOAST);
		store.getState().closeStepModal(visit);
	}, [confirm, gateway, showRegistration, store, targetName, toast]);

	const openRegisterStep = useCallback(
		(seed: StepSeed) => {
			const registration = queryClient.getQueryData<Registration>(gateway.key("getRegistration"));
			if (!registration) {
				return;
			}
			opener.current = document.activeElement;
			store.getState().openRegisterModal({ draft: newStepDraft(seed, registration.pluginTypes) });
		},
		[gateway, queryClient, store]
	);

	const duplicateStep = useCallback(() => {
		const modal = store.getState().stepModal;
		if (!modal || modal.busy || modal.missing) {
			return;
		}
		const { stepId, original } = modal;
		store.getState().openRegisterModal({
			draft: duplicateStepDraft(original),
			sourceStepId: stepId,
			secureConfigurationLeftOut: hasSecureConfigurationAfter({
				known: original.hasSecureConfiguration,
				loaded: loadedSecureConfiguration(modal.secureConfiguration),
				draft: { kind: "unchanged" },
			}),
		});
	}, [store]);

	const registerStep = useCallback(
		async (plan: StepRegisterPlan) => {
			const modal = store.getState().registerModal;
			if (!modal || modal.busy) {
				return;
			}
			const { visit, draft } = modal;
			store.getState().patchRegisterModal(visit, { busy: true, failure: null });
			const outcome = await runStepRegister(plan, {
				createSecureConfiguration: async (value) => (await gateway.ops.createSecureConfiguration({ stepId: null, value })).id,
				deleteSecureConfiguration: (id) => gateway.ops.deleteSecureConfiguration({ stepId: null, id }),
				createStep: async (step, secureConfigurationId) => (await gateway.ops.createStep({ ...step, secureConfigurationId, solution })).id,
				createImage: async ({ stepId, type, entityAlias, columns, messagePropertyName }) =>
					(await gateway.ops.createImage({ stepId, type, entityAlias, columns, messagePropertyName, solution })).id,
			});
			if (outcome.state === "notRegistered") {
				store.getState().patchRegisterModal(visit, { busy: false, failure: registerFailure(outcome) });
				return;
			}
			const { stepId, hasSecureConfiguration, createdImages } = outcome;
			showRegistration((registration) => withNewStep(registration, registeredStep({ id: stepId, draft, hasSecureConfiguration, createdImages })));
			if (store.getState().registerModal?.visit !== visit) {
				return;
			}
			registered.current = stepId;
			if (outcome.state === "registered") {
				toast.success(REGISTERED_TOAST);
				store.getState().closeRegisterModal(visit);
				return;
			}
			const editVisit = store.getState().continueInStepModal(visit, outcome);
			if (editVisit === null) {
				return;
			}
			const { read, details } = await readStep(editVisit, stepId);
			if (read) {
				showRegistration((registration) => (details ? withStep(registration, stepOf(details)) : withoutStep(registration, stepId)));
			}
			store.getState().patchStepModal(editVisit, { busy: null });
		},
		[gateway, readStep, showRegistration, solution, store, toast]
	);

	const returnFocus = useCallback(
		(stepId: string | null) => {
			const arrived = registered.current;
			registered.current = null;
			if (arrived === null || !revealStep(arrived)) {
				focusStepRow(stepId, opener.current);
			}
			opener.current = null;
		},
		[revealStep]
	);

	return useMemo(
		() => ({
			openStep,
			openRegisterStep,
			duplicateStep,
			returnFocus,
			saveStep: (writes: readonly StepSaveWrite[]) => void saveStep(writes),
			deleteStep: () => void deleteStep(),
			registerStep: (plan: StepRegisterPlan) => void registerStep(plan),
		}),
		[openStep, openRegisterStep, duplicateStep, returnFocus, saveStep, deleteStep, registerStep]
	);
};
