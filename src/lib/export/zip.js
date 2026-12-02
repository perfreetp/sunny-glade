/**
 * 极简 ZIP 打包器（STORE 不压缩 + CRC32），浏览器与 Node 通用，无第三方依赖。
 * 用于把导出的页面源码打成 booth-page.zip 供下载。
 */

const CRC_TABLE = (() => {
	const table = new Uint32Array(256);
	for (let n = 0; n < 256; n++) {
		let c = n;
		for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		table[n] = c >>> 0;
	}
	return table;
})();

export function crc32(bytes) {
	let crc = 0xffffffff;
	for (let i = 0; i < bytes.length; i++) {
		crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
	}
	return (crc ^ 0xffffffff) >>> 0;
}

function concat(parts) {
	const total = parts.reduce((a, p) => a + p.length, 0);
	const out = new Uint8Array(total);
	let off = 0;
	for (const p of parts) {
		out.set(p, off);
		off += p.length;
	}
	return out;
}

/**
 * @param {Record<string, string|Uint8Array>} files 路径 -> 文本或字节
 * @returns {Uint8Array} zip 字节
 */
export function createZip(files) {
	const enc = new TextEncoder();
	const localParts = [];
	const centralParts = [];
	let offset = 0;
	const entries = [];

	for (const [name, content] of Object.entries(files)) {
		const nameBytes = enc.encode(name);
		const data = typeof content === 'string' ? enc.encode(content) : content;
		const crc = crc32(data);

		const local = new ArrayBuffer(30);
		const lv = new DataView(local);
		lv.setUint32(0, 0x04034b50, true); // local file header signature
		lv.setUint16(4, 20, true); // version needed
		lv.setUint16(6, 0x0800, true); // flags: UTF-8 names
		lv.setUint16(8, 0, true); // compression: store
		lv.setUint16(10, 0, true); // mod time
		lv.setUint16(12, 0, true); // mod date
		lv.setUint32(14, crc, true);
		lv.setUint32(18, data.length, true);
		lv.setUint32(22, data.length, true);
		lv.setUint16(26, nameBytes.length, true);
		lv.setUint16(28, 0, true);
		localParts.push(new Uint8Array(local), nameBytes, data);

		const central = new ArrayBuffer(46);
		const cv = new DataView(central);
		cv.setUint32(0, 0x02014b50, true);
		cv.setUint16(4, 20, true); // version made by
		cv.setUint16(6, 20, true); // version needed
		cv.setUint16(8, 0x0800, true);
		cv.setUint16(10, 0, true);
		cv.setUint16(12, 0, true);
		cv.setUint16(14, 0, true);
		cv.setUint32(16, crc, true);
		cv.setUint32(20, data.length, true);
		cv.setUint32(24, data.length, true);
		cv.setUint16(28, nameBytes.length, true);
		cv.setUint16(30, 0, true); // extra
		cv.setUint16(32, 0, true); // comment
		cv.setUint16(34, 0, true); // disk
		cv.setUint16(36, 0, true); // internal attrs
		cv.setUint32(38, 0, true); // external attrs
		cv.setUint32(42, offset, true);
		centralParts.push(new Uint8Array(central), nameBytes);

		entries.push({ nameBytes, crc, size: data.length, offset });
		offset += 30 + nameBytes.length + data.length;
	}

	const centralStart = offset;
	const centralBytes = concat(centralParts);
	const centralSize = centralBytes.length;

	const eocd = new ArrayBuffer(22);
	const ev = new DataView(eocd);
	ev.setUint32(0, 0x06054b50, true);
	ev.setUint16(4, 0, true);
	ev.setUint16(6, 0, true);
	ev.setUint16(8, entries.length, true);
	ev.setUint16(10, entries.length, true);
	ev.setUint32(12, centralSize, true);
	ev.setUint32(16, centralStart, true);
	ev.setUint16(20, 0, true);

	return concat([...localParts, centralBytes, new Uint8Array(eocd)]);
}
