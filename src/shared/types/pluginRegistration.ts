export const STEP_STAGE = {
	PreValidation: 10,
	PreOperation: 20,
	PostOperation: 40,
} as const;

export const STEP_MODE = {
	Synchronous: 0,
	Asynchronous: 1,
} as const;

export const STEP_STAGE_LABELS: Record<number, string> = {
	[STEP_STAGE.PreValidation]: "PreValidation",
	[STEP_STAGE.PreOperation]: "PreOperation",
	[STEP_STAGE.PostOperation]: "PostOperation",
};

export const STEP_MODE_LABELS: Record<number, string> = {
	[STEP_MODE.Synchronous]: "Synchronous",
	[STEP_MODE.Asynchronous]: "Asynchronous",
};

export type ImageType = "PreImage" | "PostImage" | "Both";

export const IMAGE_TYPE_CODES: Record<ImageType, number> = {
	PreImage: 0,
	PostImage: 1,
	Both: 2,
};

export interface RegistrationPackage {
	id: string;
	name: string;
	uniqueName: string;
	version: string | null;
	isManaged: boolean;
	modifiedOn: string | null;
	modifiedBy: string | null;
}

export interface RegistrationAssembly {
	id: string;
	packageId: string | null;
	name: string;
	version: string | null;
	isManaged: boolean;
	modifiedOn: string | null;
}

export interface RegistrationPluginType {
	id: string;
	assemblyId: string;
	typeName: string;
	isWorkflowActivity: boolean;
	isManaged: boolean;
}

export interface RegistrationImage {
	id: string;
	type: ImageType;
	name: string;
	entityAlias: string;
	columns: string[];
	messagePropertyName: string;
}

export interface RegistrationUser {
	id: string;
	name: string | null;
}

export interface RegistrationStep {
	id: string;
	name: string;
	pluginTypeId: string;
	pluginTypeName: string;
	message: string;
	table: string | null;
	stage: number;
	mode: number;
	executionOrder: number;
	enabled: boolean;
	isManaged: boolean;
	filteringColumns: string[];
	description: string | null;
	runAsUser: RegistrationUser | null;
	asyncAutoDelete: boolean;
	unsecureConfiguration: string | null;
	hasSecureConfiguration: boolean;
	images: RegistrationImage[];
}

export interface Registration {
	packages: RegistrationPackage[];
	assemblies: RegistrationAssembly[];
	pluginTypes: RegistrationPluginType[];
	steps: RegistrationStep[];
}

export type StepSecureConfiguration = { state: "none" } | { state: "readable"; id: string; value: string } | { state: "unreadable"; id: string };

export interface StepAssembly {
	name: string;
	version: string | null;
}

export interface RegistrationStepDetails extends RegistrationStep {
	assembly: StepAssembly | null;
	secureConfiguration: StepSecureConfiguration;
}

export const REGISTRATION_COMPONENT_NAMES = {
	package: "PluginPackage",
	assembly: "PluginAssembly",
	step: "SDKMessageProcessingStep",
} as const;

export type RegistrationComponentName = (typeof REGISTRATION_COMPONENT_NAMES)[keyof typeof REGISTRATION_COMPONENT_NAMES];

export interface RegistrationLayersRequest {
	id: string;
	componentName: RegistrationComponentName;
}

export interface StepStateChange {
	ids: string[];
	enabled: boolean;
}

export interface StepStateFailure {
	id: string;
	message: string;
}

export interface StepStateResult {
	updated: number;
	failed: StepStateFailure[];
}

export interface StepMessage {
	id: string;
	name: string;
	isCustomApi: boolean;
}

export interface TableMessage {
	id: string;
	name: string;
	filterId: string;
}

export interface MessageTable {
	table: string;
	filterId: string;
}

export interface MessageTables {
	tables: MessageTable[];
	allowsNoTable: boolean;
	noTableFilterId: string | null;
}

export type RegistrationGrouping = "assembly" | "table" | "message";

export type RegistrationGroupSubject =
	| { kind: "package"; package: RegistrationPackage }
	| { kind: "assembly"; assembly: RegistrationAssembly }
	| { kind: "pluginType"; pluginType: RegistrationPluginType }
	| { kind: "table"; table: string | null }
	| { kind: "message"; message: string };

export type RegistrationGroup = RegistrationGroupSubject & {
	key: string;
	stepCount: number;
	groups: RegistrationGroup[];
	stepIds: string[];
};

export interface RegistrationPart {
	kind: "package" | "assembly" | "pluginType";
	id: string;
}

export type UnregisterTarget = RegistrationPart;

export interface UnregisterParent extends UnregisterTarget {
	name: string;
}

export type UnregisterItem = { kind: "step"; step: RegistrationStep; secureConfiguration: boolean } | { kind: "parent"; parent: UnregisterParent };

export interface UnregisterPlan {
	target: UnregisterParent;
	ownerPackage: string | null;
	pluginTypes: number;
	steps: number;
	images: number;
	items: UnregisterItem[];
}

export type StepWarning = "updateWithoutFilteringColumns" | "imageWithAllColumns" | "duplicateStep";

export interface StepFilters {
	hideManaged: boolean;
	onlyDisabled: boolean;
	onlyWithWarning: boolean;
}

export type SecureConfigurationDraft = { kind: "unchanged" } | { kind: "replace"; value: string } | { kind: "clear" };

export interface StepDraft {
	pluginTypeId: string;
	pluginTypeName: string;
	message: string;
	messageId: string | null;
	table: string | null;
	stage: number;
	mode: number;
	executionOrder: number | null;
	filteringColumns: string[];
	images: RegistrationImage[];
	name: string;
	runAsUser: RegistrationUser | null;
	description: string;
	asyncAutoDelete: boolean;
	unsecureConfiguration: string;
	secureConfiguration: SecureConfigurationDraft;
}

export type StepDraftChange = Partial<StepDraft> | ((draft: StepDraft) => Partial<StepDraft>);

export interface StepChanges {
	name?: string;
	pluginTypeId?: string;
	messageId?: string;
	filterId?: string | null;
	stage?: number;
	mode?: number;
	executionOrder?: number;
	filteringColumns?: string[];
	description?: string | null;
	runAsUserId?: string | null;
	asyncAutoDelete?: boolean;
	unsecureConfiguration?: string | null;
}

export interface StepUpdate {
	id: string;
	changes: StepChanges;
}

export interface StepDeletion {
	secureConfigurationFailure: string | null;
}

export interface BuildUpdate {
	id: string;
	content: string;
}

export interface SecureConfigurationCreate {
	stepId: string | null;
	value: string;
}

export interface SecureConfigurationUpdate {
	id: string;
	value: string;
}

export interface SecureConfigurationRemoval {
	stepId: string | null;
	id: string;
}

export interface RegistrationSolution {
	uniqueName: string;
	friendlyName: string;
	publisherPrefix: string | null;
	isDefault: boolean;
}

export type RegistrationSolutionChoices = Record<string, string>;

export interface StepSolution {
	uniqueName: string;
	friendlyName: string;
	isManaged: boolean;
	isDefault: boolean;
}

export interface InSolution {
	solution?: string | null;
}

export interface StepCreate extends InSolution {
	name: string;
	pluginTypeId: string;
	messageId: string;
	filterId: string | null;
	stage: number;
	mode: number;
	executionOrder: number;
	filteringColumns: string[];
	description: string | null;
	runAsUserId: string | null;
	asyncAutoDelete: boolean;
	unsecureConfiguration: string | null;
	secureConfigurationId: string | null;
}

export interface StepSolutionAddition {
	id: string;
	solution: string;
}

export interface PackageCreate extends InSolution {
	name: string;
	version: string;
	content: string;
}

export interface ImageCreate extends InSolution {
	stepId: string;
	type: ImageType;
	entityAlias: string;
	columns: string[];
	messagePropertyName: string;
}

export interface ImageChanges {
	type?: ImageType;
	entityAlias?: string;
	columns?: string[];
	messagePropertyName?: string;
}

export interface ImageUpdate {
	id: string;
	changes: ImageChanges;
}

export type StepSaveWrite =
	| ({ kind: "updateStep" } & StepUpdate)
	| ({ kind: "createImage"; imageId: string } & ImageCreate)
	| ({ kind: "updateImage"; entityAlias: string } & ImageUpdate)
	| { kind: "deleteImage"; id: string; entityAlias: string }
	| ({ kind: "createSecureConfiguration" } & SecureConfigurationCreate)
	| ({ kind: "updateSecureConfiguration" } & SecureConfigurationUpdate)
	| ({ kind: "deleteSecureConfiguration" } & SecureConfigurationRemoval);

export type NewStep = Omit<StepCreate, "secureConfigurationId" | "solution">;

export type NewStepImage = Omit<ImageCreate, "stepId" | "solution"> & { imageId: string };

export interface StepRegisterPlan {
	secureConfiguration: string | null;
	step: NewStep;
	images: NewStepImage[];
}

export interface StepSeed {
	pluginTypeId?: string;
	message?: string;
	table?: string | null;
}

export interface StepSaveOutcome {
	saved: StepSaveWrite[];
	failed: StepSaveWrite | null;
	message: string | null;
	notRun: StepSaveWrite[];
}

export interface OrphanedSecureConfiguration {
	id: string;
	message: string;
}

export type StepRegisterOutcome =
	| { state: "registered"; stepId: string; hasSecureConfiguration: boolean; createdImages: Map<string, string> }
	| { state: "notRegistered"; failed: "secureConfiguration" | "step"; message: string; orphan: OrphanedSecureConfiguration | null }
	| { state: "registeredInPart"; stepId: string; hasSecureConfiguration: boolean; createdImages: Map<string, string>; images: StepSaveOutcome };
