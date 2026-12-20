import { originOf } from "@/shared/lib";
import { useSessionStore } from "@/shared/stores";

import { type PluginRegistrationGateway } from "./usePluginRegistrationGateway";

export const useRegistrationOrigin = (gateway: PluginRegistrationGateway): string | null => {
	const tabUrl = useSessionStore((state) => state.tabUrl);
	return gateway.mode === "environment" ? originOf(gateway.environment?.modelDrivenAppUrl.trim()) : originOf(tabUrl);
};
