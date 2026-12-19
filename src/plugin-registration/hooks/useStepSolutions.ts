import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { describeError } from "@/shared/lib";

import { type PluginRegistrationGateway } from "./usePluginRegistrationGateway";

export const useStepSolutions = (gateway: PluginRegistrationGateway, stepId: string) => {
	const queryClient = useQueryClient();
	const queryKey = gateway.key("getStepSolutions", { id: stepId });
	const solutions = useQuery({
		queryKey,
		queryFn: () => gateway.ops.getStepSolutions({ id: stepId }),
		enabled: gateway.ready,
		staleTime: 0,
		retry: false,
	});
	const addition = useMutation({
		mutationFn: (solution: string) => gateway.ops.addStepToSolution({ id: stepId, solution }),
		meta: { silent: true },
		onSuccess: () => queryClient.invalidateQueries({ queryKey }),
	});

	return {
		solutions: solutions.data,
		loading: solutions.isLoading,
		readError: solutions.isError ? describeError(solutions.error) : null,
		adding: addition.isPending,
		addError: addition.isError ? describeError(addition.error) : null,
		addTo: (solution: string, onAdded?: () => void) => addition.mutate(solution, { onSuccess: onAdded }),
	};
};
