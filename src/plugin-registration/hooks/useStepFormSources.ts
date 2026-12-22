import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { type ConnectionTarget } from "@/shared/connections";
import { stepBinding, type StepBinding, stepMessageId, withTableColumns } from "@/shared/lib/pluginRegistration";
import { type RegistrationStep, type StepDraft, type StepDraftChange } from "@/shared/types";

import { useMessagesForTable, useStepMessages, useTablesForMessage } from "./useStepMessages";
import { tableColumnsQuery, useTableColumns } from "./useTableColumns";
import { useRegistrationTables, useRegistrationTablesGateway, useTableNames } from "./useTableNames";
import { columnOptions, messageOptions, messagePickerValue, tableOptions } from "../lib";

export const useStepBinding = (connection: ConnectionTarget, original: Pick<RegistrationStep, "message" | "table">, draft: StepDraft): StepBinding => {
	const messages = useStepMessages(connection);
	const messageId = stepMessageId(draft, messages.data);
	const ofMessage = useTablesForMessage(connection, messageId ?? null);
	return useMemo(
		() => stepBinding({ original, draft: { message: draft.message, table: draft.table }, messageId, tables: ofMessage.data }),
		[original, draft.message, draft.table, messageId, ofMessage.data]
	);
};

export const useStepFormSources = (connection: ConnectionTarget, draft: StepDraft) => {
	const queryClient = useQueryClient();
	const tablesGateway = useRegistrationTablesGateway(connection);
	const messages = useStepMessages(connection);
	const messageId = stepMessageId(draft, messages.data);
	const ofTable = useMessagesForTable(connection, draft.table);
	const ofMessage = useTablesForMessage(connection, messageId ?? null);
	const tables = useRegistrationTables(connection);
	const tableNames = useTableNames(connection);
	const columns = useTableColumns(connection, draft.table);

	const messageChoices = useMemo(() => messageOptions(messages.data, ofTable.data), [messages.data, ofTable.data]);
	const tableChoices = useMemo(() => tableOptions({ ofMessage: ofMessage.data, tables: tables.data, tableNames }), [ofMessage.data, tables.data, tableNames]);
	const columnChoices = useMemo(() => columnOptions(columns.data, draft.filteringColumns), [columns.data, draft.filteringColumns]);

	const columnsOfTable = useCallback(
		async (table: string): Promise<StepDraftChange> => {
			const read = await queryClient.fetchQuery(tableColumnsQuery(tablesGateway, table));
			return withTableColumns(
				table,
				read.columns.map((column) => column.logicalName)
			);
		},
		[queryClient, tablesGateway]
	);

	return {
		messages: messages.data ?? [],
		messageValue: messagePickerValue(draft, messageId),
		messageChoices,
		tableChoices,
		columnChoices,
		columnsLoading: columns.isLoading,
		columnsOfTable,
	};
};
