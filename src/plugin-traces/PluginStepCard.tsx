import { Button, makeStyles, Spinner, Text, tokens } from "@fluentui/react-components";
import { Open20Regular, Pause20Regular, Play20Regular } from "@fluentui/react-icons";

import { pageKeys, usePageMutation, usePageQuery } from "@/messaging/client";
import { useExtensionSettings } from "@/modules/settings";
import { TextBadge, useAppToast, useBanner, useConfirm } from "@/shared/components";
import { PAGE_CONNECTION } from "@/shared/connections";
import { useAsyncAction } from "@/shared/hooks";
import { modeLabel } from "@/shared/lib";
import { useSessionStore } from "@/shared/stores";
import { STEP_STAGE_LABELS } from "@/shared/types";
import { useAreaLauncher } from "@/workspaces";

const useStyles = makeStyles({
	root: {
		display: "flex",
		flexDirection: "column",
		gap: "8px",
		padding: "12px",
		border: `1px solid ${tokens.colorNeutralStroke2}`,
		borderRadius: tokens.borderRadiusMedium,
		backgroundColor: tokens.colorNeutralBackground2,
	},
	header: {
		display: "flex",
		alignItems: "center",
		gap: "8px",
		minWidth: 0,
	},
	name: {
		flex: 1,
		minWidth: 0,
		overflow: "hidden",
		textOverflow: "ellipsis",
		whiteSpace: "nowrap",
	},
	grid: {
		display: "grid",
		gridTemplateColumns: "max-content 1fr",
		columnGap: "12px",
		rowGap: "4px",
	},
	label: {
		color: tokens.colorNeutralForeground3,
	},
	actions: {
		display: "flex",
		flexWrap: "wrap",
		justifyContent: "flex-end",
		gap: "8px",
	},
});

interface PluginStepCardProps {
	stepId: string;
}

export const PluginStepCard = ({ stepId }: PluginStepCardProps) => {
	const styles = useStyles();
	const toast = useAppToast();
	const banner = useBanner();
	const confirm = useConfirm();
	const tabId = useSessionStore((state) => state.tabId);
	const { settings } = useExtensionSettings();
	const step = usePageQuery("pluginRegistration.getStep", { id: stepId });
	const { openRegisteredStep } = useAreaLauncher();
	const registration = useAsyncAction("Cannot open Plug-in Registration");
	const setState = usePageMutation("pluginRegistration.setStepState", {
		invalidates: () => (tabId === null ? [] : [pageKeys.command(tabId, "pluginRegistration.getStep", { id: stepId })]),
		onSuccess: (result, args) => {
			if (result.failed.length > 0) {
				banner.show("The step could not be changed", result.failed[0]?.message);
			} else {
				toast.success(args.enabled ? "Step enabled" : "Step disabled");
			}
		},
	});

	const toggle = async (enabled: boolean) => {
		if (!step.data) {
			return;
		}
		if (settings.pluginStepsRequireToggleConfirmation) {
			const confirmed = await confirm({
				title: enabled ? "Enable this step?" : "Disable this step?",
				content: (
					<p>
						<strong>{step.data.name}</strong> {enabled ? "starts running" : "stops running"} for every user as soon as the change is saved.
					</p>
				),
				confirmLabel: enabled ? "Enable" : "Disable",
			});
			if (!confirmed) {
				return;
			}
		}
		setState.mutate({ ids: [stepId], enabled });
	};

	if (step.isLoading) {
		return <Spinner size="tiny" label="Loading plug-in step..." labelPosition="after" />;
	}
	if (step.isError) {
		return (
			<Text size={200} className={styles.label}>
				Could not load the plug-in step: {step.error.message}
			</Text>
		);
	}
	if (!step.data) {
		return (
			<Text size={200} className={styles.label}>
				This step is not in the Environment, or it is not a Plug-in Step.
			</Text>
		);
	}
	const detail = step.data;
	return (
		<div className={styles.root}>
			<div className={styles.header}>
				<Text weight="semibold" className={styles.name} title={detail.name}>
					{detail.name}
				</Text>
				<TextBadge appearance="tint" size="small" color={detail.enabled ? "success" : "danger"}>
					{detail.enabled ? "Enabled" : "Disabled"}
				</TextBadge>
				{detail.isManaged ? (
					<TextBadge appearance="outline" size="small">
						Managed
					</TextBadge>
				) : null}
			</div>
			<div className={styles.grid}>
				<Text size={200} className={styles.label}>
					Type
				</Text>
				<Text size={200}>{detail.pluginTypeName}</Text>
				<Text size={200} className={styles.label}>
					Assembly
				</Text>
				<Text size={200}>
					{detail.assembly?.name ?? "Unknown assembly"}
					{detail.assembly?.version ? ` ${detail.assembly.version}` : ""}
				</Text>
				<Text size={200} className={styles.label}>
					Trigger
				</Text>
				<Text size={200}>
					{detail.message || "—"}
					{detail.table ? ` of ${detail.table}` : ""} · {STEP_STAGE_LABELS[detail.stage] ?? `Stage ${detail.stage}`} · {modeLabel(detail.mode)} · rank{" "}
					{detail.executionOrder}
				</Text>
				{detail.filteringColumns.length > 0 ? (
					<>
						<Text size={200} className={styles.label}>
							Filtering attributes
						</Text>
						<Text size={200}>{detail.filteringColumns.join(",")}</Text>
					</>
				) : null}
			</div>
			<div className={styles.actions}>
				<Button
					size="small"
					icon={<Open20Regular />}
					disabled={registration.running}
					onClick={() => void registration.run(() => openRegisteredStep({ stepId, connection: PAGE_CONNECTION }))}>
					Open in Plug-in Registration
				</Button>
				<Button
					size="small"
					icon={detail.enabled ? <Pause20Regular /> : <Play20Regular />}
					disabled={setState.isPending}
					onClick={() => void toggle(!detail.enabled)}>
					{setState.isPending ? "Saving..." : detail.enabled ? "Disable step" : "Enable step"}
				</Button>
			</div>
		</div>
	);
};
