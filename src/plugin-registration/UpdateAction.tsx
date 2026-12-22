import { Button } from "@fluentui/react-components";
import { ArrowUpload16Regular } from "@fluentui/react-icons";

import { TextBadge } from "@/shared/components";

import { useRegistrationActions } from "./actions";
import { useNewBuild } from "./hooks";
import { NEW_BUILD_TEXT, UPDATE_TEXT, updateLabel, type UpdateTarget } from "./lib";
import { useRowStyles } from "./rowStyles";

export const UpdateAction = ({ target }: { target: UpdateTarget }) => {
	const styles = useRowStyles();
	const { openUpdate } = useRegistrationActions();
	const newBuild = useNewBuild(target);
	const label = updateLabel(target);
	return (
		<>
			{newBuild ? (
				<TextBadge appearance="tint" color="brand" size="small" className={styles.badge}>
					{NEW_BUILD_TEXT}
				</TextBadge>
			) : null}
			<Button
				appearance={newBuild ? "primary" : "subtle"}
				size="small"
				icon={<ArrowUpload16Regular />}
				aria-label={newBuild ? `${label}, ${NEW_BUILD_TEXT}` : label}
				onClick={() => openUpdate(target)}>
				{UPDATE_TEXT}
			</Button>
		</>
	);
};
