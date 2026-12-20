import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";

import { type Registration, type RegistrationPart } from "@/shared/types";

import { type PluginRegistrationGateway } from "./usePluginRegistrationGateway";
import { groupReveal, showRow, stepReveal, whenGroupRowShown, whenStepRowShown } from "../lib";
import { type PluginRegistrationState, usePluginRegistrationStoreApi } from "../store";

type Wait = () => () => void;

type Plan<T> = (target: T, registration: Registration, state: PluginRegistrationState) => Wait | null;

const planStep: Plan<string> = (stepId, registration, { grouping, search, filters, showGroups }) => {
	const reveal = stepReveal({ registration, grouping, search, filters, stepId });
	return (
		reveal &&
		(() => {
			showGroups(reveal);
			return whenStepRowShown(stepId, showRow);
		})
	);
};

const planGroup: Plan<RegistrationPart> = (part, registration, { search, filters, showGroups }) => {
	const reveal = groupReveal({ registration, search, filters, part });
	return (
		reveal &&
		(() => {
			showGroups(reveal);
			return whenGroupRowShown(reveal.groupKey, showRow);
		})
	);
};

const useReveal = <T>(gateway: PluginRegistrationGateway, plan: Plan<T>): ((target: T) => boolean) => {
	const queryClient = useQueryClient();
	const store = usePluginRegistrationStoreApi();
	const waiting = useRef<(() => void) | null>(null);

	useEffect(() => () => waiting.current?.(), []);

	return useCallback(
		(target: T): boolean => {
			const registration = queryClient.getQueryData<Registration>(gateway.key("getRegistration"));
			const reveal = registration ? plan(target, registration, store.getState()) : null;
			if (!reveal) {
				return false;
			}
			waiting.current?.();
			waiting.current = reveal();
			return true;
		},
		[gateway, plan, queryClient, store]
	);
};

export const useRevealStep = (gateway: PluginRegistrationGateway) => useReveal(gateway, planStep);

export const useRevealGroup = (gateway: PluginRegistrationGateway) => useReveal(gateway, planGroup);
