import { Button, makeStyles, Menu, MenuButton, MenuItemCheckbox, MenuList, MenuPopover, MenuTrigger, Tab, TabList, tokens } from "@fluentui/react-components";
import { Add20Regular, Filter20Regular } from "@fluentui/react-icons";

import { SearchField } from "@/shared/components";
import { type RegistrationGrouping, type StepFilters } from "@/shared/types";

import {
	activeFilters,
	filterButtonLabel,
	filterButtonText,
	filtersFrom,
	GROUPING_LABELS,
	GROUPINGS,
	REGISTER_PACKAGE_TEXT,
	STEP_FILTER_KEYS,
	STEP_FILTER_LABELS,
	toGrouping,
} from "./lib";

const COMPACT_BAR = "@container (max-width: 860px)";

const FILTERS_NAME = "filters";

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
		[COMPACT_BAR]: {
			flexBasis: "calc(100% - 280px)",
			minWidth: "140px",
			maxWidth: "none",
		},
	},
	spacer: {
		flexGrow: 1,
	},
	toggle: {
		flexShrink: 0,
	},
});

interface RegistrationBarProps {
	grouping: RegistrationGrouping;
	search: string;
	filters: StepFilters;
	anyOpen: boolean;
	canExpand: boolean;
	listId: string;
	onGroupingChange: (grouping: RegistrationGrouping) => void;
	onSearchChange: (search: string) => void;
	onFiltersChange: (filters: StepFilters) => void;
	onExpandAll: () => void;
	onCollapseAll: () => void;
	onRegisterPackage: () => void;
}

export const RegistrationBar = ({
	grouping,
	search,
	filters,
	anyOpen,
	canExpand,
	listId,
	onGroupingChange,
	onSearchChange,
	onFiltersChange,
	onExpandAll,
	onCollapseAll,
	onRegisterPackage,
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
			<Menu
				checkedValues={{ [FILTERS_NAME]: activeFilters(filters) }}
				onCheckedValueChange={(_, data) => onFiltersChange(filtersFrom(data.checkedItems))}>
				<MenuTrigger disableButtonEnhancement>
					<MenuButton
						appearance="subtle"
						className={styles.toggle}
						icon={<Filter20Regular />}
						aria-label={filterButtonLabel(filters)}
						aria-controls={listId}>
						{filterButtonText(filters)}
					</MenuButton>
				</MenuTrigger>
				<MenuPopover>
					<MenuList>
						{STEP_FILTER_KEYS.map((key) => (
							<MenuItemCheckbox key={key} name={FILTERS_NAME} value={key}>
								{STEP_FILTER_LABELS[key]}
							</MenuItemCheckbox>
						))}
					</MenuList>
				</MenuPopover>
			</Menu>
			<div className={styles.spacer} />
			<Button
				appearance="subtle"
				className={styles.toggle}
				disabled={!anyOpen && !canExpand}
				aria-controls={listId}
				onClick={anyOpen ? onCollapseAll : onExpandAll}>
				{anyOpen ? "Collapse all" : "Expand all"}
			</Button>
			<Button className={styles.toggle} icon={<Add20Regular />} onClick={onRegisterPackage}>
				{REGISTER_PACKAGE_TEXT}
			</Button>
		</div>
	);
};
