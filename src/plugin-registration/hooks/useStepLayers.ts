import { REGISTRATION_COMPONENT_NAMES } from "@/shared/types";

import { type PluginRegistrationGateway } from "./usePluginRegistrationGateway";
import { useRegistrationLayers } from "./useRegistrationLayers";

export const useStepLayers = (gateway: PluginRegistrationGateway, stepId: string | null) =>
	useRegistrationLayers(gateway, stepId === null ? null : { id: stepId, componentName: REGISTRATION_COMPONENT_NAMES.step });
