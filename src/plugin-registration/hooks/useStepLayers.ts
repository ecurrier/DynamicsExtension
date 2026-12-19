import { useQuery } from "@tanstack/react-query";

import { REGISTRATION_COMPONENT_NAMES } from "@/shared/types";

import { type PluginRegistrationGateway } from "./usePluginRegistrationGateway";

export const useStepLayers = (gateway: PluginRegistrationGateway, stepId: string | null) => {
	const request = { id: stepId ?? "", componentName: REGISTRATION_COMPONENT_NAMES.step };
	return useQuery({
		queryKey: gateway.key("getLayers", request),
		queryFn: () => gateway.ops.getLayers(request),
		enabled: gateway.ready && stepId !== null,
		retry: false,
	});
};
