import { makeStyles, Text, tokens, Tree, type TreeOpenChangeData, type TreeOpenChangeEvent } from "@fluentui/react-components";
import { useDeferredValue, useId, useMemo } from "react";

import { type Registration } from "@/shared/types";

import { useRegistrationActions } from "./actions";
import { GroupItem } from "./GroupItem";
import {
	anyGroupOpen,
	expandableKeys,
	type Expansion,
	GROUPING_LABELS,
	groupKeys,
	isStepKey,
	noStepsText,
	openKeys,
	registrationView,
	stepsById,
	type TableNames,
	warningsByStep,
} from "./lib";
import { RegistrationBar } from "./RegistrationBar";
import { usePluginRegistration } from "./store";

const useStyles = makeStyles({
	tree: {
		rowGap: tokens.spacingVerticalM,
	},
	quiet: {
		color: tokens.colorNeutralForeground3,
	},
});

interface RegistrationListProps {
	registration: Registration;
	tableNames: TableNames;
}

export const RegistrationList = ({ registration, tableNames }: RegistrationListProps) => {
	const styles = useStyles();
	const listId = useId();
	const { openRegisterPackage } = useRegistrationActions();
	const grouping = usePluginRegistration((state) => state.grouping);
	const search = usePluginRegistration((state) => state.search);
	const filters = usePluginRegistration((state) => state.filters);
	const expanded = usePluginRegistration((state) => state.expanded);
	const closedWhileNarrowed = usePluginRegistration((state) => state.closedWhileNarrowed);
	const setGrouping = usePluginRegistration((state) => state.setGrouping);
	const setSearch = usePluginRegistration((state) => state.setSearch);
	const setFilters = usePluginRegistration((state) => state.setFilters);
	const setOpen = usePluginRegistration((state) => state.setOpen);
	const expandAll = usePluginRegistration((state) => state.expandAll);
	const collapseAll = usePluginRegistration((state) => state.collapseAll);
	const shownSearch = useDeferredValue(search);

	const steps = useMemo(() => stepsById(registration), [registration]);
	const warnings = useMemo(() => warningsByStep(registration), [registration]);
	const view = useMemo(() => registrationView({ registration, grouping, search: shownSearch, filters }), [registration, grouping, shownSearch, filters]);
	const keys = useMemo(() => expandableKeys(view.groups, steps), [view, steps]);
	const expansion = useMemo<Expansion>(() => ({ expanded, closedWhileNarrowed, narrowed: view.narrowed }), [expanded, closedWhileNarrowed, view.narrowed]);
	const openItems = useMemo(() => openKeys(keys, expansion), [keys, expansion]);

	const onOpenChange = (_: TreeOpenChangeEvent, data: TreeOpenChangeData) => {
		const key = String(data.value);
		if (isStepKey(key) && (data.type === "Click" || data.type === "Enter")) {
			return;
		}
		setOpen(key, data.open);
	};

	return (
		<>
			<RegistrationBar
				grouping={grouping}
				search={search}
				filters={filters}
				anyOpen={anyGroupOpen(view.groups, expansion)}
				canExpand={keys.length > 0}
				listId={listId}
				onGroupingChange={setGrouping}
				onSearchChange={setSearch}
				onFiltersChange={setFilters}
				onExpandAll={() => expandAll(keys)}
				onCollapseAll={() => collapseAll(groupKeys(view.groups))}
				onRegisterPackage={openRegisterPackage}
			/>
			<div id={listId} role="tabpanel" aria-label={GROUPING_LABELS[grouping]}>
				{view.groups.length === 0 ? (
					<Text role="status" className={styles.quiet}>
						{noStepsText({ search: shownSearch, filters })}
					</Text>
				) : (
					<Tree aria-label="Registration" className={styles.tree} openItems={openItems} onOpenChange={onOpenChange}>
						{view.groups.map((group) => (
							<GroupItem key={group.key} group={group} top grouping={grouping} steps={steps} warnings={warnings} tableNames={tableNames} />
						))}
					</Tree>
				)}
			</div>
		</>
	);
};
