import { env, SELF } from "cloudflare:test";
import { localDate } from "../src/index";
import { beforeEach, describe, expect, it } from "vitest";

const scan = (body: unknown) =>
	SELF.fetch("https://example.com/api/scan", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
	});

beforeEach(async () => {
	await env.DB.batch([
		env.DB.prepare("DELETE FROM attendance_history"),
		env.DB.prepare("DELETE FROM attendance_record"),
		env.DB.prepare("DELETE FROM student"),
		env.DB.prepare("DELETE FROM classroom"),
		env.DB.prepare("INSERT INTO classroom (id, name) VALUES ('c1', 'Class')"),
		env.DB.prepare("INSERT INTO student (id, name, classroom_id) VALUES ('s1', 'Ann', 'c1')"),
		env.DB.prepare("INSERT INTO student (id, name, classroom_id, active) VALUES ('s2', 'Bob', 'c1', 0)"),
	]);
});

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

	it("marks late when late=true", async () => {
		const res = await scan({ studentId: "s1", scannedBy: "teacher", late: true });
		expect(res.status).toBe(201);
		expect(((await res.json()) as any).record.status).toBe("late");
	});

	it("is idempotent: repeat scan returns existing record unchanged", async () => {
		await scan({ studentId: "s1", scannedBy: "teacher" });
		const res = await scan({ studentId: "s1", scannedBy: "other", late: true });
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
		expect((await scan({ studentId: "s1", scannedBy: "t", late: "yes" })).status).toBe(400);
		const bad = await SELF.fetch("https://example.com/api/scan", { method: "POST", body: "nope" });
		expect(bad.status).toBe(400);
	});

	it("404 for unknown student, 409 for inactive", async () => {
		expect((await scan({ studentId: "nope", scannedBy: "t" })).status).toBe(404);
		expect((await scan({ studentId: "s2", scannedBy: "t" })).status).toBe(409);
	});
});

describe("localDate (Mountain time)", () => {
	it("uses the Mountain calendar day, not UTC", () => {
		// 2026-11-25 03:00 UTC = 2026-11-24 20:00 MST
		expect(localDate(new Date("2026-11-25T03:00:00Z"))).toBe("2026-11-24");
		// 2026-11-25 07:00 UTC = 2026-11-25 00:00 MST
		expect(localDate(new Date("2026-11-25T07:00:00Z"))).toBe("2026-11-25");
	});
	it("handles daylight saving (MDT, UTC-6)", () => {
		expect(localDate(new Date("2026-07-01T05:59:00Z"))).toBe("2026-06-30");
		expect(localDate(new Date("2026-07-01T06:00:00Z"))).toBe("2026-07-01");
	});
});
