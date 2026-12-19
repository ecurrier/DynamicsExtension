import { makeStyles, tokens } from "@fluentui/react-components";

export const NARROW_LIST = "@container (max-width: 560px)";

export const useRowStyles = makeStyles({
	row: {
		borderRadius: tokens.borderRadiusMedium,
	},
	groupRow: {
		minHeight: "40px",
	},
	stepRow: {
		minHeight: "36px",
	},
	imageRow: {
		minHeight: "30px",
		color: tokens.colorNeutralForeground2,
	},
	inert: {
		cursor: "default",
	},
	main: {
		display: "flex",
		alignItems: "center",
		flexGrow: 1,
		flexShrink: 1,
		flexBasis: 0,
		minWidth: 0,
		columnGap: tokens.spacingHorizontalS,
	},
	name: {
		minWidth: 0,
		overflow: "hidden",
		textOverflow: "ellipsis",
		whiteSpace: "nowrap",
	},
	off: {
		color: tokens.colorNeutralForeground3,
	},
	caption: {
		flexShrink: 0,
		color: tokens.colorNeutralForeground3,
		fontSize: tokens.fontSizeBase200,
		whiteSpace: "nowrap",
	},
	narrowHidden: {
		[NARROW_LIST]: {
			display: "none",
		},
	},
	badge: {
		flexShrink: 0,
	},
	grow: {
		flexGrow: 1,
	},
	order: {
		flexShrink: 0,
		minWidth: "16px",
		textAlign: "right",
		color: tokens.colorNeutralForeground3,
		fontVariantNumeric: "tabular-nums",
	},
	state: {
		minWidth: "52px",
		textAlign: "right",
		color: tokens.colorNeutralForeground3,
		fontSize: tokens.fontSizeBase200,
		whiteSpace: "nowrap",
	},
	imageIcon: {
		flexShrink: 0,
		color: tokens.colorNeutralForeground3,
	},
	imageCaption: {
		flexShrink: 1,
		minWidth: 0,
		marginLeft: "auto",
		paddingRight: tokens.spacingHorizontalM,
		overflow: "hidden",
		textOverflow: "ellipsis",
		color: tokens.colorNeutralForeground3,
		fontSize: tokens.fontSizeBase200,
		whiteSpace: "nowrap",
	},
});
