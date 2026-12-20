import { Button, Menu, MenuList, MenuPopover, MenuTrigger } from "@fluentui/react-components";
import { Copy20Regular, MoreHorizontal20Regular, TextBulletListSquare20Regular } from "@fluentui/react-icons";

import { type TraceLaunchFilter } from "@/shared/types";

import { DUPLICATE_BLOCKED, OPEN_TRACES_TEXT, type StepModal, traceFilterOfStep, tracesBlocked } from "./lib";
import { ReasonMenuItem } from "./ReasonMenuItem";
import { usePluginRegistration } from "./store";

interface StepMenuProps {
	step: StepModal["original"];
	changed: boolean;
	disabled: boolean;
	onDuplicate: () => void;
	onOpenTraces: (filter: TraceLaunchFilter) => void;
}

export const StepMenu = ({ step, changed, disabled, onDuplicate, onOpenTraces }: StepMenuProps) => {
	const noTraces = usePluginRegistration((state) => tracesBlocked({ connection: state.connection, changed }));
	return (
		<Menu positioning="above-start">
			<MenuTrigger disableButtonEnhancement>
				<Button appearance="subtle" icon={<MoreHorizontal20Regular />} aria-label="More actions for this step" disabled={disabled} />
			</MenuTrigger>
			<MenuPopover>
				<MenuList>
					<ReasonMenuItem text="Duplicate" icon={<Copy20Regular />} blocked={changed ? DUPLICATE_BLOCKED : null} onClick={onDuplicate} />
					<ReasonMenuItem
						text={OPEN_TRACES_TEXT}
						icon={<TextBulletListSquare20Regular />}
						blocked={noTraces}
						onClick={() => onOpenTraces(traceFilterOfStep(step))}
					/>
				</MenuList>
			</MenuPopover>
		</Menu>
	);
};
