export type DataverseOperationErrorCode = "InvalidArgument" | "NotFound" | "NotSupported";

export class DataverseOperationError extends Error {
	readonly code: DataverseOperationErrorCode;

	constructor(code: DataverseOperationErrorCode, message: string) {
		super(message);
		this.name = "DataverseOperationError";
		this.code = code;
	}
}

const hasHttpStatus = (error: unknown, statuses: readonly number[]): boolean => {
	if (typeof error !== "object" || error === null) {
		return false;
	}
	const candidate = error as { status?: unknown; details?: { status?: unknown } };
	return statuses.some((status) => candidate.status === status || candidate.details?.status === status);
};

export const isNotFoundError = (error: unknown): boolean => hasHttpStatus(error, [404]);

export const isTimeoutError = (error: unknown): boolean => {
	if (typeof error !== "object" || error === null) {
		return false;
	}
	const { name, code } = error as { name?: unknown; code?: unknown };
	return name === "DataverseTimeoutError" || (name === "PageCommandError" && code === "Timeout");
};

export const isAccessDeniedError = (error: unknown): boolean => hasHttpStatus(error, [401, 403]);
