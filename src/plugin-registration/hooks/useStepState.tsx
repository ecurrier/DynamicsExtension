import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { useExtensionSettings } from "@/modules/settings";
import { useAppToast, useBanner, useConfirm } from "@/shared/components";
import { type BulkRunItem, type BulkRunResult, type Registration, type RegistrationStep } from "@/shared/types";

import { type PluginRegistrationGateway } from "./usePluginRegistrationGateway";
import { type GroupStepStateRequest } from "../actions";
import {
	appliedStepIds,
	MANAGED_STEPS_RESET,
	type StepStateArgs,
	stepStateConfirmation,
	stepStateFailureTitle,
	stepStateRun,
	stepStateToast,
	withStepState,
} from "../lib";
import { usePluginRegistrationStoreApi } from "../store";

const THIS_ENVIRONMENT = "this Environment";

export const useStepState = (gateway: PluginRegistrationGateway) => {
	const queryClient = useQueryClient();
	const confirm = useConfirm();
	const banner = useBanner();
	const toast = useAppToast();
	const store = usePluginRegistrationStoreApi();
	const { settings } = useExtensionSettings();
	const asksFirst = settings.pluginStepsRequireToggleConfirmation;
	const targetName = gateway.environment?.name ?? THIS_ENVIRONMENT;

	const showApplied = useCallback(
		(ids: readonly string[], enabled: boolean) => {
			if (ids.length === 0) {
				return;
			}
			const queryKey = gateway.key("getRegistration");
			queryClient.setQueryData<Registration>(queryKey, (current) => (current ? withStepState(current, ids, enabled) : current));
			void queryClient.invalidateQueries({ queryKey });
		},
		[gateway, queryClient]
	);

	const toggleStep = useCallback(
		async (step: RegistrationStep) => {
			const enabled = !step.enabled;
			const { writingSteps, setStepWriting } = store.getState();
			if (writingSteps.has(step.id)) {
				return;
			}
			if (asksFirst) {
				const { title, effect, managed, confirmLabel } = stepStateConfirmation({ steps: [step], enabled, targetName });
				const confirmed = await confirm({
					title,
					content: (
						<>
							<p>{effect}</p>
							{managed ? (
								<p>
									<strong>{managed}</strong> {MANAGED_STEPS_RESET}
								</p>
							) : null}
						</>
					),
					confirmLabel,
				});
				if (!confirmed) {
					return;
				}
			}
			setStepWriting(step.id, true);
			try {
				const result = await gateway.ops.setStepState({ ids: [step.id], enabled });
				const failure = result.failed[0];
				if (failure) {
					banner.show(stepStateFailureTitle(enabled), failure.message);
				} else {
					showApplied([step.id], enabled);
					toast.success(stepStateToast(enabled));
				}
			} catch (error) {
				banner.show(stepStateFailureTitle(enabled), error);
			} finally {
				setStepWriting(step.id, false);
			}
		},
		[asksFirst, banner, confirm, gateway, showApplied, store, targetName, toast]
	);

	const setGroupStepState = useCallback(
		({ steps, enabled }: GroupStepStateRequest) => store.getState().openStepStateRun(stepStateRun({ steps, enabled, targetName })),
		[store, targetName]
	);

	const execute = useCallback(
		async ({ args }: BulkRunItem<StepStateArgs>) => {
			const result = await gateway.ops.setStepState({ ids: [args.id], enabled: args.enabled });
			const failure = result.failed[0];
			if (failure) {
				throw new Error(failure.message);
			}
		},
		[gateway]
	);

	const onFinished = useCallback(
		(result: BulkRunResult<StepStateArgs>) => {
			const enabled = result.plan.items[0]?.args.enabled;
			if (enabled !== undefined) {
				showApplied(appliedStepIds(result), enabled);
			}
		},
		[showApplied]
	);

	return useMemo(
		() => ({ toggleStep: (step: RegistrationStep) => void toggleStep(step), setGroupStepState, execute, onFinished }),
		[toggleStep, setGroupStepState, execute, onFinished]
	);
};
