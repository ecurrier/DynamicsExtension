import { MessageBar, MessageBarBody, MessageBarTitle } from "@fluentui/react-components";

import { type StepModalFailure } from "./lib";
import { useStepDialogStyles } from "./stepDialogStyles";

interface StepFailureBarProps {
	failure: Pick<StepModalFailure, "title" | "summary" | "message">;
}

export const StepFailureBar = ({ failure }: StepFailureBarProps) => {
	const styles = useStepDialogStyles();
	return (
		<MessageBar intent="error" layout="multiline" className={styles.bar}>
			<MessageBarBody>
				<MessageBarTitle>{failure.title}</MessageBarTitle>
				{failure.summary}
				<span className={styles.platform}>{failure.message}</span>
			</MessageBarBody>
		</MessageBar>
	);
};
