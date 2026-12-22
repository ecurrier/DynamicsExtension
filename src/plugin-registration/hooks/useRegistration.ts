import { useQuery } from "@tanstack/react-query";

import { type PluginRegistrationGateway } from "./usePluginRegistrationGateway";

export const useRegistration = (gateway: PluginRegistrationGateway) =>
	useQuery({
		queryKey: gateway.key("getRegistration"),
		queryFn: () => gateway.ops.getRegistration(),
		enabled: gateway.ready,
		retry: false,
	});
