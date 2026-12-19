import { createContext, useContext } from "react";
import { createStore, type StoreApi, useStore } from "zustand";

import { type ConnectionTarget } from "@/shared/connections";
import { NO_STEP_FILTERS } from "@/shared/lib/pluginRegistration";
import { type RegistrationGrouping, type StepFilters } from "@/shared/types";

import { isNarrowed, isStepKey, type StepStateRun } from "./lib";

export interface PluginRegistrationState {
	connection: ConnectionTarget;
	grouping: RegistrationGrouping;
	search: string;
	filters: StepFilters;
	expanded: ReadonlySet<string>;
	closedWhileNarrowed: ReadonlySet<string>;
	writingSteps: ReadonlySet<string>;
	stepStateRun: StepStateRun | null;
	setConnection: (connection: ConnectionTarget) => void;
	setGrouping: (grouping: RegistrationGrouping) => void;
	setSearch: (search: string) => void;
	setFilters: (filters: StepFilters) => void;
	setOpen: (key: string, open: boolean) => void;
	expandAll: (keys: readonly string[]) => void;
	collapseAll: (groupKeys: readonly string[]) => void;
	setStepWriting: (stepId: string, writing: boolean) => void;
	openStepStateRun: (run: StepStateRun) => void;
	closeStepStateRun: () => void;
}

export interface PluginRegistrationInit {
	connection: ConnectionTarget;
	grouping: RegistrationGrouping;
}

const NOTHING: ReadonlySet<string> = new Set();

const withKey = (keys: ReadonlySet<string>, key: string, present: boolean): ReadonlySet<string> => {
	if (keys.has(key) === present) {
		return keys;
	}
	const next = new Set(keys);
	if (present) {
		next.add(key);
	} else {
		next.delete(key);
	}
	return next;
};

export const createPluginRegistrationStore = ({ connection, grouping }: PluginRegistrationInit): StoreApi<PluginRegistrationState> =>
	createStore<PluginRegistrationState>()((set) => ({
		connection,
		grouping,
		search: "",
		filters: NO_STEP_FILTERS,
		expanded: NOTHING,
		closedWhileNarrowed: NOTHING,
		writingSteps: NOTHING,
		stepStateRun: null,
		setConnection: (next) => set({ connection: next, expanded: NOTHING, closedWhileNarrowed: NOTHING, writingSteps: NOTHING, stepStateRun: null }),
		setGrouping: (next) => set({ grouping: next }),
		setSearch: (search) => set({ search, closedWhileNarrowed: NOTHING }),
		setFilters: (filters) => set({ filters, closedWhileNarrowed: NOTHING }),
		setOpen: (key, open) =>
			set((state) =>
				isNarrowed(state) && !isStepKey(key)
					? { closedWhileNarrowed: withKey(state.closedWhileNarrowed, key, !open) }
					: { expanded: withKey(state.expanded, key, open) }
			),
		expandAll: (keys) => set((state) => ({ expanded: new Set([...state.expanded, ...keys]), closedWhileNarrowed: NOTHING })),
		collapseAll: (groupKeys) => set((state) => ({ expanded: NOTHING, closedWhileNarrowed: isNarrowed(state) ? new Set(groupKeys) : NOTHING })),
		setStepWriting: (stepId, writing) => set((state) => ({ writingSteps: withKey(state.writingSteps, stepId, writing) })),
		openStepStateRun: (run) => set({ stepStateRun: run }),
		closeStepStateRun: () => set({ stepStateRun: null }),
	}));

export const PluginRegistrationStoreContext = createContext<StoreApi<PluginRegistrationState> | null>(null);

export const usePluginRegistrationStoreApi = (): StoreApi<PluginRegistrationState> => {
	const store = useContext(PluginRegistrationStoreContext);
	if (!store) {
		throw new Error("The Plug-in Registration store is used outside Plug-in Registration");
	}
	return store;
};

export const usePluginRegistration = <T>(selector: (state: PluginRegistrationState) => T): T => useStore(usePluginRegistrationStoreApi(), selector);
