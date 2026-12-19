import { Button, makeStyles, mergeClasses, Text, tokens, Tooltip } from "@fluentui/react-components";
import { ArrowClockwise20Regular, PlugConnectedSettings20Regular } from "@fluentui/react-icons";

import { ConnectionPicker } from "@/shared/components";
import { type ConnectionTarget } from "@/shared/connections";
import { type Environment } from "@/shared/storage";

const NARROW_HEADER = "@container (max-width: 559px)";

const useStyles = makeStyles({
	bar: {
		display: "flex",
		alignItems: "flex-end",
		flexShrink: 0,
		columnGap: tokens.spacingHorizontalL,
		minWidth: 0,
		padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalL} ${tokens.spacingVerticalS} ${tokens.spacingHorizontalXL}`,
		backgroundColor: tokens.colorNeutralBackground1,
		borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
	},
	hostedBar: {
		paddingLeft: tokens.spacingHorizontalM,
		paddingRight: tokens.spacingHorizontalM,
	},
	brand: {
		display: "flex",
		alignItems: "center",
		alignSelf: "center",
		flexShrink: 0,
		columnGap: tokens.spacingHorizontalSNudge,
	},
	brandIcon: {
		fontSize: "20px",
		color: tokens.colorBrandForeground1,
	},
	brandText: {
		margin: 0,
		[NARROW_HEADER]: {
			display: "none",
		},
	},
	picker: {
		flexGrow: 1,
		flexShrink: 1,
		minWidth: "160px",
		maxWidth: "300px",
		"& .fui-Dropdown": {
			minWidth: 0,
			width: "100%",
		},
	},
	spacer: {
		flexGrow: 1,
	},
	fixed: {
		flexShrink: 0,
	},
});

interface PluginRegistrationHeaderProps {
	hosted: boolean;
	connection: ConnectionTarget;
	environments: Environment[];
	connecting: boolean;
	canReload: boolean;
	reloading: boolean;
	onConnectionChange: (connection: ConnectionTarget) => void;
	onReload: () => void;
}

export const PluginRegistrationHeader = ({
	hosted,
	connection,
	environments,
	connecting,
	canReload,
	reloading,
	onConnectionChange,
	onReload,
}: PluginRegistrationHeaderProps) => {
	const styles = useStyles();
	return (
		<header className={mergeClasses(styles.bar, hosted && styles.hostedBar)}>
			<div className={styles.brand}>
				<PlugConnectedSettings20Regular className={styles.brandIcon} />
				<Text as="h1" weight="semibold" size={400} className={styles.brandText}>
					Plug-in Registration
				</Text>
			</div>
			<div className={styles.picker}>
				<ConnectionPicker value={connection} environments={environments} disabled={connecting} onChange={onConnectionChange} />
			</div>
			<div className={styles.spacer} />
			<Tooltip content="Reload the Registration" relationship="label">
				<Button appearance="subtle" icon={<ArrowClockwise20Regular />} className={styles.fixed} disabled={!canReload || reloading} onClick={onReload} />
			</Tooltip>
		</header>
	);
};
