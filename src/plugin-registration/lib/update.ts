import { type FileHandleOwner, type PickedFile } from "@/shared/lib";
import { fileNameMatchesAssembly, fileNameMatchesPackage } from "@/shared/lib/pluginRegistration";
import { type Registration, type RegistrationGroup, type SolutionLayers } from "@/shared/types";

import { type StepNotice } from "./stepModal";

export interface UpdateTarget {
	kind: FileHandleOwner;
	id: string;
	name: string;
	uniqueName: string;
	version: string | null;
	isManaged: boolean;
	modifiedOn: string | null;
}

export type UpdatePhase = "encoding" | "uploading" | "reading";

export interface UpdateFailure {
	title: string;
	summary: string | null;
	message: string;
}

export interface UpdateModal {
	visit: number;
	target: UpdateTarget;
	file: PickedFile | null;
	busy: UpdatePhase | null;
	failure: UpdateFailure | null;
}

const KILOBYTE = 1024;

const MEGABYTE = KILOBYTE * 1024;

const KIND_LABELS: Record<FileHandleOwner, string> = { package: "Package", assembly: "Assembly" };

export const UPDATE_TEXT = "Update";

export const NEW_BUILD_TEXT = "New build";

export const UPDATE_PHASE_TEXTS: Record<UpdatePhase, string> = {
	encoding: "Encoding the file...",
	uploading: "Uploading to Dataverse. A large file can take a minute...",
	reading: "Reading the Registration...",
};

export const ASSEMBLY_UPDATE_NOTE = "Power Tools does not register Plug-in Types that the build adds, or unregister Plug-in Types that it removes.";

const updateTarget = (registration: Pick<Registration, "packages" | "assemblies">, kind: FileHandleOwner, id: string): UpdateTarget | null => {
	if (kind === "package") {
		const pkg = registration.packages.find((candidate) => candidate.id === id);
		return pkg
			? { kind, id, name: pkg.name, uniqueName: pkg.uniqueName, version: pkg.version, isManaged: pkg.isManaged, modifiedOn: pkg.modifiedOn }
			: null;
	}
	const assembly = registration.assemblies.find((candidate) => candidate.id === id);
	return assembly && assembly.packageId === null
		? {
				kind,
				id,
				name: assembly.name,
				uniqueName: assembly.name,
				version: assembly.version,
				isManaged: assembly.isManaged,
				modifiedOn: assembly.modifiedOn,
			}
		: null;
};

export const updateTargetOf = (group: RegistrationGroup): UpdateTarget | null => {
	switch (group.kind) {
		case "package":
			return updateTarget({ packages: [group.package], assemblies: [] }, "package", group.package.id);
		case "assembly":
			return updateTarget({ packages: [], assemblies: [group.assembly] }, "assembly", group.assembly.id);
		case "pluginType":
		case "table":
		case "message":
			return null;
	}
};

export const refreshedTarget = (registration: Registration, { kind, id }: Pick<UpdateTarget, "kind" | "id">): UpdateTarget | null =>
	updateTarget(registration, kind, id);

export const updateLabel = ({ name }: Pick<UpdateTarget, "name">): string => `${UPDATE_TEXT} ${name}`;

export const updateSubtitle = ({ kind, version }: Pick<UpdateTarget, "kind" | "version">): string =>
	`${KIND_LABELS[kind]} · registered version ${version ?? "unknown"}`;

export const managedTargetNotice = (kind: FileHandleOwner, layers: Pick<SolutionLayers, "hasUnmanagedLayer"> | undefined): StepNotice =>
	layers?.hasUnmanagedLayer
		? {
				title: `This ${KIND_LABELS[kind]} already has an Active layer`,
				text: "Solution imports will not override it. The build you upload now becomes that layer.",
			}
		: {
				title: `This ${KIND_LABELS[kind]} is managed`,
				text: "Updating it here adds an Active layer on top of its solution. Later imports of that solution will not replace this build until the layer is removed.",
			};

export const fileNameNote = (fileName: string, target: Pick<UpdateTarget, "kind" | "name" | "uniqueName">): string | null => {
	if (target.kind === "package") {
		return fileNameMatchesPackage(fileName, target)
			? null
			: "The file name does not look like this Package. Dataverse rejects an upload whose package id differs from the registered one.";
	}
	return fileNameMatchesAssembly(fileName, target)
		? null
		: `The file name does not look like this Assembly. Make sure that the file is a build of ${target.name}.`;
};

export const formatFileSize = (bytes: number): string => {
	if (bytes < KILOBYTE) {
		return `${bytes} B`;
	}
	return bytes < MEGABYTE ? `${(bytes / KILOBYTE).toFixed(1)} KB` : `${(bytes / MEGABYTE).toFixed(2)} MB`;
};

export const formatTimestamp = (value: string | null): string => {
	if (!value) {
		return "";
	}
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
};

export const fileFacts = ({ size, lastModified }: Pick<File, "size" | "lastModified">): string =>
	`${formatFileSize(size)} · built ${new Date(lastModified).toLocaleString()}`;

export const updateToast = ({ name }: Pick<UpdateTarget, "name">): string => `${name} updated`;

export const describeUpdate = (previous: Pick<UpdateTarget, "version">, refreshed: Pick<UpdateTarget, "version" | "modifiedOn"> | null): string => {
	if (!refreshed) {
		return "The file was uploaded. Reload to see the new modified time.";
	}
	const parts = [`Modified ${formatTimestamp(refreshed.modifiedOn) || "just now"}`];
	if (refreshed.version && refreshed.version !== previous.version) {
		parts.push(`version ${previous.version ?? "unknown"} to ${refreshed.version}`);
	}
	return parts.join(" · ");
};

export const unreadableFile = (message: string): UpdateFailure => ({
	title: "The file could not be read",
	summary: "Nothing was uploaded. Choose the file again.",
	message,
});

export const updateRejected = (message: string): UpdateFailure => ({ title: "The update was rejected", summary: null, message });
