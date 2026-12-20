import { crc32 } from "node:zlib";

export interface ZipFileEntry {
	name: string;
	content: string | Uint8Array;
	method?: number;
	descriptor?: boolean;
	flags?: number;
	localExtra?: number;
	declared?: { size?: number; compressedSize?: number; crc?: number; headerOffset?: number };
}

export interface ZipFile {
	bytes: Uint8Array;
	directory: number;
	end: number;
}

const DESCRIPTOR_FLAG = 0x8;

const UTF8_FLAG = 0x800;

const toBytes = (content: string | Uint8Array): Uint8Array => (typeof content === "string" ? new TextEncoder().encode(content) : content);

const record = (fields: readonly (readonly [size: 2 | 4, value: number])[]): Uint8Array => {
	const bytes = new Uint8Array(fields.reduce((length, [size]) => length + size, 0));
	const view = new DataView(bytes.buffer);
	let offset = 0;
	for (const [size, value] of fields) {
		if (size === 2) {
			view.setUint16(offset, value, true);
		} else {
			view.setUint32(offset, value, true);
		}
		offset += size;
	}
	return bytes;
};

const joined = (parts: readonly Uint8Array[]): Uint8Array => {
	const bytes = new Uint8Array(parts.reduce((length, part) => length + part.byteLength, 0));
	let offset = 0;
	for (const part of parts) {
		bytes.set(part, offset);
		offset += part.byteLength;
	}
	return bytes;
};

export const deflateRaw = async (bytes: Uint8Array): Promise<Uint8Array> =>
	new Uint8Array(await new Response(new Blob([bytes.slice()]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());

export const zipFile = async (entries: readonly ZipFileEntry[], comment = ""): Promise<ZipFile> => {
	const files: Uint8Array[] = [];
	const directory: Uint8Array[] = [];
	let offset = 0;
	for (const { name, content, method = 0, descriptor = false, flags = 0, localExtra = 0, declared = {} } of entries) {
		const raw = toBytes(content);
		const data = method === 8 ? await deflateRaw(raw) : raw;
		const crc = declared.crc ?? crc32(raw);
		const compressedSize = declared.compressedSize ?? data.byteLength;
		const size = declared.size ?? raw.byteLength;
		const encodedName = toBytes(name);
		const allFlags = flags | UTF8_FLAG | (descriptor ? DESCRIPTOR_FLAG : 0);
		const sizes = [
			[4, crc],
			[4, compressedSize],
			[4, size],
		] as const;
		const local = joined([
			record([
				[4, 0x04034b50],
				[2, 20],
				[2, allFlags],
				[2, method],
				[4, 0],
				...(descriptor
					? ([
							[4, 0],
							[4, 0],
							[4, 0],
						] as const)
					: sizes),
				[2, encodedName.byteLength],
				[2, localExtra],
			]),
			encodedName,
			new Uint8Array(localExtra),
			data,
			...(descriptor ? [record([[4, 0x08074b50], ...sizes])] : []),
		]);
		files.push(local);
		directory.push(
			record([
				[4, 0x02014b50],
				[2, 20],
				[2, 20],
				[2, allFlags],
				[2, method],
				[4, 0],
				...sizes,
				[2, encodedName.byteLength],
				[2, 0],
				[2, 0],
				[2, 0],
				[2, 0],
				[4, 0],
				[4, declared.headerOffset ?? offset],
			]),
			encodedName
		);
		offset += local.byteLength;
	}
	const directoryBytes = joined(directory);
	const encodedComment = toBytes(comment);
	const end = record([
		[4, 0x06054b50],
		[2, 0],
		[2, 0],
		[2, entries.length],
		[2, entries.length],
		[4, directoryBytes.byteLength],
		[4, offset],
		[2, encodedComment.byteLength],
	]);
	return { bytes: joined([...files, directoryBytes, end, encodedComment]), directory: offset, end: offset + directoryBytes.byteLength };
};

export const nuspecOf = ({ id, version }: { id: string; version: string }): string =>
	`<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://schemas.microsoft.com/packaging/2012/06/nuspec.xsd">
  <metadata>
    <id>${id}</id>
    <version>${version}</version>
    <authors>Contoso</authors>
    <dependencies>
      <group targetFramework=".NETFramework4.6.2" />
    </dependencies>
  </metadata>
</package>`;
