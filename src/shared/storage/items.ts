import { storage, type WxtStorageItem } from "wxt/utils/storage";

import { EMPTY_FEEDBACK_DRAFT, type FeedbackDraft } from "@/shared/lib/feedback";
import {
	type CodegenPreferences,
	EMPTY_CODEGEN_PREFERENCES,
	type ImpersonationStates,
	type PluginRegistrationLaunch,
	type QueryBuilderLaunch,
	type RegistrationGrouping,
	type RegistrationSolutionChoices,
	type ResultsShare,
	type TemplateDefaults,
	type SchemaToolsLaunch,
	type SecurityToolsLaunch,
	type Templates,
	type TraceViewerLaunch,
	type TransporterLaunch,
} from "@/shared/types";

import {
	type AccessTokens,
	DEFAULT_SETTINGS,
	EMPTY_FORM_PRESETS,
	type Environment,
	type Environments,
	type ExtensionSettings,
	type FormPresetsByContext,
	type QueryHistory,
	type ServicePrincipals,
	type StoredQueries,
	type WorkingQuery,
} from "./schema";

export type StorageItem<T> = WxtStorageItem<T, Record<string, unknown>>;

export const schemaVersionItem: StorageItem<number> = storage.defineItem<number, Record<string, unknown>>("local:schemaVersion", { fallback: 0 });

type StoredEnvironments = Record<string, Record<string, unknown>>;

const withCredentialFields = (environments: StoredEnvironments): StoredEnvironments =>
	Object.fromEntries(Object.entries(environments).map(([id, environment]) => [id, { notes: "", credentials: null, ...environment }]));

const withPrincipalAndAlertFields = (environments: StoredEnvironments): Environments =>
	Object.fromEntries(
		Object.entries(environments).map(([id, environment]) => [id, { servicePrincipalId: null, alert: null, ...environment } as unknown as Environment])
	);

export const environmentsItem: StorageItem<Environments> = storage.defineItem<Environments, Record<string, unknown>>("local:environments", {
	fallback: {},
	version: 3,
	migrations: { 2: withCredentialFields, 3: withPrincipalAndAlertFields },
});

export const servicePrincipalsItem: StorageItem<ServicePrincipals> = storage.defineItem<ServicePrincipals, Record<string, unknown>>("local:servicePrincipals", {
	fallback: {},
	version: 1,
});

export const formPresetsItem: StorageItem<FormPresetsByContext> = storage.defineItem<FormPresetsByContext, Record<string, unknown>>("local:formPresets", {
	fallback: EMPTY_FORM_PRESETS,
	version: 1,
});

export const settingsItem: StorageItem<ExtensionSettings> = storage.defineItem<ExtensionSettings, Record<string, unknown>>("local:settings", {
	fallback: DEFAULT_SETTINGS,
	version: 1,
});

export const lastVisitedAreaItem: StorageItem<string | null> = storage.defineItem<string | null, Record<string, unknown>>("local:lastVisitedArea", {
	fallback: null,
});

export const recentAreasItem: StorageItem<string[]> = storage.defineItem<string[], Record<string, unknown>>("local:recentAreas", {
	fallback: [],
});

export const resultsShareItem: StorageItem<ResultsShare | null> = storage.defineItem<ResultsShare | null, Record<string, unknown>>("session:resultsShare", {
	fallback: null,
});

export const accessTokensItem: StorageItem<AccessTokens> = storage.defineItem<AccessTokens, Record<string, unknown>>("session:accessTokens", { fallback: {} });

export const impersonationItem: StorageItem<ImpersonationStates> = storage.defineItem<ImpersonationStates, Record<string, unknown>>("session:impersonation", {
	fallback: {},
});

export const traceViewerLaunchItem: StorageItem<TraceViewerLaunch | null> = storage.defineItem<TraceViewerLaunch | null, Record<string, unknown>>(
	"session:traceViewerLaunch",
	{ fallback: null }
);

export const securityToolsLaunchItem: StorageItem<SecurityToolsLaunch | null> = storage.defineItem<SecurityToolsLaunch | null, Record<string, unknown>>(
	"session:securityToolsLaunch",
	{ fallback: null }
);

export const schemaToolsLaunchItem: StorageItem<SchemaToolsLaunch | null> = storage.defineItem<SchemaToolsLaunch | null, Record<string, unknown>>(
	"session:schemaToolsLaunch",
	{ fallback: null }
);

export const queryBuilderLaunchItem: StorageItem<QueryBuilderLaunch | null> = storage.defineItem<QueryBuilderLaunch | null, Record<string, unknown>>(
	"session:queryBuilderLaunch",
	{ fallback: null }
);

export const pluginRegistrationLaunchItem: StorageItem<PluginRegistrationLaunch | null> = storage.defineItem<
	PluginRegistrationLaunch | null,
	Record<string, unknown>
>("session:pluginRegistrationLaunch", { fallback: null });

export const pinnedWindowsItem: StorageItem<Record<string, number>> = storage.defineItem<Record<string, number>, Record<string, unknown>>(
	"session:pinnedWindows",
	{ fallback: {} }
);

export const transporterLaunchItem: StorageItem<TransporterLaunch | null> = storage.defineItem<TransporterLaunch | null, Record<string, unknown>>(
	"session:transporterLaunch",
	{ fallback: null }
);

export const codeTemplatesItem: StorageItem<Templates> = storage.defineItem<Templates, Record<string, unknown>>("local:codeTemplates", {
	fallback: {},
	version: 1,
});

export const codeTemplateDefaultsItem: StorageItem<TemplateDefaults> = storage.defineItem<TemplateDefaults, Record<string, unknown>>(
	"local:codeTemplateDefaults",
	{ fallback: {} }
);

export const codegenPreferencesItem: StorageItem<CodegenPreferences> = storage.defineItem<CodegenPreferences, Record<string, unknown>>(
	"local:codegenPreferences",
	{ fallback: EMPTY_CODEGEN_PREFERENCES }
);

/**
 * The in-progress feedback report. It lives in storage rather than component state because an
 * extension popup closes the moment it loses focus, and a bug report is written about something on
 * the Dynamics page: the user will click back to that page mid-sentence. Being in storage also
 * means the draft follows them if they reopen in the side panel.
 */
export const feedbackDraftItem: StorageItem<FeedbackDraft> = storage.defineItem<FeedbackDraft, Record<string, unknown>>("local:feedbackDraft", {
	fallback: EMPTY_FEEDBACK_DRAFT,
	version: 1,
});

export const workingQueryItem: StorageItem<WorkingQuery | null> = storage.defineItem<WorkingQuery | null, Record<string, unknown>>("local:workingQuery", {
	fallback: null,
	version: 1,
});

export const queryHistoryItem: StorageItem<QueryHistory> = storage.defineItem<QueryHistory, Record<string, unknown>>("local:queryHistory", {
	fallback: [],
	version: 1,
});

export const storedQueriesItem: StorageItem<StoredQueries> = storage.defineItem<StoredQueries, Record<string, unknown>>("local:storedQueries", {
	fallback: {},
	version: 1,
});

export const registrationGroupingItem: StorageItem<RegistrationGrouping> = storage.defineItem<RegistrationGrouping, Record<string, unknown>>(
	"local:registrationGrouping",
	{ fallback: "assembly", version: 1 }
);

export const registrationSolutionsItem: StorageItem<RegistrationSolutionChoices> = storage.defineItem<RegistrationSolutionChoices, Record<string, unknown>>(
	"local:registrationSolutions",
	{ fallback: {}, version: 1 }
);
