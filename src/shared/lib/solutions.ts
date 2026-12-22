export const DEFAULT_SOLUTION_ID = "fd140aaf-4df4-11dd-bd17-0019b9312238";

export const DEFAULT_SOLUTION_UNIQUE_NAME = "Default";

export const defaultSolutionName = (name: string): boolean => name.trim().toLowerCase() === "default solution";

export const isDefaultSolution = (uniqueName: string): boolean => uniqueName.trim().toLowerCase() === DEFAULT_SOLUTION_UNIQUE_NAME.toLowerCase();
