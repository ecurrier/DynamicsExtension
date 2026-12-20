import { Spinner } from "@fluentui/react-components";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";

import { pageKeys, usePageQuery } from "@/messaging/client";
import { areasById, moduleForArea, modules, resolveArea, resolveAreaId } from "@/modules";
import { ImpersonationIndicator } from "@/modules/impersonation";
import { AppNavDrawer, AppShell, FailureBanner, HostAccessBanner, TabRecoveryBanner } from "@/shared/components";
import { describeTab, focusTab, openPinnedWindow, openSidePanel, sidePanelSupported, type TabSummary } from "@/shared/extension";
import { useAsyncAction, usePopupLaunch } from "@/shared/hooks";
import { resolveOrgOrigin, tabTooltip } from "@/shared/lib";
import { useBannerStore, useNavigationStore, useSessionStore } from "@/shared/stores";
import { openWorkspaceInTab, useAreaLauncher, WORKSPACE_LABELS, WorkspaceOutlet } from "@/workspaces";

import { AreaOutlet } from "./AreaOutlet";
import { useSessionBootstrap, useTabRecovery } from "./useSessionBootstrap";

const WINDOW_ACCESS_REASON = "This window stays open while you work, but after the page reloads it can only reconnect to the tab with access to the site.";
const PANEL_ACCESS_REASON = "The panel stays open while you move between tabs, so it can only read a site you have granted access to.";

export const App = () => {
	const ready = useSessionBootstrap();
	const queryClient = useQueryClient();
	const launch = usePopupLaunch();
	const tabId = useSessionStore((state) => state.tabId);
	const bridgeStatus = useSessionStore((state) => state.bridgeStatus);
	const tabUrl = useSessionStore((state) => state.tabUrl);
	const currentAreaId = useNavigationStore((state) => state.currentAreaId);
	const failure = useBannerStore((state) => state.banner);
	const drawerOpen = useNavigationStore((state) => state.drawerOpen);
	const recentAreaIds = useNavigationStore((state) => state.recentAreaIds);
	const workspace = useNavigationStore((state) => state.workspace);
	const previousWorkspace = useNavigationStore((state) => state.previousWorkspaces.at(-1));
	const navigate = useNavigationStore((state) => state.navigate);
	const rememberArea = useNavigationStore((state) => state.rememberArea);
	const setDrawerOpen = useNavigationStore((state) => state.setDrawerOpen);
	const closeWorkspace = useNavigationStore((state) => state.closeWorkspace);
	const areaLauncher = useAreaLauncher();
	const openTool = useAsyncAction("Could not open that tool");
	const environment = usePageQuery("settings.getEnvironmentDetails", undefined);
	const pin = useAsyncAction("Could not open Power Tools in a window");
	const goToTab = useAsyncAction("Could not switch to the tab Power Tools is reading");
	const environmentName = environment.data?.environmentName ?? null;
	const [connectedTab, setConnectedTab] = useState<TabSummary | null>(null);
	const [tabMissing, setTabMissing] = useState(false);
	const { choices: recoveryChoices, refresh: refreshRecovery, rebind: rebindTab } = useTabRecovery();
	const rebind = useAsyncAction("Could not connect to that tab");
	const dock = useAsyncAction("Could not open the side panel");

	/** Selecting a `fit: "workspace"` Area opens that Workspace, with no launcher screen in between. */
	const goToArea = useCallback(
		(requestedId: string, utilityId?: string) => {
			const areaId = resolveAreaId(requestedId);
			const target = areasById[areaId];
			if (target?.fit === "workspace" && target.workspace) {
				const workspaceTarget = target.workspace;
				rememberArea(areaId);
				void openTool.run(() => areaLauncher.open(workspaceTarget));
				return;
			}
			navigate(areaId, utilityId);
		},
		[areaLauncher, navigate, openTool, rememberArea]
	);

	const readConnectedTab = useCallback(async () => {
		if (launch.mode === "popup" || tabId === null) {
			return;
		}
		const summary = await describeTab(tabId);
		setConnectedTab(summary);
		setTabMissing(summary === null);
	}, [launch.mode, tabId]);

	useEffect(() => {
		if (launch.mode === "popup" || tabId === null) {
			return;
		}
		let active = true;
		const refresh = () => {
			void describeTab(tabId).then((summary) => {
				if (active) {
					setConnectedTab(summary);
					setTabMissing(summary === null);
				}
			});
		};
		refresh();
		window.addEventListener("focus", refresh);
		return () => {
			active = false;
			window.removeEventListener("focus", refresh);
		};
	}, [launch.mode, tabId]);

	useEffect(() => {
		if (bridgeStatus === "lost") {
			void refreshRecovery();
		}
	}, [bridgeStatus, refreshRecovery]);

	useEffect(() => {
		if (launch.mode === "window") {
			document.title = environmentName ? `Power Tools · ${environmentName}` : "Power Tools";
		}
	}, [launch.mode, environmentName]);

	if (!ready) {
		return <Spinner style={{ padding: "24px" }} />;
	}

	const area = resolveArea(currentAreaId);
	const moduleAreas = moduleForArea(area.id)?.areas.map(({ id, label }) => ({ id, label }));
	const orgOrigin = resolveOrgOrigin(environment.data?.modelDrivenAppUrl ?? null, tabUrl);

	return (
		<>
			<AppNavDrawer
				modules={modules}
				open={drawerOpen}
				selectedAreaId={area.id}
				recentAreaIds={recentAreaIds}
				onOpenChange={setDrawerOpen}
				onNavigate={goToArea}
			/>
			<AppShell
				breadcrumb={area.breadcrumb}
				tooltip={workspace ? undefined : area.tooltip}
				moduleAreas={moduleAreas}
				currentAreaId={area.id}
				onNavigateArea={goToArea}
				onOpenNav={() => setDrawerOpen(true)}
				onBack={workspace ? closeWorkspace : undefined}
				onOpenInTab={workspace ? () => void openTool.run(() => openWorkspaceInTab(workspace)) : undefined}
				backLabel={`Back to ${previousWorkspace ? WORKSPACE_LABELS[previousWorkspace.id] : area.label}`}
				onRefresh={() => {
					if (tabId !== null) {
						void queryClient.invalidateQueries({ queryKey: pageKeys.tab(tabId) });
					}
				}}
				onPin={
					launch.mode === "popup" && tabId !== null
						? () =>
								void pin.run(async () => {
									await openPinnedWindow(tabId);
									window.close();
								})
						: undefined
				}
				onOpenSidePanel={
					launch.mode !== "sidepanel" && tabId !== null && sidePanelSupported() ? () => void dock.run(() => openSidePanel(tabId)) : undefined
				}
				onFocusTab={
					launch.mode !== "popup" && tabId !== null
						? () =>
								void goToTab.run(async () => {
									if (!(await focusTab(tabId))) {
										setTabMissing(true);
										throw new Error("That tab has been closed. Pick another tab in the banner to carry on.");
									}
									await readConnectedTab();
								})
						: undefined
				}
				focusTabTooltip={tabMissing ? tabTooltip(null) : tabTooltip(connectedTab)}
				focusTabDisabled={tabMissing}
				environmentName={environmentName}
				actions={<ImpersonationIndicator />}
				banner={
					bridgeStatus === "lost" ? (
						<TabRecoveryBanner
							variant={launch.mode === "window" ? "lost" : "unbound"}
							choices={recoveryChoices}
							busy={rebind.running}
							onPick={(pickedTabId) => void rebind.run(() => rebindTab(pickedTabId))}
							onRefresh={() => void refreshRecovery()}
						/>
					) : failure ? (
						<FailureBanner />
					) : launch.mode !== "popup" ? (
						<HostAccessBanner origin={orgOrigin} reason={launch.mode === "sidepanel" ? PANEL_ACCESS_REASON : WINDOW_ACCESS_REASON} />
					) : null
				}>
				{workspace ? <WorkspaceOutlet key={workspace.id} workspace={workspace} /> : <AreaOutlet key={area.id} area={area} />}
			</AppShell>
		</>
	);
};
