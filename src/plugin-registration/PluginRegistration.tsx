import { makeStyles, Spinner, tokens } from "@fluentui/react-components";
import { useEffect, useState } from "react";

import { useConnectableEnvironments } from "@/modules/settings";
import { EmptyState, FailureBanner } from "@/shared/components";
import { type ConnectionTarget, requestEnvironmentAccess } from "@/shared/connections";
import { useAsyncAction } from "@/shared/hooks";
import { registrationGroupingItem, useStorageItem, useStorageMutation } from "@/shared/storage";
import { type PluginRegistrationLaunch, type RegistrationGrouping } from "@/shared/types";

import { usePluginRegistrationGateway, useRegistration, useTableNames } from "./hooks";
import { toGrouping } from "./lib";
import { PluginRegistrationHeader } from "./PluginRegistrationHeader";
import { RegistrationBody } from "./RegistrationBody";
import { createPluginRegistrationStore, PluginRegistrationStoreContext, usePluginRegistration } from "./store";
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
	const { environments, byId, isLoading: environmentsLoading } = useConnectableEnvironments();
	const connection = usePluginRegistration((state) => state.connection);
	const setConnection = usePluginRegistration((state) => state.setConnection);
	const gateway = usePluginRegistrationGateway(connection);
	const registration = useRegistration(gateway);
	const tableNames = useTableNames(connection);
	const connect = useAsyncAction("Cannot change the Connection");
	const environmentMissing = connection.kind === "environment" && !environmentsLoading && !byId[connection.environmentId];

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
					canReload={gateway.ready}
					reloading={registration.isFetching}
					onConnectionChange={onConnectionChange}
					onReload={() => void registration.refetch()}
				/>
				<FailureBanner />
			</div>
			<main className={styles.scroller}>
				<div className={styles.column}>
					<RegistrationBody gateway={gateway} registration={registration} tableNames={tableNames} environmentMissing={environmentMissing} />
				</div>
			</main>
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
	const [store] = useState(() => createPluginRegistrationStore({ connection: connectionFor(launch), grouping }));
	useEffect(
		() =>
			store.subscribe((state, previous) => {
				if (state.grouping !== previous.grouping) {
					onGroupingChange(state.grouping);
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
