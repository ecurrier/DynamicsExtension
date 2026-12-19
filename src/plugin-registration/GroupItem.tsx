import { makeStyles, mergeClasses, Text, tokens, Tree, TreeItem, TreeItemLayout } from "@fluentui/react-components";
import { memo } from "react";

import { TextBadge } from "@/shared/components";
import { type RegistrationGroup, type RegistrationGrouping } from "@/shared/types";

import { groupCaption, groupFullName, groupIsExpandable, groupIsManaged, groupLabel, groupTitle, type StepsById, type TableNames } from "./lib";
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
	grouping: RegistrationGrouping;
	steps: StepsById;
	tableNames: TableNames;
}

export const GroupItem = memo(({ group, top = false, grouping, steps, tableNames }: GroupItemProps) => {
	const styles = useStyles();
	const rowStyles = useRowStyles();
	const expandable = groupIsExpandable(group);
	const title = groupTitle(group);
	const fullName = groupFullName(group);
	return (
		<TreeItem
			itemType={expandable ? "branch" : "leaf"}
			value={group.key}
			aria-label={groupLabel(group, tableNames)}
			className={mergeClasses(top && styles.card, !expandable && rowStyles.inert)}>
			<TreeItemLayout className={mergeClasses(rowStyles.row, rowStyles.groupRow)} main={{ className: rowStyles.main }}>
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
						<GroupItem key={child.key} group={child} grouping={grouping} steps={steps} tableNames={tableNames} />
					))}
					{group.stepIds.map((id) => {
						const step = steps.get(id);
						return step ? <StepItem key={id} step={step} grouping={grouping} /> : null;
					})}
				</Tree>
			) : null}
		</TreeItem>
	);
});

GroupItem.displayName = "GroupItem";
