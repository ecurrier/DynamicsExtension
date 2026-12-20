import { useEffect } from "react";

import { useAppToast } from "@/shared/components";

import { type PluginRegistrationGateway } from "./usePluginRegistrationGateway";
import { useRevealStep } from "./useReveal";
import { arrivalOf, NOT_ARRIVED_TOAST, type RegistrationRead } from "../lib";
import { usePluginRegistrationStoreApi } from "../store";

export const useArrival = (gateway: PluginRegistrationGateway, { data, isSuccess, isFetching }: RegistrationRead): void => {
	const store = usePluginRegistrationStoreApi();
	const toast = useAppToast();
	const revealStep = useRevealStep(gateway);

	useEffect(() => {
		const { arrivingStepId, endArrival } = store.getState();
		const arrival = arrivalOf(arrivingStepId, { data, isSuccess, isFetching });
		if (arrival.state === "waiting") {
			return;
		}
		endArrival({ found: arrival.state === "found" });
		if (arrival.state === "missing") {
			toast.info(NOT_ARRIVED_TOAST.title, NOT_ARRIVED_TOAST.text);
			return;
		}
		revealStep(arrival.stepId);
	}, [data, isFetching, isSuccess, revealStep, store, toast]);
};
