export type PackageFileErrorCode =
	"notZip" | "damaged" | "divided" | "zip64" | "encrypted" | "unsupportedMethod" | "tooLarge" | "noNuspec" | "severalNuspecs" | "badNuspec";

export class PackageFileError extends Error {
	readonly code: PackageFileErrorCode;

	constructor(code: PackageFileErrorCode, message: string) {
		super(message);
		this.name = "PackageFileError";
		this.code = code;
	}
}
