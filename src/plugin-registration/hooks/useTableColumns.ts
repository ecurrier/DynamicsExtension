import { queryOptions, skipToken, useQuery } from "@tanstack/react-query";

import { type ConnectionTarget } from "@/shared/connections";
import { type QueryColumn, type QueryTable } from "@/shared/types";

import { KEPT_FOR_THE_VISIT } from "./useStepMessages";
import { type RegistrationTablesGateway, useRegistrationTablesGateway } from "./useTableNames";

const columnsOf = (table: QueryTable): QueryColumn[] => table.columns;

export const tableColumnsQuery = (gateway: RegistrationTablesGateway, table: string | null) =>
	queryOptions({
		queryKey: gateway.key("getTable", { logicalName: table }),
		queryFn: table === null ? skipToken : () => gateway.ops.getTable({ logicalName: table }),
		select: columnsOf,
		enabled: gateway.ready,
		...KEPT_FOR_THE_VISIT,
	});

export const useTableColumns = (connection: ConnectionTarget, table: string | null) =>
	useQuery(tableColumnsQuery(useRegistrationTablesGateway(connection), table));
