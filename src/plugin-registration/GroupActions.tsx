import { Button } from "@fluentui/react-components";
import { Add16Regular } from "@fluentui/react-icons";

import { type RegistrationGroup } from "@/shared/types";

import { useRegistrationActions } from "./actions";
import { GroupMenu } from "./GroupMenu";
import { ADD_STEP_TEXT, addStepLabel, groupStepSeed, type StepsById } from "./lib";

interface GroupActionsProps {
	group: RegistrationGroup;
	parent: RegistrationGroup | null;
	steps: StepsById;
}

export const GroupActions = ({ group, parent, steps }: GroupActionsProps) => {
	const { openRegisterStep } = useRegistrationActions();
	const seed = groupStepSeed(group, parent);
	return (
		<>
			{seed ? (
				<Button appearance="subtle" size="small" icon={<Add16Regular />} aria-label={addStepLabel(group, seed)} onClick={() => openRegisterStep(seed)}>
					{ADD_STEP_TEXT}
				</Button>
			) : null}
			<GroupMenu group={group} steps={steps} />
		</>
	);
};
