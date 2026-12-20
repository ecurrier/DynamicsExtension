import { crc32 } from "./crc32";
import { PackageFileError } from "./errors";

const END_SIGNATURE = 0x06054b50;
const ZIP64_LOCATOR_SIGNATURE = 0x07064b50;
const DIRECTORY_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;

const END_LENGTH = 22;
const ZIP64_LOCATOR_LENGTH = 20;
const DIRECTORY_LENGTH = 46;
const LOCAL_LENGTH = 30;
const MAX_COMMENT_LENGTH = 0xffff;

const ZIP64_COUNT = 0xffff;
const ZIP64_VALUE = 0xffffffff;

const ENCRYPTION_FLAGS = 0x2041;

const STORED = 0;
const DEFLATED = 8;

const INPUT_PIECE = 16 * 1024;

export interface ZipEntry {
	name: string;
	method: number;
	compressedSize: number;
	size: number;
	crc: number;
	headerOffset: number;
}

const notZip = (): PackageFileError => new PackageFileError("notZip", "The file is not a ZIP archive, or a part of it is missing.");

const damaged = (): PackageFileError => new PackageFileError("damaged", "The file is damaged. Its ZIP directory is not valid.");

const damagedEntry = ({ name }: ZipEntry): PackageFileError => new PackageFileError("damaged", `The file is damaged. ${name} cannot be read.`);

const zip64 = (): PackageFileError => new PackageFileError("zip64", "The file is a ZIP64 archive. Power Tools cannot read this format.");

const tooLarge = ({ name }: ZipEntry): PackageFileError => new PackageFileError("tooLarge", `${name} in the file is too large to read.`);

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

const findEnd = (view: DataView): number => {
	const last = view.byteLength - END_LENGTH;
	const first = Math.max(0, last - MAX_COMMENT_LENGTH);
	for (let offset = last; offset >= first; offset -= 1) {
		if (view.getUint32(offset, true) === END_SIGNATURE && view.getUint16(offset + 20, true) === last - offset) {
			return offset;
		}
	}
	throw notZip();
};

const hasZip64Locator = (view: DataView, end: number): boolean =>
	end >= ZIP64_LOCATOR_LENGTH && view.getUint32(end - ZIP64_LOCATOR_LENGTH, true) === ZIP64_LOCATOR_SIGNATURE;

const readDirectory = (view: DataView): { count: number; start: number; stop: number } => {
	const end = findEnd(view);
	const count = view.getUint16(end + 10, true);
	const size = view.getUint32(end + 12, true);
	const start = view.getUint32(end + 16, true);
	if (hasZip64Locator(view, end) || count === ZIP64_COUNT || size === ZIP64_VALUE || start === ZIP64_VALUE) {
		throw zip64();
	}
	if (view.getUint16(end + 4, true) !== 0 || view.getUint16(end + 6, true) !== 0 || view.getUint16(end + 8, true) !== count) {
		throw new PackageFileError("divided", "The file is one part of a divided ZIP archive. Power Tools cannot read it.");
	}
	if (start + size > end) {
		throw damaged();
	}
	return { count, start, stop: start + size };
};

export const readZipEntries = (bytes: Uint8Array): ZipEntry[] => {
	const view = viewOf(bytes);
	const { count, start, stop } = readDirectory(view);
	const decoder = new TextDecoder();
	const entries: ZipEntry[] = [];
	let offset = start;
	for (let index = 0; index < count; index += 1) {
		if (offset + DIRECTORY_LENGTH > stop || view.getUint32(offset, true) !== DIRECTORY_SIGNATURE) {
			throw damaged();
		}
		const nameEnd = offset + DIRECTORY_LENGTH + view.getUint16(offset + 28, true);
		const next = nameEnd + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
		if (next > stop) {
			throw damaged();
		}
		if ((view.getUint16(offset + 8, true) & ENCRYPTION_FLAGS) !== 0) {
			throw new PackageFileError("encrypted", "The file is encrypted. Power Tools cannot read it.");
		}
		const entry: ZipEntry = {
			name: decoder.decode(bytes.subarray(offset + DIRECTORY_LENGTH, nameEnd)),
			method: view.getUint16(offset + 10, true),
			crc: view.getUint32(offset + 16, true),
			compressedSize: view.getUint32(offset + 20, true),
			size: view.getUint32(offset + 24, true),
			headerOffset: view.getUint32(offset + 42, true),
		};
		if ([entry.compressedSize, entry.size, entry.headerOffset].includes(ZIP64_VALUE)) {
			throw zip64();
		}
		entries.push(entry);
		offset = next;
	}
	return entries;
};

const compressedBytes = (bytes: Uint8Array, entry: ZipEntry): Uint8Array => {
	const view = viewOf(bytes);
	const { headerOffset, compressedSize } = entry;
	if (headerOffset + LOCAL_LENGTH > bytes.byteLength || view.getUint32(headerOffset, true) !== LOCAL_SIGNATURE) {
		throw damagedEntry(entry);
	}
	const start = headerOffset + LOCAL_LENGTH + view.getUint16(headerOffset + 26, true) + view.getUint16(headerOffset + 28, true);
	if (start + compressedSize > bytes.byteLength) {
		throw damagedEntry(entry);
	}
	return bytes.subarray(start, start + compressedSize);
};

const inPieces = (bytes: Uint8Array): ReadableStream<Uint8Array<ArrayBuffer>> => {
	let offset = 0;
	return new ReadableStream<Uint8Array<ArrayBuffer>>(
		{
			pull: (controller) => {
				if (offset >= bytes.byteLength) {
					controller.close();
					return;
				}
				controller.enqueue(bytes.slice(offset, offset + INPUT_PIECE));
				offset += INPUT_PIECE;
			},
		},
		{ highWaterMark: 0 }
	);
};

const inflate = async (compressed: Uint8Array, entry: ZipEntry): Promise<Uint8Array> => {
	const reader = inPieces(compressed).pipeThrough(new DecompressionStream("deflate-raw")).getReader();
	const inflated = new Uint8Array(entry.size);
	let length = 0;
	for (;;) {
		const { done, value } = await reader.read().catch(() => {
			throw damagedEntry(entry);
		});
		if (done) {
			break;
		}
		if (length + value.byteLength > entry.size) {
			await reader.cancel().catch(() => undefined);
			throw damagedEntry(entry);
		}
		inflated.set(value, length);
		length += value.byteLength;
	}
	if (length !== entry.size) {
		throw damagedEntry(entry);
	}
	return inflated;
};

const contentOf = async (bytes: Uint8Array, entry: ZipEntry): Promise<Uint8Array> => {
	switch (entry.method) {
		case STORED: {
			const stored = compressedBytes(bytes, entry);
			if (stored.byteLength !== entry.size) {
				throw damagedEntry(entry);
			}
			return stored.slice();
		}
		case DEFLATED:
			return inflate(compressedBytes(bytes, entry), entry);
		default:
			throw new PackageFileError(
				"unsupportedMethod",
				`${entry.name} in the file uses a compression method that Power Tools cannot read (${entry.method}).`
			);
	}
};

export const readZipEntry = async ({ bytes, entry, maxSize }: { bytes: Uint8Array; entry: ZipEntry; maxSize: number }): Promise<Uint8Array> => {
	if (entry.size > maxSize) {
		throw tooLarge(entry);
	}
	const content = await contentOf(bytes, entry);
	if (crc32(content) !== entry.crc) {
		throw damagedEntry(entry);
	}
	return content;
};
