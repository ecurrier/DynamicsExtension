import { DEFAULT_SOLUTION_UNIQUE_NAME, isDefaultSolution, type SearchPickerOption } from "@/shared/lib";
import { type RegistrationSolution, type RegistrationSolutionChoices, type StepSolution } from "@/shared/types";

export const SOLUTION_PICKER_LABEL = "New registrations go to";

export const SOLUTION_PICKER_PLACEHOLDER = "Type to find a solution";

export const DEFAULT_REGISTRATION_SOLUTION: RegistrationSolution = {
	uniqueName: DEFAULT_SOLUTION_UNIQUE_NAME,
	friendlyName: "Default Solution",
	publisherPrefix: null,
	isDefault: true,
};

export interface SolutionChoice {
	solution: RegistrationSolution;
	forgotten: string | null;
}

const sameSolution = (left: string, right: string): boolean => left.trim().toLowerCase() === right.trim().toLowerCase();

const defaultOf = (solutions: readonly RegistrationSolution[] | undefined): RegistrationSolution =>
	solutions?.find((solution) => solution.isDefault) ?? DEFAULT_REGISTRATION_SOLUTION;

export const storedSolution = (choices: RegistrationSolutionChoices | undefined, origin: string | null): string | null => {
	const stored = origin === null ? undefined : choices?.[origin];
	return stored === undefined || stored.trim() === "" || isDefaultSolution(stored) ? null : stored;
};

export const withSolutionChoice = (choices: RegistrationSolutionChoices, origin: string, uniqueName: string): RegistrationSolutionChoices => {
	const others = Object.fromEntries(Object.entries(choices).filter(([key]) => key !== origin));
	return uniqueName.trim() === "" || isDefaultSolution(uniqueName) ? others : { ...others, [origin]: uniqueName };
};

export const chosenSolution = ({ stored, solutions }: { stored: string | null; solutions: readonly RegistrationSolution[] | undefined }): SolutionChoice => {
	if (stored === null) {
		return { solution: defaultOf(solutions), forgotten: null };
	}
	if (!solutions) {
		return { solution: { uniqueName: stored, friendlyName: stored, publisherPrefix: null, isDefault: false }, forgotten: null };
	}
	const known = solutions.find((solution) => sameSolution(solution.uniqueName, stored));
	return known ? { solution: known, forgotten: null } : { solution: defaultOf(solutions), forgotten: stored };
};

const solutionSecondary = ({ uniqueName, publisherPrefix }: RegistrationSolution): string =>
	publisherPrefix ? `${uniqueName} · ${publisherPrefix}_` : uniqueName;

export const solutionOptions = (solutions: readonly RegistrationSolution[]): SearchPickerOption[] =>
	solutions.map((solution) => ({ value: solution.uniqueName, text: solution.friendlyName, secondary: solutionSecondary(solution) }));

export const forgottenSolutionNotice = (uniqueName: string): { title: string; text: string } => ({
	title: `The solution ${uniqueName} is not in this Environment`,
	text: "New registrations go to the Default Solution.",
});

export const SOLUTIONS_NOT_READ = "The solutions could not be read";

export const NO_OWN_SOLUTION_TEXT = "In no solution of its own";

export const STEP_SOLUTIONS_LOADING_TEXT = "Reading the solutions that hold this step...";

export const STEP_SOLUTIONS_NOT_READ = "The solutions that hold this step could not be read";

const stepSolutionName = (solution: StepSolution): string => (solution.isManaged ? `${solution.friendlyName} (managed)` : solution.friendlyName);

export const stepSolutionsText = (solutions: readonly StepSolution[]): string => {
	const own = solutions.filter((solution) => !solution.isDefault);
	if (own.length === 0) {
		return NO_OWN_SOLUTION_TEXT;
	}
	return `${own.length === 1 ? "In solution" : "In solutions"}: ${own.map(stepSolutionName).join(", ")}`;
};

export const solutionToAddTo = ({
	chosen,
	solutions,
}: {
	chosen: RegistrationSolution | null;
	solutions: readonly StepSolution[] | undefined;
}): RegistrationSolution | null => {
	if (!chosen || chosen.isDefault || !solutions) {
		return null;
	}
	return solutions.some((solution) => sameSolution(solution.uniqueName, chosen.uniqueName)) ? null : chosen;
};

export const addToSolutionLabel = (solution: Pick<RegistrationSolution, "friendlyName">): string => `Add to ${solution.friendlyName}`;
