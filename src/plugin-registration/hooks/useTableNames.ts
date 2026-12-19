import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { type ConnectionTarget, defineGateway, useGateway } from "@/shared/connections";
import { queryOperations } from "@/shared/lib";

import { NO_TABLE_NAMES, type TableNames, tableNamesFrom } from "../lib";

export const registrationTablesGateway = defineGateway({
	namespace: "query",
	operations: ["listTables"],
	excluded: ["getTable", "runQuery", "listViews"],
	factory: queryOperations,
	timeouts: { listTables: 90_000 },
});

export const useTableNames = (connection: ConnectionTarget): TableNames => {
	const gateway = useGateway(registrationTablesGateway, connection);
	const tables = useQuery({
		queryKey: gateway.key("listTables"),
		queryFn: () => gateway.ops.listTables(),
		enabled: gateway.ready,
		staleTime: Infinity,
		retry: false,
	});
	return useMemo(() => (tables.data ? tableNamesFrom(tables.data) : NO_TABLE_NAMES), [tables.data]);
};
