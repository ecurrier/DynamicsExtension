import { mergeClasses, Tree, TreeItem, TreeItemLayout } from "@fluentui/react-components";
import { memo } from "react";

import { TextBadge } from "@/shared/components";
import { type RegistrationGrouping, type RegistrationStep } from "@/shared/types";

import { ImageItem } from "./ImageItem";
import { showsExecutionOrder, stepCaption, stepIsExpandable, stepKey, stepLabel, stepStateText, stepTitle } from "./lib";
import { useRowStyles } from "./rowStyles";

interface StepItemProps {
	step: RegistrationStep;
	grouping: RegistrationGrouping;
}

export const StepItem = memo(({ step, grouping }: StepItemProps) => {
	const styles = useRowStyles();
	const expandable = stepIsExpandable(step);
	return (
		<TreeItem itemType={expandable ? "branch" : "leaf"} value={stepKey(step.id)} aria-label={stepLabel(step, grouping)} className={styles.inert}>
			<TreeItemLayout
				className={mergeClasses(styles.row, styles.stepRow)}
				main={{ className: styles.main }}
				aside={<span className={styles.state}>{stepStateText(step)}</span>}>
				{showsExecutionOrder(grouping) ? (
					<span className={styles.order} title={`Execution order ${step.executionOrder}`}>
						{step.executionOrder}
					</span>
				) : null}
				<span
					className={mergeClasses(styles.name, styles.grow, !step.enabled && styles.off)}
					title={grouping === "assembly" ? undefined : step.pluginTypeName}>
					{stepTitle(step, grouping)}
				</span>
				<span className={mergeClasses(styles.caption, styles.narrowHidden)}>{stepCaption(step)}</span>
				{step.isManaged ? (
					<TextBadge appearance="outline" size="small" className={styles.badge}>
						Managed
					</TextBadge>
				) : null}
			</TreeItemLayout>
			{expandable ? (
				<Tree>
					{step.images.map((image) => (
						<ImageItem key={image.id} image={image} />
					))}
				</Tree>
			) : null}
		</TreeItem>
	);
});

StepItem.displayName = "StepItem";
