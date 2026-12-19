import { Button, makeStyles, Tab, TabList, tokens } from "@fluentui/react-components";

import { SearchField } from "@/shared/components";
import { type RegistrationGrouping } from "@/shared/types";

import { GROUPING_LABELS, GROUPINGS, toGrouping } from "./lib";
import { NARROW_LIST } from "./rowStyles";

const useStyles = makeStyles({
	bar: {
		display: "flex",
		alignItems: "center",
		flexWrap: "wrap",
		columnGap: tokens.spacingHorizontalM,
		rowGap: tokens.spacingVerticalS,
		minWidth: 0,
	},
	tabs: {
		flexShrink: 0,
	},
	search: {
		flexGrow: 1,
		flexShrink: 1,
		flexBasis: "160px",
		maxWidth: "320px",
		[NARROW_LIST]: {
			maxWidth: "none",
		},
	},
	spacer: {
		flexGrow: 1,
		[NARROW_LIST]: {
			display: "none",
		},
	},
	toggle: {
		flexShrink: 0,
	},
});

interface RegistrationBarProps {
	grouping: RegistrationGrouping;
	search: string;
	anyOpen: boolean;
	canExpand: boolean;
	listId: string;
	onGroupingChange: (grouping: RegistrationGrouping) => void;
	onSearchChange: (search: string) => void;
	onExpandAll: () => void;
	onCollapseAll: () => void;
}

export const RegistrationBar = ({
	grouping,
	search,
	anyOpen,
	canExpand,
	listId,
	onGroupingChange,
	onSearchChange,
	onExpandAll,
	onCollapseAll,
}: RegistrationBarProps) => {
	const styles = useStyles();
	return (
		<div className={styles.bar}>
			<TabList
				size="small"
				className={styles.tabs}
				aria-label="Grouping"
				selectedValue={grouping}
				onTabSelect={(_, data) => onGroupingChange(toGrouping(data.value))}>
				{GROUPINGS.map((value) => (
					<Tab key={value} value={value} aria-controls={listId}>
						{GROUPING_LABELS[value]}
					</Tab>
				))}
			</TabList>
			<SearchField
				className={styles.search}
				value={search}
				onChange={onSearchChange}
				placeholder="Search steps"
				aria-label="Search steps by Plug-in Type, message, Table or filtering Column"
			/>
			<div className={styles.spacer} />
			<Button
				appearance="subtle"
				className={styles.toggle}
				disabled={!anyOpen && !canExpand}
				aria-controls={listId}
				onClick={anyOpen ? onCollapseAll : onExpandAll}>
				{anyOpen ? "Collapse all" : "Expand all"}
			</Button>
		</div>
	);
};
