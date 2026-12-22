import { type ConnectionTarget, defineGateway, useGateway } from "@/shared/connections";
import { securityOperations } from "@/shared/lib";

export const registrationUsersGateway = defineGateway({
	namespace: "security",
	operations: ["searchSystemUsers"],
	excluded: [
		"getCurrentUser",
		"getSecurityRoles",
		"getBusinessUnits",
		"listSystemUsers",
		"getUserSecurityRoles",
		"getSystemUserRoles",
		"getRolePrivileges",
		"addPrivilegesRole",
		"applySecurityRoleChanges",
	],
	factory: securityOperations,
});

export const useRegistrationUsersGateway = (connection: ConnectionTarget) => useGateway(registrationUsersGateway, connection);
