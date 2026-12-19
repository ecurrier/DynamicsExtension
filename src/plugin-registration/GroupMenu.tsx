import { Button, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger } from "@fluentui/react-components";
import { MoreHorizontal20Regular } from "@fluentui/react-icons";

import { type RegistrationGroup } from "@/shared/types";

import { useRegistrationActions } from "./actions";
import { canSetStepState, groupSteps, groupTitle, stepStateCounts, stepStateItemText, type StepsById } from "./lib";

const STEP_STATES = [true, false] as const;

interface GroupMenuProps {
	group: RegistrationGroup;
	steps: StepsById;
}

const GroupMenuItems = ({ group, steps }: GroupMenuProps) => {
	const { setGroupStepState } = useRegistrationActions();
	const beneath = groupSteps(group, steps);
	const counts = stepStateCounts(beneath);
	return (
		<>
			{STEP_STATES.map((enabled) => (
				<MenuItem key={String(enabled)} disabled={!canSetStepState(enabled, counts)} onClick={() => setGroupStepState({ steps: beneath, enabled })}>
					{stepStateItemText(enabled, counts)}
				</MenuItem>
			))}
		</>
	);
};

export const GroupMenu = ({ group, steps }: GroupMenuProps) => (
	<Menu positioning="below-end">
		<MenuTrigger disableButtonEnhancement>
			<Button appearance="subtle" size="small" icon={<MoreHorizontal20Regular />} aria-label={`Actions for ${groupTitle(group)}`} />
		</MenuTrigger>
		<MenuPopover>
			<MenuList>
				<GroupMenuItems group={group} steps={steps} />
			</MenuList>
		</MenuPopover>
	</Menu>
);
