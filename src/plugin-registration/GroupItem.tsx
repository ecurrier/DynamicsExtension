import { makeStyles, mergeClasses, Text, tokens, Tree, TreeItem, TreeItemLayout } from "@fluentui/react-components";
import { memo } from "react";

import { TextBadge } from "@/shared/components";
import { type RegistrationGroup, type RegistrationGrouping } from "@/shared/types";

import { GroupActions } from "./GroupActions";
import {
	GROUP_ROW_ATTRIBUTE,
	groupCaption,
	groupFullName,
	groupIsExpandable,
	groupIsManaged,
	groupLabel,
	groupTitle,
	NO_WARNINGS,
	type StepsById,
	type TableNames,
	type WarningsByStep,
} from "./lib";
import { useRowStyles } from "./rowStyles";
import { StepItem } from "./StepItem";

const useStyles = makeStyles({
	card: {
		flexShrink: 0,
		padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
		backgroundColor: tokens.colorNeutralBackground1,
		border: `1px solid ${tokens.colorNeutralStroke2}`,
		borderRadius: tokens.borderRadiusLarge,
	},
});

interface GroupItemProps {
	group: RegistrationGroup;
	top?: boolean;
	parent?: RegistrationGroup | null;
	grouping: RegistrationGrouping;
	steps: StepsById;
	warnings: WarningsByStep;
	tableNames: TableNames;
}

export const GroupItem = memo(({ group, top = false, parent = null, grouping, steps, warnings, tableNames }: GroupItemProps) => {
	const styles = useStyles();
	const rowStyles = useRowStyles();
	const expandable = groupIsExpandable(group);
	const title = groupTitle(group);
	const fullName = groupFullName(group);
	const rowAttributes = { [GROUP_ROW_ATTRIBUTE]: group.key };
	return (
		<TreeItem
			itemType={expandable ? "branch" : "leaf"}
			value={group.key}
			aria-label={groupLabel(group, tableNames)}
			className={mergeClasses(top && styles.card, !expandable && rowStyles.inert)}
			{...rowAttributes}>
			<TreeItemLayout
				className={mergeClasses(rowStyles.row, rowStyles.groupRow)}
				main={{ className: rowStyles.main }}
				actions={{ visible: true, className: rowStyles.actions, children: <GroupActions group={group} parent={parent} steps={steps} /> }}>
				<Text weight={top ? "semibold" : "regular"} size={top ? 400 : 300} className={rowStyles.name} title={fullName === title ? undefined : fullName}>
					{title}
				</Text>
				<span className={rowStyles.caption}>{groupCaption(group, tableNames)}</span>
				{groupIsManaged(group) ? (
					<TextBadge appearance="outline" size="small" className={rowStyles.badge}>
						Managed
					</TextBadge>
				) : null}
			</TreeItemLayout>
			{expandable ? (
				<Tree>
					{group.groups.map((child) => (
						<GroupItem key={child.key} group={child} parent={group} grouping={grouping} steps={steps} warnings={warnings} tableNames={tableNames} />
					))}
					{group.stepIds.map((id) => {
						const step = steps.get(id);
						return step ? <StepItem key={id} step={step} grouping={grouping} warnings={warnings.get(id) ?? NO_WARNINGS} /> : null;
					})}
				</Tree>
			) : null}
		</TreeItem>
	);
});

GroupItem.displayName = "GroupItem";
