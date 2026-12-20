import { type ConnectionTarget, defineGateway, useGateway } from "@/shared/connections";
import { pluginRegistrationOperations } from "@/shared/lib";

export const pluginRegistrationGateway = defineGateway({
	namespace: "pluginRegistration",
	operations: [
		"getRegistration",
		"getStep",
		"getLayers",
		"setStepState",
		"createStep",
		"updateStep",
		"deleteStep",
		"createSecureConfiguration",
		"updateSecureConfiguration",
		"deleteSecureConfiguration",
		"createImage",
		"updateImage",
		"deleteImage",
		"listMessages",
		"listMessagesForTable",
		"listTablesForMessage",
		"listSolutions",
		"getStepSolutions",
		"addStepToSolution",
		"registerPackage",
		"updatePackage",
		"updateAssembly",
		"deletePackage",
		"deleteAssembly",
		"deletePluginType",
	],
	factory: pluginRegistrationOperations,
	timeouts: {
		getRegistration: 90_000,
		setStepState: 120_000,
		listMessages: 90_000,
		registerPackage: 300_000,
		updatePackage: 180_000,
		updateAssembly: 180_000,
		deletePackage: 120_000,
		deleteAssembly: 120_000,
	},
});

export const usePluginRegistrationGateway = (connection: ConnectionTarget) => useGateway(pluginRegistrationGateway, connection);

export type PluginRegistrationGateway = ReturnType<typeof usePluginRegistrationGateway>;
