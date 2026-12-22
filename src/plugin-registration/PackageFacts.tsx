import { makeStyles, tokens } from "@fluentui/react-components";
import { useMemo } from "react";

import { SearchPicker } from "@/shared/components";

import { type RegistrationSolutionChoice } from "./hooks";
import { PACKAGE_SOLUTION_LABEL, packageSolutionOptions, packageSolutionText, readingText, SOLUTION_PICKER_PLACEHOLDER } from "./lib";

const useStyles = makeStyles({
	facts: {
		display: "grid",
		gridTemplateColumns: "80px minmax(0, 1fr)",
		alignItems: "center",
		columnGap: tokens.spacingHorizontalM,
		rowGap: tokens.spacingVerticalS,
		flexShrink: 0,
		margin: 0,
	},
	label: {
		color: tokens.colorNeutralForeground3,
	},
	value: {
		minWidth: 0,
		margin: 0,
		overflowWrap: "anywhere",
	},
});

interface PackageFactsProps {
	identity: { id: string; version: string } | undefined;
	name: string | null;
	solution: RegistrationSolutionChoice;
	choosesSolution: boolean;
	disabled: boolean;
}

export const PackageFacts = ({ identity, name, solution, choosesSolution, disabled }: PackageFactsProps) => {
	const styles = useStyles();
	const options = useMemo(() => packageSolutionOptions(solution.solutions), [solution.solutions]);
	const chosen = solution.solution;
	const named = name !== null || identity === undefined;
	return (
		<dl className={styles.facts}>
			<dt className={styles.label}>{named ? "Name" : "Package id"}</dt>
			<dd className={styles.value}>{identity ? (name ?? identity.id) : readingText("file")}</dd>
			<dt className={styles.label}>Version</dt>
			<dd className={styles.value}>{identity?.version}</dd>
			<dt className={styles.label}>{PACKAGE_SOLUTION_LABEL}</dt>
			<dd className={styles.value}>
				{choosesSolution ? (
					<SearchPicker
						label={PACKAGE_SOLUTION_LABEL}
						value={options.some((option) => option.value === chosen.uniqueName) ? chosen.uniqueName : null}
						options={options}
						placeholder={SOLUTION_PICKER_PLACEHOLDER}
						disabled={disabled || !solution.canChoose || options.length === 0}
						onPick={solution.setSolution}
					/>
				) : solution.loading ? (
					readingText("solutions")
				) : (
					packageSolutionText(chosen)
				)}
			</dd>
		</dl>
	);
};
