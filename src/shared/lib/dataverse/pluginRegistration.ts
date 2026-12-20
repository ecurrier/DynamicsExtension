import {
	type BuildUpdate,
	IMAGE_TYPE_CODES,
	type ImageChanges,
	type ImageCreate,
	type ImageType,
	type ImageUpdate,
	type MessageTable,
	type MessageTables,
	type PackageCreate,
	type Registration,
	type RegistrationAssembly,
	type RegistrationImage,
	type RegistrationLayersRequest,
	type RegistrationPackage,
	type RegistrationPluginType,
	type RegistrationSolution,
	type RegistrationStep,
	type RegistrationStepDetails,
	type StepAssembly,
	type SecureConfigurationCreate,
	type SecureConfigurationRemoval,
	type SecureConfigurationUpdate,
	type SolutionLayers,
	type StepChanges,
	type StepCreate,
	type StepDeletion,
	type StepMessage,
	type StepSecureConfiguration,
	type StepSolution,
	type StepSolutionAddition,
	type StepStateChange,
	type StepStateFailure,
	type StepStateResult,
	type StepUpdate,
	type TableMessage,
} from "@/shared/types";

import { DataverseOperationError, isAccessDeniedError, isNotFoundError } from "./errors";
import { requireGuid, requireLogicalName } from "./guards";
import { type DataverseHttp, withSolution } from "./http";
import { getAllPages } from "./paging";
import { solutionLayerOperations } from "./solutionLayers";
import { chunk } from "../chunk";
import { describeError } from "../errors";
import { normalizeGuid } from "../guid";
import { DEFAULT_SOLUTION_UNIQUE_NAME, isDefaultSolution } from "../solutions";

const FORMATTED_VALUE = "@OData.Community.Display.V1.FormattedValue";
const FORMATTED_VALUES = { Prefer: 'odata.include-annotations="OData.Community.Display.V1.FormattedValue"' };
const NO_TABLE = "none";

const PACKAGES_PATH = "pluginpackages?$select=pluginpackageid,name,uniquename,version,modifiedon,ismanaged,_modifiedby_value";
const ASSEMBLIES_PATH = "pluginassemblies?$select=pluginassemblyid,name,version,ismanaged,modifiedon,_packageid_value";
const TYPE_SELECT = "$select=plugintypeid,typename,isworkflowactivity,ismanaged,_pluginassemblyid_value";
const STEP_ASSEMBLY_SELECT = "$select=pluginassemblyid,name,version";
const TYPES_PATH = `plugintypes?${TYPE_SELECT}`;

const STEP_SELECT = [
	"sdkmessageprocessingstepid",
	"name",
	"stage",
	"mode",
	"rank",
	"statecode",
	"ismanaged",
	"filteringattributes",
	"description",
	"asyncautodelete",
	"configuration",
	"_eventhandler_value",
	"_plugintypeid_value",
	"_impersonatinguserid_value",
	"_sdkmessageprocessingstepsecureconfigid_value",
].join(",");

const STEP_EXPAND = ["sdkmessageid($select=name)", "sdkmessagefilterid($select=primaryobjecttypecode)"].join(",");
const STEP_QUERY = `$select=${STEP_SELECT}&$expand=${STEP_EXPAND}`;
const STEPS_PATH = `sdkmessageprocessingsteps?${STEP_QUERY}&$filter=ishidden/Value eq false`;

const IMAGE_SELECT = [
	"sdkmessageprocessingstepimageid",
	"imagetype",
	"name",
	"entityalias",
	"attributes",
	"messagepropertyname",
	"_sdkmessageprocessingstepid_value",
].join(",");

const IMAGES = "sdkmessageprocessingstepimages";
const IMAGES_PATH = `${IMAGES}?$select=${IMAGE_SELECT}`;
const IMAGE_STEP_BIND = "sdkmessageprocessingstepid@odata.bind";

const STEP_ENABLED = { statecode: 0, statuscode: 1 };
const STEP_DISABLED = { statecode: 1, statuscode: 2 };
const STATE_CONCURRENCY = 4;

const SECURE_CONFIGURATIONS = "sdkmessageprocessingstepsecureconfigs";
const SECURE_CONFIGURATION_BIND = "sdkmessageprocessingstepsecureconfigid@odata.bind";
const SECURE_CONFIGURATION_LOOKUP = "_sdkmessageprocessingstepsecureconfigid_value";
const NEW_PACKAGE_PATH = "pluginpackages?$select=pluginpackageid";

const RETURN_REPRESENTATION = { Prefer: "return=representation" };

const EXCLUDED_MESSAGES = ["SetStateDynamicEntity", "RemoveRelated", "SetRelated", "Execute"];
const ELIGIBLE_FILTER = "iscustomprocessingstepallowed eq true and isvisible eq true";
const MESSAGE_NAMES = EXCLUDED_MESSAGES.map((name) => `name ne '${name}'`).join(" and ");
const MESSAGE_FILTERS = `sdkmessageid_sdkmessagefilter($select=sdkmessagefilterid;$filter=${ELIGIBLE_FILTER};$top=1)`;
const MESSAGES_PATH = `sdkmessages?$select=sdkmessageid,name&$filter=isprivate eq false and (${MESSAGE_NAMES})&$expand=${MESSAGE_FILTERS}`;
const CUSTOM_APIS_PATH = "customapis?$select=uniquename,allowedcustomprocessingsteptype";
const CUSTOM_API_STEPS_NOT_ALLOWED = 0;
const FILTERS_OF_TABLE_SELECT = "sdkmessagefilterid,secondaryobjecttypecode,_sdkmessageid_value";
const FILTERS_OF_MESSAGE_SELECT = "sdkmessagefilterid,primaryobjecttypecode,secondaryobjecttypecode";

const SOLUTION_SELECT = "uniquename,friendlyname,ismanaged,isvisible";
const SOLUTIONS_PATH = `solutions?$select=${SOLUTION_SELECT}&$filter=(ismanaged eq false and isvisible eq true) or uniquename eq '${DEFAULT_SOLUTION_UNIQUE_NAME}'&$expand=publisherid($select=customizationprefix)`;
const STEP_COMPONENT_TYPE = 92;
const DEFAULT_SOLUTION_FRIENDLY_NAME = "Default Solution";

const solutionsOfStepPath = (stepId: string): string =>
	`solutioncomponents?$select=solutioncomponentid&$filter=objectid eq ${stepId} and componenttype eq ${STEP_COMPONENT_TYPE}&$expand=solutionid($select=${SOLUTION_SELECT})`;

const filtersOfTablePath = (table: string): string =>
	`sdkmessagefilters?$select=${FILTERS_OF_TABLE_SELECT}&$filter=primaryobjecttypecode eq '${table}' and ${ELIGIBLE_FILTER}&$expand=sdkmessageid($select=name,isprivate)`;

const filtersOfMessagePath = (messageId: string): string =>
	`sdkmessagefilters?$select=${FILTERS_OF_MESSAGE_SELECT}&$filter=_sdkmessageid_value eq ${messageId} and ${ELIGIBLE_FILTER}`;

interface PackageRecord {
	pluginpackageid: string;
	name?: string | null;
	uniquename?: string | null;
	version?: string | null;
	modifiedon?: string | null;
	ismanaged?: boolean | null;
	"_modifiedby_value@OData.Community.Display.V1.FormattedValue"?: string | null;
}

interface AssemblyRecord {
	pluginassemblyid: string;
	name?: string | null;
	version?: string | null;
	ismanaged?: boolean | null;
	modifiedon?: string | null;
	_packageid_value?: string | null;
}

interface PluginTypeRecord {
	plugintypeid: string;
	typename?: string | null;
	isworkflowactivity?: boolean | null;
	ismanaged?: boolean | null;
	_pluginassemblyid_value?: string | null;
}

interface StepRecord {
	sdkmessageprocessingstepid: string;
	name?: string | null;
	stage?: number | null;
	mode?: number | null;
	rank?: number | null;
	statecode?: number | null;
	ismanaged?: boolean | null;
	filteringattributes?: string | null;
	description?: string | null;
	asyncautodelete?: boolean | null;
	configuration?: string | null;
	_eventhandler_value?: string | null;
	_plugintypeid_value?: string | null;
	_impersonatinguserid_value?: string | null;
	"_impersonatinguserid_value@OData.Community.Display.V1.FormattedValue"?: string | null;
	_sdkmessageprocessingstepsecureconfigid_value?: string | null;
	sdkmessageid?: { name?: string | null } | null;
	sdkmessagefilterid?: { primaryobjecttypecode?: string | null } | null;
}

interface ImageRecord {
	sdkmessageprocessingstepimageid: string;
	imagetype?: number | null;
	name?: string | null;
	entityalias?: string | null;
	attributes?: string | null;
	messagepropertyname?: string | null;
	_sdkmessageprocessingstepid_value?: string | null;
}

interface SecureConfigurationRecord {
	sdkmessageprocessingstepsecureconfigid?: string | null;
	secureconfig?: string | null;
}

interface SecuredStepRecord {
	_sdkmessageprocessingstepsecureconfigid_value?: string | null;
}

interface MessageRecord {
	sdkmessageid: string;
	name?: string | null;
	sdkmessageid_sdkmessagefilter?: { sdkmessagefilterid?: string | null }[] | null;
}

interface CustomApiRecord {
	uniquename?: string | null;
	allowedcustomprocessingsteptype?: number | null;
}

interface MessageFilterRecord {
	sdkmessagefilterid: string;
	primaryobjecttypecode?: string | null;
	secondaryobjecttypecode?: string | null;
	_sdkmessageid_value?: string | null;
	sdkmessageid?: { name?: string | null; isprivate?: boolean | null } | null;
}

interface SolutionRecord {
	uniquename?: string | null;
	friendlyname?: string | null;
	ismanaged?: boolean | null;
	isvisible?: boolean | null;
	publisherid?: { customizationprefix?: string | null } | null;
}

interface SolutionComponentRecord {
	solutionid?: SolutionRecord | null;
}

interface RegistrationRecords {
	packages: PackageRecord[];
	assemblies: AssemblyRecord[];
	pluginTypes: PluginTypeRecord[];
	steps: StepRecord[];
	images: ImageRecord[];
}

const IMAGE_TYPES = new Map<number, ImageType>((Object.keys(IMAGE_TYPE_CODES) as ImageType[]).map((type) => [IMAGE_TYPE_CODES[type], type]));

const guidOrNull = (value: string | null | undefined): string | null => (value ? normalizeGuid(value) : null);

const splitList = (value: string | null | undefined): string[] =>
	(value ?? "")
		.split(",")
		.map((entry) => entry.trim())
		.filter((entry) => entry !== "");

const eventHandlerOf = (record: StepRecord): string | null => guidOrNull(record._eventhandler_value) ?? guidOrNull(record._plugintypeid_value);

const tableNameOf = (code: string | null | undefined): string | null => {
	const table = code?.trim() ?? "";
	return table === "" || table === NO_TABLE ? null : table;
};

const tableOf = (record: StepRecord): string | null => tableNameOf(record.sdkmessagefilterid?.primaryobjecttypecode);

const toPackage = (record: PackageRecord): RegistrationPackage => ({
	id: normalizeGuid(record.pluginpackageid),
	name: record.name ?? "Unknown package",
	uniqueName: record.uniquename ?? "",
	version: record.version ?? null,
	isManaged: record.ismanaged === true,
	modifiedOn: record.modifiedon ?? null,
	modifiedBy: record[`_modifiedby_value${FORMATTED_VALUE}`] ?? null,
});

const toAssembly = (record: AssemblyRecord): RegistrationAssembly => ({
	id: normalizeGuid(record.pluginassemblyid),
	packageId: guidOrNull(record._packageid_value),
	name: record.name ?? "Unknown assembly",
	version: record.version ?? null,
	isManaged: record.ismanaged === true,
	modifiedOn: record.modifiedon ?? null,
});

const toPluginType = (record: PluginTypeRecord): RegistrationPluginType | null => {
	const assemblyId = guidOrNull(record._pluginassemblyid_value);
	if (!assemblyId) {
		return null;
	}
	return {
		id: normalizeGuid(record.plugintypeid),
		assemblyId,
		typeName: record.typename ?? "Unknown type",
		isWorkflowActivity: record.isworkflowactivity === true,
		isManaged: record.ismanaged === true,
	};
};

const toImage = (record: ImageRecord): RegistrationImage => ({
	id: normalizeGuid(record.sdkmessageprocessingstepimageid),
	type: IMAGE_TYPES.get(record.imagetype ?? IMAGE_TYPE_CODES.PreImage) ?? "PreImage",
	name: record.name ?? "",
	entityAlias: record.entityalias ?? "",
	columns: splitList(record.attributes),
	messagePropertyName: record.messagepropertyname ?? "",
});

const toStep = (record: StepRecord, pluginType: Pick<RegistrationPluginType, "id" | "typeName">, images: RegistrationImage[]): RegistrationStep => {
	const runAsUserId = guidOrNull(record._impersonatinguserid_value);
	return {
		id: normalizeGuid(record.sdkmessageprocessingstepid),
		name: record.name ?? "",
		pluginTypeId: pluginType.id,
		pluginTypeName: pluginType.typeName,
		message: record.sdkmessageid?.name ?? "",
		table: tableOf(record),
		stage: record.stage ?? 0,
		mode: record.mode ?? 0,
		executionOrder: record.rank ?? 0,
		enabled: record.statecode === 0,
		isManaged: record.ismanaged === true,
		filteringColumns: splitList(record.filteringattributes),
		description: record.description ?? null,
		runAsUser: runAsUserId ? { id: runAsUserId, name: record[`_impersonatinguserid_value${FORMATTED_VALUE}`] ?? null } : null,
		asyncAutoDelete: record.asyncautodelete === true,
		unsecureConfiguration: record.configuration ?? null,
		hasSecureConfiguration: guidOrNull(record._sdkmessageprocessingstepsecureconfigid_value) !== null,
		images,
	};
};

const imagesByStep = (records: ImageRecord[]): Map<string, RegistrationImage[]> => {
	const images = new Map<string, RegistrationImage[]>();
	for (const record of records) {
		const stepId = guidOrNull(record._sdkmessageprocessingstepid_value);
		if (!stepId) {
			continue;
		}
		const known = images.get(stepId);
		if (known) {
			known.push(toImage(record));
		} else {
			images.set(stepId, [toImage(record)]);
		}
	}
	return images;
};

const composeRegistration = (records: RegistrationRecords): Registration => {
	const pluginTypes = records.pluginTypes.map(toPluginType).filter((type) => type !== null);
	const typesById = new Map(pluginTypes.map((type) => [type.id, type]));
	const images = imagesByStep(records.images);
	const steps: RegistrationStep[] = [];
	for (const record of records.steps) {
		const handlerId = eventHandlerOf(record);
		const pluginType = handlerId ? typesById.get(handlerId) : undefined;
		if (pluginType) {
			steps.push(toStep(record, pluginType, images.get(normalizeGuid(record.sdkmessageprocessingstepid)) ?? []));
		}
	}
	return {
		packages: records.packages.map(toPackage),
		assemblies: records.assemblies.map(toAssembly),
		pluginTypes,
		steps,
	};
};

const readOrNull = async <T>(http: DataverseHttp, path: string, headers?: Record<string, string>): Promise<T | null> => {
	try {
		return (await http.request<T | undefined>("GET", path, undefined, headers)) ?? null;
	} catch (error) {
		if (isNotFoundError(error)) {
			return null;
		}
		throw error;
	}
};

const readAssemblyOfStep = async (http: DataverseHttp, assemblyId: string): Promise<StepAssembly | null> => {
	const record = await http.get<AssemblyRecord | undefined>(`pluginassemblies(${assemblyId})?${STEP_ASSEMBLY_SELECT}`).catch(() => undefined);
	return record ? { name: record.name ?? "Unknown assembly", version: record.version ?? null } : null;
};

const readTypeOfStep = async (
	http: DataverseHttp,
	pluginTypeId: string
): Promise<{ pluginType: RegistrationPluginType; assembly: StepAssembly | null } | null> => {
	const record = await readOrNull<PluginTypeRecord>(http, `plugintypes(${pluginTypeId})?${TYPE_SELECT}`);
	const pluginType = record ? toPluginType(record) : null;
	return pluginType ? { pluginType, assembly: await readAssemblyOfStep(http, pluginType.assemblyId) } : null;
};

const readSecureConfiguration = async (http: DataverseHttp, id: string | null): Promise<StepSecureConfiguration> => {
	if (!id) {
		return { state: "none" };
	}
	try {
		const record = await http.get<SecureConfigurationRecord | undefined>(`sdkmessageprocessingstepsecureconfigs(${id})?$select=secureconfig`);
		return { state: "readable", id, value: record?.secureconfig ?? "" };
	} catch (error) {
		if (isAccessDeniedError(error)) {
			return { state: "unreadable", id };
		}
		throw error;
	}
};

const bound = (entitySet: string, id: string, label: string): string => `/${entitySet}(${requireGuid(id, label)})`;

const boundOrNull = (entitySet: string, id: string | null, label: string): string | null => (id === null ? null : bound(entitySet, id, label));

const requireWholeNumber = (value: number, label: string): number => {
	if (!Number.isInteger(value)) {
		throw new DataverseOperationError("InvalidArgument", `${label} is not a whole number`);
	}
	return value;
};

const requireColumns = (columns: readonly string[], label = "Filtering Column"): string | null => {
	const names = columns.map((column) => requireLogicalName(column, label));
	return names.length > 0 ? names.join(",") : null;
};

const requireText = (value: string, label: string): string => {
	if (value.trim() === "") {
		throw new DataverseOperationError("InvalidArgument", `${label} is empty`);
	}
	return value;
};

const requireImageType = (type: ImageType): number => {
	const code = IMAGE_TYPE_CODES[type] as number | undefined;
	if (code === undefined) {
		throw new DataverseOperationError("InvalidArgument", "Image type is not known");
	}
	return code;
};

const toImagePayload = (changes: ImageChanges): Record<string, unknown> => {
	const payload: Record<string, unknown> = {};
	if (changes.type !== undefined) {
		payload.imagetype = requireImageType(changes.type);
	}
	if (changes.entityAlias !== undefined) {
		payload.name = requireText(changes.entityAlias, "Entity alias");
		payload.entityalias = changes.entityAlias;
	}
	if (changes.messagePropertyName !== undefined) {
		payload.messagepropertyname = requireText(changes.messagePropertyName, "Message property name");
	}
	if (changes.columns !== undefined) {
		payload.attributes = requireColumns(changes.columns, "Column");
	}
	return payload;
};

const toNewImagePayload = ({ stepId, type, entityAlias, columns, messagePropertyName }: ImageCreate): Record<string, unknown> => {
	const step = bound("sdkmessageprocessingsteps", stepId, "Step");
	const { attributes, ...payload } = toImagePayload({ type, entityAlias, messagePropertyName, columns });
	return { [IMAGE_STEP_BIND]: step, ...payload, ...(attributes === null ? {} : { attributes }) };
};

const toStepPayload = (changes: StepChanges): Record<string, unknown> => {
	const payload: Record<string, unknown> = {};
	if (changes.name !== undefined) {
		payload.name = changes.name;
	}
	if (changes.pluginTypeId !== undefined) {
		const pluginType = bound("plugintypes", changes.pluginTypeId, "Plug-in Type");
		payload["eventhandler_plugintype@odata.bind"] = pluginType;
		payload["plugintypeid@odata.bind"] = pluginType;
	}
	if (changes.messageId !== undefined) {
		payload["sdkmessageid@odata.bind"] = bound("sdkmessages", changes.messageId, "Message");
	}
	if (changes.filterId !== undefined) {
		payload["sdkmessagefilterid@odata.bind"] = boundOrNull("sdkmessagefilters", changes.filterId, "Message filter");
	}
	if (changes.stage !== undefined) {
		payload.stage = requireWholeNumber(changes.stage, "Stage");
	}
	if (changes.mode !== undefined) {
		payload.mode = requireWholeNumber(changes.mode, "Execution mode");
	}
	if (changes.executionOrder !== undefined) {
		payload.rank = requireWholeNumber(changes.executionOrder, "Execution order");
	}
	if (changes.filteringColumns !== undefined) {
		payload.filteringattributes = requireColumns(changes.filteringColumns);
	}
	if (changes.description !== undefined) {
		payload.description = changes.description;
	}
	if (changes.runAsUserId !== undefined) {
		payload["impersonatinguserid@odata.bind"] = boundOrNull("systemusers", changes.runAsUserId, "User");
	}
	if (changes.asyncAutoDelete !== undefined) {
		payload.asyncautodelete = changes.asyncAutoDelete;
	}
	if (changes.unsecureConfiguration !== undefined) {
		payload.configuration = changes.unsecureConfiguration;
	}
	return payload;
};

const STEPS = "sdkmessageprocessingsteps";
const SERVER_ONLY = 0;

const toNewStepPayload = (step: StepCreate): Record<string, unknown> => ({
	...toStepPayload({
		name: requireText(step.name, "Step name"),
		pluginTypeId: step.pluginTypeId,
		messageId: step.messageId,
		stage: step.stage,
		mode: step.mode,
		executionOrder: step.executionOrder,
		asyncAutoDelete: step.asyncAutoDelete,
		...(step.filterId === null ? {} : { filterId: step.filterId }),
		...(step.filteringColumns.length > 0 ? { filteringColumns: step.filteringColumns } : {}),
		...(step.description === null ? {} : { description: step.description }),
		...(step.runAsUserId === null ? {} : { runAsUserId: step.runAsUserId }),
		...(step.unsecureConfiguration === null ? {} : { unsecureConfiguration: step.unsecureConfiguration }),
	}),
	supporteddeployment: SERVER_ONLY,
	...(step.secureConfigurationId === null
		? {}
		: { [SECURE_CONFIGURATION_BIND]: bound(SECURE_CONFIGURATIONS, step.secureConfigurationId, "Secure configuration") }),
});

const requireContent = (content: string, label: string): string => {
	if (content.length === 0) {
		throw new DataverseOperationError("InvalidArgument", `The ${label} content is empty`);
	}
	return content;
};

const deleteSecureConfigurationOf = async (http: DataverseHttp, id: string): Promise<StepDeletion> => {
	try {
		await http.delete(`${SECURE_CONFIGURATIONS}(${id})`);
		return { secureConfigurationFailure: null };
	} catch (error) {
		return { secureConfigurationFailure: isNotFoundError(error) ? null : describeError(error) };
	}
};

const deleteQuietly = (http: DataverseHttp, path: string): Promise<void> => http.delete(path).catch(() => undefined);

const byName = <T extends { name: string }>(left: T, right: T): number => left.name.localeCompare(right.name, undefined, { sensitivity: "base" });

const readCustomApis = async (http: DataverseHttp): Promise<CustomApiRecord[]> => {
	try {
		return (await getAllPages<CustomApiRecord>(http, CUSTOM_APIS_PATH)).rows;
	} catch {
		return [];
	}
};

const toStepMessages = (messages: MessageRecord[], customApis: CustomApiRecord[]): StepMessage[] => {
	const stepsAllowed = new Map<string, boolean>();
	for (const api of customApis) {
		if (api.uniquename) {
			stepsAllowed.set(api.uniquename, (api.allowedcustomprocessingsteptype ?? CUSTOM_API_STEPS_NOT_ALLOWED) !== CUSTOM_API_STEPS_NOT_ALLOWED);
		}
	}
	const eligible: StepMessage[] = [];
	for (const record of messages) {
		const name = record.name ?? "";
		const customApiAllowsSteps = stepsAllowed.get(name);
		const hasFilter = (record.sdkmessageid_sdkmessagefilter ?? []).length > 0;
		if (name !== "" && (hasFilter || customApiAllowsSteps === true)) {
			eligible.push({ id: normalizeGuid(record.sdkmessageid), name, isCustomApi: customApiAllowsSteps !== undefined });
		}
	}
	return eligible.sort(byName);
};

const withoutSecondaryTable = (records: MessageFilterRecord[], keyOf: (record: MessageFilterRecord) => string | null): Map<string, MessageFilterRecord> => {
	const kept = new Map<string, MessageFilterRecord>();
	for (const record of records) {
		const key = keyOf(record);
		if (key === null) {
			continue;
		}
		const known = kept.get(key);
		if (!known || (tableNameOf(known.secondaryobjecttypecode) !== null && tableNameOf(record.secondaryobjecttypecode) === null)) {
			kept.set(key, record);
		}
	}
	return kept;
};

const toTableMessages = (records: MessageFilterRecord[]): TableMessage[] => {
	const offered = records.filter((record) => {
		const name = record.sdkmessageid?.name ?? "";
		return name !== "" && record.sdkmessageid?.isprivate !== true && !EXCLUDED_MESSAGES.includes(name);
	});
	return [...withoutSecondaryTable(offered, (record) => guidOrNull(record._sdkmessageid_value))]
		.map(([id, record]) => ({ id, name: record.sdkmessageid?.name ?? "", filterId: normalizeGuid(record.sdkmessagefilterid) }))
		.sort(byName);
};

const NO_TABLE_KEY = "";

const toMessageTables = (records: MessageFilterRecord[]): MessageTables => {
	const filters = withoutSecondaryTable(records, (record) => tableNameOf(record.primaryobjecttypecode) ?? NO_TABLE_KEY);
	const noTable = filters.get(NO_TABLE_KEY);
	const tables: MessageTable[] = [];
	for (const [table, record] of filters) {
		if (table !== NO_TABLE_KEY) {
			tables.push({ table, filterId: normalizeGuid(record.sdkmessagefilterid) });
		}
	}
	return {
		tables: tables.sort((left, right) => left.table.localeCompare(right.table)),
		allowsNoTable: noTable !== undefined || records.length === 0,
		noTableFilterId: noTable ? normalizeGuid(noTable.sdkmessagefilterid) : null,
	};
};

const defaultFirst = (solution: { isDefault: boolean }): number => (solution.isDefault ? 0 : 1);

const bySolutionName = <T extends { friendlyName: string; uniqueName: string; isDefault: boolean }>(left: T, right: T): number =>
	defaultFirst(left) - defaultFirst(right) ||
	left.friendlyName.localeCompare(right.friendlyName, undefined, { sensitivity: "base" }) ||
	left.uniqueName.localeCompare(right.uniqueName);

const solutionNamesOf = (record: SolutionRecord): { uniqueName: string; friendlyName: string; isDefault: boolean } | null => {
	const uniqueName = record.uniquename?.trim() ?? "";
	if (uniqueName === "") {
		return null;
	}
	return { uniqueName, friendlyName: record.friendlyname?.trim() || uniqueName, isDefault: isDefaultSolution(uniqueName) };
};

const toRegistrationSolutions = (records: SolutionRecord[]): RegistrationSolution[] => {
	const solutions = new Map<string, RegistrationSolution>();
	for (const record of records) {
		const names = solutionNamesOf(record);
		if (names && (names.isDefault || (record.ismanaged !== true && record.isvisible !== false))) {
			solutions.set(names.uniqueName.toLowerCase(), { ...names, publisherPrefix: record.publisherid?.customizationprefix?.trim() || null });
		}
	}
	const defaultKey = DEFAULT_SOLUTION_UNIQUE_NAME.toLowerCase();
	if (!solutions.has(defaultKey)) {
		solutions.set(defaultKey, {
			uniqueName: DEFAULT_SOLUTION_UNIQUE_NAME,
			friendlyName: DEFAULT_SOLUTION_FRIENDLY_NAME,
			publisherPrefix: null,
			isDefault: true,
		});
	}
	return [...solutions.values()].sort(bySolutionName);
};

const toStepSolutions = (records: SolutionComponentRecord[]): StepSolution[] => {
	const solutions = new Map<string, StepSolution>();
	for (const { solutionid: record } of records) {
		const names = record ? solutionNamesOf(record) : null;
		if (record && names && (names.isDefault || record.isvisible !== false)) {
			solutions.set(names.uniqueName.toLowerCase(), { ...names, isManaged: record.ismanaged === true });
		}
	}
	return [...solutions.values()].sort(bySolutionName);
};

const requireSolution = (solution: string): string => {
	const uniqueName = solution.trim();
	if (uniqueName === "") {
		throw new DataverseOperationError("InvalidArgument", "Solution is empty");
	}
	if (isDefaultSolution(uniqueName)) {
		throw new DataverseOperationError("InvalidArgument", "Every component is in the Default Solution already");
	}
	return uniqueName;
};

const ONLY_EXISTING = { "If-Match": "*" };

const patchExisting = (http: DataverseHttp, path: string, body: unknown): Promise<void> => http.request("PATCH", path, body, ONLY_EXISTING);

const solutionHeaders = (solution: string | null | undefined, headers?: Record<string, string>): Record<string, string> | undefined =>
	withSolution(headers, solution && !isDefaultSolution(solution) ? solution : null);

export interface PluginRegistrationOperations {
	getRegistration: () => Promise<Registration>;
	getStep: (request: { id: string }) => Promise<RegistrationStepDetails | null>;
	getLayers: (request: RegistrationLayersRequest) => Promise<SolutionLayers>;
	setStepState: (change: StepStateChange) => Promise<StepStateResult>;
	createStep: (request: StepCreate) => Promise<{ id: string }>;
	updateStep: (update: StepUpdate) => Promise<void>;
	deleteStep: (request: { id: string }) => Promise<StepDeletion>;
	createSecureConfiguration: (request: SecureConfigurationCreate) => Promise<{ id: string }>;
	updateSecureConfiguration: (request: SecureConfigurationUpdate) => Promise<void>;
	deleteSecureConfiguration: (request: SecureConfigurationRemoval) => Promise<void>;
	createImage: (request: ImageCreate) => Promise<{ id: string }>;
	updateImage: (update: ImageUpdate) => Promise<void>;
	deleteImage: (request: { id: string }) => Promise<void>;
	listMessages: () => Promise<StepMessage[]>;
	listMessagesForTable: (request: { table: string }) => Promise<TableMessage[]>;
	listTablesForMessage: (request: { messageId: string }) => Promise<MessageTables>;
	listSolutions: () => Promise<RegistrationSolution[]>;
	getStepSolutions: (request: { id: string }) => Promise<StepSolution[]>;
	addStepToSolution: (request: StepSolutionAddition) => Promise<void>;
	registerPackage: (request: PackageCreate) => Promise<{ id: string }>;
	updatePackage: (update: BuildUpdate) => Promise<void>;
	updateAssembly: (update: BuildUpdate) => Promise<void>;
	deletePackage: (request: { id: string }) => Promise<void>;
	deleteAssembly: (request: { id: string }) => Promise<void>;
	deletePluginType: (request: { id: string }) => Promise<void>;
}

export const pluginRegistrationOperations = (http: DataverseHttp): PluginRegistrationOperations => ({
	getRegistration: async () => {
		const [packages, assemblies, pluginTypes, steps, images] = await Promise.all([
			getAllPages<PackageRecord>(http, PACKAGES_PATH, FORMATTED_VALUES),
			getAllPages<AssemblyRecord>(http, ASSEMBLIES_PATH),
			getAllPages<PluginTypeRecord>(http, TYPES_PATH),
			getAllPages<StepRecord>(http, STEPS_PATH, FORMATTED_VALUES),
			getAllPages<ImageRecord>(http, IMAGES_PATH),
		]);
		return composeRegistration({
			packages: packages.rows,
			assemblies: assemblies.rows,
			pluginTypes: pluginTypes.rows,
			steps: steps.rows,
			images: images.rows,
		});
	},
	getStep: async ({ id }) => {
		const stepId = requireGuid(id, "Step");
		const record = await readOrNull<StepRecord>(http, `sdkmessageprocessingsteps(${stepId})?${STEP_QUERY}`, FORMATTED_VALUES);
		const handlerId = record ? eventHandlerOf(record) : null;
		if (!record || !handlerId) {
			return null;
		}
		const [type, images, secureConfiguration] = await Promise.all([
			readTypeOfStep(http, handlerId),
			getAllPages<ImageRecord>(http, `${IMAGES_PATH}&$filter=_sdkmessageprocessingstepid_value eq ${stepId}`),
			readSecureConfiguration(http, guidOrNull(record._sdkmessageprocessingstepsecureconfigid_value)),
		]);
		if (!type) {
			return null;
		}
		return { ...toStep(record, type.pluginType, images.rows.map(toImage)), assembly: type.assembly, secureConfiguration };
	},
	getLayers: ({ id, componentName }) => solutionLayerOperations(http).getSolutionLayers({ componentId: id, solutionComponentName: componentName }),
	setStepState: async ({ ids, enabled }) => {
		const stepIds = ids.map((id) => requireGuid(id, "Step"));
		const body = enabled ? STEP_ENABLED : STEP_DISABLED;
		const failed: StepStateFailure[] = [];
		for (const group of chunk(stepIds, STATE_CONCURRENCY)) {
			const results = await Promise.allSettled(group.map((id) => patchExisting(http, `sdkmessageprocessingsteps(${id})`, body)));
			results.forEach((result, index) => {
				const id = group[index];
				if (result.status === "rejected" && id !== undefined) {
					failed.push({ id, message: describeError(result.reason) });
				}
			});
		}
		return { updated: stepIds.length - failed.length, failed };
	},
	createStep: async (request) => {
		const created = await http.request<StepRecord | undefined>(
			"POST",
			STEPS,
			toNewStepPayload(request),
			solutionHeaders(request.solution, RETURN_REPRESENTATION)
		);
		const id = guidOrNull(created?.sdkmessageprocessingstepid);
		if (!id) {
			throw new Error("The platform did not return the new step");
		}
		return { id };
	},
	updateStep: async ({ id, changes }) => {
		const stepId = requireGuid(id, "Step");
		const payload = toStepPayload(changes);
		if (Object.keys(payload).length > 0) {
			await patchExisting(http, `sdkmessageprocessingsteps(${stepId})`, payload);
		}
	},
	deleteStep: async ({ id }) => {
		const stepId = requireGuid(id, "Step");
		const secured = await http.get<SecuredStepRecord | undefined>(`sdkmessageprocessingsteps(${stepId})?$select=${SECURE_CONFIGURATION_LOOKUP}`);
		const secureConfigurationId = guidOrNull(secured?.[SECURE_CONFIGURATION_LOOKUP]);
		await http.delete(`sdkmessageprocessingsteps(${stepId})`);
		return secureConfigurationId ? deleteSecureConfigurationOf(http, secureConfigurationId) : { secureConfigurationFailure: null };
	},
	createSecureConfiguration: async ({ stepId, value }) => {
		const step = stepId === null ? null : requireGuid(stepId, "Step");
		const created = await http.request<SecureConfigurationRecord | undefined>(
			"POST",
			SECURE_CONFIGURATIONS,
			{ secureconfig: value },
			RETURN_REPRESENTATION
		);
		const id = guidOrNull(created?.sdkmessageprocessingstepsecureconfigid);
		if (!id) {
			throw new Error("The platform did not return the new secure configuration");
		}
		if (step === null) {
			return { id };
		}
		try {
			await patchExisting(http, `sdkmessageprocessingsteps(${step})`, { [SECURE_CONFIGURATION_BIND]: `/${SECURE_CONFIGURATIONS}(${id})` });
		} catch (error) {
			await deleteQuietly(http, `${SECURE_CONFIGURATIONS}(${id})`);
			throw error;
		}
		return { id };
	},
	updateSecureConfiguration: async ({ id, value }) => {
		await patchExisting(http, `${SECURE_CONFIGURATIONS}(${requireGuid(id, "Secure configuration")})`, { secureconfig: value });
	},
	deleteSecureConfiguration: async ({ stepId, id }) => {
		const step = stepId === null ? null : requireGuid(stepId, "Step");
		const secureConfigurationId = requireGuid(id, "Secure configuration");
		if (step !== null) {
			await patchExisting(http, `sdkmessageprocessingsteps(${step})`, { [SECURE_CONFIGURATION_BIND]: null });
		}
		await http.delete(`${SECURE_CONFIGURATIONS}(${secureConfigurationId})`);
	},
	createImage: async (request) => {
		const created = await http.request<ImageRecord | undefined>(
			"POST",
			IMAGES,
			toNewImagePayload(request),
			solutionHeaders(request.solution, RETURN_REPRESENTATION)
		);
		const id = guidOrNull(created?.sdkmessageprocessingstepimageid);
		if (!id) {
			throw new Error("The platform did not return the new Image");
		}
		return { id };
	},
	updateImage: async ({ id, changes }) => {
		const imageId = requireGuid(id, "Image");
		const payload = toImagePayload(changes);
		if (Object.keys(payload).length > 0) {
			await patchExisting(http, `${IMAGES}(${imageId})`, payload);
		}
	},
	deleteImage: async ({ id }) => {
		await http.delete(`${IMAGES}(${requireGuid(id, "Image")})`);
	},
	listMessages: async () => {
		const [messages, customApis] = await Promise.all([getAllPages<MessageRecord>(http, MESSAGES_PATH), readCustomApis(http)]);
		return toStepMessages(messages.rows, customApis);
	},
	listMessagesForTable: async ({ table }) => {
		const filters = await getAllPages<MessageFilterRecord>(http, filtersOfTablePath(requireLogicalName(table, "Table")));
		return toTableMessages(filters.rows);
	},
	listTablesForMessage: async ({ messageId }) => {
		const filters = await getAllPages<MessageFilterRecord>(http, filtersOfMessagePath(requireGuid(messageId, "Message")));
		return toMessageTables(filters.rows);
	},
	listSolutions: async () => toRegistrationSolutions((await getAllPages<SolutionRecord>(http, SOLUTIONS_PATH)).rows),
	getStepSolutions: async ({ id }) => toStepSolutions((await getAllPages<SolutionComponentRecord>(http, solutionsOfStepPath(requireGuid(id, "Step")))).rows),
	addStepToSolution: async ({ id, solution }) => {
		await http.post("AddSolutionComponent", {
			ComponentId: requireGuid(id, "Step"),
			ComponentType: STEP_COMPONENT_TYPE,
			SolutionUniqueName: requireSolution(solution),
			AddRequiredComponents: false,
		});
	},
	registerPackage: async ({ name, version, content, solution }) => {
		const packageName = requireText(name, "Package name");
		const created = await http.request<PackageRecord | undefined>(
			"POST",
			NEW_PACKAGE_PATH,
			{
				name: packageName,
				uniquename: packageName,
				version: requireText(version, "Package version"),
				content: requireContent(content, "Package"),
			},
			solutionHeaders(solution, RETURN_REPRESENTATION)
		);
		const id = guidOrNull(created?.pluginpackageid);
		if (!id) {
			throw new Error("The platform did not return the new Package");
		}
		return { id };
	},
	updatePackage: async ({ id, content }) => {
		await patchExisting(http, `pluginpackages(${requireGuid(id, "Package")})`, { content: requireContent(content, "Package") });
	},
	updateAssembly: async ({ id, content }) => {
		await patchExisting(http, `pluginassemblies(${requireGuid(id, "Assembly")})`, { content: requireContent(content, "Assembly") });
	},
	deletePackage: async ({ id }) => {
		await http.delete(`pluginpackages(${requireGuid(id, "Package")})`);
	},
	deleteAssembly: async ({ id }) => {
		await http.delete(`pluginassemblies(${requireGuid(id, "Assembly")})`);
	},
	deletePluginType: async ({ id }) => {
		await http.delete(`plugintypes(${requireGuid(id, "Plug-in Type")})`);
	},
});
