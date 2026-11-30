import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { resetDb } from "../helpers/db";

const scan = (body: unknown) =>
	SELF.fetch("https://example.com/api/scan", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
	});

beforeEach(resetDb);

describe("POST /api/scan", () => {
	it("marks present and writes a history row", async () => {
		const res = await scan({ studentId: "s1", scannedBy: "teacher" });
		expect(res.status).toBe(201);
		const json: any = await res.json();
		expect(json.alreadyScanned).toBe(false);
		expect(json.record.status).toBe("present");
		expect(json.record.source).toBe("scan");
		const hist = await env.DB.prepare("SELECT COUNT(*) AS n FROM attendance_history").first<{ n: number }>();
		expect(hist!.n).toBe(1);
	});

	it("marks tardy when tardy=true", async () => {
		const res = await scan({ studentId: "s1", scannedBy: "teacher", tardy: true });
		expect(res.status).toBe(201);
		expect(((await res.json()) as any).record.status).toBe("tardy");
	});

	it("is idempotent: repeat scan returns existing record unchanged", async () => {
		await scan({ studentId: "s1", scannedBy: "teacher" });
		const res = await scan({ studentId: "s1", scannedBy: "other", tardy: true });
		expect(res.status).toBe(200);
		const json: any = await res.json();
		expect(json.alreadyScanned).toBe(true);
		expect(json.record.status).toBe("present");
		expect(json.record.lastUpdatedBy).toBe("teacher");
		const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM attendance_record").first<{ n: number }>();
		expect(n!.n).toBe(1);
	});

	it("validates input", async () => {
		expect((await scan({ scannedBy: "t" })).status).toBe(400);
		expect((await scan({ studentId: "s1" })).status).toBe(400);
		expect((await scan({ studentId: "s1", scannedBy: "t", tardy: "yes" })).status).toBe(400);
		const bad = await SELF.fetch("https://example.com/api/scan", { method: "POST", body: "nope" });
		expect(bad.status).toBe(400);
	});

	it("404 for unknown student, 409 for inactive", async () => {
		expect((await scan({ studentId: "nope", scannedBy: "t" })).status).toBe(404);
		expect((await scan({ studentId: "s2", scannedBy: "t" })).status).toBe(409);
	});
});
