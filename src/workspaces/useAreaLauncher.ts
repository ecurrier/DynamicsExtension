import { useCallback } from "react";

import { usePageQuery } from "@/messaging/client";
import { type AreaWorkspace } from "@/modules/types";
import { type ConnectionTarget } from "@/shared/connections";
import { ensureHostAccess } from "@/shared/extension";
import { resolveOrgOrigin } from "@/shared/lib";
import { useSessionStore } from "@/shared/stores";
import { type TraceLaunchFilter, type WorkspaceLaunch, type WorkspaceTarget } from "@/shared/types";

import { type AreaLaunchContext, areaWorkspaceLaunch, registeredStepLaunch, tracesLaunch } from "./areaLaunch";
import { useWorkspaceLauncher } from "./useWorkspaceLauncher";

/**
 * Opens the Workspace a `fit: "workspace"` Area stands for, or the Workspace a link leads to: in
 * place in the pinned window, in a browser tab from everywhere else.
 */
export const useAreaLauncher = () => {
	const tabId = useSessionStore((state) => state.tabId);
	const tabUrl = useSessionStore((state) => state.tabUrl);
	const pageContext = usePageQuery("global.getPageContext", undefined);
	const details = usePageQuery("settings.getEnvironmentDetails", undefined);
	const { canOpenInWindow, open: openWorkspace } = useWorkspaceLauncher();

	const launchContext = useCallback(
		(): AreaLaunchContext => ({
			tabId,
			orgOrigin: resolveOrgOrigin(details.data?.modelDrivenAppUrl ?? null, tabUrl),
			environmentName: details.data?.environmentName ?? null,
			pageReady: tabId !== null && pageContext.data === "model-driven-app",
			now: new Date().toISOString(),
		}),
		[details.data, pageContext.data, tabId, tabUrl]
	);

	const openLaunch = useCallback(
		async (launch: WorkspaceLaunch | null, to?: WorkspaceTarget): Promise<void> => {
			if (!launch) {
				throw new Error("Open a model-driven app in the active tab first");
			}
			if (launch.id === "plugin-traces") {
				// First, so the click that opened the Workspace still counts as the gesture Chrome
				// wants for a permission prompt. The Workspace also asks again if this is refused.
				await ensureHostAccess([`${launch.launch.orgOrigin}/*`]);
			}
			await openWorkspace(launch, to ?? (canOpenInWindow ? "window" : "tab"));
		},
		[canOpenInWindow, openWorkspace]
	);

	const open = useCallback(
		(target: AreaWorkspace, to?: WorkspaceTarget) => openLaunch(areaWorkspaceLaunch(target, launchContext()), to),
		[launchContext, openLaunch]
	);

	const openRegisteredStep = useCallback(
		(step: { stepId: string; connection: ConnectionTarget }) => openLaunch(registeredStepLaunch(step, launchContext())),
		[launchContext, openLaunch]
	);

	const openTraces = useCallback((filter: TraceLaunchFilter) => openLaunch(tracesLaunch(filter, launchContext())), [launchContext, openLaunch]);

	return { canOpenInWindow, open, openRegisteredStep, openTraces };
};
