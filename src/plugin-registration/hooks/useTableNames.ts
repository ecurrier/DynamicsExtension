import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { type ConnectionTarget, defineGateway, useGateway } from "@/shared/connections";
import { queryOperations } from "@/shared/lib";

import { NO_TABLE_NAMES, type TableNames, tableNamesFrom } from "../lib";

export const registrationTablesGateway = defineGateway({
	namespace: "query",
	operations: ["listTables", "getTable"],
	excluded: ["runQuery", "listViews"],
	factory: queryOperations,
	timeouts: { listTables: 90_000, getTable: 90_000 },
});

export const useRegistrationTablesGateway = (connection: ConnectionTarget) => useGateway(registrationTablesGateway, connection);

export type RegistrationTablesGateway = ReturnType<typeof useRegistrationTablesGateway>;

export const useRegistrationTables = (connection: ConnectionTarget) => {
	const gateway = useRegistrationTablesGateway(connection);
	return useQuery({
		queryKey: gateway.key("listTables"),
		queryFn: () => gateway.ops.listTables(),
		enabled: gateway.ready,
		staleTime: Infinity,
		retry: false,
	});
};

export const useTableNames = (connection: ConnectionTarget): TableNames => {
	const tables = useRegistrationTables(connection);
	return useMemo(() => (tables.data ? tableNamesFrom(tables.data) : NO_TABLE_NAMES), [tables.data]);
};
