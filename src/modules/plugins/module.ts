import { PlugConnectedSettings20Regular } from "@fluentui/react-icons";

import { type ModuleDefinition } from "@/modules/types";

export const pluginsModule: ModuleDefinition = {
	id: "plugins",
	label: "Plug-ins",
	icon: PlugConnectedSettings20Regular,
	order: 10,
	areas: [
		{
			id: "plugins.registration",
			label: "Registration",
			breadcrumb: ["Plug-ins", "Registration"],
			tooltip: "Read and change the Registration of the page or a saved environment: Packages, Assemblies, Plug-in Types, Plug-in Steps and Images",
			keywords: [
				"plugin",
				"plug-in registration",
				"sdk message processing step",
				"steps",
				"packages",
				"nuget",
				"nupkg",
				"assembly",
				"assemblies",
				"dll",
				"plug-in type",
				"images",
				"run order",
				"register",
				"unregister",
				"enable",
				"disable",
				"update",
				"upload",
				"deploy",
			],
			fit: "workspace",
			workspace: { id: "plugin-registration" },
		},
		{
			id: "plugins.traces",
			label: "Traces",
			breadcrumb: ["Plug-ins", "Traces"],
			tooltip: "Read plug-in trace logs in a full-page viewer. The logging level is a Utilities card.",
			keywords: ["plugin", "trace log", "logs", "logging", "exceptions"],
			requires: "model-driven-app",
			fit: "workspace",
			workspace: { id: "plugin-traces" },
		},
	],
};
