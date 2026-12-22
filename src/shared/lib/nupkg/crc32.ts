const POLYNOMIAL = 0xedb88320;

const TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
	let value = byte;
	for (let bit = 0; bit < 8; bit += 1) {
		value = value & 1 ? (value >>> 1) ^ POLYNOMIAL : value >>> 1;
	}
	return value;
});

export const crc32 = (bytes: Uint8Array): number => {
	let value = 0xffffffff;
	for (const byte of bytes) {
		value = (value >>> 8) ^ (TABLE[(value ^ byte) & 0xff] ?? 0);
	}
	return (value ^ 0xffffffff) >>> 0;
};
