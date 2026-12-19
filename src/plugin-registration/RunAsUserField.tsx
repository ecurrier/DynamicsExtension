import { makeStyles, Text, tokens } from "@fluentui/react-components";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { UserPicker } from "@/shared/components";
import { type ConnectionTarget } from "@/shared/connections";
import { describeError } from "@/shared/lib";
import { type RegistrationUser, type SystemUser } from "@/shared/types";

import { useRegistrationUsersGateway } from "./hooks";
import { runAsChoices, runAsSystemUser, userToRunAs } from "./lib";

const useStyles = makeStyles({
	root: {
		display: "flex",
		flexDirection: "column",
		rowGap: tokens.spacingVerticalXS,
		minWidth: 0,
	},
	quiet: {
		color: tokens.colorNeutralForeground3,
	},
	error: {
		color: tokens.colorStatusDangerForeground1,
	},
});

const NO_USERS: SystemUser[] = [];

interface RunAsUserFieldProps {
	connection: ConnectionTarget;
	value: RegistrationUser | null;
	onChange: (user: RegistrationUser | null) => void;
}

export const RunAsUserField = ({ connection, value, onChange }: RunAsUserFieldProps) => {
	const styles = useStyles();
	const gateway = useRegistrationUsersGateway(connection);
	const [found, setFound] = useState<SystemUser[] | null>(null);
	const search = useMutation({
		mutationFn: (query: string) => gateway.ops.searchSystemUsers({ query }),
		meta: { silent: true },
		onSuccess: setFound,
	});
	return (
		<div className={styles.root}>
			<UserPicker
				label="Run in user's context"
				users={runAsChoices(value, found ?? NO_USERS)}
				selectedUser={runAsSystemUser(value)}
				searching={search.isPending}
				onSearch={(query) => search.mutate(query)}
				onSelect={(user) => onChange(userToRunAs(user))}
			/>
			{search.isError ? (
				<Text size={200} role="alert" className={styles.error}>
					{describeError(search.error)}
				</Text>
			) : null}
			{!search.isError && !search.isPending && found?.length === 0 ? (
				<Text size={200} role="status" className={styles.quiet}>
					No user matches that search.
				</Text>
			) : null}
		</div>
	);
};
