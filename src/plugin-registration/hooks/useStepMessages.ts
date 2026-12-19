import { queryOptions, skipToken, useQuery } from "@tanstack/react-query";

import { type ConnectionTarget } from "@/shared/connections";

import { type PluginRegistrationGateway, usePluginRegistrationGateway } from "./usePluginRegistrationGateway";

export const KEPT_FOR_THE_VISIT = { staleTime: Infinity, gcTime: Infinity, retry: false } as const;

export const stepMessagesQuery = (gateway: PluginRegistrationGateway) =>
	queryOptions({
		queryKey: gateway.key("listMessages"),
		queryFn: () => gateway.ops.listMessages(),
		enabled: gateway.ready,
		...KEPT_FOR_THE_VISIT,
	});

export const messagesForTableQuery = (gateway: PluginRegistrationGateway, table: string | null) =>
	queryOptions({
		queryKey: gateway.key("listMessagesForTable", { table }),
		queryFn: table === null ? skipToken : () => gateway.ops.listMessagesForTable({ table }),
		enabled: gateway.ready,
		...KEPT_FOR_THE_VISIT,
	});

export const tablesForMessageQuery = (gateway: PluginRegistrationGateway, messageId: string | null) =>
	queryOptions({
		queryKey: gateway.key("listTablesForMessage", { messageId }),
		queryFn: messageId === null ? skipToken : () => gateway.ops.listTablesForMessage({ messageId }),
		enabled: gateway.ready,
		...KEPT_FOR_THE_VISIT,
	});

export const useStepMessages = (connection: ConnectionTarget) => useQuery(stepMessagesQuery(usePluginRegistrationGateway(connection)));

export const useMessagesForTable = (connection: ConnectionTarget, table: string | null) =>
	useQuery(messagesForTableQuery(usePluginRegistrationGateway(connection), table));

export const useTablesForMessage = (connection: ConnectionTarget, messageId: string | null) =>
	useQuery(tablesForMessageQuery(usePluginRegistrationGateway(connection), messageId));
