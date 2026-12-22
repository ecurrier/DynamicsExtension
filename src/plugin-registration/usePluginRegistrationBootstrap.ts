import { useEffect, useState } from "react";

import { ensurePageBridge } from "@/messaging/client";
import { type ConnectionTarget } from "@/shared/connections";
import { getTabById } from "@/shared/extension";
import { pluginRegistrationLaunchItem } from "@/shared/storage";
import { useSessionStore } from "@/shared/stores";
import { type PluginRegistrationLaunch } from "@/shared/types";

export type PluginRegistrationBootstrapStatus = { kind: "loading" } | { kind: "missing"; reason: string } | { kind: "ready"; launch: PluginRegistrationLaunch };

export const usePluginRegistrationBootstrap = () => {
	const [status, setStatus] = useState<PluginRegistrationBootstrapStatus>({ kind: "loading" });
	const setTab = useSessionStore((state) => state.setTab);
	const setBridgeStatus = useSessionStore((state) => state.setBridgeStatus);

	useEffect(() => {
		let active = true;
		const run = async () => {
			const launch = await pluginRegistrationLaunchItem.getValue().catch(() => null);
			if (!active) {
				return;
			}
			if (!launch) {
				setStatus({ kind: "missing", reason: "Open this from Plug-ins, Registration in the Power Tools navigation." });
				return;
			}
			if (launch.tabId === null) {
				setBridgeStatus("unavailable");
			} else {
				try {
					await ensurePageBridge(launch.tabId);
					const tab = await getTabById(launch.tabId);
					if (active) {
						setTab(launch.tabId, tab?.url ?? null);
						setBridgeStatus("ready");
					}
				} catch {
					if (active) {
						setBridgeStatus("unavailable");
					}
				}
			}
			if (active) {
				setStatus({ kind: "ready", launch });
			}
		};
		void run();
		return () => {
			active = false;
		};
	}, [setBridgeStatus, setTab]);

	return status;
};

export const connectionFor = (launch: PluginRegistrationLaunch): ConnectionTarget =>
	launch.environmentId ? { kind: "environment", environmentId: launch.environmentId } : { kind: "page" };
