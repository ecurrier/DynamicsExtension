import { makeStyles, Spinner, tokens } from "@fluentui/react-components";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { useConnectableEnvironments } from "@/modules/settings";
import { BulkRunDialog, EmptyState, FailureBanner } from "@/shared/components";
import { type ConnectionTarget, requestEnvironmentAccess } from "@/shared/connections";
import { useAsyncAction } from "@/shared/hooks";
import { registrationGroupingItem, useStorageItem, useStorageMutation } from "@/shared/storage";
import { type PluginRegistrationLaunch, type RegistrationGrouping } from "@/shared/types";

import { type RegistrationActions, RegistrationActionsContext } from "./actions";
import {
	useArrival,
	useNewBuildRefresh,
	useOpenTraces,
	usePluginRegistrationGateway,
	useRegisterPackage,
	useRegistration,
	useRegistrationSolution,
	useStepModal,
	useStepState,
	useTableNames,
	useUnregister,
	useUpdate,
} from "./hooks";
import { toGrouping } from "./lib";
import { PluginRegistrationHeader } from "./PluginRegistrationHeader";
import { RegisterPackageDialog } from "./RegisterPackageDialog";
import { RegistrationBody } from "./RegistrationBody";
import { StepDialog } from "./StepDialog";
import { createPluginRegistrationStore, PluginRegistrationStoreContext, usePluginRegistration } from "./store";
import { UpdateDialog } from "./UpdateDialog";
import { connectionFor, type PluginRegistrationBootstrapStatus } from "./usePluginRegistrationBootstrap";

const COLUMN_WIDTH = "920px";

const useStyles = makeStyles({
	root: {
		display: "flex",
		flexDirection: "column",
		height: "100%",
		minHeight: 0,
		backgroundColor: tokens.colorNeutralBackground2,
	},
	top: {
		containerType: "inline-size",
		flexShrink: 0,
	},
	scroller: {
		flexGrow: 1,
		flexBasis: 0,
		minHeight: 0,
		overflowY: "auto",
		scrollbarGutter: "stable both-edges",
	},
	column: {
		containerType: "inline-size",
		display: "flex",
		flexDirection: "column",
		rowGap: tokens.spacingVerticalL,
		boxSizing: "border-box",
		maxWidth: COLUMN_WIDTH,
		marginLeft: "auto",
		marginRight: "auto",
		padding: `${tokens.spacingVerticalXL} ${tokens.spacingHorizontalXL} ${tokens.spacingVerticalXXXL}`,
	},
});

interface PluginRegistrationWorkspaceProps {
	hosted: boolean;
}

const PluginRegistrationWorkspace = ({ hosted }: PluginRegistrationWorkspaceProps) => {
	const styles = useStyles();
	const queryClient = useQueryClient();
	const { environments, byId, isLoading: environmentsLoading } = useConnectableEnvironments();
	const connection = usePluginRegistration((state) => state.connection);
	const setConnection = usePluginRegistration((state) => state.setConnection);
	const gateway = usePluginRegistrationGateway(connection);
	const registration = useRegistration(gateway);
	const tableNames = useTableNames(connection);
	const connect = useAsyncAction("Cannot change the Connection");
	const stepStateRun = usePluginRegistration((state) => state.stepStateRun);
	const closeStepStateRun = usePluginRegistration((state) => state.closeStepStateRun);
	const { toggleStep, setGroupStepState, execute, onFinished } = useStepState(gateway);
	const unregisterRun = usePluginRegistration((state) => state.unregisterRun);
	const closeUnregisterRun = usePluginRegistration((state) => state.closeUnregisterRun);
	const { openUpdate, runUpdate, returnFromUpdate } = useUpdate(gateway);
	const { openRegisterPackage, runRegisterPackage, updateInstead, returnFromRegisterPackage } = useRegisterPackage(gateway, openUpdate);
	const { openUnregister, executeUnregister, onUnregistered, returnFromUnregister } = useUnregister(gateway);
	const openTraces = useOpenTraces();
	const solution = useRegistrationSolution(connection);
	const { openStep, openRegisterStep, duplicateStep, returnFocus, saveStep, deleteStep, registerStep } = useStepModal(gateway, solution.solution.uniqueName);
	const actions = useMemo<RegistrationActions>(
		() => ({ toggleStep, setGroupStepState, openStep, openRegisterStep, openRegisterPackage, openUpdate, openUnregister, openTraces }),
		[toggleStep, setGroupStepState, openStep, openRegisterStep, openRegisterPackage, openUpdate, openUnregister, openTraces]
	);
	useArrival(gateway, registration);
	useNewBuildRefresh();
	const environmentMissing = connection.kind === "environment" && !environmentsLoading && !byId[connection.environmentId];

	const onReload = () => {
		void registration.refetch();
		void queryClient.invalidateQueries({ queryKey: gateway.key("listSolutions") });
	};

	const onConnectionChange = (target: ConnectionTarget) =>
		void connect.run(async () => {
			if (target.kind === "environment") {
				const environment = byId[target.environmentId];
				if (!environment) {
					throw new Error("The selected Environment does not exist");
				}
				if (!(await requestEnvironmentAccess(environment))) {
					throw new Error("Power Tools does not have permission to connect to the Environment and the Microsoft sign-in service");
				}
			}
			setConnection(target);
		});

	return (
		<div className={styles.root}>
			<div className={styles.top}>
				<PluginRegistrationHeader
					hosted={hosted}
					connection={connection}
					environments={environments}
					connecting={connect.running}
					solution={solution}
					canReload={gateway.ready}
					reloading={registration.isFetching}
					onConnectionChange={onConnectionChange}
					onReload={onReload}
				/>
				<FailureBanner />
			</div>
			<main className={styles.scroller}>
				<div className={styles.column}>
					<RegistrationActionsContext.Provider value={actions}>
						<RegistrationBody gateway={gateway} registration={registration} tableNames={tableNames} environmentMissing={environmentMissing} />
					</RegistrationActionsContext.Provider>
				</div>
			</main>
			<BulkRunDialog
				plan={stepStateRun?.plan ?? null}
				warning={stepStateRun?.warning}
				execute={execute}
				onFinished={onFinished}
				onClose={closeStepStateRun}
			/>
			<BulkRunDialog
				plan={unregisterRun?.plan ?? null}
				summary={unregisterRun?.summary}
				confirmLabel={unregisterRun?.confirmLabel}
				concurrency={1}
				execute={executeUnregister}
				onFinished={onUnregistered}
				onClose={closeUnregisterRun}
				onClosed={returnFromUnregister}
			/>
			<RegisterPackageDialog
				gateway={gateway}
				registration={registration.data}
				solution={solution}
				onRegister={runRegisterPackage}
				onUpdateInstead={updateInstead}
				onClosed={returnFromRegisterPackage}
			/>
			<UpdateDialog gateway={gateway} onUpdate={runUpdate} onClosed={returnFromUpdate} />
			<StepDialog
				gateway={gateway}
				registration={registration.data}
				solution={solution}
				onSave={saveStep}
				onDelete={deleteStep}
				onDuplicate={duplicateStep}
				onOpenTraces={openTraces}
				onRegister={registerStep}
				onClosed={returnFocus}
			/>
		</div>
	);
};

interface PluginRegistrationProps {
	launch: PluginRegistrationLaunch;
	hosted?: boolean;
}

interface PluginRegistrationSessionProps extends PluginRegistrationProps {
	grouping: RegistrationGrouping;
	onGroupingChange: (grouping: RegistrationGrouping) => void;
}

const PluginRegistrationSession = ({ launch, hosted = false, grouping, onGroupingChange }: PluginRegistrationSessionProps) => {
	const [store] = useState(() => createPluginRegistrationStore({ connection: connectionFor(launch), grouping, arrivingStepId: launch.stepId }));
	useEffect(
		() =>
			store.subscribe((state, previous) => {
				if (state.rememberedGrouping !== previous.rememberedGrouping) {
					onGroupingChange(state.rememberedGrouping);
				}
			}),
		[store, onGroupingChange]
	);
	return (
		<PluginRegistrationStoreContext.Provider value={store}>
			<PluginRegistrationWorkspace hosted={hosted} />
		</PluginRegistrationStoreContext.Provider>
	);
};

export const PluginRegistration = ({ launch, hosted = false }: PluginRegistrationProps) => {
	const stored = useStorageItem(registrationGroupingItem);
	const { mutate: saveGrouping } = useStorageMutation(registrationGroupingItem);
	if (stored.isLoading) {
		return <Spinner style={{ padding: "24px" }} />;
	}
	return <PluginRegistrationSession launch={launch} hosted={hosted} grouping={toGrouping(stored.data)} onGroupingChange={saveGrouping} />;
};

export const PluginRegistrationApp = ({ status }: { status: PluginRegistrationBootstrapStatus }) => {
	if (status.kind === "loading") {
		return <Spinner style={{ padding: "24px" }} />;
	}
	if (status.kind === "missing") {
		return (
			<EmptyState title="No Plug-in Registration session" intent="warning">
				{status.reason}
			</EmptyState>
		);
	}
	return <PluginRegistration launch={status.launch} />;
};
