import { Field, makeStyles, tokens, Tooltip } from "@fluentui/react-components";
import { Warning16Regular } from "@fluentui/react-icons";
import { useEffect, useMemo, useRef } from "react";

import { SearchPicker, useAppToast } from "@/shared/components";

import { type RegistrationSolutionChoice } from "./hooks";
import { forgottenSolutionNotice, SOLUTION_PICKER_LABEL, SOLUTION_PICKER_PLACEHOLDER, solutionOptions, SOLUTIONS_NOT_READ } from "./lib";

const useStyles = makeStyles({
	field: {
		minWidth: 0,
	},
	label: {
		display: "flex",
		alignItems: "center",
		columnGap: tokens.spacingHorizontalXS,
		minWidth: 0,
		color: tokens.colorNeutralForeground3,
	},
	labelText: {
		minWidth: 0,
		overflow: "hidden",
		textOverflow: "ellipsis",
		whiteSpace: "nowrap",
	},
	warning: {
		display: "inline-flex",
		flexShrink: 0,
		color: tokens.colorPaletteDarkOrangeForeground1,
	},
});

interface SolutionPickerProps {
	choice: RegistrationSolutionChoice;
	disabled?: boolean;
}

export const SolutionPicker = ({ choice, disabled = false }: SolutionPickerProps) => {
	const styles = useStyles();
	const toast = useAppToast();
	const { solution, solutions, forgotten, error, canChoose, setSolution } = choice;
	const options = useMemo(() => solutionOptions(solutions), [solutions]);
	const told = useRef<string | null>(null);

	useEffect(() => {
		if (forgotten === null) {
			told.current = null;
			return;
		}
		if (told.current === forgotten) {
			return;
		}
		told.current = forgotten;
		const notice = forgottenSolutionNotice(forgotten);
		toast.info(notice.title, notice.text);
		setSolution(solution.uniqueName);
	}, [forgotten, solution.uniqueName, setSolution, toast]);

	return (
		<Field
			className={styles.field}
			label={{
				className: styles.label,
				children: (
					<>
						<span className={styles.labelText}>{SOLUTION_PICKER_LABEL}</span>
						{error ? (
							<Tooltip content={`${SOLUTIONS_NOT_READ}: ${error}`} relationship="description">
								<span className={styles.warning} role="img" aria-label={SOLUTIONS_NOT_READ} tabIndex={0}>
									<Warning16Regular />
								</span>
							</Tooltip>
						) : null}
					</>
				),
			}}>
			<SearchPicker
				label={SOLUTION_PICKER_LABEL}
				value={solution.uniqueName}
				text={solution.friendlyName}
				options={options}
				placeholder={SOLUTION_PICKER_PLACEHOLDER}
				disabled={disabled || !canChoose}
				onPick={setSolution}
			/>
		</Field>
	);
};
