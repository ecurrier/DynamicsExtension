import { Button, Menu, MenuDivider, MenuItem, MenuList, MenuPopover, MenuTrigger } from "@fluentui/react-components";
import { MoreHorizontal20Regular } from "@fluentui/react-icons";

import { type RegistrationGroup } from "@/shared/types";

import { useRegistrationActions } from "./actions";
import {
	canSetStepState,
	groupSteps,
	groupTitle,
	OPEN_TRACES_TEXT,
	stepStateCounts,
	stepStateItemText,
	type StepsById,
	traceFilterOfGroup,
	tracesBlocked,
	unregisterMenuItem,
} from "./lib";
import { ReasonMenuItem } from "./ReasonMenuItem";
import { usePluginRegistration } from "./store";

const STEP_STATES = [true, false] as const;

interface GroupMenuProps {
	group: RegistrationGroup;
	parent: RegistrationGroup | null;
	steps: StepsById;
}

const GroupMenuItems = ({ group, parent, steps }: GroupMenuProps) => {
	const { setGroupStepState, openUnregister, openTraces } = useRegistrationActions();
	const blocked = usePluginRegistration((state) => tracesBlocked({ connection: state.connection }));
	const traceFilter = traceFilterOfGroup(group);
	const beneath = groupSteps(group, steps);
	const counts = stepStateCounts(beneath);
	const unregister = unregisterMenuItem({ group, parent, steps });
	return (
		<>
			{STEP_STATES.map((enabled) => (
				<MenuItem key={String(enabled)} disabled={!canSetStepState(enabled, counts)} onClick={() => setGroupStepState({ steps: beneath, enabled })}>
					{stepStateItemText(enabled, counts)}
				</MenuItem>
			))}
			{traceFilter ? <ReasonMenuItem text={OPEN_TRACES_TEXT} blocked={blocked} onClick={() => openTraces(traceFilter)} /> : null}
			{unregister ? (
				<>
					<MenuDivider />
					<MenuItem disabled={unregister.disabled} onClick={() => openUnregister(unregister.target, group.key)}>
						{unregister.text}
					</MenuItem>
				</>
			) : null}
		</>
	);
};

export const GroupMenu = ({ group, parent, steps }: GroupMenuProps) => (
	<Menu positioning="below-end">
		<MenuTrigger disableButtonEnhancement>
			<Button appearance="subtle" size="small" icon={<MoreHorizontal20Regular />} aria-label={`Actions for ${groupTitle(group)}`} />
		</MenuTrigger>
		<MenuPopover>
			<MenuList>
				<GroupMenuItems group={group} parent={parent} steps={steps} />
			</MenuList>
		</MenuPopover>
	</Menu>
);
