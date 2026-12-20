import { MenuItem, Tooltip } from "@fluentui/react-components";
import { type ReactElement, useState } from "react";

interface ReasonMenuItemProps {
	text: string;
	blocked: string | null;
	icon?: ReactElement;
	onClick: () => void;
}

export const ReasonMenuItem = ({ text, blocked, icon, onClick }: ReasonMenuItemProps) => {
	const [tip, setTip] = useState(false);
	return (
		<Tooltip
			content={blocked ?? ""}
			relationship="description"
			positioning="before"
			withArrow
			visible={blocked !== null && tip}
			onVisibleChange={(_, data) => setTip(data.visible)}>
			<MenuItem icon={icon} disabled={blocked !== null} onClick={onClick}>
				{text}
			</MenuItem>
		</Tooltip>
	);
};
