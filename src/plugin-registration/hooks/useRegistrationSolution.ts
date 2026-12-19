import { queryOptions, useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { type ConnectionTarget } from "@/shared/connections";
import { describeError, originOf } from "@/shared/lib";
import { registrationSolutionsItem, useStorageItem, useStorageUpdate } from "@/shared/storage";
import { useSessionStore } from "@/shared/stores";
import { type RegistrationSolution } from "@/shared/types";

import { type PluginRegistrationGateway, usePluginRegistrationGateway } from "./usePluginRegistrationGateway";
import { chosenSolution, DEFAULT_REGISTRATION_SOLUTION, storedSolution, withSolutionChoice } from "../lib";

const SOLUTIONS_STALE_TIME = 5 * 60_000;

const NO_SOLUTIONS: readonly RegistrationSolution[] = [DEFAULT_REGISTRATION_SOLUTION];

export interface RegistrationSolutionChoice {
	solution: RegistrationSolution;
	solutions: readonly RegistrationSolution[];
	ready: boolean;
	loading: boolean;
	error: string | null;
	forgotten: string | null;
	canChoose: boolean;
	setSolution: (uniqueName: string) => void;
}

export const registrationSolutionsQuery = (gateway: PluginRegistrationGateway) =>
	queryOptions({
		queryKey: gateway.key("listSolutions"),
		queryFn: () => gateway.ops.listSolutions(),
		enabled: gateway.ready,
		staleTime: SOLUTIONS_STALE_TIME,
		retry: false,
	});

export const useRegistrationSolution = (connection: ConnectionTarget): RegistrationSolutionChoice => {
	const gateway = usePluginRegistrationGateway(connection);
	const tabUrl = useSessionStore((state) => state.tabUrl);
	const origin = gateway.mode === "environment" ? originOf(gateway.environment?.modelDrivenAppUrl.trim()) : originOf(tabUrl);
	const choices = useStorageItem(registrationSolutionsItem);
	const { mutate } = useStorageUpdate(registrationSolutionsItem);
	const solutions = useQuery(registrationSolutionsQuery(gateway));
	const stored = storedSolution(choices.data, origin);
	const choice = useMemo(() => chosenSolution({ stored, solutions: solutions.data }), [stored, solutions.data]);
	const setSolution = useCallback(
		(uniqueName: string) => {
			if (origin !== null) {
				mutate((current) => withSolutionChoice(current, origin, uniqueName));
			}
		},
		[origin, mutate]
	);

	return useMemo(
		() => ({
			solution: choice.solution,
			solutions: solutions.data ?? NO_SOLUTIONS,
			ready: choices.isSuccess && solutions.isSuccess,
			loading: solutions.isLoading,
			error: solutions.isError ? describeError(solutions.error) : null,
			forgotten: choice.forgotten,
			canChoose: origin !== null && choices.isSuccess && solutions.isSuccess,
			setSolution,
		}),
		[choice, solutions.data, solutions.isSuccess, solutions.isLoading, solutions.isError, solutions.error, choices.isSuccess, origin, setSolution]
	);
};
