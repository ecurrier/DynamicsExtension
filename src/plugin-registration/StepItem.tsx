import { mergeClasses, Switch, Tooltip, Tree, TreeItem, TreeItemLayout } from "@fluentui/react-components";
import { Warning16Filled } from "@fluentui/react-icons";
import { memo } from "react";

import { TextBadge } from "@/shared/components";
import { type RegistrationGrouping, type RegistrationStep, type StepWarning } from "@/shared/types";

import { useRegistrationActions } from "./actions";
import { ImageItem } from "./ImageItem";
import {
	showsExecutionOrder,
	STEP_ROW_ATTRIBUTE,
	stepCaption,
	stepIsExpandable,
	stepKey,
	stepLabel,
	stepSwitchLabel,
	stepTitle,
	stepWarningTexts,
} from "./lib";
import { onRowEnter } from "./rowKeys";
import { useRowStyles } from "./rowStyles";
import { usePluginRegistration } from "./store";

interface StepItemProps {
	step: RegistrationStep;
	grouping: RegistrationGrouping;
	warnings: readonly StepWarning[];
}

export const StepItem = memo(({ step, grouping, warnings }: StepItemProps) => {
	const styles = useRowStyles();
	const { toggleStep, openStep } = useRegistrationActions();
	const rowAttributes = { [STEP_ROW_ATTRIBUTE]: step.id };
	const writing = usePluginRegistration((state) => state.writingSteps.has(step.id));
	const expandable = stepIsExpandable(step);
	return (
		<TreeItem
			itemType={expandable ? "branch" : "leaf"}
			value={stepKey(step.id)}
			aria-label={stepLabel(step, grouping, warnings)}
			onClick={() => openStep(step.id)}
			onKeyDown={onRowEnter(() => openStep(step.id))}
			{...rowAttributes}>
			<TreeItemLayout
				className={mergeClasses(styles.row, styles.stepRow)}
				main={{ className: styles.main }}
				actions={{
					visible: true,
					className: styles.actions,
					children: <Switch checked={step.enabled} aria-disabled={writing} aria-label={stepSwitchLabel(step)} onChange={() => toggleStep(step)} />,
				}}>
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
				{warnings.length > 0 ? (
					<Tooltip
						relationship="description"
						withArrow
						content={
							<ul className={styles.warningList}>
								{stepWarningTexts(warnings).map((text) => (
									<li key={text}>{text}</li>
								))}
							</ul>
						}>
						<span className={styles.warning} role="img" aria-label={warnings.length === 1 ? "Warning" : `${warnings.length} warnings`}>
							<Warning16Filled aria-hidden />
						</span>
					</Tooltip>
				) : null}
				{step.isManaged ? (
					<TextBadge appearance="outline" size="small" className={styles.badge}>
						Managed
					</TextBadge>
				) : null}
			</TreeItemLayout>
			{expandable ? (
				<Tree>
					{step.images.map((image) => (
						<ImageItem key={image.id} image={image} stepId={step.id} />
					))}
				</Tree>
			) : null}
		</TreeItem>
	);
});

StepItem.displayName = "StepItem";
