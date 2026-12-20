import { create } from "zustand";

import { lastVisitedAreaItem, recentAreasItem } from "@/shared/storage";
import { type WorkspaceLaunch } from "@/shared/types";

import { useBannerStore } from "./bannerStore";

const RECENT_AREA_LIMIT = 6;

export interface NavigationState {
	currentAreaId: string;
	recentAreaIds: string[];
	highlightedUtilityId: string | null;
	drawerOpen: boolean;
	workspace: WorkspaceLaunch | null;
	previousWorkspaces: WorkspaceLaunch[];
	navigate: (areaId: string, utilityId?: string) => void;
	/** Records an Area in the recent list without going to it, for an Area that opens a Workspace. */
	rememberArea: (areaId: string) => void;
	clearHighlightedUtility: () => void;
	setDrawerOpen: (open: boolean) => void;
	openWorkspace: (workspace: WorkspaceLaunch) => void;
	closeWorkspace: () => void;
}

export const useNavigationStore = create<NavigationState>()((set, get) => ({
	currentAreaId: "",
	recentAreaIds: [],
	highlightedUtilityId: null,
	drawerOpen: false,
	workspace: null,
	previousWorkspaces: [],
	navigate: (areaId, utilityId) => {
		const recentAreaIds = [areaId, ...get().recentAreaIds.filter((id) => id !== areaId)].slice(0, RECENT_AREA_LIMIT);
		set({ currentAreaId: areaId, recentAreaIds, highlightedUtilityId: utilityId ?? null, drawerOpen: false, workspace: null, previousWorkspaces: [] });
		// A banner that follows the user to another screen is only a slower toast.
		useBannerStore.getState().clearBanner();
		void lastVisitedAreaItem.setValue(areaId);
		void recentAreasItem.setValue(recentAreaIds);
	},
	rememberArea: (areaId) => {
		const recentAreaIds = [areaId, ...get().recentAreaIds.filter((id) => id !== areaId)].slice(0, RECENT_AREA_LIMIT);
		set({ recentAreaIds, drawerOpen: false });
		// Deliberately not the last visited Area: a Workspace Area has no component to come back to.
		void recentAreasItem.setValue(recentAreaIds);
	},
	clearHighlightedUtility: () => set({ highlightedUtilityId: null }),
	setDrawerOpen: (drawerOpen) => set({ drawerOpen }),
	openWorkspace: (workspace) => {
		const { workspace: current, previousWorkspaces } = get();
		const previous = current ? [...previousWorkspaces, current].filter(({ id }) => id !== workspace.id) : [];
		set({ workspace, previousWorkspaces: previous, drawerOpen: false });
		useBannerStore.getState().clearBanner();
	},
	closeWorkspace: () => {
		const { previousWorkspaces } = get();
		set({ workspace: previousWorkspaces.at(-1) ?? null, previousWorkspaces: previousWorkspaces.slice(0, -1) });
		useBannerStore.getState().clearBanner();
	},
}));
