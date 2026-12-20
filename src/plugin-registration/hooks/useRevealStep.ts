import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";

import { type Registration } from "@/shared/types";

import { type PluginRegistrationGateway } from "./usePluginRegistrationGateway";
import { showStepRow, stepReveal, whenStepRowShown } from "../lib";
import { usePluginRegistrationStoreApi } from "../store";

export const useRevealStep = (gateway: PluginRegistrationGateway): ((stepId: string) => boolean) => {
	const queryClient = useQueryClient();
	const store = usePluginRegistrationStoreApi();
	const waiting = useRef<(() => void) | null>(null);

	useEffect(() => () => waiting.current?.(), []);

	return useCallback(
		(stepId: string): boolean => {
			const registration = queryClient.getQueryData<Registration>(gateway.key("getRegistration"));
			const { grouping, search, filters, showGroups } = store.getState();
			const reveal = registration ? stepReveal({ registration, grouping, search, filters, stepId }) : null;
			if (!reveal) {
				return false;
			}
			showGroups(reveal);
			waiting.current?.();
			waiting.current = whenStepRowShown(stepId, showStepRow);
			return true;
		},
		[gateway, queryClient, store]
	);
};
