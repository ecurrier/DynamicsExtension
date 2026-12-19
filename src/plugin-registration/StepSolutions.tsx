import { Button, makeStyles, Text, tokens } from "@fluentui/react-components";
import { Add16Regular } from "@fluentui/react-icons";
import { useRef } from "react";

import { type RegistrationSolution } from "@/shared/types";

import { type PluginRegistrationGateway, useStepSolutions } from "./hooks";
import { addToSolutionLabel, solutionToAddTo, STEP_SOLUTIONS_LOADING_TEXT, STEP_SOLUTIONS_NOT_READ, stepSolutionsText } from "./lib";

const useStyles = makeStyles({
	root: {
		display: "flex",
		flexWrap: "wrap",
		alignItems: "center",
		flexShrink: 0,
		columnGap: tokens.spacingHorizontalS,
		rowGap: tokens.spacingVerticalXXS,
		minWidth: 0,
		minHeight: "24px",
	},
	quiet: {
		minWidth: 0,
		color: tokens.colorNeutralForeground3,
		overflowWrap: "anywhere",
	},
	error: {
		minWidth: 0,
		color: tokens.colorStatusDangerForeground1,
		overflowWrap: "anywhere",
	},
});

interface StepSolutionsProps {
	gateway: PluginRegistrationGateway;
	stepId: string;
	chosen: RegistrationSolution | null;
	disabled?: boolean;
}

export const StepSolutions = ({ gateway, stepId, chosen, disabled = false }: StepSolutionsProps) => {
	const styles = useStyles();
	const section = useRef<HTMLElement>(null);
	const { solutions, loading, readError, adding, addError, addTo } = useStepSolutions(gateway, stepId);
	const target = solutionToAddTo({ chosen, solutions });

	if (readError !== null) {
		return (
			<section className={styles.root} aria-label="Solutions">
				<Text size={200} className={styles.quiet}>
					{STEP_SOLUTIONS_NOT_READ}: {readError}
				</Text>
			</section>
		);
	}

	return (
		<section ref={section} tabIndex={-1} className={styles.root} aria-label="Solutions">
			<Text size={200} className={styles.quiet}>
				{solutions ? stepSolutionsText(solutions) : loading ? STEP_SOLUTIONS_LOADING_TEXT : null}
			</Text>
			{target ? (
				<Button
					appearance="subtle"
					size="small"
					icon={<Add16Regular />}
					disabled={disabled || adding}
					onClick={() => addTo(target.uniqueName, () => section.current?.focus())}>
					{adding ? "Adding..." : addToSolutionLabel(target)}
				</Button>
			) : null}
			{addError !== null ? (
				<Text size={200} role="alert" className={styles.error}>
					{addError}
				</Text>
			) : null}
		</section>
	);
};
