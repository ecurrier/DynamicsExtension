import { type SearchPickerOption } from "@/shared/lib";
import { type PackageIdentity } from "@/shared/lib/nupkg";
import { ownPublisherPrefix, packageNameOf, packageNamingProblem, registeredPackageNamed } from "@/shared/lib/pluginRegistration";
import { type Registration, type RegistrationSolution } from "@/shared/types";

import { solutionOptions } from "./solutions";
import { refreshedTarget, type UpdateFailure, type UpdatePhase, type UpdateTarget } from "./update";

export interface RegisterPackageModal {
	visit: number;
	busy: UpdatePhase | null;
	failure: UpdateFailure | null;
}

export interface PackageRegistration {
	name: string;
	version: string;
	solution: string;
}

export interface PackageReview {
	name: string | null;
	registered: UpdateTarget | null;
	problem: string | null;
	plan: PackageRegistration | null;
}

const SEPARATOR = " · ";

export const REGISTER_PACKAGE_TEXT = "Register Package";

export const PACKAGE_SOLUTION_LABEL = "Solution";

export const PACKAGE_NOTE = "Dataverse registers the Assemblies and Plug-in Types it finds in the file.";

export const PACKAGE_SOLUTION_NEEDED = "A Package needs a solution with your own publisher prefix.";

export const NO_PACKAGE_SOLUTION = "This Environment has no unmanaged solution with a publisher prefix. Create one first.";

export const readingText = (what: string): string => `Reading the ${what}...`;

export const packageSolutionText = ({ friendlyName, publisherPrefix }: Pick<RegistrationSolution, "friendlyName" | "publisherPrefix">): string =>
	[friendlyName, ...(publisherPrefix ? [`publisher prefix ${publisherPrefix}`] : [])].join(SEPARATOR);

export const packageSolutionOptions = (solutions: readonly RegistrationSolution[]): SearchPickerOption[] =>
	solutionOptions(solutions.filter((solution) => ownPublisherPrefix(solution) !== null));

export const reviewPackage = ({
	identity,
	solution,
	registration,
}: {
	identity: Pick<PackageIdentity, "id" | "version">;
	solution: RegistrationSolution | null;
	registration: Registration | undefined;
}): PackageReview => {
	const prefix = solution ? ownPublisherPrefix(solution) : null;
	if (!solution || prefix === null) {
		return { name: null, registered: null, problem: null, plan: null };
	}
	const name = packageNameOf({ prefix, id: identity.id });
	const known = registeredPackageNamed(registration?.packages ?? [], name);
	const registered = registration && known ? refreshedTarget(registration, { kind: "package", id: known.id }) : null;
	const problem = registered ? null : packageNamingProblem({ name, version: identity.version });
	return { name, registered, problem, plan: registered || problem ? null : { name, version: identity.version, solution: solution.uniqueName } };
};

export const registeredAlreadyText = (name: string, { version }: Pick<UpdateTarget, "version">): string =>
	version ? `${name} is registered already, with version ${version}.` : `${name} is registered already.`;

export const unreadablePackage = (message: string): UpdateFailure => ({ title: "The Package could not be read", summary: null, message });

export const packageRejected = (message: string): UpdateFailure => ({ title: "The Package was not registered", summary: null, message });

export const packageUnanswered = (message: string): UpdateFailure => ({
	title: "Dataverse did not answer in time",
	summary: "Dataverse can still register the Package. Reload the Registration before you try again.",
	message,
});

export const packageToast = (name: string): string => `${name} registered`;

const counted = (count: number, one: string): string => `${count} ${one}${count === 1 ? "" : "s"}`;

export const describeRegisteredPackage = (registration: Registration | undefined, id: string): string => {
	if (!registration?.packages.some((pkg) => pkg.id === id)) {
		return "Reload the Registration to see it.";
	}
	const assemblyIds = new Set(registration.assemblies.filter((assembly) => assembly.packageId === id).map((assembly) => assembly.id));
	const pluginTypes = registration.pluginTypes.filter((pluginType) => assemblyIds.has(pluginType.assemblyId));
	const assemblies = assemblyIds.size === 1 ? "1 Assembly" : `${assemblyIds.size} Assemblies`;
	return [assemblies, counted(pluginTypes.length, "Plug-in Type")].join(SEPARATOR);
};
