import { SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { resetDb } from "../helpers/db";

const get = (path: string) => SELF.fetch(`https://example.com/api/students/${path}`);

beforeEach(resetDb);

describe("GET /api/students/:id/qr", () => {
	it("returns a valid PNG by default", async () => {
		const res = await get("s1/qr");
		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toBe("image/png");
		expect(res.headers.get("content-disposition")).toContain("inline");
		const bytes = new Uint8Array(await res.arrayBuffer());
		expect([...bytes.slice(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	});

	it("honours scale in the PNG dimensions", async () => {
		const bytes = new Uint8Array(await (await get("s1/qr?scale=5")).arrayBuffer());
		const view = new DataView(bytes.buffer);
		const w = view.getUint32(16);
		expect(w).toBe(view.getUint32(20));
		// (21..177 modules + 8 quiet-zone modules) * 5px
		expect(w % 5).toBe(0);
		expect(w).toBeGreaterThanOrEqual((21 + 8) * 5);
	});

	it("returns SVG and sets attachment when download=1", async () => {
		const res = await get("s1/qr?format=svg&download=1");
		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toBe("image/svg+xml");
		expect(res.headers.get("content-disposition")).toBe('attachment; filename="Ann-s1.svg"');
		expect(await res.text()).toContain("<svg");
	});

	it("404s for an unknown student", async () => {
		const res = await get("nope/qr");
		expect(res.status).toBe(404);
		expect(((await res.json()) as any).error).toBe("Unknown student");
	});

	it("400s on bad query params", async () => {
		expect((await get("s1/qr?format=gif")).status).toBe(400);
		expect((await get("s1/qr?scale=1000")).status).toBe(400);
	});
});
