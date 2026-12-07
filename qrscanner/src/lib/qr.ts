import { encode, renderSVG } from "uqr";

const QUIET_ZONE = 4; // modules of white border required by the QR spec

export function qrSvg(text: string): string {
	return renderSVG(text, { ecc: "M", border: QUIET_ZONE });
}

// --- PNG encoding (1-bit grayscale, no image libraries needed in Workers) ---

const CRC_TABLE = (() => {
	const t = new Uint32Array(256);
	for (let n = 0; n < 256; n++) {
		let c = n;
		for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		t[n] = c >>> 0;
	}
	return t;
})();

function crc32(bytes: Uint8Array): number {
	let c = 0xffffffff;
	for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
	return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
	const out = new Uint8Array(12 + data.length);
	const view = new DataView(out.buffer);
	view.setUint32(0, data.length);
	for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
	out.set(data, 8);
	view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
	return out;
}

async function deflate(data: Uint8Array): Promise<Uint8Array> {
	const stream = new Blob([data]).stream().pipeThrough(new CompressionStream("deflate"));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Renders `text` as a QR code PNG. `scale` = pixels per QR module. */
export async function qrPng(text: string, scale = 10): Promise<Uint8Array> {
	const matrix = encode(text, { ecc: "M", border: 0 }).data;
	const modules = matrix.length;
	const size = (modules + QUIET_ZONE * 2) * scale;
	const rowBytes = Math.ceil(size / 8);

	// raw scanlines: filter byte 0 + packed bits (1 = white, 0 = black)
	const raw = new Uint8Array((rowBytes + 1) * size).fill(0);
	for (let y = 0; y < size; y++) {
		const rowStart = y * (rowBytes + 1) + 1;
		const my = Math.floor(y / scale) - QUIET_ZONE;
		for (let x = 0; x < size; x++) {
			const mx = Math.floor(x / scale) - QUIET_ZONE;
			const dark = my >= 0 && my < modules && mx >= 0 && mx < modules && matrix[my][mx];
			if (!dark) raw[rowStart + (x >> 3)] |= 0x80 >> (x & 7);
		}
	}

	const ihdr = new Uint8Array(13);
	const v = new DataView(ihdr.buffer);
	v.setUint32(0, size);
	v.setUint32(4, size);
	ihdr[8] = 1; // bit depth
	ihdr[9] = 0; // grayscale

	const parts = [
		new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk("IHDR", ihdr),
		chunk("IDAT", await deflate(raw)),
		chunk("IEND", new Uint8Array(0)),
	];
	const png = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
	let off = 0;
	for (const p of parts) {
		png.set(p, off);
		off += p.length;
	}
	return png;
}
