import { type RegistrationPackage, type RegistrationSolution } from "@/shared/types";

const NAME_LIMIT = 100;

const VERSION_LIMIT = 100;

export interface PackageNaming {
	name: string;
	version: string;
}

export const ownPublisherPrefix = ({ isDefault, publisherPrefix }: Pick<RegistrationSolution, "isDefault" | "publisherPrefix">): string | null => {
	const prefix = publisherPrefix?.trim() ?? "";
	return isDefault || prefix === "" ? null : prefix;
};

export const packageNameOf = ({ prefix, id }: { prefix: string; id: string }): string => `${prefix}_${id}`;

export const packageNamingProblem = ({ name, version }: PackageNaming): string | null => {
	if (name.length > NAME_LIMIT) {
		return `The name has ${name.length} characters. Dataverse accepts ${NAME_LIMIT} characters or fewer.`;
	}
	return version.length > VERSION_LIMIT ? `The version has ${version.length} characters. Dataverse accepts ${VERSION_LIMIT} characters or fewer.` : null;
};

export const registeredPackageNamed = (packages: readonly RegistrationPackage[], name: string): RegistrationPackage | null => {
	const wanted = name.trim().toLowerCase();
	const has = (value: string): boolean => value.trim().toLowerCase() === wanted;
	return packages.find((pkg) => has(pkg.uniqueName)) ?? packages.find((pkg) => has(pkg.name)) ?? null;
};
