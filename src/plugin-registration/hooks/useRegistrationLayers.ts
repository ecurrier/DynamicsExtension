import { useQuery } from "@tanstack/react-query";

import { type RegistrationLayersRequest } from "@/shared/types";

import { type PluginRegistrationGateway } from "./usePluginRegistrationGateway";

const NO_REQUEST = { id: "", componentName: "PluginPackage" } as const;

export const useRegistrationLayers = (gateway: PluginRegistrationGateway, request: RegistrationLayersRequest | null) =>
	useQuery({
		queryKey: gateway.key("getLayers", request),
		queryFn: () => gateway.ops.getLayers(request ?? NO_REQUEST),
		enabled: gateway.ready && request !== null,
		retry: false,
	});
