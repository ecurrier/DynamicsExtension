import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { AppProviders } from "@/app";
import { PluginRegistrationApp, usePluginRegistrationBootstrap } from "@/plugin-registration";

import "@/plugin-registration/plugin-registration.css";

const Root = () => <PluginRegistrationApp status={usePluginRegistrationBootstrap()} />;

createRoot(document.getElementById("root")!).render(
	<StrictMode>
		<AppProviders>
			<Root />
		</AppProviders>
	</StrictMode>
);
