import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef } from "react";

import { unregisterExecutor, unregisterPlan, withoutUnregistered } from "@/shared/lib/pluginRegistration";
import {
	type BulkRunItem,
	type BulkRunNote,
	type BulkRunResult,
	type Registration,
	type UnregisterItem,
	type UnregisterParent,
	type UnregisterTarget,
} from "@/shared/types";

import { type PluginRegistrationGateway } from "./usePluginRegistrationGateway";
import { focusGroupRow, unregisteredBy, unregisterRun } from "../lib";
import { usePluginRegistrationStoreApi } from "../store";

const THIS_ENVIRONMENT = "this environment";

type Executor = (item: UnregisterItem) => Promise<BulkRunNote | undefined>;

export const useUnregister = (gateway: PluginRegistrationGateway) => {
	const queryClient = useQueryClient();
	const store = usePluginRegistrationStoreApi();
	const executor = useRef<Executor | null>(null);
	const openedFrom = useRef<string | null>(null);
	const targetName = gateway.environment?.name ?? THIS_ENVIRONMENT;

	const deleteParent = useCallback(
		({ kind, id }: UnregisterParent): Promise<void> => {
			switch (kind) {
				case "package":
					return gateway.ops.deletePackage({ id });
				case "assembly":
					return gateway.ops.deleteAssembly({ id });
				case "pluginType":
					return gateway.ops.deletePluginType({ id });
			}
		},
		[gateway]
	);

	const openUnregister = useCallback(
		(target: UnregisterTarget, groupKey: string) => {
			const registration = queryClient.getQueryData<Registration>(gateway.key("getRegistration"));
			const plan = registration ? unregisterPlan(registration, target) : null;
			if (!plan) {
				return;
			}
			executor.current = unregisterExecutor(plan, { deleteStep: (id) => gateway.ops.deleteStep({ id }), deleteParent });
			openedFrom.current = groupKey;
			store.getState().openUnregisterRun(unregisterRun({ plan, targetName }));
		},
		[deleteParent, gateway, queryClient, store, targetName]
	);

	const executeUnregister = useCallback(async ({ args }: BulkRunItem<UnregisterItem>) => executor.current?.(args), []);

	const onUnregistered = useCallback(
		(result: BulkRunResult<UnregisterItem>) => {
			const queryKey = gateway.key("getRegistration");
			const gone = unregisteredBy(result);
			queryClient.setQueryData<Registration>(queryKey, (current) => (current ? withoutUnregistered(current, gone) : current));
			void queryClient.invalidateQueries({ queryKey });
		},
		[gateway, queryClient]
	);

	const returnFromUnregister = useCallback(() => {
		if (openedFrom.current !== null) {
			focusGroupRow(openedFrom.current);
		}
		openedFrom.current = null;
	}, []);

	return useMemo(
		() => ({ openUnregister, executeUnregister, onUnregistered, returnFromUnregister }),
		[openUnregister, executeUnregister, onUnregistered, returnFromUnregister]
	);
};
