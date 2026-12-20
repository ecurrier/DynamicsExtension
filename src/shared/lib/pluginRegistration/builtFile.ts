import { type FileHandleOwner } from "../fileHandles";

const EXTENSIONS: Record<FileHandleOwner, string> = { package: ".nupkg", assembly: ".dll" };

const TARGETS: Record<FileHandleOwner, string> = { package: "A Package", assembly: "An Assembly that is not in a Package" };

export const builtFileExtension = (kind: FileHandleOwner): string => EXTENSIONS[kind];

export const builtFileProblem = (kind: FileHandleOwner, fileName: string): string | null =>
	fileName.trim().toLowerCase().endsWith(EXTENSIONS[kind])
		? null
		: `${fileName} is not a ${EXTENSIONS[kind]} file. ${TARGETS[kind]} takes a ${EXTENSIONS[kind]} file.`;

const packageIds = (name: string, uniqueName: string): string[] => {
	const separator = uniqueName.indexOf("_");
	const stripped = separator > 0 ? uniqueName.slice(separator + 1) : uniqueName;
	return [name, uniqueName, stripped].map((value) => value.trim().toLowerCase()).filter((value) => value !== "");
};

export const fileNameMatchesPackage = (fileName: string, { name, uniqueName }: { name: string; uniqueName: string }): boolean => {
	const lower = fileName.trim().toLowerCase();
	return packageIds(name, uniqueName).some((id) => lower === `${id}.nupkg` || lower.startsWith(`${id}.`));
};

export const fileNameMatchesAssembly = (fileName: string, { name }: { name: string }): boolean =>
	fileName.trim().toLowerCase() === `${name.trim().toLowerCase()}.dll`;

export const isNewBuild = ({ builtAt, modifiedOn }: { builtAt: number | null; modifiedOn: string | null }): boolean => {
	if (builtAt === null || modifiedOn === null) {
		return false;
	}
	const registered = Date.parse(modifiedOn);
	return !Number.isNaN(registered) && builtAt > registered;
};
