import { createContext, useContext } from "react";
import { createStore, type StoreApi, useStore } from "zustand";

import { type ConnectionTarget } from "@/shared/connections";
import { type RegistrationGrouping } from "@/shared/types";

import { isSearching, isStepKey } from "./lib";

export interface PluginRegistrationState {
	connection: ConnectionTarget;
	grouping: RegistrationGrouping;
	search: string;
	expanded: ReadonlySet<string>;
	closedInSearch: ReadonlySet<string>;
	setConnection: (connection: ConnectionTarget) => void;
	setGrouping: (grouping: RegistrationGrouping) => void;
	setSearch: (search: string) => void;
	setOpen: (key: string, open: boolean) => void;
	expandAll: (keys: readonly string[]) => void;
	collapseAll: (groupKeys: readonly string[]) => void;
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
		expanded: NOTHING,
		closedInSearch: NOTHING,
		setConnection: (next) => set({ connection: next, expanded: NOTHING, closedInSearch: NOTHING }),
		setGrouping: (next) => set({ grouping: next }),
		setSearch: (search) => set({ search, closedInSearch: NOTHING }),
		setOpen: (key, open) =>
			set((state) =>
				isSearching(state.search) && !isStepKey(key)
					? { closedInSearch: withKey(state.closedInSearch, key, !open) }
					: { expanded: withKey(state.expanded, key, open) }
			),
		expandAll: (keys) => set((state) => ({ expanded: new Set([...state.expanded, ...keys]), closedInSearch: NOTHING })),
		collapseAll: (groupKeys) => set((state) => ({ expanded: NOTHING, closedInSearch: isSearching(state.search) ? new Set(groupKeys) : NOTHING })),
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
