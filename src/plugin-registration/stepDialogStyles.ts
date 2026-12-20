import { makeStyles, tokens } from "@fluentui/react-components";

export const useStepDialogStyles = makeStyles({
	surface: {
		width: "620px",
		maxWidth: "calc(100vw - 32px)",
	},
	subtitle: {
		display: "block",
		color: tokens.colorNeutralForeground3,
		fontSize: tokens.fontSizeBase300,
		fontWeight: tokens.fontWeightRegular,
		lineHeight: tokens.lineHeightBase300,
		overflow: "hidden",
		textOverflow: "ellipsis",
		whiteSpace: "nowrap",
	},
	content: {
		display: "flex",
		flexDirection: "column",
		rowGap: tokens.spacingVerticalM,
		minHeight: 0,
		overflowY: "hidden",
		paddingTop: tokens.spacingVerticalXS,
	},
	scroller: {
		display: "flex",
		flexDirection: "column",
		flexGrow: 1,
		rowGap: tokens.spacingVerticalM,
		minHeight: 0,
		overflowY: "auto",
		margin: `calc(${tokens.strokeWidthThick} * -1)`,
		padding: tokens.strokeWidthThick,
	},
	bar: {
		flexShrink: 0,
	},
	platform: {
		display: "block",
		marginTop: tokens.spacingVerticalXS,
		overflowWrap: "anywhere",
	},
	quiet: {
		color: tokens.colorNeutralForeground3,
	},
});
