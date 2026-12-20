import { createContext, useContext } from "react";
import { createStore, type StoreApi, useStore } from "zustand";

import { type ConnectionTarget } from "@/shared/connections";
import { type PickedFile } from "@/shared/lib";
import { applyStepDraftChange, NO_STEP_FILTERS } from "@/shared/lib/pluginRegistration";
import {
	type RegistrationGrouping,
	type RegistrationStep,
	type RegistrationStepDetails,
	type StepDraftChange,
	type StepFilters,
	type StepRegisterOutcome,
	type StepSaveWrite,
} from "@/shared/types";

import {
	type GroupReveal,
	isNarrowed,
	isStepKey,
	openedRegisterModal,
	openedStepModal,
	type RegisterModal,
	type RegisterModalOpening,
	type RegisterPackageModal,
	registeredStepModal,
	type StepModal,
	type StepReveal,
	type StepStateRun,
	type UnregisterRun,
	type UpdateModal,
	type UpdateTarget,
	withSavedImages,
	withStepDetails,
} from "./lib";

export type StepModalPatch = Partial<Pick<StepModal, "busy" | "failure" | "wrote" | "secureConfiguration">>;

export type RegisterModalPatch = Partial<Pick<RegisterModal, "busy" | "failure">>;

export type UpdateModalPatch = Partial<Pick<UpdateModal, "busy" | "failure">>;

export type RegisterPackageModalPatch = Partial<Pick<RegisterPackageModal, "busy" | "failure">>;

export type StepRegisteredInPart = Extract<StepRegisterOutcome, { state: "registeredInPart" }>;

export interface PluginRegistrationState {
	connection: ConnectionTarget;
	grouping: RegistrationGrouping;
	rememberedGrouping: RegistrationGrouping;
	arrivingStepId: string | null;
	search: string;
	filters: StepFilters;
	expanded: ReadonlySet<string>;
	closedWhileNarrowed: ReadonlySet<string>;
	writingSteps: ReadonlySet<string>;
	stepStateRun: StepStateRun | null;
	stepModal: StepModal | null;
	registerModal: RegisterModal | null;
	registerPackageModal: RegisterPackageModal | null;
	updateModal: UpdateModal | null;
	unregisterRun: UnregisterRun | null;
	setConnection: (connection: ConnectionTarget) => void;
	setGrouping: (grouping: RegistrationGrouping) => void;
	setSearch: (search: string) => void;
	setFilters: (filters: StepFilters) => void;
	setOpen: (key: string, open: boolean) => void;
	expandAll: (keys: readonly string[]) => void;
	collapseAll: (groupKeys: readonly string[]) => void;
	showGroups: (reveal: StepReveal | GroupReveal) => void;
	endArrival: (arrival: { found: boolean }) => void;
	setStepWriting: (stepId: string, writing: boolean) => void;
	openStepStateRun: (run: StepStateRun) => void;
	closeStepStateRun: () => void;
	openStepModal: (step: RegistrationStep) => number;
	closeStepModal: (visit?: number) => void;
	changeStepDraft: (visit: number, change: StepDraftChange) => void;
	patchStepModal: (visit: number, patch: StepModalPatch) => void;
	loadStepDetails: (visit: number, details: RegistrationStepDetails | null) => void;
	keepSavedImages: (visit: number, writes: { saved: readonly StepSaveWrite[]; created: ReadonlyMap<string, string> }) => void;
	openRegisterModal: (opening: RegisterModalOpening) => number;
	closeRegisterModal: (visit?: number) => void;
	changeRegisterDraft: (visit: number, change: StepDraftChange) => void;
	patchRegisterModal: (visit: number, patch: RegisterModalPatch) => void;
	continueInStepModal: (visit: number, outcome: StepRegisteredInPart) => number | null;
	openRegisterPackageModal: () => number;
	closeRegisterPackageModal: (visit?: number) => void;
	patchRegisterPackageModal: (visit: number, patch: RegisterPackageModalPatch) => void;
	openUpdateModal: (target: UpdateTarget, file?: PickedFile | null) => number;
	closeUpdateModal: (visit?: number) => void;
	patchUpdateModal: (visit: number, patch: UpdateModalPatch) => void;
	openUnregisterRun: (run: UnregisterRun) => void;
	closeUnregisterRun: () => void;
}

export interface PluginRegistrationInit {
	connection: ConnectionTarget;
	grouping: RegistrationGrouping;
	arrivingStepId?: string | null;
}

const ARRIVAL_GROUPING: RegistrationGrouping = "assembly";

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

const withoutKeys = (keys: ReadonlySet<string>, removed: readonly string[]): ReadonlySet<string> =>
	removed.some((key) => keys.has(key)) ? new Set([...keys].filter((key) => !removed.includes(key))) : keys;

const inVisit = (state: PluginRegistrationState, visit: number, change: (modal: StepModal) => StepModal): Partial<PluginRegistrationState> =>
	state.stepModal?.visit === visit ? { stepModal: change(state.stepModal) } : {};

const inRegisterVisit = (state: PluginRegistrationState, visit: number, change: (modal: RegisterModal) => RegisterModal): Partial<PluginRegistrationState> =>
	state.registerModal?.visit === visit ? { registerModal: change(state.registerModal) } : {};

export const createPluginRegistrationStore = ({ connection, grouping, arrivingStepId = null }: PluginRegistrationInit): StoreApi<PluginRegistrationState> => {
	let visits = 0;
	return createStore<PluginRegistrationState>()((set, get) => ({
		connection,
		grouping,
		rememberedGrouping: grouping,
		arrivingStepId,
		search: "",
		filters: NO_STEP_FILTERS,
		expanded: NOTHING,
		closedWhileNarrowed: NOTHING,
		writingSteps: NOTHING,
		stepStateRun: null,
		stepModal: null,
		registerModal: null,
		registerPackageModal: null,
		updateModal: null,
		unregisterRun: null,
		setConnection: (next) =>
			set({
				connection: next,
				arrivingStepId: null,
				expanded: NOTHING,
				closedWhileNarrowed: NOTHING,
				writingSteps: NOTHING,
				stepStateRun: null,
				stepModal: null,
				registerModal: null,
				registerPackageModal: null,
				updateModal: null,
				unregisterRun: null,
			}),
		setGrouping: (next) => set({ grouping: next, rememberedGrouping: next }),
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
		showGroups: ({ groupKeys, widen, ...reveal }) =>
			set((state) => ({
				...("grouping" in reveal ? { grouping: reveal.grouping, rememberedGrouping: reveal.grouping } : {}),
				expanded: new Set([...state.expanded, ...groupKeys]),
				closedWhileNarrowed: widen ? NOTHING : withoutKeys(state.closedWhileNarrowed, groupKeys),
				...(widen ? { search: "", filters: NO_STEP_FILTERS } : {}),
			})),
		endArrival: ({ found }) => set({ arrivingStepId: null, ...(found ? { grouping: ARRIVAL_GROUPING } : {}) }),
		setStepWriting: (stepId, writing) => set((state) => ({ writingSteps: withKey(state.writingSteps, stepId, writing) })),
		openStepStateRun: (run) => set({ stepStateRun: run }),
		closeStepStateRun: () => set({ stepStateRun: null }),
		openStepModal: (step) => {
			visits += 1;
			set({ stepModal: openedStepModal(visits, step), registerModal: null });
			return visits;
		},
		closeStepModal: (visit) => set((state) => (visit === undefined || state.stepModal?.visit === visit ? { stepModal: null } : {})),
		changeStepDraft: (visit, change) => set((state) => inVisit(state, visit, (modal) => ({ ...modal, draft: applyStepDraftChange(modal.draft, change) }))),
		patchStepModal: (visit, patch) => set((state) => inVisit(state, visit, (modal) => ({ ...modal, ...patch }))),
		loadStepDetails: (visit, details) => set((state) => inVisit(state, visit, (modal) => withStepDetails(modal, details))),
		keepSavedImages: (visit, writes) => set((state) => inVisit(state, visit, (modal) => withSavedImages(modal, writes))),
		openRegisterModal: (opening) => {
			visits += 1;
			set({ registerModal: openedRegisterModal(visits, opening), stepModal: null });
			return visits;
		},
		closeRegisterModal: (visit) => set((state) => (visit === undefined || state.registerModal?.visit === visit ? { registerModal: null } : {})),
		changeRegisterDraft: (visit, change) =>
			set((state) => inRegisterVisit(state, visit, (modal) => ({ ...modal, draft: applyStepDraftChange(modal.draft, change) }))),
		patchRegisterModal: (visit, patch) => set((state) => inRegisterVisit(state, visit, (modal) => ({ ...modal, ...patch }))),
		continueInStepModal: (visit, outcome) => {
			const current = get().registerModal;
			if (current?.visit !== visit) {
				return null;
			}
			visits += 1;
			set({ registerModal: null, stepModal: registeredStepModal({ visit: visits, draft: current.draft, outcome }) });
			return visits;
		},
		openRegisterPackageModal: () => {
			visits += 1;
			set({ registerPackageModal: { visit: visits, busy: null, failure: null } });
			return visits;
		},
		closeRegisterPackageModal: (visit) =>
			set((state) => (visit === undefined || state.registerPackageModal?.visit === visit ? { registerPackageModal: null } : {})),
		patchRegisterPackageModal: (visit, patch) =>
			set((state) => (state.registerPackageModal?.visit === visit ? { registerPackageModal: { ...state.registerPackageModal, ...patch } } : {})),
		openUpdateModal: (target, file = null) => {
			visits += 1;
			set({ registerPackageModal: null, updateModal: { visit: visits, target, file, busy: null, failure: null } });
			return visits;
		},
		closeUpdateModal: (visit) => set((state) => (visit === undefined || state.updateModal?.visit === visit ? { updateModal: null } : {})),
		patchUpdateModal: (visit, patch) => set((state) => (state.updateModal?.visit === visit ? { updateModal: { ...state.updateModal, ...patch } } : {})),
		openUnregisterRun: (run) => set({ unregisterRun: run }),
		closeUnregisterRun: () => set({ unregisterRun: null }),
	}));
};

export const PluginRegistrationStoreContext = createContext<StoreApi<PluginRegistrationState> | null>(null);

export const usePluginRegistrationStoreApi = (): StoreApi<PluginRegistrationState> => {
	const store = useContext(PluginRegistrationStoreContext);
	if (!store) {
		throw new Error("The Plug-in Registration store is used outside Plug-in Registration");
	}
	return store;
};

export const usePluginRegistration = <T>(selector: (state: PluginRegistrationState) => T): T => useStore(usePluginRegistrationStoreApi(), selector);
