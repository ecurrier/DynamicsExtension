import {
	IMAGE_TYPE_CODES,
	type ImageType,
	type Registration,
	type RegistrationAssembly,
	type RegistrationImage,
	type RegistrationLayersRequest,
	type RegistrationPackage,
	type RegistrationPluginType,
	type RegistrationStep,
	type RegistrationStepDetails,
	type SolutionLayers,
	type StepSecureConfiguration,
	type StepStateChange,
	type StepStateFailure,
	type StepStateResult,
} from "@/shared/types";

import { isAccessDeniedError, isNotFoundError } from "./errors";
import { requireGuid } from "./guards";
import { type DataverseHttp } from "./http";
import { getAllPages } from "./paging";
import { solutionLayerOperations } from "./solutionLayers";
import { chunk } from "../chunk";
import { describeError } from "../errors";
import { normalizeGuid } from "../guid";

const FORMATTED_VALUE = "@OData.Community.Display.V1.FormattedValue";
const FORMATTED_VALUES = { Prefer: 'odata.include-annotations="OData.Community.Display.V1.FormattedValue"' };
const NO_TABLE = "none";

const PACKAGES_PATH = "pluginpackages?$select=pluginpackageid,name,uniquename,version,modifiedon,ismanaged,_modifiedby_value";
const ASSEMBLIES_PATH = "pluginassemblies?$select=pluginassemblyid,name,version,ismanaged,modifiedon,_packageid_value";
const TYPE_SELECT = "$select=plugintypeid,typename,isworkflowactivity,ismanaged,_pluginassemblyid_value";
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

const IMAGES_PATH = `sdkmessageprocessingstepimages?$select=${IMAGE_SELECT}`;

const STEP_ENABLED = { statecode: 0, statuscode: 1 };
const STEP_DISABLED = { statecode: 1, statuscode: 2 };
const STATE_CONCURRENCY = 4;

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
	secureconfig?: string | null;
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

const tableOf = (record: StepRecord): string | null => {
	const table = record.sdkmessagefilterid?.primaryobjecttypecode?.trim() ?? "";
	return table === "" || table === NO_TABLE ? null : table;
};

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

export interface PluginRegistrationOperations {
	getRegistration: () => Promise<Registration>;
	getStep: (request: { id: string }) => Promise<RegistrationStepDetails | null>;
	getLayers: (request: RegistrationLayersRequest) => Promise<SolutionLayers>;
	setStepState: (change: StepStateChange) => Promise<StepStateResult>;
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
		const [typeRecord, images, secureConfiguration] = await Promise.all([
			readOrNull<PluginTypeRecord>(http, `plugintypes(${handlerId})?${TYPE_SELECT}`),
			getAllPages<ImageRecord>(http, `${IMAGES_PATH}&$filter=_sdkmessageprocessingstepid_value eq ${stepId}`),
			readSecureConfiguration(http, guidOrNull(record._sdkmessageprocessingstepsecureconfigid_value)),
		]);
		const pluginType = typeRecord ? toPluginType(typeRecord) : null;
		if (!pluginType) {
			return null;
		}
		return { ...toStep(record, pluginType, images.rows.map(toImage)), secureConfiguration };
	},
	getLayers: ({ id, componentName }) => solutionLayerOperations(http).getSolutionLayers({ componentId: id, solutionComponentName: componentName }),
	setStepState: async ({ ids, enabled }) => {
		const stepIds = ids.map((id) => requireGuid(id, "Step"));
		const body = enabled ? STEP_ENABLED : STEP_DISABLED;
		const failed: StepStateFailure[] = [];
		for (const group of chunk(stepIds, STATE_CONCURRENCY)) {
			const results = await Promise.allSettled(group.map((id) => http.patch(`sdkmessageprocessingsteps(${id})`, body)));
			results.forEach((result, index) => {
				const id = group[index];
				if (result.status === "rejected" && id !== undefined) {
					failed.push({ id, message: describeError(result.reason) });
				}
			});
		}
		return { updated: stepIds.length - failed.length, failed };
	},
});
