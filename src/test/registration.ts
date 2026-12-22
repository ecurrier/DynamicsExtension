import {
	type Registration,
	type RegistrationAssembly,
	type RegistrationImage,
	type RegistrationPackage,
	type RegistrationPluginType,
	type RegistrationStep,
	STEP_MODE,
	STEP_STAGE,
} from "@/shared/types";

export const registrationPackage = (id: string, overrides: Partial<RegistrationPackage> = {}): RegistrationPackage => ({
	id,
	name: `Package ${id}`,
	uniqueName: `contoso_${id}`,
	version: "1.0.0",
	isManaged: false,
	modifiedOn: null,
	modifiedBy: null,
	...overrides,
});

export const registrationAssembly = (id: string, overrides: Partial<RegistrationAssembly> = {}): RegistrationAssembly => ({
	id,
	packageId: null,
	name: `Assembly ${id}`,
	version: "1.0.0.0",
	isManaged: false,
	modifiedOn: null,
	...overrides,
});

export const registrationPluginType = (id: string, overrides: Partial<RegistrationPluginType> = {}): RegistrationPluginType => ({
	id,
	assemblyId: "a1",
	typeName: `Contoso.Plugins.Type${id}`,
	isWorkflowActivity: false,
	isManaged: false,
	...overrides,
});

export const registrationImage = (id: string, overrides: Partial<RegistrationImage> = {}): RegistrationImage => ({
	id,
	type: "PreImage",
	name: "PreImage",
	entityAlias: "PreImage",
	columns: ["name"],
	messagePropertyName: "Target",
	...overrides,
});

export const registrationStep = (id: string, overrides: Partial<RegistrationStep> = {}): RegistrationStep => ({
	id,
	name: `Step ${id}`,
	pluginTypeId: "t1",
	pluginTypeName: "Contoso.Plugins.ValidateCredit",
	message: "Create",
	table: "account",
	stage: STEP_STAGE.PreOperation,
	mode: STEP_MODE.Synchronous,
	executionOrder: 1,
	enabled: true,
	isManaged: false,
	filteringColumns: [],
	description: null,
	runAsUser: null,
	asyncAutoDelete: false,
	unsecureConfiguration: null,
	hasSecureConfiguration: false,
	images: [],
	...overrides,
});

export const registrationOf = (parts: Partial<Registration> = {}): Registration => ({
	packages: [],
	assemblies: [],
	pluginTypes: [],
	steps: [],
	...parts,
});
