import { PackageFileError } from "./errors";
import { type NuspecIdentity, parseNuspec } from "./nuspec";
import { readZipEntries, readZipEntry, type ZipEntry } from "./zip";

const NUSPEC_LIMIT = 1024 * 1024;

export interface PackageIdentity extends NuspecIdentity {
	assemblies: ZipEntry[];
}

const isRootNuspec = ({ name }: ZipEntry): boolean => !name.includes("/") && name.toLowerCase().endsWith(".nuspec");

const isLibraryAssembly = ({ name }: ZipEntry): boolean => /^lib\/.*\.dll$/i.test(name);

const nuspecOf = (entries: readonly ZipEntry[]): ZipEntry => {
	const [nuspec, ...others] = entries.filter(isRootNuspec);
	if (!nuspec) {
		throw new PackageFileError("noNuspec", "The file is not a NuGet package. It has no .nuspec file in its root.");
	}
	if (others.length > 0) {
		throw new PackageFileError("severalNuspecs", "The file is not a valid NuGet package. It has more than one .nuspec file in its root.");
	}
	return nuspec;
};

const decodeUtf8 = (bytes: Uint8Array): string => {
	try {
		return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	} catch {
		throw new PackageFileError("badNuspec", "The .nuspec file in the Package is not UTF-8 text.");
	}
};

export const readPackageIdentity = async (bytes: Uint8Array): Promise<PackageIdentity> => {
	const entries = readZipEntries(bytes);
	const nuspec = await readZipEntry({ bytes, entry: nuspecOf(entries), maxSize: NUSPEC_LIMIT });
	return { ...parseNuspec(decodeUtf8(nuspec)), assemblies: entries.filter(isLibraryAssembly) };
};
