import { makeStyles, Text, tokens, Tree, type TreeOpenChangeData, type TreeOpenChangeEvent } from "@fluentui/react-components";
import { useDeferredValue, useId, useMemo } from "react";

import { type Registration } from "@/shared/types";

import { GroupItem } from "./GroupItem";
import {
	anyGroupOpen,
	expandableKeys,
	type Expansion,
	GROUPING_LABELS,
	groupKeys,
	isStepKey,
	openKeys,
	registrationView,
	stepsById,
	type TableNames,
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
	const grouping = usePluginRegistration((state) => state.grouping);
	const search = usePluginRegistration((state) => state.search);
	const expanded = usePluginRegistration((state) => state.expanded);
	const closedInSearch = usePluginRegistration((state) => state.closedInSearch);
	const setGrouping = usePluginRegistration((state) => state.setGrouping);
	const setSearch = usePluginRegistration((state) => state.setSearch);
	const setOpen = usePluginRegistration((state) => state.setOpen);
	const expandAll = usePluginRegistration((state) => state.expandAll);
	const collapseAll = usePluginRegistration((state) => state.collapseAll);
	const shownSearch = useDeferredValue(search);

	const steps = useMemo(() => stepsById(registration), [registration]);
	const view = useMemo(() => registrationView({ registration, grouping, search: shownSearch }), [registration, grouping, shownSearch]);
	const keys = useMemo(() => expandableKeys(view.groups, steps), [view, steps]);
	const expansion = useMemo<Expansion>(() => ({ expanded, closedInSearch, searching: view.searching }), [expanded, closedInSearch, view.searching]);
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
				anyOpen={anyGroupOpen(view.groups, expansion)}
				canExpand={keys.length > 0}
				listId={listId}
				onGroupingChange={setGrouping}
				onSearchChange={setSearch}
				onExpandAll={() => expandAll(keys)}
				onCollapseAll={() => collapseAll(groupKeys(view.groups))}
			/>
			<div id={listId} role="tabpanel" aria-label={GROUPING_LABELS[grouping]}>
				{view.groups.length === 0 ? (
					<Text role="status" className={styles.quiet}>
						{view.searching ? "No steps match the search." : "No steps are registered."}
					</Text>
				) : (
					<Tree aria-label="Registration" className={styles.tree} openItems={openItems} onOpenChange={onOpenChange}>
						{view.groups.map((group) => (
							<GroupItem key={group.key} group={group} top grouping={grouping} steps={steps} tableNames={tableNames} />
						))}
					</Tree>
				)}
			</div>
		</>
	);
};
